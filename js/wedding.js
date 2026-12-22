import * as THREE from 'three';
import { G, HALF_W, rand, pick, clamp, laneOf, toast } from './game.js';
import { burst, dust, popup, sfx, sfxAt, impactStar } from './fx.js';
import { bake, cloneVariant } from './bake.js';
import { MATTE, GLOSS, at, size, group, ball, tube, block, slab, pill, cone, hoop, lathe, rod, disc } from './kit.js';
import { addHit } from './combat.js';
import { guest, pat, vicar } from './wedcast.js';

// THE WEDDING. Everybody is here except you, who is late, and at the wrong end of the aisle.
// Safe ground is carpet, pews and flowers; the lanes between are guests enjoying themselves too much.
// Halfway through is the altar (see marry() in main.js and games/ring.js). world.js calls build() and tick() for each lane,
// and main.js calls updateWedding() for whoever is following you about afterwards.
const { sin, cos, abs, min, max, PI, hypot, random } = Math;
const AISLE = 14, IVORY = 0xeae0cd, ROSE = 0xd97a86, PINK = 0xf0b4ba, SAGE = 0x86a27a, GOLD = 0xe0ac3c, WOOD = 0x9a6a44;
export const ALTAR = 13, NAME = 'THE WEDDING';
export const LOOKS = {
  rice: { tex: 'velvet', tint: 0xcf6b78, lethal: true, speed: [13, 15] },
  cork: { tex: 'parquet', lethal: true, speed: [17, 20] },
  cake: { tex: 'velvet', tint: 0x9cc0ae, kind: 'cake', lethal: true, speed: [4.6, 6.6], gap: [11, 20] },
  scoot: { tex: 'velvet', tint: 0xe3b765, kind: 'scoot', lethal: true, speed: [5, 7.6], gap: [8, 15] },
  dance: { tex: 'dancefloor', kind: 'dance', lethal: true, speed: [2.4, 3.8], gap: [5.5, 10] },
};
export const DEATHS = {
  rice: ['PELTED', 'LONG GRAIN', 'BOIL IN THE BAG'], cork: ['VINTAGE', 'POPPED', 'CHAMPAGNE PROBLEMS'], cake: ['LET THEM HIT CAKE', 'HIT BY THE WEDDING CAKE', 'ICED'],
  scoot: ['RUN OVER BY A FLOWER GIRL', 'PETALLED'], dance: ['CONGA CASUALTY', 'DANCED TO DEATH', 'UNCLE KEN SENDS HIS LOVE'], drain: ['BALL LOST', 'TILT', 'INSERT COIN'], chrome: ['ROLLED FLAT', 'WRONG BALL', 'SOLID STEEL'],
};
export const DOTS = { rice: '#fff6dc', cork: '#8a5a30', cake: '#ffd9e0', scoot: '#ffffff', dance: '#d97a86' };
export const COLORS = { rice: '#c0606c', cork: '#a9783f', cake: '#8fb5a2', scoot: '#d6a855', dance: '#4a4450' };

// a part that keeps moving after the rest has been baked together
const moving = (name, g) => { bake(g); g.userData.live = true; g.userData.bit = name; return g; };
const bits = mesh => { const b = {}; mesh.traverse(o => { if (o.userData.bit) (b[o.userData.bit] ??= []).push(o); }); return b; };
const near = lane => G.player && abs(lane.z - G.player.pos.z) < 26;
const PETALS = [0xe2949c, 0xf3bcc0, 0xf6f0e4], v3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ======================= things that go past =======================
const drum = (r, h, c, z, mat = MATTE, a = 0, len = PI * 2) => at(len < 6.2 ? new THREE.Mesh(coloured(new THREE.CylinderGeometry(r, r, h, 32, 1, false, a, len), c), mat) : tube(r, r, h, c, mat, 36), 0, 0, z, PI / 2);
const _c = new THREE.Color(), coloured = (geo, c) => { const n = geo.attributes.position.count, a = new Float32Array(n * 3); _c.set(c); for (let i = 0; i < n; i++) _c.toArray(a, i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; };
let cakes = 0;
function cake() {
  const k = cakes++ % 4, ice = [0xf0e4cf, 0xecb0b8, 0xe6d8c0, 0xdcc48c][k], trim = [ROSE, 0xfbf4e6, 0x8fb5a2, 0xa8574a][k], cut = k % 2 === 1, g = group(), len = cut ? PI * 2 - 0.62 : PI * 2, SPONGE = 0xd9a860;
  for (const [r, h, z] of [[1.75, 0.72, -0.5], [1.22, 0.62, 0.17], [0.74, 0.5, 0.73]]) {
    g.add(drum(r, h, ice, z, MATTE, 0, r > 1.5 ? len : PI * 2)); const n = Math.round(r * 13);
    if (cut && r > 1.5) for (const [a, s] of [[0, 1], [len, -1]]) { const w = group(at(block(r * 0.97, h * 0.94, 0.03, SPONGE), r / 2, 0, 0), at(block(r * 0.97, 0.09, 0.04, 0xb8404a), r / 2, 0, 0)); w.rotation.y = a - PI / 2; const f = group(w); f.rotation.x = PI / 2; f.position.z = z; g.add(f); } // somebody has already had a slice
    for (let i = 0; i < n; i++) { const a = i / n * PI * 2, gone = cut && r > 1.5 && (PI / 2 - a + PI * 4) % (PI * 2) > len; if (gone) continue; g.add(at(ball(0.125, trim, MATTE, 8, 6), cos(a) * (r - 0.03), sin(a) * (r - 0.03), z + h / 2)); if (i % 4 === 0 && r > 1) g.add(at(ball(0.1, [0xb8303a, GOLD, 0x7f9a62][(i / 3 | 0) % 3], GLOSS, 8, 6), cos(a) * (r - 0.27), sin(a) * (r - 0.27), z + h / 2 + 0.04)); }
  }
  for (const s of [-1, 1]) { const f = group(at(pill(0.09, 0.16, s < 0 ? 0x26262c : IVORY, MATTE, 8), 0, 0.17, 0), at(ball(0.085, 0xe8b89a, MATTE, 9, 7), 0, 0.42, 0), at(ball(0.09, s < 0 ? 0x2a1c14 : 0xa8482a, MATTE, 8, 6), 0, 0.46, 0)); f.rotation.x = PI / 2; g.add(at(f, s * 0.13, 0, 0.96, PI / 2)); }
  const wheel = moving('wheel', g); wheel.position.y = 1.75;
  return { mesh: group(wheel), w: 3.4, h: 3.4, d: 1.7, mass: 3, hp: 2, score: 400, type: 'cake', soft: true };
}
let kids = 0;
function scooter(dir) {
  const k = kids++, g = group(), skin = [0xf1c27d, 0x8d5524, 0xe8b89a, 0xc68642][k % 4], hair = [0x6a4020, 0x1c1614, 0xd8a050, 0xa8482a][k % 4], frock = [IVORY, PINK, 0xc9d8b8][k % 3], metal = 0xc3c8cc;
  g.add(at(slab(1.05, 0.07, 0.24, ROSE, MATTE, 0.03), -0.05, 0.2, 0), rod([0.48, 0.16, 0], [0.36, 1.02, 0], 0.035, metal), rod([0.36, 1.02, -0.24], [0.36, 1.02, 0.24], 0.03, metal)); for (const x of [-0.52, 0.52]) g.add(at(tube(0.14, 0.14, 0.09, 0x2a2a30, MATTE, 14), x, 0.14, 0, PI / 2)); for (const z of [-0.26, 0.26]) g.add(at(pill(0.045, 0.07, ROSE, MATTE, 7), 0.36, 1.02, z, PI / 2));
  g.add(at(tube(0.2, 0.15, 0.22, 0xc39a5c, MATTE, 12), 0.58, 0.86, 0)); for (let i = 0; i < 9; i++) g.add(at(ball(0.075, PETALS[i % 3], MATTE, 7, 5), 0.58 + sin(i * 2.4) * 0.12, 0.99, cos(i * 2.4) * 0.12));
  g.add(at(lathe([[0, 0.44], [0.36, 0.44], [0.33, 0.52], [0.17, 0.86], [0.15, 1.02], [0.05, 1.08]], frock, MATTE, 16), -0.12, 0, 0), at(hoop(0.18, 0.035, ROSE, MATTE, 6, 16), -0.12, 0.84, 0, PI / 2), at(ball(0.2, skin, MATTE, 14, 11), -0.06, 1.26, 0), at(size(ball(0.215, hair, MATTE, 12, 9), 1, 0.95, 1.04), -0.11, 1.3, 0), at(ball(0.035, skin, MATTE, 6, 5), 0.14, 1.25, 0), rod([-0.12, 0.5, 0.06], [-0.1, 0.22, 0.05], 0.055, skin));
  for (const s of [-1, 1]) g.add(at(ball(0.1, hair, MATTE, 9, 7), -0.2, 1.24, s * 0.22), at(ball(0.026, 0x18181c, GLOSS, 6, 5), 0.125, 1.3, s * 0.075), rod([-0.12, 0.98, -0.16], [0.34, 1.0, -0.2], 0.045, skin)); for (let i = 0; i < 10; i++) g.add(at(ball(0.055, [ROSE, IVORY, SAGE, GOLD][i % 4], MATTE, 7, 5), -0.1 + cos(i * 0.628) * 0.2, 1.42, sin(i * 0.628) * 0.2));
  g.add(at(moving('toss', group(rod([0, 0, 0], [0.12, 0.34, 0.1], 0.045, skin), at(ball(0.06, skin, MATTE, 7, 5), 0.13, 0.38, 0.11))), -0.12, 0.98, 0.15), at(moving('push', group(rod([0, 0, 0], [0, -0.42, 0], 0.055, skin), at(size(ball(0.08, 0xf4f0e8, GLOSS, 8, 6), 1.4, 0.7, 0.9), 0.03, -0.44, 0))), -0.16, 0.5, 0.09));
  if (dir < 0) g.rotation.y = PI; return { mesh: group(g), w: 1.35, h: 1.45, d: 0.8, mass: 0.6, hp: 1, score: 150, type: 'scoot', soft: true };
}
const faced = (g, ry) => { g.rotation.y = ry; return g; };
function groom(dir) { // has had second thoughts
  const b = faced(guest(6, { legless: true }), -PI / 2), g = group(b); b.children.filter(c => c.userData.arm).forEach(a => { a.rotation.set(2.7, 0, a.userData.arm * 0.3); });
  for (const s of [-1, 1]) g.add(at(moving(s < 0 ? 'legA' : 'legB', group(rod([0, 0, 0], [0.12, -0.38, 0], 0.095, 0x2a2c34), rod([0.12, -0.38, 0], [-0.04, -0.74, 0], 0.075, 0x2a2c34), at(size(ball(0.09, 0x1c1a1c, GLOSS, 8, 6), 1.5, 0.6, 0.8), 0.02, -0.78, 0))), 0, 0.82, s * 0.1));
  if (dir < 0) g.rotation.y = PI; return { mesh: group(g), w: 0.95, h: 1.8, d: 0.7, mass: 0.7, hp: 1, score: 500, type: 'groom', soft: true };
}
let pairs = 0;
function couple() {
  const k = pairs++ * 2, a = faced(guest(k), PI), b = guest(k + 1), hold = f => f.children.filter(c => c.userData.arm).forEach(q => { q.rotation.set(q.userData.arm > 0 ? 1.5 : 1.1, 0, q.userData.arm * (q.userData.arm > 0 ? 0.65 : -0.15)); }); hold(a); hold(b);
  return { mesh: group(moving('waltz', group(at(a, 0, 0, -0.3, 0, PI), at(b, 0, 0, 0.3)))), w: 1.25, h: 1.7, d: 0.9, mass: 1, hp: 1, score: 200, type: 'dance', soft: true };
}
function conga(dir) {
  const g = group(); for (let i = 0; i < 5; i++) { const p = faced(guest(i * 3 + 1 + (i === 0 ? 1 : 0)), -PI / 2); p.children.filter(c => c.userData.arm).forEach(a => { a.rotation.set(i ? 1.42 : 2.8, 0, i ? 0 : a.userData.arm * 0.35); }); g.add(at(moving('hop' + i, group(p)), 1.5 - i * 0.76, 0, 0)); }
  if (dir < 0) g.rotation.y = PI; return { mesh: group(g), w: 3.9, h: 1.75, d: 0.8, mass: 2, hp: 1, score: 350, type: 'dance', soft: true };
}
function uncle(dir) { // on his knees, tie round his head
  const p = guest(4, { legless: true }), g = group(), b = group(at(p, 0, -0.52, 0)); p.children.filter(c => c.userData.arm).forEach(a => a.rotation.set(2.5, 0, a.userData.arm * 0.5)); b.add(at(hoop(0.175, 0.03, 0xc23a4a, MATTE, 6, 18), 0, 1.09, 0, PI / 2), at(slab(0.07, 0.3, 0.03, 0xc23a4a, MATTE, 0.01), 0.15, 0.95, 0.12, 0.3, 0, 0.4));
  for (const s of [-1, 1]) b.add(rod([s * 0.12, 0.28, 0.02], [s * 0.15, 0.1, -0.1], 0.1, 0x2a2c34), rod([s * 0.15, 0.09, -0.1], [s * 0.17, 0.09, 0.4], 0.08, 0x2a2c34)); g.add(faced(group(at(b, 0, 0, 0, 0.28)), -PI / 2)); if (dir < 0) g.rotation.y = PI;
  return { mesh: group(g), w: 1.2, h: 1.25, d: 0.8, mass: 0.8, hp: 1, score: 250, type: 'dance', soft: true };
}
const live = (m, anim) => { m.bits = bits(m.mesh); m.anim = anim; m.beat = rand(0, 6); return m; };
const swing = (m, dt, dir) => { const t = G.time * 13 + m.beat; m.bits.legA[0].rotation.z = sin(t) * 0.95; m.bits.legB[0].rotation.z = -sin(t) * 0.95; m.mesh.position.y = abs(cos(t)) * 0.12; };
export const MOVERS = {
  cake: (dir, shared) => live(shared('cake', 4, cake), (m, dt, d, lane) => { const w = m.bits.wheel[0]; w.rotation.z -= d * m.v * dt / 1.75; w.position.y = 1.75 + abs(sin(w.rotation.z * 0.5)) * 0.06; if (abs(m.x - G.player.pos.x) < 14 && random() < dt * 9) dust(v3(m.x - d * 1.4, 0.1, lane.z), 1, 0xfbeff0, 0.5, 0.26); }),
  scoot: (dir, shared) => random() < 0.13 ? live(shared('groom' + dir, 1, () => groom(dir)), swing)
    : live(shared('scoot' + dir, 6, () => scooter(dir)), (m, dt, d, lane) => { const t = G.time * 5 + m.beat, a = m.bits.toss[0], f = sin(t * 0.6); a.rotation.set(0, 0, -0.5 + f * 0.9); m.bits.push[0].rotation.z = sin(t) * 0.7; m.mesh.position.y = abs(sin(t * 2)) * 0.03; if (f > 0.93 && !m.threw && near(lane)) { m.threw = true; burst(v3(m.x, 1.6, lane.z), { count: 7, color: PETALS, speed: 1.6, up: 2.2, size: 0.09, life: 1.4, gravity: -3.5, drag: 1.4 }); } if (f < 0) m.threw = false; }),
  dance: (dir, shared) => { const r = random(); return r < 0.52 ? live(shared('couple', 6, couple), (m, dt) => { m.bits.waltz[0].rotation.y += dt * 2.6; m.mesh.position.y = abs(sin(G.time * 4 + m.beat)) * 0.07; })
    : r < 0.78 ? live(shared('conga' + dir, 2, () => conga(dir)), m => { for (let i = 0; i < 5; i++) { const b = m.bits['hop' + i][0], t = G.time * 7 - i * 0.5; b.position.y = abs(sin(t)) * 0.16; b.rotation.x = sin(t) * 0.14; } })
    : live(shared('uncle' + dir, 1, () => uncle(dir)), m => { m.mesh.rotation.y = sin(G.time * 2.4 + m.beat) * 0.3; }); },
};

// ======================= rice and corks =======================
let throwers = 0;
const thrower = () => cloneVariant('wed thrower', 5, () => { const k = throwers++ * 3 + 1, p = guest(k), a = p.children.find(c => c.userData.arm === 1); a.rotation.set(0, 0, 0.1); p.remove(a); const g = group(p, at(moving('arm', group(...a.children)), 0.24, 1.2, 0)); g.add(at(lathe([[0, 0], [0.13, 0.02], [0.17, 0.2]], IVORY, MATTE, 12), -0.3, 0.76, -0.2)); return g; });
const bottle = () => cloneVariant('wed bottle', 2, () => {
  const g = group(), GREEN = 0x2f5a3c, b = lathe([[0, -1.25], [0.5, -1.25], [0.54, -1.15], [0.54, 0.05], [0.46, 0.35], [0.2, 0.75], [0.17, 1.12], [0.2, 1.14], [0.2, 1.24], [0.15, 1.26]], GREEN, GLOSS, 24), t = group(b, at(tube(0.55, 0.55, 0.62, IVORY, MATTE, 24), 0, -0.55, 0), at(tube(0.555, 0.555, 0.09, GOLD, MATTE, 24), 0, -0.86, 0), at(tube(0.555, 0.555, 0.09, GOLD, MATTE, 24), 0, -0.24, 0), at(lathe([[0.21, 0.72], [0.19, 0.95], [0.18, 1.0]], GOLD, MATTE, 18), 0, 0, 0)); for (let i = 0; i < 6; i++) t.add(at(ball(0.07, GOLD, MATTE, 6, 5), sin(i) * 0.0, -0.55, 0.5));
  t.rotation.z = -PI / 2 + 0.1; g.add(at(moving('tilt', group(at(t, 0, 0, 0), at(moving('stopper', group(at(tube(0.16, 0.14, 0.32, 0xc99a5c, MATTE, 14), 1.36, 0.14, 0, 0, 0, -PI / 2 + 0.1))), 0, 0, 0))), 0, 0.92, 0));
  for (const x of [-0.75, 0.35]) g.add(at(slab(0.16, 0.62, 1.0, WOOD, MATTE, 0.04), x, 0.3, 0)); g.add(at(slab(1.5, 0.12, 0.2, WOOD, MATTE, 0.04), -0.2, 0.16, 0)); return g;
});
const cloudOf = () => cloneVariant('wed rice', 3, () => { const g = group(); for (let i = 0; i < 38; i++) { const a = rand(0, 6.3), r = Math.sqrt(random()) * 0.42; g.add(at(size(ball(0.055, i % 5 ? 0xfffaf0 : 0xf0dca8, MATTE, 6, 4), 1.9, 0.75, 0.75), cos(a) * r * 1.2, sin(a) * r, rand(-0.42, 0.42), 0, 0, rand(-0.6, 0.6))); } return g; });
const stopper = () => cloneVariant('wed cork', 1, () => group(at(tube(0.24, 0.2, 0.5, 0xc99a5c, MATTE, 16), 0, 0, 0, 0, 0, PI / 2), at(ball(0.27, 0xb98a4c, MATTE, 14, 10), 0.3, 0, 0), at(tube(0.245, 0.215, 0.08, GOLD, MATTE, 16), -0.05, 0, 0, 0, 0, PI / 2)));
function shooters(lane) {
  const rice = lane.type === 'rice', dir = lane.dir, step = rice ? 19 : 24; lane.guns = [];
  for (let at0 = -HALF_W - 14 + rand(0, step); at0 < HALF_W + 16; at0 += step * rand(0.85, 1.15)) {
    const k = Math.round(at0 / AISLE) * AISLE, x = abs(at0 - k) < 3 ? k + (at0 < k ? -3 : 3) : at0; // never in the way of an aisle
    const obj = rice ? thrower() : bottle(); obj.position.set(x, 0, rice ? 0.1 : 0); obj.rotation.y = rice ? -dir * PI / 2 : dir > 0 ? 0 : PI; lane.group.add(obj);
    const o = { x, r: rice ? 0.3 : 1.05, obj }; lane.obstacles.push(o); lane.guns.push({ x, obj, o, bits: bits(obj), t: rand(0.2, 2), phase: 'wait', left: 0, pull: 0 });
  }
}
function fire(lane, g, rice) {
  const mesh = rice ? cloudOf() : stopper(), dir = lane.dir, x = g.x + dir * (rice ? 0.7 : 1.7); mesh.position.set(x, rice ? 1.0 : 1.02, 0); if (dir < 0) mesh.rotation.y = PI; lane.group.add(mesh);
  lane.movers.push({ mesh, x, w: rice ? 0.9 : 0.9, h: 1.15, d: rice ? 1.1 : 0.9, mass: 0.2, hp: 1, score: 40, kind: lane.type, type: lane.type, soft: true, trip: rice, own: true, v: abs(lane.speed), from: x, reach: rice ? 15.5 : 20, y: 0 });
}
function shoot(lane, dt) {
  const rice = lane.type === 'rice', p = G.player, dir = lane.dir, on = near(lane), at0 = { x: 0, z: lane.z };
  for (const g of lane.guns) {
    if (!g.obj.parent || g.obj.parent !== lane.group) continue; g.t -= dt; at0.x = g.x;
    if (g.phase === 'wait' && g.t <= 0 && on) { g.phase = 'wind'; g.t = rice ? 0.75 : 1.05; }
    else if (g.phase === 'wind') { if (!rice && random() < dt * 12) { sfxAt(at0).fizz(); burst(v3(g.x + dir * 1.55, 1.05, lane.z), { count: 2, color: 0xfff6e0, speed: 0.8, up: 0.8, size: 0.09, life: 0.4 }); }
      if (g.t <= 0) { g.phase = 'fire'; g.left = rice ? 3 : 1; g.t = 0; } }
    else if (g.phase === 'fire' && g.t <= 0) {
      fire(lane, g, rice); g.left--; g.t = 0.17; g.kick = 1; if (rice) sfxAt(at0).rice(); else { sfxAt(at0).cork(); burst(v3(g.x + dir * 1.7, 1.05, lane.z), { count: 16, color: [0xfff6e0, 0xf6e2a8], speed: 5, up: 1.5, size: 0.13, life: 0.6 }); }
      if (g.left <= 0) { g.phase = 'wait'; g.t = rice ? rand(1.3, 2.3) : rand(1.6, 3); }
    }
    g.kick = max(0, (g.kick ?? 0) - dt * 5);
    if (rice) { const want = g.phase === 'wind' ? -2.3 : g.phase === 'fire' ? 1.9 : 0.2; g.pull += (want - g.pull) * (1 - Math.exp(-(g.phase === 'fire' ? 34 : 9) * dt)); g.bits.arm[0].rotation.x = g.pull; g.obj.position.y = g.phase === 'wind' ? abs(sin(g.t * 10)) * 0.05 : 0; }
    else { const b = g.bits.tilt[0], s = g.phase === 'wind' ? 1.1 - g.t : 0; b.rotation.z = sin(G.time * 46) * 0.05 * s + 0.0; b.position.x = -g.kick * 0.4 + sin(G.time * 61) * 0.03 * s; g.bits.stopper[0].visible = g.phase !== 'wait' || g.t < 1.2; }
  }
  for (const m of [...lane.movers]) {
    if (!m.own) continue; const ws = G.worldScale; m.x += dir * m.v * dt * ws; m.mesh.position.x = m.x; const far = abs(m.x - m.from), u = far / m.reach;
    if (rice) { m.mesh.position.y = 1.0 + sin(min(1, u) * 2.4) * 0.35 - u * u * 0.75; m.mesh.scale.set(1 + u * 0.7, 1 + u * 0.3, 1 + u * 0.3); m.mesh.rotation.x += dt * 5; } else m.mesh.rotation.x += dt * 14;
    if (rice && p.wed && abs(m.x - p.pos.x) < 1.6 && abs(lane.z - p.pos.z) < 1.2) { drop(lane, m); burst(v3(m.x, 1.4, lane.z), { count: 16, color: [0xfffaf0, ...PETALS], speed: 3, up: 3, size: 0.09, life: 1.1, gravity: -6 }); continue; }
    if (u >= 1) { drop(lane, m); if (on) burst(v3(m.x, 0.5, lane.z), { count: rice ? 10 : 3, color: rice ? 0xfffaf0 : 0xc99a5c, speed: 2.4, up: 1.6, size: 0.06, life: 0.5 }); }
  }
}
const drop = (lane, m) => { lane.group.remove(m.mesh); lane.movers.splice(lane.movers.indexOf(m), 1); };

// ======================= the safe ground =======================
const aisles = () => cloneVariant('wed aisles', 1, () => { const g = group(); for (let k = -3; k <= 3; k++) { g.add(at(block(3.1, 0.03, 2, 0xb8475a), k * AISLE, 0.012, 0)); for (const s of [-1, 1]) g.add(at(block(0.16, 0.036, 2, GOLD), k * AISLE + s * 1.42, 0.013, 0)); } return g; });
let rows = 0;
const pew = () => cloneVariant('wed pew', 7, () => {
  const k = rows++ * 4, g = group(at(slab(4.5, 0.12, 0.62, WOOD, MATTE, 0.04), 0, 0.5, 0.04), at(slab(4.5, 0.62, 0.1, WOOD, MATTE, 0.04), 0, 0.92, -0.3)), c = group();
  for (const s of [-1, 1]) g.add(at(slab(0.13, 1.25, 0.8, 0x835838, MATTE, 0.05), s * 2.28, 0.62, 0), at(ball(0.19, PINK, MATTE, 9, 7), s * 2.3, 1.12, 0.42), at(ball(0.14, IVORY, MATTE, 8, 6), s * 2.3 + 0.12, 1.0, 0.46), at(ball(0.12, SAGE, MATTE, 8, 6), s * 2.3 - 0.13, 1.0, 0.45));
  for (let i = 0; i < 4; i++) { const f = guest(k + i, { sit: true }), leg = (k + i) % 2 ? [0xd98a9a, 0xe0b04a, 0x7fae9c, 0x9a86bc][i % 4] : 0x2a2c34; f.rotation.y = PI; f.children.filter(q => q.userData.arm).forEach(a => a.rotation.set((k + i) % 3 === 0 ? 2.7 : 0.7, 0, a.userData.arm * ((k + i) % 3 === 0 ? 0.3 : -0.1))); c.add(at(f, (i - 1.5) * 0.98, 0, 0.02, 0, PI)); for (const s of [-1, 1]) c.add(at(pill(0.09, 0.3, leg, MATTE, 7), (i - 1.5) * 0.98 + s * 0.11, 0.62, 0.26, PI / 2), at(tube(0.075, 0.07, 0.5, leg, MATTE, 8), (i - 1.5) * 0.98 + s * 0.11, 0.33, 0.46), at(size(ball(0.085, 0x1c1a1c, GLOSS, 7, 5), 0.8, 0.6, 1.4), (i - 1.5) * 0.98 + s * 0.11, 0.05, 0.52)); }
  g.add(moving('crowd', c)); return g;
});
const arch = big => cloneVariant('wed arch' + (big ? ' big' : ''), 2, () => {
  const g = group(), W = big ? 2.9 : 2.15, H = big ? 2.0 : 1.55; for (const s of [-1, 1]) g.add(at(tube(0.1, 0.12, H, IVORY), s * W, H / 2, 0), at(tube(0.3, 0.34, 0.2, IVORY), s * W, 0.1, 0)); g.add(at(hoop(W, 0.1, IVORY, MATTE, 8, 36, PI), 0, H, 0));
  const n = big ? 54 : 40; for (let i = 0; i < n; i++) { const u = i / (n - 1), L = H * 2 + PI * W, d = u * L, a = d < H ? null : d > H + PI * W ? null : (d - H) / W, x = a === null ? (d < H ? W : -W) : cos(a) * W, y = a === null ? (d < H ? d : L - d) : H + sin(a) * W; g.add(at(ball(rand(0.13, 0.25), pick([PINK, IVORY, ROSE, SAGE, SAGE, IVORY]), MATTE, 9, 7), x + rand(-0.12, 0.12), y + rand(-0.1, 0.1), rand(-0.16, 0.2))); }
  return g;
});
const vase = () => cloneVariant('wed vase', 3, () => { const g = group(lathe([[0, 0], [0.3, 0], [0.3, 0.08], [0.13, 0.2], [0.11, 0.8], [0.24, 0.95], [0.22, 1.0]], IVORY, MATTE, 18)), a = pick([PINK, ROSE, 0xe8c070]); for (let i = 0; i < 17; i++) { const t = i * 2.4, r = Math.sqrt(i / 17) * 0.42; g.add(at(ball(rand(0.13, 0.19), i % 4 === 3 ? SAGE : i % 2 ? a : IVORY, MATTE, 9, 7), cos(t) * r, 1.3 - r * 0.45, sin(t) * r)); } return g; });
const table = () => cloneVariant('wed table', 3, () => { const g = group(lathe([[1.16, 0.02], [1.06, 0.4], [1.02, 0.8], [0.98, 0.86], [0, 0.86]], pick([IVORY, PINK, 0xcfdcc4]), MATTE, 26)); for (let i = 0; i < 5; i++) { const a = i * 1.257; g.add(at(tube(0.17, 0.12, 0.03, 0xffffff, GLOSS, 14), cos(a) * 0.68, 0.88, sin(a) * 0.68), at(tube(0.05, 0.02, 0.12, 0xf0d890, GLOSS, 8), cos(a + 0.4) * 0.52, 0.99, sin(a + 0.4) * 0.52)); } for (const [r, y, h] of [[0.34, 0.98, 0.24], [0.23, 1.2, 0.2], [0.13, 1.38, 0.16]]) g.add(at(tube(r, r, h, 0xfbf4e6, MATTE, 20), 0, y, 0)); for (let i = 0; i < 9; i++) g.add(at(ball(0.045, ROSE, MATTE, 6, 5), cos(i * 0.7) * 0.32, 1.1, sin(i * 0.7) * 0.32)); return g; });
const bunting = () => cloneVariant('wed bunting', 1, () => { const g = group(); for (let k = 0; k < 7; k++) { const x0 = (k - 3) * AISLE; g.add(at(tube(0.07, 0.09, 3.1, IVORY), x0 + AISLE / 2, 1.55, 0), at(ball(0.14, GOLD, MATTE, 9, 7), x0 + AISLE / 2, 3.15, 0)); let was = null; for (let i = 0; i <= 14; i++) { const u = i / 14, x = x0 - AISLE / 2 + u * AISLE, y = 3.0 - sin(u * PI) * 0.75, q = [x, y, 0]; if (was) g.add(rod(was, q, 0.018, IVORY, MATTE, 4)); was = q; if (i % 14) { const f = coloured(new THREE.ConeGeometry(0.27, 0.5, 3, 1), [ROSE, IVORY, 0x8fb5a2, GOLD][i % 4]); const m = new THREE.Mesh(f, MATTE); g.add(at(size(m, 1, 1, 0.12), x, y - 0.27, 0, PI)); } } } return g; });
const tent = () => cloneVariant('wed tent', 2, () => { const g = group(at(tube(7, 7, 4, IVORY, MATTE, 12), 0, 2, 0), at(cone(8, 5, pick([PINK, 0xe9dcc6]), MATTE, 12), 0, 6.4, 0), at(tube(0.12, 0.12, 2.4, GOLD), 0, 9.6, 0)); for (let i = 0; i < 12; i++) g.add(at(ball(0.7, i % 2 ? ROSE : IVORY, MATTE, 8, 6), cos(i * PI / 6) * 7.5, 4, sin(i * PI / 6) * 7.5)); return g; });
const bouquetMesh = () => cloneVariant('wed bouquet', 1, () => { const g = group(at(cone(0.17, 0.5, SAGE, MATTE, 10), 0, -0.22, 0, PI), at(hoop(0.12, 0.05, IVORY, MATTE, 6, 14), 0, -0.12, 0, PI / 2)); for (let i = 0; i < 14; i++) { const t = i * 2.4, r = Math.sqrt(i / 14) * 0.27; g.add(at(ball(0.12, [ROSE, IVORY, PINK, GOLD][i % 4], MATTE, 8, 6), cos(t) * r, 0.14 - r * 0.4, sin(t) * r)); } return g; });

// Pat and the vicar: there is only one of each, made while the title screen is up
let cast = null;
const couple2 = () => { if (!cast) { cast = { pat: pat(), vicar: vicar() }; cast.vicar.root.scale.setScalar(1.06); } return cast; };

export const WEDDING = {
  build(lane, { first, spot, look }) {
    const g = lane.group;
    for (const s of [-1, 1]) if (lane.i % 8 === (s < 0 ? 2 : 6)) g.add(at(tent(), s * rand(60, 82), 0, 0)); // a marquee or two out past the edges
    if (look) { if (lane.type === 'rice' || lane.type === 'cork') shooters(lane); return; }
    g.add(aisles()); lane.pews = [];
    const solid = (obj, x, r, tall = 0) => { obj.position.x = x; g.add(obj); lane.obstacles.push({ x, r, obj }); if (tall) lane.tall.push({ obj, x, hw: tall }); };
    if (spot) {
      const a = arch(true), c = couple2(), set = group(a, c.pat.root, c.vicar.root), px = G.player?.pos.x ?? 0; for (const s of [-1, 1]) set.add(at(vase(), s * 3.7, 0, 0));
      a.position.set(0, 0, -0.45); c.pat.root.position.set(1.15, 0, -0.5); c.pat.root.rotation.set(0, PI - 0.35, 0); c.vicar.root.position.set(-0.75, 0, -0.75); c.vicar.root.rotation.set(0, PI + 0.1, 0); c.vicar.lumps = false; c.pat.set('calm'); c.pat.root.visible = c.vicar.root.visible = true;
      set.position.x = px; g.add(set); lane.altar = { set, x: px, ...c, state: 'wait' }; return;
    }
    if (first || lane.i < 4) return;
    const local = lane.i - G.world.seg(lane.i).start, last = G.world.lane(lane.i - 1)?.pews?.length, r = random();
    if (local === ALTAR - 5 || local === ALTAR + 5) lane.bouquet = { state: 'wait' };
    if (r < 0.5 && !last) for (let k = -3; k < 3; k++) for (const s of [-1, 1]) { if (random() < 0.12) continue; const x = (k + 0.5) * AISLE + s * 2.45, m = pew(); solid(m, x, 2.3); lane.pews.push({ x, crowd: bits(m).crowd[0], hop: 0, k: rand(0, 6) }); }
    else if (r < 0.68) for (let k = -3; k <= 3; k++) { if (random() < 0.8) { const a = arch(false); at(a, k * AISLE, 0, 0); g.add(a); lane.tall.push({ obj: a, x: k * AISLE, hw: 2.4 }); for (const s of [-1, 1]) lane.obstacles.push({ x: k * AISLE + s * 2.15, r: 0.2 }); } solid(vase(), (k + 0.5) * AISLE + rand(-3, 3), 0.35); }
    else if (r < 0.84) for (let k = -3; k < 3; k++) { solid(table(), (k + 0.5) * AISLE + rand(-3.4, -1.8), 0.95); if (random() < 0.7) solid(table(), (k + 0.5) * AISLE + rand(1.8, 3.4), 0.95); }
    else { const b = bunting(); g.add(b); lane.tall.push({ obj: b, x: 0, hw: 50 }); for (let k = -3; k <= 3; k++) solid(vase(), k * AISLE + pick([-1, 1]) * 2.6, 0.35); }
  },
  tick(lane, dt) {
    const p = G.player; if (!p || abs(lane.z - p.pos.z) > 44) return;
    if (lane.guns) shoot(lane, dt);
    if (lane.pews?.length) for (const w of lane.pews) { const d = hypot(w.x - p.pos.x, lane.z - p.pos.z), want = p.wed ? 1 : d < 6.5 ? 0.75 : 0; w.hop += (want - w.hop) * (1 - Math.exp(-5 * dt)); w.crowd.position.y = abs(sin(G.time * 8 + w.k)) * 0.17 * w.hop; w.crowd.rotation.z = sin(G.time * 5 + w.k) * 0.02 * w.hop;
      if (d < 4.5 && !w.said && !p.dead) { w.said = true; if (random() < 0.45 && G.time - spoke > 5) { spoke = G.time; popup(v3(w.x, 2.1, lane.z), pick(p.wed ? ['CONGRATULATIONS', 'IT WILL NEVER LAST', 'SPEECH'] : p.toaster ? ['AWKWARD', 'IS THE BAR STILL OPEN', 'NICE TOASTER'] : ['WHO INVITED YOU', 'SIT DOWN', 'I GIVE IT A YEAR', 'IS THERE A BUFFET', 'LOVELY HAT', 'BRIDE OR FROG'])); } } }
    if (lane.altar) altar(lane.altar, lane, dt);
    if (lane.bouquet) bouquet(lane.bouquet, lane, dt);
  },
};
let spoke = 0;

function altar(a, lane, dt) {
  const p = G.player, gap = p.pos.z - lane.z;
  if (a.state === 'wait') { if (gap > 17) { const want = clamp(p.pos.x, -HALF_W + 5, HALF_W - 5); a.x += (want - a.x) * (1 - Math.exp(-3 * dt)); a.set.position.x = a.x; }
    // the arch stays put once you are close, but Pat and the vicar come to wherever you are
    const go = gap < 17 && gap > -20 ? clamp(p.pos.x, -HALF_W + 3, HALF_W - 3) - a.x - (a.walk ??= 0) : 0, step = clamp(go * 5, -22, 22) * dt; a.walk = (a.walk ?? 0) + step; const pace = abs(step) / max(dt, 0.001);
    a.pat.root.position.x = 1.15 + a.walk; a.vicar.root.position.x = -0.75 + a.walk; const turn = pace > 1.5 ? -Math.sign(step) * PI / 2 : PI - 0.35, r = a.pat.root.rotation; r.y += Math.atan2(sin(turn - r.y), cos(turn - r.y)) * (1 - Math.exp(-9 * dt));
    a.pat.tick(dt, { run: pace > 1.5 ? pace : 0, wave: gap < 22 && gap > 3 ? 0.9 : 0 }); a.vicar.tick(dt, gap < 4 ? 'read' : 'watch'); }
  else if (a.state === 'off') { a.t += dt; const v = dt * min(9, 3 + a.t * 6); if (a.t < 7) for (const f of a.lone ? [a.vicar.root] : [a.pat.root, a.vicar.root]) { f.position.x += v; f.rotation.y = -PI / 2; } if (!a.lone) a.pat.tick(dt, { run: 7 }); a.vicar.tick(dt, 'wince', 1); if (a.t > 7) { if (!a.lone) a.pat.root.visible = false; a.vicar.root.visible = false; a.state = 'gone'; } }
  else if (a.state === 'wed') a.vicar.tick(dt, 'read');
}
function bouquet(b, lane, dt) {
  const p = G.player, gap = p.pos.z - lane.z;
  if (b.state === 'wait') { if (gap < 11 && gap > 1 && !p.dead) { b.state = 'fly'; b.t = 0; b.x0 = p.pos.x + pick([-1, 1]) * rand(7, 10); b.x = clamp(p.pos.x + rand(-2.6, 2.6), -HALF_W + 2, HALF_W - 2); b.mesh = bouquetMesh(); lane.group.add(b.mesh); b.mark = new THREE.Mesh(MARK, MARK_MAT); at(b.mark, b.x, 0.05, 0); lane.group.add(b.mark); sfx.wooo(); popup(v3(b.x, 2.2, lane.z), 'CATCH IT'); } return; }
  if (b.state !== 'fly') return; b.t += dt; const u = min(1, b.t / 2.1), y = 0.35 + sin(u * PI) * 4.6 + (1 - u) * 1.2; b.mesh.position.set(b.x0 + (b.x - b.x0) * u, y, 0); b.mesh.rotation.set(u < 1 ? b.t * 6 : 1.4, 0, u < 1 ? b.t * 2 : 0.3); b.mark.scale.setScalar(1.5 - u * 0.6);
  if (u > 0.72 && hypot(p.pos.x - b.mesh.position.x, gap) < 1.35 && abs(y - p.pos.y - 0.8) < 1.7) { b.state = 'done'; lane.group.remove(b.mesh, b.mark); addHit(500, p.pos.clone(), 'YOU ARE NEXT', { big: true }); sfx.bells(); burst(p.pos.clone().setY(1.4), { count: 24, color: PETALS, speed: 4, up: 4, size: 0.12, life: 1.3, gravity: -6 }); }
  else if (b.t > 7 || gap < -9) { b.state = 'done'; lane.group.remove(b.mesh, b.mark); }
}
const MARK = new THREE.RingGeometry(0.62, 0.8, 32).rotateX(-PI / 2), MARK_MAT = new THREE.MeshStandardMaterial({ color: 0xfff6dc, roughness: 0.9 });

// ======================= what follows you out =======================
// Won: Pat runs beside you and there are tin cans tied to you both. Lost: there is a toaster tied to you.
let train = null;
const tin = i => cloneVariant('wed tin ' + i, 1, () => { const c = [0xc0453a, 0x4a7f9a, 0xd8a83a, 0x7a9a5a][i]; return group(at(tube(0.17, 0.17, 0.34, 0xc3c8cc, MATTE, 16), 0, 0, 0, 0, 0, PI / 2), at(tube(0.174, 0.174, 0.24, c, MATTE, 16), 0, 0, 0, 0, 0, PI / 2), at(tube(0.177, 0.177, 0.06, IVORY, MATTE, 16), 0, 0, 0, 0, 0, PI / 2), at(tube(0.13, 0.13, 0.345, 0x50555a, MATTE, 14), 0, 0, 0, 0, 0, PI / 2)); });
const toaster = () => cloneVariant('wed toaster', 1, () => group(at(slab(0.78, 0.5, 0.42, 0xc9ced2, GLOSS, 0.12), 0, 0.3, 0), at(slab(0.8, 0.08, 0.44, 0x2a2c30, MATTE, 0.03), 0, 0.05, 0), at(slab(0.5, 0.05, 0.07, 0x2a2c30), 0, 0.545, -0.09), at(slab(0.5, 0.05, 0.07, 0x2a2c30), 0, 0.545, 0.09), at(slab(0.4, 0.3, 0.06, 0xc98f4e, MATTE, 0.03), 0.02, 0.6, 0.09, 0, 0, 0.06), at(slab(0.08, 0.1, 0.12, 0x2a2c30), 0.42, 0.36, 0), at(slab(0.09, 0.56, 0.45, ROSE, MATTE, 0.02), -0.16, 0.3, 0), at(slab(0.8, 0.08, 0.45, ROSE, MATTE, 0.02), 0, 0.3, 0), at(ball(0.12, ROSE, MATTE, 9, 7), -0.24, 0.57, 0.1), at(ball(0.12, ROSE, MATTE, 9, 7), -0.08, 0.57, -0.1)));
let placard = null;
function sign() {
  if (!placard) { const c = document.createElement('canvas'); c.width = 512; c.height = 192; const x = c.getContext('2d'); x.fillStyle = '#fbf4e6'; x.fillRect(0, 0, 512, 192); x.strokeStyle = '#d97a86'; x.lineWidth = 12; x.strokeRect(12, 12, 488, 168); x.fillStyle = '#9a2f45'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '84px "Lilita One", sans-serif'; x.fillText('JUST MARRIED', 256, 102, 460);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const face = new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 }), edge = new THREE.MeshStandardMaterial({ color: 0xd97a86, roughness: 0.85 }); placard = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.64, 0.05), [edge, edge, edge, edge, face, face]); placard.castShadow = true; }
  return placard;
}
const STRING = new THREE.CylinderGeometry(0.014, 0.014, 1, 5).translate(0, 0.5, 0), TWINE = new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.95 }), UP = v3(0, 1, 0), _a = v3(0, 0, 0), _b = v3(0, 0, 0);
function tie(things, owner) { // each thing trails from the player on its own bit of string
  const g = group(), list = things.map(([obj, len, side, lift]) => { const line = new THREE.Mesh(STRING, TWINE); g.add(line, obj); obj.traverse(o => { if (o.isMesh) o.castShadow = true; }); return { obj, line, len, side, lift, pos: owner.pos.clone().add(v3(side, 0, 1.2)), hop: 0, vy: 0 }; }); G.scene.add(g); return { g, list };
}
function drag(tr, p, dt, noise) {
  const spd = hypot(p.vel.x, p.vel.z);
  for (const c of tr.list) {
    _a.set(p.pos.x + c.side * 0.12, p.pos.y + 0.62, p.pos.z + 0.18); const dx = c.pos.x - (p.pos.x + c.side), dz = c.pos.z - p.pos.z, d = hypot(dx, dz) || 1, L = c.len; if (d > L) { c.pos.x = p.pos.x + c.side + dx / d * L; c.pos.z = p.pos.z + dz / d * L; }
    c.pos.x += (p.pos.x + c.side - c.pos.x) * min(1, dt * 1.4); c.vy -= 26 * dt; c.hop = max(0, c.hop + c.vy * dt); if (c.hop === 0) { if (spd > 2 && c.vy < -0.5) c.hit = true; c.vy = spd > 2 && random() < dt * 14 ? rand(1.4, 3.2) : 0; } if (p.pos.y > 1 && c.hop < p.pos.y - 1.4) c.hop = p.pos.y - 1.4;
    c.obj.position.set(c.pos.x, c.lift + c.hop, c.pos.z); c.obj.rotation.y = Math.atan2(dx, dz) * 0.5 + (c.tilt ?? 0); if (c.roll !== false) c.obj.rotation.x += spd * dt * 2.2; if (c.hit) { c.hit = false; if (random() < 0.7) noise(); }
    _b.copy(c.obj.position); const len = _b.distanceTo(_a); c.line.position.copy(_a); c.line.scale.y = len; c.line.quaternion.setFromUnitVectors(UP, _b.sub(_a).normalize());
  }
}
function letGo() { if (!train) return; G.scene.remove(train.g); if (train.p) { train.p.wed = false; train.p.toaster = false; } if (train.pat) { train.pat.root.removeFromParent(); } train = null; }
// called when the ring game is over
export function wed(won, lane) {
  const p = G.player, a = lane?.altar, c = couple2(); letGo();
  if (won) {
    p.wed = true; p.grace = 2; c.pat.root.removeFromParent(); G.scene.add(c.pat.root); c.pat.root.position.set(p.pos.x + 1.6, 0, p.pos.z); c.pat.set('love'); c.pat.root.rotation.set(0, 0, 0);
    const s = sign(), t = tie([[tin(0), 1.5, -0.55, 0.17], [tin(1), 2.0, 0.5, 0.17], [tin(2), 2.35, -0.95, 0.17], [tin(3), 1.75, 1.05, 0.17], [s, 2.2, 0.05, 0.42]], p); t.list[4].roll = false; s.rotation.set(-0.6, 0, 0); train = { ...t, p, pat: c.pat, vel: v3(0, 0, 0), conf: 0, side: 1.6, t: 0 };
    if (a) { a.state = 'wed'; } sfx.organ(); setTimeout(() => { if (p.wed && !p.dead) { sfx.roar(); sfx.bells(); } }, 700);
  } else {
    p.toaster = true; const t = tie([[toaster(), 1.7, 0, 0.02]], p); t.list[0].roll = false; train = { ...t, p, t: 0 }; if (a) { a.state = 'off'; a.t = 0; a.pat.set('sigh'); a.pat.root.visible = a.vicar.root.visible = true; }
  }
}
export function updateWedding(dt) {
  const T = train; if (!T) return; const p = T.p; T.t += dt;
  if (p !== G.player || (p.dead && p.toaster) || !G.world) return letGo();
  if (p.rewinding) return;
  const here = G.world.theme(laneOf(p.pos.z)).name === NAME;
  if (!here && !T.over) { T.over = 1.6; if (p.wed) { p.wed = false; p.grace = max(p.grace, 1.6); popup(T.pat.root.position.clone().setY(2.6), 'HONEYMOON OVER', 'big'); } }
  if (T.over) { T.over -= dt; if (T.over <= 0) return letGo(); }
  drag(T, p, dt, () => T.pat ? sfx.cans() : sfx.cans(1.3)); T.g.visible = !p.flying;
  if (!T.pat) return;
  const r = T.pat.root, spd = hypot(p.vel.x, p.vel.z);
  if (p.pos.x > HALF_W - 4) T.side = -1.7; else if (p.pos.x < -HALF_W + 4) T.side = 1.7; const gx = p.pos.x + T.side, gz = p.pos.z + 0.35;
  if (T.over) { r.position.x += dt * 9 * Math.sign(T.side); r.rotation.y = -PI / 2 * Math.sign(T.side); T.pat.tick(dt, { run: 9, wave: 0.6 }); return; }
  const bx = r.position.x, bz = r.position.z, k = 1 - Math.exp(-7 * dt); r.position.x += (gx - bx) * k; r.position.z += (gz - bz) * k; r.position.y = max(0, p.pos.y * 0.8); const v = hypot(r.position.x - bx, r.position.z - bz) / max(dt, 0.001);
  const yaw = spd > 1 ? Math.atan2(-p.vel.x, -p.vel.z) : PI; r.rotation.y += Math.atan2(sin(yaw - r.rotation.y), cos(yaw - r.rotation.y)) * (1 - Math.exp(-9 * dt)); T.pat.tick(dt, { run: v, air: p.pos.y > 0.4 ? 0.9 : 0.25, wave: spd > 1 ? 0 : 0.7 });
  T.conf -= dt; if (T.conf < 0) { T.conf = 0.13; burst(v3(p.pos.x + rand(-4, 4), 4.6, p.pos.z - rand(-1, 7)), { count: 4, color: pick([PETALS, [GOLD, 0x8fb5a2, IVORY]]), speed: 1.4, up: 0, size: 0.11, life: 1.7, gravity: -3.2, drag: 1 }); }
}
// one of everything, before play starts
export function stockWedding() { const c = couple2(), g = group(aisles(), arch(false), arch(true), bunting(), bouquetMesh(), toaster(), sign(), c.pat.root, c.vicar.root, stopper(), cloudOf()); for (let i = 0; i < 7; i++) g.add(pew(), thrower(), vase(), table(), tent(), bottle(), cloudOf()); for (let i = 0; i < 4; i++) g.add(tin(i)); return g; }
