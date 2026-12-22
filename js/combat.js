import * as THREE from 'three';
import { G, LANE, HALF_W, rand, pick, clamp, laneOf, groundAt, toast } from './game.js';
import { sfx, popup, dust, impactStar, sparks, swoosh, afterimage, burst, shockwave, plastic } from './fx.js';
import { launch, breakProp, yankProp, kickBody, throwMesh, bodies } from './physics.js';
import { setFaded } from './bake.js';
import { R, count, struck } from './record.js';
import { newMoon } from './moons.js';

// ======================= score, combos, multiplier =======================
export const C = { points: 0, combo: 0, timer: 0, mult: 1, bestCombo: 0, fury: 0 };
const COMBO_TIME = 2.6;
const MILESTONES = { 5: 'NICE', 10: 'HOP IT', 20: 'TRAFFIC CONTROL', 30: 'UNSTOPPABLE', 50: 'ROAD RAGE', 75: 'INSURANCE NIGHTMARE', 100: 'ABSOLUTE MENACE' };

export function addHit(points, pos, word, { big = false } = {}) {
  if (G.attract || (G.player?.dead && !G.mission)) return; // the title screen doesn't keep score, and it stops when you do
  C.combo++;
  C.timer = COMBO_TIME;
  C.mult = Math.min(G.mission ? 3 : 10, 1 + Math.floor(C.combo / 4));
  const gain = Math.round(points * C.mult * (G.rush > 0 ? 2 : 1));
  charge(0.03 + Math.min(0.05, points / 9000));
  C.points += gain;
  C.bestCombo = Math.max(C.bestCombo, C.combo);
  popup(pos.clone().setY(pos.y + 1.2), `${word} +${gain}`, big || points >= 300 ? 'big' : '');
  if (MILESTONES[C.combo]) { toast(MILESTONES[C.combo], 1.6); sfx.combo(3); if (!G.mission) { setSlow(0.5, 0.3); G.cine = 0.8; } }
  else if (C.combo % 4 === 0) sfx.combo(1);
}
// Fury: every hit fills the bar. When it's full you're unstoppable for a few seconds.
const FURY_TIME = 7;
function charge(k) {
  const p = G.player;
  if (p.has('fury') || p.dead || G.mission) return;
  C.fury = Math.min(1, C.fury + k);
  if (C.fury < 1) return;
  p.buffs.set('fury', FURY_TIME); p.stamina = 1;
  toast('FURY', 1.8); sfx.parry(); sfx.boom(); sfx.combo(3);
  shockwave(p.pos, 11, 0xffc62e); setSlow(0.45, 0.25); G.cine = 0.7; G.camShake = 0.9;
}
export const chainHit = (b, word) => addHit(b.score ?? 100, b.obj.position.clone(), word);
export function progress(lanes) { C.points += 50 * lanes * C.mult; }
export function resetCombat() { Object.assign(C, { points: 0, combo: 0, timer: 0, mult: 1, bestCombo: 0, fury: 0 }); }

export function setSlow(t, scale = 0.25) {
  if (G.attract) return; G.slow = { t, scale }; sfx.slowmo(); }
export function hitstop(t) { G.hitstop = Math.max(G.hitstop ?? 0, t); }

// ======================= hitting a vehicle =======================
const WORDS = ['BONK', 'WHAM', 'YEET', 'KAPOW', 'THWACK', 'NO PARKING', 'RECALLED', 'WHIPLASH', 'LANE CHANGE', 'DENIED', 'SIT DOWN'];
const HEAVY_WORDS = ['OBLITERATED', 'EXPRESS DELIVERY', 'END OF THE LINE', 'HEAVY METAL', 'SCRAPYARD'];
const P = () => G.player;
const facing = () => new THREE.Vector3(-Math.sin(P().yaw), 0, -Math.cos(P().yaw));
const moverPos = (m, l) => new THREE.Vector3(m.x, (m.h ?? 1.4) / 2 + (m.y ?? 0), l.z);

// how: 'spin' (deflects it back down the lane), 'drop' (sends it flying), 'giant', 'tornado'
export function hitVehicle(m, l, how, by) { // by: only for the record, when it wasn't you
  if (m.kind === 'train') {
    if (!P().has('fury')) return 'train';
    how = 'fury'; m.mass = 6; m.hp = 1; m.score = 1000; // fury derails trains
  }
  const p = P(), pos = moverPos(m, l);
  const kicked = !by && (how === 'drop' || p.spinT > 0 || p.has('tornado')), what = by ?? (kicked ? 'kick' : p.slide && !p.has('giant') ? 'slide' : how);
  const power = how === 'spin' && p.has('giant') ? 6 : { spin: 1, drop: 3, giant: 6, tornado: 2, fury: 9 }[how] ?? 1;
  m.dmg = (m.dmg ?? 0) + power;
  const hp = m.hp ?? 1, mass = m.mass ?? 1;
  const away = pos.clone().sub(p.pos).setY(0);
  if (away.lengthSq() < 0.01) away.copy(facing());
  away.normalize();
  impactStar(pos.clone().setY(pos.y + 0.4), how === 'drop' ? 2.6 : 1.8);
  sparks(pos, 14);

  if (m.dmg < hp) {
    // too heavy to launch yet: dent it and shove it back
    m.stopped = 0.6;
    m.x += -Math.sign(l.speed || 1) * (how === 'drop' ? 2 : 1);
    m.mesh.scale.y *= 0.88; m.mesh.scale.x *= 0.96;
    sfx.kick(); sfx.crunch();
    G.camShake = Math.max(G.camShake, 0.35);
    hitstop(0.06);
    p.iframes = Math.max(p.iframes, 0.4); // room to land the next kick
    addHit(30, pos, `DENT ${m.dmg}/${hp}`);
    return 'dent';
  }

  let vel;
  if (how === 'spin') {
    // deflect: send it back the way it came, low and fast, into the cars behind it
    const back = -Math.sign(l.speed || away.x || 1);
    vel = new THREE.Vector3(back * 26 + away.x * 4, 6 + rand(0, 3), away.z * 6).divideScalar(Math.sqrt(mass) * 0.9);
    vel.y = Math.max(vel.y, 5);
  } else if (how === 'drop') {
    const dir = p.dive?.dir ?? facing();
    vel = dir.clone().multiplyScalar(34 / Math.sqrt(mass)).setY(13);
  } else if (how === 'fury') {
    vel = m.kind === 'train' ? new THREE.Vector3(l.speed * 0.5, 14, -13) : away.clone().multiplyScalar(30 / Math.sqrt(mass)).setY(15);
  } else {
    vel = away.clone().multiplyScalar(22 / Math.sqrt(mass)).setY(18);
  }
  const perfect = how === 'spin' && approaching(m, l);
  const b = launch(m, l, { vel, derail: m.kind === 'train', ang: new THREE.Vector3(rand(-9, 9), rand(-9, 9), rand(-9, 9)).multiplyScalar(m.kind === 'train' ? 0.2 : 1), credit: true });
  if (!b) return 'none';
  struck(what, m); if (perfect) count('perfect');
  if (kicked && p.has('giant') && m.kind !== 'train') newMoon(b); // G then K
  const heavy = mass >= 3;
  addHit((m.score ?? 100) * (perfect ? 2 : 1), pos, perfect ? 'PERFECT DEFLECT' : pick(heavy ? HEAVY_WORDS : WORDS), { big: heavy || perfect });
  if (how === 'drop' || heavy) sfx.bigKick(); else sfx.kick();
  G.camShake = Math.max(G.camShake, how === 'drop' ? 0.9 : 0.45);
  hitstop(how === 'drop' ? 0.12 : heavy ? 0.09 : 0.06);
  if (perfect) { sfx.parry(); setSlow(0.35, 0.3); shockwave(p.pos, 3, 0xbff8ff); }
  if ((how === 'drop' && heavy) || (how === 'drop' && C.combo >= 6)) { setSlow(0.9, 0.22); G.cine = 1.1; }
  return 'hit';
}

// In fury nothing standing in the way stops you: street furniture, trees, whole buildings.
export function plough(lane, x) {
  const p = P();
  for (const o of lane.obstacles.filter(o => Math.abs(o.x - x) < o.r + 0.3)) {
    const vel = new THREE.Vector3((o.x - p.pos.x) * 4 + p.vel.x * 0.8, 11, p.vel.z * 1.2 - 4), pr = lane.props.find(q => q.obstacle === o);
    if (pr) { breakProp(pr, lane, vel, true); sfx.kick(); continue; }
    lane.obstacles.splice(lane.obstacles.indexOf(o), 1);
    if (!o.obj) continue;
    const pos = new THREE.Vector3(o.x, 0, lane.z), big = o.r > 1.3, h = new THREE.Box3().setFromObject(o.obj).max.y;
    lane.tall = lane.tall.filter(t => t.obj !== o.obj); setFaded(o.obj, false); o.obj.removeFromParent();
    throwMesh(o.obj, pos, { hx: o.r, hy: h / 2, hz: Math.min(o.r, 1.2), vel, kind: 'prop', mass: big ? 4 : 1, life: 8 });
    addHit(big ? 250 : 60, pos.setY(1.5), pick(big ? ['DEMOLISHED', 'RENOVATED', 'OPEN PLAN'] : ['TIMBER', 'UPROOTED', 'PRUNED']), { big });
    dust(pos.setY(0), big ? 20 : 8); if (big) sfx.boom(); sfx.crunch(); G.camShake = Math.max(G.camShake, big ? 0.7 : 0.3);
  }
}

// is this vehicle about to run you over? (a spin kick at that moment is a perfect deflect)
function approaching(m, l) {
  const p = P();
  const dx = p.pos.x - m.x;
  return Math.sign(dx) === Math.sign(l.speed) && Math.abs(dx) - m.w / 2 < 1.2 && Math.abs(p.pos.z - l.z) < 1.3;
}

// ======================= the moves =======================
// K: spin kick on the ground, dive kick in the air, hold for a tornado
export function kickPress() {
  const p = P();
  if (p.dead || p.rewinding) return;
  G.kHeld = 0;
  if ((!p.onGround && !p.riding) || p.pos.y - groundAt(p.pos.x, p.pos.z) > 0.8 && !p.riding) return dropKick();
  if (p.cd.kick > 0) { if (p.cd.kick < 0.16) p.kickWish = true; return; } // early press: kick as soon as you can
  p.kickWish = false;
  p.spinT = 0.3; p.spinHit = new Set(); p.cd.kick = 0.36;
  sfx.whoosh();
  swoosh(p.rig.root, p.has('fury') ? 0xffb52e : 0xbff8ff, p.has('fury') ? 1.9 : 1);
}

export function dropKick() {
  const p = P();
  if (p.cd.dive > 0 || p.dive) return;
  const f = facing();
  let best = null, bd = 11;
  for (const l of G.world.lanes.values()) {
    if (!l.lethal || Math.abs(l.z - p.pos.z) > 11) continue;
    for (const m of l.movers) {
      if (m.kind === 'train' || m === p.riding?.m) continue;
      const to = moverPos(m, l).sub(p.pos).setY(0);
      const d = to.length();
      const ang = to.normalize().dot(f);
      const score = d - ang * 3; // prefer things in front of you
      if (d < 11 && ang > -0.2 && score < bd) { bd = score; best = { m, l }; }
    }
  }
  const from = p.pos.clone();
  let to, dur;
  if (best) {
    const lead = moverPos(best.m, best.l).add(new THREE.Vector3(best.l.speed * 0.15, 0, 0));
    to = lead; dur = clamp(from.distanceTo(lead) / 30, 0.12, 0.32);
  } else { to = from.clone().addScaledVector(f, 5); to.y = groundAt(to.x, to.z); dur = 0.25; }
  p.riding = null;
  p.dive = { t: 0, dur, from, to, m: best?.m, l: best?.l, dir: to.clone().sub(from).setY(0).normalize() };
  p.cd.dive = 0.6;
  sfx.dash();
  G.speedlines = 0.3;
}

// T: tongue grapple. Vehicles: zip on and ride. Lamp posts: swing over. Small props: yank them to you.
let tongueMesh, tipMesh;
export function tongue() {
  const p = P();
  if (p.dead || p.cd.tongue > 0 || p.tongue) return;
  p.cd.tongue = 0.5;
  const f = facing(), head = p.pos.clone().setY(p.pos.y + 1.1 * p.scale);
  let best = null, bd = 14;
  const consider = (pos, payload) => {
    const to = pos.clone().sub(p.pos).setY(0), d = to.length();
    if (d < 0.8 || d > 14) return;
    const ang = to.normalize().dot(f);
    const score = d * (1.6 - ang);
    if (ang > 0.45 && score < bd) { bd = score; best = { ...payload, pos }; }
  };
  for (const l of G.world.lanes.values()) {
    if (Math.abs(l.z - p.pos.z) > 15) continue;
    if (l.lethal) for (const m of l.movers) if (m.kind !== 'train' && m !== p.riding?.m) consider(moverPos(m, l), { kind: 'vehicle', m, l });
    for (const pr of l.props ?? []) consider(new THREE.Vector3(pr.x, 1, l.z), { kind: pr.type === 'lamp' ? 'lamp' : 'prop', pr, l });
  }
  for (const b of bodies) if (b.state === 'wreck' && b.kind === 'vehicle') consider(b.obj.position.clone(), { kind: 'wreck', b });
  p.tongue = { t: 0, target: best, head, miss: !best, phase: 'out', len: 0 };
  sfx.thwip();
}

function tonguePoint(tg) {
  const t = tg.target;
  if (!t) return null;
  if (t.kind === 'vehicle') return moverPos(t.m, t.l).setY(t.m.h * 0.8 + (t.m.y ?? 0));
  if (t.kind === 'wreck') return t.b.obj.position.clone();
  return t.pos;
}

// Shift: quick dash with invincibility frames
export function dash() {
  const p = P();
  if (p.dead || p.cd.dash > 0 || p.riding) return;
  const ix = (G.keys.has('ArrowRight') ? 1 : 0) - (G.keys.has('ArrowLeft') ? 1 : 0);
  const iz = (G.keys.has('ArrowDown') ? 1 : 0) - (G.keys.has('ArrowUp') ? 1 : 0);
  const dir = ix || iz ? new THREE.Vector3(ix, 0, iz).normalize() : facing();
  p.dashT = 0.16; p.dashDir = dir; p.iframes = 0.28; p.cd.dash = 0.55;
  sfx.dash();
  G.speedlines = 0.2;
}

// ======================= riding a vehicle (after a tongue zip) =======================
export function rideUpdate(p, dt) {
  const { m, l } = p.riding;
  if (!l.movers.includes(m) || p.dead) { p.riding = null; p.vy = 6; p.onGround = false; return false; }
  const ix = (G.keys.has('ArrowRight') ? 1 : 0) - (G.keys.has('ArrowLeft') ? 1 : 0);
  p.riding.off = clamp(p.riding.off + ix * 5 * dt, -m.w / 2 + 0.3, m.w / 2 - 0.3);
  p.pos.set(m.x + p.riding.off, m.h * m.mesh.scale.y + (m.y ?? 0), l.z);
  p.vel.set(l.speed * G.worldScale, 0, 0);
  p.onGround = true;
  const hopZ = G.keys.has('ArrowUp') ? -1 : G.keys.has('ArrowDown') ? 1 : 0;
  if (hopZ || Math.abs(p.pos.x) > HALF_W + 1) {
    // hop off toward the next lane (or back toward the middle if it's driving away with you)
    p.riding = null; p.vy = 9; p.onGround = false; p.grace = 0.35;
    p.vel.set(Math.abs(p.pos.x) > HALF_W + 1 ? -Math.sign(p.pos.x) * 8 : 0, 0, hopZ * 7);
    p.carry = 0.3;
    sfx.jump();
    return false;
  }
  return true;
}
export function rideJump(p) { p.riding = null; p.vy = 12; p.onGround = false; p.grace = 0.35; sfx.jump(); }

// ======================= per-frame =======================
let afterT = 0;
export function updateCombat(dt) {
  const p = P();
  if (!p) return;
  C.timer -= dt;
  if (C.timer <= 0 && C.combo > 0) {
    if (C.combo >= 3) { toast(`${C.combo} HIT COMBO`, 1.4); sfx.combo(2); }
    C.combo = 0; C.mult = 1;
  }
  for (const k in p.cd) p.cd[k] -= dt;
  if (p.kickWish && p.cd.kick <= 0 && !p.dead) { const held = G.kHeld; kickPress(); G.kHeld = held; }
  if (G.kHeld !== undefined && G.keys.has('k')) {
    G.kHeld += dt;
    // the tornado burns stamina, and stops when you run dry
    if (G.kHeld > 0.45 && !p.dead && p.stamina > 0.01) {
      p.stamina = Math.max(0, p.stamina - dt * 0.55);
      if ((p.tornadoT = (p.tornadoT ?? 0) - dt) <= 0) { p.tornadoT = 0.3; p.spinHit = new Set(); }
      p.buffs.set('tornado', 0.15);
      if (p.stamina <= 0.01) { G.kHeld = undefined; toast('DIZZY'); }
      if (!p.tornadoAnnounced) { p.tornadoAnnounced = true; toast('TORNADO'); sfx.whoosh(); } }
  } else p.tornadoAnnounced = false;
  if (p.dead) { clearTongue(); return; }
  const r = p.rig;

  // ---- spin kick ----
  if (p.spinT > 0) {
    p.spinT -= dt;
    const k = 1 - p.spinT / 0.3;
    r.model.rotation.y = k * Math.PI * 4;
    r.legR.rotation.set(0, 0, 1.55); r.legL.rotation.set(0, 0, -0.3);
    r.armL.rotation.set(0, 0, -1.3); r.armR.rotation.set(0, 0, 1.3);
    spinHits(p, 1.5 * p.scale * (p.has('fury') ? 2 : 1), p.has('fury') ? 'fury' : 'spin');
  }
  // ---- tornado (hold K) ----
  if (p.has('tornado')) {
    r.model.rotation.y = G.time * 30;
    r.armL.rotation.set(0, 0, -1.5); r.armR.rotation.set(0, 0, 1.5);
    for (let i = 0; i < 2; i++) { const a = rand(0, 6.3), rr = rand(0.6, 2.2); burst(p.pos.clone().add(new THREE.Vector3(Math.cos(a) * rr, rand(0, 3), Math.sin(a) * rr)), { count: 1, color: 0xc8c8d0, speed: 2, up: 3, gravity: 2, life: 0.5, size: 0.25 }); }
    spinHits(p, 3.5, 'tornado');
  }
  // ---- dive kick ----
  if (p.dive) {
    const d = p.dive;
    d.t += dt;
    if (d.m && d.l.movers.includes(d.m)) d.to.copy(moverPos(d.m, d.l));
    const k = Math.min(1, d.t / d.dur);
    p.pos.lerpVectors(d.from, d.to, k);
    p.pos.y = d.from.y + Math.sin(k * Math.PI) * 1.2 + (d.to.y - d.from.y) * k;
    d.dir = d.to.clone().sub(d.from).setY(0).normalize();
    p.yaw = Math.atan2(-d.dir.x, -d.dir.z);
    r.root.position.copy(p.pos); r.root.rotation.set(0, p.yaw, 0);
    // flying kick: leaning back, one leg locked out in front, the other tucked, arms flung wide
    const J = r.limbs, way = J?.back ? 1 : -1, back = 0.75;
    r.model.rotation.x = back;
    r.legL.rotation.set(1.5 - back - (J?.tilt ?? 0), 0, 0); r.legR.rotation.set((way < 0 ? 1.45 : 0.2) - back - (J?.tilt ?? 0), 0, 0);
    if (J) { r.kneeL.rotation.x = 0; r.ankleL.rotation.x = J.tilt + J.knee + J.ankle + 0.1; r.kneeR.rotation.x = way * 1.9; r.ankleR.rotation.x = J.tilt + J.knee + J.ankle - 0.5; }
    r.armL.rotation.set(-0.7, 0, -1.2); r.armR.rotation.set(0.5, 0, 1.3);
    afterT -= dt; if (afterT <= 0) { afterT = 0.025; afterimage(r.root, 0xffe07a); }
    if (k >= 1) {
      if (d.m && d.l.movers.includes(d.m)) {
        hitVehicle(d.m, d.l, 'drop');
        p.vy = 9; p.vel.copy(d.dir).multiplyScalar(-5); p.carry = 0.35;
        shockwave(p.pos, 3.5, 0xffe07a);
      } else { sfx.thud(); shockwave(p.pos, 3, 0xffffff); spinHits(p, 1.8, 'spin'); }
      p.onGround = false; p.iframes = Math.max(p.iframes, 0.25);
      p.dive = null;
    }
  }
  // ---- fury: gold trail, and running into things is enough ----
  if (p.has('fury')) {
    C.fury = p.buffs.get('fury') / FURY_TIME;
    burst(p.pos.clone().setY(p.pos.y + rand(0.2, 1.4)), { count: 1, color: [0xffe27a, 0xff9a2e], glowy: true, speed: 1.4, up: 2, gravity: 2, size: 0.09, life: 0.5 });
    p.furyT = (p.furyT ?? 0) - dt; if (p.furyT <= 0) { p.furyT = 0.06; afterimage(r.root, 0xffb52e); }
    p.furyWas = true;
  } else if (p.furyWas) { p.furyWas = false; C.fury = 0; p.grace = Math.max(p.grace, 0.8); toast('PHEW'); }
  // ---- dash afterimages ----
  if (p.dashT > 0) { afterT -= dt; if (afterT <= 0) { afterT = 0.03; afterimage(r.root, 0x7ff0ff); } }

  updateTongue(p, dt);
  // angry eyebrows while fighting
  if (p.dive || p.spinT > 0) r.tails?.forEach((t, i) => { t.rotation.x = -1.7 + Math.sin(G.time * 30 + i) * 0.3; });
  const fighting = p.spinT > 0 || p.dive || p.has('tornado') || p.tongue;
  r.brows?.forEach((b, i) => { b.rotation.z = Math.PI / 2 + (i ? -1 : 1) * (fighting ? 0.5 : 0.05); b.position.y = b.userData.y - (fighting ? 0.03 : 0); });
}

function spinHits(p, reach, how) {
  for (const l of G.world.lanes.values()) {
    if (Math.abs(l.z - p.pos.z) > reach + 1.5) continue;
    if (l.lethal) for (const m of [...l.movers]) {
      if (m === p.riding?.m || p.spinHit?.has(m)) continue;
      const dx = Math.max(0, Math.abs(p.pos.x - m.x) - m.w / 2), dz = Math.max(0, Math.abs(p.pos.z - l.z) - (m.d ?? 1.6) / 2);
      if (dx * dx + dz * dz > reach * reach || p.pos.y - (m.y ?? 0) > (m.h ?? 1.4) + 1.5) continue;
      p.spinHit?.add(m);
      if (hitVehicle(m, l, how) === 'train') { R.trainKick = 1; p.die('train', m, l); return; }
    }
    for (const pr of [...(l.props ?? [])]) {
      if (Math.hypot(pr.x - p.pos.x, l.z - p.pos.z) < reach + pr.hx) {
        breakProp(pr, l, new THREE.Vector3(pr.x - p.pos.x, 0, l.z - p.pos.z).normalize().multiplyScalar(14), true);
        sfx.kick();
      }
    }
  }
  // kick loose wrecks and yanked props back into traffic
  for (const b of bodies) {
    if (b.noCollide || b.state === 'husk' || p.spinHit?.has(b) || b.grace > 0) continue;
    const to = b.obj.position.clone().sub(p.pos).setY(0);
    if (to.length() > reach + Math.max(b.hx, b.hz) * 0.6) continue;
    p.spinHit?.add(b);
    to.normalize();
    const lane = G.world.lane(laneOf(b.obj.position.z));
    const along = lane?.lethal ? -Math.sign(lane.speed) : to.x || 1;
    kickBody(b, new THREE.Vector3(along * 18 + to.x * 6, 9, to.z * 10 - 4).divideScalar(Math.sqrt(b.mass)));
    sfx.kick(); impactStar(b.obj.position.clone(), 1.6); hitstop(0.05);
    addHit(b.kind === 'vehicle' ? 80 : 40, b.obj.position.clone(), b.yanked ? 'SPECIAL DELIVERY' : 'RETURN TO SENDER');
  }
}

function updateTongue(p, dt) {
  const tg = p.tongue;
  if (!tg) { clearTongue(); return; }
  if (!tongueMesh) {
    tongueMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1, 8).translate(0, 0.5, 0).rotateX(Math.PI / 2), plastic(0xff5a8a));
    tipMesh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), plastic(0xff3a7a));
  }
  if (!tongueMesh.parent) G.scene.add(tongueMesh, tipMesh);
  tg.t += dt;
  const head = p.pos.clone().setY(p.pos.y + 1.0 * p.scale).addScaledVector(new THREE.Vector3(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)), 0.35);
  const goal = tonguePoint(tg) ?? head.clone().addScaledVector(new THREE.Vector3(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)), 10);
  const dist = head.distanceTo(goal);
  if (tg.phase === 'out') {
    tg.len = Math.min(dist, tg.len + dt * 80);
    if (tg.len >= dist - 0.01) {
      const t = tg.target;
      if (!t) tg.phase = 'in';
      else if (t.kind === 'vehicle' || t.kind === 'lamp' || t.kind === 'wreck') { tg.phase = 'zip'; tg.from = p.pos.clone(); tg.zt = 0; sfx.slurp(); }
      else { yankProp(t.pr, t.l, p.pos.clone().add(new THREE.Vector3(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)).multiplyScalar(1.5))); tg.phase = 'in'; sfx.slurp(); popup(t.pos.clone(), 'COME HERE, YOU'); }
    }
  } else if (tg.phase === 'zip') {
    tg.zt += dt;
    const k = Math.min(1, tg.zt / 0.18);
    const t = tg.target;
    let land;
    if (t.kind === 'vehicle') land = moverPos(t.m, t.l).setY(t.m.h + (t.m.y ?? 0));
    else if (t.kind === 'lamp') land = new THREE.Vector3(t.pr.x + (p.pos.x < t.pr.x ? -0.9 : 0.9), 0, t.l.z);
    else land = t.b.obj.position.clone().setY(t.b.obj.position.y + t.b.hy);
    p.pos.lerpVectors(tg.from, land, k);
    p.pos.y += Math.sin(k * Math.PI) * 1.5;
    p.iframes = Math.max(p.iframes, 0.1);
    tg.len = head.distanceTo(goal) * (1 - k);
    if (k >= 1) {
      if (t.kind === 'vehicle' && t.l.movers.includes(t.m)) { p.riding = { m: t.m, l: t.l, off: 0 }; addHit(50, land, 'FREE RIDE'); }
      else if (t.kind === 'wreck') { p.vy = 10; p.onGround = false; }
      p.tongue = null; clearTongue(); return;
    }
  } else {
    tg.len -= dt * 90;
    if (tg.len <= 0) { p.tongue = null; clearTongue(); return; }
  }
  const dir = goal.clone().sub(head).normalize();
  tongueMesh.position.copy(head);
  tongueMesh.lookAt(head.clone().add(dir));
  tongueMesh.scale.set(1, 1, Math.max(0.01, tg.len));
  tipMesh.position.copy(head).addScaledVector(dir, tg.len);
}
function clearTongue() { if (tongueMesh?.parent) { G.scene.remove(tongueMesh, tipMesh); } }
