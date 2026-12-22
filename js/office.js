import * as THREE from 'three';
import { G, LANE, HALF_W, rand, pick } from './game.js';
import { sfxAt } from './fx.js';
import { bake, cloneVariant } from './bake.js';
import { MATTE, GLOSS, LAMP, GLASS, at, size, group, ball, tube, block, slab, pill, cone, hoop, rod, shell, blob } from './kit.js';
import { labelSheet, fit } from './labels.js';
import { spit } from './paper.js';

// The office: everything on castors is loose in the corridors, and everything else is a cubicle.
const HALF = Math.PI / 2, DARK = 0x2b2f35, STEEL = 0x9aa1a6, BEIGE = 0xd8cdb4, SKIN = [0xf1c27d, 0xc68642, 0x8d5524, 0xe0ac69, 0x6a4326], HAIR = [0x2a1c14, 0x6a4020, 0xd8b050, 0x141416, 0x8a8a88];
const SHIRTS = [0xf0ece0, 0x9db8cc, 0xe0b8a8, 0xc8d0b0, 0xf0ece0, 0x8a96b8], TIES = [0xc23238, 0x2f6f78, 0xc8922a, 0x5a3f7a, 0x3a6a3a], SEATS = [0x33506a, 0x8a3b34, 0x3f6a54, 0x3a3d44, 0xb0742c];
let n = 0;

// ---------------- screens, posters and whiteboards ----------------
const SCREENS = [
  (k, w, h) => { k.fillStyle = '#e8efe9'; k.fillRect(0, 0, w, h); k.fillStyle = '#2f7a4c'; k.fillRect(0, 0, w, 26); k.fillStyle = '#b8c8be'; for (let y = 46; y < h; y += 22) k.fillRect(0, y, w, 2); for (let x = 48; x < w; x += 52) k.fillRect(x, 26, 2, h); k.fillStyle = '#c23238'; k.fillRect(102, 92, 48, 20); },
  (k, w, h) => { k.fillStyle = '#34588a'; k.fillRect(0, 0, w, h); k.fillStyle = '#f2f0e6'; fit(k, ':(', w / 2, 62, 200, 78); fit(k, 'it was like this\nwhen I got here', w / 2, 140, 226, 26); },
  (k, w, h) => { k.fillStyle = '#f6f3e8'; k.fillRect(0, 0, w, h); k.fillStyle = '#c9562f'; [120, 92, 70, 34, 12].forEach((v, i) => k.fillRect(28 + i * 42, h - 22 - v, 28, v)); k.fillStyle = '#2b2f35'; fit(k, 'MORALE', w / 2, 24, 200, 26); },
  (k, w, h) => { k.fillStyle = '#23272e'; k.fillRect(0, 0, w, h); const c = ['#c8a04a', '#7fa38a', '#c87a6a', '#8fa8c8']; for (let i = 0; i < 9; i++) { k.fillStyle = c[i % 4]; k.fillRect(16 + (i % 3) * 18, 18 + i * 18, 60 + (i * 53) % 130, 8); } },
  (k, w, h) => { k.fillStyle = '#fbfaf4'; k.fillRect(0, 0, w, h); k.fillStyle = '#2f5a8a'; fit(k, 'IDEAS', w / 2, 30, 200, 36); k.fillStyle = '#33383d'; fit(k, '1.', 40, 84, 60, 34); fit(k, '2. see 1', 76, 132, 180, 34); },
  (k, w, h) => { k.fillStyle = '#e2b84a'; k.fillRect(0, 0, w, h); k.fillStyle = '#33383d'; fit(k, 'TEAMWORK', w / 2, 64, 226, 50); fit(k, 'someone else will do it', w / 2, 126, 226, 26); },
  (k, w, h) => { k.fillStyle = '#5f8a78'; k.fillRect(0, 0, w, h); k.fillStyle = '#f6f3e8'; fit(k, '0', w / 2, 70, 200, 100); fit(k, 'days since\nthe last meeting', w / 2, 146, 226, 26); },
];
const screen = labelSheet(SCREENS, 4, 256, 180, (k, fn, w, h) => fn(k, w, h));

// ---------------- people ----------------
// Sitting down with their hips at 0, 0, 0, facing +x
function sitter(k, pose) {
  const g = group(), shirt = SHIRTS[k % 6], skin = SKIN[(k * 3) % 5], hair = HAIR[(k * 2 + 1) % 5], legs = [0x3a4150, 0x5a4a3c, 0x2b2f35][k % 3], lean = pose === 'asleep' ? 0.2 : pose === 'race' ? 0.22 : 0.03;
  const neck = [lean, 0.56, 0], head = group(ball(0.175, skin, MATTE, 16, 12), at(ball(0.04, skin), 0.175, -0.01, 0));
  g.add(rod([0, 0.1, 0], [lean * 0.8, 0.44, 0], 0.18, shirt, MATTE, 12), at(size(ball(0.2, shirt, MATTE, 14, 10), 0.95, 0.8, 1.12), lean * 0.85, 0.42, 0), at(size(ball(0.2, legs, MATTE, 12, 9), 1.05, 0.75, 1.05), 0, 0.06, 0));
  g.add(at(slab(0.03, 0.32, 0.075, TIES[k % 5], MATTE, 0.01), 0.19 + lean * 0.7, 0.3, 0, 0, 0, -lean));
  if (k % 4 === 1) head.add(at(size(ball(0.19, hair, MATTE, 14, 10), 1.02, 1.05, 1.06), -0.045, 0.03, 0), at(ball(0.085, hair), -0.17, 0.12, 0)); // hair up
  else if (k % 4 === 3) for (const s of [-1, 1]) head.add(at(size(ball(0.09, hair), 1.4, 0.8, 0.5), -0.05, 0.02, s * 0.155)); // what is left of it
  else head.add(at(size(ball(0.185, hair, MATTE, 14, 10), 1.02, 0.8, 1.04), -0.035, 0.065, 0));
  for (const s of [-1, 1]) { head.add(pose === 'asleep' ? at(block(0.02, 0.012, 0.05, 0x3a2a20), 0.163, 0.03, s * 0.065) : at(ball(0.021, 0x1a1a1c, GLOSS, 7, 5), 0.16, 0.035, s * 0.066)); if (k % 3 === 0) head.add(at(hoop(0.045, 0.009, DARK, MATTE, 4, 12), 0.178, 0.035, s * 0.066, 0, HALF)); }
  if (pose === 'panic' || pose === 'race') head.add(at(size(ball(0.05, 0x5a1f1a, MATTE, 9, 7), 0.5, 1, 0.9), 0.155, -0.075, 0));
  if (pose === 'race') head.add(at(size(ball(0.205, [0xc23238, 0xe0a02c, 0x2f6f78, 0xf0ece0, 0x3a6a3a][Math.floor(k / 3) % 5], GLOSS, 16, 10), 1, 0.78, 1), -0.02, 0.09, 0));
  g.add(at(head, neck[0] + 0.03, 0.79, 0, 0, 0, pose === 'asleep' ? 0.5 : 0));
  const arm = (s, el, hand) => { const sh = [lean * 0.85, 0.5, s * 0.21]; g.add(rod(sh, el, 0.062, shirt, MATTE, 8), at(ball(0.064, shirt), ...el), rod(el, hand, 0.052, k % 2 ? shirt : skin, MATTE, 8), at(ball(0.06, skin), ...hand)); };
  if (pose === 'panic' || pose === 'race') for (const s of [-1, 1]) arm(s, [lean - 0.05, 0.78, s * 0.36], [lean + 0.1, 1.06, s * 0.32]);
  else if (pose === 'asleep') for (const s of [-1, 1]) arm(s, [0.05, 0.24, s * 0.3], [0.03, -0.02, s * 0.33]);
  else { arm(-1, [0.1, 0.27, -0.27], [0.33, 0.3, -0.14]); arm(1, [0.12, 0.28, 0.27], pose === 'mug' ? [0.32, 0.5, 0.17] : [0.33, 0.3, 0.14]); }
  if (pose === 'mug') g.add(at(tube(0.05, 0.045, 0.1, 0xf0ece0, GLOSS, 12), 0.37, 0.53, 0.17), at(hoop(0.03, 0.01, 0xf0ece0, GLOSS, 4, 10), 0.42, 0.53, 0.17));
  if (pose === 'laptop') g.add(at(slab(0.24, 0.02, 0.36, STEEL, GLOSS, 0.008), 0.3, 0.2, 0), at(slab(0.02, 0.24, 0.36, STEEL, GLOSS, 0.008), 0.44, 0.31, 0, 0, 0, -0.25), at(block(0.012, 0.18, 0.3, 0xc8dce4), 0.425, 0.31, 0, 0, 0, -0.25));
  for (const s of [-1, 1]) { const kick = pose === 'race' || pose === 'panic' ? 0.16 : 0, foot = [0.42 + kick * 1.6, -0.33 + kick * 1.2, s * 0.13]; g.add(rod([0, 0.02, s * 0.1], [0.4, 0.05 + kick * 0.4, s * 0.12], 0.088, legs, MATTE, 8), at(ball(0.086, legs), 0.4, 0.05 + kick * 0.4, s * 0.12), rod([0.4, 0.05 + kick * 0.4, s * 0.12], foot, 0.066, legs, MATTE, 8), at(slab(0.24, 0.08, 0.1, 0x1c1c1f, GLOSS, 0.025), foot[0] + 0.05, foot[1] - 0.03, foot[2])); }
  return g;
}

// ---------------- what comes down the corridors ----------------
function chairBase() {
  const g = group(at(tube(0.045, 0.055, 0.28, STEEL, GLOSS, 10), 0, 0.26, 0));
  for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.3, x = Math.cos(a) * 0.36, z = Math.sin(a) * 0.36; g.add(rod([0, 0.16, 0], [x, 0.11, z], 0.035, DARK, GLOSS), at(ball(0.058, 0x17181b, GLOSS, 9, 7), x, 0.058, z)); }
  return g;
}
const chairTop = (c, tall) => group(at(slab(0.56, 0.11, 0.56, c, MATTE, 0.05), 0.03, 0.45, 0), at(slab(0.1, tall ? 0.72 : 0.46, 0.5, c, MATTE, 0.045), -0.29, tall ? 0.92 : 0.8, 0, 0, 0, 0.12), rod([-0.2, 0.42, 0], [-0.3, 0.7, 0], 0.03, DARK),
  ...[-1, 1].flatMap(s => [rod([-0.02, 0.44, s * 0.3], [-0.02, 0.66, s * 0.31], 0.022, DARK), at(slab(0.3, 0.045, 0.07, DARK, MATTE, 0.018), 0.03, 0.68, s * 0.31)]));
const live = (name, ...kids) => { const g = group(...kids); g.userData.live = true; g.name = name; return bake(g); };
const facing = (dir, ...kids) => { const g = group(...kids); if (dir < 0) g.rotation.y = Math.PI; return group(g); };
const part = (m, name) => (m.parts ??= {})[name] ??= m.mesh.getObjectByName(name);

const TRAFFIC = {
  // nobody is in this one. It goes round and round
  empty(dir) { return { mesh: group(chairBase(), live('turn', chairTop(SEATS[n % 5], n % 2))), w: 0.95, h: 1.15, d: 0.9, mass: 0.5, score: 110, type: 'chair', kind: 'chair', speedFactor: rand(0.95, 1.3), horn: 'squeak', turn: rand(1.4, 3) * dir, tick(m, dt) { const t = part(m, 'turn'); if (t) t.rotation.y += m.turn * dt * Math.min(1, m.v / 3); } }; },
  staffed(dir) { return TRAFFIC.sat(dir, ['laptop', 'mug', 'panic', 'asleep'][n % 4]); },
  racer(dir) {
    const m = TRAFFIC.sat(dir, 'race'); m.speedFactor = rand(0.9, 1.25); m.score = 160; return m;
  },
  sat(dir, pose) {
    const rider = at(live('rider', sitter(n, pose)), 0.02, 0.52, 0);
    const back = pose === 'mug' ? Math.PI : 0; // this one is travelling backwards and hasn't noticed
    return { mesh: facing(dir, chairBase(), live('sway', at(group(chairTop(SEATS[(n * 2) % 5], true), rider), 0, 0, 0, 0, back))), w: 1.15, h: 1.5, d: 0.95, mass: 0.9, score: 150, type: 'staffed', kind: 'chair', speedFactor: rand(0.9, 1.2), beat: rand(0, 6), horn: pose === 'asleep' ? 'groan' : pose === 'panic' ? 'scream' : 'squeak',
      tick(m) { const s = part(m, 'sway'); if (s) s.rotation.y = Math.sin(G.time * 2.3 + m.beat) * 0.3; } };
  },
  // still printing
  copier(dir) {
    const c = n % 2 ? 0xd9d6cb : 0xc2c8ca, g = facing(dir, at(slab(1.35, 0.82, 0.92, c, GLOSS, 0.05), 0, 0.56, 0), at(slab(1.4, 0.13, 0.96, 0xeeebe0, GLOSS, 0.04), 0, 1.03, 0), at(slab(1.0, 0.09, 0.8, 0x4c545b, GLOSS, 0.03), -0.1, 1.15, -0.02, 0, 0, 0.05), at(block(1.02, 0.025, 0.7, 0xb8e0b0, LAMP), -0.1, 1.105, 0.0),
      at(slab(0.3, 0.05, 0.42, 0x4c545b, GLOSS, 0.02), 0.52, 1.14, 0.18), at(slab(0.42, 0.04, 0.6, 0x4c545b, GLOSS, 0.015), 0.86, 0.74, 0, 0, 0, 0.28), at(slab(0.34, 0.07, 0.46, 0xf7f5ec, MATTE, 0.01), 0.85, 0.8, 0, 0, 0, 0.28));
    const front = dir > 0 ? 0.47 : -0.47; for (let i = 0; i < 3; i++) g.children[0].add(at(slab(0.8, 0.19, 0.03, 0xb4b8b6, GLOSS, 0.01), -0.2, 0.3 + i * 0.22, front), at(block(0.22, 0.03, 0.05, DARK), -0.2, 0.35 + i * 0.22, front));
    for (let i = 0; i < 3; i++) g.children[0].add(at(ball(0.03, [0x4f9a5c, 0xd8a83a, 0xc23238][i], GLOSS, 7, 5), 0.42 + i * 0.09, 1.175, 0.2));
    for (const x of [-0.55, 0.55]) for (const z of [-0.36, 0.36]) g.add(at(ball(0.08, 0x17181b, GLOSS, 9, 7), x, 0.08, z));
    return { mesh: g, w: 1.75, h: 1.25, d: 1.05, mass: 2.4, hp: 2, score: 300, type: 'copier', kind: 'copier', speedFactor: 0.85, bits: 0xf7f5ec, horn: 'ding', out: 0,
      tick(m, dt, l, near) { if (!near || (m.out -= dt) > 0) return; m.out = rand(0.13, 0.4); spit(m.x + l.dir * 0.95, 0.85, l.z + rand(-0.2, 0.2), l.dir * (m.v + rand(1, 4)), rand(2, 4.4), rand(-2.6, 2.6)); if (Math.random() < 0.4) sfxAt({ x: m.x, z: l.z }).paper(); } };
  },
  mail(dir) {
    const g = group(); for (const x of [-0.72, 0.72]) for (const z of [-0.38, 0.38]) g.add(rod([x, 0.12, z], [x, 1.0, z], 0.028, STEEL, GLOSS), at(ball(0.075, 0x17181b, GLOSS, 9, 7), x, 0.075, z));
    for (const y of [0.24, 0.72]) g.add(at(slab(1.52, 0.05, 0.82, 0x55708a, GLOSS, 0.02), 0, y, 0)); g.add(rod([-0.72, 1.0, -0.38], [-0.72, 1.0, 0.38], 0.028, STEEL, GLOSS), rod([-0.72, 1, 0], [-0.9, 1.12, 0], 0.028, STEEL, GLOSS), rod([-0.9, 1.12, -0.36], [-0.9, 1.12, 0.36], 0.035, DARK));
    [[-0.45, 0.42, 0.3, 0.55, 0xb8905c], [0.05, 0.4, 0.26, 0.5, 0xc8a26c], [0.48, 0.34, 0.36, 0.46, 0xa87c48]].forEach(([x, w, h, d, c], i) => g.add(at(slab(w, h, d, c, MATTE, 0.02), x, 0.75 + h / 2, 0, 0, (i - 1) * 0.16), at(block(0.06, h + 0.01, d + 0.01, 0xe0c894), x, 0.75 + h / 2, 0, 0, (i - 1) * 0.16)));
    for (let i = 0; i < 7; i++) g.add(at(slab(0.3, 0.03, 0.42, [0xf2efe4, 0xe0d4b4, 0xf2efe4][i % 3], MATTE, 0.008), -0.5 + (i % 3) * 0.48, 0.29 + Math.floor(i / 3) * 0.035, 0.05, 0, i * 0.4));
    g.add(at(slab(0.34, 0.24, 0.3, 0xc23238, MATTE, 0.02), -0.12, 1.12, 0.04, 0, 0.3), at(block(0.35, 0.05, 0.31, 0xf2efe4), -0.12, 1.12, 0.04, 0, 0.3));
    return { mesh: facing(dir, g), w: 1.85, h: 1.25, d: 0.95, mass: 1.2, score: 180, type: 'mail', kind: 'mail', speedFactor: 1.05, bits: [0xf2efe4, 0xb8905c, 0xe0d4b4], horn: 'clack' };
  },
  cooler(dir) {
    const g = facing(dir, at(slab(0.44, 0.92, 0.44, 0xe9e7dd, GLOSS, 0.05), 0, 0.6, 0), at(tube(0.21, 0.21, 0.46, 0x7fb4cf, GLOSS, 18), 0, 1.4, 0), at(tube(0.1, 0.21, 0.13, 0x7fb4cf, GLOSS, 18), 0, 1.11, 0, Math.PI), at(size(ball(0.21, 0x9cc8dc, GLOSS, 16, 9), 1, 0.35, 1), 0, 1.63, 0), at(tube(0.215, 0.215, 0.03, 0x5f98b8, GLOSS, 18), 0, 1.38, 0));
    for (const s of [-1, 1]) g.children[0].add(at(block(0.26, 0.2, 0.02, 0x59626a), 0, 0.74, s * 0.225), at(ball(0.028, 0xc23238, GLOSS, 7, 5), -0.06, 0.86, s * 0.23), at(ball(0.028, 0x3a78b0, GLOSS, 7, 5), 0.06, 0.86, s * 0.23));
    g.add(at(slab(0.62, 0.06, 0.62, 0x4c545b, GLOSS, 0.02), 0, 0.14, 0)); for (const x of [-0.24, 0.24]) for (const z of [-0.24, 0.24]) g.add(at(ball(0.065, 0x17181b, GLOSS, 9, 7), x, 0.065, z));
    return { mesh: g, w: 0.8, h: 1.65, d: 0.7, mass: 0.9, score: 170, type: 'cooler', kind: 'cooler', speedFactor: 1.15, bits: [0x9cd0e6, 0xd8eef6], horn: 'fart' };
  },
  // it was scheduled for half an hour
  meeting(dir) {
    const g = facing(dir, at(slab(2.9, 0.09, 1.05, 0x8a5c38, GLOSS, 0.035), 0, 0.78, 0)), top = 0.83;
    for (const x of [-1.05, 1.05]) g.add(at(tube(0.06, 0.06, 0.6, STEEL, GLOSS), x, 0.44, 0), at(slab(0.12, 0.07, 0.86, DARK, GLOSS, 0.02), x, 0.15, 0), at(ball(0.07, 0x17181b, GLOSS), x, 0.07, 0.38), at(ball(0.07, 0x17181b, GLOSS), x, 0.07, -0.38));
    [[-1.72, 0, 'asleep'], [1.72, Math.PI, 'mug']].forEach(([x, ry, pose], i) => g.add(at(group(chairBase(), chairTop(SEATS[(n + i) % 5], true), at(sitter(n * 2 + i, pose), 0.02, 0.52, 0)), x, 0, 0, 0, ry)));
    g.add(rod([-0.05, top, -0.46], [-0.05, 1.98, -0.46], 0.025, STEEL), rod([0.55, top, -0.46], [0.55, 1.98, -0.46], 0.025, STEEL), at(slab(1.1, 0.76, 0.04, 0xeceade, MATTE, 0.012), 0.25, 1.62, -0.4)); g.add(at(screen(2, 1.02, 0.68), 0.25, 1.62, -0.375));
    for (let i = 0; i < 5; i++) g.add(at(slab(0.26, 0.012, 0.36, 0xf7f5ec, MATTE, 0.004), -0.95 + i * 0.44, top + 0.01, 0.14 * (i % 2 ? 1 : -1), 0, i)); g.add(at(tube(0.05, 0.045, 0.11, 0xc23238, GLOSS), -0.4, top + 0.06, 0.3), at(tube(0.05, 0.045, 0.11, 0xf0ece0, GLOSS), 0.7, top + 0.06, 0.28), at(size(ball(0.16, 0x33383d, GLOSS), 1, 0.35, 1), 0.1, top + 0.03, 0.1));
    return { mesh: g, w: 4.3, h: 1.6, d: 1.2, mass: 3, hp: 3, score: 520, type: 'meeting', kind: 'meeting', speedFactor: 0.75, bits: 0xf7f5ec, horn: 'groan' };
  },
};
const MIX = [['empty', 5], ['staffed', 7], ['mail', 3], ['cooler', 2], ['copier', 3], ['meeting', 1.4]], MANY = { empty: 6, staffed: 12, racer: 10, mail: 3, cooler: 2, copier: 2, meeting: 3 };
// world.js keeps a pool of each and hands out copies: shared(key, how many, make)
export function officeTraffic(dir, race, shared) {
  let k = 'racer'; if (!race) { let t = rand(0, 21.4); k = MIX.find(([, w]) => (t -= w) <= 0)?.[0] ?? 'staffed'; }
  return shared('office ' + k + dir, MANY[k], () => { const m = TRAFFIC[k](dir); n++; return { hp: 1, ...m }; });
}

// ---------------- the furniture ----------------
const WALL = [0x8fa3a0, 0xb8a98c, 0x9a92a8];
const mug = (c, x, y, z) => group(at(tube(0.05, 0.045, 0.1, c, GLOSS, 12), x, y, z), at(hoop(0.03, 0.01, c, GLOSS, 4, 10), x + 0.055, y, z));
function monitor(i, old) {
  const g = old ? group(at(slab(0.56, 0.46, 0.42, BEIGE, MATTE, 0.05), 0, 0.3, -0.05), at(slab(0.34, 0.06, 0.3, BEIGE, MATTE, 0.02), 0, 0.04, -0.03)) : group(at(slab(0.7, 0.46, 0.05, DARK, GLOSS, 0.02), 0, 0.38, 0), at(tube(0.03, 0.04, 0.16, DARK), 0, 0.12, -0.03), at(slab(0.3, 0.025, 0.2, DARK, GLOSS, 0.01), 0, 0.02, 0));
  g.add(at(screen(i, old ? 0.44 : 0.63, old ? 0.34 : 0.39), 0, old ? 0.32 : 0.385, old ? 0.163 : 0.028)); return g;
}
function cubicle(k) {
  const w = 2.3, h = 1.28, c = WALL[k % 3], g = group(at(slab(w, h, 0.08, c, MATTE, 0.02), 0, h / 2 + 0.03, -0.72));
  for (const s of [-1, 1]) g.add(at(slab(0.08, h, 1.2, c, MATTE, 0.02), s * w / 2, h / 2 + 0.03, -0.14), at(slab(0.1, 0.05, 1.24, 0xe4e0d2, MATTE, 0.015), s * w / 2, h + 0.05, -0.14));
  g.add(at(slab(w + 0.04, 0.05, 0.11, 0xe4e0d2, MATTE, 0.015), 0, h + 0.05, -0.72), at(slab(w - 0.12, 0.06, 0.7, 0xc9a878, MATTE, 0.02), 0, 0.72, -0.34), at(slab(0.46, 0.6, 0.5, STEEL, GLOSS, 0.02), 0.78, 0.38, -0.38));
  for (let i = 0; i < 2; i++) g.add(at(block(0.16, 0.025, 0.03, DARK), 0.78, 0.3 + i * 0.24, -0.12));
  g.add(at(monitor(k % 4, k % 2 === 0), -0.2, 0.75, -0.42), at(slab(0.5, 0.03, 0.17, 0x55595f, MATTE, 0.01), -0.2, 0.765, -0.1), mug([0xc23238, 0xf0ece0, 0x3f7a78][k % 3], 0.35, 0.8, -0.15));
  [[0xe8cf5a, -0.75], [0xe8a0a0, 0.45], [0xa8d0b0, 0.75]].forEach(([p, x], i) => g.add(at(block(0.16, 0.16, 0.012, p), x, 1.02 + (i % 2) * 0.08, -0.672, 0, 0, i * 0.2 - 0.2)));
  if (k % 3 === 1) g.add(at(tube(0.09, 0.07, 0.12, 0xa85a3c), 0.62, 0.81, -0.5), at(blob(0.13, 0x5f8a4a, { detail: 1 }), 0.62, 0.95, -0.5));
  if (k % 3 !== 1) for (let i = 0; i < 5; i++) g.add(at(slab(0.24, 0.02, 0.33, 0xf4f1e6, MATTE, 0.005), 0.72, 0.77 + i * 0.022, -0.35, 0, i * 0.13));
  g.add(at(group(chairBase(), chairTop(SEATS[k % 5], false)), -0.1, 0, 0.36, 0, 1.2 + k)); // pushed back
  return { g, hx: 1.2, hy: 0.66 };
}
function cabinet(k) {
  const g = group(at(slab(0.56, 1.42, 0.66, [0x7d8a84, 0xa39a84, 0x66707a][k % 3], GLOSS, 0.02), 0, 0.71, 0)), out = k % 4;
  for (let i = 0; i < 4; i++) { const o = i === out ? 0.34 : 0; g.add(at(slab(0.5, 0.31, 0.04 + o, 0x8f9b95, GLOSS, 0.012), 0, 0.2 + i * 0.34, 0.34 + o / 2), at(block(0.2, 0.03, 0.04, DARK), 0, 0.24 + i * 0.34, 0.37 + o)); if (o) for (let j = 0; j < 4; j++) g.add(at(block(0.4, 0.2, 0.02, [0xe0c888, 0xf4f1e6][j % 2]), 0, 0.4 + i * 0.34, 0.4 + j * 0.07, -0.12)); }
  if (k % 2) g.add(at(slab(0.4, 0.22, 0.4, 0xb8905c, MATTE, 0.02), 0, 1.54, 0, 0, 0.3));
  return { g, hx: 0.36, hy: 0.72, bits: 0xf7f5ec };
}
export const OFFICE_PROPS = {
  ...Object.fromEntries([0, 1, 2, 3, 4, 5].map(k => ['cubicle' + k, () => ({ ...cubicle(k), bits: 0xf7f5ec })])),
  ...Object.fromEntries([0, 1, 2].map(k => ['cabinet' + k, () => cabinet(k)])),
  // it gets watered by whoever remembers
  officeplant() { const g = group(at(tube(0.26, 0.2, 0.42, 0xe4e0d2, GLOSS), 0, 0.21, 0), at(tube(0.23, 0.23, 0.03, 0x5a4634), 0, 0.42, 0), rod([0, 0.4, 0], [0.04, 0.95, 0], 0.035, 0x7a5a3a)); for (let i = 0; i < 11; i++) { const a = i * 2.4, t = 0.6 + (i % 4) * 0.17; g.add(at(size(ball(0.2, i % 5 === 3 ? 0xb8a050 : [0x4f7f44, 0x5f8f50][i % 2], MATTE, 9, 6), 1.35, 0.16, 0.6), Math.cos(a) * 0.27, t + 0.12, Math.sin(a) * 0.27, 0, -a, i % 5 === 3 ? -0.9 : 0.35)); } return { g, hx: 0.35, hy: 0.6 }; },
  paperbin() { const g = group(at(tube(0.27, 0.21, 0.55, 0x5b666c, MATTE, 18), 0, 0.28, 0), at(tube(0.285, 0.285, 0.04, 0x454e54, MATTE, 18), 0, 0.55, 0)); for (let i = 0; i < 8; i++) g.add(at(blob(0.1, 0xf4f1e6, { detail: 1, lump: 0.16, flat: 1 }), i < 5 ? Math.cos(i * 1.3) * 0.13 : 0.36 + (i - 5) * 0.15, i < 5 ? 0.58 + (i % 2) * 0.08 : 0.08, i < 5 ? Math.sin(i * 1.3) * 0.13 : 0.25 - (i - 5) * 0.2)); return { g, hx: 0.3, hy: 0.32, bits: 0xf4f1e6 }; },
  ...Object.fromEntries([4, 5, 6].map(i => ['board' + i, () => { const g = group(at(slab(1.5, 1.02, 0.05, 0xb9bdba, GLOSS, 0.02), 0, 1.25, 0), at(screen(i, 1.4, 0.94), 0, 1.25, 0.03)); for (const x of [-0.6, 0.6]) g.add(rod([x, 0.06, 0], [x, 0.8, 0], 0.025, STEEL), rod([x, 0.05, -0.3], [x, 0.05, 0.3], 0.028, STEEL)); return { g, hx: 0.78, hy: 0.85 }; }])),
  copystand() { const g = group(at(slab(0.8, 0.5, 0.6, 0x7a6a54, MATTE, 0.02), 0, 0.26, 0), at(slab(0.7, 0.32, 0.5, 0xe4e0d2, GLOSS, 0.04), 0, 0.68, 0), at(slab(0.5, 0.05, 0.3, 0x4c545b, GLOSS, 0.015), 0, 0.86, 0.02), at(slab(0.32, 0.02, 0.3, 0xf7f5ec, MATTE, 0.005), 0, 0.62, 0.32, 0.25)); return { g, hx: 0.45, hy: 0.45, bits: 0xf7f5ec }; },
  boxes() { const g = group(); [[0, 0, 0.62, 0.42], [0.05, 0.42, 0.56, 0.36], [-0.04, 0.78, 0.46, 0.3]].forEach(([x, y, w, h], i) => g.add(at(slab(w, h, 0.5, [0xb8905c, 0xc8a26c, 0xa87c48][i], MATTE, 0.015), x, y + h / 2, 0, 0, i * 0.25), at(block(w + 0.005, 0.06, 0.505, 0xe4d8b8), x, y + h - 0.08, 0, 0, i * 0.25))); return { g, hx: 0.36, hy: 0.55, bits: 0xf7f5ec }; },
};
const LIGHT = () => cloneVariant('strip light', 1, () => group(at(slab(2.6, 0.1, 0.44, 0xe9e7dd, MATTE, 0.03), 0, 0, 0), at(tube(0.05, 0.05, 2.4, 0xfffbe8, LAMP, 8), 0, -0.07, 0.1, 0, 0, HALF), at(tube(0.05, 0.05, 2.4, 0xfffbe8, LAMP, 8), 0, -0.07, -0.1, 0, 0, HALF), rod([-1, 0, 0], [-1, 4, 0], 0.012, DARK), rod([1, 0, 0], [1, 4, 0], 0.012, DARK)));
const SKIRT_GEO = new THREE.BoxGeometry(600, 0.05, 0.1), SKIRT = new THREE.MeshStandardMaterial({ color: 0x6b6250, roughness: 0.8 });
export const skirting = (lane, mat = SKIRT) => { for (const z of [-0.97, 0.97]) { const m = at(new THREE.Mesh(SKIRT_GEO, mat), 0, 0.02, z); m.receiveShadow = true; lane.group.add(m); } };

export function furnishOffice(lane, i, first) {
  if (lane.type !== 'ground') { skirting(lane); return; }
  if (first) return;
  const start = i <= 3 ? 7 : 0; // room to stand at the very beginning
  let x = -HALF_W - 14 + rand(0, 4), k = 0;
  const rows = i % 2 ? [1] : [1, 2, 2]; // short rows, and never two long ones in a row, so there is always a way round
  while (x < HALF_W + 14) {
    const t = Math.random(), row = t < 0.55 ? Array.from({ length: pick(rows) }, () => 'cubicle' + Math.floor(rand(0, 6))) : t < 0.7 ? Array.from({ length: pick([1, 2]) }, () => 'cabinet' + Math.floor(rand(0, 3))) : [pick(['officeplant', 'officeplant', 'paperbin', 'board4', 'board5', 'board6', 'copystand', 'boxes'])];
    for (const type of row) { const r = type.startsWith('cubicle') ? 1.16 : type.startsWith('board') ? 0.85 : 0.42; x += r; if (Math.abs(x) > start) lane.addProp(type, x, true); x += r; }
    x += rand(4, 8); k++;
  }
  if (i % 3 === 0) for (let lx = -HALF_W - 8 + rand(0, 8); lx < HALF_W + 8; lx += rand(13, 22)) { const l = LIGHT(); l.userData.aside = true; at(l, lx, 5.4, 0); lane.group.add(l); const t = { obj: l, x: lx, hw: 1.6 }; lane.tall.push(t); (lane.lights ??= []).push(t); }
}

// far off to the sides: more of the same, all the way to the wall
const FAR = [
  () => { const g = group(); for (let a = 0; a < 4; a++) { const c = cubicle(a + 1).g; g.add(at(c, a * 2.4 - 3.6, 0, 0)); } return g; },
  () => { const g = group(); for (let a = 0; a < 9; a++) g.add(at(slab(0.56, 1.42 + (a % 3) * 0.36, 0.7, [0x7d8a84, 0xa39a84, 0x66707a][a % 3], GLOSS, 0.02), a * 0.6 - 2.4, 0.71 + (a % 3) * 0.18, 0)); return g; },
  () => { const g = group(at(slab(1.6, 6.5, 1.6, 0xd2cbb9, MATTE, 0.05), 0, 3.25, 0), at(slab(1.75, 0.3, 1.75, 0x8d8674, MATTE, 0.03), 0, 0.15, 0)); g.add(at(screen(5, 1.3, 0.9), 0, 2, 0.81)); return g; },
];
export function dressOffice(i, s, put) { put(cloneVariant('office far ' + (i + 900) % 3, 1, FAR[(i + 900) % 3]), s * rand(64, 74)); if (i % 2) put(cloneVariant('office far 0', 1, FAR[0]), s * rand(78, 100)); }
export const officeLitter = (bit, o, x, z, k) => { // paper clips and sticky notes trodden into the carpet
  if (k % 3 === 0) o.push(bit(new THREE.PlaneGeometry(0.15, 0.15), pick([0xe8cf5a, 0xe8a0a0, 0xa8d0b0]), x, 0.012, z, { r: [-HALF, 0, rand(0, 3)] }));
  else if (k % 3 === 1) o.push(bit(new THREE.PlaneGeometry(0.34, 0.46), pick([0xf4f1e6, 0xeae6d8]), x, 0.01, z, { r: [-HALF, 0, rand(0, 6)] }));
  else o.push(bit(new THREE.TorusGeometry(0.05, 0.008, 3, 9), 0x8a9298, x, 0.012, z, { r: [HALF, 0, rand(0, 3)], s: [1, 2, 1] }));
};
