import * as THREE from 'three';
import { G, HALF_W, rand, pick, clamp, laneOf, toast } from './game.js';
import { burst, dust, popup, sfx, sfxAt, addSfx } from './fx.js';
import { cloneVariant } from './bake.js';
import { MATTE, GLOSS, at, size, group, ball, tube, block, slab, hoop, rod, lathe } from './kit.js';
import { addHit } from './combat.js';
import { R } from './record.js';
import { nightSounds } from './nightsounds.js';
import { onTable } from './games/operation.js';
import { moving, bits, sitting, walking, lying, stride, AILMENTS } from './patients.js';
import { bench, notice, WARD_PROPS } from './nightprops.js';

// THE WAITING ROOM. You are number 94. They are serving number 12.
// Safe ground is chairs, people on chairs, and a fish; the lanes between are everybody who is being seen before you.
// Halfway through is the theatre, where they need another pair of hands (games/operation.js).
// world.js calls build() and tick() for each lane; resetWard() is called for a new run.
addSfx(nightSounds);
const { sin, cos, abs, min, max, PI, hypot, random } = Math, HALF = PI / 2, v3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const WARD_NAME = 'THE WAITING ROOM', THEATRE = 14;
const STEEL = 0xaeb7b8, DARK = 0x2a3230, SHEET = 0xf4f5ee, MINT = 0x9fc7b4, CHAIRS = [0xd98a3c, 0x4f8f86, 0x7d8fa8, 0xc05f4c];
export const LOOKS = {
  bedlane: { tex: 'wardlane', kind: 'bed', lethal: true, speed: [4.4, 6.6], gap: [11, 19] },
  wheelies: { tex: 'wardlane', tint: 0xd6ebe2, kind: 'wheelie', lethal: true, speed: [6, 8.8], gap: [9, 16] },
  mopped: { tex: 'wardwet', kind: 'bed', lethal: true, speed: [3.4, 4.8], gap: [15, 24] }, // the floor is the problem
  tealane: { tex: 'wardlane', tint: 0xf3ecc8, kind: 'tea', lethal: true, speed: [2.3, 3.3], gap: [7, 12] },
};

// ======================= what comes down the corridor =======================
const castors = (g, xs, zs, r = 0.085) => { for (const x of xs) for (const z of zs) g.add(at(tube(r, r, 0.05, DARK, GLOSS, 12), x, r, z, HALF), rod([x, r, z], [x, r * 2.6, z], 0.025, STEEL)); };
const turned = (g, ry) => { g.rotation.y = ry; return g; };
let made = 0;
function bed(dir) {
  const k = made++, blanket = [0x8fbcae, 0x7f9fc0, 0xd9a86c, 0xc98a8a][k % 4], g = group(), pushed = k % 3 !== 2, drip = k % 2 === 0;
  g.add(at(slab(2.35, 0.12, 1.02, STEEL, GLOSS, 0.03), 0, 0.5, 0), at(slab(2.25, 0.2, 0.98, SHEET, MATTE, 0.07), 0, 0.66, 0), at(size(ball(0.3, 0xffffff, MATTE, 14, 9), 0.95, 0.42, 1.25), -0.9, 0.8, 0));
  for (const [x, h] of [[-1.2, 0.95], [1.2, 0.72]]) { g.add(at(slab(0.06, h * 0.55, 1.0, [0xd9b27a, MINT][k % 2], MATTE, 0.04), x, 0.4 + h * 0.5, 0)); for (const z of [-0.48, 0.48]) g.add(rod([x, 0.16, z], [x, h + 0.16, z], 0.03, STEEL, GLOSS)); }
  castors(g, [-1.1, 1.1], [-0.42, 0.42], 0.1); for (const z of [-0.52, 0.52]) g.add(rod([-0.5, 0.98, z], [0.5, 0.98, z], 0.022, STEEL, GLOSS), rod([-0.5, 0.98, z], [-0.5, 0.55, z], 0.018, STEEL, GLOSS), rod([0.5, 0.98, z], [0.5, 0.55, z], 0.018, STEEL, GLOSS));
  g.add(at(moving('patient', lying(k, blanket)), 0, 0.72, 0));
  if (drip) g.add(rod([-1.1, 0.5, -0.46], [-1.1, 2.05, -0.46], 0.02, STEEL, GLOSS), at(size(ball(0.12, 0xcfe6ea, GLOSS, 12, 9), 0.85, 1.35, 0.5), -1.0, 1.84, -0.4), rod([-1.0, 1.66, -0.4], [-0.3, 1.05, -0.3], 0.011, 0xcfe6ea));
  if (pushed) { const p = turned(walking(k, { reach: true }), HALF); g.add(at(p, -1.72, 0, 0)); }
  if (dir < 0) g.rotation.y = PI;
  return { mesh: group(g), w: pushed ? 3.3 : 2.6, h: 1.3, d: 1.1, mass: 2.4, hp: 2, score: 260, type: 'bed', soft: true };
}
const DORIS = [0xd8a0a8, 0x9fb0d0, 0xe8c96a, 0xa8c49a];
function wheelie(dir) { // she has somewhere to be
  const k = made++, c = [0x3f7a94, 0x9a4a52, 0x4f7a4a][k % 3], g = group(at(slab(0.6, 0.08, 0.56, DARK, MATTE, 0.03), 0, 0.5, 0), at(slab(0.08, 0.62, 0.56, DARK, MATTE, 0.03), -0.3, 0.84, 0, 0, 0, 0.12));
  for (const z of [-0.3, 0.3]) g.add(rod([-0.34, 1.12, z], [-0.5, 1.14, z], 0.03, DARK), rod([-0.3, 0.5, z], [-0.34, 1.12, z], 0.024, c, GLOSS), rod([-0.28, 0.52, z], [0.34, 0.52, z], 0.024, c, GLOSS), rod([0.34, 0.52, z], [0.52, 0.12, z * 0.7], 0.022, c, GLOSS), at(slab(0.22, 0.03, 0.2, STEEL, GLOSS, 0.01), 0.58, 0.12, z * 0.6), at(tube(0.09, 0.09, 0.05, DARK, GLOSS, 12), 0.36, 0.09, z, HALF));
  const wheels = group(); for (const z of [-0.37, 0.37]) { wheels.add(at(hoop(0.31, 0.03, DARK, MATTE, 7, 26), 0, 0, z), at(hoop(0.25, 0.014, STEEL, GLOSS, 5, 24), 0, 0, z + Math.sign(z) * 0.05), at(ball(0.045, STEEL, GLOSS, 8, 6), 0, 0, z)); for (let i = 0; i < 6; i++) { const a = i * PI / 6; wheels.add(rod([cos(a) * 0.3, sin(a) * 0.3, z], [-cos(a) * 0.3, -sin(a) * 0.3, z], 0.008, STEEL, GLOSS, 4)); } }
  g.add(at(moving('wheels', wheels), -0.08, 0.34, 0));
  const who = turned(sitting(k * 4 + 2, k % 3 === 1 ? 'icepack' : 'none'), HALF), curl = DORIS[k % 4]; g.add(at(moving('rider', group(at(who, 0, 0, 0))), 0, 0.52, 0));
  if (k % 2) g.add(at(size(ball(0.3, curl, MATTE, 12, 8), 1, 0.36, 0.95), 0.16, 0.62, 0)); // a blanket over the knees
  g.add(at(hoop(0.05, 0.02, 0xe0b030, GLOSS, 6, 12), 0.3, 0.72, 0.31), at(slab(0.3, 0.26, 0.2, curl, MATTE, 0.06), -0.52, 0.72, 0)); // a bell, and a handbag
  if (dir < 0) g.rotation.y = PI;
  return { mesh: group(g), w: 1.35, h: 1.45, d: 0.85, mass: 0.8, hp: 1, score: 170, type: 'wheelchair', soft: true };
}
function tea(dir) { // stops for nobody, or for sugar
  const k = made++, g = group(); for (const y of [0.32, 0.82]) g.add(at(slab(1.5, 0.06, 0.78, 0xd9b27a, MATTE, 0.02), 0, y, 0), at(hoop(0.01, 0.01, STEEL), 0, y, 0)); for (const x of [-0.7, 0.7]) for (const z of [-0.34, 0.34]) g.add(rod([x, 0.14, z], [x, 1.0, z], 0.026, STEEL, GLOSS)); castors(g, [-0.68, 0.68], [-0.32, 0.32]); g.add(rod([-0.7, 1.0, -0.34], [-0.7, 1.0, 0.34], 0.026, STEEL, GLOSS), rod([0.7, 1.0, -0.34], [0.7, 1.0, 0.34], 0.026, STEEL, GLOSS));
  g.add(lathe([[0.27, 0.85], [0.29, 0.9], [0.29, 1.36], [0.2, 1.46], [0.05, 1.5], [0.05, 1.56], [0, 1.58]], 0xc7ccd0, GLOSS, 22).translateX(0.36), at(ball(0.05, DARK, GLOSS, 8, 6), 0.36, 1.61, 0), at(tube(0.02, 0.02, 0.14, DARK, GLOSS, 8), 0.36, 0.98, 0.32, HALF), at(hoop(0.292, 0.012, 0xc05f4c, GLOSS, 4, 24), 0.36, 1.2, 0, HALF));
  for (let i = 0; i < 6; i++) { const x = -0.52 + (i % 3) * 0.24, z = i < 3 ? -0.18 : 0.16; g.add(at(tube(0.1, 0.07, 0.015, SHEET, GLOSS, 14), x, 0.86, z), at(tube(0.06, 0.042, 0.09, SHEET, GLOSS, 12), x, 0.92, z), at(tube(0.05, 0.05, 0.01, 0x9a6438, GLOSS, 12), x, 0.962, z)); }
  g.add(at(slab(0.5, 0.05, 0.34, 0xe8e0c8, GLOSS, 0.02), -0.3, 0.38, 0)); for (let i = 0; i < 8; i++) g.add(at(tube(0.07, 0.07, 0.025, [0xc98a45, 0xe0b878, 0x6a4028][i % 3], MATTE, 10), -0.46 + (i % 4) * 0.11, 0.42, i < 4 ? -0.07 : 0.07));
  g.add(at(turned(walking(k * 2 + 1, { scrubs: [0xe8c96a, 0xd8a0a8][k % 2], reach: true }), HALF), -1.18, 0, 0)); if (dir < 0) g.rotation.y = PI;
  return { mesh: group(g), w: 2.4, h: 1.55, d: 0.9, mass: 1.5, hp: 1, score: 200, type: 'tea trolley', soft: true };
}
const live = (m, anim) => { m.bits = bits(m.mesh); m.anim = anim; m.beat = rand(0, 6); return m; }, close = (m, lane, d) => G.player && abs(m.x - G.player.pos.x) < d && abs(lane.z - G.player.pos.z) < 9;
// the first time each one gets near you, you hear it
const heard = (m, lane, name) => { if (close(m, lane, 9)) { if (!m.told) { m.told = true; sfxAt({ x: m.x, z: lane.z })[name](); } } else if (!close(m, lane, 14)) m.told = false; };
export const MOVERS = {
  bed: (dir, shared) => live(shared('ward bed' + dir, 6, () => bed(dir)), (m, dt, d, lane) => { stride(m.bits, G.time * m.v * 2 + m.beat); m.mesh.position.y = abs(sin(G.time * 13 + m.beat)) * 0.02; const p = m.bits.patient[0]; p.position.y = 0.72 + max(0, sin(G.time * 2.1 + m.beat)) * 0.03; p.rotation.z = sin(G.time * 13 + m.beat) * 0.008; heard(m, lane, 'castor'); }),
  wheelie: (dir, shared) => live(shared('ward wheelie' + dir, 6, () => wheelie(dir)), (m, dt, d, lane) => { m.bits.wheels[0].rotation.z -= m.v * dt * G.worldScale / 0.34; m.bits.rider[0].rotation.z = sin(G.time * 5.5 + m.beat) * -0.1 - 0.04; m.mesh.position.y = abs(sin(G.time * 11 + m.beat)) * 0.025; heard(m, lane, 'bellring'); }),
  tea: (dir, shared) => live(shared('ward tea' + dir, 2, () => tea(dir)), (m, dt, d, lane) => { stride(m.bits, G.time * m.v * 2.4 + m.beat, 0.5); heard(m, lane, 'teacups'); if (close(m, lane, 13) && random() < dt * 5) burst(v3(m.x + d * 0.36, 1.65, lane.z), { count: 1, color: 0xffffff, speed: 0.25, up: 0.9, gravity: 0.4, size: 0.1, life: 0.9 }); }),
};

// ======================= the screens and your ticket =======================
// `now` wanders about while you run. It may never come to you.
const Q = { on: false, now: 12, word: '12', mine: 94, t: 3, n: 0, tease: 0, paid: false, slid: 0 };
let board = null, slip = null;
const SCREEN = () => board ??= (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 288; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const b = { c, t, mat: new THREE.MeshBasicMaterial({ map: t, toneMapped: false }) }; paint(b, '12'); return b; })();
function paint(b, word) {
  const k = b.c.getContext('2d'), yes = word === String(Q.mine); k.fillStyle = yes ? '#ffd84a' : '#13332a'; k.fillRect(0, 0, 512, 288); k.fillStyle = yes ? '#13332a' : '#9fe0b4'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.font = '54px "Lilita One", sans-serif'; k.fillText(yes ? 'YOUR TURN' : 'Now serving', 256, 50);
  let s = 190; do k.font = `${s -= 6}px "Lilita One", sans-serif`; while (k.measureText(word).width > 470); k.fillStyle = yes ? '#13332a' : '#f4fbe8'; k.fillText(word, 256, 178); b.t.needsUpdate = true;
}
function show(word) { if (Q.word === word) return; Q.word = word; paint(SCREEN(), word); if (slip) { slip.querySelector('u').textContent = word.toLowerCase().replace(/^./, c => c.toUpperCase()); slip.classList.toggle('called', word === String(Q.mine)); } }
function ticket() {
  if (!slip) { slip = document.createElement('div'); slip.id = 'ticket'; slip.hidden = true; slip.innerHTML = 'You are number<b></b><i>Now serving<u></u></i>'; document.body.append(slip); }
  slip.querySelector('b').textContent = Q.mine; slip.querySelector('u').textContent = Q.word; return slip;
}
function call() { // the next number, for a given value of next
  Q.n++; const r = random(); let bing = true;
  if (Q.tease) { // 91, 92, 93...
    if (Q.tease < 4) { Q.now = Q.mine - 4 + Q.tease++; Q.t = 1.25; show(String(Q.now)); }
    else if (Q.tease === 4 && (Q.sure || random() < 0.25)) { Q.now = Q.mine; Q.tease = 5; Q.t = 5; show(String(Q.now)); yourTurn(); }
    else { Q.tease = 0; Q.now = pick([12, 11, 13]); Q.t = 4; show('CLOSED'); }
  } else if (Q.word === 'CLOSED' || Q.word === 'ON LUNCH' || Q.word === '12A') { show(String(Q.now)); Q.t = rand(2.6, 4.5); }
  else if (Q.n > 5 && r < 0.3 && !Q.paid) { Q.tease = 1; Q.t = 0.2; bing = false; }
  else if (r < 0.5) { Q.now++; show(String(Q.now)); Q.t = rand(2.5, 4.5); }
  else if (r < 0.75) { Q.now = max(1, Q.now - 1); show(String(Q.now)); Q.t = rand(2.5, 4.5); }
  else if (r < 0.87) { show('ON LUNCH'); Q.t = 4.5; }
  else if (r < 0.93) { show('12A'); Q.t = 3; }
  else { Q.now = Math.round(rand(9, 60)); show(String(Q.now)); Q.t = rand(2.5, 4); }
  if (bing) sfx.bingbong();
}
function yourTurn() {
  const p = G.player; Q.paid = true; R.called = true; toast('THEY CALLED YOUR NUMBER', 2.4); sfx.jingle(); addHit(940, p.pos.clone(), 'A DOCTOR SAW YOU', { big: true }); G.coins += 9; p.updateNecklace(); p.stamina = 1; p.grace = max(p.grace ?? 0, 2);
  burst(p.pos.clone().setY(2.4), { count: 34, color: [0xffd84a, 0x9fe0b4, 0xfbf7e6], speed: 4, up: 4, size: 0.12, life: 1.4, gravity: -6 });
}
function fresh(seg = null) { Object.assign(Q, { seg, now: 12, mine: 94, t: 3, n: 0, tease: 0, paid: false, slid: 0, sure: false }); if (board) show('12'); if (slip) ticket(); }
export function resetWard() { fresh(); Q.on = false; if (slip) slip.hidden = true; spoke = 0; }
export const backOfTheQueue = () => { Q.mine++; if (slip) ticket(); };

const TUBE = [0xf2fff0, 0xe9fbe8, 0xf2fff0].map(c => new THREE.MeshBasicMaterial({ color: c })), BRIGHT = TUBE.map(m => m.color.clone());
let clock = -1, spoke = 0;
function everyFrame(dt) { // once a frame, whichever lane gets here first
  if (clock === G.time) return; clock = G.time; const p = G.player, i = laneOf(p.pos.z), here = G.world.theme(i).name === WARD_NAME;
  // one tube in three is on its way out: a slow sag, never a flash
  TUBE.forEach((m, k) => m.color.copy(BRIGHT[k]).multiplyScalar(k === 1 ? 0.72 + 0.28 * sin(G.time * 1.7) * sin(G.time * 0.63 + 1) : 1));
  if (here !== Q.on && !p.rewinding) { Q.on = here; ticket().hidden = !here; const start = here && G.world.seg(i).start; if (here && Q.seg !== start) { fresh(start); sfx.ticket(); setTimeout(() => { if (Q.on && !p.dead && p === G.player && !G.mission) toast(`YOU ARE NUMBER ${Q.mine}`, 1.9); }, 2100); } }
  if (!here) return; if (p.dead || p.rewinding) return;
  if ((Q.t -= dt) < 0 && !G.lifeOn) call(); if (random() < dt * 0.12) sfx.lightbuzz();
}

// ======================= the floor =======================
const PUDDLE = new THREE.MeshPhysicalMaterial({ color: 0x8fc0c8, roughness: 0.06, transparent: true, opacity: 0.6, depthWrite: false, clearcoat: 1 });
const puddle = () => cloneVariant('ward puddle', 3, () => { const s = new THREE.Shape(), a = rand(0, 6); for (let i = 0; i <= 40; i++) { const t = i / 40 * PI * 2, r = 0.95 + 0.17 * sin(t * 3 + a) + 0.1 * sin(t * 5 + a * 2); i ? s.lineTo(cos(t) * r * 1.3, sin(t) * r * 0.74) : s.moveTo(cos(t) * r * 1.3, sin(t) * r * 0.74); } const m = new THREE.Mesh(new THREE.ShapeGeometry(s).rotateX(-HALF), PUDDLE); m.userData.live = true; return group(m); });
// on anything wet you keep going the way you were going, turning slowly
function slide(lane, dt) {
  const p = G.player; Q.slid = max(0, Q.slid - dt); if (!p.onGround || p.flying || p.riding || p.dive || p.dead || p.rewinding || p.has('ghost')) return;
  const wet = lane.type === 'mopped' || lane.spills?.some(s => abs(s.x - p.pos.x) < 1.25 && abs(lane.z - p.pos.z) < 0.85), v = hypot(p.vel.x, p.vel.z); if (!wet || v < 1.2) return;
  if (!Q.slid) { const k = clamp(v * 1.25, 4, 11) / v; p.vel.x *= k; p.vel.z *= k; Q.way = p.vel.x < 0 ? 1 : -1; sfx.squeak(); popup(p.pos.clone().setY(p.pos.y + 1.7), pick(['THE FLOOR IS WET', 'SOMEBODY JUST MOPPED', 'THERE WAS A SIGN', 'YOU ARE SLIDING'])); burst(p.pos.clone().setY(0.1), { count: 10, color: [0xcfeef0, 0xffffff], speed: 2.2, up: 1.8, size: 0.06, life: 0.5 }); }
  Q.slid = 0.5; p.carry = max(p.carry ?? 0, 0.22); p.yaw += Q.way * dt * 15;
}

// ======================= the furniture =======================
let rows = 0;
const waiting = () => cloneVariant('ward bench', 7, () => {
  const k = rows++, g = bench(4, CHAIRS[k % 4]), c = group(); for (let i = 0; i < 4; i++) if ((k + i * 2) % 5 !== 4) c.add(at(sitting(k * 3 + i, AILMENTS[(k * 3 + i * 5) % 8]), (i - 1.5) * 0.66, 0.5, 0.02));
  g.add(moving('crowd', c)); return g;
});
const light = k => cloneVariant('ward light ' + k, 1, () => { const g = group(at(slab(2.6, 0.1, 0.5, 0xe6eae2, MATTE, 0.03), 0, 0, 0), rod([-1, 0, 0], [-1, 5, 0], 0.012, 0x6a746f), rod([1, 0, 0], [1, 5, 0], 0.012, 0x6a746f)); for (const z of [-0.12, 0.12]) g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 8), TUBE[k]), 0, -0.07, z, 0, 0, HALF)); return g; });
const screen = () => { const g = cloneVariant('ward screen', 1, () => group(at(slab(2.5, 1.5, 0.16, DARK, GLOSS, 0.05), 0, 0, 0), rod([-0.8, 0.7, -0.02], [-0.8, 5, -0.02], 0.03, STEEL), rod([0.8, 0.7, -0.02], [0.8, 5, -0.02], 0.03, STEEL), at(new THREE.Mesh(new THREE.PlaneGeometry(2.32, 1.31), SCREEN().mat), 0, 0, 0.085))); return g; };
const hanging = i => cloneVariant('ward notice ' + i, 1, () => group(at(slab(2.2, 1.12, 0.07, STEEL, GLOSS, 0.02), 0, 0, 0), at(notice(i, 2.1, 1.02), 0, 0, 0.04), rod([-0.8, 0.5, 0], [-0.8, 4, 0], 0.014, DARK), rod([0.8, 0.5, 0], [0.8, 4, 0], 0.014, DARK)));
const curtain = () => cloneVariant('ward curtain', 3, () => { const c = pick([0x8fbcae, 0x9fb0c8, 0xd9c08a]), g = group(rod([-1.6, 2.5, 0], [1.6, 2.5, 0], 0.03, STEEL, GLOSS)); for (const x of [-1.6, 1.6]) g.add(rod([x, 0, 0], [x, 2.5, 0], 0.03, STEEL, GLOSS), at(tube(0.16, 0.18, 0.06, STEEL, GLOSS), x, 0.03, 0)); for (let i = 0; i < 15; i++) g.add(at(tube(0.12, 0.14, 2.05, c, MATTE, 8), -1.5 + i * 0.145, 1.42, (i % 2 ? 1 : -1) * 0.05)); return g; });

// the operating table: somebody lying on it, somebody else very pleased to see you
const table = () => cloneVariant('ward theatre', 1, () => {
  const g = group(at(slab(2.6, 0.16, 1.0, MINT, MATTE, 0.06), 0, 0.92, 0), at(tube(0.2, 0.26, 0.8, STEEL, GLOSS, 16), 0, 0.45, 0), at(slab(1.1, 0.1, 0.8, STEEL, GLOSS, 0.04), 0, 0.06, 0), at(size(ball(0.3, 0xffffff, MATTE, 14, 9), 0.95, 0.35, 1.3), -0.9, 1.03, 0), at(onTable(), 0, 1.0, 0)); // the man in the game g.add(rod([1.7, 0, -0.5], [1.7, 2.9, -0.5], 0.05, STEEL, GLOSS), rod([1.7, 2.9, -0.5], [0.2, 2.75, 0], 0.045, STEEL, GLOSS), at(tube(0.12, 0.62, 0.3, 0xe8ece6, GLOSS, 24), 0.1, 2.6, 0), at(new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.04, 24), TUBE[0]), 0.1, 2.45, 0), at(tube(0.3, 0.34, 0.08, STEEL, GLOSS), 1.7, 0.04, -0.5));
  g.add(at(slab(0.7, 0.05, 0.5, STEEL, GLOSS, 0.02), -1.9, 0.95, 0.2), rod([-1.9, 0, 0.2], [-1.9, 0.95, 0.2], 0.035, STEEL, GLOSS), at(size(ball(0.15, 0xe8c030, GLOSS, 12, 9), 1.15, 0.8, 0.9), -1.98, 1.06, 0.22), at(ball(0.1, 0xe8c030, GLOSS, 12, 9), -1.86, 1.22, 0.22), at(size(ball(0.05, 0xe0782c, GLOSS, 8, 6), 1.5, 0.5, 1), -1.76, 1.21, 0.24)); return g;
});
const surgeon = () => cloneVariant('ward surgeon', 1, () => { const g = walking(2, { hat: true }); g.add(at(moving('wave', group(rod([0, 0, 0], [0.16, 0.32, 0.06], 0.075, 0x8fb58a, MATTE, 9), rod([0.16, 0.32, 0.06], [0.12, 0.66, 0.12], 0.052, 0xe9efe9, MATTE, 9), at(ball(0.085, 0xe9efe9, MATTE, 10, 8), 0.12, 0.74, 0.13))), 0.22, 1.34, 0)); return g; });
const line = () => cloneVariant('ward line', 1, () => { const g = group(at(block(HALF_W * 2 + 30, 0.012, 0.14, 0x2c7a58), 0, 0.012, 0.82), at(block(HALF_W * 2 + 30, 0.012, 0.14, 0x2c7a58), 0, 0.012, -0.82)); for (let x = -HALF_W; x <= HALF_W; x += 5) for (const s of [-1, 1]) g.add(at(block(0.13, 0.014, 0.5, 0x2c7a58), x + s * 0.15, 0.012, 0, 0, s * 0.75)); return g; });

export const WARD = {
  build(lane, { first, spot, look }) {
    const g = lane.group, i = lane.i, up = (obj, x, y, hw, z = 0) => { obj.userData.aside = true; g.add(at(obj, x, y, z)); lane.tall.push({ obj, x, hw }); };
    for (const s of [-1, 1]) if ((i + 900) % 2) g.add(at(curtain(), s * rand(58, 62), 0, 0)); // bays, all the way down
    if (look) { if (i % 3 === 0) for (let x = -HALF_W + rand(0, 14); x < HALF_W; x += rand(16, 24)) up(light(floorPick(3)), x, 5.6, 1.6); return; }
    const solid = (obj, x, r) => { g.add(at(obj, x, 0, 0)); lane.obstacles.push({ x, r, obj }); };
    if (spot) {
      const px = G.player?.pos.x ?? 0, t = table(), d = surgeon(), set = group(t, at(d, 0.75, 0, -0.95)); set.position.x = px; g.add(line(), set); for (let k = -3; k <= 3; k++) up(hanging(5), k * 14 + 7, 4.3, 1.4);
      lane.altar = { state: 'wait', game: 'operation', then: operated, set, x: px, arm: bits(d).wave[0], doc: d }; return;
    }
    if (first || i < 4) return;
    const local = i - G.world.seg(i).start;
    if (local % 5 === 1) for (let x = -HALF_W + 3 + rand(0, 6); x < HALF_W + 4; x += 15) up(screen(), x, 4.5, 1.6); // the one thing you can see from everywhere
    else if (local % 3 === 0) for (let x = -HALF_W + rand(0, 14); x < HALF_W; x += rand(15, 22)) random() < 0.62 ? up(light(floorPick(3)), x, 5.4, 1.6) : up(hanging(floorPick(5)), x, 4.4, 1.4);
    let x = -HALF_W - 10 + rand(0, 4); lane.seats = [];
    while (x < HALF_W + 10) {
      const t = random();
      if (t < 0.42) { const m = waiting(); x += 1.4; solid(m, x, 1.36); lane.seats.push({ x, crowd: bits(m).crowd[0], k: rand(0, 6) }); x += 1.4; }
      else if (t < 0.6) { x += 1.4; g.add(at(puddle(), x, 0.012, 0)); (lane.spills ??= []).push({ x }); lane.addProp('wetsign', x + pick([-1.8, 1.8]), true); x += 2; }
      else { const type = pick(Object.keys(WARD_PROPS)), r = WARD_HX[type] ?? 0.6; x += r; lane.addProp(type, x, true); x += r; }
      x += rand(4.2, 7.6);
    }
    lane.fish = lane.props.filter(q => q.type === 'fishtank').map(q => ({ o: q.mesh.getObjectByName('fish'), k: rand(0, 9) }));
  },
  tick(lane, dt) {
    const p = G.player; if (!p || !G.running) return; everyFrame(dt); if (abs(lane.z - p.pos.z) > 40) return;
    if (laneOf(p.pos.z) === lane.i) slide(lane, dt);
    if (lane.fish) for (const { o, k } of lane.fish) if (o) { const t = G.time * 0.45 + k; o.position.x = sin(t) * 0.5; o.position.y = 1.12 + sin(t * 1.7) * 0.13; o.rotation.y = cos(t) > 0 ? 0 : PI; } // there and back
    if (lane.seats) for (const s of lane.seats) { const d = hypot(s.x - p.pos.x, lane.z - p.pos.z); s.crowd.position.y = max(0, sin(G.time * 1.3 + s.k)) * 0.012; s.crowd.rotation.y += (clamp((p.pos.x - s.x) * 0.03, -0.1, 0.1) - s.crowd.rotation.y) * min(1, dt * 3);
      if (d < 4.6 && !s.said && !p.dead) { s.said = true; if (random() < 0.5 && G.time - spoke > 4.5) { spoke = G.time; popup(v3(s.x, 2, lane.z), pick(['THERE IS A QUEUE', 'I WAS NUMBER 11', 'IS IT CATCHING', 'I HAVE BEEN HERE SINCE MAY', 'THEY WENT FOR LUNCH', 'IT ONLY HURTS WHEN I DO THIS', 'I SHOULD HAVE STAYED IN BED', 'WHAT ARE YOU IN FOR'])); } } }
    const a = lane.altar; if (!a) return; const gap = p.pos.z - lane.z;
    if (a.state === 'wait') { const want = clamp(p.pos.x, -HALF_W + 4, HALF_W - 4); a.x += (want - a.x) * (1 - Math.exp(-(gap > 15 ? 3 : 5) * dt)); a.set.position.x = a.x; a.arm.rotation.z = sin(G.time * 6) * 0.35; if (gap < 13 && gap > 2 && !a.said && !p.dead) { a.said = true; popup(v3(a.x + 0.8, 2.5, lane.z - 0.9), pick(['CAN YOU HELP ME OPERATE', 'I NEED A STEADY HAND']), 'big'); } }
    else a.arm.rotation.z += (-2.2 - a.arm.rotation.z) * min(1, dt * 5);
  },
};
const floorPick = n => Math.floor(rand(0, n)), WARD_HX = { fishtank: 0.95, noticeboard: 0.85, noticeboard2: 0.85, plasticchair1: 0.7, plasticchair3: 0.7 };
function operated(won, lane) { // back out into the corridor
  const p = G.player; if (won) { Q.tease = 0; Q.now = Q.mine - 1; show(String(Q.now)); Q.t = 5; Q.tease = 5; popup(v3(p.pos.x, 2.6, p.pos.z - 1), 'YOU MAY SIT BACK DOWN', 'big'); }
  else { backOfTheQueue(); popup(v3(p.pos.x, 2.6, p.pos.z - 1), `YOU ARE NOW NUMBER ${Q.mine}`, 'big'); }
}
// one of everything, before play starts
export function stockWard() { const g = group(table(), surgeon(), line(), screen(), light(0), light(1), light(2)); for (let i = 0; i < 6; i++) g.add(hanging(i)); for (let i = 0; i < 7; i++) g.add(waiting()); for (let i = 0; i < 3; i++) g.add(puddle(), curtain()); return g; }
export const wardState = Q; // for testing
