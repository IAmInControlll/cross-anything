import * as THREE from 'three';
import { G, rand } from './game.js';
import { MATTE, GLOSS, PAINT, GLASS, LAMP, at, size, group, ball, tube, block, pill, cone, hoop, lathe, disc, tread, weld, rod, slab, shell, blob } from './kit.js';
import { makeCharacter } from './characters.js';

// Everything the life events (lifeevents.js) put in the world. All of it is built while the page loads, never mid-run.
const live = (o, name) => { o.userData.live = true; o.name = name; return o; };
const FACE = 0x1d1712;

// ---------- people who walk slowly ----------
const SKIN = [0xf1c27d, 0x8d5524, 0xffdbac, 0xc68642, 0xe0ac69, 0x6b4226];
const COATS = [0x8a4a58, 0x4d6a86, 0xb98a3c, 0x55705a, 0x7a5a7c, 0xa8583a, 0x3f4a5c, 0x9a9184];
function person(i) {
  const g = group(), skin = SKIN[i % 6], coat = COATS[i % 8], legs = [0x39404c, 0x5a4a3a, 0x2e3a52][i % 3], hair = [0xd8d2c8, 0x3a2618, 0x9a5a2c, 0x1c1714][i % 4], wide = 1 + (i * 3 % 4) * 0.07;
  g.add(size(at(pill(0.2, 0.34, coat, MATTE, 14), 0, 0.98, 0), wide, 1, 0.86 * wide), size(at(tube(0.2, 0.27, 0.3, coat, MATTE, 16), 0, 0.72, 0), wide, 1, 0.9 * wide));
  g.add(at(hoop(0.115, 0.05, i % 2 ? 0xd9c9a4 : 0xb03a3a), 0, 1.3, 0, Math.PI / 2), at(ball(0.175, skin, MATTE, 18, 14), 0, 1.47, 0), at(ball(0.035, skin), 0, 1.45, -0.175));
  for (const s of [-1, 1]) g.add(at(ball(0.026, FACE, GLOSS, 8, 6), s * 0.062, 1.5, -0.157), at(ball(0.036, skin, MATTE, 8, 6), s * 0.172, 1.46, 0));
  g.add(at(size(ball(0.03, 0x8a3a30), 1.3, 0.45, 0.5), 0, 1.395, -0.158));
  g.add(size(at(ball(0.187, hair, MATTE, 16, 12), 0, 1.515, 0.028), 1.02, 0.94, 0.98));
  if (i % 4 === 0) g.add(at(ball(0.08, hair), 0, 1.68, 0.09)); // a bun
  if (i % 4 === 1) g.add(at(tube(0.17, 0.19, 0.12, 0x4a5240), 0, 1.63, 0), at(tube(0.27, 0.27, 0.02, 0x4a5240, MATTE, 20), 0, 1.58, 0));
  if (i % 4 === 2) g.add(at(ball(0.19, 0xc8503a, MATTE, 16, 10), 0, 1.56, 0.02), at(ball(0.055, 0xf0e8d8), 0, 1.77, 0.02));
  if (i % 3 === 0) g.add(at(slab(0.3, 0.36, 0.16, 0x6a4a34, MATTE, 0.05), 0, 1.03, 0.24)); // rucksack
  for (const s of [-1, 1]) {
    const leg = live(at(group(), s * 0.1, 0.62, 0), 'leg'), arm = live(at(group(), s * 0.24 * wide, 1.2, 0), 'arm'); leg.userData.beat = s; arm.userData.beat = -s;
    leg.add(at(pill(0.075, 0.38, legs), 0, -0.26, 0), at(size(ball(0.09, 0x2a2420), 0.85, 0.6, 1.4), 0, -0.55, -0.035));
    arm.add(at(pill(0.062, 0.36, coat), 0, -0.2, 0), at(ball(0.062, skin), 0, -0.46, 0)); arm.rotation.z = s * 0.1;
    if (s > 0 && i % 2) arm.add(at(slab(0.09, 0.32, 0.3, [0xe8dfc8, 0xc89a3a, 0x7fa3b8][i % 3], MATTE, 0.03), 0, -0.74, 0), at(hoop(0.09, 0.012, 0x8a7a5a, MATTE, 6, 14, Math.PI), 0, -0.58, 0, 0, Math.PI / 2)); // shopping
    weld(leg); weld(arm); g.add(leg, arm);
  }
  return weld(g);
}

// ---------- a wasp with a grudge ----------
function wasp() {
  const g = group(), c = [0xf2b81c, 0x241a14];
  for (let i = 0; i < 6; i++) g.add(size(at(ball([0.1, 0.13, 0.14, 0.125, 0.1, 0.06][i], c[i % 2], GLOSS, 14, 10), 0, -i * 0.018, 0.06 + i * 0.07), 1, 0.95, 0.62));
  g.add(at(cone(0.022, 0.13, 0x241a14, GLOSS, 8), 0, -0.12, 0.51, Math.PI / 2), at(ball(0.115, 0x4a3218, MATTE, 14, 10), 0, 0.02, -0.06), at(ball(0.11, 0xf2b81c, GLOSS, 14, 10), 0, 0.01, -0.22));
  for (const s of [-1, 1]) {
    g.add(at(ball(0.052, 0xf6f3ea, GLOSS, 12, 9), s * 0.062, 0.04, -0.295), at(ball(0.026, FACE, GLOSS, 8, 6), s * 0.055, 0.035, -0.338), at(pill(0.014, 0.08, 0x241a14), s * 0.058, 0.108, -0.31, 0, 0, Math.PI / 2 - s * 0.55)); // furious
    g.add(rod([s * 0.03, 0.1, -0.26], [s * 0.1, 0.24, -0.36], 0.009, 0x241a14));
    for (const z of [-0.1, 0, 0.1]) g.add(rod([s * 0.06, -0.05, z], [s * 0.13, -0.19, z + 0.03], 0.01, 0x241a14));
    const w = live(at(group(), s * 0.05, 0.11, -0.02), 'wing'); w.userData.side = s; w.add(new THREE.Mesh(WING, WINGS)); w.children[0].scale.x = s; g.add(w);
  }
  weld(g); return g;
}
const WINGS = new THREE.MeshStandardMaterial({ color: 0xeaf2f4, roughness: 0.4, transparent: true, opacity: 0.62, side: THREE.DoubleSide });
const WING = new THREE.CircleGeometry(0.17, 16).rotateX(-Math.PI / 2).scale(1.35, 1, 0.75).translate(0.23, 0, 0.04);

// ---------- an alarm clock on legs ----------
function clock() {
  const g = group(), red = 0xc8402e, steel = 0xc6c4bc, r = 0.4;
  g.add(at(tube(r, r, 0.26, red, GLOSS, 36), 0, 0.62, 0, Math.PI / 2), at(hoop(r - 0.01, 0.035, steel, GLOSS, 10, 40), 0, 0.62, -0.13), at(disc(r - 0.03, 0xfaf4e2, MATTE, 36), 0, 0.62, -0.134, 0, Math.PI));
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.add(at(block(i % 3 ? 0.014 : 0.026, i % 3 ? 0.035 : 0.06, 0.01, FACE), Math.sin(a) * 0.315, 0.62 + Math.cos(a) * 0.315, -0.138, 0, 0, -a)); }
  g.add(at(block(0.03, 0.2, 0.012, FACE), 0, 0.52, -0.146), at(block(0.022, 0.26, 0.012, FACE), 0, 0.5, -0.15)); // half past six
  for (const s of [-1, 1]) {
    g.add(at(ball(0.05, 0xf6f3ea, GLOSS), s * 0.12, 0.7, -0.14), at(ball(0.024, FACE, GLOSS), s * 0.115, 0.695, -0.185), at(pill(0.015, 0.1, FACE), s * 0.12, 0.785, -0.16, 0, 0, Math.PI / 2 - s * 0.4));
    const leg = live(at(group(), s * 0.18, 0.3, 0), 'leg'); leg.userData.beat = s; leg.add(at(pill(0.04, 0.17, 0x3a3632), 0, -0.13, 0), at(size(ball(0.08, 0x3a3632), 0.9, 0.6, 1.4), 0, -0.26, -0.03)); weld(leg); g.add(leg);
  }
  const bells = live(at(group(), 0, 1.0, 0), 'bells');
  for (const s of [-1, 1]) bells.add(at(size(ball(0.17, steel, GLOSS, 18, 12), 1, 0.72, 1), s * 0.22, 0.08, 0, 0, 0, -s * 0.5), at(ball(0.035, FACE, GLOSS), s * 0.28, 0.2, 0));
  bells.add(rod([0, -0.02, 0], [0, 0.13, 0], 0.018, 0x3a3632), at(ball(0.05, 0x3a3632), 0, 0.15, 0), at(hoop(0.2, 0.02, steel, GLOSS, 8, 20, Math.PI), 0, 0.17, 0));
  weld(bells); g.add(bells);
  return weld(g);
}

// ---------- an umbrella. The hand goes at the origin ----------
function gores(pts, colours, flip) {
  const geo = new THREE.LatheGeometry((flip ? [...pts].reverse() : pts).map(([x, y]) => new THREE.Vector2(x, y)), 8).toNonIndexed(), n = geo.attributes.position.count, a = new Float32Array(n * 3), c = new THREE.Color();
  for (let i = 0; i < n; i++) { c.set(colours[Math.floor(i / (n / 8)) % colours.length]).toArray(a, i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); geo.computeVertexNormals(); return new THREE.Mesh(geo, MATTE);
}
function umbrella() {
  const g = group(), top = live(at(group(), 0, 1.25, 0), 'canopy'), arc = [[1.02, 0], [0.92, 0.14], [0.68, 0.28], [0.36, 0.37], [0, 0.4]];
  g.add(at(tube(0.016, 0.016, 1.5, 0x4a4640, GLOSS, 8), 0, 0.6, 0), at(tube(0.034, 0.034, 0.2, 0x7a4a2a, GLOSS, 10), 0, 0, 0), at(hoop(0.075, 0.03, 0x7a4a2a, GLOSS, 8, 14, Math.PI), 0.075, -0.1, 0, Math.PI));
  top.add(gores(arc, [0xc8402e, 0xf2e6cc]), gores(arc.map(([x, y]) => [x * 0.99, y - 0.012]), [0x7a2a20, 0xb0a68e], true), at(cone(0.02, 0.14, 0x4a4640, GLOSS, 8), 0, 0.46, 0));
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; top.add(rod([0, 0.1, 0], [Math.sin(a) * 0.62, 0.27, Math.cos(a) * 0.62], 0.008, 0x8a8a86), at(ball(0.022, 0x4a4640, GLOSS, 8, 6), Math.sin(a) * 1.02, 0, Math.cos(a) * 1.02)); }
  weld(top); g.add(top); return weld(g);
}

// ---------- the delivery van and what comes out of it ----------
function van() {
  const g = group(), body = 0xe9e2cf, stripe = 0x4a6a52;
  g.add(at(slab(2.5, 1.65, 1.6, body, PAINT, 0.09), -0.5, 1.2, 0), at(shell([[0.7, 0.4], [1.95, 0.4], [1.98, 0.95], [1.5, 1.12], [1.1, 1.78], [0.7, 1.78]], 1.54, body, PAINT), 0, 0, 0), at(slab(3.7, 0.24, 1.5, 0x33363a, MATTE, 0.05), 0.1, 0.36, 0));
  g.add(at(shell([[1.16, 1.12], [1.5, 1.12], [1.18, 1.66], [1.05, 1.66]], 1.58, 0xffffff, GLASS, 0.02), 0.03, 0, 0), at(block(2.5, 0.26, 1.63, stripe, PAINT), -0.5, 0.78, 0));
  for (const s of [-1, 1]) { g.add(at(slab(0.62, 0.52, 0.05, 0xb98a52, MATTE, 0.02), -0.55, 1.42, s * 0.8), at(block(0.09, 0.53, 0.07, 0xe8dcc0), -0.55, 1.42, s * 0.81), at(ball(0.1, 0xfff0c0, LAMP, 10, 8), 1.95, 0.72, s * 0.52)); }
  for (const [x, y] of [[-1.05, 2.22], [-0.45, 2.17], [0.2, 2.26]]) g.add(at(slab(0.5, 0.36 + (x + 1) * 0.05, 0.6, 0xb98a52, MATTE, 0.03), x, y, 0, 0, x));
  for (const x of [-1.15, 1.2]) for (const z of [-0.72, 0.72]) { const w = live(at(group(), x, 0.34, z), 'wheel'); w.add(at(tread(0.34, 0.2, 0x1c1c1e, 18), 0, 0, 0), at(disc(0.34, 0x1c1c1e, MATTE, 18), 0, 0, 0.1), at(disc(0.34, 0x1c1c1e, MATTE, 18), 0, 0, -0.1, 0, Math.PI), at(tube(0.17, 0.17, 0.22, 0xb9b6ac, GLOSS, 10), 0, 0, 0, Math.PI / 2)); for (const k of [0, 1]) w.add(at(block(0.06, 0.28, 0.23, 0x6a675f), 0, 0, 0, 0, 0, k * Math.PI / 2)); weld(w); g.add(w); }
  return weld(g);
}
function parcel() {
  const g = group(); // stands on the floor
  g.add(at(slab(0.7, 0.56, 0.6, 0xb98a52, MATTE, 0.03), 0, 0.28, 0), at(block(0.13, 0.575, 0.615, 0xe3d3ae), 0, 0.28, 0), at(block(0.2, 0.012, 0.15, 0xf6f1e4), 0.2, 0.566, 0.1), at(block(0.012, 0.16, 0.2, 0xc8402e), 0.352, 0.34, -0.1));
  return weld(g);
}
function ring() { return new THREE.Mesh(new THREE.RingGeometry(0.86, 1.1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffc62e, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide })); }

function charger() {
  const g = group(), w = 0xf4f1e8;
  g.add(at(slab(0.5, 0.5, 0.42, w, GLOSS, 0.09), 0, 0.72, 0), at(block(0.05, 0.24, 0.1, 0xb9b6ac, GLOSS), -0.12, 1.06, 0), at(block(0.05, 0.24, 0.1, 0xb9b6ac, GLOSS), 0.12, 1.06, 0), at(tube(0.05, 0.05, 0.12, w), 0, 0.42, 0));
  g.add(at(shell([[0.06, 0.17], [-0.12, -0.03], [-0.01, -0.03], [-0.06, -0.17], [0.12, 0.03], [0.01, 0.03]], 0.02, 0xe0a020, GLOSS, 0, 0), 0, 0.72, -0.215), at(shell([[0.06, 0.17], [-0.12, -0.03], [-0.01, -0.03], [-0.06, -0.17], [0.12, 0.03], [0.01, 0.03]], 0.02, 0xe0a020, GLOSS, 0, 0), 0, 0.72, 0.215));
  for (let i = 0; i < 3; i++) g.add(at(hoop(0.2 - i * 0.02, 0.026, w, MATTE, 8, 26), 0, 0.17 + i * 0.05, 0, Math.PI / 2 + 0.12 * (i - 1)));
  g.add(rod([0, 0.38, 0], [0.17, 0.25, 0], 0.026, w), rod([0.18, 0.17, 0], [0.36, 0.1, 0.1], 0.026, w), at(slab(0.14, 0.06, 0.1, w, GLOSS, 0.015), 0.4, 0.09, 0.12, 0, -0.6));
  return weld(g);
}

// ---------- a roof over your head, and the furniture if you lose it ----------
function roof() {
  const g = group(), tile = 0xb04a34;
  for (const s of [-1, 1]) { g.add(at(slab(1.55, 0.09, 1.9, tile, MATTE, 0.03), s * 0.6, 0.38, 0, 0, 0, -s * 0.62)); for (let i = 0; i < 4; i++) g.add(at(block(0.05, 0.06, 1.92, 0x8a3626), s * (0.18 + i * 0.32), 0.71 - i * 0.228, 0, 0, 0, -s * 0.62)); }
  g.add(at(pill(0.06, 1.8, 0x8a3626), 0, 0.84, 0, Math.PI / 2), at(shell([[-1.0, 0], [1.0, 0], [0, 0.72]], 1.5, 0xe9dcc0, MATTE, 0.02, 0.02), 0, 0.02, 0));
  g.add(at(slab(0.28, 0.62, 0.3, 0x9a5a44, MATTE, 0.02), 0.55, 0.78, 0.3), at(tube(0.08, 0.1, 0.2, 0x7a3a28), 0.55, 1.15, 0.3), at(tube(0.17, 0.17, 0.04, 0x8fb4c4, GLOSS, 20), 0, 0.33, 0.78, Math.PI / 2), at(hoop(0.17, 0.03, 0xf6f1e4), 0, 0.33, 0.79));
  return weld(g);
}
const HOME = [
  () => { const g = group(), c = 0x7a5a7c; g.add(at(slab(1.9, 0.42, 0.85, c, MATTE, 0.1), 0, 0.33, 0), at(slab(1.9, 0.62, 0.28, c, MATTE, 0.1), 0, 0.68, 0.34)); for (const s of [-1, 1]) g.add(at(slab(0.26, 0.42, 0.9, 0x6a4c6c, MATTE, 0.1), s * 0.88, 0.62, 0), at(slab(0.7, 0.16, 0.6, 0x8a6a8c, MATTE, 0.06), s * 0.38, 0.58, -0.1)); return [g, 0.95, 0.5, 0.45]; },
  () => { const g = group(); g.add(at(slab(0.75, 1.6, 0.7, 0xeeeae0, GLOSS, 0.07), 0, 0.82, 0), at(block(0.76, 0.02, 0.72, 0x9a968c), 0, 1.12, 0), at(block(0.04, 0.3, 0.05, 0xa8a49a, GLOSS), -0.26, 1.32, -0.37), at(block(0.04, 0.4, 0.05, 0xa8a49a, GLOSS), -0.26, 0.82, -0.37), at(block(0.14, 0.18, 0.01, 0xf2c84a), 0.12, 1.34, -0.355), at(block(0.1, 0.1, 0.01, 0xc8402e), 0.14, 0.85, -0.355)); return [g, 0.38, 0.8, 0.36]; },
  () => { const g = group(); g.add(at(slab(1.1, 0.8, 0.5, 0x6a4028, GLOSS, 0.06), 0, 0.6, 0), at(slab(0.72, 0.56, 0.06, 0x2f3a38, GLOSS, 0.06), -0.13, 0.62, -0.25), at(tube(0.05, 0.05, 0.06, 0xd9c9a4), 0.39, 0.78, -0.26, Math.PI / 2), at(tube(0.05, 0.05, 0.06, 0xd9c9a4), 0.39, 0.6, -0.26, Math.PI / 2)); for (const s of [-1, 1]) g.add(rod([0, 1, 0], [s * 0.3, 1.45, 0], 0.014, 0xb9bec2), rod([s * 0.4, 0.24, 0], [s * 0.46, 0, 0], 0.03, 0x3a2618)); return [g, 0.55, 0.5, 0.26]; },
  () => { const g = group(); g.add(at(slab(1.3, 0.3, 2, 0xf0ebdc, MATTE, 0.09), 0, 0.42, 0), at(slab(1.34, 0.2, 1.3, 0x5a86a0, MATTE, 0.08), 0, 0.54, -0.36), at(slab(1.4, 0.95, 0.1, 0x8a5a34, GLOSS, 0.04), 0, 0.5, 1.02), at(slab(0.52, 0.14, 0.34, 0xffffff, MATTE, 0.06), -0.3, 0.62, 0.72), at(slab(0.52, 0.14, 0.34, 0xffffff, MATTE, 0.06), 0.3, 0.62, 0.72)); return [g, 0.7, 0.45, 1]; },
  () => { const g = group(); g.add(lathe([[0, 0], [0.2, 0], [0.22, 0.05], [0.12, 0.2], [0.14, 0.3], [0.27, 0.42], [0.29, 0.47], [0.2, 0.47], [0.1, 0.36], [0, 0.34]], 0xf4f2ec, GLOSS, 24), at(slab(0.5, 0.42, 0.2, 0xf4f2ec, GLOSS, 0.05), 0, 0.72, 0.3), at(hoop(0.23, 0.045, 0xc89a6a, GLOSS, 8, 24), 0, 0.49, 0, Math.PI / 2)); return [g, 0.3, 0.45, 0.35]; },
  () => { const g = group(); g.add(lathe([[0, 0], [0.2, 0], [0.27, 0.36], [0.3, 0.4], [0.24, 0.4], [0.22, 0.34], [0, 0.34]], 0xb0603c), at(blob(0.42, 0x4f7a3a, { lump: 0.14 }), 0, 0.85, 0), rod([0, 0.3, 0], [0, 0.7, 0], 0.04, 0x5a4028)); return [g, 0.32, 0.6, 0.32]; },
  () => { const g = group(); g.add(at(tube(0.2, 0.22, 0.05, 0x3a3632, GLOSS, 20), 0, 0.03, 0), rod([0, 0, 0], [0, 1.35, 0], 0.022, 0x3a3632), at(tube(0.17, 0.32, 0.36, 0xf0d9a0, MATTE, 22), 0, 1.45, 0)); return [g, 0.3, 0.8, 0.3]; },
];

function guilt() { // your mum's disappointment, about two metres up
  const g = group(); for (const [x, y, z, r] of [[0, 0, 0, 0.5], [-0.5, -0.08, 0.1, 0.36], [0.52, -0.05, 0, 0.4], [0.2, 0.22, 0.1, 0.38], [-0.24, 0.18, -0.12, 0.34], [0.85, -0.14, 0.05, 0.24], [-0.82, -0.16, 0, 0.23]]) g.add(at(blob(r, 0x6d7480, { flat: 0.8, lump: 0.04, detail: 3, under: 0.55 }), x, y, z));
  return weld(g);
}
function phone() { return weld(group(at(slab(0.17, 0.34, 0.045, 0x1b1e24, GLOSS, 0.02), 0, 0, 0), at(block(0.14, 0.27, 0.01, 0x9fd0a0, LAMP), 0, 0.005, -0.025))); }
const GUM = new THREE.MeshStandardMaterial({ color: 0xf08aa8, roughness: 0.45 });
function gum() { const g = group(), blobby = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 8), GUM), strand = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 10, 6, true), GUM), wad = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), GUM);
  const p = strand.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.42 + 1.4 * (p.getY(i) ** 2) * 2; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } strand.geometry.computeVertexNormals(); // thin in the middle
  blobby.scale.y = 0.18; wad.scale.y = 0.45; g.add(blobby, strand, wad); return Object.assign(g, { blobby, strand, wad }); }

export const PROPS = { people: Array.from({ length: 8 }, (_, i) => person(i)), wasp: wasp(), clock: clock(), umbrella: umbrella(), van: van(), parcel: parcel(), ring: ring(), charger: charger(), roof: roof(), guilt: guilt(), phone: phone(), gum: gum(),
  home: HOME.map(make => { const [g, hx, hy, hz] = make(); return { mesh: weld(g), hx, hy, hz }; }) };
for (const o of [...PROPS.people, ...Object.values(PROPS).filter(o => o.isObject3D), ...PROPS.home.map(h => h.mesh)]) o.traverse(m => { if (m.isMesh) m.castShadow = ![WINGS, PROPS.ring.material].includes(m.material); });
export const copy = o => o.clone(true);

// ---------- your mum: the frog, in curlers. Photographed once, for her contact picture ----------
export let MUM = '';
export async function shootMum() {
  const S = 320, rig = makeCharacter('frog'), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 0.1, 30), r = G.renderer;
  scene.background = new THREE.Color(0xd9a9a0); scene.environment = G.scene.environment; scene.environmentIntensity = 0.55;
  const key = new THREE.DirectionalLight(0xfff0dc, 2.6); key.position.set(-2, 3, -4); scene.add(key, new THREE.HemisphereLight(0xffffff, 0x8a6a60, 1.1), rig.root);
  for (const e of [rig.armL, rig.armR]) e.rotation.set(0, 0, 0); rig.head.rotation.set(0, 0, 0); rig.root.updateMatrixWorld(true);
  for (const o of rig.head.children) if (o.isGroup && !rig.eyes.includes(o)) o.visible = false; // that's your dad's moustache
  for (const b of rig.brows) { b.scale.x = b.scale.z = 0.5; b.position.y += 0.03; b.position.z -= 0.05; }
  for (const e of rig.eyes) { e.position.y += 0.03; e.position.z -= 0.055; e.scale.setScalar(0.96); } // out from under those heavy lids, wide awake
  for (const o of rig.pupils) { o.scale.set(0.95, 1.05, 0.5); o.position.z = -0.1; }
  // curlers sit wherever her head turns out to be
  const ray = new THREE.Raycaster(), hits = [], head = new THREE.Vector3(); rig.head.getWorldPosition(head); rig.head.traverseVisible(o => { if (o.isMesh && !o.userData.fuzz) hits.push(o); });
  for (const [x, z, a] of [[0, -0.09, 0], [-0.14, 0.02, 0.3], [0.14, 0.02, -0.3], [0, 0.03, 0], [-0.14, 0.12, 0.35], [0.14, 0.12, -0.35]]) {
    ray.set(new THREE.Vector3(head.x + x, 6, head.z + z), new THREE.Vector3(0, -1, 0)); const hit = ray.intersectObjects(hits, false)[0]; if (!hit) continue;
    const c = weld(group(at(tube(0.062, 0.062, 0.15, 0xe88aa6, MATTE, 14), 0, 0, 0, 0, 0, Math.PI / 2), at(tube(0.068, 0.068, 0.018, 0xc8607e, MATTE, 14), -0.07, 0, 0, 0, 0, Math.PI / 2), at(tube(0.068, 0.068, 0.018, 0xc8607e, MATTE, 14), 0.07, 0, 0, 0, 0, Math.PI / 2)));
    at(c, hit.point.x, Math.min(hit.point.y, head.y + 0.5) + 0.035, hit.point.z, 0, 0, a); scene.add(c);
  }
  for (let i = 0; i < 13; i++) { const a = Math.PI * (0.12 + i / 12 * 0.76); scene.add(at(ball(0.026, 0xf6f0e2, GLOSS), Math.cos(a) * 0.2, head.y - 0.16 - Math.sin(a) * 0.06, head.z - Math.sin(a) * 0.24)); } // the good pearls
  cam.position.set(0.3, head.y + 0.2, head.z - 2.5); cam.lookAt(0, head.y + 0.03, head.z);
  const rt = new THREE.WebGLRenderTarget(S, S, { type: THREE.HalfFloatType, samples: 4 }), was = r.getRenderTarget(), px = new Uint16Array(S * S * 4);
  r.setRenderTarget(rt); const built = r.compileAsync(scene, cam); r.setRenderTarget(was); await built; // in the background, or it stops the menu
  r.setRenderTarget(rt); r.render(scene, cam); r.readRenderTargetPixels(rt, 0, 0, S, S, px); r.setRenderTarget(was); rt.dispose();
  const c = document.createElement('canvas'); c.width = c.height = S; const k = c.getContext('2d'), img = k.createImageData(S, S), half = THREE.DataUtils.fromHalfFloat;
  for (let y = 0; y < S; y++) for (let x = 0; x < S * 4; x++) { const v = half(px[(S - 1 - y) * S * 4 + x]); img.data[y * S * 4 + x] = x % 4 === 3 ? 255 : 255 * Math.min(1, v * 0.9) ** (1 / 2.2); }
  k.putImageData(img, 0, 0); MUM = c.toDataURL(); // a PNG: Chrome draws a JPEG in a way of its own, and the first one stops the game
}
// once main.js has set the stage: take the photo and compile every shader in the background
(function ready() {
  if (!G.compile) return setTimeout(ready, 60);
  if (G.running && !G.player?.dead && !G.userPaused) return setTimeout(ready, 400);
  shootMum().catch(() => {}); const all = group(...PROPS.people.slice(0, 1), PROPS.wasp, PROPS.clock, PROPS.umbrella, PROPS.van, PROPS.parcel, PROPS.ring, PROPS.charger, PROPS.roof, PROPS.guilt, PROPS.phone, PROPS.gum, ...PROPS.home.map(h => h.mesh)); G.compile(all).catch(() => {});
})();
