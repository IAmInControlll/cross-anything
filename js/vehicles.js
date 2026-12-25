import * as THREE from 'three';
import { rand, pick } from './game.js';
import { variant } from './bake.js';
import { MATTE, GLOSS, PAINT, GLASS, LAMP, ADS, at, size, group, ball, tube, block, slab, pill, cone, hoop, lathe, rod, shell, blob, gem, disc, tread, weld, adSign } from './kit.js';
import { OFFICE_PROPS } from './office.js';
import { MARKET_PROPS } from './market.js';
import { AIRPORT_PROPS } from './airport.js';
import { PIANO_PROPS } from './piano.js';
import { FLATPAKK_PROPS } from './flatpakk.js';
import { WARD_PROPS, NIGHT_PROPS } from './nightprops.js';

// Cheap-3D-render traffic: side profiles extruded into car bodies, a glass greenhouse,
// metallic paint in ordinary car colours. Built facing +x, flipped to the lane's direction.

const TIRE = 0x161616, RIM = 0xb8bcc2, TRIM = 0x1a1a1c, CHROME = 0xd4d6d8, HEAD = 0xfff2d0, TAIL = 0xc01018, WOOD = 0x8a6242;
const SKIN = [0xf1c27d, 0xe0ac69, 0x8d5524, 0xffdbac, 0xc68642];
// what real traffic looks like: mostly greys, with the odd colour
const PAINTS = [0xc8c8cc, 0x55595f, 0xe8e8e6, 0x1a1a1e, 0x6a1a1e, 0x1f3a66, 0xc8c8cc, 0x2a4a3a, 0xa89a80, 0xb02020, 0x55595f, 0x3a6aa8, 0xd8cdb0, 0x4f7f86, 0xb5652a];
// models are built in order, so every body type and advert gets a turn before anything repeats
const turns = {};
const next = (key, list) => list[(turns[key] = (turns[key] ?? -1) + 1) % list.length];
// true for this share of them, but always the same ones: what a car carries can make it longer, and in "Beat my life" both players need the same traffic
const someOf = (key, share) => { const n = turns[key] = (turns[key] ?? -1) + 1; return Math.floor((n + 1) * share) > Math.floor(n * share); };
const flip = m => { m.rotation.x = Math.PI / 2; return m; };

function wheels(g, xs, r, zHalf, { w = 0.24, y = r, arch = 0 } = {}) {
  for (const x of xs) {
    for (const s of arch ? [-1, 1] : []) g.add(at(disc(r * 1.16, 0x0e0e10), x, y + 0.02, s * arch / 2, 0, s < 0 ? Math.PI : 0));
    for (const z of [-zHalf, zHalf]) { const s = Math.sign(z), f = z + s * w / 2, a = s < 0 ? Math.PI : 0; g.add(at(tread(r, w, TIRE), x, y, z), at(disc(r, TIRE, MATTE, 13), x, y, f, 0, a), at(disc(r * 0.62, RIM, PAINT, 11), x, y, f + s * 0.012, 0, a), at(disc(r * 0.2, 0x44474c, MATTE, 6), x, y, f + s * 0.024, 0, a)); } // only the side you can see
  }
}
function lights(g, front, back, y, zHalf, { round = false, yb = y } = {}) {
  for (const z of [-zHalf, zHalf]) {
    const f = round ? tube(0.12, 0.12, 0.07, HEAD, LAMP, 12) : block(0.07, 0.12, 0.3, HEAD, LAMP); if (round) f.rotation.z = Math.PI / 2;
    g.add(at(f, front, y, z), at(block(0.07, 0.14, 0.24, TAIL, LAMP), back, yb, z));
  }
}
function advert(g, w, h, x, y, z) {
  const i = next('ad', ADS.map((_, n) => n));
  for (const s of [-1, 1]) g.add(at(adSign(i, w, h), x, y, s * z, 0, s < 0 ? Math.PI : 0));
}
const person = (shirt = pick([0xb83a34, 0x2f5a9a, 0xd8a72c, 0x3a7a55])) => group(at(ball(0.15, pick(SKIN), MATTE, 10, 8), 0, 0.36, 0), at(size(ball(0.16, pick([0x2a1c14, 0x5a3a20, 0xb8a070]), MATTE, 8, 6), 1.02, 0.7, 1.02), -0.03, 0.44, 0), at(pill(0.17, 0.16, shirt, MATTE, 8), 0, 0.02, 0));

// things people really should have paid someone to move
const LOADS = {
  cases: () => group(at(slab(0.7, 0.2, 0.55, 0x7a4a2e), 0.1, 0.13, -0.2), at(slab(0.5, 0.24, 0.45, 0x3d5a78), -0.1, 0.15, 0.3), at(slab(0.5, 0.18, 0.5, 0xa03a30), 0, 0.32, -0.1)),
  mattress: () => at(slab(1.75, 0.22, 1.15, 0xe9e4d6, MATTE, 0.08), 0, 0.16, 0, 0, 0, 0.03),
  canoe: () => at(size(ball(1, 0xb5522c, GLOSS, 16, 8), 1.45, 0.2, 0.32), 0, 0.22, 0),
  ladder: () => { const g = group(); for (const z of [-0.2, 0.2]) g.add(at(block(2.3, 0.06, 0.06, 0xb9bcc0), 0, 0.08, z)); for (let x = -1; x <= 1; x += 0.28) g.add(at(block(0.04, 0.04, 0.4, 0xb9bcc0), x, 0.08, 0)); return g; },
  sofa: () => group(at(slab(1.5, 0.28, 0.75, 0x8a4a3a, MATTE, 0.07), 0, 0.17, 0), at(slab(1.5, 0.5, 0.24, 0x8a4a3a, MATTE, 0.07), 0, 0.36, -0.3), at(slab(0.22, 0.42, 0.75, 0x7a3f32, MATTE, 0.07), 0.7, 0.26, 0), at(slab(0.22, 0.42, 0.75, 0x7a3f32, MATTE, 0.07), -0.7, 0.26, 0)),
  tree: () => { const g = group(at(rod([-1.1, 0.15, 0], [1, 0.15, 0], 0.06, WOOD))); for (let i = 0; i < 3; i++) g.add(at(cone(0.42 - i * 0.09, 0.85, 0x3f6b38, MATTE, 9), -0.45 + i * 0.5, 0.24, 0, 0, 0, -Math.PI / 2)); return g; },
};

// side profiles, front to the right: the painted body, the glass above it, and what makes each one itself
const CARS = {
  saloon: { body: [[-1.8, 0.3], [1.78, 0.3], [1.84, 0.6], [1.66, 0.78], [0.8, 0.88], [-1.15, 0.9], [-1.8, 0.84]], cabin: [[0.86, 0.86], [0.22, 1.33], [-0.68, 1.35], [-1.25, 0.88]], h: 1.38 },
  hatch: { body: [[-1.55, 0.3], [1.55, 0.3], [1.62, 0.58], [1.48, 0.78], [0.85, 0.9], [-1.5, 0.94], [-1.6, 0.66]], cabin: [[0.98, 0.88], [0.36, 1.4], [-1.05, 1.42], [-1.48, 0.92]], ax: [-1, 1.03], h: 1.45, load: 0.5 },
  tiny: { body: [[-1.22, 0.32], [1.16, 0.32], [1.28, 0.6], [1.14, 0.86], [0.8, 0.98], [-1.18, 1], [-1.28, 0.7]], cabin: [[0.96, 0.95], [0.5, 1.56], [-0.86, 1.58], [-1.18, 0.98]], ax: [-0.82, 0.82], r: 0.3, wid: 1.45, h: 1.6, roof: 0xf0ece0, round: true, curve: 0.24 },
  estate: { body: [[-1.92, 0.3], [1.82, 0.3], [1.88, 0.6], [1.7, 0.79], [0.85, 0.89], [-1.88, 0.92], [-1.96, 0.7]], cabin: [[0.88, 0.87], [0.26, 1.36], [-1.68, 1.38], [-1.88, 0.9]], ax: [-1.22, 1.18], h: 1.41, posts: [-0.18, -1.02], load: 1 },
  sports: { body: [[-1.82, 0.24], [1.84, 0.24], [1.92, 0.42], [1.62, 0.64], [0.65, 0.77], [-1.05, 0.86], [-1.84, 0.82]], cabin: [[0.62, 0.73], [-0.12, 1.1], [-0.72, 1.11], [-1.5, 0.82]], ax: [-1.18, 1.2], r: 0.3, wid: 1.7, h: 1.14, posts: [], curve: 0.22,
    extra(g, col) { g.add(at(shell([[-0.26, 0], [0.18, 0], [0.12, 0.05], [-0.28, 0.09]], 1.55, col), -1.62, 1.03, 0)); for (const z of [-0.55, 0.55]) g.add(at(block(0.1, 0.2, 0.06, TRIM), -1.62, 0.94, z)); for (const z of [-0.18, 0.18]) g.add(at(block(0.95, 0.02, 0.2, 0xeceae2, PAINT), 1.12, 0.785, z, 0, 0, -0.134)); } },
  offroad: { body: [[-1.8, 0.48], [1.72, 0.48], [1.78, 0.85], [1.68, 1.06], [0.85, 1.12], [-1.78, 1.14]], cabin: [[0.9, 1.1], [0.55, 1.66], [-1.6, 1.68], [-1.74, 1.12]], ax: [-1.1, 1.12], r: 0.42, wid: 1.68, h: 1.72, posts: [-0.05, -0.95], curve: 0.09, load: 0.4,
    extra(g) { g.add(at(tube(0.36, 0.36, 0.2, TIRE, MATTE, 16), -1.94, 1.02, 0.1, 0, 0, Math.PI / 2), at(tube(0.2, 0.2, 0.22, RIM, PAINT, 9), -1.94, 1.02, 0.1, 0, 0, Math.PI / 2)); } },
  antique: { body: [[-1.72, 0.42], [1.62, 0.42], [1.7, 0.78], [1.52, 0.97], [0.55, 1.02], [-1.0, 1.02], [-1.7, 0.7]], cabin: [[0.62, 1], [0.28, 1.5], [-0.62, 1.53], [-1.02, 1]], ax: [-1.1, 1.08], r: 0.36, wid: 1.4, h: 1.56, round: true, curve: 0.3, bumper: CHROME, posts: [-0.18],
    extra(g, col) { for (const x of [-1.1, 1.08]) for (const z of [-0.68, 0.68]) g.add(at(size(ball(0.5, col, PAINT, 12, 8), 1.05, 0.66, 0.34), x, 0.6, z)); g.add(at(slab(1.3, 0.09, 1.6, TRIM), 0, 0.38, 0), at(slab(0.1, 0.46, 0.5, CHROME, PAINT), 1.7, 0.72, 0)); } },
  opentop: { body: [[-1.78, 0.28], [1.78, 0.28], [1.84, 0.5], [1.62, 0.7], [0.7, 0.82], [-1.1, 0.86], [-1.8, 0.8]], h: 1.3, curve: 0.22, wid: 1.62, bumper: CHROME, round: true,
    extra(g) { g.add(at(slab(1.35, 0.06, 1.28, 0x5a3626), -0.32, 0.87, 0), at(block(0.05, 0.4, 1.3, 0, GLASS), 0.5, 1, 0, 0, 0, 0.5), at(slab(0.24, 0.3, 1.3, 0x3a2a24, MATTE, 0.08), -1.05, 0.94, 0)); g.add(at(person(), -0.35, 1.02, 0.34)); if (Math.random() < 0.6) g.add(at(person(), -0.35, 1.02, -0.34)); } },
  pickup: { body: [[-2, 0.42], [1.9, 0.42], [1.97, 0.78], [1.84, 0.98], [1, 1.04], [-2, 1.04]], cabin: [[1.05, 1.02], [0.6, 1.54], [-0.26, 1.56], [-0.42, 1.02]], ax: [-1.24, 1.22], r: 0.4, wid: 1.68, h: 1.6, posts: [0.12], curve: 0.09,
    extra(g, col) {
      g.add(at(block(1.42, 0.02, 1.36, 0x232326), -1.2, 1.045, 0)); for (const z of [-0.76, 0.76]) g.add(at(slab(1.5, 0.2, 0.1, col, PAINT), -1.22, 1.12, z)); g.add(at(slab(0.1, 0.2, 1.6, col, PAINT), -1.93, 1.12, 0));
      next('bed', [
        () => { for (let i = 0; i < 7; i++) g.add(at(size(blob(0.24, 0xc87a2c, { detail: 1 }), 1.1, 0.9, 1.1), -1.65 + (i % 4) * 0.3, 1.22 + (i > 3 ? 0.24 : 0), (i % 3 - 1) * 0.42)); },
        () => g.add(at(LOADS.sofa(), -1.2, 1.05, 0)),
        () => g.add(at(tube(0.27, 0.27, 0.75, 0x4a6a80, GLOSS), -1.6, 1.42, -0.3), at(tube(0.27, 0.27, 0.75, 0x9a4a32, GLOSS), -1, 1.42, -0.35), at(slab(0.7, 0.5, 0.55, WOOD), -1.3, 1.3, 0.38)),
      ])();
    } },
  van: { body: [[-1.95, 0.38], [1.9, 0.38], [1.97, 0.78], [1.72, 1.02], [1.22, 1.96], [-1.95, 1.98]], ax: [-1.25, 1.2], r: 0.35, wid: 1.68, h: 2, belt: 1, curve: 0.12, windows: [[[0.5, 1.12], [1.5, 1.12], [1.12, 1.72], [0.5, 1.72]]], screen: [[1.62, 1.1], [1.7, 1.12], [1.33, 1.82], [1.24, 1.8]],
    extra(g) { advert(g, 2.1, 1.05, -0.75, 1.32, 0.845); if (someOf('van ladder', 0.5)) g.add(at(LOADS.ladder(), -0.4, 1.98, 0)); } },
  camper: { body: [[-1.9, 0.38], [1.82, 0.38], [1.92, 0.9], [1.72, 1.1], [1.52, 1.86], [-1.85, 1.9]], ax: [-1.2, 1.2], r: 0.35, wid: 1.68, h: 1.98, belt: 1.08, curve: 0.2, round: true, bumper: CHROME, windows: [[[0.85, 1.18], [1.5, 1.18], [1.4, 1.66], [0.85, 1.66]], [[-0.1, 1.18], [0.7, 1.18], [0.7, 1.66], [-0.1, 1.66]], [[-1.6, 1.18], [-0.25, 1.18], [-0.25, 1.66], [-1.6, 1.66]]], screen: [[1.7, 1.14], [1.77, 1.16], [1.6, 1.7], [1.53, 1.7]],
    extra(g) { g.add(at(slab(3.5, 0.24, 1.7, 0xeee7d6, PAINT), -0.03, 1.0, 0), at(slab(2.4, 0.16, 1.3, 0xeee7d6, PAINT), -0.3, 1.97, 0), at(size(ball(1, 0xd8a03a, GLOSS, 14, 6), 1.3, 0.05, 0.26), -0.2, 2.12, 0.2)); } },
  threewheeler: { body: [[-1.45, 0.32], [0.9, 0.32], [1.42, 0.42], [1.4, 0.6], [0.8, 0.84], [-1.4, 0.9], [-1.5, 0.6]], cabin: [[0.84, 0.82], [0.3, 1.38], [-1.05, 1.42], [-1.36, 0.88]], ax: [-0.95, 0.92], r: 0.3, wid: 1.4, h: 1.45, curve: 0.18 },
};
function car(kind, col, { bare = false, wheeled = true } = {}) {
  const s = CARS[kind], g = new THREE.Group(), wid = s.wid ?? 1.6, curve = s.curve ?? 0.15, ax = s.ax ?? [-1.13, 1.15], r = s.r ?? 0.33;
  g.add(shell(s.body, wid, col, PAINT, 0.07, curve));
  const xs = s.body.map(p => p[0]), front = Math.max(...xs) + 0.05, back = Math.min(...xs) - 0.05, sill = s.body[0][1], belt = s.belt ?? Math.max(...s.body.filter(p => p[0] > 0.9).map(p => p[1])), ly = sill + (belt - sill) * 0.62;
  if (s.cabin) {
    const [a, b, c] = s.cabin, w = wid - 0.18, roof = s.roof ?? col;
    g.add(shell(s.cabin, w, 0, GLASS, 0.05, 0.1), at(shell([[c[0] - 0.08, -0.03], [b[0] + 0.05, -0.03], [b[0] - 0.02, 0.05], [c[0], 0.05]], w + 0.02, roof, PAINT, 0.04, 0.05), 0, b[1] + 0.02, 0));
    for (const x of s.posts ?? [-0.2]) g.add(at(block(0.08, b[1] - a[1], w + 0.015, col, PAINT), x, (b[1] + a[1]) / 2 + 0.02, 0));
    for (const z of [-1, 1]) g.add(at(slab(0.1, 0.12, 0.18, col, PAINT, 0.03), a[0] - 0.2, a[1] + 0.12, z * (wid / 2 + 0.04)));
    if (!bare && s.load && someOf('loaded ' + kind, s.load)) g.add(at(LOADS[next('load', Object.keys(LOADS))](), (b[0] + c[0]) / 2, b[1] + 0.05, 0));
  }
  for (const w of s.windows ?? []) g.add(shell(w, wid + 0.02, 0, GLASS, 0, 0.06));
  if (s.screen) g.add(shell(s.screen, wid - 0.25, 0, GLASS, 0.02, 0.03));
  for (const x of [front - 0.02, back + 0.02]) g.add(at(slab(0.12, 0.15, wid - 0.06, s.bumper ?? TRIM, s.bumper ? PAINT : MATTE), x, sill + 0.12, 0), at(block(0.14, 0.1, 0.36, x > 0 ? 0xf0f0ea : 0xe8c23c), x + Math.sign(x) * 0.005, sill + 0.13, 0));
  g.add(at(block(0.05, 0.13, wid * 0.42, TRIM), front - 0.03, ly, 0));
  for (const x of [0.62, -0.2]) g.add(at(block(0.018, (belt - sill) * 0.72, wid + 0.008, 0x17171a), x, sill + (belt - sill) * 0.52, 0)); // door gaps
  if (wheeled) wheels(g, ax, r, wid / 2 - 0.1, { arch: wid + 0.012 });
  if (s.nose && wheeled) g.add(at(flip(tube(r, r, 0.22, TIRE, MATTE, 16)), s.nose, r, 0));
  lights(g, front - 0.05, back + 0.05, ly, wid / 2 - 0.27, { round: s.round, yb: sill + 0.36 });
  s.extra?.(g, col);
  return { g, d: wid, h: s.h };
}
const red = new THREE.MeshBasicMaterial({ color: 0xff2030, toneMapped: false }), blue = new THREE.MeshBasicMaterial({ color: 0x2060ff, toneMapped: false });
const siren = (v, x, y) => { v.g.add(at(block(0.26, 0.05, 1.05, TRIM), x, y - 0.07, 0), at(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.45), red), x, y, -0.27), at(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.45), blue), x, y, 0.27)); v.siren = [red, blue]; return v; };

// ---------------- Lorries: one of three cabs, and whatever is on the back ----------------
function cab(g, col, kind) {
  if (kind === 'bonnet') {
    g.add(shell([[0.95, 0.55], [2.85, 0.55], [2.92, 1.2], [2.75, 1.42], [1.95, 1.5], [1.75, 2.3], [0.95, 2.34]], 1.85, col, PAINT, 0.08, 0.16), shell([[1.98, 1.55], [2.05, 1.58], [1.85, 2.16], [1.78, 2.15]], 1.55, 0, GLASS, 0.02, 0.02), shell([[1.15, 1.5], [1.82, 1.5], [1.65, 2.12], [1.15, 2.12]], 1.87, 0, GLASS, 0, 0.06));
    g.add(at(slab(0.1, 0.62, 1.05, CHROME, PAINT), 2.93, 0.98, 0), at(tube(0.07, 0.07, 1.5, CHROME, PAINT, 8), 0.82, 2.1, 0.8));
  } else {
    const top = kind === 'tall' ? 2.62 : 2.35;
    g.add(shell([[1.2, 0.5], [2.85, 0.5], [2.88, 1.35], [2.68, top], [1.2, top + 0.04]], 1.9, col, PAINT, 0.08, 0.16), shell([[2.86, 1.42], [2.94, 1.42], [2.8, top - 0.35], [2.72, top - 0.35]], 1.6, 0, GLASS, 0.02, 0.02), shell([[1.65, 1.42], [2.65, 1.42], [2.55, 2.05], [1.65, 2.05]], 1.92, 0, GLASS, 0, 0.07));
    g.add(at(block(0.04, 0.35, 1.1, TRIM), 2.95, 0.95, 0), at(shell([[-0.2, 0], [0.12, 0], [0.02, 0.09], [-0.2, 0.11]], 1.7, col), 2.62, top, 0));
    if (kind === 'tall') g.add(at(shell([[-0.5, 0], [0.55, 0], [0.1, 0.42], [-0.5, 0.45]], 1.6, col), 1.8, top, 0));
  }
  for (const z of [-1, 1]) g.add(at(slab(0.08, 0.36, 0.14, TRIM), kind === 'bonnet' ? 2 : 2.72, 1.75, z * 1.04));
}
const bed = (g, c = 0x6a6d70) => g.add(at(slab(3.95, 0.16, 2, c), -0.95, 0.86, 0), at(slab(0.1, 0.7, 2, c), 0.95, 1.2, 0));
const LORRIES = {
  box(g) { g.add(at(slab(3.95, 2.4, 2, pick([0xe6e6e2, 0xd8d4c8, 0xb8bcc0]), GLOSS, 0.05), -0.97, 1.78, 0)); advert(g, 3.65, 1.9, -0.97, 1.8, 1.012); },
  tanker(g) {
    const c = pick([0xd4d7da, 0xe6e0d0, 0x4f7f86]), t = lathe([[0, -1.98], [0.6, -1.94], [0.92, -1.72], [0.98, -1.4], [0.98, 1.4], [0.92, 1.72], [0.6, 1.94], [0, 1.98]], c, PAINT, 18);
    g.add(at(t, -0.97, 1.75, 0, 0, 0, Math.PI / 2)); for (const x of [-2.2, -0.97, 0.26]) g.add(at(hoop(0.99, 0.035, 0x5a5d62, PAINT, 4, 18), x, 1.75, 0, 0, Math.PI / 2), at(tube(0.2, 0.2, 0.12, 0x5a5d62, PAINT, 10), x, 2.76, 0));
    g.add(at(block(3.3, 0.05, 0.4, 0x5a5d62), -0.97, 2.74, 0)); advert(g, 1.7, 0.85, -0.97, 1.75, 0.995);
  },
  timber(g) { bed(g); for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) { const z = (i - (3 - r) / 2) * 0.48, y = 1.18 + r * 0.41; g.add(at(tube(0.23, 0.23, 3.7, 0x6b4c36, MATTE, 9), -1, y, z, 0, 0, Math.PI / 2), at(tube(0.19, 0.19, 3.74, 0xc8a06a, MATTE, 9), -1, y, z, 0, 0, Math.PI / 2)); } for (const x of [-2.3, 0.3]) for (const z of [-0.97, 0.97]) g.add(at(block(0.08, 1.3, 0.08, 0x3a3c40), x, 1.5, z)); },
  tipper(g) {
    const c = pick([0xd8902a, 0x3f7a6a, 0xb8483a]); g.add(shell([[-2.75, 0.9], [0.75, 0.9], [1.0, 2.05], [-2.95, 1.95]], 2, c, GLOSS, 0.05, 0.05)); for (const x of [-2.2, -1.4, -0.6, 0.2]) g.add(at(block(0.1, 1, 2.06, c, GLOSS), x, 1.45, 0));
    const load = pick([0x8a8378, 0x5a4634, 0xcaa860]); for (const [x, r] of [[-1.9, 0.75], [-0.9, 0.95], [0.1, 0.72]]) g.add(at(blob(r, load, { flat: 0.55, lump: 0.05, under: 0.9 }), x, 1.95, 0));
  },
  mixer(g) {
    const parts = group(); [[0x9aa0a6, 0], [0xc9542f, 1]].forEach(([c, k]) => parts.add(lathe(k ? [[0.96, -0.3], [1.0, 0], [0.96, 0.3]] : [[0, -1.5], [0.55, -1.45], [0.93, -0.55], [0.98, 0.3], [0.5, 1.45], [0.42, 1.5], [0.3, 1.4]], c, GLOSS, 16)));
    for (let k = 0; k < 3; k++) parts.add(at(block(0.3, 1.1, 0.12, 0xece8dc, GLOSS), Math.sin(k * 2.1) * 0.93, -0.1, Math.cos(k * 2.1) * 0.93, 0, k * 2.1, 0.35));
    parts.rotation.z = Math.PI / 2;
    const drum = weld(group(parts)); drum.userData.live = drum.userData.spin = true; // world.js turns it
    bed(g, 0x4c5054); g.add(at(group(drum), -0.95, 1.98, 0, 0, 0, -0.2), at(block(0.3, 0.9, 1, 0x4c5054), 0.5, 1.2, 0), at(block(0.2, 1.1, 1, 0x4c5054), -2.2, 1.4, 0), at(shell([[-0.5, 0], [0.1, 0.35], [0.15, 0.2], [-0.45, -0.2]], 0.5, 0x9aa0a6, GLOSS, 0.02, 0.02), -2.62, 1.85, 0));
  },
  piano(g) { // one of Big Dave's
    bed(g, WOOD); g.add(at(shell([[-1.1, 0], [1, 0], [1, 1], [0.6, 1.3], [-0.2, 0.75], [-1.1, 0.6]], 0.34, 0x17171b, PAINT, 0.04, 0.3), -0.9, 1.72, 0.5, -Math.PI / 2)); for (const [x, z] of [[-1.7, 0.3], [-0.1, 0.35], [-0.4, -0.6]]) g.add(at(tube(0.07, 0.05, 0.75, 0x17171b, PAINT, 8), x, 1.28, z));
    g.add(at(shell([[-1.1, 0], [1, 0], [1, 1], [0.6, 1.3], [-0.2, 0.75], [-1.1, 0.6]], 0.06, 0x17171b, PAINT, 0.02, 0.3), -0.9, 1.95, -0.05, -0.75), at(block(1.7, 0.08, 0.22, 0xf0ede2), -0.95, 1.75, 0.66), at(block(1.7, 0.1, 0.08, 0x17171b), -0.95, 1.79, 0.6));
    for (const x of [-2.3, 0.4]) g.add(rod([x, 0.95, 1], [x, 1.9, 0.2], 0.025, 0xd8902a));
  },
  boat(g) { bed(g); g.add(shell([[-2.6, 1.35], [0.2, 1.3], [1.0, 1.95], [-2.75, 1.85]], 1.5, 0x2f5a80, GLOSS, 0.14, 0.25), at(slab(3.3, 0.1, 1.6, 0xeee9dc, GLOSS), -1.1, 1.95, 0), at(slab(1.1, 0.6, 1.1, 0xeee9dc, GLOSS, 0.1), -1.3, 2.28, 0), at(block(0.7, 0.25, 1.14, 0, GLASS), -1.25, 2.38, 0), at(tube(0.03, 0.03, 0.9, CHROME, PAINT, 6), -1.7, 2.9, 0)); for (const x of [-2, 0]) g.add(at(block(0.2, 0.4, 1.4, WOOD), x, 1.12, 0)); },
  skip(g) { bed(g); g.add(shell([[-2.3, 1], [-0.1, 1], [0.6, 2.1], [-2.85, 2.1]], 1.75, 0xd6a52c, GLOSS, 0.05, 0.05), at(LOADS.sofa(), -1.4, 2, 0, 0, 0.4, 0.3), at(slab(0.7, 0.7, 0.6, 0xe6e4dc, GLOSS), -0.3, 2.1, 0.3, 0.3, 0.4, 0.2), at(tube(0.05, 0.05, 1.6, WOOD), -0.6, 2.3, -0.4, 0.3, 0, 1)); for (const z of [-0.95, 0.95]) g.add(rod([0.7, 0.95, z], [-0.6, 2.25, z], 0.06, 0x3a3c40)); },
};
// a farm tractor and its trailer, in no hurry at all
function tractor() {
  const g = new THREE.Group(), c = pick([0x3f7a3a, 0xa8402e, 0x3a62a0]);
  g.add(shell([[0.9, 0.75], [2.7, 0.75], [2.78, 1.3], [2.55, 1.5], [0.9, 1.55]], 0.8, c, PAINT, 0.07, 0.14), shell([[0.35, 0.8], [1.1, 0.8], [1.25, 1.55], [0.95, 2.4], [0.35, 2.4]], 1.15, 0, GLASS, 0.04, 0.08), at(slab(1, 0.12, 1.35, c, PAINT), 0.65, 2.45, 0), at(tube(0.05, 0.05, 0.8, TRIM, MATTE, 8), 2, 1.9, 0.25));
  wheels(g, [0.6], 0.8, 0.8, { w: 0.42 }); wheels(g, [2.3], 0.45, 0.6, { w: 0.28 });
  g.add(at(block(0.9, 0.1, 0.1, TRIM), -0.45, 0.7, 0), at(slab(2.9, 0.16, 1.9, WOOD), -1.6, 0.85, 0)); wheels(g, [-2.2, -1.2], 0.36, 0.75, { w: 0.24 });
  for (const [x, y] of [[-2.35, 1.45], [-1.25, 1.45], [-1.8, 2.2]]) g.add(at(flip(tube(0.55, 0.55, 1.6, 0xd0ac5a, MATTE, 14)), x, y, 0), at(flip(tube(0.4, 0.4, 1.63, 0xb8924a, MATTE, 12)), x, y, 0), at(flip(tube(0.18, 0.18, 1.66, 0xd0ac5a, MATTE, 8)), x, y, 0));
  lights(g, 2.8, -3.05, 1.05, 0.25, { round: true, yb: 0.85 });
  return { g, d: 1.9, h: 2.6 };
}

const RIDERS = [0x2a2a30, 0x4a3a28, 0x2c4660, 0x7a2f2a];
// how traffic is made: each type hands out its body styles in turn
const BUILD = {
  car() { const kind = next('car', Object.keys(CARS)); return car(kind, kind === 'van' ? next('vans', [0xe8e6de, 0x55595f, 0x3a6aa8]) : kind === 'camper' ? next('campers', [0x5f9a96, 0xc8702f]) : next('paint', PAINTS)); },
  taxi() {
    const v = car(next('taxi', ['saloon', 'estate', 'antique', 'hatch']), 0xe6b41c, { bare: true });
    v.g.add(at(slab(0.5, 0.2, 0.3, 0xfff2a0, LAMP, 0.03), -0.35, v.h + 0.12, 0));
    for (let i = 0; i < 9; i++) for (const z of [-1, 1]) v.g.add(at(block(0.1, 0.09, 0.02, i % 2 ? TRIM : 0xf0ede2), -0.9 + i * 0.2, 0.72 + (i % 2) * 0.02, z * (v.d / 2 + 0.006)));
    return v;
  },
  police() {
    return next('police', [
      () => { const v = car('saloon', 0xeeeeea, { bare: true }); for (const z of [-0.8, 0.8]) v.g.add(at(block(1.7, 0.26, 0.03, 0x14203c, PAINT), 0, 0.6, z)); return siren(v, -0.25, 1.52); },
      () => { const v = car('estate', 0xeeeeea, { bare: true }); for (let i = 0; i < 10; i++) for (const z of [-0.8, 0.8]) v.g.add(at(block(0.3, 0.17, 0.03, (i + (i > 4)) % 2 ? 0x2a55a0 : 0xe0cf3a, GLOSS), -1.25 + (i % 5) * 0.3 + 0.55, 0.52 + (i > 4 ? 0.17 : 0), z)); return siren(v, -0.3, 1.55); },
      () => { // an ambulance, which will not be stopping for you
        const g = new THREE.Group(); g.add(shell([[1.0, 0.42], [2.05, 0.42], [2.12, 0.85], [1.85, 1.08], [1.45, 1.8], [1.0, 1.82]], 1.7, 0xf0eee6, PAINT, 0.07, 0.12), shell([[1.77, 1.15], [1.85, 1.18], [1.55, 1.68], [1.48, 1.66]], 1.4, 0, GLASS, 0.02, 0.02), shell([[1.1, 1.12], [1.7, 1.12], [1.42, 1.62], [1.1, 1.62]], 1.72, 0, GLASS, 0, 0.05), at(slab(3.05, 1.85, 1.85, 0xf0eee6, GLOSS, 0.07), -0.5, 1.4, 0));
        for (const s of [-1, 1]) { g.add(at(block(3, 0.24, 0.02, 0xc83a30), -0.5, 1.05, s * 0.93), at(block(0.55, 0.18, 0.02, 0x3f8a5a), -0.9, 1.75, s * 0.93), at(block(0.18, 0.55, 0.025, 0x3f8a5a), -0.9, 1.75, s * 0.93)); }
        wheels(g, [-1.2, 1.35], 0.36, 0.84, { arch: 1.86 }); lights(g, 2.12, -2.03, 0.75, 0.6);
        return siren({ g, d: 1.8, h: 2.4 }, 0.7, 2.42);
      },
      () => { const v = car('offroad', 0xeeeeea, { bare: true }); for (const z of [-0.84, 0.84]) v.g.add(at(block(3.2, 0.2, 0.03, 0x2a55a0, GLOSS), 0, 0.86, z)); return siren(v, 0, 1.84); },
    ])();
  },
  moto() {
    const g = new THREE.Group(), col = next('moto paint', [0xb02020, 0x1a1a1e, 0x1f3a66, 0xc8c8cc, 0x5f9a86, 0xd89a2a]), kind = next('moto', ['sport', 'scooter', 'cruiser', 'delivery', 'sidecar']), small = kind === 'scooter' || kind === 'delivery', r = small ? 0.25 : 0.36, wx = small ? 0.62 : 0.72;
    for (const x of [-wx, wx]) g.add(at(flip(tube(r, r, 0.14, TIRE, MATTE, 16)), x, r, 0), at(flip(tube(r * 0.6, r * 0.6, 0.16, RIM, PAINT, 9)), x, r, 0));
    let lean = -0.3, seat = 0.95;
    if (small) { // step-through, with a flat floor and a big front shield
      g.add(shell([[-0.85, 0.4], [-0.1, 0.32], [0.4, 0.3], [0.62, 0.95], [0.52, 1], [0.28, 0.42], [-0.12, 0.45], [-0.2, 0.75], [-0.85, 0.72]], 0.36, col, PAINT, 0.04, 0.07), at(slab(0.62, 0.1, 0.3, 0x2a201c), -0.5, 0.8, 0)); lean = 0;
      if (kind === 'delivery') g.add(at(slab(0.52, 0.52, 0.55, 0xd8702c, GLOSS), -0.78, 1.16, 0));
    } else {
      g.add(shell(kind === 'cruiser' || kind === 'sidecar' ? [[-0.95, 0.5], [0.4, 0.42], [0.62, 0.85], [0.3, 0.98], [-0.1, 0.8], [-0.95, 0.72]] : [[-0.6, 0.5], [0.5, 0.45], [0.95, 0.85], [0.72, 1.12], [0.2, 0.98], [-0.25, 0.86], [-0.95, 1.02], [-0.6, 0.72]], 0.34, col, PAINT, 0.05, 0.08), rod([0.72, 0.36, 0.1], [0.42, 1.08, 0.1], 0.035, CHROME, PAINT), rod([0.72, 0.36, -0.1], [0.42, 1.08, -0.1], 0.035, CHROME, PAINT), rod([0.1, 0.42, 0.18], [-0.95, 0.38, 0.18], 0.05, CHROME, PAINT));
      if (kind !== 'sport') { lean = 0.12; seat = 0.85; } else lean = -0.6;
    }
    const jacket = pick(RIDERS), top = seat + 0.33, sx = small ? -0.38 : -0.25, tx = sx - Math.sin(lean) * 0.5, hands = small ? [0.48, 1.12] : kind === 'sport' ? [0.55, 1.05] : [0.4, 1.3];
    g.add(at(pill(0.17, 0.34, jacket, MATTE, 8), sx - Math.sin(lean) * 0.25, top, 0, 0, 0, lean), at(ball(0.2, pick([0x1a1a1e, 0xe8e6de, 0xb02020, 0x3a6aa8]), GLOSS, 12, 9), tx + 0.04, top + 0.5, 0), at(block(0.06, 0.1, 0.24, 0, GLASS), tx + 0.21, top + 0.5, 0), at(block(0.06, 0.05, 0.7, TRIM), hands[0], hands[1], 0));
    for (const z of [-0.2, 0.2]) g.add(rod([tx, top + 0.22, z], [hands[0], hands[1], z * 1.4], 0.06, jacket), rod([sx, seat, z * 0.8], [sx + 0.42, seat - 0.08, z * 1.05], 0.08, 0x2c3442), rod([sx + 0.42, seat - 0.08, z * 1.05], [sx + 0.36, 0.42, z * 1.05], 0.07, 0x2c3442));
    if (kind === 'sidecar') g.add(at(size(ball(0.5, col, PAINT, 14, 10), 1.35, 0.6, 0.7), -0.1, 0.55, 0.62), at(person(), -0.2, 0.82, 0.62), at(flip(tube(0.27, 0.27, 0.12, TIRE, MATTE, 14)), -0.15, 0.27, 1.02));
    g.add(at(ball(0.1, HEAD, LAMP, 8, 6), small ? 0.62 : 0.85, small ? 0.98 : 0.93, 0), at(block(0.06, 0.08, 0.16, TAIL, LAMP), small ? -0.88 : -0.95, 0.72, 0));
    return { g, d: kind === 'sidecar' ? 1.2 : 0.7, h: 1.7 };
  },
  truck() {
    const kind = next('truck', ['box', 'tanker', 'timber', 'tipper', 'box', 'mixer', 'piano', 'tractor', 'boat', 'box', 'skip']);
    if (kind === 'tractor') return tractor();
    const g = new THREE.Group();
    cab(g, next('cab paint', [0xe8e8e4, 0x1f3a66, 0xb02020, 0x55595f, 0x3f7a6a, 0xd0a02c]), next('cab', ['flat', 'bonnet', 'tall']));
    g.add(at(block(5.6, 0.25, 1.5, TRIM), -0.08, 0.62, 0)); LORRIES[kind](g);
    wheels(g, [-2.3, -1.4, 2.0], 0.45, 0.82, { w: 0.3 }); lights(g, 2.96, -2.95, 0.72, 0.68);
    return { g, d: 2, h: 2.95 };
  },
  bus() {
    const g = new THREE.Group(), kind = next('bus', ['city', 'double', 'coach', 'school']), col = { city: pick([0xe8e4da, 0x3a72a0]), double: 0xb0342c, coach: 0xd6d2c6, school: 0xe0a82c }[kind], top = kind === 'double' ? 3.75 : 2.95, W = 2.1;
    const row = (y, h, x0, x1, n) => { const w = (x1 - x0) / n; for (let i = 0; i < n; i++) g.add(at(slab(w - 0.13, h, W + 0.03, 0, GLASS, 0.015), x0 + w * (i + 0.5), y, 0)); };
    if (kind === 'school') {
      g.add(shell([[-4, 0.5], [2.9, 0.5], [2.9, 2.85], [2.6, 2.95], [-4, 2.95]], W, col, PAINT, 0.09, 0.2), shell([[2.8, 0.5], [3.95, 0.5], [4, 1.25], [3.85, 1.5], [2.8, 1.62]], 1.8, col, PAINT, 0.08, 0.16), at(block(0.04, 0.85, 1.7, 0, GLASS), 3.0, 2.2, 0), at(block(6.8, 0.07, W + 0.03, TRIM), -0.55, 1.55, 0), at(block(6.8, 0.07, W + 0.03, TRIM), -0.55, 1.05, 0)); row(2.15, 0.72, -3.8, 2.7, 8);
    } else {
      g.add(shell(kind === 'coach' ? [[-4, 0.45], [4, 0.45], [4.08, 1.2], [3.6, 2.95], [-3.9, 2.95]] : [[-4, 0.45], [4, 0.45], [4.05, top - 0.4], [3.88, top], [-4, top]], W, col, PAINT, 0.1, kind === 'coach' ? 0.35 : 0.2));
      if (kind === 'coach') { g.add(shell([[-3.7, 1.65], [3.45, 1.65], [3.2, 2.5], [-3.7, 2.5]], W + 0.02, 0, GLASS, 0, 0.2), shell([[4.02, 1.35], [4.12, 1.35], [3.8, 2.62], [3.7, 2.62]], 1.8, 0, GLASS, 0.02, 0.02)); for (const [x, c] of [[-2.9, 0xb5522c], [-2.4, 0xd8902a], [-1.9, 0x3a6a72]]) g.add(shell([[x, 0.62], [x + 0.35, 0.62], [x + 0.95, 1.55], [x + 0.6, 1.55]], W + 0.015, c, GLOSS, 0, 0)); }
      else { row(kind === 'double' ? 1.85 : 2.1, 0.8, -3.75, 3.6, 6); g.add(at(slab(0.06, 1.2, 1.85, 0, GLASS, 0.02), 4.09, 1.8, 0), at(block(0.05, 0.24, 1.3, 0x17171a), 4.1, 2.62, 0), at(block(0.06, 0.09, 0.9, 0xffb040, LAMP), 4.11, 2.62, 0)); if (kind === 'double') { row(3.1, 0.65, -3.75, 3.85, 7); g.add(at(slab(0.06, 0.65, 1.85, 0, GLASS, 0.02), 4.08, 3.1, 0), at(block(7.9, 0.08, W + 0.03, 0xeee7d6), 0, 2.45, 0)); } }
    }
    if (kind !== 'coach' && kind !== 'school') advert(g, 1.9, 0.72, 0.1, 1.02, 1.062);
    wheels(g, [-2.7, 2.55], 0.5, 0.92, { w: 0.3, arch: W + 0.012 }); lights(g, 4.1, -4.1, 0.8, 0.8);
    return { g, d: W, h: Math.min(top + 0.05, 3.4) };
  },
  icecream() {
    const g = new THREE.Group(), kind = next('ice', ['cone', 'lolly', 'sundae']), stripe = { cone: 0xd889a8, lolly: 0x6aa8b0, sundae: 0xc89a4a }[kind];
    g.add(shell([[-2.1, 0.45], [2.05, 0.45], [2.15, 0.95], [1.85, 1.2], [1.35, 2.55], [-2.1, 2.6]], 1.85, 0xf0e8e0, PAINT, 0.08, 0.16), shell([[1.82, 1.28], [1.9, 1.3], [1.52, 2.3], [1.44, 2.28]], 1.5, 0, GLASS, 0.02, 0.02), shell([[0.85, 1.3], [1.72, 1.3], [1.38, 2.2], [0.85, 2.2]], 1.87, 0, GLASS, 0, 0.07));
    g.add(at(slab(3.6, 0.24, 1.9, stripe, PAINT), -0.2, 0.98, 0));
    for (const s of [-1, 1]) { g.add(at(block(1.6, 0.75, 0.03, 0, GLASS), -0.7, 1.75, s * 0.93), at(block(1.8, 0.07, 0.3, 0xe6ded0), -0.7, 1.34, s * 1)); for (let i = 0; i < 6; i++) g.add(at(block(0.31, 0.05, 0.5, i % 2 ? 0xf0e8e0 : stripe), -1.48 + i * 0.31, 2.2, s * 1.05, s * 0.45)); }
    if (kind === 'cone') { g.add(at(cone(0.36, 0.95, 0xd0a060), -0.6, 3.0, 0, Math.PI)); [[0.42, 3.5], [0.31, 3.82], [0.18, 4.06]].forEach(([r, y]) => g.add(at(size(ball(r, 0xf2d8d4, GLOSS), 1, 0.72, 1), -0.6, y, 0))); }
    else if (kind === 'lolly') g.add(at(slab(0.8, 0.85, 0.36, 0xd8583c, GLOSS, 0.14), -0.6, 3.35, 0), at(slab(0.8, 0.42, 0.37, 0xe8b84a, GLOSS, 0.12), -0.6, 3.85, 0), at(slab(0.18, 0.55, 0.12, 0xd8b88a), -0.6, 2.8, 0));
    else g.add(at(lathe([[0.1, 0], [0.3, 0.04], [0.09, 0.14], [0.12, 0.3], [0.6, 0.72], [0.66, 0.78]], 0xbfd4da, GLOSS), -0.6, 2.58, 0), at(ball(0.34, 0xf2e2c2, GLOSS), -0.82, 3.5, 0), at(ball(0.34, 0x7a4a34, GLOSS), -0.4, 3.52, 0.05), at(ball(0.12, 0xb02028, GLOSS), -0.6, 3.92, 0));
    wheels(g, [-1.3, 1.25], 0.4, 0.84, { arch: 1.862 }); lights(g, 2.15, -2.15, 0.78, 0.6, { round: true });
    return { g, d: 1.85, h: 3.9 };
  },
  monster() {
    const kind = next('monster', ['pickup', 'antique', 'van', 'hatch']), v = car(kind, next('monster paint', [0x2a5a44, 0xb0402a, 0x6a4a8a, 0xd0902a]), { bare: true, wheeled: false }), g = new THREE.Group(), body = v.g;
    body.scale.set(1.08, 1, 1.28); body.position.y = 1.12; g.add(body, at(block(3.4, 0.26, 1.2, TRIM), 0, 1.38, 0));
    for (const x of [-1.4, 1.4]) { for (const z of [-0.5, 0.5]) g.add(rod([x, 0.95, z], [x * 0.7, 1.5, z], 0.09, 0xd0902a, GLOSS)); g.add(at(flip(tube(0.14, 0.14, 2.2, 0x55585c)), x, 0.95, 0)); }
    for (const x of [-1.4, 1.4]) for (const z of [-1.18, 1.18]) { g.add(at(flip(tube(0.95, 0.95, 0.56, TIRE, MATTE, 20)), x, 0.95, z), at(flip(tube(0.5, 0.5, 0.6, RIM, PAINT, 10)), x, 0.95, z), at(flip(tube(0.2, 0.2, 0.66, 0xb0402a, GLOSS, 8)), x, 0.95, z)); for (let k = 0; k < 10; k++) { const a = k * 0.628; g.add(at(block(0.16, 0.14, 0.6, 0x101010), x + Math.cos(a) * 0.95, 0.95 + Math.sin(a) * 0.95, z, 0, 0, a)); } }
    return { g, d: 2.6, h: v.h + 1.15 };
  },
  tank() {
    const g = new THREE.Group(), kind = next('tank', ['round', 'square', 'old']), c = { round: 0x5a6340, square: 0xa3905f, old: 0x56605c }[kind];
    g.add(shell([[-2.5, 0.6], [2.5, 0.6], [2.85, 1.0], [2.35, 1.32], [-2.4, 1.32], [-2.7, 1.0]], 2.3, c, MATTE, 0.08, 0.1));
    for (const z of [-1.1, 1.1]) { g.add(at(shell([[-2.35, 0], [2.3, 0], [2.75, 0.45], [2.5, 0.8], [-2.55, 0.8], [-2.75, 0.45]], 0.5, 0x2a2a26, MATTE, 0.04, 0.25), 0, 0.02, z)); for (let i = 0; i < 6; i++) g.add(at(flip(tube(0.27, 0.27, 0.54, c, MATTE, 12)), -1.95 + i * 0.78, 0.36, z)); g.add(at(slab(5.0, 0.08, 0.62, c), 0, 0.92, z)); }
    if (kind === 'square') g.add(shell([[-1.7, 1.34], [0.9, 1.34], [1.25, 1.62], [0.75, 2.02], [-1.7, 2.05]], 1.9, c, MATTE, 0.07, 0.06), at(slab(0.7, 0.5, 1.6, 0x8a7a52), -1.95, 1.6, 0));
    else if (kind === 'round') g.add(at(size(ball(1.05, c, MATTE, 18, 12), 1.15, 0.72, 0.92), -0.1, 1.35, 0));
    else g.add(at(tube(0.78, 0.9, 0.72, c, MATTE, 16), -0.2, 1.68, 0));
    g.add(at(tube(0.11, 0.13, 2.7, c, MATTE, 10), 2.0, 1.7, 0, 0, 0, Math.PI / 2), at(tube(0.17, 0.17, 0.35, c, MATTE, 10), 3.2, 1.7, 0, 0, 0, Math.PI / 2), at(tube(0.32, 0.34, 0.14, c, MATTE, 12), -0.35, 2.1, 0.25));
    g.add(at(person(0x4a5238), -0.35, 2.2, 0.25), at(tube(0.015, 0.02, 1.3, TRIM, MATTE, 5), -1.1, 2.6, -0.5));
    for (const z of [-0.7, 0.7]) g.add(at(ball(0.1, HEAD, LAMP, 8, 6), 2.72, 1.08, z));
    return { g, d: 2.6, h: 2.1 };
  },
};

// type -> stats. speed is a multiplier on the lane's speed
export const VEHICLES = {
  car: { mass: 1, hp: 1, score: 100, speed: 1 },
  taxi: { mass: 1, hp: 1, score: 120, speed: 1.1 },
  police: { mass: 1.2, hp: 1, score: 200, speed: 1.3 },
  moto: { mass: 0.4, hp: 1, score: 90, speed: 1.5 },
  truck: { mass: 3, hp: 2, score: 300, speed: 0.8 },
  bus: { mass: 4, hp: 3, score: 450, speed: 0.75 },
  icecream: { mass: 2, hp: 2, score: 350, speed: 0.9 },
  monster: { mass: 4, hp: 3, score: 550, speed: 1.1 },
  tank: { mass: 7, hp: 5, score: 900, speed: 0.55 },
};

// heavier and sillier things show up the further you get (d goes 0 -> 1)
export function pickVehicleType(d) {
  const w = [['car', 10], ['taxi', 3], ['moto', d > 0.04 ? 3 : 0], ['truck', d > 0.08 ? 3 : 0], ['police', d > 0.12 ? 2.5 : 0],
    ['bus', d > 0.2 ? 2 : 0], ['icecream', d > 0.28 ? 1.5 : 0], ['monster', d > 0.45 ? 2 : 0], ['tank', d > 0.65 ? 1.5 : 0]];
  let t = rand(0, w.reduce((s, [, x]) => s + x, 0));
  for (const [k, x] of w) { if ((t -= x) <= 0) return k; }
  return 'car';
}

const POOL = { car: 24, taxi: 4, police: 4, moto: 10, truck: 11, bus: 8, icecream: 3, monster: 4, tank: 3 };
const box3 = new THREE.Box3();
const built = type => variant('vehicle ' + type, POOL[type], () => {
  const v = BUILD[type](); weld(v.g);
  box3.setFromObject(v.g); // measure what you can see, and centre it
  const mid = (box3.min.x + box3.max.x) / 2;
  for (const c of v.g.children) c.position.x -= mid;
  v.len = (box3.max.x - box3.min.x) * 0.97;
  return v;
});
export function makeVehicle(type, dir) {
  const t = built(type);
  const outer = new THREE.Group(), g = t.g.clone(true);
  g.rotation.y = dir > 0 ? 0 : Math.PI;
  outer.add(g);
  g.traverse(o => { if (o.userData.spin) outer.spin = o; });
  const s = VEHICLES[type];
  return { mesh: outer, w: t.len, d: t.d, h: t.h, siren: t.siren, type, kind: 'car', mass: s.mass, hp: s.hp, score: s.score, speedFactor: s.speed };
}

// ---------------- Smashable street props ----------------
const IRON = 0x3d4a48;
const PROPS = {
  lamp() {
    const g = new THREE.Group();
    g.add(at(tube(0.13, 0.17, 0.35, IRON, GLOSS, 10), 0, 0.17, 0), at(tube(0.045, 0.075, 2.9, IRON, GLOSS, 8), 0, 1.6, 0), at(tube(0.035, 0.035, 0.7, IRON, GLOSS, 6), 0.3, 3.05, 0, 0, 0, Math.PI / 2 + 0.2));
    g.add(at(tube(0.08, 0.22, 0.16, IRON, GLOSS, 10), 0.66, 3.08, 0), at(ball(0.13, 0xfff0b0, LAMP), 0.66, 2.98, 0));
    return { g, hx: 0.3, hy: 1.6 };
  },
  hydrant() {
    const g = new THREE.Group(), c = 0xc8322a;
    g.add(at(tube(0.2, 0.24, 0.7, c, GLOSS), 0, 0.35, 0), at(ball(0.21, c, GLOSS), 0, 0.72, 0), at(tube(0.07, 0.07, 0.12, 0xd8d4c8, GLOSS, 8), 0, 0.96, 0), at(tube(0.08, 0.08, 0.68, c, GLOSS), 0, 0.45, 0, 0, 0, Math.PI / 2), at(tube(0.27, 0.27, 0.07, c, GLOSS), 0, 0.12, 0));
    return { g, hx: 0.3, hy: 0.45 };
  },
  mailbox() {
    const g = new THREE.Group();
    g.add(at(tube(0.05, 0.05, 0.9, 0x6a5040), 0, 0.45, 0), at(slab(0.45, 0.34, 0.75, 0x2f4f84, GLOSS), 0, 1.0, 0), at(flip(tube(0.225, 0.225, 0.75, 0x2f4f84, GLOSS, 14)), 0, 1.16, 0), at(block(0.03, 0.26, 0.05, 0xc8322a), 0.24, 1.3, 0.1), at(block(0.03, 0.1, 0.16, 0xc8322a), 0.24, 1.38, 0.16));
    return { g, hx: 0.35, hy: 0.65 };
  },
  trash() {
    const g = new THREE.Group(), c = 0x4a7a56;
    g.add(at(tube(0.32, 0.28, 0.9, c, GLOSS), 0, 0.45, 0), at(tube(0.36, 0.36, 0.08, 0x3a5f45, GLOSS), 0, 0.93, 0), at(blob(0.24, 0x26282c, { detail: 1 }), 0.05, 1.0, 0));
    return { g, hx: 0.35, hy: 0.5 };
  },
  barrel() {
    const g = new THREE.Group();
    g.add(at(tube(0.38, 0.38, 1.05, 0xcf3a22, GLOSS, 16), 0, 0.52, 0)); for (const y of [0.25, 0.8]) g.add(at(tube(0.4, 0.4, 0.07, 0xecc02c, GLOSS, 16), 0, y, 0));
    g.add(at(tube(0.06, 0.06, 0.05, 0x2a2a2a, GLOSS, 8), 0.18, 1.06, 0.1));
    return { g, hx: 0.4, hy: 0.55 };
  },
  cone() {
    const g = new THREE.Group();
    g.add(at(cone(0.26, 0.75, 0xe8702a, GLOSS, 16), 0, 0.42, 0), at(tube(0.13, 0.19, 0.16, 0xf0eee6, GLOSS, 16), 0, 0.42, 0), at(slab(0.6, 0.06, 0.6, 0xe8702a, GLOSS, 0.02), 0, 0.03, 0));
    return { g, hx: 0.3, hy: 0.4 };
  },
  bench() {
    const g = new THREE.Group();
    for (const z of [-0.17, 0, 0.17]) g.add(at(slab(1.8, 0.07, 0.14, 0xa8763f, MATTE, 0.02), 0, 0.5, z));
    for (const y of [0.72, 0.9]) g.add(at(slab(1.8, 0.14, 0.06, 0xa8763f, MATTE, 0.02), 0, y, 0.24, -0.12));
    for (const x of [-0.75, 0.75]) g.add(at(block(0.07, 0.5, 0.45, 0x33363a), x, 0.25, 0), at(block(0.07, 0.55, 0.07, 0x33363a), x, 0.72, 0.28));
    return { g, hx: 0.9, hy: 0.45 };
  },
  // ---- gardens and streets ----
  gnome() {
    const g = new THREE.Group();
    g.add(at(tube(0.17, 0.26, 0.42, 0x3f6a94, GLOSS), 0, 0.3, 0), at(tube(0.23, 0.25, 0.1, 0x3a2a20), 0, 0.05, 0), at(ball(0.17, 0xe2b08c), 0, 0.58, 0), at(cone(0.19, 0.5, 0xb8382c, GLOSS), 0, 0.9, 0), at(size(ball(0.17, 0xeeeae0), 1, 1.25, 0.7), 0, 0.46, 0.1), at(ball(0.05, 0xd88a70), 0, 0.59, 0.17), rod([0.24, 0, 0.12], [0.24, 0.85, 0.12], 0.02, 0x7a5a3a));
    return { g, hx: 0.3, hy: 0.55 };
  },
  planter() {
    const g = new THREE.Group(); g.add(at(tube(0.42, 0.3, 0.46, 0xb0654a), 0, 0.23, 0), at(tube(0.46, 0.46, 0.09, 0xb0654a), 0, 0.45, 0), at(blob(0.38, 0x4f7f3c, { detail: 1 }), 0, 0.62, 0));
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.13 + (i % 3) * 0.11; g.add(at(ball(0.08, [0xd8567a, 0xe8c04a, 0xf0ece0][i % 3], MATTE, 7, 5), Math.cos(a) * r, 0.98 - r * 0.6, Math.sin(a) * r)); }
    return { g, hx: 0.42, hy: 0.5 };
  },
  wheelbarrow() {
    const g = new THREE.Group();
    g.add(shell([[-0.35, 0.42], [0.3, 0.42], [0.55, 0.8], [-0.55, 0.75]], 0.62, 0x4a7a5a, GLOSS, 0.03, 0.05), at(blob(0.36, 0x6a5038, { flat: 0.5, detail: 1 }), 0, 0.76, 0), at(flip(tube(0.2, 0.2, 0.1, TIRE)), 0.5, 0.2, 0));
    for (const z of [-0.22, 0.22]) g.add(rod([0.45, 0.25, z * 0.4], [-0.95, 0.62, z * 1.2], 0.03, 0x8a6a48), rod([-0.35, 0.42, z], [-0.42, 0, z], 0.03, 0x3a3c40));
    return { g, hx: 0.6, hy: 0.42 };
  },
  meter() {
    const g = new THREE.Group(); g.add(at(tube(0.05, 0.07, 1.05, 0x5a5f64, GLOSS, 8), 0, 0.52, 0), at(slab(0.3, 0.42, 0.2, 0x6f777c, GLOSS, 0.06), 0, 1.22, 0), at(block(0.2, 0.12, 0.02, 0x1f2a30), 0, 1.3, 0.105), at(block(0.14, 0.04, 0.02, 0xc8322a), 0, 1.13, 0.105));
    return { g, hx: 0.25, hy: 0.7 };
  },
  papers() {
    const g = new THREE.Group(); g.add(at(slab(0.62, 0.85, 0.48, 0xb8852c, GLOSS), 0, 0.62, 0), at(block(0.44, 0.34, 0.02, 0xeceade), 0, 0.78, 0.245), at(block(0.36, 0.07, 0.03, 0x2a2a2e), 0, 0.88, 0.245), at(block(0.36, 0.1, 0.03, 0x9a9a96), 0, 0.72, 0.245)); for (const x of [-0.24, 0.24]) g.add(at(block(0.05, 0.2, 0.4, 0x33363a), x, 0.1, 0));
    return { g, hx: 0.38, hy: 0.52 };
  },
  bags() {
    const g = new THREE.Group(); g.add(at(blob(0.36, 0x26282d, { detail: 1, lump: 0.12 }, GLOSS), -0.2, 0.28, 0), at(blob(0.3, 0x33373d, { detail: 1, lump: 0.12 }, GLOSS), 0.27, 0.24, 0.1), at(blob(0.25, 0x26282d, { detail: 1, lump: 0.12 }, GLOSS), 0.08, 0.58, -0.05), at(slab(0.3, 0.05, 0.3, 0xb8925e), 0.38, 0.5, 0.1, 0.3, 0.4, 0.2));
    return { g, hx: 0.5, hy: 0.4 };
  },
  // ---- the countryside ----
  hay() { const g = new THREE.Group(); g.add(at(flip(tube(0.52, 0.52, 0.95, 0xcfab58)), 0, 0.52, 0), at(flip(tube(0.38, 0.38, 0.98, 0xb08c44)), 0, 0.52, 0), at(flip(tube(0.2, 0.2, 1.01, 0xcfab58, MATTE, 10)), 0, 0.52, 0), at(flip(hoop(0.525, 0.02, 0x8a6a34, MATTE, 4, 16)), 0, 0.52, 0)); g.children[3].rotation.x = 0; return { g, hx: 0.5, hy: 0.52 }; },
  scarecrow() {
    const g = new THREE.Group(); g.add(at(tube(0.05, 0.05, 1.5, 0x7a5a3a, MATTE, 6), 0, 0.75, 0), at(block(1.4, 0.07, 0.07, 0x7a5a3a), 0, 1.15, 0), at(pill(0.2, 0.4, 0x8a4a34), 0, 0.95, 0), at(ball(0.2, 0xd8b878), 0, 1.5, 0), at(tube(0.34, 0.36, 0.04, 0x8a6a3a), 0, 1.62, 0), at(tube(0.15, 0.2, 0.2, 0x8a6a3a), 0, 1.72, 0));
    for (const x of [-0.45, 0.45]) g.add(at(tube(0.11, 0.09, 0.5, 0x8a4a34, MATTE, 8), x, 1.15, 0, 0, 0, Math.PI / 2), at(cone(0.09, 0.2, 0xd8b050, MATTE, 6), x * 1.65, 1.15, 0, 0, 0, Math.sign(x) * 1.57)); for (const x of [-0.07, 0.07]) g.add(at(ball(0.03, 0x1a1a1a, MATTE, 6, 5), x, 1.53, 0.18));
    return { g, hx: 0.45, hy: 0.9 };
  },
  churn() { const g = new THREE.Group(); g.add(lathe([[0.27, 0], [0.28, 0.6], [0.17, 0.78], [0.17, 0.9], [0.22, 0.95], [0.2, 1], [0, 1.02]], 0xb4b9bc, PAINT), at(hoop(0.09, 0.02, 0x8a8f92, PAINT, 5, 12), 0.26, 0.62, 0), at(hoop(0.09, 0.02, 0x8a8f92, PAINT, 5, 12), -0.26, 0.62, 0)); return { g, hx: 0.32, hy: 0.5 }; },
  // ---- the games ----
  hurdle() { const g = new THREE.Group(); for (let i = 0; i < 5; i++) g.add(at(block(0.32, 0.18, 0.05, i % 2 ? 0x24262a : 0xf0eee6), -0.64 + i * 0.32, 0.85, 0)); for (const x of [-0.75, 0.75]) g.add(at(block(0.05, 0.85, 0.05, 0xb8bcc0), x, 0.42, 0), at(block(0.05, 0.05, 0.6, 0xb8bcc0), x, 0.03, 0.2)); return { g, hx: 0.8, hy: 0.46 }; },
  bottle() { const g = new THREE.Group(); g.add(lathe([[0, 0], [0.24, 0], [0.26, 0.1], [0.23, 0.42], [0.26, 0.7], [0.24, 0.85], [0.1, 0.95]], 0x5a9ab8, GLOSS), at(tube(0.13, 0.15, 0.14, 0xe8e4d8, GLOSS), 0, 1, 0), at(tube(0.05, 0.07, 0.12, 0xc8322a, GLOSS), 0, 1.12, 0), at(tube(0.265, 0.265, 0.22, 0xf0ede2), 0, 0.45, 0)); return { g, hx: 0.3, hy: 0.58 }; },
  podium() { const g = new THREE.Group(); [[0, 0.7, 0xc8a03a], [-0.5, 0.48, 0xa8adb2], [0.5, 0.32, 0xa86a3c]].forEach(([x, h, c]) => g.add(at(slab(0.5, h, 0.55, 0xe6e4da, MATTE, 0.02), x, h / 2, 0), at(tube(0.13, 0.13, 0.03, c, PAINT, 14), x, h * 0.6, 0.285, Math.PI / 2))); return { g, hx: 0.75, hy: 0.35 }; },
  // ---- hot places and cold ones ----
  spike() { const g = new THREE.Group(); for (const [x, z, h, t] of [[0, 0, 1.3, 0.05], [-0.25, 0.1, 0.85, 0.3], [0.25, -0.05, 0.95, -0.28], [0.08, 0.25, 0.6, -0.1]]) g.add(at(cone(0.2, h, 0x2c2630, GLOSS, 5), x, h * 0.45, z, 0, x * 9, t)); g.add(at(blob(0.34, 0x3a3030, { flat: 0.4, detail: 1 }), 0, 0.08, 0)); return { g, hx: 0.42, hy: 0.6 }; },
  extinguisher() { const g = new THREE.Group(); g.add(lathe([[0, 0], [0.19, 0], [0.2, 0.05], [0.2, 0.68], [0.12, 0.84], [0.06, 0.9]], 0xc03028, GLOSS), at(block(0.26, 0.06, 0.08, 0x202226), 0.05, 0.96, 0), at(block(0.22, 0.26, 0.02, 0xe8e4d8), 0, 0.42, 0.2), rod([0.05, 0.92, 0.05], [0.22, 0.5, 0.12], 0.025, 0x202226), at(cone(0.06, 0.2, 0x202226), 0.24, 0.42, 0.13)); return { g, hx: 0.3, hy: 0.5 }; },
  dish() { const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const a = i * 2.1; g.add(rod([Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42], [0, 0.65, 0], 0.03, 0x9a9ea6, GLOSS)); } const d = lathe([[0.02, 0], [0.3, 0.05], [0.5, 0.17], [0.52, 0.19], [0.3, 0.09], [0.02, 0.05]], 0xe4e4e8, GLOSS); g.add(at(group(d, rod([0, 0.05, 0], [0, 0.42, 0], 0.02, 0x9a9ea6), at(ball(0.05, 0xc8702c), 0, 0.43, 0)), 0, 0.72, 0, 0.75, 0, -0.35)); return { g, hx: 0.45, hy: 0.6 }; },
  flag() { const g = new THREE.Group(); g.add(at(tube(0.03, 0.03, 1.7, 0xd8dade, GLOSS, 6), -0.3, 0.85, 0), at(slab(0.8, 0.5, 0.04, 0x5f8a4a, MATTE, 0.015), 0.12, 1.4, 0), at(ball(0.1, 0xb8d86a, MATTE, 10, 8), 0.02, 1.43, 0.02), at(ball(0.1, 0xb8d86a, MATTE, 10, 8), 0.22, 1.43, 0.02), at(ball(0.04, 0x1a1a1a, MATTE, 6, 5), 0.02, 1.45, 0.11), at(ball(0.04, 0x1a1a1a, MATTE, 6, 5), 0.22, 1.45, 0.11), at(blob(0.2, 0x7a7a84, { flat: 0.4, detail: 1 }), -0.3, 0.03, 0)); return { g, hx: 0.35, hy: 0.85 }; },
  crystal() { const g = new THREE.Group(); for (const [x, z, h, t, c] of [[0, 0, 1.0, 0.08, 0x8a7ac0], [-0.22, 0.12, 0.65, 0.4, 0x7a9ac8], [0.24, 0, 0.75, -0.35, 0xa88ac8], [0.05, 0.28, 0.45, -0.1, 0x8ab0c8]]) g.add(at(size(gem(0.2, c), 1, h * 2.6, 1), x, h * 0.42, z, 0, x * 7, t)); g.add(at(blob(0.32, 0x6c6c78, { flat: 0.35, detail: 1 }), 0, 0.04, 0)); return { g, hx: 0.4, hy: 0.52 }; },
  // ---- dinner ----
  shaker() { // parmesan
    const g = new THREE.Group();
    g.add(at(tube(0.34, 0.4, 0.9, 0xefe4c0, GLOSS), 0, 0.45, 0), at(lathe([[0.37, 0], [0.37, 0.14], [0.28, 0.24], [0, 0.27]], 0xb8bdc2, PAINT), 0, 0.9, 0), at(tube(0.405, 0.42, 0.3, 0x4a7a32, GLOSS), 0, 0.45, 0));
    return { g, hx: 0.4, hy: 0.55 };
  },
  oil() { const g = new THREE.Group(); g.add(lathe([[0, 0], [0.27, 0], [0.29, 0.06], [0.29, 0.62], [0.1, 0.92], [0.09, 1.2]], 0x9a9a34, GLOSS), at(tube(0.11, 0.11, 0.12, 0x2a2a20), 0, 1.24, 0), at(tube(0.3, 0.3, 0.3, 0xeee4c4), 0, 0.36, 0), at(ball(0.09, 0x55702c), 0, 0.38, 0.27)); return { g, hx: 0.32, hy: 0.65 }; },
  mill() { const g = new THREE.Group(); g.add(lathe([[0, 0], [0.3, 0], [0.3, 0.1], [0.19, 0.4], [0.24, 0.65], [0.17, 0.78], [0.22, 0.88], [0.24, 1.02], [0.12, 1.17], [0, 1.2]], 0x6a4028, GLOSS), at(ball(0.07, 0xc8ccd0, PAINT, 8, 6), 0, 1.24, 0)); return { g, hx: 0.32, hy: 0.62 }; },
  garlic() { const g = new THREE.Group(); for (let i = 0; i < 6; i++) { const a = i * 1.047; g.add(at(size(ball(0.26, i % 2 ? 0xe9e0d2 : 0xdccfc6, MATTE, 8, 6), 0.8, 1.15, 0.8), Math.cos(a) * 0.17, 0.3, Math.sin(a) * 0.17)); } g.add(at(cone(0.13, 0.5, 0xd8cbb4), 0, 0.72, 0, 0, 0, -0.12)); return { g, hx: 0.4, hy: 0.45 }; },
  chunk() { const g = new THREE.Group(); g.add(at(shell([[-0.5, 0], [0.5, 0], [0.5, 0.42], [-0.45, 0.62]], 0.55, 0xe6bf5a, MATTE, 0.04, 0.05), 0, 0.03, 0)); for (const [x, y, r] of [[-0.2, 0.3, 0.1], [0.15, 0.22, 0.07], [0.3, 0.36, 0.05], [-0.02, 0.47, 0.05]]) g.add(at(flip(tube(r, r, 0.57, 0xb8882c, MATTE, 10)), x, y, 0)); return { g, hx: 0.52, hy: 0.33 }; },
};
Object.assign(PROPS, OFFICE_PROPS, MARKET_PROPS, AIRPORT_PROPS, FLATPAKK_PROPS, WARD_PROPS, NIGHT_PROPS, PIANO_PROPS);
export const PROP_SETS = {
  suburb: ['hydrant', 'mailbox', 'trash', 'cone', 'barrel', 'bench', 'gnome', 'planter', 'wheelbarrow'],
  country: ['mailbox', 'bench', 'cone', 'barrel', 'hay', 'scarecrow', 'churn', 'wheelbarrow'],
  stadium: ['cone', 'cone', 'barrel', 'bench', 'hurdle', 'bottle', 'podium'],
  city: ['trash', 'barrel', 'bench', 'hydrant', 'cone', 'meter', 'papers', 'bags', 'planter'],
  volcano: ['barrel', 'barrel', 'spike', 'extinguisher'],
  space: ['barrel', 'barrel', 'dish', 'flag', 'crystal'],
  pizza: ['shaker', 'barrel', 'oil', 'mill', 'garlic', 'chunk'],
  skate: ['cone', 'cone', 'trash', 'bench', 'barrel', 'planter'],
};
export function makeProp(type) {
  const p = variant('prop ' + type, 1, () => { const v = PROPS[type](); weld(v.g); return v; });
  return { mesh: p.g.clone(true), type, hx: p.hx, hy: p.hy, bits: p.bits };
}
// build the whole showroom up front, so no model has to be made in the middle of a run
export function stock() {
  for (const type of Object.keys(POOL)) for (let i = 0; i < POOL[type]; i++) built(type);
  for (const type of Object.keys(PROPS)) makeProp(type);
}
