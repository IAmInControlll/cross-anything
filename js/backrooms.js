import * as THREE from 'three';
import { G, LANE, HALF_W, rand, pick, clamp, laneOf, toast } from './game.js';
import { burst, dust, sfx, sfxAt } from './fx.js';
import { MATTE, at, group } from './kit.js';
import { shape, tint } from './bake.js';
import { groundMat } from './textures.js';
import { cover, dress } from './scenery.js';
import { addHit } from './combat.js';
import { throwMesh } from './physics.js';
import { pushRollerBack, rollerGap } from './roller.js';
import { placeCamera } from './camera.js';
import { count } from './record.js';
import { CELL } from './backtextures.js';
import { hum, backSounds } from './backsound.js';
import { CW, TOP, CEIL, OPEN, Batch, kindParts, signsOf, lamps, pools, ceilingPlane, chair, cake, loneDoor, chunk, newLodger, poseLodger } from './backkit.js';

// THE BACKROOMS. No sign tells you it is coming: the ground gives way and you are in there, and nothing else exists until you get out.
//
// Lane by lane: you land in 0 to 2. Every third lane from 3 is a wall right across the level with gaps in it. The lanes in
// front of some walls are halls, which the lodger walks down: the lights go out along the hall first, and he can't see you
// if you stand still. 18 is the row of doors with the game behind it (games/exit.js). 22 is the fire exits.
// A world visit is a "maze" (M): made by layoutBack() when the first lane is built, and shared by all its lanes.
const { abs, min, max, sin, cos, PI, floor, random, hypot, sign } = Math, HALF = PI / 2;
const LEN = 23, WALLS = [3, 6, 9, 12, 15], EXIT = 18, END = 22, LOOPS = [9, 15], BACK = 6, FROM = -8, TO = 37, THICK = 0.085, BODY = 0.3;
const xOf = i => -HALF_W + CW / 2 + i * CW, int = (a, b) => floor(rand(a, b + 1));

export const LOOKS = { hall: { tex: 'dampcarpet', lethal: true } };
export const COLORS = { hall: '#94814f' };
export const BACK_DEATHS = { lodger: ['YOU SHOULD HAVE STOOD STILL', 'THE LODGER HEARD YOU', 'THE LODGER TOOK YOU HOME'] };
export const BACKROOMS = { build, tick() {} };

// ---------------- the plan ----------------
export function layoutBack() {
  const M = { rows: {}, stubs: [], loops: 0, eaten: 1, state: 'ahead', said: {}, start: 0 }, halls = new Set([5, ...[8, 11, 14, 20].filter(() => random() < 0.7)]);
  for (const r of WALLS) M.rows[r] = wallRow();
  // some doorways put you back two walls. They say so, and there is always an honest way through next to them
  for (const r of LOOPS) { let n = int(0, 1); M.rows[r].filter(c => c.open).forEach((c, k, all) => { if (k % 3 !== n) return; const there = M.rows[r - BACK].find(o => o.i === c.i); if (there.loop) return; if (!there.open) Object.assign(there, { open: true, kind: 'gap' }); Object.assign(c, { kind: 'frame', loop: true, sign: pick(signsOf(1)) }); }); }
  const ways = signsOf(2), way = int(0, 4); M.rows[EXIT] = line(i => ({ kind: i % 2 ? 'full' : 'door', sign: ways[(i / 2 + way + 10) % ways.length | 0] }));
  M.rows[END] = line(i => (i % 4 === 2 && i > 0 && i < 30 ? { kind: 'fire', sign: pick(signsOf(3)), open: true } : { kind: 'full' }));
  // short walls sticking out into the room behind, so it feels like rooms and not like queues
  for (const r of WALLS) { const row = M.rows[r]; let last = -9; row.forEach((c, k) => { const n = row[k + 1]; if (!n || c.open || n.open || c.i - last < 4 || random() > 0.4) return; last = c.i; M.stubs.push({ r, x: xOf(c.i) + CW / 2, long: 2 }); }); }
  return Array.from({ length: LEN }, (_, i) => ({ type: halls.has(i) ? 'hall' : 'ground', at: i, M }));
}
const line = what => Array.from({ length: TO - FROM + 1 }, (_, k) => { const i = k + FROM; return { i, x: xOf(i), low: 0, cell: random() < 0.62 ? CELL.plain : pick([CELL.damp, CELL.damp, CELL.peel, CELL.socket, CELL.sign, CELL.eyes, CELL.eyes, i % 3 ? CELL.damp : CELL.notice, CELL.picture]), ...what(i) }; });
function wallRow() {
  const open = new Map(); let i = int(0, 2); while (i < 30) { const kind = random() < 0.5 ? 'frame' : 'gap'; open.set(i, kind); if (kind === 'gap' && random() < 0.25 && i < 29) open.set(i + 1, 'gap'), i++; i += int(3, 5); }
  if (![27, 28, 29].some(k => open.has(k))) open.set(28, 'gap');
  return line(k => { const kind = open.get(k); return kind ? { kind, open: true, sign: pick(signsOf(0)) } : { kind: 'full' }; });
}

// ---------------- building a lane ----------------
// Until you fall in, all this is hidden and the lane passes for a bit more of the world before it.
function build(lane) {
  const plan = lane.plan; lane.ground = lane.group.children[0]; if (!plan) return;
  const { M, at: n } = plan, g = lane.group; if (!n) M.start = lane.i; lane.edges = g.children.slice(1); // kerbs and banks belong to the world before
  lane.maze = M; lane.at = n; lane.solid = (x, z, p) => solid(lane, x, z, p); lane.lights = []; lane.batches = [];
  const batch = (list, parts, o) => { const b = new Batch(list, parts, o); g.add(...b.meshes); list.forEach((c, i) => { c.b = b; c.n = i; }); lane.batches.push(b); return b; };
  const row = M.rows[n];
  if (row) {
    lane.cells = row.map(c => ({ ...c, z: 0 })); M.rows[n] = lane.cells; // a lane can be built twice, if you are sent back far enough
    lane.stubs = M.stubs.filter(s => s.r === n); const full = [...lane.cells, ...lane.stubs.map(s => ({ kind: 'full', x: s.x, z: -s.long / 2, ry: HALF, sx: (s.long - 0.1) / CW, cell: pick([CELL.plain, CELL.damp]), low: 0, stub: true }))];
    lane.panels = full.filter(c => c.kind !== 'gap'); for (const k of ['full', 'frame', 'door', 'fire']) { const list = lane.panels.filter(c => c.kind === k); if (list.length) batch(list, kindParts(k)); }
    lane.wall = true;
  }
  if (n === 1 || n % 3 === 2 && n > 3) { // strip lights, and the light they throw on the carpet
    const off = rand(-3, 3), list = Array.from({ length: 23 }, (_, k) => ({ x: (k - 11) * 6 + off, y: CEIL, b1: 1, sx: 1, tired: random() < 0.12 ? rand(0, 9) : 0 })); lane.lights = list;
    lane.lamp = new Batch(list, lampLook()); lane.pool = new Batch(list.map(l => ({ x: l.x, y: 0.014 })), poolLook()); g.add(...lane.lamp.meshes, ...lane.pool.meshes); lane.batches.push(lane.lamp, lane.pool); list.forEach((l, i) => shine(lane, i));
  }
  // things that should not be here
  const put = { 2: ['chair', 16], 4: ['cake', 19], 7: ['chair', 17], 10: ['door', 16], 13: ['chair', 15], 16: ['cake', 16], 19: ['door', 21] }[n];
  if (put) { const near = [n - 1, n + 1, n + 2].flatMap(k => (M.rows[k] ?? []).filter(c => c.open).map(c => c.x)); lane.odd = []; for (let x = -HALF_W + rand(3, 9); x < HALF_W - 2; x += put[1] + rand(-3, 3)) { let q = x; for (let t = 0; t < 8 && near.some(o => abs(o - q) < 1.7); t++) q += 0.8; oddity(lane, put[0], q); } }
  const free = lane.dispose; lane.dispose = function () { free.call(this); for (const b of this.batches) for (const m of b.meshes) m.dispose(); };
}
const lampLook = () => lamps([{ x: 0 }]).meshes.map((m, i) => ({ geo: m.geometry, mat: m.material, tints: !i })), poolLook = () => pools([{ x: 0 }]).meshes.map(m => ({ geo: m.geometry, mat: m.material, tints: true }));
function oddity(lane, kind, x) {
  const o = { kind, x, mesh: kind === 'cake' ? cake(lane.maze.eaten) : kind === 'chair' ? chair() : loneDoor() }; at(o.mesh, x, 0, kind === 'door' ? 0 : rand(-0.3, 0.3), 0, kind === 'door' ? rand(-0.4, 0.4) : rand(0, 6)); lane.group.add(o.mesh); lane.odd.push(o);
  if (kind !== 'door') lane.obstacles.push({ x, r: kind === 'cake' ? 0.42 : 0.34, obj: o.mesh, h: 1.3 });
}

// ---------------- walls you can bump into ----------------
const gapIn = (c, x) => c.gone || c.kind === 'gap' ? abs(x - c.x) <= CW / 2 : c.open && abs(x - c.x) < OPEN[c.kind][0] / 2 - BODY + 0.06;
// is there a way through this wall at x? Two gaps side by side are one wide gap
function clear(lane, x) {
  const i = Math.round((x - xOf(0)) / CW) - FROM, me = lane.cells[i]; if (!me) return false; if (!gapIn(me, x)) return false; if (me.kind !== 'gap' && !me.gone) return true;
  const side = lane.cells[i + (sign(x - me.x) || 1)], open = side && (side.gone || side.kind === 'gap'); return open || abs(x - me.x) < CW / 2 - BODY + 0.06;
}
const inWall = (lane, x, z) => abs(z - lane.z) < THICK + BODY && !clear(lane, x);
const inStub = (s, z0, x, z) => !s.gone && abs(x - s.x) < THICK + BODY && z < z0 + 0.2 && z > z0 - s.long - BODY;
function solid(lane, x, z, p) {
  if (G.under !== lane.maze || p.pos.y > TOP || smashing(p)) return false;
  if (lane.at === 0 && z > lane.z + 0.3) return true; // no going back up
  if (lane.wall && !(lane.at === EXIT && lane.done)) { const was = inWall(lane, p.pos.x, p.pos.z); if (inWall(lane, x, z) && !was || (p.pos.z - lane.z) * (z - lane.z) < 0 && !clear(lane, x)) return true; }
  for (const d of [0, -1]) { const l = G.world.lane(lane.i + d); if (l?.maze === lane.maze && l.stubs) for (const s of l.stubs) if (inStub(s, l.z, x, z) && !inStub(s, l.z, p.pos.x, p.pos.z) || !s.gone && (p.pos.x - s.x) * (x - s.x) < 0 && z < l.z && z > l.z - s.long) return true; }
  return false;
}
// got inside one anyway (came down on top of it, or shrank back to size in the middle of it): slide out
function unstick(p) {
  if (p.pos.y > TOP || p.dive || p.riding || p.flying || smashing(p) || p.has('ghost')) return;
  for (const l of near(p, 1)) { if (!l.wall || l.at === EXIT) continue; if (inWall(l, p.pos.x, p.pos.z)) p.pos.z = l.z + (sign(p.pos.z - l.z) || 1) * (THICK + BODY + 0.01);
    for (const s of l.stubs) if (inStub(s, l.z, p.pos.x, p.pos.z)) p.pos.x = s.x + (sign(p.pos.x - s.x) || 1) * (THICK + BODY + 0.01); }
}
const near = (p, n) => { const at = laneOf(p.pos.z), out = []; for (let i = at - n; i <= at + n; i++) { const l = G.world.lane(i); if (l?.maze === G.under) out.push(l); } return out; };
const smashing = p => p.has('giant') || p.has('fury') || p.has('tornado') || !!p.dive;
const _v = new THREE.Vector3();
function smash(p) {
  if (!smashing(p) || p.pos.y > 4) return; const wide = p.has('giant') ? 1.5 : 0.35;
  for (const l of near(p, 2)) { if (!l.wall || l.at === EXIT) continue; const lo = min(p.pos.z, M_.z) - wide, hi = max(p.pos.z, M_.z) + wide;
    for (const c of l.panels) { const z = l.z + (c.z ?? 0); if (c.gone || !c.stub && c.open && c.kind === 'fire' || z < lo - (c.stub ? 1 : 0) || z > hi + (c.stub ? 1 : 0) || abs(c.x - p.pos.x) > (c.stub ? 0.3 : CW / 2) + wide) continue; knock(l, c, p, z); } }
}
function knock(l, c, p, z) {
  c.gone = true; c.b.put(c.n); if (c.stub) { const s = l.stubs.find(s => s.x === c.x); if (s) s.gone = true; }
  for (let k = 0; k < 3; k++) throwMesh(chunk(), _v.set(c.x + rand(-0.9, 0.9), rand(0.2, 1.7), z), { hx: 0.5, hy: 0.4, hz: 0.1, vel: new THREE.Vector3(p.vel.x * 0.8 + rand(-3, 3), rand(3, 7), -5 - random() * 6), kind: 'prop', mass: 0.4, noCollide: true, life: 5 });
  dust(_v.set(c.x, 0.8, z), 12, 0xe0d3a8, 3, 0.3); sfx.plaster(); G.camShake = max(G.camShake, 0.35); addHit(60, new THREE.Vector3(c.x, 1.4, z), 'YOU MADE A DOOR');
}

// ---------------- pretending to be somewhere else ----------------
// 'mask': the world you are still in carries on, as far as you can tell. 'real': the backrooms. 'after': the next world's ground, for looking back at.
function wear(lane, look) {
  if (lane.look === look) return; lane.look = look; const M = lane.maze, real = look === 'real';
  if (lane.mask) { lane.group.remove(lane.mask); lane.mask = null; }
  const other = real ? null : G.world.theme(look === 'mask' ? max(0, M.start - 1) : M.start + LEN); lane.pass = other?.tex;
  for (const c of lane.group.children) c.visible = real ? !lane.edges.includes(c) : c === lane.ground || look === 'mask' && lane.edges.includes(c);
  lane.ground.material = groundMat(other?.tex ?? 'dampcarpet'); lane.ground.visible = !lane.broken;
  if (look === 'mask' && !other.drop) { const g = lane.mask = group(); if (!other.pitch && !other.kit) g.add(cover(other.decor)); for (const s of [-1, 1]) dress(other.decor, lane.i, s, (o, x, y = 0, z = 0) => { o.position.x = x; o.position.y += y; o.position.z = z; g.add(o); }, () => group()); lane.group.add(g); }
  if (look === 'after') for (const k of HOLD) lane[k] = [];
  if (!lane.tidied && (real || lane.at < 3)) { lane.tidied = true; // coins: none where you land, and in a wall they mark a way through
    const holes = lane.cells?.filter(c => c.open && !c.loop && abs(c.x) < HALF_W) ?? []; for (const c of [...lane.coins]) if (lane.at < 3 || lane.at === EXIT || lane.at === END) { lane.group.remove(c); lane.coins.splice(lane.coins.indexOf(c), 1); } else if (holes.length) c.position.x = pick(holes).x; else for (const o of lane.obstacles) if (abs(o.x - c.position.x) < 0.8) c.position.x += 1.2; }
}
const HOLD = ['movers', 'coins', 'props', 'obstacles', 'tall'];
function away(lane, on) {
  if (!!lane.away !== on) { lane.away = on; if (on) { lane.held = HOLD.map(k => lane[k]); for (const k of HOLD) lane[k] = []; } else HOLD.forEach((k, i) => { lane[k] = lane.held[i]; }); }
  lane.group.visible = !on;
}
// who can be seen from here
function sort(p) {
  const here = laneOf(p.pos.z), U = G.under; let next = null;
  for (const s of G.world.segments) { const M = s.laid?.[0].M; if (M && M.state === 'ahead' && s.start >= 0 && (!next || s.start < next)) next = s.start; }
  for (const l of G.world.lanes.values()) {
    if (l.theme.drop && !l.maze) { l.group.visible = false; continue; } // before the very first lane
    if (l.maze) { const real = l.maze === U; away(l, U ? !real : false); wear(l, real ? 'real' : l.maze.state === 'ahead' ? 'mask' : 'after'); }
    else away(l, !!U || next !== null && l.i >= next + LEN && here < next + LEN);
  }
}

// ---------------- falling in ----------------
const M_ = { z: 0, x: 0 }; // where you were last frame
let hole = null, rig = null, gone = 0, stepT = 6, follow = 0, quietT = 0;
const wink = colour => { const f = document.getElementById('flash'); f.style.background = colour; f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); clearTimeout(gone); gone = setTimeout(() => { f.style.background = ''; }, 900); };
function trip(M, p, reset) {
  reset(); p.falling = { t: 0, M, x: p.pos.x, z: p.pos.z, y: max(0, p.pos.y) }; p.grace = 4; p.history = []; p.onGround = false; pushRollerBack(17); backSounds();
  const mat = groundMat(G.world.theme(max(0, M.start - 1)).tex), z0 = p.pos.z, x0 = p.pos.x, pts = Array.from({ length: 14 }, (_, k) => { const a = k / 14 * PI * 2, r = (k % 2 ? 1.12 : 1.62) * rand(0.92, 1.12); return new THREE.Vector2(cos(a) * r, sin(a) * r); });
  hole = group(); at(hole, x0, 0, z0); const mid = max(M.start + 1, laneOf(z0)), lanes = [-1, 0, 1].map(k => G.world.lane(mid + k)).filter(l => l?.maze === M); for (const l of lanes) { l.broken = true; l.ground.visible = false; }
  const front = lanes[0].z + 1 - z0, back = lanes.at(-1).z - 1 - z0, s = new THREE.Shape([[-200, -front], [200, -front], [200, -back], [-200, -back]].map(q => new THREE.Vector2(...q))); s.holes.push(new THREE.Path(pts));
  const sheet = new THREE.Mesh(new THREE.ShapeGeometry(s).rotateX(-HALF), mat); sheet.receiveShadow = true;
  const pit = new THREE.Mesh(tint(new THREE.CylinderGeometry(1.95, 1.7, 11, 20, 1, true).scale(-1, 1, 1), 0x2b1f0c), MATTE), end = new THREE.Mesh(tint(new THREE.CircleGeometry(1.8, 20).rotateX(-HALF), 0x0c0803), MATTE); hole.add(sheet, at(pit, 0, -5.6, 0), at(end, 0, -10, 0));
  hole.bits = Array.from({ length: 7 }, (_, k) => { const a = pts[k * 2], b = pts[k * 2 + 1], c = pts[(k * 2 + 2) % 14], w = new THREE.Shape([new THREE.Vector2(0, 0), a, b, c]), m = new THREE.Mesh(new THREE.ExtrudeGeometry(w, { depth: 0.22, bevelEnabled: false }).rotateX(-HALF).translate(0, -0.22, 0), mat), o = group(m); m.position.set(-b.x * 0.55, 0, b.y * 0.55); o.position.set(b.x * 0.55, 0, -b.y * 0.55); m.castShadow = true; o.v = new THREE.Vector3(rand(-4, 4), 0, rand(-4, 4)); hole.add(o); return o; });
  G.scene.add(hole); sfx.crack(); G.camShake = max(G.camShake, 0.5); dust(_v.set(x0, 0.1, z0), 16, 0xb9ad90, 3.4, 0.3);
}
function drop(p, dt) {
  const f = p.falling; f.t += dt; const t = max(0, f.t - 0.12); p.pos.set(f.x, f.y - 15 * t * t, f.z); p.vel.set(0, 0, 0); p.animate(dt, false);
  p.rig.root.rotation.x = sin(f.t * 16) * 0.12; p.rig.armL.rotation.z = -2.5 + sin(f.t * 40) * 0.5; p.rig.armR.rotation.z = 2.5 - sin(f.t * 40) * 0.5;
  for (const b of hole.bits) { b.position.y = -15 * f.t * f.t; b.rotation.x += b.v.x * dt; b.rotation.z += b.v.z * dt; }
  if (p.pos.y < -3.8) enter(f.M, p, true);
}
function mend() { if (hole) { G.scene.remove(hole); hole.traverse(o => o.isMesh && o.geometry.dispose()); hole = null; } if (G.world) for (const l of G.world.lanes.values()) if (l.broken) { l.broken = false; l.ground.visible = true; } }

function enter(M, p, fell) {
  mend(); p.falling = null; M.state = 'in'; G.under = M; G.cut = true; backSounds(); M_.z = p.pos.z; M_.x = p.pos.x; stepT = 5; follow = 0;
  rig = furniture(M); G.scene.add(rig); sort(p);
  if (!fell) return;
  count('fell'); wink('#1a1306'); p.pos.y = 7; p.vy = -9; p.vel.set(0, 0, 0); p.onGround = false; p.history = []; p.grace = 3; pushRollerBack(17); M.landing = true;
  placeCamera(_v.copy(p.pos).add(new THREE.Vector3(1.4, 4.6, 7.6)).clone(), p.pos.clone());
  for (let k = 0; k < 4; k++) throwMesh(chunk(), _v.set(p.pos.x + rand(-0.9, 0.9), CEIL + rand(0, 2), p.pos.z + rand(-0.7, 0.7)), { hx: 0.5, hy: 0.4, hz: 0.1, vel: new THREE.Vector3(rand(-3, 3), rand(-4, 0), rand(-3, 1)), kind: 'prop', mass: 0.3, noCollide: true, life: 6 });
}
// what the lanes don't own: the ceiling, and more rooms than you could ever get to, in front and behind
function furniture(M) {
  const g = group(), z0 = -M.start * LANE, mid = z0 - LEN * LANE / 2 + 1, list = []; for (const dz of [1.4, 7.4, 13.4, -(END * 2) - 6, -(END * 2) - 12, -(END * 2) - 18]) for (let i = FROM; i <= TO; i++) if (dz === 1.4 || dz === 7.4 && i % 5 || (i * 7 + floor(dz)) % 5) list.push({ x: xOf(i), z: z0 + dz, cell: random() < 0.6 ? 0 : pick([CELL.damp, CELL.damp, CELL.peel, CELL.socket, CELL.eyes, CELL.picture]), low: 0 });
  g.walls = new Batch(list, kindParts('full')); list.forEach((c, i) => { c.b = g.walls; c.n = i; }); g.list = list; g.add(...g.walls.meshes, at(ceilingPlane(160, LEN * LANE + 60), 0, CEIL + 0.06, mid)); return g;
}

// ---------------- getting out ----------------
function leave(p) {
  const M = G.under; if (!M) return; G.under = null; M.state = 'done'; G.cut = true; drive(null); if (rig) { G.scene.remove(rig); for (const m of rig.walls.meshes) m.dispose(); rig = null; }
  Object.assign(G.scene.fog, { near: 70, far: 260 }); p.looped = 0; p.history = []; p.grace = max(p.grace, 2.5); pushRollerBack(17); sort(p);
}
export function out(p, z) { // through a fire exit and into broad daylight
  const M = G.under; if (!M) return; p.pos.z = z ?? -(M.start + LEN) * LANE + 0.7; p.pos.y = max(0, p.pos.y); leave(p); wink('#fffbe9'); sfx.pushbar(); placeCamera(p.pos.clone().add(new THREE.Vector3(1.4, 7.8, 7.6)), p.pos.clone());
}
// the row of doors, if you have reached it. main.js starts the game
export function exitRow() {
  const M = G.under, p = G.player; if (!M || p.dead || p.rewinding || p.riding || p.dive || p.flying || p.pos.y > 2) return null; const l = G.world.lane(M.start + EXIT); return l && !l.done && p.pos.z < l.z + THICK + BODY + 0.25 ? l : null;
}
export function tookExit(lane, { won }) { const p = G.player; lane.done = true; quietT = 4; if (won) out(p); else { p.pos.z = lane.z - 1.1; M_.z = p.pos.z; wink('#1a1306'); } }

export const lodgerNow = () => H; // for tests
export function resetBackrooms() { G.under = null; hole = rig = null; drive(null); H.t = 1; follow = 0; G.cut = true; Object.assign(G.scene.fog, { near: 70, far: 260 }); }

// ---------------- a doorway you have been through before ----------------
function loop(p, lane) {
  const M = lane.maze, gap = rollerGap(), d = BACK * LANE, look = new THREE.Vector3(); G.camera.getWorldDirection(look).multiplyScalar(9).add(G.camera.position); M.loops++;
  p.pos.z += d; M_.z = p.pos.z; p.looped = p.maxLane - laneOf(p.pos.z); p.history = []; pushRollerBack(max(gap, 12)); const c = G.camera.position.clone(); c.z += d; look.z += d; placeCamera(c, look, G.camera.fov);
  drive(null); count('looped'); sfx.hinge(); wink('#1a1306'); toast('YOU HAVE BEEN HERE BEFORE', 2); p.grace = max(p.grace, 1);
  M.eaten = min(3, M.eaten + 1); for (const l of G.world.lanes.values()) if (l.maze === M && l.odd) for (const o of l.odd) if (o.kind === 'cake') { const was = o.mesh; o.mesh = cake(M.eaten); o.mesh.position.copy(was.position); o.mesh.rotation.copy(was.rotation); l.group.add(o.mesh); l.group.remove(was); for (const b of l.obstacles) if (b.obj === was) b.obj = o.mesh; }
}

// ---------------- the lodger ----------------
// One of him, in one hall at a time. H.mode: 'wait', 'dim' (the lights go out from his side), 'walk', 'look' (right over you)
const H = { lane: null, m: null, mode: 'wait', t: 1, dir: 1, front: 0, seen: 0 };
function drive(lane) { // give him a hall, or take him away
  if (H.m) { const l = H.lane, i = l?.movers.indexOf(H.m) ?? -1; if (i >= 0) l.movers.splice(i, 1); H.m.mesh.removeFromParent(); } H.m = null; H.lane = lane; H.mode = 'wait';
}
const still = p => p.onGround && !p.flying && !p.falling && !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].some(k => G.keys.has(k)) && hypot(p.vel.x, p.vel.z) < 0.9 && !(p.spinT > 0) && !(p.dashT > 0);
function haunt(p, dt, wdt) {
  const M = G.under, here = laneOf(p.pos.z) - M.start;
  if (H.mode === 'wait') {
    H.t -= wdt; if (H.t > 0 || p.dead || p.rewinding || p.pos.y > 3 || M.landing) return; const l = near(p, 6).filter(l => l.type === 'hall' && l.at >= here).sort((a, b) => abs(a.at - here - 4) - abs(b.at - here - 4))[0]; if (!l) return; // the hall you will be getting to by the time he does
    H.lane = l; H.mode = 'dim'; H.dir = p.pos.x > HALF_W - 16 ? 1 : p.pos.x < -HALF_W + 16 ? -1 : random() < 0.5 ? 1 : -1; H.front = p.pos.x - H.dir * 19; H.t = 0; H.kept = false; sfx.dimming(); H.seen++;
    if (M.told !== 2) { M.told = (M.told ?? 0) + 1; toast('STAND STILL IN THE DARK', 2.4); } return;
  }
  const l = H.lane; H.front += H.dir * 15 * wdt; H.t += wdt;
  if (H.mode === 'dim') { if (H.t < 1.35) return; const mesh = newLodger(), x = p.pos.x - H.dir * 14.5, m = H.m = { mesh, kind: 'lodger', type: 'lodger', own: true, x, w: 0.9, h: 2.9, d: 0.8, mass: 1.6, hp: 2, score: 500, v: 7.5, y: 0, off: 0, beat: 0 }; at(mesh, x, 0, 0, 0, -H.dir * HALF); l.dir = H.dir; l.speed = 7.5 * H.dir; l.group.add(mesh); l.movers.push(m); H.mode = 'walk'; return; }
  const m = H.m; if (!l.movers.includes(m)) { H.m = null; H.mode = 'wait'; H.t = 7; return; } // somebody kicked him down the hall
  const inHall = abs(p.pos.z - l.z) < 1.05, pace = p.pos.z - l.z > 2.6 ? 4 : 7.5, quiet = still(p) && !p.dead, dx = (p.pos.x - m.x) * H.dir, mounted = p.riding?.m === m, mine = p.dead && p.deathCause === 'lodger'; // pace: he dawdles until you are nearly there
  m.y = mounted || !quiet || p.dead ? 0 : -99; // he can't see. If you don't move, you aren't there
  if (m.stopped > 0) { m.stopped -= wdt; m.v = 0; } else if (H.mode === 'look') {
    m.v = 0; H.look += wdt; if (p.dead) H.mode = 'walk'; else if (!quiet) { H.heard = (H.heard ?? 0) + wdt; m.y = H.heard > 0.14 && inHall ? 0 : -99; m.v = H.heard > 0.14 ? 7.5 : 0; if (H.heard > 0.7) H.mode = 'walk'; } else if (H.look > 1.5) { H.mode = 'walk'; H.kept = true; m.side = p.pos.z > l.z ? -1 : 1; count('stoodStill'); addHit(150, p.pos.clone(), 'HE DID NOT NOTICE YOU'); }
  } else { m.v = 7.5; if (!p.dead && inHall && quiet && !H.kept && dx > 0 && dx < 1.6) { H.mode = 'look'; H.look = 0; H.heard = 0; sfx.hm(); } }
  if (H.mode === 'walk' && !(m.stopped > 0)) m.x += H.dir * pace * wdt; else if (H.heard > 0.14) m.x += H.dir * 3 * wdt;
  m.off += ((m.side && abs(dx) < 2.6 ? m.side * 0.95 : 0) - m.off) * (1 - Math.exp(-7 * wdt)); m.bend = (m.bend ?? 0) + ((H.mode === 'look' ? 1 : 0) - (m.bend ?? 0)) * (1 - Math.exp(-7 * wdt)); m.beat += wdt * (H.mode === 'walk' ? pace * 0.75 : 0); m.stride = (m.stride ?? 1) + ((H.mode === 'walk' && !(m.stopped > 0) ? 1 : 0) - (m.stride ?? 1)) * (1 - Math.exp(-9 * wdt));
  const foot = floor(m.beat / PI); if (foot !== m.foot) { m.foot = foot; if (abs(m.x - p.pos.x) < 20) sfxAt({ x: m.x, z: l.z }).tread(); }
  m.mesh.position.set(m.x, abs(sin(m.beat)) * 0.06, m.off); m.mesh.rotation.y = -H.dir * HALF; poseLodger(m.mesh, m.beat, m.stride, m.bend, sin(G.time * 1.3) * 0.25 * (1 - m.bend));
  if ((m.x - p.pos.x) * H.dir > (mine ? 40 : 19)) { drive(null); H.t = rand(0.7, 1.8); }
}
// tucked under his arm and taken away. player.js calls this for its death
export function carried(p, t, dt) {
  const m = H.m, r = p.rig, root = r.root; if (!m) { root.visible = t < 1; return; } const k = min(1, t / 0.35), s = H.dir; _v.set(m.x + s * 0.12, 1.32 + abs(sin(m.beat)) * 0.06, H.lane.z + m.off + (s > 0 ? 0.42 : -0.42));
  root.position.lerpVectors(p.deathFrom, _v, k); root.rotation.set(-1.45 * k, -s * HALF + (1 - k) * p.yaw, 0, 'YXZ'); const w = sin(t * 17) * 0.8 * (t < 2.4 ? 1 : 0.2); r.legL.rotation.x = w; r.legR.rotation.x = -w; r.armL.rotation.x = 1.2 - w; r.armR.rotation.x = 1.2 + w;
}

// ---------------- lights ----------------
const _c = new THREE.Color();
const LIT = [1.55, 1.46, 1.16], DARK = [0.44, 0.4, 0.38];
function shine(lane, i) { const b = lane.lights[i].b1; lane.lamp.tint(i, _c.setRGB(0.16 + 1.15 * b, 0.13 + 1.1 * b, 0.08 + 0.95 * b)); lane.pool.tint(i, _c.setRGB(...LIT.map((v, k) => DARK[k] + (v - DARK[k]) * b))); }
const lit = (x, m) => H.lane && H.mode !== 'wait' && (H.front - x) * H.dir > 0 && !(m && (m.x - x) * H.dir > 6) ? 0 : 1;
function lights(p, dt) {
  const cam = G.camera.position, k = 1 - Math.exp(-4.5 * dt); let near2 = 1;
  for (const l of G.world.lanes.values()) {
    if (l.maze !== G.under || abs(l.z - p.pos.z) > 40) continue; const mine = l === H.lane;
    if (l.lamp) l.lights.forEach((o, i) => {
      const want = (mine ? lit(o.x, H.m) : 1) * (o.tired ? 0.72 + 0.2 * sin(G.time * 1.1 + o.tired) : 1); if (abs(want - o.b1) > 0.004) { o.b1 += (want - o.b1) * k; shine(l, i); }
      // lamps step aside when they would hang in front of you
      const q = clamp((CEIL - p.pos.y - 0.6) / max(0.1, cam.y - p.pos.y - 0.6), 0, 1), dz = l.z - p.pos.z - (cam.z - p.pos.z) * q, dxx = o.x - p.pos.x - (cam.x - p.pos.x) * q, hide = cam.y > CEIL && abs(dxx) < 2.7 && dz > -1.7 && dz < 2.6 || cam.y > CEIL && cam.y < 6 && abs(dxx) < 4 && dz > 0 && l.z < cam.z + 1; const sx = o.sx + ((hide ? 0 : 1) - o.sx) * (1 - Math.exp(-14 * dt)); if (abs(sx - o.sx) > 0.002) { o.sx = sx; o.gone = sx < 0.03; l.lamp.put(i); }
      if (mine && abs(o.x - p.pos.x) < 4) near2 = min(near2, max(o.b1, min(1, abs(l.z - p.pos.z) / 7)));
    });
    if (l.panels && H.lane && abs(l.at - H.lane.at) < 3) for (const c of l.panels) { const want = l.at === H.lane.at + 1 || l.at === H.lane.at - 2 ? 0.34 + 0.66 * lit(c.x, H.m) : 1; c.b1 ??= 1; if (abs(want - c.b1) > 0.004) { c.b1 += (want - c.b1) * k; c.b.tint(c.n, _c.setScalar(c.b1)); } }
    else if (l.panels) for (const c of l.panels) if ((c.b1 ?? 1) < 0.996) { c.b1 += (1 - c.b1) * k; c.b.tint(c.n, _c.setScalar(c.b1)); }
  }
  return near2;
}

// ---------------- walls get out of the camera's way ----------------
// anything between the camera and you sinks into the carpet, down to a ridge that shows where it was
function hides(x, z, p, c) {
  if (z < p.pos.z + 0.12) return false; const d = c.z - p.pos.z; if (d < 0.6) return false; const k = (z - p.pos.z) / d; if (k > 1.08) return false;
  return p.pos.y + 0.1 + (c.y - p.pos.y) * k < TOP + 0.55 && abs(x - p.pos.x - (c.x - p.pos.x) * k) < 5.2 + k * 1.5;
}
function sink(list, z0, p, dt) { const c = G.camera.position; for (const o of list) { if (o.gone) continue; const want = hides(o.x, z0 + (o.z ?? 0), p, c) ? 1 : 0; if (o.low === want) continue; o.low += (want - o.low) * (1 - Math.exp(-13 * dt)); if (abs(o.low - want) < 0.004) o.low = want; o.y = -(TOP - 0.13) * o.low; o.b.put(o.n); } }

// ---------------- every frame ----------------
export function updateBackrooms(dt, wdt, reset) {
  const p = G.player; let s = null; const i = laneOf(p.pos.z);
  if (G.world.segments.some(s => s.laid)) sort(p); else return;
  if (p.falling) return drop(p, dt);
  if (!G.under) {
    if (p.dead || p.rewinding) return; s = G.world.seg(i); const M = s.laid?.[0].M; if (!M || M.state !== 'ahead') return;
    if (s.start === 0) enter(M, p, false); else if (i > s.start) trip(M, p, reset); return;
  }
  const M = G.under, end = -(M.start + END) * LANE;
  if (!p.dead && !p.rewinding) {
    // through a doorway: which one was it?
    const row = near(p, 1).find(l => l.wall && LOOPS.includes(l.at) && M_.z >= l.z && p.pos.z < l.z), door = row && row.cells.find(c => c.loop && !c.gone && abs(c.x - p.pos.x) < 1.2); if (door && M.loops < 2 && p.pos.y < TOP && !p.dive && !p.flying) loop(p, row);
    if (p.pos.z < end - 0.1) return out(p);
    smash(p); unstick(p); p.pos.z = min(p.pos.z, -M.start * LANE + 0.3);
    if (p.looped) p.looped = clamp(p.maxLane - laneOf(p.pos.z), 0, p.looped);
    if (M.landing && p.onGround) { M.landing = false; sfx.carpet(); G.camShake = max(G.camShake, 0.4); dust(p.pos, 14, 0xcdbf90, 3, 0.26); H.mode = 'wait'; H.t = 0.5; H.lane = null; }
    strange(p, dt);
  } else if (p.rewinding && H.m) { drive(null); H.t = 3; }
  haunt(p, dt, wdt); const b = lights(p, dt);
  for (const l of G.world.lanes.values()) if (l.maze === M && l.panels && l.z > p.pos.z - 3 && l.z < G.camera.position.z + 6) sink(l.panels, l.z, p, dt); if (rig) sink(rig.list, 0, p, dt);
  const far = G.camera.position.distanceTo(p.pos); G.scene.fog.near = max(4, far + 3); G.scene.fog.far = far + 33;
  if (!p.dead) hum(0.55 + 0.45 * b, H.mode !== 'wait' ? 0.12 : 0.05);
  M_.z = p.pos.z; M_.x = p.pos.x;
}
// chairs turn to look at you, cakes have been got at, and now and then your footsteps have company
const SAY = { chair: 'THIS CHAIR IS STILL WARM', cake: 'SOMEBODY HAS HAD A SLICE', door: 'THIS DOOR GOES NOWHERE' };
function strange(p, dt) {
  const M = G.under; quietT -= dt;
  for (const l of near(p, 5)) if (l.odd) for (const o of l.odd) {
    const dx = p.pos.x - o.x, dz = p.pos.z - l.z; if (abs(dx) > 14) continue;
    if (o.kind === 'chair') { const w = Math.atan2(-dx, -dz), r = o.mesh.rotation; r.y += Math.atan2(sin(w - r.y), cos(w - r.y)) * (1 - Math.exp(-1.1 * dt)); }
    if (hypot(dx, dz) < 1.5 && quietT < 0 && H.mode === 'wait' && !M.said[o.kind]) { M.said[o.kind] = true; quietT = 4; toast(SAY[o.kind], 1.6); if (o.kind === 'door') sfx.hinge(); }
  }
  const moving = p.onGround && hypot(p.vel.x, p.vel.z) > 2; if (follow > 0) { stepT -= dt; if (stepT < 0) { sfx.follow(); follow--; stepT = follow ? 0.41 : rand(6, 11); } } else if (moving && (stepT -= dt) < 0) { follow = int(4, 7); stepT = 0.2; }
}

// ---------------- on the map ----------------
export function mapWalls(x, l, sx, sy, px) { if (l.maze !== G.under || !l.cells) return; x.fillStyle = '#5e4a1c'; for (const c of l.cells) if (!c.gone && !c.open) x.fillRect(sx(c.x) - CW * px / 2, sy(l.z) - 1.2, CW * px + 0.4, 2.4); for (const s of l.stubs ?? []) if (!s.gone) x.fillRect(sx(s.x) - 1.1, sy(l.z) - s.long * px, 2.2, s.long * px); for (const c of l.cells) if (c.loop) { x.fillStyle = '#c8492c'; x.fillRect(sx(c.x) - 4, sy(l.z) - 1.2, 8, 2.4); } }
