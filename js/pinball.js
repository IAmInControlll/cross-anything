import * as THREE from 'three';
import { G, HALF_W, rand, pick, clamp, toast } from './game.js';
import { burst, dust, sfx, sfxAt, shockwave, impactStar } from './fx.js';
import { bake, cloneVariant } from './bake.js';
import { MATTE, GLOSS, LAMP, at, size, group, ball, tube, block, slab, hoop, lathe, rod } from './kit.js';
import { addHit, C } from './combat.js';

// THE PINBALL MACHINE. You are the ball. The other balls are also the ball.
// Bumpers throw you up and onwards, flippers bat you several lanes, and both hold you harmless until you land.
// What hurts is chrome: steel balls down the gullies, and the drain. world.js calls build() and tick() for each lane.
const { sin, cos, abs, min, max, PI, hypot, random } = Math;
const CREAM = 0xf2e6c8, CORAL = 0xd2573c, NAVY = 0x234a63, MUSTARD = 0xe3a838, TEAL = 0x4f9a94, OAK = 0xa8703e, STEEL = 0xb4bcc2;
export const NAME = 'THE PINBALL MACHINE';
export const LOOKS = {
  bumper: { tex: 'bumperboard' },
  flipper: { tex: 'flipboard' },
  chrome: { tex: 'gully', kind: 'chrome', lethal: true, speed: [6.5, 9.5], gap: [10, 19] },
  drain: { tex: 'pit', kind: 'plate', water: true, speed: [0, 0], gap: [2.6, 4.2] },
};
export const DOTS = { chrome: '#ffffff', plate: '#dba53f' };
export const COLORS = { bumper: '#c9583e', flipper: '#dba53f', chrome: '#8d959b', drain: '#15171d' };
const SHINE = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.75, roughness: 0.24 });
const moving = (name, g) => { bake(g); g.userData.live = true; g.userData.bit = name; return g; };
const bits = mesh => { const b = {}; mesh.traverse(o => { if (o.userData.bit) (b[o.userData.bit] ??= []).push(o); }); return b; };
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ======================= what rolls, and what you stand on =======================
function steelBall() { // a band and a scuff so you can see it turning
  const g = group(ball(0.95, 0xc6ced4, SHINE, 30, 20)); g.add(at(hoop(0.945, 0.028, 0x7f8a92, SHINE, 6, 40), 0, 0, 0, 0.5, 0.3)); for (let i = 0; i < 5; i++) { const a = i * 2.3, y = sin(i * 1.7) * 0.6, r = Math.sqrt(1 - y * y) * 0.92; g.add(at(size(ball(0.1, 0x8d979e, SHINE, 8, 6), 1, 1, 0.5), cos(a) * r, y * 0.92, sin(a) * r, 0, PI / 2 - a)); }
  const roll = moving('roll', g); roll.position.y = 0.95; return { mesh: group(roll), w: 1.75, h: 1.85, d: 1.6, mass: 3, hp: 2, score: 350, type: 'chrome', soft: true };
}
let lids = 0;
function plate() { // a trapdoor over the drain, bolted down at the corners
  const k = lids++ % 3, w = [4.6, 5.4, 4.0][k], g = group(at(slab(w, 0.3, 1.86, OAK, MATTE, 0.06), 0, 0.29, 0), at(slab(w - 0.3, 0.05, 1.56, [MUSTARD, TEAL, CREAM][k], MATTE, 0.02), 0, 0.445, 0)); for (const x of [-1, 1]) { g.add(at(slab(0.18, 1.6, 0.4, STEEL, MATTE, 0.04), x * (w / 2 - 0.5), -0.45, 0)); for (const z of [-1, 1]) g.add(at(size(ball(0.1, STEEL, MATTE, 9, 7), 1, 0.5, 1), x * (w / 2 - 0.3), 0.47, z * 0.66)); }
  for (let i = -1; i <= 1; i++) { const a = group(rod([-0.26, 0, 0.2], [0, 0, -0.2], 0.05, NAVY), rod([0.26, 0, 0.2], [0, 0, -0.2], 0.05, NAVY)); g.add(at(a, i * w * 0.24, 0.475, 0)); }
  return { mesh: g, w, h: 0.45, d: 2, mass: 9, hp: 9, score: 0, type: 'plate', soft: true };
}
export const MOVERS = {
  chrome: (dir, shared) => { const m = shared('chrome', 3, steelBall); m.bits = bits(m.mesh); m.anim = (q, dt, d, lane) => { q.bits.roll[0].rotation.z -= d * q.v * dt / 0.95; if (random() < dt * 2.2 && abs(q.x - G.player.pos.x) < 9 && abs(lane.z - G.player.pos.z) < 9) sfxAt({ x: q.x, z: lane.z }).ballroll(); }; return m; },
  plate: (dir, shared) => shared('plate', 3, plate),
};

// ======================= the furniture =======================
let caps = 0;
const bumper = () => cloneVariant('pin bumper', 4, () => { // a mushroom with a spring under the cap
  const [c, t] = [[CORAL, CREAM], [TEAL, CREAM], [MUSTARD, NAVY], [CREAM, CORAL]][caps++ % 4], g = group(lathe([[0, 0], [1.05, 0], [1.08, 0.1], [0.92, 0.16], [0.6, 0.2], [0.56, 0.72]], CREAM, MATTE, 28), at(hoop(0.8, 0.13, NAVY, MATTE, 10, 32), 0, 0.46, 0, PI / 2));
  const cap = group(lathe([[0.5, 0.74], [0.98, 0.76], [1.1, 0.86], [1.08, 0.98], [0.86, 1.16], [0.4, 1.3], [0, 1.34]], c, MATTE, 32), at(hoop(0.72, 0.055, t, MATTE, 8, 32), 0, 1.22, 0, PI / 2), at(tube(0.36, 0.38, 0.1, t, MATTE, 24), 0, 1.32, 0)); for (let i = 0; i < 5; i++) cap.add(at(size(ball(0.12, c, MATTE, 8, 6), 1, 0.4, 1), sin(i * 1.257) * 0.2, 1.37, cos(i * 1.257) * 0.2)); for (let i = 0; i < 8; i++) cap.add(at(size(ball(0.09, t, MATTE, 8, 6), 1, 0.5, 1), sin(i * PI / 4) * 0.93, 1.1, cos(i * PI / 4) * 0.93));
  g.add(moving('cap', cap)); return g;
});
const LEN = 3.0;
const flipper = () => cloneVariant('pin flipper', 2, () => { // pivots at the origin, blade along +x
  const g = group(at(tube(0.5, 0.5, 0.1, STEEL, MATTE, 22), 0, 0.05, 0)), s = new THREE.Shape(); s.absarc(0, 0, 0.46, PI / 2, PI * 1.5); s.lineTo(LEN, -0.24); s.absarc(LEN, 0, 0.24, -PI / 2, PI / 2); s.lineTo(0, 0.46);
  const ex = (k, h, c) => { const geo = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3, curveSegments: 16 }).rotateX(-PI / 2), n = geo.attributes.position.count, a = new Float32Array(n * 3), q = new THREE.Color(c); for (let i = 0; i < n; i++) q.toArray(a, i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return size(new THREE.Mesh(geo, MATTE), k, 1, k); };
  g.add(moving('blade', group(at(ex(1, 0.22, CORAL), 0, 0.14, 0), at(ex(0.9, 0.22, CREAM), 0.1, 0.24, 0), at(tube(0.24, 0.24, 0.16, STEEL, MATTE, 18), 0, 0.56, 0), at(size(ball(0.12, STEEL, MATTE, 8, 6), 1, 0.4, 1), 0, 0.65, 0)))); return g;
});
const targets = () => cloneVariant('pin targets', 3, () => { const g = group(at(slab(3.9, 0.16, 0.5, OAK, MATTE, 0.05), 0, 0.08, 0)), c = pick([CORAL, TEAL, MUSTARD]); for (let i = 0; i < 4; i++) g.add(at(moving('t' + i, group(at(slab(0.76, 1.0, 0.12, c, MATTE, 0.05), 0, 0.5, 0), at(tube(0.24, 0.24, 0.05, CREAM, MATTE, 20), 0, 0.56, 0.07, PI / 2), at(tube(0.12, 0.12, 0.06, NAVY, MATTE, 16), 0, 0.56, 0.08, PI / 2))), (i - 1.5) * 0.92, 0.14, 0)); return g; });
const post = () => cloneVariant('pin post', 3, () => group(lathe([[0, 0], [0.36, 0], [0.34, 0.12], [0.17, 0.2], [0.17, 0.62], [0.3, 0.72], [0.28, 0.84], [0, 0.92]], pick([CREAM, MUSTARD, TEAL]), MATTE, 18), at(hoop(0.23, 0.1, CORAL, MATTE, 8, 20), 0, 0.42, 0, PI / 2)));
const sling = () => cloneVariant('pin sling', 1, () => { // a rubber band round three posts. It has been wound very tight
  const g = group(), P = [[-1.5, 0.45], [1.5, 0.45], [0, -0.55]]; for (const [x, z] of P) g.add(at(tube(0.17, 0.2, 0.85, CREAM, MATTE, 16), x, 0.42, z), at(ball(0.2, MUSTARD, MATTE, 10, 8), x, 0.88, z)); const s = new THREE.Shape(); P.forEach(([x, z], i) => i ? s.lineTo(x, -z) : s.moveTo(x, -z)); const geo = new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.03, bevelSegments: 2 }).rotateX(-PI / 2), n = geo.attributes.position.count, a = new Float32Array(n * 3), q = new THREE.Color(TEAL); for (let i = 0; i < n; i++) q.toArray(a, i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.add(at(new THREE.Mesh(geo, MATTE), 0, 0.12, 0));
  const band = group(); P.forEach((p0, i) => { const p1 = P[(i + 1) % 3], dx = p1[0] - p0[0], dz = p1[1] - p0[1], l = hypot(dx, dz), ox = -dz / l * -0.2, oz = dx / l * -0.2; band.add(rod([p0[0] + ox, 0.55, p0[1] + oz], [p1[0] + ox, 0.55, p1[1] + oz], 0.1, CORAL, MATTE, 10), at(ball(0.21, CORAL, MATTE, 10, 8), p0[0], 0.55, p0[1])); }); g.add(moving('band', band)); return g;
});
const button = lit => cloneVariant('pin button ' + lit, 1, () => group(at(tube(0.52, 0.56, 0.05, CREAM, MATTE, 26), 0, 0.02, 0), at(tube(0.42, 0.42, 0.07, lit ? 0xffd98a : 0x9a7a44, lit ? LAMP : MATTE, 24), 0, 0.03, 0)));
const wall = () => cloneVariant('pin wall', 1, () => { const g = group(); for (const s of [-1, 1]) g.add(at(block(2.4, 2.3, 2, OAK), s * (HALF_W + 4.4), 1.15, 0), at(block(2.7, 0.16, 2, CREAM), s * (HALF_W + 4.4), 2.36, 0), at(block(0.2, 0.7, 2, CORAL), s * (HALF_W + 3.15), 0.6, 0)); return g; });
const rails = () => cloneVariant('pin rails', 1, () => { const g = group(); for (const z of [-0.93, 0.93]) { g.add(at(block(320, 0.1, 0.1, STEEL), 0, 0.09, z)); for (let x = -56; x <= 56; x += 4) g.add(at(ball(0.11, MUSTARD, MATTE, 7, 5), x, 0.12, z)); } return g; });
const lips = () => cloneVariant('pin lips', 1, () => { const g = group(); for (const z of [-0.98, 0.98]) g.add(at(block(320, 0.2, 0.12, CREAM), 0, -0.07, z)); return g; });

// the score, on reels, set into the floor every so often. They all show the same number
let score = 0, shown = 0, board = null, painted = '', streak = 0;
function reels() {
  if (board) return board; const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const x = c.getContext('2d'), map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  board = { x, map, mat: new THREE.MeshStandardMaterial({ map, roughness: 0.85 }) }; paint('000000', ''); return board;
}
function paint(digits, note) {
  if (painted === digits + note) return; painted = digits + note; const { x, map } = board; x.fillStyle = '#7a4c2a'; x.fillRect(0, 0, 1024, 256); x.fillStyle = '#efe2c4'; x.fillRect(14, 14, 996, 228); x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let i = 0; i < 6; i++) { const px = 40 + i * 116; x.fillStyle = '#26282e'; x.beginPath(); x.roundRect(px, 40, 104, 176, 10); x.fill(); x.fillStyle = '#fbf4e2'; x.fillRect(px + 7, 48, 90, 160); x.fillStyle = 'rgba(0,0,0,0.13)'; x.fillRect(px + 7, 48, 90, 30); x.fillRect(px + 7, 178, 90, 30); x.fillStyle = '#26282e'; x.font = '132px "Lilita One", sans-serif'; x.fillText(digits[i], px + 52, 134); }
  x.fillStyle = '#d2573c'; x.font = '58px "Lilita One", sans-serif'; x.fillText('BALL', 875, 78); x.fillStyle = '#234a63'; x.font = '92px "Lilita One", sans-serif'; x.fillText(note || '1', 875, 168, 260); map.needsUpdate = true;
}
const FLOOR_SIGN = new THREE.PlaneGeometry(7.2, 1.8).rotateX(-PI / 2);
let note = '1', noteT = 0;
function rack(points, pos, word, opts) { score += points; addHit(points, pos, word, opts); if (++streak % 12 === 0) { note = 'JACKPOT'; noteT = 4; C.points += 1000; score += 1000; toast('JACKPOT +1000', 1.6); sfx.jingle(); burst(pos.clone().setY(2), { count: 34, color: [0xffe27a, 0xf2e6c8, CORAL], speed: 6, up: 6, size: 0.12, life: 1.1 }); } }

// ======================= being the ball =======================
// Up and away, harmless until just after you land. Three knocks in a row and the next one always sends you on.
let knocks = [];
function fling(p, vx, vz, vy, carry) {
  const t = G.time; knocks = knocks.filter(k => t - k < 2.6); knocks.push(t); if (knocks.length > 3) { knocks = []; vx *= 0.3; vz = -13; vy = 12; carry = 0.55; }
  p.vel.set(clamp(vx, p.pos.x < -HALF_W + 6 ? 0 : -14, p.pos.x > HALF_W - 6 ? 0 : 14), 0, vz); p.vy = vy; p.onGround = false; p.air = 1; p.carry = carry; p.dashT = 0; p.squashV = 6; p.trick = null; p.wobT = 0; p.grace = max(p.grace, vy / 15 + 0.6); p.flung = t;
  G.camShake = max(G.camShake, 0.22);
}
const free = p => !p.dead && !p.rewinding && !p.riding && !p.dive && !p.flying && !p.has('ghost') && !G.mission && !(p.flung > G.time - 0.3);

export const PINBALL = {
  build(lane, { first, look }) {
    const g = lane.group, i = lane.i; g.add(wall()); lane.pins = [];
    const add = (kind, obj, x, more) => { obj.position.x = x; g.add(obj); const q = { kind, obj, x, bits: bits(obj), t: 0, ...more }; lane.pins.push(q); return q; };
    if (lane.type === 'chrome') return g.add(rails()); if (lane.type === 'drain') return g.add(lips());
    if (lane.type === 'bumper') { for (let x = -HALF_W - 6 + rand(0, 6); x < HALF_W + 6; x += rand(5.2, 8)) add('bumper', bumper(), x); return; }
    if (lane.type === 'flipper') { for (let x = -HALF_W - 6 + rand(0, 9); x < HALF_W + 6; x += rand(9.6, 13)) for (const s of [-1, 1]) { const f = add('flipper', flipper(), x + s * 3.7, { s, a: 0 }); f.obj.rotation.y = s > 0 ? PI : 0; } return; }
    if (first || i < 4) return;
    const px = clamp(G.player?.pos.x ?? 0, -HALF_W + 8, HALF_W - 8), r = random();
    if (i % 6 === 1) { for (let x = px % 19 - 38; x < HALF_W; x += 19) { const m = new THREE.Mesh(FLOOR_SIGN, reels().mat); m.receiveShadow = true; g.add(at(m, x, 0.03, 0)); } return; }
    if (r < 0.36) for (let x = -HALF_W + rand(1, 7); x < HALF_W - 2; x += rand(8, 14)) add('targets', targets(), x, { left: 4, down: [0, 0, 0, 0] });
    else if (r < 0.62) for (let x = -HALF_W + rand(1, 6); x < HALF_W - 2; x += rand(9, 14)) { const q = add('sling', sling(), x); q.obj.position.z = 0.05; }
    if (r > 0.5) for (let x = -HALF_W + rand(1, 4); x < HALF_W - 1; x += rand(3.4, 7)) { if (lane.pins.some(q => abs(q.x - x) < 2.6)) continue; if (random() < 0.62) { const on = button(true), off = button(false); on.visible = false; g.add(at(on, x, 0, 0)); add('button', off, x, { on }); } else { const o = post(); o.position.x = x; g.add(o); lane.obstacles.push({ x, r: 0.24, obj: o }); } }
  },
  tick(lane, dt) {
    const p = G.player; if (!p || !lane.pins?.length) return; const gz = p.pos.z - lane.z; if (abs(gz) > 40) return;
    const close = abs(gz) < 2.2, low = p.pos.y < 1.5;
    for (const q of lane.pins) {
      q.t = max(0, q.t - dt); const dx = p.pos.x - q.x;
      if (q.kind === 'bumper') {
        const c = q.bits.cap[0], k = q.t > 0 ? sin(q.t * 38) * q.t * 1.3 : 0; c.position.y = -k * 0.22 - (q.t > 0.32 ? 0.12 : 0); c.scale.set(1 + k * 0.16, 1, 1 + k * 0.16);
        if (!close || !low || !free(p) || hypot(dx, gz) > 1.42) continue;
        q.t = 0.45; const d = hypot(dx, gz) || 1, back = p.vel.z > 1; fling(p, dx / d * 7 + rand(-1.5, 1.5), back ? 7 : -rand(8.5, 11), 9.6, 0.34);
        sfx.bumper(knocks.length); impactStar(v3(q.x, 1.4, lane.z), 1.5, 0xfff0c0); rack(100, v3(q.x, 1.6, lane.z), pick(['DING', 'BOING', 'DING DING', 'BUMP']));
      } else if (q.kind === 'flipper') {
        const b = q.bits.blade[0]; if (q.t <= 0 && random() < dt * 0.05 && abs(gz) < 24) q.t = 0.3; const want = q.t > 0.12 ? 0.62 : -0.34; q.a += (want - q.a) * (1 - Math.exp(-(q.t > 0.12 ? 42 : 12) * dt)); b.rotation.y = q.a; // at rest it points back towards you, then swings away up the table
        const along = -dx * q.s; if (!close || !low || abs(gz) > 0.95 || along < -0.3 || along > LEN + 0.4 || !free(p)) continue;
        q.t = 0.32; const u = clamp(along / LEN, 0, 1); fling(p, -q.s * (2.4 + u * 4.5) + rand(-1, 1), -(12 + u * 4.5), 11.5, 0.5); sfx.flipper(); sfx.whoosh(); shockwave(v3(p.pos.x, 0.1, p.pos.z), 2.2, 0xf2e6c8); rack(200, v3(p.pos.x, 1.4, lane.z), pick(['FLIPPED', 'BATTED', 'GOOD SHOT', 'OFF YOU GO'])); p.spinPin = 0.7;
      } else if (q.kind === 'targets') {
        for (let i = 0; i < 4; i++) { const t = q.bits['t' + i][0]; q.down[i] += ((q.down[i] ? 1 : 0) - q.down[i]) * min(1, dt * 14); t.position.y = 0.14 - q.down[i] * 1.02; t.visible = q.down[i] < 0.97;
          if (!q.down[i] && close && p.pos.y < 1.1 && !p.dead && abs(gz) < 0.6 && abs(p.pos.x - q.x - (i - 1.5) * 0.92) < 0.62) { q.down[i] = 0.02; q.left--; sfx.target(); rack(q.left ? 50 : 500, v3(q.x + (i - 1.5) * 0.92, 1, lane.z), q.left ? 'TARGET' : 'FULL BANK', { big: !q.left }); } }
      } else if (q.kind === 'sling') {
        q.bits.band[0].scale.setScalar(1 + (q.t > 0 ? sin(q.t * 44) * q.t * 0.5 : 0)); if (!close || p.pos.y > 1 || !free(p) || abs(dx) > 1.95 || abs(gz) > 0.95) continue;
        q.t = 0.4; fling(p, (Math.sign(dx) || 1) * 9, p.vel.z > 1 ? 4 : -7.5, 7.5, 0.28); sfx.bumper(1); sfx.squeak(); rack(75, v3(p.pos.x, 1.2, lane.z), 'TWANG');
      } else if (q.kind === 'button' && !q.lit && close && low && hypot(dx, gz) < 0.95) { q.lit = true; q.obj.visible = false; q.on.visible = true; sfx.ding(); rack(25, v3(q.x, 0.7, lane.z), 'LIT'); }
    }
  },
};
// the reels wind on towards the real score
let clock = 0;
export function updatePinball(dt) {
  if (G.player !== owner) { owner = G.player; score = shown = streak = 0; knocks = []; note = '1'; }
  if (!board) return; if (noteT > 0 && (noteT -= dt) <= 0) note = '1';
  if (shown !== score) { clock -= dt; if (clock <= 0) { clock = 0.055; const step = max(5, Math.ceil((score - shown) / 6 / 5) * 5); shown = min(score, shown + step); if (shown === score) sfx.reel(); } }
  paint(String(shown % 1e6).padStart(6, '0'), note);
}
let owner = null;
export function stockPinball() { const g = group(wall(), rails(), lips(), sling(), button(true), button(false), new THREE.Mesh(FLOOR_SIGN, reels().mat)); for (let i = 0; i < 4; i++) g.add(bumper(), flipper(), targets(), post()); return g; }
