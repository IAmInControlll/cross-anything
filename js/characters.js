import { aside } from './seed.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { G, clamp, shuffle } from './game.js';
import { plastic, glow } from './fx.js';
import { skinBump } from './textures.js';
import { cloneVariant } from './bake.js';
import { dogsitter, rustbucket } from './heroes.js';

// Every character is a "rig": smooth sculpted parts on pivots so player.js can animate them.
// Characters face -z (forward, away from the camera). All geometry is built once per species and shared.

const { sin, cos, abs, min, max, sqrt, exp, PI, sign } = Math;
const at = (obj, x, y, z) => { obj.position.set(x, y, z); return obj; };
const grp = (parent, x = 0, y = 0, z = 0) => { const g = at(new THREE.Group(), x, y, z); parent.add(g); return g; };
const both = f => [-1, 1].map(f);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const geos = new Map();
const memo = (key, make) => { if (!geos.has(key)) { spent(); geos.set(key, aside(make)); built++; } return geos.get(key); };
// Sculpting everyone takes seconds, so on the menu it is done a few milliseconds at a time. When a slice has used up its
// time it is abandoned with LATER; everything finished so far is kept, so the next try starts from there.
const LATER = Symbol('later'); let until = 0, built = 0;
const spent = () => { if (until && built && performance.now() > until) throw LATER; };
export function inSlices(make, ms = 5) { // null: not done yet, ask again
  until = performance.now() + ms; built = 0;
  try { return make(); } catch (e) { if (e !== LATER) throw e; return null; } finally { until = 0; }
}
const kit = (key, build) => cloneVariant('char ' + key, 1, build); // many static bits, one mesh per material

const WHITE = plastic(0xf4f2ea), BLACK = plastic(0x161616, { roughness: 0.5 }), GOLD = plastic(0xffc21a, { metalness: 0.8, roughness: 0.2 });
const PAINT = plastic(0xffffff, { vertexColors: true, roughness: 0.68 });
const FUR = plastic(0xffffff, { vertexColors: true, roughness: 0.85, sheen: 0.6, sheenRoughness: 0.6, sheenColor: 0xfff0dc });
const WET = plastic(0xffffff, { vertexColors: true, roughness: 0.4, clearcoat: 1 });

// ---------------- Sculpting ----------------
// A body is a list of soft shapes that melt into each other, meshed once with surface nets.
// Colour is painted straight on the vertices, with creases darkened a little.

const ball = (x, y, z, rx, ry = rx, rz = rx, o) => ({ b: [x - rx, y - ry, z - rz, x + rx, y + ry, z + rz], ...o, f(px, py, pz) {
  const a = (px - x) / rx, b = (py - y) / ry, c = (pz - z) / rz, k = sqrt(a * a + b * b + c * c);
  if (k < 1e-5) return -min(rx, ry, rz);
  return k * (k - 1) / sqrt((a / rx) ** 2 + (b / ry) ** 2 + (c / rz) ** 2);
} });
const rod = (ax, ay, az, ra, bx, by, bz, rb, o) => {
  const dx = bx - ax, dy = by - ay, dz = bz - az, dd = dx * dx + dy * dy + dz * dz;
  return { b: [min(ax - ra, bx - rb), min(ay - ra, by - rb), min(az - ra, bz - rb), max(ax + ra, bx + rb), max(ay + ra, by + rb), max(az + ra, bz + rb)], ...o, f(px, py, pz) {
    const h = clamp(((px - ax) * dx + (py - ay) * dy + (pz - az) * dz) / dd, 0, 1);
    return Math.hypot(px - ax - dx * h, py - ay - dy * h, pz - az - dz * h) - ra - (rb - ra) * h;
  } };
};

const _t = new THREE.Color();
const dye = (col, hex, t) => col.lerp(_t.set(hex), clamp(t, 0, 1));
const spots = (x, y, z, f) => sin(x * f + 1.3) * sin(y * f * 1.1 + 0.4) * sin(z * f + 0.7);

const carving = new Map(); // half-finished sculptures
function carve(key, prims, opts) {
  if (!carving.has(key)) carving.set(key, sculpting(prims(), opts));
  const it = carving.get(key); let r; while (!(r = it.next()).done) { built++; spent(); }
  carving.delete(key); return r.value;
}
function sculpt(prims, opts) { const it = sculpting(prims, opts); let r; while (!(r = it.next()).done); return r.value; }
function* sculpting(prims, { cell = 0.022, k = 0.07, color = 0xffffff, paint, wrap = 0 } = {}) {
  const dist = (x, y, z) => {
    let d = 9;
    for (const p of prims) {
      const e = p.f(x, y, z), kk = p.k ?? k;
      if (p.cut) { const h = max(kk - abs(d + e), 0) / kk; d = max(d, -e) + h * h * kk / 4; }
      else { const h = max(kk - abs(d - e), 0) / kk; d = min(d, e) - h * h * kk / 4; }
    }
    return d;
  };
  const lo = [9, 9, 9], hi = [-9, -9, -9];
  for (const p of prims) if (!p.cut) for (let i = 0; i < 3; i++) { lo[i] = min(lo[i], p.b[i]); hi[i] = max(hi[i], p.b[i + 3]); }
  for (let i = 0; i < 3; i++) { lo[i] -= cell * 2.5; hi[i] += cell * 2.5; }
  const nx = Math.ceil((hi[0] - lo[0]) / cell) + 1, ny = Math.ceil((hi[1] - lo[1]) / cell) + 1, nz = Math.ceil((hi[2] - lo[2]) / cell) + 1;
  const sx = 1, sy = nx, sz = nx * ny, F = new Float32Array(nx * ny * nz), id = new Int32Array(F.length).fill(-1);
  for (let c = 0, n = 0; c < nz; c++) for (let b = 0; b < ny; b++, yield) for (let a = 0; a < nx;) {
    const d = dist(lo[0] + a * cell, lo[1] + b * cell, lo[2] + c * cell);
    for (let skip = max(1, Math.floor(abs(d) * 0.45 / cell)); skip-- && a < nx; a++) F[n++] = d; // nothing to see this far from the surface
  }
  const pos = [], nor = [], col = [], idx = [], g = [0, 0, 0], tint = new THREE.Color(), base = new THREE.Color(color), e = 0.004;
  const colours = prims.map(p => p.c === undefined ? base : new THREE.Color(p.c));
  for (let c = 0; c < nz - 1; c++) for (let b = 0; b < ny - 1; b++, yield) for (let a = 0; a < nx - 1; a++) {
    const n = a + b * sy + c * sz;
    let X = 0, Y = 0, Z = 0, hits = 0;
    const edge = (i, j, ox, oy, oz, ax) => {
      const f = F[i], h = F[j];
      if (f < 0 === h < 0) return;
      const t = f / (f - h);
      X += ox + (ax === 0 ? t : 0); Y += oy + (ax === 1 ? t : 0); Z += oz + (ax === 2 ? t : 0); hits++;
    };
    for (let u = 0; u < 2; u++) for (let v = 0; v < 2; v++) {
      edge(n + u * sy + v * sz, n + u * sy + v * sz + sx, 0, u, v, 0);
      edge(n + u * sx + v * sz, n + u * sx + v * sz + sy, u, 0, v, 1);
      edge(n + u * sx + v * sy, n + u * sx + v * sy + sz, u, v, 0, 2);
    }
    if (!hits) continue;
    let x = lo[0] + (a + X / hits) * cell, y = lo[1] + (b + Y / hits) * cell, z = lo[2] + (c + Z / hits) * cell;
    for (let i = 0; i < 2; i++) { // slide onto the true surface
      const d = dist(x, y, z);
      g[0] = dist(x + e, y, z) - dist(x - e, y, z); g[1] = dist(x, y + e, z) - dist(x, y - e, z); g[2] = dist(x, y, z + e) - dist(x, y, z - e);
      const l = Math.hypot(...g) || 1; g[0] /= l; g[1] /= l; g[2] /= l;
      const m = clamp(d, -cell, cell) * 0.8; x -= g[0] * m; y -= g[1] * m; z -= g[2] * m;
    }
    id[n] = pos.length / 3; pos.push(x, y, z); nor.push(...g);
    const ds = prims.map(p => p.cut ? (p.c === undefined ? 9 : abs(p.f(x, y, z)) - 0.01) : p.f(x, y, z)), near = min(...ds);
    let w = 0; tint.setRGB(0, 0, 0);
    ds.forEach((d, i) => { const q = exp((near - d) / 0.012); w += q; tint.r += colours[i].r * q; tint.g += colours[i].g * q; tint.b += colours[i].b * q; });
    tint.multiplyScalar(1 / w);
    paint?.(tint, x, y, z, g[0], g[1], g[2]);
    tint.multiplyScalar(0.7 + 0.3 * clamp(dist(x + g[0] * 0.07, y + g[1] * 0.07, z + g[2] * 0.07) / 0.065, 0, 1));
    col.push(tint.r, tint.g, tint.b);
  }
  const quad = (p, q, r, s, flip) => { if (flip) idx.push(p, r, q, p, s, r); else idx.push(p, q, r, p, r, s); };
  for (let c = 1; c < nz - 1; c++) for (let b = 1; b < ny - 1; b++) for (let a = 1; a < nx - 1; a++) {
    const n = a + b * sy + c * sz, s = F[n] < 0;
    if (s !== F[n + sx] < 0) quad(id[n - sy - sz], id[n - sz], id[n], id[n - sy], !s);
    if (s !== F[n + sy] < 0) quad(id[n - sx - sz], id[n - sx], id[n], id[n - sz], !s);
    if (s !== F[n + sz] < 0) quad(id[n - sx - sy], id[n - sy], id[n], id[n - sx], !s);
  }
  const uv = [];
  for (let i = 0; i < pos.length; i += 3) uv.push(wrap ? Math.atan2(pos[i], -pos[i + 2]) / PI / 2 * wrap : 0, pos[i + 1] * (wrap || 1) * 0.8);
  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  if (wrap) { // close the texture seam down the back
    geo = geo.toNonIndexed();
    const u = geo.attributes.uv;
    for (let i = 0; i < u.count; i += 3) { const m = max(u.getX(i), u.getX(i + 1), u.getX(i + 2)); for (let j = i; j < i + 3; j++) if (m - u.getX(j) > wrap / 2) u.setX(j, u.getX(j) + wrap); }
  }
  return geo;
}
const blob = (key, prims, opts, mat = PAINT) => new THREE.Mesh(memo('blob ' + key, () => carve(key, prims, opts)), mat);

// ---------------- Simple parts ----------------
const sph = (r, m) => new THREE.Mesh(memo('sph' + r, () => new THREE.SphereGeometry(r, 24, 16)), m);
// a limb that hangs down from the origin: radius r0 at the top, r1 at the bottom, rounded both ends
const taper = (r0, r1, len, m, mid = (r0 + r1) / 2) => new THREE.Mesh(memo(`taper${r0},${r1},${len},${mid}`, () => {
  const p = [];
  for (let i = 0; i <= 7; i++) { const a = -PI / 2 + i / 7 * PI / 2; p.push(new THREE.Vector2(r1 * cos(a) + 1e-5, -len + r1 * sin(a))); }
  for (let i = 1; i < 6; i++) { const t = i / 6; p.push(new THREE.Vector2(r1 + (r0 - r1) * t + (mid - (r0 + r1) / 2) * sin(t * PI), -len + len * t)); }
  for (let i = 0; i <= 7; i++) { const a = i / 7 * PI / 2; p.push(new THREE.Vector2(r0 * cos(a) + 1e-5, r0 * sin(a))); }
  return new THREE.LatheGeometry(p, 18);
}), m);
// a turned profile: [radius, height] pairs from the bottom up
const lathe = (key, pts, m, seg = 32) => new THREE.Mesh(memo('lathe ' + key, () => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), seg)), m);
// a flat shape with a soft edge, for cloth, fins and lapels
const sheet = (key, pts, depth, m, curved = true) => new THREE.Mesh(memo('sheet ' + key, () => {
  const v = pts.map(p => new THREE.Vector2(...p)), s = new THREE.Shape();
  if (curved) { s.moveTo(v[0].x, v[0].y); s.splineThru([...v.slice(1), v[0]]); } else s.setFromPoints(v);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelThickness: depth * 0.5, bevelSize: depth * 0.5, bevelSegments: 3, curveSegments: 18 });
  g.translate(0, 0, -depth / 2);
  return g;
}), m);
// a hanging panel that wraps round whoever wears it: widths at the top and hem, length, wrap depth
const cloth = (w0, w1, len, bow, thick, m) => new THREE.Mesh(memo(`cloth${w0},${w1},${len},${bow}`, () => {
  const g = new THREE.BoxGeometry(1, 1, 1, 12, 8, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), t = 0.5 - p.getY(i), edge = 1 - 0.75 * max(0, abs(x) - 0.4) * 10 * 0.9;
    p.setXYZ(i, x * (w0 + (w1 - w0) * t), -t * len * (1 - 0.35 * max(0, abs(x) - 0.38) * max(0, t - 0.8) * 5), p.getZ(i) * thick * edge - bow * 4 * x * x);
  }
  g.computeVertexNormals();
  return g;
}), m);
const box = (w, h, d, r, m) => new THREE.Mesh(memo(`box${w},${h},${d},${r}`, () => new RoundedBoxGeometry(w, h, d, 4, r)), m);
const ring = (R, r, m, arc = PI * 2) => new THREE.Mesh(memo(`ring${R},${r},${arc}`, () => new THREE.TorusGeometry(R, r, 10, 36, arc)), m);
const browBar = (r0, r1, len, m) => { const b = taper(r0, r1, len, m); b.geometry = memo(`brow${r0},${r1},${len}`, () => b.geometry.clone().translate(0, len / 2, 0)); return b; };
const sole = (w, h, l, m) => size(lathe('sole', [[0, -0.5], [0.44, -0.5], [0.5, -0.25], [0.5, 0.3], [0.45, 0.5], [0, 0.5]], m), w, h, l);
const turn = (o, x = 0, y = 0, z = 0) => { o.rotation.set(x, y, z); return o; };
const size = (o, x, y, z) => { o.scale.set(x, y, z); return o; };

// ---------------- Eyes ----------------
// One eye: a ball, and a single iris + pupil + glint piece that player.js jiggles.
const EYE = 0.12;
function pupilGeo(iris, big) {
  return memo(`pupil${iris},${big}`, () => {
    const parts = [[EYE * 1.03, big ? 0.95 : 0.72, iris], [EYE * 1.05, big ? 0.72 : 0.4, 0x0c0a0a]].map(([r, a, c]) => { const g = new THREE.SphereGeometry(r, 26, 8, 0, PI * 2, 0, a); g.rotateX(-PI / 2); return [g, c]; });
    for (const [x, y, r] of [[0.03, 0.042, 0.021], [-0.026, -0.03, 0.01]]) { const g = new THREE.SphereGeometry(r, 12, 8); g.translate(x, y, -EYE * 0.97); parts.push([g, 0xffffff]); }
    const pos = [], nor = [], col = [], c = new THREE.Color();
    for (const [g, hex] of parts) {
      const n = g.toNonIndexed(); c.set(hex);
      pos.push(...n.attributes.position.array); nor.push(...n.attributes.normal.array);
      for (let i = 0; i < n.attributes.position.count; i++) col.push(c.r, c.g, c.b);
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return out;
  });
}
function addEyes(rig, { r, x, y, z, yaw = 0.2, pitch = 0, iris = 0x4a2a12, white = 0xf6f3ea, big = false, brow = 0x2a1c14, browY = r * 1.25, browZ = -r * 0.45, browR = r * 0.17 }) {
  for (const s of [-1, 1]) {
    const eye = grp(rig.head, s * x, y, z); eye.rotation.set(pitch, -s * yaw, 0); eye.scale.setScalar(r / EYE); eye.userData.s = r / EYE;
    eye.add(sph(EYE, plastic(white, { roughness: 0.35, clearcoat: 1 })));
    const pupil = new THREE.Mesh(pupilGeo(iris, big), WET); eye.add(pupil);
    rig.pupils.push(pupil); rig.eyes.push(eye);
    if (brow !== null) {
      const b = at(browBar(browR, browR * 0.8, r * 1.05, plastic(brow, { roughness: 0.8 })), s * x, y + browY, z + browZ);
      b.rotation.z = PI / 2;
      b.userData.y = b.position.y; rig.head.add(b); rig.brows.push(b);
    }
  }
}

// ---------------- The skeleton ----------------
const newRig = (o = {}) => {
  const root = new THREE.Group(), model = grp(root);
  return { root, model, pupils: [], eyes: [], brows: [], tails: [], height: 1.6, armBase: 0, head: grp(model), ...o };
};

// Two jointed legs and two jointed arms. The parts are supplied by each species.
// back: true gives bird legs, whose joint folds the other way.
function biped(o) {
  const rig = newRig({ height: o.shoulderY + 0.5, armBase: o.armBase ?? 0 });
  const legs = both(s => {
    const hip = grp(rig.model, s * o.hipX, o.hipY, o.hipZ ?? 0), bend = grp(hip);
    bend.add(o.thighPart(s));
    const knee = grp(bend, 0, -o.thigh, 0); knee.add(o.shinPart(s));
    const ankle = grp(knee, 0, -o.shin, 0); ankle.add(o.foot(s));
    return { hip, bend, knee, ankle };
  });
  const elbow = o.elbow ?? 0.3;
  const arms = both(s => {
    const sh = grp(rig.model, s * o.shoulderX + (o.lopsided ?? 0), o.shoulderY, o.shoulderZ ?? 0), splay = grp(sh); splay.rotation.z = s * (o.splay ?? 0.12);
    splay.add(o.upperPart(s));
    const el = grp(splay, 0, -o.upper, 0); el.rotation.x = elbow; el.add(o.forePart(s));
    if (o.hand) { const h = o.hand(s); h.position.y -= o.fore; el.add(h); }
    return { sh, el };
  });
  Object.assign(rig, { legL: legs[0].hip, legR: legs[1].hip, kneeL: legs[0].knee, kneeR: legs[1].knee, ankleL: legs[0].ankle, ankleR: legs[1].ankle,
    armL: arms[0].sh, armR: arms[1].sh, elbowL: arms[0].el, elbowR: arms[1].el });
  rig.limbs = { thigh: o.thigh, shin: o.shin, tilt: 0, knee: 0, ankle: 0, elbow, back: !!o.back }; // rest pose
  const dir = o.back ? -1 : 1, L = o.thigh + o.shin, foldBy = o.fold ?? 1.15;
  let airy = 0;
  rig.flex = (phase, run, air) => {
    const t = G.time, dt = clamp(t - (rig.clock ?? t), 0, 0.05); rig.clock = t;
    const p = G.player, kick = p?.rig === rig && (p.spinT > 0 || p.dive);
    airy += ((air ? 1 : 0) - airy) * (1 - exp(-12 * dt));
    // player.js sinks the body a touch when standing still: bend the legs to match, so the feet stay put
    const crouch = Math.acos(1 - min(0.5, (0.03 + sin(t * 3) * 0.015) * (1 - run) / L));
    legs.forEach((l, i) => {
      const ph = phase + i * PI, swing = Math.pow(0.5 + 0.5 * cos(ph), 1.6) * run, push = Math.pow(0.5 - 0.5 * sin(ph), 3) * run;
      const fold = kick ? 0 : air ? (i ? 0.5 : 1) : swing * foldBy + push * 0.15;
      l.bend.rotation.x = dir * crouch;
      l.knee.rotation.x = -dir * (crouch * 2 + fold);
      l.ankle.rotation.x = kick ? 0.4 : air ? -0.6 : dir * (crouch + fold * 0.6) - sin(ph) * 0.45 * run - push * 0.55;
    });
    arms.forEach(a => { a.el.rotation.x = kick ? 0.15 : elbow + run * (o.pump ?? 0.75) + (air ? 0.2 : 0); });
    life(rig, t, dt, run, airy);
    o.extra?.({ t, dt, run, air: airy, phase, step: sin(phase * 2) * run });
  };
  return rig;
}

// Blinking, looking about, and cloth or tails that trail behind.
function life(rig, t, dt, run, air) {
  const b = (t + (rig.beat ?? 0)) % 7.3, at = b < 0.26 ? b : b > 0.36 && b < 0.62 ? b - 0.36 : b > 3.9 && b < 4.16 ? b - 3.9 : 0, shut = at ? Math.min(1, sin(at / 0.26 * PI) * 1.5) : 0; // a double, then a single
  for (const e of rig.eyes) e.scale.y = e.userData.s * (1 - shut * 0.9);
  rig.head.rotation.y = clamp(sin(t * 0.8 + (rig.beat ?? 0)) * 2.4, -1, 1) * 0.3 * (1 - run) * (1 - air);
  rig.tails.forEach((c, i) => {
    const to = -0.08 - run * 0.75 - air * 1.1 + sin(t * 11 + i * 1.4) * (0.03 + run * 0.16);
    c.rotation.x += (to - c.rotation.x) * (1 - exp(-14 * dt));
  });
}

const finish = (rig, name) => {
  rig.name = name;
  rig.flex(0, 0, false);
  rig.root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return rig;
};

// ---------------- The species ----------------

// The hero: a lanky bipedal frog. Long jointed legs (thigh, backward shin, long webbed foot),
// a hunched body, a wide flat head with bulging gold eyes.
function frog() {
  // damp, slightly bumpy skin: dark olive on top, bright on the sides, pale underneath
  const skin = memo('frog skin', () => new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.45, bumpMap: skinBump(), bumpScale: 1.3 }));
  const LEAF = 0x86c232, MOSS = 0x3c7422, CREAM = 0xeee9b4;
  const silk = plastic(0xe0a21e, { roughness: 0.42, side: THREE.DoubleSide, sheen: 0.5, sheenColor: 0xfff0b0 });
  const RED = 0xb3161f, BRAID = 0xe8b32c, brocade = memo('brocade', () => new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.42, sheen: 0.6, sheenColor: 0xff8a70, sheenRoughness: 0.4 }));
  const hair = plastic(0x191512, { roughness: 0.6, sheen: 0.4, sheenColor: 0x8a7a6a });
  const rig = newRig({ height: 1.65, armBase: 0.35 }), { model } = rig;
  const patches = (c, x, y, z, a) => dye(c, MOSS, smooth(0.42, 0.55, spots(x + a, y, z, 17)) * 0.8);

  const THIGH = 0.42, SHIN = 0.46;
  const KNEE = -1.25, ANKLE = 2.27, HIP_TILT = 0.55; // foot ends up flat: tilt + knee + ankle = 90 degrees
  const [L, R] = both(s => {
    const hip = grp(model, s * 0.15, 0.77, 0.06);
    const thighG = grp(hip); thighG.rotation.set(HIP_TILT, 0, s * 0.22);
    thighG.add(blob('frog thigh', () => [rod(0, 0, 0, 0.125, 0, -THIGH, 0, 0.078), ball(0, -0.13, 0.02, 0.13, 0.18, 0.14)], { color: LEAF, wrap: 1, paint(c, x, y, z, nx, ny, nz) { dye(c, MOSS, smooth(0.35, 0.8, nz) * 0.75); patches(c, x, y, z, 0.4); } }, skin));
    const knee = grp(thighG, 0, -THIGH, 0); knee.rotation.x = KNEE;
    knee.add(blob('frog shin', () => [rod(0, 0, 0, 0.078, 0, -SHIN, 0, 0.045), ball(0, -0.15, 0.015, 0.075, 0.14, 0.08)], { color: LEAF, wrap: 1, paint(c, x, y, z, nx, ny, nz) { dye(c, MOSS, smooth(0.4, 0.9, nz) * 0.6); patches(c, x, y, z, 0.1); } }, skin));
    const ankle = grp(knee, 0, -SHIN, 0); ankle.rotation.x = ANKLE;
    ankle.add(blob('frog foot', () => [rod(0, 0, 0, 0.05, 0, -0.2, 0, 0.042), ball(0, -0.29, 0.005, 0.1, 0.13, 0.016, { k: 0.04 }),
      ...[-1, 0, 1].flatMap(t => [rod(t * 0.02, -0.17, 0, 0.034, t * 0.115, -0.41, 0.004, 0.022, { k: 0.03 }), ball(t * 0.12, -0.43, 0.004, 0.042, 0.042, 0.036, { k: 0.02, c: CREAM })])],
    { cell: 0.014, color: LEAF, paint(c, x, y, z, nx, ny, nz) { dye(c, MOSS, smooth(0.2, 0.9, -nz) * 0.35 * smooth(-0.4, -0.25, y)); } }, skin));
    return { hip, knee, ankle };
  });
  Object.assign(rig, { legL: L.hip, legR: R.hip, kneeL: L.knee, kneeR: R.knee, ankleL: L.ankle, ankleR: R.ankle });

  // ---- body: slim, pear-shaped and hunched, a dark saddle down the back between two pale ridges ----
  const torso = grp(model, 0, 0.8, 0.04); torso.rotation.x = -0.3;
  torso.add(blob('frog torso', () => [ball(0, 0.16, 0, 0.245, 0.25, 0.215), ball(0, 0.46, 0.01, 0.2, 0.26, 0.18), ball(0, 0.68, -0.03, 0.16, 0.13, 0.15, { k: 0.12 }),
    ...both(s => ball(s * 0.2, 0.41, 0.02, 0.09, 0.1, 0.09, { k: 0.09 })), ...both(s => ball(s * 0.13, 0, 0.03, 0.13, 0.13, 0.13, { k: 0.1 }))],
  { cell: 0.019, color: LEAF, wrap: 2, paint(c, x, y, z, nx, ny, nz) {
    dye(c, CREAM, smooth(0.35, 0.75, -nz) * smooth(0.19, 0.13, abs(x)));
    patches(c, x, y, z, 0);
    if (z > 0) { dye(c, MOSS, smooth(0.125, 0.1, abs(x)) * smooth(0.02, 0.1, z)); }
  } }, skin));
  // red silk jacket: stand-up collar, gold braid, knot buttons, and an old square-holed coin embroidered on the back
  torso.add(blob('frog jacket', () => [ball(0, 0.17, 0, 0.268, 0.27, 0.238), ball(0, 0.44, 0.01, 0.226, 0.28, 0.206), ball(0, -0.5, 0, 0.9, 0.59, 0.9, { cut: true, k: 0.01 }), ball(0, 0.62, -0.015, 0.185, 0.12, 0.165, { k: 0.12 }), ...both(s => ball(s * 0.19, 0.46, 0.015, 0.105, 0.11, 0.105, { k: 0.1 }))],
    { cell: 0.0135, color: RED, paint(c, x, y, z) {
      dye(c, 0x7c0c18, smooth(0.45, 0.7, spots(x, y, z, 30)) * 0.55);                          // woven pattern
      if (z < 0) dye(c, BRAID, smooth(0.026, 0.019, abs(x)) * smooth(0.009, 0.012, abs(x)));      // edges of the opening
      dye(c, BRAID, smooth(0.115, 0.105, y));                                                   // hem
      const r = Math.hypot(x, y - 0.4);
      if (z > 0) { dye(c, 0x7c0c18, smooth(0.122, 0.114, r)); dye(c, BRAID, smooth(0.108, 0.1, r) * smooth(0.082, 0.09, r)); dye(c, BRAID, smooth(0.066, 0.058, r) * smooth(0.021, 0.028, max(abs(x), abs(y - 0.4)))); }
    } }, brocade));
  torso.add(kit('frog jacket trim', () => {
    const g = new THREE.Group(), gold = plastic(BRAID, { roughness: 0.4 }), red = plastic(RED, { roughness: 0.42 });
    g.add(at(size(turn(ring(0.142, 0.034, red), PI / 2), 1, 0.92, 1.5), 0, 0.715, -0.03), at(size(turn(ring(0.142, 0.013, gold), PI / 2), 1.03, 0.95, 1), 0, 0.762, -0.03));
    for (const [y, z] of [[0.6, -0.186], [0.5, -0.203], [0.4, -0.212], [0.3, -0.224]]) {
      g.add(at(sph(0.021, gold), 0, y, z - 0.006));
      for (const s of [-1, 1]) g.add(at(size(turn(ring(0.022, 0.008, gold), 0, s * 0.3), 1.5, 0.75, 1), s * 0.05, y, z + 0.006));
    }
    return g;
  }));
  // gold silk sash, knotted at the back with two tails that swing about
  torso.add(kit('frog sash', () => {
    const g = new THREE.Group();
    g.add(at(size(turn(ring(0.232, 0.04, silk), PI / 2), 1.05, 0.93, 1.5), 0, 0.13, 0), at(size(turn(ring(0.232, 0.03, silk), PI / 2, 0.05), 1.08, 0.95, 1.2), 0, 0.17, 0));
    g.add(at(size(sph(0.07, silk), 1, 0.85, 0.8), 0.1, 0.13, 0.225));
    for (const s of [-1, 1]) g.add(at(turn(size(ring(0.045, 0.02, silk), 1.3, 0.8, 1.2), 0, 0.3 * s, s * 0.5), 0.1 + s * 0.085, 0.15, 0.235));
    return g;
  }));
  rig.tails = both(s => {
    const piv = grp(torso, 0.1 + s * 0.02, 0.12, 0.25); piv.rotation.z = s * 0.2;
    piv.add(sheet('frog tail', [[-0.03, 0], [0.03, 0], [0.05, -0.22], [0.062, -0.42], [0, -0.39], [-0.062, -0.44], [-0.048, -0.22]], 0.014, silk, false));
    return piv;
  });

  // ---- arms: long and skinny, shoulder > elbow > four-fingered hand ----
  const [AL, AR] = both(s => {
    const sh = grp(model, s * 0.25, 1.17, -0.05);
    sh.add(blob('frog upper arm', () => [rod(0, 0.01, 0, 0.07, 0, -0.3, 0, 0.048)], { cell: 0.016, color: LEAF, wrap: 1, paint(c, x, y, z, nx, ny, nz) { dye(c, MOSS, smooth(0.3, 0.9, nz) * 0.6); } }, skin));
    sh.add(blob('frog sleeve', () => [rod(0, 0.02, 0, 0.088, 0, -0.13, 0, 0.1, { k: 0.02 }), ball(0, -0.25, 0, 0.13, 0.075, 0.13, { cut: true, k: 0.015 })],
      { cell: 0.013, color: RED, paint(c, x, y, z) { dye(c, 0x7c0c18, smooth(0.45, 0.7, spots(x, y, z, 30)) * 0.55); dye(c, BRAID, smooth(-0.145, -0.155, y)); } }, brocade));
    const elbow = grp(sh, 0, -0.3, 0); elbow.rotation.x = 0.5;
    elbow.add(blob('frog forearm', () => [rod(0, 0, 0, 0.048, 0, -0.27, 0, 0.036), ball(0, -0.1, 0, 0.052, 0.09, 0.055), ball(0, -0.31, 0, 0.055, 0.05, 0.03),
      ...[0, 1, 2, 3].flatMap(f => { const u = f - 1.5; return [rod(u * 0.025, -0.32, 0, 0.019, u * 0.055, -0.4, -0.012, 0.015, { k: 0.015 }), ball(u * 0.058, -0.412, -0.014, 0.026, 0.026, 0.024, { k: 0.01, c: CREAM })]; })],
    { cell: 0.011, k: 0.04, color: LEAF, wrap: 1, paint(c, x, y, z, nx, ny, nz) { if (y > -0.3) dye(c, MOSS, smooth(0.4, 0.9, nz) * 0.5); } }, skin));
    return { sh, elbow };
  });
  Object.assign(rig, { armL: AL.sh, armR: AR.sh, elbowL: AL.elbow, elbowR: AR.elbow, limbs: { thigh: THIGH, shin: SHIN, tilt: HIP_TILT, knee: KNEE, ankle: ANKLE, elbow: 0.5, back: false } });

  // ---- head: wide and flat, juts forward, eyes bulge on top ----
  const head = at(rig.head, 0, 1.4, -0.14);
  head.add(blob('frog head', () => [ball(0, 0, 0, 0.345, 0.16, 0.335), ball(0, -0.075, -0.01, 0.3, 0.11, 0.3, { k: 0.04 }), ball(0, 0.05, -0.2, 0.15, 0.09, 0.15), ball(0, -0.07, 0.17, 0.17, 0.15, 0.14, { k: 0.12 }),
    ...both(s => ball(s * 0.17, 0.14, -0.035, 0.137, 0.137, 0.135, { k: 0.06 })),
    ...both(s => ball(s * 0.33, 0.005, 0.1, 0.035, 0.055, 0.055, { k: 0.015, c: 0x9a8a3c })),
    ...both(s => ball(s * 0.055, 0.105, -0.325, 0.016, 0.014, 0.02, { cut: true, k: 0.02, c: 0x2e4a10 }))],
  { cell: 0.019, color: LEAF, wrap: 2, paint(c, x, y, z, nx, ny, nz) {
    dye(c, MOSS, smooth(0.1, 0.6, ny + max(0, nz) * 0.7) * smooth(-0.2, 0, z) * 0.9);
    patches(c, x, y, z, 0.2);
    dye(c, CREAM, smooth(-0.03, -0.05, y) * smooth(0.25, 0.05, z));
    dye(c, 0x2e4a10, smooth(0.014, 0.007, abs(y + 0.034 - abs(x) * 0.05)) * smooth(0.12, 0.05, z));
  } }, skin));
  const pouch = at(sph(0.14, plastic(CREAM, { roughness: 0.5 })), 0, -0.12, -0.12); head.add(pouch);
  for (const s of [-1, 1]) {
    const eye = grp(head, s * 0.18, 0.175, -0.1); eye.userData.s = 1; eye.rotation.y = -s * 0.12; rig.eyes.push(eye);
    eye.add(sph(EYE, plastic(0xffb81c, { clearcoat: 1, roughness: 0.35, emissive: 0x5a3000, emissiveIntensity: 0.5 })));
    const pupil = at(size(sph(0.058, BLACK), 1.6, 0.7, 0.5), 0, 0, -0.102); eye.add(pupil);
    eye.add(at(sph(0.02, memo('white glow', () => glow(0xffffff))), s * -0.03, 0.055, -0.106));
    rig.pupils.push(pupil);
    const brow = at(browBar(0.03, 0.012, 0.19, hair), s * 0.18, 0.3, -0.13); brow.rotation.z = PI / 2;
    brow.userData.y = brow.position.y; head.add(brow); rig.brows.push(brow);
  }

  // ---- old master's whiskers: a long drooping moustache and a pointed beard, all swinging freely ----
  const tache = both(s => {
    const piv = grp(head, s * 0.03, -0.028, -0.325);
    piv.add(blob('frog moustache' + s, () => [rod(0, 0, 0, 0.022, s * 0.1, -0.012, 0.012, 0.03, { k: 0.03 }), rod(s * 0.1, -0.012, 0.012, 0.03, s * 0.175, -0.1, 0.04, 0.024, { k: 0.03 }),
      rod(s * 0.175, -0.1, 0.04, 0.024, s * 0.19, -0.27, 0.045, 0.016, { k: 0.02 }), rod(s * 0.19, -0.27, 0.045, 0.016, s * 0.175, -0.47, 0.03, 0.003, { k: 0.01 }),
      rod(s * 0.17, -0.1, 0.045, 0.02, s * 0.215, -0.38, 0.05, 0.003, { k: 0.01 })], { cell: 0.009, color: 0xffffff }, hair));
    return piv;
  });
  const beard = grp(head, 0, -0.145, -0.29);
  beard.add(blob('frog beard', () => [ball(0, 0, 0.01, 0.075, 0.045, 0.04, { k: 0.03 }), rod(0, 0, 0, 0.052, 0, -0.2, 0.004, 0.03, { k: 0.03 }), rod(0, -0.2, 0.004, 0.03, 0, -0.43, -0.012, 0.003, { k: 0.01 }),
    ...both(s => rod(s * 0.035, -0.01, 0, 0.026, s * 0.022, -0.3, 0.004, 0.003, { k: 0.01 }))], { cell: 0.009, color: 0xffffff }, hair));
  // topknot, tied with a red ribbon and held by a gold pin
  const knot = grp(head, 0, 0.15, 0.1); knot.rotation.x = -0.25;
  knot.add(kit('frog topknot', () => {
    const g = new THREE.Group(), gold = plastic(0xffc21a, { metalness: 0.8, roughness: 0.25 }), red = plastic(0xc81f28, { roughness: 0.45 });
    g.add(size(sph(0.115, hair), 1, 0.34, 1), at(size(sph(0.078, hair), 1, 1.08, 1), 0, 0.105, 0), at(turn(ring(0.048, 0.02, red), PI / 2), 0, 0.042, 0));
    const pin = turn(taper(0.011, 0.007, 0.28, gold), 0, 0, PI / 2 + 0.12); g.add(at(pin, -0.14, 0.12, 0), at(sph(0.022, gold), -0.15, 0.121, 0));
    return g;
  }));
  const ribbons = both(s => { const piv = grp(knot, s * 0.02, 0.045, 0.05); piv.rotation.z = s * 0.3; piv.add(sheet('frog ribbon', [[-0.014, 0], [0.014, 0], [0.024, -0.2], [0, -0.18], [-0.022, -0.21]], 0.007, plastic(0xc81f28, { roughness: 0.45, side: THREE.DoubleSide }), false)); return piv; });
  const swing = (o, ax, to, k) => { o.rotation[ax] += (to - o.rotation[ax]) * k; };

  // a coin necklace that grows as you collect
  const disc = (r, h) => new THREE.Mesh(memo('coin' + r, () => new THREE.CylinderGeometry(r, r, h, 24)), GOLD);
  rig.necklace = grp(model, 0, 1.23, -0.05);
  for (let i = 0; i < 18; i++) {
    const a = PI + (i / 17 - 0.5) * PI * 1.3;
    const c = at(turn(disc(0.045, 0.014), PI / 2), sin(a) * 0.22, -abs(cos(a)) * 0.07 + 0.02, cos(a) * 0.2);
    c.visible = false; rig.necklace.add(c);
  }

  // Each knee folds while its leg swings forward and straightens as the foot lands; the ankle
  // cancels hip and knee so the sole stays level, then flicks at push-off.
  let airy = 0;
  rig.flex = (phase, run, air) => {
    const t = G.time, dt = clamp(t - (rig.clock ?? t), 0, 0.05); rig.clock = t;
    airy += ((air ? 1 : 0) - airy) * (1 - exp(-12 * dt));
    for (const [leg, ph] of [[L, phase], [R, phase + PI]]) {
      const swing = Math.pow(0.5 + 0.5 * cos(ph), 1.6) * run, push = Math.pow(0.5 - 0.5 * sin(ph), 3) * run;
      const fold = air ? 0.6 : swing * 1.05 - push * 0.35;
      leg.knee.rotation.x = KNEE - fold;
      leg.ankle.rotation.x = ANKLE + (air ? -0.8 : fold * 0.55 - sin(ph) * 0.5 * run - push * 0.7);
    }
    AL.elbow.rotation.x = AR.elbow.rotation.x = 0.5 + run * 0.6;
    life(rig, t, dt, run, airy);
    head.rotation.x = sin(phase * 2 + 0.6) * 0.05 * run + airy * 0.12;
    // whiskers and ribbons stream back with speed, float up in the air, and stir a little at rest
    const lag = 1 - exp(-10 * dt), wind = min(1, run * 0.9 + airy * 0.5);
    tache.forEach((o, i) => { const s = i ? 1 : -1; swing(o, 'x', -wind * 0.75 + sin(t * 15 + i * 2) * 0.13 * wind + sin(t * 1.7 + i) * 0.03, lag); swing(o, 'z', s * (wind * 0.62 + sin(phase * 2 + i) * 0.12 * run + airy * 0.5), lag); });
    swing(beard, 'x', -wind * 0.12 + airy * 0.7 + sin(t * 13) * 0.07 * wind + sin(t * 1.5) * 0.03, lag); swing(beard, 'z', sin(phase + 0.8) * 0.28 * run + sin(t * 1.1) * 0.04, lag);
    ribbons.forEach((o, i) => swing(o, 'x', -0.35 - wind * 1.1 + sin(t * 14 + i * 1.6) * 0.2 * (0.2 + wind), lag));
    const puff = max(0, sin(t * 2.1)) ** 3 * (1 - run); // croak
    pouch.scale.set(1 + puff * 0.35, 0.75 + puff * 0.45, 0.9 + puff * 0.35);
  };
  return finish(rig, 'frog');
}

// Real fur: a stack of see-through copies of the skin, each a little further out, with strands cut from noise.
const MOST_FUR = 20, furs = []; let layers = 11;
const comb = g => { const a = g.attributes.shell; for (let i = 0; i < MOST_FUR; i++) a.array[i] = (i + 1) / layers; a.needsUpdate = true; g.instanceCount = layers; };
export function setFur(n) { layers = n; furs.forEach(comb); }
const fuzzMat = len => memo('fuzz' + len, () => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float shell; varying float vShell; varying vec3 vSkin;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvShell = shell; vSkin = position; transformed += normalize(normal) * shell * ${len.toFixed(4)} + vec3(0., -1., 0.) * shell * shell * ${(len * 0.55).toFixed(4)};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vShell; varying vec3 vSkin; float fh(vec3 p){ p = fract(p * vec3(0.1031, 0.1130, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 q = vSkin * vec3(105., 62., 105.), id = floor(q); float tall = 0.35 + 0.65 * fh(id), far = smoothstep(0.5, 1.1, length(fwidth(q)));
        float w = length(fract(q) - 0.5) / 0.72;
        if (far < 0.5 ? (vShell > tall || w > 1.05 - vShell / tall) : vShell > 0.5) discard; // too small on screen to see strands: just a soft edge
        diffuseColor.rgb *= mix(0.74, 1.16, vShell) * (0.9 + 0.2 * fh(id + 7.));`);
  };
  m.customProgramCacheKey = () => 'fuzz' + len;
  return m;
});
function fuzzy(mesh, len = 0.035) {
  const g = memo('fuzz ' + mesh.geometry.uuid, () => {
    const o = new THREE.InstancedBufferGeometry(); o.index = mesh.geometry.index; for (const k of ['position', 'normal', 'color']) o.setAttribute(k, mesh.geometry.attributes[k]);
    o.setAttribute('shell', new THREE.InstancedBufferAttribute(new Float32Array(MOST_FUR), 1)); comb(o); furs.push(o);
    return o;
  });
  const f = new THREE.Mesh(g, fuzzMat(len)); f.userData.fuzz = true; mesh.add(f);
  return mesh;
}

// A small ginger kitten, stood bolt upright with its arms by its sides, not sure why it's here.
function kitten() {
  const GINGER = 0xe9b26c, RUST = 0xc4833f, MILK = 0xfffaf0, PINK = 0xf0a9a2, NOSE = 0xdf8a82;
  const limb = (n, r0, r1, len, white = 9) => fuzzy(blob('kitten ' + n, () => [rod(0, 0, 0, r0, 0, -len, 0, r1)], { cell: 0.016, color: GINGER, paint(c, x, y) { dye(c, RUST, smooth(0.1, 0.7, sin(y * 62 + 1)) * 0.3); dye(c, MILK, smooth(-white + 0.03, -white - 0.02, y) * 0.7); } }, FUR), 0.024);
  let tail, ears;
  const rig = biped({
    hipY: 0.27, hipX: 0.105, thigh: 0.1, shin: 0.1, shoulderY: 0.75, shoulderX: 0.185, shoulderZ: -0.03, upper: 0.17, fore: 0.15, armBase: 0.12, elbow: 0.22, splay: 0.13, pump: 0.3,
    thighPart: () => limb('thigh', 0.115, 0.09, 0.1), shinPart: () => limb('shin', 0.088, 0.075, 0.1),
    foot: () => fuzzy(blob('kitten paw', () => [rod(0, -0.03, 0.02, 0.055, 0, -0.035, -0.06, 0.052), ball(0, 0, 0.01, 0.075), ...[-1, 0, 1].map(t => ball(t * 0.04, -0.045, -0.1 + abs(t) * 0.015, 0.031, 0.034, 0.034, { k: 0.02 }))], { cell: 0.014, color: 0xefd2a6 }, FUR), 0.014),
    upperPart: () => limb('arm', 0.088, 0.074, 0.17), forePart: () => limb('forearm', 0.074, 0.062, 0.15),
    hand: () => fuzzy(blob('kitten hand', () => [ball(0, -0.005, 0, 0.068, 0.066, 0.066), ...[-1, 0, 1].map(t => ball(t * 0.034, -0.05, -0.014, 0.026, 0.03, 0.03, { k: 0.02 }))], { cell: 0.014, color: 0xefd2a6 }, FUR), 0.014),
    extra({ t, run, air, step }) {
      tail.forEach((s, i) => {
        s.rotation.x = (i ? -0.3 + run * 0.16 : -1.35 - run * 0.25 - air * 0.3) + sin(t * 2 - i * 0.7) * 0.05;
        s.rotation.z = sin(t * 1.6 - i * 0.6) * (0.12 + run * 0.06);
      });
      ears.forEach((e, i) => { const tw = max(0, sin(t * 1.3 + i * 2)) ** 24; e.rotation.x = -run * 0.3 - air * 0.3 + step * 0.06; e.rotation.z = (i ? -1 : 1) * tw * 0.25; });
      // stands dead still, then very slowly tips its head
      rig.head.rotation.x = -step * 0.04 + run * 0.06; rig.head.rotation.z = smooth(0.3, 0.8, sin(t * 0.55)) * 0.16 * (1 - run);
    },
  });
  const m = rig.model;
  m.add(fuzzy(blob('kitten body', () => [ball(0, 0.4, 0.02, 0.215, 0.235, 0.195), ball(0, 0.62, 0.005, 0.2, 0.24, 0.175, { k: 0.12 }), ball(0, 0.77, -0.015, 0.15, 0.13, 0.14), ...both(s => ball(s * 0.1, 0.29, 0.01, 0.115, 0.12, 0.13))],
    { cell: 0.016, color: GINGER, paint(c, x, y, z, nx, ny, nz) {
      dye(c, RUST, smooth(-0.1, 0.6, sin(y * 36 + cos(x * 9) * 1.4)) * smooth(-0.14, 0.06, z) * 0.5);
      dye(c, RUST, smooth(0.06, 0.02, abs(x)) * smooth(0.05, 0.13, z) * 0.6);
      const w = 0.115 + sin(y * 27) * 0.012 - max(0, 0.42 - y) * 0.12;
      dye(c, MILK, smooth(0.3, 0.6, -nz) * smooth(w + 0.035, w - 0.025, abs(x)) * smooth(0.2, 0.34, y));
    } }, FUR), 0.042));
  tail = []; let link = grp(m, 0, 0.32, 0.18);
  for (let i = 0; i < 6; i++) {
    const a = 0.056 - i * 0.004;
    link.add(fuzzy(blob('kitten tail' + i, () => [rod(0, 0, 0, a, 0, -0.1, 0, a - 0.004)], { cell: 0.014, color: i % 2 ? 0xc27f3c : GINGER }, FUR), 0.022));
    tail.push(link); link = grp(link, 0, -0.1, 0);
  }

  const head = at(rig.head, 0, 1.08, -0.01), EX = 0.158, EY = 0.012;
  head.add(fuzzy(blob('kitten head', () => [ball(0, 0.02, 0, 0.325, 0.275, 0.285), ...both(s => ball(s * 0.175, -0.085, -0.07, 0.16, 0.135, 0.17)), ...both(s => ball(s * 0.05, -0.128, -0.27, 0.07, 0.05, 0.052, { k: 0.04 })), ball(0, -0.18, -0.225, 0.065, 0.045, 0.055, { k: 0.04 }),
    ball(0, -0.05, -0.27, 0.05, 0.075, 0.05, { k: 0.06 }), ...both(s => ball(s * EX, EY, -0.33, 0.062, 0.06, 0.07, { cut: true, k: 0.03 }))],
  { cell: 0.015, color: GINGER, paint(c, x, y, z, nx, ny, nz) {
    const ax = abs(x), e = Math.hypot(ax - EX, (y - EY) * 1.05);
    if (y > 0.06) dye(c, RUST, smooth(0.15, 0.7, cos(x * 52)) * smooth(0.06, 0.13, y) * smooth(0.19, 0.14, ax) * smooth(0.22, 0.12, z) * 0.75);                  // tabby M
    dye(c, RUST, smooth(0.1, 0.7, sin(y * 40 + ax * 7)) * smooth(0.2, 0.27, ax) * smooth(0.12, -0.02, z) * smooth(0.12, 0.02, y) * 0.55);                          // cheek stripes
    dye(c, RUST, smooth(0, 0.6, sin(y * 33 + ax * 6)) * smooth(0.02, 0.16, z) * 0.5);
    if (z < 0) {
      dye(c, 0xf6dcb4, 0.6 * smooth(0.13, 0.05, Math.hypot(ax - EX * 0.95, (y - EY - 0.075) * 1.6)) * 0.7);                                                            // pale brows
      dye(c, MILK, smooth(-0.055, -0.1, y + max(0, ax - 0.06) * 0.35) * smooth(-0.02, -0.16, z) * smooth(0.24, 0.16, ax));                                             // muzzle and chin
      dye(c, 0xf0cfa4, smooth(0.045, 0.02, ax) * smooth(0.06, -0.02, y) * smooth(-0.2, -0.27, z) * 0.7);                                                          // bridge of the nose
      dye(c, 0x4a2a18, smooth(0.084, 0.069, e));                                                                                                                       // dark rims
    }
    dye(c, MILK, smooth(-0.13, -0.2, y) * smooth(0.1, -0.05, z));
  } }, FUR), 0.034));
  ears = both(s => {
    const e = grp(head, s * 0.205, 0.17, 0.015), k = at(turn(new THREE.Group(), 0, -s * 0.28, -s * 0.36), 0, 0, 0); e.add(k);
    k.add(fuzzy(blob('kitten ear' + s, () => [ball(0, 0.03, 0, 0.125, 0.1, 0.05), ball(0, 0.1, 0.004, 0.09, 0.12, 0.036, { k: 0.05 }), rod(0, 0.12, 0.004, 0.05, 0, 0.245, 0.006, 0.014, { k: 0.05 }), ball(0, 0.085, -0.05, 0.078, 0.125, 0.043, { cut: true, k: 0.02, c: PINK })],
      { cell: 0.0125, color: GINGER, paint(c, x, y, z, nx, ny, nz) { if (nz < -0.3) dye(c, PINK, smooth(0.075, 0.055, abs(x) + max(0, y - 0.1) * 0.42) * smooth(0, 0.04, y) * 0.95); } }, FUR), 0.013));
    return e;
  });
  addEyes(rig, { r: 0.069, x: EX, y: EY, z: -0.232, yaw: 0.3, iris: 0x2e180c, white: 0x4a2c16, big: true, brow: null });
  head.add(kit('kitten face', () => {
    const g = new THREE.Group(), line = plastic(0x6a3a2c), nose = plastic(NOSE, { roughness: 0.35 });
    g.add(at(size(sph(0.027, nose), 1.3, 0.72, 0.7), 0, -0.074, -0.327), at(size(sph(0.016, nose), 0.9, 1.1, 0.8), 0, -0.09, -0.329));
    g.add(at(taper(0.0042, 0.0042, 0.024, line), 0, -0.106, -0.334));
    for (const s of [-1, 1]) { // a small worried mouth
      g.add(at(turn(ring(0.052, 0.0048, line, 0.95), 0.12, s * 0.3, s > 0 ? PI / 2 - 0.95 : PI / 2), s * 0.002, -0.184, -0.331));
      for (const k of [0, 1, 2, 3]) g.add(at(turn(taper(0.0032, 0.0012, 0.27, WHITE), 0.2 + k * 0.03, 0, s * (1.32 + k * 0.17)), s * 0.085, -0.11 - k * 0.013, -0.3));
    }
    return g;
  }));
  finish(rig, 'kitten');
  rig.root.traverse(o => { if (o.userData.fuzz) o.castShadow = false; });
  return rig;
}

// ---------------- Close-up detail for the rest of the cast ----------------
// A material with fine relief and wear worked out per pixel, so it stays crisp however near the camera gets.
// height: relief in metres at p. tone: may change col (colour), gR (roughness) and gM (metalness).
const NOISE = `varying vec3 vSkin, vOut; varying vec2 vTex; float gR = 0., gM = 0.;
  float h1(vec3 p){ p = fract(p * vec3(0.1031, 0.1130, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
  uniform highp sampler3D noiseMap; uniform float slack;
  float vn(vec3 p){ vec3 i = floor(p), f = p - i; return texture(noiseMap, (i + f * f * (3. - 2. * f) + 0.5) / 32.).r; }
  float fbm(vec3 p){ return 0.55 * vn(p) + 0.3 * vn(p * 2.1 + 7.) + 0.15 * vn(p * 4.3 + 19.); }
  float seen(float f){ return 1. - smoothstep(0.35, 1.1, f); }`; // fade a pattern out before it is too small to draw
// The noise is looked up, not worked out: written out in the shader it takes seconds to compile.
const noiseMap = () => memo('noise map', () => {
  const d = new Uint8Array(32 ** 3); let q = 7;
  for (let i = 0; i < d.length; i++) { q = (q * 16807) % 2147483647; d[i] = q >> 8; }
  const t = new THREE.Data3DTexture(d, 32, 32, 32);
  Object.assign(t, { format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, unpackAlignment: 1, needsUpdate: true });
  return t;
});
const detail = (key, opts, height, tone = '', slack = 1) => memo('detail ' + key, () => {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.7, ...opts });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { noiseMap: { value: noiseMap() }, slack: { value: slack } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSkin, vOut; varying vec2 vTex;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin = position; vOut = normal; vTex = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE}\nfloat relief(vec3 p){ ${height} }`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n{ vec3 p = vSkin, col = diffuseColor.rgb; ${tone} diffuseColor.rgb = col; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + gR, 0.08, 1.);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = clamp(metalnessFactor + gM, 0., 1.);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), a = cross(dy, normal), b = cross(normal, dx);
          float h = relief(vSkin), hx = relief(vSkin + dFdx(vSkin)) - h, hy = relief(vSkin + dFdy(vSkin)) - h, det = dot(dx, a) * faceDirection;
          normal = normalize(abs(det) * normal - sign(det) * (hx * a + hy * b)); }`);
  };
  m.customProgramCacheKey = () => 'detail' + height + tone; // same code, same shader
  return m;
});

// The same blended shape sculpt() builds, as a function, so things can be laid on its surface.
const field = (prims, k = 0.07) => (x, y, z) => {
  let d = 9;
  for (const p of prims) if (!p.cut) { const e = p.f(x, y, z), q = p.k ?? k, h = max(q - abs(d - e), 0) / q; d = min(d, e) - h * h * q / 4; }
  return d;
};
// the point of the surface straight out from the axis (cx, y, cz) at an angle (0 is the back), and its outward direction
function skinAt(f, a, y, cx = 0, cz = 0) {
  let q = 0.9;
  for (let i = 0; i < 60 && q > 0; i++) { const d = f(cx + sin(a) * q, y, cz + cos(a) * q); if (d < 0.001) break; q -= d * 0.7; }
  const x = cx + sin(a) * q, z = cz + cos(a) * q, e = 0.004, n = new THREE.Vector3(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize();
  return q > 0 ? { p: [x, y, z], n: n.toArray() } : null;
}

// Feathers: little curved blades. Each has a root p, an outward direction n, a flow direction, a length and a width.
const PLUME = () => detail('plume', { side: THREE.DoubleSide, roughness: 0.75, sheen: 0.4, sheenColor: 0xffffff, sheenRoughness: 0.5 },
  'float q = vTex.y * 46. - abs(vTex.x) * 9.; return 0.0011 * sin(q) * seen(fwidth(q) * 0.5) + 0.002 * exp(-vTex.x * vTex.x * 90.);',
  'float q = vTex.y * 46. - abs(vTex.x) * 9.; col *= 1. + 0.07 * sin(q) * seen(fwidth(q) * 0.5); col *= 0.62 + 0.38 * smoothstep(0., 0.45, vTex.y);');
const plumes = (key, make) => new THREE.Mesh(memo('plumes ' + key, () => {
  const pos = [], nor = [], col = [], uv = [], idx = [], c = new THREE.Color(), n = new THREE.Vector3(), t = new THREE.Vector3(), s = new THREE.Vector3(), v = new THREE.Vector3(), U = 4, V = 6;
  for (const f of make()) {
    n.set(...f.n).normalize(); t.set(...f.dir); t.addScaledVector(n, -t.dot(n)).normalize(); s.crossVectors(t, n);
    const base = pos.length / 3, { L, W, lift = 0.02, curl = 0, c0, c1, bar } = f;
    for (let i = 0; i <= V; i++) for (let j = 0; j <= U; j++) {
      const q = i / V, u = j / U * 2 - 1, e = q * 2 - 1, w = W * Math.pow(max(0, 1 - e * e * (e > 0 ? 1 : 0.8)), 0.42), up = lift * q + curl * q * q - u * u * w * 0.35;
      v.set(...f.p).addScaledVector(t, q * L).addScaledVector(s, u * w).addScaledVector(n, up); pos.push(v.x, v.y, v.z);
      v.copy(n).addScaledVector(s, u * 0.6).addScaledVector(t, -(lift + 2 * curl * q) / L * 0.8).normalize(); nor.push(v.x, v.y, v.z);
      c.set(c0); dye(c, c1, max(smooth(0.5, 1, abs(u)) * smooth(0.25, 0.6, q), smooth(0.72, 1, q))); if (bar) dye(c, bar, smooth(0.5, 0.56, q) * smooth(0.82, 0.76, q)); col.push(c.r, c.g, c.b); uv.push(u, q);
      if (i < V && j < U) { const a = base + i * (U + 1) + j; idx.push(a, a + 1, a + U + 1, a + 1, a + U + 2, a + U + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [k, a, m] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['uv', uv, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, m));
  g.setIndex(idx); return g;
}), PLUME());
const bead = (r, m) => new THREE.Mesh(memo('bead' + r, () => new THREE.SphereGeometry(r, 9, 6)), m); // rivets, buttons and pearls
const ease = (o, axis, to, k) => { o.rotation[axis] += (to - o.rotation[axis]) * k; };

// A big soft hen who believes she can fly. She has the goggles and the scarf for it.
function chicken() {
  const SNOW = 0xf7f0e2, STRAW = 0xd9a765, GOLDEN = 0xd08a3a, SHANK = 0xe0962c, RED = 0xc42026;
  const down = detail('down', { roughness: 0.9, sheen: 0.6, sheenColor: 0xfff0dc, sheenRoughness: 0.6 }, 'return 0.0035 * fbm(p * vec3(60., 26., 60.));', 'col *= 0.88 + 0.22 * fbm(p * vec3(60., 26., 60.));');
  const scaly = detail('bird leg', { roughness: 0.5 }, 'float q = p.y * 190.; return -0.0016 * pow(abs(sin(q)), 8.) * seen(fwidth(q) * 0.4);', 'float q = p.y * 190.; col *= 1. - 0.35 * pow(abs(sin(q)), 8.) * seen(fwidth(q) * 0.4); col *= 0.85 + 0.25 * vn(p * 40.);');
  const flesh = detail('comb', { roughness: 0.45, sheen: 0.5, sheenColor: 0xff8a7a }, 'return 0.0022 * vn(p * 150.);', 'col *= 0.8 + 0.35 * vn(p * 60.);');
  const leather = detail('leather', { vertexColors: false, color: 0x5a3018, roughness: 0.5 }, 'return 0.0015 * fbm(p * 130.);', 'col *= 0.7 + 0.55 * fbm(p * 26.);');
  const scarfMat = detail('scarf', { vertexColors: false, color: 0x2f6f9a, roughness: 0.85, side: THREE.DoubleSide }, 'float q = (p.x + p.z) * 420., w = p.y * 420.; return 0.0007 * sin(q) * sin(w) * seen(max(fwidth(q), fwidth(w)) * 0.5);',
    'float s = fract(p.y * 9. + 0.25); col = mix(col, vec3(0.86, 0.8, 0.66), smoothstep(0.62, 0.66, s) * smoothstep(0.94, 0.9, s)); col *= 0.85 + 0.25 * vn(p * 30.);');
  const BODY = [ball(0, 0.72, 0.04, 0.325, 0.3, 0.36), ball(0, 0.74, -0.13, 0.27, 0.27, 0.24), rod(0, 0.9, -0.08, 0.2, 0, 1.16, -0.07, 0.15, { k: 0.16 }), rod(0, 0.84, 0.24, 0.16, 0, 0.92, 0.33, 0.1, { k: 0.12 })];
  let fan, wattles, wings, tongue;
  const rig = biped({
    hipY: 0.46, hipX: 0.14, hipZ: 0.02, thigh: 0.17, shin: 0.22, back: true, fold: 1.0, shoulderY: 0.93, shoulderX: 0.3, shoulderZ: 0, upper: 0.17, fore: 0.1, elbow: -0.25, splay: 0.16, pump: -0.35,
    thighPart: () => {
      const g = new THREE.Group(), prims = [ball(0, -0.02, 0, 0.125, 0.14, 0.14), rod(0, -0.06, 0, 0.09, 0, -0.16, 0, 0.042)];
      g.add(blob('hen thigh', () => prims, { color: SNOW }, down), plumes('hen thigh', () => { const f = field(prims), out = []; for (let r = 0; r < 5; r++) for (let i = 0; i < 10; i++) { const h = skinAt(f, (i + r % 2 / 2) / 10 * PI * 2, -0.14 + r * 0.042); if (h) out.push({ ...h, dir: [0, -1, 0.1], L: 0.085, W: 0.034, lift: 0.014, c0: SNOW, c1: r < 1 ? STRAW : 0xeed9b4 }); } return out; }));
      return g;
    },
    shinPart: () => blob('hen shank', () => [rod(0, 0, 0, 0.034, 0, -0.22, 0, 0.027)], { cell: 0.012, color: SHANK }, scaly),
    foot: () => blob('hen foot', () => [ball(0, -0.01, 0, 0.034), ...[-0.55, 0, 0.55].flatMap(a => [rod(0, -0.045, 0, 0.027, sin(a) * 0.15, -0.05, -cos(a) * 0.15, 0.019, { k: 0.02 }), rod(sin(a) * 0.15, -0.046, -cos(a) * 0.15, 0.014, sin(a) * 0.195, -0.062, -cos(a) * 0.195, 0.004, { k: 0.006, c: 0x4a3420 })]), rod(0, -0.045, 0, 0.024, 0, -0.052, 0.09, 0.012, { k: 0.02 })], { cell: 0.009, color: SHANK }, scaly),
    upperPart: s => {
      const g = new THREE.Group();
      g.add(blob('hen wing' + s, () => [ball(0, -0.09, 0.03, 0.05, 0.16, 0.155), ball(-s * 0.01, 0, 0, 0.07, 0.09, 0.11)], { color: SNOW }, down));
      g.add(plumes('hen wing' + s, () => { const out = [], f = field([ball(0, -0.09, 0.03, 0.05, 0.16, 0.155), ball(-s * 0.01, 0, 0, 0.07, 0.09, 0.11)]);
        for (let r = 0; r < 8; r++) for (let i = 0; i < 7; i++) { const y = -0.17 + r * 0.036, z = -0.09 + (i + r % 2 / 2) * 0.036, x = s * max(0.02, 0.062 * sqrt(max(0, 1 - ((y + 0.05) / 0.2) ** 2 - ((z - 0.02) / 0.2) ** 2))); out.push({ p: [x, y, z], n: [s, max(0, y) * 6 + 0.05, (z - 0.02) * 2], dir: [0, -1, 0.45], L: 0.1 + (7 - r) * 0.004, W: 0.031, lift: 0.012, c0: r < 3 ? 0xf0dcb8 : SNOW, c1: r < 3 ? GOLDEN : STRAW }); }
        return out; }));
      return g;
    },
    forePart: s => plumes('hen primaries' + s, () => [0, 1].flatMap(k => [0, 1, 2, 3, 4, 5].map(i => ({ p: [s * (0.012 + k * 0.014), 0.06 - k * 0.0, -0.05 + i * 0.026], n: [s, 0, 0.1], dir: [0, -1, -0.12 + i * 0.17], L: (k ? 0.17 : 0.27) - abs(i - 2) * 0.014, W: 0.03, lift: 0.012 + i * 0.003, curl: -0.02, c0: k ? 0xf3e2c0 : SNOW, c1: k ? GOLDEN : 0x8a5228 })))),
    extra({ t, dt, run, air, step, phase }) {
      wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * (0.16 + run * 0.35 + (run * 0.35 + air * 0.7) * sin(t * 24) + max(0, sin(t * 0.9)) ** 24 * 0.8 * (1 - run)); });
      fan.rotation.x = -step * 0.08 + sin(t * 2) * 0.03 + air * 0.25; fan.rotation.y = sin(phase) * 0.18 * run;
      wattles.rotation.x = 0.15 * sin(t * 17) * run - run * 0.3; wattles.rotation.z = sin(t * 12) * 0.2 * run;
      const peck = max(0, sin(t * 0.63)) ** 14 * (1 - run);
      rig.head.rotation.x = sin(phase * 2 + 0.8) * 0.2 * run - peck * 0.55; // hens nod as they go
      tongue.rotation.x = 0.12 + (run * 0.12 + air * 0.4) * (0.6 + 0.4 * sin(t * 15)); // beak hangs open
      const k = 1 - exp(-10 * dt); rig.tails.forEach((o, i) => { ease(o, 'z', (i ? 0.22 : -0.12) + sin(t * 9 + i * 2) * 0.16 * (run + air), k); ease(o.userData.tip, 'x', -0.15 + sin(t * 12 + i) * 0.4 * min(1, run + air), k); });
    },
  });
  wings = [rig.elbowL.parent, rig.elbowR.parent];
  const m = rig.model;
  m.add(blob('hen body', () => BODY, { cell: 0.022, color: SNOW }, down));
  m.add(plumes('hen body', () => {
    const f = field(BODY), out = [];
    for (let r = 0; r < 15; r++) {
      const y = 0.49 + r * 0.045, n = Math.round(24 - max(0, r - 7) * 1.1), hackle = r > 9;
      for (let i = 0; i < n; i++) {
        const j = sin(i * 12.9 + r * 78.2) * 0.5, h = skinAt(f, (i + r % 2 / 2 + j * 0.2) / n * PI * 2, y + j * 0.008, 0, y > 0.95 ? -0.07 : 0); if (!h) continue;
        const jj = sin(i * 7.7 + r * 31.4); out.push({ ...h, dir: [jj * 0.16, -1, (h.n[2] > -0.2 ? 0.25 : 0.05) + j * 0.2], L: (hackle ? 0.16 : 0.125) + jj * 0.02, W: (hackle ? 0.027 : 0.043) + j * 0.008, lift: 0.02 + jj * 0.008, curl: 0.006 + j * 0.01, c0: hackle ? 0xf3dcae : j > 0.2 ? 0xf3e8d2 : SNOW, c1: hackle ? GOLDEN : r < 2 ? 0xc89a5e : STRAW });
      }
    }
    return out;
  }));
  fan = grp(m, 0, 0.9, 0.33);
  fan.add(plumes('hen tail', () => [0, 1].flatMap(k => Array.from({ length: k ? 7 : 9 }, (_, i) => { const u = i - (k ? 3 : 4); return { p: [u * 0.018, -0.02, k * 0.035], n: [u * -0.06, -0.55, 0.9], dir: [u * (k ? 0.17 : 0.19), 1, 0.6 + k * 0.12], L: (k ? 0.29 : 0.4) - abs(u) * 0.018, W: 0.056, lift: 0, curl: 0.07, c0: k ? SNOW : 0xe8cfa0, c1: k ? GOLDEN : 0x7a4420 }; }))));
  const head = at(rig.head, 0, 1.2, -0.07);
  const HEAD = [ball(0, 0.02, 0, 0.165, 0.17, 0.17), ball(0, -0.06, 0.01, 0.16, 0.12, 0.16)];
  head.add(blob('hen head', () => HEAD, { cell: 0.013, color: SNOW, paint(c, x, y, z) { dye(c, RED, smooth(0.105, 0.085, Math.hypot((y - 0.025) * 0.95, z + 0.12))); } }, down));
  head.add(plumes('hen head', () => { const f = field(HEAD), out = []; for (let r = 0; r < 9; r++) for (let i = 0; i < 18; i++) { const a = (i + r % 2 / 2) / 18 * PI * 2, h = skinAt(f, a, -0.12 + r * 0.04); if (h && h.p[2] > (r > 5 ? -0.13 : -0.07)) out.push({ ...h, dir: [0, -1, 0.3], L: 0.075, W: 0.024, lift: 0.01, c0: SNOW, c1: r < 2 ? GOLDEN : 0xf0dcb4 }); } return out; }));
  head.add(blob('hen comb', () => [[-0.13, 0.19, 0.05], [-0.075, 0.25, 0.055], [-0.005, 0.275, 0.058], [0.065, 0.25, 0.052], [0.125, 0.2, 0.044]].map(([z, y, q]) => rod(0, 0.12, z * 0.7, 0.034, 0, y, z, q * 0.52, { k: 0.026 })), { cell: 0.011, color: RED }, flesh));
  head.add(blob('hen beak', () => [rod(0, 0.0, -0.14, 0.052, 0, -0.025, -0.25, 0.026), rod(0, -0.025, -0.25, 0.026, 0, -0.056, -0.292, 0.007, { k: 0.02 }), ...both(s => ball(s * 0.022, 0.022, -0.215, 0.008, 0.007, 0.014, { cut: true, k: 0.008, c: 0x5a3414 }))], { cell: 0.0085, k: 0.02, color: 0xe9a336, paint(c, x, y, z) { dye(c, 0xa86a1e, smooth(-0.24, -0.29, z) * 0.7); } }, scaly));
  tongue = grp(head, 0, -0.045, -0.13);
  tongue.add(blob('hen lower beak', () => [rod(0, 0, 0, 0.036, 0, -0.008, -0.1, 0.012), ball(0, 0.03, -0.05, 0.02, 0.02, 0.05, { cut: true, k: 0.01, c: 0xb8443a })], { cell: 0.0085, k: 0.02, color: 0xcf8424 }, scaly));
  wattles = grp(head, 0, -0.075, -0.155);
  wattles.add(blob('hen wattles', () => both(s => rod(s * 0.026, 0, 0, 0.02, s * 0.036, -0.075, -0.005, 0.034, { k: 0.008 })), { cell: 0.009, color: RED }, flesh));
  addEyes(rig, { r: 0.068, x: 0.112, y: 0.045, z: -0.112, yaw: 0.52, iris: 0xe08a1c, brow: 0x9a6a38, browY: 0.082, browZ: -0.025, browR: 0.014 });
  // flying goggles, pushed up over the comb
  head.add(kit('hen goggles', () => {
    const g = new THREE.Group(), brass = plastic(0xb98a3a, { metalness: 0.75, roughness: 0.35 }), glass = plastic(0x8fc3d0, { roughness: 0.35, clearcoat: 2, metalness: 0.3 });
    g.add(at(size(turn(ring(0.15, 0.013, leather), PI / 2 + 0.2), 1.0, 1.06, 1.7), 0, 0.112, 0.004));
    for (const s of [-1, 1]) g.add(at(turn(size(sph(0.05, glass), 1, 1, 0.35), -0.55, -s * 0.38, 0), s * 0.066, 0.152, -0.142), at(turn(ring(0.05, 0.013, brass), -0.55, -s * 0.38, 0), s * 0.066, 0.152, -0.142), at(turn(ring(0.057, 0.012, leather), -0.55, -s * 0.38, 0), s * 0.065, 0.147, -0.134));
    g.add(at(box(0.04, 0.014, 0.014, 0.005, brass), 0, 0.15, -0.165), at(box(0.045, 0.034, 0.016, 0.005, brass), 0, 0.083, 0.166));
    return g;
  }));
  // scarf, with two long ends that stream out behind
  m.add(kit('hen scarf', () => { const g = new THREE.Group(); g.add(at(size(turn(ring(0.168, 0.042, scarfMat), PI / 2 - 0.1), 1.03, 1, 1.15), 0, 1.075, -0.068), at(size(turn(ring(0.172, 0.036, scarfMat), PI / 2 + 0.1, 0.06), 1.03, 1, 1.1), 0, 1.115, -0.068), at(size(sph(0.055, scarfMat), 1.1, 0.9, 0.8), 0.11, 1.085, 0.1)); return g; }));
  rig.tails = both(s => {
    const lay = grp(m, 0.13 + s * 0.03, 1.09, 0.1), p = grp(lay); lay.rotation.set(-0.95, 0.35, 0.45); p.add(cloth(0.07, 0.085, 0.2, 0.01, 0.014, scarfMat));
    const tip = grp(p, 0, -0.195, 0); tip.add(cloth(0.085, 0.1, 0.22, 0.012, 0.014, scarfMat)); p.userData.tip = tip; return p;
  });
  return finish(rig, 'chicken');
}

// A shark who bought sneakers.
function shark() {
  const SLATE = 0x55738a, DEEP = 0x31495b, PALE = 0xece9e0, GUM = 0x8c323c;
  // sandpaper skin with a few old scratches; the head also gets five gill slits, cut in the shader so they stay crisp
  const SCAR = 'smoothstep(0.93, 0.97, vn(vec3(p.x * 7. + p.y * 60., p.y * 5., p.z * 7. + p.y * 25.)))';
  const RELIEF = `return 0.0007 * vn(p * 210.) + 0.001 * vn(p * 45.) - 0.003 * ${SCAR};`;
  const TONE = `col *= 0.8 + 0.36 * fbm(p * 13.); col *= 0.93 + 0.12 * vn(p * 120.); col = mix(col, col * 1.5 + 0.03, ${SCAR} * 0.6); gR = 0.3 * (fbm(p * 7.) - 0.5);`;
  const GILL = 'float gx = (p.z - 0.005 - p.y * 0.25 - 1.4 * p.y * p.y) / 0.036, gi = clamp(floor(gx + 0.5), 0., 4.), gl = smoothstep(0.012, -0.012, abs(p.y + 0.01) - 0.098 + gi * 0.009), gd = gx - gi, gill = gl * step(0.12, abs(p.x));';
  const skinOpts = { roughness: 0.6, clearcoat: 0.15, clearcoatRoughness: 0.4 };
  const hide = detail('shark', skinOpts, RELIEF, TONE);
  const face = detail('shark face', skinOpts, `${GILL} float lip = gill * (0.007 * smoothstep(-0.5, 0.1, gd) * (1. - smoothstep(0.1, 0.24, gd))); ${RELIEF.replace('return', 'return lip +')}`, `${TONE} ${GILL} col = mix(col, vec3(0.05, 0.03, 0.045), gill * smoothstep(0.2, 0.08, abs(gd - 0.24)));`);
  // a holiday shirt, printed with hibiscus
  const aloha = (key, opts, N = 14) => detail('aloha' + key, { roughness: 0.8, side: THREE.DoubleSide, ...opts }, 'float a = atan(p.x, -p.z) * 130., b = p.y * 480.; return 0.0005 * sin(a) * sin(b) * seen(max(fwidth(a), fwidth(b)) * 0.5) + 0.009 * vn(p * vec3(9., 5., 9.));',
    `float an = atan(p.x, -p.z) / 6.28318 * ${N}.; vec2 g = vec2(an, p.y * 7.2 + step(1., mod(floor(an), 2.)) * 0.5), id = floor(vec2(mod(g.x, ${N}.), g.y)), f = fract(g) - 0.5;
     float r1 = h1(vec3(id, 1.)), r2 = h1(vec3(id, 5.)); f += (vec2(r1, r2) - 0.5) * 0.22; float d = length(f), t = atan(f.y, f.x) + r1 * 6.28;
     float leaf = smoothstep(0.03, 0., d - 0.47 * pow(abs(cos(t * 1.5)), 3.)), pet = smoothstep(0.02, 0., d - 0.34 * (0.62 + 0.38 * abs(cos(t * 2.5))));
     vec3 c1 = r2 < 0.5 ? vec3(0.95, 0.62, 0.12) : vec3(0.93, 0.86, 0.74);
     if (col.r > 0.2) { col = mix(col, vec3(0.03, 0.22, 0.17), leaf); col = mix(col, c1 * (0.72 + d * 0.9), pet); col = mix(col, vec3(0.62, 0.05, 0.08), smoothstep(0.075, 0.055, d)); }
     col *= 0.86 + 0.24 * fbm(p * 9.);`);
  const SHIRT = 0xc93a2c, LINING = 0x5a1c16, print = aloha('P', {}), printArm = aloha('A', {}, 6);
  // a fin: a flat tapered plate standing in the x = 0 plane, w times as thick as it is wide, with a round rim
  const blade = (ay, az, ra, by, bz, rb, w, o) => {
    const dy = by - ay, dz = bz - az, dd = dy * dy + dz * dz, X = max(ra * w, 0.015);
    return { b: [-X, min(ay - ra, by - rb), min(az - ra, bz - rb), X, max(ay + ra, by + rb), max(az + ra, bz + rb)], ...o, f(x, y, z) {
      const h = clamp(((y - ay) * dy + (z - az) * dz) / dd, 0, 1), r = ra + (rb - ra) * h, T = min(max(r * w, 0.0145), r);
      return Math.hypot(max(Math.hypot(y - ay - dy * h, z - az - dz * h) - r + T, 0), x) - T;
    } };
  };
  const curl = p => ({ ...p, b: [p.b[0], ...p.b.slice(1, 3), p.b[3] + 0.13, ...p.b.slice(4)], f: (x, y, z) => p.f(x - 0.62 * max(0, y) ** 2, y, z) }); // the tip flops to one side, so it shows from behind
  const wall = (f, o) => ({ cut: true, k: 0.012, c: LINING, f, ...o }); // cuts cloth along any line
  const edge = (y, a) => smooth(0.016, -0.016, y - a);                  // the line where the back's grey meets the white belly

  const THIGH = 0.3, SHIN = 0.28, TILT = 0.4, KNEE = -0.76, ANKLE = 0.36; // stands on bent, springy legs
  let tail, fluke, fin, jaw, bone, chain, stood = false;
  const rig = biped({
    hipY: 0.13 + THIGH * cos(TILT) + SHIN * cos(ANKLE), hipX: 0.135, hipZ: 0.05, thigh: THIGH, shin: SHIN, shoulderY: 1.16, shoulderX: 0.285, shoulderZ: -0.05, upper: 0.2, fore: 0.16, elbow: 0.45, splay: 0.56, armBase: 0.08,
    thighPart: s => blob('shark thigh' + s, () => [rod(0, 0.01, 0.01, 0.112, 0, -THIGH, 0, 0.074), ball(s * 0.008, -0.11, -0.035, 0.1, 0.16, 0.1), ball(0, -0.08, 0.05, 0.088, 0.13, 0.085)],
      { color: SLATE, paint(c, x, y, z, nx, ny, nz) { dye(c, DEEP, smooth(0.3, 0.9, nz) * 0.5); dye(c, PALE, smooth(0.62, 0.8, -s * nx - nz * 0.15)); } }, hide),
    shinPart: s => {
      const g = new THREE.Group();
      g.add(blob('shark shin' + s, () => [rod(0, 0, 0, 0.078, 0, -SHIN, 0.005, 0.05), ball(0, 0.0, -0.022, 0.07, 0.07, 0.07), ball(0, -0.1, 0.04, 0.08, 0.115, 0.072)],
        { cell: 0.018, color: SLATE, paint(c, x, y, z, nx, ny, nz) { dye(c, DEEP, smooth(0.3, 0.9, nz) * 0.5); dye(c, PALE, smooth(0.62, 0.8, -s * nx - nz * 0.15)); } }, hide));
      g.add(kit('shark sock', () => { // pulled right up, two red stripes
        const o = new THREE.Group(), wool = plastic(0xf1eee2, { roughness: 0.95 }), stripe = plastic(0xc92a2a, { roughness: 0.95 });
        o.add(lathe('sock', [[0.066, -0.3], [0.067, -0.24], [0.073, -0.19], [0.08, -0.15], [0.086, -0.146], [0.085, -0.135], [0.074, -0.134]], wool, 24));
        for (const [y, r] of [[-0.168, 0.0735], [-0.192, 0.0705]]) o.add(at(size(turn(ring(r, 0.006, stripe), PI / 2), 1, 1, 1.2), 0, y, 0));
        return o;
      }));
      return g;
    },
    foot: s => turn(kit('sneaker', () => {
      const g = new THREE.Group(), rim = plastic(0xf4f2ea);
      g.add(new THREE.Mesh(sculpt([ball(0, 0.0, 0.01, 0.098, 0.08, 0.105), rod(0, -0.045, 0.02, 0.076, 0, -0.052, -0.15, 0.072), ball(0, 0.085, 0.0, 0.075, 0.05, 0.08, { cut: true, k: 0.02 })], { cell: 0.015, color: 0xc92a2a, paint(c, x, y, z) { dye(c, 0xf4f2ea, smooth(-0.155, -0.17, z)); } }), PAINT));
      g.add(at(sole(0.215, 0.05, 0.38, rim), 0, -0.105, -0.065));
      for (const [y, z] of [[0.017, -0.095], [0.002, -0.125], [-0.006, -0.155]]) g.add(at(turn(box(0.1, 0.014, 0.02, 0.006, rim), 0.4), 0, y + 0.007, z));
      for (const s of [-1, 1]) g.add(at(turn(box(0.004, 0.02, 0.12, 0.002, rim), 0.35), s * 0.093, -0.045, -0.04));
      return g;
    }), 0, -s * 0.14, 0),
    upperPart: () => {
      const g = new THREE.Group();
      g.add(blob('shark arm', () => [rod(0, 0.01, 0, 0.095, 0, -0.2, 0, 0.066)], { cell: 0.018, color: SLATE }, hide));
      g.add(blob('shark sleeve', () => [rod(0, 0.0, 0, 0.116, 0, -0.1, 0, 0.12, { k: 0.02 }), wall((x, y) => y + 0.13)], { cell: 0.0165, color: SHIRT }, printArm));
      return g;
    },
    // the arm runs into a long swept pectoral fin, turned so its flat side shows from behind
    forePart: s => turn(blob('shark flipper' + s, () => [rod(0, 0, 0, 0.066, 0, -0.13, 0, 0.05), blade(-0.1, 0, 0.075, -0.24, 0.02, 0.098, 0.3), blade(-0.2, 0.015, 0.1, -0.5, 0.13, 0.026, 0.2), blade(-0.14, 0.05, 0.06, -0.27, 0.13, 0.04, 0.2), blade(-0.27, 0.13, 0.04, -0.4, 0.12, 0.04, 0.2), blade(-0.16, -0.045, 0.026, -0.235, -0.1, 0.012, 0.6, { k: 0.03 })],
      { cell: 0.0135, k: 0.05, color: SLATE, paint(c, x, y, z) { dye(c, PALE, smooth(-0.002, 0.008, s * x) * smooth(-0.09, -0.15, y) * 0.95); dye(c, PALE, smooth(-0.39, -0.41, y - z * 0.3)); } }, hide), 0, s * 0.85, 0),
    extra({ t, dt, run, air, phase, step }) {
      // the rest pose has bent knees, so work out again how far they give when he breathes
      const sink = (0.03 + sin(t * 3) * 0.015) * (1 - run), was = Math.acos(1 - min(0.5, sink / (THIGH + SHIN))), give = (stood ? (sqrt(0.0466 + 1.08 * sink) - 0.2159) / 0.54 : 0) - was;
      stood = true;
      for (const [knee, ankle] of [[rig.kneeL, rig.ankleL], [rig.kneeR, rig.ankleR]]) { knee.parent.rotation.x += TILT + give; knee.rotation.x += KNEE - give * 2; ankle.rotation.x += ANKLE + give; }
      const idle = 1 - run, lag = 1 - exp(-12 * dt);
      rig.armL.rotation.x += sin(t * 1.9) * 0.07 * idle; rig.armR.rotation.x -= sin(t * 1.9) * 0.07 * idle;
      tail.rotation.y = sin(phase - 0.6) * 0.6 * run + (sin(t * 1.9) * 0.34 + 0.22) * idle; fluke.rotation.y = sin(phase - 1.6) * 0.65 * run + (sin(t * 1.9 - 0.9) * 0.4 + 0.4) * idle;
      tail.rotation.x = -0.2 * run - air * 0.12 + step * 0.05; fluke.rotation.x = -0.1 * run + air * 0.1;
      fin.rotation.z = sin(phase - 0.4) * 0.08 * run + sin(t * 1.9 - 0.5) * 0.02;
      bone.rotation.z = -0.25 + sin(t * 2.6) * 0.12 + step * 0.2;
      ease(chain, 'x', -run * 0.25 - air * 0.5 + step * 0.12, lag);
      jaw.rotation.x = -(0.08 + run * 0.08 + air * 0.3 + sin(t * 2) * 0.03 + step * 0.05);
      rig.head.rotation.x = step * 0.03 + air * 0.1;
    },
  });
  Object.assign(rig, { height: 1.6 }); Object.assign(rig.limbs, { tilt: TILT, knee: KNEE, ankle: ANKLE });
  const m = rig.model;

  // ---- body: a deep barrel chest and heavy shoulders over narrow hips, hunched forward, thick neck ----
  m.add(blob('shark body', () => [ball(0, 0.73, 0.07, 0.175, 0.15, 0.17), ...both(s => ball(s * 0.09, 0.71, 0.05, 0.11, 0.12, 0.12)), ball(0, 0.89, -0.01, 0.222, 0.21, 0.212), ball(0, 1.1, -0.03, 0.272, 0.21, 0.235), ball(0, 1.18, 0.07, 0.21, 0.17, 0.17),
    ...both(s => ball(s * 0.2, 1.16, -0.03, 0.125, 0.12, 0.14)), rod(0, 1.2, 0, 0.2, 0, 1.33, -0.1, 0.17), rod(0, 0.8, 0.12, 0.15, 0, 0.76, 0.24, 0.12, { k: 0.1 })],
  { cell: 0.021, color: SLATE, paint(c, x, y, z, nx, ny, nz) {
    dye(c, DEEP, smooth(0.35, 1, nz) * 0.6);
    dye(c, PALE, edge(z, -0.045 - max(0, 0.72 - y) * 0.3) * smooth(-0.1, 0.05, -nz + 0.2));
  } }, hide));

  // ---- the shirt: never buttoned, blown open over the belly, ripped by the fin, riding up over the tail ----
  const TORN = (x, y) => smooth(0.062, 0.05, abs(x) + sin(y * 90) * 0.008) * smooth(0.2, 0.185, abs(y - 1.2));
  const gape = y => 0.115 + max(0, 1.12 - y) * 0.26;
  m.add(blob('shark shirt', () => [ball(0, 1.1, -0.025, 0.3, 0.24, 0.262), ball(0, 0.9, 0.0, 0.258, 0.25, 0.245), ball(0, 1.18, 0.07, 0.24, 0.2, 0.197), ...both(s => ball(s * 0.205, 1.16, -0.03, 0.146, 0.14, 0.16)), ball(0, 0.79, 0.015, 0.285, 0.14, 0.27),
    wall((x, y, z) => y - 0.79 - smooth(-0.02, 0.2, z) * 0.15), wall((x, y, z) => -(y - 1.325 - z * 0.62)), wall((x, y, z) => max(abs(x) - gape(y), z + 0.02))],
  { cell: 0.0155, k: 0.05, color: SHIRT, paint(c, x, y, z) { if (z > 0.1) dye(c, 0x2a1210, TORN(x, y)); if (z < 0) dye(c, LINING, smooth(0.01, 0.004, abs(abs(x) - gape(y) - 0.026)) * 0.5); } }, print));

  // ---- dorsal fin: tall, swept back, with a nick bitten out of it ----
  fin = grp(m, 0, 1.13, 0.2);
  fin.add(blob('dorsal', () => [curl(blade(-0.08, -0.02, 0.14, 0.1, 0.08, 0.13, 0.24)), curl(blade(0.08, 0.06, 0.13, 0.43, 0.3, 0.022, 0.2)), blade(-0.13, 0.05, 0.055, -0.13, 0.2, 0.016, 0.24), ball(0, 0.15, 0.265, 0.1, 0.03, 0.05, { cut: true, k: 0.012 })],
    { cell: 0.0145, k: 0.06, color: SLATE, paint(c, x, y, z) { dye(c, DEEP, smooth(0, 0.2, y) * 0.6); dye(c, PALE, smooth(0.285, 0.3, y + sin(z * 40) * 0.008)); } }, hide));

  // ---- tail: the spine carries on into a thick stalk and a big crescent ----
  tail = grp(m, 0, 0.78, 0.22);
  tail.add(blob('shark stalk', () => [rod(0, 0, -0.04, 0.135, 0, -0.01, 0.16, 0.085), rod(0, -0.01, 0.16, 0.085, 0, 0.03, 0.34, 0.05)],
    { cell: 0.019, color: SLATE, paint(c, x, y, z) { dye(c, DEEP, smooth(0.02, 0.1, y) * 0.6); dye(c, PALE, edge(y, -0.035 + z * 0.06) * smooth(0.14, 0.26, z)); } }, hide));
  fluke = grp(tail, 0, 0.03, 0.33);
  fluke.add(blob('fluke', () => [blade(0, -0.02, 0.06, 0.02, 0.06, 0.065, 0.6), blade(0.01, 0.03, 0.08, 0.2, 0.12, 0.08, 0.26), blade(0.19, 0.12, 0.08, 0.48, 0.36, 0.022, 0.18), blade(0, 0.03, 0.08, -0.25, 0.19, 0.022, 0.22)],
    { cell: 0.0145, k: 0.05, color: SLATE, paint(c, x, y, z) { dye(c, DEEP, 0.3); dye(c, PALE, max(smooth(0.35, 0.365, y), smooth(-0.165, -0.18, y))); } }, hide));

  // ---- head: a torpedo thrust out in front, pointed snout, mouth slung underneath ----
  const head = at(rig.head, 0, 1.36, -0.12);
  head.add(blob('shark head', () => [rod(0, -0.06, 0.15, 0.195, 0, 0, -0.04, 0.2), rod(0, 0, -0.04, 0.198, 0, 0.012, -0.32, 0.142), rod(0, 0.012, -0.3, 0.142, 0, 0.02, -0.565, 0.056, { k: 0.14 }), ...both(s => rod(s * 0.09, 0.1, -0.36, 0.03, s * 0.145, 0.125, -0.15, 0.045)),
    ball(0, -0.15, -0.2, 0.16, 0.1, 0.27, { cut: true, k: 0.025, c: GUM }), ...both(s => ball(s * 0.06, -0.012, -0.545, 0.013, 0.011, 0.024, { cut: true, k: 0.015, c: 0x22303a }))],
  { cell: 0.0185, color: SLATE, paint(c, x, y, z, nx, ny, nz) {
    dye(c, DEEP, smooth(0.35, 1, ny + max(0, nz) * 0.5) * 0.6);
    if (c.r < 0.25) dye(c, PALE, edge(y, -0.035 + max(0, -0.3 - z) * 0.16 - smooth(0.1, 0.22, z) * 0.3));
  } }, face));
  head.add(at(size(sph(0.14, plastic(0x4e141d, { roughness: 0.6 })), 1, 0.45, 1.5), 0, -0.07, -0.19));
  jaw = grp(head, 0, -0.1, -0.02);
  jaw.add(blob('shark jaw', () => [ball(0, -0.03, -0.15, 0.15, 0.055, 0.215), ball(0, 0.022, -0.16, 0.12, 0.05, 0.18, { cut: true, k: 0.02, c: GUM })], { cell: 0.0155, color: PALE }, hide));
  const teeth = (n, R, zR, big, up) => {
    const g = new THREE.Group();
    for (const row of [0, 1]) for (let i = 0; i < n; i++) {
      const a = ((i + row * 0.5) / (n - 1) - 0.5) * 2.5, gold = !row && up && i === 2, t = new THREE.Mesh(memo('tooth', () => new THREE.ConeGeometry(0.021, 0.042, 10)), gold ? GOLD : WHITE), k = big * (1 - row * 0.25) * (0.85 + 0.3 * abs(sin(i * 2.7)));
      t.scale.set(k, k * 1.15, k * 0.55); g.add(at(turn(t, (up ? 0 : PI) + (up ? -1 : 1) * row * 0.3, -a, 0), sin(a) * (R - row * 0.022), 0, -cos(a) * (zR - row * 0.022)));
    }
    return g;
  };
  jaw.add(at(kit('lower teeth', () => teeth(9, 0.134, 0.198, 0.95, true)), 0, 0.022, -0.15));
  head.add(at(kit('upper teeth', () => teeth(11, 0.14, 0.235, 1.05, false)), 0, -0.083, -0.19));
  bone = grp(head, 0.12, -0.085, -0.3);
  bone.add(turn(kit('fish bone', () => { const g = new THREE.Group(), w = plastic(0xe9e0c8, { roughness: 0.6 }); g.add(turn(taper(0.008, 0.006, 0.2, w), 0, 0, PI / 2)); for (let i = 0; i < 5; i++) g.add(at(turn(taper(0.005, 0.003, 0.075 - i * 0.009, w), 0.0, 0, 0.35), 0.045 + i * 0.03, 0.035 - i * 0.004, 0)); g.add(at(turn(taper(0.01, 0.005, 0.05, w), 0, 0, PI / 2 + 0.6), 0.2, 0, 0), at(turn(taper(0.01, 0.005, 0.05, w), 0, 0, PI / 2 - 0.6), 0.2, 0, 0)); return g; }), 0, 0.5, 0));
  addEyes(rig, { r: 0.07, x: 0.142, y: 0.06, z: -0.235, yaw: 0.6, iris: 0xd9a52e, brow: DEEP, browY: 0.088, browZ: -0.02, browR: 0.018 });
  rig.brows.forEach((b, i) => { const s = i ? 1 : -1; b.rotation.y = -s * 0.95; b.position.x = s * 0.142; });
  // heavy lids, tipped inwards: he has seen it all
  const lid = plastic(0x3c5669, { roughness: 0.65, side: THREE.DoubleSide });
  for (const s of [-1, 1]) { const l = new THREE.Mesh(memo('shark lid', () => new THREE.SphereGeometry(0.077, 24, 10, 0, PI * 2, 0, PI * 0.42)), lid); head.add(at(turn(l, -0.12, -s * 0.6, s * -0.28), s * 0.142, 0.06, -0.235)); }

  // ---- camp collar and lapels ----
  const cloth2 = aloha('C', { vertexColors: false, color: SHIRT });
  m.add(kit('shark collar', () => {
    const g = new THREE.Group();
    g.add(at(size(turn(lathe('shark neckband', [[0.2, 0.03], [0.215, 0.045], [0.24, 0.02], [0.284, -0.09], [0.27, -0.1]], cloth2), -0.5), 1, 1, 0.98), 0, 1.292, 0));
    for (const s of [-1, 1]) g.add(at(turn(sheet('shark lapel' + s, [[-0.02, 0.1], [0.07, 0.09], [0.125, 0.02], [0.07, -0.01], [-0.01, -0.11]].map(([x, y]) => [x * s, y]), 0.013, cloth2, false), -0.12, -s * 0.5, 0), s * 0.135, 1.13, -0.262));
    return g;
  }));

  // ---- shell necklace, resting on the chest ----
  chain = grp(m, 0, 1.2, -0.12);
  chain.add(kit('shark necklace', () => {
    const g = new THREE.Group(), pearl = plastic(0xf0e6d0, { roughness: 0.35, clearcoat: 1 }), shell = plastic(0xd98a5a, { roughness: 0.4 });
    for (let i = -7; i <= 7; i++) { const a = i / 7 * 1.25; g.add(at(turn(size(bead(0.018, i % 3 ? pearl : shell), 1, 1.25, 0.8), 0, -a, 0), sin(a) * 0.19, -0.12 + a * a * 0.09, -0.155 + a * a * 0.05)); }
    return g;
  }));
  return finish(rig, 'shark on legs');
}

// A half-peeled banana. The peel flops about like hair.
function banana() {
  const YOLK = 0xf0c52e, TIP = 0x5c4020, FLESH = 0xf7e9bf;
  const sock = plastic(0xf4f2ea), black = plastic(0x2a2624, { roughness: 0.7 });
  const RIND = 'float q = vTex.x * 420.; return 0.0008 * sin(q + vn(p * 30.) * 3.) * seen(fwidth(q) * 0.5) + 0.0045 * vn(vec3(vTex.x * 44., p.y * 7., 1.));';
  const skin = detail('banana rind', { roughness: 0.5, clearcoat: 0.12, clearcoatRoughness: 0.5 }, RIND, `float yel = smoothstep(0.35, 0.6, col.r); col *= 0.88 + 0.22 * vn(vec3(vTex.x * 60., p.y * 6., 2.));
    float sp = smoothstep(0.80, 0.86, vn(p * vec3(58., 34., 58.))) + smoothstep(0.84, 0.88, vn(p * vec3(24., 15., 24.) + 9.)); col = mix(col, vec3(0.13, 0.05, 0.012), clamp(sp, 0., 1.) * 0.85 * yel);
    vec2 e = (vTex - vec2(0.13, 0.63)) / vec2(0.048, 0.062); float d = length(e), st = atan(e.y, e.x) + 1.57; // the fruit sticker
    if (d < 1. && fwidth(vTex.y) > 0. && yel > 0.) { col = mix(vec3(0.03, 0.12, 0.42), vec3(0.9, 0.85, 0.7), step(0.82, d)); col = mix(col, vec3(0.93, 0.75, 0.16), step(d, 0.42 + 0.17 * cos(st * 5.))); gR = -0.2; }`);
  const rind = detail('banana peel', { roughness: 0.55 }, RIND, 'float yel = smoothstep(0.35, 0.6, col.r); col *= 0.88 + 0.22 * vn(vec3(vTex.x * 40., p.y * 9., 2.)); if (col.b < 0.25) col = mix(col, vec3(0.13, 0.05, 0.012), smoothstep(0.78, 0.86, vn(p * vec3(50., 30., 50.) + vTex.x * 9.)) * 0.85 * yel);');
  const pulp = detail('banana pulp', { roughness: 0.75, sheen: 0.3, sheenColor: 0xfff4d0 }, 'float q = vTex.x * 130.; return 0.0012 * sin(q + vn(p * 20.) * 2.) * seen(fwidth(q) * 0.5) + 0.003 * vn(p * 28.);', 'col *= 0.9 + 0.16 * vn(vec3(vTex.x * 60., p.y * 8., 3.)); col = mix(col, vec3(0.5, 0.33, 0.14), smoothstep(0.7, 0.9, vn(p * 17. + 4.)) * 0.3);');
  const terry = (key, stripe) => detail('terry' + key, { vertexColors: false, color: 0xf2eee4, roughness: 1 }, 'return 0.0035 * vn(p * 190.);', `col = mix(col, vec3(0.62, 0.04, 0.06), smoothstep(0.0165, 0.0145, abs(abs(${stripe}) - 0.017) * 2.)); col *= 0.72 + 0.4 * vn(p * 190.);`);
  const band = terry('head', '(vTex.y - 0.5) * 0.066'), cuff = terry('wrist', 'p.y');
  const bow = y => 0.13 - 0.62 * (y - 0.98) ** 2; // sideways curve
  // sweep a soft five-sided section up that curve
  const sweep = (y0, y1, rad, paint) => {
    const N = 60, M = 60, pos = [], col = [], idx = [], uv = [], c = new THREE.Color();
    for (let i = 0; i <= N; i++) {
      const t = i / N, y = y0 + (y1 - y0) * t, r = max(1e-4, rad(t)), tilt = -1.24 * (y - 0.98);
      for (let j = 0; j <= M; j++) {
        const a = j / M * PI * 2, q = r * (1 + 0.045 * cos(a * 5)), x = sin(a) * q;
        pos.push(bow(y) + x, y - x * tilt, cos(a) * q); uv.push(j / M, t);
        paint(c, t, a, y); col.push(c.r, c.g, c.b);
        if (i < N && j < M) { const n = i * (M + 1) + j; idx.push(n, n + 1, n + M + 1, n + 1, n + M + 2, n + M + 1); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const n = g.attributes.normal; // weld the seam's lighting
    for (let i = 0; i <= N; i++) { const p = i * (M + 1), q = p + M, v = new THREE.Vector3(n.getX(p) + n.getX(q), n.getY(p) + n.getY(q), n.getZ(p) + n.getZ(q)).normalize(); n.setXYZ(p, v.x, v.y, v.z); n.setXYZ(q, v.x, v.y, v.z); }
    return g;
  };
  let flaps;
  const rig = biped({
    hipY: 0.52, hipX: 0.095, thigh: 0.21, shin: 0.2, shoulderY: 1.0, shoulderX: 0.165, lopsided: 0.12, upper: 0.2, fore: 0.18, elbow: 0.45, splay: 0.4,
    thighPart: () => taper(0.056, 0.047, 0.21, black, 0.058), shinPart: () => { const g = new THREE.Group(); g.add(taper(0.047, 0.042, 0.2, black, 0.05), at(taper(0.053, 0.055, 0.07, sock), 0, -0.13, 0)); return g; },
    foot: () => blob('banana shoe', () => [ball(0, -0.02, 0, 0.06, 0.06, 0.065), rod(0, -0.05, 0.02, 0.055, 0, -0.045, -0.12, 0.06), ball(0, -0.15, -0.05, 0.3, 0.052, 0.3, { cut: true, k: 0.015, c: 0x3a2412 })], { cell: 0.015, color: 0x7a4a28 }, WET),
    upperPart: () => taper(0.053, 0.043, 0.2, black, 0.053), forePart: () => { const g = new THREE.Group(); g.add(taper(0.043, 0.036, 0.18, black, 0.044), at(lathe('wristband', [[0.03, -0.034], [0.046, -0.032], [0.05, -0.02], [0.05, 0.02], [0.046, 0.032], [0.03, 0.034]], cuff), 0, -0.125, 0)); return g; },
    hand: s => blob('glove' + s, () => [ball(0, -0.045, 0, 0.045, 0.055, 0.055), rod(0, 0.005, 0, 0.044, 0, 0.012, 0, 0.044, { k: 0.02 }), ...[-1, 0, 1].map(f => rod(0, -0.07, f * 0.03, 0.022, 0, -0.12, f * 0.036, 0.02, { k: 0.015 })), rod(0, -0.03, -0.04, 0.02, -s * 0.02, -0.065, -0.085, 0.018, { k: 0.02 })], { cell: 0.012, k: 0.03, color: 0xf6f3ea }),
    extra({ t, dt, run, air, phase, step }) {
      flaps.forEach((f, i) => {
        const back = i ? 0.15 : 0.4, w = q => sin(t * 2 + i * 2 - q) * 0.04 + sin(t * 13 + i - q) * 0.09 * run;
        f.rotation.x = -(0.95 + step * 0.22 + run * back + air * 0.8 + w(0)); const b = f.children[1]; b.rotation.x = 0.42 - step * 0.16 - run * back * 0.4 - air * 0.45 + w(0.8); b.children[1].rotation.x = 0.4 - step * 0.2 - run * back * 0.5 - air * 0.5 + w(1.6);
      });
      rig.head.rotation.x = -step * 0.05 + run * 0.04;
    },
  });
  const m = rig.model;
  m.add(new THREE.Mesh(memo('banana skin', () => sweep(0.38, 1.3, t => t < 0.09 ? 0.052 * sqrt(max(0, 1 - (1 - t / 0.09) ** 2)) + t * 0.12 : 0.063 + 0.127 * smooth(0.02, 0.5, t) - 0.012 * smooth(0.7, 1, t), (c, t, a, y) => {
    c.set(YOLK); dye(c, 0x8fa030, smooth(0.36, 0.06, t) * 0.75); dye(c, 0xc79a1c, smooth(0.75, 1, cos(a * 5)) * 0.4);
    dye(c, TIP, smooth(0.085, 0.045, t));
  })), skin));
  // the head is the fruit itself, with three flaps of peel folded down round it
  const HY = 1.27, HX = bow(1.45), head = at(rig.head, HX, HY, 0), round = t => 0.158 * sqrt(max(0, 1 - max(0, (t - 0.3) / 0.7) ** 2.6));
  head.add(at(new THREE.Mesh(memo('banana flesh', () => sweep(1.22, 1.66, round, (c, t, a) => { c.set(FLESH); dye(c, 0xe3c987, smooth(0.6, 1, cos(a * 5)) * 0.35 + smooth(0.93, 1, t) * 0.7); })), pulp), -HX, -HY, 0));
  const peel = (key, len, w0, w1) => memo('peel ' + key, () => {
    const g = new THREE.PlaneGeometry(1, 1, 10, 12), p = g.attributes.position, col = [], c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i), t = 0.5 - p.getY(i), w = w0 + (w1 - w0) * t ** 1.5;
      p.setXYZ(i, u * w, -t * len, -0.1 * w * (4 * u * u)); c.set(YOLK); dye(c, 0xc79a1c, smooth(0.38, 0.5, abs(u)) * 0.5 + smooth(0.06, 0, abs(u)) * 0.3); if (w1 < 0.05) dye(c, TIP, smooth(0.86, 0.96, t)); col.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    // cream lining on the inside
    const back = g.clone().toNonIndexed(), a = back.attributes; back.scale(0.98, 1, 1); back.translate(0, 0, -0.012);
    for (let i = 0; i < a.position.count; i += 3) for (const k of ['position', 'normal']) { const s = [a[k].getX(i + 1), a[k].getY(i + 1), a[k].getZ(i + 1)]; a[k].setXYZ(i + 1, a[k].getX(i + 2), a[k].getY(i + 2), a[k].getZ(i + 2)); a[k].setXYZ(i + 2, ...s); }
    for (let i = 0; i < a.normal.count; i++) a.normal.setXYZ(i, -a.normal.getX(i), -a.normal.getY(i), -a.normal.getZ(i));
    c.set(0xf3e2ab); for (let i = 0; i < a.color.count; i++) a.color.setXYZ(i, c.r, c.g, c.b);
    const A = g.toNonIndexed(), out = new THREE.BufferGeometry(); // peel and lining in one
    for (const [k, n] of [['position', 3], ['normal', 3], ['color', 3], ['uv', 2]]) out.setAttribute(k, new THREE.Float32BufferAttribute([...A.attributes[k].array, ...back.attributes[k].array], n));
    return out;
  });
  const flap = (key, len, w0, w1) => new THREE.Mesh(peel(key, len, w0, w1), rind);
  flaps = [0, 1.2, -1.2, 2.25, -2.25].map(a => {
    const spin = grp(head, bow(HY) - HX, 0.0, 0); spin.rotation.y = a;
    const f = grp(spin, 0, 0.035, 0.155); f.add(flap('top', 0.13, 0.225, 0.215));
    const mid = grp(f, 0, -0.127, 0); mid.add(flap('mid', 0.15, 0.215, 0.15));
    const tip = grp(mid, 0, -0.147, 0); tip.add(flap('tip', 0.17, 0.15, 0.026));
    return f;
  });
  head.add(at(new THREE.Mesh(memo('sweatband', () => sweep(1.55, 1.612, t => round((0.33 + t * 0.062) / 0.44) + 0.015 * (1 - (t * 2 - 1) ** 4) - 0.002, () => {})), band), -HX, -HY, 0));
  addEyes(rig, { r: 0.07, x: 0.075, y: 0.18, z: -0.12, yaw: 0.2, iris: 0x4a7a3a, brow: 0x6a4a20 });
  head.add(at(turn(ring(0.05, 0.011, plastic(0x7a3a2a), PI * 0.8), 0.1, 0, PI + 0.31), 0.012, 0.095, -0.16));
  return finish(rig, 'banana');
}

// A tin toy with a key in its back that never runs down.
function robot() {
  // enamel on tin: chipped to bare metal along the edges, scratched, and a little rusty round the chips
  const tin = (key, color, edge = 1) => detail('tin' + key, { vertexColors: false, color, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.3 },
    `float e = (1. - max(abs(vOut.x), max(abs(vOut.y), abs(vOut.z)))) * ${edge.toFixed(2)}; return 0.0035 * vn(p * 9.) - 0.0018 * smoothstep(0.725, 0.745, fbm(p * 23.) + e * 0.62);`,
    `float e = (1. - max(abs(vOut.x), max(abs(vOut.y), abs(vOut.z)))) * ${edge.toFixed(2)}, c = fbm(p * 23.) + e * 0.62, chip = smoothstep(0.725, 0.745, c), sc = smoothstep(0.945, 0.965, vn(vec3(p.x * 9. + p.y * 120., p.y * 9. - p.x * 14., p.z * 9. + p.y * 40.)));
     col *= 0.82 + 0.28 * fbm(p * 7.); col = mix(col, vec3(0.2, 0.075, 0.025), smoothstep(0.69, 0.725, c) * 0.75); col = mix(col, vec3(0.42, 0.43, 0.44), max(chip, sc * 0.55)); gM = 0.7 * chip; gR = 0.25 * (fbm(p * 15.) - 0.5) - 0.05 * chip;`);
  const teal = tin('teal', 0x3f8f8a), cream = tin('cream', 0xe8dfc8), orange = tin('orange', 0xdc6a26, 0.35), rubber = detail('robot rubber', { vertexColors: false, color: 0x33373c, roughness: 0.85 }, 'return 0.001 * vn(p * 160.);', 'col *= 0.75 + 0.5 * fbm(p * 20.);');
  const steel = detail('steel', { vertexColors: false, color: 0xb9bfc6, metalness: 0.8, roughness: 0.34 }, 'return 0.0006 * vn(vec3(p.x * 30., p.y * 400., p.z * 30.));', 'col *= 0.7 + 0.45 * fbm(p * 22.); gR = 0.4 * (fbm(p * 30.) - 0.45);'), cyan = memo('cyan glow', () => glow(0x6af2e6)), amber = memo('amber glow', () => glow(0xff8a3a));
  const hose = (len, r) => lathe(`hose${len},${r}`, Array.from({ length: 41 }, (_, i) => [r + sin(i / 40 * PI * 2 * Math.round(len / 0.05)) * r * 0.16, -len + len * i / 40]), rubber, 20);
  let key, mast, dish, cord, mouth, needle;
  const rig = biped({
    hipY: 0.54, hipX: 0.165, thigh: 0.19, shin: 0.17, shoulderY: 1.14, shoulderX: 0.4, upper: 0.2, fore: 0.18, elbow: 0.35, splay: 0.06, fold: 0.95,
    thighPart: () => { const g = new THREE.Group(); g.add(sph(0.085, rubber), hose(0.19, 0.075)); return g; }, shinPart: () => { const g = new THREE.Group(); g.add(sph(0.097, steel), at(taper(0.075, 0.09, 0.1, teal), 0, -0.075, 0)); return g; },
    foot: () => kit('robot boot', () => { const g = new THREE.Group(); g.add(at(box(0.21, 0.13, 0.32, 0.05, teal), 0, -0.095, -0.05), at(box(0.225, 0.045, 0.335, 0.02, rubber), 0, -0.155, -0.05), at(box(0.17, 0.06, 0.08, 0.025, orange), 0, -0.08, -0.18)); return g; }),
    upperPart: () => { const g = new THREE.Group(); g.add(size(sph(0.115, orange), 0.95, 1, 1), hose(0.2, 0.06)); return g; },
    forePart: () => kit('robot forearm', () => { const g = new THREE.Group(); g.add(sph(0.08, steel), at(taper(0.07, 0.088, 0.13, teal), 0, -0.05, 0), at(turn(ring(0.082, 0.016, cream), PI / 2), 0, -0.17, 0)); return g; }),
    hand: () => kit('robot claw', () => {
      const g = new THREE.Group(); g.add(at(sph(0.05, rubber), 0, -0.07, 0));
      for (const a of [0, 2.1, 4.2]) { const f = new THREE.Group(); f.rotation.y = a; f.add(at(turn(taper(0.022, 0.02, 0.07, steel), 0.65), 0, -0.09, -0.03), at(turn(taper(0.02, 0.014, 0.06, steel), -0.45), 0, -0.148, -0.073)); g.add(f); }
      return g;
    }),
    extra({ t, dt, run, air, phase, step }) {
      key.rotation.z -= dt * (1.2 + run * 9 + air * 6);
      mast.rotation.x = -run * 0.3 - air * 0.4 + step * 0.22 + sin(t * 2.3) * 0.04; mast.rotation.z = sin(t * 9) * 0.16 * run;
      dish.scale.setScalar(0.85 + 0.25 * max(0, sin(t * 5)));
      rig.head.rotation.y = Math.round(clamp(sin(t * 0.8) * 1.6, -1, 1) * 6) / 6 * 0.4 * (1 - run); // looks round in little clicks
      rig.head.rotation.x = step * 0.04;
      mouth.scale.set(1 - air * 0.45 - run * 0.2, 1 + air * 5 + run * (1.6 + 1.2 * sin(t * 17)) + max(0, sin(t * 1.3)) ** 9 * abs(sin(t * 21)) * 3, 1); // beeping to itself
      needle.rotation.z = 0.9 - run * 1.6 - air * 0.5 + sin(t * 23) * 0.09 * (0.3 + run);
      cord.forEach((o, i) => { ease(o, 'x', (i ? 0.17 - run * 0.1 - air * 0.12 : -1.15 - run * 0.3 - air * 0.5) + sin(t * 11 - i * 0.9) * 0.13 * run, 1 - exp(-10 * dt)); ease(o, 'z', sin(t * 1.6 - i * 0.7) * 0.07 + sin(phase - i * 0.8) * 0.2 * run, 1 - exp(-10 * dt)); });
    },
  });
  const m = rig.model;
  m.add(kit('robot body', () => {
    const g = new THREE.Group();
    g.add(at(box(0.64, 0.56, 0.44, 0.11, teal), 0, 0.97, 0), at(box(0.5, 0.17, 0.36, 0.07, rubber), 0, 0.665, 0), at(box(0.42, 0.14, 0.33, 0.06, teal), 0, 0.6, 0));
    g.add(at(box(0.655, 0.05, 0.455, 0.022, cream), 0, 0.81, 0));
    g.add(at(box(0.44, 0.3, 0.05, 0.022, cream), 0, 1.01, -0.215), at(box(0.42, 0.32, 0.05, 0.022, cream), 0, 1.0, 0.215));
    // dial, big button and switches up front
    g.add(at(turn(ring(0.07, 0.014, steel), 0, 0, 0), -0.1, 1.03, -0.243), at(turn(size(sph(0.066, WHITE), 1, 1, 0.15), 0), -0.1, 1.03, -0.24));
    g.add(at(size(sph(0.05, amber), 1, 1, 0.6), 0.1, 1.05, -0.24), at(ring(0.053, 0.013, steel), 0.1, 1.05, -0.242));
    for (const i of [0, 1, 2]) g.add(at(box(0.03, 0.03, 0.03, 0.01, i === 1 ? orange : rubber), 0.05 + i * 0.05, 0.93, -0.24));
    for (const [y, z] of [[1.2, 0.226], [0.745, 0.226]]) for (let i = -3; i <= 3; i++) for (const d of [-1, 1]) g.add(at(size(bead(0.0125, steel), 1, 1, 0.55), i * 0.075, y, d * (z - (y > 1 ? 0.018 : 0.02))));
    for (const s of [-1, 1]) { g.add(at(turn(taper(0.03, 0.034, 0.24, steel), PI, 0, 0), s * 0.255, 1.02, 0.235), at(turn(ring(0.034, 0.01, rubber), PI / 2), s * 0.255, 1.27, 0.235), at(turn(ring(0.036, 0.009, orange), PI / 2), s * 0.255, 1.08, 0.235)); } // twin exhausts
    // vents either side of the key
    for (const s of [-1, 1]) for (const i of [0, 1, 2, 3]) g.add(at(box(0.075, 0.018, 0.02, 0.008, rubber), s * 0.145, 0.92 + i * 0.05, 0.24));
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) g.add(at(size(bead(0.016, steel), 1, 1, 0.6), x * 0.18, 1.0 + y * 0.125, z * 0.24));
    g.add(at(turn(lathe('robot neck', [[0.13, -0.04], [0.13, 0], [0.095, 0.02], [0.105, 0.04], [0.09, 0.06], [0.1, 0.08], [0.09, 0.12]], rubber)), 0, 1.27, 0));
    return g;
  }));
  key = grp(m, 0, 1.0, 0.24);
  key.add(kit('robot key', () => {
    const g = new THREE.Group(), brass = plastic(0xc99a3a, { metalness: 0.7, roughness: 0.35 });
    g.add(at(turn(taper(0.026, 0.026, 0.13, brass), -PI / 2), 0, 0, 0), at(turn(ring(0.035, 0.014, brass)), 0, 0, 0.01));
    for (const s of [-1, 1]) g.add(at(turn(size(ring(0.062, 0.022, brass), 1, 0.85, 1), 0, 0, 0), s * 0.082, 0, 0.16));
    return g;
  }));
  needle = grp(m, -0.1, 1.03, -0.254); needle.add(turn(at(box(0.01, 0.052, 0.008, 0.003, plastic(0xc4281e)), 0, 0.02, 0)));
  // an unplugged power cord for a tail
  cord = []; let link = grp(m, 0.13, 0.7, 0.17); link.add(turn(at(sph(0.036, steel), 0, 0, 0.0)));
  for (let i = 0; i < 5; i++) { link.add(taper(0.0165, 0.0165, 0.1, rubber)); cord.push(link); link = grp(link, 0, -0.1, 0); }
  link.add(kit('robot plug', () => { const g = new THREE.Group(); g.add(at(taper(0.022, 0.04, 0.05, orange), 0, -0.01, 0), at(box(0.085, 0.05, 0.06, 0.016, orange), 0, -0.075, 0)); for (const s of [-1, 1]) g.add(at(box(0.012, 0.055, 0.024, 0.004, steel), s * 0.02, -0.12, 0)); return g; }));
  const head = at(rig.head, 0, 1.55, 0);
  head.add(kit('robot head', () => {
    const g = new THREE.Group();
    g.add(box(0.48, 0.35, 0.4, 0.1, cream), at(box(0.38, 0.23, 0.06, 0.028, rubber), 0, -0.005, -0.19), at(box(0.34, 0.19, 0.04, 0.018, plastic(0x10181c, { roughness: 0.35, clearcoat: 2 })), 0, -0.005, -0.21));
    for (const s of [-1, 1]) g.add(at(turn(lathe('ear', [[0, 0], [0.075, 0], [0.08, 0.02], [0.07, 0.045], [0.04, 0.05], [0.035, 0.08], [0, 0.085]], orange), 0, 0, -s * PI / 2), s * 0.235, 0, 0));
    g.add(at(box(0.3, 0.05, 0.03, 0.012, teal), 0, 0.06, 0.195)); for (const i of [-1, 0, 1]) g.add(at(box(0.05, 0.02, 0.02, 0.008, rubber), i * 0.08, 0.06, 0.212));
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-0.1, 0.1]) g.add(at(size(bead(0.012, steel), 0.6, 1, 1), x * 0.24, y * 0.085, z));
    g.add(at(lathe('mast base', [[0.06, 0], [0.055, 0.03], [0.025, 0.045], [0, 0.045]], steel), 0, 0.17, 0));
    return g;
  }));
  mouth = at(box(0.12, 0.014, 0.012, 0.005, cyan), 0, -0.065, -0.231); head.add(mouth);
  for (const s of [-1, 1]) { const b = at(browBar(0.008, 0.008, 0.07, cyan), s * 0.085, 0.07, -0.231); b.rotation.z = PI / 2; b.userData.y = 0.07; head.add(b); rig.brows.push(b); }
  mast = grp(head, 0, 0.2, 0);
  mast.add(at(taper(0.009, 0.013, 0.19, steel), 0, 0.2, 0)); dish = at(sph(0.05, amber), 0, 0.24, 0); mast.add(dish);
  for (const s of [-1, 1]) { const e = grp(head, s * 0.085, 0.02, -0.228); e.userData.s = 1; const l = size(sph(0.042, cyan), 0.85, 1.05, 0.3); e.add(l); rig.pupils.push(l); rig.eyes.push(e); }
  return finish(rig, 'robot');
}

// Three pigeons (it is five) in one very large trench coat, no further questions.
const PIGEON = 0x7f8896, SLATE_BAR = 0x2c313a;
const pigeonSkin = () => detail('pigeon', { roughness: 0.55, sheen: 0.4, sheenColor: 0xc8d4ea, sheenRoughness: 0.5 },
  'return 0.003 * fbm(p * vec3(85., 40., 85.));',
  `col *= 0.86 + 0.26 * fbm(p * vec3(85., 40., 85.)); float g = clamp((vColor.g - vColor.b) * 9., 0., 1.); // the green neck shifts to purple as you move round it
   float f = dot(normalize(vNormal), normalize(vViewPosition)), q = 0.5 + 0.5 * sin(f * 7. + vOut.x * 2.5 + p.y * 26.); col = mix(col, mix(vec3(0.02, 0.3, 0.15), vec3(0.32, 0.07, 0.34), q) * (0.7 + 0.7 * vn(p * vec3(70., 35., 70.))), g); gR -= 0.2 * g;`);
// one bird from the neck up, watching you with one eye at a time. down: the neck goes up into a sleeve instead.
function pigeon(rig, parent, scale, down = false) {
  const g = grp(parent), d = down ? -1 : 1; g.scale.setScalar(scale);
  g.add(blob('pigeon' + d, () => [ball(0, 0, 0, 0.105, 0.108, 0.12), ball(0, 0.03, -0.045, 0.078, 0.07, 0.07), rod(0, -0.03 * d, 0.02, 0.088, 0, -0.2 * d, 0.045, 0.13),
    rod(0, -0.008, -0.1, 0.03, 0, -0.022, -0.165, 0.016, { k: 0.02, c: 0x35302f }), rod(0, -0.022, -0.165, 0.016, 0, -0.042, -0.2, 0.005, { k: 0.012, c: 0x35302f }), ...both(s => ball(s * 0.013, 0.02, -0.122, 0.019, 0.016, 0.022, { k: 0.008, c: 0xf0ece4 })), ...both(s => ball(s * 0.074, 0.024, -0.05, 0.047, 0.047, 0.047, { k: 0.006, c: 0xe4ddd4 }))],
  { cell: 0.0155, color: PIGEON, paint(c, x, y, z) { const n = y * d; dye(c, 0x5f6876, smooth(0.0, 0.08, y) * 0.6); dye(c, 0x1fa060, smooth(-0.055, -0.09, n) * smooth(-0.23, -0.19, n)); } }, pigeonSkin()));
  for (const s of [-1, 1]) {
    const e = grp(g, s * 0.083, 0.024, -0.055); e.rotation.y = -s * 0.85; e.scale.setScalar(0.04 / EYE); e.userData.s = 0.04 / EYE;
    const p = new THREE.Mesh(pupilGeo(0xf0701a, false), WET); e.add(sph(EYE, plastic(0xf6a24a, { roughness: 0.35, clearcoat: 1 })), p); rig.eyes.push(e); rig.pupils.push(p);
  }
  return g;
}
function pigeons() {
  const COAT = 0xb8935c, SEAM = 0x6f5230, FOOT = 0xd06a6e, LINING = 0x3a2418;
  // heavy gabardine: diagonal weave, big soft creases, darker where it has been rained on
  const WEAVE = `float ax = abs(vOut.x) > 0.7 ? p.z : p.x, q = (ax + p.y) * 560.;`;
  const twill = (key, opts, slack = 1) => detail('gabardine' + key, { roughness: 0.92, sheen: 0.35, sheenColor: 0xffe2b0, ...opts }, `${WEAVE} float an = atan(p.x, p.z);
    return 0.0007 * sin(q) * seen(fwidth(q) * 0.5) + 0.016 * slack * vn(vec3(sin(an) * 3.4, p.y * 2.6 + an * 0.7, cos(an) * 3.4) * 1.5) + 0.007 * slack * vn(vec3(sin(an) * 9., p.y * 5., cos(an) * 9.));`,
    `${WEAVE} col *= 1. + 0.12 * sin(q) * seen(fwidth(q) * 0.5); col *= 0.84 + 0.3 * fbm(p * 11.); col *= mix(1., 0.72, smoothstep(0.62, 0.7, fbm(p * vec3(5., 4., 5.) + 3.)));`, slack);
  const coatP = twill('P', {}), sleeve = twill('S', {}, 0.35), coat = twill('C', { vertexColors: false, color: COAT }, 0.3), two = twill('D', { vertexColors: false, color: COAT, side: THREE.DoubleSide }, 0.3);
  const dark = detail('belt leather', { vertexColors: false, color: 0x54351c, roughness: 0.55 }, 'return 0.0014 * fbm(p * 120.);', 'col *= 0.7 + 0.55 * fbm(p * 24.);'), horn = plastic(0x3a2618, { roughness: 0.35, clearcoat: 1 });
  const pinkLeg = detail('pigeon leg', { roughness: 0.55 }, 'float q = p.y * 200.; return -0.0014 * pow(abs(sin(q)), 8.) * seen(fwidth(q) * 0.4);', 'float q = p.y * 200.; col *= 1. - 0.3 * pow(abs(sin(q)), 8.) * seen(fwidth(q) * 0.4); col *= 0.85 + 0.25 * vn(p * 45.);');
  let hat, rump, birds, loose;
  const wings = [];
  const rig = biped({
    hipY: 0.4, hipX: 0.13, thigh: 0.15, shin: 0.19, back: true, fold: 1.1, shoulderY: 1.33, shoulderX: 0.28, upper: 0.27, fore: 0.24, elbow: 0.25, splay: 0.17,
    thighPart: () => blob('pigeon thigh', () => [rod(0, 0, 0, 0.07, 0, -0.15, 0, 0.032)], { cell: 0.014, color: PIGEON, paint(c, x, y) { dye(c, FOOT, smooth(-0.1, -0.13, y)); } }, pigeonSkin()),
    shinPart: () => blob('pigeon shank', () => [rod(0, 0, 0, 0.032, 0, -0.19, 0, 0.025)], { cell: 0.011, color: FOOT }, pinkLeg),
    foot: () => blob('pigeon foot', () => [ball(0, -0.01, 0, 0.03), ...[-0.6, 0, 0.6].flatMap(a => [rod(0, -0.04, 0, 0.025, sin(a) * 0.13, -0.043, -cos(a) * 0.13, 0.017, { k: 0.018 }), rod(sin(a) * 0.13, -0.04, -cos(a) * 0.13, 0.012, sin(a) * 0.17, -0.052, -cos(a) * 0.17, 0.004, { k: 0.006, c: 0x2e2622 })]), rod(0, -0.04, 0, 0.022, 0, -0.045, 0.08, 0.012, { k: 0.018 })], { cell: 0.009, color: FOOT }, pinkLeg),
    upperPart: s => blob('coat sleeve top', () => [rod(0, 0.01, 0, 0.13, 0, -0.27, 0, 0.115), ball(0.02, -0.16, -0.03, 0.12, 0.09, 0.11), ...[[-0.06, 0.6], [-0.15, -0.5], [-0.22, 0.35]].map(([y, a]) => rod(-0.09, y - a * 0.06, -0.06, 0.035, 0.09, y + a * 0.06, -0.065, 0.03, { k: 0.05 }))], { cell: 0.022, color: COAT }, sleeve),
    forePart: () => kit('coat sleeve', () => {
      const g = new THREE.Group(); g.add(taper(0.115, 0.112, 0.15, coat), at(lathe('coat cuff', [[0.06, -0.075], [0.118, -0.085], [0.136, -0.075], [0.139, -0.05], [0.134, 0.045], [0.125, 0.06], [0.1, 0.055]], coat), 0, -0.2, 0));
      g.add(at(turn(ring(0.129, 0.013, dark), PI / 2), 0, -0.13, 0), at(box(0.035, 0.04, 0.02, 0.006, horn), 0, -0.13, -0.135), at(turn(lathe('coat cuff hole', [[0, 0], [0.105, 0]], plastic(LINING, { side: THREE.DoubleSide })), 0), 0, -0.262, 0)); return g;
    }),
    hand: s => {
      const g = new THREE.Group();
      { wings.push(g); g.add(plumes('pigeon hand', () => [0, 1].flatMap(k => [0, 1, 2, 3, 4].map(i => ({ p: [0.012 * k, 0, (i - 2) * 0.026], n: [1, 0, 0], dir: [0, -1, (i - 2) * 0.24], L: (k ? 0.14 : 0.23) - abs(i - 2) * 0.015, W: 0.028, lift: 0.01, c0: k ? 0xaab2be : PIGEON, c1: k ? PIGEON : SLATE_BAR }))))); }
      return g;
    },
    extra({ t, dt, run, air, phase, step }) {
      const k = 1 - exp(-9 * dt), look = (i, s) => clamp(sin(t * (0.9 + i * 0.23) + i * 2.1) * 3, -1, 1) * s; // each bird snaps its head round on its own beat
      birds.forEach((b, i) => {
        if (!b) return;
        const out = 0.5 + 0.5 * clamp(sin(t * (0.6 + i * 0.17) + i * 1.9) * 4, -1, 1);
        ease(b, 'y', look(i, 0.75), k * 0.9); ease(b, 'z', look(i + 3, 0.22) + sin(phase + i) * 0.12 * run, k); ease(b, 'x', sin(phase * 2 + i * 1.3) * 0.16 * run - air * 0.2, k);
        b.position.z += (b.userData.z - 0.05 * out - step * 0.015 - b.position.z) * k;
      });
      rump.rotation.x = sin(t * 6) * 0.05 + sin(t * 19) * 0.1 * run + air * 0.35; rump.rotation.y = sin(phase) * 0.22 * run;
      hat.rotation.x = 0.1 - step * 0.12 - air * 0.3; hat.position.y = 0.088 + max(0, step) * 0.02 + air * 0.06;
      wings.forEach((w, i) => { w.rotation.x = sin(t * 9 + i * PI) * 0.12 * run + air * 0.3; });
      rig.head.rotation.x = sin(phase * 2 + 0.8) * 0.22 * run; rig.head.rotation.y = look(5, 0.6) * (1 - run);
      loose.forEach((f, i) => { // moulting
        const q = (t * 0.42 + i / 2) % 1, a = i * 2.3 + Math.floor(t * 0.42 + i / 2) * 1.7;
        f.position.set(sin(a) * 0.34 + sin(q * 11) * 0.09, 0.95 - q * 0.93, 0.3 + abs(cos(a)) * 0.08 + q * (0.25 + run * 1.1)); f.rotation.set(1.2 + sin(q * 11) * 0.7, a, q * 5); f.scale.setScalar(min(1, q * 6, (1 - q) * 6));
      });
    },
  });
  const m = rig.model;
  // far too big, and lumpy wherever somebody is standing on somebody else
  m.add(blob('coat', () => [ball(0, 1.27, 0.01, 0.3, 0.18, 0.225), ...both(s => ball(s * 0.255, 1.315, 0, 0.14, 0.12, 0.14)), rod(0, 1.18, 0, 0.245, 0, 0.98, 0, 0.225), rod(0, 0.86, 0, 0.235, 0, 0.52, 0.02, 0.33),
    ball(-0.07, 1.07, -0.15, 0.17, 0.15, 0.13), ball(0.13, 0.68, -0.18, 0.19, 0.17, 0.17), ball(-0.17, 0.7, 0.1, 0.19, 0.17, 0.19), ball(0.06, 1.08, 0.13, 0.19, 0.15, 0.13), ball(0.22, 1.03, 0.02, 0.09, 0.11, 0.12),
    ball(0, 0, 0, 0.95, 0.43, 0.95, { cut: true, k: 0.02, c: LINING }), ball(-0.055, 1.07, -0.3, 0.092, 0.125, 0.12, { cut: true, k: 0.025, c: LINING }), ball(0.09, 0.66, -0.375, 0.09, 0.115, 0.12, { cut: true, k: 0.025, c: LINING })],
  { cell: 0.0235, color: COAT, paint(c, x, y, z) {
    dye(c, SEAM, smooth(0.62, 0.45, y) * 0.4);
    if (z < 0) { dye(c, 0x4a3420, smooth(0.011, 0.004, abs(x - 0.03))); dye(c, SEAM, smooth(0.007, 0.003, abs(abs(x - 0.03) - 0.03)) * 0.5); }
    else dye(c, SEAM, smooth(0.008, 0.003, abs(x)) * 0.7);
  } }, coatP));
  m.add(kit('coat trim', () => {
    const g = new THREE.Group(), brass = plastic(0xc99a3a, { metalness: 0.75, roughness: 0.35 });
    g.add(at(size(turn(ring(0.228, 0.034, dark), PI / 2 + 0.03), 1.03, 1.0, 1.35), 0, 0.905, 0));
    g.add(at(turn(ring(0.042, 0.011, brass), 0, 0, 0), 0.05, 0.905, -0.268), at(box(0.09, 0.008, 0.012, 0.004, brass), 0.055, 0.905, -0.275), at(turn(cloth(0.055, 0.045, 0.24, 0.004, 0.016, dark), 0.05, 0, 0.14), 0.11, 0.91, -0.262));
    for (const x of [-0.19, 0.17]) g.add(at(turn(box(0.022, 0.1, 0.02, 0.006, coat), 0, x < 0 ? -0.7 : 0.7, 0), x, 0.905, 0.178));
    g.add(at(turn(cloth(0.5, 0.44, 0.13, 0.085, 0.024, coat), 0.12), 0, 1.415, 0.215));
    g.add(at(size(turn(lathe('coat collar', [[0.15, 0], [0.19, 0.05], [0.228, 0.105], [0.222, 0.114], [0.18, 0.06], [0.15, 0.02]], two), 0.16), 1.05, 1, 0.98), 0, 1.4, 0.01));
    for (const s of [-1, 1]) {
      const l = sheet('coat lapel' + s, [[0, 0], [0.035, 0], [0.16, 0.13], [0.135, 0.175], [0.17, 0.2], [0.13, 0.26], [0.03, 0.25]].map(([x, y]) => [x * s, y]), 0.018, coat, false); g.add(at(turn(l, 0.24, -s * 0.24, 0), 0.03 + s * 0.012, 1.2, -0.262));
      for (const [y, z] of [[0.99, -0.262], [0.79, -0.31], [0.55, -0.33]]) g.add(at(size(bead(0.025, horn), 1, 1, 0.5), 0.03 + s * 0.085, y, z));
      g.add(at(turn(box(0.16, 0.026, 0.085, 0.01, coat), 0, 0, -s * 0.24), s * 0.25, 1.436, 0), at(bead(0.015, horn), s * 0.19, 1.463, 0), at(turn(box(0.13, 0.04, 0.03, 0.01, coat), 0, -s * 0.75, s * 0.12), s * 0.225, 0.75, -0.215));
    }
    return g;
  }));
  // coat tails, with somebody's tail sticking out between them
  rig.tails = both(s => { const piv = grp(m, s * 0.155, 0.85, 0.235); piv.rotation.z = s * 0.12; piv.add(turn(cloth(0.27, 0.38, 0.44, 0.07, 0.024, coat), -0.32, s * 0.4, 0)); return piv; });
  rump = grp(m, 0, 0.64, 0.335);
  rump.add(blob('pigeon rump', () => [ball(0, 0, 0, 0.115, 0.095, 0.12)], { cell: 0.016, color: PIGEON }, pigeonSkin()), plumes('pigeon rump', () => [0, 1].flatMap(k => [-2, -1, 0, 1, 2].map(i => ({ p: [i * 0.022, 0.035 + k * 0.012, 0.03], n: [i * 0.08, 1, 0.3], dir: [i * 0.24, -0.75, 1], L: k ? 0.18 : 0.31 - abs(i) * 0.012, W: 0.038, lift: 0.004, curl: -0.03, c0: k ? 0x9aa2ae : PIGEON, c1: k ? 0x6b7482 : 0xa4acb8, bar: k ? 0 : SLATE_BAR })))));

  const mid = grp(m, -0.055, 1.065, -0.215), low = grp(m, 0.09, 0.655, -0.285); // three birds: one on top, two inside
  birds = [pigeon(rig, mid, 0.92), pigeon(rig, low, 0.86)];
  birds.forEach(b => { b.userData.z = b.position.z; });
  // the one on top does the talking
  const head = at(rig.head, 0, 1.66, -0.02);
  pigeon(rig, head, 1.22);
  head.add(plumes('pigeon ruff', () => Array.from({ length: 32 }, (_, i) => { const a = i / 16 * PI * 2 + (i > 15 ? 0.2 : 0), k = i > 15 ? 1 : 0; return { p: [sin(a) * (0.125 + k * 0.012), -0.17 - k * 0.035, 0.04 + cos(a) * (0.125 + k * 0.012)], n: [sin(a), 0.35, cos(a)], dir: [sin(a) * 0.4, -1, cos(a) * 0.4], L: 0.1, W: 0.032, lift: 0.012, c0: 0x5d7a72, c1: k ? 0x9aa3b0 : 0x6a4a7a }; })));
  for (const s of [-1, 1]) { const b = at(browBar(0.012, 0.008, 0.07, plastic(0x3c4450)), s * 0.088, 0.09, -0.115); b.rotation.set(0, -s * 0.5, PI / 2); b.userData.y = b.position.y; head.add(b); rig.brows.push(b); }
  // a hat several sizes too small
  hat = grp(head, 0.035, 0.088, 0.02); hat.rotation.z = -0.24; hat.scale.setScalar(0.62);
  hat.add(kit('fedora', () => {
    const g = new THREE.Group(), felt = detail('felt', { vertexColors: false, color: 0x4e3a2c, roughness: 0.97, side: THREE.DoubleSide }, 'return 0.0012 * fbm(p * 170.);', 'col *= 0.78 + 0.42 * fbm(p * 45.);');
    g.add(size(lathe('fedora', [[0.15, -0.01], [0.24, 0.0], [0.265, 0.018], [0.262, 0.03], [0.17, 0.014], [0.15, 0.03], [0.143, 0.1], [0.132, 0.145], [0.105, 0.168], [0.06, 0.155], [0, 0.14]], felt, 40), 1, 1, 1.1), at(size(lathe('hat band', [[0.154, 0], [0.153, 0.05]], plastic(0x8a1f28, { side: THREE.DoubleSide })), 1, 1, 1.1), 0, 0.02, 0));
    return g;
  }));
  const quill = plumes('hat feather', () => [{ p: [0, 0, 0], n: [1, 0, 0], dir: [0, 1, 0.25], L: 0.24, W: 0.03, lift: 0, curl: 0.05, c0: 0xc8ccd4, c1: PIGEON, bar: SLATE_BAR }]); hat.add(at(turn(quill, 0, 0, -0.3), 0.15, 0.03, 0.02));
  loose = [0, 1].map(() => { const f = plumes('loose feather', () => [{ p: [0, 0, 0], n: [0, 0, 1], dir: [0, 1, 0], L: 0.13, W: 0.022, lift: 0, curl: 0.03, c0: 0xd2d7de, c1: PIGEON }]); m.add(f); return f; });
  return finish(rig, 'three pigeons in a trench coat');
}

// A traffic cone that has seen things. Bends in the middle.
function cone() {
  const HAZARD = 0xe8611c, 
    rubber = detail('cone rubber', { vertexColors: false, color: 0x2a2a2e, roughness: 0.92 }, 'return 0.0022 * fbm(p * 90.);', 'col *= 0.7 + 0.6 * fbm(p * 14.); col = mix(col, vec3(0.2, 0.17, 0.13), smoothstep(0.55, 0.8, fbm(p * 8. + 2.)) * 0.5);'),
    // sun-faded plastic with road grime, scrapes, and a tyre mark straight up the back
    shell = detail('cone shell', { roughness: 0.5 }, 'return 0.0022 * vn(p * 14.) + 0.0008 * vn(p * 150.) - 0.002 * smoothstep(0.92, 0.96, vn(vec3(p.x * 8. + p.y * 14., p.y * 90., p.z * 8.)));', `
      float sc = smoothstep(0.92, 0.96, vn(vec3(p.x * 8. + p.y * 14., p.y * 90., p.z * 8.)));
      col *= 0.86 + 0.24 * fbm(p * 8.); col = mix(col, col * vec3(1.15, 1.5, 2.2) + 0.05, smoothstep(0.5, 0.75, fbm(p * 5. + 11.)) * 0.3); col = mix(col, vec3(0.85, 0.5, 0.3), sc * 0.6);
      float u = p.x - 0.03, tread = step(0.36, fract(p.y * 21. + abs(u) * 9.)) * step(0.14, abs(fract(u * 21. + 0.5) - 0.5)); if (p.z > 0.) col = mix(col, vec3(0.035, 0.03, 0.028), tread * smoothstep(0.1, 0.092, abs(u)) * (0.45 + 0.6 * vn(p * 24.)) * 0.85);
      col = mix(col, vec3(0.1, 0.065, 0.045), smoothstep(0.62, 0.85, fbm(p * vec3(11., 4., 11.))) * 0.5); gR = 0.3 * (fbm(p * 9.) - 0.4);`), black = plastic(0x2a2624, { roughness: 0.7 });
  const HEX = 'float a = atan(p.x, p.z) * 70., q = p.y * 190.; vec2 w = vec2(sin(a) , sin(q)); float m = seen(max(fwidth(p.x + p.z) * 60., fwidth(q) * 0.5));';
  const tape = detail('reflective', { vertexColors: false, color: 0xe6eaea, roughness: 0.32, metalness: 0.25 }, `${HEX} return 0.0008 * w.x * w.y * m;`, `${HEX} col *= 1. + 0.09 * w.x * w.y * m; col *= 0.78 + 0.32 * fbm(p * 10.); col = mix(col, vec3(0.2, 0.17, 0.14), smoothstep(0.66, 0.8, fbm(p * vec3(16., 40., 16.))) * 0.55);`);
  const caution = detail('caution', { vertexColors: false, color: 0xf2bf1c, roughness: 0.45, side: THREE.DoubleSide }, 'return 0.003 * vn(p * vec3(30., 14., 30.));', 'float an = abs(p.z) > 0.05 || abs(p.x) > 0.09 ? atan(p.x, p.z) * 0.26 : p.x; float s = fract((an + p.y) * 9.); col = mix(col, vec3(0.02), smoothstep(0.48, 0.5, s) * smoothstep(1., 0.98, s)); col *= 0.85 + 0.25 * vn(p * 22.);');
  const amber = memo('beacon amber', () => new THREE.MeshPhysicalMaterial({ color: 0xff8a10, roughness: 0.25, clearcoat: 1, emissive: 0xff6a00, emissiveIntensity: 0.55 })), flare = memo('beacon flare', () => glow(0xffd98a));
  const R = y => 0.345 - (y - 0.3) * 0.262 + 0.05 * exp(-(y - 0.3) * 16); // radius of the shell at a height
  let mid, base, beam;
  const piece = (key, y0, y1, lip) => {
    const pts = []; for (let i = 0; i <= 40; i++) { const y = y0 + (y1 - y0) * i / 40; pts.push([R(y), y - y0]); }
    if (lip) pts.push([R(y1) + 0.012, y1 - y0 + 0.012], [R(y1), y1 - y0 + 0.026], [R(y1) - 0.022, y1 - y0 + 0.02], [R(y1) - 0.026, y1 - y0 - 0.1], [0, y1 - y0 - 0.1]);
    const m = lathe('cone ' + key, pts, shell, 64), g = m.geometry;
    if (!g.attributes.color) { // road grime and scuffs
      const p = g.attributes.position, col = [], c = new THREE.Color();
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) + y0, z = p.getZ(i); c.set(HAZARD); dye(c, 0x5a3220, smooth(0.55, 0.3, y) * (0.45 + 0.4 * sin(Math.atan2(x, z) * 5 + 1))); if (lip && i % pts.length > 42) c.set(0x3a1c10); col.push(c.r, c.g, c.b); }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    }
    return m;
  };
  const band = (key, y0, y1, at0) => { const e = 0.012; return at(lathe('band ' + key, [[R(y0), 0], [R(y0) + e, 0.004], [R(y1) + e, y1 - y0 - 0.004], [R(y1), y1 - y0]], tape, 44), 0, y0 - at0, 0); };
  const rig = biped({
    hipY: 0.36, hipX: 0.13, thigh: 0.13, shin: 0.13, shoulderY: 0.78, shoulderX: 0.235, upper: 0.18, fore: 0.16, elbow: 0.5, splay: 0.45,
    thighPart: () => taper(0.062, 0.054, 0.13, black), shinPart: () => taper(0.054, 0.05, 0.13, black),
    foot: () => kit('work boot', () => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(sculpt([ball(0, 0, 0.01, 0.065, 0.075, 0.07), rod(0, -0.03, 0.02, 0.052, 0, -0.028, -0.1, 0.06)], { cell: 0.014, color: 0xb07a3a }), PAINT));
      g.add(at(sole(0.16, 0.036, 0.29, rubber), 0, -0.082, -0.045), at(turn(ring(0.062, 0.014, plastic(0x6a4422)), PI / 2), 0, 0.055, 0.01));
      return g;
    }),
    upperPart: () => taper(0.056, 0.046, 0.18, black, 0.056), forePart: () => taper(0.046, 0.038, 0.16, black, 0.047),
    hand: s => blob('glove' + s, () => [ball(0, -0.045, 0, 0.045, 0.055, 0.055), rod(0, 0.005, 0, 0.044, 0, 0.012, 0, 0.044, { k: 0.02 }), ...[-1, 0, 1].map(f => rod(0, -0.07, f * 0.03, 0.022, 0, -0.12, f * 0.036, 0.02, { k: 0.015 })), rod(0, -0.03, -0.04, 0.02, -s * 0.02, -0.065, -0.085, 0.018, { k: 0.02 })], { cell: 0.012, k: 0.03, color: 0xf6f3ea }),
    extra({ t, dt, run, air, phase, step }) {
      mid.rotation.z = cos(phase - 0.5) * 0.09 * run + sin(t * 1.6) * 0.025 * (1 - run); mid.rotation.x = -run * 0.05 + step * 0.05 + air * 0.1;
      rig.head.rotation.x = step * 0.09 + run * 0.09 + air * 0.16 + sin(t * 3 - 0.6) * 0.02;
      beam.rotation.y = t * (5 + run * 5); amber.emissiveIntensity = 0.45 + 0.45 * max(0, sin(t * 5)) ** 2;
      base.rotation.z = cos(phase + 0.6) * 0.06 * run; base.rotation.x = step * 0.035 - air * 0.08;
    },
  });
  const m = rig.model;
  base = grp(m, 0, 0.29, 0);
  base.name = 'sits on it'; base.add(kit('cone base', () => { const g = new THREE.Group(); g.add(box(0.86, 0.075, 0.86, 0.036, rubber), at(box(0.79, 0.05, 0.79, 0.024, plastic(HAZARD, { roughness: 0.55 })), 0, 0.03, 0)); for (const x of [-1, 1]) for (const z of [-1, 1]) g.add(at(box(0.12, 0.05, 0.12, 0.024, rubber), x * 0.3, -0.035, z * 0.3)); return g; }));
  m.add(at(piece('low', 0.31, 0.72), 0, 0.31, 0), band('low', 0.46, 0.6, 0));
  mid = grp(m, 0, 0.7, 0); mid.add(piece('mid', 0.7, 1.06), band('mid', 0.82, 0.95, 0.7));
  const head = grp(mid, 0, 0.34, 0); rig.model.remove(rig.head); rig.head = head;
  head.add(piece('top', 1.04, 1.42, true));
  // a warning beacon, somehow still running
  head.add(at(kit('beacon base', () => { const g = new THREE.Group(); g.add(lathe('beacon foot', [[0.04, -0.03], [0.078, -0.012], [0.084, 0.0], [0.084, 0.016], [0.07, 0.024], [0, 0.024]], rubber)); return g; }), 0, 0.4, 0));
  head.add(at(lathe('beacon dome', [[0.064, 0], [0.066, 0.05], [0.058, 0.082], [0.036, 0.104], [0, 0.112]], amber), 0, 0.422, 0));
  beam = grp(head, 0, 0.424, 0);
  beam.add(new THREE.Mesh(memo('beacon beam', () => new THREE.LatheGeometry([[0.066, 0.008], [0.069, 0.05], [0.061, 0.083], [0.05, 0.095]].map(q => new THREE.Vector2(...q)), 10, 0, 0.95)), flare));
  // caution tape, wound round twice and trailing
  m.add(kit('cone tape', () => { const g = new THREE.Group(); for (const [y, tilt, k] of [[0.655, 0.1, 'a'], [0.7, -0.09, 'b']]) g.add(at(turn(lathe('caution ' + k, [[R(y) + 0.016, -0.028], [R(y) + 0.018, 0], [R(y + 0.03) + 0.016, 0.028]], caution, 48), tilt, 0, tilt * 0.7), 0, y, 0)); g.add(at(size(sph(0.036, caution), 1.3, 1, 0.7), 0.05, 0.68, 0.262)); return g; }));
  rig.tails = both(s => { const lay = grp(m, 0.05 + s * 0.03, 0.675, 0.275), p = grp(lay); lay.rotation.set(-0.42, 0, s * 0.22); p.add(cloth(0.052, 0.056, 0.33 + s * 0.04, 0.003, 0.006, caution)); return p; });
  addEyes(rig, { r: 0.075, x: 0.08, y: 0.07, z: -0.12, yaw: 0.22, iris: 0x3a6a9a, brow: 0x3a1c10, browY: 0.1 });
  mid.add(at(turn(ring(0.055, 0.012, plastic(0x3a1c10), PI * 0.7), -0.2, 0, PI * 0.15), 0, 0.255, -0.178));
  return finish(rig, 'traffic cone');
}

export const SPECIES = { frog, kitten, chicken, shark, banana, robot, pigeons, cone, dogsitter, rustbucket };
export const SPECIES_NAMES = Object.keys(SPECIES);
export const ready = new Set(); // sculpted and shaders compiled, so instant to swap to
export const makeCharacter = name => SPECIES[name]();
// sculpt everyone while the browser is idle, so the first press of S does not hitch
// in a random order, because S picks from whoever is ready
const warm = shuffle(SPECIES_NAMES);
const ghosts = []; // their see-through versions come second: being able to press S matters more
const warmNext = async () => {
  if (!G.compile) return setTimeout(warmNext, 30); // main.js is still setting up
  const busy = G.running && !G.paused && !G.userPaused && !G.player?.dead; // mid-run it only gets the odd couple of milliseconds
  const name = warm[0];
  if (!name) {
    const o = ghosts.shift(); if (!o) return;
    await G.inTurn(G.seeThrough(o), busy ? 1 : 3).catch(() => {}); return setTimeout(warmNext, busy ? 250 : 8);
  }
  const rig = inSlices(() => makeCharacter(name), busy ? 1.5 : 7); if (!rig) return setTimeout(warmNext, busy ? 12 : 1);
  warm.shift(); const parts = [rig.root, rig.pet].filter(Boolean); ghosts.push(...parts);
  Promise.all(parts.map(o => G.compile(o))).catch(() => {}).then(() => ready.add(name)); setTimeout(warmNext, 8);
};
setTimeout(warmNext, 0);
export { sculpt, carve, rod, ball };
export { pigeon, pigeonSkin, fuzzy, FUR, plumes }; // for the close-up hands in games/hands.js
export { at, grp, both, smooth, memo, kit, dye, blob, sph, taper, lathe, box, ring, bead, turn, size, sole, addEyes, biped, finish, detail, field, skinAt }; // for heroes.js
