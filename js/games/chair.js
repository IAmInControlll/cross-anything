import * as THREE from 'three';
import { G, rand, pick, clamp, shuffle, toast } from '../game.js';
import { burst, dust, sparks, impactStar, sfx } from '../fx.js';
import { cloneVariant } from '../bake.js';
import { MATTE, GLOSS, LAMP, at, size, group, ball, tube, block, hoop, rod, lathe } from '../kit.js';
import { labelSheet } from '../labels.js';
import { makeCharacter } from '../characters.js';
import { sitter } from './sit.js';
import { slab } from '../shopfolk.js';
import { PIECES, ROWS, BOOKS, part, screw, book, keepPiece, takePiece } from '../flatpakk.js';

// Five parts, a sheet of drawings with no words on it, and a key. Pick the part in the picture, then tighten it up:
// hold Space and let go in the green. Whatever you do there is one screw left over.
// It is a chair, a desk or a bookshelf: 0, 1 or 2, everywhere below and in flatpakk.js.
const { sin, cos, abs, min, max, PI } = Math, HALF = PI / 2;
const LIMIT = 28, FILL = 1.15, OK = [0.62, 0.84], HOLDS = 0.7, BLUE = 0x21539b, YELLOW = 0xf6c731, PINE = 0xd9ab6b, CHAIR = 0, DESK = 1, SHELF = 2;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const WORTH = [1, 0.5, 0.15];
const SILLY = [
  ['THOSE ARE CARROTS', 'THOSE ARE PLUNGERS', 'THAT IS A TOILET SEAT', 'THAT IS A TENNIS RACKET', 'THOSE ARE BANANAS'],
  ['THOSE ARE BAGUETTES', 'THAT IS A WASHING MACHINE', 'THAT IS A SURFBOARD', 'THAT IS A GARDEN FENCE', 'THAT IS A FLAMINGO'],
  ['THOSE ARE SKIS', 'THAT IS A SKATEBOARD', 'THOSE ARE XYLOPHONES', 'THAT IS A BIRTHDAY CAKE', 'THAT IS A WAFFLE'],
];
// at: where it stands. bar: how far right the tightening bar is. by: where you stand to turn the key. aim: how much higher the camera looks at the end. slide: how far right it goes when it all falls down.
// hop: getting on to it, or getting ready. test: how long until you know.
const RULES = [
  { title: 'BUILD THE CHAIR', goal: 'Build the chair from the pictures, then find out if it holds you.', name: 'CHAIR', at: 0.7, bar: 2.05, by: -0.3, aim: 0, slide: 0, hop: 0.8, test: 1.1, dare: 'NOW SIT ON IT', broke: 'IT WAS A CHAIR FOR A SECOND' },
  { title: 'BUILD THE DESK', goal: 'Build the desk from the pictures, then find out if you can dance on it.', name: 'DESK', at: 1.05, bar: 2.4, by: -0.42, aim: 0.65, slide: 0.3, hop: 0.8, test: 1.7, dare: 'NOW DANCE ON IT', broke: 'IT IS A VERY LOW DESK NOW' },
  { title: 'BUILD THE BOOKSHELF', goal: 'Build the bookshelf from the pictures, then find out if it can hold any books.', name: 'BOOKSHELF', at: 0.9, bar: 2.2, by: -0.36, aim: 0.1, slide: 0.7, hop: 0.6, test: 2.4, dare: 'NOW FILL IT WITH BOOKS', broke: 'THE BOOKSHELF NEEDED A LIE DOWN' },
];

// ---------------- the instructions ----------------
const INK = '#25211d';
// a shape drawn from its corners, and a box seen from the same side as the furniture
const poly = (k, x, y, s, pts, open) => { k.beginPath(); pts.forEach(([a, b], i) => i ? k.lineTo(x + a * s, y + b * s) : k.moveTo(x + a * s, y + b * s)); if (!open) { k.closePath(); k.fill(); } k.stroke(); };
const crate = (k, x, y, s, l, t, w, h, d) => { poly(k, x, y, s, [[l, t], [l + d, t - d], [l + w + d, t - d], [l + w, t]]); poly(k, x, y, s, [[l + w, t], [l + w + d, t - d], [l + w + d, t + h - d], [l + w, t + h]]); poly(k, x, y, s, [[l, t], [l + w, t], [l + w, t + h], [l, t + h]]); };
const dot = (k, x, y, r, full) => { k.beginPath(); k.arc(x, y, r, 0, 7); if (full) { k.fillStyle = INK; k.fill(); k.fillStyle = '#e6e0d0'; } else { k.fill(); k.stroke(); } };
const DRAW = [[
  (k, x, y, s) => { for (const d of [-26, 26]) { k.beginPath(); k.roundRect(x + d * s - 7 * s, y - 62 * s, 14 * s, 118 * s, 5 * s); k.stroke(); for (const q of [-30, 50]) { k.beginPath(); k.arc(x + d * s, y + q * s, 12 * s, 0, 7); k.fill(); k.stroke(); } } },
  (k, x, y, s) => { for (const d of [-26, 26]) { k.beginPath(); k.moveTo(x + d * s, y - 60 * s); k.quadraticCurveTo(x + (d - 24) * s, y - 14 * s, x + (d - 4) * s, y + 14 * s); k.quadraticCurveTo(x + (d + 14) * s, y + 34 * s, x + (d + 24) * s, y + 58 * s); k.lineWidth *= 2.6; k.stroke(); k.lineWidth /= 2.6; } },
  (k, x, y, s) => { k.beginPath(); k.moveTo(x - 62 * s, y + 24 * s); k.lineTo(x - 36 * s, y - 26 * s); k.lineTo(x + 62 * s, y - 26 * s); k.lineTo(x + 40 * s, y + 24 * s); k.closePath(); k.fill(); k.stroke(); k.beginPath(); k.moveTo(x - 62 * s, y + 24 * s); k.lineTo(x - 62 * s, y + 36 * s); k.lineTo(x + 40 * s, y + 36 * s); k.lineTo(x + 62 * s, y - 14 * s); k.lineTo(x + 62 * s, y - 26 * s); k.moveTo(x + 40 * s, y + 24 * s); k.lineTo(x + 40 * s, y + 36 * s); k.stroke(); },
  (k, x, y, s) => { for (const d of [-32, 0, 32]) { k.beginPath(); k.roundRect(x + (d - 7) * s, y - 44 * s, 14 * s, 104 * s, 4 * s); k.fill(); k.stroke(); } k.beginPath(); k.roundRect(x - 52 * s, y - 64 * s, 104 * s, 24 * s, 9 * s); k.fill(); k.stroke(); },
  (k, x, y, s) => { for (const d of [-34, 34]) { k.beginPath(); k.roundRect(x + (d - 27) * s, y - 26 * s, 54 * s, 15 * s, 6 * s); k.fill(); k.stroke(); k.beginPath(); k.roundRect(x + (d - 22) * s, y - 11 * s, 11 * s, 52 * s, 3 * s); k.fill(); k.stroke(); } },
], [
  (k, x, y, s) => { poly(k, x, y, s, [[-26, 22], [30, 0]], true); for (const [d, e] of [[30, -16], [-28, 6]]) { poly(k, x, y, s, [[d - 10, e - 60], [d + 10, e - 60], [d + 5, e + 44], [d - 5, e + 44]]); dot(k, x + d * s, y + (e + 50) * s, 8 * s); } },
  (k, x, y, s) => { crate(k, x, y, s, -42, -40, 62, 98, 22); for (const t of [-32, 0, 32]) { poly(k, x, y, s, [[-35, t], [13, t], [13, t + 22], [-35, t + 22]]); dot(k, x - 11 * s, y + (t + 11) * s, 4 * s, true); } },
  (k, x, y, s) => crate(k, x, y, s, -76, 2, 116, 12, 36),
  (k, x, y, s) => { for (const l of [-66, -7, 48]) crate(k, x, y, s, l, -14, 7, 48, 16); crate(k, x, y, s, -72, -22, 132, 9, 18); },
  (k, x, y, s) => { k.beginPath(); k.ellipse(x - 14 * s, y + 52 * s, 32 * s, 10 * s, 0, 0, 7); k.fill(); k.stroke(); poly(k, x, y, s, [[-14, 48], [-36, 0], [8, -42]], true); dot(k, x - 36 * s, y, 6 * s, true); poly(k, x, y, s, [[2, -52], [20, -40], [44, 4], [-12, -14]]); for (const [a, b, c, d] of [[8, 14, 4, 26], [24, 18, 26, 32], [40, 20, 48, 32]]) poly(k, x, y, s, [[a, b], [c, d]], true); },
], [
  (k, x, y, s) => { for (const l of [-48, 14]) crate(k, x, y, s, l, -46, 11, 112, 24); },
  (k, x, y, s) => { crate(k, x, y, s, -68, 0, 110, 10, 26); poly(k, x, y, s, [[-60, 10], [34, 10], [34, 32], [-60, 32]]); },
  (k, x, y, s) => { for (const t of [-20, 34]) crate(k, x, y, s, -68, t, 110, 10, 26); },
  (k, x, y, s) => { crate(k, x, y, s, -58, 12, 90, 12, 22); crate(k, x, y, s, -72, 0, 112, 12, 32); },
  (k, x, y, s) => { crate(k, x, y, s, -44, -56, 80, 122, 7); for (const [a, b] of [[-32, -44], [24, -44], [-32, 54], [24, 54]]) dot(k, x + a * s, y + b * s, 3.5 * s, true); },
]];
// the furniture so far on the same sheet: x, y and z in metres to a place on the paper
const desk = (...p) => p.map(([x, y, z]) => [x * 105 - z * 58 - 4, 86 - y * 128 + z * 42]), shelf = (...p) => p.map(([x, y, z]) => [x * 105 - z * 58, 92 - y * 124 + z * 42]);
const SO_FAR = [
  [[[[-52, 22], [-52, 92]], [[38, 22], [38, 92]]], [[[-22, -8], [-22, 60]], [[66, -8], [66, 60]]], [[[-52, 22], [38, 22], [68, -10], [-22, -10], [-52, 22]]], [[[-22, -10], [-22, -96], [68, -96], [68, -10]], [[23, -96], [23, -10]]], [[[-52, 22], [-52, -14], [-22, -44]], [[38, 22], [38, -14], [68, -44]]]],
  [
    [desk([-0.54, 0, 0.3], [-0.54, 0.68, 0.3]), desk([-0.54, 0, -0.3], [-0.54, 0.68, -0.3]), desk([-0.54, 0.25, 0.3], [-0.54, 0.25, -0.3])],
    [desk([0.24, 0.68, 0.3], [0.24, 0, 0.3], [0.6, 0, 0.3], [0.6, 0.68, 0.3]), desk([0.24, 0.24, 0.3], [0.6, 0.24, 0.3]), desk([0.24, 0.46, 0.3], [0.6, 0.46, 0.3]), desk([0.6, 0, 0.3], [0.6, 0, -0.3], [0.6, 0.68, -0.3])],
    [desk([-0.65, 0.7, 0.34], [0.65, 0.7, 0.34], [0.65, 0.7, -0.34], [-0.65, 0.7, -0.34], [-0.65, 0.7, 0.34])],
    [desk([-0.2, 0.7, -0.3], [-0.2, 1, -0.3], [0.62, 1, -0.3], [0.62, 0.7, -0.3]), desk([0.21, 0.7, -0.3], [0.21, 1, -0.3])],
    [desk([-0.5, 0.7, -0.14], [-0.6, 1.05, -0.14], [-0.42, 1.28, -0.14], [-0.3, 1.14, -0.14])],
  ], [
    [shelf([-0.47, 0, 0.18], [-0.47, 1.5, 0.18], [-0.47, 1.5, -0.18]), shelf([0.47, 0, 0.18], [0.47, 1.5, 0.18], [0.47, 1.5, -0.18], [0.47, 0, -0.18], [0.47, 0, 0.18])],
    [shelf([-0.47, 0.16, 0.18], [0.47, 0.16, 0.18])],
    [shelf([-0.47, 0.64, 0.18], [0.47, 0.64, 0.18]), shelf([-0.47, 1.08, 0.18], [0.47, 1.08, 0.18])],
    [shelf([-0.52, 1.54, 0.2], [0.52, 1.54, 0.2], [0.52, 1.54, -0.2], [-0.52, 1.54, -0.2], [-0.52, 1.54, 0.2])],
    [shelf([-0.4, 1.44, -0.1], [0.4, 1.44, -0.1], [0.4, 0.22, -0.1], [-0.4, 0.22, -0.1], [-0.4, 1.44, -0.1])],
  ],
];
const arrowDown = (k, x, y) => { k.beginPath(); k.moveTo(x, y); k.lineTo(x, y + 34); k.moveTo(x - 13, y + 21); k.lineTo(x, y + 36); k.lineTo(x + 13, y + 21); k.stroke(); };
// a round little man who is delighted about all of it
function chap(k, x, y, s, step) {
  k.beginPath(); k.ellipse(x, y, 30 * s, 40 * s, 0, 0, 7); k.fill(); k.stroke(); k.beginPath(); k.arc(x, y - 62 * s, 25 * s, 0, 7); k.fill(); k.stroke(); k.fillStyle = INK; for (const d of [-8, 8]) { k.beginPath(); k.arc(x + d * s, y - 66 * s, 3.4 * s, 0, 7); k.fill(); } k.beginPath(); k.arc(x, y - 60 * s, 12 * s, 0.25, PI - 0.25); k.stroke(); k.fillStyle = '#e6e0d0';
  k.beginPath(); k.moveTo(x - 12 * s, y + 38 * s); k.lineTo(x - 16 * s, y + 70 * s); k.lineTo(x - 26 * s, y + 70 * s); k.moveTo(x + 12 * s, y + 38 * s); k.lineTo(x + 16 * s, y + 70 * s); k.lineTo(x + 26 * s, y + 70 * s); k.stroke();
  k.beginPath(); k.moveTo(x + 26 * s, y - 18 * s); if (step % 2) k.lineTo(x + 56 * s, y - 50 * s); else k.lineTo(x + 60 * s, y - 14 * s); k.moveTo(x - 26 * s, y - 18 * s); if (step === 4) k.lineTo(x - 50 * s, y - 56 * s); else k.quadraticCurveTo(x - 52 * s, y, x - 26 * s, y + 14 * s); k.stroke();
}
const PAGES = RULES.map((_, piece) => labelSheet([0, 1, 2, 3, 4], 3, 420, 560, (k, step, w, h) => {
  k.fillStyle = '#e6e0d0'; k.fillRect(0, 0, w, h); k.strokeStyle = INK; k.lineWidth = 9; k.lineJoin = k.lineCap = 'round'; k.fillStyle = INK; k.font = '64px "Lilita One"'; k.fillText(step + 1, 48, 52); k.fillStyle = '#e6e0d0';
  DRAW[piece][step](k, 262, 150, 1.45); chap(k, 92, 210, 0.92, step); arrowDown(k, 262, 262);
  // what there is so far, thin, with the new part in thick yellow
  const X = 250, Y = 440, line = (on, pts) => { k.lineWidth = on ? 20 : 8; k.strokeStyle = on ? '#d98a00' : INK; k.beginPath(); pts.forEach(([a, b], i) => i ? k.lineTo(X + a, Y + b) : k.moveTo(X + a, Y + b)); k.stroke(); };
  const parts = SO_FAR[piece];
  for (let i = 0; i <= step; i++) if (i !== step) for (const q of parts[i]) line(false, q); for (const q of parts[step]) line(true, q);
}));

const room = () => cloneVariant('chair room', 1, () => {
  const g = group(at(block(60, 0.3, 40, 0xa97f4e), 0, -0.15, -8), at(block(60, 9, 0.3, 0x8fa79a), 0, 4.4, -5.2), at(block(60, 0.3, 0.4, 0xd9d2c2), 0, 0.15, -5), at(slab(7.4, 0.05, 3.8, 0x8f3f30, MATTE, 0.02), 0.2, 0.025, 0.1), at(slab(6.9, 0.05, 3.3, 0x3f6c8a, MATTE, 0.02), 0.2, 0.034, 0.1)); for (let z = -4; z < 8; z += 0.9) g.add(at(block(60, 0.006, 0.03, 0x7d5a33), 0, 0.003, z));
  for (const [x, c] of [[-6.4, BLUE], [5.6, 0x5d8a5c]]) { for (const s of [-1, 1]) g.add(at(slab(0.09, 3.4, 0.7, 0xf4efe4, MATTE, 0.02), x + s * 1.1, 1.7, -4.4)); for (let r = 0; r < 4; r++) { g.add(at(slab(2.2, 0.08, 0.7, 0xf4efe4, MATTE, 0.02), x, 0.3 + r * 0.98, -4.4)); for (let i = 0; i < 5; i++) g.add(at(slab(0.13, 0.45 + (i * r) % 3 * 0.09, 0.4, [c, YELLOW, 0xc8503c, PINE][(i + r) % 4], MATTE, 0.02), x - 0.8 + i * 0.17, 0.62 + r * 0.98, -4.35)); g.add(at(ball(0.24, [YELLOW, 0x7a9ab0, 0xc27a5a, c][r], MATTE, 14, 10), x + 0.6, 0.58 + r * 0.98, -4.35)); } }
  g.add(at(slab(2.6, 0.8, 0.9, 0x5b7f9c, MATTE, 0.14), 1.4, 0.55, -4.2), at(slab(2.6, 0.75, 0.3, 0x5b7f9c, MATTE, 0.12), 1.4, 1.1, -4.6)); for (const s of [-1, 1]) g.add(at(slab(0.32, 0.65, 1, 0x5b7f9c, MATTE, 0.12), 1.4 + s * 1.3, 0.75, -4.15)); g.add(at(lathe([[0.55, 0], [0.38, 0.32], [0.08, 0.48], [0.36, 0.3], [0.53, 0]], YELLOW, MATTE, 28), 0.2, 4.2, -1.5), rod([0.2, 4.6, -1.5], [0.2, 9, -1.5], 0.016, 0x33302e));
  for (const s of [-1, 1]) g.add(rod([-2.4 + s * 0.8, 0, -0.5], [-2.4 + s * 0.55, 2.4, -0.75], 0.05, PINE, MATTE, 9)); g.add(rod([-2.4, 0, -1.6], [-2.4, 2.4, -0.8], 0.05, PINE, MATTE, 9), at(slab(1.9, 0.08, 0.2, PINE, MATTE, 0.02), -2.4, 0.32, -0.5), at(slab(1.86, 2.36, 0.05, 0x8a5f34, MATTE, 0.02), -2.4, 1.5, -0.62, -0.09)); // an easel for the instructions
  g.add(at(slab(4.1, 0.3, 0.85, 0x9a7343, MATTE, 0.03), 0.75, 0.15, 1.75), at(slab(4.12, 0.31, 0.1, 0xc2a874, MATTE, 0.02), 0.75, 0.15, 1.75)); return g; // the box it came in, with the parts on top
});
const key = () => cloneVariant('chair key', 1, () => group(rod([0, 0, 0], [0, 0.42, 0], 0.028, 0x4a5057, GLOSS, 6), rod([0, 0.42, 0], [0.2, 0.42, 0], 0.028, 0x4a5057, GLOSS, 6), at(ball(0.03, 0x4a5057, GLOSS, 8, 6), 0, 0.42, 0)));
const flat = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }), BAR = new THREE.PlaneGeometry(1, 1), HALO = new THREE.RingGeometry(0.44, 0.5, 44);
// where each step is screwed in, on the finished thing
const HOLE = [
  [[0.27, 0.5, 0.32], [-0.27, 0.5, -0.32], [0.3, 0.58, 0.2], [0.28, 0.66, -0.36], [-0.4, 0.8, 0.2]],
  [[-0.54, 0.6, 0.3], [0.42, 0.62, 0.3], [-0.2, 0.7, 0.2], [0.18, 1, -0.23], [-0.5, 0.74, -0.14]],
  [[-0.47, 0.9, 0.2], [-0.3, 0.17, 0.12], [-0.3, 0.64, 0.12], [-0.3, 1.56, 0.1], [-0.3, 1.1, 0]],
];
// moves each part so it stands on the box: x, y, z, and how big it is there
const STAND = [
  [[0, 0, -0.25], [0, 0, 0.25], [0, -0.38, 0], [0, -0.52, 0.35], [0, -0.52, 0]],
  [[0.54, 0, 0], [-0.42, 0, 0], [0, -0.45, 0, 0.76], [-0.18, -0.68, 0.24, 0.9], [0.5, -0.7, 0.14]],
  [[0, 0, 0, 0.62], [0, 0.06, 0, 0.95], [0, -0.5, 0, 0.9], [0, -1.3, 0, 0.9], [0, -0.1, 0.17, 0.6]],
];
// four books to a row, and the last one leans
const SPOTS = ROWS.flatMap((y, r) => [0, 1, 2, 3].map(i => [-0.33 + i * 0.16 + r % 2 * 0.12, y, 0.02, i === 3 ? 0.16 : 0])), GAP = 0.15, FLIGHT = 0.34;

function create(ctx) {
  const { root, base: home, player } = ctx, me = makeCharacter(player.species), seat = sitter(me), w = seat.pose.w, big = clamp(1.5 / me.height, 0.7, 1.2); me.root.scale.setScalar(big);
  const piece = takePiece(), rule = RULES[piece], holes = HOLE[piece], X = rule.at, page = PAGES[piece];
  const thing = group(), bolts = screw(), tool = key(); thing.scale.setScalar(1.35); thing.position.set(X, 0.06, 0); thing.rotation.y = -0.35; bolts.visible = tool.visible = false; root.add(room(), me.root, thing, bolts); thing.add(tool);
  const sheets = PIECES[piece].parts.map((_, i) => { const m = page(i, 1.72, 2.24); m.visible = i === 0; root.add(at(m, -2.4, 1.5, -0.585, -0.09)); return m; });
  const halo = new THREE.Mesh(HALO, flat(0xffc62e)), back = new THREE.Mesh(BAR, flat(0x17201a)), good = new THREE.Mesh(BAR, flat(0x5fd12e)), fill = new THREE.Mesh(BAR, flat(0xf4efe4)), hand = new THREE.Mesh(BAR, flat(0xffc62e)); [halo, back, good, fill, hand].forEach((m, i) => { m.renderOrder = 9 + i; m.visible = false; root.add(m); }); back.scale.set(0.34, 1.7, 1); good.scale.set(0.26, 1.6 * (OK[1] - OK[0]), 1); fill.scale.set(0.16, 0.01, 1); hand.scale.set(0.42, 0.05, 1);
  const words = document.getElementById('toast').style; words.top = '86%';
  const S = { phase: 'intro', t: 0, left: LIMIT, step: 0, pick: 1, spec: [], score: 0, turn: 0, ticks: 0, begun: false, shelf: [], order: [], made: [], fly: [], low: 0, books: [], piece, cam: 0, wob: 0 };
  const say = (t, s = 1.1) => toast(t, s), phase = p => { S.phase = p; S.t = 0; };
  function offer() { S.order = shuffle([0, 1, 2]); S.pick = 1; S.shelf = S.order.map((k, i) => { const [x, y, z, s = 1] = STAND[piece][S.step], o = group(at(part(piece, S.step, k), x, y, z)), h = group(o); o.scale.setScalar(s); root.add(h); at(h, -0.35 + i * 1.35, 2.2, 1.75); return h; }); sheets.forEach((m, i) => { m.visible = i === S.step; }); sfx.page(); phase('choose'); }
  function fit() { const k = S.order[S.pick]; S.choice = k; S.spec.push(k); const o = part(piece, S.step, k); thing.add(o); S.made.push(o); S.drop = 0.8; S.shelf.forEach(h => root.remove(h)); S.shelf = []; S.turn = 0; S.ticks = 0; S.held = false; sfx.knock?.() ?? sfx.thud(); if (k === 2) say(SILLY[piece][S.step], 1.2); else if (k === 1) say('THAT IS NOT THE ONE IN THE PICTURE', 1.2); phase('tighten'); }
  function tightened() { const u = S.turn, k = u > 1 ? 0.35 : u > OK[1] ? 0.7 : u >= OK[0] ? 1 : 0.35 + u * 0.5; S.score += WORTH[S.choice] * k; tool.visible = false; if (k === 1) { say('NICE AND TIGHT', 0.8); sfx.ding(); sparks(thing.localToWorld(new THREE.Vector3(...holes[S.step])), 6); } else { say(u > 1 ? 'YOU HEARD IT CRACK' : u > OK[1] ? 'A BIT TOO TIGHT' : 'STILL A BIT LOOSE', 0.9); u > 1 ? sfx.planks() : sfx.creak(); S.wob = 0.5; } S.step++; phase('next'); }
  function finish() { while (S.spec.length < 5) S.spec.push(2); S.score /= 5; S.holds = S.score >= HOLDS; keepPiece(piece, S.spec, S.holds); phase('screw'); bolts.visible = true; sfx.screw(); say('THERE IS ONE SCREW LEFT OVER', 1.7); }
  function late() { S.shelf.forEach(h => root.remove(h)); tool.visible = false; for (let i = S.spec.length; i < 5; i++) S.spec.push(2); keepPiece(piece, S.spec, false); phase('late'); sfx.wrong(); say('THE SHOP IS CLOSING', 1.6); }
  const fling = (o, v, w) => { root.attach(o); S.fly.push({ o, v, w }); }, puff = (x, n) => dust(home.clone().add(new THREE.Vector3(x, 0.1, 0.3)), n, 0xe6cfa8, 2.4, 0.2);
  function collapse() { sfx.planks(); G.camShake = 0.45; puff(X, 12); if (piece === CHAIR) S.made.forEach(o => fling(o, new THREE.Vector3(rand(-3.5, 3.5), rand(2, 5), rand(-1, 3)), rand(-6, 6))); else if (piece === SHELF) sfx.creak(); }
  // the desk: what holds it up falls over sideways, and the rest comes straight down with you still on it
  function sink(t) {
    const a = HALF * min(1, t / 0.3), u = min(1, t / 0.36), y = -0.63 * u * u; [[-0.62, a], [0.62, -a]].forEach(([p, q], i) => { S.made[i].rotation.z = q; S.made[i].position.set(p - p * cos(q), -p * sin(q), 0); }); for (let i = 2; i < 5; i++) S.made[i].position.set(0, y, 0);
    if (u === 1 && !S.down) { S.down = true; sfx.slam(); G.camShake = 0.4; puff(X - 0.6, 8); puff(X + 0.6, 8); } return y * 1.35;
  }
  // the bookshelf: it folds up flat to one side and the books come out
  const lean = new THREE.Matrix4();
  function fold(t) {
    const u = min(1, t / 0.75), a = 1.46 * u * u * u; thing.matrixAutoUpdate = false; thing.updateMatrix(); thing.matrix.multiply(lean.set(1, sin(a), 0, 0, 0, cos(a), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)); thing.matrixWorldNeedsUpdate = true;
    if (u > 0.8 && S.books.length) { thing.updateMatrixWorld(true); for (const b of S.books) { const p = b.o.getWorldPosition(new THREE.Vector3()); root.add(b.o); b.o.position.copy(root.worldToLocal(p)); b.o.rotation.set(0, 0, -a); b.o.scale.setScalar(1.35); S.fly.push({ o: b.o, v: new THREE.Vector3(rand(-0.6, 2), rand(1.5, 4), rand(0.3, 1.5)), w: rand(-7, -3), flat: true }); } S.books = []; }
    if (u === 1 && !S.down) { S.down = true; sfx.slam(); sfx.planks(); G.camShake = 0.45; for (const d of [0, 1, 2]) puff(X + d * 0.9, 6); }
  }
  // books fly from you to the shelf, one after another
  function stack(t) {
    while (S.books.length < SPOTS.length && t > S.books.length * GAP) { const o = book(S.books.length), [x, y, z, rz] = SPOTS[S.books.length]; thing.add(o); S.books.push({ o, t: S.books.length * GAP, to: [x, y, z], rz }); sfx.page(); }
    for (const b of S.books) { const u = clamp((t - b.t) / FLIGHT, 0, 1), [x, y, z] = b.to; b.o.position.set(-0.85 + (x + 0.85) * u, 0.95 + (y - 0.95) * u + sin(u * PI) * 0.25, 0.55 + (z - 0.55) * u * u); b.o.rotation.set(0, 0, b.rz + (1 - u) * 5); if (u === 1 && !b.in) { b.in = true; sfx.knock?.() ?? sfx.thud(); S.wob = max(S.wob, S.holds ? 0.12 : 0.2 + S.books.length * 0.05); } }
  }

  const game = {
    done: null, title: rule.title, goal: rule.goal, S, me,
    update(dt, camera, real) {
      S.t += dt; const t = G.time, sp = ctx.pressed(' ') || ctx.pressed('Enter'), hold = ctx.held(' ') || ctx.held('Enter'), dir = (ctx.pressed('ArrowRight') || ctx.pressed('d') ? 1 : 0) - (ctx.pressed('ArrowLeft') || ctx.pressed('a') ? 1 : 0), run = ['choose', 'tighten', 'next'].includes(S.phase);
      if (S.phase === 'intro' && S.t > 0.7) offer(); if (sp || dir) S.begun = true; if (run && S.begun) { S.left -= dt; if (S.left <= 0) { S.left = 0; late(); } }
      if (S.phase === 'choose') { if (dir) { S.pick = clamp(S.pick + dir, 0, 2); sfx.ratchet(0.2); } if (sp && S.t > 0.3) fit(); }
      S.shelf.forEach((h, i) => { const on = i === S.pick; h.position.y = damp(h.position.y, 0.32 + (on ? 0.22 : 0), 9, dt); h.rotation.y = on ? h.rotation.y + dt * 1.6 : damp(h.rotation.y, -0.3, 6, dt); h.scale.setScalar(damp(h.scale.x, on ? 1.2 : 0.95, 10, dt)); });
      if (S.phase === 'tighten') {
        if (S.t > 0.35) { if (hold && (S.held || S.t > 0.35 && (sp || S.fresh))) { S.held = true; S.turn += dt / FILL; if (S.turn * 14 > S.ticks) { S.ticks++; sfx.ratchet(S.turn); } if (S.turn > 1.06) tightened(); } else if (S.held) tightened(); } if (!hold) S.fresh = true; // the press that fitted it does not count
      }
      if (S.phase === 'next' && S.t > 0.55) { S.fresh = false; S.step < 5 ? offer() : finish(); }
      if (S.phase === 'screw' && S.t > 1.9) { phase('hop'); say(rule.dare, 0.9); }
      if (S.phase === 'hop' && S.t > rule.hop) { phase('test'); sfx.creak(); }
      if (S.phase === 'test' && S.t > rule.test) { if (S.holds) { phase('won'); sfx.roar?.(); sfx.jingle(); impactStar(home.clone().add(new THREE.Vector3(X, 1.6, 0.4)), 1, 0xffe27a); say(`IT IS ${S.score > 0.97 ? 'A PERFECT' : 'TECHNICALLY A'} ${rule.name}`, 1.8); } else { phase('lost'); collapse(); say(rule.broke, 1.8); } }
      if (S.phase === 'won' && S.t > 2) game.done = { won: true, points: 600 + Math.round(S.score * 900) + Math.round(S.left) * 30, coins: 8, text: `YOU MADE A ${rule.name}` };
      if (S.phase === 'lost' && S.t > 2.3) game.done = { won: false, points: Math.round(S.score * 200), coins: 0, text: 'YOU MADE A MESS' }; if (S.phase === 'late' && S.t > 2) game.done = { won: false, points: 0, coins: 0, text: 'THE SHOP IS SHUT' };
      // what you are building
      S.drop = damp(S.drop ?? 0, 0, 13, dt); const last = S.made.at(-1); if (last && S.phase !== 'lost') last.position.set(0, S.drop, 0); S.wob = damp(S.wob, 0, 3, dt); const load = S.phase === 'test' ? min(1, S.t) * (S.holds ? 0.4 : 1) * [1, 0.8, 0.35][piece] : 0; thing.rotation.z = sin(t * 26) * (0.05 * S.wob + 0.05 * load); thing.rotation.y = damp(thing.rotation.y, ['hop', 'test', 'won', 'lost'].includes(S.phase) ? 0 : -0.35 + sin(t * 0.7) * 0.12, 4, dt);
      if (piece === SHELF && S.phase === 'test') stack(S.t); let sunk = 0; if (S.phase === 'lost') { if (piece === DESK) sunk = sink(S.t); else if (piece === SHELF) fold(S.t); }
      for (const f of S.fly) { f.v.y -= 13 * dt; f.o.position.addScaledVector(f.v, dt); f.o.rotation.z += f.w * dt; f.o.rotation.x += f.w * 0.5 * dt; if (f.o.position.y < 0.05) { f.o.position.y = 0.05; f.v.y *= -0.35; f.v.x *= 0.7; f.v.z *= 0.7; f.w *= 0.5; if (f.flat) { f.w = 0; f.o.rotation.z = damp(f.o.rotation.z, -HALF, 14, dt); f.o.rotation.x = damp(f.o.rotation.x, 0, 14, dt); } } }
      if (S.phase === 'tighten') { tool.visible = true; const q = holes[S.step]; tool.position.set(q[0], q[1], q[2]); tool.rotation.y = -S.turn * PI * 4; }
      const tight = S.phase === 'tighten'; for (const m of [back, good, fill, hand]) m.visible = tight; if (tight) { const x = rule.bar, y0 = 0.35, h = 1.6, u = min(1.06, S.turn); back.position.set(x, y0 + h / 2, 0.8); good.position.set(x, y0 + h * (OK[0] + OK[1]) / 2, 0.8); fill.scale.y = max(0.01, h * u); fill.position.set(x, y0 + h * u / 2, 0.8); hand.position.set(x, y0 + h * u, 0.8); hand.material.color.set(u > OK[1] ? 0xd2202a : u >= OK[0] ? 0x5fd12e : 0xffc62e); }
      halo.visible = S.phase === 'choose' && !!S.shelf[S.pick]; if (halo.visible) { halo.position.copy(S.shelf[S.pick].position); halo.position.y += 0.32; halo.position.z += 0.4; halo.scale.setScalar(1.4 + sin(t * 6) * 0.05); }
      if (bolts.visible) { const u = S.phase === 'screw' ? min(1, S.t / 0.5) : 1, away = S.phase === 'screw' ? 0 : min(1, S.t * 2 + (S.phase === 'hop' ? 0 : 9)); bolts.position.set(0.5 + away * 1.5, 1.5 * u + 0.3 - away * 1.7, 3.1 - away); bolts.scale.setScalar(1.7 - away * 0.9); bolts.rotation.set(0.35, t * 3, 0.35 + away * 1.2); }
      // you
      seat.pose.clear(); let x = -0.85, y = 0.06, z = 0.15, turn = PI + 0.5, sit = 0, kick = 0; const over = ['hop', 'test', 'won', 'lost'].includes(S.phase), top = 0.06 + (piece === DESK ? 0.7 : 0.565) * 1.35, onZ = clamp(0.5 - (seat.B?.t ?? 0.2) * big, 0.02, 0.32);
      if (piece === SHELF && over) { // throwing books, then either pleased or not
        const u = min(1, S.t / rule.hop); turn = PI + 0.5 + (S.phase === 'hop' ? 0.35 * u : 0.35);
        if (S.phase === 'test') { const b = S.t % GAP / GAP, l = Math.floor(S.t / GAP) % 2; if (S.t < SPOTS.length * GAP) { w[l ? 'aLx' : 'aRx'] = 2.3 - b * 1.2; w[l ? 'aRx' : 'aLx'] = 0.9; w.rx = -0.08; } else w.aLx = w.aRx = 0.5; }
        else if (S.phase === 'won') { turn = PI; w.aLx = w.aRx = 2.7 + sin(t * 9) * 0.2; w.aLz = -0.4; w.aRz = 0.4; y += abs(sin(t * 7)) * 0.16; }
        else if (S.phase === 'lost') { const early = S.t < 0.9; turn = early ? PI + 0.85 : PI; w.aLx = w.aRx = early ? 2.5 : 0.1; w.rx = early ? 0.1 : -0.12; w.sq = early ? 0.05 : -0.05; } else w.aLx = w.aRx = 0.9;
      } else if (piece === DESK && over) { // up on the desk, dancing until it says otherwise
        z = 0.24; x = X; y = top; turn = PI; const b = t * 8, up = abs(sin(b)), l = sin(b) > 0;
        if (S.phase === 'hop') { const u = min(1, S.t / 0.75); x = -0.85 + (X + 0.85) * u; z = 0.15 + 0.09 * u; y = 0.06 + (top - 0.06) * u + sin(u * PI) * 0.9; turn = PI + 0.5 * (1 - u); w.aLx = w.aRx = 2.4 * sin(u * PI); }
        else if (S.phase === 'lost') { y = top + sunk; w.aLx = w.aRx = S.down ? 0.1 : 2.6; w.sq = S.down ? -0.07 : 0.06; w.rx = S.down && S.t > 0.9 ? -0.2 : 0; }
        else { y += up * (S.phase === 'won' ? 0.17 : 0.13); turn = PI + sin(b * 0.5) * 0.45; w.aLx = l ? 2.7 : 0.7; w.aRx = l ? 0.7 : 2.7; w.aLz = -0.35; w.aRz = 0.35; w.rz = sin(b) * 0.09; w.sq = up * 0.07 - 0.04; w[l ? 'lL' : 'lR'] = up * 0.35; if (l !== S.foot) { S.foot = l; sfx.thud(); S.wob = max(S.wob, S.holds ? 0.12 : 0.25 + S.t * 0.35); if (!S.holds) sfx.creak(); } }
      } else if (S.phase === 'hop') { const u = min(1, S.t / 0.75); x = -0.85 + 1.55 * u; z = 0.15 + (onZ - 0.15) * u; y = 0.06 + (seat.y(top) - 0.06) * u + sin(u * PI) * 0.9; turn = PI + 0.5 * (1 - u); sit = max(0, u * 2 - 1); w.aLx = w.aRx = 2.4 * sin(u * PI); }
      else if (S.phase === 'test' || S.phase === 'won') { x = 0.7; z = onZ; y = seat.y(top); turn = PI; sit = 1; kick = S.phase === 'won' ? sin(t * 9) : 0.2; w.aLx = w.aRx = S.phase === 'won' ? 2.7 + sin(t * 9) * 0.2 : 0.55; w.aLz = -0.4; w.aRz = 0.4; w.rx = S.phase === 'test' ? sin(t * 26) * 0.03 * load : 0; }
      else if (S.phase === 'lost') { x = 0.7; z = onZ + 0.1; turn = PI; const d = min(1, S.t * 3.4); y = seat.y(top) + (seat.y(0.12) - seat.y(top)) * d * d; sit = 1; w.aLx = w.aRx = d < 1 ? 2.8 : 0.2; w.rx = d < 1 ? -0.3 : -0.08; }
      else if (S.phase === 'tighten') { w.aRx = 1.5 + sin(S.turn * PI * 4) * 0.25; w.aLx = 1.2; w.rx = -0.2; x = rule.by + 0.02 * sin(S.turn * 40); turn = PI + 0.95; } else if (S.phase === 'late') { w.aLx = w.aRx = 0.1; w.rx = -0.2; w.sq = -0.06; turn = PI; } else { w.aRx = 0.9 + sin(t * 2) * 0.05; w.aLx = 0.4; w.sq = sin(t * 3) * 0.012; }
      me.root.position.set(x, y, z); me.root.rotation.y = damp(me.root.rotation.y || turn, turn, 14, dt); seat.pose.apply(dt); if (sit) seat.sit(sit, kick);
      if (S.phase === 'won') { S.conf = (S.conf ?? 0) - dt; if (S.conf < 0) { S.conf = 0.2; burst(home.clone().add(new THREE.Vector3(rand(-3, 3), 3.4, rand(-1, 1))), { count: 8, color: pick([BLUE, YELLOW, 0xf4efe4]), speed: 2.2, up: 0, size: 0.12, life: 1.8, gravity: -4, drag: 0.9 }); } }
      S.cam = damp(S.cam, over ? 1 : 0, 3, real); S.low = damp(S.low, S.phase === 'lost' && piece !== CHAIR ? 1 : 0, 4, real); S.fov ??= camera.fov; camera.fov = 34; camera.updateProjectionMatrix(); const sh = G.camShake * 0.18; camera.position.set(home.x - 0.25 + S.cam * 0.7 + S.low * rule.slide + rand(-sh, sh), home.y + 2.7 - S.cam * 0.5 + rand(-sh, sh), home.z + 7.8 - S.cam * 1.6 + S.low * 0.9); camera.lookAt(home.x - 0.25 + S.cam * 0.85 + S.low * rule.slide, home.y + 1.5 + S.cam * (rule.aim - 0.1) - S.low * (rule.aim + 0.45), home.z);
      const todo = S.phase === 'choose' || S.phase === 'intro' ? 'Find the part in the picture with <b>← →</b>, then press <b>Space</b>' : S.phase === 'tighten' ? (S.held ? 'Let go in the green' : 'Hold <b>Space</b>, and let go in the green') : S.phase === 'next' ? 'Next part' : S.phase === 'screw' ? 'There is always one left over' : S.phase === 'hop' || S.phase === 'test' ? 'Will it hold?' : S.phase === 'won' ? 'It held' : S.phase === 'late' ? 'You ran out of time' : 'It did not hold';
      ctx.hud(`<div class="todo">${todo}</div>Part ${min(5, S.step + 1)} of 5`); ctx.bar(S.left / LIMIT);
    },
    dispose() { words.top = ''; if (S.fov) { G.camera.fov = S.fov; G.camera.updateProjectionMatrix(); } },
  };
  return game;
}

const TODO = [room, key, screw, ...PAGES.map(p => () => p(0, 1.72, 2.24)), ...Array.from({ length: BOOKS }, (_, i) => () => book(i)), ...PIECES.flatMap((p, n) => p.parts.flatMap((c, i) => c.map((_, k) => () => part(n, i, k))))]; let stock = null;
export default {
  id: 'chair', title: 'BUILD THE FURNITURE', goal: 'Build the furniture from the pictures, then find out if it holds.', color: BLUE, place: 'flatpakk',
  controls: [['← →', 'choose a part'], ['Space', 'fit it, then hold to tighten']],
  sky: { top: 0xe8cfa0, bot: 0xf8ead0, near: 60, far: 220 },
  warm() { stock ??= group(); const t = performance.now(); while (stock.children.length < TODO.length) { if (performance.now() - t > 7) return null; stock.add(TODO[stock.children.length]()); } return stock; }, // a few at a time
  create,
};
