import * as THREE from 'three';
import { G, rand, pick, clamp, toast } from '../game.js';
import { burst, dust, sparks, popup, sfx, addSfx } from '../fx.js';
import { cloneVariant, shape } from '../bake.js';
import { nightSounds } from '../nightsounds.js';
import { lightFor } from '../mood.js';
import { labelSheet, fit } from '../labels.js';
import { groundMat } from '../textures.js';
import { makeVehicle } from '../vehicles.js';
import { MATTE, GLOSS, PAINT, LAMP, at, size, group, ball, tube, block, slab, rod } from '../kit.js';
import { sitting } from '../patients.js';
import { friend, glowAt, pool, halo, streak, beams } from '../services.js';
import { NIGHT_PROPS } from '../nightprops.js';
import { seatDriver } from './lap.js';

// The last space at the services, and a queue of people who also want it.
// Seen from above and behind: up the screen is forwards. The left and right keys turn the wheel, up and down drive.
// Everything is measured from the middle of the back axle, which is the part of a car that goes where it points.
addSfx(nightSounds);
const { sin, cos, tan, abs, min, max, hypot, PI, round, floor } = Math, HALF = PI / 2;
const LIMIT = 55, LIVES = 3, LONG = 3.5, WIDE = 1.7, BASE = 2.2, AHEAD = 1.12, LOCK = 0.72, FWD = 3.1, REV = -2.5; // AHEAD: axle to the middle of the car
const KERB = -4.1, FAR = 4.7, BX = -3.02, GAP = 3.55, END = 8.7, TOP = -8.2; // the space is GAP either way from 0, with a parked car at each end
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), wrap = a => Math.atan2(sin(a), cos(a));
const OTHERS = [[BX, GAP + 2.1], [BX, -GAP - 2.1]], OL = 4.2, OW = 1.85; // where the two parked cars are, and how much room each takes

// ======================= does it fit =======================
const corners = (x, z, r, pad = 0) => { const cx = x - sin(r) * AHEAD, cz = z - cos(r) * AHEAD, l = LONG / 2 + pad, w = WIDE / 2 + pad; return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([f, s]) => [cx - sin(r) * f * l + cos(r) * s * w, cz - cos(r) * f * l - sin(r) * s * w]); };
function touching(x, z, r, pad = 0) { // 0 nothing, 1 or 2 a parked car, 3 the queue behind
  const c = corners(x, z, r, pad); if (c.some(p => p[1] > END)) return 3;
  for (let k = 0; k < 2; k++) { const [ox, oz] = OTHERS[k], hw = OW / 2, hl = OL / 2; // separating axes: theirs, then yours
    if (max(...c.map(p => p[0])) < ox - hw || min(...c.map(p => p[0])) > ox + hw || max(...c.map(p => p[1])) < oz - hl || min(...c.map(p => p[1])) > oz + hl) continue;
    const them = [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([a, b]) => [ox + a * hw, oz + b * hl]); let apart = false;
    for (const [ax, az] of [[-sin(r), -cos(r)], [cos(r), -sin(r)]]) { const a = c.map(p => p[0] * ax + p[1] * az), b = them.map(p => p[0] * ax + p[1] * az); if (max(...a) < min(...b) || min(...a) > max(...b)) { apart = true; break; } }
    if (!apart) return k + 1; }
  return 0;
}
const parked = (x, z, r, ease = 1) => { const cz = z - cos(r) * AHEAD, cx = x - sin(r) * AHEAD; return abs(wrap(r)) < 0.24 * ease && abs(cx - BX) < 0.5 * ease && abs(cz) + LONG / 2 < GAP + 0.02; };
const drive = (x, z, r, turn, d) => { const w = d / BASE * tan(turn), m = r + w / 2; return [x - sin(m) * d, z - cos(m) * d, r + w]; };

// ======================= the driving instructor =======================
// How much driving is left from everywhere to the space, worked out backwards from the space, once.
// The panel reads the best next move out of this, so it is right wherever you have got yourself to.
const NX = 30, NZ = 68, NR = 40, X0 = -3.9, Z0 = -8.6, DX = 0.27, DZ = 0.27, STEP = 0.54, SWAP = 3.2; // SWAP: what changing direction costs
let V = null, work = null;
const cell = (x, z, r) => { const i = round((x - X0) / DX), j = round((z - Z0) / DZ), k = ((round(r / (PI * 2) * NR) % NR) + NR) % NR; return i < 0 || i >= NX || j < 0 || j >= NZ ? -1 : (i * NZ + j) * NR + k; };
function plan(ms) { // true once finished
  if (V) return true; const stop = performance.now() + ms;
  if (!work) { const n = NX * NZ * NR; work = { cost: new Float32Array(n * 2).fill(1e9), free: new Int8Array(n).fill(-1), done: new Uint8Array(n * 2), pails: [[]], b: 0, seed: 0 }; }
  const W = work, n = NX * NZ * NR, at_ = s => [X0 + floor(s / NR / NZ) * DX, Z0 + floor(s / NR) % NZ * DZ, (s % NR) / NR * PI * 2], free = s => { if (W.free[s] < 0) { const [x, z, r] = at_(s), c = corners(x, z, r); W.free[s] = +(!touching(x, z, r, 0.2) && c.every(p => p[0] > KERB + 0.04 && p[0] < FAR - 0.1 && p[1] > TOP)); } return W.free[s]; }, put = (s, c) => { if (c < W.cost[s]) { W.cost[s] = c; (W.pails[floor(c * 4)] ??= []).push(s); } };
  while (W.seed < n) { const s = W.seed++; if (parked(...at_(s), 0.8) && free(s)) { put(s, 0); put(s + n, 0); } if (W.seed % 512 === 0 && performance.now() > stop) return false; }
  for (; W.b < W.pails.length; W.b++) { const pail = W.pails[W.b]; while (pail?.length) { const s = pail.pop(); if (W.done[s]) continue; W.done[s] = 1; const back = s >= n, q = at_(s % n), c = W.cost[s]; // s: at q, about to go backwards or not
    for (const t of [-LOCK, 0, LOCK]) for (const was of [0, 1]) { const p = drive(...q, t, was ? STEP : -STEP), a = cell(...p); if (a < 0 || !free(a)) continue; put(a + was * n, c + STEP * (was ? 1.08 : 1) + (t ? 0.05 : 0) + (was !== +back ? SWAP : 0)); }
    if ((W.k = (W.k ?? 0) + 1) % 128 === 0 && performance.now() > stop) return false; } }
  V = W.cost; work = null; return true;
}
const left = (p, back) => { const c = cell(...p); return c < 0 ? 1e9 : V[c + (back ? NX * NZ * NR : 0)]; };
function best(x, z, r, back, turn, keep = 0, only = false) { // only: stay in this direction if there is any way to
  // look two short moves ahead; keep: how much better a change of plan has to be
  let b = null; for (const g of [0, 1]) for (const t of [-LOCK, 0, LOCK]) { const p = drive(x, z, r, t, g ? -0.4 : 0.4); if (touching(...p, 0.12) || corners(...p).some(q => q[0] < KERB || q[0] > FAR)) continue; let c = 1e9; for (const u of [-LOCK, 0, LOCK]) { const q = drive(...p, u, g ? -0.4 : 0.4); if (!touching(...q, 0.12)) c = min(c, left(q, g) + 0.8); } c = min(c, left(p, g) + 0.4) + (g !== +back ? SWAP : 0) - (g === +back && t === turn ? keep : 0); if (only && g !== +back) c += 50; if (!b || c < b.c) b = { c, back: !!g, turn: t, p }; }
  return b;
}

// ======================= things =======================
const RED = 0xc8483a, DARK = 0x23262b, CREAM = 0xf2e8d2;
// a little open-top car, nose towards -z, on the ground at y = 0, middle of the car at 0
const runabout = () => cloneVariant('park car', 1, () => {
  const g = group(at(slab(WIDE, 0.42, LONG - 0.1, RED, PAINT, 0.16), 0, 0.5, 0), at(slab(WIDE - 0.14, 0.3, 1.1, RED, PAINT, 0.12), 0, 0.72, -1.12), at(slab(WIDE - 0.16, 0.26, 0.7, RED, PAINT, 0.11), 0, 0.71, 1.32), at(slab(WIDE - 0.4, 0.06, 1.5, DARK, MATTE, 0.02), 0, 0.715, 0.22), at(slab(1.2, 0.5, 0.18, CREAM, MATTE, 0.08), 0, 0.92, 0.86, 0.15), at(slab(0.16, 0.012, 1.0, CREAM, GLOSS, 0.005), 0, 0.878, -1.12));
  for (const s of [-1, 1]) { g.add(at(slab(0.13, 0.22, 1.55, RED, PAINT, 0.05), s * (WIDE / 2 - 0.09), 0.78, 0.2), at(tube(0.14, 0.14, 0.08, 0xd8dcd8, GLOSS, 16), s * 0.58, 0.66, -LONG / 2 + 0.02, HALF), at(tube(0.11, 0.11, 0.04, 0xfff2cf, LAMP, 16), s * 0.58, 0.66, -LONG / 2 - 0.02, HALF), at(slab(0.24, 0.13, 0.05, 0xff3a24, LAMP, 0.02), s * 0.58, 0.62, LONG / 2 - 0.02), rod([s * 0.7, 0.82, -0.56], [s * 0.6, 1.24, -0.42], 0.03, 0xd8dcd8, GLOSS), at(size(ball(0.08, RED, PAINT, 10, 8), 1, 0.8, 0.7), s * 0.95, 0.95, -0.42)); g.add(at(tube(0.31, 0.31, 0.24, DARK, MATTE, 18), s * 0.76, 0.31, AHEAD, 0, 0, HALF), at(tube(0.17, 0.17, 0.26, 0xd8dcd8, GLOSS, 14), s * 0.76, 0.31, AHEAD, 0, 0, HALF)); }
  g.add(rod([-0.6, 1.24, -0.42], [0.6, 1.24, -0.42], 0.03, 0xd8dcd8, GLOSS), at(slab(WIDE - 0.1, 0.12, 0.12, 0xd8dcd8, GLOSS, 0.04), 0, 0.36, -LONG / 2 + 0.02), at(slab(WIDE - 0.1, 0.12, 0.12, 0xd8dcd8, GLOSS, 0.04), 0, 0.36, LONG / 2 - 0.02), at(slab(0.5, 0.15, 0.03, CREAM, GLOSS, 0.01), 0, 0.5, LONG / 2 - 0.03)); return g;
});
const tyre = () => cloneVariant('park tyre', 1, () => group(at(tube(0.31, 0.31, 0.24, DARK, MATTE, 18), 0, 0, 0, 0, 0, HALF), at(tube(0.17, 0.17, 0.26, 0xd8dcd8, GLOSS, 14), 0, 0, 0, 0, 0, HALF)));
const street = () => cloneVariant('park street', 1, () => {
  const g = group(at(slab(7.4, 0.3, 60, 0x767e88, MATTE, 0.06), KERB - 3.7, 0, -4), at(slab(0.3, 0.32, 60, 0xa4abb2, MATTE, 0.05), KERB - 0.15, 0.01, -4), at(slab(8, 0.3, 60, 0x343d38, MATTE, 0.06), FAR + 4.2, 0, -4), at(slab(0.3, 0.32, 60, 0xa4abb2, MATTE, 0.05), FAR + 0.15, 0.01, -4));
  for (let z = -29; z < 26; z += 1.2) g.add(at(slab(7.2, 0.012, 0.03, 0x5f6770), KERB - 3.8, 0.156, z)); for (let i = 0; i < 46; i++) g.add(at(size(ball(0.62, [0x2f4a36, 0x3a5a3e, 0x27402f][i % 3], MATTE, 10, 7), 1, 0.95, 1), FAR + 1.5 + (i % 2) * 0.55, 0.62 + (i % 3) * 0.08, -31 + i * 1.22));
  // bays along the kerb, painted
  for (const z of [-GAP - 4.6, -GAP, GAP, GAP + 4.6]) g.add(at(block(2.0, 0.012, 0.13, 0xd8dce0), BX, 0.012, z)); return g;
});
const post = () => cloneVariant('park lamp', 1, () => group(at(tube(0.17, 0.2, 0.5, 0x4a5058, GLOSS, 12), 0, 0.4, 0), at(tube(0.06, 0.09, 5, 0x4a5058, GLOSS, 10), 0, 2.7, 0), rod([0, 5.15, 0], [1.1, 5.4, 0], 0.045, 0x4a5058, GLOSS), at(slab(0.7, 0.13, 0.26, 0x4a5058, GLOSS, 0.05), 1.3, 5.42, 0), at(slab(0.5, 0.05, 0.2, 0xffc48a, LAMP, 0.01), 1.32, 5.34, 0)));
const lampglow = () => cloneVariant('park lampglow', 1, () => { const g = group(at(pool(11, 9, 0xff9440, 0.5), 2.2, 0.17, 0), at(pool(13, 11, 0xff9440, 0.42), 3.6, 0.03, 0.4), at(halo(1.5, 0xff9440, 0.6), 1.32, 5.3, 0.1)); g.userData.live = true; return group(g); });
// lights for a car whose nose points up the screen
const shine = (key, make) => cloneVariant('park ' + key, 1, () => { const g = make(); g.userData.live = true; return group(g); });
const heads = () => shine('heads', () => { const g = group(); for (const s of [-0.58, 0.58]) g.add(at(halo(0.75, 0xfff0cf, 1.2), s, 0.66, -0.1)); return g; });
const rears = () => shine('rears', () => { const g = group(); for (const s of [-0.58, 0.58]) g.add(at(halo(0.45, 0xff2a18, 1.2), s, 0.64, 0.05), at(streak(0.7, 2.4, 0xff2a18, 0.5), s, 0.05, 0.1)); return g; });
const cabinetglow = () => shine('cabinet', () => group(at(pool(4.4, 4, 0x9fe4ff, 0.6), 0.9, 0.02, 0.6), at(halo(1.2, 0x9fe4ff, 0.35), 0.4, 1.2, 0.4)));
const CARDS = ['10', '9', '8', '2', '1', '0'], card = labelSheet(CARDS, 3, 192, 192, (k, t, w, h) => { k.fillStyle = '#fbf5e2'; k.fillRect(0, 0, w, h); k.strokeStyle = '#26302b'; k.lineWidth = 10; k.strokeRect(8, 8, w - 16, h - 16); k.fillStyle = '#26302b'; fit(k, t, w / 2, h / 2 + 6, w - 40, 130); });
// people with nothing better to do, sitting on the wall
const judge = i => cloneVariant('park judge ' + i, 1, () => group(sitting(i * 2 + 1, 'none'), at(slab(1.3, 0.46, 0.5, 0x8d5a48, MATTE, 0.03), 0, -0.3, -0.08)));
const SHOUTS = ['ANY DAY NOW', 'IT WOULD FIT A BUS', 'MY TEA IS GOING COLD', 'TURN THE WHEEL', 'I LEARNED ON A TRACTOR', 'SHALL I DO IT FOR YOU'];

const thing = k => cloneVariant('park ' + k, 1, () => NIGHT_PROPS[k]().g);

function create(ctx) {
  plan(1e9); const { root, base, player } = ctx, car = group(), tilt = group(), body = runabout(), front = [-1, 1].map(s => at(tyre(), s * 0.76, 0.31, AHEAD - BASE)); car.add(tilt); tilt.add(body, ...front);
  const land = new THREE.Mesh(shape('Plane', 90, 90), groundMat('wettarmac')); land.rotation.x = -HALF; land.receiveShadow = true; root.add(land, street(), car);
  const { seat, rig, hold } = seatDriver(player.species, 2, 0.5); seat.position.set(0, 0.74, 0.3); tilt.add(seat);
  for (const z of [-8, 5.5]) root.add(at(group(post(), lampglow()), KERB - 0.9, 0, z));
  const beam = beams(); beam.rotation.y = HALF; beam.scale.set(7, 1, 0.8); at(beam, 0, 0, -LONG / 2); const lit = at(heads(), 0, 0, -LONG / 2), red = at(rears(), 0, 0, LONG / 2); tilt.add(lit, red); car.add(beam);
  for (const [k, x, z, ry] of [['vending', -2.6, -4.6, 1.2], ['nightbin', -1.5, -6.6, 0], ['picnic', -4.6, 2.2, 1.3], ['nightbin', -1.4, 9.4, 0], ['losttrolley', -3.4, 9, 0.6]]) root.add(at(thing(k), KERB + x, 0.15, z, 0, ry)); root.add(at(cabinetglow(), KERB - 2.4, 0.16, -4.6));
  const beside = OTHERS.map(([x, z], i) => { const v = makeVehicle(i ? 'taxi' : 'car', 1); v.mesh.rotation.y = HALF; v.mesh.scale.setScalar(OL / v.w); at(v.mesh, x, 0, z); root.add(v.mesh); return { m: v.mesh, shake: 0, x, z }; });
  // everybody behind you
  const queue = ['car', 'taxi', 'car', 'car'].map((k, i) => { const v = makeVehicle(k, 1), o = group(v.mesh), l = at(heads(), 0, 0, -v.w / 2); v.mesh.rotation.y = HALF; o.add(l); at(o, 1.0 + (i % 2) * 0.35, 0, END + 0.35 + v.w / 2 + i * 4.7); root.add(o); return { o, z: o.position.z, hop: 0 }; });
  const seats = [-1.9, 0.1, 2.0].map((z, i) => { const o = group(judge(i)), c = group(card(0, 0.62, 0.62), at(slab(0.7, 0.7, 0.03, 0x8a6a48, MATTE, 0.01), 0, 0, -0.03)); at(c, 0, 1.45, 0.3); c.visible = false; o.add(c); o.rotation.y = 0.75; at(o, KERB - 1.7, 0.66, z - 0.6); root.add(o); return { o, c }; }), lone = friend(); at(lone, KERB - 1.9, 0.15, 5.4, 0, 0.9); root.add(lone);
  // the space, painted, and the way in
  const paint = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.95, depthWrite: false, fog: false, toneMapped: false }), mark = paint(0xffc62e), bay = group(), L = GAP - 0.35, W = 0.98; for (const [w, d, x, z] of [[0.13, L * 2, -W, 0], [0.13, L * 2, W, 0], [W * 2, 0.13, 0, -L], [W * 2, 0.13, 0, L]]) bay.add(at(size(new THREE.Mesh(shape('Plane', 1, 1), mark), w, d, 1), x, 0, z, -HALF)); at(bay, BX, 0.045, 0); root.add(bay);
  const dots = Array.from({ length: 11 }, () => { const m = new THREE.Mesh(shape('Circle', 0.12, 14), mark); m.rotation.x = -HALF; m.position.y = 0.05; root.add(m); return m; });
  lightFor({ sun: 1.15, sunColor: 0xb8c8f0, hemi: 0.62, rim: 0.9, shine: 0.22 });
  const words = document.getElementById('toast').style; words.top = '86%';
  const S = { phase: 'intro', t: 0, left: LIMIT, used: 0, x: 1.15, z: 5.7, r: 0, v: 0, turn: 0, rest: 0, calm: 0, honk: 3.5, shout: 7, begun: false, tip: null, gone: 9, think: 0, eng: 0, beep: 0, cam: 0, way: [], lean: 0 };
  const say = (t, s = 1.5) => toast(t, s), phase = p => { S.phase = p; S.t = 0; }, up = (x, y, z) => new THREE.Vector3(base.x + x, base.y + y, base.z + z);
  function bump(who, hard) {
    S.v *= -0.35; if (S.calm > 0 || hard < 0.8) return; // a nudge is not a bump S.calm = 1.1; S.used++; sfx.prang(); G.camShake = 0.3; const f = who === 3 ? up(S.x, 0.6, END) : up(BX, 0.7, who === 1 ? GAP : -GAP); sparks(f, 8); if (who < 3) { beside[who - 1].shake = 1; sfx.caralarm(); } else { queue[0].hop = 1; sfx.queuehorn(5); }
    if (S.used >= LIVES) lose('THAT IS ENOUGH BUMPS'); else say(who === 3 ? 'YOU HIT THE QUEUE' : ['YOU HIT A PARKED CAR', 'ONE MORE BUMP AND YOU LOSE IT'][S.used - 1], 1.4);
  }
  function lose(text) { phase('lost'); say(text, 1.8); sfx.queuehorn(5); }
  const game = {
    done: null, S,
    update(dt, camera, real) {
      S.t += dt; const t = G.time, play = S.phase === 'play', held = (...k) => k.some(q => ctx.held(q) || ctx.pressed(q)); S.calm = max(0, S.calm - dt); glowAt(up(S.x, 0, S.z), t);
      const h = play ? +held('ArrowLeft', 'a') - +held('ArrowRight', 'd') : 0, g = play ? +held('ArrowUp', 'w') - +held('ArrowDown', 's') : 0;
      if (S.phase === 'intro' && (S.t > 1.2 || h || g)) phase('play'); if (h || g) S.begun = true;
      S.turn = damp(S.turn, h * LOCK, h ? 9 : 7, dt); const want = g > 0 ? FWD : g < 0 ? REV : 0; S.v = damp(S.v, want, g === 0 || S.v * g < 0 ? 9 : 3.4, dt); if (!g && abs(S.v) < 0.04) S.v = 0;
      if (play && S.v) { // move, unless something is there. Kerbs only rub
        const p = drive(S.x, S.z, S.r, S.turn, S.v * dt), hit = touching(...p); if (hit) bump(hit, abs(S.v)); else { [S.x, S.z, S.r] = p; if ((S.v < 0) === !!S.tip?.back) S.gone += abs(S.v) * dt; // how far since the advice last changed direction
        if (abs(S.r) < 0.5 && abs(S.x - sin(S.r) * AHEAD - BX) < 0.9 && abs(S.z - AHEAD) < GAP - LONG / 2 + 0.4) { const e = abs(S.v) * dt * 0.7, q = [S.x + (BX - S.x) * e, S.z, S.r * (1 - e)]; if (!touching(...q)) [S.x, S.z, S.r] = q; } // most of the way in, it straightens up by itself
        const c = corners(...p), l = min(...c.map(q => q[0])), r = max(...c.map(q => q[0])), f = min(...c.map(q => q[1])), fix = l < KERB ? KERB - l : r > FAR ? FAR - r : 0; if (fix && !touching(S.x + fix, S.z, S.r)) { S.x += fix; S.v *= 1 - min(1, dt * 5); if (!S.rub) { S.rub = true; sfx.squeak(); } } else if (fix) S.v = 0; else S.rub = false; if (f < TOP) { S.z += TOP - f; S.v = 0; } }
      }
      const inside = parked(S.x, S.z, S.r); S.rest = play && inside && abs(S.v) < 0.25 && !g ? S.rest + dt : 0;
      if (S.rest > 0.55) { phase('won'); sfx.handbrake(); const c = corners(S.x, S.z, S.r), gap = max(1, round((min(...c.map(q => q[0])) - KERB) * 48)); S.gap = gap; say(`${gap} CM FROM THE KERB`, 2.2); setTimeout(() => sfx.roar(), 350); }
      if (play && S.begun) { S.left -= dt; if (S.left <= 0) lose('THEY RAN OUT OF PATIENCE'); }
      // they are being very patient, at first
      const cross = 1 - S.left / LIMIT; if (play && S.begun) { S.honk -= dt; if (S.honk < 0) { S.honk = rand(4.6, 6.4) * (1 - cross * 0.72); const i = floor(rand(0, 4)); queue[i].hop = 1; sfx.queuehorn(cross > 0.6 && i === 0 ? 5 : i); } S.shout -= dt; if (S.shout < 0) { S.shout = rand(6, 9) * (1 - cross * 0.45); popup(up(queue[0].o.position.x + rand(-1, 1), 2.6, END + 1.2), pick(SHOUTS)); } }
      queue.forEach((q, i) => { q.hop = max(0, q.hop - dt * 2.6); q.o.position.y = abs(sin(q.hop * PI * 2)) * 0.13 * q.hop; q.o.rotation.x = sin(q.hop * PI * 3) * 0.03; q.o.position.z = q.z + (i ? -0.25 * cross : 0) + sin(t * 1.4 + i) * 0.02; });
      if (S.phase === 'lost') { const o = queue[0].o, k = clamp((S.t - 0.7) / 1.7, 0, 1), e = k * k * (3 - 2 * k); if (k > 0) { S.x = damp(S.x, 3.2, 3, dt); S.r = damp(S.r, 0, 3, dt); o.position.x = 1.0 + (BX - 1.0) * clamp((e - 0.35) / 0.5, 0, 1); o.position.z = queue[0].z + (0 - queue[0].z) * e; o.rotation.y = sin(clamp((e - 0.3) / 0.6, 0, 1) * PI) * 0.75; if (k === 1 && !S.taken) { S.taken = true; sfx.handbrake(); say('SOMEBODY ELSE TOOK THE SPACE', 2); } } }
      beside.forEach(b => { b.shake = max(0, b.shake - dt * 0.8); b.m.rotation.z = sin(t * 36) * 0.03 * b.shake; b.m.position.y = abs(sin(t * 28)) * 0.04 * b.shake; });
      // the car itself: leans, dips, turns its wheels, and you turn the big one
      car.position.set(S.x - sin(S.r) * AHEAD, 0, S.z - cos(S.r) * AHEAD); car.rotation.y = S.r; S.lean = damp(S.lean, S.v * S.turn * 0.022, 8, dt); S.dip = damp(S.dip ?? 0, clamp((want - S.v) * 0.012, -0.05, 0.05), 8, dt); tilt.rotation.set(S.dip, 0, S.lean + sin(t * 32) * 0.0015); front.forEach(f => { f.rotation.y = S.turn; }); hold(S.turn * 2.1);
      rig.pupils?.forEach(p => { p.rotation.y = clamp(S.turn, -0.3, 0.3); }); red.scale.setScalar(S.v < -0.1 || (!g && abs(S.v) > 0.2) ? 1.35 : 0.8);
      S.eng -= dt; if (S.eng < 0 && S.phase !== 'lost') { S.eng = 0.13; sfx.engine(min(1, abs(S.v) / FWD)); } if (S.v < -0.3 && (S.beep -= dt) < 0) { S.beep = 0.55; sfx.reversing(); }
      if (abs(S.v) > 1 && Math.random() < dt * 9) dust(up(S.x + rand(-0.6, 0.6), 0.12, S.z), 1, 0x8f9db0, 0.8, 0.14);
      const won = S.phase === 'won', over = won || S.phase === 'lost'; seats.forEach((q, i) => { q.c.visible = over && S.t > 0.5 + i * 0.25; q.o.position.y = 0.66 + (over && won ? abs(sin(t * 7 + i)) * 0.08 : 0); if (q.c.visible && !q.set) { q.set = true; q.c.remove(q.c.children[0]); q.c.add(at(card(won ? [min(2, S.used), 1, S.used ? 2 : 0][i] : 3 + i, 0.62, 0.62), 0, 0, 0)); sfx.paper(); } });
      if (won) { S.conf = (S.conf ?? 0) - dt; if (S.conf < 0) { S.conf = 0.16; burst(up(BX + rand(-3, 4), 5, rand(-4, 3)), { count: 8, color: [0xffc62e, 0xc8483a, 0xf2e8d2, 0x7fa9c4], speed: 2.2, up: 0, size: 0.1, life: 1.8, gravity: -4 }); } if (S.t > 2.7) game.done = { won: true, points: 1300 + round(max(0, S.left)) * 35 + (S.used ? 0 : 500), coins: 10, text: 'PERFECTLY PARKED' }; }
      if (S.phase === 'lost' && S.t > 3.9) game.done = { won: false, points: 0, coins: 0, text: 'YOU LOST THE SPACE' };
      // up and behind, leaning towards the space
      if (S.fov === undefined) S.fov = camera.fov; camera.fov = 40; camera.updateProjectionMatrix(); const wide = max(1, 1.5 / camera.aspect), sh = G.camShake * 0.25, cz = damp(S.cz ?? 2, clamp(S.z * 0.2, 0.9, 1.5) + 0.7, 2.5, real); S.cz = cz; camera.position.set(base.x - 1.1 + rand(-sh, sh), base.y + 19.5 * wide + rand(-sh, sh), base.z + cz + 14.6 * wide); camera.lookAt(base.x - 1.1, base.y, base.z + cz + 0.9);
      // the next move, in words and dots
      const live = play || S.phase === 'intro'; S.think -= dt; if (live && S.think < 0) { S.think = 0.09; const soon = drive(S.x, S.z, S.r, S.turn, S.v * 0.2), b = best(...(touching(...soon) ? [S.x, S.z, S.r] : soon), S.tip?.back ?? false, S.tip?.turn ?? 0, 0.3, S.gone < 1.1); // for where you will be once you have read it
        if (b) { if (b.back !== S.tip?.back) S.gone = 0; S.tip = b; } S.way = []; let q = [S.x, S.z, S.r], a = S.tip; for (let i = 0; i < dots.length && a; i++) { q = drive(...q, a.turn, a.back ? -0.55 : 0.55); if (touching(...q)) break; S.way.push(q); const n = best(...q, a.back, a.turn, 0.1); if (!n || n.back !== a.back || parked(...q, 0.8)) break; a = n; } }
      dots.forEach((d, i) => { const q = S.way[i]; d.visible = live && !!q && !inside; if (d.visible) { const e = S.tip.back ? AHEAD - LONG / 2 : AHEAD + LONG / 2; d.position.x = q[0] - sin(q[2]) * e; d.position.z = q[1] - cos(q[2]) * e; } });
      mark.color.set(inside ? 0x5fd12e : 0xffc62e); bay.visible = live || won; bay.scale.setScalar(1 + (inside ? 0 : sin(t * 5) * 0.015));
      const a = S.tip, keys = a && `<b>${a.back ? '↓' : '↑'}</b>${a.turn ? ` and <b>${a.turn > 0 ? '←' : '→'}</b>` : ''}`;
      const todo = won ? 'You parked it' : S.phase === 'lost' ? 'You lost the space' : inside ? 'You are in. Let go of the keys' : a?.back ? `Hold ${keys} to back up` : `Hold ${keys} to drive to the yellow space`;
      ctx.hud(`<div class="todo">${todo}</div>${S.used} of ${LIVES} bumps, and the queue is ${cross < 0.35 ? 'waiting' : cross < 0.7 ? 'sighing' : 'furious'}`); ctx.bar(S.left / LIMIT);
    },
    dispose() { words.top = ''; if (S.fov) { G.camera.fov = S.fov; G.camera.updateProjectionMatrix(); } },
  };
  say('PARK IN THE YELLOW SPACE', 1.6); return game;
}

// built one piece at a time behind the menu: null means ask again
const jobs = [runabout, tyre, street, post, lampglow, ...[0, 1, 2].map(i => () => judge(i)), () => card(0, 0.6, 0.6), heads, rears, cabinetglow, beams, friend, ...['vending', 'nightbin', 'picnic', 'losttrolley'].map(k => () => thing(k))]; let built = null;
export default {
  id: 'parking', title: 'PARALLEL PARKING', color: 0x1f4f9a, place: 'services',
  goal: 'Park in the yellow space before the queue loses its patience.',
  controls: [['← →', 'turn the wheel'], ['↑ ↓', 'drive forward and back']],
  sky: { top: 0x161c26, bot: 0x2a3442, near: 40, far: 90 },
  warm() { built ??= group(); if (jobs.length) { built.add(jobs.shift()()); return null; } return plan(6) ? built : null; },
  create,
};
