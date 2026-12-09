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
 * rotate: degrees about X, then Y, then Z, around the shape's own anchor (at).
 * repeat: copies at at + i × step, for i below count on each axis.
 */

const RECIPE_KINDS = ['box', 'cylinder', 'cone', 'sphere', 'wedge', 'revolve', 'model'];
// The imported STL a recipe can build on (shape kind "model"), already turned and sized, resting on Z = 0.
let recipeModel = null;
function setRecipeModel(vertices) { recipeModel = vertices ? Float32Array.from(vertices) : null; }
// Finished meshes a CAD design brings (shape kind "model" with mesh: "<id>"), each resting on Z = 0 and centred on X/Y.
let recipeMeshes = {};
function setRecipeMeshes(meshes) { recipeMeshes = meshes || {}; }
const RECIPE_MAX_SHAPES = 800;

/* ---------- Tiny, safe expression evaluator (no eval) ---------- */
const recipeFunctions = {
  min: Math.min, max: Math.max, floor: Math.floor, ceil: Math.ceil, round: Math.round,
  abs: Math.abs, sqrt: Math.sqrt, sin: d => Math.sin(d * Math.PI / 180), cos: d => Math.cos(d * Math.PI / 180),
  tan: d => Math.tan(d * Math.PI / 180),
};
function recipeEval(expression, scope) {
  if (typeof expression === 'number') return expression;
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

/* ---------- Validation: make anything (Claude, a share link) safe to build ---------- */
function cleanRecipe(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('That design came back empty.');
  const text = (value, fallback = '', max = 400) => String(value ?? fallback).slice(0, max);
  const params = (Array.isArray(raw.params) ? raw.params : []).slice(0, 24).map(param => {
    const key = text(param.key).replace(/[^A-Za-z0-9_]/g, '_').replace(/^(\d)/, '_$1');
    let min = Number(param.min), max = Number(param.max), value = Number(param.value);
    if (!Number.isFinite(min)) min = 0;
    if (!Number.isFinite(max) || max <= min) max = min + Math.max(1, Math.abs(value) * 2 || 100);
    if (!Number.isFinite(value)) value = (min + max) / 2;
    const unit = ['mm', 'deg', 'count'].includes(param.unit) ? param.unit : 'mm';
    return {key, label: text(param.label, key, 60), value: Math.min(max, Math.max(min, value)), min, max, unit};
  }).filter(param => param.key && !recipeFunctions[param.key] && param.key !== 'pi');
  const triple = (value, fallback) => ({
    x: value?.x ?? fallback, y: value?.y ?? fallback, z: value?.z ?? fallback,
  });
  const parts = (Array.isArray(raw.parts) ? raw.parts : []).slice(0, 8).map((part, index) => ({
    name: text(part.name, 'Part ' + (index + 1), 40),
    shapes: (Array.isArray(part.shapes) ? part.shapes : []).slice(0, 120).map(shape => ({
      kind: RECIPE_KINDS.includes(shape.kind) ? shape.kind : 'box',
      mesh: typeof shape.mesh === 'string' ? shape.mesh.slice(0, 40) : '',
      op: ['cut', 'blend'].includes(shape.op) ? shape.op : 'add',
      size: triple(shape.size, 10), at: triple(shape.at, 0), rotate: triple(shape.rotate, 0),
      profile: (Array.isArray(shape.profile) ? shape.profile : []).slice(0, 40).map(point => ({r: point?.r ?? 0, z: point?.z ?? 0})),
      radius: shape.radius ?? 0,
      lattice: {around: shape.lattice?.around ?? 0, strut: shape.lattice?.strut ?? 2, margin: shape.lattice?.margin ?? 6},
      repeat: {count: triple(shape.repeat?.count, 1), step: triple(shape.repeat?.step, 0)},
    })),
  })).filter(part => part.shapes.some(shape => shape.op !== 'cut'));
  if (!parts.length) throw new Error('That design has no solid parts to print.');
  const color = /^#[0-9a-f]{6}$/i.test(raw.color || '') ? raw.color.toLowerCase() : '';
  return {
    uses_model: parts.some(part => part.shapes.some(shape => shape.kind === 'model' && !shape.mesh)),
    cad: raw.cad && typeof raw.cad.source === 'string' ? {source: raw.cad.source, design: raw.cad.design || {},
      built: Array.isArray(raw.cad.built) ? raw.cad.built.slice(0, 3).map(Number) : null} : null,
    name: text(raw.name, 'My design', 60), summary: text(raw.summary), how_to_print: text(raw.how_to_print),
    color, warnings: (Array.isArray(raw.warnings) ? raw.warnings : []).slice(0, 6).map(item => text(item, '', 200)),
    params, parts,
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

/* ---------- Geometry ---------- */
let manifoldReady;
function loadManifold() {
  manifoldReady ??= (async () => {
    const base = document.currentScript?.src || location.href;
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
function smoothProfile(points, steps = 8) {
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
  return out.map(([r, z]) => [Math.max(0, r), z]);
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

function importedShellProfile(vertices) {
  const {low, dimensions} = inspectGeometry(vertices);
  const [width, depth, height] = dimensions;
  const center = [low[0] + width / 2, low[1] + depth / 2];
  const ratio = depth / width;
  const levels = Array.from({length: 33}, (_, i) => low[2] + height * (.025 + .95 * i / 32));
  const rays = Array.from({length: 8}, (_, i) => {
    const angle = i * Math.PI / 4;
    return [Math.cos(angle), Math.sin(angle)];
  });
  const profile = levels.map(z => {
    const hits = rays.map(() => []);
    for (let offset = 0; offset < vertices.length; offset += 9) {
      const section = [];
      for (let edge = 0; edge < 3; edge++) {
        const a = offset + 3 * edge, b = offset + 3 * ((edge + 1) % 3);
        const za = vertices[a + 2], zb = vertices[b + 2];
        if ((za > z) === (zb > z)) continue;
        const t = (z - za) / (zb - za);
        section.push([vertices[a] + t * (vertices[b] - vertices[a]) - center[0],
          (vertices[a + 1] + t * (vertices[b + 1] - vertices[a + 1]) - center[1]) / ratio]);
      }
      if (section.length !== 2) continue;
      const [[x,y],[u,v]] = section;
      rays.forEach(([dx,dy],i) => {
        const a = dx*y-dy*x, b = dx*v-dy*u;
        if ((a > 0) === (b > 0)) return;
        const t = a/(a-b), r = dx*(x+t*(u-x))+dy*(y+t*(v-y));
        if (r > .0001) hits[i].push(r);
      });
    }
    const pairs = hits.map(row => row.sort((a,b)=>a-b).filter((r,i)=>!i||r-row[i-1]>.025));
    if (pairs.some(pair => pair.length !== 2 || pair[0] < .45 * pair[1])) return null;
    const outer = pairs.map(pair => pair[1]), radius = outer.reduce((sum,v)=>sum+v,0)/outer.length;
    if (outer.some(r=>Math.abs(r-radius)>.13*radius)) return null;
    return {point:[radius,z], wall:Math.max(...pairs.map(([inner,outer])=>outer-inner))};
  });
  // Cut only inside the longest uninterrupted run of verified hollow sections.
  let run = [], best = [];
  for (const section of profile) {
    run = section ? [...run, section] : [];
    if (run.length > best.length) best = run;
  }
  if (best.length < 7) throw new Error('Open lattice needs a rounded hollow shell. This STL may be solid, irregular, or tilted.');
  return {curve:best.map(e=>e.point), wall:Math.max(...best.map(e=>e.wall))/Math.max(1,1/ratio), ratio, center};
}
async function perforateImportedShell(vertices, lattice) {
  const {curve, wall, ratio, center} = importedShellProfile(vertices);
  return cutShellLattice(vertices, curve, ratio, wall, lattice, center);
}

async function buildRecipe(recipe, values = {}, latticeByPart = {}) {
  const wasm = await loadManifold();
  const {Manifold, CrossSection} = wasm;
  const scope = recipeScope(recipe, values);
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
      part.shapes.forEach((shape, index) => {
        const label = `${part.name}, shape ${index + 1}`;
        const sx = num(shape.size.x, label), sy = num(shape.size.y, label), sz = num(shape.size.z, label);
        if (!(sx > 0.05 && sy > 0.05 && sz > 0.05)) return; // zero-size shapes are a way to switch a feature off
        const counts = ['x', 'y', 'z'].map(axis => Math.max(1, Math.min(200, Math.round(num(shape.repeat.count[axis], label)))));
        const steps = ['x', 'y', 'z'].map(axis => num(shape.repeat.step[axis], label));
        const copies = counts[0] * counts[1] * counts[2];
        total += copies;
        if (total > RECIPE_MAX_SHAPES) throw new Error('This design has too many pieces to preview. Try a bigger spacing or fewer copies.');
        const segments = copies > 60 ? 24 : 64;
        let solid;
        if (shape.kind === 'model') {
          const base = keep(shape.mesh ? cadManifold(wasm, shape.mesh) : modelManifold(wasm));
          const box = base.boundingBox();
          const dims = [0, 1, 2].map(axis => box.max[axis] - box.min[axis]);
          solid = keep(base.scale([sx / dims[0], sy / dims[1], sz / dims[2]]));
        } else if (shape.kind === 'revolve') {
          const points = shape.profile.map((point, i) => [num(point.r, `${label}, outline point ${i + 1}`), num(point.z, `${label}, outline point ${i + 1}`)]);
          if (points.length < 2) throw new Error(`${label}: a turned shape needs at least two outline points.`);
          const curve = smoothProfile(points), wall = Math.max(0, num(shape.radius, label));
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
          placed.push(keep(solid.translate([anchor[0] + i * steps[0], anchor[1] + j * steps[1], anchor[2] + k * steps[2]])));
        }
        if (shape.op === 'blend' && adds.length) {
          // A smooth, filled transition (convex hull) from the shape before into this one.
          adds.push(keep(Manifold.hull([adds.pop(), ...placed])));
        } else {
          (shape.op === 'cut' ? cuts : adds).push(...placed);
        }
      });
      if (!adds.length) return null;
      let body = keep(Manifold.union(adds));
      if (cuts.length) body = keep(body.subtract(keep(Manifold.union(cuts))));
      if (body.isEmpty()) return null;
      // Pieces that don't touch the rest print as loose bits (or in mid-air), so count them.
      const pieces = body.decompose().map(piece => {
        keep(piece);
        const box = piece.boundingBox();
        return {volume: piece.volume(), min: Array.from(box.min), max: Array.from(box.max)};
      }).filter(piece => piece.volume > .5);
      const floor = Math.min(...pieces.map(piece => piece.min[2]));
      return {name: part.name, vertices: meshVertices(body.getMesh()), volume: body.volume(),
        pieces: pieces.length, floating: pieces.filter(piece => piece.min[2] > floor + .5).length,
        pieceBoxes: pieces.map(piece => ({min: piece.min.map(v => +v.toFixed(1)), max: piece.max.map(v => +v.toFixed(1))}))};
    }).filter(Boolean);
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
const starterRecipes = {
  mushroom: {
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
    terms: /\b(table\s*|desk\s*|bedside\s*|night\s*)?lamps?\b|\blamp\s*shades?\b|\be26\b/,
    recipe: {
      name: 'Table lamp', color: '#f3e7d3',
      summary: 'A smooth turned base that holds a standard E26 lamp socket, with a flowing shade that sits on the socket’s shade ring.',
      how_to_print: 'Print the base upright and the shade wide end down, both without supports. Thread the cord up through the base.',
      warnings: ['Use an LED bulb only: PLA softens near hot incandescent bulbs.',
        'Measure your socket. The base hole fits a 3/8" (1/8 IPS) threaded pipe and the shade ring fits a common 41 mm shade ring; adjust both to match yours.'],
      params: [
        {key: 'base_d', label: 'Base width', value: 120, min: 80, max: 200, unit: 'mm'},
        {key: 'base_h', label: 'Base height', value: 130, min: 60, max: 220, unit: 'mm'},
        {key: 'neck_d', label: 'Neck width', value: 34, min: 24, max: 60, unit: 'mm'},
        {key: 'shade_d', label: 'Shade width', value: 210, min: 120, max: 240, unit: 'mm'},
        {key: 'shade_h', label: 'Shade height', value: 150, min: 80, max: 220, unit: 'mm'},
        {key: 'wall', label: 'Shade wall', value: 1.6, min: 1.2, max: 3, unit: 'mm'},
        {key: 'pipe', label: 'Pipe hole', value: 10.5, min: 8, max: 14, unit: 'mm'},
        {key: 'ring', label: 'Shade ring hole', value: 41, min: 28, max: 60, unit: 'mm'},
      ],
      parts: [
        {name: 'Base', shapes: [
          rp('revolve', 'add', [1, 1, 1], [0, 0, 0], {profile: [
            ['base_d / 2', 0], ['base_d / 2', 4], ['base_d * .49', 'base_h * .1'], ['base_d * .42', 'base_h * .3'],
            ['base_d * .25', 'base_h * .58'], ['neck_d * .62', 'base_h * .8'], ['neck_d / 2', 'base_h * .94'], ['neck_d / 2', 'base_h']]}),
          rp('cylinder', 'cut', ['pipe', 'pipe', 'base_h + 2'], [0, 0, -1]),
          // Cord channel: a diamond (prints without supports) from the centre out the back.
          rp('box', 'cut', [7, 7, 'base_d / 2 + 2'], [0, 0, 9], {rotate: [-90, 45, 0]}),
          // Room for the nut under the pipe, tapered at 45° so it needs no support.
          rp('cone', 'cut', ['pipe + 14', 'pipe', 7.01], [0, 0, -.01]),
        ]},
        {name: 'Shade', shapes: [
          rp('revolve', 'add', [1, 1, 1], ['shade_d + 30', 0, 0], {radius: 'wall', profile: [
            ['shade_d / 2', 0], ['shade_d * .485', 'shade_h * .22'], ['shade_d * .41', 'shade_h * .62'],
            ['shade_d * .3', 'shade_h * .92'], ['ring / 2 + 10', 'shade_h + shade_d * .3 - ring / 2 - 12'],
            ['ring / 2', 'shade_h + shade_d * .3 - ring / 2']]}),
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
      summary: 'A base, a leaning back rest and a front lip that holds a phone at a comfortable angle.',
      how_to_print: 'Prints on its base. The back rest leans back, so keep the angle under about 60° to avoid supports.',
      warnings: [],
      params: [
        {key: 'width', label: 'Width', value: 80, min: 50, max: 220, unit: 'mm'},
        {key: 'depth', label: 'Base depth', value: 90, min: 60, max: 160, unit: 'mm'},
        {key: 'lean', label: 'Lean back', value: 25, min: 10, max: 45, unit: 'deg'},
        {key: 'back', label: 'Back height', value: 95, min: 50, max: 160, unit: 'mm'},
        {key: 'slot', label: 'Phone thickness', value: 13, min: 6, max: 30, unit: 'mm'},
        {key: 'thick', label: 'Thickness', value: 5, min: 3, max: 10, unit: 'mm'},
      ],
      parts: [{name: 'Stand', shapes: [
        rp('box', 'add', ['width', 'depth', 'thick'], [0, 0, 0], {radius: 3}),
        rp('box', 'add', ['width', 'thick', 'back'], [0, 'max(-depth / 2 + slot + thick * 2 + 4, depth / 2 - back * sin(lean) - thick)', 'thick / 2'], {rotate: ['-lean', 0, 0]}),
        rp('box', 'add', ['width', 'thick', 10], [0, 'max(-depth / 2 + slot + thick * 2 + 4, depth / 2 - back * sin(lean) - thick) - slot - thick', 'thick'], {radius: 1}),
      ]}],
    },
  },
  bracket: {
    terms: /\b(shelf\s*)?brackets?\b|\bshelf\s*support\b/,
    recipe: {
      name: 'Shelf bracket', color: '#4d4654',
      summary: 'An L bracket with a diagonal brace and screw holes on both arms.',
      how_to_print: 'Prints on its side, so the layers run along the arms and it is strongest under load.',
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
      how_to_print: 'Prints flat with the openings facing up. Stick it on with tape or screw through the base.',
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
  'tile-rack': {
    terms: /\b(?:tile|colou?r[\s-]*block|modular|grid)\s*(?:key\s*)?(?:racks?|rails?|hooks?|holders?|organi[sz]ers?)\b|\bkey\s*(?:racks?|holders?|organi[sz]ers?)\b/,
    recipe: {
      name: 'Tile key rack', color: '#e4523b',
      summary: 'A slim wall frame with square pockets. Press in tiles: plain colour blocks, rounded key hooks, and a little shelf.',
      how_to_print: 'Print each part separately, each in its own colour. The frame and tiles print on their backs; the shelf tile prints on its side so the ledge needs no supports. Print as many tiles of each kind as you have pockets, press them in, then screw the frame to the wall through the two holes.',
      warnings: ['Tiles are sized 0.3 mm smaller than the pockets on each side. If they’re loose on your printer, lower Clearance; if they won’t go in, raise it.'],
      params: [
        {key: 'slots', label: 'Pockets', value: 5, min: 2, max: 8, unit: 'count'},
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
        {name: 'Tile', shapes: [
          rp('box', 'add', ['tile - gap * 2', 'tile - gap * 2', 'depth - 3'], [0, 0, 0], {radius: 1.5}),
        ]},
        {name: 'Hook tile', shapes: [
          rp('box', 'add', ['tile - gap * 2', 'tile - gap * 2', 'depth - 3'], [0, 0, 0], {radius: 1.5}),
          rp('cylinder', 'add', [14, 14, 'reach * 0.45'], [0, 'tile * 0.08', 'depth - 4']),
          rp('sphere', 'blend', [13, 13, 13], [0, 'tile * 0.08 + reach * 0.22', 'depth - 3 + reach - 6.5']),
        ]},
        {name: 'Shelf tile', shapes: [
          rp('box', 'add', ['depth - 3', 'tile - gap * 2', 'tile - gap * 2'], [0, 0, 0]),
          rp('box', 'add', ['shelf_d + 1', 3, 'tile - gap * 2'], ['(depth - 3) / 2 + shelf_d / 2 - 0.5', '-(tile - gap * 2) / 2 + 1.5', 0]),
          rp('box', 'add', [3, 9, 'tile - gap * 2'], ['(depth - 3) / 2 + shelf_d - 1.5', '-(tile - gap * 2) / 2 + 4.5', 0]),
        ]},
      ],
    },
  },
  'hook-rail': {
    terms: /\b(coat|hat|key|towel)?\s*(rail|rack|hanger)\b/,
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
  return Object.entries(starterRecipes).find(([, entry]) => entry.terms.test(idea))?.[0];
}
