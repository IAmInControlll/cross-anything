import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LANE, HALF_W, rand, pick } from './game.js';
import { variant, tint } from './bake.js';
import { dressPark } from './park.js';
import { dressOffice, officeLitter } from './office.js';
import { dressMarket, marketLitter } from './market.js';
import { MATTE, GLOSS, PAINT, GLASS, PANE, LAMP, SHOP_NAMES, at, size, group, ball, tube, block, slab, pill, cone, hoop, lathe, rod, shell, blob, weld, adSign, shopSign } from './kit.js';

// Everything beside, between and on top of the lanes that isn't traffic. Each kind of thing has a small
// pool of finished models; the world hands out clones, so a hundred trees cost a dozen geometries.
const pool = new Map();
const stocked = (key, n, make) => { pool.set(key, { n, make: () => weld(make()) }); return () => variant(key, n, pool.get(key).make).clone(true); };
const kinds = (prefix, n, makers) => Object.fromEntries(Object.entries(makers).map(([k, make]) => [k, stocked(prefix + k, n, make)]));
// mix colours a little so no two leaves match
const _a = new THREE.Color();
const vary = (c, k = 0.16) => { _a.set(c).multiplyScalar(1 + rand(-k, k)); return _a.getHex(); };
const HALF = Math.PI / 2;

// ---------------- Trees ----------------
const BARK = 0x6a4c36, OAK = 0x557f3a, LIME = 0x7d9c48, PINE = 0x3f6b42;
const trunk = (h, r = 0.17, c = BARK) => at(tube(r * 0.6, r, h, c, MATTE, 7), 0, h / 2, 0);
const TREES = kinds('tree ', 3, {
  oak() { const h = rand(1.2, 1.7), g = group(trunk(h + 0.3, 0.21), rod([0, h * 0.7, 0], [0.5, h + 0.4, 0.1], 0.06, BARK), rod([0, h * 0.75, 0], [-0.5, h + 0.4, -0.1], 0.06, BARK)); for (let i = 0; i < 5; i++) { const a = i * 1.26 + rand(-0.2, 0.2); g.add(at(blob(rand(0.52, 0.68), vary(OAK), { detail: 1 }), Math.cos(a) * 0.62, h + rand(0.25, 0.55), Math.sin(a) * 0.55)); } g.add(at(blob(0.82, vary(OAK)), 0, h + 0.95, 0)); return g; },
  birch() { const h = rand(2.2, 2.8), g = group(at(tube(0.06, 0.1, h, 0xe4e0d4, MATTE, 7), 0, h / 2, 0)); for (let i = 0; i < 5; i++) g.add(at(tube(0.1 - i * 0.004, 0.1 - i * 0.004, 0.045, 0x3a3834, MATTE, 7), 0, 0.3 + i * 0.32, 0, rand(-0.2, 0.2))); for (let i = 0; i < 6; i++) { const a = i * 2.4, r = 0.4 - i * 0.05; g.add(at(blob(0.46 - i * 0.035, vary(0x92a850), { detail: 1, flat: 0.95 }), Math.cos(a) * r, h * 0.62 + i * 0.28, Math.sin(a) * r)); } return g; },
  poplar() { const h = rand(3.2, 4.2); return group(trunk(0.8, 0.14), at(size(blob(0.5, vary(0x5f8240), { flat: 1, lump: 0.05 }), 1, h * 0.95, 1), 0, h * 0.5 + 0.45, 0)); },
  spruce() { const h = rand(2.8, 4), g = group(trunk(0.8, 0.13)); for (let i = 0; i < 5; i++) { const r = 0.98 - i * 0.18, y = 0.55 + i * h * 0.17; g.add(at(lathe([[r, 0], [r * 0.93, 0.07], [r * 0.42, h * 0.16], [0, h * 0.3]], i % 2 ? PINE : 0x4a7848, MATTE, 11), 0, y, 0, rand(-0.04, 0.04), i, rand(-0.04, 0.04))); } return g; },
  pine() { const h = rand(2.6, 3.3), g = group(at(tube(0.08, 0.15, h, 0x9a6040, MATTE, 7), 0.05, h / 2, 0, 0, 0, -0.05)); for (const [x, y, r] of [[0.1, 0.1, 0.85], [-0.55, -0.45, 0.48], [0.65, -0.35, 0.52], [0.15, 0.5, 0.52]]) g.add(at(blob(r, vary(0x4c7349), { flat: 0.45, detail: r > 0.6 ? 2 : 1 }), x, h + y, rand(-0.2, 0.2))); g.add(rod([0, h * 0.72, 0], [-0.5, h - 0.4, 0], 0.04, 0x9a6040)); return g; },
  willow() { const h = 1.9, g = group(trunk(h, 0.24, 0x7a6248), at(blob(0.95, vary(LIME), { flat: 0.6 }), 0, h + 0.35, 0)); for (let i = 0; i < 10; i++) { const a = i * 0.628, r = 0.82 + (i % 2) * 0.14, l = rand(1, 1.5); g.add(at(size(ball(0.25, vary(i % 2 ? LIME : 0x8da852), MATTE, 7, 5), 1, l / 0.42, 1), Math.cos(a) * r, h + 0.25 - l * 0.42, Math.sin(a) * r)); } return g; },
  blossom() { const h = 1.3, g = group(trunk(h, 0.14, 0x5a4038), rod([0, h * 0.8, 0], [0.45, h + 0.6, 0], 0.06, 0x5a4038), rod([0, h * 0.8, 0], [-0.42, h + 0.5, 0.1], 0.06, 0x5a4038)); for (let i = 0; i < 6; i++) { const a = i * 1.05; g.add(at(blob(rand(0.42, 0.58), pick([0xe2a9b4, 0xeabfc4, 0xd898a8]), { detail: 1, under: 0.75 }), i ? Math.cos(a) * 0.58 : 0, h + (i ? rand(0.3, 0.65) : 0.95), i ? Math.sin(a) * 0.5 : 0)); } return g; },
  apple() { const h = 1.05, g = group(trunk(h, 0.16), at(blob(0.92, vary(0x5f8a3c), { flat: 0.82 }), 0, h + 0.55, 0), at(blob(0.5, vary(0x5f8a3c), { detail: 1 }), 0.55, h + 0.3, 0.15)); for (let i = 0; i < 13; i++) { const a = i * 2.4, y = rand(-0.4, 0.5), r = Math.sqrt(1 - y * y) * 0.9; g.add(at(ball(0.085, 0xb8402e, GLOSS, 7, 5), Math.cos(a) * r, h + 0.55 + y * 0.75, Math.sin(a) * r)); } return g; },
  maple() { const h = 1.4, g = group(trunk(h + 0.2, 0.17)), c = pick([0xc8752e, 0xb5502c, 0xd09a38]); for (const [x, y, z, r] of [[0, 0.95, 0, 0.72], [0.5, 0.45, 0.15, 0.6], [-0.5, 0.5, 0.1, 0.62], [0.05, 0.4, -0.5, 0.55], [0, 0.35, 0.5, 0.5]]) g.add(at(blob(r, vary(c, 0.2), { detail: 1, flat: 0.95, under: 0.68 }), x, h + y, z)); return g; },
  topiary() { const c = 0x47723a, g = group(at(tube(0.36, 0.28, 0.4, 0xb0654a, MATTE, 12), 0, 0.2, 0), at(tube(0.05, 0.05, 1.9, BARK, MATTE, 6), 0, 1.1, 0)); if (Math.random() < 0.5) for (const [y, r] of [[0.85, 0.5], [1.55, 0.38], [2.08, 0.26]]) g.add(at(blob(r, c, { lump: 0.02, flat: 1, detail: 1 }), 0, y, 0)); else g.add(at(lathe([[0, 0], [0.5, 0.05], [0.44, 0.3], [0, 2]], c, MATTE, 12), 0, 0.55, 0)); return g; },
});
const WOODS = { suburb: ['oak', 'birch', 'blossom', 'maple', 'topiary', 'poplar'], country: ['oak', 'willow', 'pine', 'spruce', 'apple', 'birch', 'poplar'], stadium: ['poplar', 'topiary', 'birch'] };
export const tree = decor => { const t = TREES[pick(WOODS[decor] ?? WOODS.country)](); t.scale.setScalar(rand(0.85, 1.2)); t.rotation.y = rand(0, 6); return t; };

// low solid things you have to walk round
const CLUMPS = kinds('clump ', 2, {
  bush() { const c = pick([0x55803c, 0x6a8f46, 0x486f3c]); return group(at(blob(0.48, vary(c), { flat: 0.8 }), 0, 0.3, 0), at(blob(0.34, vary(c), { detail: 1 }), 0.36, 0.22, 0.1), at(blob(0.32, vary(c), { detail: 1 }), -0.34, 0.2, 0.05)); },
  flowerbush() { const g = group(at(blob(0.52, 0x4f7a3c, { flat: 0.85 }), 0, 0.34, 0)), c = pick([0xc8647c, 0x8f86c0, 0xe6dccc]); for (let i = 0; i < 16; i++) { const a = i * 2.4, y = i / 16, r = Math.sqrt(1 - y * y) * 0.5; g.add(at(ball(0.08, c, MATTE, 6, 5), Math.cos(a) * r, 0.36 + y * 0.42, Math.sin(a) * r)); } return g; },
  stump() { const g = group(at(tube(0.32, 0.42, 0.45, BARK, MATTE, 11), 0, 0.22, 0), at(tube(0.29, 0.29, 0.02, 0xc8a06a, MATTE, 11), 0, 0.455, 0), at(tube(0.17, 0.17, 0.024, 0xb08850, MATTE, 11), 0, 0.456, 0)); for (let i = 0; i < 4; i++) g.add(rod([Math.cos(i * 1.7) * 0.3, 0.14, Math.sin(i * 1.7) * 0.3], [Math.cos(i * 1.7) * 0.6, 0, Math.sin(i * 1.7) * 0.6], 0.08, BARK)); for (const [x, y] of [[0.36, 0.2], [0.42, 0.3]]) g.add(at(size(ball(0.12, 0xb5703c, MATTE, 8, 6), 1, 0.35, 1), x, y, 0.12)); return g; },
  boulder() { return group(at(blob(0.55, 0x8d8a82, { flat: 0.7, lump: 0.1 }), 0, 0.25, 0), at(blob(0.3, 0x7d7b74, { detail: 1, flat: 0.75 }), 0.5, 0.12, 0.15), at(blob(0.36, 0x6c8a4c, { detail: 1, flat: 0.3 }), -0.05, 0.6, 0)); },
  toadstools() { const g = group(); for (const [x, z, h, r] of [[0, 0, 0.62, 0.4], [0.42, 0.12, 0.36, 0.24], [-0.36, 0.16, 0.42, 0.27]]) { g.add(at(tube(r * 0.25, r * 0.36, h, 0xe6dcc4, MATTE, 9), x, h / 2, z), at(lathe([[r, 0], [r * 0.93, r * 0.28], [r * 0.55, r * 0.6], [0, r * 0.72]], 0xb5472f, GLOSS, 14), x, h, z), at(tube(r * 0.96, r * 0.3, 0.05, 0xd8c8a8, MATTE, 12), x, h - 0.02, z)); for (let i = 0; i < 5; i++) g.add(at(ball(r * 0.13, 0xf0e8d8, MATTE, 6, 4), x + Math.cos(i * 1.26) * r * 0.62, h + r * 0.52, z + Math.sin(i * 1.26) * r * 0.62)); } return g; },
  logpile() { const g = group(); for (const [x, y] of [[-0.32, 0.17], [0, 0.17], [0.32, 0.17], [-0.16, 0.45], [0.16, 0.45], [0, 0.73]]) g.add(at(tube(0.165, 0.165, 0.9, BARK, MATTE, 9), x, y, 0, HALF), at(tube(0.13, 0.13, 0.93, 0xc8a06a, MATTE, 9), x, y, 0, HALF)); return g; },
});
const THICKET = { country: ['bush', 'flowerbush', 'stump', 'boulder', 'toadstools', 'logpile'], suburb: ['bush', 'flowerbush', 'bush'], stadium: ['bush', 'flowerbush'] };
export const clump = decor => CLUMPS[pick(THICKET[decor] ?? THICKET.country)]();
const hedge = stocked('hedge', 3, () => { const w = rand(2.6, 4.4), g = group(at(slab(w, 0.85, 0.7, 0x4a7540, MATTE, 0.12), 0, 0.42, 0)); for (let x = -w / 2 + 0.3; x < w / 2; x += 0.55) g.add(at(blob(0.33, vary(0x547f46), { detail: 1, flat: 0.55, under: 0.85 }), x, 0.82, rand(-0.12, 0.12))); return g; });
const fence = stocked('fence', 2, () => { const g = group(), pickets = Math.random() < 0.5, c = pickets ? 0xe6e2d6 : 0x8a6a48; for (const y of pickets ? [0.3, 0.65] : [0.3, 0.6, 0.9]) g.add(at(block(4.2, 0.08, 0.05, c), 0, y, 0)); if (pickets) for (let x = -2; x <= 2; x += 0.25) g.add(at(block(0.13, 0.85, 0.05, c), x, 0.45, 0.05)); else for (const x of [-2, 0, 2]) g.add(at(block(0.13, 1.1, 0.13, c), x, 0.55, 0)); return g; });
const crop = stocked('crop', 2, () => { const g = group(); for (let i = 0; i < 9; i++) { const x = (i % 3 - 1) * 0.55 + rand(-0.1, 0.1), z = ((i / 3 | 0) - 1) * 0.45, h = rand(1.2, 1.7); g.add(at(tube(0.025, 0.035, h, 0x6a8a40, MATTE, 5), x, h / 2, z), at(tube(0.2, 0.2, 0.05, 0xd8a838, MATTE, 10), x, h, z + 0.03, 1.1), at(tube(0.1, 0.1, 0.06, 0x5a3a22, MATTE, 8), x, h + 0.005, z + 0.045, 1.1), at(size(ball(0.14, 0x5f8038, MATTE, 6, 4), 1.3, 0.25, 0.7), x + 0.1, h * 0.5, z)); } return g; });

// ---------------- Ground cover: one merged strip per lane, never solid ----------------
const COVER = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
const M4 = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), T = new THREE.Vector3();
// geometry, colour, then where to put it
const bit = (geo, c, x, y, z, { r = [0, 0, 0], s = [1, 1, 1] } = {}) => { const g = geo.index ? geo.toNonIndexed() : geo; g.applyMatrix4(M4.compose(T.set(x, y, z), Q.setFromEuler(E.set(...r)), S.set(...s))); return tint(g, c); };
const puck = (r, h, s = 7) => new THREE.CylinderGeometry(r, r, h, s, 1), pea = (r, d = 0) => new THREE.IcosahedronGeometry(r, d);
function blade(x, z, h, lean, color, w = 0.045) {
  const g = new THREE.BufferGeometry(), a = rand(0, 3.14), dx = Math.cos(a) * w, dz = Math.sin(a) * w;
  g.setAttribute('position', new THREE.Float32BufferAttribute([x - dx, 0, z - dz, x + dx, 0, z + dz, x + lean * dz * 5, h, z - lean * dx * 5, x + dx, 0, z + dz, x - dx, 0, z - dz, x + lean * dz * 5, h, z - lean * dx * 5], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array(6).fill([0, 1, 0]).flat(), 3)); // both sides lit like the lawn around them
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2));
  return tint(g, color);
}
const PETALS = [0xf0ece2, 0xe6c04c, 0xd8728c, 0xa08ad0, 0xd0523c];
const SPRIGS = {
  buds(o, x, z) { const c = pick(PETALS); for (let k = 0; k < 4; k++) o.push(bit(new THREE.OctahedronGeometry(0.06), c, x + rand(-0.3, 0.3), rand(0.14, 0.22), z + rand(-0.15, 0.15), { s: [1, 0.6, 1] })); },
  daisies(o, x, z) { for (let k = 0; k < 3; k++) { const a = x + rand(-0.25, 0.25), b = z + rand(-0.15, 0.15), h = rand(0.16, 0.28); o.push(blade(a, b, h, 0, 0x6f9a48), bit(puck(0.085, 0.02, 6), 0xf2eee4, a, h, b, { r: [0.4, 0, 0] }), bit(puck(0.035, 0.035, 4), 0xe0b03a, a, h + 0.005, b + 0.003, { r: [0.4, 0, 0] })); } },
  tulips(o, x, z) { const c = pick([0xc8483c, 0xe0b848, 0xd88ca0]); for (let k = 0; k < 4; k++) { const a = x + (k - 1.5) * 0.17, h = rand(0.26, 0.36), b = z + rand(-0.08, 0.08); o.push(blade(a, b, h, 0, 0x5f8a42), blade(a, b, h * 0.7, 1, 0x6f9a48, 0.07), bit(new THREE.CylinderGeometry(0.06, 0.045, 0.12, 5), c, a, h + 0.03, b)); } },
  lavender(o, x, z) { for (let k = 0; k < 7; k++) o.push(bit(new THREE.ConeGeometry(0.035, rand(0.2, 0.32), 4), 0x8a7ab4, x + rand(-0.22, 0.22), rand(0.24, 0.36), z + rand(-0.12, 0.12))); for (let k = 0; k < 5; k++) o.push(blade(x + rand(-0.2, 0.2), z, 0.26, rand(-1, 1), 0x7d9570)); },
  fern(o, x, z) { for (let k = 0; k < 8; k++) { const a = k * 0.785 + rand(-0.2, 0.2), l = rand(0.26, 0.38); o.push(bit(new THREE.ConeGeometry(0.075, l, 3), pick([0x4f7a3a, 0x628c44]), x + Math.cos(a) * l * 0.42, 0.15, z + Math.sin(a) * l * 0.42, { r: [Math.sin(a) * 1.15, 0, -Math.cos(a) * 1.15], s: [1, 1, 0.4] })); } },
  reeds(o, x, z) { for (let k = 0; k < 6; k++) o.push(blade(x + rand(-0.2, 0.2), z + rand(-0.12, 0.12), rand(0.4, 0.75), rand(-0.8, 0.8), pick([0x7f9a50, 0x93a660]), 0.035)); for (let k = 0; k < 2; k++) { const a = x + rand(-0.15, 0.15), h = rand(0.6, 0.8); o.push(blade(a, z, h, 0, 0x7f9a50), bit(puck(0.04, 0.17, 5), 0x6a4630, a, h, z)); } },
  mushrooms(o, x, z) { const c = pick([0xb58a5c, 0xd8c8a4, 0xb5472f]); for (let k = 0; k < 3; k++) { const a = x + rand(-0.18, 0.18), b = z + rand(-0.12, 0.12), h = rand(0.08, 0.16); o.push(bit(puck(0.025, h, 5), 0xe6dcc4, a, h / 2, b), bit(new THREE.ConeGeometry(0.09, 0.08, 7), c, a, h + 0.03, b)); } },
  pebbles(o, x, z) { for (let k = 0; k < 3; k++) { const r = rand(0.05, 0.12); o.push(bit(pea(r), pick([0x9a968c, 0x85827a, 0xada698]), x + rand(-0.2, 0.2), r * 0.3, z + rand(-0.15, 0.15), { s: [1, 0.6, 1], r: [0, rand(0, 3), 0] })); } },
};
const LAWN = { suburb: ['buds', 'daisies', 'tulips', 'daisies', 'lavender', 'pebbles'], country: ['buds', 'fern', 'reeds', 'mushrooms', 'pebbles', 'daisies', 'reeds', 'fern'], stadium: ['buds', 'daisies', 'daisies'] };
function lawn(decor) {
  const o = [], X = HALF_W + 22;
  for (let i = 0; i < 190; i++) { const x = rand(-X - 3, X + 3), z = rand(-0.85, 0.85), h = rand(0.09, 0.2) * (decor === 'country' ? 1.3 : 1); for (let k = 0; k < 6; k++) o.push(blade(x + rand(-0.13, 0.13), z + rand(-0.1, 0.1), h * rand(0.6, 1.2), rand(-1, 1), pick([0x6f9a48, 0x7fa655, 0x608a3e]))); }
  for (let i = 0; i < 40; i++) SPRIGS[pick(LAWN[decor])](o, rand(-X, X), rand(-0.75, 0.75));
  return o;
}
// what ends up on the floor when it isn't grass
const LITTER = {
  city(o, x, z, k) {
    if (k % 6 === 0) { o.push(bit(puck(0.36, 0.02, 18), 0x5c5a56, x, 0.006, z), bit(puck(0.3, 0.02, 18), 0x6e6c67, x, 0.01, z)); for (let i = -2; i <= 2; i++) o.push(bit(new THREE.BoxGeometry(0.4, 0.01, 0.035), 0x4c4a47, x, 0.022, z + i * 0.1)); }
    else if (k % 6 === 1) { for (let i = 0; i < 5; i++) o.push(bit(new THREE.BoxGeometry(0.05, 0.015, 0.3), 0x3c3b39, x + i * 0.09, 0.005, z)); }
    else if (k % 3 === 2) o.push(bit(new THREE.PlaneGeometry(0.3, 0.22), pick([0xe6e2d6, 0xd0c8b4, 0xb8a27c]), x, 0.03, z, { r: [-HALF + 0.12, 0, rand(0, 3)] }));
    else if (k % 3 === 0) o.push(bit(puck(0.05, 0.13, 7), pick([0xb8483c, 0x6a8a9a, 0xc8a04a]), x, 0.05, z, { r: [HALF, 0, rand(0, 3)] }));
    else for (let i = 0; i < 4; i++) o.push(bit(new THREE.PlaneGeometry(0.11, 0.08), pick([0xb07a3a, 0x9a5a34, 0xc09a4a]), x + rand(-0.4, 0.4), 0.015, z + rand(-0.2, 0.2), { r: [-HALF, 0, rand(0, 3)] }));
  },
  pizza(o, x, z, k) {
    if (k % 4 === 0) for (let i = 0; i < 6; i++) o.push(bit(new THREE.ConeGeometry(0.05, 0.17, 3), pick([0x55752f, 0x47652a]), x + rand(-0.5, 0.5), 0.02, z + rand(-0.3, 0.3), { r: [HALF, 0, rand(0, 6)], s: [1, 1, 0.3] }));
    else if (k % 4 === 1) for (let i = 0; i < 4; i++) o.push(bit(pea(0.05), 0xb03a22, x + rand(-0.4, 0.4), 0.015, z + rand(-0.25, 0.25), { s: [1.2, 0.35, 0.8], r: [0, rand(0, 3), 0] }));
    else if (k % 4 === 2) o.push(bit(new THREE.TorusGeometry(0.2, 0.075, 5, 11), pick([0x2b2e33, 0x5b6b34]), x, 0.05, z, { r: [HALF, 0, 0] }));
    else o.push(bit(pea(rand(0.12, 0.26), 1), pick([0xf0dca0, 0xe8c878]), x, 0.01, z, { s: [1.5, 0.25, 0.9], r: [0, rand(0, 3), 0] }));
  },
  volcano(o, x, z, k) {
    if (k % 3) for (let i = 0; i < 3; i++) { const r = rand(0.05, 0.15); o.push(bit(pea(r), pick([0x2c2626, 0x4a3f3b, 0x5c4c44]), x + rand(-0.4, 0.4), r * 0.3, z + rand(-0.3, 0.3), { r: [0, rand(0, 3), 0], s: [1, 0.7, 1] })); }
    else o.push(bit(new THREE.CylinderGeometry(0.02, 0.05, 0.6, 5), 0x201a18, x, 0.05, z, { r: [HALF - 0.1, 0, rand(0, 3)] }), bit(new THREE.CylinderGeometry(0.01, 0.025, 0.3, 4), 0x201a18, x + 0.1, 0.12, z, { r: [0.5, 0, 0.6] }));
  },
  space(o, x, z, k) {
    if (k % 3 === 0) for (let i = 0; i < 6; i++) o.push(bit(puck(0.07, 0.01, 7), 0x5c5c68, x + i * 0.3, 0.004, z + (i % 2 ? 0.1 : -0.1), { s: [1.5, 1, 0.8] })); // somebody walked here
    else for (let i = 0; i < 3; i++) { const r = rand(0.05, 0.15); o.push(bit(pea(r), pick([0x9a9aa6, 0x74747f, 0x8a86a0]), x + rand(-0.4, 0.4), r * 0.35, z + rand(-0.3, 0.3), { r: [0, rand(0, 3), 0], s: [1, 0.75, 1] })); }
  },
};
LITTER.skate = (o, x, z, k) => { // stickers, flat cans, a wheel, chalk
  if (k % 3 === 0) o.push(bit(new THREE.PlaneGeometry(0.26, 0.2), pick([0xd0503c, 0xe8b92e, 0x2f8f88, 0xf0ece0]), x, 0.012, z, { r: [-HALF, 0, rand(0, 3)] }));
  else if (k % 3 === 1) o.push(bit(puck(0.055, 0.05, 9), pick([0xf0e6cf, 0xe8b92e]), x, 0.03, z));
  else o.push(bit(puck(0.05, 0.13, 7), pick([0xb8483c, 0x6a8a9a, 0xc8a04a]), x, 0.05, z, { r: [HALF, 0, rand(0, 3)] }));
};
LITTER.office = (...a) => officeLitter(bit, ...a); LITTER.market = (...a) => marketLitter(bit, ...a);
function strip(decor) { let o; if (LAWN[decor]) o = lawn(decor); else { o = []; for (let k = 0; k < 42; k++) LITTER[decor](o, rand(-HALF_W - 15, HALF_W + 15), rand(-0.65, 0.65), k); } return new THREE.Mesh(mergeGeometries(o), COVER); }
export function cover(decor) { const m = variant('cover ' + decor, 4, () => strip(decor)).clone(); m.receiveShadow = true; return m; }

// ---------------- Animals (and one fruit) that stand in for traffic ----------------
const NATURAL = { cow: 2.35, duck: 2.65, bananaCar: 2.9 };
const HERD = [
  { hide: 0xeeeae0, patch: 0x26262a, horns: 0 }, { hide: 0x8a4a2e, patch: 0xeee6d8, face: 0xeee6d8, belly: true, horns: 0.6 }, { hide: 0xb06a34, shaggy: true, horns: 1.6 }, { hide: 0xc09668, muzzle: 0x4a3a34, horns: 0.5 },
  { hide: 0x2a2829, belt: 0xeeeae0, horns: 0 }, { hide: 0xc8c2b4, patch: 0x8a5a3c, horns: 1.9 }, { hide: 0xeeeae0, patch: 0x9a5434, horns: 0.6 }, { hide: 0x5a3c2c, horns: 0.9, ring: true },
];
function cowModel(k) {
  const b = HERD[k % HERD.length], pose = ['stand', 'graze', 'walk', 'sit'][k % 4], g = group(), low = pose === 'sit' ? -0.38 : 0, seed = k * 1.7;
  const body = ball(0.5, b.hide, MATTE, 26, 18), p = body.geometry.attributes.position, q = body.geometry.attributes.color, c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) * 2, y = p.getY(i) * 2, z = p.getZ(i) * 2;
    const spot = b.patch && (b.belly ? y < -0.45 || (x > 0.6 && y > 0.3) : Math.sin(x * 4.2 + seed) + Math.sin(y * 3.4 + z * 2.6 + seed * 2) + Math.sin(z * 4 - x * 2 + seed) > 0.75);
    if (spot) c.set(b.patch).toArray(q.array, i * 3); else if (b.belt && Math.abs(x) < 0.3) c.set(b.belt).toArray(q.array, i * 3);
  }
  g.add(at(size(body, 1.72, 1.02, 0.98), -0.05, 0.98 + low, 0), at(size(ball(0.13, 0xd89a98), 1.2, 0.8, 1.1), -0.4, 0.52 + low, 0));
  const legC = b.belly ? b.patch : b.hide;
  [[-0.58, 0.24], [-0.58, -0.24], [0.5, 0.24], [0.5, -0.24]].forEach(([x, z], i) => {
    if (pose === 'sit') { g.add(at(pill(0.09, 0.4, legC, MATTE, 7), x + 0.2, 0.12, z * 1.7, 0, 0, HALF)); return; }
    const t = pose === 'walk' ? (i % 3 ? 0.35 : -0.35) : 0; g.add(at(tube(0.12, 0.085, 0.62, legC, MATTE, 8), x + t * 0.3, 0.4, z, 0, 0, t), at(tube(0.095, 0.1, 0.13, 0x33291f, MATTE, 8), x + t * 0.65, 0.065, z));
  });
  const head = group(), face = b.face ?? b.hide, dark = b.muzzle ?? 0xd8a49c; // the head, nose along +x
  head.add(size(ball(0.25, face, MATTE, 14, 10), 1.25, 1, 0.9), at(size(ball(0.17, dark, MATTE, 12, 8), 0.95, 0.85, 1.15), 0.3, -0.07, 0));
  for (const z of [-1, 1]) {
    head.add(at(ball(0.05, 0x17171a, GLOSS, 8, 6), 0.17, 0.1, z * 0.185), at(ball(0.022, 0x4a3030, MATTE, 5, 4), 0.45, -0.03, z * 0.07), at(size(ball(0.12, b.hide, MATTE, 8, 6), 0.5, 0.55, 1.4), -0.08, 0.08, z * 0.32, z * 0.3));
    if (b.horns) { const l = b.horns * 0.32; head.add(rod([-0.05, 0.2, z * 0.12], [-0.03, 0.26, z * (0.14 + l)], 0.045, 0xe0d4b8, MATTE, 7), at(cone(0.045, 0.2 + l * 0.4, 0xe0d4b8, MATTE, 7), 0, 0.33 + l * 0.2, z * (0.15 + l), z * 0.25)); }
  }
  if (b.shaggy) { for (let i = 0; i < 5; i++) head.add(at(size(ball(0.11, 0xc07a3e, MATTE, 7, 5), 0.9, 1.7, 0.7), 0.13, 0.13, (i - 2) * 0.085)); for (let i = 0; i < 12; i++) g.add(at(size(ball(0.16, i % 2 ? 0xa86030 : 0xb87238, MATTE, 7, 5), 1.1, 1.8, 0.6), -0.75 + (i % 6) * 0.28, 0.72 + low, i < 6 ? 0.4 : -0.4)); }
  if (b.ring) head.add(at(hoop(0.07, 0.016, 0xd8b048, PAINT, 5, 10), 0.46, -0.13, 0, 0, HALF));
  const [hx, hy, hz] = pose === 'graze' ? [1.12, 0.36, -0.75] : [1.02, 1.32 + low, -0.12];
  g.add(rod([0.62, 1.1 + low, 0], [hx - 0.12, hy, 0], 0.21, b.hide, MATTE, 9), at(head, hx, hy, 0, 0, 0, hz));
  if (k % 3 === 0) g.add(at(hoop(0.23, 0.035, 0x7a3a2a, MATTE, 5, 14), 0.86, (1.1 + low + hy) / 2, 0, 0, HALF, 0), at(tube(0.05, 0.085, 0.13, 0xc8a040, PAINT, 8), 0.93, (1.1 + low + hy) / 2 - 0.27, 0));
  g.add(rod([-0.86, 1.2 + low, 0], [-1.0, 0.62 + low, 0.05], 0.028, b.hide), at(ball(0.07, 0x3a2c24, MATTE, 6, 5), -1.0, 0.58 + low, 0.05));
  if (pose === 'graze') g.add(at(blob(0.13, 0x6f9a48, { detail: 1 }), 1.3, 0.1, 0));
  return g;
}
function duckModel(k) {
  const g = group(), c = [0xe6bf2a, 0xe6bf2a, 0xd8889c, 0xece8da, 0x6f9a86, 0x3a3d44][k % 6], bill = 0xd8762a;
  g.add(at(size(ball(0.9, c, GLOSS, 22, 14), 1.3, 0.8, 0.9), 0, 0.75, 0), at(ball(0.5, c, GLOSS, 18, 12), 0.7, 1.6, 0), at(size(ball(0.25, bill, GLOSS), 1.5, 0.42, 1), 1.18, 1.52, 0), at(size(ball(0.3, c, GLOSS), 1.1, 0.7, 0.8), -1.05, 1.12, 0, 0, 0, -0.6));
  for (const z of [-1, 1]) g.add(at(size(ball(0.45, c, GLOSS, 14, 10), 1.25, 0.62, 0.35), -0.15, 0.95, z * 0.75, 0, 0, 0.2), at(ball(0.1, 0xf4f1e8, GLOSS, 10, 8), 1.06, 1.76, z * 0.22), at(ball(0.055, 0x151517, GLOSS, 8, 6), 1.13, 1.77, z * 0.25));
  if (k % 6 === 0) for (const z of [-1, 1]) g.add(at(block(0.08, 0.05, 0.24, 0x3a2a14), 1.14, 1.92, z * 0.2, z * -0.45)); // cross
  if (k % 6 === 1) for (const z of [-1, 1]) g.add(at(slab(0.06, 0.2, 0.27, 0x151517, GLOSS, 0.02), 1.18, 1.76, z * 0.19), at(block(0.5, 0.05, 0.04, 0x151517), 0.95, 1.8, z * 0.47)); // sunglasses
  if (k % 6 === 2) g.add(at(hoop(0.45, 0.06, 0x8a4a86, MATTE, 6, 18), 0.72, 1.24, 0, HALF), at(ball(0.09, 0xd8b048, PAINT), 1.16, 1.18, 0)); // a collar
  if (k % 6 === 3) g.add(at(tube(0.3, 0.27, 0.18, 0xf0ede2), 0.66, 2.12, 0), at(tube(0.275, 0.275, 0.07, 0x2a4470), 0.66, 2.05, 0), at(ball(0.06, 0xb8402e), 0.66, 2.24, 0)); // a sailor
  if (k % 6 === 4) g.add(at(tube(0.24, 0.24, 0.42, 0x1f2024, GLOSS, 16), 0.64, 2.24, 0), at(tube(0.4, 0.4, 0.04, 0x1f2024, GLOSS, 18), 0.64, 2.05, 0)); // off to the opera
  if (k % 6 === 5) g.add(at(hoop(0.47, 0.09, 0xb8402e, MATTE, 7, 18), 0.72, 1.2, 0, HALF, 0.2), at(slab(0.35, 0.1, 0.16, 0xb8402e), 0.2, 1.15, 0.5, 0, 0.6, 0.2)); // a scarf
  return g;
}
function bananaModel(k) {
  const c = [0xe8c838, 0xd8c04a, 0x9fae4a, 0xe8c838][k % 4], tip = 0x5a4426, g = group(), b = group();
  b.add(at(hoop(1.4, 0.4, c, GLOSS, 9, 22, Math.PI * 0.62))); const end = Math.PI * 0.62;
  b.add(at(ball(0.4, c, GLOSS, 12, 8), 1.4, 0, 0), at(ball(0.4, c, GLOSS, 12, 8), Math.cos(end) * 1.4, Math.sin(end) * 1.4, 0), at(tube(0.1, 0.18, 0.5, tip, MATTE, 7), 1.42, -0.5, 0), at(ball(0.15, tip, MATTE, 8, 6), Math.cos(end) * 1.68 - 0.18, Math.sin(end) * 1.4 - 0.06, 0));
  b.rotation.z = Math.PI * 1.19; g.add(at(b, 0, 1.85, 0));
  if (k % 4 === 1) for (let i = 0; i < 7; i++) g.add(at(size(ball(0.12, 0x7a5a2c, MATTE, 7, 5), 1.4, 0.8, 0.3), rand(-0.7, 0.7), 0.5 + rand(-0.12, 0.2), i % 2 ? 0.37 : -0.37));
  if (k % 4 === 3) for (const z of [-0.4, 0.4]) g.add(at(size(ball(0.19, 0x3a68a4, GLOSS, 14, 8), 1.2, 0.85, 0.2), 0.1, 0.5, z), at(size(ball(0.11, 0xf0ece0, GLOSS, 10, 6), 1.2, 0.8, 0.25), 0.1, 0.5, z * 1.06));
  for (const x of [-0.7, 0.7]) for (const z of [-0.36, 0.36]) g.add(at(tube(0.24, 0.24, 0.16, 0x1a1a1c, MATTE, 14), x, 0.24, z, HALF), at(tube(0.13, 0.13, 0.18, 0xb8bcc2, PAINT, 8), x, 0.24, z, HALF));
  return g;
}
const turn = {}, order = key => (turn[key] = (turn[key] ?? -1) + 1);
export const cow = stocked('cow', 8, () => cowModel(order('cow')));
export const duck = stocked('duck', 6, () => duckModel(order('duck')));
export const bananaCar = stocked('bananaCar', 4, () => bananaModel(order('banana')));
const HERDABLE = new Map([[cow, 'cow'], [duck, 'duck'], [bananaCar, 'bananaCar']]);
// enough of them in a row to fill the space the real vehicle took up
export function standIn(factory, w) {
  const l = NATURAL[HERDABLE.get(factory)]; if (!l) return factory();
  const n = Math.max(1, Math.round(w / l)), g = group(), k = Math.min(1.25, Math.max(0.7, w / n / l));
  for (let i = 0; i < n; i++) { const o = factory(); o.scale.setScalar(k); o.position.x = (i - (n - 1) / 2) * w / n; g.add(o); }
  return g;
}

// ---------------- Buildings ----------------
const WALLS = [0xe0d4ba, 0xcfae92, 0xbcc6c8, 0xd9c890, 0xc2cbb2, 0xa86256, 0xd6cfc4, 0x9aa9b0], ROOFS = [0x8c4636, 0x55606e, 0x66483a, 0x70403e, 0x4c4a4c], TRIM = 0xece8de, STONE = 0x8d8880, DOORS = [0x7a322e, 0x355a4c, 0x34486a, 0x5a3e2a, 0xb08a3c];
const pane = (g, x, y, z, w = 0.66, h = 0.7, bars = true) => { g.add(at(block(w + 0.16, h + 0.16, 0.06, TRIM), x, y, z + 0.02), at(block(w, h, 0.05, 0, PANE), x, y, z + 0.04), at(block(w + 0.26, 0.07, 0.16, TRIM), x, y - h / 2 - 0.11, z + 0.06)); if (bars) g.add(at(block(0.05, h, 0.03, TRIM), x, y, z + 0.07)); };
const door = (g, x, z, c = pick(DOORS)) => g.add(at(block(0.84, 1.5, 0.06, TRIM), x, 0.85, z + 0.02), at(block(0.66, 1.36, 0.06, c), x, 0.8, z + 0.05), at(block(1.1, 0.14, 0.35, STONE), x, 0.07, z + 0.15), at(ball(0.04, 0xd8b048, PAINT, 6, 5), x + 0.24, 0.8, z + 0.09));
// a pitched roof with its ridge along x, standing on walls of height h
function pitched(g, x, w, h, D, rise, wall, roof) {
  g.add(at(shell([[-D / 2, 0], [D / 2, 0], [0, rise]], w, wall, MATTE, 0, 0), x, h, 0, 0, HALF));
  const slope = Math.hypot(D / 2 + 0.2, rise + 0.2), ang = Math.atan2(rise, D / 2);
  for (const k of [-1, 1]) g.add(at(slab(w + 0.4, 0.12, slope + 0.1, roof, MATTE, 0.02), x, h + rise / 2 + 0.02, k * (D / 4 + 0.04), k * ang));
}
const chimney = (g, x, y, c = 0x9a6250) => g.add(at(block(0.42, 1.1, 0.42, c), x, y, -0.2), at(block(0.52, 0.12, 0.52, STONE), x, y + 0.58, -0.2), at(tube(0.08, 0.1, 0.24, 0xb5704a, MATTE, 7), x - 0.1, y + 0.74, -0.2), at(tube(0.08, 0.1, 0.24, 0xb5704a, MATTE, 7), x + 0.12, y + 0.74, -0.2));
const D = 1.5, F = D / 2;
const HOMES = {
  // a little gabled house whose front faces the camera
  cottage: stocked('home cottage', 5, () => {
    const g = group(), w = rand(3.6, 5), two = order('storeys') % 2, h = two ? 3.4 : 2.1, wall = pick(WALLS), roof = pick(ROOFS), rise = rand(0.9, 1.3), dx = pick([-1, 0, 1]) * w * 0.27;
    g.add(at(block(w, h, D, wall), 0, h / 2, 0), at(block(w + 0.1, 0.25, D + 0.1, STONE), 0, 0.12, 0)); pitched(g, 0, w, h, D, rise, wall, roof); chimney(g, w * 0.28, h + rise * 0.85);
    door(g, dx, F); g.add(at(slab(1.2, 0.08, 0.45, roof, MATTE, 0.02), dx, 1.75, F + 0.2, 0.35));
    for (const x of [-w * 0.3, 0, w * 0.3]) { if (Math.abs(x - dx) > 0.8) { pane(g, x, 1.25, F); if (!two) g.add(at(block(0.8, 0.14, 0.16, 0x7a5a3c), x, 0.72, F + 0.1), at(blob(0.2, 0xc8647c, { detail: 1, flat: 0.5 }), x - 0.18, 0.84, F + 0.1), at(blob(0.2, 0xd8b04c, { detail: 1, flat: 0.5 }), x + 0.18, 0.84, F + 0.1)); } if (two) pane(g, x, 2.65, F); }
    return g;
  }),
  // front gable, with a garage that has never contained a car
  gable: stocked('home gable', 4, () => {
    const g = group(), wall = pick(WALLS), roof = pick(ROOFS), w = 2.6, h = 2.3, rise = 1.5;
    g.add(at(block(w, h, D, wall), -0.9, h / 2, 0), at(shell([[-w / 2, 0], [w / 2, 0], [0, rise]], D, wall, MATTE, 0, 0), -0.9, h, 0)); const ang = Math.atan2(rise, w / 2), l = Math.hypot(w / 2, rise) + 0.35;
    for (const k of [-1, 1]) g.add(at(slab(l, 0.12, D + 0.35, roof, MATTE, 0.02), -0.9 + k * (w / 4 + 0.08), h + rise / 2, 0, 0, 0, -k * ang));
    pane(g, -1.45, 1.2, F, 0.72, 0.8); pane(g, -0.9, 2.75, F, 0.6, 0.6); door(g, -0.35, F);
    g.add(at(block(2.3, 1.9, D - 0.2, wall), 1.5, 0.95, -0.05), at(slab(2.5, 0.14, D + 0.1, roof, MATTE, 0.02), 1.5, 1.95, 0)); for (let i = 0; i < 4; i++) g.add(at(block(1.7, 0.33, 0.05, i % 2 ? 0xdad5c8 : 0xe6e2d6), 1.5, 0.3 + i * 0.35, F - 0.13));
    return g;
  }),
  bungalow: stocked('home bungalow', 3, () => {
    const g = group(), wall = pick(WALLS), roof = pick(ROOFS), w = 5.4, h = 1.9;
    g.add(at(block(w, h, D, wall), 0, h / 2, 0), at(shell([[-w / 2 - 0.3, 0], [w / 2 + 0.3, 0], [w / 2 - 0.7, 0.85], [-w / 2 + 0.7, 0.85]], D + 0.3, roof, MATTE, 0.03, 0.05), 0, h, 0)); chimney(g, -1.5, h + 0.9); door(g, 0.3, F); pane(g, -1.5, 1.1, F, 1.5, 0.75); pane(g, 1.8, 1.15, F, 0.9, 0.7);
    g.add(at(slab(2.6, 0.1, 0.6, TRIM), 0.9, 1.75, F + 0.2)); for (const x of [-0.3, 2.1]) g.add(at(tube(0.05, 0.05, 1.7, TRIM, MATTE, 7), x, 0.85, F + 0.42));
    return g;
  }),
  terrace: stocked('home terrace', 4, () => {
    const g = group(), roof = pick(ROOFS), n = 3, w = 2.05, h = 3.3;
    for (let i = 0; i < n; i++) { const x = (i - 1) * w, wall = WALLS[(order('terrace') * 3) % WALLS.length]; g.add(at(block(w, h, D, wall), x, h / 2, 0)); pitched(g, x, w - 0.38, h, D, 0.95, wall, roof); door(g, x - 0.5, F, DOORS[(i + order('td')) % 5]); pane(g, x + 0.42, 1.2, F, 0.7, 0.85); pane(g, x - 0.45, 2.55, F, 0.5, 0.7); pane(g, x + 0.45, 2.55, F, 0.5, 0.7); chimney(g, x + w / 2 - 0.15, h + 0.85); }
    g.add(at(block(n * w + 0.05, 0.12, D + 0.06, TRIM), 0, 1.95, 0));
    return g;
  }),
  shop: stocked('home shop', 10, () => {
    const i = order('shop'), g = group(), wall = pick(WALLS), w = 3.8, h = 3.6, stripe = [0xb0503c, 0x4f7a62, 0x486a94, 0xc8963c][i % 4], name = SHOP_NAMES[i % SHOP_NAMES.length];
    g.add(at(block(w, h, D, wall), 0, h / 2, 0), at(block(w + 0.15, 0.2, D + 0.15, TRIM), 0, h, 0), at(block(w, 0.3, 0.2, wall), 0, h + 0.22, F - 0.1));
    g.add(at(block(w - 0.2, 1.5, 0.05, 0x3a3532), 0, 0.85, F + 0.01), at(block(2.2, 1.15, 0.05, 0, PANE), -0.6, 0.95, F + 0.04)); door(g, 1.25, F, stripe);
    g.add(at(block(w, 0.5, 0.14, stripe), 0, 1.98, F + 0.06), at(shopSign(name, w - 0.1, 0.46), 0, 1.98, F + 0.14));
    for (let k = 0; k < 7; k++) g.add(at(block(0.33, 0.04, 0.62, k % 2 ? 0xece6d8 : stripe), -1.6 + k * 0.33, 1.58, F + 0.3, 0.45));
    for (let k = 0; k < 4; k++) g.add(at(blob(0.13, pick([0xc8783a, 0x8a9a4a, 0xb8483c, 0xd8b85c]), { detail: 1 }), -1.3 + k * 0.45, 0.52, F + 0.16)); g.add(at(block(2, 0.1, 0.3, 0x8a6a48), -0.6, 0.38, F + 0.15));
    for (const x of [-1.2, 0, 1.2]) pane(g, x, 2.9, F, 0.6, 0.72);
    return g;
  }),
  flats: stocked('home flats', 3, () => {
    const g = group(), wall = pick([0xc2b8a6, 0xa86a58, 0xb0b6b4]), n = 3 + order('flats') % 2, w = 5, fh = 1.75;
    g.add(at(block(w, n * fh + 0.3, D, wall), 0, (n * fh + 0.3) / 2, 0), at(block(w + 0.2, 0.18, D + 0.2, TRIM), 0, n * fh + 0.35, 0), at(block(1, 0.7, 0.9, STONE), 1, n * fh + 0.75, -0.2)); door(g, 0, F);
    for (let f = 0; f < n; f++) for (const x of [-1.6, 1.6]) { const y = f * fh; pane(g, x, y + 1.15, F, 1.3, 0.85); if (f) { g.add(at(block(1.7, 0.1, 0.5, STONE), x, y + 0.42, F + 0.25), at(block(1.7, 0.04, 0.04, 0x3c4046), x, y + 0.9, F + 0.48)); for (let k = -4; k <= 4; k++) g.add(at(block(0.025, 0.45, 0.025, 0x3c4046), x + k * 0.2, y + 0.67, F + 0.48)); if ((f + (x > 0)) % 2) for (let k = 0; k < 3; k++) g.add(at(block(0.3, 0.36, 0.02, pick([0xb8483c, 0xece6d8, 0x5a7a9a, 0xc8a04a])), x - 0.45 + k * 0.42, y + 0.72, F + 0.52)); } }
    for (let f = 1; f < n; f++) pane(g, 0, f * fh + 1.15, F, 0.6, 0.6);
    return g;
  }),
  billboard: stocked('home billboard', 5, () => { const g = group(), i = order('board') * 3 + 4; for (const x of [-1.5, 1.5]) g.add(at(block(0.16, 2.2, 0.16, 0x5a5048), x, 1.1, 0)); g.add(at(slab(4.6, 2.4, 0.16, 0x4a4640), 0, 3.1, 0), at(adSign(i, 4.4, 2.2), 0, 3.1, 0.09), at(block(4.2, 0.08, 0.3, 0x5a5048), 0, 1.82, 0.2)); return g; }),
};
const FARM = {
  barn: stocked('farm barn', 3, () => {
    const g = group(), c = [0x8e3f34, 0x5a4a40, 0x6f7a6a][order('barn') % 3], w = 5, h = 2.4;
    g.add(at(block(w, h, 1.6, c), 0, h / 2, 0), at(shell([[-w / 2, 0], [w / 2, 0], [w * 0.36, 1.1], [0, 1.75], [-w * 0.36, 1.1]], 1.6, c, MATTE, 0, 0), 0, h, 0));
    for (const s of [-1, 1]) g.add(at(slab(1.4, 0.12, 1.85, 0x6c6a68, MATTE, 0.02), s * w * 0.445, h + 0.56, 0, 0, 0, -s * 1.0), at(slab(2.05, 0.12, 1.85, 0x6c6a68, MATTE, 0.02), s * w * 0.18, h + 1.47, 0, 0, 0, -s * 0.345));
    for (let x = -2.25; x <= 2.25; x += 0.45) g.add(at(block(0.03, h, 0.02, 0x2c1c18), x, h / 2, 0.805));
    for (const x of [-0.65, 0.65]) { g.add(at(block(1.24, 1.8, 0.06, c), x, 0.92, 0.84)); for (const [a, b, z] of [[1.24, 0.1, 0], [1.24, 0.1, 1.68], [1.24, 0.1, 0.84]]) g.add(at(block(a, b, 0.05, TRIM), x, 0.1 + z, 0.88)); for (const k of [-0.57, 0.57]) g.add(at(block(0.1, 1.8, 0.05, TRIM), x + k, 0.92, 0.88)); g.add(at(block(0.09, 1.4, 0.05, TRIM), x, 0.52, 0.88, 0, 0, 0.98), at(block(0.09, 1.4, 0.05, TRIM), x, 1.36, 0.88, 0, 0, -0.98)); }
    g.add(at(block(1, 0.8, 0.06, 0x241a16), 0, h + 0.75, 0.81), at(size(blob(0.42, 0xc8a452, { detail: 1 }), 1.1, 0.7, 0.5), 0, h + 0.55, 0.85)); return g;
  }),
  silo: stocked('farm silo', 2, () => { const g = group(), c = pick([0xa8adae, 0xb09a80]), h = rand(4, 5.2); g.add(at(tube(0.85, 0.85, h, c, GLOSS, 18), 0, h / 2, 0), at(size(ball(0.87, 0x7a8286, GLOSS, 18, 10), 1, 0.7, 1), 0, h, 0)); for (let y = 0.6; y < h; y += 0.7) g.add(at(tube(0.875, 0.875, 0.06, 0x7a8286, GLOSS, 18), 0, y, 0)); g.add(at(block(0.3, h, 0.04, 0x5a6064), 0.2, h / 2, 0.88)); return g; }),
  windmill: stocked('farm windmill', 2, () => { const g = group(at(tube(0.72, 1.0, 4.2, pick([0xe4dfd0, 0xa89a88]), MATTE, 10), 0, 2.1, 0), at(lathe([[0.82, 0], [0.7, 0.5], [0, 0.95]], 0x5c4a40, MATTE, 12), 0, 4.2, 0)); door(g, 0, 0.88); pane(g, 0, 2.6, 0.76, 0.45, 0.5); const a = rand(0, 1.5), s = group(); for (let i = 0; i < 4; i++) { const v = group(at(block(0.09, 2.5, 0.05, 0x5a4636), 0, 1.25, 0), at(block(0.5, 1.9, 0.02, 0xe8e2d0), 0.27, 1.5, 0)); for (let k = 0; k < 5; k++) v.add(at(block(0.52, 0.04, 0.035, 0x5a4636), 0.27, 0.65 + k * 0.43, 0)); v.rotation.z = a + i * HALF; s.add(v); } s.add(at(ball(0.15, 0x5a4636), 0, 0, 0.05)); g.add(at(s, 0, 4.1, 0.95)); return g; }),
  shed: stocked('farm shed', 2, () => { const g = group(), c = pick([0x7a8a76, 0x8a6a4c]); g.add(at(block(2.2, 1.6, 1.3, c), 0, 0.8, 0), at(slab(2.6, 0.1, 1.7, 0x6a6460, MATTE, 0.02), 0, 1.75, 0, 0.16)); for (let x = -1; x <= 1; x += 0.25) g.add(at(block(0.02, 1.6, 0.02, 0x3a3028), x, 0.8, 0.655)); g.add(at(block(0.75, 1.3, 0.05, 0x4c3a2c), -0.4, 0.68, 0.67)); pane(g, 0.6, 0.95, 0.65, 0.5, 0.45); g.add(rod([1.2, 0, 0.5], [0.95, 1.4, 0.7], 0.025, 0x8a6a48), at(block(0.35, 0.05, 0.05, 0x4a4e52), 0.95, 1.42, 0.7)); return g; }),
};

// ---- the city: three kinds of front, tiled over any shape of tower ----
let _fronts;
const fronts = () => _fronts ??= [
  ['#23262c', (x, r, c) => { x.fillStyle = Math.random() < 0.5 ? '#f3dfa0' : Math.random() < 0.3 ? '#8fa6b4' : '#3b4250'; x.fillRect(c * 32 + 7, r * 32 + 6, 18, 19); }, 0x9aa0aa],
  ['#8d8579', (x, r, c) => { if (!c) { x.fillStyle = '#28323c'; x.fillRect(0, r * 32 + 8, 128, 16); } if (Math.random() < 0.45) { x.fillStyle = '#f0dba0'; x.fillRect(c * 32 + 2, r * 32 + 9, 29, 14); } x.fillStyle = '#5f5a52'; x.fillRect(c * 32, r * 32 + 8, 2, 16); }, 0xd6cfc4],
  ['#7d4a3c', (x, r, c) => { if (!c) for (let k = 0; k < 6; k++) { x.fillStyle = k % 2 ? 'rgba(0,0,0,0.12)' : 'rgba(255,220,190,0.09)'; x.fillRect(0, r * 32 + k * 5.4, 128, 2.5); } x.fillStyle = '#d9d2c2'; x.fillRect(c * 32 + 8, r * 32 + 5, 16, 23); x.fillStyle = Math.random() < 0.45 ? '#f3dfa0' : '#39444e'; x.fillRect(c * 32 + 10, r * 32 + 7, 12, 19); x.fillStyle = '#d9d2c2'; x.fillRect(c * 32 + 10, r * 32 + 15, 12, 2); }, 0xffffff],
].map(([bg, draw, tone]) => {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, 128, 256);
  for (let r = 0; r < 8; r++) for (let k = 0; k < 4; k++) draw(x, r, k);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.32, roughness: 0.55, color: tone });
});
// a storey is 1.1 high and a window bay about 1.1 wide, whatever the building
function front(k, geo, w, h) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(w / 4.4 * 4)) / 4, uv.getY(i) * Math.round(h / 1.1) / 8); return new THREE.Mesh(geo, fronts()[k]); }
const tower = (k, w, h, d = 1.7) => front(k, new THREE.BoxGeometry(w, h, d), w, h), DARK = 0x3e4148;
const roofJunk = (g, x, y) => g.add(at(block(1.1, 0.7, 0.9, 0x6a6c70), x, y + 0.35, 0), at(tube(0.3, 0.3, 0.12, 0x4a4c50, MATTE, 10), x, y + 0.76, 0), at(tube(0.14, 0.14, 0.9, 0x8a8c90, GLOSS, 8), x + 1.0, y + 0.45, 0.2));
const mast = (g, x, y) => g.add(at(tube(0.05, 0.08, 4, DARK, MATTE, 6), x, y + 2, 0), at(ball(0.16, 0xff3030, LAMP), x, y + 4, 0));
const CITY = kinds('city ', 3, {
  slab() { const h = rand(14, 30), w = rand(5, 8), k = order('front') % 3; const g = group(at(tower(k, w, h), 0, h / 2, 0), at(block(w + 0.2, 0.4, 1.85, DARK), 0, h + 0.2, 0), at(block(w + 0.1, 1.5, 1.8, 0x5a5c62), 0, 0.75, 0)); roofJunk(g, -w * 0.2, h + 0.4); return g; },
  stepped() { const h = rand(12, 20), w = rand(6.5, 8.5), k = order('front') % 3, g = group(); let y = 0; for (const [s, t, d] of [[1, 1, 1.8], [0.72, 0.45, 1.65], [0.42, 0.35, 1.45]]) { const hh = h * t; g.add(at(tower(k, w * s, hh, d), 0, y + hh / 2, 0), at(block(w * s + 0.25, 0.35, d + 0.1, 0xc2bcae), 0, y + hh + 0.15, 0)); y += hh; } mast(g, 0, y); return g; },
  round() { const h = rand(16, 32), g = group(at(size(front(1, new THREE.CylinderGeometry(2.6, 2.6, h, 24, 1, true), 14, h), 1, 1, 0.36), 0, h / 2, 0)); g.add(at(size(tube(2.7, 2.7, 0.5, DARK, MATTE, 24), 1, 1, 0.36), 0, h + 0.2, 0), at(size(tube(1.4, 1.7, 1.4, 0x7a7f88, MATTE, 18), 1, 1, 0.4), 0, h + 1.1, 0)); return g; },
  wedge() { const h = rand(20, 36), w = rand(4.5, 6.5), g = group(at(tower(0, w, h), 0, h / 2, 0), at(shell([[-w / 2, 0], [w / 2, 0], [w / 2, w * 0.7]], 1.7, 0x4c5a68, GLOSS, 0, 0), 0, h, 0)); for (const x of [-w / 2, w / 2]) g.add(at(block(0.18, h, 1.85, 0xb8b4aa), x, h / 2, 0)); mast(g, w * 0.4, h + w * 0.62); return g; },
  tenement() { // walk-up, with a fire escape and a water tank
    const h = 7.7, w = 5.4, g = group(at(tower(2, w, h), 0, h / 2, 0), at(slab(w + 0.4, 0.45, 2, 0xb8a894), 0, h + 0.15, 0), at(block(w + 0.06, 1.5, 1.76, 0x4a3a34), 0, 0.75, 0), at(shopSign(SHOP_NAMES[(order('tenement') * 4 + 1) % 15], 3.4, 0.6), -0.7, 1.75, 0.9), at(block(3, 0.95, 0.04, 0, PANE), -0.8, 0.8, 0.89)); door(g, 1.7, 0.87);
    for (let f = 0; f < 4; f++) { const y = 2.6 + f * 1.25; g.add(at(block(1.7, 0.06, 0.4, 0x26282c), 1.3, y, 1.05), at(block(1.7, 0.04, 0.03, 0x26282c), 1.3, y + 0.42, 1.24)); if (f < 3) g.add(rod([0.6, y, 1.12], [1.9, y + 1.25, 1.12], 0.04, 0x26282c)); }
    for (const x of [-0.45, 0.45]) g.add(at(block(0.07, 0.9, 0.7, 0x5a4636), -1.3 + x, h + 0.8, 0)); g.add(at(tube(0.65, 0.65, 1.1, 0x8a6446, MATTE, 14), -1.3, h + 1.75, 0), at(cone(0.75, 0.5, 0x5a4a40, MATTE, 14), -1.3, h + 2.55, 0)); return g;
  },
  office() { const h = rand(8, 13), w = 8, i = order('office') % 3, g = group(at(tower(1, w, h, 1.5), 0, h / 2, -0.1), at(block(w + 0.3, 0.3, 1.8, 0xc2bcae), 0, h + 0.1, 0), at(block(w, 2, 1.7, 0x6f7378), 0, 1, 0), at(block(5.4, 1.4, 0.04, 0, PANE), 0, 0.85, 0.86), at(shopSign(['TOWN HALL-ISH', 'STEVE TOWER', 'OFFICES, PROBABLY'][i], 5.2, 1.3), 0, h + 1.2, 0.3), at(block(5.3, 1.4, 0.12, DARK), 0, h + 1.2, 0.22)); for (const x of [-3, 3]) g.add(at(block(0.3, h, 1.75, 0xc2bcae), x, h / 2, 0)); roofJunk(g, 3, h + 0.2); return g; },
});
const KIOSK = kinds('street ', 2, {
  shelter() { const g = group(at(slab(3.2, 0.12, 1.3, 0x4a5056), 0, 2.3, 0), at(block(3, 1.7, 0.05, 0, PANE), 0, 1.25, -0.5), at(slab(2.2, 0.08, 0.4, 0xa8763f), -0.3, 0.55, -0.25), at(adSign(order('shelter') * 5 + 2, 1.3, 0.65), 0.6, 1.25, -0.46)); for (const x of [-1.5, 1.5]) for (const z of [-0.5, 0.5]) g.add(at(block(0.08, 2.3, 0.08, 0x4a5056), x, 1.15, z)); return g; },
  streettree() { return group(at(slab(1.1, 0.3, 1.1, 0x8a8880, MATTE, 0.04), 0, 0.15, 0), at(tube(0.08, 0.12, 1.9, BARK, MATTE, 7), 0, 1.1, 0), at(blob(0.85, vary(0x68874c), { flat: 1.05 }), 0, 2.5, 0), at(blob(0.5, vary(0x68874c), { detail: 1 }), 0.45, 2.15, 0.2)); },
  stall() { const g = group(at(block(2.4, 0.9, 1, 0x4f6a7a), 0, 0.45, 0), at(block(2.5, 0.08, 1.1, 0xa8763f), 0, 0.93, 0), at(shopSign('SOUP', 1.6, 0.4), 0, 0.5, 0.51)); for (const x of [-1.15, 1.15]) g.add(at(tube(0.04, 0.04, 1.4, 0xd0ccc0, MATTE, 6), x, 1.6, 0)); for (let i = 0; i < 8; i++) g.add(at(block(0.33, 0.06, 1.5, i % 2 ? 0xe8e2d4 : 0xb5503c), -1.155 + i * 0.33, 2.35, 0, 0.12)); for (let i = 0; i < 3; i++) g.add(at(tube(0.2, 0.16, 0.26, 0xb8bcc0, PAINT, 12), -0.7 + i * 0.6, 1.1, 0)); return g; },
});

// ---------------- Stadium ----------------
const SHIRTS = [0xa83e38, 0x3a5f94, 0xd6d0c2, 0xc89c38, 0x4a7a5c, 0x44464e, 0xb8683a];
const stand = s => stocked('stands' + s, 6, () => { // rows of little people, in two halves that bounce out of step
  const k = order('stand' + s), g = group(), halves = [[], []], team = k % 3 === 2 ? pick(SHIRTS) : 0;
  for (let t = 0; t < 6; t++) {
    const h = 0.9 + t * 0.95, x = s * (16 + t * 2);
    g.add(at(block(2, h, LANE, t % 2 ? 0x8d9299 : 0x9da2a8), x, h / 2, 0));
    for (const z of [-0.66, 0, 0.66]) for (const dx of [-0.45, 0.45]) {
      if (Math.random() < 0.14) { if (Math.random() < 0.4) g.add(at(slab(0.35, 0.4, 0.35, pick([0x4a6a94, 0x9a4a3c]), MATTE, 0.03), x + dx, h + 0.2, z)); continue; }
      const half = pick(halves), px = x + dx + rand(-0.1, 0.1), pz = z + rand(-0.1, 0.1), shirt = team && Math.random() < 0.7 ? team : pick(SHIRTS), skin = pick([0xf1c27d, 0xe0ac69, 0x8d5524, 0xffdbac, 0x6a4326]), role = Math.random();
      half.push(bit(new THREE.CapsuleGeometry(0.17, 0.3, 2, 6), shirt, px, h + 0.3, pz), bit(new THREE.SphereGeometry(0.14, 6, 5), skin, px, h + 0.75, pz), bit(new THREE.SphereGeometry(0.146, 6, 2, 0, 6.3, 0, 1.4), role > 0.85 ? pick(SHIRTS) : pick([0x2a1c14, 0x5a3a20, 0x9a9488, 0xb08a4a]), px, h + 0.78, pz));
      if (role < 0.16) for (const a of [-1, 1]) half.push(bit(new THREE.CylinderGeometry(0.04, 0.05, 0.42, 5), skin, px + a * 0.2, h + 0.78, pz, { r: [0, 0, -a * 0.3] })); // arms up
      else if (role < 0.2) half.push(bit(new THREE.BoxGeometry(0.08, 0.5, 0.26), 0xd8a838, px, h + 1.05, pz + 0.2)); // foam finger
      else if (role < 0.23) half.push(bit(new THREE.CylinderGeometry(0.015, 0.015, 1.1, 4), 0xd0ccc0, px, h + 1.1, pz + 0.18), bit(new THREE.BoxGeometry(0.03, 0.32, 0.5), pick(SHIRTS), px, h + 1.5, pz + 0.42));
    }
  }
  if (k % 3 === 0) g.add(at(block(0.12, 0.8, LANE - 0.04, 0x33363c), s * 14.95, 0.4, 0), at(adSign(k * 3 + (s > 0 ? 1 : 7), LANE - 0.1, 0.76), s * 14.88, 0.4, 0, 0, -s * HALF)); // hoardings
  if (k % 3 === 1) { g.add(at(slab(9, 0.18, LANE, 0xb8bcc0, GLOSS, 0.02), s * 23.4, 8.6, 0, 0, 0, s * 0.12)); for (const x of [20, 27.4]) g.add(at(tube(0.09, 0.09, 6, 0x7a7f86, GLOSS, 7), s * x, 6, 0)); } // a roof for the good seats
  for (const half of halves) { const m = new THREE.Mesh(mergeGeometries(half), MATTE); m.castShadow = true; m.userData.live = m.userData.fans = true; g.add(m); }
  return g;
});
const STANDS = { [-1]: stand(-1), 1: stand(1) };
const TALLS = kinds('arena ', 1, {
  floodlight() { const g = group(at(tube(0.3, 0.4, 26, 0xb8bcc0, GLOSS), 0, 13, 0), at(block(5, 3, 0.5, 0x44484f), 0, 26.5, 0)); for (let a = -2; a <= 2; a++) for (const b of [-0.8, 0.5]) g.add(at(ball(0.4, 0xffffff, LAMP), a * 0.95, 26.6 + b, 0.3)); return g; },
  scoreboard() { const g = group(); for (const x of [-3, 3]) g.add(at(tube(0.22, 0.28, 13, 0x5a5f66), x, 6.5, 0)); g.add(at(slab(9, 5, 0.6, 0x24282e), 0, 14.5, 0), at(shopSign('HOME', 3.6, 0.9), -2.2, 16.1, 0.32), at(shopSign('PLEASE CLAP', 4.4, 1.1), 0, 12.9, 0.32)); for (const [x, on] of [[-3, [1, 1, 1, 1, 1, 1, 0]], [-1.6, [0, 1, 1, 0, 0, 0, 0]], [1.6, [1, 1, 1, 1, 1, 1, 0]], [3, [1, 1, 1, 1, 0, 0, 1]]]) [[0, 0.62, 0], [0.32, 0.31, 1], [0.32, -0.31, 1], [0, -0.62, 0], [-0.32, -0.31, 1], [-0.32, 0.31, 1], [0, 0, 0]].forEach(([dx, dy, v], i) => { if (on[i]) g.add(at(block(v ? 0.12 : 0.5, v ? 0.5 : 0.12, 0.05, 0xffb040, LAMP), x + dx, 14.6 + dy, 0.33)); }); return g; },
  flags() { const g = group(); [0xa83e38, 0xd8b048, 0x3a5f94].forEach((c, i) => { const x = (i - 1) * 2.4, f = new THREE.PlaneGeometry(2.1, 1.3, 8, 1), p = f.attributes.position; for (let j = 0; j < p.count; j++) p.setZ(j, Math.sin(p.getX(j) * 3 + i) * 0.16); g.add(at(tube(0.07, 0.1, 10, 0xd8d4c8, GLOSS, 8), x, 5, 0), at(ball(0.16, 0xd8b048, PAINT), x, 10.1, 0)); for (const back of [0, 1]) { const cl = f.clone(); if (back) { const n = cl.index.array; for (let j = 0; j < n.length; j += 3) [n[j], n[j + 1]] = [n[j + 1], n[j]]; } cl.computeVertexNormals(); g.add(at(new THREE.Mesh(tint(cl, c), MATTE), x + 1.1, 9.2, 0)); } }); return g; },
  blimp() { const g = group(at(size(ball(2.6, 0xc8c4b8, GLOSS, 24, 16), 1.9, 0.82, 0.82), 0, 24, 0), at(slab(1.7, 0.7, 0.8, 0x5a6470, GLOSS, 0.12), 0.3, 21.7, 0)); for (const a of [0, HALF, Math.PI, HALF * 3]) g.add(at(shell([[-1, 0], [0.7, 0], [0.1, 1.3], [-0.9, 1.4]], 0.12, 0xa83e38, GLOSS, 0.02, 0.1), -4.1, 24 + Math.cos(a) * 0.9, Math.sin(a) * 0.9, a)); g.add(at(adSign(5, 3.8, 1.8), 0.1, 24.1, 2.17)); return g; },
});

// ---------------- Volcano ----------------
const HOT = kinds('hot ', 2, {
  boulder() { return group(at(blob(1, 0x3c3231, { flat: 0.65, lump: 0.1 }), 0, 0.25, 0), at(blob(0.5, 0x2e2627, { detail: 1 }), 0.85, 0.1, 0.25)); },
  columns() { const g = group(); for (let i = 0; i < 11; i++) { const a = i * 2.4, r = Math.sqrt(i) * 0.3, h = 2.2 - r * 1.3 + rand(-0.3, 0.3); g.add(at(tube(0.29, 0.29, h, vary(0x443c3c, 0.3), MATTE, 6), Math.cos(a) * r, h / 2, Math.sin(a) * r * 0.8, 0, 0.2)); } return g; },
  deadtree() { const c = 0x2c2423, g = group(at(tube(0.08, 0.2, 2.1, c, MATTE, 7), 0, 1.05, 0, 0, 0, 0.08)); for (const [y, x, z, l] of [[1.2, 0.7, 0.1, 0.8], [1.55, -0.6, -0.1, 0.8], [1.9, 0.35, 0.2, 0.9], [1.95, -0.35, 0.1, 0.7]]) g.add(rod([-y * 0.07, y, 0], [x, y + l, z], 0.05, c, MATTE, 5), rod([x * 0.6, y + l * 0.6, z * 0.6], [x * 1.4, y + l * 0.75, z], 0.03, c, MATTE, 5)); return g; },
  vent() { return group(at(lathe([[1.15, 0], [0.62, 0.75], [0.42, 1.15], [0.3, 1.1], [0.26, 0.9]], 0x463a38, MATTE, 13), 0, 0, 0), at(tube(0.3, 0.3, 0.04, 0xff7a1c, LAMP, 12), 0, 0.96, 0), at(blob(0.4, 0x352b2b, { detail: 1 }), 0.95, 0.1, 0.35)); },
  bones() { const c = 0xd8ccb0, g = group(rod([-1.7, 0.75, 0], [1, 0.95, 0], 0.09, c)); for (let i = 0; i < 6; i++) g.add(at(hoop(0.85 - Math.abs(i - 2.5) * 0.09, 0.055, c, MATTE, 5, 12, Math.PI * 0.95), -1.35 + i * 0.42, 0.06, 0, 0, HALF)); g.add(at(size(ball(0.42, c, MATTE, 14, 10), 1.35, 0.85, 0.9), 1.55, 0.6, 0), at(size(ball(0.25, c), 1.6, 0.6, 1), 2.05, 0.42, 0)); for (const z of [-1, 1]) g.add(at(ball(0.13, 0x241c1a, MATTE, 8, 6), 1.72, 0.7, z * 0.3), at(cone(0.09, 0.5, c, MATTE, 7), 1.4, 1.05, z * 0.25, 0, 0, 0.5)); return g; },
  sign() { const i = order('hotsign') % 2, g = group(at(block(0.12, 1.7, 0.12, 0x4a3a30), 0, 0.85, 0), at(slab(2.3, 0.7, 0.1, 0x4a3a30), 0, 1.6, 0, 0, 0, 0.05), at(shopSign(['HOT GROUND', 'NO SWIMMING'][i], 2.2, 0.55), 0, 1.6, 0.06, 0, 0, 0.05)); return g; },
});
const volcano = stocked('volcano', 5, () => {
  const h = rand(18, 34), g = group(), c = pick([0x4a3836, 0x3c3034, 0x574038]), twin = order('volcano') % 3 === 1;
  const peak = (x, h, r) => { const m = lathe([[r, 0], [r * 0.62, h * 0.32], [r * 0.34, h * 0.7], [r * 0.2, h], [r * 0.14, h * 0.97], [r * 0.1, h * 0.9]], c, MATTE, 26), p = m.geometry.attributes.position, q = m.geometry.attributes.color; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.07 * Math.sin(a * 5) + 0.05 * Math.sin(a * 9 + 1), s = 0.75 + 0.4 * p.getY(i) / h; p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k); q.setXYZ(i, q.getX(i) * s, q.getY(i) * s, q.getZ(i) * s); } m.geometry.computeVertexNormals(); g.add(at(m, x, 0, 0, 0, Math.PI), at(size(ball(r * 0.155, 0xff7a1c, LAMP), 1, 0.45, 1), x, h * 0.975, 0)); for (const a of [1.2, 2.2]) { const pts = [[0.2, 1], [0.36, 0.7], [0.5, 0.48], [0.65, 0.31]].map(([k, y]) => [x + Math.cos(a + (1 - y) * 0.35) * r * k * 1.04, y * h, Math.sin(a + (1 - y) * 0.35) * r * k * 1.04]); for (let i = 0; i < 3; i++) g.add(rod(pts[i], pts[i + 1], r * 0.022 * (1.5 - i * 0.3), 0xff6a14, LAMP, 5)); } };
  peak(0, h, h * 0.85); if (twin) peak(h * 0.75, h * 0.6, h * 0.5);
  return g;
});

// ---------------- Space ----------------
const LUNAR = kinds('moon ', 2, {
  crater() { const g = group(), r = rand(1.1, 1.8); g.add(at(size(lathe([[r * 1.5, 0], [r * 1.12, 0.26], [r, 0.3], [r * 0.7, 0]], 0x74747f, MATTE, 22), 1, 1, 0.55), 0, 0, 0), at(size(tube(r * 0.72, r * 0.72, 0.02, 0x55555f, MATTE, 20), 1, 1, 0.55), 0, 0.01, 0)); return g; },
  rocks() { return group(at(blob(0.75, 0x80808c, { flat: 0.8, lump: 0.12 }), 0, 0.3, 0), at(blob(0.42, 0x6c6c78, { detail: 1 }), 0.8, 0.15, 0.2), at(blob(0.3, 0x8c8c98, { detail: 1 }), -0.75, 0.1, 0.3)); },
  lander() { const g = group(at(tube(0.85, 1, 0.8, 0xc09a48, PAINT, 8), 0, 1.15, 0), at(slab(1.3, 0.9, 1.2, 0xc8c8cc, MATTE, 0.16), 0, 1.95, 0), at(tube(0.3, 0.42, 0.35, 0x3a3c42, GLOSS), 0, 0.6, 0), at(size(ball(0.3, 0x26343e, GLOSS), 1, 1, 0.3), 0.25, 2.05, 0.6), at(tube(0.02, 0.02, 0.9, 0xc8c8cc), -0.4, 2.75, 0), at(ball(0.07, 0xc8483c), -0.4, 3.2, 0)); for (const [x, z] of [[1, 0.7], [-1, 0.7], [1, -0.7], [-1, -0.7]]) g.add(rod([x * 0.75, 1.15, z * 0.8], [x * 1.45, 0.08, z * 1.05], 0.05, 0xc8c8cc), at(tube(0.24, 0.24, 0.07, 0xc8c8cc, MATTE, 10), x * 1.45, 0.05, z * 1.05)); for (let i = 0; i < 5; i++) g.add(at(block(0.4, 0.04, 0.05, 0xc8c8cc), 0, 0.15 + i * 0.22, 1.0 - i * 0.02)); return g; },
  rover() { const g = group(at(slab(2.2, 0.2, 1.1, 0xb8b8be), 0, 0.62, 0), at(slab(0.5, 0.45, 0.8, 0xc09a48, PAINT), -0.75, 0.92, 0), at(slab(0.4, 0.12, 0.45, 0x44464e), 0.15, 0.8, 0.27), at(slab(0.4, 0.12, 0.45, 0x44464e), 0.15, 0.8, -0.27), at(tube(0.03, 0.03, 1, 0xb8b8be), 0.9, 1.2, 0), at(lathe([[0.02, 0], [0.32, 0.08], [0.42, 0.18], [0.3, 0.1], [0.02, 0.03]], 0xe0e0e4, GLOSS, 14), 0.9, 1.72, 0, 0.5)); for (const x of [-0.85, 0.85]) for (const z of [-0.65, 0.65]) g.add(at(tube(0.36, 0.36, 0.24, 0x5c5e66, MATTE, 14), x, 0.36, z, HALF), at(tube(0.2, 0.2, 0.26, 0xc8c8cc, PAINT, 8), x, 0.36, z, HALF)); g.add(at(block(0.05, 0.2, 0.4, 0xe8c23c), -1.12, 0.65, 0)); return g; },
  dome() { const g = group(at(size(ball(1.5, 0xb8c0c8, GLOSS, 20, 14), 1, 0.85, 0.62), 0, 0, 0), at(tube(1.56, 1.6, 0.25, 0x7a7d88, MATTE, 20))); g.children[1].scale.z = 0.62; g.children[1].position.y = 0.12; g.add(at(slab(0.9, 1.1, 0.7, 0x8a8d98, MATTE, 0.08), 0, 0.55, 0.75), at(block(0.6, 0.85, 0.04, 0x3a4456, GLOSS), 0, 0.5, 1.11), at(shopSign('MOON CAFE (SHUT)', 1.9, 0.46), 0, 1.42, 0.86)); for (const x of [-0.95, 0.95]) g.add(at(ball(0.17, 0xffe6a0, LAMP, 10, 8), x, 0.65, 0.68)); return g; },
  saucer() { // clamped
    const g = group(at(size(ball(1.6, 0x8a90a0, PAINT, 24, 12), 1, 0.27, 0.62), 0, 0.75, 0), at(size(ball(0.7, 0x7ac0a8, GLOSS, 16, 10), 1, 0.85, 0.85), 0, 1.02, 0)); for (let i = 0; i < 9; i++) { const a = i * 0.7; g.add(at(ball(0.1, i % 2 ? 0xe07a8a : 0xf0d890, LAMP, 7, 5), Math.cos(a) * 1.42, 0.7, Math.sin(a) * 0.86)); } for (const x of [-0.8, 0, 0.8]) g.add(rod([x * 0.8, 0.6, 0], [x * 1.3, 0, x ? 0.3 : -0.4], 0.05, 0x6a6e7a)); g.add(at(slab(0.5, 0.36, 0.3, 0xe0b83a, GLOSS), 1.05, 0.2, 0.6), at(shopSign('NO PARKING', 1.3, 0.32), 0.1, 0.36, 0.95), at(block(1.36, 0.38, 0.04, 0x5a5c66), 0.1, 0.36, 0.92)); return g; },
  sprouts() { const g = group(); for (const [x, z, h, c] of [[0, 0, 1.7, 0x6a8a9a], [0.5, 0.2, 1.1, 0x8a6a9a], [-0.45, 0.15, 1.3, 0x9a7a8a]]) { g.add(rod([x, 0, z], [x + 0.15, h, z], 0.06, 0x5c7a78), at(size(blob(0.3, c, { detail: 1, lump: 0.05 }, GLOSS), 1.1, 0.7, 1.1), x + 0.15, h, z), at(ball(0.1, 0xd8e6b0, LAMP, 8, 6), x + 0.2, h + 0.1, z + 0.24)); for (const s of [-1, 1]) g.add(at(size(ball(0.2, 0x5c7a78), 1.6, 0.25, 0.6), x + s * 0.2, h * 0.35, z, 0, 0, s * 0.5)); } return g; },
});
const planet = stocked('planet', 8, () => {
  const k = order('planet') % 8, g = group(), r = [12, 8, 16, 6, 14, 9, 11, 7][k], bands = [[0xb87a5a, 0xd8b088, 0x9a5c48], [0x5a86a8, 0x86a87a, 0xd0dce0], [0xc8a868, 0xe0cda0, 0xa88650], [0x9a9aa2, 0x7a7a84, 0xb0b0b8], [0x7a6aa0, 0xa898c0, 0x5c5088], [0x5c9a94, 0x88bab0, 0x467a78], [0xb05a48, 0x8a4236, 0xc87a60], [0xb8c4d0, 0xe0e6ea, 0x90a0b4]][k];
  const m = ball(r, 0, MATTE, 40, 28), p = m.geometry.attributes.position, q = m.geometry.attributes.color, c = new THREE.Color(), d = new THREE.Color(), gas = k % 2 === 0;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / r, y = p.getY(i) / r, z = p.getZ(i) / r, n = gas ? Math.sin(y * 13 + Math.sin(x * 4 + z * 3) * 0.5) : Math.sin(x * 3.1 + k) + Math.sin(y * 4.3 + z * 2) + Math.sin(z * 3.7 - x * 2); c.set(bands[0]).lerp(d.set(n > 0 ? bands[1] : bands[2]), Math.min(1, Math.abs(n) * (gas ? 0.9 : 1.4))).toArray(q.array, i * 3); }
  m.rotation.z = 0.3; g.add(m);
  if (k % 4 === 2) for (const [a, b, col] of [[1.45, 1.75, 0xc8b890], [1.8, 2.1, 0x9a8c70]]) for (const up of [1, -1]) g.add(at(new THREE.Mesh(tint(new THREE.RingGeometry(r * a, r * b, 48), col), MATTE), 0, 0, 0, -up * HALF + 0.35, 0.2 * up));
  if (k % 4 === 1) g.add(at(ball(r * 0.22, 0xa8a8b0, MATTE, 14, 10), r * 1.6, r * 0.5, 0));
  if (k === 3) for (let i = 0; i < 9; i++) { const v = new THREE.Vector3().randomDirection(); v.z = Math.abs(v.z); const o = tube(r * 0.16, r * 0.16, 0.2, 0x6c6c76, MATTE, 12); o.position.copy(v).multiplyScalar(r * 0.995); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v); g.add(o); }
  return g;
});

// ---------------- Pizza ----------------
const FOOD = kinds('food ', 1, {
  olive() { return group(at(hoop(1.2, 0.6, 0x2b2e33, GLOSS, 12, 24), 0, 0.8, 0, 1.25)); },
  greenolive() { return group(at(size(ball(1, 0x7d8a3c, GLOSS, 20, 14), 1.35, 1, 1), 0, 0.95, 0, 0, 0, 0.2), at(tube(0.3, 0.3, 0.1, 0xb5402c, GLOSS), 1.29, 1.22, 0, 0, 0, HALF + 0.2)); },
  mushroom() { return group(at(shell([[-0.4, 0], [0.4, 0], [0.32, 1.1], [1.45, 1.15], [1.3, 1.9], [0.6, 2.45], [-0.6, 2.45], [-1.3, 1.9], [-1.45, 1.15], [-0.32, 1.1]], 0.45, 0xdccdb0, MATTE, 0.08, 0.35), 0, 0.05, 0, 0, 0, 0.12), at(shell([[-1.05, 0], [1.05, 0], [0.7, 0.3], [-0.7, 0.3]], 0.47, 0x8a6c50, MATTE, 0.01, 0.1), -0.13, 1.28, 0, 0, 0, 0.12)); },
  basil() { const g = group(); for (const s of [-1, 0, 1]) g.add(at(size(blob(1.1, vary(0x4a7c38), { lump: 0.04, under: 0.7 }), 0.5, 1.35, 0.16), s * 0.85, 1.05, s * 0.1, 0, 0, s * -0.75)); return g; },
  pepperring() { const m = hoop(1.35, 0.24, [0x6a9a42, 0xb8402c, 0xd8a838][order('ring') % 3], GLOSS, 9, 40), p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + 0.12 * Math.sin(Math.atan2(p.getY(i), p.getX(i)) * 4); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i)); } m.geometry.computeVertexNormals(); return group(at(m, 0, 1.4, 0)); },
  pineapple() { return group(at(shell([[-0.55, 0], [0.55, 0], [1.4, 1.5], [0.9, 1.85], [-0.9, 1.85], [-1.4, 1.5]], 0.6, 0xdcb540, GLOSS, 0.08, 0.15), 0, 0.05, 0), at(shell([[-0.35, 0], [0.35, 0], [0.4, 0.3], [-0.4, 0.3]], 0.62, 0xeed890, MATTE, 0.02, 0.05), 0, 0.12, 0)); },
  tomato() { const g = group(at(tube(1.4, 1.4, 0.38, 0xa8382a, GLOSS, 26), 0, 1.35, 0, HALF - 0.15), at(tube(1.22, 1.22, 0.4, 0xc8583f, GLOSS, 26), 0, 1.35, 0, HALF - 0.15)); for (let i = 0; i < 5; i++) { const a = i * 1.257; g.add(at(size(ball(0.33, 0xd88a4a, GLOSS, 10, 7), 1, 1.35, 0.6), Math.cos(a) * 0.72, 1.35 + Math.sin(a) * 0.72, 0.12 - Math.sin(a) * 0.1, 0, 0, a - HALF)); } return g; },
  chilli() { const pts = [[-1.5, 0.5], [-0.8, 0.28], [0, 0.35], [0.8, 0.75], [1.4, 1.35]], g = group(); for (let i = 0; i < 4; i++) g.add(rod([...pts[i], 0], [...pts[i + 1], 0], [0.3, 0.28, 0.22, 0.13][i], 0xb0332a, GLOSS, 10), at(ball([0.31, 0.29, 0.25, 0.17][i], 0xb0332a, GLOSS, 10, 8), ...pts[i], 0)); g.add(at(cone(0.14, 0.3, 0xb0332a, GLOSS), 1.5, 1.47, 0, 0, 0, -0.75), rod([-1.6, 0.55, 0], [-2, 1.0, 0], 0.09, 0x5a7a34), at(ball(0.3, 0x5a7a34, GLOSS, 10, 6), -1.62, 0.54, 0)); return g; },
  anchovy() { const g = group(at(size(ball(0.5, 0x7a8790, PAINT, 18, 12), 2.7, 0.95, 0.5), 0, 0.62, 0), at(shell([[-0.1, 0], [-0.75, 0.55], [-0.55, 0], [-0.75, -0.55]], 0.1, 0x66727c, GLOSS, 0.02, 0.06), -1.2, 0.62, 0), at(shell([[-0.35, 0], [0.35, 0], [-0.15, 0.4]], 0.08, 0x66727c, GLOSS, 0.02, 0.06), 0, 1.02, 0)); for (const z of [-1, 1]) g.add(at(ball(0.13, 0xeae6da, GLOSS, 10, 8), 0.98, 0.72, z * 0.16), at(ball(0.07, 0x17171a, GLOSS, 8, 6), 1.03, 0.73, z * 0.24)); return g; },
  mozzarella() { return group(at(blob(1.15, 0xefe7d2, { flat: 0.72, lump: 0.05, under: 0.8 }, GLOSS), 0, 0.65, 0), at(blob(0.6, 0xf2ebda, { flat: 0.6, lump: 0.05, under: 0.8 }, GLOSS), 1.15, 0.25, 0.15), at(size(blob(1.4, 0xe6cf92, { flat: 0.12, detail: 2, lump: 0.05 }), 1.2, 1, 0.65), 0.2, 0.02, 0)); },
  cheese() { const g = group(at(shell([[-1.4, 0], [1.4, 0], [1.4, 1.1], [-1.3, 1.6]], 1.1, 0xd8ac48, MATTE, 0.06, 0.08), 0, 0.05, 0)); for (const [x, y, r] of [[-0.8, 0.8, 0.26], [0.1, 0.5, 0.18], [0.7, 0.8, 0.22], [-0.2, 1.1, 0.13], [-1, 0.3, 0.12]]) g.add(at(tube(r, r, 1.12, 0xa87c2c, MATTE, 14), x, y, 0, HALF)); return g; },
  onion() { const g = group(); for (const [r, c] of [[1.3, 0x8a4a78], [1.02, 0xd8c0d0], [0.74, 0x9a5c88], [0.46, 0xe0ccd8]]) g.add(at(hoop(r, 0.13, c, GLOSS, 7, 26), 0, 1.4, 0)); return g; },
  fork() { const c = 0xc4c8cc, g = group(at(shell([[-0.14, 0], [0.14, 0], [0.22, 2.4], [-0.22, 2.4]], 0.12, c, PAINT, 0.03, 0.05), 0, 2.4, 0), at(slab(0.95, 0.7, 0.13, c, PAINT, 0.05), 0, 2.1, 0)); for (let i = 0; i < 4; i++) g.add(at(slab(0.13, 1.9, 0.1, c, PAINT, 0.03), -0.4 + i * 0.267, 0.95, 0)); g.rotation.z = 0.14; return group(g); },
  crouton() { return group(at(slab(1.5, 1.5, 1.3, 0xc0843f, MATTE, 0.14), 0, 0.72, 0, 0, 0.35, 0.12), at(slab(1.2, 1.2, 1.34, 0xe0bd80, MATTE, 0.1), 0, 0.72, 0.02, 0, 0.35, 0.12), at(blob(0.3, 0x4a7c38, { detail: 1, flat: 0.3 }), 0.1, 1.5, 0.1)); },
});

// ---------------- Things to stand on ----------------
const BOATS = {
  log(len) { const c = pick([0x5f4532, 0x6d5038, 0x54443a]), g = group(at(tube(0.42, 0.4, len, c, MATTE, 11), 0, 0.05, 0, 0, 0, HALF)); for (const s of [-1, 1]) g.add(at(tube(0.36, 0.36, 0.03, 0xb89462, MATTE, 11), s * len / 2, 0.05, 0, 0, 0, HALF), at(tube(0.2, 0.2, 0.035, 0x9a7648, MATTE, 11), s * len / 2, 0.05, 0, 0, 0, HALF)); if (order('log') % 2) g.add(at(blob(0.42, 0x6d8c48, { detail: 1, flat: 0.28 }), len * 0.2, 0.42, 0.05), at(blob(0.3, 0x7d9a50, { detail: 1, flat: 0.28 }), -len * 0.18, 0.43, -0.1)); else g.add(at(tube(0.08, 0.1, 0.35, c, MATTE, 7), -len * 0.25, 0.42, 0.28, 0.6)); return g; },
  raft(len) { const g = group(); for (let i = 0; i < 4; i++) g.add(at(tube(0.2, 0.2, len - (i % 2) * 0.12, i % 2 ? 0x8a6844 : 0x7a5a3c, MATTE, 9), 0, 0.2, -0.6 + i * 0.4, 0, 0, HALF)); for (const x of [-len * 0.34, len * 0.34]) g.add(at(block(0.13, 0.1, 1.6, 0xb09468), x, 0.4, 0)); return g; },
  punt(len) { return group(at(shell([[-len / 2 + 0.3, -0.1], [len / 2 - 0.3, -0.1], [len / 2 - 0.05, 0.36], [-len / 2 + 0.05, 0.36]], 1.25, pick([0x4f7268, 0x9a4a3a, 0x4a6484]), GLOSS, 0.05, 0.08), 0, 0, 0), at(slab(len - 0.55, 0.06, 1.0, 0xb09468, MATTE, 0.02), 0, 0.4, 0), at(block(0.2, 0.08, 1.05, 0x7a5a3c), -len * 0.25, 0.46, 0), at(block(0.2, 0.08, 1.05, 0x7a5a3c), len * 0.25, 0.46, 0)); },
  lilies(len) { const g = group(), n = Math.max(2, Math.round(len / 1.5)), r = len / n / 2; for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * r * 2; g.add(at(size(new THREE.Mesh(tint(new THREE.CylinderGeometry(1, 0.94, 0.1, 17, 1, false, 0.25, 5.8), i % 2 ? 0x5a8a48 : 0x6b984e), MATTE), r * 1.02, 1, 0.85), x, 0.3, 0, 0, i * 2), at(size(hoop(0.95, 0.045, 0x86a85c, MATTE, 4, 16), r, 0.85, 1), x, 0.35, 0, HALF)); if (i % 2 === 0) for (let k = 0; k < 6; k++) g.add(at(size(ball(0.12, k % 2 ? 0xe4b8c4 : 0xeed4da, MATTE, 5, 4), 1.5, 0.6, 0.7), x + 0.25 + Math.cos(k * 1.047) * 0.13, 0.42, 0.35 + Math.sin(k * 1.047) * 0.13, 0, -k * 1.047, 0.5)); } return g; },
};
export function floater() { const i = order('floater'), len = 2.7 + (i * 7 % 15) * 0.13, k = ['log', 'lilies', 'log', 'raft', 'punt'][i % 5]; return { mesh: BOATS[k](len), w: len, h: 0.5, d: k === 'log' ? 0.9 : 1.3 }; }
export function lavaRock() {
  const i = order('lavarock'), len = 2.2 + (i % 4) * 0.42, g = group();
  if (i % 3 === 0) g.add(at(size(blob(1, 0x3a3234, { flat: 1, lump: 0.05 }), len / 2, 0.36, 0.85)));
  else if (i % 3 === 1) { const n = Math.round(len / 0.72); for (let a = 0; a < n; a++) for (let b = 0; b < 2; b++) g.add(at(tube(0.43, 0.43, 0.6, vary(0x40383a, 0.25), MATTE, 6), (a - (n - 1) / 2) * (len - 0.86) / (n - 1), 0.06 + ((a + b) % 2) * 0.05, b ? 0.4 : -0.4)); }
  else { g.add(at(shell([[-len / 2 + 0.05, 0], [-len * 0.3, -0.75], [len * 0.25, -0.8], [len / 2 - 0.05, -0.2], [len * 0.36, 0.7], [-len * 0.25, 0.78]], 0.5, 0x483c3a, MATTE, 0.05, 0.12), 0, 0.12, 0, -HALF)); for (const [x, z, a] of [[-0.3, 0.1, 0.5], [0.4, -0.2, -0.7], [0.1, 0.4, 1.8]]) g.add(at(block(0.8, 0.02, 0.05, 0xe06a1c, LAMP), x * (i % 2 ? 1 : -0.8), 0.375, z, 0, a + i)); }
  return { mesh: g, w: len, h: 0.4 };
}
export function slice() {
  const i = order('float food'), len = 2.1 + (i % 4) * 0.6, kind = i % 4, g = group(), n = len > 3.1 ? 2 : 1, R = 1.0;
  const [rim, top] = [[0x7e261c, 0xa83c2c], [0xa8382a, 0xc8583f], [0x5c2a26, 0x8a4038], [0xc89858, 0xe8d6a0]][kind]; // pepperoni, tomato, salami, a cracker
  for (let j = 0; j < n; j++) {
    const x = n === 1 ? 0 : (j - 0.5) * (len - R * 2), k = n === 1 ? len / 2 / R : 1, sc = o => size(o, k, 1, 1);
    g.add(at(sc(tube(R, R * 0.95, 0.3, rim, GLOSS, 26)), x, 0.2, 0), at(sc(tube(R * 0.88, R * 0.88, 0.32, top, GLOSS, 26)), x, 0.22, 0));
    if (kind === 1) for (let m = 0; m < 5; m++) { const a = m * 1.257; g.add(at(size(ball(0.2, 0xd88a4a, GLOSS, 8, 5), 1.5, 0.3, 0.9), x + Math.cos(a) * 0.52 * k, 0.37, Math.sin(a) * 0.52, 0, -a)); }
    else for (let m = 0; m < (kind === 2 ? 10 : 6); m++) { const a = m * 2.4, r = 0.16 + (m % 5) * 0.14; g.add(at(tube(kind === 2 ? 0.055 : 0.09, 0.09, 0.02, [0xd08068, 0, 0xd8b0a0, 0xa87840][kind], MATTE, 6), x + Math.cos(a) * r * k, 0.39, Math.sin(a) * r)); }
  }
  return { mesh: g, w: len, h: 0.4 };
}

// ---------------- Trains: whatever is on the line today ----------------
export function train(dir) {
  const g = group(), len = 16, k = order('train' + dir) % 4, L = len / 2, bogies = (...xs) => { for (const x of xs) { g.add(at(block(2.2, 0.35, 1.3, 0x2a2c30), x, 0.5, 0)); for (const dx of [-0.65, 0.65]) g.add(at(tube(0.36, 0.36, 1.5, 0x3c3f44, MATTE, 12), x + dx, 0.38, 0, HALF)); } };
  const nose = (x, y) => g.add(at(ball(0.18, 0xffffc0, LAMP), dir * x, y, 0.45), at(ball(0.18, 0xffffc0, LAMP), dir * x, y, -0.45));
  if (k < 2) { // carriages: a silver commuter, or a stubby old tube
    const old = k === 1, body = old ? 0xa03a32 : 0xb8bec4, n = 3, w = (len - 0.4) / n;
    for (let i = 0; i < n; i++) {
      const x = (i - 1) * (w + 0.15), end = i === (dir > 0 ? 2 : 0) ? dir : 0, x0 = x - w / 2, x1 = x + w / 2, top = old ? 2.55 : 2.75;
      g.add(shell([[x0, 0.65], [x1, 0.65], [x1 + (end > 0 && !old ? 0.1 : 0), 1.4], [x1 - (end > 0 ? 0.7 : 0), top], [x0 + (end < 0 ? 0.7 : 0), top], [x0 - (end < 0 && !old ? 0.1 : 0), 1.4]], 1.75, body, PAINT, 0.1, 0.35), at(slab(w - 0.4, 0.14, 1.79, old ? 0xe6dfcc : 0xc8483c, GLOSS, 0.02), x, 1.12, 0));
      for (let j = 0; j < 4; j++) { const wx = x0 + w * (j + 0.5) / 4; if (j === 1) g.add(at(slab(0.75, 1.55, 1.79, old ? 0x7a2a26 : 0x9aa2aa, GLOSS, 0.02), wx, 1.55, 0), at(slab(0.5, 0.6, 1.81, 0, GLASS, 0.01), wx, 1.95, 0)); else g.add(at(slab(old ? 0.7 : 0.95, 0.62, 1.79, 0, GLASS, 0.02), wx, 1.9, 0)); }
      if (old) g.add(at(slab(w - 0.5, 0.16, 0.9, 0x5a5c60), x, 2.7, 0)); bogies(x - 1.5, x + 1.5);
    }
    nose(L - 0.02, 1.0); g.add(at(slab(0.1, 0.55, 1.35, 0, GLASS, 0.02), dir * (L - 0.33), 2.0, 0, 0, 0, dir * 0.45));
  } else if (k === 2) { // freight: an engine pushing its luck
    const c = pick([0x3f6a5c, 0xb87a2c]);
    g.add(shell([[L - 4.6, 0.7], [L - 0.05, 0.7], [L - 0.05, 1.6], [L - 1.0, 1.75], [L - 1.25, 2.7], [L - 2.6, 2.7], [L - 2.7, 2.2], [L - 4.6, 2.2]].map(([x, y]) => [x * dir, y]), 1.7, c, GLOSS, 0.08, 0.12), at(slab(0.8, 0.5, 1.74, 0, GLASS, 0.02), dir * (L - 1.9), 2.25, 0), at(block(0.06, 0.5, 1.7, 0xd8b83a), dir * L, 0.75, 0)); bogies(dir * (L - 1.3), dir * (L - 3.5));
    [[0x9a4a3c, 0], [0x4a6a8a, 1], [0xb0893c, 2]].forEach(([col, i]) => { const x = dir * (L - 6.5 - i * 3.75); g.add(at(block(3.5, 0.2, 1.7, 0x33363a), x, 0.78, 0), at(slab(3.4, 1.75, 1.75, col, GLOSS, 0.03), x, 1.78, 0)); for (let j = 0; j < 11; j++) g.add(at(block(0.09, 1.55, 1.81, col, GLOSS), x - 1.5 + j * 0.3, 1.78, 0)); bogies(x); if (i !== 1) for (const s of [-1, 1]) g.add(at(adSign(i * 4 + 12, 2.1, 1.05), x, 1.8, s * 0.915, 0, s < 0 ? Math.PI : 0)); });
    nose(L, 1.25);
  } else { // steam, running about a century late
    const c = 0x33543f; g.add(at(tube(0.68, 0.68, 4.2, c, GLOSS, 18), dir * (L - 2.7), 1.6, 0, 0, 0, HALF), at(tube(0.6, 0.6, 0.12, 0x22242a, GLOSS, 18), dir * (L - 0.56), 1.6, 0, 0, 0, HALF), at(tube(0.24, 0.17, 0.75, 0x22242a, GLOSS, 12), dir * (L - 1.2), 2.5, 0), at(ball(0.28, 0xc8a040, PAINT), dir * (L - 2.8), 2.28, 0), at(slab(1.6, 1.95, 1.75, c, GLOSS, 0.05), dir * (L - 5.5), 1.75, 0), at(slab(2, 0.12, 1.95, 0x22242a), dir * (L - 5.5), 2.76, 0), at(block(0.7, 0.55, 1.79, 0, GLASS), dir * (L - 5.5), 2.2, 0), at(block(5.9, 0.16, 1.5, 0xa03a32), dir * (L - 3.4), 0.85, 0), at(block(0.2, 0.4, 1.7, 0xa03a32), dir * (L - 0.12), 0.75, 0));
    for (const x of [1.4, 2.5, 3.6, 4.7]) g.add(at(tube(0.44, 0.44, 1.55, 0xa03a32, GLOSS, 14), dir * (L - x), 0.46, 0, HALF)); for (let i = 0; i < 3; i++) g.add(at(hoop(0.69, 0.03, 0xc8a040, PAINT, 5, 18), dir * (L - 1.5 - i * 1.1), 1.6, 0, 0, HALF));
    g.add(at(slab(2.2, 1.2, 1.6, c, GLOSS), dir * (L - 7.6), 1.4, 0), at(blob(0.8, 0x222226, { flat: 0.4 }), dir * (L - 7.6), 1.98, 0)); bogies(dir * (L - 7.6)); const x = dir * (L - 12.5), W = 6.9;
    g.add(at(slab(W, 1.75, 1.7, 0x7a3a30, GLOSS), x, 1.65, 0), at(slab(W, 0.6, 1.73, 0xe0d6bc, GLOSS, 0.03), x, 2.05, 0), at(slab(W + 0.1, 0.2, 1.85, 0x55585c, MATTE, 0.06), x, 2.6, 0)); for (let j = 0; j < 7; j++) g.add(at(slab(0.62, 0.5, 1.76, 0, GLASS, 0.02), x - W / 2 + 0.65 + j * 0.93, 2.06, 0)); bogies(x - 2.2, x + 2.2); nose(L - 0.1, 1.05);
  }
  return { mesh: g, w: len, h: 2.8, d: 2, mass: 99, hp: Infinity };
}

// ---------------- Cyclists ----------------
const KIT = [0x2c4670, 0x963c36, 0x3c5c4a, 0xd6d2c6, 0x2a2a2e, 0xc0983a, 0x7a5a86, 0xc8743a];
export function cyclist(dir) {
  const i = order('cyclist' + dir), kind = ['road', 'upright', 'road', 'penny', 'tandem', 'cargo'][i % 6], g = group(), frame = pick([0x26282c, 0xb8bcc2, 0x8e3630, 0x3f6a7a]), kit = KIT[(i * 3 + (dir > 0 ? 1 : 0)) % KIT.length];
  const wheel = (x, r, y = r) => { g.add(at(hoop(r - 0.035, 0.035, 0x1a1a1c, MATTE, 5, 22), x, y, 0)); for (let k = 0; k < 3; k++) g.add(at(block(0.012, r * 1.9, 0.012, 0x9a9ea4), x, y, 0, 0, 0, k * 1.047)); };
  // seat, pedals and handlebars are all it takes to place a rider
  const rider = (sx, sy, px, py, hx, hy, kit, hat = 1) => {
    const skin = pick([0xe0b090, 0x8d5524, 0xc68642]), shX = sx + (hx - sx) * 0.52, shY = Math.max(sy + 0.42, hy + 0.12);
    g.add(rod([sx, sy + 0.05, 0], [shX, shY, 0], 0.16, kit, MATTE, 9), at(ball(0.17, kit, MATTE, 10, 7), shX, shY, 0), at(ball(0.18, 0x26282c, MATTE, 10, 7), sx, sy + 0.05, 0), at(ball(0.15, skin, MATTE, 12, 9), shX + 0.14, shY + 0.3, 0));
    if (hat) g.add(at(size(ball(0.18, hat === 2 ? 0x2a2a2e : kit, GLOSS, 12, 8), 1.35, 0.68, 1), shX + 0.12, shY + 0.4, 0)); else g.add(at(tube(0.15, 0.16, 0.24, 0x222226, MATTE, 12), shX + 0.12, shY + 0.52, 0), at(tube(0.26, 0.26, 0.03, 0x222226, MATTE, 14), shX + 0.12, shY + 0.41, 0));
    [-1, 1].forEach(s => { const foot = [px + s * 0.13, py - s * 0.12, s * 0.12], knee = [(sx + foot[0]) / 2 + 0.24, (sy + foot[1]) / 2 + 0.08, s * 0.13]; g.add(rod([sx, sy, s * 0.09], knee, 0.075, 0x26282c), rod(knee, foot, 0.055, skin), at(slab(0.24, 0.08, 0.1, 0xe0dccf, MATTE, 0.02), foot[0] + 0.05, foot[1], foot[2]), rod([shX, shY - 0.03, s * 0.17], [hx, hy, s * 0.2], 0.05, skin)); });
  };
  let w = 2, h = 1.6;
  if (kind === 'penny') { wheel(0.28, 0.72); wheel(-0.68, 0.24); g.add(at(hoop(0.86, 0.035, frame, GLOSS, 5, 12, 1.75), 0.28, 0.72, 0, 0, 0, 1.45), rod([-0.58, 0.8, 0], [-0.68, 0.24, 0], 0.035, frame), at(block(0.3, 0.06, 0.16, 0x4a3426), 0.05, 1.56, 0), rod([0.42, 1.5, 0], [0.45, 1.85, 0], 0.03, frame)); rider(0.05, 1.56, 0.3, 0.75, 0.45, 1.85, 0x4a4450, 0); h = 2.3; }
  else if (kind === 'tandem') { w = 2.6; for (const x of [-0.95, 0.95]) wheel(x, 0.42); for (const [a, b] of [[[-0.95, 0.42, 0], [-0.55, 0.95, 0]], [[-0.55, 0.95, 0], [0.8, 0.98, 0]], [[-0.4, 0.38, 0], [0.4, 0.38, 0]], [[0.8, 1.1, 0], [0.95, 0.42, 0]], [[0.25, 0.95, 0], [0.4, 0.38, 0]], [[-0.55, 0.95, 0], [-0.4, 0.38, 0]], [[0.4, 0.38, 0], [0.82, 0.95, 0]]]) g.add(rod(a, b, 0.032, frame, GLOSS)); rider(-0.6, 0.98, -0.4, 0.38, -0.02, 1.15, kit); rider(0.22, 0.98, 0.4, 0.38, 0.8, 1.15, KIT[(i * 3 + 3) % KIT.length]); }
  else {
    const up = kind !== 'road'; for (const x of [-0.6, 0.6]) wheel(x, x > 0 && kind === 'cargo' ? 0.3 : 0.42);
    for (const [a, b] of [[[-0.6, 0.42, 0], [-0.22, 0.9, 0]], [[-0.22, 0.9, 0], [0.42, 0.92, 0]], [[-0.22, 0.92, 0], [-0.05, 0.36, 0]], [[-0.05, 0.36, 0], [0.45, 0.88, 0]], [[-0.6, 0.42, 0], [-0.05, 0.36, 0]], [[0.42, up ? 1.2 : 1, 0], [0.6, 0.42, 0]]]) g.add(rod(a, b, 0.032, frame, GLOSS));
    g.add(at(block(0.26, 0.05, 0.14, 0x26282c), -0.24, 0.96, 0), at(block(0.05, 0.04, 0.44, 0x26282c), 0.45, up ? 1.2 : 1, 0)); rider(-0.24, 0.98, -0.05, 0.36, 0.45, up ? 1.2 : 1, kit, up ? 2 : 1);
    if (kind === 'cargo') { g.add(at(slab(0.55, 0.32, 0.5, 0x9a7448, MATTE, 0.02), 0.75, 0.82, 0)); for (let k = 0; k < 3; k++) g.add(at(pill(0.05, 0.55, 0xc8924a, MATTE, 7), 0.68 + k * 0.08, 1.1, -0.12 + k * 0.12, 0, 0, 0.2 - k * 0.2)); }
    if (kind === 'upright') g.add(at(slab(0.34, 0.24, 0.3, 0x7a5a3c), -0.68, 0.98, 0));
  }
  if (dir < 0) { g.rotation.y = Math.PI; }
  return { mesh: group(g), w, h, d: 0.8, mass: 0.6, hp: 1, score: 120, type: 'cyclist', speedFactor: rand(0.9, 1.2) };
}

// ---------------- Laying it all out ----------------
const roll = p => Math.random() < p, far = (s, a, b) => s * rand(a, b);
// put(obj, x, y, z) comes from world.js, which knows what is solid and what gets in the camera's way
export function dress(decor, i, s, put, hill) {
  switch (decor) {
    case 'suburb':
      if (roll(0.55)) put(HOMES[pick(['cottage', 'cottage', 'gable', 'gable', 'bungalow', 'terrace', 'shop', 'shop', 'shop', 'flats', 'billboard'])](), far(s, 17, 27));
      else if (roll(0.6)) put(pick([hedge, fence, () => clump('suburb'), () => clump('suburb')])(), far(s, 15, 26));
      for (let k = 0; k < 3; k++) put(tree('suburb'), far(s, 31, 70));
      if (roll(0.25)) put(hill(0x6f9f4a), far(s, 70, 140), 0, rand(-1, 1));
      break;
    case 'country':
      for (let k = 0; k < 2; k++) put(tree('country'), far(s, 16, 60));
      if (roll(0.2)) put(FARM[pick(['barn', 'barn', 'silo', 'windmill', 'shed'])](), far(s, 24, 48));
      else if (roll(0.45)) put(pick([fence, crop, hedge, () => clump('country'), () => clump('country')])(), far(s, 16, 40));
      if (roll(0.24)) { const c = cow(); c.userData.creature = 'cow'; c.rotation.y = rand(0, 6); put(c, far(s, 18, 35)); }
      if (roll(0.3)) put(hill(0x7aa850), far(s, 60, 140));
      break;
    case 'stadium':
      put(STANDS[s](), 0);
      if (i % 6 === 0) put(TALLS[pick(['floodlight', 'floodlight', 'scoreboard', 'flags', 'blimp'])](), s * 36);
      else if (roll(0.3)) put(tree('stadium'), far(s, 40, 60));
      break;
    case 'city':
      for (let k = 0; k < 4; k++) put(CITY[pick(Object.keys(CITY))](), far(s, 18 + k * 22, 34 + k * 22));
      if (roll(0.2)) put(KIOSK[pick(Object.keys(KIOSK))](), far(s, 10, 13));
      break;
    case 'pizza':
      for (let k = 0; k < 2; k++) if (roll(0.7)) { const t = FOOD[pick(Object.keys(FOOD))](); t.scale.setScalar(rand(0.8, 1.4)); t.rotation.y = rand(-0.5, 0.5); put(t, far(s, 12 + k * 16, 26 + k * 24)); }
      break;
    case 'volcano':
      if (roll(0.12)) put(volcano(), far(s, 45, 120));
      if (roll(0.55)) { const o = HOT[pick(Object.keys(HOT))](); o.scale.setScalar(rand(0.7, 1.5)); put(o, far(s, 15, 40)); }
      break;
    case 'skate': dressPark(i, s, put, tree); break;
    case 'office': dressOffice(i, s, put); break;
    case 'market': dressMarket(i, s, put); break;
    case 'space':
      if (roll(0.05)) put(planet(), far(s, 90, 160), rand(15, 50));
      if (roll(0.45)) put(LUNAR[pick(['crater', 'crater', 'rocks', 'rocks', 'lander', 'rover', 'dome', 'saucer', 'sprouts'])](), far(s, 15, 45));
      break;
  }
}

// make every model that hasn't been made yet, before play starts
export function stockScenery() {
  for (const [key, { n, make }] of pool) for (let i = 0; i < n; i++) variant(key, n, make);
  for (const decor of [...Object.keys(LAWN), ...Object.keys(LITTER)]) for (let i = 0; i < 4; i++) cover(decor);
}
