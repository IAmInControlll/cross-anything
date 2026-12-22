import * as THREE from 'three';
import { G, HALF_W, LANE, rand, pick, shuffle, clamp, laneOf, toast } from './game.js';
import { popup, sfx, sfxAt } from './fx.js';
import { addHit } from './combat.js';
import { cloneVariant } from './bake.js';
import { MATTE, GLOSS, LAMP, at, size, group, ball, tube, block, pill, cone, hoop, lathe, rod, shell } from './kit.js';
import { labelSheet, fit } from './labels.js';
import { pushRollerBack } from './roller.js';
import { count } from './record.js';
import { folk, moving, bits, live, facing, slab, near, quiet, stride, bob, v3 } from './shopfolk.js';
import './shopsounds.js';

// THE AIRPORT. Everybody is late, the floor moves, and there are planes outside until you get outside.
// plan() lays the rows out in order, build() fills each one, tick() moves what isn't traffic, and updateAirport() deals with you.
const { sin, cos, abs, min, max, PI, random } = Math, HALF = PI / 2;
const TEAL = 0x17646c, WHITE = 0xf2f3ef, SUN = 0xf0a92e, STEEL = 0xb6bdc0, DARK = 0x2a3036, CORAL = 0xdc6a4c, SKY = 0x7fb0c8;
const NAME = 'AIRPORT', PLAY = 10;
export const LOOKS = {
  carts: { tex: 'concourse', kind: 'cart', lethal: true, speed: [4, 6.6], gap: [8, 16] },
  apron: { tex: 'apron', kind: 'plane', lethal: true, speed: [4.6, 7.4], gap: [9, 17] },
  bags: { tex: 'baghall', kind: 'case', water: true, speed: [1.7, 3], gap: [1.5, 3.6] },
  walk: { tex: 'terrazzo', speed: [0, 0] },
};
export const DEATHS = {
  cart: ['EXCESS BAGGAGE', 'BURIED IN SUITCASES'], buggy: ['RUN OVER BY A BUGGY', 'PRIORITY BOARDING'], crew: ['TRAMPLED BY CABIN CREW', 'RUN OVER BY THE PILOT'], plane: ['RUN OVER BY A PLANE', 'YOU MISSED YOUR FLIGHT'], tug: ['YOU WERE TOWED AWAY', 'MISHANDLED BAGGAGE'], steps: ['RUN OVER BY SOME STAIRS', 'BOARDED BY MISTAKE'],
  bags: ['LOST LUGGAGE', 'SENT TO THE WRONG AIRPORT', 'YOU CAME OUT ON BELT NINE'],
};
export const DOTS = { cart: '#f0a92e', buggy: '#ffffff', crew: '#2b3a63', plane: '#ffffff', tug: '#f0c040', steps: '#dc6a4c', case: '#c8643c' };
export const COLORS = { carts: '#7f9db0', apron: '#8b8d8c', bags: '#23272c', walk: '#b9c4c6' };

// ---------------- lettering ----------------
const SIGNS = [
  ['GATES 1-40', 'GATE 41 IS IN THE CAR PARK'], ['DEPARTURES', 'SOME OF THESE ARE TRUE'], ['LOUNGE', 'YOU ARE NOT ALLOWED IN'], ['BAG CHECK', 'IT WILL NOT FIT'], ['TOILETS', 'THEY ARE IN THE OTHER TERMINAL'], ['SECURITY', 'IT IS PROBABLY YOU'], ['CHECK-IN', 'IT CLOSED A MINUTE AGO'], ['LOST LUGGAGE', 'WE LOST THE DESK TOO'],
];
const sign = labelSheet(SIGNS, 2, 640, 192, (k, [big, small], w, h) => { k.fillStyle = '#17646c'; k.fillRect(0, 0, w, h); k.fillStyle = '#f0a92e'; k.fillRect(0, h - 14, w, 14); k.beginPath(); k.arc(88, 84, 54, 0, 7); k.fill(); k.strokeStyle = '#17646c'; k.lineWidth = 15; k.lineCap = k.lineJoin = 'round'; k.beginPath(); k.moveTo(88, 114); k.lineTo(88, 56); k.moveTo(62, 80); k.lineTo(88, 54); k.lineTo(114, 80); k.stroke(); k.fillStyle = '#ffffff'; fit(k, big, 392, 70, 440, 88); k.fillStyle = '#cfe6e4'; fit(k, small, 392, 138, 440, 38); });
const FLIGHTS = [['09:40', 'SOMEWHERE WARM', 'DELAYED'], ['09:55', 'NEARBY', 'BOARDING'], ['10:05', 'THE OTHER ONE', 'GONE'], ['10:10', 'BEIGE ISLAND', 'BOARDING'], ['10:20', 'NOWHERE', 'ON TIME'], ['10:45', 'BACK AGAIN', 'ASK DAVE']];
const board = labelSheet([0], 1, 768, 448, (k, _, w, h) => { k.fillStyle = '#1c2227'; k.fillRect(0, 0, w, h); k.textAlign = 'left'; k.fillStyle = '#f0a92e'; k.font = '50px "Lilita One"'; k.fillText('DEPARTURES', 26, 44); FLIGHTS.forEach(([t, to, how], i) => { const y = 108 + i * 58; k.fillStyle = i % 2 ? '#262d33' : '#2d353c'; k.fillRect(14, y - 25, w - 28, 50); k.font = '34px "Lilita One"'; k.fillStyle = '#f4efe0'; k.fillText(t, 28, y + 2); k.fillText(to, 150, y + 2); k.fillStyle = how === 'DELAYED' || how === 'GONE' ? '#ef7a5c' : '#9fd08a'; k.fillText(how, 545, y + 2); }); });
const LIVERY = [['HONK AIRLINES', '#24406b'], ['BEIGE AIR', '#a8895c'], ['MAYBE JET', '#c2503a'], ['FLY-ISH', '#2f7a6d']];
const livery = labelSheet(LIVERY, 1, 768, 96, (k, [t, c], w, h) => { k.fillStyle = '#f2f3ef'; k.fillRect(0, 0, w, h); k.fillStyle = c; fit(k, t, w / 2, 52, 720, 88); });

// ---------------- luggage ----------------
const CASES = [CORAL, 0x2f7a7a, 0xd8a03a, 0x5a5f8a, 0x8a3f4f, 0x4f7f5a, 0xe0d4bc, 0x35424c];
// a suitcase standing up, handle and wheels and all
function suitcase(k, w = 0.62, h = 0.86, d = 0.3) {
  const c = CASES[k % 8], g = group(at(slab(w, h, d, c, GLOSS, 0.05), 0, h / 2 + 0.07, 0)); for (let i = -2; i <= 2; i++) g.add(at(slab(0.035, h * 0.86, d + 0.03, c, GLOSS, 0.012), i * w * 0.18, h / 2 + 0.07, 0));
  for (const s of [-1, 1]) for (const z of [-1, 1]) g.add(at(ball(0.05, 0x1c1d20, GLOSS, 8, 6), s * w * 0.38, 0.05, z * d * 0.34));
  for (const s of [-1, 1]) g.add(rod([s * w * 0.22, h + 0.05, 0], [s * w * 0.22, h + 0.36, 0], 0.014, STEEL, GLOSS, 6)); g.add(rod([-w * 0.26, h + 0.36, 0], [w * 0.26, h + 0.36, 0], 0.026, DARK, MATTE, 8));
  if (k % 3 === 0) g.add(at(tube(0.1, 0.1, 0.012, 0xf4efe0, MATTE, 14), w * 0.14, h * 0.7, d / 2 + 0.018, HALF), at(tube(0.06, 0.06, 0.016, CORAL, MATTE, 12), w * 0.14, h * 0.7, d / 2 + 0.018, HALF)); else if (k % 3 === 1) g.add(at(slab(w * 1.03, 0.07, d * 1.06, SUN, MATTE, 0.012), 0, h * 0.58, 0));
  return g;
}
// the ones on the belt lie flat, tops level with the floor, big enough to stand on
let laid = 0;
const FLAT = [
  k => { const c = CASES[k % 8], g = group(slab(2.5, 0.84, 1.5, c, GLOSS, 0.1)); for (let i = -3; i <= 3; i++) g.add(at(slab(0.1, 0.87, 1.36, c, GLOSS, 0.03), i * 0.33, 0, 0)); g.add(slab(2.56, 0.05, 1.54, DARK, MATTE, 0.02), at(hoop(0.17, 0.045, DARK, MATTE, 6, 14, PI), 0, 0, 0.76, HALF)); for (const s of [-1, 1]) g.add(at(slab(0.14, 0.2, 0.05, STEEL, GLOSS, 0.015), s * 0.62, 0.02, 0.78)); g.add(at(tube(0.24, 0.24, 0.02, 0xf4efe0, MATTE, 18), 0.72, 0.445, 0.2), at(tube(0.15, 0.15, 0.024, TEAL, MATTE, 16), 0.72, 0.445, 0.2)); return [g, 2.5]; },
  () => { const g = group(slab(2.8, 0.8, 1.42, 0x8a5a3a, MATTE, 0.05)); for (const x of [-0.85, 0.85]) g.add(at(slab(0.2, 0.86, 1.47, 0x4a2e20, MATTE, 0.02), x, 0, 0), at(slab(0.26, 0.2, 0.06, SUN, GLOSS, 0.02), x, 0.08, 0.75)); for (const x of [-1.33, 1.33]) for (const z of [-0.64, 0.64]) for (const y of [-0.34, 0.34]) g.add(at(ball(0.13, 0xc9a04a, GLOSS, 9, 7), x, y, z)); g.add(at(slab(0.5, 0.012, 0.34, CORAL, MATTE, 0.005), 0.1, 0.415, 0.12, 0, 0.3), at(slab(0.4, 0.014, 0.3, 0xf4efe0, MATTE, 0.005), -0.2, 0.415, -0.3, 0, -0.2)); return [g, 2.8]; }, // a trunk that has been places
  () => { const g = group(slab(2.2, 0.82, 1.4, 0xc49a63, MATTE, 0.02), slab(2.23, 0.845, 0.24, 0xe2d2a4, MATTE, 0.02), at(slab(0.22, 0.845, 1.43, 0xe2d2a4, MATTE, 0.02), 0.4, 0, 0)); for (let i = 0; i < 3; i++) g.add(at(slab(0.05, 0.02, 0.26, CORAL, MATTE, 0.006), -0.72 + i * 0.16, 0.42, 0.42), at(cone(0.09, 0.02, CORAL, MATTE, 3), -0.72 + i * 0.16, 0.42, 0.28)); return [g, 2.2]; },
  () => { const c = 0x2f5f7a, g = group(at(size(pill(0.62, 1.5, c, MATTE, 18), 0.72, 1, 1.12), 0, -0.02, 0, 0, 0, HALF)); for (const x of [-0.5, 0.5]) g.add(at(size(hoop(0.6, 0.05, SUN, MATTE, 6, 24), 1.17, 0.77, 1), x, -0.02, 0, 0, HALF)); g.add(at(slab(1.5, 0.03, 0.06, 0xe8e6da, MATTE, 0.01), 0, 0.42, 0)); return [g, 2.6]; }, // a holdall
  () => { const g = group(at(shell([[-1.6, -0.62], [-0.55, -0.7], [-0.1, -0.44], [0.3, -0.52], [0.62, -0.2], [1.75, -0.24], [1.75, 0.24], [0.62, 0.2], [0.3, 0.52], [-0.1, 0.44], [-0.55, 0.7], [-1.6, 0.62], [-1.78, 0]], 0.82, 0x24262b, GLOSS, 0.06, 0.2), 0, 0, 0, HALF)); for (const x of [-1.1, 0.1, 1.1]) g.add(at(slab(0.18, 0.12, 0.06, SUN, GLOSS, 0.02), x, 0.05, x > 0.5 ? 0.3 : x > 0 ? 0.52 : 0.74)); g.add(at(slab(0.6, 0.012, 0.2, CORAL, MATTE, 0.005), -0.9, 0.415, 0, 0, 0.4)); return [g, 3.5]; }, // a double bass, travelling alone
];
function flatCase() { const k = laid++, [g, w] = FLAT[[0, 1, 0, 2, 3, 0, 4][k % 7]](k); return { mesh: group(at(g, 0, 0.03, 0)), w, h: 0.4, d: 1.5, mass: 1, hp: 1, type: 'suitcase', kind: 'case', soft: true }; }

// ---------------- things that go past indoors ----------------
let carts = 0;
function cart() { // cannot see over it, isn't trying
  const k = carts++, g = group(at(slab(1.35, 0.06, 0.86, STEEL, GLOSS, 0.02), 0.3, 0.2, 0), rod([-0.42, 0.2, -0.36], [-0.52, 1.0, -0.36], 0.026, STEEL, GLOSS), rod([-0.42, 0.2, 0.36], [-0.52, 1.0, 0.36], 0.026, STEEL, GLOSS), rod([-0.52, 1.0, -0.4], [-0.52, 1.0, 0.4], 0.036, CORAL, GLOSS, 9));
  for (const x of [-0.2, 0.85]) for (const z of [-0.32, 0.32]) g.add(at(tube(0.1, 0.1, 0.07, 0x1c1d20, GLOSS, 14), x, 0.1, z, HALF));
  g.add(at(slab(1.2, 0.36, 0.76, CASES[k % 8], GLOSS, 0.05), 0.33, 0.42, 0), at(slab(1.05, 0.32, 0.7, CASES[(k + 3) % 8], GLOSS, 0.05), 0.28, 0.77, 0, 0, 0.08), at(slab(0.8, 0.28, 0.6, CASES[(k + 5) % 8], GLOSS, 0.05), 0.36, 1.08, 0, 0, -0.14)); for (const x of [0, 0.65]) g.add(at(slab(0.06, 0.38, 0.8, DARK, MATTE, 0.01), x, 0.42, 0));
  if (k % 3 === 0) g.add(at(pill(0.17, 0.5, 0xd8b050, MATTE, 12), 0.36, 1.38, 0, 0, 0, HALF)); else if (k % 3 === 1) { const c = 0xb88a5c; g.add(at(ball(0.2, c, MATTE, 12, 9), 0.36, 1.42, 0), at(ball(0.13, c, MATTE, 10, 8), 0.36, 1.68, 0)); for (const s of [-1, 1]) g.add(at(ball(0.05, c, MATTE, 8, 6), 0.36, 1.79, s * 0.09), at(ball(0.018, 0x17181b, GLOSS, 6, 5), 0.48, 1.7, s * 0.05)); } // a bear, first class
  g.add(at(folk(k, { arms: 'push', top: [0x5a86a8, 0xd98a5a, 0x7a9a6a, 0xb5677a][k % 4], legs: [0x35405a, 0x6a5a48][k % 2], mouth: 'oh' }), -0.98, 0, 0, 0, 0, -0.12));
  return { mesh: group(g), w: 2.5, h: 1.6, d: 1, mass: 1.1, hp: 1, score: 160, type: 'luggage cart', kind: 'cart', bits: [CORAL, SUN, 0x2f7a7a, 0xf4efe0], horn: 'scream' };
}
let buggies = 0;
function buggy() {
  const k = buggies++, g = group(shell([[-1.7, 0.2], [1.55, 0.2], [1.72, 0.5], [1.35, 0.78], [0.95, 0.8], [0.85, 0.42], [-1.7, 0.42]], 1.15, WHITE, GLOSS, 0.05, 0.08), at(slab(3.2, 0.1, 1.2, TEAL, GLOSS, 0.03), -0.05, 0.3, 0));
  for (const x of [-1.15, 1.15]) for (const z of [-0.5, 0.5]) g.add(at(tube(0.23, 0.23, 0.16, 0x1c1d20, MATTE, 18), x, 0.23, z, HALF), at(tube(0.1, 0.1, 0.18, STEEL, GLOSS, 12), x, 0.23, z, HALF));
  for (const [x, back] of [[0.25, 0], [-0.55, 0], [-0.85, 1]]) g.add(at(slab(0.5, 0.16, 1.0, CORAL, MATTE, 0.05), x, 0.52, 0), at(slab(0.12, 0.5, 1.0, CORAL, MATTE, 0.05), x + (back ? 0.24 : -0.26), 0.8, 0));
  g.add(at(folk(k + 1, { arms: 'push', sit: true, top: TEAL, hat: 'cap', vest: SUN }), 0.28, 0, 0), at(folk(k + 2, { sit: true, arms: 'lap', top: 0xc98aa0, long: true }), -0.5, 0, 0.26), at(folk(k + 7, { sit: true, arms: 'lap', top: 0x9a9a7a, mouth: 'grin' }), -0.5, 0, -0.26));
  const b = folk(k + 4, { sit: true, arms: 'lap', armR: 'up', top: 0x6a7fa8, mouth: 'grin' }); b.rotation.y = PI; g.add(at(b, -0.92, 0, 0.1)); g.add(rod([0.95, 0.75, 0], [0.75, 1.0, 0], 0.03, DARK), at(hoop(0.17, 0.028, DARK, MATTE, 6, 18), 0.73, 1.02, 0, 0, HALF, 0.6), rod([-1.6, 0.4, 0.5], [-1.6, 1.9, 0.5], 0.02, STEEL, GLOSS));
  g.add(at(moving('lamp', group(ball(0.11, 0xffa62a, LAMP, 12, 9))), -1.6, 1.98, 0.5));
  return { mesh: group(g), w: 3.4, h: 1.65, d: 1.15, mass: 2.4, hp: 2, score: 320, type: 'airport buggy', kind: 'buggy', bits: [WHITE, TEAL, CORAL], horn: 'buggy' };
}
function crew() { // in step, in heels, in slow motion if they could manage it
  const g = group(); for (let i = 0; i < 3; i++) { const p = folk(i * 2 + 1, i ? { top: 0xb8404a, legs: 0xb8404a, hat: 'crew', long: true, mouth: 'grin' } : { top: 0x20283c, legs: 0x20283c, hat: 'pilot', tie: SUN, armR: 'hips' }), x = 1.25 - i * 1.25, z = i % 2 ? 0.14 : -0.1, cz = i % 2 ? 0.4 : -0.38; g.add(at(p, x, 0, z), at(suitcase(i ? 7 : 3, 0.4, 0.5, 0.24), x - 0.52, 0, cz, 0, HALF, 0), rod([x + 0.1, 0.62, z + (i % 2 ? 0.27 : -0.27)], [x - 0.5, 0.86, cz], 0.016, STEEL, GLOSS, 6)); }
  return { mesh: group(g), w: 3.6, h: 1.65, d: 0.95, mass: 1.6, hp: 1, score: 260, type: 'cabin crew', kind: 'crew', soft: true };
}
const runaway = () => ({ mesh: group(suitcase(carts++, 0.7, 0.72, 0.4)), w: 0.8, h: 0.9, d: 0.6, mass: 0.4, hp: 1, score: 90, type: 'runaway suitcase', kind: 'cart', soft: true, trip: true });

// ---------------- things that go past outdoors ----------------
let planes = 0;
function plane() {
  const k = planes++ % 4, c = new THREE.Color(LIVERY[k][1]).getHex(), g = group(at(size(pill(1, 4.1, WHITE, GLOSS, 26), 1, 1, 0.86), 0, 1.6, 0, 0, 0, HALF), at(size(pill(1, 4.1, c, GLOSS, 26), 0.92, 0.985, 0.84), 0, 1.47, 0, 0, 0, HALF)); // white on top, the airline's colour underneath
  const fin = () => shell([[-0.55, 0], [0.45, 0], [-0.2, 0.95], [-0.62, 0.95]], 0.1, WHITE, GLOSS, 0.04, 0.08);
  g.add(shell([[-3.05, 2.1], [-2.0, 2.3], [-2.75, 3.75], [-3.35, 3.75]], 0.16, c, GLOSS, 0.05, 0.12), at(fin(), -2.6, 2.1, 0, HALF), at(fin(), -2.6, 2.1, 0, -HALF));
  for (const s of [-1, 1]) {
    g.add(at(shell([[-0.9, 0], [0.95, 0], [-0.15, 1.05], [-0.85, 1.05]], 0.14, STEEL, GLOSS, 0.05, 0.1), 0, 1.1, s * 0.62, s * HALF), at(tube(0.28, 0.24, 0.85, c, GLOSS, 18), 0.35, 0.82, s * 1.02, 0, 0, -HALF), at(tube(0.21, 0.21, 0.87, DARK, MATTE, 16), 0.36, 0.82, s * 1.02, 0, 0, -HALF), at(cone(0.09, 0.2, STEEL, GLOSS, 10), 0.75, 0.82, s * 1.02, 0, 0, -HALF));
    for (let i = 0; i < 7; i++) g.add(at(size(ball(0.12, 0x2c4a5c, GLOSS, 10, 8), 0.8, 1.1, 0.4), 1.4 - i * 0.55, 1.98, s * 0.79));
    g.add(at(livery(k, 2.6, 0.33), -0.25, 1.6, s * 0.872, 0, s > 0 ? 0 : PI), at(shell([[-0.26, -0.13], [0.28, -0.16], [0.16, 0.18], [-0.26, 0.2]], 0.1, 0x223642, GLOSS, 0.03, 0.05), 2.42, 2.1, s * 0.5, 0, -s * 0.62, 0)); // the cockpit, which makes it look cross
    g.add(rod([-0.5, 0.75, s * 0.5], [-0.5, 0.25, s * 0.55], 0.05, STEEL, GLOSS), at(tube(0.24, 0.24, 0.18, 0x1c1d20, MATTE, 16), -0.5, 0.24, s * 0.58, HALF), at(tube(0.1, 0.1, 0.2, STEEL, GLOSS, 10), -0.5, 0.24, s * 0.58, HALF));
  }
  g.add(rod([2.1, 0.8, 0], [2.1, 0.2, 0], 0.05, STEEL, GLOSS), at(tube(0.19, 0.19, 0.24, 0x1c1d20, MATTE, 16), 2.1, 0.19, 0, HALF), at(ball(0.07, 0xff4030, LAMP, 8, 6), 0, 2.64, 0));
  return { mesh: group(g), w: 6.2, h: 2.5, d: 1.75, mass: 5, hp: 4, score: 700, type: 'passenger jet', kind: 'plane', bits: [WHITE, STEEL, SKY], horn: 'jet' };
}
let tugs = 0;
function tug() {
  const k = tugs++, g = group(at(shell([[-0.8, 0.25], [0.85, 0.25], [0.85, 0.7], [0.3, 0.78], [0.2, 0.55], [-0.35, 0.55], [-0.4, 0.85], [-0.8, 0.85]], 1.1, SUN, GLOSS, 0.05, 0.07), 2.1, 0, 0), at(folk(k + 3, { sit: true, arms: 'push', top: 0xe8763a, vest: 0xf4efe0, hat: 'cap' }), 2.0, 0.06, 0), at(hoop(0.15, 0.026, DARK, MATTE, 6, 16), 2.44, 0.98, 0, 0, HALF, 0.6));
  for (const x of [1.55, 2.7]) for (const z of [-0.5, 0.5]) g.add(at(tube(0.22, 0.22, 0.15, 0x1c1d20, MATTE, 16), x, 0.22, z, HALF));
  for (let j = 0; j < 2; j++) {
    const x = 0.35 - j * 1.95; g.add(at(slab(1.6, 0.1, 1.15, STEEL, GLOSS, 0.03), x, 0.38, 0), rod([x + 0.8, 0.36, 0], [x + 1.15, 0.36, 0], 0.03, DARK)); for (const a of [-0.55, 0.55]) for (const z of [-0.5, 0.5]) g.add(at(tube(0.17, 0.17, 0.12, 0x1c1d20, MATTE, 14), x + a, 0.17, z, HALF));
    for (let i = 0; i < 6; i++) { const top = i > 3; g.add(at(slab(0.7, 0.34, 0.5, CASES[(k + i * 3 + j) % 8], GLOSS, 0.05), x + (i % 2 ? 0.37 : -0.37) * (top ? 0.6 : 1), top ? 0.98 : 0.62, top ? 0 : i > 1 ? 0.27 : -0.27, 0, (i * 0.7) % 0.3 - 0.12)); }
  }
  return { mesh: group(g), w: 5.6, h: 1.6, d: 1.15, mass: 2.8, hp: 2, score: 380, type: 'baggage tug', kind: 'tug', bits: CASES, horn: 'honk' };
}
function steps() { // nobody is attached to the top
  const g = group(at(slab(2.7, 0.22, 1.1, WHITE, GLOSS, 0.04), 0, 0.42, 0)); for (let i = 0; i < 8; i++) g.add(at(slab(0.32, 0.07, 1.0, STEEL, MATTE, 0.015), 1.0 - i * 0.25, 0.6 + i * 0.2, 0));
  for (const z of [-0.52, 0.52]) for (const [a, b] of [[[1.1, 1.25], [-0.75, 2.75]], [[1.1, 0.5], [1.1, 1.25]], [[-0.75, 0.5], [-0.75, 2.75]], [[-1.25, 0.5], [-1.25, 2.75]], [[-0.75, 2.75], [-1.25, 2.75]]]) g.add(rod([...a, z], [...b, z], 0.035, CORAL, GLOSS));
  g.add(at(slab(0.6, 0.07, 1.05, STEEL, MATTE, 0.015), -1.0, 2.05, 0), at(folk(5, { top: 0x20283c, legs: 0x20283c, armR: 'up', arms: 'hips', hat: 'crew', walk: false, mouth: 'oh' }), -1.0, 2.08, 0));
  for (const x of [-0.95, 0.95]) for (const z of [-0.45, 0.45]) g.add(at(tube(0.22, 0.22, 0.15, 0x1c1d20, MATTE, 16), x, 0.22, z, HALF)); return { mesh: group(g), w: 2.9, h: 2.6, d: 1.15, mass: 2, hp: 2, score: 340, type: 'flight of steps', kind: 'steps', bits: [WHITE, CORAL], horn: 'honk' };
}
const walkers = m => { const t = G.time * 11 + m.beat; stride(m.bits, t); m.mesh.position.y = bob(t, 0.045); };
const beeps = (m, dt, d, lane) => { m.bits.lamp[0].visible = G.time * 3 % 1 < 0.6; m.mesh.position.y = abs(sin(G.time * 9 + m.beat)) * 0.025; if ((m.call = (m.call ?? rand(0, 2)) - dt) < 0) { m.call = rand(1.4, 2.6); if (near(lane) && abs(m.x - G.player.pos.x) < 14) sfxAt({ x: m.x, z: lane.z }).buggy(); } };
export const MOVERS = {
  cart: (dir, shared) => {
    const r = random();
    if (r < 0.5) return live(facing(dir, shared('cart', 6, cart)), walkers);
    if (r < 0.74) return live(facing(dir, shared('buggy', 2, buggy)), beeps);
    if (r < 0.9) return live(facing(dir, shared('crew', 1, crew)), m => { const t = G.time * 8 + m.beat; stride(m.bits, t, 0.6); m.mesh.position.y = bob(t, 0.03); });
    return live(facing(dir, shared('runaway', 3, runaway)), m => { m.mesh.rotation.z = sin(G.time * 6 + m.beat) * 0.07; });
  },
  plane: (dir, shared) => {
    const r = random();
    if (r < 0.5) return live(facing(dir, shared('plane', 4, plane)), m => { m.mesh.position.y = abs(sin(G.time * 5 + m.beat)) * 0.05; m.mesh.rotation.z = sin(G.time * 2.4 + m.beat) * 0.012; });
    if (r < 0.82) return live(facing(dir, shared('tug', 3, tug)), m => { m.mesh.position.y = abs(sin(G.time * 10 + m.beat)) * 0.03; });
    return live(facing(dir, shared('steps', 1, steps)), m => { m.mesh.rotation.z = sin(G.time * 4 + m.beat) * 0.02; });
  },
  case: (dir, shared) => live(shared('case', 7, flatCase), m => { m.mesh.position.y = sin(G.time * 9 + m.beat) * 0.008; }),
};

// ---------------- furniture ----------------
const PANE = new THREE.MeshStandardMaterial({ color: 0xa9d2de, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.2, depthWrite: false });
const pane = (w, h, d = 0.04) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), PANE);
export const AIRPORT_PROPS = {
  'check-in desk'() {
    const g = group(at(slab(1.7, 1.0, 0.6, WHITE, MATTE, 0.05), 0, 0.52, 0), at(slab(1.8, 0.07, 0.74, TEAL, GLOSS, 0.025), 0, 1.05, 0.02), at(slab(1.72, 0.12, 0.62, SUN, MATTE, 0.02), 0, 0.2, 0), at(slab(0.46, 0.34, 0.05, DARK, GLOSS, 0.02), 0.45, 1.3, -0.02, 0.1), at(slab(0.7, 0.1, 0.9, DARK, MATTE, 0.03), 1.25, 0.12, 0)), p = folk(3, { top: 0x20545c, arms: 'lap', tie: SUN, walk: false }); p.rotation.y = -HALF; g.add(at(p, -0.3, 0, -0.45));
    for (const x of [-0.75, 0.75]) g.add(rod([x, 1.0, -0.25], [x, 2.0, -0.25], 0.03, STEEL, GLOSS)); g.add(at(slab(1.7, 0.54, 0.06, WHITE, MATTE, 0.02), 0, 2.15, -0.25), at(sign(6, 1.62, 0.48), 0, 2.15, -0.215)); return { g, hx: 1.05, hy: 0.95, bits: [WHITE, TEAL, SUN] };
  },
  'busy seats'() { const { g, ...rest } = AIRPORT_PROPS['empty seats'](); g.add(at(folk(2, { top: 0x6a86a8, legs: 0x4a4038, arms: 'lap', sit: true, mouth: 'cross' }), -0.99, 0, 0.0, 0, -HALF), at(folk(9, { top: 0x9a5a6a, arms: 'up', sit: true, mouth: 'oh' }), 0.33, 0, 0.0, 0, -HALF), at(suitcase(6, 0.5, 0.7, 0.26), -1.62, 0, 0.3, 0, -0.3)); return { g, ...rest }; },
  'empty seats'() { const g = group(rod([-1.3, 0.36, 0], [1.3, 0.36, 0], 0.045, STEEL, GLOSS, 9)); for (const x of [-1, 1]) for (const z of [-0.28, 0.28]) g.add(rod([x, 0.36, 0], [x, 0.03, z], 0.035, STEEL, GLOSS)); for (let i = 0; i < 4; i++) g.add(at(slab(0.58, 0.09, 0.52, TEAL, MATTE, 0.035), (i - 1.5) * 0.66, 0.46, 0.04, 0.06), at(slab(0.58, 0.56, 0.08, TEAL, MATTE, 0.035), (i - 1.5) * 0.66, 0.78, -0.24, -0.16)); return { g, hx: 1.4, hy: 0.55, bits: [TEAL, STEEL] }; },
  'row of seats'() { // somebody has been here since yesterday
    const { g, ...rest } = AIRPORT_PROPS['empty seats'](); g.add(at(folk(1, { top: 0xd8a03a, arms: 'lap', walk: false }), 1.15, 0.7, 0.02, 0, 0, HALF * 0.985), at(suitcase(4, 0.44, 0.56, 0.24), 1.6, 0, 0.35, 0, 0.4)); return { g, ...rest };
  },
  'queue barrier'() { const g = group(); for (const x of [-1.1, 0, 1.1]) g.add(at(tube(0.17, 0.2, 0.05, DARK, GLOSS, 18), x, 0.03, 0), at(tube(0.035, 0.035, 0.92, STEEL, GLOSS, 10), x, 0.5, 0), at(ball(0.06, STEEL, GLOSS, 9, 7), x, 0.98, 0)); for (const x of [-0.55, 0.55]) g.add(at(slab(1.06, 0.1, 0.02, CORAL, MATTE, 0.006), x, 0.86, 0)); return { g, hx: 1.2, hy: 0.5 }; },
  'departures board'() { const g = group(at(slab(2.3, 1.42, 0.12, DARK, MATTE, 0.04), 0, 1.35, 0), at(board(0, 2.16, 1.26), 0, 1.35, 0.065)); for (const x of [-0.8, 0.8]) g.add(at(slab(0.1, 0.7, 0.1, STEEL, GLOSS, 0.03), x, 0.35, 0), at(slab(0.14, 0.05, 0.6, STEEL, GLOSS, 0.02), x, 0.03, 0)); return { g, hx: 1.15, hy: 1.02, bits: [DARK, SUN] }; },
  'potted palm'() { const g = group(lathe([[0, 0], [0.3, 0], [0.36, 0.5], [0.3, 0.5], [0.28, 0.44], [0, 0.44]], WHITE, GLOSS, 20), rod([0, 0.4, 0], [0.06, 1.15, 0], 0.05, 0x8a6a48)); for (let i = 0; i < 9; i++) { const a = i * 0.7 + (i % 2) * 0.2, l = 0.52 + (i % 3) * 0.08; g.add(at(size(ball(0.3, i % 2 ? 0x4f8a5a : 0x3f7a4c, MATTE, 9, 6), l / 0.3, 0.12, 0.42), 0.06 + cos(a) * l * 0.8, 1.25 + (i % 3) * 0.12, sin(a) * l * 0.8, 0, -a, -0.35)); } return { g, hx: 0.38, hy: 0.7, bits: [0x4f8a5a, WHITE] }; },
  'coffee stand'() { const g = group(at(slab(1.4, 0.95, 0.7, CORAL, MATTE, 0.05), 0, 0.5, 0), at(slab(1.5, 0.06, 0.8, WHITE, GLOSS, 0.02), 0, 1.0, 0), at(slab(0.55, 0.42, 0.4, STEEL, GLOSS, 0.05), -0.35, 1.24, -0.05)); for (let i = 0; i < 4; i++) g.add(at(tube(0.07, 0.05, 0.16, 0xf4efe0, MATTE, 12), 0.1 + i * 0.16, 1.11, 0.16)); for (const x of [-0.68, 0.68]) g.add(rod([x, 1, -0.3], [x, 1.9, -0.3], 0.025, STEEL, GLOSS)); for (let i = 0; i < 6; i++) g.add(at(slab(0.26, 0.05, 0.9, i % 2 ? WHITE : CORAL, MATTE, 0.015), -0.65 + i * 0.26, 1.92, 0.02, 0.3)); return { g, hx: 0.78, hy: 0.95, bits: [0x8a5a3a, 0xf4efe0, CORAL] }; },
  'abandoned suitcase'() { const g = group(at(suitcase(laid++, 0.78, 1.0, 0.36), -0.2, 0, 0, 0, 0.25), at(suitcase(laid++, 0.5, 0.62, 0.28), 0.5, 0, 0.1, 0, -0.4)); return { g, hx: 0.62, hy: 0.6, bits: CASES }; },
};
const xray = () => cloneVariant('air xray', 1, () => {
  const g = group(at(slab(3.5, 0.5, 0.95, STEEL, GLOSS, 0.05), 0, 0.48, 0), at(slab(3.4, 0.04, 0.72, DARK, MATTE, 0.01), 0, 0.75, 0), at(slab(1.5, 1.0, 1.1, WHITE, GLOSS, 0.09), 0, 1.22, 0), at(slab(1.52, 0.16, 1.12, TEAL, GLOSS, 0.03), 0, 1.5, 0)); for (const s of [-1, 1]) { g.add(at(slab(0.03, 0.56, 0.74, 0x1c2024, MATTE, 0.01), s * 0.76, 1.03, 0)); for (let i = 0; i < 6; i++) g.add(at(slab(0.02, 0.5, 0.09, 0x3a4249, MATTE, 0.006), s * 0.785, 1.0, -0.28 + i * 0.112)); } for (const x of [-1.5, 1.5]) g.add(at(slab(0.14, 0.3, 0.7, DARK, MATTE, 0.03), x, 0.15, 0));
  g.add(at(slab(0.62, 0.12, 0.5, 0x8a9298, MATTE, 0.04), -1.3, 0.82, 0), at(ball(0.13, SUN, MATTE, 10, 8), -1.38, 0.9, 0), at(slab(0.2, 0.08, 0.26, CORAL, MATTE, 0.02), -1.14, 0.9, 0.05), at(slab(0.62, 0.42, 0.34, CASES[1], GLOSS, 0.05), 1.3, 0.98, 0), at(slab(0.5, 0.36, 0.05, DARK, GLOSS, 0.02), 0.2, 1.93, 0.1, -0.1), at(slab(0.42, 0.28, 0.02, 0x8fd0a0, LAMP, 0.006), 0.2, 1.93, 0.135, -0.1)); return g;
});
const arch = () => cloneVariant('air arch', 1, () => { const g = group(at(slab(3.04, 0.42, 0.72, TEAL, GLOSS, 0.07), 0, 2.45, 0)); for (const s of [-1, 1]) g.add(at(slab(0.2, 2.35, 0.7, WHITE, GLOSS, 0.06), s * 1.42, 1.18, 0), at(slab(0.05, 1.9, 0.1, SUN, MATTE, 0.015), s * 1.31, 1.15, 0.3)); return g; });
const BULB = { idle: new THREE.MeshBasicMaterial({ color: 0x58b070 }), beep: new THREE.MeshBasicMaterial({ color: 0xff3a24 }) }, BULB_GEO = new THREE.BoxGeometry(1.7, 0.14, 0.06);
let guards = 0;
const guard = () => cloneVariant('air guard', 3, () => { const g = group(folk(guards++ * 2 + 3, { top: 0x24486a, legs: 0x26282e, arms: 'hips', tie: 0x17181b, hat: 'cap', mouth: 'cross' })); g.add(at(moving('wand', group(rod([0, 0, 0], [0.3, -0.05, 0], 0.066, 0x24486a, MATTE, 9), rod([0.3, -0.05, 0], [0.55, 0.02, 0], 0.05, 0xc68642, MATTE, 9), at(ball(0.06, 0xc68642, MATTE, 9, 7), 0.56, 0.02, 0), rod([0.58, 0.02, 0], [0.98, 0.1, 0], 0.035, DARK, GLOSS, 9), at(hoop(0.1, 0.03, SUN, GLOSS, 7, 16), 1.08, 0.12, 0, HALF))), 0.04, 1.06, 0.2)); return g; });

// moving walkways: strips side by side, one that helps and one that doesn't. The pattern repeats every ROUND metres
const ROUND = 30, STRIP = 3.5, WITH = 7, AGAINST = -3.2, PAIRS = [[0, 1], [15, -1]], RAILS = [-4.05, 0, 4.05], TREAD = {};
const tread = way => TREAD[way] ??= (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256; const k = c.getContext('2d'), good = way > 0; k.fillStyle = '#3f474d'; k.fillRect(0, 0, 256, 256); for (let x = 0; x < 256; x += 8) { k.fillStyle = 'rgba(255,255,255,0.09)'; k.fillRect(x, 0, 3, 256); k.fillStyle = 'rgba(0,0,0,0.2)'; k.fillRect(x + 4, 0, 2, 256); } k.fillStyle = 'rgba(0,0,0,0.35)'; k.fillRect(0, 0, 256, 5); k.fillRect(0, 128, 256, 5);
  k.strokeStyle = good ? '#7fce84' : '#ee7c58'; k.lineWidth = 26; k.beginPath(); const tip = good ? 92 : 164, end = good ? 158 : 98; k.moveTo(64, end); k.lineTo(128, tip); k.lineTo(192, end); k.stroke(); // the arrow points the way it goes
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
})();
const strips = way => cloneVariant('air strips' + way, 1, () => { const g = group(); for (let x = -90; x <= 90; x += ROUND) for (const [o, side] of PAIRS) g.add(at(new THREE.Mesh(new THREE.PlaneGeometry(STRIP, LANE).rotateX(-HALF), tread(way)), x + o - way * side * 2.05, 0.045, 0)); return g; });
const rails = part => cloneVariant('air rails' + part, 1, () => {
  const g = group(), end = part === 1 ? 0 : part ? -1 : 1; for (let x = -90; x <= 90; x += ROUND / 2) for (const o of RAILS) { g.add(at(slab(0.3, 0.12, 2.0, STEEL, GLOSS, 0.03), x + o, 0.06, 0), at(slab(0.13, 0.09, 2.02, 0x1c1f23, MATTE, 0.03), x + o, 0.98, 0), at(slab(0.07, 0.8, 1.98, 0xb9d3d8, GLOSS, 0.02), x + o, 0.52, 0)); if (end) g.add(at(tube(0.14, 0.14, 0.12, 0x1c1f23, MATTE, 16), x + o, 0.92, end, 0, 0, HALF), at(slab(0.32, 0.86, 0.1, TEAL, GLOSS, 0.03), x + o, 0.44, end * 0.98)); }
  if (end) for (let x = -90; x <= 90; x += ROUND / 2) for (const s of [-1, 1]) g.add(at(slab(3.6, 0.06, 0.34, SUN, GLOSS, 0.02), x + s * 2.05, 0.035, end * 0.9)); return g;
});

// a wall of glass, open in every other bay
const BAY = 4.8, WALL = 5.0, BAYS = Array.from({ length: 41 }, (_, i) => i - 20);
const glazing = () => cloneVariant('air glazing', 1, () => { const g = group(at(slab(41 * BAY, 0.34, 0.5, TEAL, MATTE, 0.05), 0, WALL, 0), at(slab(41 * BAY, 0.14, 0.24, STEEL, GLOSS, 0.03), 0, 2.75, 0)); for (const k of BAYS) { g.add(at(slab(0.22, WALL, 0.34, WHITE, MATTE, 0.04), k * BAY - BAY / 2, WALL / 2, 0)); if (k % 2 === 0) g.add(at(slab(BAY - 0.2, 0.1, 0.12, STEEL, GLOSS, 0.03), k * BAY, 1.1, 0), at(slab(BAY - 0.2, 0.18, 0.2, STEEL, GLOSS, 0.03), k * BAY, 0.09, 0)); } return g; });
const panes = () => quiet(cloneVariant('air panes', 1, () => { const g = group(); for (const k of BAYS) { g.add(at(pane(BAY - 0.22, 2.1), k * BAY, 3.85, 0)); if (k % 2 === 0) g.add(at(pane(BAY - 0.22, 2.5), k * BAY, 1.45, 0)); } return g; }));
// the same down the sides of the building, one lane at a time. Traffic goes out through a gap at the bottom
const flank = shut => cloneVariant('air flank' + shut, 1, () => { const g = group(); for (const s of [-1, 1]) { g.add(at(slab(0.5, 0.34, 2.02, TEAL, MATTE, 0.05), s * 51, WALL, 0), at(slab(0.2, 0.14, 2.02, STEEL, GLOSS, 0.03), s * 51, 2.95, 0), at(slab(0.3, WALL, 0.2, WHITE, MATTE, 0.04), s * 51, WALL / 2, -0.95)); if (shut) g.add(at(slab(0.24, 0.18, 2.02, STEEL, GLOSS, 0.03), s * 51, 0.09, 0)); } return g; });
const flankPanes = shut => quiet(cloneVariant('air flank panes' + shut, 1, () => { const g = group(); for (const s of [-1, 1]) { g.add(at(pane(0.04, 1.9, 2), s * 51, 3.95, 0)); if (shut) g.add(at(pane(0.04, 2.8, 2), s * 51, 1.5, 0)); } return g; }));
const OUTSIDE = new THREE.PlaneGeometry(240, 2).rotateX(-HALF), TARMAC = new THREE.MeshStandardMaterial({ color: 0x8f918f, roughness: 0.95 });
const hanging = i => cloneVariant('air sign ' + i, 1, () => group(slab(3.5, 1.1, 0.12, WHITE, MATTE, 0.04), at(sign(i, 3.38, 1.0), 0, 0, 0.065), rod([-1.4, 0.5, 0], [-1.4, 5, 0], 0.018, STEEL), rod([1.4, 0.5, 0], [1.4, 5, 0], 0.018, STEEL)));
const pit = () => cloneVariant('air pit', 1, () => { const g = group(); for (const s of [-1, 1]) g.add(at(block(200, 0.5, 0.16, STEEL, GLOSS), 0, -0.2, s * 0.94), at(block(200, 0.05, 0.2, SUN), 0, 0.035, s * 0.93)); return g; });
const SLAT = 1.6, slats = () => cloneVariant('air slats', 1, () => { const g = group(); for (let x = -80; x < 80; x += SLAT) g.add(at(slab(SLAT - 0.12, 0.05, 1.7, 0x3a4148, MATTE, 0.015), x, -0.42, 0), at(slab(0.14, 0.055, 1.7, 0x59636b, MATTE, 0.015), x + 0.5, -0.415, 0)); return g; });
const taxiway = () => cloneVariant('air line', 1, () => { const g = group(at(block(200, 0.02, 0.12, 0xe8c040), 0, 0.012, 0)); for (let x = -90; x < 90; x += 12) g.add(at(block(0.14, 0.02, 1.5, 0xe8e6da), x, 0.012, 0)); return g; });
const waver = () => cloneVariant('air waver', 1, () => { const p = folk(2, { top: 0xe8763a, vest: 0xf4efe0, arms: 'up', hat: 'hard', walk: false, mouth: 'oh' }); for (const s of [-1, 1]) p.add(at(tube(0.17, 0.17, 0.04, SUN, MATTE, 16), 0.14, 1.9, s * 0.26, 0, 0, HALF), rod([0.12, 1.6, s * 0.26], [0.14, 1.76, s * 0.26], 0.022, DARK)); p.rotation.y = -HALF; return group(p); });
const parked = () => cloneVariant('air parked', 2, () => plane().mesh);
const checker = () => cloneVariant('air checker', 1, () => { const p = folk(6, { top: 0x20545c, armR: 'up', arms: 'hips', tie: SUN, walk: false, mouth: 'cross' }); p.rotation.y = -HALF + 0.5; return group(p); });

// ---------------- silly things people pack (used by games/bag.js as well) ----------------
export const STUFF = {
  flamingo() { const c = 0xe8849a, g = group(at(hoop(0.36, 0.15, c, GLOSS, 12, 26), 0, 0.17, 0, HALF)); let p = [0.34, 0.24, 0]; for (const q of [[0.5, 0.5, 0], [0.44, 0.76, 0], [0.5, 0.98, 0]]) { g.add(rod(p, q, 0.075, c, GLOSS, 12), at(ball(0.077, c, GLOSS, 12, 9), ...q)); p = q; } g.add(at(ball(0.12, c, GLOSS, 14, 10), 0.53, 1.0, 0), at(cone(0.06, 0.2, 0xf4efe0, GLOSS, 10), 0.69, 0.95, 0, 0, 0, -1.9), at(ball(0.035, 0x1c1d20, GLOSS, 8, 6), 0.78, 0.91, 0)); for (const s of [-1, 1]) g.add(at(ball(0.02, 0x17181b, GLOSS, 7, 5), 0.57, 1.05, s * 0.1)); return g; },
  trombone() { const B = 0xd9a836, g = group(rod([-0.7, 0.12, 0.09], [0.65, 0.12, 0.09], 0.026, B, GLOSS, 10), rod([-0.75, 0.12, -0.09], [0.4, 0.12, -0.09], 0.026, B, GLOSS, 10), at(hoop(0.09, 0.026, B, GLOSS, 8, 16, PI), -0.75, 0.12, 0, HALF, 0, HALF), at(hoop(0.09, 0.026, B, GLOSS, 8, 16, PI), 0.62, 0.12, 0, HALF, 0, -HALF)); g.add(at(lathe([[0.026, 0], [0.04, 0.22], [0.09, 0.36], [0.22, 0.46], [0.2, 0.46], [0.07, 0.36], [0.015, 0.2]], B, GLOSS, 22), 0.38, 0.12, -0.09, 0, 0, -HALF), rod([-0.1, 0.12, -0.09], [-0.1, 0.12, 0.09], 0.02, B, GLOSS, 8), at(cone(0.04, 0.09, STEEL, GLOSS, 10), 0.7, 0.12, 0.09, 0, 0, HALF)); return g; },
  cactus() { const c = 0x4f8a4a, g = group(at(tube(0.2, 0.15, 0.26, 0xb8623f, MATTE, 16), 0, 0.13, 0), at(tube(0.22, 0.22, 0.06, 0xb8623f, MATTE, 16), 0, 0.26, 0), at(pill(0.13, 0.42, c, MATTE, 14), 0, 0.58, 0), rod([0.1, 0.52, 0], [0.27, 0.56, 0], 0.062, c, MATTE, 10), at(pill(0.062, 0.14, c, MATTE, 10), 0.27, 0.66, 0), rod([-0.1, 0.62, 0], [-0.25, 0.65, 0], 0.056, c, MATTE, 10), at(pill(0.056, 0.1, c, MATTE, 10), -0.25, 0.73, 0), at(ball(0.07, 0xe8849a, MATTE, 9, 7), 0.02, 0.94, 0)); for (let i = 0; i < 26; i++) { const a = i * 2.4, y = 0.36 + i * 0.019; g.add(rod([cos(a) * 0.12, y, sin(a) * 0.12], [cos(a) * 0.18, y + 0.015, sin(a) * 0.18], 0.006, 0xf4efe0, MATTE, 4)); } return g; },
  cheese() { const g = group(at(tube(0.36, 0.36, 0.24, 0xe8b838, MATTE, 30), 0, 0.12, 0), at(tube(0.365, 0.365, 0.1, 0xb8402e, MATTE, 30), 0, 0.12, 0)); for (const [x, z, r] of [[0.1, 0.12, 0.055], [-0.15, 0.05, 0.07], [0.05, -0.18, 0.045], [-0.08, 0.24, 0.035]]) g.add(at(tube(r, r, 0.012, 0xb88a24, MATTE, 12), x, 0.238, z)); return g; },
  'bowling ball'() { const g = group(at(ball(0.24, 0x3a3f7a, GLOSS, 26, 18), 0, 0.24, 0)); for (const [x, z] of [[0.04, 0.05], [-0.05, 0.05], [0, -0.05]]) g.add(at(tube(0.028, 0.028, 0.02, 0x14151c, MATTE, 10), x, 0.472, z)); return g; },
  lamp() { return group(lathe([[0, 0], [0.17, 0], [0.17, 0.04], [0.04, 0.08], [0.09, 0.22], [0.1, 0.32], [0.03, 0.42], [0.025, 0.52], [0, 0.52]], 0x2f7a7a, GLOSS, 22), at(lathe([[0.27, 0], [0.16, 0.34], [0.15, 0.34], [0.26, 0]], 0xf0dca8, MATTE, 26), 0, 0.46, 0), at(ball(0.07, 0xffe6a0, LAMP, 10, 8), 0, 0.56, 0)); },
  goose() { const W = 0xf4f2ea, g = group(at(size(ball(0.28, W, MATTE, 22, 15), 1.35, 0.9, 0.95), 0, 0.3, 0), at(cone(0.16, 0.3, W, MATTE, 12), -0.42, 0.38, 0, 0, 0, 1.1), rod([0.26, 0.38, 0], [0.36, 0.78, 0], 0.075, W, MATTE, 12), at(size(ball(0.105, W, MATTE, 14, 10), 1.2, 1, 0.95), 0.39, 0.84, 0), at(cone(0.055, 0.17, 0xe8862a, MATTE, 10), 0.56, 0.82, 0, 0, 0, -HALF)); for (const s of [-1, 1]) g.add(at(ball(0.018, 0x17181b, GLOSS, 7, 5), 0.44, 0.88, s * 0.085), at(size(ball(0.2, 0xe4e0d4, MATTE, 14, 9), 1.25, 0.65, 0.3), -0.05, 0.34, s * 0.25), at(size(ball(0.08, 0xe8862a, MATTE, 9, 6), 1.4, 0.3, 1), 0.06, 0.03, s * 0.1)); return g; }, // did not ask to come
  anvil() { const c = 0x4a5057; return group(at(slab(0.56, 0.12, 0.3, c, GLOSS, 0.03), 0, 0.06, 0), at(slab(0.28, 0.2, 0.2, c, GLOSS, 0.03), 0, 0.2, 0), at(slab(0.6, 0.18, 0.26, c, GLOSS, 0.03), -0.02, 0.38, 0), at(size(cone(0.1, 0.34, c, GLOSS, 14), 0.85, 1, 1.2), 0.42, 0.4, 0, 0, 0, -HALF)); },
  sock() { return group(at(shell([[-0.09, 0], [0.24, 0], [0.26, 0.12], [0.08, 0.16], [0.08, 0.5], [-0.09, 0.5]], 0.12, 0xd8604a, MATTE, 0.04, 0.06), 0, 0.02, 0), at(slab(0.2, 0.09, 0.14, 0xf4efe0, MATTE, 0.03), -0.005, 0.47, 0), at(slab(0.19, 0.05, 0.13, 0xf4efe0, MATTE, 0.02), -0.005, 0.3, 0)); }, // just the one
};
export const stuff = k => cloneVariant('stuff ' + k, 1, STUFF[k]);
const deskSet = () => cloneVariant('air bagcheck', 1, () => { // your suitcase, open, with too much in it
  const c = CORAL, g = group(at(slab(1.6, 0.12, 1.1, STEEL, GLOSS, 0.04), 0, 0.08, 0.1), at(slab(1.3, 0.42, 0.8, c, GLOSS, 0.06), 0, 0.36, 0.1), at(slab(1.14, 0.06, 0.66, 0xf0dca8, MATTE, 0.02), 0, 0.57, 0.1), at(slab(1.3, 0.8, 0.22, c, GLOSS, 0.06), 0, 0.95, -0.44, -0.32));
  for (const [k, x, y, r, s, z] of [['flamingo', -0.3, 0.55, 0.3, 0.9, 0], ['trombone', 0.2, 0.66, 0.5, 0.95, 0.35], ['cactus', 0.42, 0.52, 0, 0.8, 0]]) { const o = STUFF[k](); o.scale.setScalar(s); g.add(at(o, x, y, 0.08, 0, r, z)); }
  g.add(at(slab(0.09, 1.3, 0.09, STEEL, GLOSS, 0.03), 0.95, 0.65, -0.3), at(slab(0.7, 0.44, 0.1, DARK, GLOSS, 0.04), 0.95, 1.42, -0.3, -0.2), at(slab(0.58, 0.3, 0.02, 0xef7a5c, LAMP, 0.006), 0.95, 1.42, -0.24, -0.2)); return g;
});

// ---------------- the rows ----------------
const ground = (kind, more) => ({ type: 'ground', kind, ...more }), row = type => ({ type });
function hang(lane, what, step) { for (let x = -HALF_W + rand(0, step * 0.6); x < HALF_W; x += rand(step * 0.8, step * 1.2)) { const s = hanging(what()); s.userData.aside = true; lane.group.add(at(s, x, 4.1, 0)); lane.tall.push({ obj: s, x, hw: 1.9 }); } }
export const AIRPORT = {
  len: 29, play: PLAY,
  plan() {
    const x0 = rand(-8, 8), walk = [0, 1, 2].map(part => ({ type: 'walk', part, x0 }));
    const early = shuffle([[row('carts'), row('carts'), ground('desks')], [row('bags'), row('bags'), ground('seats')]]).flat();
    const late = shuffle([[...walk, ground('seats')], [ground('glass', { out: 1 }), row('apron'), row('apron'), row('apron'), ground('glass')], [row('carts'), row('bags'), row('bags'), ground('desks')]]).flat();
    return [ground('gate'), ground('plain'), ...early, row('carts'), ground('seats'), ground('spot'), ground('plain'), ground('detect'), ground('plain'), ...late, row('carts'), ground('plain')]; // 2 + 6 + 2 + 1 + 3 + 13 + 2
  },
  build(lane, { first, spot, look }) {
    const g = lane.group, warm = lane.i < -100, kind = lane.plan?.kind;
    if (lane.type !== 'apron') {
      const shut = look?.kind ? 0 : 1; g.add(flank(shut), flankPanes(shut)); for (const s of [-1, 1]) { const m = at(new THREE.Mesh(OUTSIDE, TARMAC), s * 171.2, 0.02, 0); m.receiveShadow = true; g.add(m); }
      if (!look && lane.i % 5 === 0) for (const s of [-1, 1]) { const q = parked(); q.rotation.y = s > 0 ? PI : 0; g.add(at(q, s * rand(56, 60), 0, 0)); }
    }
    if (lane.type === 'bags') { const s = slats(); let off = 0; g.add(pit(), s); lane.tick = dt => { off = (off + lane.speed * dt) % SLAT; s.position.x = off; }; return; }
    if (lane.type === 'apron') { g.add(taxiway()); return; }
    if (lane.type === 'walk') {
      const { part, x0 } = lane.plan ?? { part: 0, x0: 0 }; g.add(at(rails(part), x0, 0, 0), at(quiet(strips(1)), x0, 0, 0), at(quiet(strips(-1)), x0, 0, 0)); if (warm) g.add(rails(1), rails(2)); lane.walk = x0;
      for (let x = x0 - 90; x <= x0 + 90; x += ROUND / 2) for (const o of RAILS) if (abs(x + o) < HALF_W + 2) lane.obstacles.push({ x: x + o, r: 0.02, h: 1 }); return;
    }
    if (look || first && !warm) return;
    const start = lane.i <= 3 ? 7 : 0, put = (type, x) => { if (abs(x) > start && abs(x) < 49) lane.addProp(type, x); };
    if (spot || warm) {
      const set = group(at(deskSet(), 0, 0, -0.1)), who = checker(); set.add(at(who, -1.35, 0, -0.45)); set.position.x = clamp(G.player?.pos.x ?? 0, -HALF_W + 5, HALF_W - 5); g.add(set); lane.check = { set, who }; hang(lane, () => 3, 13);
      lane.play = { id: 'bag', then: bagged }; if (!warm) return;
    }
    if (kind === 'glass' || warm) {
      const w = glazing(), p = panes(); g.add(w, p); lane.tall.push({ obj: w, x: 0, hw: 60 }, { obj: p, x: 0, hw: 60 }); for (let k = -10; k <= 10; k += 2) lane.obstacles.push({ x: k * BAY, r: BAY / 2 + 0.05, h: 9 });
      if (lane.plan?.out) for (let k = -9; k < 10; k += 2) if (random() < 0.4) { const m = waver(), x = k * BAY + 1.5; (lane.wavers ??= []).push(m); g.add(at(m, x, 0, 0)); lane.obstacles.push({ x, r: 0.3, obj: m }); }
      if (!warm) return;
    }
    if (kind === 'detect' || warm) {
      const step = 6.5; lane.detect = [];
      for (let x = rand(-3, 3) - step * 9; x < 58; x += step) {
        const a = arch(), b = new THREE.Mesh(BULB_GEO, BULB.idle), m = xray(), d = { x, bulb: b }; g.add(at(a, x, 0, 0), at(b, x, 2.46, 0.37), at(m, x + step / 2, 0, 0)); b.userData.aside = true; lane.tall.push({ obj: a, x, hw: 1.6 }, { obj: b, x, hw: 1.6 }, { obj: m, x: x + step / 2, hw: 1.8 }); lane.obstacles.push({ x: x + step / 2, r: 1.86, h: 2 });
        if (abs(x) < 50) { const w = guard(); w.rotation.y = -HALF; g.add(at(w, x + 1.75, 0, -0.62)); d.guard = w; d.home = x + 1.75; d.legs = bits(w); d.wand = d.legs.wand[0]; } lane.detect.push(d);
      }
      if (!warm) return;
    }
    if (kind === 'desks') { for (let x = -46 + rand(0, 5); x < 47; x += rand(3.4, 9)) put(random() < 0.62 ? 'check-in desk' : 'queue barrier', x); hang(lane, () => pick([1, 6, 7]), 24); }
    else if (kind === 'seats') { for (let x = -46 + rand(0, 6); x < 47; x += rand(4.6, 9.5)) put(pick(['row of seats', 'busy seats', 'busy seats', 'empty seats', 'departures board', 'potted palm', 'coffee stand', 'abandoned suitcase']), x); if (random() < 0.5) hang(lane, () => pick([0, 2, 4]), 26); }
    else for (let x = -46 + rand(0, 12); x < 47; x += rand(9, 20)) put(pick(['potted palm', 'abandoned suitcase', 'potted palm', 'coffee stand']), x);
  },
  tick(lane, dt) {
    const p = G.player; if (!p || abs(lane.z - p.pos.z) > 44) return;
    if (lane.check) { const gap = p.pos.z - lane.z, s = lane.check.set; if (lane.play && gap > 4) s.position.x += (clamp(p.pos.x, -HALF_W + 4, HALF_W - 4) - s.position.x) * (1 - Math.exp(-(gap > 14 ? 3 : 1.5) * dt)); lane.check.who.position.y = abs(sin(G.time * 3)) * 0.03; }
    lane.wavers?.forEach((m, i) => { m.rotation.y = sin(G.time * 5 + i) * 0.4; });
    if (lane.detect) for (const d of lane.detect) if (d.guard && held?.d !== d) { const o = d.guard.position; o.x += clamp(d.home - o.x, -dt * 3, dt * 3); o.z += (-0.62 - o.z) * min(1, dt * 4); d.guard.rotation.y = -HALF; stride(d.legs, G.time * 14, min(0.7, abs(d.home - o.x))); d.wand.rotation.set(0, 0, -0.9 + sin(G.time * 2 + d.x) * 0.1); }
  },
};
// one of everything, before play starts
export function stockAirport() { const g = group(waver(), parked(), parked(), ...SIGNS.map((_, i) => hanging(i)), guard(), guard(), guard()); g.add(new THREE.Mesh(BULB_GEO, BULB.beep)); return g; }

// ---------------- what it does to you ----------------
let held = null, call = 5, said = null, order = [], moved = '';
const letGo = () => { if (held) held.d.bulb.material = BULB.idle; held = null; };
export function resetAirport() { letGo(); call = rand(4, 7); if (said) { said.classList.remove('on'); said.left = 0; } moved = ''; }
const FOUND = { robot: ['IT WAS ALL OF YOU'], rustbucket: ['WHERE DO WE EVEN START'], frog: ['IT WAS YOUR LUCKY COIN'], dogsitter: ['IT WAS THE DOG'], shark: ['IT WAS YOUR TEETH'], pigeons: ['ONE AT A TIME PLEASE'], cone: ['YOU ARE NOT EVEN METAL'], banana: ['YOU CANNOT BRING FRUIT'], kitten: ['WE JUST WANTED TO PAT YOU'], chicken: ['WE FOUND TWELVE SPOONS'] };
const REASON = ['IT WAS YOUR BELT', 'IT WAS A TEASPOON', 'IT WAS NOTHING', 'IT BEEPS AT EVERYONE', 'HAVE A NICE FLIGHT', 'IT WAS YOUR PERSONALITY'];
function search(p, l) {
  l.checked = true; if (p.invincible && !(p.iframes > 0 || p.grace > 0) || ['ghost', 'invisible', 'tiny'].some(k => p.has(k))) return; // too much trouble, too see-through or too small
  const d = l.detect.filter(d => d.guard).sort((a, b) => abs(a.x - p.pos.x) - abs(b.x - p.pos.x))[0], hopped = abs(d.x - p.pos.x) > 1.45;
  if (!hopped && random() > 0.5) { popup(p.pos.clone().setY(2.4), 'YOU CAN GO THROUGH'); return; }
  held = { d, l, t: 0, x: p.pos.x, z: p.pos.z, hopped, next: 0, side: p.pos.x > HALF_W - 2 ? -1 : p.pos.x < 2 - HALF_W || d.home > p.pos.x ? 1 : -1 }; d.bulb.material = BULB.beep; sfx.arch(); toast('HOLD YOUR ARMS OUT', 1.4); count('searched');
  pushRollerBack(9.5); // it gets closer while you stand there, but never close enough to be the guard's fault
}
const STOP = 1.7;
function stand(p, dt) {
  const h = held, { guard, wand, legs, bulb } = h.d, k = 1 - Math.exp(-9 * dt), t = G.time, r = p.rig, u = (h.t += dt) / STOP;
  if (h.hopped) h.x += (h.d.x - h.x) * k; // come back and do it properly
  p.vel.set(0, 0, 0); p.carry = p.dashT = 0; p.pos.set(h.x, 0, h.z); p.vy = 0; p.onGround = true; p.iframes = max(p.iframes, 0.1); p.yaw -= p.yaw * k;
  r.root.position.copy(p.pos); r.root.rotation.set(0, p.yaw, 0); r.armL.rotation.set(0, 0, -1.45 + sin(t * 17) * 0.03); r.armR.rotation.set(0, 0, 1.45 - sin(t * 17) * 0.03); if (r.head) r.head.rotation.y = -h.side * min(1, h.t * 3) * 0.5;
  const o = guard.position, dx = h.x + h.side * 1.25 - o.x; o.x += dx * k; o.z += (h.z - h.l.z - o.z) * k; guard.rotation.y = h.side > 0 ? PI : 0; stride(legs, t * 14, min(0.7, abs(dx)));
  wand.rotation.set(sin(t * 5) * 0.3, 0, -0.75 + sin(t * 9) * 0.75); bulb.material = t * 6 % 1 < 0.6 ? BULB.beep : BULB.idle; if ((h.next -= dt) < 0 && u > 0.2) { h.next = 0.3; sfx.wand(); }
  if (u >= 1) { addHit(40, p.pos.clone(), h.hopped ? 'WE SAW YOU JUMP OVER' : pick(random() < 0.6 ? FOUND[p.species] ?? REASON : REASON)); sfx.ding(); if (r.head) r.head.rotation.y = 0; letGo(); }
}
const CALLS = ['Gate 12 is now gate 47. Gate 47 is now a sandwich shop.', 'Would the last passenger for Beige Island please run faster.', 'Your flight is now boarding without you.', 'Please keep your belongings with you. We do not want them.', 'The 10:05 has left. It asked after you.', 'Anybody can fly the 11:20. Please hurry.', 'We are sorry for the delay, but not very sorry.', 'A bag has been found with nothing suspicious in it. This is suspicious.', 'Passengers with small children may board first. The children must stay here.', 'This is a final call. There will be another one shortly.', 'If you can read this, you are not on the plane.'];
function announce() {
  if (!said) { said = document.createElement('div'); said.id = 'gatecall'; said.innerHTML = '<b></b><p></p>'; document.body.append(said); }
  if (!order.length) order = shuffle([...CALLS]); said.firstChild.textContent = pick(['12', '47', '3B', '0', '88']); said.lastChild.textContent = order.pop(); said.classList.add('on'); said.left = 5; sfx.mumble();
}
export function updateAirport(dt) {
  const p = G.player, i = laneOf(p.pos.z), here = G.world.theme(i).name === NAME, l = G.world.lane(i);
  if (said?.left > 0 && ((said.left -= dt) <= 0 || p.dead || G.lifeOn || !here)) { said.left = 0; said.classList.remove('on'); }
  for (const way of [1, -1]) if (TREAD[way]) { const o = TREAD[way].map.offset; o.y = (o.y - (way > 0 ? WITH : AGAINST) * dt / LANE) % 1; }
  if (held && (p.dead || p.rewinding || p.flying || p.riding)) letGo();
  if (held) return stand(p, dt);
  if (!here || p.dead || p.rewinding) return;
  if ((call -= dt) < 0) { if (G.lifeOn || document.getElementById('toast').classList.contains('on')) call = 0.6; else { announce(); call = rand(12, 18); } }
  if (p.riding || p.dive || p.flying) return;
  if (l?.detect && !l.checked && p.pos.y < 0.5 && p.pos.z < l.z + 0.55) search(p, l);
  if (l?.walk !== undefined && p.onGround) {
    const u = ((p.pos.x - l.walk) % ROUND + ROUND) % ROUND, way = PAIRS.map(([o, side]) => { const d = (u - o + ROUND * 1.5) % ROUND - ROUND / 2; return abs(abs(d) - 2.05) < STRIP / 2 ? (d < 0 ? side : -side) : 0; }).find(Boolean); if (!way) return;
    const z = min(p.pos.z - (way > 0 ? WITH : AGAINST) * G.worldScale * dt, -(p.maxLane - 4) * LANE); if (!p.blocked(p.pos.x, z)) p.pos.z = z;
    const tag = way + ' ' + (l.i - (l.plan?.part ?? 0)); if (tag !== moved) { moved = tag; sfx.travel(); popup(p.pos.clone().setY(2), way > 0 ? 'THIS ONE GOES YOUR WAY' : 'THIS ONE GOES BACKWARDS'); }
  }
}
// the bag game is over. If the lid never shut, everything you packed comes out here
let packed = [];
export const setPacked = list => { packed = list; };
function bagged({ won }, lane) {
  if (lane.check) lane.check.set.visible = false; const at0 = G.player.pos.clone().setY(1); if (won || !packed.length) return;
  import('./physics.js').then(({ throwMesh }) => packed.forEach((k, i) => { const a = i / packed.length * PI * 2; throwMesh(stuff(k), at0, { hx: 0.4, hy: 0.3, hz: 0.4, vel: v3(cos(a) * 6, rand(8, 12), sin(a) * 4 - 4), kind: 'prop', mass: 0.6, life: 7, noCollide: true }); }));
}
