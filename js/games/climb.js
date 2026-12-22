import * as THREE from 'three';
import { G, rand, pick, clamp, toast } from '../game.js';
import { burst, sparks, dust, smoke, fireball, flash, impactStar, popup, sfx } from '../fx.js';
import { bake, cloneVariant } from '../bake.js';
import { MATTE, GLOSS, PAINT, LAMP, GLASS, at, size, group, ball, tube, block, slab, hoop, rod, shell, blob, cone, pill, adSign } from '../kit.js';
import { groundMat } from '../textures.js';
import { tree, cow } from '../scenery.js';
import { coinMesh } from '../world.js';
import { seatDriver } from './lap.js';

// A small car, big hills, side on. x runs right, y up, and the car lives in the plane z = 0.
// The physics is flat: one body with two sprung wheels against a height for every x, in fixed small steps.
const L = 300, LIMIT = 45, DX = 0.25, X0 = -34, X1 = L + 60, PIT = -10, WATER = -6.6;
const GRAV = 14.5, STEP = 1 / 240, R = 0.48, REST = 0.5, AXLE = 1.12, INERTIA = 1.05, SEAT = 0.42, TALL = 2.25;
const V = (x, y, z) => new THREE.Vector3(x, y, z), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- the hills ----------
// shape of the two set pieces, from their left edge
const PIECES = {
  jump: { len: 72, gap: [41, 49.5], y: u => u < 41 ? 4.2 * (smooth(0, 14, u) - smooth(17, 30, u)) + (u > 33 ? 2.4 * ((u - 33) / 8) ** 2 : 0) : u < 49.5 ? PIT : 1.6 * (1 - smooth(52, 71, u)) },
  bridge: { len: 38, gap: [5, 33], y: u => u < 5 ? 0.7 * smooth(0, 5, u) : u < 33 ? PIT : 0.7 * (1 - smooth(33, 38, u)) },
};
const PLANK = 0.7, PAD = [29, 41.5]; // PAD: the boost strip before the jump
// and some without a drop in them
const BUMPS = {
  steps: { len: 50, y: u => [6, 13, 20, 27].reduce((h, s) => h + 0.85 * smooth(s, s + 2.4, u), 0) - 3.4 * smooth(32, 50, u) },
  whoops: { len: 42, y: u => 0.5 * (1 - Math.cos(u / 5.25 * 6.283)) * smooth(0, 5, u) * (1 - smooth(37, 42, u)) },
  bowl: { len: 52, y: u => -4.6 * (smooth(0, 20, u) - smooth(29, 52, u)) },
  ledge: { len: 50, y: u => 3.9 * smooth(0, 19, u) - 2.3 * smooth(25, 26.6, u) - 1.6 * smooth(30, 50, u) },
  table: { len: 46, y: u => 2.7 * (smooth(0, 13, u) - smooth(24, 46, u)) + 0.5 * smooth(9, 14, u) * (1 - smooth(14, 17, u)) },
};
const NONE = { x: -905, a: -900, b: -880, gap: [5, 25] }; // stands in for a set piece this course hasn't got
// how the ordinary hills between them roll: height, length, and how lumpy
const STYLES = [[1, 1, 1], [1.4, 1.5, 0.6], [0.9, 0.86, 1.6]];
const shuffled = a => a.map(v => [Math.random(), v]).sort((p, q) => p[0] - q[0]).map(p => p[1]);
let before = '';
function makeCourse() {
  let kinds; do { // never the same line-up twice running
    const extra = shuffled(Object.keys(BUMPS)); kinds = shuffled(pick([['jump', 'bridge', extra[0]], ['jump', extra[0], extra[1]], ['bridge', extra[0], extra[1], extra[2]]]));
  } while (kinds.join() === before); before = kinds.join();
  const all = kinds.map(kind => ({ kind, ...(PIECES[kind] ?? BUMPS[kind]) })), room = L - 24 - 36 - all.reduce((n, p) => n + p.len, 0), share = all.map(() => rand(0.6, 1.4)), sum = share.reduce((a, b) => a + b, rand(0.3, 1));
  let at = 36; all.forEach((p, i) => { at += i || kinds.length < 4 ? room * share[i] / sum : 0; p.x = at; at += p.len; if (p.gap) { p.a = p.x + p.gap[0]; p.b = p.x + p.gap[1]; } });
  const pieces = all.filter(p => p.gap), [tall, long, lumpy] = pick(STYLES);
  const H = []; let f1 = rand(0, 6), f2 = rand(0, 6), wide = 1;
  for (let x = X0; x <= X1; x += DX) {
    const k = clamp(x / (L - 25), 0, 1); if (Math.random() < 0.02) wide = rand(0.97, 1.25);
    f1 += DX * 6.283 / (29 - 6.5 * k) / wide / long; f2 += DX * 6.283 / 7.8;
    let calm = smooth(7, 26, x) * (1 - smooth(L - 22, L - 8, x)), y = 0;
    for (const p of all) { calm *= 1 - smooth(p.x - 9, p.x, x) * (1 - smooth(p.x + p.len, p.x + p.len + 9, x)); if (x > p.x && x < p.x + p.len) y = p.y(x - p.x); }
    H.push(y + calm * ((0.95 + 1.45 * k) * tall * Math.sin(f1) + (0.13 + 0.12 * k) * lumpy * Math.sin(f2)));
  }
  const ground = x => { const f = clamp((x - X0) / DX, 0, H.length - 1.001), i = Math.floor(f); return H[i] + (H[i + 1] - H[i]) * (f - i); };
  return { H, kinds, pieces, ground, jump: pieces.find(p => p.kind === 'jump') ?? NONE, bridge: pieces.find(p => p.kind === 'bridge') ?? NONE };
}
// four places to drive through; in each the land changes as you go
const PLACES = [
  { name: 'THE HILLS', land: [[0, 0x5a9a34], [0.3, 0x6f9c30], [0.48, 0xc88a28], [0.66, 0xb8602a], [0.82, 0xb4bfcc], [1.3, 0xbccad8]], dirt: 0x7d4e2c, deep: 0x543322, sky: { top: 0x4a9fe0, bot: 0xcfe9f2 }, plant: k => k > 0.62 ? snowTree() : tree('country') },
  { name: 'THE DESERT', land: [[0, 0xdcae62], [0.35, 0xd08a42], [0.7, 0xb4562e], [1.3, 0xc8763c]], dirt: 0x9a5830, deep: 0x6b3320, sky: { top: 0x4a96d6, bot: 0xf8dfb4 }, plant: () => Math.random() < 0.7 ? cactus() : tree('volcano') },
  { name: 'THE SNOW', land: [[0, 0xc6d2df], [0.4, 0xaec2d8], [0.8, 0xd2dce8], [1.3, 0xbfcfe0]], dirt: 0x75808f, deep: 0x4a5464, sky: { top: 0x6f97c6, bot: 0xe6eef5 }, plant: () => snowTree() },
  { name: 'BEDTIME', land: [[0, 0x6d8a3e], [0.35, 0x8a7a4a], [0.7, 0x7a5570], [1.3, 0x5c4a80]], dirt: 0x5f3f3a, deep: 0x3a2836, sky: { top: 0x4b3d86, bot: 0xf6b088 }, plant: () => tree('country') },
].map(p => ({ ...p, land: p.land.map(([k, c]) => [k, new THREE.Color(c)]) }));
let place = pick(PLACES);
const land = (x, out) => { const k = clamp(x / L, 0, 1.29), LAND = place.land; for (let i = 1; i < LAND.length; i++) if (k <= LAND[i][0]) return out.copy(LAND[i - 1][1]).lerp(LAND[i][1], (k - LAND[i - 1][0]) / (LAND[i][0] - LAND[i - 1][0])); return out; };
const cactus = () => { const t = cloneVariant('climb cactus', 3, () => { const g = group(at(pill(0.3, 1.9, 0x5c9a4a, MATTE, 12), 0, 1.2, 0)); for (const s of Math.random() < 0.7 ? [-1, 1] : [1]) { const y = rand(0.9, 1.6); g.add(at(pill(0.17, 0.4, 0x5c9a4a, MATTE, 10), s * 0.45, y, 0, 0, 0, Math.PI / 2), at(pill(0.17, 0.6, 0x68a854, MATTE, 10), s * 0.74, y + 0.4, 0)); } if (Math.random() < 0.6) g.add(at(ball(0.16, 0xe85a8a, MATTE, 10, 8), 0, 2.5, 0)); return g; }); t.scale.setScalar(rand(0.9, 1.5)); t.rotation.y = rand(-0.5, 0.5); return t; };

// a long strip of land: rows of [z, y offset, colour(x)], each quad row with one normal direction
function strip(xs, height, rows) {
  const pos = [], nor = [], col = [], idx = [], c = new THREE.Color(), n = xs.length;
  for (const [za, ya, zb, yb, front, paint] of rows) {
    const o = pos.length / 3;
    xs.forEach((x, i) => {
      const h = height(x), s = clamp((height(xs[Math.min(n - 1, i + 1)]) - height(xs[Math.max(0, i - 1)])) / (xs[Math.min(n - 1, i + 1)] - xs[Math.max(0, i - 1)]), -3, 3), l = Math.hypot(s, 1); paint(x, c); if (!front && Math.abs(s) > 2.9) c.set(0x7a4c2e);
      for (const [z, y] of [[za, ya], [zb, yb]]) { pos.push(x, typeof y === 'function' ? y(x, h) : h + y, z); if (front) nor.push(0, 0.2, 0.98); else nor.push(-s / l, 1 / l, 0); col.push(c.r, c.g, c.b); }
      if (i) idx.push(o + i * 2 - 2, o + i * 2 - 1, o + i * 2, o + i * 2, o + i * 2 - 1, o + i * 2 + 1);
    });
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return new THREE.Mesh(g, LANDM);
}
const LANDM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
function hills(c) {
  const xs = c.H.map((_, i) => X0 + i * DX), dirt = new THREE.Color(place.dirt), deep = new THREE.Color(place.deep), shade = (k, a = 1) => (x, o) => land(x, o).multiplyScalar(k * (Math.floor(x / 2.5) % 2 ? a : 1));
  const lip = x => 0.34 + 0.16 * Math.sin(x * 2.3) + 0.12 * Math.sin(x * 5.1);
  const m = strip(xs, c.ground, [
    [-9, (x, h) => h + 0.5 + 0.5 * Math.sin(x * 0.31), -1.35, 0, false, shade(0.86, 0.94)], [-1.35, 0, 1.35, 0, false, (x, o) => o.copy(dirt).multiplyScalar(1.12)], [1.35, 0, 2.4, 0, false, shade(0.95, 0.95)],
    [2.4, 0, 2.42, (x, h) => h - lip(x), true, shade(0.8)], [2.38, (x, h) => h - lip(x) + 0.05, 2.38, -2.4, true, (x, o) => o.copy(dirt)], [2.38, -2.4, 2.38, () => -26, true, (x, o) => o.copy(deep)],
  ]);
  m.receiveShadow = m.castShadow = true; m.frustumCulled = false; return m;
}
const snowTree = () => { const t = cloneVariant('climb pine', 3, () => { const g = group(at(tube(0.12, 0.18, 0.8, 0x6a4c36), 0, 0.4, 0)), k = rand(0.85, 1.2); for (let i = 0; i < 4; i++) g.add(at(cone(1.05 - i * 0.22, 1.1, i % 2 ? 0x3f6b52 : 0x4a7a5c, MATTE, 10), 0, (1 + i * 0.62) * k, 0), at(cone(0.72 - i * 0.16, 0.62, 0xf6f9fc, MATTE, 10), 0, (1.27 + i * 0.62) * k, 0)); return g; }); t.scale.setScalar(rand(0.85, 1.25)); return t; };
// hazy ridges behind, the same every time
let back = null; const backs = new Map();
function backdrop() {
  if (backs.has(place)) return back = backs.get(place);
  const root = group(), haze = new THREE.Color(place.sky.bot), xs = []; for (let x = -130; x <= L + 190; x += 2) xs.push(x);
  [[-15, 1.5, 3.2, 31, 0.1, 0.8], [-34, 6, 5, 47, 0.32, 0.76], [-68, 13, 9, 83, 0.6, 0.74]].forEach(([z, y, a, w, fog, k], n) => {
    const h = x => y + a * Math.sin(x / w * 6.28 + n * 2) + a * 0.3 * Math.sin(x / w * 15 + n), tone = d => (x, o) => land(x, o).multiplyScalar(k * d).lerp(haze, fog);
    root.add(strip(xs, h, [[z - 10, 0.8, z, 0, false, tone(1.1)], [z, 0, z + 3.5, () => -30, true, tone(0.86)]]));
    if (n > 1) return;
    const still = group(); for (let x = -40; x < L + 60; x += rand(3, 9) * (n + 1)) { const t = Math.random() < 0.8 ? place.plant(x / L) : blob(rand(0.7, 1.3), place.land[0][1].getHex()); t.scale.multiplyScalar(1.1 + n * 0.5); still.add(at(t, x, h(x) - 0.1, z - rand(0.5, 6))); }
    if (!n) for (let i = 0; i < 6; i++) { const x = 22 + i * 52, g = group(at(adSign(i * 3 + 1, 7, 3.5), 0, 5, 0.12), at(slab(7.4, 3.9, 0.16, 0x3a3d45), 0, 5, 0), at(block(0.25, 6, 0.2, 0x55595f), -2, 1, -0.1), at(block(0.25, 6, 0.2, 0x55595f), 2, 1, -0.1)); still.add(at(g, x, h(x) - 0.4, z + 0.5)); }
    bake(still); for (const o of still.children) o.castShadow = false; root.add(still);
  });
  root.traverse(o => { o.frustumCulled = false; });
  backs.set(place, root); return back = root;
}

// ---------- signs, painted once ----------
const NOTES = ['50 M', '100 M', '150 M', '200 M', '250 M', 'WEAK BRIDGE', 'GAS! GAS! GAS!', 'HEADS UP'];
let notes = null;
function sign(i) {
  if (!notes) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle';
    NOTES.forEach((t, n) => { const X = n % 4 * 256, Y = (n >> 2) * 256; x.fillStyle = n > 4 ? '#ffc62e' : '#f4efe2'; x.fillRect(X, Y, 256, 256); x.fillStyle = '#23262f'; const w = t.split(' '), lines = n < 5 ? [t] : n === 5 ? ['BRIDGE', '(WEAK)'] : w; let s = 92; do x.font = `${s -= 3}px "Lilita One", sans-serif`; while (Math.max(...lines.map(l => x.measureText(l).width)) > 226); lines.forEach((l, q) => x.fillText(l, X + 128, Y + 130 + (q - (lines.length - 1) / 2) * s)); });
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; notes = new THREE.MeshStandardMaterial({ map, roughness: 0.7 });
  }
  return cloneVariant('climb sign ' + i, 1, () => {
    const p = new THREE.PlaneGeometry(1.7, 1.7), uv = p.attributes.uv; for (let k = 0; k < 4; k++) uv.setXY(k, (i % 4 + uv.getX(k)) / 4, 1 - ((i >> 2) + 1 - uv.getY(k)) / 2);
    return group(at(new THREE.Mesh(p, notes), 0, 2.3, 0.08), at(slab(1.9, 1.9, 0.12, 0x6b4a30), 0, 2.3, 0), at(block(0.18, 2.4, 0.14, 0x6b4a30), 0, 0.6, -0.04));
  });
}

// ---------- the car ----------
const RED = 0xe2502c, CREAM = 0xf4ead2, INK = 0x23252c;
function body() {
  const g = group(shell([[-1.7, -0.3], [1.62, -0.3], [1.8, 0], [1.62, 0.3], [0.7, 0.46], [-1.55, 0.5], [-1.78, 0.1]], 1.42, RED, PAINT, 0.1, 0.16), at(slab(3.3, 0.14, 1.5, CREAM, GLOSS), 0, -0.12, 0));
  for (const s of [-1, 1]) {
    for (const x of [-AXLE, AXLE]) g.add(at(hoop(0.56, 0.12, RED, PAINT, 8, 16, Math.PI), x, -0.32, s * 0.72));
    g.add(at(ball(0.17, CREAM, GLOSS, 14, 10), 1.66, 0.2, s * 0.46), at(tube(0.13, 0.13, 0.06, 0xfff2d0, LAMP, 14), 1.82, 0.2, s * 0.46, 0, 0, Math.PI / 2), at(block(0.06, 0.12, 0.2, 0xc01018, LAMP), -1.78, 0.18, s * 0.5));
  }
  g.add(at(slab(0.16, 0.2, 1.6, 0xc9ccd0, PAINT), 1.86, -0.22, 0), at(slab(0.16, 0.2, 1.6, 0xc9ccd0, PAINT), -1.86, -0.18, 0));
  g.add(at(tube(0.52, 0.52, 0.04, 0x15161a, MATTE, 18), -0.3, 0.49, 0), at(slab(0.22, 0.75, 1.0, 0x6b3f2a, MATTE, 0.08), -0.85, 0.72, 0, 0, 0, 0.12));
  g.add(at(block(0.05, 0.5, 1.2, 0, GLASS), 0.56, 0.68, 0, 0, 0, 0.35), rod([0.62, 0.45, 0.6], [0.45, 0.94, 0.6], 0.035, CREAM), rod([0.62, 0.45, -0.6], [0.45, 0.94, -0.6], 0.035, CREAM));
  // a delivery on the back and a duck on the bonnet
  g.add(at(slab(0.6, 0.12, 0.8, 0xd9b98a), -1.36, 0.6, 0), at(slab(0.58, 0.12, 0.78, 0xe4c79a), -1.34, 0.73, 0.02, 0, 0.2, 0), at(slab(0.6, 0.12, 0.8, 0xd9b98a), -1.38, 0.86, 0, 0, -0.12, 0), at(block(0.1, 0.4, 0.82, 0xc23030), -1.36, 0.73, 0));
  g.add(at(size(ball(0.18, 0xffd23a, GLOSS), 1.15, 0.8, 1), 1.2, 0.5, 0), at(ball(0.12, 0xffd23a, GLOSS), 1.3, 0.68, 0), at(size(ball(0.06, 0xff7a1a, GLOSS), 1.4, 0.5, 1), 1.43, 0.67, 0), at(rod([-1.7, -0.2, 0.4], [-2.05, 0.05, 0.4], 0.07, 0x9a9da2)));
  return g;
}
function axle() {
  const g = group(at(tube(0.06, 0.06, 1.5, INK), 0, 0, 0, Math.PI / 2));
  for (const s of [-1, 1]) {
    g.add(at(tube(0.42, 0.42, 0.4, 0x1d1d20, MATTE, 20), 0, 0, s * 0.78, Math.PI / 2), at(tube(0.25, 0.25, 0.42, CREAM, GLOSS, 14), 0, 0, s * 0.78, Math.PI / 2), at(tube(0.1, 0.1, 0.46, RED, GLOSS, 10), 0, 0, s * 0.78, Math.PI / 2));
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; g.add(at(block(0.15, 0.11, 0.42, 0x1d1d20), Math.cos(a) * 0.43, Math.sin(a) * 0.43, s * 0.78, 0, 0, a + Math.PI / 2)); }
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; g.add(at(block(0.05, 0.05, 0.02, INK), Math.cos(a) * 0.18, Math.sin(a) * 0.18, s * 0.995)); }
  }
  return g;
}
const COIL = new THREE.TubeGeometry(new (class extends THREE.Curve { getPoint(t, o = V()) { const a = t * 6.283 * 4; return o.set(Math.cos(a) * 0.13, -t, Math.sin(a) * 0.13); } })(), 64, 0.032, 6);
const COILM = new THREE.MeshStandardMaterial({ color: 0xffc62e, roughness: 0.45 });
const plank = () => group(at(slab(PLANK * 0.88, 0.14, 2.9, 0x9a6a3e, MATTE, 0.03), 0, -0.08, 0), at(block(0.1, 0.95, 0.1, 0x6b4a30), 0, 0.35, -1.4));
const crate = () => group(at(slab(0.95, 0.95, 0.95, 0xd9b98a, MATTE, 0.04)), at(block(0.97, 0.14, 0.97, 0xc23030)), at(block(0.14, 0.97, 0.97, 0xc23030)));
function fossil() { const g = group(at(size(ball(0.42, 0xe8dcc0), 1, 0.75, 0.3), 1.2, 0, 0), at(ball(0.1, INK), 1.32, 0.06, 0.1), rod([1, 0, 0], [-1.2, 0, 0], 0.06, 0xe8dcc0)); for (let i = 0; i < 6; i++) { const l = 0.5 - Math.abs(i - 2) * 0.09; g.add(rod([0.6 - i * 0.28, -l, 0], [0.7 - i * 0.28, l, 0], 0.045, 0xe8dcc0)); } g.add(at(cone(0.35, 0.4, 0xe8dcc0, MATTE, 4), -1.3, 0, 0, 0, 0, -Math.PI / 2)); return g; }

function finishArch() {
  const g = group(); for (const z of [-2.3, 2.1]) g.add(at(tube(0.16, 0.16, 6, 0xd2202a, GLOSS), 0, 3, z)); for (let r = 0; r < 2; r++) for (let i = 0; i < 8; i++) g.add(at(block(0.3, 0.6, 0.62, (i + r) % 2 ? 0x15161b : 0xf6f1e2), 0, 5.2 + r * 0.6, -2.3 + i * 0.63));
  // a flag you can read from the side
  g.add(at(tube(0.1, 0.1, 4, 0xf6f1e2), 0, 8, 2.1)); for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) g.add(at(block(0.5, 0.45, 0.06, (i + r) % 2 ? 0x15161b : 0xf6f1e2), 0.3 + i * 0.5, 8.2 + r * 0.45, 2.1)); return g;
}

// ---------- the ride ----------
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = V(), _s = V(1, 1, 1);
let fresh = true;
function create(ctx) {
  if (!fresh) place = pick(PLACES.filter(p => p !== place)); fresh = false; Object.assign(SKY, place.sky); document.getElementById('miniTitle').textContent = place.name; // somewhere else each time
  const { root, base, player, held, hud, bar } = ctx, course = makeCourse(), home = player.pos.clone(), { ground, bridge, jump } = course, own = [];
  G.scene.fog.color.set(SKY.bot); root.add(backdrop());
  const world = (x, y, z = 0) => V(base.x + x, base.y + y, base.z + z), add = (o, x, y, z = 0) => { o.position.set(x, y, z); root.add(o); return o; };
  const earth = hills(course); root.add(earth); own.push(earth.geometry);

  // water at the bottom of both drops
  for (const p of course.pieces) { const m = add(new THREE.Mesh(POOL, groundMat('water')), (p.a + p.b) / 2, WATER, -3.4); m.scale.set(p.b - p.a, 1, 11.4); }
  // bridge planks, one instanced mesh; they let go behind you
  const n = Math.round((bridge.b - bridge.a) / PLANK), planks = new THREE.InstancedMesh(cloneVariant('climb plank', 1, plank).children[0].geometry, MATTE, n); planks.castShadow = planks.receiveShadow = true; planks.frustumCulled = false; root.add(planks);
  const gone = new Float32Array(n), fall = new Float32Array(n); let load = 0; // how much the car is pushing the deck down
  const deck = x => { const u = clamp((x - bridge.a) / (bridge.b - bridge.a), 0, 1), arch = 4 * u * (1 - u); return 0.7 - 1.5 * arch - load * arch * 0.75 * Math.exp(-(((x - car.x) / 5) ** 2)) + Math.sin(t * 7 + x * 0.9) * 0.05 * arch * (1 + load); };
  const solid = x => { if (x <= bridge.a || x >= bridge.b) return ground(x); return gone[clamp(Math.floor((x - bridge.a) / PLANK), 0, n - 1)] ? PIT : deck(x); };
  // handrail posts have a rope along them
  const ropePts = []; for (let i = 0; i <= 14; i++) { const u = i / 14; ropePts.push(V(bridge.a + u * (bridge.b - bridge.a), 1.45 - 1.5 * 4 * u * (1 - u), -1.4)); }
  const rope = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ropePts), 28, 0.05, 5), ROPE); root.add(rope); own.push(rope.geometry);

  // things along the way
  const free = (x, m = 3) => course.pieces.every(p => x < p.a - m || x > p.b + m);
  for (let i = 0; i < 5; i++) { const x = (i + 1) * 50; if (free(x)) add(sign(i), x, ground(x) - 0.1, -2.2); }
  add(sign(5), bridge.x - 5, ground(bridge.x - 5) - 0.1, -2.2); add(sign(6), jump.x + 21, ground(jump.x + 21) - 0.1, -2.2); add(sign(7), 24, ground(24) - 0.1, -2.2);
  for (let x = -20; x < L + 40; x += rand(5, 11)) if (free(x, 2)) { const o = Math.random() < 0.72 ? place.plant(x / L) : cloneVariant('climb cow ' + (x > 0), 2, () => { const k = cow(); const w = group(k); return w; }); o.rotation.y = rand(0, 6); add(o, x, ground(x) + 0.2, rand(-7.5, -4)); }
  for (let x = -16; x < L + 30; x += rand(3, 7)) if (free(x, 3)) { const o = Math.random() < 0.12 ? cloneVariant('climb fossil', 1, fossil) : cloneVariant('climb rock', 4, () => group(blob(1, 0xa08468, { detail: 1, flat: 0.7 }))); o.scale.setScalar(o.children.length && Math.random() < 0.5 ? rand(0.3, 0.8) : 0.6); o.rotation.z = rand(-0.5, 0.5); add(o, x, ground(x) - rand(1.3, 6), 2.38); }
  for (let i = 0; i < 8; i++) { const x = jump.x + PAD[0] + 0.7 + i * 1.45, a = add(new THREE.Mesh(CHEVRON, CHEVM), x, ground(x) + 0.05); a.rotation.z = Math.atan((ground(x + 0.6) - ground(x - 0.6)) / 1.2); }
  add(cloneVariant('climb finish', 1, finishArch), L, ground(L) - 0.1, 0);
  const coins = []; const coin = (x, y) => { const o = coinMesh(); o.scale.setScalar(1.7); add(o, x, y); coins.push({ o, x, y }); };
  for (let i = 0; i < 4; i++) coin(jump.a + 2 + i * 2.6, 5 + Math.sin((i + 0.6) / 4 * 3.1) * 1.4);
  for (const x of [30, 52, 150, 168, 246, 268]) if (free(x, 8)) for (let i = 0; i < 2; i++) coin(x + i * 1.7, ground(x + i * 1.7) + 1.5 + (x % 4 ? 0 : 1));
  const boxes = []; for (const x0 of [40, 160, 262]) if (free(x0, 6)) for (const [dx, k] of [[0, 0], [1, 0], [0.5, 1], [0.5, 2]]) { const y = ground(x0 + 0.5) + 0.5 + k * 0.97, o = add(cloneVariant('climb crate', 1, crate), x0 + dx, y); boxes.push({ o, x: x0 + dx, y, vx: 0, vy: 0, w: 0, live: false }); }

  // the car and whoever is driving it
  const car = { x: 0, y: ground(0) + 0.98, a: 0, vx: 0, vy: 0, w: 0 }, o = group(), hull = group(), nod = group(); root.add(o); o.add(hull); hull.add(cloneVariant('climb car', 1, body), nod);
  const { seat, rig, hold, gap, wheel, top: sat } = seatDriver(player.species, TALL); let grip = 1; seat.rotation.y = -Math.PI / 2; nod.position.set(-0.3, SEAT, 0); nod.add(seat);
  const top = SEAT + sat, HEAD = [-0.3, top - 0.3];
  const wheels = [-1, 1].map(s => { const m = cloneVariant('climb axle', 1, axle), c = [-1, 1].map(z => { const k = new THREE.Mesh(COIL, COILM); k.position.set(s * AXLE, 0.02, z * 0.45); o.add(k); return k; }); o.add(m); return { s, m, c, pen: 0, on: false, spin: 0, rate: 0, y: 0, loose: null }; });
  const BUMPERS = [[1.8, -0.1], [-1.8, -0.1], [1.65, 0.3], [-1.7, 0.75]];

  let boosted = 0, t = 0, acc = 0, phase = 'go', end = 0, turned = 0, air = 0, flips = 0, got = 0, far = 0, bob = 0, bobV = 0, squash = 0, squashV = 0, puff = 0, noise = 0, zoom = 0, upside = 0, fell = false, fly = null, shot = false;
  const cam = V(0, 0, 0), cos = () => Math.cos(car.a), sin = () => Math.sin(car.a);
  const game = { done: null, update, dispose, debug: { rig, gap, car, course, ground, solid, wheels, get air() { return air; }, get phase() { return phase; }, get t() { return t; }, get far() { return far; }, get flips() { return flips; }, get got() { return got; } } };

  // one fixed step of the physics
  function step(gas, brake) {
    const c = cos(), s = sin(); let fx = 0, fy = air > 0.12 ? -11.5 : -GRAV, /* floaty on purpose: time to turn over */ tq = 0, touching = 0, hit = 0; const pit = fell, crawl = 0.5 + 0.5 * Math.min(1, Math.abs(car.vx) / 6); // slow cars rear up less, so you can pull away on a hill
    for (const w of wheels) {
      if (w.loose) continue;
      const ax = car.x + w.s * AXLE * c - -0.05 * s, ay = car.y + w.s * AXLE * s + -0.05 * c, wx = ax + REST * s, wy = ay - REST * c; w.on = false; w.pen = 0;
      if (pit) continue;
      const h = solid(wx), ha = solid(wx - 0.12), hb = solid(wx + 0.12); if (h - wy > 1.1) { continue; }
      let sl = Math.abs(hb - ha) > 1.2 ? 0 : (hb - ha) / 0.24; sl = clamp(sl, -1.4, 1.4); const l = Math.hypot(1, sl), nx = -sl / l, ny = 1 / l, pen = (h - wy) * ny + R; if (pen <= 0) continue;
      // spring and damper along the ground's normal, hard stop near the end of the travel
      const px = wx - nx * R, py = wy - ny * R, rx = px - car.x, ry = (py - car.y) * 0.9 * crawl, vx = car.vx - car.w * ry, vy = car.vy + car.w * rx, vn = vx * nx + vy * ny, tx = ny, ty = -nx, vt = vx * tx + vy * ty;
      let N = 52 * pen - 4.2 * vn; if (pen > 0.4) N += 700 * (pen - 0.4) - 14 * Math.min(0, vn); N = Math.max(0, N); w.on = true; w.pen = Math.min(pen, 0.46); touching++; hit = Math.max(hit, -vn);
      const share = w.s < 0 ? 0.62 : 0.38, max = N * 1.25; let F = -vt * 0.12;
      if (gas) F += share * 17 * Math.max(0, 1 - vt / 18); if (brake) F += vt > 0.6 ? -share * 19 : -share * 14 * Math.max(0, 1 + vt / 9); if (!gas && !brake) F -= vt * 0.25; F = clamp(F, -max, max); w.rate = -vt / R;
      const X = nx * N + tx * F, Y = ny * N + ty * F; fx += X; fy += Y; tq += rx * Y - ry * X;
    }
    if (touching && jump && phase === 'go' && car.x > jump.x + PAD[0] && car.x < jump.x + PAD[1] && car.vx > 1) { boosted = 0.6; if (car.vx < 14.5) { fx += 60 * c; fy += 60 * s; } if (car.x > jump.a - 1.2) car.w += (0.4 - car.w) * 40 * STEP; } // and the lip doesn't trip the nose over
    // the car's own corners
    let scrape = false; if (!pit) for (const [bx, by] of BUMPERS) {
      const px = car.x + bx * c - by * s, py = car.y + bx * s + by * c, h = solid(px), pen = h - py; if (pen <= 0 || pen > 1.1) continue; scrape = true;
      const rx = px - car.x, ry = py - car.y, vx = car.vx - car.w * ry, vy = car.vy + car.w * rx, N = Math.max(0, 260 * pen - 13 * vy), F = clamp(-vx * 3, -N * 0.35, N * 0.35); fx += F; fy += N; tq += rx * N - ry * F;
    }
    // the same two keys are your balance: right tips you forwards, left tips you back
    const free = touching === 0 ? 1 : touching === 1 ? 0.7 * crawl : 0; tq += ((brake ? 1 : 0) - (gas ? 0.42 : 0)) * free * (touching ? 9.2 : 13.5); // forwards is gentler: you hold it most of the time
    if (!touching && !brake) tq -= Math.sin(car.a - Math.atan(clamp((solid(car.x + 5) - solid(car.x + 3)) / 2, -0.6, 0.6))) * 7 + car.w * 1.6; // and the car half finds its feet by itself
    car.vx += fx * STEP; car.vy += fy * STEP; car.w += tq / INERTIA * STEP; car.w *= Math.exp(-(touching ? 1.5 : 1.0) * STEP); car.w = clamp(car.w, -8, 8);
    car.x += car.vx * STEP; car.y += car.vy * STEP; car.a += car.w * STEP;
    if (car.x < -14) { car.x = -14; car.vx = Math.max(0, car.vx); }
    // fallen into one of the drops: bounce off its walls all the way down
    const p = course.pieces.find(p => car.x > p.a - 0.5 && car.x < p.b + 0.5); if (!fell && p && car.y < -1.9 - (p === bridge ? 1.4 : 0)) { fell = true; toast(pick(['MIND THE GAP', 'OH NO', 'THAT WAS THE GAP']), 1.2); sfx.scream(); }
    if (fell) for (const q of course.pieces) if (Math.abs(car.x - (q.a + q.b) / 2) < (q.b - q.a) / 2 + 3) { if (car.x < q.a + 1.9) { car.x = q.a + 1.9; car.vx = Math.abs(car.vx) * 0.4; } if (car.x > q.b - 1.9) { car.x = q.b - 1.9; car.vx = -Math.abs(car.vx) * 0.4; } }
    // in the air, count the turns; on the ground, cash them in
    if (!touching && !scrape) { air += STEP; turned += car.w * STEP; }
    else {
      if (air > 0.25 && phase === 'go') land1(hit, touching);
      if (touching) { if (air > 0) { const k = Math.floor((Math.abs(turned) + 1.1) / 6.283); if (k > 0 && c > 0.3 && phase === 'go') flip(k, turned > 0); } air = 0; turned = 0; }
    }
    if (phase === 'go') { const hx = car.x + HEAD[0] * c - HEAD[1] * s, hy = car.y + HEAD[0] * s + HEAD[1] * c; if (!fell && solid(hx) > hy - 0.27) crash(hx, hy); upside = c < -0.2 && scrape ? upside + STEP : 0; if (upside > 0.7) crash(hx, hy); }
  }
  function land1(hit, both) {
    squashV -= Math.min(hit, 9) * 0.9; bobV -= hit * 1.2; const w = world(car.x, car.y - 0.8); dust(w, 5 + Math.min(8, hit * 1.2), (place === PLACES[2] || place === PLACES[0] && car.x > L * 0.72) ? 0xf4f7fb : 0xb08a5c, 2.4, 0.4); hit > 4 ? sfx.thud() : sfx.land(); if (hit > 5) { G.camShake = Math.max(G.camShake, 0.35); sfx.crunch(); }
  }
  function flip(k, backward) { flips += k; const w = world(car.x, car.y + 2.6); popup(w, `${k > 1 ? 'DOUBLE ' : ''}${backward ? 'BACKFLIP' : 'FRONTFLIP'} +${k * 200}`, 'big'); sfx.combo(k + 1); sfx.ding(); burst(w, { count: 18, color: [0xffe27a, 0xff5a8a], glowy: true, speed: 5, up: 3, size: 0.09, life: 0.7 }); }
  function eject(vx, vy) {
    nod.updateWorldMatrix(true, true); const p = root.worldToLocal(rig.root.getWorldPosition(V())); fly = { g: group(), x: p.x, y: p.y + 0.6, a: car.a, vx, vy, w: rand(7, 11) * (Math.random() < 0.5 ? -1 : 1), bounces: 0 };
    for (const l of [rig.legL, rig.legR, rig.root.getObjectByName('sits on it')]) if (l) l.visible = true; if (wheel) wheel.visible = false; rig.root.position.set(0, -rig.height * rig.root.scale.y * 0.5, 0); rig.root.rotation.set(0, -Math.PI / 2, 0); fly.g.add(rig.root); root.add(fly.g);
  }
  function crash(hx, hy) {
    phase = 'crash'; end = 0; const w = world(hx, hy, 0.6); impactStar(w, 3.2); fireball(world(car.x, car.y), 1.1, 12); sparks(w, 14); smoke(world(car.x, car.y + 0.5), 8, 0x4a4a50, 0.7); flash(w, 0xffa040, 60);
    burst(w, { count: 26, color: [RED, CREAM, 0x1d1d20, 0xd9b98a], speed: 7, up: 6, size: 0.17, life: 1.1 }); sfx.bigKick(); sfx.crunch(); sfx.glass(); sfx.boom(); sfx.scream(); G.camShake = 1; G.hitstop = 0.12;
    toast(pick(['THAT WAS YOUR HEAD', 'THERE IS NO ROOF', 'WRONG WAY UP', 'PARKED IT', 'OW. OW. OW.']), 1.7);
    eject(clamp(car.vx, -3, 9) * 0.6 + rand(1, 3), rand(9, 11)); car.vy = 7; car.w = clamp(car.w, -3, 3) - 2.5;
    for (const q of wheels) { q.loose = { x: car.x + q.s * AXLE * cos(), y: car.y + q.s * AXLE * sin() + 0.4, vx: car.vx * 0.7 + q.s * rand(2, 5), vy: rand(6, 10) }; q.c.forEach(k => { k.visible = false; }); root.add(q.m); }
  }
  function splash() {
    phase = 'crash'; end = 0; const w = world(car.x, WATER + 0.3); burst(w, { count: 60, color: [0x9fd8ea, 0xffffff, 0x4a9cc0], speed: 6, up: 10, size: 0.2, life: 1.1, gravity: -16 }); sfx.splash(); sfx.splat(); G.camShake = 0.7; eject(0, 11); fly.wet = true; fly.y = WATER + 0.5; car.vy *= 0.25; car.vx = 0;
  }

  function update(dt, camera, real) {
    t += dt; noise -= dt; const go = phase === 'go' && t > 0.15, gas = go && (held('ArrowRight') || held('ArrowUp')), brake = go && !gas && (held('ArrowLeft') || held('ArrowDown'));
    load += ((car.x > bridge.a - 1 && car.x < bridge.b + 1 && !fell ? 1 : 0) - load) * Math.min(1, dt * 5);
    const y0 = car.vy; acc = Math.min(acc + dt, 0.06); while (acc >= STEP) { acc -= STEP; if (phase === 'crash' && car.y < WATER - 3) break; step(gas, brake || (phase === 'end' && car.vx > 1.5)); }
    if (fell && phase === 'go' && car.y < WATER + 0.6) splash();
    far = Math.max(far, car.x);

    // planks behind the back wheels give up
    for (let i = 0; i < n; i++) {
      const x = bridge.a + (i + 0.5) * PLANK; if (!gone[i] && car.x - x > 2.1 && car.x < bridge.b + 20) { gone[i] = 0.001; if (i % 3 === 0) sfx.crunch(); }
      if (gone[i]) { fall[i] += 22 * dt; gone[i] += fall[i] * dt; }
      const y = deck(x) - gone[i], sl = gone[i] ? gone[i] * (i % 2 ? 0.5 : -0.4) : (deck(x + 0.2) - deck(x - 0.2)) / 0.4; planks.setMatrixAt(i, y < -25 ? ZERO : _m.compose(_p.set(x, y, 0), _q.setFromEuler(_e.set(gone[i] * 0.3, 0, sl)), _s));
    }
    planks.instanceMatrix.needsUpdate = true;

    if (boosted > 0) { if (boosted === 0.6 && !shot) { shot = true; sfx.dash(); sfx.boom(); popup(world(car.x, car.y + 2), 'WHOOSH', 'big'); G.camShake = Math.max(G.camShake, 0.4); } boosted -= dt; G.speedlines = 0.1; burst(world(car.x - 2 * cos(), car.y - 2 * sin()), { count: 2, color: [0xffc62e, 0xff7a1a], glowy: true, speed: 1.4, up: 0.4, gravity: 0, size: 0.17, life: 0.4 }); }
    // draw the car where the numbers say
    squashV += (-squash * 210 - squashV * 11) * dt; squash = clamp(squash + squashV * dt, -0.3, 0.2);
    o.position.set(car.x, car.y, 0); o.rotation.z = car.a; hull.scale.set(1 - squash * 0.35, 1 + squash, 1); hull.position.y = squash * 0.35;
    for (const w of wheels) {
      if (w.loose) { const q = w.loose; q.vy -= 22 * dt; q.x += q.vx * dt; q.y += q.vy * dt; const h = solid(q.x) + R; if (q.y < h && h - q.y < 2) { q.y = h; q.vy = Math.abs(q.vy) * 0.6; } w.m.position.set(q.x, q.y, 0); w.m.rotation.z -= q.vx / R * dt; continue; }
      if (!w.on) w.rate += ((gas ? -34 : brake ? 22 : w.rate) - w.rate) * Math.min(1, dt * 6); w.spin += w.rate * dt; const want = -0.05 - REST + w.pen; w.y += (want - w.y) * Math.min(1, dt * (w.pen ? 40 : 14)); w.m.position.set(w.s * AXLE, w.y, 0); w.m.rotation.z = w.spin; w.c.forEach(k => { k.scale.y = Math.max(0.12, 0.02 - w.y); });
      if (w.on && (gas || (brake && car.vx > 3)) && Math.random() < dt * (w.s < 0 ? 26 : 9)) dust(world(car.x + w.s * AXLE * cos(), car.y - 0.85, rand(-0.6, 0.6)), 1, (place === PLACES[2] || place === PLACES[0] && car.x > L * 0.72) ? 0xf4f7fb : 0xb08a5c, 1.6, 0.26);
    }
    // the driver: a head on a spring
    const jolt = clamp((car.vy - y0) / Math.max(dt, 0.004), -60, 60); bobV += (-bob * 150 - bobV * 8 - jolt * 0.5 + (gas ? 5 : brake ? -9 : 0)) * dt; bob = clamp(bob + bobV * dt, -0.5, 0.5);
    if (!fly) { nod.rotation.z = bob * 0.7 - car.w * 0.05; nod.position.y = SEAT + clamp(-squash, -0.1, 0.2) * 0.6; if (rig.head) rig.head.rotation.x = -bob * 1.3; grip += ((air > 1.1 ? 0 : 1) - grip) * Math.min(1, dt * 12); if (grip > 0.98) grip = 1; else for (const [a, k] of [[rig.armL, 1], [rig.armR, -1]]) a?.rotation.set(2.7 + Math.sin(t * 24) * 0.3, 0, k * 0.3); hold(car.a * 0.3 - car.w * 0.15, grip); } // both hands on it, unless it is a really big jump
    rig.tails?.forEach((q, i) => { q.rotation.x = -0.6 - car.vx * 0.05 + Math.sin(t * 17 + i) * 0.25; });
    if (gas && (puff -= dt) <= 0) { puff = 0.11; const c = cos(), s = sin(); smoke(world(car.x - 2.1 * c - 0.05 * s, car.y - 2.1 * s + 0.05 * c, 0.4), 1, 0x6a6a70, 0.16); }
    if (phase !== 'crash') sfx.motor(wheels.some(w => w.on) ? Math.abs(car.vx) / 17 : gas || brake ? 1.1 : 0.25, gas || brake ? 1 : 0);

    if (fly) { // whoever was driving
      fly.vy -= 21 * dt; fly.x += fly.vx * dt; fly.y += fly.vy * dt; fly.a += fly.w * dt; const h = fly.wet ? WATER : solid(fly.x) + 0.45;
      if (fly.wet && fly.y < h) { fly.vy += (h - fly.y) * 60 * dt + 21 * dt; fly.vy *= Math.exp(-3 * dt); fly.vx = 0; fly.w *= Math.exp(-5 * dt); fly.a += -fly.a * Math.min(1, dt * 5); }
      else if (!fly.wet && fly.y < h && h - fly.y < 3) { fly.y = h; fly.vy = Math.abs(fly.vy) * 0.5; fly.vx *= 0.7; fly.w *= 0.6; if (++fly.bounces < 4) { sfx.thud(); sfx.squeak(); dust(world(fly.x, fly.y - 0.4), 5, 0xb08a5c, 2, 0.3); } }
      fly.g.position.set(fly.x, fly.y, 0.7); fly.g.rotation.z = fly.a; const f = Math.sin(t * 26); for (const [a, k] of [[rig.armL, 1], [rig.armR, -1]]) a?.rotation.set(1.6 + f * k, 0, k * 1.2); for (const [a, k] of [[rig.legL, 1], [rig.legR, -1]]) a?.rotation.set(f * k * 0.9, 0, 0);
    }

    for (const c of coins) { c.o.rotation.y += dt * 4; if (!c.off && phase !== 'crash' && Math.abs(c.x - car.x) < 1.9 && Math.abs(c.y - car.y - 0.6) < 1.7) { c.off = true; root.remove(c.o); got++; sfx.coin(); burst(world(c.x, c.y), { count: 8, color: 0xffe27a, glowy: true, speed: 4, up: 1, gravity: -4, size: 0.09, life: 0.45 }); } }
    for (const b of boxes) {
      if (!b.live && !b.still && Math.abs(b.x - car.x) < 2.2 && Math.abs(b.y - car.y) < 1.8) { const v = Math.hypot(car.vx, car.vy); for (const q of boxes) if (Math.abs(q.x - b.x) < 2 && !q.live) { q.live = true; q.vx = car.vx * rand(0.6, 1.3) + rand(-1, 2); q.vy = rand(3, 6) + v * 0.4; q.w = rand(-9, 9); q.vz = rand(-5, 3); } car.vx *= 0.86; sfx.kick(); sfx.crunch(); G.camShake = Math.max(G.camShake, 0.3); impactStar(world(b.x, b.y, 1), 1.5); }
      if (b.live) { b.vy -= 22 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.o.rotation.z += b.w * dt; const h = solid(b.x) + 0.45; if (b.y < h && h - b.y < 2) { b.y = h; b.vy = Math.abs(b.vy) * 0.4; b.vx *= 0.6; b.w *= 0.5; b.vz *= 0.5; } b.o.position.set(b.x, b.y, clamp(b.o.position.z + b.vz * dt, -6, 1.9)); if (b.y < -20) b.live = false, b.still = true; }
    }

    // is it over?
    if (phase === 'go') {
      if (car.x >= L) { phase = 'end'; end = 0; toast(pick(['TOP OF THE HILL', 'MADE IT', 'FLAG!']), 1.6); sfx.bigHorn(); sfx.jingle(); for (const z of [-2, 2]) burst(world(L, 4, z), { count: 45, color: [0xffe27a, 0xff5a8a, 0x3aa0e0, 0xffffff], speed: 7, up: 8, size: 0.16, life: 1.7, gravity: -9 }); }
      else if (t > LIMIT) game.done = { won: false, points: score(), coins: Math.min(10, got), text: `OUT OF TIME AT ${Math.round(far)} M` };
    } else if ((end += real) > (phase === 'end' ? 1.7 : 2.1)) game.done = phase === 'end' ? { won: true, points: Math.min(2500, 1500 + Math.round(clamp(LIMIT - tEnd, 0, 20)) * 25 + flips * 200), coins: Math.min(10, got + 3), text: 'KING OF THE HILL' } : { won: false, points: score(), coins: Math.min(10, got), dead: 'hill' };
    if (phase === 'go') tEnd = t;

    // camera: beside the car, looking ahead, stepping back for big air
    const alt = Math.max(0, car.y - ground(clamp(car.x, 0, L)) - 1), focusX = phase === 'crash' && fly ? (car.x + fly.x) / 2 : car.x, focusY = Math.max(-4, phase === 'crash' && fly ? Math.max(car.y, fly.y * 0.7) : car.y), snap = t <= dt * 2;
    zoom += (clamp(alt * 0.8, 0, 5) + clamp(Math.abs(car.vx) * 0.28, 0, 4) + (phase === 'crash' ? -4 : 0) - zoom) * (1 - Math.exp(-2.2 * real)); cam.x += (focusX + clamp(car.vx * 0.32, -2, 5) + 2.2 - cam.x) * (snap ? 1 : 1 - Math.exp(-5 * real)); cam.y += (focusY - cam.y) * (snap ? 1 : 1 - Math.exp(-4 * real));
    const j = Math.min(1.2, G.camShake) ** 2 * 0.35, intro = Math.max(0, 1 - t / 1.1) ** 2 * 9; camera.up.set(0, 1, 0); camera.position.set(base.x + cam.x - 1.5 + rand(-j, j), base.y + cam.y + 3.6 + zoom * 0.2 + rand(-j, j), base.z + 14.5 + zoom + intro); camera.lookAt(base.x + cam.x, base.y + cam.y + 0.9, base.z - 1);
    camera.fov += (44 - camera.fov) * (1 - Math.exp(-6 * real)); camera.updateProjectionMatrix(); player.pos.x = base.x + Math.round(cam.x / 2) * 2; // the sun follows the player, so shadows do too

    hud(`<span style="font:400 34px 'Lilita One';color:#fff6dc">${Math.max(0, Math.round(far))} m</span> of ${L} &nbsp; ${Math.max(0, Math.ceil(LIMIT - t))}s &nbsp; Coins ${got} &nbsp; Flips ${flips}`); bar(far / L);
  }
  let tEnd = 0; const score = () => Math.round((clamp(far / L, 0, 1) * 1000 + flips * 200) / 10) * 10;
  function dispose() { player.pos.copy(home); root.remove(back); for (const g of own) g.dispose(); planks.dispose(); }
  return game;
}
const CHEVRON = (() => { const s = new THREE.Shape(); [[-0.5, 1.2], [0, 1.2], [0.55, 0], [0, -1.2], [-0.5, -1.2], [0.05, 0]].forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); return new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }).rotateX(-Math.PI / 2); })(), CHEVM = new THREE.MeshStandardMaterial({ color: 0xffc62e, emissive: 0xff8a00, emissiveIntensity: 0.5 });
const POOL = new THREE.BoxGeometry(1, 20, 1).translate(0, -10, 0), ROPE = new THREE.MeshStandardMaterial({ color: 0xc9a56a, roughness: 0.9 }), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const SKY = { top: 0x4a9fe0, bot: 0xcfe9f2, near: 60, far: 210 };

export default {
  id: 'climb', title: 'HILL TROUBLE', color: 0x56b83a, sky: SKY,
  goal: 'Drive over the hills to the end. If you land on your roof, you die.',
  controls: [['→', 'drive forward, and lean forward in the air'], ['←', 'reverse, and lean back in the air']],
  warm() {
    const g = group(backdrop(), cloneVariant('climb car', 1, body), cloneVariant('climb axle', 1, axle), cloneVariant('climb plank', 1, plank), cloneVariant('climb crate', 1, crate), cloneVariant('climb fossil', 1, fossil), cloneVariant('climb finish', 1, finishArch), new THREE.Mesh(COIL, COILM), new THREE.Mesh(CHEVRON, CHEVM), new THREE.Mesh(POOL, ROPE), new THREE.Mesh(POOL, groundMat('water')), coinMesh());
    g.add(new THREE.InstancedMesh(cloneVariant('climb plank', 1, plank).children[0].geometry, MATTE, 1)); for (let i = 0; i < NOTES.length; i++) g.add(sign(i)); return g;
  },
  create,
};
