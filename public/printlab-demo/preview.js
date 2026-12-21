function vesselProfileScale(family, amount, t) {
    if (family === 'bowl') return 1 - amount * .35 * (1 - t) ** 2;
    if (family === 'planter') return 1 - amount * .27 * (1 - t);
    if (family === 'vase') return 1 - amount * (t < .5
      ? .28 * ((.5 - t) / .5) ** 2 : .42 * ((t - .5) / .5) ** 2);
    if (family === 'holder') return 1 - amount * .14 * (1 - t) ** 2;
    return 1 - amount * .18 * (1 - t);
}

/*
 * style (optional): {pattern, count, depth, twist, surface, strength}
 *   pattern: none | ribs | twist | waves | diamond | cushion   (outer wall relief, depth in mm)
 *   surface: smooth | ridged | knurled | faceted     (fine texture; faceted makes an n-sided prism)
 * Relief only pushes the outer wall outward, so the wall never gets thinner than `wall`.
 */
function vesselVertices(width, depth, height, shape, family, wall, character, style = {}) {
  const pattern = style.pattern || 'none';
  const surface = style.surface || 'smooth';
  const strength = Math.max(0, Math.min(1, (style.strength ?? 50) / 100));
  const ribCount = Math.max(2, Math.round(style.count || 12));
  const reliefDepth = Math.max(0, style.depth || 0);
  const twist = (style.twist || 0) * Math.PI / 180;
  const faceted = surface === 'faceted';
  const textured = surface === 'ridged' || surface === 'knurled';
  const relief = (pattern !== 'none' && reliefDepth > 0) || textured;
  const points = faceted ? Math.round(24 - 18 * strength)
    : surface === 'knurled' ? 192 : relief ? 128 : shape === 'oval' ? 64 : 4;
  let steps = family === 'tray' ? 1 : 16;
  if (['twist', 'waves', 'diamond', 'cushion'].includes(pattern) && reliefDepth > 0) steps = Math.max(steps, 48);
  if (textured) steps = Math.max(steps, Math.min(160, Math.ceil(height / .5)));
  const base = Math.min(2, height / 2);
  const amount = character / 100;
  const textureDepth = .2 + .8 * strength;
  const offset = (index, t, z) => {
    const angle = index / points * Math.PI * 2;
    let d = 0;
    if (reliefDepth > 0) {
      const wave = phase => (1 + Math.cos(ribCount * angle + phase)) / 2;
      if (pattern === 'ribs') d += reliefDepth * wave(0);
      if (pattern === 'twist') d += reliefDepth * wave(twist * t);
      if (pattern === 'waves') d += reliefDepth * (1 + Math.sin(Math.PI * 2 * Math.max(1, Math.round(ribCount / 4)) * t)) / 2;
      if (pattern === 'cushion') d += reliefDepth * wave(0) ** 1.5 * ((1 - Math.cos(Math.PI * 2 * Math.max(1, Math.round(ribCount / 4)) * t)) / 2);
      if (pattern === 'diamond') {
        const turn = Math.max(twist, Math.PI);
        // Two opposite helices; taking the higher of the two gives crossing ribs (a diamond lattice).
        d += reliefDepth * Math.max(wave(turn * t), wave(-turn * t)) ** 3;
      }
    }
    if (surface === 'ridged') d += textureDepth * (.5 + .5 * Math.sin(Math.PI * 2 * z / 1.6));
    if (surface === 'knurled') {
      d += textureDepth * ((1 + Math.cos(48 * angle + z * .9)) / 2) * ((1 + Math.cos(48 * angle - z * .9)) / 2);
    }
    return d;
  };
  const outline = (x, y) => {
    if (shape === 'oval' || faceted) {
      return Array.from({length: points}, (_, i) => {
        const angle = i * Math.PI * 2 / points;
        return [x * Math.cos(angle), y * Math.sin(angle)];
      });
    }
    const corners = [[-x, -y], [x, -y], [x, y], [-x, y]];
    if (points === 4) return corners;
    const perEdge = points / 4;
    return corners.flatMap((corner, edge) => {
      const next = corners[(edge + 1) % 4];
      return Array.from({length: perEdge}, (_, i) => [
        corner[0] + (next[0] - corner[0]) * i / perEdge, corner[1] + (next[1] - corner[1]) * i / perEdge]);
    });
  };
  const profile = t => vesselProfileScale(family, amount, t);
  const ring = (z, inset = 0) => {
    const t = z / height;
    const scale = profile(t);
    const x = width * scale / 2 - inset;
    const y = depth * scale / 2 - inset;
    return outline(x, y).map(([px, py], index) => {
      if (inset || !relief) return [px, py, z];
      const radius = Math.hypot(px, py) || 1;
      const grow = (radius + offset(index, t, z)) / radius;
      return [px * grow, py * grow, z];
    });
  };
  const curve = (low, inset) => Array.from({length: steps + 1}, (_, i) =>
    ring(low + (height - low) * i / steps, inset));
  // The displayed dimensions are the finished outer envelope, including relief.
  // Reduce the underlying body before generating its inner wall, preserving the requested inset.
  const targetWidth = width, targetDepth = depth;
  let outside = curve(0, 0);
  if (relief) {
    const floor = 2 * (wall + .2) / Math.min(profile(0), profile(1));
    for (let attempt = 0; attempt < 5; attempt++) {
      let xMin = Infinity, yMin = Infinity, xMax = -Infinity, yMax = -Infinity;
      for (const ring of outside) for (const [x, y] of ring) {
        xMin = Math.min(xMin, x); xMax = Math.max(xMax, x);
        yMin = Math.min(yMin, y); yMax = Math.max(yMax, y);
      }
      const dx = targetWidth - (xMax - xMin), dy = targetDepth - (yMax - yMin);
      if (Math.max(Math.abs(dx), Math.abs(dy)) < .005) break;
      width = Math.max(floor, width + dx);
      depth = Math.max(floor, depth + dy);
      outside = curve(0, 0);
    }
  }
  const inside = curve(base, wall);
  const vertices = [];
  const triangle = (a, b, c) => vertices.push(...a, ...b, ...c);
  const quad = (a, b, c, d) => { triangle(a, b, c); triangle(a, c, d); };
  for (let i = 0; i < outside[0].length; i++) {
    const j = (i + 1) % outside[0].length;
    triangle([0, 0, 0], outside[0][j], outside[0][i]);
    triangle([0, 0, base], inside[0][i], inside[0][j]);
    for (let k = 0; k < steps; k++) {
      quad(outside[k][i], outside[k][j], outside[k + 1][j], outside[k + 1][i]);
      quad(inside[k + 1][i], inside[k + 1][j], inside[k][j], inside[k][i]);
    }
    quad(outside[steps][i], outside[steps][j], inside[steps][j], inside[steps][i]);
  }
  return new Float32Array(vertices);
}

function coatHookVertices(width, reach, height, wall, contour) {
  // Coordinates correspond to the hook lying on its mounting plate.
  const plate = wall * 2;
  const slotWidth = Math.min(5, width / 4);
  const slotHeight = Math.min(7, height / 8);
  const centers = [height * .48, height * .82];
  const armBottom = height * .08;
  const armTop = height * .28;
  const lipTop = height * (.36 + contour * .002);
  const x = [-width / 2, -slotWidth / 2, slotWidth / 2, width / 2];
  const y = [0, armBottom, armTop, lipTop, height,
    ...centers.flatMap(center => [center - slotHeight / 2, center + slotHeight / 2])]
    .sort((a, b) => a - b).filter((value, index, all) => index === 0 || value - all[index - 1] > .0001);
  const z = [0, plate, reach * .76, reach];
  const vertices = [];
  function solid(i, j, k) {
    if (i < 0 || j < 0 || k < 0 || i >= x.length - 1 || j >= y.length - 1 || k >= z.length - 1) return false;
    const position = (y[j] + y[j + 1]) / 2;
    if (k === 0) {
      return !(i === 1 && centers.some(center => Math.abs(position - center) < slotHeight / 2));
    }
    return position >= armBottom && position < (k === 2 ? lipTop : armTop);
  }
  const quad = (a, b, c, d) => vertices.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < x.length - 1; i++) {
    for (let j = 0; j < y.length - 1; j++) {
      for (let k = 0; k < z.length - 1; k++) {
        if (!solid(i, j, k)) continue;
        const a = [x[i], y[j], z[k]], b = [x[i+1], y[j], z[k]];
        const c = [x[i+1], y[j+1], z[k]], d = [x[i], y[j+1], z[k]];
        const e = [x[i], y[j], z[k+1]], f = [x[i+1], y[j], z[k+1]];
        const g = [x[i+1], y[j+1], z[k+1]], h = [x[i], y[j+1], z[k+1]];
        if (!solid(i,j,k-1)) quad(a,d,c,b);
        if (!solid(i,j,k+1)) quad(e,f,g,h);
        if (!solid(i-1,j,k)) quad(a,e,h,d);
        if (!solid(i+1,j,k)) quad(b,c,g,f);
        if (!solid(i,j-1,k)) quad(a,b,f,e);
        if (!solid(i,j+1,k)) quad(d,h,g,c);
      }
    }
  }
  return new Float32Array(vertices);
}

function binaryStl(vertices) {
  const buffer = new ArrayBuffer(84 + vertices.length / 9 * 50);
  const view = new DataView(buffer);
  view.setUint32(80, vertices.length / 9, true);
  for (let i = 0; i < vertices.length; i++) {
    const offset = 96 + Math.floor(i / 9) * 50 + (i % 9) * 4;
    view.setFloat32(offset, vertices[i], true);
  }
  return new Blob([buffer], {type: 'model/stl'});
}

function stlVertices(buffer) {
  const view = new DataView(buffer);
  const count = view.byteLength >= 84 ? view.getUint32(80, true) : 0;
  if (count && 84 + count * 50 === view.byteLength) {
    const vertices = new Float32Array(count * 9);
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < 9; j++) vertices[i * 9 + j] = view.getFloat32(96 + i * 50 + j * 4, true);
    }
    return vertices;
  }
  const source = new TextDecoder().decode(buffer);
  const numbers = /\bvertex\s+(\S+)\s+(\S+)\s+(\S+)/gi;
  const positions = [];
  for (const match of source.matchAll(numbers)) positions.push(Number(match[1]), Number(match[2]), Number(match[3]));
  if (!positions.length || positions.length % 9) throw new Error('This file has no readable STL triangles.');
  return new Float32Array(positions);
}

function inspectGeometry(vertices, overhangDegrees = 55) {
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < vertices.length; i++) {
    const axis = i % 3;
    const value = vertices[i];
    if (!Number.isFinite(value)) throw new Error('The STL contains an invalid vertex.');
    low[axis] = Math.min(low[axis], value);
    high[axis] = Math.max(high[axis], value);
  }
  const dimensions = high.map((value, axis) => value - low[axis]);
  if (dimensions.some(value => !(value > 0))) throw new Error('The model needs width, depth, and height.');
  const limit = Math.sin(overhangDegrees * Math.PI / 180);
  const downwardArea = [0, 0];
  let signedVolume = 0;
  let bedArea = 0;
  for (let i = 0; i < vertices.length; i += 9) {
    const ax = vertices[i], ay = vertices[i + 1], az = vertices[i + 2];
    const bx = vertices[i + 3] - ax, by = vertices[i + 4] - ay, bz = vertices[i + 5] - az;
    const cx = vertices[i + 6] - ax, cy = vertices[i + 7] - ay, cz = vertices[i + 8] - az;
    const nx = by * cz - bz * cy, ny = bz * cx - bx * cz, nz = bx * cy - by * cx;
    const area2 = Math.hypot(nx, ny, nz);
    signedVolume += ax * nx + ay * ny + az * nz;
    if (Math.max(az, az + bz, az + cz) <= low[2] + .05) {
      bedArea += Math.abs(nz) / 2;
    } else if (Math.abs(nz) > area2 * limit) {
      downwardArea[nz < 0 ? 0 : 1] += area2 / 2;
    }
  }
  return {dimensions, low, bedArea, overhangArea: downwardArea[signedVolume < 0 ? 1 : 0]};
}

/*
 * One flag per vertex: 2 = part of a face that leans past the overhang limit, 1 = within
 * NEAR_LIMIT degrees of it (close, worth a look), 0 = fine. Uses the same
 * rule as inspectGeometry: faces resting on the bed are fine; downward faces steeper than the
 * limit are flagged. The winding check keeps meshes with flipped normals correct.
 */
const NEAR_LIMIT = 10;
function overhangFlags(vertices, overhangDegrees = 55) {
  const limit = Math.sin(overhangDegrees * Math.PI / 180);
  const near = Math.sin(Math.max(0, overhangDegrees - NEAR_LIMIT) * Math.PI / 180);
  const normals = new Float32Array(vertices.length / 3);
  let lowZ = Infinity;
  let signedVolume = 0;
  for (let i = 2; i < vertices.length; i += 3) lowZ = Math.min(lowZ, vertices[i]);
  for (let i = 0, f = 0; i < vertices.length; i += 9, f++) {
    const ax = vertices[i], ay = vertices[i + 1], az = vertices[i + 2];
    const bx = vertices[i + 3] - ax, by = vertices[i + 4] - ay, bz = vertices[i + 5] - az;
    const cx = vertices[i + 6] - ax, cy = vertices[i + 7] - ay, cz = vertices[i + 8] - az;
    const nx = by * cz - bz * cy, ny = bz * cx - bx * cz, nz = bx * cy - by * cx;
    signedVolume += ax * nx + ay * ny + az * nz;
    const onBed = Math.max(az, az + bz, az + cz) <= lowZ + .05;
    const length = Math.hypot(nx, ny, nz);
    const level = onBed ? 0 : Math.abs(nz) > length * limit ? 2 : Math.abs(nz) > length * near ? 1 : 0;
    normals[f] = level * Math.sign(nz);
  }
  const down = signedVolume < 0 ? 1 : -1;
  const flags = new Float32Array(vertices.length / 3);
  let flagged = 0, close = 0;
  for (let f = 0; f < vertices.length / 9; f++) {
    const level = normals[f] * down;
    if (level > 0) {
      flags[f * 3] = flags[f * 3 + 1] = flags[f * 3 + 2] = level;
      if (level === 2) flagged++; else close++;
    }
  }
  return {flags, flagged, close};
}

/*
 * Smooth per-corner normals: each corner averages the faces around it that bend less than
 * creaseDegrees from its own face, so curves look smooth while real edges stay crisp.
 */
function smoothNormals(vertices, creaseDegrees = 38) {
  const faces = vertices.length / 9;
  // Dense imported meshes already have small facets. Avoid the multi-million-entry
  // smoothing map: display full geometry with per-face normals instead.
  if (faces > 300000) {
    const normals = new Float32Array(vertices.length);
    for (let i=0;i<vertices.length;i+=9) {
      const bx=vertices[i+3]-vertices[i], by=vertices[i+4]-vertices[i+1], bz=vertices[i+5]-vertices[i+2];
      const cx=vertices[i+6]-vertices[i], cy=vertices[i+7]-vertices[i+1], cz=vertices[i+8]-vertices[i+2];
      const nx=by*cz-bz*cy, ny=bz*cx-bx*cz, nz=bx*cy-by*cx, length=Math.hypot(nx,ny,nz)||1;
      for(let c=0;c<9;c+=3){normals[i+c]=nx/length;normals[i+c+1]=ny/length;normals[i+c+2]=nz/length;}
    }
    return normals;
  }
  const faceNormals = new Float32Array(faces * 3);
  let minX = Infinity, maxX = -Infinity;
  for (let i = 0; i < vertices.length; i += 3) { minX = Math.min(minX, vertices[i]); maxX = Math.max(maxX, vertices[i]); }
  const quantum = Math.max(maxX - minX, 1) * 1e-5;
  const groups = new Map();
  const keys = new Array(faces * 3);
  for (let f = 0; f < faces; f++) {
    const i = f * 9;
    const ax = vertices[i], ay = vertices[i + 1], az = vertices[i + 2];
    const bx = vertices[i + 3] - ax, by = vertices[i + 4] - ay, bz = vertices[i + 5] - az;
    const cx = vertices[i + 6] - ax, cy = vertices[i + 7] - ay, cz = vertices[i + 8] - az;
    const nx = by * cz - bz * cy, ny = bz * cx - bx * cz, nz = bx * cy - by * cx;
    const length = Math.hypot(nx, ny, nz) || 1;
    faceNormals[f * 3] = nx / length; faceNormals[f * 3 + 1] = ny / length; faceNormals[f * 3 + 2] = nz / length;
    for (let c = 0; c < 3; c++) {
      const v = i + c * 3;
      const key = Math.round(vertices[v] / quantum) + ',' + Math.round(vertices[v + 1] / quantum) + ',' + Math.round(vertices[v + 2] / quantum);
      keys[f * 3 + c] = key;
      let list = groups.get(key);
      if (!list) groups.set(key, list = []);
      list.push(f);
    }
  }
  const limit = Math.cos(creaseDegrees * Math.PI / 180);
  const normals = new Float32Array(vertices.length);
  for (let f = 0; f < faces; f++) {
    const fx = faceNormals[f * 3], fy = faceNormals[f * 3 + 1], fz = faceNormals[f * 3 + 2];
    for (let c = 0; c < 3; c++) {
      let sx = 0, sy = 0, sz = 0;
      for (const other of groups.get(keys[f * 3 + c])) {
        const ox = faceNormals[other * 3], oy = faceNormals[other * 3 + 1], oz = faceNormals[other * 3 + 2];
        if (ox * fx + oy * fy + oz * fz >= limit) { sx += ox; sy += oy; sz += oz; }
      }
      const length = Math.hypot(sx, sy, sz) || 1;
      const o = f * 9 + c * 3;
      normals[o] = sx / length; normals[o + 1] = sy / length; normals[o + 2] = sz / length;
    }
  }
  return normals;
}

// Representative hardware for the assembled lamp view. These meshes never enter the printable parts.
function lampHardware(scope) {
  const parts = [];
  const add = (key, color, vertices, lit = false) => parts.push({key, color, vertices: new Float32Array(vertices), lit});
  function lathe(profile, steps = 48) {
    const vertices = [];
    for (let i = 0; i < steps; i++) {
      const angle = i * Math.PI * 2 / steps, next = (i + 1) * Math.PI * 2 / steps;
      const at = ([radius,z], a) => [radius*Math.cos(a),radius*Math.sin(a),z];
      for (let j = 0; j < profile.length-1; j++) {
        const a=at(profile[j],angle), b=at(profile[j],next);
        const c=at(profile[j+1],next), d=at(profile[j+1],angle);
        vertices.push(...a,...b,...c,...a,...c,...d);
      }
    }
    return vertices;
  }
  function cableSegment(start, end, radius) {
    const direction=end.map((v,i)=>v-start[i]), length=Math.hypot(...direction);
    const axis=direction.map(v=>v/length);
    // All cable segments lie in the Y-Z plane.
    const normal=[1,0,0], side=[0,axis[2],-axis[1]], vertices=[];
    const at=(center,angle)=>center.map((v,i)=>v+radius*(normal[i]*Math.cos(angle)+side[i]*Math.sin(angle)));
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6,b=(i+1)*Math.PI/6;
      const p=at(start,a),q=at(start,b),r=at(end,b),t=at(end,a);
      vertices.push(...p,...q,...r,...p,...r,...t);
    }
    return vertices;
  }
  const base=scope.base_h, ring=scope.ring, puck=scope.fitting===4;
  const tubeRadius=Math.min(4.75,scope.pipe/2-.3);
  const tubeInner=Math.max(1.5,tubeRadius-.8), tubeLow=base*.6-3;
  const tubeTop=base+(puck?3:7);
  add('hardware-tube',[.63,.67,.72],lathe([[tubeInner,tubeLow],[tubeRadius,tubeLow],[tubeRadius,tubeTop],[tubeInner,tubeTop],[tubeInner,tubeLow]]));
  const cable=[[0,scope.base_d/2+12,9],[0,12,9],[0,5,12],[0,0,20],[0,0,base+5]];
  add('hardware-cable',[.18,.54,.51],cable.slice(1).flatMap((end,i)=>cableSegment(cable[i],end,1.5)));
  if(puck){
    const radius=Math.max(10,ring/2-.3), z=base+4;
    add('hardware-puck',[.57,.60,.65],lathe([[0,z],[radius*.95,z],[radius,z+2],[radius,z+9],[0,z+9]]));
    add('hardware-led',[.94,.94,.85],lathe([[0,z+9],[radius*.88,z+9],[radius*.88,z+10],[0,z+10]]),true);
  }else{
    const small=scope.fitting===2||scope.fitting===3;
    const socketRadius=Math.max(9,ring/2-.4), start=base+3;
    const socketTop=start+(small?32:40), collarZ=base+(scope.connection?10:4);
    add('hardware-socket',[.25,.27,.30],lathe([[0,start],[socketRadius*.72,start],[socketRadius,start+7],[socketRadius,socketTop-3],[socketRadius*.90,socketTop],[0,socketTop]]));
    add('hardware-ring',[.67,.69,.72],lathe([[socketRadius,collarZ],[socketRadius+5,collarZ],[socketRadius+5,collarZ+3],[socketRadius,collarZ+3],[socketRadius,collarZ]]));
    const screw=small?7:13, bulbRadius=small?22:30, bulbStart=socketTop+5;
    add('hardware-thread',[.63,.65,.70],lathe([[0,socketTop],[screw,socketTop],[screw,bulbStart],[0,bulbStart]]));
    const height=small?55:68;
    add('hardware-bulb',[.94,.91,.80],lathe([[0,bulbStart],[screw,bulbStart],[screw+2,bulbStart+height*.12],[bulbRadius*.74,bulbStart+height*.27],[bulbRadius*.94,bulbStart+height*.46],[bulbRadius,bulbStart+height*.62],[bulbRadius*.94,bulbStart+height*.78],[bulbRadius*.75,bulbStart+height*.9],[bulbRadius*.42,bulbStart+height*.98],[0,bulbStart+height]]),true);
  }
  return parts;
}

// Assembly poses are intentionally independent of each part's print orientation.
function assemblyVertices(vertices,geometry,pose,extraZ=0){
  const center=[geometry.low[0]+geometry.dimensions[0]/2,geometry.low[1]+geometry.dimensions[1]/2,geometry.low[2]];
  const angles=pose.rotation.map(v=>v*Math.PI/180),cos=angles.map(Math.cos),sin=angles.map(Math.sin);
  const result=new Float32Array(vertices.length);
  for(let i=0;i<vertices.length;i+=3){
    const x=vertices[i]-center[0],y=vertices[i+1]-center[1],z=vertices[i+2]-center[2];
    const ry=y*cos[0]-z*sin[0],rz=y*sin[0]+z*cos[0];
    const rx=x*cos[1]+rz*sin[1],zz=-x*sin[1]+rz*cos[1];
    result[i]=rx*cos[2]-ry*sin[2]+pose.position[0];
    result[i+1]=rx*sin[2]+ry*cos[2]+pose.position[1];
    result[i+2]=zz+pose.position[2]+extraZ;
  }
  return result;
}

function makePreview(canvas) {
  const gl = canvas.getContext('webgl2', {antialias: true});
  if (!gl) throw new Error('3D preview is unavailable in this browser. You can still slice.');
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, `#version 300 es
      in vec3 position;
      in vec3 normal;
      in float flag;
      in float paintSlot;
      flat out int vPaintSlot;
      uniform vec2 angles;
      uniform vec2 scale;
      uniform float depthScale;
      out vec3 cameraPoint;
      out vec3 modelPoint;
      out vec3 vNormal;
      out float vFlag;
      out vec3 triangleCorner;
      vec3 turn(vec3 p) {
        float a = angles.x, b = angles.y;
        float x = cos(a)*p.x - sin(a)*p.y;
        float y = sin(a)*p.x + cos(a)*p.y;
        return vec3(x, cos(b)*p.z - sin(b)*y, sin(b)*p.z + cos(b)*y);
      }
      void main() {
        vFlag = flag;
        vPaintSlot = int(paintSlot+0.5);
        int corner = gl_VertexID % 3;
        triangleCorner = vec3(corner == 0 ? 1.0 : 0.0, corner == 1 ? 1.0 : 0.0, corner == 2 ? 1.0 : 0.0);
        modelPoint = position;
        cameraPoint = turn(position);
        // Lighting space has the viewer at +z (the depth buffer uses the opposite sign).
        vNormal = -turn(normal);
        gl_Position = vec4(cameraPoint.xy * scale, cameraPoint.z * depthScale, 1.0);
      }`],
    [gl.FRAGMENT_SHADER, `#version 300 es
      precision highp float;
      in vec3 cameraPoint;
      in vec3 modelPoint;
      uniform float sectionCut;
      in vec3 vNormal;
      in float vFlag;
      uniform vec3 material;
      uniform vec3 paintPalette[4];
      uniform float paintEnabled;
      flat in int vPaintSlot;
      in vec3 triangleCorner;
      uniform float meshPixelRatio;
      uniform float gridPass;
      uniform float highlight;
      uniform float lampLight;
      uniform float lampEmitter;
      uniform vec3 lampPosition;
      uniform vec3 lampTint;
      uniform float lampTransmission;
      uniform float visualFinish;
      out vec4 color;
      void main() {
        if (gridPass > .5) { color = vec4(material, 1.0); return; }
        if (sectionCut > .5 && modelPoint.x > 0.0) discard;
        vec3 base = paintEnabled > .5 ? paintPalette[clamp(vPaintSlot,0,3)] : material;
        if (lampLight < .5 && highlight > .5 && vFlag > 1.5) {
          // Past the limit: red warning stripes, readable on any model color.
          float stripe = step(.5, fract((gl_FragCoord.x + gl_FragCoord.y) / 16.0));
          base = mix(vec3(.93, .16, .14), vec3(.36, .04, .04), stripe);
        } else if (lampLight < .5 && highlight > .5 && vFlag > .5) {
          // Close to the limit: solid amber. Usually prints, but worth a look.
          base = vec3(1.0, .68, .12);
        }
        vec3 faceNormal = -normalize(cross(dFdx(cameraPoint), dFdy(cameraPoint)));
        vec3 n = length(vNormal) > .1 ? normalize(vNormal) : faceNormal;
        if (meshPixelRatio > 0.0 && lampEmitter < .5) {
          if(dot(faceNormal,n)<0.0)faceNormal=-faceNormal;
          n=normalize(mix(n,faceNormal,.8));
        }
        float inside = 1.0;
        if (n.z < 0.0) { n = -n; inside = .6; } // works for any winding; inner walls read darker
        vec3 albedo = pow(base, vec3(2.2));
        vec3 key = normalize(vec3(-.5, .7, .75));
        vec3 fill = normalize(vec3(.75, .1, .55));
        vec3 view = vec3(0.0, 0.0, 1.0);
        // Soft studio light: sky/ground ambient, warm key, cool fill, plastic sheen and a rim.
        vec3 ambient = mix(vec3(.34, .31, .30), vec3(.62, .64, .70), n.y * .5 + .5);
        float k = max(dot(n, key), 0.0);
        float f = max(dot(n, fill), 0.0);
        float exponent = visualFinish<.5 ? 22.0 : visualFinish>1.5 ? 90.0 : 48.0;
        float sheen = pow(max(dot(n, normalize(key + view)), 0.0), exponent);
        float specular = visualFinish<.5 ? .035 : visualFinish>1.5 ? .62 : .2;
        float rim = pow(1.0 - max(n.z, 0.0), 3.0);
        vec3 lit = albedo * (ambient * .36 + vec3(1.0, .96, .9) * k * 1.1 + vec3(.8, .87, 1.0) * f * .28)
          + vec3(specular) * sheen + mix(albedo, vec3(1.0), .35) * rim * .18;
        lit *= inside;
        lit = vec3(1.0) - exp(-lit * 1.55); // gentle tone curve, no blown-out highlights
        vec3 shaded = pow(lit, vec3(1.0 / 2.2));
        if (lampLight > .5) {
          if (lampEmitter > .5) {
            // A lit bulb or puck emits light independently of its surface normal.
            shaded = mix(lampTint,clamp(lampTint+vec3(.23,.23,.36),0.0,1.0),.70+.30*max(n.z,0.0));
          } else {
            // Light passing through the printed shade falls off from the actual emitter.
            vec3 delta = modelPoint - lampPosition;
            float glow = clamp((.22 + .58 * exp(-5.0 * dot(delta,delta)))*lampTransmission,0.0,.97);
            vec3 transmitted = mix(lampTint,clamp(base+lampTint*.22,0.0,1.0),.45);
            shaded = mix(shaded,transmitted,glow);
          }
        }
        if (meshPixelRatio > 0.0) {
          // Render the actual triangle edges using screen-space distance. Narrow the
          // edges for dense meshes instead of fading them away completely.
          vec3 rate = max(fwidth(triangleCorner), vec3(.00001));
          vec3 width = min(vec3(.23),rate*meshPixelRatio*1.05);
          vec3 mask = 1.0-smoothstep(width*.25,width,triangleCorner);
          float coverage = max(mask.x,max(mask.y,mask.z));
          // A dim face with bright edges reads as a wire mesh at both overview
          // and close-up scales. Retain paint colors and the glow of the emitter.
          if(paintEnabled>.5 || lampEmitter>.5){
            float luminance = dot(shaded,vec3(.2126,.7152,.0722));
            vec3 ink=mix(vec3(.88,.93,.98),vec3(.08,.10,.15),smoothstep(.28,.52,luminance));
            shaded=mix(shaded,ink,coverage*(lampEmitter>.5?.35:.60));
          }else{
            vec3 ink=mix(shaded,vec3(.93,.95,.98),.67);
            shaded=mix(shaded*(lampLight>.5?.74:.58),ink,coverage*.93);
          }
        }
        color = vec4(shaded, 1.0);
      }`],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error('3D preview could not start.');
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('3D preview could not start.');
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  const position = gl.getAttribLocation(program, 'position');
  gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(position);
  gl.enable(gl.DEPTH_TEST);
  const angles = gl.getUniformLocation(program, 'angles');
  const scale = gl.getUniformLocation(program, 'scale');
  const depthScaleUniform = gl.getUniformLocation(program, 'depthScale');
  const material = gl.getUniformLocation(program, 'material');
  const lampLightUniform = gl.getUniformLocation(program, 'lampLight');
  const lampEmitterUniform = gl.getUniformLocation(program, 'lampEmitter');
  const lampPositionUniform = gl.getUniformLocation(program, 'lampPosition');
  const lampTintUniform=gl.getUniformLocation(program,'lampTint');
  const lampTransmissionUniform=gl.getUniformLocation(program,'lampTransmission');
  const visualFinishUniform=gl.getUniformLocation(program,'visualFinish');
  let appearance={finish:1,tint:[1,.65,.25],transmission:1};
  let lampPosition = [0,0,0];
  const sectionCutUniform = gl.getUniformLocation(program, 'sectionCut');
  const meshPixelRatio = gl.getUniformLocation(program, 'meshPixelRatio');
  const gridPass = gl.getUniformLocation(program, 'gridPass');
  const gridBuffer = gl.createBuffer();
  let gridCount = 0;
  let plateDepthScale = 1;
  let plateFitZoom = 1;
  const plateFaceVertices = 6;
  let majorGridStart = 0;
  let outlineStart = 0;
  let wordmarkStart = 0;
  let plateInteraction = null;
  const highlightUniform = gl.getUniformLocation(program, 'highlight');
  const normalLocation = gl.getAttribLocation(program, 'normal');
  const normalBuffer = gl.createBuffer();
  const flagLocation = gl.getAttribLocation(program, 'flag');
  const flagBuffer = gl.createBuffer();
  const paintLocation = gl.getAttribLocation(program, 'paintSlot');
  const paintBuffer = gl.createBuffer();
  const paintEnabledUniform = gl.getUniformLocation(program, 'paintEnabled');
  const paintPaletteUniform = gl.getUniformLocation(program, 'paintPalette[0]');
  let paintData = null, paintInteraction = null;
  let highlight = true;
  // A soft contact shadow under the model, drawn on the bed plane.
  const shadowProgram = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, `#version 300 es
      in vec2 corner;
      uniform vec2 angles;
      uniform vec2 scale;
      uniform vec3 center;
      uniform vec2 radius;
      out vec2 uv;
      void main() {
        uv = corner;
        vec3 p = center + vec3(corner * radius, 0.0);
        float a = angles.x, b = angles.y;
        float x = cos(a)*p.x - sin(a)*p.y;
        float y = sin(a)*p.x + cos(a)*p.y;
        vec3 c = vec3(x, cos(b)*p.z - sin(b)*y, sin(b)*p.z + cos(b)*y);
        gl_Position = vec4(c.xy * scale, c.z, 1.0);
      }`],
    [gl.FRAGMENT_SHADER, `#version 300 es
      precision highp float;
      in vec2 uv;
      uniform float strength;
      out vec4 color;
      void main() {
        float d = length(uv);
        color = vec4(0.0, 0.0, 0.0, strength * (1.0 - smoothstep(.15, 1.0, d)));
      }`],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error('3D preview could not start.');
    gl.attachShader(shadowProgram, shader);
  }
  gl.linkProgram(shadowProgram);
  const shadowCorner = gl.getAttribLocation(shadowProgram, 'corner');
  const shadowUniforms = Object.fromEntries(['angles', 'scale', 'center', 'radius', 'strength'].map(name => [name, gl.getUniformLocation(shadowProgram, name)]));
  const shadowBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, shadowBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  let shadow = null;
  let yaw, pitch, zoom, count = 0;
  let tint = [.47, .64, .91];
  let mode = 'studio', lampLight = false, partRanges = null, partTints = {}, cutaway = false;
  const pickProgram = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, `#version 300 es
      in vec3 position;
      uniform vec2 angles;
      uniform vec2 scale;
      flat out int face;
      void main(){
        float a=angles.x,b=angles.y;
        float x=cos(a)*position.x-sin(a)*position.y;
        float y=sin(a)*position.x+cos(a)*position.y;
        vec3 p=vec3(x,cos(b)*position.z-sin(b)*y,sin(b)*position.z+cos(b)*y);
        gl_Position=vec4(p.xy*scale,p.z,1.0);
        face=gl_VertexID/3+1;
      }`],
    [gl.FRAGMENT_SHADER, `#version 300 es
      precision highp float;
      precision highp int;
      flat in int face;
      out vec4 color;
      void main(){color=vec4(float(face&255),float((face>>8)&255),float((face>>16)&255),255.0)/255.0;}`],
  ]) {
    const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw new Error('Paint picking could not start.');
    gl.attachShader(pickProgram,shader);
  }
  gl.linkProgram(pickProgram);
  const pickPosition=gl.getAttribLocation(pickProgram,'position'),pickAngles=gl.getUniformLocation(pickProgram,'angles'),pickScale=gl.getUniformLocation(pickProgram,'scale');
  const pickFramebuffer=gl.createFramebuffer(),pickTexture=gl.createTexture(),pickDepth=gl.createRenderbuffer();
  let pickWidth=0,pickHeight=0,pickSignature='',pointPicker=null,pickFrame=null,measurementOverlay=null;
  function cameraScale(width,height) {
    const fit = !gridCount && canvas.hasAttribute('data-compact-fit') ? 1.18 : 1;
    return [zoom * fit * Math.min(1,height/width), zoom * fit * Math.min(1,width/height)];
  }
  function pickFaces(clientX,clientY,radius,single=false) {
    if(!count||gridCount||(!paintData&&!pointPicker))return [];
    const rect=canvas.getBoundingClientRect(),width=canvas.width,height=canvas.height;
    if(!rect.width||!rect.height)return [];
    gl.bindFramebuffer(gl.FRAMEBUFFER,pickFramebuffer);
    if(pickWidth!==width||pickHeight!==height) {
      pickWidth=width;pickHeight=height;pickSignature='';
      gl.bindTexture(gl.TEXTURE_2D,pickTexture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,pickTexture,0);
      gl.bindRenderbuffer(gl.RENDERBUFFER,pickDepth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,width,height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,pickDepth);
    }
    const signature=[yaw,pitch,...cameraScale(width,height),width,height,count].join(':');
    if(pickSignature!==signature) {
      pickSignature=signature;
      gl.viewport(0,0,width,height);gl.disable(gl.DITHER);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.useProgram(pickProgram);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.enableVertexAttribArray(pickPosition);gl.vertexAttribPointer(pickPosition,3,gl.FLOAT,false,0,0);
      gl.uniform2f(pickAngles,yaw,pitch);gl.uniform2f(pickScale,...cameraScale(width,height));
      gl.drawArrays(gl.TRIANGLES,0,count);gl.enable(gl.DITHER);
    }
    const cx=(clientX-rect.left)*width/rect.width,cy=(rect.bottom-clientY)*height/rect.height;
    const rx=radius*width/rect.width,ry=radius*height/rect.height;
    const x=Math.max(0,Math.floor(cx-rx)),y=Math.max(0,Math.floor(cy-ry));
    const w=Math.min(width-x,Math.ceil(cx+rx)-x),h=Math.min(height-y,Math.ceil(cy+ry)-y);
    const found=new Set();let nearest=-1,nearestDistance=Infinity;
    if(w>0&&h>0) {
      const pixels=new Uint8Array(w*h*4);gl.readPixels(x,y,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      for(let j=0;j<h;j++)for(let i=0;i<w;i++){
        if(((x+i-cx)/rx)**2+((y+j-cy)/ry)**2>1)continue;
        const offset=(j*w+i)*4,id=pixels[offset]+256*pixels[offset+1]+65536*pixels[offset+2];
        if(id){found.add(id-1);const distance=((x+i+.5-cx)/rx)**2+((y+j+.5-cy)/ry)**2;if(distance<nearestDistance){nearestDistance=distance;nearest=id-1;}}
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.useProgram(program);gl.viewport(0,0,width,height);
    return single?(nearest<0?[]:[nearest]):[...found];
  }
  function pickSurfacePoint(clientX,clientY){
    if(!pickFrame)return null;
    const [face]=pickFaces(clientX,clientY,3,true);
    if(face===undefined)return null;
    const {vertices,center,k}=pickFrame,rect=canvas.getBoundingClientRect();
    const [sx,sy]=cameraScale(canvas.width,canvas.height);
    const target=[(2*(clientX-rect.left)/rect.width-1)/sx,(1-2*(clientY-rect.top)/rect.height)/sy];
    const corners=[0,1,2].map(i=>Array.from(vertices.subarray(face*9+i*3,face*9+i*3+3)));
    const project=point=>{
      const [x,y,z]=point.map((v,i)=>(v-center[i])*k);
      const u=Math.cos(yaw)*x-Math.sin(yaw)*y;
      const v=Math.sin(yaw)*x+Math.cos(yaw)*y;
      return [u,Math.cos(pitch)*z-Math.sin(pitch)*v];
    };
    const [a,b,c]=corners.map(project),u=[b[0]-a[0],b[1]-a[1]],v=[c[0]-a[0],c[1]-a[1]];
    const d=[target[0]-a[0],target[1]-a[1]],det=u[0]*v[1]-u[1]*v[0];
    if(Math.abs(det)<1e-12)return null;
    const wb=(d[0]*v[1]-d[1]*v[0])/det,wc=(u[0]*d[1]-u[1]*d[0])/det;
    const weights=[1-wb-wc,wb,wc].map(w=>Math.max(0,Math.min(1,w)));
    const sum=weights.reduce((x,y)=>x+y,0)||1;
    return corners[0].map((_,i)=>corners.reduce((total,p,j)=>total+p[i]*weights[j]/sum,0));
  }
  function uploadPaint() {
    if(!paintData)return;
    const bytes=new Uint8Array(paintData.slots.length*3);
    for(let i=0;i<paintData.slots.length;i++)bytes.fill(paintData.slots[i],i*3,i*3+3);
    gl.bindBuffer(gl.ARRAY_BUFFER,paintBuffer);gl.bufferData(gl.ARRAY_BUFFER,bytes,gl.DYNAMIC_DRAW);
  }


  function draw() {
    if (canvas.hidden) return;
    const pixelRatio = Math.min(devicePixelRatio, 2);
    const width = Math.max(1, Math.round(canvas.clientWidth * pixelRatio));
    const height = Math.max(1, Math.round(canvas.clientHeight * pixelRatio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    // Transparent clear so the canvas's CSS background shows through.
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const [sx,sy] = cameraScale(width,height);
    const mesh = mode === 'mesh' && count > 0;
    if (shadow && count && !mesh && pitch < .05) {
      gl.useProgram(shadowProgram);
      gl.uniform2f(shadowUniforms.angles, yaw, pitch);
      gl.uniform2f(shadowUniforms.scale, sx, sy);
      gl.uniform3fv(shadowUniforms.center, shadow.center);
      gl.uniform2fv(shadowUniforms.radius, shadow.radius);
      gl.uniform1f(shadowUniforms.strength, .45 * Math.min(1, -pitch * 4 + .2));
      gl.bindBuffer(gl.ARRAY_BUFFER, shadowBuffer);
      gl.enableVertexAttribArray(shadowCorner);
      gl.vertexAttribPointer(shadowCorner, 2, gl.FLOAT, false, 0, 0);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.disableVertexAttribArray(shadowCorner);
      gl.useProgram(program);
    }
    gl.uniform2f(angles, yaw, pitch);
    gl.uniform2f(scale, sx, sy);
    gl.uniform1f(depthScaleUniform, gridCount ? plateDepthScale : 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 0, 0);
    if (normalLocation >= 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, normalBuffer);
      gl.enableVertexAttribArray(normalLocation);
      gl.vertexAttribPointer(normalLocation, 3, gl.FLOAT, false, 0, 0);
    }
    if (flagLocation >= 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, flagBuffer);
      gl.enableVertexAttribArray(flagLocation);
      gl.vertexAttribPointer(flagLocation, 1, gl.FLOAT, false, 0, 0);
    }
    const lighting = lampLight && !gridCount;
    gl.uniform1f(highlightUniform, highlight && !lighting && !paintInteraction ? 1 : 0);
    gl.uniform1f(paintEnabledUniform,paintData ? 1 : 0);
    if(paintData) {
      gl.bindBuffer(gl.ARRAY_BUFFER,paintBuffer);gl.enableVertexAttribArray(paintLocation);gl.vertexAttribPointer(paintLocation,1,gl.UNSIGNED_BYTE,false,0,0);
      gl.uniform3fv(paintPaletteUniform,paintData.colors.flatMap(value=>[1,3,5].map(i=>parseInt(value.slice(i,i+2),16)/255)));
    } else {gl.disableVertexAttribArray(paintLocation);gl.vertexAttrib1f(paintLocation,0);}
    gl.uniform1f(meshPixelRatio, mesh ? pixelRatio : 0);
    gl.uniform3fv(material, tint);
    gl.uniform1f(gridPass, 0);
    gl.uniform1f(sectionCutUniform, 0);
    gl.uniform1f(lampEmitterUniform, 0);
    gl.uniform3fv(lampPositionUniform, lampPosition);
    gl.uniform3fv(lampTintUniform,appearance.tint);
    gl.uniform1f(lampTransmissionUniform,appearance.transmission);
    gl.uniform1f(visualFinishUniform,appearance.finish);
    if (partRanges) {
      for (const range of partRanges) {
        gl.uniform3fv(material,range.color || partTints[range.key] || tint);
        gl.uniform1f(visualFinishUniform,range.color?1:appearance.finish);
        gl.uniform1f(sectionCutUniform,cutaway && range.section ? 1 : 0);
        gl.uniform1f(lampLightUniform,lighting && range.lit ? 1 : 0);
        gl.uniform1f(lampEmitterUniform,lighting && range.emitter ? 1 : 0);
        gl.drawArrays(gl.TRIANGLES,range.start,range.count);
      }
    } else {
      gl.uniform1f(lampLightUniform,lighting ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES,0,count);
    }
    if (gridCount) {
      gl.bindBuffer(gl.ARRAY_BUFFER, gridBuffer);
      gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 0, 0);
      gl.disableVertexAttribArray(normalLocation);
      gl.disableVertexAttribArray(flagLocation);
      gl.disableVertexAttribArray(paintLocation);
      gl.uniform1f(paintEnabledUniform,0);
      gl.uniform1f(gridPass, 1);
      gl.uniform3fv(material, [.19, .20, .23]);
      gl.drawArrays(gl.TRIANGLES, 0, plateFaceVertices);
      gl.uniform3fv(material, [.28, .30, .34]);
      gl.drawArrays(gl.LINES, plateFaceVertices, majorGridStart - plateFaceVertices);
      gl.uniform3fv(material, [.41, .44, .49]);
      gl.drawArrays(gl.LINES, majorGridStart, outlineStart - majorGridStart);
      gl.uniform3fv(material, [.67, .79, .74]);
      gl.drawArrays(gl.LINES, outlineStart, wordmarkStart - outlineStart);
      gl.uniform3fv(material, [.79, .87, .83]);
      gl.drawArrays(gl.TRIANGLES, wordmarkStart, gridCount - wordmarkStart);
      gl.uniform1f(gridPass, 0);
    }
    measurementOverlay?.(projectedPoint);
  }
  function projectedPoint(point){
    if(!pickFrame)return null;
    const {center,k}=pickFrame;
    const [x,y,z]=point.map((value,i)=>(value-center[i])*k);
    const u=Math.cos(yaw)*x-Math.sin(yaw)*y;
    const v=Math.sin(yaw)*x+Math.cos(yaw)*y;
    const [sx,sy]=cameraScale(canvas.width,canvas.height);
    return [(1+u*sx)*canvas.clientWidth/2,(1-(Math.cos(pitch)*z-Math.sin(pitch)*v)*sy)*canvas.clientHeight/2];
  }
  function reset() {
    const section = cutaway && partRanges?.some(range=>range.section) && !gridCount;
    yaw = section ? -Math.PI/2 : gridCount ? Math.PI - .72 : -.55;
    pitch = section ? 0 : gridCount ? -.85 : -.55; // negative looks down at the bed
    zoom = gridCount ? plateFitZoom : 1;
    draw();
  }
  let drawFrame = 0;
  function scheduleDraw() {
    if (!drawFrame) drawFrame = requestAnimationFrame(() => { drawFrame = 0; draw(); });
  }
  function orbit(dx, dy) {
    yaw += dx;
    const maxPitch = gridCount ? -.32 : 1.55;
    pitch = Math.max(-Math.PI / 2, Math.min(maxPitch, pitch + dy));
    scheduleDraw();
  }
  function changeZoom(factor) {
    zoom = Math.max(gridCount ? plateFitZoom * .7 : .55, Math.min(gridCount ? 12 : 6, zoom * factor));
    scheduleDraw();
  }
  function platePartAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const px = 2 * (clientX - rect.left) / rect.width - 1;
    const py = 1 - 2 * (clientY - rect.top) / rect.height;
    const sx = zoom * Math.min(1, rect.height / rect.width);
    const sy = zoom * Math.min(1, rect.width / rect.height);
    const {center, k, boxes} = plateInteraction;
    let closest = Infinity, picked = -1;
    for (const [index, [x, y, width, depth, height]] of boxes.entries()) {
      const corners = [x, x + width].flatMap(a => [y, y + depth].flatMap(b => [0, height].map(c => {
        const u = (a - center[0]) * k, v = (b - center[1]) * k;
        const z = (c - center[2]) * k;
        return [(Math.cos(yaw) * u - Math.sin(yaw) * v) * sx,
          (Math.cos(pitch) * z - Math.sin(pitch) * (Math.sin(yaw) * u + Math.cos(yaw) * v)) * sy];
      })));
      const xs = corners.map(p => p[0]), ys = corners.map(p => p[1]);
      const left = Math.min(...xs), right = Math.max(...xs), bottom = Math.min(...ys), top = Math.max(...ys);
      if (px < left || px > right || py < bottom || py > top) continue;
      const distance = Math.hypot(px - (left + right) / 2, py - (bottom + top) / 2);
      if (distance < closest) { closest = distance; picked = index; }
    }
    return picked;
  }

  let drag = null;
  const touches=new Map();
  let pinchDistance=0;
  function touchDistance(){
    const [a,b]=[...touches.values()];
    return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0;
  }
  canvas.addEventListener('pointerdown', event => {
    if(event.button!==0)return;
    if(event.pointerType==='touch'&&!paintInteraction?.active()){
      touches.set(event.pointerId,{x:event.clientX,y:event.clientY});
      canvas.setPointerCapture(event.pointerId);
      if(touches.size>1){
        drag=null;
        pinchDistance=touchDistance();
        return;
      }
    }
    if (drag) return;
    canvas.setPointerCapture(event.pointerId);
    if(paintInteraction?.active()) {
      const fill=paintInteraction.fill?.();
      drag={id:event.pointerId,x:event.clientX,y:event.clientY,painting:true,fill};
      if(fill){
        const [face]=pickFaces(event.clientX,event.clientY,2,true);
        if(face!==undefined)paintInteraction.applyFill(face);
      }else{
        paintInteraction.start();
        paintInteraction.apply(pickFaces(event.clientX,event.clientY,paintInteraction.radius()));
      }
      return;
    }
    drag = {id: event.pointerId, x: event.clientX, y: event.clientY,
      pickStart:pointPicker?[event.clientX,event.clientY]:null,
      part: plateInteraction && !event.shiftKey ? platePartAt(event.clientX, event.clientY) : -1};
  });
  canvas.addEventListener('pointermove', event => {
    if(touches.has(event.pointerId)){
      touches.set(event.pointerId,{x:event.clientX,y:event.clientY});
      if(touches.size>1){
        const distance=touchDistance();
        if(distance>0&&pinchDistance>0)changeZoom(distance/pinchDistance);
        pinchDistance=distance;
        return;
      }
    }
    if (drag?.id !== event.pointerId) return;
    if(drag.painting) {
      if(drag.fill)return;
      // Sample along fast strokes rather than leaving gaps between pointer events.
      const radius=paintInteraction.radius(),dx=event.clientX-drag.x,dy=event.clientY-drag.y;
      const steps=Math.min(20,Math.max(1,Math.ceil(Math.hypot(dx,dy)/Math.max(3,radius*.65))));
      const faces=new Set();
      for(let i=1;i<=steps;i++)for(const face of pickFaces(drag.x+dx*i/steps,drag.y+dy*i/steps,radius))faces.add(face);
      drag.x=event.clientX;drag.y=event.clientY;
      paintInteraction.apply([...faces]);return;
    }
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (drag.part < 0 || !plateInteraction) {
      orbit(dx * .012, dy * .012);
      return;
    }
    if (!dx && !dy) return;
    const pixelsPerMm = Math.min(canvas.clientWidth, canvas.clientHeight) * zoom * plateInteraction.k / 2;
    if (!pixelsPerMm) return;
    const u = dx / pixelsPerMm, v = dy / (pixelsPerMm * Math.sin(pitch));
    plateInteraction.move(drag.part, Math.cos(yaw) * u + Math.sin(yaw) * v,
      -Math.sin(yaw) * u + Math.cos(yaw) * v);
  });
  canvas.addEventListener('pointerup',event=>{
    if(!pointPicker||drag?.id!==event.pointerId||!drag.pickStart||Math.hypot(event.clientX-drag.pickStart[0],event.clientY-drag.pickStart[1])>6)return;
    const point=pickSurfacePoint(event.clientX,event.clientY);
    pointPicker?.(point);
  });
  canvas.addEventListener('lostpointercapture', event => {
    if (drag?.id === event.pointerId) { if(drag.painting&&!drag.fill)paintInteraction?.end(); drag = null; }
    if(touches.delete(event.pointerId)){
      pinchDistance=touchDistance();
      if(touches.size===1&&!drag){
        const [id,point]=touches.entries().next().value;
        drag={id,...point,part:-1};
      }
    }
  });
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    changeZoom(Math.exp(-event.deltaY * .001));
  }, {passive: false});
  canvas.addEventListener('keydown', event => {
    const moves = {ArrowLeft: [-.14, 0], ArrowRight: [.14, 0], ArrowUp: [0, -.14], ArrowDown: [0, .14]};
    if (moves[event.key]) {
      event.preventDefault();
      orbit(...moves[event.key]);
    } else if (['+', '=', '-'].includes(event.key)) {
      event.preventDefault();
      changeZoom(event.key === '-' ? .88 : 1.14);
    }
  });
  new ResizeObserver(draw).observe(canvas);
  reset();
  return {
    reset,
    setLampLight(on) { lampLight = Boolean(on); draw(); },
    setAppearance(value) {appearance=value;draw();},
    setCutaway(on, focus = false) { cutaway = Boolean(on); if(focus)reset();else draw(); },
    setPointPicker(callback) {pointPicker=callback;canvas.toggleAttribute('data-point-picker',Boolean(callback));},
    setMeasurementOverlay(callback) {measurementOverlay=callback;draw();},
    thumbnail(width=180,height=128){
      if(!count)return '';
      draw();
      const image=document.createElement('canvas');
      image.width=width;image.height=height;
      const context=image.getContext('2d'),ratio=Math.min(image.width/canvas.width,image.height/canvas.height);
      context.fillStyle='#29292e';context.fillRect(0,0,image.width,image.height);
      const w=canvas.width*ratio,h=canvas.height*ratio;
      context.drawImage(canvas,(image.width-w)/2,(image.height-h)/2,w,h);
      return image.toDataURL('image/webp',.75);
    },
    setPaintInteraction(value) { if (!value && drag?.painting) drag=null; paintInteraction=value; draw(); },
    updatePaint(value) { paintData=value; uploadPaint(); scheduleDraw(); },
    setColors(hex, colors = {}) {
      const rgb = value => [1,3,5].map(i=>parseInt(value.slice(i,i+2),16)/255);
      tint=rgb(hex);
      partTints=Object.fromEntries(Object.entries(colors).map(([key,value])=>[key,rgb(value)]));
      draw();
    },
    lookAt(view) {
      yaw = view === 'side' ? -Math.PI / 2 : 0;
      pitch = 0;
      draw();
    },
    // Tilt the camera to look up at the underside, where overhangs usually are.
    lookFromBelow() {
      if (gridCount) return;
      pitch = .5;
      draw();
    },
    setHighlight(on) {
      highlight = Boolean(on);
      draw();
    },
    setMode(next) {
      mode = next === 'mesh' ? 'mesh' : 'studio';
      draw();
    },
    clear() { count = 0; pickFrame=null; gridCount = 0; plateInteraction = null; shadow = null; paintData=null; pickSignature=''; draw(); },
    // flags (optional): per-vertex overhang flags from overhangFlags(), computed before normalizing.
    show(vertices, geometry, flags, bed = null, interaction = null, ranges = null, paint = null, preparedNormals = null) {
      partRanges = ranges; paintData=paint; pickSignature=''; uploadPaint();
      gl.bindBuffer(gl.ARRAY_BUFFER, flagBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, flags && flags.length === vertices.length / 3
        ? flags : new Float32Array(vertices.length / 3), gl.STATIC_DRAW);
      const {dimensions, low} = geometry;
      const high = dimensions.map((value, axis) => value + low[axis]);
      const span = interaction ? Math.hypot(bed[0], bed[1]) : Math.hypot(...dimensions);
      const center = interaction ? [bed[0] / 2, bed[1] / 2, 0] : high.map((value, axis) => (value + low[axis]) / 2);
      gl.bindBuffer(gl.ARRAY_BUFFER, normalBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, preparedNormals||smoothNormals(vertices), gl.STATIC_DRAW);
      const k = 1.65 / span;
      pickFrame={vertices,center,k};
      vertices = vertices.map((value, i) => (value - center[i % 3]) * k);
      const emitter=partRanges?.find(range=>range.emitter);
      lampPosition=[0,0,0];
      if(emitter){
        const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
        for(let i=emitter.start*3;i<(emitter.start+emitter.count)*3;i++){
          const axis=i%3;
          min[axis]=Math.min(min[axis],vertices[i]);
          max[axis]=Math.max(max[axis],vertices[i]);
        }
        lampPosition=min.map((value,axis)=>(value+max[axis])/2);
      }
      shadow = {center: [0, 0, (low[2] - center[2]) * k - .002], radius: [dimensions[0] * k * .62 + .04, dimensions[1] * k * .62 + .04]};
      gridCount = 0;
      plateInteraction = interaction && {...interaction, center, k};
      if (bed) {
        const [width, depth] = bed;
        // Fit the farthest bed corner in the depth range at every orbit angle.
        const depthRadius = Math.hypot(
          Math.max(Math.abs(center[0]), Math.abs(width - center[0])) * k,
          Math.max(Math.abs(center[1]), Math.abs(depth - center[1])) * k,
          Math.max(Math.abs(center[2] * k) + .004, Math.abs((high[2] - center[2]) * k)));
        plateDepthScale = .99 / Math.max(1, depthRadius);
        plateFitZoom = .88 / Math.max(.825, depthRadius);
        const point = (x, y, belowBed) => [
          (x - center[0]) * k, (y - center[1]) * k, -center[2] * k - belowBed,
        ];
        const vertices = [];
        const rectangle = (left, front, right, back) => {
          const corners = [[left, front], [right, front], [right, back], [left, back]];
          vertices.push(...[0, 1, 2, 0, 2, 3].flatMap(i => point(...corners[i], .004)));
        };
        const line = (x1, y1, x2, y2) => vertices.push(
          ...point(x1, y1, .001), ...point(x2, y2, .001));
        rectangle(0, 0, width, depth);
        for (let x = 10; x < width; x += 10) if (x % 50) line(x, 0, x, depth);
        for (let y = 10; y < depth; y += 10) if (y % 50) line(0, y, width, y);
        majorGridStart = vertices.length / 3;
        for (let x = 50; x < width; x += 50) line(x, 0, x, depth);
        for (let y = 50; y < depth; y += 50) line(0, y, width, y);
        outlineStart = vertices.length / 3;
        const outline = [[0, 0], [width, 0], [width, depth], [0, depth], [0, 0]];
        for (let i = 1; i < outline.length; i++) line(...outline[i - 1], ...outline[i]);
        wordmarkStart = vertices.length / 3;
        // Thick lettering along the left edge, projected with the bed.
        const glyphs = [
          ['0004444202'], ['00022343'], ['2022', '2324'], ['000223434240'],
          ['1232', '242030'], ['040040'], ['024240000141'], ['040040423202'],
        ];
        const unit = Math.min(width, depth) * .006;
        const wordStart = depth * .96;
        const wordBase = width * .025;
        glyphs.forEach((strokes, index) => {
          for (const stroke of strokes) {
            for (let i = 2; i < stroke.length; i += 2) {
              const x1 = wordBase + Number(stroke[i - 1]) * unit;
              const y1 = wordStart - (index * 5 + Number(stroke[i - 2])) * unit;
              const x2 = wordBase + Number(stroke[i + 1]) * unit;
              const y2 = wordStart - (index * 5 + Number(stroke[i])) * unit;
              const length = Math.hypot(x2 - x1, y2 - y1);
              const nx = (y1 - y2) * unit * .27 / length, ny = (x2 - x1) * unit * .27 / length;
              const corners = [[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]];
              vertices.push(...[0, 1, 2, 0, 2, 3].flatMap(j => point(...corners[j], .001)));
            }
          }
        });
        gl.bindBuffer(gl.ARRAY_BUFFER, gridBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
        gridCount = vertices.length / 3;
        shadow = null;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
      count = vertices.length / 3;
      draw();
    },

  };
}

/* Split at the control heights before reshaping, including meshes with very few faces. */
function reshapeSilhouette(vertices, points, fixedBase = 0) {
  if (!points) return vertices;
  points = points.map(([right, height, left=right, near=right, far=near]) => [right,height,left,near,far]);
  if (!points.some(([right,height,left,near,far],i) => height!==i/4 || [right,left,near,far].some(v=>v!==1))) return vertices;
  const {low, dimensions} = inspectGeometry(vertices);
  const floor = low[2] + fixedBase;
  const height = dimensions[2] - fixedBase;
  if (height <= 0) return vertices;
  if (fixedBase) points[0] = [1, 0, 1, 1, 1];
  const cx = low[0] + dimensions[0] / 2, cy = low[1] + dimensions[1] / 2;
  const output = [];
  const cut = (polygon, plane, above, axis = 2) => {
    const result = [];
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i], b = polygon[(i + 1) % polygon.length];
      const inside = point => above ? point[axis] >= plane : point[axis] <= plane;
      if (inside(a)) result.push(a);
      if (inside(a) !== inside(b) && a[axis] !== plane && b[axis] !== plane) {
        const [p, q] = a[axis] < b[axis] ? [a, b] : [b, a];
        const f = (plane - p[axis]) / (q[axis] - p[axis]);
        result.push(p.map((value,i)=>i===axis?plane:value+f*(q[i]-value)));
      }
    }
    return result;
  };
  const transformed = ([x, y, z]) => {
    if (z <= floor && fixedBase) return [x, y, z];
    const t = Math.max(0, Math.min(4, (z - floor) / height * 4));
    const i = Math.min(3, Math.floor(t)), u = t - i;
    const [a, b] = [points[i], points[i + 1]];
    const interpolate = axis=>a[axis]+(b[axis]-a[axis])*u;
    return [cx + (x - cx) * interpolate(x>=cx?0:2),
            cy + (y - cy) * interpolate(y>=cy?3:4), floor + height * (a[1] + (b[1] - a[1]) * u)];
  };
  const asymmetric = [points.some(p=>p[0]!==p[2]), points.some(p=>p[3]!==p[4])];
  const emit = (polygon, axis = 0) => {
    if (polygon.length < 3) return;
    if (axis < 2) {
      const center = axis===0?cx:cy;
      if (asymmetric[axis] && polygon.some(p=>p[axis]<center) && polygon.some(p=>p[axis]>center)) {
        emit(cut(polygon,center,false,axis),axis+1);
        emit(cut(polygon,center,true,axis),axis+1);
      } else emit(polygon,axis+1);
      return;
    }
    const [first, ...rest] = polygon.map(transformed);
    for (let i = 1; i < rest.length; i++) output.push(...first, ...rest[i - 1], ...rest[i]);
  };
  for (let offset = 0; offset < vertices.length; offset += 9) {
    let polygon = [0, 3, 6].map(i => Array.from(vertices.subarray(offset + i, offset + i + 3)));
    for (let i = fixedBase ? 0 : 1; i < 4 && polygon.length > 2; i++) {
      const plane = floor + height * i / 4;
      if (polygon.every(point => point[2] <= plane)) break;
      if (polygon.every(point => point[2] >= plane)) continue;
      emit(cut(polygon, plane, false));
      polygon = cut(polygon, plane, true);
    }
    emit(polygon);
  }
  return Float32Array.from(output);
}

// Collapse very small display triangles into a spatial grid. The original
// mesh remains the source for edits, export and print checks.
function displayMesh(vertices, maxFaces=160000) {
  if(vertices.length/9<=maxFaces)return vertices;
  const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<vertices.length;i+=3)for(let axis=0;axis<3;axis++){
    low[axis]=Math.min(low[axis],vertices[i+axis]);high[axis]=Math.max(high[axis],vertices[i+axis]);
  }
  const span=Math.max(...high.map((value,i)=>value-low[i]));
  let step=span/280;
  for(let attempt=0;attempt<4;attempt++){
    const clusters=new Map(), indices=new Uint32Array(vertices.length/3), sums=[];
    for(let i=0;i<vertices.length;i+=3){
      const x=Math.round((vertices[i]-low[0])/step),y=Math.round((vertices[i+1]-low[1])/step),z=Math.round((vertices[i+2]-low[2])/step);
      const key=(x*1024+y)*1024+z;
      let id=clusters.get(key);
      if(id===undefined){id=sums.length/4;clusters.set(key,id);sums.push(0,0,0,0);}
      const j=id*4;sums[j]+=vertices[i];sums[j+1]+=vertices[i+1];sums[j+2]+=vertices[i+2];sums[j+3]++;
      indices[i/3]=id;
    }
    const faces=[],seen=new Set();
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i],b=indices[i+1],c=indices[i+2];
      if(a===b||a===c||b===c)continue;
      const key=[a,b,c].sort((x,y)=>x-y).join(':');
      if(seen.has(key))continue;
      seen.add(key);faces.push(a,b,c);
    }
    if(faces.length/3<=maxFaces||attempt===3){
      if(!faces.length)return vertices;
      const result=new Float32Array(faces.length*3);
      for(let i=0;i<faces.length;i++){
        const j=faces[i]*4,count=sums[j+3];
        result[i*3]=sums[j]/count;result[i*3+1]=sums[j+1]/count;result[i*3+2]=sums[j+2]/count;
      }
      return result;
    }
    step*=Math.max(1.25,Math.sqrt(faces.length/3/maxFaces));
  }
}
function styleImportedMesh(vertices, style, fixedBase = 0, fixedTop = 0) {
  if (style.pattern === 'none' && style.surface === 'smooth') return vertices;
  const {low, dimensions} = inspectGeometry(vertices);
  const [width, depth, height] = dimensions;
  const cx = low[0] + width / 2, cy = low[1] + depth / 2;
  const strength = style.strength / 100;
  const twist = style.twist * Math.PI / 180;
  const midpoint = (a,b) => a.map((v,i)=>(v+b[i])/2);
  const triangles = vertices.length / 9;
  const passes = Math.min(4, Math.max(0, Math.floor(Math.log(Math.max(1,180000 / triangles))/Math.log(4))));
  const result = new Float32Array(vertices.length * 4 ** passes);
  let offset = 0;
  function pointAt(x,y,z) {
    const dx=x-cx, dy=y-cy, r=Math.hypot(dx,dy), t=(z-low[2])/height;
    if(r<.001) return [x,y,z];
    const angle=Math.atan2(dy,dx), phase=style.count*angle;
    const wave=a=>(1+Math.cos(a))/2;
    let relief=0;
    if(style.pattern==='ribs') relief+=style.depth*wave(phase);
    if(style.pattern==='twist') relief+=style.depth*wave(phase+twist*t);
    if(style.pattern==='waves') relief+=style.depth*wave(Math.PI*2*Math.max(1,Math.round(style.count/4))*t);
    if(style.pattern==='cushion') relief+=style.depth*wave(phase)**1.5*(1-wave(Math.PI*2*Math.max(1,Math.round(style.count/4))*t));
    if(style.pattern==='diamond') relief+=style.depth*Math.max(wave(phase+Math.max(Math.PI,twist)*t),
      wave(phase-Math.max(Math.PI,twist)*t))**3;
    if(style.surface==='ridged') relief+=(.2+.8*strength)*wave(2*Math.PI*(z-low[2])/1.6);
    if(style.surface==='knurled') relief+=(.2+.8*strength)*wave(32*angle)*wave(2*Math.PI*(z-low[2])/2);
    if(style.surface==='faceted') {
      const sides=Math.round(24-18*strength), step=2*Math.PI/sides;
      relief-=Math.min(2,r)*(1-Math.cos(step/2)/Math.cos(angle-Math.round(angle/step)*step));
    }
    const fade=Math.max(0,Math.min(1,(z-low[2]-fixedBase)/Math.min(3,height/2),(height*(1-t)-fixedTop)/Math.min(3,height/2)));
    return [x+dx/r*relief*fade,y+dy/r*relief*fade,z];
  }
  function split(a,b,c,left) {
    if(!left) { for(const p of [a,b,c]) {result.set(pointAt(...p),offset);offset+=3;} return; }
    const ab=midpoint(a,b),bc=midpoint(b,c),ca=midpoint(c,a);
    split(a,ab,ca,left-1); split(ab,b,bc,left-1); split(ca,bc,c,left-1); split(ab,bc,ca,left-1);
  }
  if(!passes){
    for(let i=0;i<vertices.length;i+=3)result.set(pointAt(vertices[i],vertices[i+1],vertices[i+2]),i);
  }else for(let i=0;i<vertices.length;i+=9) split(...[0,3,6].map(j=>Array.from(vertices.subarray(i+j,i+j+3))),passes);
  return result;
}

/* Shared STL transforms for the editor and geometry worker. */
const multiply = (a, b) => [0, 1, 2].flatMap(r => [0, 1, 2].map(c => a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]));
const TURNS = {x: [1, 0, 0, 0, 0, -1, 0, 1, 0], y: [0, 0, 1, 0, 1, 0, -1, 0, 0], z: [0, -1, 0, 1, 0, 0, 0, 0, 1]};
// A turn moves the stretch with the model, so a stretched width stays the model's width.
const turnSize = (turn, size) => [0, 1, 2].map(r => [0, 1, 2].reduce((sum, c) => sum + Math.abs(turn[r * 3 + c]) * size[c], 0));
function transformStl(raw, turn, size, mirror) {
  const m = mirror ? multiply(turn, [-1, 0, 0, 0, 1, 0, 0, 0, 1]) : turn;
  const out = new Float32Array(raw.length);
  for (let i = 0; i < raw.length; i += 3) {
    const x = raw[i], y = raw[i + 1], z = raw[i + 2];
    out[i] = (m[0] * x + m[1] * y + m[2] * z) * size[0];
    out[i + 1] = (m[3] * x + m[4] * y + m[5] * z) * size[1];
    out[i + 2] = (m[6] * x + m[7] * y + m[8] * z) * size[2];
  }
  if (mirror) {
    // A mirror flips the triangles inside out; swap two corners so they face outward again.
    for (let t = 0; t < out.length; t += 9) {
      for (let a = 0; a < 3; a++) { const swap = out[t + 3 + a]; out[t + 3 + a] = out[t + 6 + a]; out[t + 6 + a] = swap; }
    }
  }
  return restOnBed(out);
}
function flattenStlAboveBase(raw, {bottom, height, fixed, target}) {
  const result = raw.slice();
  const boundary = bottom + fixed;
  const scale = (target - fixed) / (height - fixed);
  for (let i = 2; i < result.length; i += 3) {
    if (result[i] > boundary) result[i] = boundary + (result[i] - boundary) * scale;
  }
  return result;
}
/* Paint uses a subdivided copy of a single part. Subdivision adds coplanar faces without changing its shape. */
const PAINT_MAX_FACES = 500000;
function paintFingerprint(vertices) {
  const words=new Uint32Array(vertices.buffer,vertices.byteOffset,vertices.length);
  let hash=2166136261;
  for(const value of words)hash=Math.imul(hash^value,16777619);
  return `${vertices.length}:${(hash>>>0).toString(16)}`;
}
function paintSubdivision(vertices,passes) {
  let source=vertices;
  for(let pass=0;pass<passes;pass++) {
    const output=new Float32Array(source.length*4);
    for(let i=0;i<source.length;i+=9) {
      const a=source.subarray(i,i+3),b=source.subarray(i+3,i+6),c=source.subarray(i+6,i+9);
      const ab=[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2];
      const bc=[(b[0]+c[0])/2,(b[1]+c[1])/2,(b[2]+c[2])/2];
      const ca=[(c[0]+a[0])/2,(c[1]+a[1])/2,(c[2]+a[2])/2];
      output.set([...a,...ab,...ca,...ab,...b,...bc,...ca,...bc,...c,...ab,...bc,...ca],i*4);
    }
    source=output;
  }
  return source;
}
// Build a welded edge graph for the printable paint triangles. A boundary or
// ambiguous/non-manifold edge is left disconnected so the fill cannot jump it.
function paintTopology(vertices) {
  const faces=vertices.length/9, cornerIds=new Uint32Array(faces*3);
  const normals=new Float32Array(faces*3), neighbors=new Int32Array(faces*3).fill(-1);
  let largest=1;
  for(const value of vertices)largest=Math.max(largest,Math.abs(value));
  const tolerance=Math.max(1e-6,largest*1e-7), corners=new Map();
  for(let i=0;i<vertices.length;i+=3){
    const key=Math.round(vertices[i]/tolerance)+','+Math.round(vertices[i+1]/tolerance)+','+Math.round(vertices[i+2]/tolerance);
    let id=corners.get(key);
    if(id===undefined){id=corners.size;corners.set(key,id);}
    cornerIds[i/3]=id;
  }
  const stride=corners.size,edges=new Map();
  corners.clear();
  for(let face=0;face<faces;face++){
    const offset=face*9, a=face*3;
    const bx=vertices[offset+3]-vertices[offset],by=vertices[offset+4]-vertices[offset+1],bz=vertices[offset+5]-vertices[offset+2];
    const cx=vertices[offset+6]-vertices[offset],cy=vertices[offset+7]-vertices[offset+1],cz=vertices[offset+8]-vertices[offset+2];
    const nx=by*cz-bz*cy,ny=bz*cx-bx*cz,nz=bx*cy-by*cx,length=Math.hypot(nx,ny,nz);
    if(!length)continue;
    normals[a]=nx/length;normals[a+1]=ny/length;normals[a+2]=nz/length;
    for(let side=0;side<3;side++){
      const edge=a+side,from=cornerIds[edge],to=cornerIds[a+(side+1)%3];
      if(from===to)continue;
      const key=Math.min(from,to)*stride+Math.max(from,to),previous=edges.get(key);
      if(previous===undefined)edges.set(key,edge);
      else if(previous>=0){
        if(neighbors[previous]>=0){
          const firstFace=neighbors[previous];
          for(let e=firstFace*3;e<firstFace*3+3;e++)if(neighbors[e]===Math.floor(previous/3))neighbors[e]=-1;
          neighbors[previous]=-1;edges.set(key,-1);
        }else{
          neighbors[previous]=face;neighbors[edge]=Math.floor(previous/3);
        }
      }
    }
  }
  return {normals,neighbors};
}
function paintSurfaceRegion(seed, slots, topology, angle) {
  if(seed<0||seed>=slots.length)return new Uint32Array();
  const {normals,neighbors}=topology,limit=Math.cos(angle*Math.PI/180),color=slots[seed];
  const visited=new Uint8Array(slots.length),queue=new Uint32Array(slots.length);
  visited[seed]=1;queue[0]=seed;
  let tail=1;
  for(let head=0;head<tail;head++){
    const current=queue[head],a=current*3;
    for(let edge=a;edge<a+3;edge++){
      const next=neighbors[edge];
      if(next<0||visited[next]||slots[next]!==color)continue;
      const b=next*3;
      if(normals[a]*normals[b]+normals[a+1]*normals[b+1]+normals[a+2]*normals[b+2]<limit)continue;
      visited[next]=1;queue[tail++]=next;
    }
  }
  return queue.subarray(0,tail);
}
function paintHeightRegion(seed, vertices, height) {
  if(seed<0||seed>=vertices.length/9)return new Uint32Array();
  const level=(vertices[seed*9+2]+vertices[seed*9+5]+vertices[seed*9+8])/3;
  const faces=new Uint32Array(vertices.length/9);let count=0;
  for(let face=0;face<faces.length;face++){
    const i=face*9,z=(vertices[i+2]+vertices[i+5]+vertices[i+8])/3;
    if(Math.abs(z-level)<=height/2)faces[count++]=face;
  }
  return faces.subarray(0,count);
}
function encodePaintSlots(slots) {
  let data='';for(let i=0;i<slots.length;i+=32768)data+=String.fromCharCode(...slots.subarray(i,i+32768));
  return btoa(data);
}
function decodePaintSlots(value) { return Uint8Array.from(atob(value),c=>c.charCodeAt(0)); }
function paintedModelPackage(vertices,slots,palette,name) {
  if(vertices.length/9!==slots.length)throw new Error('Painted mesh does not match its color assignments.');
  // Map the colors actually used to consecutive filament slots.
  const colors=[...new Set([...new Set(slots)].sort((a,b)=>a-b).map(slot=>palette[slot]))];
  const slotMap=palette.map(color=>colors.indexOf(color));
  const materialCodes=['4','8','0C','1C'];
  const indices=new Map(),positions=[],triangles=[];
  const escape=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[ch]));
  for(let i=0;i<vertices.length;i+=9) {
    const ids=[];
    for(let j=i;j<i+9;j+=3) {
      const key=`${vertices[j]},${vertices[j+1]},${vertices[j+2]}`;
      let index=indices.get(key);
      if(index===undefined){index=positions.length;indices.set(key,index);positions.push(`<vertex x="${vertices[j]}" y="${vertices[j+1]}" z="${vertices[j+2]}"/>`);}
      ids.push(index);
    }
    const slot=slotMap[slots[i/9]];
    if(ids[0]!==ids[1]&&ids[1]!==ids[2]&&ids[0]!==ids[2])triangles.push(`<triangle v1="${ids[0]}" v2="${ids[1]}" v3="${ids[2]}" pid="2" p1="${slot}" paint_color="${materialCodes[slot]}"/>`);
  }
  const safe=escape(name);
  const model=`<?xml version="1.0" encoding="UTF-8"?><model xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021" unit="millimeter"><metadata name="BambuStudio:3mfVersion">1</metadata><resources><basematerials id="2">${colors.map((color,index)=>`<base name="Filament ${index+1}" displaycolor="${color.toUpperCase()}FF"/>`).join('')}</basematerials><object id="1" type="model" name="${safe}"><mesh><vertices>${positions.join('')}</vertices><triangles>${triangles.join('')}</triangles></mesh></object></resources><build><item objectid="1"/></build></model>`;
  const rels='<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>';
  const types='<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>';
  const settings=`<config><object id="1"><metadata key="name" value="${safe}"/><metadata key="extruder" value="1"/><part id="1" subtype="normal_part"><metadata key="name" value="${safe}"/><metadata key="extruder" value="1"/></part></object></config>`;
  return {colors,files:[new File([types],'[Content_Types].xml'),new File([rels],'_rels/.rels'),new File([model],'3D/3dmodel.model'),new File([settings],'Metadata/model_settings.config')]};
}
