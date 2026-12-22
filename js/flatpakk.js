import * as THREE from 'three';
import { G, HALF_W, LANE, rand, pick, shuffle, clamp, laneOf } from './game.js';
import { burst, dust, popup, sfx, sfxAt } from './fx.js';
import { addHit } from './combat.js';
import { cloneVariant, setFaded } from './bake.js';
import { MATTE, GLOSS, LAMP, at, size, group, ball, tube, block, pill, cone, hoop, lathe, rod, shell } from './kit.js';
import { labelSheet, fit } from './labels.js';
import { throwMesh } from './physics.js';
import { pushRollerBack } from './roller.js';
import { count } from './record.js';
import { seeded } from './seed.js';
import { folk, moving, bits, live, facing, slab, near, stride, bob, v3 } from './shopfolk.js';
import './shopsounds.js';

// FLATPAKK (with a ring on the A): a furniture shop where nothing is furniture yet.
// The arrows on the floor lead to wardrobes that swallow you and sofa beds that throw you back. The gaps in the walls are real.
const { sin, cos, abs, min, max, PI, random } = Math, HALF = PI / 2;
const NAME = 'FLATP\u00c5KK', BLUE = 0x21539b, YELLOW = 0xf6c731, PINE = 0xd9ab6b, PALE = 0xecd0a0, WHITE = 0xf4efe4, DARK = 0x33302e, RED = 0xc8503c, GREEN = 0x5d8a5c, STEEL = 0xaeb4b6;
export const LOOKS = {
  flats: { tex: 'aisle', kind: 'flat', lethal: true, speed: [3.6, 6.4], gap: [8, 16] },
  fork: { tex: 'depot', kind: 'fork', lethal: true, speed: [4.4, 7], gap: [10, 18] },
  meat: { tex: 'cafe', kind: 'meat', lethal: true, speed: [4, 6.8], gap: [6, 12] },
};
export const DEATHS = {
  flat: ['DELIVERED FLAT', 'SOME ASSEMBLY REQUIRED'], rider: ['RUN OVER BY A TODDLER', 'WHERE ARE THE PARENTS'], wardrobe: ['A WARDROBE WALKED INTO YOU', 'PUT AWAY FOR GOOD'], fork: ['HIT BY A FORKLIFT', 'PUT ON THE TOP SHELF'], meat: ['FLATTENED BY A MEATBALL', 'SERVED WITH GRAVY'],
};
export const DOTS = { flat: '#d9ab6b', rider: '#c8503c', wardrobe: '#f4efe4', fork: '#f6c731', meat: '#7a4527' };
export const COLORS = { flats: '#a8917c', fork: '#8a8580', meat: '#e4b078' };

// ---------------- lettering ----------------
const SIGNS = [
  ['WAY OUT', 'FOLLOW THE ARROWS'], ['SHORTCUT', 'IT IS LONGER'], ['CH\u00c5IRS', 'YOU HAVE TO BUILD THEM'], ['BEDS', 'PLEASE DO NOT SLEEP HERE'], ['MEATBALLS', 'THEY ARE LOOSE'], ['KITCHENS', 'NONE OF THE TAPS WORK'], ['AISLE 47', 'YOUR ITEM IS IN AISLE 2'], ['RETURNS', 'YOU WILL BE BACK'],
  ['D\u00cbSKS', 'YOU HAVE TO BUILD THEM'], ['SH\u00cbLVES', 'YOU HAVE TO BUILD THEM'],
];
const sign = labelSheet(SIGNS, 2, 512, 224, (k, [big, small], w, h) => { k.fillStyle = '#21539b'; k.fillRect(0, 0, w, h); k.fillStyle = '#f6c731'; k.beginPath(); k.roundRect(16, 16, w - 32, h - 32, 26); k.fill(); k.fillStyle = '#21539b'; fit(k, big, w / 2, 92, 420, 98); fit(k, small, w / 2, 168, 420, 40); });
const GOODS = [['SKR\u00d6T', '19.99'], ['W\u00d6BBEL', '24.50'], ['KN\u00c4KK', '8.00'], ['SPL\u00c5TT', '12.99'], ['LUMP', '3.00'], ['F\u00d6RG\u00c4T', '49.00']];
const tag = labelSheet(GOODS, 2, 256, 160, (k, [name, cost], w, h) => { k.fillStyle = '#f6c731'; k.fillRect(0, 0, w, h); k.fillStyle = '#21539b'; k.fillRect(0, 0, w, 74); k.fillStyle = '#fff'; fit(k, name, w / 2, 40, 230, 60); k.fillStyle = '#26304a'; fit(k, cost, w / 2, 118, 230, 68); });
const box = labelSheet(GOODS, 2, 384, 96, (k, [name], w, h) => { k.fillStyle = '#c49a63'; k.fillRect(0, 0, w, h); k.fillStyle = '#21539b'; fit(k, name, 150, 50, 260, 74); k.lineWidth = 7; k.strokeStyle = '#21539b'; k.strokeRect(306, 20, 54, 54); k.beginPath(); k.moveTo(333, 62); k.lineTo(333, 34); k.moveTo(321, 44); k.lineTo(333, 32); k.lineTo(345, 44); k.stroke(); });
const PAPERS = ['#8fb0a4', '#d9a58c', '#b6c0d2', '#dcc27c'];
const paper = labelSheet(PAPERS, 2, 512, 256, (k, c, w, h) => { const i = PAPERS.indexOf(c); k.fillStyle = c; k.fillRect(0, 0, w, h); k.fillStyle = k.strokeStyle = 'rgba(255,255,255,0.4)'; k.lineWidth = 5; for (let x = 16; x < w; x += 32) for (let y = 16; y < h; y += 32) { k.beginPath(); if (i === 0) { k.ellipse(x - 5, y, 9, 4, 0.8, 0, 7); k.ellipse(x + 5, y, 9, 4, -0.8, 0, 7); k.fill(); } else if (i === 1) { k.arc(x, y + 6, 11, PI, 0); k.stroke(); } else if (i === 2) { k.moveTo(x, y - 16); k.lineTo(x, y + 16); k.stroke(); } else { k.moveTo(x, y - 9); k.lineTo(x + 9, y); k.lineTo(x, y + 9); k.lineTo(x - 9, y); k.fill(); } } });

// ---------------- things that go past ----------------
const wheels = (g, xs, zs, r = 0.1) => { for (const x of xs) for (const z of zs) g.add(at(tube(r, r, 0.07, 0x1c1d20, GLOSS, 14), x, r, z, HALF)); };
const pack = (g, x, y, z, w, h, d, i, rz = 0) => { g.add(at(slab(w, h, d, 0xc49a63, MATTE, 0.02), x, y, z, 0, 0, rz)); for (const s of [-1, 1]) g.add(at(box(i, w * 0.92, h * 0.86), x, y, z + s * (d / 2 + 0.006), 0, s > 0 ? 0 : PI, s * rz)); };
let flats = 0;
function trolley() { // one pushes, one points
  const k = flats++, g = group(at(slab(2.3, 0.09, 1.0, BLUE, GLOSS, 0.03), 0.4, 0.27, 0), rod([-0.72, 0.27, -0.42], [-0.78, 1.05, -0.42], 0.03, STEEL, GLOSS), rod([-0.72, 0.27, 0.42], [-0.78, 1.05, 0.42], 0.03, STEEL, GLOSS), rod([-0.78, 1.05, -0.45], [-0.78, 1.05, 0.45], 0.035, YELLOW, GLOSS, 9)); wheels(g, [-0.5, 1.3], [-0.38, 0.38], 0.12);
  pack(g, 0.45, 0.43, 0, 2.7, 0.2, 0.8, k); pack(g, 0.35, 0.65, 0, 2.4, 0.2, 0.7, k + 1); pack(g, 0.6, 0.85, 0.02, 1.9, 0.16, 0.55, k + 3, k % 2 ? 0.05 : -0.04); if (k % 2) g.add(at(lathe([[0, 0], [0.16, 0], [0.2, 0.26], [0, 0.26]], WHITE, MATTE, 16), 0.2, 0.94, 0), at(size(ball(0.26, 0x4f8a5a, MATTE, 11, 8), 1, 1.2, 1), 0.2, 1.42, 0)); else g.add(at(slab(0.7, 0.5, 0.16, RED, MATTE, 0.07), 0.3, 1.18, 0, 0, 0, 0.1));
  g.add(at(folk(k, { arms: 'push', top: [0x7a9a6a, 0xb5677a, 0x5a86a8][k % 3], legs: 0x4a4038, mouth: 'cross' }), -1.22, 0, -0.14, 0, 0, -0.1), at(folk(k + 3, { arms: 'swing', armR: 'up', top: [0xe0a040, 0x6a7fa8, 0xc87a5a][k % 3], legs: 0x35405a, mouth: 'oh', long: true }), -1.75, 0, 0.3));
  return { mesh: group(g), w: 3.7, h: 1.6, d: 1.05, mass: 1.6, hp: 1, score: 200, type: 'flatbed trolley', kind: 'flat', bits: [PINE, 0xc49a63, BLUE], horn: 'scream' };
}
let kids = 0;
function rider() { // nobody is pushing
  const k = kids++, g = group(at(slab(1.7, 0.09, 0.9, BLUE, GLOSS, 0.03), 0, 0.27, 0), rod([-0.8, 0.27, -0.38], [-0.86, 1.05, -0.38], 0.03, STEEL, GLOSS), rod([-0.8, 0.27, 0.38], [-0.86, 1.05, 0.38], 0.03, STEEL, GLOSS), rod([-0.86, 1.05, -0.42], [-0.86, 1.05, 0.42], 0.035, YELLOW, GLOSS, 9)); wheels(g, [-0.65, 0.65], [-0.34, 0.34], 0.12);
  const a = folk(k + 1, { arms: 'up', top: RED, legs: 0x35405a, mouth: 'grin', walk: false }); a.scale.setScalar(0.72); const b = folk(k + 2, { arms: 'lap', sit: true, top: YELLOW, legs: 0x4a6a4a, mouth: 'grin' }); b.scale.setScalar(0.72); g.add(at(a, -0.45, 0.31, 0, 0, 0, -0.14), at(b, 0.3, 0.02, 0));
  return { mesh: group(g), w: 1.9, h: 1.5, d: 0.95, mass: 0.9, hp: 1, score: 170, type: 'child on a trolley', kind: 'rider', soft: true, horn: 'scream', speedFactor: 1.15 };
}
function walkingWardrobe() { // two pairs of legs and no idea
  const g = group(at(slab(2.3, 1.1, 0.7, PALE, MATTE, 0.04), 0, 1.15, 0, 0, 0, 0.05), at(slab(2.36, 0.06, 0.76, PINE, MATTE, 0.02), 0, 0.6, 0, 0, 0, 0.05)); for (const s of [-1, 1]) g.add(at(slab(1.06, 0.98, 0.05, WHITE, MATTE, 0.03), s * 0.54, 1.15 + s * 0.027, 0.36, 0, 0, 0.05), at(ball(0.045, DARK, GLOSS, 9, 7), s * 0.1, 1.15, 0.41));
  for (const x of [-0.85, 0.8]) { const p = folk(x > 0 ? 3 : 5, { top: BLUE, legs: 0x3a4256, arms: 'up' }); for (const l of [...p.children]) if (l.userData.bit) g.add(at(l, x, 0.63, l.position.z)); }
  return { mesh: group(g), w: 2.4, h: 1.7, d: 0.9, mass: 1.4, hp: 1, score: 240, type: 'wardrobe', kind: 'wardrobe', bits: [PALE, WHITE, PINE], horn: 'scream' };
}
let forks = 0;
function forklift() {
  const k = forks++, g = group(shell([[-1.35, 0.25], [0.5, 0.25], [0.5, 0.62], [-0.1, 0.62], [-0.2, 0.72], [-0.75, 0.75], [-0.85, 1.05], [-1.35, 1.0]], 1.05, YELLOW, GLOSS, 0.05, 0.1), at(slab(0.5, 0.5, 1.0, DARK, MATTE, 0.06), -1.12, 0.55, 0)); wheels(g, [-0.95, 0.2], [-0.5, 0.5], 0.26);
  for (const z of [-0.46, 0.46]) g.add(rod([-0.95, 1.0, z], [-0.75, 2.0, z], 0.035, DARK, GLOSS), rod([0.4, 0.6, z], [0.2, 2.0, z], 0.035, DARK, GLOSS)); g.add(at(slab(1.2, 0.07, 1.1, DARK, MATTE, 0.03), -0.28, 2.03, 0)); for (const z of [-0.3, 0.3]) g.add(at(slab(0.1, 1.9, 0.1, STEEL, GLOSS, 0.02), 0.62, 1.05, z), at(slab(1.2, 0.05, 0.14, STEEL, GLOSS, 0.015), 1.2, 0.3, z));
  g.add(at(folk(k + 4, { sit: true, arms: 'push', hat: 'hard', top: 0xe8763a, vest: WHITE }), -0.42, 0.24, 0), at(hoop(0.15, 0.026, DARK, MATTE, 6, 16), 0.06, 1.16, 0, 0, HALF, 0.6)); for (const z of [-0.4, 0, 0.4]) g.add(at(slab(1.25, 0.07, 0.16, PINE, MATTE, 0.015), 1.3, 0.4, z)); pack(g, 1.3, 0.62, 0, 1.2, 0.34, 0.9, k + 2); pack(g, 1.26, 0.97, 0, 1.15, 0.34, 0.85, k + 4, 0.03); pack(g, 1.32, 1.3, 0, 1.0, 0.3, 0.75, k + 5, -0.05);
  g.add(at(moving('lamp', group(ball(0.1, 0xffa62a, LAMP, 11, 8))), -0.6, 2.14, 0)); return { mesh: group(g), w: 3.4, h: 2.1, d: 1.15, mass: 3.2, hp: 3, score: 420, type: 'forklift', kind: 'fork', bits: [YELLOW, PINE, DARK], horn: 'honk' };
}
let balls = 0;
function meatball() { // the big ones are for sharing
  const k = balls++, r = [0.72, 0.95, 0.6][k % 3], c = [0x7a4527, 0x6b3a20, 0x865030][k % 3], b = group(size(ball(r, c, GLOSS, 22, 15), 1, 0.97, 1.02)); for (let i = 0; i < 30; i++) { const y = 1 - (i + 0.5) / 15, q = Math.sqrt(1 - y * y), a = i * 2.4; b.add(at(size(ball(r * (0.17 + (i % 4) * 0.03), i % 5 ? c : 0x54301a, GLOSS, 8, 6), 1, 0.7, 1), cos(a) * q * r * 0.9, y * r * 0.9, sin(a) * q * r * 0.9)); }
  if (k % 3 === 1) b.add(rod([0, r * 0.9, 0], [0, r + 0.55, 0], 0.02, PALE), at(shell([[0, 0], [0.42, 0.13], [0, 0.26]], 0.03, BLUE, MATTE, 0, 0), 0.01, r + 0.26, 0), at(slab(0.3, 0.05, 0.045, YELLOW, MATTE, 0.01), 0.14, r + 0.39, 0)); for (let i = 0; i < 6; i++) b.add(at(slab(0.07, 0.02, 0.05, GREEN, MATTE, 0.005), cos(i * 2.1) * r * 0.8, r * 0.62 * (i % 2 ? 1 : -1), sin(i * 2.1) * r * 0.75, i, i * 2, 0));
  return { mesh: group(at(moving('roll', b), 0, r, 0)), w: r * 2, h: r * 1.8, d: min(1.3, r * 1.7), mass: 1.2, hp: 1, score: 180, type: 'giant meatball', kind: 'meat', soft: true, bits: [c, 0x54301a, 0x9a5a34], r };
}
const plod = m => { const t = G.time * 10 + m.beat; stride(m.bits, t); m.mesh.position.y = bob(t, 0.04); };
export const MOVERS = {
  flat: (dir, shared) => { const r = random(); return r < 0.6 ? live(facing(dir, shared('fp trolley', 6, trolley)), plod) : r < 0.82 ? live(facing(dir, shared('fp rider', 3, rider)), m => { m.mesh.position.y = abs(sin(G.time * 11 + m.beat)) * 0.03; m.mesh.rotation.z = sin(G.time * 5 + m.beat) * 0.03; }) : live(facing(dir, shared('fp wardrobe', 1, walkingWardrobe)), m => { plod(m); m.mesh.rotation.x = sin(G.time * 5 + m.beat) * 0.04; }); },
  fork: (dir, shared) => live(facing(dir, shared('fp fork', 4, forklift)), (m, dt, d, lane) => { m.bits.lamp[0].visible = G.time * 3 % 1 < 0.6; m.mesh.position.y = abs(sin(G.time * 12 + m.beat)) * 0.02; if ((m.call = (m.call ?? rand(0, 3)) - dt) < 0) { m.call = rand(2, 3.4); if (near(lane) && abs(m.x - G.player.pos.x) < 13) sfxAt({ x: m.x, z: lane.z }).buggy(); } }),
  meat: (dir, shared) => live(facing(dir, shared('fp meat', 6, meatball)), (m, dt) => { m.bits.roll[0].rotation.z -= m.v * dt / m.r; }),
};

// ---------------- furniture, for now ----------------
const pull = (x, y, z) => at(ball(0.035, DARK, GLOSS, 8, 6), x, y, z);
const priced = (g, i, x, y, z) => { g.add(at(tag(i, 0.4, 0.25), x, y, z, 0, 0, 0.06)); return g; };
// flat: this many planks come out of it when you land on it
export const FLATPAKK_PROPS = {
  'flat-pack table'() { const g = group(at(slab(1.7, 0.1, 0.95, PINE, MATTE, 0.03), 0, 0.72, 0)); for (const x of [-0.72, 0.72]) for (const z of [-0.36, 0.36]) g.add(at(tube(0.055, 0.035, 0.7, PALE, MATTE, 12), x, 0.35, z, z * 0.12, 0, -x * 0.1)); g.add(at(lathe([[0, 0], [0.09, 0], [0.13, 0.2], [0.06, 0.32], [0.08, 0.36], [0, 0.36]], BLUE, GLOSS, 16), -0.35, 0.77, 0.05), at(ball(0.12, RED, MATTE, 10, 8), -0.35, 1.25, 0.05), rod([-0.35, 1.1, 0.05], [-0.35, 1.25, 0.05], 0.015, GREEN)); return { g: priced(g, 0, 0.4, 0.66, 0.485), hx: 0.85, hy: 0.4, bits: [PINE, PALE] }; },
  'flat-pack shelf'() { const g = group(); for (const s of [-1, 1]) g.add(at(slab(0.07, 1.75, 0.5, WHITE, MATTE, 0.02), s * 0.72, 0.88, 0)); for (const y of [0.1, 0.62, 1.15, 1.7]) g.add(at(slab(1.44, 0.06, 0.5, WHITE, MATTE, 0.02), 0, y, 0)); g.add(at(slab(1.4, 1.65, 0.03, PALE, MATTE, 0.01), 0, 0.9, -0.23)); for (let i = 0; i < 7; i++) g.add(at(slab(0.09, 0.3 + (i % 3) * 0.05, 0.3, [BLUE, YELLOW, RED, GREEN][i % 4], MATTE, 0.015), -0.55 + i * 0.105, 0.82, 0.03, 0, 0, i === 6 ? -0.25 : 0)); g.add(at(lathe([[0, 0], [0.12, 0], [0.15, 0.18], [0, 0.18]], RED, MATTE, 14), 0.4, 1.18, 0.03), at(ball(0.15, GREEN, MATTE, 10, 8), 0.4, 1.46, 0.03), at(ball(0.17, YELLOW, GLOSS, 14, 10), -0.4, 0.32, 0.03)); return { g: priced(g, 1, 0.35, 0.6, 0.27), hx: 0.76, hy: 0.88, bits: [WHITE, PALE] }; },
  'flat-pack chair'() { const g = assemble(0, ALL_RIGHT); g.scale.setScalar(1.15); return { g: priced(group(g), 2, 0.0, 0.5, 0.44), hx: 0.45, hy: 0.6, bits: [PINE, PALE] }; },
  'flat-pack drawers'() { const g = group(at(slab(1.25, 1.0, 0.6, PINE, MATTE, 0.03), 0, 0.58, 0)); for (let i = 0; i < 3; i++) g.add(at(slab(1.13, 0.26, 0.06, PALE, MATTE, 0.02), 0, 0.28 + i * 0.31, i === 1 ? 0.44 : 0.31), pull(-0.25, 0.28 + i * 0.31, i === 1 ? 0.49 : 0.36), pull(0.25, 0.28 + i * 0.31, i === 1 ? 0.49 : 0.36)); g.add(at(slab(1.0, 0.2, 0.2, 0xc8b090, MATTE, 0.02), 0, 0.59, 0.36), at(size(ball(0.12, RED, MATTE, 9, 7), 1.6, 0.6, 1), 0.2, 0.74, 0.4), at(lathe([[0.2, 0], [0.12, 0.24], [0.11, 0.24], [0.19, 0]], YELLOW, MATTE, 18), -0.3, 1.32, 0), at(tube(0.03, 0.09, 0.26, DARK, MATTE, 12), -0.3, 1.2, 0)); return { g: priced(g, 3, 0.35, 1.0, 0.31), hx: 0.65, hy: 0.55, bits: [PINE, PALE] }; },
  'occupied sofa'() { const o = FLATPAKK_PROPS['display sofa'](0x9c6a5b, 0xb58272); o.g.add(at(folk(4, { sit: true, arms: 'lap', top: 0xa88a6a, legs: 0x4a4a52 }), 0.45, 0.06, -0.08, 0, -HALF)); return o; }, // he was brought here by somebody
  'display sofa'(c = 0x5b7f9c, pad = 0x6d92ae) { const g = group(at(slab(2.2, 0.35, 0.9, c, MATTE, 0.1), 0, 0.38, 0), at(slab(2.2, 0.6, 0.28, c, MATTE, 0.1), 0, 0.75, -0.34)); for (const s of [-1, 1]) g.add(at(slab(0.26, 0.52, 0.92, c, MATTE, 0.1), s * 1.05, 0.52, 0), at(slab(0.95, 0.16, 0.7, pad, MATTE, 0.06), s * 0.48, 0.6, 0.06)); g.add(at(slab(0.4, 0.38, 0.14, YELLOW, MATTE, 0.06), -0.6, 0.86, -0.08, -0.25, 0, 0.2)); return { g: priced(g, 4, 0.8, 0.4, 0.47), hx: 1.18, hy: 0.6, bits: [c, YELLOW] }; },
  'floor lamp'() { return { g: group(at(tube(0.24, 0.26, 0.05, DARK, GLOSS, 18), 0, 0.03, 0), at(tube(0.025, 0.025, 1.5, STEEL, GLOSS, 9), 0, 0.8, 0), at(lathe([[0.32, 0], [0.2, 0.4], [0.19, 0.4], [0.31, 0]], 0xf6e2b0, MATTE, 22), 0, 1.45, 0), at(ball(0.09, 0xffe6a0, LAMP, 10, 8), 0, 1.58, 0)), hx: 0.3, hy: 0.9, bits: [0xf6e2b0] }; },
  'bin of small screws'() { const g = group(at(slab(1.2, 0.8, 0.9, BLUE, GLOSS, 0.05), 0, 0.42, 0), at(slab(1.08, 0.05, 0.78, 0x6a7076, MATTE, 0.02), 0, 0.8, 0)); for (let i = 0; i < 40; i++) g.add(at(tube(0.016, 0.016, 0.16, STEEL, GLOSS, 6), rand(-0.48, 0.48), 0.84 + rand(0, 0.06), rand(-0.32, 0.32), rand(0, 3), rand(0, 3), HALF)); return { g: priced(g, 4, 0, 0.5, 0.46), hx: 0.62, hy: 0.45, bits: [STEEL] }; },
};
const FALLS = new Set(['flat-pack table', 'flat-pack shelf', 'flat-pack chair', 'flat-pack drawers']);
const plank = i => cloneVariant('fp plank' + i % 3, 1, () => group([slab(1.1, 0.06, 0.24, PINE, MATTE, 0.02), slab(0.8, 0.06, 0.3, PALE, MATTE, 0.02), rod([0, -0.33, 0], [0, 0.33, 0], 0.045, PALE, MATTE, 10)][i % 3]));
const planks = (x, y, z, n = 7) => { for (let i = 0; i < n; i++) throwMesh(plank(i), v3(x + rand(-0.4, 0.4), y, z + rand(-0.2, 0.2)), { hx: 0.45, hy: 0.05, hz: 0.12, vel: v3(rand(-4, 4), rand(2.5, 6), rand(-3.5, 2)), kind: 'prop', mass: 0.3, life: 5, noCollide: true }); };

// ---------------- what you build (games/chair.js puts it together, and it turns up again later) ----------------
// PIECES[piece].parts[step][choice]: the right part, one that looks close, and one that isn't furniture. The front faces +z.
const pair = fn => group(fn(-1), fn(1)), legs = (z, one) => () => pair(s => at(one(s), s * 0.27, 0, z)), legs2 = (one, more) => () => { const g = pair(s => at(one(s), -0.54, 0, s * 0.25)); if (more) g.add(more()); return g; };
const CHAIR = [
  [legs(0.25, () => group(at(tube(0.05, 0.04, 0.48, PINE, MATTE, 14), 0, 0.27, 0), at(ball(0.065, PALE, MATTE, 12, 9), 0, 0.06, 0), at(ball(0.062, PALE, MATTE, 12, 9), 0, 0.4, 0))), legs(0.25, () => at(slab(0.11, 0.5, 0.11, PINE, MATTE, 0.012), 0, 0.26, 0)), legs(0.25, () => group(at(cone(0.075, 0.46, 0xe8803a, MATTE, 14), 0, 0.24, 0, PI), at(size(ball(0.06, GREEN, MATTE, 8, 6), 1.2, 0.7, 1.2), 0, 0.49, 0)))],
  [legs(-0.25, () => { const g = group(); let p = [0, 0.5, 0]; for (const q of [[0, 0.34, -0.03], [0, 0.18, -0.02], [0, 0.03, -0.12]]) { g.add(rod(p, q, 0.045, PINE, MATTE, 12), at(ball(0.046, PINE, MATTE, 11, 8), ...q)); p = q; } return g; }), legs(-0.25, () => at(tube(0.03, 0.03, 0.5, STEEL, GLOSS, 12), 0, 0.25, 0)), legs(-0.25, () => group(at(tube(0.028, 0.028, 0.36, PINE, MATTE, 10), 0, 0.32, 0), at(lathe([[0.13, 0], [0.12, 0.08], [0.03, 0.16], [0, 0.16]], RED, GLOSS, 18), 0, 0, 0)))],
  [() => group(at(slab(0.74, 0.07, 0.68, PALE, MATTE, 0.03), 0, 0.53, 0)), () => group(at(tube(0.36, 0.36, 0.07, PALE, MATTE, 30), 0, 0.53, 0)), () => group(at(size(hoop(0.24, 0.075, WHITE, GLOSS, 10, 28), 1.05, 1.3, 0.5), 0, 0.53, 0.02, HALF), at(slab(0.3, 0.06, 0.1, WHITE, GLOSS, 0.02), 0, 0.54, -0.33))],
  [() => { const g = group(at(slab(0.72, 0.12, 0.06, PINE, MATTE, 0.03), 0, 1.24, -0.38, -0.08)); for (const x of [-0.28, 0, 0.28]) g.add(at(slab(0.09, 0.66, 0.045, PALE, MATTE, 0.015), x, 0.88, -0.34, -0.08)); return g; }, () => { const g = group(); for (const s of [-1, 1]) g.add(at(slab(0.07, 0.74, 0.06, PINE, MATTE, 0.02), s * 0.3, 0.92, -0.35, -0.08)); for (const y of [0.7, 0.9, 1.1]) g.add(at(slab(0.56, 0.06, 0.045, PALE, MATTE, 0.015), 0, y, -0.35)); return g; }, () => { const g = group(at(size(hoop(0.25, 0.03, RED, GLOSS, 8, 26), 1, 1.25, 1), 0, 1.13, -0.35), rod([0, 0.56, -0.35], [0, 0.82, -0.35], 0.035, DARK, MATTE, 10)); for (let i = -3; i <= 3; i++) g.add(rod([i * 0.066, 1.13 - 0.29 * Math.sqrt(1 - (i / 4) ** 2), -0.35], [i * 0.066, 1.13 + 0.29 * Math.sqrt(1 - (i / 4) ** 2), -0.35], 0.006, WHITE, MATTE, 4), rod([-0.24 * Math.sqrt(1 - (i / 4) ** 2), 1.13 + i * 0.075, -0.35], [0.24 * Math.sqrt(1 - (i / 4) ** 2), 1.13 + i * 0.075, -0.35], 0.006, WHITE, MATTE, 4)); return g; }],
  [() => pair(s => group(at(slab(0.1, 0.05, 0.62, PINE, MATTE, 0.02), s * 0.4, 0.82, -0.05), at(tube(0.03, 0.03, 0.26, PALE, MATTE, 10), s * 0.4, 0.68, 0.2))), () => pair(s => group(rod([s * 0.4, 0.62, -0.32], [s * 0.4, 0.62, 0.32], 0.018, DARK, GLOSS, 8), rod([s * 0.4, 0.62, -0.32], [s * 0.4, 0.84, 0], 0.018, DARK, GLOSS, 8), rod([s * 0.4, 0.62, 0.32], [s * 0.4, 0.84, 0], 0.018, DARK, GLOSS, 8), at(hoop(0.05, 0.014, DARK, GLOSS, 6, 14, PI * 1.4), s * 0.4, 0.9, 0, 0, HALF))), () => pair(s => { const g = group(); let p = null; for (let i = 0; i <= 8; i++) { const a = -0.95 + i * 0.24, q = [s * 0.4, 1.12 - cos(a) * 0.42, sin(a) * 0.42]; if (p) g.add(rod(p, q, 0.055 - abs(i - 4.5) * 0.006, YELLOW, GLOSS, 9)); g.add(at(ball(i % 8 ? 0.056 - abs(i - 4) * 0.005 : 0.034, i % 8 ? YELLOW : DARK, GLOSS, 9, 7), ...q)); p = q; } return g; })],
];
// The desk is 1.3 wide and its top is at 0.7, whichever parts are used, because somebody has to stand on it.
const DESK = [
  [legs2(() => group(at(tube(0.055, 0.032, 0.6, PINE, MATTE, 14), 0, 0.34, 0), at(ball(0.045, PALE, MATTE, 12, 9), 0, 0.045, 0)), () => rod([-0.54, 0.24, -0.25], [-0.54, 0.24, 0.25], 0.026, PALE, MATTE, 10)), () => at(slab(0.07, 0.62, 0.58, PINE, MATTE, 0.02), -0.54, 0.33, 0), legs2(() => { const g = group(at(size(ball(0.1, 0xc98a3e, MATTE, 16, 14), 0.8, 3.2, 0.8), 0, 0.32, 0)); for (let i = -2; i <= 2; i++) g.add(at(slab(0.09, 0.025, 0.03, 0xf0d6a0, MATTE, 0.008), 0, 0.32 + i * 0.1, 0.078 - abs(i) * 0.01, -i * 0.12, 0, 0.6)); return g; })],
  [() => { const g = group(at(slab(0.38, 0.62, 0.58, PINE, MATTE, 0.02), 0.42, 0.33, 0)); for (let i = 0; i < 3; i++) g.add(at(slab(0.31, 0.17, 0.04, PALE, MATTE, 0.015), 0.42, 0.13 + i * 0.195, 0.295), at(ball(0.024, DARK, GLOSS, 9, 7), 0.42, 0.13 + i * 0.195, 0.325)); return g; }, () => { const g = group(at(slab(0.36, 0.6, 0.03, PALE, MATTE, 0.01), 0.42, 0.33, -0.26)); for (const s of [-1, 1]) g.add(at(slab(0.045, 0.62, 0.56, PINE, MATTE, 0.015), 0.42 + s * 0.167, 0.33, 0)); for (const y of [0.05, 0.33, 0.61]) g.add(at(slab(0.34, 0.045, 0.54, PINE, MATTE, 0.015), 0.42, y, 0)); return g; }, () => group(at(slab(0.42, 0.62, 0.56, WHITE, GLOSS, 0.04), 0.42, 0.33, 0), at(hoop(0.13, 0.028, STEEL, GLOSS, 9, 26), 0.42, 0.28, 0.285), at(size(ball(0.125, 0x35505f, GLOSS, 18, 12), 1, 1, 0.3), 0.42, 0.28, 0.275), at(slab(0.36, 0.08, 0.02, 0xc9d3d6, MATTE, 0.008), 0.42, 0.55, 0.28), at(tube(0.028, 0.028, 0.03, BLUE, GLOSS, 12), 0.54, 0.55, 0.295, HALF), at(slab(0.11, 0.045, 0.02, DARK, GLOSS, 0.006), 0.32, 0.55, 0.288))],
  [() => at(slab(1.3, 0.06, 0.68, PALE, MATTE, 0.025), 0, 0.67, 0), () => at(size(tube(0.5, 0.5, 0.06, PALE, MATTE, 40), 1.3, 1, 0.68), 0, 0.67, 0), () => group(at(shell([[-0.74, 0], [-0.6, 0.2], [-0.25, 0.31], [0.2, 0.31], [0.55, 0.24], [0.7, 0.1], [0.7, -0.1], [0.55, -0.24], [0.2, -0.31], [-0.25, -0.31], [-0.6, -0.2]], 0.06, 0x4fb0b8, GLOSS, 0.02, 0.2), 0, 0.67, 0, HALF), at(slab(1.36, 0.012, 0.05, WHITE, MATTE, 0.004), 0, 0.7, 0), at(slab(0.07, 0.012, 0.56, RED, MATTE, 0.004), 0.34, 0.701, 0), at(slab(0.07, 0.012, 0.52, YELLOW, MATTE, 0.004), 0.45, 0.701, 0), at(shell([[0, 0], [0.16, 0], [0.18, -0.14]], 0.025, RED, GLOSS, 0.005, 0.03), 0.42, 0.64, 0))],
  [() => { const g = group(at(slab(0.9, 0.045, 0.2, PINE, MATTE, 0.015), 0.18, 0.98, -0.23)); for (const x of [-0.24, 0.18, 0.6]) g.add(at(slab(0.04, 0.26, 0.18, PALE, MATTE, 0.012), x, 0.83, -0.23)); return g; }, () => { const g = group(rod([-0.24, 0.96, -0.24], [0.6, 0.96, -0.24], 0.022, STEEL, GLOSS, 10)); for (const x of [-0.24, 0.6]) g.add(rod([x, 0.7, -0.24], [x, 0.96, -0.24], 0.022, STEEL, GLOSS, 10), at(ball(0.03, STEEL, GLOSS, 10, 8), x, 0.96, -0.24)); for (const x of [-0.06, 0.12, 0.3, 0.48]) g.add(rod([x, 0.96, -0.24], [x, 0.84, -0.24], 0.01, DARK, GLOSS, 6), at(hoop(0.03, 0.01, DARK, GLOSS, 6, 12, PI), x + 0.03, 0.84, -0.24, 0, 0, PI)); return g; }, () => { const g = group(); for (const y of [0.8, 0.98]) g.add(at(slab(0.94, 0.045, 0.025, WHITE, MATTE, 0.008), 0.18, y, -0.26)); for (let i = 0; i < 6; i++) g.add(at(shell([[-0.05, 0], [0.05, 0], [0.05, 0.36], [0, 0.44], [-0.05, 0.36]], 0.03, WHITE, MATTE, 0.008, 0.01), -0.22 + i * 0.16, 0.7, -0.23)); return g; }],
  [() => group(at(tube(0.1, 0.115, 0.035, DARK, GLOSS, 22), -0.5, 0.717, -0.14), rod([-0.5, 0.72, -0.14], [-0.58, 1.02, -0.16], 0.016, DARK, GLOSS, 8), at(ball(0.026, YELLOW, GLOSS, 9, 7), -0.58, 1.02, -0.16), rod([-0.58, 1.02, -0.16], [-0.42, 1.24, -0.1], 0.016, DARK, GLOSS, 8), at(lathe([[0.13, 0], [0.05, 0.15], [0.03, 0.18], [0, 0.18]], YELLOW, GLOSS, 22), -0.4, 1.12, -0.06, 0.35, 0, 0.3), at(ball(0.05, 0xffe6a0, LAMP, 11, 8), -0.4, 1.13, -0.05)), () => group(at(tube(0.05, 0.1, 0.09, DARK, GLOSS, 20), -0.5, 0.745, -0.14), at(ball(0.16, 0xf6ecd0, MATTE, 22, 16), -0.5, 0.93, -0.14)), () => { const c = 0xf07f9a, g = group(at(tube(0.08, 0.09, 0.03, GREEN, MATTE, 16), -0.5, 0.715, -0.14), rod([-0.5, 0.72, -0.14], [-0.5, 0.96, -0.14], 0.012, 0xd8607e, MATTE, 6), at(size(ball(0.12, c, MATTE, 18, 12), 1.35, 0.85, 0.85), -0.52, 1.0, -0.14, 0, 0, -0.15), at(cone(0.06, 0.16, c, MATTE, 10), -0.68, 1.02, -0.14, 0, 0, 1.2)); let p = [-0.4, 1.02, -0.14]; for (const q of [[-0.31, 1.08], [-0.33, 1.17], [-0.41, 1.24], [-0.4, 1.33], [-0.32, 1.35]]) { g.add(rod(p, [...q, -0.14], 0.026, c, MATTE, 9), at(ball(0.027, c, MATTE, 9, 7), ...q, -0.14)); p = [...q, -0.14]; } g.add(at(ball(0.05, c, MATTE, 12, 9), -0.31, 1.35, -0.14), at(cone(0.028, 0.11, DARK, GLOSS, 9), -0.25, 1.31, -0.14, 0, 0, -2.4)); for (const s of [-1, 1]) g.add(at(ball(0.011, DARK, GLOSS, 7, 5), -0.295, 1.37, -0.14 + s * 0.044)); return g; }],
];
// The bookshelf is 1 wide and 1.55 tall. Books stand at the heights in ROWS, whatever they turn out to be standing on.
const TALL = [0.17, 0.64, 1.09], TOYS = [RED, 0xe8803a, YELLOW, GREEN, 0x4fb0b8, BLUE, 0x7a5a8a];
export const ROWS = TALL;
const SHELF = [
  [() => pair(s => at(slab(0.055, 1.5, 0.36, PINE, MATTE, 0.02), s * 0.47, 0.76, 0)), () => pair(s => { const g = group(); for (const z of [-0.15, 0.15]) g.add(rod([s * 0.47, 0, z], [s * 0.47, 1.5, z], 0.025, PINE, MATTE, 10)); for (let i = 0; i < 6; i++) g.add(rod([s * 0.47, 0.14 + i * 0.25, -0.15], [s * 0.47, 0.14 + i * 0.25, 0.15], 0.016, PALE, MATTE, 8)); return g; }), () => pair(s => { const g = group(at(slab(0.04, 1.4, 0.13, RED, GLOSS, 0.012), s * 0.47, 0.72, 0.06), at(slab(0.044, 0.5, 0.04, WHITE, MATTE, 0.01), s * 0.47, 1.0, 0.06), at(slab(0.09, 0.2, 0.1, DARK, GLOSS, 0.02), s * 0.5, 0.6, 0.06)); let p = [s * 0.47, 1.4, 0.06]; for (const q of [[s * 0.475, 1.5], [s * 0.5, 1.59], [s * 0.55, 1.66]]) { g.add(at(size(rod(p, [...q, 0.06], 0.035, RED, GLOSS, 10), 0.6, 1, 1.7), ...p.map((v, i) => (v + [...q, 0.06][i]) / 2))); p = [...q, 0.06]; } return g; })],
  [() => group(at(slab(0.89, 0.05, 0.34, PALE, MATTE, 0.02), 0, 0.145, 0), at(slab(0.89, 0.12, 0.04, PINE, MATTE, 0.015), 0, 0.06, 0.13)), () => { const g = group(); for (const z of [-0.15, 0.15]) g.add(rod([-0.44, 0.155, z], [0.44, 0.155, z], 0.014, DARK, GLOSS, 7)); for (let i = 0; i <= 12; i++) g.add(rod([-0.42 + i * 0.07, 0.158, -0.15], [-0.42 + i * 0.07, 0.158, 0.15], 0.008, DARK, GLOSS, 5)); for (const x of [-0.4, 0.4]) for (const z of [-0.15, 0.15]) g.add(rod([x, 0, z], [x, 0.155, z], 0.014, DARK, GLOSS, 7)); return g; }, () => { const g = group(at(slab(0.7, 0.03, 0.24, GREEN, MATTE, 0.012), 0, 0.155, 0)); for (const s of [-1, 1]) { g.add(at(slab(0.17, 0.03, 0.24, GREEN, MATTE, 0.012), s * 0.41, 0.178, 0, 0, 0, s * 0.32), at(slab(0.06, 0.05, 0.2, STEEL, GLOSS, 0.012), s * 0.25, 0.115, 0)); for (const z of [-0.11, 0.11]) g.add(at(tube(0.055, 0.055, 0.05, YELLOW, GLOSS, 16), s * 0.25, 0.057, z, HALF)); } return g; }],
  [() => group(...[1, 2].map(r => at(slab(0.89, 0.05, 0.34, PALE, MATTE, 0.02), 0, TALL[r] - 0.025, 0))), () => group(...[1, 2].map(r => at(size(tube(0.5, 0.5, 0.05, PALE, MATTE, 36), 0.89, 1, 0.38), 0, TALL[r] - 0.025, 0))), () => { const g = group(); for (const r of [1, 2]) { for (const z of [-0.08, 0.08]) g.add(at(slab(0.89, 0.03, 0.03, DARK, MATTE, 0.008), 0, TALL[r] - 0.04, z)); for (let i = 0; i < 7; i++) g.add(at(slab(0.1, 0.025, 0.34 - i * 0.02, TOYS[i], GLOSS, 0.01), -0.37 + i * 0.123, TALL[r] - 0.0125, 0)); } return g; }],
  [() => group(at(slab(1.06, 0.055, 0.42, PINE, MATTE, 0.02), 0, 1.535, 0), at(slab(0.89, 0.05, 0.34, PALE, MATTE, 0.02), 0, 1.485, 0)), () => at(shell(Array.from({ length: 13 }, (_, i) => [-cos(i / 12 * PI) * 0.5, sin(i / 12 * PI) * 0.26]), 0.38, PINE, MATTE, 0.02, 0.02), 0, 1.51, 0), () => { const g = group(at(slab(1.0, 0.19, 0.4, 0xf3a8b8, MATTE, 0.04), 0, 1.6, 0), at(slab(1.02, 0.06, 0.42, WHITE, MATTE, 0.025), 0, 1.7, 0), at(slab(1.02, 0.03, 0.41, 0x7a4527, MATTE, 0.01), 0, 1.58, 0)); for (let i = 0; i < 9; i++) g.add(at(size(ball(0.045, WHITE, MATTE, 9, 7), 1, 1.2 + i * 5 % 3 * 0.4, 0.5), -0.46 + i * 0.115, 1.67, 0.205)); for (let i = 0; i < 5; i++) g.add(at(tube(0.014, 0.014, 0.14, TOYS[i], MATTE, 8), -0.36 + i * 0.18, 1.79, 0), at(size(ball(0.02, 0xffc64a, LAMP, 8, 6), 0.8, 1.7, 0.8), -0.36 + i * 0.18, 1.89, 0)); return g; }],
  [() => at(slab(0.9, 1.4, 0.03, 0xe0bd86, MATTE, 0.01), 0, 0.8, -0.168), () => group(at(slab(0.05, 1.56, 0.025, PINE, MATTE, 0.008), 0, 0.8, -0.175, 0, 0, 0.55), at(slab(0.05, 1.56, 0.025, PALE, MATTE, 0.008), 0, 0.8, -0.155, 0, 0, -0.55)), () => { const g = group(at(slab(0.9, 1.4, 0.04, 0xc07c2a, MATTE, 0.015), 0, 0.8, -0.18)); for (let i = 0; i <= 5; i++) g.add(at(slab(0.035, 1.4, 0.05, 0xe3a449, MATTE, 0.012), -0.43 + i * 0.172, 0.8, -0.15)); for (let i = 0; i <= 8; i++) g.add(at(slab(0.9, 0.035, 0.05, 0xe3a449, MATTE, 0.012), 0, 0.12 + i * 0.17, -0.15)); g.add(at(slab(0.17, 0.15, 0.05, 0xffe06a, GLOSS, 0.02), 0.06, 1.3, -0.11, 0, 0, 0.3)); return g; }],
];
// kit: which parts are lying about at the shop, and how big the finished one is on the board
export const PIECES = [
  { parts: CHAIR, sign: 2, mini: 0.32, up: 1.08, kit: [[0, 0.15, 0.08, 0.35, HALF * 0.9, 0, 0], [3, 0.7, -0.4, 0.1, 0, -0.5, 0], [2, 0.35, 0.02, -0.25, 0.5, 0, 0]] },
  { parts: DESK, sign: 8, mini: 0.36, up: 1.08, kit: [[1, 0.3, 0.04, -0.3, 0, 0.3, 0], [0, 0.55, 0.08, 0.3, HALF * 0.9, 0, 0], [4, 1.25, -0.66, 0.35, 0, 0, 0]] },
  { parts: SHELF, sign: 9, mini: 0.25, up: 1.07, kit: [[0, 0.4, 0.2, -0.45, HALF * 0.92, 0.25, 0], [1, 0.5, 0.05, 0.42, 0, -0.35, 0], [3, 0.75, -1.24, -0.25, 0, 0.3, 0]] },
];
export const part = (piece, step, k) => cloneVariant(`fp part ${piece} ${step} ${k}`, 1, () => group(PIECES[piece].parts[step][k]()));
const ALL_RIGHT = [0, 0, 0, 0, 0];
export function assemble(piece, spec) { const g = group(); spec.forEach((k, step) => { if (k !== null) g.add(part(piece, step, k)); }); return g; }
export const BOOKS = 6, book = i => cloneVariant('fp book' + i % BOOKS, 1, () => { i %= BOOKS; const w = 0.075 + i % 3 * 0.018, h = 0.34 - i * 5 % 4 * 0.025, g = group(at(slab(w, h, 0.25, [RED, BLUE, YELLOW, GREEN, 0x7a5a8a, 0xe8803a][i], MATTE, 0.012), 0, h / 2, 0), at(slab(w * 0.66, 0.012, 0.22, 0xf6efdc, MATTE, 0.004), 0, h, -0.01)); for (const y of i % 2 ? [0.2, 0.8] : [0.72]) g.add(at(slab(w * 0.9, i % 2 ? 0.014 : 0.07, 0.01, 0xf6e2b0, MATTE, 0.003), 0, h * y, 0.125)); return g; }); // the spine faces +z
const mug = () => cloneVariant('fp mug', 1, () => group(at(lathe([[0, 0], [0.085, 0], [0.09, 0.02], [0.09, 0.19], [0.075, 0.19], [0.075, 0.15], [0, 0.15]], RED, GLOSS, 20), 0, 0, 0), at(tube(0.074, 0.074, 0.01, 0x8a5a34, MATTE, 16), 0, 0.155, 0), at(hoop(0.05, 0.015, RED, GLOSS, 7, 16), 0.1, 0.1, 0)));

// Which one is next. It comes from the run's number, but never the one you built last time.
let last = null, next = null;
const pieceFor = lane => { const [a, b] = seeded(`piece ${lane.i}`, () => shuffle([0, 1, 2])); return a === last ? b : a; };
export const planPiece = i => { next = i; };
export const takePiece = () => { last = next ?? pick([0, 1, 2].filter(i => i !== last)); next = null; return last; };
export const screw = () => cloneVariant('fp screw', 1, () => { const g = group(at(tube(0.13, 0.1, 0.07, STEEL, GLOSS, 20), 0, 0.42, 0), at(tube(0.055, 0.055, 0.012, DARK, MATTE, 6), 0, 0.456, 0), at(tube(0.05, 0.05, 0.36, STEEL, GLOSS, 14), 0, 0.22, 0), at(cone(0.05, 0.08, STEEL, GLOSS, 14), 0, 0.0, 0, PI)); for (let i = 0; i < 7; i++) g.add(at(hoop(0.052, 0.011, 0x8f979a, GLOSS, 6, 18), 0, 0.06 + i * 0.045, 0, HALF + 0.12)); return g; });

// ---------------- rooms, racks and traps ----------------
const TALLWALL = 1.95;
const wall = i => cloneVariant('fp wall' + i, 1, () => { // a corner of somebody's life, 3.7 wide
  const g = group(at(slab(3.7, TALLWALL, 0.14, WHITE, MATTE, 0.03), 0, TALLWALL / 2, -0.1), at(paper(i, 3.56, 1.66), 0, 1.0, -0.022), at(slab(3.72, 0.14, 0.2, WHITE, MATTE, 0.02), 0, 0.09, -0.08)); for (const s of [-1, 1]) g.add(at(slab(0.1, TALLWALL, 0.5, WHITE, MATTE, 0.03), s * 1.82, TALLWALL / 2, 0.08));
  const frame = (x, y, w, h, c) => g.add(at(slab(w, h, 0.05, DARK, MATTE, 0.015), x, y, 0), at(slab(w - 0.1, h - 0.1, 0.02, c, MATTE, 0.005), x, y, 0.028));
  if (i === 0) { frame(-1.0, 1.4, 0.5, 0.62, YELLOW); frame(-0.4, 1.5, 0.4, 0.4, RED); g.add(at(slab(1.3, 0.3, 0.5, 0x8a5a3a, MATTE, 0.05), 0.85, 0.3, 0.26), at(slab(0.95, 0.56, 0.06, 0x20242a, GLOSS, 0.02), 0.85, 0.78, 0.2), at(tube(0.02, 0.06, 0.1, DARK), 0.85, 0.48, 0.2)); } // the telly is cardboard
  else if (i === 1) { g.add(at(slab(1.9, 0.32, 0.62, WHITE, MATTE, 0.08), -0.6, 0.3, 0.28), at(slab(1.4, 0.16, 0.64, 0x7a9ab0, MATTE, 0.06), -0.35, 0.5, 0.28), at(slab(0.42, 0.16, 0.44, WHITE, MATTE, 0.06), -1.3, 0.54, 0.26), at(slab(0.08, 0.8, 0.64, PINE, MATTE, 0.03), -1.6, 0.5, 0.28)); const p = folk(2, { arms: 'lap', top: 0x9a6a8a, walk: false }); p.scale.setScalar(0.86); g.add(at(p, 0.32, 0.72, 0.28, 0, 0, HALF * 0.98)); frame(0.9, 1.35, 0.7, 0.5, BLUE); } // asleep since Tuesday
  else if (i === 2) { g.add(at(slab(2.6, 0.75, 0.5, WHITE, MATTE, 0.03), -0.3, 0.42, 0.22), at(slab(2.7, 0.07, 0.56, PINE, MATTE, 0.02), -0.3, 0.83, 0.22), at(slab(0.6, 0.04, 0.36, STEEL, GLOSS, 0.01), 0.2, 0.86, 0.22), rod([0.2, 0.86, 0.04], [0.2, 1.12, 0.04], 0.022, STEEL, GLOSS), rod([0.2, 1.12, 0.04], [0.2, 1.1, 0.24], 0.022, STEEL, GLOSS), at(slab(2.0, 0.4, 0.3, WHITE, MATTE, 0.03), -0.6, 1.6, 0.12)); for (let k = 0; k < 4; k++) g.add(at(slab(0.03, 0.12, 0.03, DARK, GLOSS, 0.01), -1.35 + k * 0.62, 0.62, 0.49)); g.add(at(tube(0.12, 0.1, 0.16, RED, GLOSS, 16), -0.9, 0.95, 0.2)); }
  else { frame(0, 1.35, 1.2, 0.62, GREEN); g.add(at(slab(1.5, 0.06, 0.6, PINE, MATTE, 0.02), 0, 0.6, 0.26)); for (const x of [-0.65, 0.65]) g.add(at(slab(0.06, 0.58, 0.5, PINE, MATTE, 0.02), x, 0.3, 0.26)); g.add(at(slab(0.6, 0.38, 0.04, DARK, GLOSS, 0.02), 0, 0.88, 0.2), at(lathe([[0.18, 0], [0.09, 0.2], [0.08, 0.2], [0.17, 0]], YELLOW, MATTE, 16), -0.55, 0.92, 0.22), rod([-0.55, 0.62, 0.22], [-0.55, 0.95, 0.22], 0.015, DARK)); }
  return g;
});
const rack = i => cloneVariant('fp rack' + i, 2, () => { const g = group(), n = Math.floor(rand(0, 6)); for (const x of [-1.85, 1.85]) for (const z of [-0.42, 0.42]) g.add(at(slab(0.09, 3.3, 0.09, BLUE, MATTE, 0.02), x, 1.65, z)); for (const y of [0.16, 1.25, 2.35]) { for (const z of [-0.42, 0.42]) g.add(at(slab(3.75, 0.12, 0.08, 0xd97a34, MATTE, 0.02), 0, y, z)); for (let k = 0; k < 3; k++) if ((k + n + i) % 5) for (let q = 0; q < 2 + (k + i) % 2; q++) pack(g, -1.2 + k * 1.2, y + 0.24 + q * 0.27, 0, 1.08, 0.25, 0.82, (n + k + q) % 6); } return g; });
const wardrobe = () => cloneVariant('fp portal', 1, () => { // "way out"
  const g = group(at(slab(2.0, 2.3, 0.08, PALE, MATTE, 0.02), 0, 1.17, -0.42), at(slab(2.1, 0.12, 0.95, PINE, MATTE, 0.03), 0, 2.32, 0), at(slab(2.0, 0.1, 0.9, PINE, MATTE, 0.03), 0, 0.05, 0), at(slab(1.84, 2.14, 0.03, 0x15121a, MATTE, 0.01), 0, 1.17, -0.36), rod([-0.9, 2.0, 0], [0.9, 2.0, 0], 0.025, STEEL, GLOSS)); for (const s of [-1, 1]) g.add(at(slab(0.09, 2.25, 0.9, PINE, MATTE, 0.02), s * 1.0, 1.17, 0)); for (let i = 0; i < 4; i++) g.add(at(shell([[-0.2, 0], [0.2, 0], [0.13, 0.75], [-0.13, 0.75]], 0.09, [RED, BLUE, GREEN, 0x9a6a8a][i], MATTE, 0.03, 0.05), -0.7 + i * 0.47, 1.18, -0.16, 0, HALF * 0.75));
  for (const s of [-1, 1]) g.add(at(moving(s < 0 ? 'doorL' : 'doorR', group(at(slab(0.98, 2.12, 0.06, WHITE, MATTE, 0.02), -s * 0.49, 0, 0), at(ball(0.05, DARK, GLOSS, 9, 7), -s * 0.86, 0, 0.06), at(ball(0.05, DARK, GLOSS, 9, 7), -s * 0.86, 0, -0.06))), s * 0.98, 1.17, 0.46)); g.add(at(slab(1.9, 0.76, 0.1, WHITE, MATTE, 0.03), 0, 2.78, 0.3), at(sign(0, 1.8, 0.7), 0, 2.78, 0.36)); return g;
});
const sofabed = () => cloneVariant('fp bed', 1, () => { const c = 0xc27a5a, g = group(at(slab(2.3, 0.3, 1.0, c, MATTE, 0.08), 0, 0.22, 0)); for (const s of [-1, 1]) g.add(at(slab(0.22, 0.55, 1.05, c, MATTE, 0.08), s * 1.15, 0.4, 0)); g.add(at(moving('fold', group(at(slab(2.0, 0.16, 1.0, WHITE, MATTE, 0.06), 0, 0, 0.48), at(slab(1.96, 0.05, 0.6, 0x7a9ab0, MATTE, 0.02), 0, 0.09, 0.62), at(slab(0.7, 0.12, 0.34, YELLOW, MATTE, 0.05), -0.45, 0.13, 0.2), at(slab(0.7, 0.12, 0.34, YELLOW, MATTE, 0.05), 0.45, 0.13, 0.2))), 0, 0.46, -0.46)); for (const s of [-1, 1]) g.add(rod([s * 0.75, 0.3, -0.46], [s * 0.75, 1.75, -0.46], 0.03, DARK)); g.add(at(slab(1.9, 0.76, 0.08, WHITE, MATTE, 0.03), 0, 2.0, -0.44), at(sign(1, 1.8, 0.7), 0, 2.0, -0.39)); return g; });
const arrow = () => cloneVariant('fp arrow', 1, () => { const pts = k => [[-1.0 * k, -0.24 * k], [0.1, -0.24 * k], [0.1, -0.62 * k], [1.05 * k, 0], [0.1, 0.62 * k], [0.1, 0.24 * k], [-1.0 * k, 0.24 * k]]; const g = group(at(shell(pts(1.12), 0.02, BLUE, MATTE, 0, 0.05), 0, 0.012, 0, HALF), at(shell(pts(0.94), 0.02, YELLOW, MATTE, 0, 0.05), 0, 0.022, 0, HALF)); return g; });
const hanging = i => cloneVariant('fp sign ' + i, 1, () => group(slab(2.7, 1.24, 0.12, WHITE, MATTE, 0.04), at(sign(i, 2.6, 1.14), 0, 0, 0.066), rod([-1.0, 0.6, 0], [-1.0, 5, 0], 0.018, DARK), rod([1.0, 0.6, 0], [1.0, 5, 0], 0.018, DARK)));
const lampshade = () => cloneVariant('fp pendant', 1, () => group(at(lathe([[0.5, 0], [0.36, 0.28], [0.08, 0.42], [0.06, 0.42], [0.34, 0.26], [0.48, 0]], YELLOW, MATTE, 26), 0, 0, 0), at(ball(0.14, 0xffe9b0, LAMP, 12, 9), 0, 0.08, 0), rod([0, 0.4, 0], [0, 5, 0], 0.014, DARK)));
const deskSet = i => cloneVariant('fp set' + i, 1, () => { // a box, a pile of bits and a picture of what they are meant to be
  const P = PIECES[i], g = group(at(slab(2.6, 0.03, 1.5, RED, MATTE, 0.01), 0, 0.02, 0.05), at(slab(2.3, 0.03, 1.2, 0xe8c9a0, MATTE, 0.01), 0, 0.028, 0.05)); pack(g, -0.75, 0.2, -0.1, 0.95, 0.3, 0.7, 2); for (const [step, ...where] of P.kit) g.add(at(part(i, step, 0), ...where));
  g.add(at(screw(), -0.1, 0.1, 0.55, HALF), at(slab(0.09, 1.5, 0.09, PINE, MATTE, 0.02), 1.35, 0.75, -0.35), at(slab(1.1, 0.95, 0.06, WHITE, MATTE, 0.03), 1.35, 1.5, -0.35, -0.12), at(sign(P.sign, 1.0, 0.44), 1.35, 1.7, -0.29, -0.12)); const c = assemble(i, ALL_RIGHT); c.scale.setScalar(P.mini); g.add(at(c, 1.35, P.up, -0.24, 0, 0.5)); return g;
});
const helper = () => cloneVariant('fp helper', 1, () => { const p = folk(8, { top: YELLOW, legs: BLUE, arms: 'hips', armR: 'up', walk: false, mouth: 'grin' }); p.rotation.y = -HALF; return group(p); });
const customer = () => cloneVariant('fp customer', 1, () => { const p = folk(5, { top: 0x7a5a8a, legs: 0x4a4038, arms: 'hips', walk: false, mouth: 'grin' }); p.rotation.y = -HALF; return group(p); });
const alarmed = () => cloneVariant('fp customer oh', 1, () => { const p = folk(5, { top: 0x7a5a8a, legs: 0x4a4038, arms: 'up', walk: false, mouth: 'oh' }); p.rotation.y = -HALF; return group(p); });
const sat = () => cloneVariant('fp customer sat', 1, () => { const p = folk(5, { top: 0x7a5a8a, legs: 0x4a4038, arms: 'up', sit: true, mouth: 'oh' }); p.rotation.y = -HALF; return group(p); });

// ---------------- the rows ----------------
const PITCH = 13, PLAY = 9, ground = (kind, more) => ({ type: 'ground', kind, ...more }), row = type => ({ type });
const trapRows = () => { const x0 = rand(-6, 6), traps = []; for (let k = -4; k <= 4; k++) { const x = x0 + k * PITCH; if (abs(x) < HALF_W - 2) traps.push({ x, kind: (k + 9) % 3 === 1 ? 'bed' : 'wardrobe' }); } return [ground('arrows', { traps, far: 2 }), ground('arrows', { traps, far: 1 }), ground('trap', { traps, x0 })]; };
function hang(lane, what, step) { for (let x = -HALF_W + rand(0, step * 0.6); x < HALF_W; x += rand(step * 0.8, step * 1.2)) { const s = random() < 0.35 ? lampshade() : hanging(what()); s.userData.aside = true; lane.group.add(at(s, x, 3.9, 0)); lane.tall.push({ obj: s, x, hw: 1.6 }); } }
export const FLATPAKK = {
  len: 26, play: PLAY,
  plan() {
    const [a, b] = shuffle([[row('meat'), row('meat'), ground('rooms')], trapRows()]);
    return [ground('gate'), ground('props'), ...trapRows(), ground('props'), row('flats'), row('flats'), ground('rooms'), ground('spot'), ground('props'), ...a, ...b, row('flats'), row('flats'), ground('payoff'), ground('racks'), row('fork'), row('fork'), ground('racks'), row('flats'), ground('props')]; // 2 + 3 + 1 + 2 + 1 + 1 + 1 + 6 + 2 + 1 + 4 + 2, with the chair at 9
  },
  build(lane, { first, spot, look }) {
    const g = lane.group, warm = lane.i < -100, kind = lane.plan?.kind; if (look || first && !warm) return;
    const start = lane.i <= 3 ? 7 : 0, put = (type, x) => { if (abs(x) > start && abs(x) < 49) lane.addProp(type, x); };
    const put2 = (obj, x, r, h, hw = r) => { g.add(at(obj, x, 0, 0)); lane.obstacles.push({ x, r, h, obj }); lane.tall.push({ obj, x, hw }); };
    if (spot || warm) { const piece = pieceFor(lane), set = group(at(deskSet(piece), 0, 0, 0)), who = helper(); set.add(at(who, -1.7, 0, -0.3)); set.position.x = clamp(G.player?.pos.x ?? 0, -HALF_W + 5, HALF_W - 5); g.add(set); lane.desk = { set, who, piece }; hang(lane, () => PIECES[piece].sign, 13); lane.play = { id: 'chair', then: built }; if (!warm) return; }
    if (kind === 'arrows') { lane.arrows = []; for (let x = -HALF_W - 4 + rand(0, 3) + lane.plan.far * 3; x < HALF_W + 4; x += 6.5) { const t = lane.plan.traps.reduce((a, b) => abs(b.x - x) < abs(a.x - x) ? b : a), o = arrow(), aim = Math.atan2(lane.plan.far * LANE - 0.4, t.x - x); o.rotation.y = aim; g.add(at(o, x, 0, 0, 0, aim)); lane.arrows.push({ o, x, aim, turn: 0 }); } return; }
    if (kind === 'trap') {
      const { traps, x0 } = lane.plan; lane.traps = traps.map(t => { const o = t.kind === 'bed' ? sofabed() : wardrobe(); g.add(at(o, t.x, 0, 0)); lane.obstacles.push({ x: t.x, r: 1.15, h: 9, obj: o }); lane.tall.push({ obj: o, x: t.x, hw: 1.3 }); return { ...t, o, bits: bits(o), shut: 0 }; });
      for (let k = -5; k <= 5; k++) { const x = x0 + k * PITCH + (k & 1 ? -3.1 : 3.1); if (abs(x) < 52) put2(wall((k + 20) % 4), x, 1.85, 1.95); } return;
    }
    if (warm) { g.add(arrow(), wardrobe(), sofabed()); for (let i = 0; i < 4; i++) g.add(wall(i)); for (let i = 0; i < 4; i++) g.add(rack(i % 2)); }
    if (kind === 'payoff') { lane.payoff = true; return; }
    if (kind === 'racks') { for (let x = -41 + rand(0, 3), run = 1; x < 41; ) { put2(rack(Math.floor(rand(0, 2))), x, 1.92, 9); const gap = run >= 3 || random() < 0.33; run = gap ? 1 : run + 1; x += gap ? 7.2 : 3.9; } return; } // never more than three in a row, and always a way round at the edges
    if (kind === 'rooms') { for (let x = -47 + rand(0, 4), i = Math.floor(rand(0, 4)); x < 49; x += rand(5.4, 8.5), i++) put2(wall(i % 4), x, 1.85, 1.95); hang(lane, () => pick([3, 5, 7]), 24); return; }
    for (let x = -46 + rand(0, 4); x < 47; x += rand(2.6, 5.4)) put(pick(['flat-pack table', 'flat-pack table', 'flat-pack shelf', 'flat-pack chair', 'flat-pack drawers', 'flat-pack drawers', 'display sofa', 'occupied sofa', 'floor lamp', 'bin of small screws']), x); if (random() < 0.6) hang(lane, () => pick([4, 6, 7]), 24);
  },
  tick(lane, dt) {
    const p = G.player; if (!p || abs(lane.z - p.pos.z) > 44) return; const gap = p.pos.z - lane.z, k = 1 - Math.exp(-6 * dt);
    if (lane.desk) { const s = lane.desk.set; if (lane.play && gap < 14) planPiece(lane.desk.piece); if (lane.play && gap > 4) s.position.x += (clamp(p.pos.x, -HALF_W + 4, HALF_W - 4) - s.position.x) * (1 - Math.exp(-(gap > 14 ? 3 : 1.5) * dt)); lane.desk.who.position.y = abs(sin(G.time * 4)) * 0.04; }
    if (lane.arrows) for (const a of lane.arrows) { // it was pointing that way a moment ago
      if (!a.lied && abs(p.pos.x - a.x) < 1.5 && gap < 0.9 && gap > -1) { a.lied = true; sfx.page(); if (!lied) { lied = true; popup(v3(a.x, 1.8, lane.z), 'THE ARROW CHANGED ITS MIND'); } } if (a.lied) a.turn += (PI * 3 - a.turn) * k * 0.7; a.o.rotation.y = a.aim + a.turn;
    }
    if (lane.traps) for (const t of lane.traps) { t.shut = max(0, t.shut - dt); const on = t.shut > 0 || t.used && !gulp && t.kind !== 'bed'; if (t.kind === 'bed') { const f = t.bits.fold[0]; f.rotation.x += ((on ? -1.5 : 0) - f.rotation.x) * (1 - Math.exp(-(on ? 22 : 4) * dt)); } else { const open = on ? 0 : 1.9 + sin(G.time * 1.3 + t.x) * 0.1; for (const [n, s] of [['doorL', -1], ['doorR', 1]]) { const d = t.bits[n][0]; d.rotation.y += (s * open - d.rotation.y) * (1 - Math.exp(-(on ? 20 : 7) * dt)); } t.o.rotation.z = t.shut > 0 ? sin(G.time * 40) * 0.025 : 0; } }
    if (lane.payoff && mine) payoff(lane, p, gap, dt);
  },
};
export function stockFlatpakk() { const g = group(helper(), customer(), alarmed(), sat(), mug(), book(0), deskSet(0), deskSet(1), deskSet(2), lampshade(), screw(), ...SIGNS.map((_, i) => hanging(i)), plank(0), plank(1), plank(2)); return g; }

// ---------------- what you built, later ----------------
let mine = null, lied = false, gulp = null, fling = null;
function built({ won, points }, lane) { if (lane.desk) lane.desk.set.visible = false; }
export const keepPiece = (piece, spec, good) => { mine = { piece, spec, good }; }; // games/chair.js hands it over
// x: where the customer stands. put, to: the one thing they put on it, and where
const LATER = [
  { fact: 'chairBroke', x: 0.95, bought: 'SOMEBODY BOUGHT YOUR CHAIR', broke: 'IT NEEDED THAT LAST SCREW' },
  { fact: 'deskBroke', x: 1.4, bought: 'SOMEBODY BOUGHT YOUR DESK', broke: 'IT COULD NOT HOLD A CUP OF TEA', put: mug, to: [0.25, 0.945, 0.2] },
  { fact: 'shelfBroke', x: 1.2, bought: 'SOMEBODY BOUGHT YOUR BOOKSHELF', broke: 'IT COULD NOT HOLD ONE BOOK', put: () => book(0), to: [0.2, 0.865, 0.05] },
];
function payoff(lane, p, gap, dt) {
  const L = LATER[mine.piece];
  let c = lane.mineNow; if (!c) { if (gap < 6) return; const o = group(assemble(mine.piece, mine.spec)), who = customer(), after = L.put ? alarmed() : sat(), put = L.put?.() ?? null; after.visible = false; o.add(at(who, L.x, 0, -0.1), L.put ? at(after, L.x, 0, -0.1) : at(after, 0, 0.16, 0.02)); if (put) { put.scale.setScalar(1.35); o.add(at(put, L.x - 0.34, 1.05, 0.25)); } o.children[0].scale.setScalar(1.35); o.position.x = clamp(p.pos.x + 1.5, -HALF_W + 3, HALF_W - 3); lane.group.add(o); c = lane.mineNow = { o, who, after, put, state: 'wait', t: 0 }; }
  const o = c.o; if (c.state === 'wait') { const to = clamp(p.pos.x + (p.pos.x > HALF_W - 6 ? -0.75 - L.x : 1.7), -HALF_W + 2, HALF_W - 2); if (gap > 5) o.position.x += (to - o.position.x) * (1 - Math.exp(-3 * dt)); c.who.position.y = abs(sin(G.time * 5)) * 0.04; if (gap < 5.4 && gap > -3) { c.state = 'use'; c.t = 0; if (!c.put) { c.who.visible = false; c.after.visible = true; } sfx.creak(); popup(v3(o.position.x, 2.2, lane.z), L.bought); } }
  else if (c.state === 'use') {
    c.t += dt; o.children[0].rotation.z = sin(c.t * 22) * 0.04 * min(1, c.t); if (!c.put) c.after.rotation.z = o.children[0].rotation.z; else { const u = min(1, c.t / 0.5), [x, y, z] = L.to; c.put.position.set(L.x - 0.34 + (x - L.x + 0.34) * u, 1.05 + (y - 1.05) * u + sin(u * PI) * 0.35, 0.25 + (z - 0.25) * u); if (u === 1 && !c.down) { c.down = true; sfx.clack(); } }
    if (c.t > 0.95) { c.state = 'broke'; c.t = 0; c.after.rotation.z = 0; o.children[0].visible = false; c.who.visible = false; c.after.visible = true; mine.spec.forEach((k, i) => throwMesh(part(mine.piece, i, k), v3(o.position.x, 0.3, lane.z), { hx: 0.4, hy: 0.2, hz: 0.3, vel: v3(rand(-4.5, 4.5), rand(4, 7.5), rand(-4, 1)), kind: 'prop', mass: 0.3, life: 5, noCollide: true })); sfx.planks(); G.camShake = max(G.camShake, 0.3); addHit(250, v3(o.position.x, 1.4, lane.z), L.broke); count(L.fact); }
  } else { c.t += dt; if (c.put) c.put.position.y = max(0, L.to[1] - 7 * c.t * c.t); else { c.after.position.y = max(-0.42, 0.16 - c.t * 3); c.after.rotation.x = max(-0.35, -c.t * 2); } }
}
export function resetFlatpakk() { mine = next = null; lied = false; if (gulp || fling) free(); }
const free = () => { const p = G.player; if (gulp && p) { p.rig.root.visible = true; if (p.rig.pet) p.rig.pet.visible = true; } gulp = fling = null; };
const LANDED = ['IT WAS ONLY FOR SHOW', 'THAT WAS NOT SCREWED IN', 'YOU BROKE THE DISPLAY MODEL', 'IT WENT BACK TO BEING PLANKS'];
export function updateFlatpakk(dt) {
  const p = G.player, i = laneOf(p.pos.z), l = G.world.lane(i);
  if ((gulp || fling) && (p.dead || p.rewinding || p.flying || p.riding)) free();
  if (gulp) { // in the wardrobe
    const g = gulp; g.t += dt; p.pos.set(g.from.x, 0, g.lane.z + 1.2); p.vel.set(0, 0, 0); p.vy = 0; p.iframes = max(p.iframes, 0.1); p.rig.root.visible = false; if (p.rig.pet) p.rig.pet.visible = false;
    if (g.t > 0.75) { p.pos.set(g.to.x, 0, g.lane.z + (g.real ? -1.25 : 1.25)); p.vel.set(0, 0, 0); p.iframes = 1.2; free(); g.to.shut = 0; sfx.creak(); dust(p.pos, 8, 0xe6cfa8, 2, 0.2); popup(p.pos.clone().setY(2.2), g.real ? 'THAT REALLY WAS A SHORTCUT' : 'THIS IS THE WRONG WARDROBE'); G.camShake = max(G.camShake, 0.15); } return;
  }
  if (fling) { const f = fling, u = min(1, (f.t += dt) / 0.7); p.pos.set(f.x, sin(u * PI) * 2.6, f.z + u * 3.9); p.vel.set(0, 0, 0); p.vy = 0; p.iframes = max(p.iframes, 0.8); p.rig.root.position.copy(p.pos); p.rig.root.rotation.x = u * PI * 2; if (u >= 1) { p.rig.root.rotation.x = 0; p.pos.y = 0; dust(p.pos, 10, 0xe6cfa8, 2.4, 0.2); sfx.land(); free(); } return; }
  if (p.dead || p.rewinding || p.riding || p.dive || p.flying || p.vehicle) return;
  for (const q of [l, G.world.lane(i + 1)]) if (q?.traps && p.pos.y < 0.9 && !(p.invincible && !(p.iframes > 0 || p.grace > 0)) && !p.has('tiny')) for (const t of q.traps) if (!t.used && abs(p.pos.x - t.x) < 0.95 && p.pos.z - q.z < 1.32 && p.pos.z > q.z + 0.6) {
    t.used = true; t.shut = 0.75; count('fooled'); pushRollerBack(9.5);
    if (t.kind === 'bed') { fling = { t: 0, x: p.pos.x, z: p.pos.z }; sfx.boing(); addHit(30, p.pos.clone(), 'THE SOFA BED THREW YOU OUT'); return; }
    const other = q.traps.filter(o => o !== t && o.kind === 'wardrobe').sort((a, b) => abs(a.x - t.x) - abs(b.x - t.x))[0]; if (!other) continue; other.shut = 0.75; other.used = true; gulp = { t: 0, lane: q, from: t, to: other, real: random() < 0.22 }; sfx.slam(); addHit(30, p.pos.clone(), 'THE WARDROBE SHUT'); return;
  }
  // land on the furniture and it stops being furniture
  if (!p.onGround && p.vy < 0 && l?.props?.length) for (const pr of l.props) if (FALLS.has(pr.type) && p.pos.y < pr.hy * 2 && abs(p.pos.x - pr.x) < pr.hx + 0.2 && abs(p.pos.z - l.z) < 0.8) {
    l.props.splice(l.props.indexOf(pr), 1); const oi = l.obstacles.indexOf(pr.obstacle); if (oi >= 0) l.obstacles.splice(oi, 1); const ti = l.tall.findIndex(t => t.obj === pr.mesh); if (ti >= 0) l.tall.splice(ti, 1); l.group.remove(pr.mesh); setFaded(pr.mesh, false);
    planks(pr.x, pr.hy, l.z); burst(v3(pr.x, 0.8, l.z), { count: 14, color: pr.bits ?? [PINE], speed: 3.5, up: 3, size: 0.08, life: 1.2, gravity: -9 }); p.vy = 6.5; p.air = 0.05; sfx.planks(); G.camShake = max(G.camShake, 0.2); addHit(60, v3(pr.x, 1.5, l.z), pick(LANDED)); count('collapsed'); break;
  }
}
