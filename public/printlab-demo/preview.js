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
 *   pattern: none | ribs | twist | waves | diamond   (outer wall relief, depth in mm)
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
  if (['twist', 'waves', 'diamond'].includes(pattern) && reliefDepth > 0) steps = Math.max(steps, 48);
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
  const outside = curve(0, 0);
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

function makePreview(canvas) {
  const gl = canvas.getContext('webgl2', {antialias: true});
  if (!gl) throw new Error('3D preview is unavailable in this browser. You can still slice.');
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, `#version 300 es
      in vec3 position;
      in vec3 normal;
      in float flag;
      uniform vec2 angles;
      uniform vec2 scale;
      out vec3 cameraPoint;
      out vec3 vNormal;
      out float vFlag;
      vec3 turn(vec3 p) {
        float a = angles.x, b = angles.y;
        float x = cos(a)*p.x - sin(a)*p.y;
        float y = sin(a)*p.x + cos(a)*p.y;
        return vec3(x, cos(b)*p.z - sin(b)*y, sin(b)*p.z + cos(b)*y);
      }
      void main() {
        vFlag = flag;
        cameraPoint = turn(position);
        // Lighting space has the viewer at +z (the depth buffer uses the opposite sign).
        vNormal = -turn(normal);
        gl_Position = vec4(cameraPoint.xy * scale, cameraPoint.z, 1.0);
      }`],
    [gl.FRAGMENT_SHADER, `#version 300 es
      precision highp float;
      in vec3 cameraPoint;
      in vec3 vNormal;
      in float vFlag;
      uniform vec3 material;
      uniform float unlit;
      uniform float highlight;
      out vec4 color;
      void main() {
        if (unlit > .5) { color = vec4(material, 1.0); return; }
        vec3 base = material;
        if (highlight > .5 && vFlag > 1.5) {
          // Past the limit: red warning stripes, readable on any model color.
          float stripe = step(.5, fract((gl_FragCoord.x + gl_FragCoord.y) / 16.0));
          base = mix(vec3(.93, .16, .14), vec3(.36, .04, .04), stripe);
        } else if (highlight > .5 && vFlag > .5) {
          // Close to the limit: solid amber. Usually prints, but worth a look.
          base = vec3(1.0, .68, .12);
        }
        vec3 n = length(vNormal) > .1 ? normalize(vNormal) : -normalize(cross(dFdx(cameraPoint), dFdy(cameraPoint)));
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
        float sheen = pow(max(dot(n, normalize(key + view)), 0.0), 48.0);
        float rim = pow(1.0 - max(n.z, 0.0), 3.0);
        vec3 lit = albedo * (ambient * .36 + vec3(1.0, .96, .9) * k * 1.1 + vec3(.8, .87, 1.0) * f * .28)
          + vec3(.2) * sheen + mix(albedo, vec3(1.0), .35) * rim * .18;
        lit *= inside;
        lit = vec3(1.0) - exp(-lit * 1.55); // gentle tone curve, no blown-out highlights
        color = vec4(pow(lit, vec3(1.0 / 2.2)), 1.0);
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
  const material = gl.getUniformLocation(program, 'material');
  const unlit = gl.getUniformLocation(program, 'unlit');
  const highlightUniform = gl.getUniformLocation(program, 'highlight');
  const normalLocation = gl.getAttribLocation(program, 'normal');
  const normalBuffer = gl.createBuffer();
  const flagLocation = gl.getAttribLocation(program, 'flag');
  const flagBuffer = gl.createBuffer();
  let highlight = true;
  const lineBuffer = gl.createBuffer();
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
  // 'studio' = shaded solid; 'mesh' = dark solid with the triangle edges drawn on top.
  let mode = 'studio';
  let shown = null, lineCount = 0, linesFresh = false;
  function buildLines() {
    if (linesFresh || !shown) return;
    const lines = new Float32Array(shown.length * 2);
    for (let t = 0, o = 0; t < shown.length; t += 9) {
      for (const [a, b] of [[0, 3], [3, 6], [6, 0]]) {
        lines.set(shown.subarray(t + a, t + a + 3), o);
        lines.set(shown.subarray(t + b, t + b + 3), o + 3);
        o += 6;
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, lines, gl.STATIC_DRAW);
    lineCount = lines.length / 3;
    linesFresh = true;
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
    const sx = zoom * Math.min(1, height / width), sy = zoom * Math.min(1, width / height);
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
    gl.uniform1f(highlightUniform, highlight ? 1 : 0);
    gl.uniform1f(unlit, 0);
    gl.uniform3fv(material, mesh ? tint.map(value => value * .28) : tint);
    if (mesh) {
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1, 1);
    }
    gl.drawArrays(gl.TRIANGLES, 0, count);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    if (mesh) {
      buildLines();
      gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
      gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 0, 0);
      if (flagLocation >= 0) {
        gl.disableVertexAttribArray(flagLocation);
        gl.vertexAttrib1f(flagLocation, 0);
      }
      if (normalLocation >= 0) {
        gl.disableVertexAttribArray(normalLocation);
        gl.vertexAttrib3f(normalLocation, 0, 0, 0);
      }
      gl.uniform1f(unlit, 1);
      gl.uniform3fv(material, tint.map(value => .35 + value * .65));
      gl.drawArrays(gl.LINES, 0, lineCount);
    }
  }
  function reset() {
    yaw = -.55;
    pitch = -.55; // negative looks down into the opening
    zoom = 1;
    draw();
  }
  function orbit(dx, dy) {
    yaw += dx;
    pitch = Math.max(-1.55, Math.min(1.55, pitch + dy));
    draw();
  }
  function changeZoom(factor) {
    zoom = Math.max(.55, Math.min(2.5, zoom * factor));
    draw();
  }
  canvas.addEventListener('pointerdown', event => canvas.setPointerCapture(event.pointerId));
  canvas.addEventListener('pointermove', event => {
    if (canvas.hasPointerCapture(event.pointerId)) orbit(event.movementX * .012, event.movementY * .012);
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
    setColor(hex) {
      tint = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
      draw();
    },
    // Tilt the camera to look up at the underside, where overhangs usually are.
    lookFromBelow() {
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
    clear() { count = 0; shown = null; shadow = null; draw(); },
    // flags (optional): per-vertex overhang flags from overhangFlags(), computed before normalizing.
    show(vertices, geometry, flags) {
      gl.bindBuffer(gl.ARRAY_BUFFER, flagBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, flags && flags.length === vertices.length / 3
        ? flags : new Float32Array(vertices.length / 3), gl.STATIC_DRAW);
      const {dimensions, low} = geometry;
      const high = dimensions.map((value, axis) => value + low[axis]);
      const span = Math.hypot(...dimensions);
      const center = high.map((value, axis) => (value + low[axis]) / 2);
      gl.bindBuffer(gl.ARRAY_BUFFER, normalBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, smoothNormals(vertices), gl.STATIC_DRAW);
      for (let i = 0; i < vertices.length; i++) vertices[i] = (vertices[i] - center[i % 3]) * 1.65 / span;
      const k = 1.65 / span;
      shadow = {center: [0, 0, (low[2] - center[2]) * k - .002], radius: [dimensions[0] * k * .62 + .04, dimensions[1] * k * .62 + .04]};
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
      count = vertices.length / 3;
      shown = vertices;
      linesFresh = false;
      draw();
    },

  };
}

/* Split at the control heights before reshaping, including meshes with very few faces. */
function reshapeSilhouette(vertices, points) {
  if (!points) return vertices;
  points = points.map(([right, height, left=right, near=right, far=near]) => [right,height,left,near,far]);
  if (!points.some(([right,height,left,near,far],i) => height!==i/4 || [right,left,near,far].some(v=>v!==1))) return vertices;
  const {low, dimensions} = inspectGeometry(vertices);
  const height = dimensions[2];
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
    const t = Math.max(0, Math.min(4, (z - low[2]) / height * 4));
    const i = Math.min(3, Math.floor(t)), u = t - i;
    const [a, b] = [points[i], points[i + 1]];
    const interpolate = axis=>a[axis]+(b[axis]-a[axis])*u;
    return [cx + (x - cx) * interpolate(x>=cx?0:2),
            cy + (y - cy) * interpolate(y>=cy?3:4), low[2] + height * (a[1] + (b[1] - a[1]) * u)];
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
    for (let i = 1; i < 4 && polygon.length > 2; i++) {
      const plane = low[2] + height * i / 4;
      if (polygon.every(point => point[2] <= plane)) break;
      if (polygon.every(point => point[2] >= plane)) continue;
      emit(cut(polygon, plane, false));
      polygon = cut(polygon, plane, true);
    }
    emit(polygon);
  }
  return Float32Array.from(output);
}

function styleImportedMesh(vertices, style) {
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
  function point([x,y,z]) {
    const dx=x-cx, dy=y-cy, r=Math.hypot(dx,dy), t=(z-low[2])/height;
    if(r<.001) return [x,y,z];
    const angle=Math.atan2(dy,dx), phase=style.count*angle;
    const wave=a=>(1+Math.cos(a))/2;
    let relief=0;
    if(style.pattern==='ribs') relief+=style.depth*wave(phase);
    if(style.pattern==='twist') relief+=style.depth*wave(phase+twist*t);
    if(style.pattern==='waves') relief+=style.depth*wave(Math.PI*2*Math.max(1,Math.round(style.count/4))*t);
    if(style.pattern==='diamond') relief+=style.depth*Math.max(wave(phase+Math.max(Math.PI,twist)*t),
      wave(phase-Math.max(Math.PI,twist)*t))**3;
    if(style.surface==='ridged') relief+=(.2+.8*strength)*wave(2*Math.PI*(z-low[2])/1.6);
    if(style.surface==='knurled') relief+=(.2+.8*strength)*wave(32*angle)*wave(2*Math.PI*(z-low[2])/2);
    if(style.surface==='faceted') {
      const sides=Math.round(24-18*strength), step=2*Math.PI/sides;
      relief-=Math.min(2,r)*(1-Math.cos(step/2)/Math.cos(angle-Math.round(angle/step)*step));
    }
    const fade=Math.max(0,Math.min(1,(z-low[2])/Math.min(3,height/2),(1-t)*height/Math.min(3,height/2)));
    return [x+dx/r*relief*fade,y+dy/r*relief*fade,z];
  }
  function split(a,b,c,left) {
    if(!left) { result.set([...point(a),...point(b),...point(c)],offset); offset+=9; return; }
    const ab=midpoint(a,b),bc=midpoint(b,c),ca=midpoint(c,a);
    split(a,ab,ca,left-1); split(ab,b,bc,left-1); split(ca,bc,c,left-1); split(ab,bc,ca,left-1);
  }
  for(let i=0;i<vertices.length;i+=9) split(...[0,3,6].map(j=>Array.from(vertices.subarray(i+j,i+j+3))),passes);
  return result;
}
