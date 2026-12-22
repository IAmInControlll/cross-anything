import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { G, rand, clamp, groundAt } from './game.js';
import { plastic, glow, burst, smoke, dust, sfx } from './fx.js';
import { MATTE, GLOSS, PAINT, at, group, ball, tube, slab, hoop, rod, weld } from './kit.js';
import { tint } from './bake.js';
import { throwMesh } from './physics.js';
import { measure } from './run.js';
import { boardParts } from './park.js';

// Things you ride. Each one is built to fit whoever gets on: the rig is measured, the saddle, pedals and grips
// are placed where that body can reach them, and every frame the joints are solved from those contact points.
// In here -z is forwards, and "root" means the space of rig.root, with the ground at y = 0.
const { sin, cos, abs, min, max, sqrt, sign, atan2, acos, exp, PI } = Math;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), UNIT = V(1, 1, 1);
const mix = (a, b, k) => a + (b - a) * k, ease = k => (k = clamp(k, 0, 1), k * k * (3 - 2 * k)), decay = (k, dt) => 1 - exp(-k * dt);
const turnX = (v, a) => { const y = v.y * cos(a) - v.z * sin(a); v.z = v.y * sin(a) + v.z * cos(a); v.y = y; return v; };
// a value on a spring: overshoots a little, then settles
const spring = (s, k, to, dt, stiff = 120, damp = 13) => { const h = min(dt, 0.033); s[k] ??= 0; s[k + 'V'] = (s[k + 'V'] ?? 0) + ((to - s[k]) * stiff - (s[k + 'V'] ?? 0) * damp) * h; s[k] += s[k + 'V'] * h; return s[k]; };

// ======================= measuring a body =======================
const bodies = new Map();
function vertices(o, out, inv, step, skip) {
  if (skip?.has(o)) return;
  if (o.isMesh && !o.userData.fuzz) {
    const p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count, m = inv.clone().multiply(o.matrixWorld), jump = max(1, Math.floor(n / 3 / step)) * 3;
    const [a, b, c] = [V(), V(), V()], read = (v, i) => v.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(m);
    for (let i = 0; i + 2 < n; i += jump) {
      read(a, i); read(b, i + 1); read(c, i + 2); out.push(a.clone());
      if (a.distanceToSquared(b) + a.distanceToSquared(c) > 0.012) for (let u = 0; u <= 6; u++) for (let v = 0; u + v <= 6; v++) out.push(a.clone().multiplyScalar(1 - (u + v) / 6).addScaledVector(b, u / 6).addScaledVector(c, v / 6)); // flat boxes have corners but no middle
    }
  }
  for (const k of o.children) vertices(k, out, inv, step, skip);
}
const low = (list, k) => list.reduce((m, p) => min(m, p[k]), Infinity), high = (list, k) => list.reduce((m, p) => max(m, p[k]), -Infinity);
function bodyOf(r) {
  if (bodies.has(r.name)) return bodies.get(r.name);
  const R = measure(r); if (!R) return null;
  r.root.updateMatrixWorld(true);
  const from = (o, sub, step, skip, turn = 0) => { const out = []; vertices(sub, out, o.matrixWorld.clone().invert(), step, skip); return turn ? out.map(p => turnX(p, turn)) : out; };
  const skip = new Set([r.legL, r.legR, r.armL, r.armR, r.head, ...r.tails, r.necklace].filter(Boolean));
  const body = from(r.model, r.model, 2500, skip), foot = from(r.ankleL, r.ankleL, 1500, null, R.flat), hand = from(r.elbowL, r.elbowL, 1500);
  const hip = V(abs(r.legL.position.x), r.legL.position.y, r.legL.position.z), toe = low(foot, 'z');
  const under = body.filter(p => abs(p.x) < 0.09 && abs(p.z - hip.z) < 0.1);
  const crotch = clamp(under.length ? low(under, 'y') : hip.y - 0.05, hip.y - 0.2, hip.y + 0.06);
  const B = { ...R, L: R.len, hip, body, crotch, toe, ball: toe * 0.55, heel: high(foot, 'z'), sole: low(foot.filter(p => p.z < 0), 'y'), up: -r.elbowL.position.y, palm: -low(hand, 'y') * 0.76, bird: R.back,
    arms: [r.armL.position.clone(), r.armR.position.clone()] };
  B.A = B.up + B.palm; B.sx = max(abs(B.arms[0].x), abs(B.arms[1].x));
  const front = body.filter(p => p.z < hip.z - 0.16 && abs(p.x) < 0.2);
  B.skirt = front.length > 0 && low(front, 'y') < hip.y - 0.06 && hip.y - crotch > 0.06 && high(front.filter(p => p.y < hip.y), 'z') > -9 && low(front.filter(p => p.y < hip.y), 'z') < hip.z - 0.3; // a wide base sticks out over the feet
  bodies.set(r.name, B);
  return B;
}

// ======================= fitting a ride to a body =======================
// Everything is worked out around the pivot (the seat of the pants), then lifted to the right height.
const FOOT = V();
const ankleFrom = (out, x, y, z, pitch, B, ball = B.ball) => { turnX(FOOT.set(0, B.sole, ball), pitch); return out.set(x, y - FOOT.y, z - FOOT.z); };
const ankling = a => -0.13 + 0.2 * sin(a); // heel up as the pedal comes round the back
const hipFrom = (B, lean) => turnX(V(0, B.hip.y - B.crotch, 0), -lean);
function reach(B, hip, by, bz, c) { // longest and shortest the leg gets in one turn of the pedals
  let far = 0, near = 9; const a = V();
  for (let i = 0; i < 24; i++) { const t = i / 24 * PI * 2; ankleFrom(a, 0, by + c * cos(t), bz - c * sin(t), ankling(t), B); const d = Math.hypot(a.y - hip.y, a.z - hip.z); far = max(far, d); near = min(near, d); }
  return [far, near];
}
function pedalsFor(B, lean, slant, crank, stretch = 0.95) {
  const hip = hipFrom(B, lean); let c = crank;
  for (let k = 0; k < 8; k++) {
    let a = 0, b = B.L * 2 + 0.6;
    for (let i = 0; i < 26; i++) { const d = (a + b) / 2; reach(B, hip, hip.y - d * cos(slant), hip.z - d * sin(slant), c)[0] > B.L * stretch ? b = d : a = d; }
    const y = hip.y - a * cos(slant), z = hip.z - a * sin(slant);
    if (reach(B, hip, y, z, c)[1] > max(abs(B.t - B.s) + 0.03, B.L * 0.42) || k === 7) return { c, y, z };
    c *= 0.86;
  }
}
// where the hands go: ahead of the shoulders and a bit down, outside the body, with some bend left in the elbows
function gripsFor(B, pivot, lean, { drop = 0.55, use = 0.86, gap = 0.05 } = {}) {
  const lift = p => turnX(V(p.x, p.y - B.crotch, p.z - B.hip.z), -lean).add(pivot), sh = B.arms.map(lift), body = B.body.map(lift);
  const y0 = sh[0].y - B.A * use * drop, beside = body.filter(p => abs(p.y - y0) < 0.1 && p.z < pivot.z + 0.06);
  const x = clamp((beside.length ? high(beside, 'x') : 0) + gap, B.sx + 0.02, B.sx + B.A * 0.42);
  let a = 0, b = B.A;
  for (let i = 0; i < 24; i++) { const d = (a + b) / 2; max(...sh.map((s, k) => Math.hypot(s.x - (k ? x : -x), d * drop, d * sqrt(1 - drop * drop)))) > B.A * use ? b = d : a = d; }
  const y = sh[0].y - a * drop, z = sh[0].z - a * sqrt(1 - drop * drop);
  const chest = body.filter(p => p.y > y - 0.3 && p.y < y + 0.2 && abs(p.x) < 0.3);
  return { x, y, z, front: chest.length ? low(chest, 'z') : z, sh, body };
}

// ======================= building =======================
const pipe = (pts, r, color, mat = PAINT, n = 28, s = 8) => { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p))), n, r, s); return new THREE.Mesh(mat.vertexColors ? tint(g, color) : g, mat); };
const named = (g, name) => { g.name = name; return g; }, side = f => [-1, 1].map(f);
const steel = () => plastic(0xb9bec4, { metalness: 0.75, roughness: 0.38 }), RUBBER = 0x232427, TAN = 0x7a4a2c;
const cushion = (x, y, z, r, c, mat = MATTE) => new THREE.Mesh(tint(new RoundedBoxGeometry(x, y, z, 4, r), c), mat);
const bar = (a, b, r, s = 8) => rod(a, b, r, 0, steel(), s);
const ringX = (r, t, c, mat, a = 6, b = 30, arc = PI * 2, from = 0) => { const h = hoop(r, t, c, mat, a, b, arc); h.rotation.set(0, PI / 2, from); return h; }; // a hoop that rolls forwards

function wheelMesh(r, k) {
  const g = group(ringX(r - 0.024 * k, 0.026 * k, RUBBER, MATTE, 8, 40), ringX(r - 0.052 * k, 0.012 * k, 0xc9a97a, MATTE, 5, 40), at(ringX(r - 0.066 * k, 0.012 * k, 0, steel(), 5, 40)));
  const hub = bar([-0.05 * k, 0, 0], [0.05 * k, 0, 0], 0.02 * k, 10), n = 18, R = r - 0.07 * k; g.add(hub);
  for (let i = 0; i < n; i++) { const a = i / n * PI * 2, b = a + (i % 4 < 2 ? 0.5 : -0.5), s = i % 2 ? 1 : -1; g.add(rod([s * 0.036 * k, cos(b) * 0.018 * k, sin(b) * 0.018 * k], [0, cos(a) * R, sin(a) * R], 0.0032, 0, steel(), 4)); }
  g.add(at(slab(0.012, 0.075 * k, 0.03 * k, 0xff8a1e, GLOSS, 0.004), 0.012, R * 0.62, 0)); // the orange reflector shows that it's turning
  return weld(g);
}
const pedalMesh = (k, s) => { const g = group(slab(0.1 * k + 0.012, 0.022, 0.085 * k + 0.01, RUBBER, MATTE, 0.006)); for (const z of [-1, 1]) g.add(at(slab(0.05 * k, 0.012, 0.006, 0xf0902a, GLOSS, 0.002), 0, 0, z * (0.0425 * k + 0.007))); g.add(bar([0, 0, 0], [-s * 0.07 * k, 0, 0], 0.009)); return weld(g); };
function crankMesh(px, c, k, ring) {
  const inner = max(0.03, px - 0.06 * k), g = group(bar([-inner, 0, 0], [inner, 0, 0], 0.016 * k));
  for (const s of [-1, 1]) g.add(rod([s * inner, 0, 0], [s * inner, s * c, 0], 0.0125 * k + 0.002, 0, steel(), 8), at(ball(0.017 * k + 0.002, 0, steel()), s * inner, s * c, 0));
  if (ring) { const x = min(0.045 * k, inner - 0.012); g.add(at(ringX(ring, 0.008 * k, 0, steel(), 5, 28), x, 0, 0)); for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; g.add(rod([x, 0, 0], [x, cos(a) * ring, sin(a) * ring], 0.007 * k, 0, steel(), 5)); } }
  return weld(g);
}
const saddleMesh = (k, w = 1) => { // broad at the back, a nose at the front, two chrome springs
  const g = group(), s = new THREE.Shape([[0, -0.15], [0.028, -0.13], [0.034, -0.03], [0.08, 0.05], [0.085, 0.1], [0.05, 0.125], [0, 0.12], [-0.05, 0.125], [-0.085, 0.1], [-0.08, 0.05], [-0.034, -0.03], [-0.028, -0.13]].map(p => new THREE.Vector2(p[0] * w, p[1])));
  const m = new THREE.Mesh(tint(new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelSize: 0.014, bevelThickness: 0.014, bevelSegments: 3 }).rotateX(PI / 2), 0x5c3420), GLOSS);
  m.scale.setScalar(k); m.position.y = -0.014 * k; g.add(m);
  for (const x of [-1, 1]) for (let i = 0; i < 3; i++) g.add(at(hoop(0.017 * k, 0.0045 * k, 0, steel(), 5, 10), x * 0.05 * k, (-0.05 - i * 0.012) * k, 0.07 * k, PI / 2));
  return g;
};

const BUILD = {
  bicycle(B) {
    const lean = B.skirt ? 0.06 : clamp(0.12 + 0.22 * B.L, 0.14, 0.32), k = clamp(0.62 + 0.45 * B.L, 0.7, 1), pad = (B.hip.y - B.crotch) / B.L;
    const slant = B.skirt ? 0.04 : clamp(0.16 + 1.1 * max(0, pad - 0.12), 0.12, 0.75), P = pedalsFor(B, lean, slant, clamp(B.L * 0.2, 0.03, 0.165));
    const wheel = min(0.15 + 0.21 * B.L, 0.34), by = max(P.c + 0.07, wheel * 0.9, 2 * wheel + 0.035 + P.y), px = max(B.hip.x, 0.09) + 0.005;
    const toes = B.ball - B.toe, back = wheel + 0.09 * k, pivot = V(0, by - P.y, 0);
    let G0 = gripsFor(B, pivot, lean);
    const stemZ = min(G0.z - 0.03, G0.front - 0.07), stemY = G0.y - 0.01, axle = min(stemZ - (stemY - wheel) * 0.3, P.z - P.c - toes - wheel - 0.03), rear = P.z + back;
    const shift = clamp(-(axle + rear) / 2, -0.05, 0.42); // wheels either side of where you really are
    const z = v => v + shift, mesh = group(), RED = 0xa92a2c, CREAM = 0xeee3c6;
    const top = V(0, stemY, z(stemZ)), foot = V(0, wheel, z(axle)), axis = top.clone().sub(foot), len = axis.length(), rake = atan2(axis.z, axis.y); axis.normalize();
    const along = d => foot.clone().addScaledVector(axis, d).toArray(), seatY = pivot.y - 0.05 * k, headTop = clamp(seatY - wheel, wheel + 0.12 * k, len - 0.06) / 1, headLow = max(wheel + 0.05 * k, headTop - 0.13 * k), bb = [0, by, z(P.z)], post = [0, seatY, z(0.03 * k)], hub = [0, wheel, z(rear)];
    const f = group(rod(bb, post, 0.019 * k, RED, PAINT, 12), rod(along(headLow), along(headTop), 0.026 * k, RED, PAINT, 12), rod(bb, along(headLow + 0.02 * k), 0.021 * k, RED, PAINT, 12));
    const lug = V(...bb).lerp(V(...post), 0.78).toArray(); f.add(rod(lug, along(headTop - 0.02 * k), 0.018 * k, RED, PAINT, 12), rod(lug, post, 0.0145 * k, 0, steel(), 10), at(tube(0.03 * k, 0.03 * k, 0.075 * k, RED, PAINT, 14), ...bb, 0, 0, PI / 2));
    for (const s of [-1, 1]) f.add(rod([s * 0.028 * k, bb[1], bb[2]], [s * 0.05 * k, hub[1], hub[2]], 0.011 * k, RED, PAINT, 8), rod([s * 0.02 * k, lug[1], lug[2]], [s * 0.05 * k, hub[1], hub[2]], 0.009 * k, RED, PAINT, 8));
    const ring = min(0.075 * k, P.c * 0.75 + 0.012), cx = 0.045 * k; // chain, top and bottom
    f.add(rod([cx, bb[1] + ring, bb[2]], [cx, hub[1] + 0.03 * k, hub[2]], 0.0055 * k, 0x3a3532, MATTE, 5), rod([cx, bb[1] - ring, bb[2]], [cx, hub[1] - 0.03 * k, hub[2]], 0.0055 * k, 0x3a3532, MATTE, 5));
    f.add(at(ringX(wheel + 0.022 * k, 0.02 * k, CREAM, GLOSS, 6, 24, 2.5, 0.75), ...hub), at(saddleMesh(k * (B.skirt ? 0.95 : 1.05)), 0, pivot.y - 0.004, z(0.02 * k)));
    f.add(at(ball(0.024 * k, 0xd2201c, GLOSS), 0, wheel + sin(2.72) * (wheel + 0.04 * k), hub[2] + (wheel + 0.045 * k) * 0.915), at(ball(0.012 * k, 0xd2201c, GLOSS), 0, wheel, hub[2])); // tail light on the mudguard
    mesh.add(weld(f));
    // fork, bars and front wheel all turn together about the head tube
    const head = named(at(group(), ...top.toArray(), rake), 'head'), steer = named(group(), 'steer'), s0 = group(); head.add(steer); mesh.add(head);
    const local = p => V(...p).sub(top).applyAxisAngle(X, -rake).toArray(), crown = -len + wheel + 0.045 * k;
    s0.add(rod([0, crown, 0], [0, 0, 0], 0.0165 * k, 0, steel(), 10));
    for (const s of [-1, 1]) s0.add(rod([s * 0.038 * k, crown + 0.01, 0], [s * 0.045 * k, -len, 0], 0.0125 * k, RED, PAINT, 8));
    s0.add(at(slab(0.1 * k, 0.03 * k, 0.04 * k, RED, PAINT, 0.01), 0, crown + 0.012, 0));
    const g0 = (x, y, zz) => local([x, y, z(zz)]), gx = G0.x, gy = G0.y, gz = G0.z;
    for (const s of [-1, 1]) {
      s0.add(pipe([g0(0, gy + 0.005, stemZ), g0(s * gx * 0.5, gy + 0.03 * k, stemZ - 0.01), g0(s * gx * 0.93, gy + 0.018, mix(stemZ, gz, 0.4)), g0(s * gx, gy, gz), g0(s * (gx + 0.012), gy - 0.012, gz + 0.075)], 0.0125 * k + 0.002, 0, steel()));
      s0.add(pipe([g0(s * gx, gy + 0.004, gz - 0.05), g0(s * gx, gy, gz), g0(s * (gx + 0.012), gy - 0.012, gz + 0.08)], 0.02 * k + 0.003, TAN, MATTE, 8, 10));
      s0.add(pipe([g0(s * gx * 0.92, gy + 0.005, mix(stemZ, gz, 0.6)), g0(s * (gx + 0.005), gy - 0.03 * k, gz - 0.045), g0(s * (gx + 0.012), gy - 0.035 * k, gz + 0.03)], 0.0055 * k, 0, steel(), 8, 5)); // brake lever
    }
    s0.add(at(ball(0.026 * k, 0xc99a3a, PAINT), ...g0(gx * 0.42, gy + 0.055 * k, stemZ)), at(tube(0.04 * k, 0.026 * k, 0.05 * k, 0, steel()), ...g0(0, gy - 0.075 * k, stemZ - 0.055 * k), PI / 2), at(ball(0.036 * k, 0xfff2cf, GLOSS), ...g0(0, gy - 0.075 * k, stemZ - 0.066 * k)));
    s0.add(at(ringX(wheel + 0.022 * k, 0.02 * k, CREAM, GLOSS, 6, 20, 1.6, 0.95 - rake), 0, -len, 0));
    const w = wheelMesh(wheel, k), wf = named(at(group(w), 0, -len, 0), 'wheelF'), wr = named(at(group(w.clone(true)), ...hub), 'wheelR');
    steer.add(weld(s0), wf); mesh.add(wr, named(at(crankMesh(px, P.c, k, ring), ...bb), 'crank'));
    for (const s of [-1, 1]) mesh.add(named(pedalMesh(k, s), s < 0 ? 'pedalL' : 'pedalR'), named(group(), s < 0 ? 'gripL' : 'gripR'));
    const grips = [-1, 1].map(s => V(...local([s * gx, gy, z(gz)])));
    // standing at the lights: tip over a little, and stretch one toe to the ground
    let best = { tip: 0.42, toe: -1.1 }, cost = 99; const hip = hipFrom(B, lean).add(pivot).add(V(0, 0, shift));
    for (let toe = -0.05; toe > -1.25; toe -= 0.06) for (let tip = 0.08; tip < 0.44; tip += 0.02) {
      const x = -B.hip.x * cos(tip) - hip.y * sin(tip), y = -B.hip.x * sin(tip) + hip.y * cos(tip), a = ankleFrom(V(), 0, 0, 0, toe, B, mix(B.ball, B.toe * 0.85, clamp(-toe, 0, 1)));
      const q = tip * 2.4 - toe * 0.5; if (y - a.y < B.L * 0.95 && q < cost) { cost = q; best = { tip, toe, x: x - 0.05 }; }
    }
    return { mesh, B, lean, pivot: pivot.setZ(shift), crank: P.c, bb: V(...bb), px, wheel, grips, gear: 2.7 * sqrt(0.34 / wheel), stop: { ...best, x: best.x ?? -px - 0.2 }, half: 0.55 };
  },

  unicycle(B) {
    const lean = 0.07, k = clamp(0.62 + 0.45 * B.L, 0.7, 1), P = pedalsFor(B, lean, B.skirt ? 0 : 0.05, clamp(B.L * 0.17, 0.03, 0.14)), px = max(B.hip.x, 0.09) + 0.005;
    const room = -P.y - 0.045, tall = room < 0.17, wheel = tall ? 0.17 : clamp(0.15 + 0.23 * B.L, P.c + 0.035, room), by = tall ? wheel * 2 + 0.05 + P.c : wheel; // short legs get a giraffe: pedals up top, chain down to the wheel
    const pivot = V(0, by - P.y, -P.z), mesh = group(), BLUE = 0x2f6f8f, f = group(), top = pivot.y - 0.05 * k, mid = min(wheel * 2 + 0.03, top - 0.01);
    if (tall) for (const x of [-1, 1]) f.add(rod([0.05 * k, by, x * 0.022], [0.05 * k, wheel, x * 0.022], 0.005, 0x3a3532, MATTE, 5));
    for (const s of [-1, 1]) f.add(pipe([[s * 0.052 * k, wheel, 0], [s * 0.054 * k, wheel + (mid - wheel) * 0.8, 0], [0, mid, 0.004]], 0.013 * k, BLUE, PAINT, 12), at(ball(0.022 * k, 0, steel()), s * 0.052 * k, wheel, 0));
    f.add(rod([0, mid - 0.01, 0], [0, top, pivot.z], 0.018 * k, 0, steel(), 12), at(saddleMesh(k), 0, pivot.y - 0.004, pivot.z + 0.01));
    if (top - mid > 0.06) f.add(at(tube(0.026 * k, 0.026 * k, 0.045, BLUE, PAINT, 12), 0, mid + 0.02, 0));
    mesh.add(weld(f), named(at(group(wheelMesh(wheel, k)), 0, wheel, 0), 'wheelR'), named(at(crankMesh(px, P.c, k, tall ? 0.026 : 0), 0, by, 0), 'crank'));
    for (const s of [-1, 1]) mesh.add(named(pedalMesh(k, s), s < 0 ? 'pedalL' : 'pedalR'));
    return { mesh, B, lean, pivot, crank: P.c, bb: V(0, by, 0), px, wheel, gear: tall ? 1.6 : 1, half: 0.5 };
  },

  'shopping cart'(B) {
    const lean = 0.16, k = clamp(0.62 + 0.45 * B.L, 0.72, 1), rail = clamp(B.L * 0.24, 0.05, 0.15), stand = rail - B.sole + B.L * 0.93, pivot = V(0, stand - (B.hip.y - B.crotch), 0);
    const G0 = gripsFor(B, pivot, lean, { drop: 0.5, use: 0.84, gap: 0.03 }), hy = G0.y, W = max(G0.x + 0.05, 0.27), rear = min(G0.z - 0.04, G0.front - 0.05, B.toe * 0.5 - 0.02), long = 0.6 + 0.24 * k, floor = mix(rail, hy, 0.42), top = hy - 0.035 * k;
    const shift = clamp(-(rear - long) * 0.5 - 0.05, 0.2, 0.5), z = v => v + shift, mesh = group(), body = named(group(), 'body'), f = group(), RED = 0xc03028, thin = 0.0052, frame = 0.0115 * k;
    // a wire basket, narrower at the nose and sloping up underneath
    const nose = rear - long, Wn = W * 0.74, corner = (u, v, w) => { const zz = mix(rear, nose, w), half = mix(W, Wn, w) * mix(0.86, 1, v), y0 = mix(floor, floor + 0.05 * k, w), y1 = mix(top, top - 0.05 * k, w); return [u * half, mix(y0, y1, v), z(zz)]; };
    const wire = (a, b, r = thin) => f.add(rod(a, b, r, 0, steel(), 5)), rows = 6, cols = Math.round(long / 0.075);
    for (const u of [-1, 1]) { for (let i = 0; i <= cols; i++) wire(corner(u, 0, i / cols), corner(u, 1, i / cols)); for (let j = 0; j <= rows; j++) wire(corner(u, j / rows, 0), corner(u, j / rows, 1), j % rows ? thin : frame); }
    for (const w of [0, 1]) { const n = Math.round(W * 2 / 0.075); for (let i = 1; i < n; i++) wire(corner(i / n * 2 - 1, 0, w), corner(i / n * 2 - 1, 1, w)); for (let j = 0; j <= rows; j++) wire(corner(-1, j / rows, w), corner(1, j / rows, w), j % rows ? thin : frame); }
    for (let i = 1; i < cols; i++) wire(corner(-1, 0, i / cols), corner(1, 0, i / cols)); for (let i = 1; i < 6; i++) wire(corner(i / 3 - 1, 0, 0), corner(i / 3 - 1, 0, 1));
    // chassis: two rails running back to the step you ride on, castors at the corners
    const back = -B.ball * 0.2 + 0.04, cz = [min(back, 0.08) + 0.02, nose + 0.1], cw = 0.052 * k, wide = max(W * 0.92, B.hip.x + 0.16);
    for (const s of [-1, 1]) {
      f.add(pipe([[s * wide, rail, z(cz[0])], [s * wide * 0.97, rail + 0.005, z(rear - 0.05)], [s * Wn * 0.9, rail + 0.03, z(cz[1])]], frame * 1.25, 0, steel(), 14), pipe([[s * W * 0.93, rail + 0.01, z(rear + 0.02)], [s * W * 0.97, floor, z(rear + 0.012)], [s * W, top, z(rear)]], frame * 1.25, 0, steel(), 10));
      f.add(rod([s * Wn * 0.9, rail + 0.03, z(cz[1])], [s * Wn * 0.86, floor + 0.05 * k, z(nose + 0.04)], frame * 1.2, 0, steel()), pipe([[s * W, top, z(rear)], [s * (G0.x + 0.02), hy - 0.012, z(mix(rear, G0.z, 0.6))], [s * (G0.x + 0.015), hy, z(G0.z)]], frame * 1.2, 0, steel(), 10));
      for (const w of [0, 1]) f.add(at(ball(0.026 * k, RED, GLOSS), ...corner(s, 1, w)));
    }
    f.add(rod([-wide, rail, z(0)], [wide, rail, z(0)], frame * 1.5, 0, steel(), 10), at(slab(wide * 1.9, 0.014, 0.075 * k + 0.02, 0x3a3d42, MATTE, 0.006), 0, rail - 0.007, z(B.ball * 0.15))); // the step
    f.add(rod([-G0.x - 0.03, hy, z(G0.z)], [G0.x + 0.03, hy, z(G0.z)], 0.0185 * k + 0.002, RED, GLOSS, 12), at(slab(G0.x * 0.7, 0.05 * k, 0.012, 0xf3efe4, GLOSS, 0.004), 0, hy + 0.012, z(G0.z) - 0.022 * k));
    body.add(weld(f)); mesh.add(body);
    const seat = named(at(group(), 0, mix(floor, top, 0.42), z(rear - 0.015)), 'seat'), flap = slab(W * 1.3, (top - floor) * 0.5, 0.02, 0xd8402f, GLOSS, 0.008); // child seat, flapping about on its hinge
    seat.add(weld(group(at(flap, 0, (top - floor) * 0.25, -0.02), at(slab(W * 1.3, 0.02, 0.17 * k, 0xd8402f, GLOSS, 0.008), 0, 0, -0.1 * k)))); body.add(seat);
    const melon = ball(0.12 * k, 0x2f6a34, GLOSS, 20, 14), stripes = group(melon); for (let i = 0; i < 7; i++) stripes.add(at(hoop(0.1195 * k, 0.0085 * k, 0x9dbd62, GLOSS, 5, 24, PI), 0, 0, 0, 0, i / 7 * PI * 2, PI / 2 * -1)); // somebody's shopping
    body.add(named(at(group(weld(stripes)), 0, floor + 0.16 * k, z(mix(rear, nose, 0.55))), 'melon'));
    const castor = weld(group(at(ringX(cw * 0.72, cw * 0.28, RUBBER, MATTE, 8, 18), 0, -rail + cw, cw * 0.5), rod([-0.02 * k, -rail + cw, cw * 0.5], [0.02 * k, -rail + cw, cw * 0.5], 0.012 * k, 0, steel()), rod([0.022 * k, -rail + cw, cw * 0.5], [0.01 * k, 0, 0], 0.007 * k, 0, steel()), rod([-0.022 * k, -rail + cw, cw * 0.5], [-0.01 * k, 0, 0], 0.007 * k, 0, steel()), at(tube(0.018 * k, 0.018 * k, 0.02, 0, steel()), 0, 0, 0)));
    [[-1, 0], [1, 0], [-1, 1], [1, 1]].forEach(([s, w], i) => mesh.add(named(at(group(castor.clone(true)), s * (w ? Wn * 0.9 : wide), rail + w * 0.03, z(cz[w])), 'castor' + i)));
    return { mesh, B, lean, pivot: pivot.setZ(shift), rail, stand, wide: W, grips: [V(-G0.x, hy, z(G0.z)), V(G0.x, hy, z(G0.z))], melon: { x0: Wn * 0.75 - 0.12 * k, z0: z(rear - 0.13 * k - 0.12), z1: z(nose + 0.14 * k), y: floor + 0.16 * k }, half: 0.6 };
  },

  'rocket office chair'(B) {
    const lean = -0.17, k = clamp(0.66 + 0.4 * B.L, 0.74, 1), down = B.skirt ? 1.1 : clamp(0.16 + 0.5 * max(0, (B.hip.y - B.crotch) / B.L - 0.25), 0.16, 0.5);
    const seat = max(0.4 * k + 0.06, sin(down) * B.L + 0.12 - (B.hip.y - B.crotch) - B.sole * 0.3), pivot = V(0, seat, 0.02), G0 = gripsFor(B, pivot, lean, { drop: 0.72, use: 0.84, gap: 0.06 });
    const mesh = group(), dark = 0x2c2e33, cloth = 0x4d6670, f = group();
    for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2 + 0.3, r = 0.3 * k; f.add(rod([0, 0.13 * k, 0], [sin(a) * r, 0.085 * k, cos(a) * r], 0.021 * k, dark, GLOSS, 8)); }
    f.add(at(tube(0.036 * k, 0.045 * k, 0.09 * k, dark, GLOSS), 0, 0.14 * k, 0), rod([0, 0.15 * k, 0], [0, seat - 0.05, 0], 0.02 * k, 0, steel(), 12), rod([0, 0.15 * k, 0], [0, mix(0.15 * k, seat, 0.55), 0], 0.03 * k, dark, GLOSS, 12)); mesh.add(weld(f));
    const cast = weld(group(...side(s => at(ringX(0.02 * k, 0.017 * k, RUBBER, MATTE, 6, 14), s * 0.017 * k, -0.045 * k, 0.018 * k)), rod([0, 0, 0], [0, -0.045 * k, 0.018 * k], 0.012 * k, dark, GLOSS)));
    for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2 + 0.3; mesh.add(named(at(group(cast.clone(true)), sin(a) * 0.3 * k, 0.082 * k, cos(a) * 0.3 * k), 'castor' + i)); }
    // cushion, split back (tails, fins and wind-up keys go through the gap), arms and one very large firework
    const body = named(group(), 'body'), u = group(), thighs = B.skirt ? 0.0 : B.t * 0.55, front = B.hip.z - thighs, w = max(B.hip.x + 0.13, 0.22), deep = max(0.3 * k, thighs + 0.2), cz = front + deep / 2 + pivot.z - B.hip.z;
    u.add(at(cushion(w * 2, 0.085 * k, deep, 0.04 * k, cloth), 0, seat - 0.05 * k, cz), at(slab(w * 1.5, 0.03, deep * 0.7, dark, GLOSS, 0.01), 0, seat - 0.1 * k, cz));
    const behind = G0.body.filter(p => abs(p.x) > 0.1 && p.y > seat + 0.18 * k && p.y < seat + 0.62 * k), bz = clamp(behind.length ? high(behind, 'z') : 0.2, pivot.z + 0.12, pivot.z + 0.42) + 0.035, tall = clamp((B.arms[0].y - B.crotch) * 0.92, 0.42, 0.7);
    for (const s of [-1, 1]) {
      u.add(at(cushion(w * 0.8, tall * 0.78, 0.085 * k, 0.041 * k, cloth), s * w * 0.55, seat + tall * 0.64, bz + tall * 0.09, -lean * 0.8));
      u.add(pipe([[s * w * 0.5, seat - 0.09 * k, cz + deep * 0.2], [s * w * 0.55, seat - 0.08 * k, bz + 0.03], [s * w * 0.55, seat + tall * 0.6, bz + 0.05 * k + tall * 0.09]], 0.015 * k, 0, steel(), 16));
      const gx = s * G0.x; u.add(at(cushion(0.075 * k, 0.04 * k, 0.27 * k, 0.019 * k, dark), gx, G0.y - 0.022 * k, G0.z + 0.06 * k), pipe([[s * w * 0.6, seat - 0.09 * k, cz], [gx * 0.98, seat - 0.05 * k, G0.z + 0.08], [gx, G0.y - 0.04 * k, G0.z + 0.08]], 0.014 * k, 0, steel(), 14));
    }
    const rz = bz + 0.02, ry = max(0.15, seat - 0.2 * k), rr = 0.095 * k + 0.012, rock = group(), RED = 0xb52a26, CREAM = 0xeee3c6;
    for (const [q, h, c] of [[0, 0.42, RED], [-0.13, 0.05, CREAM], [0.12, 0.05, CREAM]]) rock.add(at(tube(rr + (h < 0.1 ? 0.004 : 0), rr + (h < 0.1 ? 0.004 : 0), h * k, c, PAINT, 22), 0, 0, q * k, PI / 2));
    const nose = new THREE.Mesh(tint(new THREE.SphereGeometry(rr, 20, 10, 0, PI * 2, 0, PI / 2), CREAM), PAINT); nose.scale.y = 1.7; rock.add(at(nose, 0, 0, -0.21 * k, -PI / 2), at(tube(rr * 0.62, rr * 0.95, 0.1 * k, 0, steel(), 18), 0, 0, 0.25 * k, -PI / 2));
    for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2 + PI / 2 + PI; rock.add(at(slab(0.012, 0.11 * k, 0.13 * k, CREAM, PAINT, 0.004), cos(a) * (rr + 0.045 * k), sin(a) * (rr + 0.045 * k), 0.15 * k, 0, 0, a - PI / 2)); }
    for (const q of [-0.06, 0.06]) rock.add(at(hoop(rr + 0.006, 0.008, 0xb8a27a, MATTE, 6, 20), 0, 0, q * k)); // held on with tape
    u.add(at(rock, 0, ry, rz)); body.add(weld(u)); mesh.add(body);
    const flame = named(at(group(), 0, ry, rz + 0.3 * k), 'flame');
    for (const [r, h, c] of [[0.085, 0.5, 0xff7a1a], [0.055, 0.34, 0xffd25a], [0.03, 0.2, 0xfff6d8]]) flame.add(new THREE.Mesh(new THREE.ConeGeometry(r * k, h * k, 14).translate(0, h * k / 2, 0).rotateX(PI / 2), glowOf(c)));
    body.add(flame);
    return { mesh, B, lean, pivot, down, seat, grips: [V(-G0.x, G0.y, G0.z), V(G0.x, G0.y, G0.z)], nozzle: V(0, ry, rz + 0.34 * k), half: 0.5 };
  },
};
BUILD.skateboard = B => { // stood on sideways: long enough for a comfortable stance, narrow enough for toes to hang over
  const k = clamp(0.62 + 0.45 * B.L, 0.7, 1), d = clamp(B.hip.x + B.L * 0.2, 0.13, 0.32), W = clamp((B.heel - B.toe) * 0.68, 0.2, 0.32), long = max(d * 2 + 0.5 * k, 0.72), P = boardParts(long, W, 1.2 * k, 0xe0503a);
  const mesh = group(), low = group(named(P.deck, 'deck'), named(P.front, 'truckF'), named(P.back, 'truckR')); low.position.y = -P.top; // turns over about the deck
  mesh.add(named(at(group(low), 0, P.top, 0), 'board'));
  const stand = P.top - B.sole + sqrt(max(0.01, (B.L * 0.965) ** 2 - (d - B.hip.x) ** 2));
  return { mesh, B, lean: 0.1, pivot: V(0, stand - (B.hip.y - B.crotch), 0), top: P.top, rail: P.top, d, wide: W, long, mid: (B.toe + B.heel) / 2 - B.ball, half: long / 2 };
};
const glows = new Map(), glowOf = c => { if (!glows.has(c)) glows.set(c, glow(c)); return glows.get(c); };

// One of each ride per species, built the first time and then shared.
const fits = new Map(), PARTS = ['head', 'steer', 'wheelF', 'wheelR', 'crank', 'pedalL', 'pedalR', 'body', 'seat', 'melon', 'flame', 'castor0', 'castor1', 'castor2', 'castor3', 'castor4', 'board', 'deck', 'truckF', 'truckR'];
function fitFor(r, kind) {
  const key = r.name + kind; if (fits.has(key)) return fits.get(key);
  const B = bodyOf(r); if (!B) return null;
  const f = BUILD[kind](B); f.mesh.traverse(o => { if (o.isMesh) o.castShadow = o.material.type !== 'MeshBasicMaterial'; });
  fits.set(key, f); return f;
}

// ======================= getting on and off =======================
export const LIFT = { bicycle: 0.45, unicycle: 0.6, 'shopping cart': 0.7, 'rocket office chair': 0.25, skateboard: 0.12 };
function outfit(p) { // give the current body its own size of the current ride
  const v = p.vehicle, fit = fitFor(p.rig, v.kind);
  v.mesh?.parent?.remove(v.mesh);
  v.fit = fit; v.mesh = fit ? fit.mesh.clone(true) : new THREE.Group();
  v.part = Object.fromEntries(PARTS.map(n => [n, v.mesh.getObjectByName(n)]));
  p.rig.root.add(v.mesh);
}
export function mountRide(p, kind) {
  p.vehicle.s = { on: 0, roll: 0, spin: 0, crank: 0.9, lean: 0, steer: 0, pitch: 0, bob: 0, stand: 0, still: 0, free: 0, push: 0, wob: rand(0, 9), kick: 0, coast: 0, drift: 0, whirl: 0, whirls: 0, thrust: 0, mx: 0, mz: 0, my: 0, side: 1, oops: 0, next: rand(1, 2.5), lastYaw: p.yaw, lastV: 0, puff: 0 };
  outfit(p);
}
export function refitRide(p) { if (p.vehicle?.s) { outfit(p); p.vehicle.s.on = min(p.vehicle.s.on, 0.12); } }

// Rides nobody is on any more: they roll on, topple, clatter and go.
const loose = [];
export function leaveRide(p) {
  const v = p.vehicle, s = v.s; if (!v.fit || p.dead || !v.mesh.parent) { v.mesh.parent?.remove(v.mesh); return; }
  const root = p.rig.root, h = new THREE.Group(), fwd = -(p.vel.x * sin(p.yaw) + p.vel.z * cos(p.yaw));
  h.position.copy(root.position); h.rotation.y = p.yaw; h.scale.copy(root.scale); h.add(v.mesh); G.scene.add(h);
  if (loose.length > 2) G.scene.remove(loose.shift().h);
  loose.push({ h, v, t: 0, roll: s.lean + (s.lean < 0 ? -0.06 : 0.06), rollV: 0, speed: fwd + (v.kind === 'shopping cart' ? 3.2 : v.fit.nozzle ? -1 : 0.6), veer: v.fit.nozzle ? 0.5 : (s.lean < 0 ? -1 : 1) * 1.1, y: 0, tall: v.kind === 'bicycle' || v.kind === 'unicycle' });
  p.hopOff = 0.34; p.hopZ = p.rig.model.position.z; p.squashV = 3.5;
  sfx.thwip();
}
export function crashRide(p) { // hit by traffic: it goes one way, you go the other
  const v = p.vehicle; if (!v?.fit || !v.mesh.parent) return;
  const h = new THREE.Group(); h.scale.copy(p.rig.root.scale); h.rotation.y = p.yaw; h.add(v.mesh);
  const out = new THREE.Group().add(h);
  throwMesh(out, p.pos, { hx: 0.3, hy: 0.4, hz: v.fit.half, vel: V(rand(-7, 7), rand(8, 12), rand(-6, 2)), kind: 'debris', noCollide: true, life: 4 });
  v.mesh = new THREE.Group(); // something to hold until R rewinds it
}
export function rewindRide(p) { if (p.vehicle?.s) { outfit(p); p.vehicle.s.on = 1; } }

export function updateLoose(dt) {
  for (let i = loose.length - 1; i >= 0; i--) {
    const o = loose[i], { h, v } = o; o.t += dt;
    if (!h.parent || o.t > 1.7) { G.scene.remove(h); loose.splice(i, 1); continue; }
    o.speed *= exp(-dt * (o.down ? 6 : 1.1)); if (!o.down) h.rotation.y += o.veer * dt; // off to one side, out from under your feet
    h.position.x -= (sin(h.rotation.y) * o.speed + cos(h.rotation.y) * o.veer * (o.down ? 0 : 1.6)) * dt; h.position.z -= (cos(h.rotation.y) * o.speed - sin(h.rotation.y) * o.veer * (o.down ? 0 : 1.6)) * dt;
    const floor = G.world?.lane(Math.round(-h.position.z / 2))?.water ? -9 : groundAt(h.position.x, h.position.z);
    if (h.position.y > floor) { o.y -= 30 * dt; h.position.y = max(floor, h.position.y + o.y * dt); } else o.y = 0;
    if (o.tall && !o.down) {
      o.rollV += sin(o.roll) * 16 * dt + sin(o.t * 13) * 0.6 * dt; o.roll += o.rollV * dt;
      const flat = v.kind === 'bicycle' ? 1.36 : 1.42;
      if (abs(o.roll) > flat) { o.roll = sign(o.roll) * flat; if (abs(o.rollV) > 1.3) { sfx.land(); dust(h.position, 3, 0xc8c2b4, 1.2, 0.14); o.rollV *= -0.28; } else o.down = true; }
    }
    v.mesh.rotation.set(0, 0, o.roll * (o.tall ? 1 : exp(-o.t * 6))); v.mesh.position.set(0, 0, 0);
    if (v.part.wheelR) { const a = -o.speed * dt / v.fit.wheel; v.part.wheelR.rotation.x += a; if (v.part.wheelF) v.part.wheelF.rotation.x += a; }
    if (v.part.flame) v.part.flame.scale.multiplyScalar(exp(-dt * 7));
    if (o.t > 1.4) h.scale.multiplyScalar(exp(-dt * 14));
  }
}

// ======================= riding =======================
const tmp = V(), tmp2 = V(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), m1 = new THREE.Matrix4(), eul = new THREE.Euler();
const climb = (o, v, top) => { for (let n = o; n && n !== top; n = n.parent) { n.updateMatrix(); v.applyMatrix4(n.matrix); } return v; }; // from inside a part out to root space
const frameOf = (q, d, h, e) => q.setFromRotationMatrix(m1.makeBasis(h, d, e.crossVectors(h, d)));
const d0 = V(), h0 = V(), e0 = V(), d1 = V(), h1 = V();

// Bend a two-bone limb so its end lands on `to` (in the space the limb hangs from). `pole` is the way the joint points, `way` which way it folds.
export function solve(limb, hinge, a, b, way, to, pole, w) {
  const mid = hinge.parent === limb ? null : hinge.parent;
  d1.copy(to).sub(limb.position); const D = clamp(d1.length(), abs(a - b) + 0.004, a + b - 0.0005); d1.normalize();
  const bend = way * acos(clamp((D * D - a * a - b * b) / (2 * a * b), -1, 1));
  d0.set(0, -a - b * cos(bend), -b * sin(bend)); h0.copy(X); if (mid) { d0.applyQuaternion(mid.quaternion); h0.applyQuaternion(mid.quaternion); } d0.normalize();
  h1.crossVectors(pole, d1).multiplyScalar(way); if (h1.lengthSq() < 1e-5) h1.copy(X); h1.addScaledVector(d1, -h1.dot(d1)).normalize();
  frameOf(q1, d0, h0, e0); frameOf(q2, d1, h1, e0); q2.multiply(q1.invert()); // q2: how the limb should turn
  const turn = q2.clone();
  limb.quaternion.slerp(q2, w); hinge.quaternion.slerp(q1.setFromAxisAngle(X, bend), w);
  if (mid) turn.multiply(mid.quaternion);
  return turn.multiply(q1.setFromAxisAngle(X, bend)); // which way the far bone faces
}

const feet = [{ at: V(), pitch: 0, yaw: 0, out: 0.2 }, { at: V(), pitch: 0, yaw: 0, out: 0.2 }], hands = [{ at: V(), out: 0.45 }, { at: V(), out: 0.45 }];
const F = { q: new THREE.Quaternion(), pos: V() }, seatAt = V(), pelvis = V();

const TICK = {
  bicycle(p, v, s, f, c, dt) {
    const { part } = v, B = f.B, go = c.fwd * dt / f.wheel;
    s.roll += go; part.wheelR.rotation.x = part.wheelF.rotation.x = -s.roll;
    s.crank += go / f.gear * s.push * (c.fwd < 0 ? 1 : 1); // no push, no pedalling: it freewheels
    if (s.push < 0.4 && !c.ground) { const level = Math.round((s.crank - PI / 2) / PI) * PI + PI / 2; s.crank += (level - s.crank) * decay(9, dt); } // pedals level in the air
    const beat = sin(s.crank), hard = s.stand * s.push;
    c.lean = clamp(c.turn * (0.02 + c.spd * 0.007), -0.52, 0.52); spring(s, 'lean', c.lean, dt, 90, 13);
    spring(s, 'steer', clamp(c.turn * 0.09, -0.42, 0.42) + (c.spd < 3 ? sin(s.wob + G.time * 2.4) * 0.12 * (1 - s.still) : 0), dt, 140, 13);
    part.steer.rotation.y = clamp(s.steer, -0.5, 0.5) + s.still * 0.22 + sin(s.crank) * 0.035 * hard;
    const sway = (0.022 + 0.1 * hard) * -beat * s.push * c.go; // the bike rocks under you, away from the foot that's pushing
    const tip = s.lean + s.still * f.stop.tip;
    F.q.setFromEuler(eul.set(s.pitch, 0, tip)); F.pos.set(0, max(0, sin(abs(s.pitch))) * 0.42, 0);
    v.mesh.quaternion.copy(F.q).multiply(q1.setFromAxisAngle(Z, sway)); v.mesh.position.copy(F.pos).add(tmp.set(-sway * 0.1, 0, 0));
    part.crank.rotation.x = -s.crank;
    [part.pedalL, part.pedalR].forEach((o, i) => {
      const a = s.crank + (i ? 0 : PI), pitch = ankling(a) - hard * 0.12, t = feet[i];
      o.position.set((i ? 1 : -1) * f.px, f.bb.y + f.crank * cos(a), f.bb.z - f.crank * sin(a)); o.rotation.x = pitch;
      t.at.copy(o.position); t.at.y += 0.011; t.pitch = pitch; t.out = B.bird ? 0.25 : 0.12 + 0.12 * max(0, cos(a)); t.lift = 0; t.space = v.mesh;
      if (!i && s.still > 0.001) { t.ground = s.still; t.gx = f.stop.x; t.gz = f.pivot.z - 0.06; t.gp = f.stop.toe; } else t.ground = 0;
    });
    // up out of the saddle to sprint, elbows out, chin over the bars
    seatAt.set(-beat * 0.03 * hard * -1 - sway * 0.15, 0, 0).add(f.pivot); const top = B.L * 0.985;
    if (s.stand > 0.001) { const hip = hipFrom(B, f.lean); seatAt.y += s.stand * (B.L * 0.1 + 0.012); seatAt.z += s.stand * (f.bb.z - f.pivot.z - hip.z) * 0.55; }
    seatAt.y += abs(cos(s.crank)) * 0.012 * B.L * c.go + s.bob; seatAt.z += s.still * -0.02;
    c.pitch = f.lean + s.stand * 0.12 + min(0.1, c.spd * 0.008) - s.still * 0.06 - s.bob * 0.6; c.roll = -sway * 0.55 - beat * 0.02 * c.go; c.yaw = beat * 0.05 * c.go; c.top = top;
    hands.forEach((h, i) => { climb(part.steer, h.at.copy(f.grips[i]), p.rig.root); h.out = 0.35 + 0.5 * s.stand; });
    c.gaze = 0.85;
  },

  unicycle(p, v, s, f, c, dt) {
    const { part } = v, B = f.B, t = G.time + s.wob;
    // at a standstill it rocks to and fro on the spot, never still
    const rock = s.still * sin(t * 4.1) * 0.55, was = s.rock ?? 0; s.rock = rock;
    s.roll += c.fwd * dt / f.wheel; s.crank = s.roll + rock;
    part.wheelR.rotation.x = -s.crank; s.crank /= f.gear; part.crank.rotation.x = -s.crank;
    // every few seconds it very nearly goes wrong
    s.next -= dt; if (s.next < 0) { s.next = rand(2.2, 4.2); s.oops = 1; s.side = rand(0, 1) < 0.5 ? -1 : 1; if (c.spd > 3) sfx.squeak(); }
    s.oops = max(0, (s.oops ?? 0) - dt / 1.15); const panic = sin(ease(s.oops) * PI), fall = panic * sin(s.oops * 13) * 0.5 + panic * 0.5;
    spring(s, 'lean', clamp(c.turn * (0.03 + c.spd * 0.008), -0.45, 0.45) + (sin(t * 2.7) * 0.075 + sin(t * 4.3 + 1) * 0.05) + s.side * fall * 0.26, dt, 70, 8);
    const nod = sin(t * 3.1 + 2) * 0.05 + sin(t * 5.3) * 0.03 + min(0.07, c.spd * 0.006) - panic * 0.2 * cos(s.oops * 9);
    spring(s, 'steer', clamp(c.turn * 0.05, -0.3, 0.3) + sin(t * 2.2) * 0.13 + s.side * panic * 0.3, dt, 90, 10);
    F.q.setFromEuler(eul.set(s.pitch * 0.5 - nod * 0.55, s.steer, s.lean, 'YXZ')); F.pos.set(-sin(t * 2.7) * 0.03, 0, -(rock - 0) * f.wheel * 1);
    v.mesh.quaternion.copy(F.q); v.mesh.position.copy(F.pos);
    [part.pedalL, part.pedalR].forEach((o, i) => {
      const a = s.crank + (i ? 0 : PI), pitch = ankling(a), k = feet[i];
      o.position.set((i ? 1 : -1) * f.px, f.bb.y + f.crank * cos(a), f.bb.z - f.crank * sin(a)); o.rotation.x = pitch;
      k.at.copy(o.position); k.at.y += 0.011; k.pitch = pitch; k.out = B.bird ? 0.3 : 0.3; k.ground = 0; k.space = v.mesh;
    });
    seatAt.copy(f.pivot); seatAt.y += s.bob;
    // the hips stay with the saddle, the chest swings back the other way to save it
    c.pitch = f.lean + nod * 0.9 + panic * 0.1; c.roll = -s.lean * 1.35; c.yaw = -s.steer * 0.8 + sin(s.crank) * 0.06 * c.go; c.gaze = 0.9;
    hands.forEach((h, i) => {
      const k = i ? 1 : -1, up = -k * s.lean * 2.6 + sin(t * 7.3 + i * 2.1) * 0.2 + sin(t * 11 + i) * 0.1, wind = panic * (G.time * 17 + i * 1.7), r = B.A * 0.93;
      h.free = true; h.at.set(k * cos(clamp(up, -1.1, 1.2)) * r, sin(clamp(up, -1.1, 1.2)) * r + 0.08 * B.A, -0.12 * B.A);
      if (panic > 0.02) h.at.lerp(tmp.set(k * r * 0.62, sin(wind) * r * 0.62, -cos(wind) * r * 0.62), panic * 0.85);
      h.at.add(B.arms[i]); h.out = 0.2;
    });
  },

  'shopping cart'(p, v, s, f, c, dt) {
    const { part } = v, B = f.B, t = G.time, fast = min(1, c.spd / 9), low = s.coast;
    // three kicks, then crouch and let it run. Sprinting means staying tucked.
    const rate = clamp(1.15 + c.spd * 0.09, 1.2, 2.3) * (0.88 / max(B.L, 0.45)) ** 0.3, share = clamp(B.L * 1.05 * rate / max(c.spd, 1), 0.16, 0.5);
    if (s.push > 0.3 && s.coast < 0.5) { const was = s.kick; s.kick += dt * rate; if (c.ground && Math.floor(was) !== Math.floor(s.kick)) { s.bobV = (s.bobV ?? 0) - 0.55 * B.L; s.kicks = (s.kicks ?? 0) + 1; s.lurch = 1; } }
    if (s.push < 0.3) s.kicks = 0;
    if ((s.kicks ?? 0) >= 3 && c.spd > 4) { s.run = (s.run ?? 0) + dt; if (s.run > 1.5) { s.run = 0; s.kicks = 0; } } else s.run = 0;
    const tuck = c.ground && s.still < 0.5 && (c.sprint || s.run > 0 && s.push > 0.3) || !c.ground ? 1 : 0; s.coast += (tuck - s.coast) * decay(tuck ? 8 : 6, dt);
    s.lurch = max(0, (s.lurch ?? 0) - dt * 3.4);
    // the back end steps out, and the whole thing tips up on two wheels
    spring(s, 'drift', clamp(-c.turn * 0.075, -0.6, 0.6) * min(1, c.spd / 4), dt, 60, 7);
    spring(s, 'lean', clamp(-c.turn * (0.012 + c.spd * 0.0055), -0.3, 0.3), dt, 80, 7);
    const buzz = fast * (c.ground ? 1 : 0.1), up = abs(sin(s.lean)) * f.wide * 0.95;
    q1.setFromAxisAngle(Y, s.drift); F.q.setFromEuler(eul.set(s.pitch * 0.7, 0, s.lean)).premultiply(q1);
    F.pos.set(0, up, f.pivot.z).sub(tmp.set(0, 0, f.pivot.z).applyQuaternion(q1)); if (s.pitch > 0) F.pos.y += s.pitch * 0.25;
    F.pos.z -= s.lurch * 0.05 * (1 - low);
    v.mesh.quaternion.copy(F.q); v.mesh.position.copy(F.pos);
    part.body.position.set(sin(t * 91) * 0.0025 * buzz, abs(sin(t * 63)) * 0.007 * buzz, 0); part.body.rotation.set(sin(t * 77) * 0.005 * buzz, 0, sin(t * 59) * 0.007 * buzz);
    for (let i = 0; i < 4; i++) { // one of them always has a mind of its own
      const o = part['castor' + i], bad = i === 3 ? 1 : 0.22; s['c' + i] = (s['c' + i] ?? 0) + (clamp(-c.turn * 0.2, -0.9, 0.9) - (s['c' + i] ?? 0)) * decay(8, dt);
      o.rotation.y = s['c' + i] + sin(t * (bad > 0.5 ? 34 : 23) + i * 2) * bad * 0.75 * min(1, c.spd / 5); o.children[0].position.y = 0;
    }
    spring(s, 'flap', c.ground ? -0.12 + abs(sin(t * 21)) * 0.16 * buzz : 0.7, dt, 160, 9); part.seat.rotation.x = clamp(s.flap, -0.1, 1);
    // the melon rolls about loose in the basket
    const m = f.melon, ax = -c.turn * c.spd * 0.09, az = c.fwd < s.lastF - 0.02 ? -7 : c.fwd > s.lastF + 0.02 ? 6 : -0.6; s.lastF = c.fwd;
    s.mxV = ((s.mxV ?? 0) + (ax + sin(t * 9) * buzz) * dt * 3) * exp(-dt * 1.6); s.mzV = ((s.mzV ?? 0) + az * dt) * exp(-dt * 1.6);
    s.mx += s.mxV * dt; s.mz += s.mzV * dt; if (abs(s.mx) > m.x0) { s.mx = clamp(s.mx, -m.x0, m.x0); s.mxV *= -0.5; }
    const half = (m.z0 - m.z1) / 2; if (abs(s.mz) > half) { s.mz = clamp(s.mz, -half, half); s.mzV *= -0.5; }
    s.myV = (s.myV ?? 0) - (c.jolt < 0 ? c.jolt * 0.25 : 0) - 14 * dt; s.my += s.myV * dt; if (s.my < 0) { s.my = 0; s.myV = s.myV < -0.7 ? -s.myV * 0.45 : 0; }
    part.melon.position.set(s.mx, m.y + s.my, (m.z0 + m.z1) / 2 + s.mz); part.melon.rotation.set(s.mz / 0.12, 0, -s.mx / 0.12);

    // feet: left on the step; right kicks off the ground, or joins it on the step
    const x = max(B.hip.x * 0.92, 0.075), step = B.ball * 0.1;
    feet[0].at.set(-x, f.rail, f.pivot.z + step); feet[0].pitch = -0.08 - low * 0.12; feet[0].ground = 0;
    const kick = feet[1], u = s.kick - Math.floor(s.kick), reach = B.L * 0.56; kick.at.set(x, f.rail, f.pivot.z + step); kick.pitch = -0.08 - low * 0.12;
    kick.ground = (1 - ease(low * 1.25)) * max(s.still, s.push > 0.02 || c.spd > 0.5 ? 1 : 0); kick.gx = x + 0.05; kick.gy = 0;
    if (s.still > 0.5 || s.push < 0.3 && c.spd < 1.5) { kick.gz = f.pivot.z + 0.05; kick.gp = 0; }
    else if (u < share) { const w = u / share; kick.gz = f.pivot.z + mix(-reach * 0.62, reach, w); kick.gp = -0.95 * ease((w - 0.35) / 0.65); } // plant and shove
    else { const w = (u - share) / (1 - share), e = ease(w); kick.gz = f.pivot.z + mix(reach, -reach * 0.62, e) + sin(w * PI) * 0.18 * B.L * (1 - w); kick.gy = sin(w * PI) ** 0.8 * B.L * (0.3 + 0.25 * (1 - w)); kick.gp = mix(-1.15, 0.25, e); }
    for (const o of feet) { o.out = B.bird ? 0.2 : 0.12 + low * 0.45; o.space = v.mesh; }
    tmp.set(kick.gx, 0, kick.gz - f.pivot.z).applyAxisAngle(Y, s.drift); kick.gx = tmp.x; kick.gz = tmp.z + f.pivot.z; kick.loose = true; // the kicking foot swings round with the cart
    const planted = kick.ground * (u < share || s.still > 0.5 ? 1 : 0.4), sink = max(0, f.rail - B.L * 0.05) * planted + planted * (s.still > 0.5 ? 0 : 0.03 * B.L);
    seatAt.copy(f.pivot); seatAt.y += s.bob - sink - low * B.L * (B.skirt || B.L < 0.25 ? 0.2 : 0.36); seatAt.z += low * B.L * 0.2 + (u < share ? -0.05 * B.L : 0.02 * B.L) * kick.ground * s.push;
    c.pitch = f.lean + s.lurch * 0.16 * (1 - low) - low * 0.02 + s.still * 0.02 + (1 - s.still) * 0.06; c.roll = -s.lean * clamp((B.A - 0.2) * 3.6, 0.3, 1.9) + kick.ground * s.push * -0.05; c.yaw = kick.ground * s.push * (u < share ? -0.12 : 0.06); c.gaze = 0.9; c.top = B.L * 0.985;
    hands.forEach((h, i) => { climb(part.body, h.at.copy(f.grips[i]), p.rig.root); h.out = 0.3 + low * 0.3; });
    if (c.ground && c.spd > 4 && u < share && kick.ground > 0.5 && Math.random() < dt * 30) dust(p.pos.clone().add(tmp.set(kick.gx, 0, kick.gz).applyAxisAngle(Y, p.yaw).multiplyScalar(c.size)), 1, 0xc3bba8, 0.8, 0.13 * c.size);
  },

  'rocket office chair'(p, v, s, f, c, dt) {
    const { part } = v, B = f.B, t = G.time;
    s.thrust += ((s.push > 0.3 ? 0.62 + c.go * 0.2 + (c.sprint ? 0.5 : 0) : 0.12) - s.thrust) * decay(s.push > 0.3 ? 9 : 4, dt);
    if (c.took) s.whirls += PI * 2 * (c.turn < 0 ? -1 : 1); // jump, and it spins right round
    spring(s, 'whirl', s.whirls, dt, 42, 11);
    spring(s, 'lean', clamp(c.turn * (0.012 + c.spd * 0.004), -0.3, 0.3), dt, 80, 9);
    spring(s, 'drift', clamp(-c.turn * 0.06, -0.5, 0.5) + sin(t * 0.9 + s.wob) * 0.17 + sin(t * 2.3) * 0.06, dt, 40, 7);
    const shake = s.thrust * (c.sprint ? 1 : 0.6), wheelie = s.thrust * 0.1 + (c.sprint ? 0.07 : 0);
    F.q.setFromEuler(eul.set(wheelie + s.pitch * 0.7, 0, s.lean)); F.pos.set(sin(t * 83) * 0.003 * shake, wheelie * 0.3 * 0.9 + abs(sin(t * 71)) * 0.004 * shake, wheelie * 0.1);
    v.mesh.quaternion.copy(F.q); v.mesh.position.copy(F.pos); part.body.rotation.set(0, s.drift + s.whirl, sin(t * 67) * 0.004 * shake);
    for (let i = 0; i < 5; i++) part['castor' + i].rotation.y = sin(t * 19 + i * 1.9) * 0.6 * min(1, c.spd / 6) + clamp(-c.turn * 0.15, -0.8, 0.8);
    const flick = 0.85 + 0.2 * sin(t * 53) + 0.12 * sin(t * 97); part.flame.scale.set(0.75 + s.thrust * 0.4, 0.75 + s.thrust * 0.4, max(0.01, s.thrust * 1.35 * flick));
    if ((s.puff -= dt * (0.25 + s.thrust)) < 0) {
      s.puff = 0.075; climb(part.body, tmp2.copy(f.nozzle), p.rig.root).multiplyScalar(c.size).applyAxisAngle(Y, p.yaw).add(p.pos);
      smoke(tmp2, 1, 0x8b8a8e, 0.13 * c.size); if (s.thrust > 0.4) burst(tmp2, { count: 1, color: [0xffb040, 0xff7a1a], glowy: true, speed: 0.9, up: 0.3, gravity: -2, size: 0.045 * c.size, life: 0.35 });
    }
    // legs straight out in front, toes up, bouncing as it goes
    feet.forEach((o, i) => {
      const k = i ? 1 : -1, a = f.down + (sin(t * 7.5 + i * 2.6) * 0.07 + sin(t * 13 + i) * 0.03) * (0.35 + c.go) - s.bob * 1.4 - (c.ground ? 0 : 0.14) + s.still * (B.skirt ? 0 : 0.32), hip = tmp.set(k * B.hip.x, B.hip.y - B.crotch, 0);
      turnX(hip, -f.lean).add(f.pivot); const r = B.L * (0.93 - s.still * 0.12);
      o.ankle = true; o.at.set(hip.x + k * 0.05 * r, hip.y - sin(a) * r, hip.z - cos(a) * r); o.pitch = B.skirt ? 0.1 : 0.75 + sin(t * 6 + i * 2) * 0.12 - s.still * 0.5; o.out = 0.15; o.ground = 0; o.space = part.body;
    });
    seatAt.copy(f.pivot); seatAt.y += min(0.02, s.bob * 0.6); c.space = part.body;
    c.pitch = f.lean - s.thrust * 0.07 + s.still * 0.08; c.roll = -s.lean * 0.6; c.yaw = 0; c.gaze = 0.8;
    hands.forEach((h, i) => { climb(part.body, h.at.copy(f.grips[i]), p.rig.root); h.out = 0.4; });
  },
};

TICK.skateboard = (p, v, s, f, c, dt) => {
  const { part } = v, B = f.B, t = G.time + s.wob, air = !c.ground, grind = !!p.grind, slope = c.ground && !grind && c.spd > 0.5 ? atan2(p.rise, c.spd * p.scale) : 0;
  // two or three shoves, then feet up and glide. No pushing uphill, in the air, or flat out.
  const rate = clamp(1.05 + c.spd * 0.07, 1.1, 1.8) * (0.88 / max(B.L, 0.45)) ** 0.3, share = clamp(B.L * 1.05 * rate / max(c.spd, 1), 0.16, 0.46);
  const calm = c.ground && !grind && abs(slope) < 0.14 && !c.sprint && s.push > 0.3 && !(p.wobT > 0) && abs(c.turn) < 2.5, was = s.kick;
  if (calm) s.kick = (s.kick + dt * rate) % 6.5; else if (s.still > 0.5) s.kick = 0; else s.kick = max(s.kick, 2.2);
  s.foot = (s.foot ?? 0) + ((calm && s.kick < 2.2 ? 1 : 0) - (s.foot ?? 0)) * decay(calm ? 9 : 16, dt); const foot = ease(s.foot), u = s.kick % 1;
  if (calm && s.kick < 2.2 && Math.floor(was) !== Math.floor(s.kick)) { s.bobV = (s.bobV ?? 0) - 0.5 * B.L; sfx.step(0.4); }
  // knees: bent to glide, right down for ramps, speed and landings, tucked in the air
  s.low = (s.low ?? 0) + ((air ? 0.75 : grind ? 0.55 : c.sprint ? 0.8 : 0.24 + min(0.45, abs(slope) * 0.9) + min(0.25, abs(c.turn) * 0.07)) * (1 - s.still * 0.8) - (s.low ?? 0)) * decay(air ? 7 : 9, dt);
  const panic = p.wobT > 0 ? min(1, p.wobT / 0.5) : 0, low = s.low * (1 - foot);
  spring(s, 'lean', clamp(c.turn * (0.035 + c.spd * 0.009), -0.5, 0.5) + panic * sin(t * 14) * 0.24 + (grind ? sin(t * 9) * 0.07 : 0), dt, 90, 11);
  // tricks: the whole of you turns, the board rolls over under your feet, or both
  if (p.trick && s.trickN !== p.trickN) { s.trickN = p.trickN; s.side = c.turn < 0 ? -1 : 1; s.whirls += PI * 2 * p.trick.turns * s.side; s.flips = (s.flips ?? 0) + PI * 2 * p.trick.flips; }
  spring(s, 'whirl', s.whirls, dt, air ? 38 : 150, air ? 10.5 : 22); s.flips ??= 0; spring(s, 'flip', s.flips, dt, air ? 60 : 240, air ? 14 : 28); spring(s, 'slide', grind ? 1.4 : 0, dt, 90, 14);
  const over = min(1, abs(s.flips - s.flip) * 1.6), yaw = s.slide + s.whirl, tuck = air ? 0.1 * B.L : 0; s.lift = (s.lift ?? 0) + (tuck - (s.lift ?? 0)) * decay(9, dt);
  F.q.setFromEuler(eul.set(s.pitch * 1.1, yaw, s.lean, 'YXZ')); F.pos.set(0, s.lift + max(0, s.pitch) * f.long * 0.3, 0);
  v.mesh.quaternion.setFromEuler(eul.set(s.pitch * 1.1 + sin(t * 14) * panic * 0.08, yaw, s.lean * 0.2, 'YXZ')); v.mesh.position.copy(F.pos);
  part.board.rotation.z = s.flip * -s.side; part.board.position.y = f.top - over * 0.1 * B.L; part.deck.rotation.z = s.lean * 0.3; part.truckF.rotation.y = s.lean * 0.55; part.truckR.rotation.y = -s.lean * 0.55;
  // feet across the board; to push, the front one points forward and the back one goes down to the floor
  const across = [mix(-1.25, -0.2, foot), -1.42];
  feet.forEach((o, i) => { const z = i ? f.d : mix(-f.d, -f.d * 0.45, foot), a = across[i]; o.turn = a; o.space = v.mesh; o.pitch = 0; o.out = B.bird ? 0.3 : 0.32 + low * 0.35; o.at.set(-sin(a) * f.mid, f.top + over * 0.17 * B.L, z - cos(a) * f.mid); });
  const kick = feet[1], reach = B.L * 0.52; kick.ground = foot; kick.gx = f.wide / 2 + 0.07 + B.hip.x * 0.35; kick.loose = foot > 0;
  if (u < share) { const w = u / share; kick.gz = mix(-reach * 0.55, reach, w); kick.gp = -0.9 * ease((w - 0.35) / 0.65); }
  else { const w = (u - share) / (1 - share), e = ease(w); kick.gz = mix(reach, -reach * 0.55, e); kick.gy = sin(w * PI) ** 0.8 * B.L * 0.28; kick.gp = mix(-1.1, 0.2, e); }
  const planted = foot * (u < share ? 1 : 0.5), short = B.skirt || B.L < 0.25;
  seatAt.copy(f.pivot); seatAt.y += s.bob - f.top * 0.8 * planted - low * B.L * (short ? 0.18 : 0.44); seatAt.x -= low * B.L * 0.16; seatAt.z -= foot * B.L * 0.1;
  c.yaw = mix(-1.32, -0.22, foot) + sin(t * 1.7) * 0.03; c.pitch = f.lean + low * 0.62 + foot * 0.16 + panic * sin(t * 11) * 0.2 - s.still * 0.06; c.roll = (slope * 0.35 - s.pitch * 0.3) * (1 - foot) + panic * cos(t * 9) * 0.12;
  c.look = -c.yaw * 0.86; c.gaze = 0.75; c.top = B.L * 0.988;
  hands.forEach((h, i) => { // low and loose, out wide when it matters
    const k = i ? 1 : -1, r = B.A * 0.92, act = clamp((air ? 0.95 : 0) + (grind ? 0.8 : 0) + abs(s.lean) * 1.1 + low * 0.35, 0, 1), swing = foot * sin(s.kick * PI * 2 + (i ? 0 : PI));
    const up = mix(-1.02, 0.12, act) + (air ? (i ? -0.25 : 0.55) : 0) - k * s.lean * 0.8 + sin(t * 2.1 + i * 2) * 0.05, wind = panic * (t * 18 + i * 1.7);
    h.free = true; h.at.set(k * cos(up) * r, sin(up) * r, -(0.16 + low * 0.2 + swing * 0.5) * B.A); if (panic > 0.02) h.at.lerp(tmp.set(k * r * 0.62, 0.2 * B.A + sin(wind) * r * 0.6, -cos(wind) * r * 0.55), panic * 0.85); h.at.add(B.arms[i]); h.out = 0.3;
  });
  if (c.ground && !grind && c.spd > 1.5 && (s.puff -= dt) < 0) { s.puff = 0.11; sfx.roll(min(1, c.spd / 11)); }
  if (c.ground && abs(c.turn) > 2.2 && c.spd > 6 && Math.random() < dt * 24) dust(p.pos, 1, 0xd8d2c4, 0.7, 0.12 * c.size);
};

const ctx = {}, POLE = V(), modelInv = new THREE.Matrix4(), turnM = new THREE.Quaternion(), facingQ = new THREE.Quaternion();
// Called at the end of player.animate(), on top of whatever pose the body was already in.
export function rideAnimate(p, dt, sprinting) {
  const r = p.rig, v = p.vehicle, m = r.model;
  if (p.hopOff > 0 && !v) { p.hopOff -= dt; const k = clamp(p.hopOff / 0.34, 0, 1); m.position.y += sin(k * PI) * 0.2; m.position.z = p.hopZ * ease(k); } // a little hop to get down
  if (r.looked) { if (abs(r.head.rotation.y - r.looked) < 1e-6) r.head.rotation.y = r.lookBase; r.looked = 0; }
  const s = v?.s, f = v?.fit; if (!s || !f) return;
  dt = min(dt, 0.05);
  const B = f.B, c = ctx, spd = Math.hypot(p.vel.x, p.vel.z) / p.scale, along = -(p.vel.x * sin(p.yaw) + p.vel.z * cos(p.yaw)) / p.scale;
  c.spd = spd; c.fwd = abs(along) < spd * 0.35 ? spd : along; c.go = min(1, spd / 4); c.size = r.root.scale.x; c.sprint = sprinting; c.space = null; c.look = c.gaze = 0; c.top = B.L * 0.99;
  let d = p.yaw - s.lastYaw; d = atan2(sin(d), cos(d)); s.lastYaw = p.yaw;
  s.turn = mix(s.turn ?? 0, dt > 0 ? clamp(d / dt, -9, 9) : 0, decay(16, dt)); c.turn = s.turn;
  const ground = p.onGround || p.riding; c.ground = ground && !p.flying; c.took = s.was && !c.ground && p.vy > 1; s.was = c.ground;
  c.jolt = c.ground ? min(0, s.lastV) : 0; if (c.ground && s.lastV < -3 && s.lastV !== 0) s.bobV = (s.bobV ?? 0) + s.lastV * 0.11 * clamp(B.L, 0.3, 0.9); // land: sink into it
  if (c.took) s.bobV = (s.bobV ?? 0) - 0.9 * B.L; s.lastV = c.ground ? 0 : p.vy;
  s.push += ((p.pushing && !p.riding || p.flying ? 1 : 0) - s.push) * decay(12, dt);
  s.still += ((spd < 0.5 && c.ground && !p.pushing ? 1 : 0) - s.still) * decay(spd < 0.5 ? 6 : 12, dt);
  s.stand += (((sprinting && c.ground) || !c.ground ? 1 : 0) - s.stand) * decay(8, dt);
  spring(s, 'bob', c.ground ? 0 : 0.03 * B.L, dt, 170, 15); s.bob = clamp(s.bob, -0.22 * B.L, 0.08 * B.L);
  spring(s, 'pitch', c.ground || p.flying ? 0 : clamp(p.vy * 0.036, -0.26, 0.3), dt, 110, 13);
  for (const h of hands) h.free = false; for (const o of feet) { o.ankle = false; o.ground = 0; o.gy = 0; o.loose = false; o.turn = 0; }
  F.pos.set(0, 0, 0); F.q.identity();
  TICK[v.kind](p, v, s, f, c, dt);

  // ---- climbing on: the ride rolls in underneath while you hop up, then you drop onto it ----
  s.on = min(1, s.on + dt / 0.46);
  const arrive = ease(s.on / 0.6), w = ease((s.on - 0.12) / 0.62), pop = 1 + sin(clamp(s.on / 0.75, 0, 1) * PI) * 0.09;
  if (s.on < 1) { v.mesh.position.z += (1 - arrive) * 1.5; v.mesh.scale.setScalar(max(0.02, arrive * pop)); if (s.on > 0.7 && !s.sat) { s.sat = true; s.bobV = (s.bobV ?? 0) - 1.3 * B.L; } }
  else { v.mesh.scale.setScalar(1); s.sat = false; }
  // K: jump up on the saddle to kick, then sit back down
  const busy = p.spinT > 0 || p.has('tornado') || p.dive; s.free += ((busy ? 1 : 0) - s.free) * decay(busy ? 40 : 11, dt);
  const hold = w * (1 - s.free);

  // ---- the body goes on the seat, leaning ----
  const scaleY = m.scale.y = mix(1, m.scale.y, 0.45); m.scale.x = m.scale.z = mix(1, m.scale.x, 0.45);
  const place = lean => {
    turnM.copy(F.q); if (c.space) { c.space.updateMatrix(); turnM.multiply(c.space.quaternion); }
    turnM.multiply(q1.setFromEuler(eul.set(-lean, c.yaw, c.roll, 'YZX')));
    pelvis.copy(seatAt); if (c.space) pelvis.applyMatrix4(c.space.matrix); pelvis.applyQuaternion(F.q).add(F.pos);
    return tmp.set(0, B.crotch * m.scale.y, B.hip.z * m.scale.z).applyQuaternion(turnM).negate().add(pelvis);
  };
  let lean = c.pitch, pos = place(lean);
  if (!hands[0].free) for (let k = 0; k < 4; k++) { // lean until the hands reach
    let over = 0; B.arms.forEach((a, i) => { const L = tmp2.copy(a).multiply(m.scale).applyQuaternion(turnM).add(pos).distanceTo(hands[i].at), e = L > B.A * 0.975 ? L - B.A * 0.975 : L < B.A * 0.5 ? L - B.A * 0.5 : 0; if (abs(e) > abs(over)) over = e; });
    if (abs(over) < 0.001) break; lean = clamp(lean + clamp(over / max(0.25, B.arms[0].y - B.crotch) * 1.3, -0.3, 0.3), c.pitch - 0.35, c.pitch + 0.35); pos = place(lean); // only so far: the rest is a shuffle, below
  }
  // where the feet belong
  v.mesh.updateMatrix();
  feet.forEach((o, i) => {
    if (o.space) climb(o.space, o.at, r.root);
    o.q ??= new THREE.Quaternion(); o.q.copy(F.q); if (c.space) o.q.multiply(c.space.quaternion); else o.q.copy(v.mesh.quaternion);
    if (o.turn) o.q.multiply(q1.setFromAxisAngle(Y, o.turn));
    o.q.multiply(q1.setFromAxisAngle(X, o.pitch));
    if (!o.ankle) o.at.sub(tmp2.set(0, B.sole, B.ball).applyQuaternion(o.q));
    if (o.ground > 0) { // planted on the road instead
      const g = ease(o.ground); ankleFrom(tmp2, o.gx, o.gy, o.gz, o.gp, B, mix(B.ball, B.toe * 0.85, clamp(-o.gp, 0, 1))); o.at.lerp(tmp2, g); o.at.y += sin(g * PI) * 0.05; o.q.slerp(q1.setFromAxisAngle(X, o.gp), g);
    }
  });
  pos = pos.clone();
  // never let a leg or an arm over-stretch: shuffle the body towards whatever is out of reach
  const pull = (x, y, z, to, lim) => { tmp2.set(x, y, z).multiply(m.scale).applyQuaternion(turnM).add(pos).sub(to); const L = tmp2.length(); if (L > lim) pos.addScaledVector(tmp2, -(L - lim) / L); };
  for (let k = 0; k < 12; k++) {
    if (!hands[0].free) B.arms.forEach((a, i) => pull(a.x, a.y, a.z, hands[i].at, B.A * 0.985 * min(1, m.scale.y)));
    feet.forEach((o, i) => o.loose && o.ground > 0 || pull((i ? 1 : -1) * B.hip.x, B.hip.y, B.hip.z, o.at, c.top * min(1, m.scale.y)));
  }
  feet.forEach((o, i) => { // a foot that is only kicking the road gives way before the hands do
    if (!o.loose || !(o.ground > 0)) return; tmp2.set((i ? 1 : -1) * B.hip.x, B.hip.y, B.hip.z).multiply(m.scale).applyQuaternion(turnM).add(pos);
    const L = tmp2.distanceTo(o.at), lim = c.top * min(1, m.scale.y); if (L > lim) o.at.lerp(tmp2, 1 - lim / L);
  });
  const jumpOn = s.on < 1 ? sin(clamp((s.on - 0.1) / 0.62, 0, 1) * PI) * 0.24 - sin(clamp(s.on / 0.14, 0, 1) * PI) * 0.05 : 0;
  if (s.free > 0.001) pos.lerp(tmp2.set(0, (f.rail ?? f.pivot.y) + F.pos.y - 0.02, f.rail ? f.pivot.z : 0), s.free);
  m.position.lerp(pos, w); m.position.y += jumpOn; facingQ.copy(turnM); if (!busy) m.quaternion.slerp(facingQ, hold); else m.rotation.x = m.rotation.z = 0;

  // ---- arms and legs from their contact points ----
  if (hold > 0.001) {
    m.updateMatrix(); modelInv.copy(m.matrix).invert(); const back = q3.copy(m.quaternion).invert();
    [[r.legL, r.kneeL, r.ankleL], [r.legR, r.kneeR, r.ankleR]].forEach(([hip, knee, ankle], i) => {
      const o = feet[i], k = i ? 1 : -1; tmp2.copy(o.at).applyMatrix4(modelInv);
      POLE.set(k * sin(o.out), B.bird ? 0.1 : c.space ? 0.75 : 0.12, (B.bird ? 1 : -1) * cos(o.out));
      const shin = solve(hip, knee, B.t, B.s, B.bird ? 1 : -1, tmp2, POLE, hold);
      ankle.quaternion.slerp(shin.invert().multiply(q1.copy(back)).multiply(o.q).multiply(q1.setFromAxisAngle(X, B.flat)), hold);
    });
    [[r.armL, r.elbowL], [r.armR, r.elbowR]].forEach(([arm, elbow], i) => {
      const h = hands[i], k = i ? 1 : -1; tmp2.copy(h.at); if (!h.free) tmp2.applyMatrix4(modelInv);
      if (B.winged) POLE.set(k * 0.4, 0.8, 0.5); else POLE.set(k * sin(h.out), -cos(h.out), 0.35);
      solve(arm, elbow, B.up, B.palm, B.winged ? -1 : 1, tmp2, POLE.normalize(), hold);
    });
  }
  // eyes on the road: the head tips back as the body tips forward
  const hd = r.head, base = r.nodded !== undefined && abs(hd.rotation.x - r.nodded) < 1e-6 ? r.nodBase : hd.rotation.x;
  r.nodBase = base; hd.rotation.x = r.nodded = base + clamp(lean * c.gaze * (hd.parent === m ? 1 : 0.4), -0.3, 0.38) * hold;
  if (c.look && !busy) { r.lookBase = hd.rotation.y; hd.rotation.y = r.looked = r.lookBase * 0.4 + c.look * hold; } // sideways on, but watching where it goes
  v.contact = { feet, hands };
}

// How far each hand and foot is from what it should be holding, in metres. For testing.
export function rideGaps(p) {
  const r = p.rig, B = p.vehicle.fit.B, out = {}; r.root.updateMatrixWorld(true); const inv = r.root.matrixWorld.clone().invert(), hold = p.vehicle.contact; if (!hold) return null;
  [[r.ankleL, 'footL', 0], [r.ankleR, 'footR', 1]].forEach(([o, n, i]) => { out[n] = o.getWorldPosition(V()).applyMatrix4(inv).distanceTo(hold.feet[i].at); });
  [[r.elbowL, 'handL', 0], [r.elbowR, 'handR', 1]].forEach(([o, n, i]) => { if (!hold.hands[i].free) out[n] = o.localToWorld(V(0, -B.palm, 0)).applyMatrix4(inv).distanceTo(hold.hands[i].at); });
  return out;
}

// The same from the outside: the ball of each foot against the pedal model, and each palm against the grip model.
export function contactGaps(p) {
  const r = p.rig, { fit: f, part, mesh } = p.vehicle, B = f.B, out = {}; r.root.updateMatrixWorld(true); const k = 100 / r.root.scale.x;
  if (part.pedalL) [[r.ankleL, part.pedalL], [r.ankleR, part.pedalR]].forEach(([a, o], i) => { out['pedal' + i] = a.localToWorld(turnX(V(0, B.sole, B.ball), -B.flat)).distanceTo(o.localToWorld(V(0, 0.011, 0))) * k; });
  if (f.grips) [r.elbowL, r.elbowR].forEach((e, i) => { out['grip' + i] = e.localToWorld(V(0, -B.palm, 0)).distanceTo((part.steer ?? part.body ?? mesh).localToWorld(f.grips[i].clone())) * k; });
  return out;
}

// Shaders for all four, compiled in the background before anyone presses B.
export function warmRides(rig) {
  const g = new THREE.Group(); for (const kind of Object.keys(BUILD)) { const f = fitFor(rig, kind); if (f) g.add(f.mesh.clone(true)); }
  return g;
}

// ======================= a wheel to hold while sitting down =======================
// Call seated() on a fresh character to learn its proportions, then steering() once it is posed. The wheel (or a pair of
// handlebars) goes where that body can reach it, and hold(turn, grip) puts both hands on it every frame.
export const seated = rig => bodyOf(rig);
export function steering(rig, parent, bars = false) {
  const B = bodyOf(rig); if (!B || !rig.elbowL) return { hold() {}, wheel: null };
  parent.updateWorldMatrix(true, true);
  const m = rig.armL.parent, toP = parent.matrixWorld.clone().invert().multiply(m.matrixWorld), k = new THREE.Vector3().setFromMatrixScale(toP).x;
  const S = B.arms.map(a => a.clone().applyMatrix4(toP)), A = B.A * k, sy = (S[0].y + S[1].y) / 2, sz = (S[0].z + S[1].z) / 2, wide = abs(S[1].x - S[0].x) / 2;
  const R = bars ? clamp(wide * 1.05, 0.26, 0.5) : clamp(wide * 0.8, 0.19, 0.32), y = sy - A * 0.42;
  const chest = B.body.map(p => p.clone().applyMatrix4(toP)).filter(p => abs(p.y - y) < R && abs(p.x) < R + 0.05), belly = chest.length ? low(chest, 'z') : sz;
  const flat = (r) => Math.sqrt(max(0.0001, (A * r) ** 2 - (sy - y) ** 2 - (wide - R) ** 2)); // how far ahead a hand gets at this much stretch
  const z = max(min(sz - flat(0.8), belly - 0.1), sz - flat(0.97));
  const wheel = new THREE.Group(), spin = new THREE.Group(), dark = plastic(0x23262b), metal = plastic(0xb8bcc2, { metalness: 0.6 }); wheel.position.set(0, y, z); wheel.rotation.x = -0.5; wheel.add(spin); parent.add(wheel);
  const put = (g, mat, x = 0, yy = 0, zz = 0, rx = 0, rz = 0, to = spin) => { const o = new THREE.Mesh(g, mat); o.position.set(x, yy, zz); o.rotation.set(rx, 0, rz); o.castShadow = true; to.add(o); };
  if (bars) { put(new THREE.CylinderGeometry(0.03, 0.03, R * 2, 8), metal, 0, 0, 0, 0, PI / 2); for (const i of [-1, 1]) put(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 10), dark, i * R, 0, 0, 0, PI / 2); }
  else { put(new THREE.TorusGeometry(R, 0.035, 8, 22), dark); for (const a of [0, 2.1, -2.1]) put(new THREE.CylinderGeometry(0.02, 0.02, R, 6), metal, sin(a) * R / 2, -cos(a) * R / 2, 0, 0, a); put(new THREE.SphereGeometry(0.06, 12, 8), metal); }
  put(new THREE.CylinderGeometry(0.035, 0.045, 0.45, 8), dark, 0, -0.063, -0.215, 1.287, 0, wheel); // the column, down into the dashboard
  const rest = [rig.armL, rig.elbowL, rig.armR, rig.elbowR].map(o => o.quaternion.clone()), at = V(), pole = V();
  return { wheel, hold(turn = 0, grip = 1) {
    spin.rotation.z = turn; parent.updateWorldMatrix(true, true);
    [[rig.armL, rig.elbowL], [rig.armR, rig.elbowR]].forEach(([arm, elbow], i) => {
      const side = i ? 1 : -1; if (grip >= 1) { arm.quaternion.copy(rest[i * 2]); elbow.quaternion.copy(rest[i * 2 + 1]); }
      spin.localToWorld(at.set(side * R, 0, 0.02)); arm.parent.worldToLocal(at);
      if (B.winged) pole.set(side * 0.4, 0.8, 0.5); else pole.set(side * 0.55, -0.8, 0.35);
      solve(arm, elbow, B.up, B.palm, B.winged ? -1 : 1, at, pole.normalize(), grip);
    });
  }, gap: () => [rig.elbowL, rig.elbowR].map((e, i) => e.localToWorld(V(0, -B.palm, 0)).distanceTo(spin.localToWorld(V(i ? R : -R, 0, 0.02)))) };
}
