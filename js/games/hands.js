import * as THREE from 'three';
import { plastic } from '../fx.js';
import { carve, rod, ball, smooth, dye, blob, sph, taper, ring, box, turn, at, size, kit, memo, grp, bead, detail, plumes, fuzzy, FUR, pigeon } from '../characters.js';

// Hands big enough to fill the screen. One for each playable character, all holding a ring the same way:
// the ring's hole runs along x, its centre is at the origin, and the arm comes in from the lower left.
// Coordinates below are in ring-game units; everything is sculpted U times smaller, at the same size as
// the characters, so fur and cloth keep the grain they have on the body.
const { sin, cos, abs, max, min, PI, hypot } = Math;
export const U = 0.22, RING = 0.26;
const o_ = o => o && { ...o, ...(o.k ? { k: o.k * U } : {}) };
const R = (a, ra, b, rb, o) => rod(a[0] * U, a[1] * U, a[2] * U, ra * U, b[0] * U, b[1] * U, b[2] * U, rb * U, o_(o));
const B = (p, rx, ry = rx, rz = rx, o) => ball(p[0] * U, p[1] * U, p[2] * U, rx * U, ry * U, rz * U, o_(o));
// a finger: a string of points with a thickness at each, joints slightly swollen
const digit = (pts, r, o = {}) => pts.slice(1).flatMap((p, i) => [R(pts[i], r[i], p, r[i + 1], { k: i ? 0.05 : 0.1, ...o }), ...(i < pts.length - 2 ? [B(p, r[i + 1] * 1.06, undefined, undefined, { k: 0.05, ...o })] : [])]);
const V = (x, y, z) => new THREE.Vector3(x * U, y * U, z * U);
const skinOf = (key, prims, opts, mat) => blob('hand ' + key, prims, { cell: 0.0095, k: 0.1 * U, ...opts }, mat);
// lay a turned part (built along y, pointing down) along the arm: from a towards b
const along = (o, a, b) => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); o.position.copy(V(...a)); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d); return o; };
const mix3 = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

// ---------------- the grip everybody shares ----------------
// first finger on top of the ring, thumb underneath, both a little to the near side so the hole stays in view
const TOP = [0, 0.27, 0.14], LOW = [0, -0.27, 0.14];
const PALM = [-1.12, -0.24, 0.5], WRIST = [-1.72, -0.62, 0.56], ELBOW = [-3.9, -2.0, 0.8], SHOULDER = [-6.4, -3.58, 1.07]; // well off the screen, even at full stretch
const POINT = [[-0.92, 0.12, 0.5], [-0.6, 0.52, 0.38], [-0.24, 0.5, 0.22], TOP], THUMB = [[-0.98, -0.42, 0.58], [-0.62, -0.62, 0.44], [-0.27, -0.52, 0.26], LOW];
// the rest are up out of the way, little finger very much raised
const MIDDLE = [[-1.0, 0.16, 0.42], [-0.8, 0.66, 0.24], [-0.5, 0.88, 0.1], [-0.3, 0.8, 0.02]], THIRD = [[-1.14, 0.2, 0.3], [-1.02, 0.76, 0.08], [-0.78, 1.06, -0.04], [-0.58, 1.04, -0.1]], LITTLE = [[-1.32, 0.14, 0.2], [-1.32, 0.66, -0.02], [-1.2, 1.0, -0.14], [-1.12, 1.24, -0.2]];
const palm = (r = 0.4) => [B(PALM, r, r * 0.95, r * 0.62), B([-0.98, -0.36, 0.56], r * 0.6, r * 0.62, r * 0.58, { k: 0.2 }), R(WRIST, r * 0.62, PALM, r * 0.7, { k: 0.2 })];
const arm = (r0, r1, from = WRIST, o) => R(from, r0, ELBOW, r1, { k: 0.12, ...o });
const nail = (p, toward, r) => B([p[0] + toward[0] * r * 0.5, p[1] + toward[1] * r * 0.62, p[2] + toward[2] * r * 0.62], r * 0.62, r * 0.34, r * 0.5, { k: 0.015, c: 0xf2d2c0 });

const lace = plastic(0xf6f0e4, { roughness: 0.9 });

const HANDS = {
  frog() {
    const LEAF = 0x86c232, MOSS = 0x3c7422, CREAM = 0xeee9b4, g = new THREE.Group(), pad = p => B(p, 0.115, 0.115, 0.105, { k: 0.05, c: CREAM });
    const wet = plastic(0xffffff, { vertexColors: true, roughness: 0.5, clearcoat: 0.6 }), f = [0.13, 0.092, 0.08, 0.075];
    g.add(skinOf('frog', () => [...palm(0.36), arm(0.2, 0.27), ...digit(POINT, f), ...digit(THUMB, f), ...digit(THIRD, f), ...digit(LITTLE.map(p => [p[0] - 0.02, p[1], p[2]]), f), pad(TOP), pad(LOW), pad(THIRD[3]), pad(LITTLE[3]),
      B([-0.94, 0.42, 0.3], 0.16, 0.2, 0.05, { k: 0.14 })], { color: LEAF, paint(c, x, y, z, nx, ny, nz) {
      const n = sin(x * 38 + 1) * sin(y * 41 + 0.4) * sin(z * 34 + 0.7); dye(c, MOSS, smooth(0.15, 0.95, ny * 0.8 - nx * 0.35) * 0.55 * smooth(-0.1, -0.35, x / U)); dye(c, MOSS, smooth(0.3, 0.6, n) * 0.6 * smooth(-0.5, -0.8, x / U)); dye(c, CREAM, smooth(0.45, 0.95, -ny) * 0.45);
    } }, wet));
    // the hem of a red silk sleeve, braided in gold
    g.add(sleeve('frog', 0.4, 0.46, 0xb3161f, 0xe8b32c, 0.42)); return g;
  },
  kitten() {
    const GINGER = 0xe9b26c, RUST = 0xc4833f, MILK = 0xfffaf0, BEAN = 0xf0a9a2, g = new THREE.Group(), C = [-0.92, -0.1, 0.36], W = [-1.5, -0.55, 0.45];
    const toe = (a, b, r) => [R(a, r, b, r * 0.92, { k: 0.08 })];
    g.add(fuzzy(skinOf('kitten', () => [B(C, 0.46, 0.44, 0.4), R(C, 0.38, W, 0.36, { k: 0.2 }), R(W, 0.37, ELBOW, 0.5, { k: 0.2 }), R(ELBOW, 0.5, SHOULDER, 0.58, { k: 0.1 }), ...toe([-0.72, 0.22, 0.3], [-0.09, 0.4, 0.06], 0.15), ...toe([-0.72, -0.32, 0.36], [-0.09, -0.4, 0.1], 0.15), ...toe([-0.86, 0.3, 0.16], [-0.6, 0.66, -0.02], 0.165), ...toe([-1.08, 0.28, 0.08], [-0.93, 0.68, -0.12], 0.15)],
      { cell: 0.012, color: 0xefd2a6, paint(c, x, y, z) { const d = -(x / U) - 0.9; dye(c, GINGER, smooth(-0.1, 0.35, d)); dye(c, RUST, smooth(0.25, 0.75, sin((x + y * 0.6) * 62)) * smooth(0.2, 0.5, d) * 0.65); dye(c, MILK, smooth(0.0, 0.25, x / U + 0.42) * 0.5); } }, FUR), 0.02));
    // toe beans, squashed against the gold
    g.add(skinOf('kitten beans', () => [B([-0.06, 0.3, 0.1], 0.09, 0.06, 0.09, { k: 0.01 }), B([-0.06, -0.3, 0.14], 0.09, 0.06, 0.09, { k: 0.01 }), B([-0.62, -0.2, 0.62], 0.2, 0.17, 0.09, { k: 0.01 })], { cell: 0.007, color: BEAN })); return g;
  },
  chicken() {
    const SNOW = 0xf7f0e2, STRAW = 0xd9a765, GOLDEN = 0xd08a3a, g = new THREE.Group(), down = plastic(0xffffff, { vertexColors: true, roughness: 0.9 });
    // three flight feathers do the work of fingers: long, bent at the tip, one above the ring and one below
    const quill = (key, pts, w, c1) => new THREE.Mesh(memo('hand quill ' + key, () => feather(pts, w, SNOW, c1)), feathery());
    g.add(quill('top', [[-1.35, 0.0, 0.5], [-0.85, 0.44, 0.44], [-0.4, 0.55, 0.3], [0.05, 0.25, 0.14]], 0.17, STRAW), quill('low', [[-1.35, -0.42, 0.56], [-0.8, -0.62, 0.52], [-0.38, -0.58, 0.34], [0.05, -0.25, 0.14]], 0.17, STRAW));
    [[[-0.6, 0.95], 0], [[-0.86, 1.22], 1], [[-1.2, 1.4], 2], [[-1.56, 1.42], 3]].forEach(([[x, y], i]) => g.add(quill('up' + i, [[-1.5 - i * 0.06, 0.02, 0.36 - i * 0.05], [-1.3 - i * 0.12, 0.5, 0.24 - i * 0.06], [x - 0.16, y - 0.3, 0.12 - i * 0.07], [x, y, 0.02 - i * 0.07]], 0.18, i % 2 ? GOLDEN : STRAW)));
    g.add(skinOf('chicken', () => [B([-1.42, -0.2, 0.44], 0.42, 0.4, 0.3), R([-1.42, -0.24, 0.44], 0.36, ELBOW, 0.62, { k: 0.2 }), R(ELBOW, 0.62, SHOULDER, 0.75, { k: 0.1 })], { cell: 0.014, color: SNOW }, down));
    const A = [-1.2, -0.12, 0.5];
    g.add(plumes('hand coverts', () => { const out = []; for (let r = 0; r < 13; r++) for (let i = 0; i < 9; i++) {
      const k = 1 - r / 12, q = mix3(A, ELBOW, k * 0.86), th = (i + (r % 2) / 2) / 9 * PI * 2, rad = (0.4 + k * 0.17) * (1 - 0.25 * smooth(0.2, 0, k)), n = [-0.3 * cos(th), 0.86 * cos(th), sin(th)];
      out.push({ p: [q[0] * U + n[0] * rad * U, q[1] * U + n[1] * rad * U, q[2] * U + n[2] * rad * U * 0.9], n, dir: [0.82, 0.52, -0.09], L: 0.115, W: 0.036, lift: 0.014, c0: SNOW, c1: r > 9 ? GOLDEN : STRAW }); } return out; }));
    return g;
  },
  shark() {
    const SLATE = 0x55738a, DEEP = 0x31495b, PALE = 0xece9e0, g = new THREE.Group(), hide = plastic(0xffffff, { vertexColors: true, roughness: 0.55, clearcoat: 0.3 });
    // a flipper with a cleft in it: the big lobe over the top, the little one tucked under
    const flat = (pts, w, t, o) => pts.slice(1).map((p, i) => plate(pts[i], w[i], p, w[i + 1], t, o));
    g.add(skinOf('shark', () => [R([-1.5, -0.46, 0.52], 0.32, ELBOW, 0.44, { k: 0.2 }), R(ELBOW, 0.44, SHOULDER, 0.52, { k: 0.1 }), ...flat([[-1.7, -0.56, 0.5], [-1.2, -0.06, 0.42], [-0.62, 0.42, 0.26], [-0.02, 0.35, 0.1]], [0.3, 0.44, 0.27, 0.075], 0.12, { k: 0.3 }), ...flat([[-1.4, -0.4, 0.48], [-0.66, -0.6, 0.36], [-0.03, -0.35, 0.12]], [0.28, 0.17, 0.07], 0.11, { k: 0.12 }), ...flat([[-1.4, 0.06, 0.38], [-1.12, 0.62, 0.24], [-1.16, 1.02, 0.12]], [0.34, 0.2, 0.05], 0.09, { k: 0.3 })],
      { color: SLATE, paint(c, x, y, z, nx, ny, nz) { const X = x / U, Y = y / U; dye(c, DEEP, smooth(0.3, 0.9, ny) * 0.55); dye(c, PALE, smooth(-0.05, -0.28, Y - X * 0.75 - 0.72 + 0.12 * sin(X * 9)) * 0.96); dye(c, PALE, smooth(-0.2, -0.05, X) * 0.9); } }, hide));
    // a friendship bracelet somebody made him
    g.add(kit('hand shark beads', () => { const b = new THREE.Group(), cs = [0xc93a2c, 0xf2ead8, 0xe8a83a, 0x2f8a7c].map(c => plastic(c)); for (let i = 0; i < 22; i++) { const a = i / 22 * PI * 2; b.add(at(size(sph(0.0185, cs[i % 4]), 1, 0.8, 1), cos(a) * 0.082, 0, sin(a) * 0.082)); } return along(b, [-1.95, -0.75, 0.58], ELBOW), group1(b); }));
    return g;
  },
  banana: () => gloved('banana', 0xc92a2a),
  cone: () => gloved('cone', null),
  robot() {
    const g = new THREE.Group(), steel = plastic(0xb9bfc6, { metalness: 0.6, roughness: 0.4 }), teal = plastic(0x3f8f8a, { roughness: 0.6 }), cream = plastic(0xe8dfc8, { roughness: 0.6 }), rubber = plastic(0x33373c, { roughness: 0.85 }), orange = plastic(0xdc6a26, { roughness: 0.55 });
    g.add(kit('hand robot', () => {
      const m = new THREE.Group(), HUB = [-1.12, -0.24, 0.5];
      const bar = (a, b, ra, rb, mat) => m.add(along(taper(ra * U, rb * U, hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * U, mat), a, b));
      const bolt = (p, r) => { m.add(at(sph(r * U, rubber), ...V(...p).toArray())); for (const s of [-1, 1]) m.add(at(turn(size(sph(r * 0.62 * U, orange), 1, 1, 0.5), 0, 0, 0), ...V(p[0], p[1], p[2] + s * r * 0.86).toArray())); };
      // three-pronged grabber: two prongs on the ring, the third waving politely
      for (const [k, c] of [[[-0.62, 0.6, 0.4], TOP], [[-0.62, -0.78, 0.46], LOW], [[-0.95, 0.72, 0.16], [-0.5, 1.12, -0.04]]]) {
        bar(HUB, k, 0.13, 0.115, steel); bar(k, mix3(k, c, 0.93), 0.115, 0.075, steel); bolt(k, 0.15);
        m.add(at(size(sph(0.105 * U, rubber), 1, 0.8, 1), ...V(...mix3(k, c, 1.0)).add(V(-0.02, c[1] > 0 ? 0.06 : -0.06, 0)).toArray())); // rubber tips
      }
      bolt(HUB, 0.3); const cuff = [-1.42, -0.44, 0.53];
      bar(cuff, SHOULDER, 0.4, 0.62, teal); for (const [k, r, w, mat] of [[0.0, 0.41, 0.075, cream], [0.26, 0.45, 0.05, cream], [0.3, 0.45, 0.05, cream]]) { const q = ring(r * U, w * U, mat); const h = new THREE.Group(); q.rotation.x = PI / 2; h.add(q); m.add(along(h, mix3(cuff, ELBOW, k), ELBOW)); }
      const h = along(new THREE.Group(), mix3(cuff, ELBOW, 0.13), ELBOW); for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; h.add(at(sph(0.034 * U, steel), cos(a) * 0.408 * U, 0, sin(a) * 0.408 * U)); } m.add(h);
      return m;
    })); return g;
  },
  pigeons() { // no hands in there, just more pigeon
    const g = new THREE.Group(), rig = { eyes: [], pupils: [] }, coat = 0xb8935c;
    const bird = pigeon(rig, g, 1.12); bird.position.copy(V(-1.02, -0.2, 0.36)); bird.rotation.set(0.2, -PI / 2 - 0.16, 0, 'YXZ');
    g.userData.bird = bird; g.userData.home = bird.position.clone();
    // the beak clamps the near edge of the ring
    g.add(kit('hand pigeon sleeve', () => {
      const m = new THREE.Group(), cloth = plastic(coat, { roughness: 0.95 }), dark = plastic(0x54351c, { roughness: 0.6 }), horn = plastic(0x3a2618), a = [-1.42, -0.98, 0.5];
      m.add(along(taper(0.52 * U, 0.84 * U, 6 * U, cloth), mix3(a, ELBOW, 0.1), ELBOW));
      for (const [k, r, w, mat] of [[0.0, 0.52, 0.1, cloth], [0.09, 0.54, 0.12, cloth], [0.19, 0.57, 0.11, cloth], [0.32, 0.59, 0.05, dark]]) { const h = new THREE.Group(), q = ring(r * U, w * U, mat); q.rotation.x = PI / 2; h.add(q); m.add(along(h, mix3(a, ELBOW, k), ELBOW)); }
      const b = along(new THREE.Group(), mix3(a, ELBOW, 0.32), ELBOW); b.add(at(box(0.05, 0.05, 0.03, 0.008, horn), 0, 0, 0.62 * U)); m.add(b); return m;
    }));
    g.add(plumes('hand pigeon stray', () => [[-1.7, -0.62, 0.5, -0.7], [-1.62, -0.7, 0.2, -1.1], [-1.1, -1.2, 0.8, 2.2]].map(([x, y, z, a]) => ({ p: [x * U, y * U, z * U], n: [0.1, 0.2, 1], dir: [sin(a), cos(a), 0.1], L: 0.13, W: 0.022, lift: 0.01, c0: 0xaab2be, c1: 0x2c313a }))));
    return g;
  },
  dogsitter() {
    const SKIN = 0xc98f68, NAVY = 0x1c2546, g = new THREE.Group(), f = [0.155, 0.118, 0.106, 0.09], up = [-0.25, 0.9, 0.35];
    g.add(skinOf('sitter', () => [...palm(0.4), R(WRIST, 0.24, [-2.3, -0.98, 0.62], 0.25, { k: 0.12 }), ...digit(POINT, f), ...digit(THUMB, [0.19, 0.14, 0.125, 0.105]), ...digit(MIDDLE, f), ...digit(THIRD, f.map(v => v * 0.96)), ...digit(LITTLE, f.map(v => v * 0.82)),
      nail([-0.06, 0.32, 0.16], up, 0.1), nail(MIDDLE[3], [0.5, 0.75, 0.4], 0.1), nail(THIRD[3], [0.4, 0.8, 0.4], 0.095), nail(LITTLE[3], [0.1, 0.5, 0.85], 0.08), nail([-0.08, -0.31, 0.2], [-0.1, -0.35, 0.95], 0.115)],
      { cell: 0.0085, color: SKIN, paint(c, x, y, z, nx, ny, nz) { const p = [x / U, y / U, z / U]; for (const q of [TOP, LOW, POINT[1], MIDDLE[1], THIRD[1], LITTLE[1], THUMB[1]]) dye(c, 0xb0644a, 0.42 * Math.exp(-((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2) / 0.02)); } }, plastic(0xffffff, { vertexColors: true, roughness: 0.6 })));
    g.add(sleeve('sitter', 0.4, 0.5, NAVY, 0xdfe6ee, 0.18, true)); return g;
  },
  rustbucket() {
    const g = new THREE.Group(), leather = plastic(0xffffff, { vertexColors: true, roughness: 0.72 }), f = [0.19, 0.15, 0.135, 0.12], fat = pts => pts;
    g.add(skinOf('rust', () => [...palm(0.43), R(WRIST, 0.3, [-2.1, -0.86, 0.6], 0.32, { k: 0.12 }), ...digit(POINT, f), ...digit(THUMB, f.map(v => v * 1.1)), ...digit(MIDDLE, f), ...digit(THIRD, f), ...digit(LITTLE, f.map(v => v * 0.9))],
      { color: 0x7a4a28, paint(c, x, y, z, nx, ny, nz) { const n = sin(x * 31) * sin(y * 37 + 1) * sin(z * 29); dye(c, 0x4e2c16, smooth(-0.2, 0.7, n) * 0.35); dye(c, 0x9a6a40, smooth(0.5, 0.95, ny) * 0.35); } }, leather));
    g.add(kit('hand rust plates', () => {
      const m = new THREE.Group(), sea = plastic(0x2f8a7c, { roughness: 0.5 }), cream = plastic(0xe8dcba, { roughness: 0.5 }), iron = plastic(0x474d52, { metalness: 0.5, roughness: 0.55 }), bright = plastic(0xb8bec2, { metalness: 0.7, roughness: 0.4 }), a = [-1.78, -0.66, 0.57];
      m.add(along(taper(0.46 * U, 0.74 * U, 5.6 * U, sea), mix3(a, ELBOW, 0.14), ELBOW));
      for (const [k, r, w, mat] of [[0, 0.43, 0.09, cream], [0.07, 0.46, 0.09, cream], [0.15, 0.49, 0.05, iron], [0.5, 0.57, 0.05, iron]]) { const h = new THREE.Group(), q = ring(r * U, w * U, mat); q.rotation.x = PI / 2; h.add(q); m.add(along(h, mix3(a, ELBOW, k), ELBOW)); }
      for (const [k, r, n] of [[0.07, 0.545, 12], [0.24, 0.475, 14]]) { const h = along(new THREE.Group(), mix3(a, ELBOW, k), ELBOW); for (let i = 0; i < n; i++) { const t = i / n * PI * 2; h.add(at(sph(0.036 * U, bright), cos(t) * r * U, 0, sin(t) * r * U)); } m.add(h); }
      return m;
    }));
    // enamel over the back of each finger, and one plate on the hand
    g.add(skinOf('rust enamel', () => [B([-1.2, -0.05, 0.62], 0.3, 0.24, 0.24), B([-1.22, -0.3, 0.3], 0.45, 0.32, 0.3, { cut: true, k: 0.02 })], { cell: 0.0085, color: 0xe8dcba }, plastic(0xffffff, { vertexColors: true, roughness: 0.45 })),
      skinOf('rust knuckles', () => [POINT, MIDDLE, THIRD, LITTLE].map(p => B([p[1][0], p[1][1] + 0.05, p[1][2] + 0.06], 0.17, 0.15, 0.15, { k: 0.01 })), { cell: 0.0085, color: 0x2f8a7c }, plastic(0xffffff, { vertexColors: true, roughness: 0.45 })));
    return g;
  },
};
const group1 = o => { const g = new THREE.Group(); g.add(o); return g; };

// a white cartoon glove on a thin black arm
function gloved(key, band) {
  const g = new THREE.Group(), f = [0.2, 0.165, 0.155, 0.14], C = 0xf6f3ea, white = plastic(0xffffff, { vertexColors: true, roughness: 0.8 });
  g.add(skinOf('glove', () => [...palm(0.46), B([-1.62, -0.55, 0.55], 0.33, 0.33, 0.31, { k: 0.12 }), ...digit(POINT, f), ...digit(THUMB, f), ...digit(MIDDLE.map((p, i) => [p[0] - 0.04, p[1] + (i > 1 ? 0.03 : 0), p[2]]), f), ...digit(LITTLE.map(p => [p[0] + 0.02, p[1], p[2]]), f)], { color: C }, white));
  g.add(kit('hand glove darts', () => { const m = new THREE.Group(), ink = plastic(0x55555c, { roughness: 0.9 }); for (const q of [-1, 0, 1]) { const pts = [0, 1, 2, 3, 4].map(i => { const x = -0.17 + i * 0.085, y = 0.06 + q * 0.15 - x * 0.25; return V(PALM[0] + x, PALM[1] + y, PALM[2] + 0.297 * Math.sqrt(max(0, 1 - (x / 0.46) ** 2 - (y / 0.437) ** 2))); }); m.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.017 * U, 6), ink)); } return m; }));
  g.add(kit('hand glove arm ' + key, () => {
    const m = new THREE.Group(), black = plastic(0x1c1b1e, { roughness: 0.75 }), a = [-1.86, -0.7, 0.58], put = (k, r, w, c) => { const h = new THREE.Group(), q = ring(r * U, w * U, plastic(c, { roughness: 0.85 })); q.rotation.x = PI / 2; h.add(q); m.add(along(h, mix3(a, ELBOW, k), ELBOW)); };
    m.add(along(taper(0.24 * U, 0.42 * U, 5.6 * U, black), a, ELBOW)); put(0, 0.27, 0.12, C);
    if (band) { put(0.2, 0.25, 0.1, 0xf4f2ea); put(0.27, 0.255, 0.1, band); put(0.34, 0.26, 0.1, 0xf4f2ea); } return m;
  })); return g;
}
// a cuff and sleeve along the forearm, starting a way k up it
function sleeve(key, r0, r1, colour, trim, k, linked) {
  return kit('hand sleeve ' + key, () => {
    const m = new THREE.Group(), body = plastic(colour, { roughness: 0.8 }), edge = plastic(trim, { roughness: 0.6 }), a = mix3(WRIST, ELBOW, k);
    m.add(along(taper(r0 * U, (r1 + 0.1) * U, 5.6 * U, body), mix3(a, ELBOW, 0.02), ELBOW));
    const put = (q, r, w, mat, sy = 1) => { const h = new THREE.Group(), o = ring(r * U, w * U, mat); o.rotation.x = PI / 2; h.scale.y = sy; h.add(o); m.add(along(h, mix3(a, ELBOW, q), ELBOW)); };
    if (linked) { put(-0.03, r0 - 0.1, 0.07, edge, 2.4); const h = along(new THREE.Group(), mix3(a, ELBOW, -0.03), ELBOW); h.add(at(sph(0.05 * U, plastic(0xb99a5a, { metalness: 0.6, roughness: 0.4 })), 0, 0, (r0 - 0.02) * U)); m.add(h); put(0.02, r0 - 0.02, 0.06, body);
      const b = along(new THREE.Group(), mix3(a, ELBOW, 0.09), ELBOW); for (let i = 0; i < 3; i++) b.add(at(sph(0.045 * U, plastic(0x8d8473)), 0.02, -i * 0.15 * U, (r0 + 0.015) * U)); m.add(b); }
    else { put(0, r0, 0.075, edge); put(0.07, r0 + 0.01, 0.03, edge); }
    return m;
  });
}
// a flat, round-edged plate from a to b lying in the xy plane
const plate = (a, ra, b, rb, t, o) => {
  const A = a.map(v => v * U), Bq = b.map(v => v * U), d = [Bq[0] - A[0], Bq[1] - A[1], Bq[2] - A[2]], dd = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, r = max(ra, rb) * U, T = t * U;
  return { b: [min(A[0], Bq[0]) - r, min(A[1], Bq[1]) - r, min(A[2], Bq[2]) - r, max(A[0], Bq[0]) + r, max(A[1], Bq[1]) + r, max(A[2], Bq[2]) + r], ...o_(o), f(x, y, z) {
    const h = max(0, min(1, ((x - A[0]) * d[0] + (y - A[1]) * d[1] + (z - A[2]) * d[2]) / dd)), w = (ra + (rb - ra) * h) * U, tt = min(T, w * 0.9);
    return hypot(max(hypot(x - A[0] - d[0] * h, y - A[1] - d[1] * h) - w + tt, 0), z - A[2] - d[2] * h) - tt;
  } };
};
// one long bent feather: a curved vane either side of a pale quill
const feathery = () => plastic(0xffffff, { vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
function feather(pts, w, c0, c1) {
  const curve = new THREE.CatmullRomCurve3(pts.map(p => V(...p))), N = 34, M = 14, pos = [], col = [], idx = [], c = new THREE.Color(), t = new THREE.Vector3(), s = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i <= N; i++) {
    const k = i / N; curve.getPoint(k, p); curve.getTangent(k, t); s.crossVectors(Z, t).normalize(); n.crossVectors(t, s).normalize();
    const e = max(0, 1 - Math.pow(abs(k * 2 - 1), k > 0.5 ? 3.2 : 5)), wide = w * U * (0.22 + 0.9 * Math.sqrt(e)) * (1 - k * 0.32);
    for (let j = 0; j <= M; j++) {
      const a = j / M * PI * 2, u = cos(a), h = sin(a), barb = 1 + 0.035 * sin(k * 90 + (j % 7) * 2) * abs(u);
      pos.push(p.x + s.x * u * wide * barb + n.x * (h * 0.028 * U * (1.4 - abs(u)) - u * u * wide * 0.3), p.y + s.y * u * wide * barb + n.y * (h * 0.028 * U * (1.4 - abs(u)) - u * u * wide * 0.3), p.z + s.z * u * wide * barb + n.z * (h * 0.028 * U * (1.4 - abs(u)) - u * u * wide * 0.3));
      c.set(c0); dye(c, c1, max(smooth(0.6, 1, k) * 0.9, smooth(0.6, 1, abs(u)) * 0.45)); c.multiplyScalar(0.93 + 0.07 * sin(k * 90 + abs(u) * 9)); if (abs(u) < 0.13) dye(c, 0xe8cf9a, 0.8); col.push(c.r, c.g, c.b);
      if (i < N && j < M) { const q = i * (M + 1) + j; idx.push(q, q + 1, q + M + 1, q + 1, q + M + 2, q + M + 1); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

const shade = g => { g.traverse(o => { if (o.isMesh) { o.castShadow = !o.userData.fuzz; o.receiveShadow = true; } }); return g; };
export const HAND_NAMES = Object.keys(HANDS);
export const holding = species => { const g = shade((HANDS[species] ?? HANDS.cone)()), out = new THREE.Group(); g.scale.setScalar(1 / U); out.add(g); out.userData = g.userData; return out; };

// ---------------- the other hand ----------------
// PAT's: large, mauve and furry, nails done specially. Fingers point left (-x), each on its own bone.
export const FINGERS = [ // root, knuckle, tip, thickness. 0 first, 1 middle, 2 the ring finger, 3 little, 4 thumb
  { a: [1.5, 0.56, 0.02], b: [0.92, 0.84, 0.0], c: [0.3, 1.1, -0.04], r: [0.2, 0.17, 0.135] }, { a: [1.42, 0.2, 0.04], b: [0.75, 0.32, 0.02], c: [0.02, 0.4, 0], r: [0.21, 0.18, 0.14] },
  { a: [1.44, -0.16, 0.04], b: [0.78, -0.24, 0.02], c: [0.08, -0.3, 0], r: [0.2, 0.172, 0.135] }, { a: [1.56, -0.5, 0.0], b: [1.02, -0.76, -0.02], c: [0.5, -0.98, -0.05], r: [0.18, 0.145, 0.115] }, { a: [2.15, 0.62, 0.14], b: [1.72, 1.2, 0.22], c: [1.32, 1.62, 0.2], r: [0.24, 0.2, 0.155] },
];
export function patHand() {
  const HIDE = 0xdcae9e, FURRY = 0x86648e, NAIL = 0xd8432e, root = new THREE.Group(), g = new THREE.Group(); g.scale.setScalar(1 / U); root.add(g);
  const mat = plastic(0xffffff, { vertexColors: true, roughness: 0.75 });
  const geo = memo('hand pat', () => {
    const s = carve('hand pat', () => [B([2.05, 0.04, 0.02], 0.62, 0.66, 0.27), B([1.75, 0.1, 0.05], 0.4, 0.56, 0.24, { k: 0.2 }), R([2.3, 0, 0], 0.42, [3.2, -0.12, 0], 0.42, { k: 0.2 }),
      ...FINGERS.flatMap(({ a, b, c, r }, i) => [R(a, r[0], b, r[1], { k: 0.09 }), R(b, r[1], c, r[2], { k: 0.05 }), B(b, r[1] * 1.13, r[1] * 1.13, r[1] * 1.1, { k: 0.07 })])],
      { cell: 0.0095, k: 0.1 * U, color: HIDE, paint(c, x, y, z, nx, ny, nz) {
        const p = [x / U, y / U, z / U]; for (const f of FINGERS) for (const [q, w] of [[f.b, 0.5], [f.c, 0.35]]) { const e = Math.exp(-((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2) / 0.022); dye(c, 0xb8706c, w * e * 0.8); }
        for (const f of FINGERS) for (const d of [-0.06, 0, 0.06]) { const dx = f.b[0] - f.a[0], dy = f.b[1] - f.a[1], l = hypot(dx, dy), u = ((p[0] - f.b[0]) * dx + (p[1] - f.b[1]) * dy) / l, v = abs((p[0] - f.b[0]) * dy - (p[1] - f.b[1]) * dx) / l; if (z > 0) dye(c, 0x9a5f5a, smooth(0.016, 0.004, abs(u - d + v * v * 2 * Math.sign(d || 1))) * smooth(0.14, 0.08, v) * 0.6); } // knuckle creases
      } });
    // which bone moves which vertex: 0 the hand, 1 to 5 the fingers
    const n = s.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), P = s.attributes.position;
    for (let i = 0; i < n; i++) {
      const x = P.getX(i) / U, y = P.getY(i) / U; let best = 9, k = 0, w = 0;
      FINGERS.forEach(({ a, c, b }, j) => { const seg = (p, q) => { const dx = q[0] - p[0], dy = q[1] - p[1], h = max(0, min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy))); return hypot(x - p[0] - dx * h, y - p[1] - dy * h); }; const d = min(seg(a, b), seg(b, c)); if (d < best) { best = d; k = j + 1; const dx = b[0] - a[0], dy = b[1] - a[1], l = hypot(dx, dy); w = smooth(-0.12, 0.28, ((x - a[0]) * dx + (y - a[1]) * dy) / l); } });
      si[i * 4] = 0; si[i * 4 + 1] = k; sw[i * 4] = 1 - w; sw[i * 4 + 1] = w;
    }
    s.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); s.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); return s;
  });
  const mesh = new THREE.SkinnedMesh(geo, mat), base = new THREE.Bone(), bones = FINGERS.map(f => { const b = new THREE.Bone(); b.position.copy(V(...f.a)); base.add(b); return b; });
  // chipped-proof nail polish, one per bone so it goes where the finger goes
  const polish = plastic(NAIL, { roughness: 0.35, clearcoat: 1 });
  FINGERS.forEach(({ a, b, c, r }, i) => { const n = new THREE.Mesh(memo('pat nail', () => new THREE.SphereGeometry(1, 20, 14)), polish), dir = Math.atan2(c[1] - b[1], c[0] - b[0]); n.position.copy(V(c[0] - a[0] + cos(dir) * 0.02, c[1] - a[1] + sin(dir) * 0.02, c[2] - a[2] + r[2] * 0.8)); n.rotation.z = dir; n.scale.set(r[2] * 1.02 * U, r[2] * 0.72 * U, r[2] * 0.34 * U); bones[i].add(n); });
  mesh.add(base); mesh.bind(new THREE.Skeleton([base, ...bones])); mesh.frustumCulled = false; g.add(mesh);
  // fur down the arm and over the back of the hand, a lace cuff, and a wristwatch strap mark nobody mentions
  g.add(fuzzy(skinOf('pat fur', () => [R([2.42, -0.02, 0.0], 0.52, [9.4, -2.3, 0], 0.98, { k: 0.2 }), B([2.2, 0.04, 0.1], 0.5, 0.52, 0.27, { k: 0.2 })],
    { cell: 0.017, color: FURRY, paint(c, x, y, z) { dye(c, 0x5d4468, smooth(0.0, 0.7, sin(x * 40 + y * 30) * sin(z * 34 + 1)) * 0.5); dye(c, 0xb492b4, smooth(2.6, 1.8, x / U) * 0.55); } }, FUR), 0.032));
  g.add(kit('hand pat cuff', () => { const m = new THREE.Group(), A = [3.35, -0.26, 0], Z = [6.2, -1.2, 0]; for (const [k, r, w] of [[0, 0.78, 0.07], [0.05, 0.8, 0.05]]) { const h = new THREE.Group(), q = ring(r * U, w * U, lace); q.rotation.x = PI / 2; h.add(q); m.add(along(h, mix3(A, Z, k), Z)); }
    const h = along(new THREE.Group(), A, Z); for (let i = 0; i < 20; i++) { const a = i / 20 * PI * 2; h.add(at(turn(size(sph(0.14 * U, lace), 1, 0.75, 0.28), 0, -a + PI / 2, 0), cos(a) * 0.88 * U, 0.03 * U, sin(a) * 0.88 * U)); } for (let i = 0; i < 24; i++) { const a = i / 24 * PI * 2; h.add(at(sph(0.042 * U, plastic(0xf4e9dc, { roughness: 0.4 })), cos(a) * 0.8 * U, -0.13 * U, sin(a) * 0.8 * U)); } m.add(h); return m; }));
  shade(root); return { root, bones };
}

// ---------------- rings, in the order they get used ----------------
export const RINGS = ['gold', 'onion', 'nut', 'doughnut'];
export function ringModel(kind) {
  return kit('hand ring ' + kind, () => {
    const g = new THREE.Group(), o = new THREE.Group(); o.rotation.y = PI / 2; g.add(o); const T = (r, t, c, op = {}, a = 14, b = 44) => new THREE.Mesh(new THREE.TorusGeometry(r, t, a, b), plastic(c, op));
    if (kind === 'gold') {
      const gold = plastic(0xf0b22c, { metalness: 0.55, roughness: 0.35 }); o.add(size(T(RING - 0.005, 0.05, 0xf0b22c, { metalness: 0.55, roughness: 0.35 }), 1, 1, 1.5));
      const face = grp(o), s = grp(face, 0, RING + 0.05, 0); face.rotation.z = PI / 2 - 0.25; s.add(size(sph(0.07, gold), 1.1, 0.6, 1.1)); // the stone is not a real one
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), plastic(0xd2ecee, { roughness: 0.35, flatShading: true, emissive: 0x3a5a5c })); s.add(at(size(gem, 1, 0.85, 1), 0, 0.09, 0)); for (let i = 0; i < 4; i++) s.add(at(sph(0.022, gold), cos(i * PI / 2 + 0.78) * 0.085, 0.07, sin(i * PI / 2 + 0.78) * 0.085));
    } else if (kind === 'onion') { o.add(size(T(RING + 0.01, 0.066, 0xc98a3c, { roughness: 0.95 }), 1, 1, 1.3)); for (let i = 0; i < 26; i++) { const a = i * 2.4, b = i * 1.7; o.add(at(sph(0.022 + (i % 3) * 0.008, plastic(i % 2 ? 0xe0a850 : 0xb07430, { roughness: 1 })), cos(a) * (RING + 0.01 + cos(b) * 0.055), sin(a) * (RING + 0.01 + cos(b) * 0.055), sin(b) * 0.08)); } }
    else if (kind === 'nut') { const s = new THREE.Shape(), h = new THREE.Path(); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; i ? s.lineTo(cos(a) * 0.37, sin(a) * 0.37) : s.moveTo(0.37, 0); } h.absarc(0, 0, 0.225, 0, PI * 2, true); s.holes.push(h); o.add(new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.025, bevelSegments: 2, curveSegments: 24 }).translate(0, 0, -0.07), plastic(0x9aa0a4, { metalness: 0.5, roughness: 0.5 }))); }
    else { o.add(size(T(RING + 0.045, 0.105, 0xc98f4e, { roughness: 0.95 }), 1, 1, 1.1)); const ice = size(T(RING + 0.045, 0.104, 0xe889a4, { roughness: 0.6 }), 1.01, 1.01, 0.9); o.add(at(ice, 0, 0, 0.04)); for (let i = 0; i < 26; i++) { const a = i * 2.4, r = RING + 0.045 + ((i * 7) % 5 - 2) * 0.022; o.add(at(turn(size(sph(0.014, plastic([0xf6f0e4, 0xf0c040, 0x4f9a9a, 0x8a5ab0][i % 4])), 1, 2.2, 1), 0, 0, i * 1.3), cos(a) * r, sin(a) * r, 0.142)); } }
    return g;
  });
}
