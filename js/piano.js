import * as THREE from 'three';
import { G, HALF_W, rand, pick, clamp, laneOf } from './game.js';
import { addSfx, burst, dust, popup, sfx, sfxAt } from './fx.js';
import { cloneVariant } from './bake.js';
import { MATTE, GLOSS, LAMP, at, size, group, ball, tube, block, hoop, lathe, rod, shell } from './kit.js';
import { labelSheet, fit } from './labels.js';
import { folk, moving, bits, slab, v3 } from './shopfolk.js';
import { PLAY } from './pianodata.js';

// BIG DAVE'S SMALL PIANO. It is a small piano. You are much smaller.
// Every safe lane is a whole keyboard, 52 white keys and 36 black, that sinks and plays wherever you tread. Lanes start on different
// notes, so walking straight ahead plays a tune of sorts. The dangerous lanes are the inside of the piano, and you can pluck the strings.
const { sin, cos, abs, min, max, floor, PI, random } = Math, HALF = PI / 2;
const IVORY = 0xd9ccb0, EBONY = 0x1b1b20, WOOD = 0x7a4526, OAK = 0xb98048, FELT = 0xa83a34, CREAM = 0xf1e6cf, GOLD = 0xd8a840, PAPER = 0xf7f1e2;
export const LOOKS = {
  hammers: { tex: 'strings', kind: 'hammer', lethal: true, speed: [0, 0], gap: [2.4, 5] },
  ticks: { tex: 'soundboard', kind: 'metronome', lethal: true, speed: [3.2, 5.4], gap: [8, 15] },
  stools: { tex: 'ebony', kind: 'stool', lethal: true, speed: [5, 8], gap: [9, 17] },
};

// ---------------- sound ----------------
const hz = n => 440 * 2 ** ((n - 69) / 12);
// notes: [[midi, seconds from now], ...], all in one call, because a sound that repeats within a few frames is dropped.
// That is also why every key in the recital has a voice of its own: note0 to note5.
addSfx(({ tone, noise }) => {
  const strike = (notes, vol = 0.2) => {
    const v = vol / Math.sqrt(max(1, notes.length * 0.7));
    for (const [n, delay = 0] of notes) { const f = hz(n), dur = clamp(2.3 - (n - 40) * 0.028, 0.5, 2.3); tone({ type: 'triangle', f0: f, dur, vol: v, delay }); tone({ type: 'sine', f0: f * 2.001, dur: dur * 0.55, vol: v * 0.38, delay }); tone({ type: 'sine', f0: f * 3.004, dur: dur * 0.28, vol: v * 0.16, delay }); }
    noise({ dur: 0.022, vol: v * 0.5, freq: 2300, type: 'bandpass', q: 0.9 });
  };
  return {
    tread: strike, hammered: strike, ...Object.fromEntries([0, 1, 2, 3, 4, 5].map(i => [`note${i}`, strike])),
    pluck: n => { const f = hz(n); tone({ type: 'triangle', f0: f, dur: 1.1, vol: 0.15 }); tone({ type: 'sawtooth', f0: f * 1.003, dur: 0.22, vol: 0.05 }); tone({ type: 'sine', f0: f * 4, dur: 0.12, vol: 0.05 }); },
    sour: (n = 60) => { for (const k of [0, 1, 6]) tone({ type: 'triangle', f0: hz(n + k), f1: hz(n + k) * 0.97, dur: 0.5, vol: 0.12 }); noise({ dur: 0.07, vol: 0.25, freq: 500, f1: 200 }); },
    tick: k => { noise({ dur: 0.03, vol: 0.4, freq: k ? 1900 : 1300, type: 'bandpass', q: 3 }); tone({ type: 'sine', f0: k ? 900 : 640, f1: 380, dur: 0.05, vol: 0.16 }); },
    lidslam: () => { noise({ dur: 0.25, vol: 0.7, freq: 800, f1: 120 }); tone({ type: 'sine', f0: 110, f1: 38, dur: 0.35, vol: 0.5 }); for (const n of [33, 34, 39, 40, 45, 46]) tone({ type: 'triangle', f0: hz(n), dur: 2.4, vol: 0.07, delay: 0.03 }); },
  };
});

// ---------------- the keys you walk on ----------------
const WHITES = 52, KW = HALF_W * 2 / WHITES, WHITE_STEPS = [0, 2, 4, 5, 7, 9, 11], SINK = 0.075;
const RAISED = Array.from({ length: WHITES - 1 }, (_, j) => j).filter(j => [0, 1, 3, 4, 5].includes((j + 5) % 7)); // the white keys with a black one after them. The first key is an A
const START = [0, 2, 4, 7, 4, 2]; // how far up the scale each lane begins
const white = j => 12 * floor((j + 5) / 7) + 12 + WHITE_STEPS[(j + 5) % 7]; // key 0 is midi 21
const note = (j, i) => clamp(white(clamp(j + START[((i % 6) + 6) % 6], 0, WHITES - 1)), 33, 100);
const xOf = j => -HALF_W + (j + 0.5) * KW;
const geometry = name => cloneVariant(name, 1, () => (name === 'piano white' ? group(at(slab(KW - 0.05, 0.16, 1.95, IVORY, GLOSS, 0.03), 0, -0.08, 0)) : group(at(slab(0.94, 0.26, 1.1, EBONY, GLOSS, 0.05), 0, -0.03, -0.43)))).children[0].geometry;
const _m = new THREE.Matrix4(), _c = new THREE.Color(), LIT = [new THREE.Color(1.25, 0.72, 0.16), new THREE.Color(9, 5.6, 1.6)], PLAIN = new THREE.Color(1, 1, 1);
function keyboard() {
  const make = (name, xs) => { const m = new THREE.InstancedMesh(geometry(name), GLOSS, xs.length); xs.forEach((x, k) => { m.setMatrixAt(k, _m.makeTranslation(x, 0, 0)); m.setColorAt(k, PLAIN); }); m.receiveShadow = true; m.frustumCulled = false; return m; };
  return { parts: [make('piano white', Array.from({ length: WHITES }, (_, j) => xOf(j))), make('piano black', RAISED.map(j => xOf(j) + KW / 2))], down: new Map() };
}
// which key is under this spot: [0 or 1 for white or black, which one, its midi note]
function keyAt(x, dz, i) {
  const b = RAISED.findIndex(j => abs(x - xOf(j) - KW / 2) < 0.5); if (b >= 0 && dz < 0.1) return [1, b, note(RAISED[b], i) + 12]; // an octave up, not a semitone: you cross one in every other lane
  const j = clamp(floor((x + HALF_W) / KW), 0, WHITES - 1); return [0, j, note(j, i)];
}
const PLUCK = { hammers: [36, 43, 48, 40], ticks: [45, 52, 48, 55], stools: [41, 48, 53, 45] };
let under = ''; // what you are standing on
function treadOn(lane, p) {
  if (p.dead || p.flying || p.pos.y > 0.35) { under = ''; return null; }
  const dz = p.pos.z - lane.z, soft = p.has('tiny') ? 0.07 : p.has('giant') ? 0.3 : 0.17;
  if (!lane.keys) { const at2 = `${lane.i} ${dz > 0 ? 0 : 1}`, l = PLUCK[lane.type]; if (at2 !== under && l) { under = at2; sfx.pluck(l[(lane.i * 2 + (dz > 0 ? 0 : 1)) % 4]); } return null; }
  const [part, k, n] = keyAt(p.pos.x, dz, lane.i), id = `${lane.i} ${part} ${k}`;
  if (id !== under) { under = id; sfx.tread(p.has('giant') ? [[n - 12], [n - 5], [n]] : [[n]], soft); }
  return part * 100 + k;
}
function sink(lane, on, dt) {
  const { parts, down } = lane.keys; if (on !== null && !down.has(on)) down.set(on, 0);
  for (const [id, was] of down) {
    const part = id >= 100 ? 1 : 0, k = id % 100, m = parts[part], v = was + ((id === on ? 1 : 0) - was) * (1 - Math.exp(-(id === on ? 34 : 7) * dt)), x = part ? xOf(RAISED[k]) + KW / 2 : xOf(k), done = v < 0.01 && id !== on;
    m.setMatrixAt(k, _m.makeTranslation(x, done ? 0 : -v * SINK, 0)); m.setColorAt(k, _c.copy(PLAIN).lerp(LIT[part], done ? 0 : v)); m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; done ? down.delete(id) : down.set(id, v);
  }
}

// ---------------- what is in the way ----------------
const PIVOT = 2.1;
function hammer() { // on a hinge, like the real ones. The felt pad shows where it comes down
  const head = group(lathe([[0, -0.4], [0.3, -0.36], [0.5, -0.2], [0.58, 0.02], [0.55, 0.2], [0.48, 0.27], [0, 0.27]], CREAM, MATTE, 32), lathe([[0, 0.25], [0.5, 0.25], [0.53, 0.32], [0.5, 0.39], [0, 0.39]], FELT, MATTE, 32), lathe([[0, 0.38], [0.42, 0.38], [0.4, 0.62], [0.31, 0.74], [0, 0.76]], WOOD, MATTE, 32)); // white felt, a band of red, and the wood that holds them
  const arm = group(rod([0, 0, 0], [PIVOT - 0.25, 0.52, 0], 0.085, OAK, MATTE, 12), at(head, PIVOT, 0, 0));
  return { mesh: group(at(tube(0.78, 0.84, 0.05, 0x5f1f1c, MATTE, 28), 0, 0.03, 0), at(slab(0.4, 0.5, 0.8, WOOD, MATTE, 0.06), -PIVOT, 0.25, 0), at(tube(0.1, 0.1, 0.92, GOLD, GLOSS, 14), -PIVOT, 0.45, 0, HALF), at(moving('arm', arm), -PIVOT, 0.45, 0)), w: 1.35, h: 1.2, d: 1.35, mass: 2, hp: 1, score: 220, type: 'piano hammer', soft: true, bits: [CREAM, FELT, OAK] };
}
const BEAT = 2.5, DROP = 0.7, HIT = 0.735, STAY = 0.88;
// They come down one after another along the lane, as if somebody were running a hand over the keys
function pound(m, dt, lane, near) {
  m.clock = (m.clock ?? (m.x * 0.035 + lane.i * 0.31) % 1 + 1) + dt / BEAT; const u = m.clock % 1, a = m.arm[0], falling = u > DROP && u < HIT, low = u >= HIT && u < STAY;
  a.rotation.z = u < DROP ? 1.02 * min(1, max(0, u) / 0.16) + (u > 0.5 ? 0.2 * min(1, (u - 0.5) / 0.12) + sin(m.clock * 260) * 0.012 : 0) : falling ? 1.22 * (1 - (u - DROP) / (HIT - DROP)) : 0;
  m.d = u > DROP + 0.012 && u < STAY ? 1.35 : -9; // up in the air it can't touch you
  if (u > DROP && u < HIT + 0.05) m.v = 6; // still coming down, so not something to lean on
  if (low && !m.down) { m.down = true; const pos = v3(m.x, 0.2, lane.z); sfxAt(pos).hammered([[clamp(note(clamp(floor((m.x + HALF_W) / KW), 0, WHITES - 1), lane.i) - 12, 28, 76)]], 0.26); if (near && abs(m.x - G.player.pos.x) < 14) dust(pos, 5, 0xc9908a, 1.8, 0.16); } else if (!low) m.down = false;
}
function metronome() {
  const g = group(at(tube(0.34, 0.92, 2.1, WOOD, MATTE, 4), 0, 1.17, 0, 0, PI / 4), at(slab(1.5, 0.16, 1.4, 0x5f3520, MATTE, 0.05), 0, 0.12, 0), at(slab(0.52, 0.12, 0.52, 0x5f3520, MATTE, 0.04), 0, 2.26, 0), at(ball(0.09, GOLD, GLOSS, 12, 9), 0, 2.38, 0));
  g.add(at(slab(0.4, 1.35, 0.04, PAPER, MATTE, 0.015), 0, 1.22, 0.47, -0.2)); for (let k = 0; k < 7; k++) g.add(at(block(k % 2 ? 0.14 : 0.26, 0.03, 0.02, EBONY), 0, 0.72 + k * 0.17, 0.6 - k * 0.0345, -0.2));
  const arm = group(rod([0, 0, 0], [0, 1.95, 0], 0.03, 0xc8ccd0, GLOSS, 8), at(slab(0.26, 0.2, 0.09, GOLD, GLOSS, 0.03), 0, 1.4, 0)); g.add(at(moving('arm', arm), 0, 0.42, 0.72, -0.14)); g.add(at(tube(0.07, 0.07, 0.12, GOLD, GLOSS, 12), 0, 0.42, 0.7, HALF));
  return { mesh: g, w: 1.6, h: 2.2, d: 1.35, mass: 2, hp: 1, score: 200, type: 'metronome', soft: true, bits: [WOOD, PAPER, GOLD] };
}
let seats = 0;
function stool() {
  const k = seats++ % 3, g = group(at(tube(0.11, 0.11, 0.6, GOLD, GLOSS, 14), 0, 0.68, 0), at(lathe([[0, 0], [0.24, 0], [0.2, 0.14], [0.12, 0.3], [0, 0.3]], WOOD, MATTE, 18), 0, 0.36, 0));
  for (let i = 0; i < 4; i++) { const a = PI / 4 + i * HALF, x = cos(a), z = sin(a); g.add(rod([x * 0.12, 0.48, z * 0.12], [x * 0.62, 0.2, z * 0.62], 0.07, WOOD, MATTE, 9), at(ball(0.11, GOLD, GLOSS, 12, 9), x * 0.64, 0.12, z * 0.64)); }
  const c = [FELT, 0x2f5f6a, 0x5a3a63][k], seat = group(at(tube(0.74, 0.7, 0.16, WOOD, MATTE, 30), 0, 0, 0), at(size(ball(0.72, c, MATTE, 28, 16), 1, 0.36, 1), 0, 0.12, 0)); for (let i = 0; i < 5; i++) { const a = i * 1.2566; seat.add(at(size(ball(0.05, GOLD, GLOSS, 8, 6), 1, 0.6, 1), cos(a) * 0.36, 0.34, sin(a) * 0.36)); }
  g.add(at(moving('seat', seat), 0, 1.03, 0)); return { mesh: g, w: 1.55, h: 1.35, d: 1.35, mass: 1.1, hp: 1, score: 180, type: 'piano stool', soft: true, bits: [c, WOOD, GOLD] };
}
export const MOVERS = {
  hammer: (dir, shared) => { const m = shared('piano hammer', 1, hammer); m.arm = bits(m.mesh).arm; m.tick = pound; return m; },
  metronome: (dir, shared) => { const m = shared('piano metronome', 1, metronome); m.arm = bits(m.mesh).arm; m.anim = (q, dt, d, lane) => { q.beat = (q.beat ?? q.x) + dt * 5.2; const s = sin(q.beat), side = s > 0; q.arm[0].rotation.z = s * 0.52; q.mesh.rotation.z = -s * 0.05; q.mesh.position.y += abs(cos(q.beat)) * 0.07; if (side !== q.side) { q.side = side; sfxAt(v3(q.x, 1, lane.z)).tick(side); } }; return m; },
  stool: (dir, shared) => { const m = shared('piano stool', 3, stool); m.seat = bits(m.mesh).seat; m.anim = (q, dt, d) => { q.seat[0].rotation.y += dt * 5 * d; q.mesh.rotation.z = sin(G.time * 13 + q.x) * 0.025; }; return m; },
};

// ---------------- things standing on the keys ----------------
const SHEETS = [0, 1, 2, 3];
const score = labelSheet(SHEETS, 2, 256, 320, (k, n, w, h) => { // printed music. Some of it is just dots
  k.fillStyle = '#f7f1e2'; k.fillRect(0, 0, w, h); k.fillStyle = k.strokeStyle = '#26242a'; k.lineWidth = 2; for (let r = 0; r < 4; r++) { const y = 46 + r * 68; for (let l = 0; l < 5; l++) { k.beginPath(); k.moveTo(20, y + l * 9); k.lineTo(w - 20, y + l * 9); k.stroke(); } for (let i = 0; i < 7; i++) { const x = 44 + i * 28, d = (i * 5 + r * 3 + n * 7) % 8 * 5; k.beginPath(); k.ellipse(x, y + d, 7, 5, -0.3, 0, 7); k.fill(); k.fillRect(x + 5, y + d - 28, 2.5, 28); } }
});
function baby() { // one of Dave's, with the lid up. The keys are at the front
  const top = [[-1.15, 0], [1.15, 0], [1.15, 0.7], [0.6, 1.2], [-0.1, 1.5], [-1.15, 1.62]], g = group(at(shell(top, 0.36, EBONY, GLOSS, 0.04, 0.22), 0, 0.92, 0.55, -HALF), at(shell(top, 0.06, EBONY, GLOSS, 0.02, 0.22), -0.42, 1.72, 0.52, -HALF, -0.62), at(slab(2.3, 0.14, 0.5, EBONY, GLOSS, 0.03), 0, 0.8, 0.78), at(block(2.08, 0.05, 0.36, IVORY), 0, 0.89, 0.82));
  for (let i = 0; i < 14; i++) if (![2, 6, 9, 13].includes(i)) g.add(at(block(0.075, 0.05, 0.2, EBONY), -0.94 + i * 0.145, 0.93, 0.74)); for (const [x, z] of [[-0.95, 0.4], [0.95, 0.4], [-0.6, -0.75]]) g.add(at(tube(0.1, 0.06, 0.76, EBONY, GLOSS, 12), x, 0.38, z), at(ball(0.07, GOLD, GLOSS, 10, 8), x, 0.06, z)); g.add(rod([0.85, 1.1, 0.1], [0.62, 1.95, 0.05], 0.025, GOLD, GLOSS)); return g;
}
const candles = () => { const g = group(lathe([[0, 0], [0.36, 0], [0.34, 0.08], [0.1, 0.16], [0.07, 0.5], [0.12, 0.62], [0.06, 0.74], [0.05, 1.25], [0, 1.25]], GOLD, GLOSS, 22)); for (const x of [-0.46, 0, 0.46]) { const y = x ? 1.22 : 1.36; if (x) g.add(rod([0, 0.86, 0], [x * 0.7, 0.9, 0], 0.035, GOLD, GLOSS, 9), rod([x * 0.7, 0.9, 0], [x, y - 0.06, 0], 0.035, GOLD, GLOSS, 9)); g.add(at(tube(0.12, 0.07, 0.08, GOLD, GLOSS, 14), x, y, 0), at(tube(0.06, 0.065, 0.42, PAPER, MATTE, 12), x, y + 0.24, 0), at(size(ball(0.055, 0xffc65a, LAMP, 10, 8), 1, 1.9, 1), x, y + 0.55, 0)); } return g; };
const bust = () => { const s = 0xe4e0d6, g = group(at(slab(0.8, 0.5, 0.7, 0x8f8a80, MATTE, 0.04), 0, 0.25, 0), at(lathe([[0, 0], [0.26, 0], [0.2, 0.1], [0.24, 0.2], [0, 0.2]], s, MATTE, 20), 0, 0.5, 0), at(size(ball(0.4, s, MATTE, 22, 15), 1.05, 0.72, 0.66), 0, 0.9, 0), at(tube(0.13, 0.17, 0.26, s, MATTE, 14), 0, 1.2, 0), at(size(ball(0.27, s, MATTE, 22, 16), 0.92, 1.12, 0.98), 0, 1.48, 0), at(size(ball(0.065, s, MATTE, 10, 8), 0.9, 1.2, 1.2), 0, 1.45, 0.27)); // Dave, from memory
  for (let i = 0; i < 13; i++) { const a = i * 2.4, y = 1.6 + (i % 4) * 0.05; g.add(at(ball(0.115, s, MATTE, 10, 8), cos(a) * 0.21, y, sin(a) * 0.17 - 0.07)); } for (const x of [-1, 1]) g.add(at(ball(0.035, 0xb5b0a4, MATTE, 8, 6), x * 0.095, 1.52, 0.245), at(slab(0.13, 0.03, 0.05, s, MATTE, 0.01), x * 0.1, 1.59, 0.25)); g.add(at(size(ball(0.11, s, MATTE, 12, 8), 1.3, 0.38, 0.6), 0, 1.37, 0.25)); return g; };
const stack = (n, w = 0.9) => { const g = group(); for (let i = 0; i < n; i++) g.add(at(slab(w, 0.075, w * 1.25, [PAPER, 0xd9c79c, 0xb9584a, PAPER, 0x55788a][i % 5], MATTE, 0.012), sin(i * 2.3) * 0.05, 0.04 + i * 0.078, cos(i * 1.7) * 0.04, 0, sin(i * 5.1) * 0.13)); const s = score(n, w * 0.9, w * 1.12); g.add(at(s, 0, n * 0.078 + 0.01, 0, -HALF, 0, 0.08)); return g; };
export const PIANO_PROPS = {
  'music stand'() { const g = group(rod([0, 0.35, 0], [0, 1.25, 0], 0.03, 0x33343a, GLOSS), at(slab(0.86, 0.64, 0.04, 0x33343a, GLOSS, 0.015), 0, 1.45, 0, -0.3), at(slab(0.86, 0.04, 0.14, 0x33343a, GLOSS, 0.012), 0, 1.15, 0.13)); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; g.add(rod([0, 0.4, 0], [cos(a) * 0.4, 0.03, sin(a) * 0.4], 0.025, 0x33343a, GLOSS)); } for (const s of [-1, 1]) g.add(at(score(s + 1, 0.38, 0.5), s * 0.2, 1.46, 0.035, -0.3)); return { g, hx: 0.42, hy: 0.85, bits: [PAPER, 0x33343a] }; },
  'pile of sheet music'() { return { g: stack(11), hx: 0.5, hy: 0.45, bits: [PAPER, 0xd9c79c, 0xb9584a] }; },
  'bust of Dave'() { return { g: bust(), hx: 0.45, hy: 0.9, bits: [0xe4e0d6, 0x8f8a80] }; },
  candelabra() { return { g: candles(), hx: 0.5, hy: 0.95, bits: [GOLD, PAPER] }; },
  'very small piano'() { const g = baby(); g.scale.setScalar(0.62); return { g: group(g), hx: 0.75, hy: 0.6, bits: [EBONY, IVORY, GOLD] }; },
};
// the same things again, left lying about on the lid by somebody the right size
const FAR = { fork: () => { const g = group(rod([0, 0, 0], [0, 4, 0], 0.32, 0xb9bec4, GLOSS, 14), at(hoop(1, 0.3, 0xb9bec4, GLOSS, 12, 24, PI), 0, 5, 0, 0, 0, PI), at(ball(0.55, 0xb9bec4, GLOSS, 16, 12), 0, 0.3, 0)); for (const s of [-1, 1]) g.add(rod([s, 5, 0], [s, 11, 0], 0.3, 0xb9bec4, GLOSS, 14)); return g; }, candles: () => { const g = candles(); g.scale.setScalar(6); return group(g); }, bust: () => { const g = bust(); g.scale.setScalar(5); return group(g); }, stack: () => { const g = stack(16); g.scale.setScalar(6); return group(g); }, metronome: () => { const g = metronome().mesh; g.traverse(o => { o.userData.live = false; }); g.scale.setScalar(4.4); return group(g); } };
const far = k => cloneVariant('piano far ' + k, 1, FAR[k]);

// ---------------- Dave, and the piano you get to play ----------------
const poster = labelSheet([['DAVE\u2019S RECITAL', 'Sit down and play something']], 1, 1024, 256, (k, [big, small], w, h) => { k.fillStyle = '#7e2430'; k.fillRect(0, 0, w, h); k.strokeStyle = '#e8bf62'; k.lineWidth = 9; k.strokeRect(16, 16, w - 32, h - 32); k.fillStyle = '#fff3d6'; fit(k, big, w / 2, 106, 900, 128); k.fillStyle = '#e8bf62'; fit(k, small, w / 2, 200, 860, 54); });
const tag = labelSheet([['HELLO, I AM', 'DAVE']], 1, 384, 256, (k, [small, name], w, h) => { k.fillStyle = '#c8342c'; k.fillRect(0, 0, w, h); k.fillStyle = '#fffaf0'; k.fillRect(12, 78, w - 24, h - 90); fit(k, small, w / 2, 42, 340, 54); k.fillStyle = '#1b1b20'; fit(k, name, w / 2, 164, 340, 150); });
export const dave = () => cloneVariant('piano dave', 1, () => { const p = folk(2, { top: 0x2b2b33, legs: 0x2b2b33, arms: 'hips', tie: FELT, mouth: 'grin', walk: false }); p.rotation.y = -HALF; p.scale.setScalar(0.8); return group(p, at(slab(0.4, 0.27, 0.02, 0xc8342c, MATTE, 0.008), 0, 0.75, 0.16), at(tag(0, 0.39, 0.26), 0, 0.75, 0.173)); }); // he really is small
const recital = () => cloneVariant('piano recital', 1, () => { const g = group(baby(), at(slab(4.4, 1.1, 0.1, 0x7e2430, MATTE, 0.03), 0, 3, -0.72), at(poster(0, 4.3, 1.04), 0, 3, -0.66)); for (const s of [-1, 1]) g.add(rod([s * 1.9, 0, -0.75], [s * 1.9, 3.5, -0.75], 0.06, GOLD, GLOSS, 10)); return g; });
export const seatModel = () => cloneVariant('piano your stool', 1, () => { const g = stool().mesh; g.traverse(o => { o.userData.live = false; }); return group(g); });
export const babyModel = () => cloneVariant('piano baby', 1, baby);
const RUNNER = new THREE.BoxGeometry(HALF_W * 2, 0.02, 1.3), CARPET = new THREE.MeshStandardMaterial({ color: 0x8c2f38, roughness: 0.95 });
function played({ won }, lane) { const d = lane.show.who, p = v3(lane.show.set.position.x - 1.75, 1.9, lane.z); d.userData.glad = won; popup(p, won ? 'DAVE IS WIPING HIS EYES' : 'DAVE HAS LOCKED THE LID'); if (won) burst(p, { count: 16, color: [0xffe27a, FELT, PAPER], speed: 3, up: 4, size: 0.1, life: 1 }); }

export const PIANO = {
  build(lane, { first, spot, look }) {
    const g = lane.group, warm = lane.i < -100;
    if (random() < 0.3) { const s = pick([-1, 1]), o = far(pick(Object.keys(FAR))); g.add(at(o, s * rand(56, 74), 0, 0, 0, rand(-0.5, 0.5))); } // well clear of where the traffic turns round
    if (look) return;
    g.children[0].position.y -= 0.16; lane.keys = keyboard(); g.add(...lane.keys.parts); // the floor goes down, so you see dark between the keys
    if (spot || warm) {
      const set = group(at(recital(), 0, 0, -0.25)), who = dave(), rug = at(new THREE.Mesh(RUNNER, CARPET), 0, 0.05, 0.25); set.add(at(who, -1.75, 0, 0.1)); rug.receiveShadow = true; set.position.x = clamp(G.player?.pos.x ?? 0, -HALF_W + 5, HALF_W - 5); g.add(set, rug);
      lane.show = { set, who }; lane.play = { id: 'piano', then: played }; if (!warm) return;
    }
    if (first && !warm) return;
    const start = lane.i <= 3 ? 7 : 0; for (let x = -HALF_W + rand(1, 9); x < HALF_W - 1; x += rand(5, 13)) if (abs(x) > start) lane.addProp(pick(Object.keys(PIANO_PROPS)), x);
  },
  tick(lane, dt) {
    const p = G.player; if (!p) return; const gap = p.pos.z - lane.z; if (abs(gap) > 44) return;
    const here = !G.mission && laneOf(p.pos.z) === lane.i ? treadOn(lane, p) : null; if (lane.keys && (here !== null || lane.keys.down.size)) sink(lane, here, dt);
    if (lane.show) { const { set, who } = lane.show; if (lane.play && gap > 4) set.position.x += (clamp(p.pos.x, -HALF_W + 4, HALF_W - 4) - set.position.x) * (1 - Math.exp(-(gap > 14 ? 3 : 1.5) * dt)); who.position.y = abs(sin(G.time * (who.userData.glad ? 8 : 3))) * (who.userData.glad ? 0.25 : 0.03); }
  },
};
// one of everything, before play starts
export function stockPiano() { return group(recital(), dave(), seatModel(), babyModel(), ...Object.keys(FAR).map(far)); }
