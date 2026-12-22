import * as THREE from 'three';
import { G, rand, clamp, toast } from '../game.js';
import { burst, sparks, sfx, addSfx } from '../fx.js';
import { cloneVariant, shape, tint } from '../bake.js';
import { nightSounds } from '../nightsounds.js';
import { lightFor } from '../mood.js';
import { MATTE, GLOSS, LAMP, at, size, group, ball, tube, block, slab, pill, cone, hoop, rod, disc } from '../kit.js';
import { holding } from './hands.js';

// The patient has swallowed three things and his onesie has a zip for each. Your hand has the tweezers.
// Steer each thing along the open zip and out at the far end. Touching the sides tickles, and he can only take so much.
// Now and then he has to sneeze, and you hold on until it is over.
addSfx(nightSounds);
const { sin, cos, abs, min, max, hypot, PI } = Math, HALF = PI / 2, LIMIT = 60, LIVES = 3, ROOM = 0.12, SPEED = 1.3, TOOL = 1.55, TILT = 0.5, OUT = 0.34;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
// the three openings, easy to fiddly: how wide, and the way through. Left to right, so your own arm is always behind you
const WAYS = [
  { half: 0.52, pts: [[-2.75, -0.7], [-1.6, -0.78], [-0.6, 0.05], [0.4, 0.75], [1.5, 0.55], [2.55, 0.6]] },
  { half: 0.47, pts: [[-2.75, 0.75], [-1.75, 0.82], [-0.95, 0.0], [-0.1, -0.85], [0.95, -0.72], [1.6, 0.1], [2.55, 0.7]] },
  { half: 0.43, pts: [[-2.8, -0.85], [-2.25, 0.35], [-1.35, 0.9], [-0.55, 0.15], [0.2, -0.85], [1.15, -0.9], [1.75, 0.0], [2.6, 0.75]] },
];
const N = 140, paths = new Map();
function way(i, flip) {
  const key = i * 2 + flip; if (paths.has(key)) return paths.get(key); const { half, pts } = WAYS[i], k = flip ? -1 : 1;
  const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y * k, 0)), false, 'centripetal'), p = c.getSpacedPoints(N).map(v => [v.x, v.y]), len = c.getLength(), w = { half, p, len, step: len / N };
  paths.set(key, w); return w;
}
const nearest = (w, x, y) => { let b = 0, d = 99; w.p.forEach((q, i) => { const e = hypot(q[0] - x, q[1] - y); if (e < d) { d = e; b = i; } }); return [b, d]; };
// the outline of an opening: one side, round the end, back down the other
function outline(w, r) {
  const L = [], O = []; for (let i = 0; i <= N; i += 2) { const a = w.p[max(0, i - 1)], b = w.p[min(N, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; for (const [s, to] of [[1, L], [-1, O]]) { const q = [w.p[i][0] + nx * r * s, w.p[i][1] + ny * r * s]; if (nearest(w, ...q)[1] > r - 0.012) to.push(q); } }
  const cap = (c, from, to) => { let a = Math.atan2(from[1] - c[1], from[0] - c[0]), b = Math.atan2(to[1] - c[1], to[0] - c[0]); if (b > a) b -= PI * 2; return Array.from({ length: 9 }, (_, i) => { const t = a + (b - a) * (i + 1) / 10; return [c[0] + cos(t) * r, c[1] + sin(t) * r]; }); };
  const all = [...L, ...cap(w.p[N], L.at(-1), O.at(-1)), ...O.reverse(), ...cap(w.p[0], O.at(-1), L[0])], n = 150, out = []; let len = 0; const run = all.map((q, i) => len += i ? hypot(q[0] - all[i - 1][0], q[1] - all[i - 1][1]) : 0); len += hypot(all[0][0] - all.at(-1)[0], all[0][1] - all.at(-1)[1]);
  for (let k = 0, i = 0; k < n; k++) { const d = k / n * len; while (i < all.length - 1 && run[i + 1] <= d) i++; const a = all[i], b = all[(i + 1) % all.length], l = (run[i + 1] ?? len) - run[i] || 1, t = (d - run[i]) / l; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  for (let pass = 0; pass < 5; pass++) { const was = out.map(q => [...q]); out.forEach((q, i) => { const a = was[(i + n - 1) % n], b = was[(i + 1) % n]; q[0] = (a[0] + b[0] + was[i][0] * 2) / 4; q[1] = (a[1] + b[1] + was[i][1] * 2) / 4; }); } // no sharp corners inside the bends
  return out;
}
const CLOTH = 0x7fa9c4, SPOT = [0xf6efdc, 0xf0c95a, 0xe58a76], INSIDE = 0x35405c, BRASS = 0xe0b648;
const tinted = (g, c, mat = MATTE) => new THREE.Mesh(tint(g, c), mat);
// the front of the onesie, with one zip undone
const front = (i, flip) => cloneVariant(`op front ${i}${flip}`, 1, () => {
  const w = way(i, flip), g = group(), s = new THREE.Shape(), X = 3.75, Y = 1.85, edge = outline(w, w.half + 0.12);
  for (let k = 0; k < 72; k++) { const a = k / 72 * PI * 2, e = v => Math.sign(v) * abs(v) ** 0.42, x = e(cos(a)) * X, y = e(sin(a)) * Y; k ? s.lineTo(x, y) : s.moveTo(x, y); }
  s.holes.push(new THREE.Path(edge.map(q => new THREE.Vector2(...q))));
  g.add(tinted(new THREE.ExtrudeGeometry(s, { depth: 0.34, bevelEnabled: true, bevelSize: 0.13, bevelThickness: 0.13, bevelSegments: 4, curveSegments: 14 }).translate(0, 0, -0.47), CLOTH));
  g.add(at(block(7.2, 3.0, 0.05, INSIDE), 0, 0, -0.5)); // the lining
  for (let k = 0; k < 70; k++) { const a = k * 2.4, r = Math.sqrt(k / 70), x = cos(a) * r * 3.5, y = sin(a) * r * 1.62; if (nearest(w, x, y)[1] > w.half + 0.4) g.add(at(size(ball(0.095, SPOT[i], MATTE, 12, 8), 1, 1, 0.16), x, y, -0.002)); }
  // the zip's teeth, all the way round, and its pull, waiting at the end
  const teeth = outline(w, w.half); let run = 0; teeth.forEach((q, k) => { const n = teeth[(k + 1) % teeth.length], l = hypot(n[0] - q[0], n[1] - q[1]), a = Math.atan2(n[1] - q[1], n[0] - q[0]); for (; run < l; run += 0.135) { const t = run / l; g.add(at(block(0.075, 0.1, 0.09, BRASS, GLOSS), q[0] + (n[0] - q[0]) * t, q[1] + (n[1] - q[1]) * t, -0.12, 0, 0, a)); } run -= l; });
  return g;
});
const SKIN = 0xf0bd92, BLUSH = 0xe89a84;
// the rest of him, lying with his head to the right
const patient = () => cloneVariant('op patient', 1, () => {
  const g = group(at(size(ball(2.1, 0x7fa9c4, MATTE, 30, 18), 1.75, 0.9, 0.46), 0, 0, -1.55));
  for (const s of [-1, 1]) { g.add(rod([-3.0, s * 0.85, -1.45], [-5.8, s * 1.0, -0.8], 0.72, 0x7fa9c4, MATTE, 18), at(size(ball(0.78, 0x7fa9c4, MATTE, 18, 12), 0.75, 1, 1.25), -6.1, s * 1.0, -0.3), rod([3.0, s * 1.55, -0.8], [1.3, s * 2.5, -0.62], 0.46, 0x7fa9c4, MATTE, 16), at(ball(0.46, 0x7fa9c4, MATTE, 16, 10), 1.3, s * 2.5, -0.62), rod([1.3, s * 2.5, -0.62], [-0.3, s * 2.42, -0.5], 0.4, 0x7fa9c4, MATTE, 16), at(size(ball(0.42, SKIN, MATTE, 16, 10), 1.1, 1, 0.8), -0.62, s * 2.4, -0.45), at(hoop(0.4, 0.1, 0xf6efdc, MATTE, 8, 20), -0.28, s * 2.42, -0.5, 0, HALF, 0)); for (let f = 0; f < 3; f++) g.add(rod([-0.85, s * (2.24 + f * 0.17), -0.4], [-1.18, s * (2.22 + f * 0.19), -0.36], 0.1, SKIN, MATTE, 10)); }
  return g;
});
const FACE = () => { // built looking at you, then laid on its side
  const g = cloneVariant('op face', 1, () => { const o = group(at(size(ball(1.28, SKIN, MATTE, 32, 24), 1, 1.02, 0.86), 0, 0, 0), at(ball(0.22, 0xe58f78, MATTE, 16, 12), 0, -0.12, 1.12), at(size(ball(1.3, 0x7fa9c4, MATTE, 28, 16), 1.02, 0.72, 0.9), 0, 0.66, -0.1), at(hoop(1.1, 0.17, 0xf6efdc, MATTE, 10, 34), 0, 0.42, 0.02, HALF - 0.12), at(cone(0.75, 1.5, 0x7fa9c4, MATTE, 22), 0.42, 1.75, -0.2, 0, 0, -0.5), at(ball(0.3, 0xf6efdc, MATTE, 14, 10), 0.86, 2.35, -0.2));
    for (const s of [-1, 1]) o.add(at(size(ball(0.25, SKIN, MATTE, 14, 10), 0.6, 1, 0.8), s * 1.26, -0.05, 0), at(size(ball(0.3, BLUSH, MATTE, 16, 10), 1, 0.75, 0.3), s * 0.72, -0.4, 0.83), at(ball(0.27, 0xfbf8ee, GLOSS, 20, 14), s * 0.42, 0.16, 0.86)); for (let i = 0; i < 8; i++) o.add(at(ball(0.045, 0x8a6a4a, MATTE, 6, 5), (i - 3.5) * 0.17, -0.86 - (i % 2) * 0.09, 0.72)); return o; });
  const pupils = [-1, 1].map(s => at(ball(0.13, 0x1c1a20, GLOSS, 14, 10), s * 0.42, 0.16, 1.06)), lids = [-1, 1].map(s => at(size(ball(0.3, SKIN, MATTE, 18, 12), 1, 1, 1), s * 0.42, 0.16, 0.84)), brows = [-1, 1].map(s => at(pill(0.065, 0.32, 0x7a5236, MATTE, 8), s * 0.44, 0.52, 1.0, 0, 0, HALF));
  const smile = at(hoop(0.34, 0.06, 0x7a3230, MATTE, 8, 20, PI), 0, -0.38, 0.98, 0.2, 0, PI), open = at(size(ball(0.32, 0x5c2430, MATTE, 18, 12), 1.1, 0.8, 0.4), 0, -0.55, 0.94), tongue = at(size(ball(0.2, 0xd9707a, MATTE, 14, 8), 1, 0.55, 0.5), 0, -0.68, 1.02);
  const all = group(g, ...pupils, ...lids, ...brows, smile, open, tongue); return { all, pupils, lids, brows, smile, open, tongue };
};
// the same man before you start, zip done up, for the operating table out in the ward (ward.js). Head at -x, lying on y = 0
export const onTable = () => {
  const s = new THREE.Shape(), w = way(0, 0), face = FACE(), him = group(patient(), face.all); at(face.all, 4.75, 0, -0.75, 0, 0, -HALF + 0.24);
  for (const o of face.lids) o.position.z = 0.66; face.open.removeFromParent(); face.tongue.removeFromParent();
  for (let k = 0; k < 40; k++) { const a = k / 40 * PI * 2, e = v => Math.sign(v) * abs(v) ** 0.42, x = e(cos(a)) * 3.75, y = e(sin(a)) * 1.85; k ? s.lineTo(x, y) : s.moveTo(x, y); }
  him.add(tinted(new THREE.ExtrudeGeometry(s, { depth: 0.34, bevelEnabled: true, bevelSize: 0.13, bevelThickness: 0.13, bevelSegments: 2 }).translate(0, 0, -0.47), CLOTH));
  for (let k = 0; k < 70; k++) { const a = k * 2.4, r = Math.sqrt(k / 70), x = cos(a) * r * 3.5, y = sin(a) * r * 1.62; if (nearest(w, x, y)[1] > 0.4) him.add(at(size(ball(0.11, SPOT[0], MATTE, 8, 6), 1, 1, 0.3), x, y, 0)); }
  for (let i = 4; i < N; i += 4) { const [x, y] = w.p[i], [u, v] = w.p[i - 1]; him.add(at(block(w.step * 3.4, 0.2, 0.1, BRASS, GLOSS), x, y, 0.02, 0, 0, Math.atan2(y - v, x - u))); }
  him.scale.setScalar(0.172); him.position.y = 0.335; him.rotation.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)));
  return group(him);
};
// what he swallowed. Each is about 0.3 across, held at the middle
const THINGS = {
  'an alarm clock': () => { const g = group(at(tube(0.26, 0.26, 0.14, 0xd2503f, GLOSS, 24), 0, 0, 0, HALF), at(disc(0.21, 0xfbf5e2, MATTE, 24), 0, 0, 0.075), rod([0, 0, 0.09], [0, 0.14, 0.09], 0.017, 0x23262b), rod([0, 0, 0.09], [0.1, -0.04, 0.09], 0.017, 0x23262b), rod([-0.09, 0.32, 0], [0.09, 0.32, 0], 0.018, 0xc9ced2, GLOSS)); for (const s of [-1, 1]) g.add(at(size(ball(0.1, BRASS, GLOSS, 14, 9), 1, 0.75, 1), s * 0.15, 0.27, 0, 0, 0, -s * 0.5), rod([s * 0.13, -0.2, 0], [s * 0.19, -0.3, 0], 0.03, 0x8a342c)); return g; },
  'a rubber duck': () => group(at(size(ball(0.23, 0xf2c62e, GLOSS, 18, 12), 1.25, 0.82, 0.95), 0, -0.08, 0), at(ball(0.155, 0xf2c62e, GLOSS, 16, 12), 0.12, 0.17, 0), at(size(ball(0.07, 0xe0782c, GLOSS, 10, 7), 1.5, 0.5, 1), 0.29, 0.15, 0.02), at(ball(0.026, 0x17181b, GLOSS, 8, 6), 0.19, 0.22, 0.12), at(cone(0.09, 0.2, 0xf2c62e, GLOSS, 10), -0.28, 0.02, 0, 0, 0, 0.9)),
  'a television remote': () => { const g = group(slab(0.62, 0.22, 0.1, 0x2b2f38, GLOSS, 0.04)); g.add(at(disc(0.03, 0xd2503f, MATTE, 12), -0.24, 0.04, 0.056)); for (let i = 0; i < 9; i++) g.add(at(disc(0.024, 0xd8dcd8, MATTE, 10), -0.12 + Math.floor(i / 3) * 0.11, (i % 3 - 1) * 0.065, 0.056)); g.add(at(slab(0.1, 0.15, 0.02, 0x4f8f86, MATTE, 0.005), 0.23, 0, 0.052)); g.rotation.z = 0.25; return group(g); },
  'an odd sock': () => { const g = group(rod([-0.1, 0.28, 0], [-0.1, -0.06, 0], 0.115, 0xc05f4c, MATTE, 16), rod([-0.1, -0.1, 0], [0.2, -0.16, 0], 0.115, 0xc05f4c, MATTE, 16), at(ball(0.118, 0xf2e6c8, MATTE, 14, 10), -0.1, -0.09, 0), at(ball(0.118, 0xf2e6c8, MATTE, 14, 10), 0.2, -0.16, 0)); for (const y of [0.05, 0.15, 0.25]) g.add(at(tube(0.121, 0.121, 0.045, 0xf2e6c8, MATTE, 16), -0.1, y, 0)); return g; },
  'a sandwich': () => { const tri = (c, z, t, k = 1) => { const m = tube(0.32 * k, 0.32 * k, t, c, MATTE, 3); return at(m, 0, 0, z, HALF); }; return group(tri(0xf0dcae, 0.1, 0.07), tri(0x7fae4c, 0.045, 0.04, 1.08), tri(0xd2503f, 0.0, 0.04, 1.02), tri(0xf2c62e, -0.04, 0.035, 1.07), tri(0xf0dcae, -0.09, 0.07), tri(0xb8803f, 0.09, 0.06, 1.06), tri(0xb8803f, -0.095, 0.06, 1.06)); },
  'a golf ball': () => { const g = group(ball(0.21, 0xf6f4ea, GLOSS, 22, 16)); for (let i = 0; i < 60; i++) { const y = 1 - (i + 0.5) / 30, r = Math.sqrt(1 - y * y), a = i * 2.4; g.add(at(ball(0.022, 0xc9ccc2, MATTE, 6, 4), cos(a) * r * 0.203, y * 0.203, sin(a) * r * 0.203)); } return g; },
};
const NAMES = Object.keys(THINGS), thing = n => cloneVariant('op ' + n, 1, THINGS[n]);
const tweezers = () => cloneVariant('op tweezers', 1, () => { const g = group(); for (const s of [-1, 1]) g.add(rod([-0.75, 0, 0], [0.45, s * 0.2, 0], 0.05, 0xc7ccd0, GLOSS, 10), rod([0.45, s * 0.2, 0], [TOOL - 0.08, s * 0.24, -0.42], 0.042, 0xc7ccd0, GLOSS, 10), at(ball(0.06, 0xc05f4c, GLOSS, 10, 8), TOOL - 0.06, s * 0.235, -0.42)); g.add(at(ball(0.075, 0xc7ccd0, GLOSS, 12, 8), -0.75, 0, 0)); return g; });
const theatre = () => cloneVariant('op theatre', 1, () => {
  const g = group(at(block(40, 26, 0.3, 0xa9c4b4), 0, 0, -6)); for (let x = -9; x <= 9; x++) for (let y = -6; y <= 6; y++) if ((x + y) % 2) g.add(at(block(1.9, 1.9, 0.04, 0xbcd3c2), x * 2, y * 2, -5.84));
  g.add(at(slab(16.5, 6.3, 0.5, 0x86a99a, MATTE, 0.2), -0.3, 0, -2.4), at(slab(15.8, 5.9, 0.3, 0xe6ece2, MATTE, 0.14), -0.3, 0, -2.1), at(size(ball(1.7, 0xf4f3ea, MATTE, 24, 14), 0.85, 1.25, 0.3), 5.3, 0, -1.9)); // table, sheet, pillow
  return g;
});
const dish = () => cloneVariant('op dish', 1, () => { const g = group(at(slab(3.0, 1.0, 0.1, 0xaeb7b8, GLOSS, 0.05), 0, 0, 0)); for (const s of [-1, 1]) g.add(at(slab(3.1, 0.09, 0.26, 0xc7ccd0, GLOSS, 0.03), 0, s * 0.52, 0.08), at(slab(0.09, 1.1, 0.26, 0xc7ccd0, GLOSS, 0.03), s * 1.52, 0, 0.08)); return g; });

function create(ctx) {
  const { root, base, player } = ctx, order = [...NAMES].sort(() => Math.random() - 0.5).slice(0, 3), flips = [0, 1, 2].map(() => +(Math.random() < 0.5));
  const back = theatre(), stage = group(), him = group(), roll = group(), body = patient(), face = FACE(), dishy = dish(); root.add(back, stage); stage.add(him, dishy); him.add(roll, face.all); roll.add(body); at(face.all, 4.75, 0, -0.75, 0, 0, -HALF + 0.24); at(dishy, 2.6, -2.5, 0.2, -0.3);
  const fronts = flips.map((f, i) => { const o = front(i, f); o.visible = !i; roll.add(o); return o; }), items = order.map((n, i) => { const o = thing(n); o.visible = !i; stage.add(o); return o; });
  const mine = group(), hand = holding(player.species), tool = tweezers(); hand.name = 'hand'; hand.scale.setScalar(0.78); tool.scale.setScalar(1); mine.add(hand, tool); stage.add(mine); mine.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const mark = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }), goal = new THREE.Mesh(shape('Ring', 0.26, 0.34, 40), mark(0xffc62e)), dots = Array.from({ length: 6 }, () => new THREE.Mesh(shape('Circle', 0.05, 16), goal.material)); for (const m of [goal, ...dots]) { m.renderOrder = 9; m.visible = false; stage.add(m); }
  const words = document.getElementById('toast').style; words.top = '88%';
  const S = { phase: 'intro', t: 0, left: LIMIT, used: 0, n: 0, x: -2.75, y: 0, vx: 0, vy: 0, hx: -8, hy: -4, grip: 0, i: 0, calm: 0, laugh: 0, sneeze: null, next: rand(2.2, 3.6), beat: 0, begun: false, steady: 0, blink: 2 };
  lightFor({ sun: 2.1, sunColor: 0xf4ffec, hemi: 0.85 });
  let w = way(0, flips[0]); S.x = w.p[0][0]; S.y = w.p[0][1];
  const phase = p => { S.phase = p; S.t = 0; }, world = (x, y, z = 0) => stage.localToWorld(new THREE.Vector3(x, y, z)), say = (t, s = 1.5) => toast(t, s);
  function tickle(why) {
    if (S.calm > 0 || S.phase !== 'play') return; S.used++; S.laugh = 1.1; S.calm = 1.2; S.sneeze = null; sfx.buzzer(); sfx.giggle(4 + S.used * 2); G.camShake = 0.22; const b = w.p[max(0, S.i - Math.round(1.1 / w.step))]; S.from = [S.x, S.y]; S.to = b; S.vx = S.vy = 0;
    if (S.used >= LIVES) return lose('HE CANNOT STOP LAUGHING'); say(why ?? ['THE SIDES ARE TICKLISH', 'ONE MORE TICKLE AND HE GOES HOME'][S.used - 1], 1.5); phase('slip');
  }
  function lose(text) { phase('lost'); say(text, 2.2); sfx.giggle(9); }
  function gotIt() { sfx.plop(); sfx.zip(0.7); sparks(world(S.x, S.y, 0.5), 8); say(`HE SWALLOWED ${order[S.n].toUpperCase()}`, 1.7); S.from = [S.x, S.y]; S.sneeze = null; phase('lift'); }
  const game = {
    done: null, S, get way() { return w; },
    update(dt, camera, real) {
      S.t += dt; const t = G.time, play = S.phase === 'play', held = (...k) => k.some(q => ctx.held(q) || ctx.pressed(q)), hold = held(' ');
      if (S.phase === 'intro' && (S.t > 1.5 || (S.t > 0.7 && ctx.pressed(' ')))) phase('play');
      S.calm = max(0, S.calm - dt); S.laugh = max(0, S.laugh - dt); S.steady = damp(S.steady, hold ? 1 : 0, 14, dt);
      if (play) {
        const h = +held('ArrowRight', 'd') - +held('ArrowLeft', 'a'), v = +held('ArrowUp', 'w') - +held('ArrowDown', 's'), l = hypot(h, v) || 1, go = hold ? 0 : SPEED;
        S.vx = damp(S.vx, h / l * go, 11, dt); S.vy = damp(S.vy, v / l * go, 11, dt); S.x += S.vx * dt; S.y += S.vy * dt; if (h || v || hold) S.begun = true;
        if (S.begun) { S.left -= dt; S.beat -= dt; if (S.beat < 0) { S.beat = S.left < 12 ? 0.5 : 1; sfx.monitor(); } if (S.left <= 0) lose('VISITING TIME IS OVER'); }
        // he can feel one coming
        if (S.begun && S.n && !S.sneeze && (S.next -= dt) < 0 && S.calm <= 0) { S.sneeze = { t: 0 }; sfx.sniff(); }
        if (S.sneeze) { const z = S.sneeze, was = z.t; z.t += dt; if (was < 1.5 && z.t >= 1.5) { sfx.sneeze(); G.camShake = 0.35; const f = face.all.position; burst(world(f.x - 0.3, 0.5, 1), { count: 14, color: 0xdff0f4, speed: 3, up: 2, size: 0.07, life: 0.6 }); if (!hold) { const p = w.p[S.i]; S.x += (S.x < p[0] ? -1 : 1) * 0.12; S.y += (S.y < p[1] ? -1 : 1) * 0.6; tickle('HOLD SPACE WHEN HE SNEEZES'); } } if (z.t > 2) { S.sneeze = null; S.next = rand(3.2, 5); } }
        const [i, d] = nearest(w, S.x, S.y); S.i = i; if (S.phase === 'play') { if (hypot(S.x - w.p[N][0], S.y - w.p[N][1]) < OUT) gotIt(); else if (d > w.half - ROOM) { if (S.calm > 0) { const p = w.p[i], k = (w.half - ROOM) / d; S.x = p[0] + (S.x - p[0]) * k; S.y = p[1] + (S.y - p[1]) * k; } else tickle(); } }
      }
      if (S.phase === 'slip') { const k = min(1, S.t / 0.5), e = 1 - (1 - k) ** 3; S.x = S.from[0] + (S.to[0] - S.from[0]) * e; S.y = S.from[1] + (S.to[1] - S.from[1]) * e; if (S.t > 0.7) { phase('play'); S.calm = 0.5; } }
      const it = items[min(S.n, 2)], slot = 1.6 + min(S.n, 2) * 1.0;
      if (S.phase === 'lift') { // up, over, and into the dish; then he rolls over to show you the next one
        const k = clamp(S.t / 0.75, 0, 1), e = k * k * (3 - 2 * k); S.x = S.from[0] + (slot - S.from[0]) * e; S.y = S.from[1] + (-2.5 - S.from[1]) * e; S.up = sin(k * PI) * 1.5 + e * 0.35; if (k === 1 && !S.landed) { S.landed = true; sfx.clank(); }
        if (S.landed) { it.position.set(slot, -2.5, 0.42); if (S.n === 2) { phase('won'); S.n = 3; sfx.roar(); say('YOU GOT EVERYTHING OUT', 1.6); } else { S.landed = false; S.up = 0; phase('roll'); } }
      }
      if (S.phase === 'roll') { const k = clamp((S.t - 0.25) / 0.8, 0, 1), e = k * k * (3 - 2 * k); roll.rotation.x = -e * PI * 2; if (k > 0.5 && !S.turned) { S.turned = true; fronts[S.n].visible = false; S.n++; fronts[S.n].visible = true; items[S.n].visible = true; w = way(S.n, flips[S.n]); [S.nx, S.ny] = w.p[0]; sfx.zip(); } S.x = damp(S.x, -4.4, 5, dt); S.y = damp(S.y, -2.4, 5, dt);
        if (k === 1) { roll.rotation.x = 0; S.turned = false; [S.x, S.y] = w.p[0]; S.i = 0; S.vx = S.vy = 0; S.next = rand(1.6, 2.8); S.reach = 0; phase('reach'); } }
      if (S.phase === 'reach' && S.t > 0.45) phase('play');
      // your hand, on the end of whatever it is holding
      const held_ = play || S.phase === 'slip' || S.phase === 'lift' || S.phase === 'reach' || S.phase === 'intro', bye = S.phase === 'won' || S.phase === 'lost', sway = (1 - S.steady) * (sin(t * 2.3) * 0.012 + sin(t * 3.7) * 0.008), ix = S.x, iy = S.y + (play ? sway : 0), up = S.phase === 'lift' ? S.up ?? 0 : 0;
      if (held_ && !(S.phase === 'roll')) it.position.set(ix, iy, -0.1 + up);
      if (S.phase === 'roll' && S.turned) { const n = items[S.n]; n.position.set(S.nx, S.ny, -0.1); n.visible = roll.rotation.x < -PI * 1.6; }
      it.rotation.z = play ? S.vx * -0.07 + sin(t * 2) * 0.03 : it.rotation.z * 0.9;
      const tx = bye ? -9 : S.phase === 'roll' ? S.x : ix, ty = bye ? -5 : S.phase === 'roll' ? S.y : iy, k = S.phase === 'intro' || S.phase === 'reach' ? 9 : bye ? 4 : 40; S.hx = damp(S.hx, tx - cos(TILT) * TOOL, k, dt); S.hy = damp(S.hy, ty - sin(TILT) * TOOL, k, dt); mine.position.set(S.hx, S.hy, 0.42 + up); mine.rotation.set(0, 0, TILT + S.vy * 0.02);
      // him: watching the tweezers, laughing, or about to sneeze
      const L = S.laugh > 0 || S.phase === 'lost' ? 1 : 0, z = S.sneeze ? clamp(S.sneeze.t / 1.5, 0, 1) : 0, blown = S.sneeze?.t > 1.5; S.blink -= dt; if (S.blink < 0) S.blink = rand(2, 4);
      him.position.set(L * sin(t * 31) * 0.05, L * abs(sin(t * 17)) * 0.07 + (blown ? sin(t * 40) * 0.06 : 0), 0); roll.scale.setScalar(1 + sin(t * 1.6) * 0.004); face.all.rotation.set(-z * 0.3 + (blown ? 0.6 : 0), 0, -HALF + 0.24 + L * sin(t * 15) * 0.08);
      const ex = clamp((S.x - 4.75) * 0.03, -0.1, 0.1), ey = clamp(S.y * 0.05, -0.1, 0.1); face.pupils.forEach((p, i) => p.position.set((i ? 0.42 : -0.42) - ey, 0.16 + ex, 1.06)); const shut = L || z > 0.35 ? 1 : S.blink < 0.12 ? 1 : 0.0; face.lids.forEach(o => { o.position.z = shut ? 0.9 : 0.66; o.position.y = shut ? 0.16 : 0.24; }); face.brows.forEach((b, i) => { b.position.y = 0.55 + z * 0.16 + L * 0.08; b.rotation.z = HALF + (i ? -1 : 1) * (z * 0.5 - L * 0.25); });
      const gape = L ? 0.75 + abs(sin(t * 15)) * 0.5 : blown ? 1.3 : z * 0.9; face.open.visible = face.tongue.visible = gape > 0.06; face.open.scale.set(1.1, 0.8 * gape, 0.4); face.smile.visible = gape <= 0.06; face.smile.scale.setScalar(S.phase === 'won' ? 1.35 : 0.8);
      if (S.phase === 'won') { S.conf = (S.conf ?? 0) - dt; if (S.conf < 0) { S.conf = 0.15; burst(world(rand(-5, 5), 3.4, 1), { count: 8, color: [0xf2c62e, 0x7fa9c4, 0xd2503f, 0xf6efdc], speed: 2.2, up: 0, size: 0.1, life: 1.8, gravity: -4 }); } if (S.t > 2.2) game.done = { won: true, points: 1200 + Math.round(max(0, S.left)) * 30 + (S.used ? 0 : 400), coins: 9, text: 'HE FEELS MUCH BETTER' }; }
      if (S.phase === 'lost' && S.t > 2.5) game.done = { won: false, points: 0, coins: 0, text: 'HE HAS GONE HOME' };
      if (S.fov === undefined) S.fov = camera.fov; const wide = max(1, 1.62 / camera.aspect), sh = G.camShake * 0.2; camera.fov = 33; camera.updateProjectionMatrix(); camera.position.set(base.x + 0.15 + rand(-sh, sh), base.y - 1.3 + rand(-sh, sh), base.z + 12.4 * wide); camera.lookAt(base.x + 0.15, base.y - 0.1, base.z);
      // what to do this second
      const guide = play || S.phase === 'reach' || S.phase === 'intro', ahead = w.p[min(N, S.i + Math.round(0.62 / w.step))], dx = ahead[0] - S.x - S.vx * 0.2, dy = ahead[1] - S.y - S.vy * 0.2, /* for where you will be once you have read it */ q = hypot(dx, dy) || 1, on = (v, was) => v > (was ? 0.3 : 0.42), dir = S.dir ??= {}; dir.r = on(dx / q, dir.r); dir.l = on(-dx / q, dir.l); dir.u = on(dy / q, dir.u); dir.d = on(-dy / q, dir.d);
      const keys = [dir.u && '↑', dir.d && '↓', dir.l && '←', dir.r && '→'].filter(Boolean).map(a => `<b>${a}</b>`).join(' and ');
      goal.visible = guide; goal.position.set(w.p[N][0], w.p[N][1], 0.2); goal.scale.setScalar(1 + sin(t * 6) * 0.08); dots.forEach((o, i) => { const at_ = S.i + Math.round((0.42 + i * 0.34) / w.step); o.visible = guide && at_ < N - 6; if (o.visible) o.position.set(w.p[at_][0], w.p[at_][1], 0.2); });
      const todo = S.phase === 'won' ? 'You got everything out' : S.phase === 'lost' ? 'The operation is over' : S.phase === 'slip' ? 'Keep away from the sides' : S.phase === 'lift' ? 'Got it' : S.phase === 'roll' ? 'He is rolling over' : S.sneeze ? 'He is going to sneeze. Hold <b>Space</b>' : `Hold ${keys} to follow the dots`;
      ctx.hud(`<div class="todo">${todo}</div>${min(S.n + (S.phase === 'lift' && S.landed ? 1 : 0), 3)} of 3 things out, ${S.used} of ${LIVES} tickles`); ctx.bar(S.left / LIMIT);
    },
    dispose() { words.top = ''; if (S.fov) { G.camera.fov = S.fov; G.camera.updateProjectionMatrix(); } },
  };
  say('LIFT THEM OUT WITHOUT TICKLING HIM', 1.8); return game;
}

// built one piece at a time behind the menu: null means ask again
const jobs = [theatre, patient, dish, tweezers, () => FACE().all, ...NAMES.map(n => () => thing(n)), ...[0, 1, 2].flatMap(i => [0, 1].map(f => () => front(i, f)))]; let built = null;
export default {
  id: 'operation', title: 'THE OPERATION', color: 0x4f8f86, place: 'ward',
  goal: 'Pull out the three things he swallowed without touching the sides.',
  controls: [['Arrows', 'move the tweezers'], ['Space', 'hold it when he sneezes']],
  sky: { top: 0xb9d2c4, bot: 0xd3e2d6, near: 60, far: 220 },
  warm() { built ??= group(); if (jobs.length) { built.add(jobs.shift()()); return null; } return built; },
  create,
};
