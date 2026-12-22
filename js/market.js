import * as THREE from 'three';
import { G, HALF_W, SPAN, rand, pick, laneOf, toast, clamp } from './game.js';
import { sfx, sfxAt, popup, burst } from './fx.js';
import { addHit } from './combat.js';
import { bake, cloneVariant } from './bake.js';
import { MATTE, GLOSS, LAMP, GLASS, at, size, group, ball, tube, block, slab, pill, cone, hoop, lathe, rod, shell, blob } from './kit.js';
import { labelSheet, fit } from './labels.js';

// The supermarket: belts that carry you off, runaway trolleys, and a scanner that thinks you are shopping.
const HALF = Math.PI / 2, DARK = 0x2b2f35, STEEL = 0xaab0b4, CREAM = 0xf0ead8, RED = 0xc8352c, SKIN = [0xf1c27d, 0xc68642, 0x8d5524, 0xe0ac69];
const PACK = [0xd2452f, 0xe8b532, 0x3f8f6a, 0x3a6fa8, 0xe07a3a, 0x8a5a9a, 0xf0ead8, 0xc86a86, 0x5aa0a8];
let n = 0;

// ---------------- lettering ----------------
const GOODS = [
  ['FOG', 'in chunks', '#5f7f94', '#fff6dc'], ['LOUD\nFLAKES', 'they shout', '#e0a02c', '#7a2418'], ['MOSTLY\nMILK', 'mostly', '#f3f1ea', '#2f6394'], ['HALF\nEGGS', 'pack of 6 (3)', '#8a5a44', '#ffe9b0'],
  ['WET\nBREAD', 'just add bread', '#d8b06a', '#5a2f1a'], ['LOO\nROLL', 'used once', '#f0ead8', '#a0477a'], ['BEANS\n?', 'probably', '#2f8a7a', '#fff6dc'], ['SOUP\nPOWDER', 'just add soup', '#c8352c', '#ffe08a'],
  ['TINNED\nLAUGHTER', 'for tea', '#d86a94', '#fff6dc'], ['SOAP', 'not cheese', '#6aa8b8', '#16323a'], ['CHEESE', 'not soap', '#e3bd4c', '#4a3414'], ['SPARE\nHAM', 'just in case', '#c87a72', '#fff2e0'],
];
const label = labelSheet(GOODS, 4, 256, 256, (k, [name, small, bg, fg], w, h) => { k.fillStyle = bg; k.fillRect(0, 0, w, h); k.fillStyle = fg; k.fillRect(0, h - 58, w, 58); fit(k, name, w / 2, 98, 222, 84); k.fillStyle = bg; fit(k, small, w / 2, h - 28, 230, 34); });
const SIGNS = [
  ['AISLE 1', 'TINS & REGRET'], ['AISLE 4', 'SOFT FRUIT, HARD FRUIT'], ['AISLE 7', 'THINGS IN JARS'], ['AISLE 12B', 'YOU MISSED IT'], ['OFFER', '2 FOR THE PRICE OF 3'], ['WAS 4.99', 'NOW 5.99'], ['FRESH-ISH', 'BAKED ON A DAY'], ['CLOSED', 'NEXT TILL PLEASE'], ['TILL 9', '10 ITEMS OR NONE'], ['BACK IN 5', 'WE DID NOT SAY WHAT'],
];
const sign = labelSheet(SIGNS, 2, 512, 192, (k, [big, small], w, h) => { const deal = big === 'OFFER' || big[0] === 'W'; k.fillStyle = deal ? '#efb92f' : '#b8302a'; k.fillRect(0, 0, w, h); k.strokeStyle = deal ? '#a02a22' : '#fff6dc'; k.lineWidth = 7; k.strokeRect(10, 10, w - 20, h - 20); k.fillStyle = deal ? '#a02a22' : '#fff6dc'; fit(k, big, w / 2, 74, 440, 96); fit(k, small, w / 2, 144, 450, 44); });
const WET = labelSheet([['WHOOPS', 'floor is wet']], 1, 256, 320, (k, [a, b], w, h) => { k.fillStyle = '#efc230'; k.fillRect(0, 0, w, h); k.fillStyle = '#2b2f35'; fit(k, a, w / 2, 236, 220, 60); fit(k, b, w / 2, 286, 220, 32); k.lineWidth = 16; k.lineCap = k.lineJoin = 'round'; k.strokeStyle = '#2b2f35'; k.beginPath(); k.arc(150, 46, 16, 0, 7); k.fill(); k.beginPath(); k.moveTo(138, 78); k.lineTo(112, 128); k.lineTo(160, 142); k.lineTo(196, 176); k.moveTo(112, 128); k.lineTo(66, 168); k.moveTo(136, 86); k.lineTo(186, 100); k.moveTo(134, 88); k.lineTo(88, 76); k.stroke(); });
const barcode = () => cloneVariant('barcode', 1, () => {
  const s = labelSheet([0], 1, 256, 160, (k, _, w, h) => { k.fillStyle = '#fbfaf4'; k.fillRect(0, 0, w, h); k.fillStyle = '#17181b'; for (let x = 20, i = 0; x < 232; i++) { const b = [4, 8, 4, 12, 4, 6][(i * 7) % 6]; k.fillRect(x, 14, b, 98); x += b + [4, 6, 10][(i * 5) % 3]; } fit(k, '2.49  REDUCED', w / 2, 137, 220, 34); });
  return group(s(0, 0.62, 0.39));
});

// ---------------- the shopping, big enough to be in your way ----------------
const FOOD = {
  tin(k, s = 1) { const L = [0, 6, 8][k % 3], c = [0x5f7f94, 0x2f8a7a, 0xd86a94][k % 3], r = 0.4 * s, h = 0.95 * s, g = group(at(tube(r, r, h, c, GLOSS, 24), 0, h / 2, 0)); for (const y of [0.03, 0.97]) g.add(at(tube(r * 1.05, r * 1.05, 0.06 * s, 0xc4c9cc, GLOSS, 24), 0, h * y, 0)); g.add(at(label(L, r * 1.7, r * 1.7, r * 1.012), 0, h * 0.5, r * 1.012)); return g; },
  box(k, s = 1) { const L = [1, 7][k % 2], w = 0.72 * s, h = 1.05 * s, d = 0.34 * s; return group(at(slab(w, h, d, [0xe0a02c, 0xc8352c][k % 2], MATTE, 0.02), 0, h / 2, 0), at(label(L, w * 0.94, h * 0.8), 0, h * 0.53, d / 2 + 0.006)); },
  milk(k, s = 1) { const w = 0.52 * s, h = 0.78 * s; return group(at(slab(w, h, w, CREAM, MATTE, 0.02), 0, h / 2, 0), at(shell([[-w / 2, 0], [w / 2, 0], [0, 0.24 * s]], w, 0x2f6394, MATTE, 0.01, 0.01), 0, h, 0, 0, HALF), at(slab(w, 0.1 * s, 0.05 * s, 0x2f6394, MATTE, 0.01), 0, h + 0.25 * s, 0), at(label(2, w * 0.94, w * 0.94), 0, h * 0.52, w / 2 + 0.006)); },
  loaf(k, s = 1) { const g = group(at(size(pill(0.26 * s, 0.6 * s, 0xc08a48, MATTE, 14), 1, 1, 1.15), 0, 0.3 * s, 0, 0, 0, HALF)); for (let i = 0; i < 4; i++) g.add(at(size(ball(0.12 * s, 0xe0b878), 0.4, 0.35, 1.5), (-0.33 + i * 0.22) * s, 0.54 * s, 0, 0, 0.5)); g.add(at(label(4, 0.42 * s, 0.34 * s), 0, 0.3 * s, 0.305 * s)); return g; },
  eggs(k, s = 1) { const g = group(at(slab(1.1 * s, 0.24 * s, 0.72 * s, 0x9a8a78, MATTE, 0.05), 0, 0.12 * s, 0)); for (let i = 0; i < 3; i++) g.add(at(size(ball(0.16 * s, 0xe0b48c, MATTE, 14, 10), 1, 1.25, 1), (-0.34 + i * 0.34) * s, 0.32 * s, (i % 2 ? 0.16 : -0.16) * s)); g.add(at(label(3, 0.5 * s, 0.2 * s), 0, 0.12 * s, 0.366 * s)); return g; },
  melon(k, s = 1) { const g = group(at(size(ball(0.46 * s, 0x3f7a3c, GLOSS, 24, 16), 1.2, 1, 1), 0, 0.46 * s, 0)); for (let i = 0; i < 7; i++) g.add(at(hoop(0.462 * s, 0.022 * s, 0x86ac58, MATTE, 5, 26), 0, 0.46 * s, 0, i * 0.449)); for (const o of g.children.slice(1)) o.scale.x = 1.2; return g; },
  roll(k, s = 1) { const g = group(); for (const [x, y] of [[-0.24, 0], [0.24, 0], [0, 0.44]]) g.add(at(tube(0.23 * s, 0.23 * s, 0.42 * s, CREAM, MATTE, 20), x * s, (y + 0.21) * s, 0), at(tube(0.09 * s, 0.09 * s, 0.425 * s, 0xb09a78, MATTE, 12), x * s, (y + 0.212) * s, 0)); return g; },
  cheese(k, s = 1) { const g = group(at(shell([[-0.5 * s, 0], [0.5 * s, 0], [0.5 * s, 0.6 * s]], 0.6 * s, 0xe3b440, MATTE, 0.03, 0.03), 0, 0.03, 0)); for (const [x, y, r] of [[0.25, 0.2, 0.1], [0.02, 0.13, 0.06], [0.36, 0.42, 0.055]]) g.add(at(tube(r * s, r * s, 0.62 * s, 0xb88a28, MATTE, 12), x * s, y * s, 0, HALF)); return g; },
  fish(k, s = 1) { const c = 0x7f98a4, g = group(at(slab(1.1 * s, 0.09 * s, 0.6 * s, CREAM, MATTE, 0.03), 0, 0.05 * s, 0), at(size(ball(0.3 * s, c, GLOSS, 18, 12), 1.35, 0.62, 0.72), -0.05 * s, 0.26 * s, 0), at(cone(0.2 * s, 0.26 * s, c, GLOSS, 4), 0.42 * s, 0.26 * s, 0, 0, 0, HALF), at(ball(0.055 * s, 0xf6f2e6, GLOSS), -0.32 * s, 0.33 * s, 0.13 * s), at(ball(0.03 * s, 0x17181b, GLOSS), -0.345 * s, 0.34 * s, 0.175 * s)); return g; },
  pineapple(k, s = 1) { const g = group(at(size(ball(0.32 * s, 0xc8922e, MATTE, 14, 10), 1, 1.3, 1), 0, 0.42 * s, 0)); for (let i = 0; i < 16; i++) { const a = i * 2.4, y = -0.32 + i * 0.042; g.add(at(ball(0.045 * s, 0x8a5a1c, MATTE, 5, 4), Math.cos(a) * 0.31 * Math.cos(y * 2) * s, (0.42 + y) * s, Math.sin(a) * 0.31 * Math.cos(y * 2) * s)); } for (let i = 0; i < 9; i++) { const a = i * 0.7; g.add(at(cone(0.07 * s, 0.42 * s, i % 2 ? 0x4f8a4a : 0x3f7a40, MATTE, 5), Math.cos(a) * 0.09 * s, 0.98 * s, Math.sin(a) * 0.09 * s, Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45)); } return g; },
};
const KINDS = Object.keys(FOOD);
const SPLAT = { tin: 0x5f7f94, box: 0xe0a02c, milk: 0xf6f4ec, loaf: 0xd8a860, eggs: 0xe8b840, melon: 0xd8504a, roll: 0xf6f4ec, cheese: 0xe3b440, fish: 0x9ab4c0, pineapple: 0xe0b040 };

// ---------------- runaway trolleys ----------------
function trolley(k, load = 1) {
  const g = group(), w = 0.36, wire = 0xb4babd, T = [[-0.62, 1.0], [0.62, 0.92], [0.5, 0.5], [-0.5, 0.5]]; // side view of the basket
  const side = z => { for (let i = 0; i < 4; i++) { const a = T[i], b = T[(i + 1) % 4]; g.add(rod([a[0], a[1], z], [b[0], b[1], z], 0.022, wire, GLOSS)); } for (let i = 1; i < 6; i++) { const t = i / 6; g.add(rod([-0.62 + 1.24 * t, 1 - 0.08 * t, z], [-0.5 + t, 0.5, z], 0.011, wire, GLOSS, 4)); } for (const y of [0.64, 0.8]) g.add(rod([-0.55, y, z], [0.56, y, z], 0.011, wire, GLOSS, 4)); };
  side(-w); side(w);
  for (const [x, y] of T) g.add(rod([x, y, -w], [x, y, w], 0.022, wire, GLOSS)); for (let i = 1; i < 4; i++) for (const x of [-0.56, 0.56]) g.add(rod([x * 1.1, 0.96, -w + i * 0.18], [x * 0.9, 0.5, -w + i * 0.18], 0.011, wire, GLOSS, 4));
  g.add(at(slab(1.0, 0.03, w * 2, wire, GLOSS, 0.01), 0, 0.5, 0), rod([-0.62, 1.0, -w], [-0.78, 1.08, -w], 0.022, wire, GLOSS), rod([-0.62, 1.0, w], [-0.78, 1.08, w], 0.022, wire, GLOSS), rod([-0.78, 1.08, -w - 0.04], [-0.78, 1.08, w + 0.04], 0.042, [RED, 0x3f8f6a, 0x3a6fa8][k % 3], GLOSS, 10));
  for (const z of [-w + 0.03, w - 0.03]) g.add(rod([-0.5, 0.5, z], [-0.56, 0.2, z], 0.024, wire, GLOSS), rod([-0.56, 0.2, z], [0.54, 0.2, z], 0.024, wire, GLOSS), rod([0.54, 0.2, z], [0.4, 0.5, z], 0.02, wire, GLOSS)); for (const x of [-0.52, 0.5]) for (const z of [-0.3, 0.3]) g.add(at(tube(0.085, 0.085, 0.06, 0x1c1d20, GLOSS, 14), x, 0.09, z, HALF), at(tube(0.035, 0.035, 0.07, STEEL, GLOSS, 8), x, 0.09, z, HALF));
  if (load) for (let i = 0; i < 6; i++) { const f = FOOD[KINDS[(k * 3 + i * 2) % KINDS.length]](k + i, 0.48); g.add(at(f, -0.36 + (i % 3) * 0.35, 0.53 + (i > 2 ? 0.26 : 0), i % 2 ? 0.14 : -0.14, 0, (i * 1.3) % 0.8 - 0.4, (i % 3 - 1) * 0.2)); }
  return g;
}
// somebody's in there and having the best day of their life
function passenger(k) {
  const c = PACK[k % 9], skin = SKIN[k % 4], g = group(rod([-0.1, 0, 0], [0.02, 0.42, 0], 0.17, c, MATTE, 12), at(ball(0.18, c), 0.02, 0.42, 0), at(ball(0.18, skin, MATTE, 16, 12), 0.09, 0.76, 0), at(size(ball(0.19, [0x2a1c14, 0xd8b050, 0x8a8a88, 0x6a4020][k % 4], MATTE, 14, 10), 1.02, 0.8, 1.04), 0.05, 0.83, 0), at(size(ball(0.05, 0x5a1f1a), 0.5, 1, 1), 0.255, 0.69, 0));
  for (const s of [-1, 1]) g.add(at(ball(0.022, 0x17181b, GLOSS, 7, 5), 0.25, 0.79, s * 0.07), rod([0.02, 0.48, s * 0.18], [-0.05, 0.74, s * 0.36], 0.058, c), rod([-0.05, 0.74, s * 0.36], [0.08, 1.02, s * 0.36], 0.05, skin), at(ball(0.062, skin), 0.08, 1.04, s * 0.36), rod([-0.05, 0.03, s * 0.1], [0.34, 0.22, s * 0.12], 0.08, 0x3a4a66), rod([0.34, 0.22, s * 0.12], [0.62, 0.1, s * 0.13], 0.062, 0x3a4a66), at(slab(0.1, 0.2, 0.1, 0xf0ead8, MATTE, 0.025), 0.68, 0.14, s * 0.13));
  return g;
}
const faced = (dir, ...kids) => { const g = group(...kids); if (dir < 0) g.rotation.y = Math.PI; return group(g); };
const bitsOf = [0xd2452f, 0xe8b532, 0x3f8f6a, 0xf6f4ec, 0x3a6fa8];
const TRAFFIC = {
  full(dir) { return { mesh: faced(dir, trolley(n)), w: 1.45, h: 1.25, d: 0.95, mass: 0.8, score: 130, type: 'trolley', kind: 'trolley', speedFactor: rand(0.95, 1.25), bits: bitsOf, horn: 'clack' }; },
  rider(dir) { const r = at(bake(passenger(n)), -0.12, 0.55, 0); r.name = 'rider'; r.userData.live = true; return { mesh: faced(dir, trolley(n, 0), r), w: 1.5, h: 1.6, d: 0.95, mass: 1, score: 180, type: 'staffed', kind: 'trolley', speedFactor: rand(1.1, 1.35), bits: bitsOf, horn: 'scream' }; },
  // eleven of them, and nobody holding the back one
  stack(dir) { const g = group(); for (let i = 0; i < 6; i++) g.add(at(trolley(1, 0), (i - 2.5) * 0.42, 0, 0)); return { mesh: faced(dir, g), w: 3.5, h: 1.15, d: 0.95, mass: 3, hp: 3, score: 420, type: 'stack', kind: 'stack', speedFactor: 0.85, horn: 'clack' }; },
  pallet(dir) {
    const g = group(at(slab(1.9, 0.1, 0.95, 0xd8772c, GLOSS, 0.03), 0, 0.16, 0), rod([-0.95, 0.2, 0], [-1.25, 1.15, 0], 0.045, 0xd8772c, GLOSS), rod([-1.27, 1.15, -0.2], [-1.27, 1.15, 0.2], 0.04, DARK)); for (const x of [-0.75, 0.75]) for (const z of [-0.35, 0.35]) g.add(at(tube(0.1, 0.1, 0.1, 0x1c1d20, GLOSS, 12), x, 0.1, z, HALF));
    for (let y = 0; y < 3; y++) for (let x = 0; x < 3 - (y > 1 ? 1 : 0); x++) g.add(at(slab(0.56, 0.42, 0.82, [0xb8905c, 0xc8a26c, 0xa87c48][(x + y) % 3], MATTE, 0.02), -0.58 + x * 0.58 + (y > 1 ? 0.29 : 0), 0.43 + y * 0.43, 0, 0, (x - y) * 0.05), at(label((x * 3 + y + n) % 12, 0.3, 0.3), -0.58 + x * 0.58 + (y > 1 ? 0.29 : 0), 0.43 + y * 0.43, 0.43 * dir, 0, dir > 0 ? 0 : Math.PI));
    return { mesh: faced(dir, g), w: 2.5, h: 1.7, d: 1, mass: 2.6, hp: 2, score: 320, type: 'pallet', kind: 'pallet', speedFactor: 0.8, bits: [0xb8905c, 0xc8a26c, 0xe8b532], horn: 'bigHorn' };
  },
  // the floor cleaner, off on its own
  scrubber(dir) {
    const g = group(at(slab(1.3, 0.62, 0.86, 0x3f8f8a, GLOSS, 0.09), 0, 0.5, 0), at(slab(0.62, 0.3, 0.7, CREAM, GLOSS, 0.06), -0.24, 0.92, 0), at(tube(0.44, 0.48, 0.12, 0xe8b532, MATTE, 24), 0.62, 0.1, 0), at(slab(0.12, 0.09, 1.05, DARK, MATTE, 0.02), -0.72, 0.07, 0), rod([0.32, 0.8, 0], [0.12, 1.2, 0], 0.035, DARK), at(hoop(0.17, 0.028, DARK, MATTE, 6, 18), 0.1, 1.22, 0, 0, 1.1), at(ball(0.09, 0xe08a2a, LAMP, 10, 8), -0.4, 1.14, 0)); for (const z of [-0.36, 0.36]) g.add(at(tube(0.17, 0.17, 0.12, 0x1c1d20, GLOSS, 14), -0.35, 0.17, z, HALF));
    return { mesh: faced(dir, g), w: 1.9, h: 1.25, d: 1.05, mass: 2.2, hp: 2, score: 280, type: 'scrubber', kind: 'scrubber', speedFactor: 0.75, bits: [0xbfe4ec, 0xf6fbfc], horn: 'honk', out: 0,
      tick(m, dt, l, near) { if (near && (m.out -= dt) < 0) { m.out = 0.12; burst(new THREE.Vector3(m.x + l.dir * 0.8, 0.1, l.z + rand(-0.4, 0.4)), { count: 1, color: 0xe4f4f8, speed: 0.5, up: 1.1, gravity: -1.5, size: 0.09, life: 1.1, drag: 1.5 }); } } };
  },
};
const MIX = [['full', 8], ['rider', 4], ['stack', 2], ['pallet', 2], ['scrubber', 2]], MANY = { full: 8, rider: 6, stack: 1, pallet: 3, scrubber: 1 };
export function marketTraffic(dir, shared) {
  let t = rand(0, 18); const k = MIX.find(([, w]) => (t -= w) <= 0)?.[0] ?? 'full';
  return shared('market ' + k + dir, MANY[k], () => { const m = TRAFFIC[k](dir); n++; return { hp: 1, ...m }; });
}

// ---------------- shelves and tills ----------------
function shelf(k) {
  const w = 2.5, h = 1.72, d = 0.62, back = [0xd8d2c0, 0xc8ccc4, 0xd8c8b0][k % 3], g = group(at(slab(w, h, 0.1, back, MATTE, 0.02), 0, h / 2, -d / 2), at(slab(w, 0.16, d, back, MATTE, 0.02), 0, 0.08, 0));
  for (const s of [-1, 1]) g.add(at(slab(0.07, h, d, back, MATTE, 0.02), s * w / 2, h / 2, 0));
  for (let y = 0; y < 3; y++) {
    const Y = 0.16 + y * 0.52, one = (k * 5 + y * 3) % 5; if (y) g.add(at(slab(w, 0.05, d, back, MATTE, 0.015), 0, Y - 0.02, 0)); g.add(at(block(w - 0.06, 0.09, 0.02, [0xefb92f, RED][k % 2]), 0, Y - 0.02, d / 2 + 0.01));
    for (let x = -w / 2 + 0.24; x < w / 2 - 0.12;) { // a run of the same thing, then a gap where somebody took one
      const c = PACK[Math.floor(x * 1.7 + 9 + k * 2 + y * 4) % 9], hh = 0.3 + ((k + y) % 3) * 0.04; if (Math.sin(x * 9 + k * 4 + y * 7) > 0.88) { x += 0.24; continue; }
      if (one < 2) g.add(at(tube(0.095, 0.095, hh * 0.85, c, GLOSS, 10), x, Y + hh * 0.42, 0.1), at(tube(0.097, 0.097, hh * 0.35, CREAM, MATTE, 10), x, Y + hh * 0.42, 0.1)), x += 0.215;
      else if (one < 4) g.add(at(slab(0.21, hh + 0.06, 0.16, c, MATTE, 0.012), x, Y + hh / 2 + 0.03, 0.14), at(block(0.13, 0.1, 0.012, CREAM), x, Y + hh * 0.6, 0.228)), x += 0.235;
      else g.add(at(lathe([[0, 0], [0.085, 0], [0.085, 0.2], [0.035, 0.29], [0.035, 0.36], [0, 0.36]], c, GLOSS, 10), x, Y, 0.12), at(tube(0.04, 0.04, 0.04, CREAM, MATTE, 8), x, Y + 0.37, 0.12)), x += 0.2;
    }
  }
  if (k % 2 === 0) g.add(at(slab(1.36, 0.5, 0.05, CREAM, MATTE, 0.015), 0, h + 0.24, -0.1), at(sign([0, 4, 2][k / 2], 1.3, 0.46), 0, h + 0.24, -0.07));
  return { g, hx: 1.27, hy: h / 2, bits: bitsOf };
}
function till(k) {
  const g = group(at(slab(0.72, 0.78, 1.7, [0xb8302a, 0x3f7a78][k % 2], MATTE, 0.04), 0, 0.42, 0), at(slab(0.8, 0.07, 1.78, CREAM, GLOSS, 0.025), 0, 0.84, 0), at(slab(0.5, 0.02, 1.1, DARK, MATTE, 0.006), 0, 0.885, 0.25));
  g.add(at(slab(0.34, 0.26, 0.3, 0x4c545b, GLOSS, 0.04), 0.1, 1.02, -0.55), at(slab(0.3, 0.2, 0.05, 0xa8c8b0, GLOSS, 0.015), 0.1, 1.18, -0.42, -0.4)); for (let i = 0; i < 4; i++) g.add(at(FOOD[KINDS[(k * 2 + i * 3) % 10]](i, 0.3), i % 2 ? 0.1 : -0.1, 0.895, 0.7 - i * 0.28));
  g.add(at(tube(0.035, 0.035, 2.2, STEEL, GLOSS, 8), -0.3, 1.1, -0.78), at(slab(1.0, 0.42, 0.07, k % 3 === 2 ? 0x8a8f92 : CREAM, MATTE, 0.02), -0.05, 2.3, -0.78), at(sign(7 + k, 0.94, 0.36), -0.05, 2.3, -0.74));
  const c = [0x3f8f6a, 0x3a6fa8][k % 2], skin = SKIN[(k * 3) % 4], who = group(rod([0, 0.4, 0], [0, 0.98, 0], 0.19, c, MATTE, 12), at(ball(0.19, c), 0, 1.0, 0), at(ball(0.175, skin, MATTE, 16, 12), 0, 1.34, 0), at(size(ball(0.185, [0x6a4020, 0x2a1c14, 0x8a8a88][k % 3], MATTE, 14, 10), 1.05, 0.85, 1.02), 0, 1.4, -0.04), at(slab(0.2, 0.09, 0.02, 0xefb92f, MATTE, 0.008), 0.05, 1.02, 0.19), rod([-0.2, 1.02, 0], [-0.32, 0.86, 0.16], 0.055, c), rod([-0.32, 0.86, 0.16], [-0.6, 0.93, 0.2], 0.048, skin), rod([0.2, 1.02, 0], [0.27, 1.2, 0.12], 0.055, c), rod([0.27, 1.2, 0.12], [0.13, 1.22, 0.16], 0.048, skin)); // bored, chin on hand
  for (const s of [-1, 1]) who.add(at(ball(0.02, 0x17181b, GLOSS, 7, 5), s * 0.06, 1.36, 0.165)); g.add(at(who, 0.78, 0, -0.35, 0, -0.35));
  return { g, hx: 0.75, hy: 0.62, bits: bitsOf };
}
export const MARKET_PROPS = {
  ...Object.fromEntries([0, 1, 2, 3, 4, 5].map(k => ['shelf' + k, () => shelf(k)])),
  ...Object.fromEntries([0, 1, 2].map(k => ['till' + k, () => till(k)])),
  ...Object.fromEntries(KINDS.map(f => ['big ' + f, () => { const g = FOOD[f](n++, f === 'box' ? 1.15 : 1.25), b = new THREE.Box3().setFromObject(g); return { g, hx: (b.max.x - b.min.x) / 2, hy: Math.min(0.78, (b.max.y - b.min.y) / 2), bits: SPLAT[f] }; }])),
  tinpile() { const g = group(); for (let y = 0; y < 4; y++) for (let x = 0; x < 4 - y; x++) for (const z of y < 2 ? [-0.2, 0.2] : [0]) { const c = [RED, 0x2f8a7a][(x + y) % 2]; g.add(at(tube(0.17, 0.17, 0.36, c, GLOSS, 14), (x - (3 - y) / 2) * 0.36, 0.18 + y * 0.37, z), at(tube(0.173, 0.173, 0.13, CREAM, MATTE, 14), (x - (3 - y) / 2) * 0.36, 0.18 + y * 0.37, z), at(tube(0.16, 0.16, 0.365, 0xc4c9cc, GLOSS, 14), (x - (3 - y) / 2) * 0.36, 0.182 + y * 0.37, z)); } return { g, hx: 0.75, hy: 0.74, bits: [RED, 0x2f8a7a, 0xc4c9cc] }; },
  fruitstand() { const g = group(at(shell([[-0.35, 0], [0.35, 0], [0.35, 0.55], [-0.35, 0.95]], 1.7, 0x4f7f54, MATTE, 0.03, 0.04), 0, 0, 0, 0, -HALF)); const F = [0xd8762a, 0xc23a30, 0x86ac3c]; for (let i = 0; i < 45; i++) { const x = i % 9, z = Math.floor(i / 9); g.add(at(ball(0.098, F[Math.floor(x / 3)], GLOSS, 9, 7), -0.68 + x * 0.17, 0.96 - z * 0.075 + (x % 2) * 0.02, -0.25 + z * 0.14)); } return { g, hx: 0.88, hy: 0.5, bits: F }; },
  freezer() { const g = group(at(slab(2.0, 0.78, 0.95, 0xe6e9e6, GLOSS, 0.05), 0, 0.42, 0), at(slab(2.04, 0.12, 0.99, 0x3a6fa8, GLOSS, 0.03), 0, 0.5, 0), at(slab(1.86, 0.03, 0.8, 0x9ec4d2, GLOSS, 0.01), 0, 0.83, 0)); for (let i = 0; i < 8; i++) g.add(at(slab(0.2, 0.08, 0.28, PACK[i], MATTE, 0.02), -0.77 + i * 0.22, 0.86, (i % 2 ? 0.16 : -0.16), 0, i)); return { g, hx: 1.02, hy: 0.46, bits: [0xe4f4f8, 0x3a6fa8, 0xd2452f] }; },
  offer() { const g = group(rod([-0.42, 0, 0.2], [-0.42, 1.2, 0], 0.03, DARK), rod([0.42, 0, 0.2], [0.42, 1.2, 0], 0.03, DARK), rod([-0.42, 0, -0.22], [-0.42, 1.2, 0], 0.03, DARK), rod([0.42, 0, -0.22], [0.42, 1.2, 0], 0.03, DARK), at(slab(1.3, 0.54, 0.05, CREAM, MATTE, 0.02), 0, 1.0, 0.07, -0.16), at(sign(4 + (n++ % 2), 1.24, 0.47), 0, 1.0, 0.105, -0.16)); return { g, hx: 0.62, hy: 0.62 }; },
  wetsign() { const g = group(at(slab(0.52, 0.76, 0.035, 0xefc230, GLOSS, 0.015), 0, 0.37, 0.12, -0.24), at(WET(0, 0.46, 0.6), 0, 0.38, 0.143, -0.24), at(slab(0.52, 0.76, 0.035, 0xefc230, GLOSS, 0.015), 0, 0.37, -0.12, 0.24)); return { g, hx: 0.28, hy: 0.4 }; },
  mopbucket() { const g = group(at(shell([[-0.26, 0.1], [0.26, 0.1], [0.34, 0.5], [-0.34, 0.5]], 0.46, 0xe8b532, GLOSS, 0.03, 0.04)), at(slab(0.56, 0.02, 0.38, 0x8ab4bc, GLOSS, 0.006), 0, 0.46, 0), rod([0.05, 0.3, 0], [-0.32, 1.5, 0], 0.028, 0xb8905c)); for (let i = 0; i < 7; i++) g.add(rod([0.05, 0.42, 0], [0.1 + Math.cos(i) * 0.13, 0.24, Math.sin(i) * 0.12], 0.035, CREAM)); for (const x of [-0.2, 0.2]) for (const z of [-0.16, 0.16]) g.add(at(ball(0.055, DARK, GLOSS, 8, 6), x, 0.055, z)); return { g, hx: 0.34, hy: 0.55, bits: [0xbfe4ec, 0xf6fbfc] }; },
};

// ---------------- lanes ----------------
const HANG = i => cloneVariant('aisle sign ' + i, 1, () => group(at(slab(2.5, 0.96, 0.08, CREAM, MATTE, 0.03), 0, 0, 0), at(sign(i, 2.4, 0.88), 0, 0, 0.045), rod([-1, 0.4, 0], [-1, 5, 0], 0.014, DARK), rod([1, 0.4, 0], [1, 5, 0], 0.014, DARK)));
const RAIL_GEO = new THREE.BoxGeometry(600, 0.13, 0.13), RAIL = new THREE.MeshStandardMaterial({ color: 0xb9bfc2, metalness: 0.5, roughness: 0.4 }), EDGE_GEO = new THREE.BoxGeometry(600, 0.03, 0.09), EDGE = new THREE.MeshStandardMaterial({ color: 0xe8b532, roughness: 0.75 });
const edges = (lane, geo, mat, y, z) => { for (const s of [-1, 1]) { const m = at(new THREE.Mesh(geo, mat), 0, y, s * z); m.receiveShadow = true; lane.group.add(m); } };
const PUDDLE_MAT = new THREE.MeshPhysicalMaterial({ color: 0xa8d2dc, roughness: 0.06, transparent: true, opacity: 0.62, clearcoat: 1, depthWrite: false });
const puddle = () => cloneVariant('puddle', 3, () => { const s = new THREE.Shape(), a = rand(0, 6); for (let i = 0; i <= 40; i++) { const t = i / 40 * Math.PI * 2, r = 0.88 + Math.sin(t * 3 + a) * 0.09 + Math.sin(t * 5 + a * 2) * 0.05; s[i ? 'lineTo' : 'moveTo'](Math.cos(t) * r * 1.3, Math.sin(t) * r * 0.95); } const m = new THREE.Mesh(new THREE.ShapeGeometry(s).rotateX(-HALF), PUDDLE_MAT); m.userData.live = true; return group(at(m, 0, 0.022, 0)); });
const STEP = 2.4; // the pattern on a belt repeats this often, so it can slide along for ever
const slats = dir => cloneVariant('belt' + dir, 1, () => { const g = group(); for (let x = -86; x < 86; x += 0.6) g.add(at(block(0.05, 0.02, 1.74, 0x23262b), x, 0.012, 0)); for (let x = -86.4; x < 86; x += STEP) for (const s of [-1, 1]) g.add(at(block(0.62, 0.022, 0.13, 0xd8a83a), x, 0.016, s * 0.2, 0, s * dir * 0.7)); return g; });

function belt(lane) {
  edges(lane, RAIL_GEO, RAIL, 0.03, 0.94);
  const top = slats(lane.dir), dir = lane.dir; lane.group.add(top); lane.belt = true;
  for (let x = -SPAN + rand(0, 4); x < SPAN - 2; x += rand(4, 8.5)) lane.addProp('big ' + pick(KINDS), x, true);
  let off = 0;
  lane.tick = dt => {
    const d = lane.speed * dt, cx = G.player?.pos.x ?? 0; off = (off + d) % STEP; top.position.x = off;
    for (const pr of lane.props) { pr.x += d; if (pr.x - cx > SPAN) pr.x -= SPAN * 2; else if (pr.x - cx < -SPAN) pr.x += SPAN * 2; pr.mesh.position.x = pr.obstacle.x = pr.x; }
  };
}

// The scanner: posts every few metres with a red line that runs from one to the next. Three beeps, then it goes.
const BAY = 12, REST = 1.15, SWEEP = 1.7, LINE_MAT = new THREE.MeshBasicMaterial({ color: 0xff2a1c }), CURTAIN = new THREE.MeshBasicMaterial({ color: 0xff3a24, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false });
const LIT = { go: new THREE.MeshBasicMaterial({ color: 0x4f9a5c }), warn: new THREE.MeshBasicMaterial({ color: 0xf0a020 }), dim: new THREE.MeshBasicMaterial({ color: 0x5a3a18 }), stop: new THREE.MeshBasicMaterial({ color: 0xe02a1c }) };
const posts = () => cloneVariant('scan posts', 1, () => { const g = group(); for (let x = -96; x <= 96; x += BAY) for (const z of [-0.86, 0.86]) g.add(at(tube(0.13, 0.17, 0.16, 0x4c545b, GLOSS), x, 0.08, z), at(tube(0.055, 0.055, 1.0, STEEL, GLOSS, 10), x, 0.6, z), at(slab(0.2, 0.34, 0.2, 0xe6e4da, GLOSS, 0.04), x, 1.16, z)); return g; });
const lamps = () => cloneVariant('scan lamps', 1, () => { const g = group(); for (let x = -96; x <= 96; x += BAY) for (const z of [-0.86, 0.86]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 9), LIT.go); g.add(at(b, x, 1.4, z)); } return g; });
const beams = () => cloneVariant('scan beams', 1, () => { const g = group(); for (let x = -96; x < 96; x += BAY) { g.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.03, 1.8), LINE_MAT), x, 0.03, 0), at(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 1.72), LINE_MAT), x, 0.36, 0), at(new THREE.Mesh(new THREE.PlaneGeometry(1.72, 0.36).rotateY(HALF), CURTAIN), x, 0.19, 0)); } return g; });
function scanner(lane) {
  edges(lane, RAIL_GEO, RAIL, 0, 0.94);
  const base = rand(0, BAY), post = at(posts(), base), lamp = at(lamps(), base), beam = beams(), bulb = lamp.children[0]; lane.group.add(post, lamp, beam);
  for (const m of beam.children) m.castShadow = false;
  for (let x = base - 96; x <= 96; x += BAY) if (Math.abs(x) < HALF_W + 3) lane.obstacles.push({ x, r: 0.12, h: 1.4 });
  let t = rand(0, 2 * (REST + SWEEP)), beeps = 0; const half = REST + SWEEP;
  lane.tick = (dt, near) => {
    t = (t + dt) % (half * 2); const back = t >= half, u = back ? t - half : t, run = clamp((u - REST) / SWEEP, 0, 1), on = u > REST, off = 0.35 + (BAY - 0.7) * (back ? 1 - run : run);
    beam.visible = on; beam.position.x = base + off; lane.sweep = on ? { at: base + off, dir: back ? -1 : 1 } : null;
    const p = G.player, spot = { x: p?.pos.x ?? 0, z: lane.z }, close = near && p && Math.abs(p.pos.z - lane.z) < 13;
    if (on) { if (beeps !== 9) { beeps = 9; if (close) sfxAt(spot).scan(); } bulb.material = LIT.stop; }
    else { const k = Math.floor((u - REST + 1.05) / 0.35); if (k < 0) { beeps = -1; bulb.material = LIT.go; } else { bulb.material = (u - REST + 1.05) % 0.35 < 0.2 ? LIT.warn : LIT.dim; if (k !== beeps) { beeps = k; if (close) sfxAt(spot).beep(k); } } }
    if (!on || !p || p.dead || p.rewinding || Math.abs(p.pos.z - lane.z) > 0.95 || p.pos.y > 0.3) return;
    const gap = ((p.pos.x - base - off) % BAY + BAY) % BAY;
    if (Math.min(gap, BAY - gap) < 0.3) scanned(p, back ? -1 : 1);
  };
}

export function furnishMarket(lane, i, first, local, len) {
  if (lane.type === 'belt') return belt(lane);
  if (lane.type === 'scan') return scanner(lane);
  if (lane.type !== 'ground') return edges(lane, EDGE_GEO, EDGE, 0.012, 0.95);
  if (first) return;
  const start = i <= 3 ? 7 : 0, put = (type, x) => { if (Math.abs(x) > start) lane.addProp(type, x, true); };
  if (local === len - 1) { // the way out is through the tills
    for (let x = -HALF_W - 10 + rand(0, 4), k = 0; x < HALF_W + 10; x += 5.4, k++) put('till' + k % 3, x);
    lane.tills = true; return;
  }
  let x = -HALF_W - 14 + rand(0, 4);
  while (x < HALF_W + 14) {
    const t = Math.random();
    if (t < 0.5) for (let c = pick(i % 2 ? [1] : [1, 2, 2]); c--;) { x += 1.3; put('shelf' + Math.floor(rand(0, 6)), x); x += 1.3; }
    else if (t < 0.68 && i > 3) { x += 1.4; const w = puddle(); at(w, x, 0, 0); w.rotation.y = rand(0, 6); lane.group.add(w); (lane.spills ??= []).push({ x, r: 0.95 }); put(Math.random() < 0.6 ? 'wetsign' : 'mopbucket', x + pick([-1.75, 1.75])); x += 1.9; }
    else { const type = pick(['tinpile', 'tinpile', 'fruitstand', 'freezer', 'offer']); x += 0.9; put(type, x); x += 0.9; }
    x += rand(4, 7.5);
  }
  if (i % 3 === 0) for (let lx = -HALF_W + rand(0, 14); lx < HALF_W; lx += rand(15, 24)) { const s = HANG(Math.floor(rand(0, 4))); s.userData.aside = true; at(s, lx, 3.9, 0); lane.group.add(s); lane.tall.push({ obj: s, x: lx, hw: 1.5 }); }
}
const FAR = [0, 1].map(k => () => { const g = group(); for (let a = 0; a < 4; a++) for (let b = 0; b < 2; b++) { const s = shelf(((a + k * 2) % 3) * 2 + 1).g; g.add(at(s, a * 2.55 - 3.8, b * 1.75, 0)); } return g; });
export function dressMarket(i, s, put) { put(cloneVariant('market far ' + (i + 900) % 2, 1, FAR[(i + 900) % 2]), s * rand(64, 76)); if (i % 2) put(cloneVariant('market far 0', 1, FAR[0]), s * rand(80, 100)); }
export const marketLitter = (bit, o, x, z, k) => { // receipts, a lost list, bits of veg
  if (k % 4 === 0) o.push(bit(new THREE.PlaneGeometry(0.12, 0.46), 0xfbfaf4, x, 0.012, z, { r: [-HALF, 0, rand(0, 6)] }));
  else if (k % 4 === 1) o.push(bit(new THREE.IcosahedronGeometry(0.05, 1), pick([0x86ac3c, 0xc23a30, 0xd8762a]), x, 0.04, z));
  else if (k % 4 === 2) o.push(bit(new THREE.PlaneGeometry(0.2, 0.2), pick([0xefb92f, 0xe8a0a0]), x, 0.011, z, { r: [-HALF, 0, rand(0, 3)] }));
  else o.push(bit(new THREE.CylinderGeometry(0.07, 0.07, 0.012, 9), 0xc4c9cc, x, 0.01, z));
};

// ---------------- being shopping ----------------
const PRICE = { dogsitter: 'DOG NOT INCLUDED 5.00', rustbucket: 'SCRAP, PER KG 0.30', frog: 'FROG, LOOSE 2.49', kitten: 'KITTEN, 1 PC 3.10', chicken: 'CHICKEN, WHOLE 4.20', shark: 'SHARK FILLET 8.99', banana: 'BANANA, BRUISED 0.12', robot: 'BATTERIES INCL. 6.00', pigeons: 'PIGEON x3 1.50', cone: 'CONE, TRAFFIC 0.99' };
let tag = null, tagOn = null, sold = 0, slip = 0, call = 9, tann = null, was = null;
const ray = new THREE.Raycaster();
function stick(p) { // on the back, wherever the back is on this body
  tag ??= barcode(); tag.removeFromParent(); const root = p.rig.root, model = p.rig.model, h = p.rig.height ?? 1.6; root.updateMatrixWorld(true);
  const dir = new THREE.Vector3(0, 0, -1).transformDirection(root.matrixWorld), from = root.localToWorld(new THREE.Vector3(0, h * 0.46, 3)); ray.set(from, dir); ray.far = 6 * root.scale.x;
  const hit = ray.intersectObject(model, true).find(o => o.object.visible && !o.object.userData.fuzz), pt = hit ? hit.point.addScaledVector(dir, -0.045 * root.scale.x) : root.localToWorld(new THREE.Vector3(0, h * 0.46, 0.4));
  model.attach(tag); tag.position.copy(model.worldToLocal(pt)); tag.rotation.set(0, 0, 0.13); tag.scale.setScalar(1); tagOn = p.rig;
}
function scanned(p, dir) {
  if (p.invincible || p.riding || p.flying) return;
  sfx.scan(); if (sold > 0) { unstick(); return p.die('scan'); }
  sold = 9; stick(p); sfx.till(); popup(p.pos.clone().setY(p.pos.y + 1.8), PRICE[p.species] ?? 'ITEM, ODD 1.99', 'big'); toast('SCANNED. TWICE AND YOU’RE SOLD', 2);
  p.vel.set(dir * 9, 0, p.vel.z * 0.3); p.carry = 0.35; p.vy = 5; p.onGround = false; p.iframes = Math.max(p.iframes, 1.1); G.camShake = Math.max(G.camShake, 0.3);
  burst(p.pos.clone().setY(0.8), { count: 10, color: 0xff5a40, glowy: true, speed: 3, up: 2, size: 0.06, life: 0.4 });
}
function unstick() { sold = 0; tag?.removeFromParent(); tagOn = null; }
export function resetMarket() { unstick(); slip = 0; call = rand(5, 8); tann?.classList.remove('on'); was = null; }

const TANNOY = [l => `Clean up on lane ${l}. It’s you.`, () => 'Would the owner of the frog please collect the frog.', () => 'Unexpected item in the running area.', l => `Lane ${l + 2} is now closed. So is lane ${l + 3}. Good luck.`, () => 'Today’s offer: nothing. While stocks last.', () => 'Staff announcement: help.', () => 'The trolleys are free. We cannot catch them.', () => 'Please do not run. You will only look guilty.', () => 'A child has been found in aisle 12B. It is running the place.', () => 'This store closes in four minutes. It opened in five.', () => 'Whoever is on the conveyor belt: you weigh too much.'];
let deck = [];
function announce(l) {
  if (!tann) { tann = document.createElement('div'); tann.id = 'tannoy'; tann.innerHTML = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M6 15v10h7l13 9V6L13 15z" fill="#fff6dc"/><path d="M30 13q5 7 0 14M34 9q8 11 0 22" fill="none" stroke="#fff6dc" stroke-width="3" stroke-linecap="round"/></svg><p></p>'; document.body.append(tann); }
  if (!deck.length) deck = [...TANNOY].sort(() => Math.random() - 0.5);
  tann.lastChild.textContent = deck.pop()(l); tann.classList.add('on'); sfx.tannoy(); tann.left = 4.6;
}

export function updateMarket(dt) {
  const p = G.player, i = laneOf(p.pos.z), theme = G.world.theme(i), l = G.world.lane(i);
  if (tann?.left > 0 && ((tann.left -= dt) <= 0 || p.dead || G.lifeOn || !theme.tannoy)) { tann.left = 0; tann.classList.remove('on'); }
  if (sold > 0) { sold -= dt; if (p.dead || p.rewinding) unstick(); else if (sold <= 0 || !theme.tannoy) { unstick(); popup(p.pos.clone().setY(p.pos.y + 1.6), 'VOID'); } else if (tagOn !== p.rig) stick(p); }
  if (!theme.tannoy || p.dead || p.rewinding) { slip = 0; return; }
  if (was !== i) { if (l?.tills && was !== null && was < i) { sfx.till(); addHit(60, p.pos.clone(), pick(['NO RECEIPT', 'JUST BROWSING', 'BAG FOR LIFE'])); } was = i; }
  if ((call -= dt) < 0) { if (G.lifeOn || document.getElementById('toast').classList.contains('on')) call = 0.6; else { announce(i - G.world.seg(i).start + 1); call = rand(11, 17); } }
  const down = p.onGround && !p.riding && !p.dive && !p.flying;
  if (l?.belt && down) p.pos.x = clamp(p.pos.x + l.speed * dt * G.worldScale, -HALF_W, HALF_W); // off you go
  slip -= dt;
  if (slip > 0) p.rig.root.rotation.y = p.yaw + Math.PI * 2 * (1 - slip / 0.75) ** 0.7; // once round, arms out
  else if (down && slip < -0.7 && !p.has('ghost') && l?.spills?.some(s => Math.abs(s.x - p.pos.x) < s.r * 1.2 && Math.abs(l.z - p.pos.z) < s.r)) {
    const v = Math.hypot(p.vel.x, p.vel.z); if (v < 1.5) return;
    slip = 0.75; p.carry = 0.65; const k = Math.min(9.5, v * 1.35) / v; p.vel.x = p.vel.x * k + rand(-2.5, 2.5); p.vel.z *= k;
    sfx.squeak(); sfx.splash(); popup(p.pos.clone().setY(1.5), pick(['WHOOPS', 'WET FLOOR', 'SQUEAK'])); burst(p.pos.clone().setY(0.1), { count: 12, color: [0xbfe4ec, 0xf6fbfc], speed: 2.4, up: 2, size: 0.07, life: 0.5 });
  }
}
