import * as THREE from 'three';
import { G, LANE, rand, pick, laneOf, groundAt } from './game.js';
import { plastic, burst, dust, sfx, sfxAt, popup } from './fx.js';
import { at, group, ball, tube, block, slab, weld, MATTE, GLOSS, PAINT } from './kit.js';
import { bake, cloneVariant } from './bake.js';
import { makeCharacter } from './characters.js';
import { throwMesh, bodies } from './physics.js';
import { seated, solve } from './rides.js';
import { R, count } from './record.js';

// One of your clones dies, the others stop, come over, and carry it across the road. In step, heads down.
// Then they are crossing a road, slowly, in a game about traffic.
const { sin, cos, PI, max, min, abs } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), S = 0.8, LONG = 1.2, TALL = 0.27, STEP = 0.6, SWING = 0.27;
const ease = k => k * k * (3 - 2 * k), clamp01 = k => max(0, min(1, k));
let F = null, lastAt = -99, held = 0;
export const mourning = () => !!F && F.phase !== 'after';

// ---------- the coffin: a proper one, only tiny ----------
const OUTLINE = [[-0.62, -0.5], [0.62, -0.5], [1, -0.2], [0.68, 0.5], [-0.68, 0.5], [-1, -0.2]]; // half width, along
const plank = (grow, y0, h, mat) => { const s = new THREE.Shape(); OUTLINE.forEach(([x, z], i) => s[i ? 'lineTo' : 'moveTo'](x * (0.2 + grow), -z * (LONG + grow * 2))); s.closePath(); const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }).rotateX(-PI / 2), mat); m.position.y = y0; return m; };
function coffinModel() {
  const oak = plastic(0x5e3a22, { roughness: 0.5 }), dark = plastic(0x3e2415, { roughness: 0.55 }), g = new THREE.Group();
  g.add(plank(0, 0.012, TALL - 0.08, oak), plank(0.022, 0, 0.02, dark), plank(0.022, TALL - 0.06, 0.03, dark), plank(-0.045, TALL - 0.02, 0.012, oak));
  const kit = group(at(slab(0.03, 0.012, 0.3, 0xd8b048, PAINT, 0.004), 0, TALL + 0.01, -0.12), at(slab(0.15, 0.012, 0.03, 0xd8b048, PAINT, 0.004), 0, TALL + 0.01, -0.18));
  for (const x of [-1, 1]) for (const z of [-0.2, 0.22]) kit.add(at(tube(0.014, 0.014, 0.17, 0xd8b048, PAINT, 8), x * 0.205, TALL * 0.5, z, PI / 2), at(ball(0.02, 0xd8b048, PAINT, 8, 6), x * 0.2, TALL * 0.5, z - 0.085), at(ball(0.02, 0xd8b048, PAINT, 8, 6), x * 0.2, TALL * 0.5, z + 0.085));
  for (let i = 0; i < 11; i++) { const a = i / 11 * PI * 2; kit.add(at(ball(0.035, i % 3 ? 0xf4efe2 : 0xc8322a, MATTE, 8, 6), sin(a) * 0.095, TALL + 0.03, 0.2 + cos(a) * 0.095)); } // the family sent flowers. It is all family
  g.add(kit); return bake(g);
}
const coffin = () => cloneVariant('coffin', 1, coffinModel);
const stone = () => cloneVariant('tiny stone', 1, () => weld(group(at(slab(0.42, 0.6, 0.14, 0x9a9aa8, MATTE, 0.06), 0, 0.3, 0), at(block(0.05, 0.26, 0.02, 0x55555e), 0, 0.36, 0.08), at(block(0.16, 0.05, 0.02, 0x55555e), 0, 0.41, 0.08))));
export function warmFuneral() { return group(coffin(), stone()); }

// ---------- how this body carries things ----------
const fits = new Map(), v = V(), m4 = new THREE.Matrix4();
function fitOf(rig) {
  if (fits.has(rig.name)) return fits.get(rig.name);
  const B = seated(rig); if (!B || !rig.elbowL) { fits.set(rig.name, null); return null; }
  rig.root.updateMatrixWorld(true); const inv = rig.model.matrixWorld.clone().invert(), sy = (B.arms[0].y + B.arms[1].y) / 2;
  let head = 0; // how wide the head is beside the coffin
  rig.head.traverse(o => { if (!o.isMesh || o.userData.fuzz) return; const p = o.geometry.attributes.position, step = max(1, Math.floor(p.count / 900)); m4.multiplyMatrices(inv, o.matrixWorld); for (let i = 0; i < p.count; i += step) { v.fromBufferAttribute(p, i).applyMatrix4(m4); if (v.y > sy - 0.05 && v.y < sy + 0.4) head = max(head, abs(v.x)); } });
  let body = 0, front = -0.12; for (const p of B.body) { body = max(body, abs(p.x)); if (abs(p.y - (sy - B.A * 0.5)) < 0.12 && abs(p.x) < 0.15) front = min(front, p.z); }
  const f = { B, sy, sx: B.sx, body, front }; // side by side: heads clear of the wood, hips clear of each other
  f.half = 0.2; f.dx = max(f.half + head * S + 0.015, body * S + 0.03, f.half + 0.12); f.half = min(0.34, max(0.18, f.dx - head * S - 0.015));
  f.y = sy * S + 0.05; f.stride = max(0.2, 2 * B.L * S * sin(SWING)); // very short legs slide a little
  f.gap = max(0.5, min(0.75, (B.heel - B.toe) * S + 0.12)); // between the front pair and the back pair
  fits.set(rig.name, f); return f;
}

// ---------- who, and where ----------
function site(from, to, x) {
  const open = (l, x) => l && !l.water && !l.plan?.s && !l.obstacles.some(o => abs(o.x - x) < o.r + 1.1);
  const ok = [];
  for (let i = from; i <= to; i++) {
    const a = G.world.lane(i), b = G.world.lane(i + 1), c = G.world.lane(i - 1);
    if (a?.type === 'ground' && b?.lethal && !b.plan?.s && !a.gate && open(a, x) && c && !c.water && !c.plan?.s) ok.push(a);
  }
  return ok;
}
const poof = p => burst(p.clone().setY(p.y + 0.8), { color: 0xffffff, count: 9, speed: 3 });

function begin(lane, x, rigs, own) {
  const kin = rigs[0], species = G.player.species; const fit = fitOf(kin); if (!fit) return false;
  const z0 = lane.z - 0.3, ground = groundAt(x, z0), slots = [[-fit.dx, -fit.gap / 2], [fit.dx, -fit.gap / 2], [-fit.dx, fit.gap / 2], [fit.dx, fit.gap / 2], [-0.42, fit.gap / 2 + 1.05], [0.46, fit.gap / 2 + 1.2], [0.02, fit.gap / 2 + 1.95]];
  F = { phase: 'gather', t: 0, own, fit, x, z: z0, z0, lane, ground, party: [], box: null, step: 0, note: -1, name: kin.species ?? species, need: max(6, min(7, rigs.length)), slots, hit: false, look: 0 };
  rigs.sort((a, b) => a.root.position.distanceToSquared(v.set(x, 0, z0)) - b.root.position.distanceToSquared(v)).slice(0, 7).forEach(r => join(r));
  lastAt = G.time; count('funerals'); return true;
}
function join(rig, fresh) {
  const [dx, dz] = F.slots[F.party.length]; rig.mourning = true;
  const from = rig.root.position.clone(), to = V(F.x + dx, F.ground, F.z0 + dz);
  if (fresh || from.distanceTo(to) > 20) { if (!fresh) poof(from); from.copy(to).add(V(rand(-1, 1), 0, rand(0.6, 1.6))); rig.root.position.copy(from); poof(from); }
  rig.flex?.(0, 0, false);
  rig.legL.rotation.x = rig.legR.rotation.x = 0; // it was running a moment ago
  F.party.push({ rig, fresh, dx, dz, from, to, bears: F.party.length < 4, ph: rand(0, 6), rest: { L: rig.legL.rotation.clone(), R: rig.legR.rotation.clone() } });
}

// a clone has just died at pos; the rest are still running about
export function funeralFor(pos, clones) {
  const p = G.player; if (F || p.dead || G.mission || G.attract || G.freeze > 0 || clones.length < 2 || G.time - lastAt < 9 || Math.random() > (R.funerals ? 0.55 : 0.9)) return;
  const here = laneOf(p.pos.z), side = pos.x < p.pos.x ? -1 : 1;
  const ahead = p.vel.z < -2 ? 5 : 0; // where you will be when it starts
  for (const s of [side, -side]) for (const far of [3.8, 4.8, 6]) { // to one side of you, a little way ahead
    const x = p.pos.x + s * far, ok = site(here, here + 9, x); if (!ok.length) continue;
    const lane = ok.sort((a, b) => abs(a.i - here - ahead) - abs(b.i - here - ahead))[0], rigs = clones.slice(0, 7);
    if (begin(lane, x, rigs, false)) for (const r of rigs) clones.splice(clones.indexOf(r), 1);
    return;
  }
}
// or it is you. Returns true if there is going to be one.
export function yourFuneral(clones) {
  const p = G.player; if (F || G.mission || clones.length < 2 || Math.random() > 0.8) return false;
  const here = laneOf(p.pos.z);
  for (const dx of [-1.6, -3, 0, -4.4]) { const ok = site(here - 1, here + 5, p.pos.x + dx); if (!ok.length) continue;
    const rigs = clones.slice(0, 7), lane = ok.sort((a, b) => abs(a.i - here - 2) - abs(b.i - here - 2))[0];
    if (begin(lane, p.pos.x + dx, rigs, true)) { for (const r of rigs) clones.splice(clones.indexOf(r), 1); R.own = { hit: false }; return true; }
    return false;
  }
  return false;
}

// ---------- posing ----------
const palm = V(), hand = V(), pole = V(), q = new THREE.Quaternion();
function reach(rig, i, world, w = 1) { // put one palm on a point in the world
  const B = F.fit.B, arm = i ? rig.armR : rig.armL, el = i ? rig.elbowR : rig.elbowL, k = i ? 1 : -1;
  arm.parent.updateWorldMatrix(true, false); arm.parent.worldToLocal(hand.copy(world)); if (B.winged) pole.set(k * 0.4, 0.8, 0.5); else pole.set(k * 0.6, -0.8, 0.2);
  solve(arm, el, B.up, B.palm, B.winged ? -1 : 1, hand, pole.normalize(), w);
}
function stand(m, dt) {
  const r = m.rig; r.flex?.(0, 0, false); r.model.rotation.set(0, 0, 0); r.model.position.set(0, -0.03 - sin(G.time * 3) * 0.015, 0);
  r.legL.rotation.copy(m.rest.L); r.legR.rotation.copy(m.rest.R); r.armL.rotation.set(r.armBase, 0, 0); r.armR.rotation.set(r.armBase, 0, 0); r.head.rotation.x = m.bears ? -0.22 : -0.5; if (!m.bears) r.head.rotation.y *= 0.15;
}
// one slow step: k runs 0 to 1, the odd ones lead with the left
function pace(m, k, odd) {
  const r = m.rig, a = SWING * (1 - 2 * k), dir = F.fit.B.back ? -1 : 1;
  for (const [hip, knee, ankle, lead] of [[r.legL, r.kneeL, r.ankleL, odd], [r.legR, r.kneeR, r.ankleR, !odd]]) {
    if (!knee) { hip.rotation.x = lead ? -a : a; continue; }
    const turn = lead ? -a : a, lift = lead ? sin(k * PI) * 0.55 : 0; hip.rotation.x += turn + dir * lift * 0.6; knee.rotation.x -= dir * lift; ankle.rotation.x += -turn + dir * lift * 0.4;
  }
  if (r.ankleL) { // the lower foot is the one on the ground
    r.root.updateMatrixWorld(true); const low = min(r.ankleL.getWorldPosition(palm).y, r.ankleR.getWorldPosition(palm).y) - r.root.position.y;
    if (m.sole !== undefined) r.model.position.y += (m.sole - low) / S;
  } else r.model.position.y -= F.fit.B.L * (1 - cos(a));
  r.model.rotation.z = (odd ? 1 : -1) * sin(k * PI) * 0.03;
}
// how high the ankle is when both feet are flat on the floor
function soleOf(r) { if (!r.ankleL) return 0; r.root.updateMatrixWorld(true); return min(r.ankleL.getWorldPosition(palm).y, r.ankleR.getWorldPosition(palm).y) - r.root.position.y; }
function trot(m, t) { const r = m.rig, s = sin(t * 17 + m.ph); r.flex?.(t * 17 + m.ph, 0.8, false); r.legL.rotation.x = s; r.legR.rotation.x = -s; r.armL.rotation.set(-s, 0, 0); r.armR.rotation.set(s, 0, 0); }

function carry(w) { // inner hand under the coffin, outer hand on the heart
  const f = F.fit, box = F.box;
  for (const m of F.party) {
    const inner = m.dx < 0 ? 1 : 0, k = m.dx < 0 ? -1 : 1, r = m.rig;
    if (m.bears) {
      palm.set(k * (f.half - 0.02), 0.03, m.dz * 0.9); reach(r, inner, box.localToWorld(palm), w);
      r.root.localToWorld(palm.set(k * -0.05, f.sy - f.B.A * 0.4, f.front - 0.04)); reach(r, 1 - inner, palm, w);
    } else for (const i of [0, 1]) { r.root.localToWorld(palm.set(i ? 0.035 : -0.035, f.sy - f.B.A * 0.62, f.front - 0.07)); reach(r, i, palm, w); }
  }
}

// ---------- the inevitable ----------
function runDown(mover, lane) {
  const f = F, dir = lane.dir, quiet = f.own; f.hit = true; f.phase = 'after'; f.t = 0; count('funeralsHit'); if (R.own && quiet) R.own.hit = true;
  const spot = V(f.x, 1, f.z), snd = sfxAt(spot);
  if (quiet) { sfx.whoosh(); sfx.stamp(); } else { snd.honk(); snd.splat(); snd.bigKick(); }
  G.camShake = max(G.camShake, 0.3); popup(spot.clone().setY(1.6), pick(['the moment has passed', 'sorry for your losses', 'and again', 'they would have wanted this']));
  const fly = (o, h, vel, life) => { const p = o.position.clone(); const b = throwMesh(o, p, { hx: 0.25, hy: h / 2, hz: 0.25, vel, ang: V(rand(-8, 8), rand(-5, 5), -dir * rand(4, 9)), kind: 'mourner', noCollide: true, life }); b.grace = 0.1; return b; };
  for (const m of f.party) {
    if (!m.bears && m.rig.root.position.z > lane.z + 1.5) continue; // not in the road yet
    m.gone = true; const r = m.rig; r.root.position.y = f.ground;
    fly(r.root, r.height * S, V(dir * rand(7, 13), rand(9, 14), rand(-5, 3)), 3.2).limbs = [r.armL, r.armR, r.legL, r.legR];
    burst(m.to.clone().set(r.root.position.x, 1, r.root.position.z), { color: 0xffffff, count: 6, speed: 4 });
  }
  if (R.own && quiet) R.own.left = f.party.filter(m => !m.gone && !m.fresh).length;
  fly(f.box, TALL, V(dir * 4, 17, -2), 4.5); f.box = null; f.dead = f.party.filter(m => m.gone).length; f.stones = [];
  mover.stopped = max(mover.stopped ?? 0, 0.12);
}

export function updateFuneral(dt) {
  if (!F) return;
  const f = F, p = G.player; f.t += dt;
  if (!G.world.lanes.has(f.lane.i)) return endFuneral(); // left a long way behind
  if (f.phase === 'gather') {
    if (f.party.length < f.need && f.t > 0.1 * (f.party.length - 1)) join(at80(makeCharacter(f.name)), true); // distant relatives. One a frame: they take a moment to build
    const T = 1.25; let all = f.party.length >= f.need;
    for (const m of f.party) {
      m.t = (m.t ?? 0) + dt; const k = clamp01(m.t / T), r = m.rig; r.root.position.lerpVectors(m.from, m.to, ease(k)).setY(groundAt(r.root.position.x, r.root.position.z));
      const d = V().subVectors(m.to, m.from), face = Math.atan2(-d.x, -d.z), turn = ease(clamp01((k - 0.75) / 0.25)); r.root.rotation.set(0, Math.atan2(sin(face), cos(face)) * (1 - turn), 0);
      if (k < 1) { trot(m, f.t); all = false; } else stand(m, dt);
    }
    if (!f.box && f.t > 0.55) { f.box = coffin(); f.box.scale.x = f.fit.half / 0.2; f.box.position.set(f.x, f.ground + 0.02, f.z0); G.scene.add(f.box); poof(f.box.position); }
    if (all) { f.phase = 'lift'; f.t = 0; popup(V(f.x, 2.1, f.z0), 'a moment of silence'); }
    return;
  }
  if (f.phase === 'lift') {
    const k = ease(clamp01(f.t / 0.75)); for (const m of f.party) { stand(m, dt); if (m.bears) { m.rig.model.rotation.x = -0.45 * sin(k * PI); } }
    f.box.position.y = f.ground + 0.02 + (f.fit.y - 0.02) * k; carry(clamp01(f.t / 0.3));
    if (f.t > 1.05) { f.phase = 'march'; f.t = 0; }
    return;
  }
  if (f.phase === 'march') {
    if (G.freeze > 0) { f.t -= dt; return; }
    const n = Math.floor(f.t / STEP), k = ease(clamp01((f.t / STEP - n) / 0.72)); // step, and pause
    if (n !== f.note) { f.note = n; if (!f.own) sfxAt(f.box.position).dirge(n); }
    f.z = f.z0 - (n + k) * f.fit.stride;
    for (const m of f.party) { stand(m, dt); m.sole ??= soleOf(m.rig); m.rig.root.position.set(f.x + m.dx, groundAt(f.x + m.dx, f.z + m.dz), f.z + m.dz); m.rig.root.rotation.y = 0; pace(m, k, n % 2 === 0); }
    f.box.position.set(f.x, f.ground + f.fit.y + sin(k * PI) * 0.018, f.z); f.box.rotation.z = (n % 2 ? 1 : -1) * sin(k * PI) * 0.03; carry(1);
    for (let i = f.lane.i + 1; i < f.lane.i + 9; i++) {
      const l = G.world.lane(i); if (!l || l.type === 'ground' || l.water) { if (f.z < f.lane.z - 2 && laneOf(f.z) >= i) return done(); break; }
      if (!l.lethal || abs(l.z - f.z) > 1.35) continue;
      const near = l.movers.filter(m => (f.x - m.x) * l.dir > -m.w / 2 - 0.2).sort((a, b) => abs(a.x - f.x) - abs(b.x - f.x))[0], in1 = abs(l.z - f.z) < 0.85;
      if (!near) continue;
      const gap = abs(near.x - f.x) - near.w / 2;
      if (in1 && gap < f.fit.dx + 0.35) return runDown(near, l);
      if (in1 && gap < 22 && near.kind !== 'train' && !(near.stopped > 0)) near.speedMul = max(near.speedMul ?? 1, 1.7); // nobody slows down for these things
    }
    return;
  }
  // after: whoever is left has a think about it, then the stones
  for (const m of f.party) if (!m.gone) {
    if (f.t < 1.1) { stand(m, dt); m.rig.head.rotation.x = -0.5 + clamp01(f.t * 3) * 0.6; if (f.t > 0.5) m.rig.head.rotation.y = sin(f.t * 9 + m.ph) * 0.5; reach2(m); }
    else { trot(m, f.t); m.rig.root.rotation.y = PI + (m.dx > 0 ? 0.5 : -0.5); m.rig.root.position.z += dt * 6; m.rig.root.position.x += (m.dx > 0 ? 1 : -1) * dt * 3; if (f.t > 2.1) { poof(m.rig.root.position); G.scene.remove(m.rig.root); m.gone = true; } }
  }
  if (f.stones.length < f.dead && f.t > 0.9 + f.stones.length * 0.14) { const s = stone(), i = f.stones.length; s.position.set(f.x + (i - (f.dead - 1) / 2) * 0.62, f.ground, f.z0 + 0.25); s.rotation.set(rand(-0.08, 0.08), rand(-0.2, 0.2), rand(-0.08, 0.08)); G.scene.add(s); f.stones.push(s); dust(s.position, 3, 0xc8bfa8, 1, 0.16); if (!f.own) sfxAt(s.position).land(); }
  for (const s of f.stones) s.scale.y = min(1, (s.scale.y === 1 && !s.up ? (s.up = true, 0.1) : s.scale.y + dt * 6));
  if (f.t > 14) endFuneral();
}
const at80 = r => { r.root.scale.setScalar(S); G.scene.add(r.root); if (r.pet) r.pet = null; return r; };
const reach2 = m => { const f = F.fit; for (const i of [0, 1]) { m.rig.root.localToWorld(palm.set(i ? 0.035 : -0.035, f.sy - f.B.A * 0.62, f.front - 0.07)); reach(m.rig, i, palm, 1); } };
// they made it. Nobody was ready for that
function done() { const f = F; f.phase = 'after'; f.t = 0; f.dead = 1; f.stones = []; popup(V(f.x, 2.1, f.z), 'they made it?'); if (f.box) { poof(f.box.position); G.scene.remove(f.box); f.box = null; } for (const m of f.party) m.bears = false; }
export function endFuneral() {
  if (!F) return; for (const m of F.party) if (!m.gone) G.scene.remove(m.rig.root); if (F.box) G.scene.remove(F.box); for (const s of F.stones ?? []) G.scene.remove(s); F = null;
}
// C, then X: the funeral goes up as well
export function takeMourners() { if (!mourning()) return []; const rigs = F.party.map(m => m.rig); if (F.box) G.scene.remove(F.box); F = null; return rigs; }
export function resetFuneral() { endFuneral(); lastAt = -99; }
export const funeralNow = () => F; // for testing
