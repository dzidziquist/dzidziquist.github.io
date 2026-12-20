/* Print Lab recipes: any object described as named sizes plus simple solids.
 *
 * A recipe is plain JSON, so Claude (Mac edition), the starter library below, saved designs and
 * share links all use the same format. Units are millimetres, Z is up, the bed is Z = 0.
 *
 *   {name, summary, how_to_print, color, warnings: [],
 *    params: [{key, label, value, min, max, unit: 'mm' | 'deg' | 'count'}],
 *    parts:  [{name, shapes: [{kind, op, size: {x,y,z}, at: {x,y,z}, rotate: {x,y,z}, radius,
 *                              repeat: {count: {x,y,z}, step: {x,y,z}}}]}]}
 *
 * Every number may be an expression over the params, such as "board_w / 2 - 6".
 * kind:  box      size = x × y × z, centred on at.x/at.y, from at.z upward. radius rounds the
 *                 vertical edges.
 *        cylinder size = diameter x × diameter y × height, centred on at.x/at.y, from at.z up.
 *        cone     size.x = bottom diameter, size.y = top diameter, size.z = height.
 *        sphere   size = diameters, centred on at.
 *        wedge    a ramp: full height at the -x end, zero at the +x end, centred like a box.
 * op:    add joins the part, cut removes material (holes, slots, pockets).
 * boolean_mode: ordered applies operations in recipe order; grouped preserves legacy union-then-cut.
 * revolve size is a scale factor (defaults to 1), with profile coordinates in millimetres.
 * rotate: degrees about X, then Y, then Z, around the shape's own anchor (at).
 * repeat: copies at at + i × step, for i below count on each axis.
 */

const RECIPE_KINDS = ['box', 'cylinder', 'cone', 'sphere', 'wedge', 'revolve', 'model', 'artwork', 'loft'];
// The imported STL a recipe can build on (shape kind "model"), already turned and sized, resting on Z = 0.
let recipeModel = null;
function setRecipeModel(vertices) { recipeModel = vertices ? Float32Array.from(vertices) : null; }
// Finished meshes a CAD design brings (shape kind "model" with mesh: "<id>"), each resting on Z = 0 and centred on X/Y.
let recipeMeshes = {};
function setRecipeMeshes(meshes) { recipeMeshes = meshes || {}; }
const RECIPE_MAX_SHAPES = 800;
const RECIPE_MAX_PARTS = 32;

/* ---------- Tiny, safe expression evaluator (no eval) ---------- */
const recipeFunctions = {
  min: Math.min, max: Math.max, floor: Math.floor, ceil: Math.ceil, round: Math.round,
  abs: Math.abs, sqrt: Math.sqrt, sin: d => Math.sin(d * Math.PI / 180), cos: d => Math.cos(d * Math.PI / 180),
  tan: d => Math.tan(d * Math.PI / 180),
};
function recipeEval(expression, scope) {
  if (typeof expression === 'number') {
    if (!Number.isFinite(expression)) throw new Error('Expected a finite number.');
    return expression;
  }
  const text = String(expression ?? '').trim();
  if (!text) return 0;
  const tokens = text.match(/\d*\.?\d+(?:e[+-]?\d+)?|[A-Za-z_][A-Za-z0-9_]*|[-+*/%^(),]/gi);
  if (!tokens || tokens.join('') !== text.replace(/\s+/g, '')) throw new Error(`Can't read “${text}”.`);
  let i = 0;
  const peek = () => tokens[i];
  const take = expected => {
    if (expected && tokens[i] !== expected) throw new Error(`Can't read “${text}”.`);
    return tokens[i++];
  };
  function primary() {
    const token = take();
    if (token === undefined) throw new Error(`Can't read “${text}”.`);
    if (token === '(') { const value = sum(); take(')'); return value; }
    if (token === '-') return -power();
    if (token === '+') return power();
    if (/^[\d.]/.test(token)) return Number(token);
    if (token === 'pi') return Math.PI;
    if (recipeFunctions[token] && peek() === '(') {
      take('(');
      const args = [sum()];
      while (peek() === ',') { take(','); args.push(sum()); }
      take(')');
      return recipeFunctions[token](...args);
    }
    if (Object.hasOwn(scope, token)) return scope[token];
    throw new Error(`“${token}” isn't one of this design's sizes.`);
  }
  function power() {
    const base = primary();
    if (peek() === '^') { take(); return base ** power(); }
    return base;
  }
  function product() {
    let value = power();
    while (['*', '/', '%'].includes(peek())) {
      const op = take(); const right = power();
      value = op === '*' ? value * right : op === '/' ? value / right : value % right;
    }
    return value;
  }
  function sum() {
    let value = product();
    while (['+', '-'].includes(peek())) value = take() === '+' ? value + product() : value - product();
    return value;
  }
  const value = sum();
  if (i !== tokens.length || !Number.isFinite(value)) throw new Error(`Can't read “${text}”.`);
  return value;
}

// Assembly transforms are independent of a separately printable part's geometry.
function cleanAssemblyPlacement(value){
  if(!value||typeof value!=='object')return null;
  const readTriple=raw=>Array.isArray(raw)?raw:raw&&typeof raw==='object'?[raw.x,raw.y,raw.z]:[];
  const position=readTriple(value.position),rotation=readTriple(value.rotation);
  const valid=triple=>triple.length===3&&triple.every(item=>typeof item==='number'?Number.isFinite(item):typeof item==='string'&&item.trim().length>0&&item.length<=120);
  return valid(position)&&valid(rotation)?{position:[...position],rotation:[...rotation]}:null;
}

/* ---------- Validation: make anything (Claude, a share link) safe to build ---------- */
function cleanRecipe(raw, {defaultBooleanMode = 'grouped'} = {}) {
  if (!raw || typeof raw !== 'object') throw new Error('That design came back empty.');
  const text = (value, fallback = '', max = 400) => String(value ?? fallback).slice(0, max);
  const booleanMode = raw.boolean_mode ?? defaultBooleanMode;
  if (!['grouped', 'ordered'].includes(booleanMode)) throw new Error('Unknown Boolean operation mode.');
  const bounded = (value, limit, label) => {
    if (value == null) return [];
    if (!Array.isArray(value)) throw new Error(`${label} must be a list.`);
    if (value.length > limit) throw new Error(`${label} has ${value.length} entries. The limit is ${limit}.`);
    return value;
  };
  const params = bounded(raw.params, 24, 'Design parameters').map(param => {
    if (!param || typeof param !== 'object') throw new Error('Invalid design parameter.');
    const key = text(param.key).replace(/[^A-Za-z0-9_]/g, '_').replace(/^(\d)/, '_$1');
    if (!key || Object.hasOwn(recipeFunctions,key) || key === 'pi') throw new Error(`Invalid parameter name: ${param.key ?? '(missing)'}.`);
    let min = Number(param.min), max = Number(param.max), value = Number(param.value);
    if (!Number.isFinite(min)) min = 0;
    if (!Number.isFinite(max) || max <= min) max = min + Math.max(1, Math.abs(value) * 2 || 100);
    if (!Number.isFinite(value)) value = (min + max) / 2;
    const unit = ['mm', 'deg', 'count'].includes(param.unit) ? param.unit : 'mm';
    return {key, label: text(param.label, key, 60), value: Math.min(max, Math.max(min, value)), min, max, unit};
  });
  if (new Set(params.map(param => param.key)).size !== params.length) throw new Error('Design parameters have duplicate names.');
  const triple = (value, fallback, label) => {
    if (value != null && (typeof value !== 'object' || Array.isArray(value))) throw new Error(`${label}: expected an x, y, z object.`);
    return {x: value?.x ?? fallback, y: value?.y ?? fallback, z: value?.z ?? fallback};
  };
  const parts = bounded(raw.parts, RECIPE_MAX_PARTS, 'Design parts').map((part, index) => {
    if (!part || typeof part !== 'object') throw new Error(`Part ${index + 1} is invalid.`);
    const name = text(part.name, 'Part ' + (index + 1), 40);
    const placement = cleanAssemblyPlacement(part.assembly);
    if (part.assembly != null && !placement) throw new Error(`${name}: invalid assembly placement.`);
    const shapes = bounded(part.shapes, 120, `${name} shapes`).map((shape, shapeIndex) => {
      const label = `${name}, shape ${shapeIndex + 1}`;
      if (!shape || !RECIPE_KINDS.includes(shape.kind)) throw new Error(`${label}: unsupported shape ${shape?.kind ?? '(missing)'}.`);
      if (shape.op != null && !['add', 'cut', 'blend'].includes(shape.op)) throw new Error(`${label}: unsupported operation ${shape.op}.`);
      return {
        kind: shape.kind,
        mesh: typeof shape.mesh === 'string' ? shape.mesh.slice(0, 40) : '',
        mirrored: shape.mirrored === true,
        op: shape.op ?? 'add',
        size: triple(shape.size, shape.kind === 'revolve' ? 1 : 10, `${label} size`), at: triple(shape.at, 0, `${label} position`), rotate: triple(shape.rotate, 0, `${label} rotation`),
        profile: bounded(shape.profile, 40, `${label} profile`).map(point => {
          if (point?.r == null || point?.z == null) throw new Error(`${label}: profile points need r and z values.`);
          return {r: point.r, z: point.z};
        }),
        ...(shape.kind === 'loft' ? {outline: bounded(shape.outline, 64, `${label} outline`),
          sections: bounded(shape.sections, 24, `${label} sections`).map(section => {if(section?.z==null)throw new Error(`${label}: each loft section needs a height fraction.`);return {z:section.z,x:section.x??1,y:section.y??1,twist:section.twist??0,texture:section.texture??0};}),
          texture:{count:shape.texture?.count??0, depth:shape.texture?.depth??0}} : {}),
        radius: shape.radius ?? 0,
        lattice: {around: shape.lattice?.around ?? 0, strut: shape.lattice?.strut ?? 2, margin: shape.lattice?.margin ?? 6},
        repeat: {count: triple(shape.repeat?.count, 1, `${label} repeat count`), step: triple(shape.repeat?.step, 0, `${label} repeat spacing`),
          ...(shape.repeat?.radial ? {radial:{count:shape.repeat.radial.count??1,step:shape.repeat.radial.step??0,center:triple(shape.repeat.radial.center,0,`${label} radial center`)}} : {})},
      };
    });
    if (!shapes.some(shape => shape.op !== 'cut')) throw new Error(`${name}: no additive shapes to print.`);
    const checks=bounded(part.checks,40,`${name} feature checks`).map((check,i)=>{
      if(!check||!['solid','void'].includes(check.expect)||!check.point||['x','y','z'].some(axis=>check.point[axis]==null))throw new Error(`${name}: invalid feature check ${i+1}.`);
      return {label:text(check.label,`Feature ${i+1}`,80),expect:check.expect,point:triple(check.point,0,`${name} feature check`),size:check.size??.5};
    });
    return {name, ...(checks.length?{checks}:{}), ...(placement ? {assembly: placement} : {}),
      ...(typeof part.color === 'string' && /^#[0-9a-f]{6}$/i.test(part.color) ? {color: part.color.toLowerCase()} : {}), shapes};
  });
  if (!parts.length) throw new Error('That design has no solid parts to print.');
  const fitChecks=bounded(raw.fit_checks,64,'Assembly clearance checks').map((check,index)=>{
    const label=text(check?.label,`Clearance ${index+1}`,80);
    if(!Array.isArray(check?.parts)||check.parts.length!==2||new Set(check.parts).size!==2||check.parts.some(i=>!Number.isInteger(i)||i<1||i>parts.length))throw new Error(`${label}: select two different part indices.`);
    if(!check.start||!check.end||['x','y','z'].some(axis=>check.start[axis]==null||check.end[axis]==null))throw new Error(`${label}: a clearance needs two ray endpoints.`);
    return {label,parts:[...check.parts],start:triple(check.start,0,label),end:triple(check.end,0,label),minimum:check.minimum??.3};
  });
  const color = /^#[0-9a-f]{6}$/i.test(raw.color || '') ? raw.color.toLowerCase() : '';
  return {
    artwork: raw.artwork ? cleanArtwork(raw.artwork) : null,
    sketch: cleanSketchData(raw.sketch),
    uses_model: parts.some(part => part.shapes.some(shape => shape.kind === 'model' && !shape.mesh)),
    cad: raw.cad && typeof raw.cad.source === 'string' ? {source: raw.cad.source, design: raw.cad.design || {},
      built: Array.isArray(raw.cad.built) ? raw.cad.built.slice(0, 3).map(Number) : null} : null,
    name: text(raw.name, 'My design', 60), summary: text(raw.summary), how_to_print: text(raw.how_to_print),
    color, warnings: Array.isArray(raw.warnings) ? raw.warnings.slice(0, 15).map(item => text(item, '', 240)) : [],
    boolean_mode: booleanMode, fit_checks:fitChecks, params, parts,
  };
}
function recipeScope(recipe, values = {}) {
  const scope = {};
  for (const param of recipe.params) {
    const value = Number(values[param.key] ?? param.value);
    scope[param.key] = Math.min(param.max, Math.max(param.min, Number.isFinite(value) ? value : param.value));
    if (param.unit === 'count') scope[param.key] = Math.round(scope[param.key]);
  }
  return scope;
}

// Report controls that are not connected to any geometry or assembly expression.
// CAD meshes do not expose individual mating faces. Keep freeform edits away from protected
// components unless a known region (such as a lamp shade's mounting end) can be isolated.
function recipeDeformationPolicy(recipe,index){
  const locked={silhouetteLocked:true,styleLocked:true,fixedBottom:0,fixedTop:0};
  const free={silhouetteLocked:false,styleLocked:false,fixedBottom:0,fixedTop:0};
  if(!recipe||!recipe.parts?.[index])return free;
  const declaredFixed=Object.values(recipe.cad?.design?.cad_parameters||{}).some(item=>item.fixed);
  const cadConnection=recipe.cad&&(recipe.parts.length>1||declaredFixed||/twist[- ]?lock|bayonet|thread|screw|socket|connector/i.test(recipe.name+' '+recipe.summary));
  if(cadConnection||(recipe.fit_checks||[]).some(check=>check.parts.includes(index+1)))return locked;
  if(recipe.name==='Table lamp')return index===0?{...free,silhouetteLocked:true,fixedTop:12}:{...free,fixedBottom:12};
  return free;
}

function evaluatedFitChecks(recipe,values={}){
  const scope=recipeScope(recipe,values);
  return (recipe.fit_checks||[]).map(check=>{
    const start=['x','y','z'].map(axis=>recipeEval(check.start[axis],scope)),end=['x','y','z'].map(axis=>recipeEval(check.end[axis],scope)),minimum=recipeEval(check.minimum,scope);
    if(minimum<0||Math.hypot(...end.map((v,i)=>v-start[i]))<=0)throw new Error(`${check.label}: clearance ray or minimum is invalid.`);
    return {...check,start,end,minimum};
  });
}
function unusedRecipeParameters(recipe){
  const identifiers=new Set();
  function visit(value){
    if(typeof value==='string')for(const token of value.match(/[A-Za-z_][A-Za-z0-9_]*/g)||[])identifiers.add(token);
    else if(value&&typeof value==='object')for(const child of Object.values(value))visit(child);
  }
  for(const part of recipe.parts){visit(part.shapes);visit(part.assembly);}
  return recipe.params.filter(param=>!identifiers.has(param.key)).map(param=>param.label);
}

/* ---------- Geometry ---------- */
let manifoldReady;
function loadManifold() {
  manifoldReady ??= (async () => {
    const base = typeof document !== 'undefined' ? document.currentScript?.src || location.href : location.href;
    const {default: Module} = await import(new URL('vendor/manifold/manifold.js', base).href);
    const wasm = await Module();
    wasm.setup();
    return wasm;
  })();
  return manifoldReady;
}

function meshVertices(mesh) {
  const {numProp, vertProperties: props, triVerts} = mesh;
  const out = new Float32Array(triVerts.length * 3);
  for (let t = 0; t < triVerts.length; t++) {
    const v = triVerts[t] * numProp;
    out[t * 3] = props[v]; out[t * 3 + 1] = props[v + 1]; out[t * 3 + 2] = props[v + 2];
  }
  return out;
}

/* Catmull-Rom through the outline points, so a few points give a smooth, flowing curve. */
function smoothProfile(points, steps = 8, boundRadius = false) {
  if (points.length < 3) return points;
  const out = [];
  for (let i = 0; i < points.length - 1; i++) {
    const n = points.length, p1 = points[i], p2 = points[i + 1];
    /* Mirror past the ends so the first and last stretch keep their straight slope. */
    const p0 = i > 0 ? points[i - 1] : [2 * p1[0] - p2[0], 2 * p1[1] - p2[1]];
    const p3 = i + 2 < n ? points[i + 2] : [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]];
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(k => .5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2
        + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  out.push(points[points.length - 1]);
  const maxRadius = boundRadius ? Math.max(...points.map(point => point[0])) : Infinity;
  return out.map(([r, z]) => [Math.min(maxRadius, Math.max(0, r)), z]);
}
/* The outline to turn: solid (closed to the axis), or a shell of the given wall thickness. */
function revolveOutline(curve, wall) {
  if (!(wall > 0)) return [[0, curve[0][1]], ...curve, [0, curve[curve.length - 1][1]]];
  const last = curve.length - 1;
  const offset = i => {
    const a = curve[Math.max(0, i - 1)], b = curve[Math.min(last, i + 1)];
    const dr = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dr, dz) || 1;
    return [point(i)[0] - dz / length * wall, point(i)[1] + dr / length * wall];
  };
  const point = i => curve[i];
  const inner = curve.map((_, i) => offset(i));
  // Level ends: slide the inner wall along its own slope to the rim's height, so the shell sits
  // flat on the bed and its top rim faces up instead of overhanging.
  for (const [end, next] of [[0, 1], [last, last - 1]]) {
    const [r, z] = inner[end], [nr, nz] = inner[next];
    const dz = z - nz, dr = r - nr;
    const t = Math.abs(dz) > 1e-6 ? (curve[end][1] - z) / dz : 0;
    inner[end] = [r + dr * t, curve[end][1]];
  }
  return [...curve, ...inner.reverse()].map(([r, z]) => [Math.max(0, r), z]);
}
function modelManifold(wasm) {
  if (!recipeModel) throw new Error('This design builds on an imported STL. Import it again under Setup.');
  try { return manifoldFromVertices(wasm, recipeModel); }
  catch { throw new Error('This STL has gaps in its surface, so new shapes can’t be joined to it. Repair it in Bambu Studio (right-click › Fix model), export it, and import it again.'); }
}
function cadManifold(wasm, id) {
  if (!recipeMeshes[id]) throw new Error('This design’s parts aren’t loaded. Ask the designer for it again.');
  try { return manifoldFromVertices(wasm, recipeMeshes[id]); }
  catch { throw new Error('One of this design’s parts has gaps in its surface. Ask the designer to rebuild it.'); }
}
function manifoldFromVertices(wasm, vertices) {
  // Merge matching corners so the triangles form one closed surface.
  const index = new Map(), positions = [], tris = new Uint32Array(vertices.length / 3);
  for (let i = 0; i < vertices.length; i += 3) {
    const key = Math.round(vertices[i] * 1e4) + ',' + Math.round(vertices[i + 1] * 1e4) + ',' + Math.round(vertices[i + 2] * 1e4);
    let id = index.get(key);
    if (id === undefined) { id = positions.length / 3; index.set(key, id); positions.push(vertices[i], vertices[i + 1], vertices[i + 2]); }
    tris[i / 3] = id;
  }
  const mesh = new wasm.Mesh({numProp: 3, vertProperties: new Float32Array(positions), triVerts: tris});
  mesh.merge();
  return new wasm.Manifold(mesh);
}

/* Local feature edits use the part's XY centre and its original bed plane as the datum.
   Operations run in order, so removing a feature rebuilds from the unmodified surface. */
function cleanGeometryFeatures(raw) {
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return {};
  const result={};
  for(const [key,items] of Object.entries(raw)){
    if(!/^(main|base|p(?:[0-9]|[12][0-9]|3[01]))$/.test(key)||!Array.isArray(items)||items.length>24)continue;
    const valid=items.every(item=>item&&['cut','add','intersect'].includes(item.operation)&&
      ['box','cylinder','sphere','cone'].includes(item.shape)&&
      Array.isArray(item.size)&&item.size.length===3&&item.size.every(v=>Number.isFinite(v)&&v>=.2&&v<=1500)&&
      Array.isArray(item.position)&&item.position.length===3&&item.position.every(v=>Number.isFinite(v)&&Math.abs(v)<=1500)&&
      Array.isArray(item.rotation)&&item.rotation.length===3&&item.rotation.every(v=>Number.isFinite(v)&&Math.abs(v)<=360)&&
      (!item.repeat||(['x','y','z','radial'].includes(item.repeat.axis)&&Number.isInteger(item.repeat.count)&&item.repeat.count>=2&&item.repeat.count<=32&&
        Number.isFinite(item.repeat.spacing)&&item.repeat.spacing>=.2&&item.repeat.spacing<=250)));
    if(valid&&items.length)result[key]=items.map(item=>({operation:item.operation,shape:item.shape,size:[...item.size],position:[...item.position],rotation:[...item.rotation],...(item.repeat?{repeat:{...item.repeat}}:{})}));
  }
  return result;
}
async function applyGeometryFeatures(vertices, features) {
  const wasm=await loadManifold(),{Manifold}=wasm;
  const trash=[],keep=solid=>{trash.push(solid);return solid;};
  try{
    let body;
    try{body=keep(manifoldFromVertices(wasm,vertices));}
    catch{throw new Error('The surface must be closed before adding geometric features. Repair the mesh and try again.');}
    if(body.isEmpty()||!Number.isFinite(body.volume())||body.volume()<=0)throw new Error('The surface is not a closed solid.');
    const bounds=body.boundingBox(), origin=[(bounds.min[0]+bounds.max[0])/2,(bounds.min[1]+bounds.max[1])/2,bounds.min[2]];
    for(const [index,feature] of features.entries()){
      const {size:[w,d,h],position,rotation,shape,operation}=feature;
      let tool;
      if(shape==='box')tool=keep(Manifold.cube([w,d,h],true));
      else if(shape==='sphere')tool=keep(keep(Manifold.sphere(.5,48)).scale([w,d,h]));
      else{
        const column=keep(Manifold.cylinder(h,.5,shape==='cone'?0:.5,64));
        tool=keep(keep(column.scale([w,d,1])).translate([0,0,-h/2]));
      }
      tool=keep(keep(tool.rotate(rotation)).translate(position));
      const repeat=feature.repeat;
      if(repeat){
        const copies=[];
        for(let i=0;i<repeat.count;i++){
          if(repeat.axis==='radial')copies.push(keep(tool.rotate([0,0,i*360/repeat.count])));
          else{
            const shift=[0,0,0];shift['xyz'.indexOf(repeat.axis)]=i*repeat.spacing;
            copies.push(keep(tool.translate(shift)));
          }
        }
        tool=keep(Manifold.union(copies));
      }
      tool=keep(tool.translate(origin));
      const before=body.volume();
      const overlap=keep(Manifold.intersection([body,tool])).volume();
      if(overlap<=.0001)throw new Error('Feature '+(index+1)+' does not overlap the part. Adjust its position or size.');
      let next;
      if(operation==='add')next=keep(Manifold.union([body,tool]));
      else if(operation==='cut')next=keep(body.subtract(tool));
      else next=keep(Manifold.intersection([body,tool]));
      if(next.isEmpty()||next.volume()<=.0001)throw new Error('Feature '+(index+1)+' removes the entire part.');
      if(Math.abs(next.volume()-before)<=.0001)throw new Error('Feature '+(index+1)+' does not change the part.');
      body=next;
    }
    const pieces=body.decompose().map(piece=>{
      keep(piece);const box=piece.boundingBox();
      return {volume:piece.volume(),min:Array.from(box.min),max:Array.from(box.max)};
    }).filter(piece=>piece.volume>.0001);
    const floor=Math.min(...pieces.map(piece=>piece.min[2]));
    return {vertices:meshVertices(body.getMesh()),pieces:pieces.length,
      floating:pieces.filter(piece=>piece.min[2]>floor+.5).length,
      pieceBoxes:pieces.map(piece=>({min:piece.min,max:piece.max})),volume:body.volume()};
  }finally{
    for(const item of trash){try{item.delete();}catch{}}
  }
}

async function validateSolidMesh(vertices){
  const wasm=await loadManifold(),owned=[];
  try{
    let solid;
    try{solid=manifoldFromVertices(wasm,vertices);owned.push(solid);}
    catch{return {valid:false};}
    const volume=solid.volume();
    if(solid.isEmpty()||!Number.isFinite(volume)||volume<=.0001)return {valid:false};
    const pieces=solid.decompose();owned.push(...pieces);
    const floors=pieces.filter(piece=>piece.volume()>.0001).map(piece=>piece.boundingBox().min[2]);
    const floor=Math.min(...floors);
    return {valid:true,volume,pieces:floors.length,floating:floors.filter(z=>z>floor+.5).length};
  }finally{for(const item of owned){try{item.delete();}catch{}}}
}

async function assemblyOverlap(a,b,poseA,poseB){
  const wasm=await loadManifold(),trash=[];
  const keep=solid=>{trash.push(solid);return solid;};
  try{
    const first=keep(manifoldFromVertices(wasm,assemblyVertices(a,inspectGeometry(a),poseA)));
    const second=keep(manifoldFromVertices(wasm,assemblyVertices(b,inspectGeometry(b),poseB)));
    if(first.isEmpty()||second.isEmpty()||first.volume()<=0||second.volume()<=0)throw new Error('Fit checks need closed, solid meshes.');
    return {volume:keep(wasm.Manifold.intersection([first,second])).volume()};
  }finally{for(const item of trash){try{item.delete();}catch{}}}
}

// Check every pair in fitted coordinates, skipping pairs whose bounds cannot interfere.
async function checkAssembly(components,fitChecks=[]){
  const wasm=await loadManifold(),owned=[];
  try{
    const solids=components.map(component=>{
      const vertices=assemblyVertices(component.vertices,inspectGeometry(component.vertices),component.pose);
      const solid=manifoldFromVertices(wasm,vertices);owned.push(solid);
      return {name:component.name,solid,bounds:solid.boundingBox()};
    });
    const overlaps=[];let pairs=0;
    for(let i=0;i<solids.length;i++)for(let j=i+1;j<solids.length;j++){
      pairs++;const a=solids[i],b=solids[j];
      if(a.bounds.min.some((low,axis)=>low>=b.bounds.max[axis]-.001||b.bounds.min[axis]>=a.bounds.max[axis]-.001))continue;
      const intersection=wasm.Manifold.intersection([a.solid,b.solid]);
      try{const volume=intersection.volume();if(volume>.01)overlaps.push({a:a.name,b:b.name,volume,parts:[i+1,j+1]});}finally{intersection.delete();}
    }
    const clearances=fitChecks.map(check=>{
      const [a,b]=check.parts.map(index=>solids[index-1]),length=Math.hypot(...check.end.map((v,i)=>v-check.start[i]));
      if(!a||!b||length<=0||check.minimum<0)return {label:check.label,passed:false,measured:null};
      const first=solid=>solid.rayCast(check.start,check.end).sort((x,y)=>x.distance-y.distance)[0];
      const hitA=first(a.solid),hitB=first(b.solid);
      if(!hitA||!hitB)return {label:check.label,passed:false,measured:null,minimum:check.minimum};
      const measured=Math.hypot(...hitA.position.map((value,i)=>value-hitB.position[i]));
      const interfering=overlaps.some(item=>check.parts.every(index=>item.parts.includes(index)));
      return {label:check.label,measured,minimum:check.minimum,passed:!interfering&&measured>=check.minimum-.005};
    });
    return {pairs,overlaps,clearances};
  }finally{for(const solid of owned)solid.delete();}
}

/* See-through diamond lattice for a turned shell, like a pierced lamp shade.
   Diamonds stand on a point, so every edge leans 45° and prints without supports.
   Rows step half a diamond along the outline and alternate half a column, so the
   struts between holes keep the same width everywhere. */
function latticeCutters(Manifold, curve, wall, around, strut, margin, keep, padding = 2) {
  const lengths = [0];
  for (let i = 1; i < curve.length; i++) lengths.push(lengths[i - 1] + Math.hypot(curve[i][0] - curve[i - 1][0], curve[i][1] - curve[i - 1][1]));
  const total = lengths[lengths.length - 1];
  const at = s => {
    let i = 1;
    while (i < curve.length - 1 && lengths[i] < s) i++;
    const [r0, z0] = curve[i - 1], [r1, z1] = curve[i];
    const t = (s - lengths[i - 1]) / ((lengths[i] - lengths[i - 1]) || 1);
    const dr = r1 - r0, dz = z1 - z0, length = Math.hypot(dr, dz) || 1;
    return {r: r0 + dr * t, z: z0 + dz * t, nr: dz / length, nz: -dr / length};
  };
  const cutters = [];
  let row = 0;
  for (let s = margin; s < total - margin; row++) {
    const {r, z, nr, nz} = at(s);
    const pitch = 2 * Math.PI * Math.max(r, .1) / around;
    const diagonal = Math.min(pitch - strut * Math.SQRT2, 2 * (total - margin - s), 2 * (s - margin) + pitch);
    if (r > 2 && diagonal >= 2.5) {
      const side = diagonal / Math.SQRT2, depth = wall + padding;
      const tilt = Math.atan2(nr, nz) * 180 / Math.PI;
      const one = keep(keep(keep(keep(Manifold.cube([side, side, depth], true)).rotate([0, 0, 45])).rotate([0, tilt, 0]))
        .translate([r - nr * wall / 2, 0, z - nz * wall / 2]));
      for (let i = 0; i < around; i++) cutters.push(keep(one.rotate([0, 0, (i + (row % 2) / 2) * 360 / around])));
    }
    s += Math.max(pitch / 2, 1);
    if (cutters.length > 1600) throw new Error('That lattice has too many holes to preview. Use fewer holes around.');
  }
  return cutters;
}

async function cutShellLattice(vertices, curve, yScale, wall, lattice, center = [0, 0]) {
  const wasm = await loadManifold();
  const trash = [];
  const keep = value => { trash.push(value); return value; };
  try {
    const shell = keep(manifoldFromVertices(wasm, vertices));
    const thickness = wall * Math.max(1, 1 / yScale);
    const cutters = latticeCutters(wasm.Manifold, curve, thickness, lattice.around,
      lattice.strut, lattice.margin, keep, 6)
      .map(cutter => keep(keep(cutter.scale([1, yScale, 1])).translate([center[0], center[1], 0])));
    if (!cutters.length) throw new Error('The solid borders leave no room for openings. Use a taller shell or smaller borders.');
    const opened = keep(shell.subtract(keep(wasm.Manifold.union(cutters))));
    if (opened.isEmpty() || opened.volume() >= shell.volume() - .01) throw new Error('The openings could not cut through this shell.');
    return meshVertices(opened.getMesh());
  } finally { for (const item of trash) item.delete(); }
}

function perforateVessel(vertices, width, depth, height, family, wall, contour, lattice) {
  const curve = Array.from({length: 65}, (_, i) =>
    [width / 2 * vesselProfileScale(family, contour / 100, i / 64), height * i / 64]);
  return cutShellLattice(vertices, curve, depth / width, wall, lattice);
}

function importedShellProfile(vertices, around = 12) {
  const {low, dimensions} = inspectGeometry(vertices);
  const [width, depth, height] = dimensions;
  const center = [low[0] + width / 2, low[1] + depth / 2];
  const levels = Array.from({length: 49}, (_, i) => low[2] + height * (.025 + .95 * i / 48));
  const step=levels[1]-levels[0];
  // Sample the actual hole center angles and intermediate angles. Each ray must
  // see an inner and outer wall, so the cutter never assumes a circular shell.
  const rays=Array.from({length:around*4},(_,i)=>{
    const angle=i*2*Math.PI/(around*4);return [Math.cos(angle),Math.sin(angle)];
  });
  const hits=levels.map(()=>rays.map(()=>[]));
  for(let offset=0;offset<vertices.length;offset+=9){
    const z0=vertices[offset+2],z1=vertices[offset+5],z2=vertices[offset+8];
    const first=Math.max(0,Math.ceil((Math.min(z0,z1,z2)-levels[0])/step));
    const last=Math.min(levels.length-1,Math.ceil((Math.max(z0,z1,z2)-levels[0])/step)-1);
    for(let k=first;k<=last;k++){
      const z=levels[k],section=[];
      for(let edge=0;edge<3;edge++){
        const a=offset+3*edge,b=offset+3*((edge+1)%3),za=vertices[a+2],zb=vertices[b+2];
        if((za>z)===(zb>z))continue;
        const t=(z-za)/(zb-za);
        section.push([vertices[a]+t*(vertices[b]-vertices[a])-center[0],vertices[a+1]+t*(vertices[b+1]-vertices[a+1])-center[1]]);
      }
      if(section.length!==2)continue;
      const [[x,y],[u,v]]=section;
      for(let i=0;i<rays.length;i++){
        const [dx,dy]=rays[i],a=dx*y-dy*x,b=dx*v-dy*u;
        if((a>0)===(b>0))continue;
        const t=a/(a-b),r=dx*(x+t*(u-x))+dy*(y+t*(v-y));
        if(r>.0001)hits[k][i].push(r);
      }
    }
  }
  let run=[],best=[];
  for(let k=0;k<levels.length;k++){
    const pairs=hits[k].map(row=>row.sort((a,b)=>a-b).filter((r,i)=>!i||r-row[i-1]>.025));
    const verified=pairs.every(pair=>pair.length===2&&pair[0]>2&&pair[1]-pair[0]>.1);
    run=verified?[...run,{z:levels[k],pairs}]:[];
    if(run.length>best.length)best=run;
  }
  if(best.length<7)throw new Error('No continuous hollow wall was found. Turn the shell upright or choose another part.');
  return {sections:best,center,around};
}
async function perforateImportedShell(vertices, lattice) {
  const {sections,center,around}=importedShellProfile(vertices,lattice.around);
  const wasm=await loadManifold(), trash=[],keep=value=>{trash.push(value);return value;};
  try{
    const shell=keep(manifoldFromVertices(wasm,vertices));
    const cutters=[],bottom=sections[0].z+lattice.margin,top=sections.at(-1).z-lattice.margin;
    const at=z=>{
      let i=1;while(i<sections.length-1&&sections[i].z<z)i++;
      const a=sections[i-1],b=sections[i],t=Math.max(0,Math.min(1,(z-a.z)/(b.z-a.z)));
      return a.pairs.map((pair,j)=>pair.map((r,k)=>r+(b.pairs[j][k]-r)*t));
    };
    let z=bottom,row=0;
    while(z<top){
      const current=at(z),inner=Math.min(...current.map(pair=>pair[0]));
      const pitch=2*Math.PI*inner/around;
      const diagonal=Math.min(pitch-lattice.strut*Math.SQRT2,2*(top-z),2*(z-bottom)+pitch);
      if(diagonal>=2.5){
        const side=diagonal/Math.SQRT2;
        // Cover changes in radius across both the height and width of a diamond.
        const nearby=[at(z-diagonal/2),current,at(z+diagonal/2)];
        for(let i=0;i<around;i++){
          const index=i*4+(row%2)*2,angle=index*360/(around*4);
          const neighbors=nearby.flatMap(pairs=>[-1,0,1].map(offset=>pairs[(index+offset+pairs.length)%pairs.length]));
          const inside=Math.min(...neighbors.map(pair=>pair[0])),outside=Math.max(...neighbors.map(pair=>pair[1]));
          const start=Math.max(inside-3,inside*.65),end=outside+6;
          const cutter=keep(keep(keep(keep(wasm.Manifold.cube([side,side,end-start],true)).rotate([0,0,45])).rotate([0,90,0])).translate([(start+end)/2,0,z]));
          cutters.push(keep(keep(cutter.rotate([0,0,angle])).translate([center[0],center[1],0])));
        }
      }
      z+=Math.max(pitch/2,2);row++;
      if(cutters.length>1600)throw new Error('Too many openings. Reduce holes around.');
    }
    if(!cutters.length)throw new Error('The solid borders leave no room for openings.');
    const opened=keep(shell.subtract(keep(wasm.Manifold.union(cutters))));
    if(opened.isEmpty()||opened.volume()>=shell.volume()-.01)throw new Error('The openings could not cut through this shell.');
    return meshVertices(opened.getMesh());
  }finally{for(const item of trash)item.delete();}
}

/* A closed, star-shaped loft. Outline radii are evenly spaced around 360 degrees and normalized
   to the requested width/depth. Section z is a fraction of height, with independent XY scales,
   twist in degrees and optional surface texture weight. All geometry is a printable solid. */
function buildLoft(wasm,shape,size,num,label){
  const radii=shape.outline.map(value=>num(value,label));
  if(radii.length<4||radii.some(r=>r<=0))throw new Error(`${label}: a loft needs 4–64 positive outline radii.`);
  const sections=shape.sections.map(section=>({z:num(section.z,label), x:num(section.x,label),y:num(section.y,label),twist:num(section.twist,label),texture:num(section.texture,label)}));
  if(sections.length<2||sections[0].z!==0||sections.at(-1).z!==1||sections.some((section,i)=>section.x<=0||section.y<=0||section.texture<0||section.texture>1||(i&&section.z<=sections[i-1].z)))throw new Error(`${label}: loft sections must rise from 0 to 1 and have positive scales.`);
  const count=Math.round(num(shape.texture.count,label)),depth=num(shape.texture.depth,label);
  if(count<0||count>80||depth<0||depth>size[2]/3)throw new Error(`${label}: invalid loft texture.`);
  const angular=Math.max(128,count*6,radii.length*8),ring=[];
  for(let i=0;i<angular;i++){
    const t=i*radii.length/angular,j=Math.floor(t),f=t-j,n=radii.length;
    const a=radii[(j+n-1)%n],b=radii[j],c=radii[(j+1)%n],d=radii[(j+2)%n];
    const r=Math.max(.001,.5*((2*b)+(-a+c)*f+(2*a-5*b+4*c-d)*f*f+(-a+3*b-3*c+d)*f*f*f));
    const angle=2*Math.PI*i/angular;ring.push([r*Math.cos(angle),r*Math.sin(angle)]);
  }
  const maxX=Math.max(...ring.map(p=>p[0])),minX=Math.min(...ring.map(p=>p[0])),maxY=Math.max(...ring.map(p=>p[1])),minY=Math.min(...ring.map(p=>p[1]));
  const levels=[];
  for(let i=0;i<sections.length-1;i++)for(let k=0;k<8;k++){
    const a=sections[i],b=sections[i+1],t=k/8,e=t*t*(3-2*t);
    levels.push({z:a.z+(b.z-a.z)*t,x:a.x+(b.x-a.x)*e,y:a.y+(b.y-a.y)*e,twist:a.twist+(b.twist-a.twist)*e,texture:a.texture+(b.texture-a.texture)*e});
  }
  levels.push(sections.at(-1));
  const points=[],triangles=[];
  for(const level of levels){
    const angle=level.twist*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
    ring.forEach(([rx,ry],i)=>{
      const x=rx*size[0]/(maxX-minX)*level.x,y=ry*size[1]/(maxY-minY)*level.y;
      const ripple=count&&level.texture?depth*level.texture*(1+Math.cos(2*Math.PI*count*i/angular))/2:0;
      points.push([x*c-y*s,x*s+y*c,level.z*size[2]+ripple]);
    });
  }
  const face=(a,b,c)=>triangles.push(a,b,c);
  for(let row=0;row<levels.length-1;row++)for(let i=0;i<angular;i++){
    const j=(i+1)%angular,a=row*angular+i,b=row*angular+j,c=(row+1)*angular+j,d=(row+1)*angular+i;
    face(a,b,c);face(a,c,d);
  }
  const bottom=points.length;points.push([0,0,0]);const top=points.length;points.push([0,0,size[2]]);
  for(let i=0;i<angular;i++){
    const j=(i+1)%angular,last=(levels.length-1)*angular;
    face(bottom,j,i);face(top,last+i,last+j);
  }
  try{return new wasm.Manifold(new wasm.Mesh({numProp:3,vertProperties:new Float32Array(points.flat()),triVerts:new Uint32Array(triangles)}));}
  catch(error){throw new Error(`${label}: the loft does not form a valid solid (${error.message}).`);}
}

async function buildRecipe(recipe, values = {}, latticeByPart = {}, stylesByPart = {}) {
  const wasm = await loadManifold();
  const {Manifold, CrossSection} = wasm;
  const scope = recipeScope(recipe, values);
  if(recipe.boolean_mode==='ordered'&&!recipe.cad){
    for(const part of recipe.parts)if(part.assembly){
      const position=part.assembly.position.map(value=>recipeEval(value,scope)),rotation=part.assembly.rotation.map(value=>recipeEval(value,scope));
      if(position.some(v=>Math.abs(v)>2000)||rotation.some(v=>Math.abs(v)>360))throw new Error(`${part.name}: invalid fitted position or rotation.`);
    }
    evaluatedFitChecks(recipe,values);
  }
  const num = (expression, what) => {
    try { return recipeEval(expression, scope); }
    catch (error) { throw new Error(`${what}: ${error.message}`); }
  };
  const trash = [];
  const keep = manifold => { trash.push(manifold); return manifold; };
  let total = 0;
  try {
    const parts = recipe.parts.map((part, partIndex) => {
      const adds = [], cuts = [];
      const ordered = recipe.boolean_mode === 'ordered';
      let body = null;
      const flushAdds = () => {
        if (!adds.length) return;
        body = keep(Manifold.union(body ? [body, ...adds] : adds));
        adds.length = 0;
      };
      const protection=recipeDeformationPolicy(recipe,partIndex);
      const style = protection.styleLocked ? null : stylesByPart["p" + partIndex];
      const styled = style && (style.pattern !== "none" || style.surface !== "smooth");
      const hasTurned = part.shapes.some(shape=>shape.kind === "revolve" && shape.op === "add");
      part.shapes.forEach((shape, index) => {
        const label = `${part.name}, shape ${index + 1}`;
        const sx = num(shape.size.x, label), sy = num(shape.size.y, label), sz = num(shape.size.z, label);
        if ([sx, sy, sz].some(value => value < 0)) throw new Error(`${label}: negative dimensions are invalid.`);
        if ([sx, sy, sz].some(value => value === 0)) return; // zero-size shapes intentionally switch a feature off
        if ([sx, sy, sz].some(value => value <= .05)) throw new Error(`${label}: a dimension is too small to build.`);
        const counts = ['x', 'y', 'z'].map(axis => Math.round(num(shape.repeat.count[axis], label)));
        if (counts.some(count => count < 1 || count > 200)) throw new Error(`${label}: repeat counts must be between 1 and 200.`);
        const steps = ['x', 'y', 'z'].map(axis => num(shape.repeat.step[axis], label));
        const radial=shape.repeat.radial,radialCount=radial?Math.round(num(radial.count,label)):1;
        if(radialCount<1||radialCount>200)throw new Error(`${label}: radial repeat count must be between 1 and 200.`);
        const radialStep=radial?num(radial.step,label):0,center=radial?['x','y','z'].map(axis=>num(radial.center[axis],label)):[0,0,0];
        const copies = counts[0] * counts[1] * counts[2] * radialCount;
        total += copies;
        if (total > RECIPE_MAX_SHAPES) throw new Error('This design has too many pieces to preview. Try a bigger spacing or fewer copies.');
        const segments = copies > 60 ? 24 : 64;
        let solid;
        if (shape.kind === 'model') {
          const base = keep(shape.mesh ? cadManifold(wasm, shape.mesh) : modelManifold(wasm));
          const box = base.boundingBox();
          const dims = [0, 1, 2].map(axis => box.max[axis] - box.min[axis]);
          solid = keep(base.scale([sx / dims[0], sy / dims[1], sz / dims[2]]));
        } else if (shape.kind === 'artwork') {
          if (!recipe.artwork) throw new Error('This design is missing its SVG artwork.');
          const sections = recipe.artwork.groups.map(group => keep(new CrossSection(group.contours.map(contour =>
            contour.map(([x,y]) => [x * sx * (shape.mirrored ? -1 : 1), y * sy])),group.rule)));
          let section = keep(CrossSection.union(sections));
          const clearance = num(shape.radius, label);
          if (clearance) section = keep(section.offset(clearance,'Round',2,32));
          solid = keep(section.extrude(sz));
        } else if (shape.kind === 'loft') {
          solid=keep(buildLoft(wasm,shape,[sx,sy,sz],num,label));
        } else if (shape.kind === 'revolve') {
          const points = shape.profile.map((point, i) => [num(point.r, `${label}, outline point ${i + 1}`), num(point.z, `${label}, outline point ${i + 1}`)]);
          if (points.length < 2) throw new Error(`${label}: a turned shape needs at least two outline points.`);
          if (points.some(([r]) => r < 0)) throw new Error(`${label}: profile radii must be nonnegative.`);
          const curve = smoothProfile(points, 8, ordered), wall = Math.max(0, num(shape.radius, label));
          const outline = revolveOutline(curve, wall);
          const section = keep(new CrossSection([outline], 'NonZero'));
          let turned = keep(Manifold.revolve(section, copies > 20 ? 48 : 128));
          const override = shape.op !== 'cut' ? latticeByPart['p' + partIndex] : null;
          const lattice = override || shape.lattice;
          const around = Math.round(num(lattice?.around ?? 0, label));
          if (around >= 6 && wall > 0) {
            const cutters = latticeCutters(Manifold, curve, wall, Math.min(around, 72),
              Math.max(1.2, num(lattice.strut, label)), Math.max(2, num(lattice.margin, label)), keep);
            if (override && !cutters.length) throw new Error('The solid borders leave no room for lattice openings.');
            if (cutters.length) turned = keep(turned.subtract(keep(Manifold.union(cutters))));
          }
          solid = keep(turned.scale([sx, sy, sz]));
          if (styled && shape.op === "add") {
            solid = keep(manifoldFromVertices(wasm,styleImportedMesh(meshVertices(solid.getMesh()),style,protection.fixedBottom,protection.fixedTop)));
          }
        } else if (shape.kind === 'box') {
          const radius = Math.max(0, Math.min(num(shape.radius, label), sx / 2 - .01, sy / 2 - .01));
          if (radius > .05) {
            const square = keep(CrossSection.square([sx, sy], true));
            const inset = keep(square.offset(-radius, 'Miter'));
            const rounded = keep(inset.offset(radius, 'Round', 2, 32));
            solid = keep(rounded.extrude(sz));
          } else {
            solid = keep(keep(Manifold.cube([sx, sy, sz], true)).translate([0, 0, sz / 2]));
          }
        } else if (shape.kind === 'cylinder') {
          solid = keep(keep(Manifold.cylinder(sz, .5, .5, segments)).scale([sx, sy, 1]));
        } else if (shape.kind === 'cone') {
          const top = Math.max(0, sy);
          solid = keep(Manifold.cylinder(sz, sx / 2, top / 2, segments));
        } else if (shape.kind === 'sphere') {
          solid = keep(keep(Manifold.sphere(.5, segments)).scale([sx, sy, sz]));
        } else {
          const profile = keep(new CrossSection([[-sx / 2, 0], [sx / 2, 0], [-sx / 2, sz]]));
          solid = keep(keep(keep(profile.extrude(sy, 0, 0, 1, true)).rotate([90, 0, 0])));
        }
        const rotation = ['x', 'y', 'z'].map(axis => num(shape.rotate[axis], label));
        if (rotation.some(Boolean)) solid = keep(solid.rotate(rotation));
        const anchor = ['x', 'y', 'z'].map(axis => num(shape.at[axis], label));
        const placed = [];
        for (let i = 0; i < counts[0]; i++) for (let j = 0; j < counts[1]; j++) for (let k = 0; k < counts[2]; k++) {
          const translated=keep(solid.translate([anchor[0]+i*steps[0],anchor[1]+j*steps[1],anchor[2]+k*steps[2]]));
          for(let r=0;r<radialCount;r++)placed.push(r?keep(keep(keep(translated.translate(center.map(v=>-v))).rotate([0,0,r*radialStep])).translate(center)):translated);
        }
        if (solid.isEmpty() || solid.status() !== 'NoError') throw new Error(`${label}: could not create a solid.`);
        if (ordered && shape.op === 'cut') {
          flushAdds();
          if (!body) throw new Error(`${label}: add material before cutting it.`);
          body = keep(body.subtract(keep(Manifold.union(placed))));
        } else if (shape.op === 'blend' && adds.length) {
          // A smooth, filled transition (convex hull) from the shape before into this one.
          adds.push(keep(Manifold.hull([adds.pop(), ...placed])));
        } else {
          if (ordered && shape.op === 'blend') throw new Error(`${label}: blend needs a preceding additive shape.`);
          (shape.op === 'cut' ? cuts : adds).push(...placed);
        }
      });
      flushAdds();
      if (body && cuts.length) body = keep(body.subtract(keep(Manifold.union(cuts))));
      if (!body || body.isEmpty() || body.status() !== 'NoError') throw new Error(`${part.name}: no valid solid remains after the operations.`);
      // Pieces that don't touch the rest print as loose bits (or in mid-air), so count them.
      const pieces = body.decompose().map(piece => {
        keep(piece);
        const box = piece.boundingBox();
        return {volume: piece.volume(), min: Array.from(box.min), max: Array.from(box.max)};
      }).filter(piece => piece.volume > .5);
      const floor = Math.min(...pieces.map(piece => piece.min[2]));
      const checks=(part.checks||[]).map(check=>{
        const point=['x','y','z'].map(axis=>num(check.point[axis],check.label)),size=num(check.size,check.label);
        if(size<=0||size>10)throw new Error(`${check.label}: check size must be greater than 0 and at most 10 mm.`);
        const probe=keep(keep(Manifold.cube([size,size,size],true)).translate(point)),intersection=keep(Manifold.intersection([body,probe])),fraction=intersection.volume()/(size**3);
        return {label:check.label,expect:check.expect,passed:check.expect==='solid'?fraction>=.99:fraction<=.01};
      });
      const vertices = meshVertices(body.getMesh());
      return {name: part.name, checks, recipeIndex:partIndex, vertices: styled && !hasTurned && recipe.parts.length===1 ? styleImportedMesh(vertices,style,protection.fixedBottom,protection.fixedTop) : vertices, volume: body.volume(),
        pieces: pieces.length, floating: pieces.filter(piece => piece.min[2] > floor + .5).length,
        pieceBoxes: pieces.map(piece => ({min: piece.min.map(v => +v.toFixed(1)), max: piece.max.map(v => +v.toFixed(1))}))};
    });
    if (!parts.length) throw new Error('Nothing solid is left after the cuts. Try smaller holes.');
    return parts;
  } finally {
    for (const item of trash) { try { item.delete(); } catch {} }
  }
}

/* Move a part so it sits on the bed (Z = 0) and is centred in X/Y, for export and per-part views. */
function restOnBed(vertices) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < vertices.length; i++) {
    const axis = i % 3;
    min[axis] = Math.min(min[axis], vertices[i]); max[axis] = Math.max(max[axis], vertices[i]);
  }
  const shift = [-(min[0] + max[0]) / 2, -(min[1] + max[1]) / 2, -min[2]];
  return vertices.map((value, i) => value + shift[i % 3]);
}

/* ---------- Starter library: works everywhere, even without Claude ---------- */
const rp = (kind, op, size, at = [0, 0, 0], extra = {}) => ({
  kind, op, size: {x: size[0], y: size[1], z: size[2]}, at: {x: at[0], y: at[1], z: at[2]},
  rotate: {x: extra.rotate?.[0] ?? 0, y: extra.rotate?.[1] ?? 0, z: extra.rotate?.[2] ?? 0},
  radius: extra.radius ?? 0,
  profile: (extra.profile || []).map(([r, z]) => ({r, z})),
  lattice: {around: extra.lattice?.[0] ?? 0, strut: extra.lattice?.[1] ?? 2, margin: extra.lattice?.[2] ?? 6},
  repeat: {count: {x: extra.count?.[0] ?? 1, y: extra.count?.[1] ?? 1, z: extra.count?.[2] ?? 1},
    step: {x: extra.step?.[0] ?? 0, y: extra.step?.[1] ?? 0, z: extra.step?.[2] ?? 0}},
});
const stampHingeParams=[
  {key:'hinge',label:'Add pin hinge',value:0,min:0,max:1,unit:'count'},
  {key:'hinge_pin',label:'Pin diameter',value:3,min:2,max:3,unit:'mm'},
  {key:'hinge_gap',label:'Hinge clearance',value:.3,min:.2,max:.4,unit:'mm'},
];
const stampHingeRadius='min(plate,hinge_pin/2+hinge_gap+1.5)';
const stampHingeAxis='die_w/2+('+stampHingeRadius+')+1';
const stampKnuckleLength='(die_d-6-2*hinge_gap)/3';
function stampHingeShapes(recessed){
  const sign=recessed?-1:1;
  return (recessed?[1]:[0,2]).flatMap(index=>{
    const start=`-die_d/2+3+${index}*(${stampKnuckleLength}+hinge_gap)`;
    const x=`${sign}*(${stampHingeAxis})`,center=`${start}+(${stampKnuckleLength})/2`;
    return [
      rp('box','add',[`(${stampHingeRadius}+3)*hinge`,stampKnuckleLength,'plate'],[`${sign}*(die_w/2+(${stampHingeRadius})/2-.5)`,center,0]),
      rp('cylinder','add',[`2*(${stampHingeRadius})`,`2*(${stampHingeRadius})`,`(${stampKnuckleLength})*hinge`],[x,start,'plate'],{rotate:[-90,0,0]}),
      rp('cylinder','cut',['hinge_pin+2*hinge_gap','hinge_pin+2*hinge_gap',`(${stampKnuckleLength}+1)*hinge`],[x,`${start}-.5`,'plate'],{rotate:[-90,0,0]}),
    ];
  });
}
function withStampHinge(recipe){
  if(recipe.name!=='Embossing stamp'||recipe.params.some(param=>param.key==='hinge')||recipe.parts.length!==2||recipe.parts[0].name!=='Raised die'||recipe.parts[1].name!=='Recessed die'||!['die_w','die_d','plate'].every(key=>recipe.params.some(param=>param.key===key)))return recipe;
  return cleanRecipe({...recipe,params:[...recipe.params,...stampHingeParams],parts:recipe.parts.map((part,index)=>({...part,shapes:[...part.shapes,...stampHingeShapes(index===1)]}))});
}
function stampHingePose(vertices,scope,angle){
  const axis=recipeEval(stampHingeAxis,scope),center=scope.plate;
  const cosine=Math.cos(angle*Math.PI/180),sine=Math.sin(angle*Math.PI/180);
  const result=new Float32Array(vertices.length);
  for(let i=0;i<vertices.length;i+=3){
    const x=-vertices[i]-axis,z=center-vertices[i+2];
    result[i]=axis+x*cosine+z*sine;result[i+1]=vertices[i+1];result[i+2]=center-x*sine+z*cosine;
  }
  return result;
}

// Build both faces from the same features. Flip the recess and offset each
// contour so the raised design fits when the dies face one another.
function embossingDie(recessed) {
  const blank = rp('box', 'add', ['die_w', 'die_d', 'plate'], [0, 0, 0], {radius: 3});
  const operation = recessed ? 'cut' : 'add';
  const height = recessed ? 'relief + depth_gap + 0.02' : 'relief + 0.02';
  const bottom = recessed ? 'plate - relief - depth_gap' : 'plate - 0.02';
  const arms = [-45, 45].map(angle => rp('box', operation, [
    recessed ? '16 + 2 * clearance' : 16,
    recessed ? '2.8 + 2 * clearance' : 2.8, height,
  ], [0, 0, bottom], {rotate: [0, 0, angle], radius: recessed ? '1 + clearance' : 1}));
  const dot = recessed ? '2.8 + 2 * clearance' : 2.8;
  return [blank, ...arms, rp('cylinder', operation, [dot, dot, height], [recessed ? -9 : 9, 7, bottom]), ...stampHingeShapes(recessed)];
}

const lampBayonet='max(0,1-abs(connection-1))';
const lampScrew='max(0,1-abs(connection-2))';
const lampMagnet='max(0,1-abs(connection-3))';
const lampPuck='floor(fitting/4)';
const lampHub='ring+14+14*min(1,connection)';
const lampBore='ring+(12+2*clearance)*('+lampBayonet+')+(6+2*clearance)*('+lampPuck+')*(1-('+lampBayonet+'))';
const lampTop='max(neck_d,(ring+28)*max(min(1,connection),'+lampPuck+'))';
const lampMountR='ring/2+9';
const lampShadeX='shade_d+30';
const lampBaseLugs=[0,120,240].map(angle=>rp('box','add',
  [5,8,'3*('+lampBayonet+')'],['(ring/2+7)*cos('+angle+')','(ring/2+7)*sin('+angle+')','base_h+5'],{rotate:[0,0,angle]}));
const lampBayonetSlots=[0,120,240].flatMap(angle=>[
  rp('box','cut',['7+2*clearance','8+2*clearance','(9+clearance)*('+lampBayonet+')'],
    [lampShadeX+'+(ring/2+8)*cos('+angle+')','(ring/2+8)*sin('+angle+')',-0.1],{rotate:[0,0,angle]}),
  ...[0,5,10,15,20,25].map(delta=>rp('box','cut',['7+2*clearance','8+2*clearance','(3+2*clearance)*('+lampBayonet+')'],
    [lampShadeX+'+(ring/2+8)*cos('+(angle+delta)+')','(ring/2+8)*sin('+(angle+delta)+')','5-clearance'],{rotate:[0,0,angle+delta]}))
]);
const lampBaseFasteners=[0,120,240].flatMap(angle=>[
  rp('cylinder','cut',['insert_d','insert_d','(insert_depth+.1)*('+lampScrew+')'],
    [lampMountR+'*cos('+angle+')',lampMountR+'*sin('+angle+')','base_h-insert_depth']),
  rp('cylinder','cut',['magnet_d+clearance','magnet_d+clearance','(magnet_depth+.1)*('+lampMagnet+')'],
    [lampMountR+'*cos('+angle+')',lampMountR+'*sin('+angle+')','base_h-magnet_depth'])
]);
const lampShadeFasteners=[0,120,240].flatMap(angle=>[
  rp('cylinder','cut',[3.4,3.4,'12*('+lampScrew+')'],
    [lampShadeX+'+('+lampMountR+')*cos('+angle+')',lampMountR+'*sin('+angle+')',-.1]),
  rp('cylinder','cut',['magnet_d+clearance','magnet_d+clearance','(magnet_depth+.1)*('+lampMagnet+')'],
    [lampShadeX+'+('+lampMountR+')*cos('+angle+')',lampMountR+'*sin('+angle+')',-.1])
]);
function solidStarter(name,kind,depthLabel='Depth'){
  return {solid:true,terms:new RegExp('^(?:a |an )?'+name.toLowerCase()+'[.]?$','i'),recipe:{
    name,summary:'Start with a simple solid, then join, cut or intersect other shapes.',
    how_to_print:'Check print readiness after adding your features.',warnings:[],
    params:[
      {key:'solid_w',label:kind==='cone'?'Base diameter':'Width',unit:'mm',value:50,min:2,max:250},
      {key:'solid_d',label:depthLabel,unit:'mm',value:kind==='cone'?22:50,min:2,max:250},
      {key:'solid_h',label:'Height',unit:'mm',value:30,min:2,max:250}
    ],
    parts:[{name:'Solid',shapes:[rp(kind,'add',['solid_w','solid_d','solid_h'])]}]
  }};
}
const starterRecipes = {
  'solid-box':solidStarter('Solid box','box'),
  'solid-cylinder':solidStarter('Solid cylinder','cylinder'),
  'solid-sphere':solidStarter('Solid ellipsoid','sphere'),
  'solid-cone':solidStarter('Tapered solid','cone','Top diameter'),
  stamp: {
    terms: /^(?:a |an )?(?:two[- ]part )?(?:paper )?(?:embossing stamp|embossing dies|embossing die|stamp)\.?$/i,
    recipe: {
      name: 'Embossing stamp',
      summary: 'A raised mark and a mirrored recess. Both faces share the same dimensions and relief settings.',
      how_to_print: 'Slice both dies flat with the working faces up and supports off. To emboss, flip the recessed die over, align the edges, and test on scrap paper.',
      params: [
        {key: 'die_w', label: 'Die width', value: 36, min: 28, max: 95, unit: 'mm'},
        {key: 'die_d', label: 'Die depth', value: 30, min: 24, max: 95, unit: 'mm'},
        {key: 'plate', label: 'Plate thickness', value: 4, min: 3, max: 10, unit: 'mm'},
        {key: 'relief', label: 'Relief height', value: .8, min: .4, max: 1.6, unit: 'mm'},
        {key: 'clearance', label: 'Side clearance per edge', value: .3, min: .2, max: .8, unit: 'mm'},
        {key: 'depth_gap', label: 'Extra recess depth', value: .25, min: .15, max: .6, unit: 'mm'},
        ...stampHingeParams,
      ],
      parts: [
        {name: 'Raised die', shapes: embossingDie(false)},
        {name: 'Recessed die', shapes: embossingDie(true)},
      ],
    },
  },
  mushroom: {
    retired: true, // Geometry study, with no engineered join or bulb mount.
    terms: /\b(?:mushroom|toadstool)(?:\s+lamp)?\b/,
    recipe: {
      name: 'Mushroom · Low dome', color: '#d74752',
      summary: 'A wide pierced cap and a short rounded stem, supplied as separate editable parts.',
      how_to_print: 'Review the cap’s overhangs and slice both parts before printing.',
      warnings: ['Unpowered geometry prototype. There is no engineered join or verified bulb mount.'],
      params: [
        {key:'cap_w', label:'Cap width', value:182, min:135, max:220, unit:'mm'},
        {key:'cap_h', label:'Cap height', value:43, min:35, max:85, unit:'mm'},
        {key:'stem_w', label:'Stem width', value:118, min:85, max:145, unit:'mm'},
        {key:'stem_h', label:'Stem height', value:62, min:40, max:95, unit:'mm'},
        {key:'holes', label:'Diamonds around cap', value:30, min:0, max:42, unit:'count'},
      ],
      parts: [
        {name:'Cap', shapes:[rp('revolve','add',[1,1,1],[0,0,0],{radius:2,lattice:['holes',2,7],profile:[
          ['cap_w*.5',0],['cap_w*.5','cap_h*.116'],['cap_w*.4725','cap_h*.326'],
          ['cap_w*.412','cap_h*.558'],['cap_w*.341','cap_h*.744'],['cap_w*.247','cap_h*.884'],
          ['cap_w*.165','cap_h*.953'],['cap_w*.0824','cap_h']
        ]})]},
        {name:'Stem', shapes:[rp('revolve','add',[1,1,1],['(cap_w+stem_w)/2+15',0,0],{radius:2,profile:[
          ['stem_w*.398',0],['stem_w*.458','stem_h*.065'],['stem_w*.5','stem_h*.26'],
          ['stem_w*.5','stem_h*.55'],['stem_w*.475','stem_h*.774'],['stem_w*.398','stem_h*.95'],
          ['stem_w*.33','stem_h']
        ]})]},
      ],
    },
  },
  lamp: {
    terms: /\b(table\s*|desk\s*|bedside\s*|night\s*)?lamps?\b|\blamp\s*shades?\b|\be(?:26|27|12|14)\b|\bled puck\b/,
    recipe: {
      name: 'Table lamp', color: '#f3e7d3',
      summary: 'A compact pedestal and open-top tapered shade with a separate, adjustable socket mounting ring.',
      how_to_print: 'Print the base upright and shade wide end down. Check overhangs at the chosen connection and use a fitting test before the full print.',
      warnings: ['Use an LED bulb only: PLA softens near hot incandescent bulbs.',
        'Measure your actual socket ring, puck and fasteners. Test the printed connection before use; the ring size is adjustable.'],
      params: [
        {key: 'base_d', label: 'Base width', value: 120, min: 80, max: 200, unit: 'mm'},
        {key: 'base_h', label: 'Base height', value: 85, min: 45, max: 160, unit: 'mm'},
        {key: 'neck_d', label: 'Neck width', value: 34, min: 24, max: 60, unit: 'mm'},
        {key: 'shade_d', label: 'Shade width', value: 180, min: 120, max: 240, unit: 'mm'},
        {key: 'shade_h', label: 'Shade height', value: 135, min: 80, max: 220, unit: 'mm'},
        {key: 'wall', label: 'Shade wall', value: 1.6, min: 1.2, max: 3, unit: 'mm'},
        {key: 'pipe', label: 'Pipe hole', value: 10.5, min: 8, max: 14, unit: 'mm'},
        {key: 'ring', label: 'Shade ring hole', value: 40, min: 20, max: 72, unit: 'mm'},
        {key:'fitting',label:'Light fitting',value:1,min:0,max:4,unit:'count'},
        {key:'connection',label:'Base connection',value:0,min:0,max:3,unit:'count'},
        {key:'clearance',label:'Fit clearance',value:.35,min:.15,max:1,unit:'mm'},
        {key:'insert_d',label:'Heat-set pilot hole',value:4.2,min:3.5,max:5.5,unit:'mm'},
        {key:'insert_depth',label:'Insert depth',value:5,min:3,max:7,unit:'mm'},
        {key:'magnet_d',label:'Magnet diameter',value:6,min:4,max:8,unit:'mm'},
        {key:'magnet_depth',label:'Magnet thickness',value:3,min:2,max:4,unit:'mm'},
      ],
      parts: [
        {name: 'Base', shapes: [
          rp('revolve', 'add', [1, 1, 1], [0, 0, 0], {profile: [
            ['base_d * .49', 0], ['base_d / 2', 3], ['base_d / 2', 8], ['base_d * .46', 12],
            ['base_d * .32', 'base_h * .28'], ['('+lampTop+')*.52', 'base_h * .55'], ['('+lampTop+')/2', 'base_h * .92'], ['('+lampTop+')/2', 'base_h']]}),
          rp('cylinder','add',['ring+12','ring+12','10*('+lampBayonet+')'],[0,0,'base_h-.1']),
          ...lampBaseLugs,
          rp('cylinder','cut',['ring','ring','12*('+lampBayonet+')'],[0,0,'base_h-.1']),
          rp('cylinder','add',['ring+6','ring+6','5*('+lampPuck+')'],[0,0,'base_h-.1']),
          rp('cylinder','cut',['ring+clearance','ring+clearance','5.1*('+lampPuck+')'],[0,0,'base_h']),
          ...lampBaseFasteners,
          rp('cylinder', 'cut', ['pipe', 'pipe', 'base_h + 2'], [0, 0, -1]),
          // Cord channel: a diamond (prints without supports) from the centre out the back.
          rp('box', 'cut', [7, 7, 'base_d / 2 + 2'], [0, 0, 9], {rotate: [-90, 45, 0]}),
          // Tapered underside cavity gives access to the wiring and mounting nut.
          rp('cone','cut',['base_d*.72','max(pipe+8,neck_d*.4)','base_h*.60'],[0,0,-.1]),
        ]},
        {name: 'Shade', shapes: [
          rp('revolve', 'add', [1, 1, 1], ['shade_d + 30', 0, 0], {radius: 'wall', profile: [
            ['shade_d / 2', 0], ['shade_d * .46', 'shade_h * .25'], ['shade_d * .42', 'shade_h * .5'],
            ['shade_d * .38', 'shade_h * .75'], ['shade_d * .34', 'shade_h']]}),
          rp('cylinder', 'add', [lampHub,lampHub,'4+6*min(1,connection)'], [lampShadeX, 0, 0]),
          ...[0,90].map(angle=>rp('box', 'add', ['shade_d - wall*.5', 6, 4], ['shade_d + 30',0,0], {rotate:[0,0,angle]})),
          rp('cylinder', 'cut', [lampBore,lampBore,12], [lampShadeX,0,-1]),
          ...lampBayonetSlots,
          ...lampShadeFasteners,
        ]},
      ],
    },
  },
  pegboard: {
    terms: /\b(peg\s*-?\s*boards?|pegs?\s*panel|perforated\s*(board|panel)|tool\s*wall)\b/,
    recipe: {
      name: 'Pegboard panel', color: '#91cbb9',
      summary: 'A flat panel with a grid of peg holes and four screw holes with spacers behind them.',
      how_to_print: 'Prints flat, no supports. Screw it to the wall through the corner holes; the spacers leave room for pegs.',
      warnings: [],
      params: [
        {key: 'board_w', label: 'Width', value: 200, min: 60, max: 400, unit: 'mm'},
        {key: 'board_h', label: 'Height', value: 150, min: 60, max: 400, unit: 'mm'},
        {key: 'thick', label: 'Thickness', value: 5, min: 3, max: 12, unit: 'mm'},
        {key: 'hole', label: 'Peg hole', value: 6.4, min: 3, max: 12, unit: 'mm'},
        {key: 'pitch', label: 'Hole spacing', value: 25.4, min: 12, max: 50, unit: 'mm'},
        {key: 'spacer', label: 'Wall gap', value: 8, min: 0, max: 20, unit: 'mm'},
      ],
      parts: [{name: 'Panel', shapes: [
        rp('box', 'add', ['board_w', 'board_h', 'thick'], [0, 0, 0], {radius: 4}),
        rp('cylinder', 'add', [14, 14, 'spacer'], ['-(board_w / 2 - 12)', '-(board_h / 2 - 12)', 'thick'], {count: [2, 2, 1], step: ['board_w - 24', 'board_h - 24', 0]}),
        rp('cylinder', 'cut', ['hole', 'hole', 'thick + 2'],
          ['-(floor((board_w - 36) / pitch)) * pitch / 2', '-(floor((board_h - 36) / pitch)) * pitch / 2', -1],
          {count: ['floor((board_w - 36) / pitch) + 1', 'floor((board_h - 36) / pitch) + 1', 1], step: ['pitch', 'pitch', 0]}),
        rp('cylinder', 'cut', [4.5, 4.5, 'thick + spacer + 2'], ['-(board_w / 2 - 12)', '-(board_h / 2 - 12)', -1], {count: [2, 2, 1], step: ['board_w - 24', 'board_h - 24', 0]}),
      ]}],
    },
  },
  'phone-stand': {
    terms: /\b(phone|tablet|ipad)\s*(stand|holder|dock)\b/,
    recipe: {
      name: 'Phone stand', color: '#bba5ef',
      summary: 'A stable base, leaning backrest and raised phone cradle with a central charging cable opening.',
      how_to_print: 'Print on its base. Measure the phone with its case and the charging plug. Adjust the raised cradle height to provide room for the plug and cable.',
      warnings: [],
      params: [
        {key: 'width', label: 'Width', value: 80, min: 50, max: 220, unit: 'mm'},
        {key: 'depth', label: 'Base depth', value: 90, min: 60, max: 160, unit: 'mm'},
        {key: 'lean', label: 'Lean back', value: 25, min: 10, max: 45, unit: 'deg'},
        {key: 'back', label: 'Back height', value: 95, min: 50, max: 160, unit: 'mm'},
        {key: 'slot', label: 'Phone thickness', value: 13, min: 6, max: 30, unit: 'mm'},
        {key: 'thick', label: 'Thickness', value: 5, min: 3, max: 10, unit: 'mm'},
        {key: 'seat_h', label: 'Charging clearance height', value: 18, min: 12, max: 26, unit: 'mm'},
        {key: 'cable_gap', label: 'Charging opening width', value: 18, min: 12, max: 26, unit: 'mm'},
      ],
      parts: [{name: 'Stand', shapes: [
        rp('box', 'add', ['width', 'depth', 'thick'], [0, 0, 0], {radius: 3}),
        rp('box', 'add', ['width', 'thick', 'back'], [0, 'max(-depth / 2 + slot + thick * 2 + 4, depth / 2 - back * sin(lean) - thick)', 'thick / 2'], {rotate: ['-lean', 0, 0]}),
        rp('box', 'add', ['width', 'thick', 'seat_h+10'], [0, 'max(-depth / 2 + slot + thick * 2 + 4, depth / 2 - back * sin(lean) - thick) - slot - thick', 'thick'], {radius: 1}),
        rp('box', 'add', ['(width-min(cable_gap,width*.55))/2','slot+thick+seat_h*tan(lean)','seat_h'],
          ['-(width+min(cable_gap,width*.55))/4','max(-depth/2+slot+thick*2+4,depth/2-back*sin(lean)-thick)+(seat_h*tan(lean)-slot)/2-thick/2','thick'],
          {count:[2,1,1],step:['(width+min(cable_gap,width*.55))/2',0,0]}),
        rp('box', 'cut', ['min(cable_gap,width*.55)', 'thick+2', 'seat_h+12'], [0, 'max(-depth / 2 + slot + thick * 2 + 4, depth / 2 - back * sin(lean) - thick) - slot - thick', 'thick-.02'], {radius: 1}),
      ]}],
    },
  },
  bracket: {
    terms: /\b(shelf\s*)?brackets?\b|\bshelf\s*support\b/,
    recipe: {
      name: 'Shelf bracket', color: '#4d4654',
      summary: 'An L bracket with a diagonal brace and screw holes on both arms.',
      how_to_print: 'Print on its side to keep the arms in the layer plane. Test the intended fasteners and load before relying on the bracket.',
      warnings: [],
      params: [
        {key: 'arm', label: 'Shelf arm', value: 100, min: 40, max: 200, unit: 'mm'},
        {key: 'drop', label: 'Wall arm', value: 100, min: 40, max: 200, unit: 'mm'},
        {key: 'width', label: 'Width', value: 22, min: 12, max: 60, unit: 'mm'},
        {key: 'thick', label: 'Thickness', value: 6, min: 4, max: 14, unit: 'mm'},
        {key: 'screw', label: 'Screw hole', value: 4.5, min: 3, max: 8, unit: 'mm'},
      ],
      parts: [{name: 'Bracket', shapes: [
        rp('box', 'add', ['arm', 'thick', 'width'], ['arm / 2', 'thick / 2', 0]),
        rp('box', 'add', ['thick', 'drop', 'width'], ['thick / 2', 'drop / 2', 0]),
        rp('wedge', 'add', ['arm * 0.6', 'width', 'drop * 0.6'], ['thick + arm * 0.3', 'thick', 'width / 2'], {rotate: [-90, 0, 0]}),
        // Diamond-shaped screw holes print sideways without supports.
        rp('box', 'cut', ['screw * 0.75', 'screw * 0.75', 'thick + 2'], ['arm * 0.75', -1, 'width / 2'], {rotate: [-90, 45, 0]}),
        rp('box', 'cut', ['screw * 0.75', 'screw * 0.75', 'thick + 2'], [-1, 'drop * 0.75', 'width / 2'], {rotate: [90, 45, 90]}),
      ]}],
    },
  },
  'cable-clip': {
    terms: /\b(cable|cord|wire)\s*(clips?|holders?|organi[sz]er)\b/,
    recipe: {
      name: 'Cable clips', color: '#f5a06b',
      summary: 'A row of open loops that hold cables to the edge of a desk or a wall.',
      how_to_print: 'Print flat with the openings facing up. Mount the solid base with suitable adhesive tape.',
      warnings: [],
      params: [
        {key: 'cables', label: 'Cables', value: 4, min: 1, max: 10, unit: 'count'},
        {key: 'cable', label: 'Cable size', value: 6, min: 3, max: 14, unit: 'mm'},
        {key: 'wall', label: 'Wall', value: 2.4, min: 1.6, max: 4, unit: 'mm'},
        {key: 'length', label: 'Clip length', value: 14, min: 8, max: 40, unit: 'mm'},
      ],
      parts: [{name: 'Clip', shapes: [
        rp('box', 'add', ['cables * (cable + wall * 2) + wall * 2', 'length', 'wall'], [0, 0, 0], {radius: 2}),
        rp('cylinder', 'add', ['cable + wall * 2', 'cable + wall * 2', 'length'], ['-(cables - 1) * (cable + wall * 2) / 2', 'length / 2', 'cable / 2 + wall'], {rotate: [90, 0, 0], count: ['cables', 1, 1], step: ['cable + wall * 2', 0, 0]}),
        rp('cylinder', 'cut', ['cable', 'cable', 'length + 2'], ['-(cables - 1) * (cable + wall * 2) / 2', 'length / 2 + 1', 'cable / 2 + wall'], {rotate: [90, 0, 0], count: ['cables', 1, 1], step: ['cable + wall * 2', 0, 0]}),
        rp('box', 'cut', ['cable * 0.7', 'length + 2', 'cable'], ['-(cables - 1) * (cable + wall * 2) / 2', 0, 'cable / 2 + wall'], {count: ['cables', 1, 1], step: ['cable + wall * 2', 0, 0]}),
      ]}],
    },
  },
  'drawer-organizer': {
    terms: /\b(?:drawer|compartment)\s+(?:organi[sz]ers?|dividers?|trays?)\b/,
    recipe: {
      name: 'Drawer organizer', color: '#91cbb9',
      summary: 'A low, rounded organizer with adjustable compartments for desk supplies, hardware or jewelry.',
      how_to_print: 'Print flat, open side up, with supports off. Measure the inside of your drawer first and allow a little room to lift the organizer out.',
      params: [
        {key:'width',label:'Outside width',value:150,min:90,max:240,unit:'mm'},
        {key:'depth',label:'Outside depth',value:105,min:65,max:240,unit:'mm'},
        {key:'height',label:'Outside height',value:28,min:15,max:70,unit:'mm'},
        {key:'columns',label:'Columns',value:3,min:1,max:4,unit:'count'},
        {key:'rows',label:'Rows',value:2,min:1,max:3,unit:'count'},
        {key:'wall',label:'Wall and divider thickness',value:2.4,min:2,max:3.5,unit:'mm'},
        {key:'base_t',label:'Floor thickness',value:3,min:2,max:5,unit:'mm'},
      ],
      parts:[{name:'Organizer',shapes:[
        rp('box','add',['width','depth','height'],[0,0,0],{radius:5}),
        rp('box','cut',['(width-wall*(columns+1))/columns','(depth-wall*(rows+1))/rows','height-base_t+1'],
          ['-width/2+wall+(width-wall*(columns+1))/columns/2','-depth/2+wall+(depth-wall*(rows+1))/rows/2','base_t'],
          {radius:3,count:['columns','rows',1],step:['(width-wall)/columns','(depth-wall)/rows',0]}),
      ]}],
    },
  },
  'desk-grommet': {
    terms: /\b(?:(?:desk|cable|cord|wire)\s+)?(?:grommets?|cable pass[- ]through)\b/,
    recipe: {
      name:'Desk cable grommet',color:'#4d4654',
      summary:'A flanged sleeve for an existing desk cable hole, sized from its measured diameter.',
      how_to_print:'Print with the flange flat on the bed. Flip it over for installation, so the flange sits on top of the desk. Check your largest cable plug passes through the opening and test the sleeve fit.',
      params:[
        {key:'hole_d',label:'Measured desk hole diameter',value:60,min:30,max:100,unit:'mm'},
        {key:'clearance',label:'Radial fit clearance',value:.3,min:.15,max:1.2,unit:'mm'},
        {key:'wall',label:'Sleeve wall',value:2.4,min:1.8,max:4,unit:'mm'},
        {key:'length',label:'Sleeve depth',value:18,min:6,max:50,unit:'mm'},
        {key:'lip',label:'Flange overlap',value:5,min:3,max:10,unit:'mm'},
      ],
      parts:[{name:'Grommet',shapes:[
        rp('cylinder','add',['hole_d+lip*2','hole_d+lip*2',3]),
        rp('cylinder','add',['hole_d-clearance*2','hole_d-clearance*2','length+.1'],[0,0,2.9]),
        rp('cylinder','cut',['hole_d-2*(clearance+wall)','hole_d-2*(clearance+wall)','length+5'],[0,0,-1]),
      ]}],
    },
  },
  'soap-rest': {
    terms:/\bsoap\s+(?:rest|dish|tray|holder)\b/,
    recipe:{
      name:'Draining soap rest',color:'#849cf0',
      summary:'A rounded soap rest with drainage slots and raised ribs that keep the bar above the wet surface.',
      how_to_print:'Print flat, ribs facing up, without supports. Place over a draining sink ledge. Wash the rest regularly and choose a material suitable for your intended environment.',
      params:[
        {key:'width',label:'Width',value:105,min:75,max:160,unit:'mm'},
        {key:'depth',label:'Depth',value:80,min:55,max:130,unit:'mm'},
        {key:'base_t',label:'Base thickness',value:3,min:2.4,max:6,unit:'mm'},
        {key:'slots',label:'Drainage slots',value:5,min:3,max:8,unit:'count'},
        {key:'ridge',label:'Rib height',value:3,min:2,max:6,unit:'mm'},
      ],
      parts:[{name:'Soap rest',shapes:[
        rp('box','add',['width','depth','base_t'],[0,0,0],{radius:8}),
        rp('box','add',[3,'depth-12','ridge+.1'],['-(width-20)/2+(width-20)/2/(slots-1)',0,'base_t-.1'],{radius:1.4,count:['slots-1',1,1],step:['(width-20)/(slots-1)',0,0]}),
        rp('box','cut',['min(5,(width-20)/(slots-1)-4)','depth-18','base_t+ridge+2'],['-(width-20)/2',0,-1],{radius:2,count:['slots',1,1],step:['(width-20)/(slots-1)',0,0]}),
      ]}],
    },
  },
  'bit-organizer': {
    terms:/\b(?:(?:driver|drill|hex|tool|screwdriver)\s+)?bits?\s+(?:organi[sz]ers?|holders?|racks?|blocks?)\b/,
    recipe:{
      name:'Bit organizer',color:'#f5a06b',
      summary:'A bench-top holder with adjustable round pockets for driver bits or small tools.',
      how_to_print:'Print flat with the pockets facing up, supports off. Measure across the widest part of your bits. Adjust Pocket diameter for a slip fit and keep pockets shallow enough for easy removal.',
      params:[
        {key:'columns',label:'Columns',value:8,min:3,max:11,unit:'count'},
        {key:'rows',label:'Rows',value:2,min:1,max:4,unit:'count'},
        {key:'bore',label:'Pocket diameter',value:7.6,min:5,max:13,unit:'mm'},
        {key:'socket_depth',label:'Pocket depth',value:12,min:6,max:20,unit:'mm'},
        {key:'spacing',label:'Between-pocket material',value:5,min:3,max:8,unit:'mm'},
      ],
      parts:[{name:'Bit holder',shapes:[
        rp('box','add',['columns*(bore+spacing)+4','rows*(bore+spacing)+4','socket_depth+3'],[0,0,0],{radius:4}),
        rp('cylinder','cut',['bore','bore','socket_depth+1'],['-(columns-1)*(bore+spacing)/2','-(rows-1)*(bore+spacing)/2',3],{count:['columns','rows',1],step:['bore+spacing','bore+spacing',0]}),
      ]}],
    },
  },
  'tile-rack': {
    retired: true, // A loose press fit does not securely retain load-bearing tiles.
    terms: /\b(?:tile|colou?r[\s-]*block|modular|grid)\s*(?:key\s*)?(?:racks?|rails?|hooks?|holders?|organi[sz]ers?)\b|\bkey\s*(?:racks?|holders?|organi[sz]ers?)\b/,
    recipe: {
      name: 'Tile key rack', color: '#e4523b',
      summary: 'A slim wall frame with square pockets. Press in tiles: plain colour blocks, rounded key hooks, and a little shelf.',
      how_to_print: 'Print each part separately, each in its own colour. The frame and tiles print on their backs; the shelf tile prints on its side so the ledge needs no supports. Print as many tiles of each kind as you have pockets, press them in, then screw the frame to the wall through the two holes.',
      warnings: ['Tiles are sized 0.3 mm smaller than the pockets on each side. If they’re loose on your printer, lower Clearance; if they won’t go in, raise it.'],
      params: [
        {key: 'slots', label: 'Pockets', value: 4, min: 2, max: 8, unit: 'count'},
        {key: 'tile', label: 'Tile size', value: 46, min: 30, max: 70, unit: 'mm'},
        {key: 'depth', label: 'Frame depth', value: 10, min: 8, max: 16, unit: 'mm'},
        {key: 'reach', label: 'Hook reach', value: 26, min: 16, max: 40, unit: 'mm'},
        {key: 'shelf_d', label: 'Shelf depth', value: 34, min: 20, max: 60, unit: 'mm'},
        {key: 'gap', label: 'Clearance', value: 0.3, min: 0.1, max: 0.6, unit: 'mm'},
      ],
      parts: [
        {name: 'Frame', shapes: [
          rp('box', 'add', ['slots * (tile + 3) + 3', 'tile + 6', 'depth'], [0, 0, 0], {radius: 3}),
          rp('box', 'cut', ['tile', 'tile', 'depth'], ['-(slots - 1) * (tile + 3) / 2', 0, 3], {radius: 1, count: ['slots', 1, 1], step: ['tile + 3', 0, 0]}),
          rp('cylinder', 'cut', [4.5, 4.5, 5], ['-(slots - 1) * (tile + 3) / 2', 0, -1], {count: [2, 1, 1], step: ['(slots - 1) * (tile + 3)', 0, 0]}),
          rp('cone', 'cut', [9.5, 4.5, 2.6], ['-(slots - 1) * (tile + 3) / 2', 0, 1.01], {count: [2, 1, 1], step: ['(slots - 1) * (tile + 3)', 0, 0]}),
        ]},
        {name: 'Tile', color:'#f6d47e', shapes: [
          rp('box', 'add', ['tile - gap * 2', 'tile - gap * 2', 'depth - 3'], [0, 0, 0], {radius: 1.5}),
        ]},
        {name: 'Hook tile', color:'#91cbb9', shapes: [
          rp('box', 'add', ['tile - gap * 2', 'tile - gap * 2', 'depth - 3'], [0, 0, 0], {radius: 1.5}),
          rp('cylinder', 'add', [14, 14, 'reach * 0.45'], [0, 'tile * 0.08', 'depth - 4']),
          rp('sphere', 'blend', [13, 13, 13], [0, 'tile * 0.08 + reach * 0.22', 'depth - 3 + reach - 6.5']),
        ]},
        {name: 'Shelf tile', color:'#bba5ef', shapes: [
          rp('box', 'add', ['depth - 3', 'tile - gap * 2', 'tile - gap * 2'], [0, 0, 0]),
          rp('box', 'add', ['shelf_d + 1', 3, 'tile - gap * 2'], ['(depth - 3) / 2 + shelf_d / 2 - 0.5', '-(tile - gap * 2) / 2 + 1.5', 0]),
          rp('box', 'add', [3, 9, 'tile - gap * 2'], ['(depth - 3) / 2 + shelf_d - 1.5', '-(tile - gap * 2) / 2 + 4.5', 0]),
        ]},
      ],
    },
  },
  'hook-rail': {
    retired: true, // The original slot and hook design has no verified retention.
    terms: /\b(?:hook\s*(?:rail|rack)|(?:coat|hat|towel|wall)\s*(?:rail|rack|hanger)|key\s*rail)\b/,
    recipe: {
      name: 'Modular hook rail', color: '#f25aab',
      summary: 'A wall rail with slots and separate hooks that slide in, so you can print as many hooks as you need.',
      how_to_print: 'Print the rail flat and each hook on its side. Hooks press into the slots; print as many as you need.',
      warnings: [],
      params: [
        {key: 'rail_len', label: 'Rail length', value: 240, min: 100, max: 350, unit: 'mm'},
        {key: 'rail_h', label: 'Rail height', value: 40, min: 30, max: 70, unit: 'mm'},
        {key: 'slots', label: 'Hook slots', value: 4, min: 1, max: 8, unit: 'count'},
        {key: 'reach', label: 'Hook reach', value: 45, min: 25, max: 90, unit: 'mm'},
        {key: 'thick', label: 'Thickness', value: 8, min: 6, max: 14, unit: 'mm'},
      ],
      parts: [
        {name: 'Rail', shapes: [
          rp('box', 'add', ['rail_len', 'rail_h', 'thick'], [0, 0, 0], {radius: 5}),
          rp('box', 'cut', [12.4, 'rail_h * 0.55', 'thick + 2'], ['-(slots - 1) * (rail_len - 50) / max(1, slots - 1) / 2', 0, -1], {count: ['slots', 1, 1], step: ['(rail_len - 50) / max(1, slots - 1)', 0, 0]}),
          rp('cylinder', 'cut', [4.5, 4.5, 'thick + 2'], ['-(rail_len / 2 - 12)', 0, -1], {count: [2, 1, 1], step: ['rail_len - 24', 0, 0]}),
        ]},
        {name: 'Hook', shapes: [
          rp('box', 'add', ['thick + 6', 'rail_h * 0.55 - 0.4', 12], ['rail_len / 2 + 20 + (thick + 6) / 2', 0, 0]),
          rp('box', 'add', ['reach', 8, 12], ['rail_len / 2 + 20 + thick + 6 + reach / 2 - 1', '-rail_h * 0.275 + 4', 0]),
          rp('box', 'add', [6, 20, 12], ['rail_len / 2 + 20 + thick + 6 + reach - 4', '-rail_h * 0.275 + 14', 0], {radius: 2}),
        ]},
      ],
    },
  },
};
function findStarter(idea) {
  const entries = Object.entries(starterRecipes);
  if (entries.some(([, entry]) => entry.retired && entry.terms.test(idea))) return undefined;
  return entries.find(([, entry]) => entry.terms.test(idea))?.[0];
}

/* A sketch remains a set of editable 2D points, independent of the generated mesh. */
function cleanSketchData(raw){
  if(!raw||!['flat','turn'].includes(raw.mode)||!Array.isArray(raw.points)||raw.points.length>100||
    !raw.points.every(point=>Array.isArray(point)&&point.length===2&&point.every(v=>Number.isFinite(v)&&v>=0&&v<=240)))return null;
  return {mode:raw.mode,hollow:Boolean(raw.hollow),points:raw.points.map(point=>[...point])};
}
function sketchRecipe(raw){
  const sketch=cleanSketchData(raw);
  if(!sketch)throw new Error('Draw a shape first.');
  const {mode,hollow}=sketch;
  const points=sketch.points.filter((point,i)=>!i||point.some((v,j)=>v!==sketch.points[i-1][j]));
  const sizeParam=(key,label,value,min=.5,max=250)=>({key,label,value,min,max,unit:'mm'});
  if(mode==='flat'){
    if(points.length<3)throw new Error('Tap at least three corners to make a flat outline.');
    const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
    const minX=Math.min(...xs),minY=Math.min(...ys),width=Math.max(...xs)-minX,depth=Math.max(...ys)-minY;
    if(width<2||depth<2)throw new Error('Draw an outline with some width and depth.');
    const area=points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p[0]*q[1]-p[1]*q[0];},0)/2;
    if(Math.abs(area)<4)throw new Error('Draw a closed outline with a filled area.');
    const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    for(let i=0;i<points.length;i++)for(let j=i+2;j<points.length;j++){
      if(i===0&&j===points.length-1)continue;
      const a=points[i],b=points[(i+1)%points.length],c=points[j],d=points[(j+1)%points.length];
      if(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)
        throw new Error('The outline crosses itself. Move the points so its edges do not cross.');
    }
    const artwork=cleanArtwork({name:'Drawn outline',aspect:width/depth,groups:[{rule:'EvenOdd',contours:[points.map(([x,y])=>[(x-minX)/width-.5,.5-(y-minY)/depth])]}]});
    const factor=60/Math.max(width,depth),w=Math.max(2,+(width*factor).toFixed(1)),d=Math.max(2,+(depth*factor).toFixed(1));
    return cleanRecipe({name:'Sketched solid',summary:'An original hand-drawn outline with adjustable height and size.',how_to_print:'Keep the base flat and review print readiness.',warnings:[],sketch,artwork,
      params:[sizeParam('sketch_w','Width',w),sizeParam('sketch_d','Depth',d),sizeParam('sketch_h','Height',8)],
      parts:[{name:'Sketch',shapes:[rp('artwork','add',['sketch_w','sketch_d','sketch_h'])]}]});
  }
  if(points.length<2)throw new Error('Tap at least two points along the right side of the center line.');
  const sorted=[...points].sort((a,b)=>b[1]-a[1]);
  if(sorted.length>40)throw new Error('Keep the side profile to 40 points or fewer.');
  if(sorted.some((point,i)=>point[0]<=120||(i>0&&sorted[i-1][1]-point[1]<1)))throw new Error('Keep the side profile to the right of the center line, with points at different heights.');
  const bottom=sorted[0][1],height=bottom-sorted.at(-1)[1],radius=Math.max(...sorted.map(p=>p[0]-120));
  if(height<2||radius<2)throw new Error('Draw a side profile with height and width.');
  const factor=80/Math.max(height,radius*2);
  const profile=sorted.slice(0,40).map(([x,y])=>[
    'sketch_d*'+((x-120)/(radius*2)).toFixed(7),'sketch_h*'+((bottom-y)/height).toFixed(7)
  ]);
  const params=[sizeParam('sketch_d','Diameter',Math.max(5,+(radius*2*factor).toFixed(1))),sizeParam('sketch_h','Height',Math.max(5,+(height*factor).toFixed(1)))];
  if(hollow)params.push(sizeParam('wall','Wall thickness',1.6,.8,5));
  return cleanRecipe({name:hollow?'Sketched shell':'Sketched round form',summary:'An original side profile rotated around a center axis.',how_to_print:'Review overhangs and wall thickness before printing.',warnings:[],sketch,
    params,parts:[{name:'Sketch',shapes:[rp('revolve','add',[1,1,1],[0,0,0],{radius:hollow?'wall':0,profile})]}]});
}

/* ---------- SVG artwork: normalized, portable vector contours ---------- */
function cleanArtwork(raw) {
  if (!raw || !Array.isArray(raw.groups) || !raw.groups.length || raw.groups.length > 200 ||
      !Number.isFinite(raw.aspect) || raw.aspect < .01 || raw.aspect > 100) throw new Error('The SVG artwork has invalid dimensions or too many shapes.');
  let points = 0;
  const groups = raw.groups.map(group => {
    if (!Array.isArray(group.contours) || !group.contours.length || group.contours.length > 200) throw new Error('The SVG contains too many outlines.');
    return {rule: group.rule === 'EvenOdd' ? 'EvenOdd' : 'NonZero', contours: group.contours.map(contour => {
      if (!Array.isArray(contour) || contour.length < 3 || (points += contour.length) > 16000 ||
          !contour.every(point=>Array.isArray(point) && point.length===2 && point.every(n=>Number.isFinite(n) && Math.abs(n)<=.501)))
        throw new Error('The SVG artwork is too complex or has invalid points. Simplify the paths and try again.');
      return contour.map(point=>point.slice());
    })};
  });
  return {name:String(raw.name || 'Artwork').slice(0,80),aspect:raw.aspect,groups};
}

// Separate move commands into contours so holes retain their original winding.
// Keep relative path commands, but make each new starting point absolute.
function svgPathContours(data) {
  const tokens = data.match(/[MmZzLlHhVvCcSsQqTtAa]|[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:e[-+]?\d+)?/gi) || [];
  if (tokens.join('').toLowerCase() !== data.replace(/[\s,]+/g,'').toLowerCase()) throw new Error('The SVG has an invalid path.');
  const lengths = {m:2,l:2,h:1,v:1,c:6,s:4,q:4,t:2,a:7,z:0};
  let x=0,y=0,startX=0,startY=0, command='', path='', index=0;
  const paths=[];
  while(index<tokens.length) {
    if (/^[a-z]$/i.test(tokens[index])) command=tokens[index++];
    const kind=command.toLowerCase(), relative=command===kind, length=lengths[kind];
    if(length===undefined || index+length>tokens.length) throw new Error('The SVG has an incomplete path.');
    if(kind==='z') {
      if(!path)throw new Error('The SVG path is missing its starting point.');
      path+=' Z'; x=startX; y=startY; command=''; continue;
    }
    const values=tokens.slice(index,index+length).map(Number); index+=length;
    if(!values.every(Number.isFinite))throw new Error('The SVG has an invalid path coordinate.');
    if(kind==='m') {
      if(path)paths.push(path);
      x=(relative?x:0)+values[0];y=(relative?y:0)+values[1];startX=x;startY=y;
      path=`M ${x} ${y}`; command=relative?'l':'L';continue;
    }
    if(!path)throw new Error('The SVG path is missing its starting point.');
    path+=` ${command} ${values.join(' ')}`;
    if(kind==='h')x=(relative?x:0)+values[0];
    else if(kind==='v')y=(relative?y:0)+values[0];
    else {x=(relative?x:0)+values.at(-2);y=(relative?y:0)+values.at(-1);}
  }
  if(path)paths.push(path);
  return paths;
}

function parseSvgArtwork(source, filename) {
  if(source.length>1024*1024)throw new Error('Choose an SVG under 1 MB.');
  const xml=new DOMParser().parseFromString(source,'image/svg+xml'), root=xml.documentElement;
  if(root.localName!=='svg'||xml.querySelector('parsererror'))throw new Error('Choose a valid SVG vector file.');
  const ns='http://www.w3.org/2000/svg';
  const stage=document.createElementNS(ns,'svg');
  stage.setAttribute('width','1');stage.setAttribute('height','1');
  stage.setAttribute('aria-hidden','true');
  stage.style.cssText='position:absolute;left:-10000px;top:-10000px;pointer-events:none;visibility:hidden';
  document.body.append(stage);
  const groups=[];
  let sampledPoints=0;
  const geometryAttrs={path:['d'],rect:['x','y','width','height','rx','ry'],circle:['cx','cy','r'],ellipse:['cx','cy','rx','ry'],polygon:['points'],polyline:['points']};
  function visit(node,parent,inherited={fill:'black',stroke:'none',rule:'NonZero'}) {
    const kind=node.localName;
    if(['title','desc','metadata','defs'].includes(kind))return;
    const inline=Object.fromEntries((node.getAttribute('style')||'').split(';').map(declaration=>declaration.split(':').map(v=>v.trim())).filter(pair=>pair.length===2));
    const prop=name=>inline[name] ?? node.getAttribute(name);
    if(prop('display')==='none'||prop('visibility')==='hidden'||Number(prop('opacity')??1)===0)return;
    if(prop('clip-path')&&prop('clip-path')!=='none'||prop('mask')&&prop('mask')!=='none')throw new Error('Convert clipped or masked artwork to paths first.');
    const context={fill:prop('fill')??inherited.fill,stroke:prop('stroke')??inherited.stroke,rule:prop('fill-rule')==='evenodd'?'EvenOdd':prop('fill-rule')==='nonzero'?'NonZero':inherited.rule};
    if(kind==='style'||node.hasAttribute('class'))throw new Error('Export the SVG with inline fills and outlined paths. Stylesheet-based SVGs are not supported yet.');
    if(kind==='svg'||kind==='g'||kind==='a') {
      if(kind==='svg'&&node!==root)throw new Error('Flatten nested SVG viewports before importing.');
      const g=document.createElementNS(ns,'g');
      const transform=node.getAttribute('transform');if(transform)g.setAttribute('transform',transform);
      parent.append(g);for(const child of node.children)visit(child,g,context);return;
    }
    if(!geometryAttrs[kind])throw new Error(`Convert SVG ${kind} elements to filled paths first.`);
    if(context.stroke!=='none'&&context.stroke!=='transparent'&&prop('stroke-width')!=='0')throw new Error('Convert strokes to filled outlines before importing.');
    if(context.fill==='none'||context.fill==='transparent'||Number(prop('fill-opacity')??1)===0)return;
    const contours=[];
    const shapePaths=kind==='path'?svgPathContours(node.getAttribute('d')||''):[null];
    for(const path of shapePaths) {
      const shape=document.createElementNS(ns,kind);
      for(const name of geometryAttrs[kind])if(node.hasAttribute(name))shape.setAttribute(name,node.getAttribute(name));
      if(path!==null)shape.setAttribute('d',path);
      const transform=node.getAttribute('transform');if(transform)shape.setAttribute('transform',transform);
      parent.append(shape);
      const matrix=shape.getCTM(),length=shape.getTotalLength(),bounds=shape.getBBox();
      if(!matrix||!Number.isFinite(length)||length<=0)continue;
      const diagonal=Math.hypot(bounds.width,bounds.height);
      const count=Math.min(1600,Math.max(24,Math.ceil(length/Math.max(diagonal/260,.00001))));
      let points=Array.from({length:count},(_,i)=>{
        const point=shape.getPointAtLength(length*i/count).matrixTransform(matrix);
        return [point.x,-point.y];
      });
      // Exact polygon corners avoid rounded-off corners on logos and lettering.
      if(kind==='polygon'||kind==='polyline') points=Array.from({length:shape.points.numberOfItems},(_,i)=>{
        const point=shape.points.getItem(i).matrixTransform(matrix);return [point.x,-point.y];
      });
      if(points.length>=3) {
        sampledPoints+=points.length;
        if(sampledPoints>16000)throw new Error('This SVG has too many points. Simplify the outlines and try again.');
        contours.push(points);
      }
    }
    if(contours.length)groups.push({rule:context.rule,contours});
  }
  try {visit(root,stage);} finally {stage.remove();}
  if(!groups.length)throw new Error('No filled vector artwork found. Export filled paths from your SVG editor.');
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity,total=0;
  for(const group of groups)for(const contour of group.contours)for(const [x,y] of contour){
    if(++total>16000)throw new Error('This SVG has too many points. Simplify the outlines and try again.');
    minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);
  }
  const width=maxX-minX,height=maxY-minY;
  if(!(width>0&&height>0))throw new Error('The SVG needs a filled area with width and height.');
  for(const group of groups)group.contours=group.contours.map(contour=>contour.map(([x,y])=>[
    Number(((x-(minX+maxX)/2)/width).toFixed(6)),Number(((y-(minY+maxY)/2)/height).toFixed(6))]));
  return cleanArtwork({name:filename.replace(/\.svg$/i,''),aspect:width/height,groups});
}

function svgArtworkRecipe(artwork, kind) {
  const aspect = +artwork.aspect.toFixed(8);
  if(kind==='stamp') {
    const recipe=structuredClone(starterRecipes.stamp.recipe);
    recipe.artwork=artwork;
    recipe.summary='Your SVG artwork forms a raised die and a matching mirrored recess. Change the shared sizes, relief and clearance under Shape.';
    recipe.params.push({key:'art_scale',label:'Artwork scale (%)',value:100,min:25,max:100,unit:'count'});
    const width=`min(die_w-8,(die_d-8)*${aspect})*art_scale/100`,depth=`(${width})/${aspect}`;
    recipe.parts=recipe.parts.map((part,index)=>{
      const recessed=index===1;
      const shape=rp('artwork',recessed?'cut':'add',[width,depth,recessed?'relief+depth_gap+0.02':'relief+0.02'],[0,0,recessed?'plate-relief-depth_gap':'plate-0.02'],{radius:recessed?'clearance':0});
      shape.mirrored=recessed;
      return {name:part.name,shapes:[part.shapes[0],shape,...stampHingeShapes(recessed)]};
    });
    return recipe;
  }
  const plaque=kind==='plaque',width= +Math.min(60,60*aspect).toFixed(2),maxWidth=Math.min(230,230*aspect);
  const mark=rp('artwork','add',['art_w',`art_w/${aspect}`,'relief'],[0,0,plaque?'backing-.02':0]);
  if(plaque)mark.size.z='relief+.02';
  const shapes=plaque?[rp('box','add',['art_w+8',`art_w/${aspect}+8`,'backing'],[0,0,0],{radius:2}),mark]:[mark];
  return {name:plaque?'SVG relief plaque':'SVG extrusion',summary:`${artwork.name} converted to editable solid geometry.`,
    how_to_print:'Review the small details and slice with the flat face on the build plate.',
    warnings:plaque?[]:['Separate vector islands print as separate pieces. Use a backing plaque if they should stay together.'],artwork,
    params:[{key:'art_w',label:'Artwork width',value:width,min:Math.min(5,width/2),max:maxWidth,unit:'mm'},
      {key:'relief',label:plaque?'Relief height':'Thickness',value:plaque?1:3,min:.4,max:15,unit:'mm'},
      ...(plaque?[{key:'backing',label:'Backing thickness',value:3,min:1.6,max:10,unit:'mm'}]:[])],
    parts:[{name:plaque?'Plaque':'Artwork',shapes}]};
}

// SVG-based examples expose the same contextual artwork picker as the stamp.
const exampleSvgArtwork = {name:'Example artwork',aspect:1,groups:[{rule:'NonZero',contours:[
  [[0,.5],[.14,.15],[.5,0],[.14,-.15],[0,-.5],[-.14,-.15],[-.5,0],[-.14,.15]]
]}]};
starterRecipes.svgPlaque = {terms:/\b(?:svg|vector)\s+(?:relief\s+)?plaque\b/i,recipe:svgArtworkRecipe(exampleSvgArtwork,'plaque')};
starterRecipes.svgExtrusion = {terms:/\b(?:svg|vector)\s+extrusion\b|\bextrude\s+(?:an?\s+)?svg\b/i,recipe:svgArtworkRecipe(exampleSvgArtwork,'extrusion')};
