import * as THREE from 'three';
import { G } from './game.js';
import { plastic, smoke } from './fx.js';
import { at, grp, both, smooth, memo, kit, ball, rod, dye, blob, sph, taper, lathe, box, ring, bead, turn, size, sole, addEyes, biped, finish, detail, field, skinAt } from './characters.js';

// Two of our own: the Dogsitter and Rustbucket. characters.js imports this file and this file imports its
// helpers back, so nothing at the top level here may use them: only inside the functions.

const { sin, cos, abs, min, max, sqrt, exp, PI } = Math;

// ---------------- Panels: cloth and plate cut to fit the body underneath ----------------
// hit(u, v) gives a point on a surface and its outward direction. The panel floats `off` above it and its rim
// tucks back in, so it has real thickness. uv.x holds the distance to the nearest edge, for worn paint.
const panel = (key, m, hit, { off = 0.012, U = 8, V = 8, color = 0xffffff } = {}) => new THREE.Mesh(memo('panel ' + key, () => {
  const steps = n => [[0, -0.4], [0, 0.6], [0.035, 1], ...Array.from({ length: n - 1 }, (_, i) => [(i + 1) / n, 1]), [0.965, 1], [1, 0.6], [1, -0.4]];
  const us = steps(U), vs = steps(V), W = us.length, H = vs.length, base = vs.map(([v]) => us.map(([u]) => hit(u, v)));
  const pos = [], uv = [], col = [], idx = [], c = new THREE.Color(color), far = (a, b) => Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]);
  base.forEach((row, j) => row.forEach((b, i) => {
    const h = min(us[i][1], vs[j][1]) * off;
    pos.push(...b.p.map((q, k) => q + b.n[k] * h)); col.push(c.r, c.g, c.b);
    uv.push(min(far(b, row[0]), far(b, row[W - 1]), far(b, base[0][i]), far(b, base[H - 1][i])), 0);
    if (i < W - 1 && j < H - 1) { const a = j * W + i; idx.push(a, a + 1, a + W, a + 1, a + W + 1, a + W); }
  }));
  const g = new THREE.BufferGeometry();
  for (const [k, a, n] of [['position', pos, 3], ['color', col, 3], ['uv', uv, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  g.setIndex(idx); g.computeVertexNormals();
  const mid = (H >> 1) * W + (W >> 1), n = g.attributes.normal, b = base[H >> 1][W >> 1].n;
  if (n.getX(mid) * b[0] + n.getY(mid) * b[1] + n.getZ(mid) * b[2] < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}), m);
// pressed on from the front: x between left(v) and right(v), y from y0 up to y1
const front = (f, y0, y1, left, right) => (u, v) => {
  const l = left(v), x = l + (right(v) - l) * u, y = y0 + (y1 - y0) * v, e = 0.004;
  let z = -0.5; for (let i = 0; i < 50; i++) { const d = f(x, y, z); if (d < 0.0008) break; z += d * 0.8; }
  const n = new THREE.Vector3(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize();
  return { p: [x, y, z], n: n.toArray() };
};
// wrapped round an upright axis: angles from a0 to a1 (0 is the front, positive to +x), corners rounded off
const round = (f, a0, a1, y0, y1, corner = 0.12, cx = 0, cz = 0) => (u, v) => {
  const w = max(0, (abs(v * 2 - 1) - 0.7) / 0.3), t = 0.5 + (u - 0.5) * (1 - corner * (1 - sqrt(max(0, 1 - w * w))));
  return skinAt(f, PI - (a0 + (a1 - a0) * t), y0 + (y1 - y0) * v, cx, cz) ?? { p: [cx, y0 + (y1 - y0) * v, cz], n: [0, 0, -1] };
};
const studs = (g, hit, spots, off, r, m) => { for (const [u, v] of spots) { const h = hit(u, v); g.add(at(bead(r, m), ...h.p.map((q, k) => q + h.n[k] * off))); } };

// ---------------- The Dogsitter ----------------
// A professional of some kind, in a midnight-blue double-breasted suit. He is minding the dog. The dog is having the best day of its life.
// Landmarks: ankle .09, knee .48, hip .90, waist 1.06, shoulder 1.40, chin 1.49, crown 1.78. Fingertips reach mid-thigh.
export function dogsitter() {
  const NAVY = 0x1c2546, SHIRT = 0xdfe6ee, SKIN = 0xc98f68, HAIR = 0x1f1b1c, WINE = 0x7d2036;
  const wool = detail('sitter wool', { roughness: 0.8, sheen: 0.35, sheenColor: 0x5a6da8, sheenRoughness: 0.6 }, // herringbone
    'float q = (p.y + abs(fract(p.x * 34.) - 0.5) * 0.05) * 620.; return 0.00028 * sin(q) * seen(fwidth(q) * 0.5) + 0.0022 * fbm(p * vec3(20., 15., 20.));',
    'float q = (p.y + abs(fract(p.x * 34.) - 0.5) * 0.05) * 620.; col *= 1. + 0.09 * sin(q) * seen(fwidth(q) * 0.7); col *= 0.86 + 0.24 * fbm(p * 12.);');
  const skin = detail('sitter skin', { roughness: 0.58, clearcoat: 0.12, clearcoatRoughness: 0.5 }, 'return 0.0007 * fbm(p * 190.);', 'col *= 0.93 + 0.13 * fbm(p * 60.);');
  // combed straight back, silver running through it
  const hair = detail('sitter hair', { roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35 },
    'float q = atan(p.x, p.y + 0.03) * 34. + 1.5 * vn(p * 14.); float b = 1. - smoothstep(0.06, 0.11, p.z); return b * (0.0018 * sin(q) * seen(fwidth(q) * 0.5) + 0.0007 * sin(q * 4.3) * seen(fwidth(q) * 2.2));',
    'float a = atan(abs(p.x), p.y + 0.03), q = a * 34. + 1.5 * vn(p * 14.); float s = smoothstep(0.7, 1.15, a) * (1. - smoothstep(0.03, 0.085, p.z)) * (0.35 + 0.65 * smoothstep(0.3, 0.7, vn(vec3(a * 26., p.z * 9., 3.)))); col = mix(col, vec3(0.36, 0.365, 0.39), s * 0.9); col *= 0.85 + 0.3 * vn(p * vec3(160., 160., 12.));');
  const silk = detail('sitter silk', { roughness: 0.42, sheen: 0.5, sheenColor: 0xffb0b8 }, 'return 0.;', // a small lattice of gold dots
    'vec2 q = vec2(p.x + p.y, p.x - p.y) * 62., c = fract(q) - 0.5; col = mix(col, vec3(0.62, 0.42, 0.13), (1. - smoothstep(0.17, 0.25, length(c))) * seen(fwidth(q.x)));');
  const linen = plastic(SHIRT, { roughness: 0.7, vertexColors: true }), cotton = plastic(SHIRT, { roughness: 0.7 });
  const tache = plastic(0xffffff, { vertexColors: true, roughness: 0.7 });
  const leather = plastic(0x3a1a12, { roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.2 }), welt = plastic(0x140c0a, { roughness: 0.7 });
  const horn = plastic(0x8d8473, { roughness: 0.38, clearcoat: 0.8 }), lead = plastic(0xc4472a, { roughness: 0.6 }), brass = plastic(0xb99a5a, { metalness: 0.85, roughness: 0.35 });
  const steel = plastic(0x9aa0a8, { metalness: 0.85, roughness: 0.35 }), gunsteel = plastic(0x4a4f58, { metalness: 0.8, roughness: 0.42 }), walnut = plastic(0x5e3218, { roughness: 0.5, clearcoat: 0.5 });
  const HIP = 0.9, THIGH = 0.42, SHIN = 0.39, SHO = 1.378, UPPER = 0.3, FORE = 0.25;
  let leash, held, stowed; const spare = new THREE.Vector3();
  const rig = biped({
    hipY: HIP, hipX: 0.088, thigh: THIGH, shin: SHIN, shoulderY: SHO, shoulderX: 0.186, shoulderZ: 0.005, upper: UPPER, fore: FORE, armBase: 0.02, elbow: 0.2, splay: 0.1, pump: 0.7,
    thighPart: s => blob('sitter thigh' + s, () => [rod(0, 0.0, 0, 0.087, 0, -THIGH, 0, 0.069), ball(0, -0.06, 0.02, 0.083, 0.13, 0.083), rod(0, -0.12, -0.076, 0.009, 0, -THIGH, -0.065, 0.008, { k: 0.02 })], { cell: 0.016, color: NAVY }, wool),
    shinPart: () => blob('sitter shin', () => [rod(0, 0, 0, 0.07, 0, -0.33, 0.004, 0.06), ball(0, -0.13, 0.025, 0.062, 0.12, 0.062), rod(0, 0, -0.066, 0.008, 0, -0.33, -0.056, 0.008, { k: 0.02 }), ball(0, -0.42, 0, 0.12, 0.057, 0.13, { cut: true, k: 0.012 })], { cell: 0.0145, color: NAVY }, wool),
    foot: () => kit('sitter shoe', () => {
      const g = new THREE.Group();
      g.add(blob('sitter shoe', () => [rod(0, 0.03, 0.012, 0.034, 0, -0.03, 0.02, 0.04, { c: 0x201c2c }), ball(0, -0.045, 0.034, 0.041, 0.042, 0.045, { k: 0.03 }), rod(0, -0.032, -0.02, 0.04, 0, -0.056, -0.12, 0.034), ball(0, -0.06, -0.155, 0.043, 0.026, 0.052, { k: 0.05 })], { cell: 0.0115, color: 0xffffff }, leather));
      g.add(at(sole(0.098, 0.02, 0.285, welt), 0, -0.08, -0.062), at(box(0.074, 0.03, 0.075, 0.01, welt), 0, -0.075, 0.04));
      for (let i = 0; i < 4; i++) g.add(at(turn(taper(0.0035, 0.0035, 0.034, welt), 0.2, 0, PI / 2), -0.017, -0.004 - i * 0.0085, -0.052 - i * 0.019));
      return g;
    }),
    upperPart: s => blob('sitter upper' + s, () => [rod(0, -0.004, 0, 0.061, 0, -UPPER, 0, 0.0515), ball(s * -0.004, -0.03, 0, 0.064, 0.09, 0.069)], { cell: 0.0145, color: NAVY }, wool),
    forePart: s => {
      const g = new THREE.Group();
      g.add(blob('sitter fore', () => [rod(0, 0, 0, 0.0515, 0, -0.205, 0, 0.043), ball(0, -0.275, 0, 0.08, 0.055, 0.08, { cut: true, k: 0.01 })], { cell: 0.013, color: NAVY }, wool));
      g.add(kit('sitter cuff' + s, () => {
        const c = new THREE.Group(); c.add(at(lathe('sitter cuff', [[0.03, -0.03], [0.037, -0.03], [0.0385, -0.026], [0.0385, 0.03]], cotton, 24), 0, -0.217, 0), at(size(bead(0.007, brass), 0.7, 1, 1), s * 0.039, -0.234, 0));
        for (let i = 0; i < 3; i++) c.add(at(size(bead(0.0065, horn), 1, 1, 0.6), s * 0.016, -0.2 + i * 0.022, 0.042 + i * 0.0007));
        return c;
      }));
      return g;
    },
    hand: s => { // palm faces the leg, thumb forward
      const g = new THREE.Group();
      if (s < 0) {
        g.add(blob('sitter hand', () => [rod(0, 0.03, 0, 0.026, 0, -0.02, 0, 0.027), ball(0, -0.055, 0, 0.02, 0.046, 0.041, { k: 0.03 }),
          ...[-1.5, -0.5, 0.5, 1.5].flatMap(i => { const z = i * 0.0212, l = 0.012 * (abs(i + 0.5) + (i > 1 ? 0.6 : 0)); return [rod(0, -0.085, z, 0.0112, 0.008, -0.13 + l, z * 1.12, 0.0102, { k: 0.006 }), rod(0.008, -0.13 + l, z * 1.12, 0.0102, 0.03, -0.163 + l, z * 1.1, 0.0088, { k: 0.004 })]; }),
          rod(0.004, -0.03, -0.028, 0.017, 0.012, -0.075, -0.054, 0.0135, { k: 0.025 }), rod(0.012, -0.075, -0.054, 0.0135, 0.021, -0.107, -0.054, 0.0105, { k: 0.01 })],
        { cell: 0.0074, k: 0.03, color: SKIN, paint(c, x, y) { dye(c, 0xb06a4c, smooth(-0.11, -0.17, y) * 0.35); } }, skin));
        g.add(at(turn(ring(0.034, 0.008, lead), PI / 2 + 0.2), 0, 0.004, 0));
        // the lead: looped on, clip dangling, dog nowhere near the other end
        leash = grp(g, -0.034, 0, 0.01); leash.sway = new THREE.Euler();
        const up = new THREE.Quaternion(), own = new THREE.Quaternion();
        leash.updateMatrixWorld = function (force) { // hangs straight down whatever the arm is doing
          rig.root.matrixWorld.decompose(spare, own, spare); g.matrixWorld.decompose(spare, up, spare);
          this.quaternion.copy(up.invert()).multiply(own).multiply(up.setFromEuler(this.sway));
          THREE.Group.prototype.updateMatrixWorld.call(this, true);
        };
        leash.add(kit('sitter lead', () => {
          const l = new THREE.Group(), path = new THREE.CatmullRomCurve3([[0, 0, 0], [-0.03, -0.08, 0.01], [-0.034, -0.24, 0.02], [-0.01, -0.33, 0.018], [0.012, -0.27, 0.014], [0.006, -0.17, 0.02], [-0.02, -0.15, 0.03], [-0.032, -0.24, 0.034]].map(p => new THREE.Vector3(...p)));
          l.add(new THREE.Mesh(new THREE.TubeGeometry(path, 40, 0.0065, 7), lead), at(sph(0.0095, brass), -0.032, -0.245, 0.034), at(turn(size(ring(0.014, 0.004, brass), 0.75, 1.2, 1), 0, 0.5), -0.032, -0.268, 0.034));
          return l;
        }));
        return g;
      }
      // right hand: a proper grip. Barrel carries on down from the forearm, three fingers round the walnut, one finger along the frame
      held = kit('sitter pistol', () => {
        const p = new THREE.Group(), X = -0.012;
        p.add(at(box(0.025, 0.178, 0.03, 0.006, gunsteel), X, -0.122, -0.06), at(box(0.023, 0.142, 0.018, 0.005, steel), X, -0.115, -0.038)); // slide, frame
        p.add(at(turn(box(0.025, 0.036, 0.098, 0.01, walnut), -0.24), X, -0.066, 0.012));                                                      // grip
        p.add(at(turn(box(0.026, 0.038, 0.01, 0.003, steel), -0.24), X, -0.054, 0.06));                                                       // its butt plate
        p.add(at(turn(ring(0.019, 0.0035, steel), 0, PI / 2), X, -0.108, -0.013), at(turn(taper(0.003, 0.0025, 0.016, gunsteel), -1.9), X, -0.1, -0.028)); // guard, trigger
        p.add(at(turn(lathe('sitter muzzle', [[0, 0], [0.0055, 0], [0.0085, 0], [0.0085, 0.012]], gunsteel, 16)), X, -0.214, -0.062), at(box(0.005, 0.009, 0.007, 0.002, steel), X, -0.2, -0.077), at(box(0.016, 0.008, 0.008, 0.002, steel), X, -0.04, -0.077));
        for (let i = 0; i < 5; i++) p.add(at(box(0.027, 0.0025, 0.022, 0.001, steel), X, -0.046 - i * 0.007, -0.061)); // slide serrations
        return p;
      });
      // both hands on the handlebars when he rides: the pistol goes in the bag
      const palm = grp(g); palm.add(held);
      palm.updateMatrixWorld = function (force) { const riding = G.player?.rig === rig && !!G.player.vehicle; this.visible = !riding; if (stowed) stowed.visible = riding; THREE.Group.prototype.updateMatrixWorld.call(this, force); };
      g.add(blob('sitter fist', () => [rod(0, 0.03, 0, 0.026, 0, -0.015, 0.002, 0.027), ball(0.012, -0.05, 0.006, 0.021, 0.042, 0.042, { k: 0.03 }), ball(-0.002, -0.03, -0.012, 0.022, 0.024, 0.026, { k: 0.02 }),
        ...[-0.002, 0.019, 0.039].flatMap((z, i) => { const y = 0.004 * i; return [rod(0.016, -0.076 + y, z, 0.0125, 0.008, -0.098 + y, z, 0.0118, { k: 0.01 }), rod(0.008, -0.098 + y, z, 0.0118, -0.026, -0.094 + y, z, 0.0112, { k: 0.007 }), rod(-0.026, -0.094 + y, z, 0.0112, -0.032, -0.07 + y, z, 0.0095, { k: 0.007 })]; }),
        rod(0.016, -0.072, -0.026, 0.0125, 0.013, -0.112, -0.034, 0.0112, { k: 0.012 }), rod(0.013, -0.112, -0.034, 0.0112, 0.008, -0.146, -0.037, 0.0092, { k: 0.008 }),
        rod(-0.012, -0.022, -0.022, 0.0165, -0.03, -0.052, -0.04, 0.0128, { k: 0.018 }), rod(-0.03, -0.052, -0.04, 0.0128, -0.03, -0.086, -0.045, 0.0105, { k: 0.008 })],
      { cell: 0.0078, k: 0.025, color: SKIN }, skin));
      return g;
    },
    extra({ t, dt, run, air, phase, step }) {
      rig.head.rotation.x = step * 0.025 + air * 0.1;
      const k = 1 - exp(-9 * dt);
      leash.sway.x += (-run * 0.8 + sin(phase + 0.6) * 0.45 * run - air * 0.5 + sin(t * 1.6) * 0.05 - leash.sway.x) * k; leash.sway.z += (-0.05 - air * 0.5 + sin(phase * 2) * 0.15 * run - leash.sway.z) * k;
      rig.pet?.trot(t, run); // clones have no dog
      if (rig.pet && G.player?.rig === rig) { rig.pet.position.x += G.player.vel.x * dt; rig.pet.position.z += G.player.vel.z * dt; } // keep pace, so he stays at heel in a sprint
    },
  });
  const m = rig.model;
  const coat = [ball(0, 1.27, 0.002, 0.168, 0.175, 0.115), ...both(s => rod(0, 1.42, 0.012, 0.05, s * 0.172, 1.394, 0.005, 0.064, { k: 0.08 })), ball(0, 1.07, 0, 0.135, 0.15, 0.103), rod(0, 0.93, 0.004, 0.128, 0, 0.72, 0.006, 0.137, { k: 0.1 }), ...both(s => ball(s * 0.05, 0.8, 0.004, 0.139, 0.2, 0.132, { k: 0.1 }))];
  const F = field(coat);
  m.add(blob('sitter coat', () => [...coat, ball(0, 0.06, 0, 0.7, 0.7, 0.7, { cut: true, k: 0.022 }), ball(0, 1.5, -0.012, 0.062, 0.065, 0.06, { cut: true, k: 0.015 })], { cell: 0.0155, color: NAVY }, wool));
  m.add(blob('sitter seat', () => [ball(0, 0.86, 0.004, 0.138, 0.115, 0.104)], { cell: 0.018, color: NAVY }, wool));
  m.add(kit('sitter front', () => {
    const g = new THREE.Group(), lerp = (a, b, v) => a + (b - a) * v, BUTTON = 1.115, TOP = 1.44, vee = v => 0.004 + 0.056 * Math.pow(v, 0.9);
    g.add(panel('sitter shirt', linen, front(F, BUTTON - 0.01, TOP - 0.012, v => -vee(v) - 0.01, v => vee(v) + 0.01), { off: 0.003, V: 12 }));
    g.add(panel('sitter tie', silk, front(F, BUTTON - 0.005, 1.418, v => -lerp(0.026, 0.013, v), v => lerp(0.026, 0.013, v)), { off: 0.01, U: 5, V: 12, color: WINE }));
    // the wrap: his left side laps over his right, straight down from the button point
    g.add(panel('sitter wrap', wool, front(F, 0.756, BUTTON + 0.006, v => -0.09, v => lerp(0.082, 0.05, v)), { off: 0.013, U: 8, V: 12, color: NAVY }));
    for (const s of [-1, 1]) {
      const inner = v => s * (vee(v) + 0.001), outer = v => s * (v < 0.66 ? lerp(0.022, 0.128, Math.pow(v / 0.66, 0.85)) : lerp(0.098, 0.074, (v - 0.66) / 0.34));
      g.add(panel('sitter lapel' + s, wool, front(F, BUTTON - 0.004, TOP - 0.01, inner, outer), { off: 0.016, U: 6, V: 18, color: 0x232e58 }));
      const flap = front(F, 0.905, 0.95, () => s * 0.095, () => s * 0.158); g.add(panel('sitter flap' + s, wool, flap, { off: 0.011, U: 5, V: 4, color: 0x222c54 }));
      for (const [x, y] of [[0.052, 1.075], [0.054, 0.985], [0.092, 1.17]]) { const h = front(F, y, y, () => s * x, () => s * x)(0, 0); const b = at(size(bead(0.0125, horn), 1, 1, 0.5), h.p[0] + h.n[0] * 0.015, y, h.p[2] + h.n[2] * 0.016); g.add(b); }
      const wing = at(turn(size(sph(0.05, cotton), 0.72, 0.62, 0.16), 0.5, -s * 0.55, s * 0.6), s * 0.034, 1.446, -0.066); g.add(wing);
    }
    // a silk square with two points up
    g.add(panel('sitter welt', wool, front(F, 1.262, 1.282, () => -0.146, () => -0.092), { off: 0.009, U: 4, V: 3, color: 0x222c54 }));
    for (const [x, h, w] of [[-0.128, 0.034, 0.013], [-0.109, 0.04, 0.015]]) g.add(panel('sitter square' + x, silk, front(F, 1.278, 1.28 + h, v => x - w * (1 - v), v => x + w * (1 - v) + 0.001), { off: 0.008, U: 4, V: 4, color: 0xd8d2c4 }));
    g.add(at(turn(lathe('sitter collar', [[0.056, 0], [0.066, 0.002], [0.063, 0.05], [0.058, 0.052], [0.054, 0.046]], cotton), -0.12), 0, 1.418, 0.0));
    g.add(at(turn(size(ring(0.068, 0.017, plastic(NAVY, { roughness: 0.8 }), PI * 1.15), 1, 1, 1.5), PI / 2 + 0.2, 0, -PI * 0.075), 0, 1.432, 0.01));
    return g;
  }));
  m.add(blob('sitter knot', () => [ball(0, 1.437, -0.078, 0.02, 0.017, 0.013), ball(0, 1.422, -0.086, 0.013, 0.013, 0.01)], { cell: 0.007, k: 0.02, color: WINE }, silk));
  m.add(blob('sitter neck', () => [rod(0, 1.39, 0.012, 0.056, 0, 1.53, 0.0, 0.051), rod(0, 1.43, -0.04, 0.014, 0, 1.49, -0.043, 0.013, { k: 0.03 })], { cell: 0.013, color: SKIN }, skin));
  // the dog's bag, slung across his back. This is the side you mostly see him from.
  const hide = plastic(0xb06a34, { roughness: 0.5, clearcoat: 0.4, clearcoatRoughness: 0.4 }), strap = plastic(0x6b3a1e, { roughness: 0.55 }), quilt = plastic(0xffffff, { vertexColors: true, roughness: 0.85 });
  m.add(panel('sitter strap', plastic(0xffffff, { vertexColors: true, roughness: 0.55 }), (u, v) => {
    const a = PI / 2 + v * PI * 2, up = cos(a) > 0 ? [0.52, 0.854] : [0.673, 0.74], k = cos(a), w = (u - 0.5) * 0.044, c = [up[1] * w, 1.17 - up[0] * w], d = [up[0] * k, up[1] * k, sin(a)];
    let r = 0.02; for (let i = 0; i < 60; i++) { const f = F(c[0] + d[0] * r, c[1] + d[1] * r, d[2] * r); if (f > -0.0006) break; r -= f * 0.8; }
    const p = [c[0] + d[0] * r, c[1] + d[1] * r, d[2] * r], e = 0.004, n = new THREE.Vector3(F(p[0] + e, p[1], p[2]) - F(p[0] - e, p[1], p[2]), F(p[0], p[1] + e, p[2]) - F(p[0], p[1] - e, p[2]), F(p[0], p[1], p[2] + e) - F(p[0], p[1], p[2] - e)).normalize();
    return { p, n: n.toArray() };
  }, { off: 0.024, U: 3, V: 72, color: 0x7a4322 }));
  const bag = grp(m, 0, 1.185, 0.162); bag.rotation.set(0.05, 0, -0.16);
  bag.add(kit('sitter bag', () => {
    const g = new THREE.Group(), cream = plastic(0xf3ead2, { roughness: 0.7 }), tennis = plastic(0xc9dc3a, { roughness: 0.9 }), mustard = plastic(0xe0a02c, { roughness: 0.9 }), stripe = plastic(0xb8432f, { roughness: 0.9 });
    g.add(at(box(0.25, 0.2, 0.09, 0.03, hide), 0, 0, 0), at(box(0.262, 0.115, 0.1, 0.03, strap), 0, 0.055, 0.004)); // body and flap
    for (const s of [-1, 1]) g.add(at(box(0.024, 0.15, 0.008, 0.003, strap), s * 0.078, -0.03, 0.051), at(turn(size(ring(0.016, 0.004, brass), 1, 0.8, 1), 0), s * 0.078, -0.022, 0.057));
    // a paw print on the flap
    g.add(at(size(sph(0.026, cream), 1.1, 0.85, 0.28), 0, 0.032, 0.054)); for (const [x, y] of [[-0.031, 0.058], [-0.011, 0.074], [0.011, 0.074], [0.031, 0.058]]) g.add(at(size(sph(0.0115, cream), 0.9, 1.15, 0.5), x, y, 0.054));
    // his blanket, rolled up in the same stripes as his jumper
    for (let i = 0; i < 7; i++) g.add(at(turn(taper(0.043, 0.043, 0.0445, i % 2 ? stripe : mustard), 0, 0, PI / 2), 0.1553 - i * 0.0443, -0.135, 0.0));
    for (const s of [-1, 1]) g.add(at(turn(ring(0.045, 0.006, strap), 0, PI / 2), s * 0.078, -0.135, 0));
    // a bone as long as the dog, and the ball
    const bone = at(turn(new THREE.Group(), 0, 0, 0.5), -0.045, 0.14, -0.005); bone.add(at(taper(0.0165, 0.0165, 0.2, cream), 0, 0.08, 0)); for (const s of [-1, 1]) bone.add(at(sph(0.026, cream), s * 0.02, 0.09, 0)); g.add(bone);
    g.add(at(box(0.05, 0.075, 0.07, 0.015, strap), -0.143, -0.035, 0), at(sph(0.034, tennis), -0.146, 0.022, 0));
    return g;
  }));
  stowed = grp(bag, 0.098, 0.2, 0.0); stowed.rotation.z = -0.25; stowed.visible = false; stowed.add(held.clone());
  // the vent at the back flies up as he runs
  rig.tails = both(s => {
    const p = grp(m, 0, 0.93, 0.1), hit = round(F, PI - s * 0.02, PI - s * 1.0, 0.762, 0.93, 0.05); // cut to the coat, then moved onto the hinge
    p.add(panel('sitter vent' + s, wool, (u, v) => { const h = hit(u, v), d = 0.009 * smooth(0.72, 1, v); return { p: [h.p[0] - h.n[0] * d, h.p[1] - 0.93, h.p[2] - 0.1 - h.n[2] * d], n: h.n }; }, { off: 0.008, U: 10, V: 8, color: NAVY })); return p;
  });

  // ---- head: long jaw, high cheekbones, heavy lids, a nose that has been broken once ----
  const head = at(rig.head, 0, 1.615, -0.012);
  head.add(blob('sitter head', () => [ball(0, 0.055, 0.018, 0.092, 0.1, 0.108), ball(0, -0.008, -0.02, 0.081, 0.105, 0.083), rod(0, -0.06, -0.022, 0.058, 0, -0.108, -0.052, 0.036, { k: 0.05 }),
    ...both(s => rod(s * 0.056, -0.055, 0.004, 0.02, s * 0.018, -0.118, -0.06, 0.016, { k: 0.04 })), ball(0, -0.12, -0.078, 0.022, 0.017, 0.015, { k: 0.025 }),
    ...both(s => ball(s * 0.056, -0.006, -0.072, 0.026, 0.017, 0.022, { k: 0.035 })), ...both(s => ball(s * 0.039, 0.028, -0.117, 0.027, 0.018, 0.02, { cut: true, k: 0.03 })),
    ...both(s => rod(s * 0.012, 0.052, -0.098, 0.011, s * 0.06, 0.056, -0.08, 0.01, { k: 0.025 })),
    rod(0, 0.036, -0.1, 0.0095, 0.002, 0.012, -0.118, 0.0125, { k: 0.018 }), rod(0.002, 0.012, -0.118, 0.0125, 0, -0.024, -0.133, 0.0135, { k: 0.014 }), ...both(s => ball(s * 0.0125, -0.028, -0.118, 0.0105, 0.009, 0.012, { k: 0.01 })),
    ball(0, -0.066, -0.098, 0.026, 0.007, 0.012, { k: 0.018, c: 0xc0805e }), ball(0, -0.082, -0.096, 0.021, 0.008, 0.012, { k: 0.016, c: 0xc68b66 }), rod(-0.022, -0.0735, -0.113, 0.0022, 0.024, -0.072, -0.113, 0.0022, { cut: true, k: 0.005, c: 0x9a5c46 }),
    ...both(s => ball(s * 0.094, 0.004, 0.016, 0.0125, 0.034, 0.021, { k: 0.012 })), ...both(s => ball(s * 0.106, 0.007, 0.011, 0.008, 0.02, 0.011, { cut: true, k: 0.01 }))],
  { cell: 0.0098, k: 0.05, color: SKIN, paint(c, x, y, z) {
    dye(c, 0xb4684c, smooth(0.035, 0.0, Math.hypot(x, y + 0.026, z + 0.128)) * 0.45);                      // nose
    dye(c, 0x9a5f45, smooth(0.034, 0.012, Math.hypot(abs(x) - 0.039, y - 0.026, z + 0.09)) * 0.55);          // tired eyes
    dye(c, 0xa86c4c, smooth(0.03, 0.0, Math.hypot(abs(x) - 0.06, (y + 0.05) * 0.7, z + 0.06)) * 0.45);        // hollow cheeks
  } }, skin));
  addEyes(rig, { r: 0.0235, x: 0.0385, y: 0.0255, z: -0.0835, yaw: 0.16, iris: 0x54789a, brow: null });
  for (const s of [-1, 1]) {
    const lid = at(turn(new THREE.Mesh(memo('sitter lid', () => new THREE.SphereGeometry(0.0296, 22, 12, 0, PI * 2, 0, 1.3)), plastic(0xb57d59, { roughness: 0.62 })), -0.2, 0, -s * 0.12), s * 0.0385, 0.0258, -0.0835); head.add(lid);
    const brow = grp(head, s * 0.039, 0.0565, -0.103); brow.rotation.z = PI / 2; brow.userData.y = brow.position.y; rig.brows.push(brow); // the game tilts brows from a quarter turn
    brow.add(turn(blob('sitter brow' + s, () => [rod(s * -0.024, -0.003, -0.001, 0.0062, s * 0.006, 0.005, 0.002, 0.0066), rod(s * 0.006, 0.005, 0.002, 0.0066, s * 0.029, 0.0, 0.017, 0.0045)], { cell: 0.0042, k: 0.01, color: 0x2a2323 }, tache), 0, 0, -PI / 2));
  }
  head.add(blob('sitter moustache', () => both(s => [rod(s * 0.003, -0.049, -0.1185, 0.0042, s * 0.022, -0.053, -0.1125, 0.0048), rod(s * 0.022, -0.053, -0.1125, 0.0048, s * 0.04, -0.06, -0.0985, 0.0031)]).flat(), { cell: 0.0036, k: 0.004, color: 0x241d1d }, tache));
  head.add(blob('sitter hair', () => [ball(0, 0.072, 0.026, 0.1, 0.099, 0.115), rod(-0.03, 0.132, -0.056, 0.022, 0.034, 0.132, -0.056, 0.022, { k: 0.05 }), ball(0, 0.0, 0.07, 0.083, 0.085, 0.064), ball(0, -0.06, 0.082, 0.055, 0.045, 0.036, { k: 0.05 }),
    ball(0, -0.012, -0.108, 0.13, 0.138, 0.1, { cut: true, k: 0.018 }), ...both(s => ball(s * 0.1, -0.035, 0.0, 0.03, 0.074, 0.04, { cut: true, k: 0.014 })), ...both(s => rod(s * 0.091, 0.055, -0.012, 0.009, s * 0.09, 0.002, -0.014, 0.005, { k: 0.02 }))],
  { cell: 0.0108, k: 0.045, color: HAIR }, hair));
  rig.pet = sausage();
  return finish(rig, 'the dogsitter');
}

// Biscuit: a dachshund in a knitted jumper. All enthusiasm, no thoughts.
function sausage() {
  const COAT = 0x3b2118, TAN = 0xb9713a, KNIT = 0xe0a93a, STRIPE = 0xc4472a;
  const fur = detail('biscuit coat', { roughness: 0.62, sheen: 0.4, sheenColor: 0xc98a5a, sheenRoughness: 0.5 }, 'return 0.0012 * fbm(p * vec3(170., 170., 45.));', 'col *= 0.82 + 0.34 * fbm(p * vec3(120., 120., 30.));');
  const knit = detail('biscuit knit', { roughness: 0.92, sheen: 0.5, sheenColor: 0xffe0a0 },
    'float a = atan(p.x, p.y - 0.2) * 22., q = p.z * 330. + abs(fract(a) - 0.5) * 5.; return (1. - smoothstep(0.5, 0.8, abs(vOut.z))) * (0.0016 * sin(q) + 0.0012 * cos(a * 6.283)) * seen(fwidth(q) * 0.5);',
    'float a = atan(p.x, p.y - 0.2) * 22., q = p.z * 330. + abs(fract(a) - 0.5) * 5.; col *= 1. + 0.16 * sin(q) * seen(fwidth(q) * 0.5) * (1. - smoothstep(0.5, 0.8, abs(vOut.z)));');
  const nose = plastic(0x120d0d, { roughness: 0.35, clearcoat: 1 }), pink = plastic(0xe5747c, { roughness: 0.45, clearcoat: 0.6 }), white = plastic(0xf6f3ea, { roughness: 0.35, clearcoat: 1 }), shine = plastic(0xffffff), gold = plastic(0xe0b040, { metalness: 0.8, roughness: 0.35 });
  const g = new THREE.Group(), body = grp(g);
  body.add(blob('biscuit body', () => [rod(0, 0.2, 0.23, 0.074, 0, 0.212, -0.16, 0.08), ball(0, 0.2, 0.225, 0.083, 0.085, 0.09), ball(0, 0.195, -0.19, 0.082, 0.1, 0.085), rod(0, 0.23, -0.21, 0.068, 0, 0.345, -0.275, 0.056)],
    { cell: 0.0155, color: COAT, paint(c, x, y, z, nx, ny, nz) { dye(c, TAN, smooth(0.35, 0.8, -nz) * smooth(0.3, 0.24, y)); dye(c, TAN, smooth(-0.55, -0.85, ny) * 0.8); } }, fur));
  body.add(blob('biscuit jumper', () => [rod(0, 0.202, 0.13, 0.088, 0, 0.213, -0.15, 0.093), ball(0, 0.196, -0.187, 0.097, 0.116, 0.104), rod(0, 0.235, -0.215, 0.085, 0, 0.292, -0.247, 0.07), ball(0, 0.2, 0.3, 0.2, 0.2, 0.155, { cut: true, k: 0.012 }), ball(0, 0.41, -0.315, 0.12, 0.1, 0.12, { cut: true, k: 0.012 })],
    { cell: 0.0125, color: KNIT, paint(c, x, y, z) { dye(c, STRIPE, smooth(0.6, 0.75, 0.5 + 0.5 * cos((z + 0.02) * 78)) * (z > -0.17 ? 1 : 0)); } }, knit));
  const legs = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([s, z]) => {
    const l = grp(body, s * 0.052, 0.15, z * 0.185 + 0.005);
    l.add(blob('biscuit leg' + z, () => [rod(0, 0.02, 0, 0.042, 0, -0.11, 0, 0.027), ...(z > 0 ? [ball(0, 0.015, 0.012, 0.046, 0.055, 0.058)] : []), ball(0, -0.129, -0.016, 0.034, 0.021, 0.042, { k: 0.025 }), ...both(q => rod(q * 0.01, -0.12, -0.045, 0.002, q * 0.01, -0.14, -0.06, 0.002, { cut: true, k: 0.008 }))],
      { cell: 0.0112, color: COAT, paint(c, x, y) { dye(c, TAN, smooth(-0.045, -0.075, y)); } }, fur));
    return l;
  });
  g.tail = grp(body, 0, 0.225, 0.295); const wag = grp(g.tail); wag.rotation.x = 0.75;
  wag.add(blob('biscuit tail', () => [rod(0, -0.01, -0.02, 0.028, 0, 0.09, 0.02, 0.018), rod(0, 0.09, 0.02, 0.018, 0, 0.2, 0.012, 0.007)], { cell: 0.0098, k: 0.04, color: COAT }, fur));
  const head = grp(body, 0, 0.37, -0.285);
  head.add(blob('biscuit head', () => [ball(0, 0.012, 0.012, 0.071, 0.066, 0.076), rod(0, -0.004, -0.045, 0.047, 0, -0.018, -0.165, 0.027), rod(0, -0.034, -0.03, 0.03, 0, -0.054, -0.125, 0.0165, { k: 0.02 }), ...both(s => ball(s * 0.034, 0.034, -0.045, 0.022, 0.02, 0.02, { k: 0.02 })), rod(0, -0.04, -0.19, 0.005, 0, -0.037, -0.07, 0.007, { cut: true, k: 0.01, c: 0x4a1f1c })],
    { cell: 0.0105, k: 0.04, color: COAT, paint(c, x, y, z) { dye(c, TAN, smooth(-0.002, -0.016, y + (z + 0.1) * 0.12) * smooth(0.0, -0.05, z)); dye(c, TAN, smooth(0.0135, 0.009, Math.hypot(abs(x) - 0.03, y - 0.062, (z + 0.055) * 0.8))); } }, fur));
  head.add(kit('biscuit face', () => {
    const f = new THREE.Group();
    f.add(at(size(sph(0.0205, nose), 1.05, 0.85, 0.85), 0, -0.008, -0.19));
    for (const s of [-1, 1]) f.add(at(sph(0.0235, white), s * 0.036, 0.034, -0.05), at(sph(0.0175, plastic(0x24120a, { roughness: 0.35, clearcoat: 1 })), s * 0.0385 + 0.0015, 0.035 + s * 0.0015, -0.0595), at(bead(0.0045, shine), s * 0.0385 + 0.006, 0.0425, -0.073)); // not quite looking the same way
    return f;
  }));
  const tongue = grp(head, 0.012, -0.045, -0.13); tongue.add(blob('biscuit tongue', () => [rod(0, 0, 0, 0.011, 0.006, -0.018, -0.03, 0.012), rod(0.006, -0.018, -0.03, 0.012, 0.012, -0.072, -0.034, 0.015), ball(0.012, -0.05, -0.05, 0.003, 0.05, 0.012, { cut: true, k: 0.012 })], { cell: 0.0072, k: 0.012 }, pink));
  const ears = both(s => { const e = grp(head, s * 0.057, 0.042, 0.01); e.add(blob('biscuit ear' + s, () => [ball(s * 0.012, -0.02, 0, 0.015, 0.035, 0.03), ball(s * 0.017, -0.075, -0.004, 0.011, 0.05, 0.04)], { cell: 0.0095, k: 0.05, color: 0x2a1610 }, fur)); return e; });
  const tag = grp(body, 0, 0.29, -0.322); tag.add(at(turn(new THREE.Mesh(memo('biscuit tag', () => new THREE.CylinderGeometry(0.018, 0.018, 0.005, 20)), gold), PI / 2), 0, -0.02, 0));
  g.trot = (t, run) => { // stands and pants, or gallops flat out with everything flapping
    const f = t * 17, idle = 1 - run;
    legs.forEach((l, i) => { l.rotation.x = sin(f + (i > 1 ? PI * 0.85 : 0) + (i % 2) * 0.5) * 0.95 * run; });
    body.rotation.x = sin(f + 0.8) * 0.09 * run; body.rotation.y = sin(t * 25) * 0.035 * idle; body.position.y = abs(sin(f * 0.5)) * 0.02 * run;
    head.rotation.x = 0.12 * idle - sin(f) * 0.1 * run; head.rotation.z = sin(t * 0.9) * 0.28 * idle; head.rotation.y = sin(t * 0.63 + 1) * 0.45 * idle;
    ears.forEach((e, i) => { const s = i ? 1 : -1; e.rotation.z = s * (0.08 + run * (0.85 + sin(f + 0.6) * 0.55)); e.rotation.x = -run * 0.5; });
    tongue.rotation.x = -run * 1.1 + sin(t * 14) * 0.12; tongue.rotation.z = sin(f) * 0.35 * run; tag.rotation.x = sin(f) * 0.6 * run;
  };
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

// ---------------- Rustbucket ----------------
// Powered armour made in a shed from an old enamel cooker: barrel body, stove door in the chest, boiler on the back,
// a welder's mask, and one arm that came off something much bigger.
// Landmarks: ankle .13, knee .51, hip .91, waist 1.05, shoulder 1.43, chin 1.50, crown 1.80.
export function rustbucket() {
  const SEA = 0x2f8a7c, CREAM = 0xe8dcba, IRON = 0x474d52;
  // enamel over steel: chipped along the edges, rust creeping out from under the chips
  const enamel = (key, color, edged) => detail('rust ' + key, { vertexColors: false, color, roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.4 },
    `float n = fbm(p * 42.); return 0.0012 * vn(p * 9.) + 0.0004 * vn(p * 80.)${edged ? ' + 0.0014 * smoothstep(-0.0015, 0.0015, vTex.x - 0.034 * (n - 0.4))' : ''};`,
    `float n = fbm(p * 42.), big = fbm(p * 17. + 5.), e = ${edged ? 'vTex.x' : '1.'}; float d = min(e - 0.034 * (n - 0.4), (0.735 - big) * 0.1 + (0.5 - n) * 0.02);
     float chip = 1. - smoothstep(-0.0008, 0.0008, d), rust = (1. - smoothstep(0., 0.007, d)) * (1. - chip);
     col *= 0.86 + 0.24 * fbm(p * 7.); col = mix(col, vec3(0.30, 0.115, 0.035), rust * 0.75); col = mix(col, mix(vec3(0.10, 0.10, 0.105), vec3(0.22, 0.09, 0.04), smoothstep(0.45, 0.65, vn(p * 60.))), chip);
     gM = chip * 0.5; gR = rust * 0.35 + 0.12 * (n - 0.5);`);
  const sea = enamel('plate', SEA, true), cream = enamel('plate cream', CREAM, true), seaBody = enamel('body', SEA, false), creamBody = enamel('body cream', CREAM, false);
  const iron = detail('rust iron', { vertexColors: true, metalness: 0.65, roughness: 0.55 }, 'return 0.0012 * fbm(p * 50.);', 'float n = fbm(p * 15.); col *= 0.75 + 0.45 * n; col = mix(col, vec3(0.24, 0.10, 0.04), smoothstep(0.6, 0.75, fbm(p * 26. + 3.)) * 0.55); gR = 0.25 * (n - 0.5);');
  const hose = detail('rust hose', { vertexColors: true, roughness: 0.75 }, 'float q = p.y * 210.; return 0.0045 * sin(q) * seen(fwidth(q) * 0.5);', 'float q = p.y * 210.; col *= 0.8 + 0.25 * sin(q) * seen(fwidth(q) * 0.5);');
  const hide = detail('rust hide', { vertexColors: true, roughness: 0.78 }, 'return 0.0016 * fbm(p * 85.);', 'col *= 0.72 + 0.5 * fbm(p * 24.);');
  const metal = plastic(IRON, { metalness: 0.65, roughness: 0.5 }), dark = plastic(0x1b1e21, { metalness: 0.4, roughness: 0.6 }), bright = plastic(0xb8bec2, { metalness: 0.9, roughness: 0.35 }), copper = plastic(0xa8623c, { metalness: 0.8, roughness: 0.4 }), rubber = plastic(0x17181a, { roughness: 0.85 });
  const coal = memo('rust coals', () => new THREE.MeshBasicMaterial({ vertexColors: true }));
  const lamp = memo('rust lamp', () => new THREE.MeshBasicMaterial({ color: 0xffd9a0 })), halo = memo('rust halo', () => new THREE.MeshBasicMaterial({ color: 0xff9a3c }));
  const glass = plastic(0x15120f, { roughness: 0.35, clearcoat: 2, clearcoatRoughness: 0.1 });
  const HIP = 0.91, THIGH = 0.4, SHIN = 0.38, SHO = 1.42, UPPER = 0.3, FORE = 0.27;
  const thighF = field([rod(0, 0, 0, 0.098, 0, -THIGH, 0, 0.076), ball(0, -0.12, -0.012, 0.102, 0.16, 0.105)]), shinF = field([rod(0, 0, 0, 0.074, 0, -SHIN, 0, 0.066), ball(0, -0.15, 0.018, 0.088, 0.16, 0.095)]);
  const upperF = field([rod(0, 0, 0, 0.076, 0, -UPPER, 0, 0.062)]), foreF = field([rod(0, 0, 0, 0.062, 0, -0.24, 0, 0.056), ball(0, -0.08, 0, 0.07, 0.1, 0.07)]), bigF = field([rod(0, -0.03, 0, 0.075, 0, -0.24, 0, 0.108)]);
  const ends = (n, v) => Array.from({ length: n }, (_, i) => [0.07 + 0.86 * i / (n - 1), v]);
  const rig = biped({
    hipY: HIP, hipX: 0.115, thigh: THIGH, shin: SHIN, shoulderY: SHO, shoulderX: 0.262, upper: UPPER, fore: FORE, armBase: 0.04, elbow: 0.3, splay: 0.13, pump: 0.6,
    thighPart: s => kit('rust thigh' + s, () => {
      const g = new THREE.Group();
      g.add(blob('rust thigh', () => [rod(0, 0, 0, 0.099, 0, -THIGH, 0, 0.074)], { cell: 0.018, color: 0x33383c }, iron));
      const hit = round(thighF, -2.85, 2.85, -0.33, -0.09, 0.05), low = round(thighF, -1.1, 1.1, -0.365, -0.24, 0.3);
      g.add(panel('rust thigh', sea, hit, { off: 0.014, U: 18, V: 7 }), panel('rust thigh low', cream, low, { off: 0.024, U: 10, V: 6 }));
      studs(g, hit, ends(7, 0.9), 0.014, 0.0085, bright); studs(g, low, ends(4, 0.16), 0.024, 0.0075, bright);
      return g;
    }),
    shinPart: s => kit('rust shin' + s, () => {
      const g = new THREE.Group();
      g.add(blob('rust shin', () => [rod(0, 0, 0, 0.074, 0, -SHIN, 0, 0.062), ball(0, -0.15, 0.016, 0.084, 0.15, 0.091), rod(-0.082, 0, 0, 0.034, 0.082, 0, 0, 0.034, { k: 0.02 })], { cell: 0.0165, color: 0x3a4045 }, iron));
      const hit = round(shinF, -2.85, 2.85, -0.335, -0.09, 0.05);
      g.add(panel('rust shin', sea, hit, { off: 0.014, U: 18, V: 8 })); studs(g, hit, ends(7, 0.08), 0.014, 0.0085, bright);
      g.add(blob('rust knee', () => [ball(0, 0.004, -0.052, 0.07, 0.082, 0.052), ball(0, 0.004, 0.02, 0.2, 0.2, 0.062, { cut: true, k: 0.01 })], { cell: 0.0125 }, creamBody), at(turn(lathe('rust knee bolt', [[0, 0.012], [0.017, 0.012], [0.02, 0.009], [0.02, 0]].reverse(), metal, 6), -PI / 2), 0, 0.004, -0.1));
      for (const q of [-1, 1]) g.add(at(turn(lathe('rust hinge', [[0, 0.016], [0.018, 0.016], [0.026, 0.01], [0.028, 0]].reverse(), bright, 18), 0, 0, -q * PI / 2), q * 0.108, 0, 0));
      return g;
    }),
    foot: () => kit('rust boot', () => {
      const g = new THREE.Group();
      g.add(blob('rust boot', () => [rod(0, 0.02, 0.005, 0.066, 0, -0.05, 0.01, 0.072), ball(0, -0.07, 0.05, 0.075, 0.056, 0.07), rod(0, -0.05, -0.02, 0.068, 0, -0.075, -0.15, 0.056), ball(0, -0.35, 0, 0.4, 0.25, 0.4, { cut: true, k: 0.01 })], { cell: 0.0155 }, seaBody));
      g.add(blob('rust toe', () => [ball(0, -0.077, -0.168, 0.084, 0.063, 0.086), ball(0, -0.05, -0.02, 0.2, 0.2, 0.1, { cut: true, k: 0.01 }), ball(0, -0.35, 0, 0.4, 0.25, 0.4, { cut: true, k: 0.01 })], { cell: 0.0125 }, creamBody));
      g.add(at(box(0.168, 0.034, 0.37, 0.016, rubber), 0, -0.111, -0.062), at(turn(ring(0.072, 0.014, metal), PI / 2), 0, 0.03, 0.004));
      for (let i = 0; i < 5; i++) for (const q of [-1, 1]) g.add(at(box(0.02, 0.022, 0.026, 0.004, rubber), q * 0.079, -0.117, 0.075 - i * 0.062)); // tread
      return g;
    }),
    upperPart: s => kit('rust upper' + s, () => {
      const g = new THREE.Group(), big = s > 0;
      g.add(blob('rust upper', () => [rod(0, 0, 0, 0.078, 0, -UPPER, 0, 0.062)], { cell: 0.0165, color: 0x33383c }, iron));
      const hit = round(upperF, -2.85, 2.85, -0.25, -0.1, 0.08); g.add(panel('rust upper', sea, hit, { off: 0.013, U: 16, V: 6 })); studs(g, hit, ends(6, 0.13), 0.013, 0.0075, bright);
      // shoulder: two domes, one lapped over the other. The big arm gets the big one
      const k = big ? 1.16 : 1;
      g.add(size(blob('rust shoulder low', () => [ball(0, -0.02, 0, 0.116, 0.115, 0.122), ball(0, -0.22, 0, 0.3, 0.145, 0.3, { cut: true, k: 0.012 })], { cell: 0.0145 }, creamBody), k, k, k));
      g.add(at(size(blob('rust shoulder top', () => [ball(0, 0.012, 0, 0.118, 0.115, 0.124), ball(0, -0.18, 0, 0.3, 0.185, 0.3, { cut: true, k: 0.012 })], { cell: 0.0145 }, seaBody), k, k, k), s * 0.006, 0.006, 0));
      for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2; g.add(at(bead(0.0085, bright), s * 0.006 + sin(a) * 0.1195 * k, 0.03 * k, cos(a) * 0.1255 * k)); }
      return g;
    }),
    forePart: s => kit('rust fore' + s, () => {
      const g = new THREE.Group();
      g.add(blob('rust fore', () => [rod(0, 0, 0, 0.06, 0, -FORE, 0, 0.05), ball(0, -0.09, 0, 0.068, 0.1, 0.068), rod(-0.066, 0, 0, 0.028, 0.066, 0, 0, 0.028, { k: 0.02 })], { cell: 0.0145, color: 0x3a4045 }, iron));
      for (const q of [-1, 1]) g.add(at(turn(size(lathe('rust hinge', [[0, 0.016], [0.018, 0.016], [0.026, 0.01], [0.028, 0]].reverse(), bright, 18), 0.85, 1, 0.85), 0, 0, -q * PI / 2), q * 0.087, 0, 0));
      if (s < 0) { const hit = round(foreF, -2.85, 2.85, -0.225, -0.06, 0.08); g.add(panel('rust fore', cream, hit, { off: 0.013, U: 16, V: 7 })); studs(g, hit, ends(6, 0.12), 0.013, 0.007, bright); return g; }
      const hit = round(bigF, -2.95, 2.95, -0.245, -0.055, 0.03), band = round(bigF, -2.9, 2.9, -0.262, -0.212, 0.02);
      g.add(panel('rust big fore', sea, hit, { off: 0.016, U: 24, V: 8 }), panel('rust big cuff', cream, band, { off: 0.03, U: 24, V: 4 })); studs(g, band, ends(10, 0.5), 0.03, 0.0095, bright);
      g.add(at(turn(lathe('rust gauge', [[0, 0.02], [0.026, 0.02], [0.033, 0.016], [0.035, 0]].reverse(), copper, 24), 0, 0, -PI / 2), 0.106, -0.13, 0), at(turn(lathe('rust gauge face', [[0, 0.0215], [0.026, 0.0205]].reverse(), plastic(0xf2ead2), 24), 0, 0, -PI / 2), 0.106, -0.13, 0), at(turn(taper(0.0025, 0.0015, 0.02, plastic(0xb02a18)), 2.4), 0.1285, -0.13, 0));
      return g;
    }),
    hand: s => {
      if (s < 0) return blob('rust glove', () => [rod(0, 0.03, 0, 0.044, 0, -0.01, 0, 0.034), ball(0, -0.055, 0, 0.028, 0.05, 0.048, { k: 0.03 }), ...[-1.5, -0.5, 0.5, 1.5].flatMap(i => { const z = i * 0.024, l = abs(i) * 0.005; return [rod(0.002, -0.088, z, 0.0165, 0.012, -0.128 + l, z, 0.0155, { k: 0.01 }), rod(0.012, -0.128 + l, z, 0.0155, 0.036, -0.152 + l, z, 0.014, { k: 0.008 })]; }), rod(0.004, -0.03, -0.036, 0.02, 0.02, -0.095, -0.06, 0.0155, { k: 0.02 })], { cell: 0.0105, k: 0.03, color: 0x7a4a28 }, hide);
      return kit('rust fist', () => { // a digger's worth of knuckles
        const g = new THREE.Group();
        g.add(blob('rust fist', () => [rod(0, 0.05, 0, 0.092, 0, 0.02, 0, 0.09, { k: 0.02 }), rod(0, 0.03, 0, 0.07, 0, -0.02, 0, 0.062), ball(0.006, -0.08, 0, 0.062, 0.078, 0.088, { k: 0.04 }), ...[-1.5, -0.5, 0.5, 1.5].flatMap(i => { const z = i * 0.047; return [rod(0.024, -0.128, z, 0.0275, -0.004, -0.172, z, 0.0265, { k: 0.01 }), rod(-0.004, -0.172, z, 0.0265, -0.056, -0.158, z, 0.0245, { k: 0.008 }), rod(-0.056, -0.158, z, 0.0245, -0.062, -0.115, z, 0.022, { k: 0.008 })]; }), rod(-0.01, -0.05, -0.066, 0.032, -0.04, -0.105, -0.1, 0.0265, { k: 0.02 }), rod(-0.04, -0.105, -0.1, 0.0265, -0.072, -0.135, -0.082, 0.0225, { k: 0.01 })], { cell: 0.0145, k: 0.04, color: 0x50565a }, iron));
        for (const i of [-1.5, -0.5, 0.5, 1.5]) g.add(at(turn(box(0.05, 0.03, 0.038, 0.011, bright), 0, 0, 0.95), 0.032, -0.152, i * 0.047));
        g.add(blob('rust back of hand', () => [ball(0.046, -0.07, 0, 0.034, 0.058, 0.076), ball(-0.06, -0.07, 0, 0.1, 0.2, 0.2, { cut: true, k: 0.01 })], { cell: 0.013 }, creamBody));
        for (const [y, z] of [[-0.035, -0.045], [-0.035, 0.045], [-0.105, -0.045], [-0.105, 0.045]]) g.add(at(bead(0.0085, bright), 0.0685, y, z));
        return g;
      });
    },
    extra({ t, dt, run, air, phase, step }) {
      rig.head.rotation.x = step * 0.03 + air * 0.12;
      // the fire breathes harder the harder he works, and every stride coughs out of one stack, then the other
      coal.color.setScalar(1.05 + 0.18 * sin(t * 9) * sin(t * 5.3) + run * 0.5 + air * 0.6);
      wheel.rotation.z += dt * (0.25 + run * 5);
      const beat = Math.floor((run > 0.15 ? phase / PI : t / 1.7));
      if (beat !== puffed) { puffed = beat; const i = abs(beat) % 2; pop[i] = 1; if (G.player?.rig === rig && G.running && !rig.invis && rig.root.parent) smoke(stacks[i].localToWorld(mouth.set(0, 0.35, 0)), 1, 0x6a6866, (0.1 + run * 0.12) * rig.root.scale.x); }
      caps.forEach((c, i) => { pop[i] *= exp(-5 * dt); c.rotation.x = 0.12 + pop[i] * 1.1 + run * 0.12 * sin(t * 40 + i); });
      stacks.forEach((s, i) => { s.scale.set(1 + pop[i] * 0.07, 1 - pop[i] * 0.05, 1 + pop[i] * 0.07); });
    },
  });
  let puffed = 0; const pop = [0, 0], mouth = new THREE.Vector3(), m = rig.model;

  // Pistons: a barrel fixed above the joint and a rod fixed below it, always pointing at each other. They are aimed
  // when the matrices update, which is after player.js has finished posing the limbs.
  const Y = new THREE.Vector3(0, 1, 0), from = new THREE.Vector3(), dir = new THREE.Vector3();
  const tube = memo('rust piston', () => new THREE.CylinderGeometry(1, 1, 1, 12).translate(0, 0.5, 0));
  const pistons = (joint, list, len, r) => {
    const above = joint.parent, sets = list.map(([a, b]) => {
      const barrel = new THREE.Mesh(tube, metal), shaft = new THREE.Mesh(tube, bright), A = new THREE.Vector3(...a);
      barrel.position.copy(A); above.add(barrel, shaft, at(sph(r * 1.35, dark), ...a)); joint.add(at(sph(r * 1.25, dark), ...b));
      return { barrel, shaft, A, B: new THREE.Vector3(...b) };
    });
    above.updateMatrixWorld = function (force) {
      for (const { barrel, shaft, A, B } of sets) {
        from.copy(B).applyQuaternion(joint.quaternion).add(joint.position); dir.subVectors(from, A); const d = dir.length(); dir.divideScalar(d);
        barrel.quaternion.setFromUnitVectors(Y, dir); barrel.scale.set(r, min(len, d * 0.8), r);
        shaft.position.copy(from); shaft.quaternion.setFromUnitVectors(Y, dir.negate()); shaft.scale.set(r * 0.55, d * 0.85, r * 0.55);
      }
      THREE.Group.prototype.updateMatrixWorld.call(this, force);
    };
  };
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    pistons(rig['knee' + k], [[[s * 0.112, -0.17, 0.052], [s * 0.1, -0.15, 0.06]]], 0.16, 0.0165);
    pistons(rig['elbow' + k], [[[s * 0.078, -0.12, -0.045], [s * (s > 0 ? 0.098 : 0.078), -0.11, -0.055]], [[-s * 0.07, -0.12, 0.045], [-s * 0.075, -0.045, 0.05]]], 0.11, 0.0135);
  }

  // ---- body: a barrel on a rubber bellows, plated over ----
  const trunk = [ball(0, 1.25, -0.005, 0.212, 0.195, 0.172), rod(-0.15, 1.4, 0.005, 0.082, 0.15, 1.4, 0.005, 0.082, { k: 0.1 }), ball(0, 1.05, 0, 0.158, 0.13, 0.128)];
  const hips = [ball(0, 0.915, 0, 0.168, 0.088, 0.132), ...both(s => ball(s * 0.115, 0.9, 0, 0.1, 0.095, 0.108))], F = field(trunk), P = field(hips);
  m.add(blob('rust trunk', () => trunk, { cell: 0.02, color: 0x2a2e31, paint(c, x, y) { dye(c, IRON, smooth(1.12, 1.15, y)); } }, hose));
  m.add(blob('rust hips', () => hips, { cell: 0.0175 }, seaBody));
  m.add(kit('rust plates', () => {
    const g = new THREE.Group();
    const chest = round(F, -1.5, 1.5, 1.165, 1.4, 0.1), back = round(F, 1.72, 2 * PI - 1.72, 1.13, 1.4, 0.1);
    g.add(panel('rust chest', sea, chest, { off: 0.016, U: 24, V: 12 }), panel('rust back', sea, back, { off: 0.016, U: 20, V: 10 }));
    studs(g, chest, [...ends(9, 0.93), ...ends(9, 0.06).filter(([u]) => abs(u - 0.5) > 0.2), [0.04, 0.35], [0.04, 0.65], [0.96, 0.35], [0.96, 0.65]], 0.016, 0.0095, bright);
    for (const [i, y] of [1.105, 1.05].entries()) for (const s of [-1, 1]) { // ribs that slide over one another
      const rib = round(F, s * 0.1, s * (1.35 - i * 0.15), y, y + 0.072, 0.12); g.add(panel('rust rib' + i + s, i ? sea : cream, rib, { off: 0.021 - i * 0.008, U: 12, V: 5 })); studs(g, rib, [[0.1, 0.5], [0.9, 0.5]], 0.021 - i * 0.008, 0.0075, bright);
    }
    const yoke = round(F, -PI + 0.02, PI - 0.02, 1.4, 1.468, 0); g.add(panel('rust yoke', cream, yoke, { off: 0.026, U: 36, V: 5 })); studs(g, yoke, ends(14, 0.3), 0.026, 0.0085, bright);
    // belt, buckle, and plates hanging fore and aft
    const belt = round(P, -PI + 0.02, PI - 0.02, 0.945, 0.985, 0); g.add(panel('rust belt', hide, belt, { off: 0.014, U: 36, V: 4, color: 0x6a3f22 }));
    g.add(at(box(0.07, 0.05, 0.02, 0.008, copper), 0, 0.965, -0.146), at(box(0.04, 0.024, 0.024, 0.006, dark), 0, 0.965, -0.147), at(box(0.05, 0.05, 0.016, 0.006, copper), 0, 0.965, 0.143));
    const cod = round(P, -0.42, 0.42, 0.845, 0.94, 0.5); g.add(panel('rust cod', cream, cod, { off: 0.018, U: 8, V: 7 })); studs(g, cod, [[0.12, 0.85], [0.88, 0.85]], 0.018, 0.0075, bright);
    g.add(at(lathe('rust neck', [[0.1, 0], [0.094, 0.012], [0.078, 0.018], [0.086, 0.03], [0.074, 0.04], [0.082, 0.052], [0.07, 0.062], [0.076, 0.08]], rubber), 0, 1.455, 0.002));
    return g;
  }));

  // the stove door: cast frame, upright bars, coals behind
  const stove = at(turn(grp(m), 0.02), 0, 1.262, -0.178);
  stove.add(at(new THREE.Mesh(memo('rust coal bed', () => { const g = new THREE.PlaneGeometry(0.17, 0.12, 22, 15).rotateY(PI), p = g.attributes.position, col = [], c = new THREE.Color(); for (let i = 0; i < p.count; i++) { const low = smooth(0.05, -0.05, p.getY(i)), hot = 0.5 + 0.5 * sin(i * 12.9898) * sin(i * 4.1414 + 1); c.set(0xb02a04); dye(c, 0xff7a18, hot * 0.7 + low * 0.3); dye(c, 0xffd070, smooth(0.6, 0.95, hot) * (0.35 + low)); dye(c, 0x4a0e02, (1 - low) * 0.45); col.push(c.r, c.g, c.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g; }), coal), 0, 0.002, -0.029));
  stove.add(kit('rust stove', () => {
    const g = new THREE.Group(), s = new THREE.Shape(), h = new THREE.Path(); // arched on top, square at the foot
    const arch = (q, w, y0, y1, r) => { q.moveTo(-w + 0.012, y0); q.lineTo(w - 0.012, y0); q.quadraticCurveTo(w, y0, w, y0 + 0.012); q.lineTo(w, y1 - r); q.quadraticCurveTo(w, y1, w - r, y1 + 0.004); q.quadraticCurveTo(0, y1 + 0.022, -w + r, y1 + 0.004); q.quadraticCurveTo(-w, y1, -w, y1 - r); q.lineTo(-w, y0 + 0.012); q.quadraticCurveTo(-w, y0, -w + 0.012, y0); };
    arch(s, 0.108, -0.085, 0.07, 0.03); arch(h, 0.08, -0.058, 0.046, 0.022); s.holes.push(h);
    const frame = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelThickness: 0.007, bevelSize: 0.006, bevelSegments: 3, curveSegments: 14 }); frame.translate(0, 0, -0.042);
    g.add(new THREE.Mesh(frame, metal));
    for (let i = -3; i <= 3; i++) g.add(at(taper(0.0065, 0.0065, 0.112, dark), i * 0.0215, 0.056, -0.041));
    for (const y of [-0.05, 0.04]) g.add(at(taper(0.013, 0.013, 0.03, copper), -0.117, y + 0.012, -0.03), at(box(0.04, 0.018, 0.012, 0.004, copper), -0.1, y, -0.05)); // hinges
    g.add(at(turn(taper(0.009, 0.007, 0.05, bright), 0, 0, -0.35), 0.106, 0.012, -0.056), at(sph(0.013, copper), 0.106, 0.012, -0.053), at(sph(0.0125, dark), 0.0885, -0.037, -0.058)); // latch
    for (const [x, y] of [[-0.05, -0.0715], [0, -0.0715], [0.05, -0.0715], [-0.05, 0.068], [0, 0.074], [0.05, 0.068]]) g.add(at(bead(0.0065, bright), x, y, -0.049));
    return g;
  }));

  // ---- on his back: a boiler drum with a valve wheel, and two stacks with flap lids ----
  m.add(kit('rust boiler', () => {
    const g = new THREE.Group();
    g.add(at(turn(lathe('rust drum', [[0, -0.17], [0.05, -0.168], [0.09, -0.155], [0.108, -0.13], [0.112, -0.11], [0.112, 0.11], [0.108, 0.13], [0.09, 0.155], [0.05, 0.168], [0, 0.17]], creamBody, 36), 0, 0, PI / 2), 0, 1.262, 0.255));
    for (const x of [-0.1, 0.1]) { g.add(at(turn(lathe('rust hoop', [[0.112, -0.015], [0.118, -0.015], [0.12, -0.01], [0.12, 0.01], [0.118, 0.015], [0.112, 0.015]], metal, 36), 0, 0, PI / 2), x, 1.262, 0.255)); for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2 + 0.2; g.add(at(bead(0.0065, bright), x, 1.262 + sin(a) * 0.121, 0.255 + cos(a) * 0.121)); } }
    g.add(at(turn(lathe('rust valve', [[0.03, 0], [0.03, 0.012], [0.016, 0.018], [0.014, 0.05]], copper, 20), PI / 2), 0, 1.262, 0.36));
    const pipe = pts => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), 24, 0.013, 9), copper);
    g.add(pipe([[-0.15, 1.2, 0.26], [-0.2, 1.15, 0.24], [-0.19, 1.05, 0.17], [-0.14, 1.0, 0.11]]), pipe([[0.15, 1.2, 0.26], [0.2, 1.15, 0.24], [0.19, 1.05, 0.17], [0.14, 1.0, 0.11]]));
    return g;
  }));
  const wheel = grp(m, 0, 1.262, 0.418);
  wheel.add(kit('rust wheel', () => { const g = new THREE.Group(), red = plastic(0xa8301c, { roughness: 0.5 }); g.add(ring(0.052, 0.0085, red), size(sph(0.015, bright), 1, 1, 0.8)); for (let i = 0; i < 5; i++) g.add(turn(taper(0.0055, 0.0055, 0.05, red), 0, 0, i / 5 * PI * 2)); return g; }));
  const caps = [], stacks = both(s => {
    const g = at(turn(grp(m), 0.12, 0, -s * 0.14), s * 0.105, 1.345, 0.265);
    g.add(kit('rust stack', () => { const k = new THREE.Group(); k.add(lathe('rust stack', [[0.05, 0], [0.05, 0.025], [0.034, 0.045], [0.034, 0.12], [0.041, 0.125], [0.041, 0.145], [0.034, 0.15], [0.034, 0.26], [0.045, 0.3], [0.047, 0.34], [0.041, 0.34], [0.035, 0.28], [0, 0.27]], metal, 28)); k.add(at(turn(ring(0.036, 0.007, copper), PI / 2), 0, 0.215, 0)); return k; }));
    const cap = grp(g, 0, 0.344, 0.046); caps.push(cap); cap.add(at(lathe('rust flap', [[0, 0.012], [0.02, 0.011], [0.048, 0.003], [0.049, -0.002], [0, 0]].reverse(), metal, 24), 0, 0.002, -0.046), at(turn(taper(0.007, 0.007, 0.03, dark), 0, 0, PI / 2), -0.015, 0, 0.002));
    return g;
  });

  // ---- head: a dome with a welder's mask hinged at the temples. One wide window, two lamps behind it ----
  const head = at(rig.head, 0, 1.645, -0.012), dome = [ball(0, 0.03, 0.015, 0.118, 0.13, 0.13), ball(0, -0.05, 0.012, 0.106, 0.09, 0.115)];
  const M = field([ball(0, 0.0, -0.012, 0.122, 0.165, 0.132), ball(0, -0.085, -0.045, 0.082, 0.07, 0.085)]);
  head.add(blob('rust dome', () => [...dome, ball(0, 0.0, 0.06, 0.1, 0.1, 0.095)], { cell: 0.0135 }, seaBody));
  head.add(kit('rust mask', () => {
    const g = new THREE.Group(), mask = round(M, -1.42, 1.42, -0.135, 0.105, 0.28), frame = round(M, -1.12, 1.12, -0.008, 0.078, 0.1), pane = round(M, -1.03, 1.03, 0.008, 0.062, 0.12);
    g.add(panel('rust mask', cream, mask, { off: 0.018, U: 22, V: 14 }), panel('rust window', metal, frame, { off: 0.027, U: 20, V: 6 }), panel('rust pane', glass, pane, { off: 0.031, U: 20, V: 5 }));
    studs(g, mask, [[0.2, 0.93], [0.4, 0.95], [0.6, 0.95], [0.8, 0.93], [0.13, 0.14], [0.87, 0.14]], 0.018, 0.0075, bright); studs(g, frame, [[0.04, 0.5], [0.96, 0.5]], 0.027, 0.0065, bright);
    for (const s of [-1, 1]) g.add(at(turn(lathe('rust temple', [[0, 0.03], [0.016, 0.03], [0.02, 0.026], [0.02, 0.016], [0.036, 0.014], [0.038, 0]].reverse(), metal, 20), 0, 0, -s * PI / 2), s * 0.118, 0.03, 0.01), at(turn(taper(0.0045, 0.0045, 0.024, bright), 0, 0, 0.8), s * 0.149, 0.038, 0.01)); // the thumbscrews it swings on
    g.add(at(lathe('rust whistle', [[0.026, 0], [0.026, 0.008], [0.011, 0.014], [0.011, 0.03], [0.019, 0.034], [0.019, 0.046], [0.015, 0.05], [0.015, 0.056], [0.019, 0.06], [0.019, 0.082], [0.012, 0.092], [0, 0.094]], copper, 20), 0, 0.155, 0.03)); // tea is ready
    // a filter canister screwed into one cheek
    const h = round(M, 0.55, 0.55, -0.075, -0.075)(0, 0), can = new THREE.Group(); can.position.set(...h.p); can.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...h.n));
    can.add(lathe('rust can', [[0, 0.056], [0.026, 0.056], [0.033, 0.05], [0.033, 0.024], [0.027, 0.022], [0.027, 0]].reverse(), copper, 24)); for (let i = 0; i < 6; i++) can.add(at(bead(0.0045, dark), sin(i / 6 * PI * 2) * 0.017, 0.056, cos(i / 6 * PI * 2) * 0.017)); g.add(can);
    return g;
  }));
  for (const s of [-1, 1]) {
    const h = round(M, s * 0.36, s * 0.36, 0.035, 0.035)(0, 0), eye = at(grp(head), h.p[0] + h.n[0] * 0.03, 0.035, h.p[2] + h.n[2] * 0.03); eye.rotation.y = -s * 0.32; eye.userData.s = 1;
    const spot = new THREE.Group(); spot.add(size(sph(0.0165, halo), 1, 1, 0.3), at(size(sph(0.0105, lamp), 1, 1, 0.3), 0, 0, -0.004)); eye.add(spot); rig.pupils.push(spot); rig.eyes.push(eye);
  }
  return finish(rig, 'rustbucket');
}
