import * as THREE from 'three';
import { plastic } from './fx.js';
import { G } from './game.js';
import { MATTE, GLOSS, at, size, group, ball, tube, block, slab, pill, cone, hoop, lathe, rod, weld } from './kit.js';
import { cloneVariant } from './bake.js';
import { rod as R, ball as B, blob, fuzzy, FUR, dye, smooth, sph, addEyes } from './characters.js';

// The wedding party. Everyone faces -z (away from the camera), like the playable characters.
const { sin, cos, abs, max, min, PI } = Math;
const grp = (p, x = 0, y = 0, z = 0) => { const g = at(new THREE.Group(), x, y, z); p.add(g); return g; };
const shade = g => { g.traverse(o => { if (o.isMesh) { o.castShadow = !o.userData.fuzz; o.receiveShadow = true; } }); return g; };
const part = (p, key, make, x = 0, y = 0, z = 0) => { const m = cloneVariant('wed ' + key, 1, make); m.position.set(x, y, z); p.add(m); return m; };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

// ======================= Pat =======================
// The one you are marrying: two and a half metres of mauve fur with a tiara on. Very patient. Nobody has asked how you met.
const FURRY = 0x86648e, DARK = 0x5d4468, FACE = 0xdcae9e, LACE = 0xf6f0e4;
export function pat() {
  const root = new THREE.Group(), model = grp(root), body = grp(model), rig = { root, model, body, head: grp(body, 0, 1.72, -0.06), eyes: [], pupils: [], brows: [], mood: 'calm', t: 0 };
  const fur = (c, x, y, z) => { dye(c, DARK, smooth(0, 0.7, sin(x * 13 + y * 9) * sin(z * 12 + y * 7 + 1)) * 0.45); };
  body.add(fuzzy(blob('pat body', () => [B(0, 0.72, 0.02, 0.5, 0.5, 0.42), B(0, 1.22, 0, 0.42, 0.42, 0.34, { k: 0.2 }), B(0, 1.5, -0.01, 0.3, 0.22, 0.26, { k: 0.15 }), ...[-1, 1].map(s => B(s * 0.36, 1.32, 0, 0.17, 0.18, 0.18, { k: 0.12 }))],
    { cell: 0.03, k: 0.12, color: FURRY, paint: (c, x, y, z) => { fur(c, x, y, z); dye(c, 0xb492b4, smooth(-0.15, -0.35, z) * smooth(0.36, 0.16, abs(x)) * smooth(1.4, 1.1, y) * 0.8); } }, FUR), 0.06));
  // a tulle skirt that has given up, a sash, pearls, a clip-on bow tie
  part(body, 'pat dress', () => { const g = group(); for (const [y, r, c] of [[0.62, 0.62, LACE], [0.5, 0.7, 0xefe4d4], [0.38, 0.76, LACE]]) for (let i = 0; i < 22; i++) { const a = i / 22 * PI * 2 + y * 3; g.add(at(size(ball(0.14, c, MATTE, 9, 7), 1, 1.15, 0.7), sin(a) * r * 0.86, y, cos(a) * r * 0.78, 0, a)); }
    g.add(at(size(hoop(0.5, 0.07, 0xe59aa0, MATTE, 8, 36), 1, 0.86, 1.3), 0, 0.8, 0.02, PI / 2)); for (const s of [-1, 1]) g.add(at(size(ball(0.15, 0xe59aa0, MATTE, 10, 8), 1.2, 0.75, 0.5), s * 0.16, 0.82, 0.48, 0, 0, s * 0.4));
    for (let i = 0; i < 17; i++) { const a = PI + (i / 16 - 0.5) * 2.5; g.add(at(ball(0.036, 0xf6efe2, GLOSS, 9, 7), sin(a) * 0.35, 1.5 - (1 - abs(i / 8 - 1) ** 2) * 0.16, cos(a) * (0.33 + (1 - abs(i / 8 - 1)) * 0.09))); } return g; });
  const head = rig.head;
  head.add(fuzzy(blob('pat head', () => [B(0, 0.12, 0, 0.32, 0.33, 0.29), B(0, -0.06, 0, 0.33, 0.2, 0.27, { k: 0.12 }), ...[-1, 1].map(s => B(s * 0.31, 0.12, 0.03, 0.07, 0.09, 0.05, { k: 0.04 })), B(0, 0.08, -0.27, 0.21, 0.2, 0.08, { cut: true, k: 0.04 })], { cell: 0.021, color: FURRY, paint: fur }, FUR), 0.05));
  head.add(blob('pat face', () => [B(0, 0.1, -0.16, 0.22, 0.2, 0.13), B(0, -0.09, -0.19, 0.2, 0.13, 0.12, { k: 0.08 }), B(0, 0.015, -0.33, 0.066, 0.05, 0.05, { k: 0.04 }), ...[-1, 1].map(s => B(s * 0.095, 0.2, -0.235, 0.085, 0.04, 0.05, { k: 0.05 }))],
    { cell: 0.0135, color: FACE, paint(c, x, y, z) { for (const s of [-1, 1]) dye(c, 0xd9776e, 0.6 * smooth(0.09, 0.02, Math.hypot(x - s * 0.155, y + 0.03))); dye(c, 0xb8706c, smooth(0.05, 0.02, Math.hypot(x, y - 0.01)) * smooth(-0.33, -0.36, z) * 0.6); } }));
  addEyes(rig, { r: 0.056, x: 0.092, y: 0.12, z: -0.262, yaw: 0.12, iris: 0x4a8a5a, brow: 0x4a3452, browY: 0.088, browZ: -0.03, browR: 0.014 });
  // eyelids with lashes and a lot of blue on them
  rig.lids = [-1, 1].map(s => { const l = grp(head, s * 0.092, 0.12, -0.262); part(l, 'pat lid', () => { const g = group(), d = new THREE.SphereGeometry(0.0615, 20, 8, 0, PI * 2, 0, PI / 2), m = tint1(d, 0x7fa4b8); g.add(m); for (let i = -2; i <= 2; i++) g.add(rod([sin(i * 0.42) * 0.058, 0.0, -cos(i * 0.42) * 0.058], [sin(i * 0.42) * 0.098, 0.014, -cos(i * 0.42) * 0.09], 0.0055, 0x241a28, MATTE, 5)); return g; }); return l; });
  rig.mouth = grp(head, 0, -0.115, -0.305);
  rig.smile = part(rig.mouth, 'pat smile', () => { const g = group(at(size(hoop(0.075, 0.022, 0xc23a3a, GLOSS, 8, 22, PI), 1.15, 0.6, 1), 0, 0.02, 0, 0, 0, PI)); for (const s of [-1, 1]) g.add(at(ball(0.022, 0xc23a3a, GLOSS, 8, 6), s * 0.086, 0.02, 0)); return g; });
  rig.frown = part(rig.mouth, 'pat frown', () => { const g = group(at(size(hoop(0.068, 0.022, 0xc23a3a, GLOSS, 8, 22, PI), 1.1, 0.45, 1), 0, -0.022, 0)); for (const s of [-1, 1]) g.add(at(ball(0.022, 0xc23a3a, GLOSS, 8, 6), s * 0.075, -0.022, 0)); return g; });
  rig.oh = part(rig.mouth, 'pat oh', () => group(at(size(hoop(0.045, 0.022, 0xc23a3a, GLOSS, 8, 20), 1, 1.1, 1), 0, -0.01, 0), at(size(ball(0.045, 0x4a1a1c, MATTE, 12, 8), 1, 1.1, 0.3), 0, -0.01, 0.005)));
  // tiara, veil and flowers
  part(head, 'pat veil', () => {
    const g = group(), N = 26, M = 12, pos = [], idx = [];
    for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const k = j / M, a = (i / N - 0.5) * 2.7, r = 0.33 + k * 0.26 + sin(i * 1.6) * 0.02 * (0.3 + k), y = 0.42 - k * 1.25 - (1 - k) ** 6 * -0.03; pos.push(sin(a) * r * (0.35 + 0.65 * min(1, k * 5 + 0.2)), y, cos(a) * r * (0.35 + 0.65 * min(1, k * 5 + 0.2)) + 0.05 + k * 0.12); if (j < M && i < N) { const q = j * (N + 1) + i; idx.push(q, q + N + 1, q + 1, q + 1, q + N + 1, q + N + 2); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); geo.setIndex(idx); geo.computeVertexNormals(); g.add(new THREE.Mesh(geo, plastic(LACE, { roughness: 0.95, side: THREE.DoubleSide })));
    for (let i = 0; i < 11; i++) { const a = (i / 10 - 0.5) * 2.5; g.add(at(ball(0.062, [0xe59aa0, 0xf6f0e4, 0xe8b45a][i % 3], MATTE, 9, 7), sin(a) * 0.29, 0.38 - abs(a) * 0.05, -cos(a) * 0.12 + 0.06)); }
    const t = group(); for (let i = -3; i <= 3; i++) t.add(at(cone(0.03, 0.12 + (3 - abs(i)) * 0.028, 0xe8b838, GLOSS, 8), sin(i * 0.28) * 0.21, 0.5 + (3 - abs(i)) * 0.014, -cos(i * 0.28) * 0.21 + 0.05)); t.add(at(hoop(0.21, 0.017, 0xe8b838, GLOSS, 6, 26, PI), 0, 0.45, 0.05, -PI / 2)); g.add(t); return g;
  });
  const limb = (s, up) => blob('pat ' + (up ? 'arm' : 'leg'), () => up ? [R(0, 0, 0, 0.15, 0, -0.42, 0, 0.12), R(0, -0.42, 0, 0.12, 0, -0.82, -0.06, 0.13, { k: 0.05 })] : [R(0, 0, 0, 0.19, 0, -0.3, 0, 0.15)], { cell: 0.026, color: FURRY, paint: fur }, FUR);
  const mitt = s => blob('pat mitt', () => [B(0, -0.92, -0.08, 0.1, 0.11, 0.075), ...[-1.5, -0.5, 0.5, 1.5].map(i => R(i * 0.05, -0.98, -0.09, 0.036, i * 0.06, -1.1, -0.12, 0.03, { k: 0.02 })), R(0.08, -0.9, -0.1, 0.036, 0.13, -0.98, -0.15, 0.03, { k: 0.02 })], { cell: 0.015, k: 0.04, color: FACE });
  [rig.armL, rig.armR] = [-1, 1].map(s => { const a = grp(body, s * 0.43, 1.38, 0); a.add(fuzzy(limb(s, true), 0.05)); const m = mitt(s); m.scale.x = s < 0 ? 1 : -1; a.add(m); return a; });
  [rig.legL, rig.legR] = [-1, 1].map(s => { const l = grp(model, s * 0.2, 0.5, 0); l.add(fuzzy(limb(s, false), 0.045)); part(l, 'pat shoe', () => group(at(size(ball(0.17, 0xf2ead8, GLOSS, 14, 10), 1.05, 0.62, 1.6), 0, -0.4, -0.1), at(ball(0.055, 0xe59aa0, MATTE, 8, 6), 0, -0.33, -0.3))); return l; });
  shade(root);
  // mood: calm, love, worry, cross, sigh, ow. run: metres a second
  let phase = 0; const q = { lid: 0.35, brow: 0, by: 0, hx: 0, hz: 0, lx: 0, ly: 0 };
  rig.set = m => { if (m !== rig.mood) { rig.mood = m; rig.t = 0; } };
  rig.tick = (dt, { run = 0, look = 0, wave = 0, air = 0 } = {}) => {
    rig.t += dt; const t = G.time, m = rig.mood, w = { lid: 0.32, brow: 0, by: 0, hx: 0, hz: sin(t * 1.1) * 0.05, lx: look, ly: 0 };
    if (m === 'love') Object.assign(w, { lid: 0.5, brow: 0.3, by: 0.03, hz: 0.18 + sin(t * 2) * 0.05 }); else if (m === 'worry') Object.assign(w, { lid: 0.05, brow: 0.5, by: 0.035, hx: 0.06 });
    else if (m === 'cross') Object.assign(w, { lid: 0.55, brow: -0.45, by: -0.015, hx: -0.08 }); else if (m === 'ow') Object.assign(w, { lid: 0, brow: 0.6, by: 0.05, hx: 0.16 });
    else if (m === 'sigh') { const s = min(1, rig.t * 1.6); Object.assign(w, { lid: 0.6, brow: 0.35, hx: s < 0.6 ? 0.25 : -0.3, lx: rig.t < 0.9 ? sin(rig.t * 3.4) * 1.1 : 0, ly: rig.t < 0.9 ? 0.9 : -0.3 }); }
    for (const k in q) q[k] = damp(q[k], w[k], 11, dt);
    const blink = (t * 0.27 % 1) < 0.035 ? 1 : q.lid; rig.lids.forEach(l => { l.rotation.x = -0.55 + blink * 1.5; }); rig.eyes.forEach(e => { e.scale.setScalar(e.userData.s); });
    rig.pupils.forEach(p => { p.rotation.set(q.ly * 0.45, -q.lx * 0.5, 0); }); rig.brows.forEach((b, i) => { const s = i ? 1 : -1; b.rotation.z = PI / 2 - s * q.brow; b.position.y = b.userData.y + q.by; });
    rig.smile.visible = m === 'calm' || m === 'love'; rig.frown.visible = m === 'worry' || m === 'cross' || (m === 'sigh' && rig.t < 0.5); rig.oh.visible = m === 'ow' || (m === 'sigh' && rig.t >= 0.5);
    phase += dt * (3 + run * 1.5); const g = min(1, run / 3), s = sin(phase) * g;
    rig.legL.rotation.x = s * 0.85; rig.legR.rotation.x = -s * 0.85; body.rotation.z = cos(phase) * 0.07 * g; body.rotation.x = -0.12 * g; body.position.y = abs(cos(phase)) * 0.1 * g + sin(t * 2) * 0.008;
    const breath = m === 'sigh' ? sin(min(PI, rig.t * 2.4)) * 0.07 : sin(t * 2) * 0.01; body.scale.set(1 + breath * 0.6, 1 + breath, 1 + breath * 0.6);
    rig.armL.rotation.set(-s * 0.9, 0, -0.22 - air * 1.6); rig.armR.rotation.set(s * 0.9 + wave * 2.6, 0, 0.22 + air * 1.6 + wave * sin(t * 11) * 0.3);
    head.rotation.set(q.hx, -look * 0.35, q.hz);
  };
  rig.tick(0); return rig;
}
const _c = new THREE.Color();
function tint1(geo, c) { const n = geo.attributes.position.count, a = new Float32Array(n * 3); _c.set(c); for (let i = 0; i < n; i++) _c.toArray(a, i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return new THREE.Mesh(geo, MATTE); }

// ======================= the vicar =======================
// Has another one of these at three.
export function vicar() {
  const root = new THREE.Group(), body = grp(root), head = grp(body, 0, 1.63, -0.03), SKIN = 0xe8b89a, ROBE = 0x2a2a34, rig = { root, body, head, t: 0, bonk: 0 };
  part(body, 'vicar robe', () => { const g = group(lathe([[0, 0], [0.44, 0], [0.42, 0.1], [0.3, 0.75], [0.27, 1.1], [0.29, 1.3], [0.2, 1.48], [0.1, 1.52]], ROBE, MATTE, 22), at(tube(0.095, 0.105, 0.1, 0xf6f2e8), 0, 1.53, 0), at(tube(0.07, 0.08, 0.16, SKIN), 0, 1.56, 0));
    for (const s of [-1, 1]) g.add(at(slab(0.1, 1.05, 0.03, 0xefe6d2, MATTE, 0.012), s * 0.13, 0.98, -0.285, -0.03, 0, s * 0.02), at(slab(0.1, 0.05, 0.035, 0xc8952f, MATTE, 0.01), s * 0.14, 0.56, -0.31), at(size(ball(0.13, 0x18181c, GLOSS, 10, 8), 0.8, 0.5, 1.5), s * 0.14, 0.05, -0.36)); return g; });
  part(head, 'vicar head', () => { const g = group(at(size(ball(0.17, SKIN, MATTE, 22, 16), 0.92, 1.22, 0.95), 0, 0.14, 0), at(size(ball(0.12, SKIN, MATTE, 14, 10), 1, 0.7, 0.9), 0, 0.0, -0.05), at(size(ball(0.045, 0xd98c74, MATTE, 12, 9), 0.9, 1.4, 1.3), 0, 0.1, -0.175));
    for (const s of [-1, 1]) g.add(at(size(ball(0.07, SKIN, MATTE, 12, 9), 0.45, 1.15, 0.85), s * 0.175, 0.12, 0.02), at(size(ball(0.09, 0xd8d4cc, MATTE, 10, 8), 0.7, 1.1, 1.2), s * 0.145, 0.17, 0.06), at(hoop(0.052, 0.009, 0x3a3430, GLOSS, 6, 20), s * 0.066, 0.15, -0.172)); g.add(rod([-0.018, 0.155, -0.18], [0.018, 0.155, -0.18], 0.008, 0x3a3430), at(size(ball(0.1, 0xd8d4cc, MATTE, 10, 8), 1.3, 0.8, 0.8), 0, 0.12, 0.12)); return g; });
  rig.eyes = [-1, 1].map(s => { const e = grp(head, s * 0.066, 0.15, -0.135); part(e, 'vicar eye', () => ball(0.034, 0xf8f5ea, GLOSS, 12, 9)); return part(e, 'vicar pupil', () => ball(0.015, 0x18181c, GLOSS, 8, 6), 0, 0, -0.026); });
  rig.brows = [-1, 1].map(s => part(head, 'vicar brow', () => slab(0.085, 0.022, 0.03, 0xc8c4bc, MATTE, 0.009), s * 0.066, 0.23, -0.165)); rig.mouth = part(head, 'vicar mouth', () => slab(0.085, 0.018, 0.02, 0x9a4a40, MATTE, 0.008), 0, 0.005, -0.158);
  rig.lump = part(head, 'vicar lump', () => ball(0.05, 0xd9604a, MATTE, 10, 8), 0.05, 0.31, -0.09); rig.lump.scale.setScalar(0.001);
  const arm = (s, key, extra) => { const a = grp(body, s * 0.27, 1.32, 0), e = grp(a, 0, -0.32, 0); part(a, 'vicar upper', () => pill(0.085, 0.26, ROBE, MATTE, 10), 0, -0.15, 0); part(e, key, () => { const g = group(at(tube(0.075, 0.13, 0.3, ROBE, MATTE, 14), 0, -0.13, 0, PI), at(tube(0.04, 0.04, 0.12, SKIN), 0, -0.31, 0), at(size(ball(0.06, SKIN, MATTE, 12, 9), 0.9, 1.1, 0.6), 0, -0.4, 0)); for (let i = 0; i < 4; i++) g.add(at(pill(0.017, 0.07, SKIN, MATTE, 6), (i - 1.5) * 0.028, -0.47, 0)); extra(g); return g; }); return { a, e }; };
  rig.watchArm = arm(-1, 'vicar watch', g => g.add(at(hoop(0.046, 0.013, 0x5a3a22, MATTE, 6, 16), 0, -0.32, 0, PI / 2), at(tube(0.05, 0.05, 0.022, 0xe0b040, GLOSS, 16), 0, -0.32, -0.05, PI / 2), at(tube(0.04, 0.04, 0.026, 0xf8f4e8, MATTE, 16), 0, -0.32, -0.052, PI / 2)));
  rig.bookArm = arm(1, 'vicar book', g => g.add(at(slab(0.36, 0.035, 0.26, 0x7a2a2a, MATTE, 0.012), -0.07, -0.44, -0.06, 0.15), at(slab(0.33, 0.045, 0.23, 0xf4eedc, MATTE, 0.012), -0.07, -0.425, -0.065, 0.15)));
  shade(root); const q = { wa: 0, brow: 0, hx: 0, hy: 0, say: 0 };
  // act: read, watch, wince, run
  rig.tick = (dt, act = 'read', run = 0) => {
    const t = G.time; rig.t += dt; rig.bonk = max(0, rig.bonk - dt * 0.6); const w = { wa: act === 'watch' ? 1 : 0, brow: act === 'watch' ? 0.3 : act === 'wince' ? 0.5 : 0, hx: act === 'watch' ? -0.35 : act === 'wince' ? 0.12 : -0.2, hy: act === 'watch' ? 0.35 : 0, say: act === 'read' ? 1 : 0.2 }; for (const k in q) q[k] = damp(q[k], w[k], 9, dt);
    rig.watchArm.a.rotation.set(0.2 + q.wa * 0.75 + sin(t * 9) * run, 0, -0.12 + q.wa * 0.25); rig.watchArm.e.rotation.set(0.3 + q.wa * 1.25, 0, q.wa * 0.75); if (q.wa > 0.6) rig.watchArm.e.rotation.y = sin(t * 13) * 0.08;
    rig.bookArm.a.rotation.set(0.45 - sin(t * 9) * run, 0, 0.1); rig.bookArm.e.rotation.set(1.15, 0, -0.35);
    head.rotation.set(q.hx + rig.bonk * 0.5, q.hy + sin(t * 0.9) * 0.1, sin(t * 60) * rig.bonk * 0.1); rig.mouth.scale.set(1, 1 + abs(sin(t * 11)) * q.say * 1.7, 1); rig.brows.forEach((b, i) => { b.rotation.z = (i ? 1 : -1) * q.brow; b.position.y = 0.23 + q.brow * 0.03; });
    rig.lump.scale.setScalar(max(0.001, damp(rig.lump.scale.x, rig.lumps ? 1 : 0, 6, dt))); body.position.y = abs(sin(t * 9)) * 0.12 * run; body.rotation.z = sin(t * 9) * 0.08 * run;
  };
  rig.tick(0); return rig;
}

// ======================= guests =======================
const SKINS = [0xf1c27d, 0xc68642, 0x8d5524, 0xe8b89a, 0x6a4326], HAIRS = [0x2a1c14, 0x6a4020, 0xd8b050, 0x9a9690, 0xa8482a], SMART = [0x3d5a80, 0x7d3a4a, 0x4a6b52, 0x6a5a86, 0xb8763a, 0x2f3440], FROCK = [0xd98a9a, 0xe0b04a, 0x7fae9c, 0x9a86bc, 0xd8694a, 0x5f94b4];
// torso and head of somebody dressed for a wedding, sat or stood; hats are compulsory for aunts
export function guest(k, { sit = false, legless = false } = {}) {
  const g = group(), skin = SKINS[k % 5], hair = HAIRS[(k * 3 + 1) % 5], frock = k % 2, c = (frock ? FROCK : SMART)[(k * 5 + (k >> 2)) % 6], y = sit ? -0.32 : 0;
  if (!sit && !legless) { if (frock) g.add(lathe([[0, 0.28], [0.34, 0.28], [0.3, 0.45], [0.19, 0.9]], c, MATTE, 14), at(tube(0.05, 0.05, 0.3, skin), -0.09, 0.16, 0), at(tube(0.05, 0.05, 0.3, skin), 0.09, 0.16, 0)); else for (const s of [-1, 1]) g.add(at(tube(0.095, 0.08, 0.78, 0x2a2c34), s * 0.1, 0.4, 0)); for (const s of [-1, 1]) g.add(at(size(ball(0.09, 0x1c1a1c, GLOSS, 8, 6), 0.8, 0.6, 1.5), s * 0.1, 0.05, -0.04)); }
  g.add(at(size(pill(0.2, 0.32, c, MATTE, 12), 1.05, 1, 0.85), 0, 1.02 + y, 0), at(ball(0.165, skin, MATTE, 14, 11), 0, 1.5 + y, 0), at(ball(0.03, skin, MATTE, 6, 5), 0, 1.48 + y, -0.17));
  for (const s of [-1, 1]) g.add(at(ball(0.026, 0xf8f5ea, GLOSS, 7, 5), s * 0.06, 1.53 + y, -0.145), at(ball(0.013, 0x18181c, GLOSS, 5, 4), s * 0.06, 1.53 + y, -0.168));
  if (!frock) g.add(at(slab(0.1, 0.24, 0.03, 0xf4f0e6, MATTE, 0.01), 0, 1.14 + y, -0.165), at(size(ball(0.04, 0xc23a4a, MATTE, 7, 5), 1.6, 0.8, 0.6), 0, 1.26 + y, -0.18), at(ball(0.04, 0xf4e8dc, MATTE, 7, 5), 0.13, 1.16 + y, -0.155));
  if (frock && k % 4 === 1) { const h = FROCK[(k * 5 + 3) % 6]; g.add(at(tube(0.34, 0.36, 0.035, h, MATTE, 18), 0, 1.63 + y, 0, 0.1, 0, 0.16), at(size(ball(0.16, h, MATTE, 12, 8), 1, 0.8, 1), 0.01, 1.66 + y, 0), at(ball(0.075, 0xf4e8dc, MATTE, 8, 6), 0.17, 1.71 + y, -0.05), rod([0.14, 1.72 + y, 0.02], [0.3, 1.98 + y, 0.1], 0.018, 0xf4e8dc)); }
  else if (frock && k % 4 === 3) g.add(at(size(ball(0.185, hair, MATTE, 12, 9), 1.05, 1, 1), 0, 1.55 + y, 0.045), at(ball(0.1, hair, MATTE, 9, 7), 0, 1.74 + y, 0.06), rod([-0.05, 1.68 + y, -0.05], [-0.16, 1.92 + y, 0], 0.016, FROCK[(k + 2) % 6]), at(ball(0.05, FROCK[(k + 2) % 6], MATTE, 8, 6), -0.17, 1.94 + y, 0));
  else if (k % 6 === 0) g.add(at(tube(0.15, 0.155, 0.26, 0x24242a, MATTE, 16), 0, 1.76 + y, 0, 0, 0, -0.08), at(tube(0.25, 0.25, 0.025, 0x24242a, MATTE, 18), 0, 1.64 + y, 0, 0, 0, -0.08), at(tube(0.157, 0.157, 0.05, 0x8a3a4a, MATTE, 16), 0, 1.68 + y, 0, 0, 0, -0.08));
  else g.add(at(size(ball(0.178, hair, MATTE, 12, 8), 1, 0.85, 1.02), 0, 1.57 + y, 0.035));
  const arms = [-1, 1].map(s => { const a = group(at(pill(0.058, 0.2, c, MATTE, 8), 0, -0.13, 0), at(pill(0.045, 0.16, frock ? skin : c, MATTE, 7), 0, -0.36, -0.03, 0.18), at(ball(0.058, skin, MATTE, 8, 6), 0, -0.48, -0.05)); at(a, s * 0.24, 1.2 + y, 0, 0.5, 0, s * 0.16); a.userData.arm = s; return a; });
  g.add(...arms); return g;
}
