import * as THREE from 'three';
import { G, LANE, rand, pick, laneOf } from './game.js';
import { plastic, charMat, burst, smoke, sparks, fireball, decal, flash, shockwave, impactStar, sfx, sfxAt, loudness } from './fx.js';
import { chainHit, addHit } from './combat.js';
import { variant, bake, setFaded } from './bake.js';
import { count, tally } from './record.js';

// Everything that flies: launched vehicles, broken props, debris and ejected drivers.
// Each body is a box (half extents hx, hy, hz) on a pivot at its centre.
export const bodies = [];
const GRAV = -32;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

function makeBody(mesh, worldPos, h, { hx, hy, hz, vel, ang, kind = 'thing', mass = 1, hp = 1, credit = false, explosive = false, score = 0, noCollide = false, life = 14 }) {
  const obj = new THREE.Group();
  obj.position.copy(worldPos).setY(worldPos.y + h / 2);
  mesh.position.set(0, -h / 2, 0);
  obj.add(mesh);
  G.scene.add(obj);
  const b = { obj, hx, hy, hz, vel: vel.clone(), ang: ang ? ang.clone() : new THREE.Vector3(rand(-6, 6), rand(-6, 6), rand(-6, 6)),
    state: 'fly', kind, mass, hp, dmg: 0, credit, explosive, score, noCollide, age: 0, life, grace: 0.15 };
  bodies.push(b);
  if (bodies.length > 90) { // drop the oldest small stuff first
    const old = bodies.findIndex(o => o.noCollide || o.state === 'husk');
    removeBody(old >= 0 ? old : 0);
  }
  return b;
}
function removeBody(i) { const b = bodies[i]; if (!b) return; G.scene.remove(b.obj); bodies.splice(i, 1); }

// ---------- Launching a vehicle out of traffic ----------
const DRIVEN = new Set(['car', 'taxi', 'police', 'truck', 'bus', 'icecream', 'monster', 'tank', 'moto', 'cyclist', 'staffed']);
export function launch(m, lane, { vel, ang, credit = true, moon = false, depth = 0, derail = false } = {}) {
  const i = lane.movers.indexOf(m);
  if (i < 0 || (m.kind === 'train' && !derail)) return null;
  lane.movers.splice(i, 1);
  lane.lost = (lane.lost ?? 0) + 1;
  const wp = m.mesh.getWorldPosition(new THREE.Vector3());
  lane.group.remove(m.mesh);
  m.mesh.scale.y = Math.max(m.mesh.scale.y, 0.5);
  const h = m.h, b = makeBody(m.mesh, wp, h, {
    hx: m.w / 2 * 0.9, hy: h / 2, hz: (m.d ?? 1.6) / 2, vel: vel ?? new THREE.Vector3(rand(-8, 8), 14, rand(-6, 6)), ang,
    kind: m.soft ? 'prop' : 'vehicle', mass: m.mass ?? 1, hp: m.hp ?? 1, credit, score: m.score ?? 100,
  });
  b.type = m.type ?? m.kind;
  b.depth = depth;  // how many links down a chain reaction this is; chains die out after 3
  b.explosive = !m.soft && (m.type === 'tank' || m.type === 'icecream' || (depth === 0 && Math.random() < (G.player?.has('fury') ? 0.65 : 0.25)));
  if (moon) b.moon = true;
  if (credit && !m.soft) count('launched');
  if (DRIVEN.has(b.type) && b.type !== 'tank') spawnDriver(wp.clone().setY(wp.y + h * 0.8), b.vel, m.type === 'cyclist' || m.type === 'moto');
  m.mesh.getObjectByName('rider')?.removeFromParent(); // he left separately
  if (m.bits) burst(wp.clone().setY(1), { count: 26, color: m.bits, speed: 5, up: 6, size: 0.11, life: 1.6, gravity: -9, drag: 1.4 });
  sfxAt(wp).glass();
  return b;
}

// Generic: throw any mesh (a prop, a piece of a car) as a physics body.
export function throwMesh(mesh, worldPos, opts) {
  return makeBody(mesh, worldPos, opts.hy * 2, opts);
}

// ---------- Explosions ----------
export function explode(pos, power = 1, credit = true, depth = 0) {
  const p = pos.clone();
  sfxAt(p).boom();
  flash(p, 0xff8a30, 90 * power);
  shockwave(p, 7 * power, 0xffe0a0);
  fireball(p.clone().setY(p.y + 0.6), power, 18);
  burst(p.clone().setY(p.y + 0.5), { count: 14 * power, color: [0xffe066, 0xff8a1a], glowy: true, speed: 9 * power, up: 6, size: 0.1, life: 0.8 });
  smoke(p.clone().setY(p.y + 1), 10 * power, 0x3a3a3e, 0.8 * power);
  sparks(p, 20);
  G.camShake = Math.max(G.camShake, 0.7 * power * loudness(p));
  if (loudness(p) > 0.3) G.hitstop = Math.max(G.hitstop ?? 0, 0.05);
  if (credit) addHit(150, p, pick(['KABOOM', 'BOOM', 'KERBLAM', 'TOTALED']), { big: true });
  // blast everything nearby
  const R = 4.2 * power;
  if (depth < 2) for (const l of G.world.lanes.values()) {
    if (Math.abs(l.z - p.z) > R + 1) continue;
    for (const m of [...l.movers]) {
      if (!l.lethal || m.kind === 'train') continue;
      const dx = m.x - p.x, dz = l.z - p.z, d = Math.hypot(dx, dz);
      if (d > R + m.w / 2) continue;
      const k = 1 - Math.min(1, d / (R + m.w / 2));
      const v = new THREE.Vector3(dx, 0, dz).normalize().multiplyScalar(14 * k / Math.sqrt(m.mass ?? 1) + 4).setY(10 + 8 * k);
      const b = launch(m, l, { vel: v, credit, depth: depth + 1 });
      if (b && credit) chainHit(b, 'BLAST');
    }
    for (const pr of [...(l.props ?? [])]) if (Math.hypot(pr.x - p.x, l.z - p.z) < R) breakProp(pr, l, new THREE.Vector3(pr.x - p.x, 6, l.z - p.z).normalize().multiplyScalar(12), credit);
  }
  for (const b of bodies) {
    const d = b.obj.position.distanceTo(p);
    if (d < R * 1.3 && d > 0.01) {
      b.vel.add(_v.subVectors(b.obj.position, p).normalize().multiplyScalar(16 * (1 - d / (R * 1.3)) / Math.sqrt(b.mass)).setY(9));
      if (b.state === 'wreck') b.state = 'fly';
    }
  }
}

function blowUp(b) {
  if (b.state === 'husk') return;
  b.explosive = false;
  const pos = b.obj.position.clone();
  explode(pos, b.type === 'tank' || b.type === 'bus' ? 1.3 : 1, b.credit, b.depth ?? 0);
  // char the shell and toss some wheels and panels around
  b.obj.traverse(o => { if (o.isMesh) o.material = charMat; });
  b.state = 'husk'; b.age = 0; b.life = 3.5;
  b.vel.add(new THREE.Vector3(rand(-3, 3), 9, rand(-3, 3)));
  b.ang.set(rand(-5, 5), rand(-5, 5), rand(-5, 5));
  for (let i = 0; i < 4; i++) debris(pos, i < 2 ? 'wheel' : 'panel');
}

const TIRE = plastic(0x1a1a1a), PANELS = [0xc8c8cc, 0x55595f, 0x1f3a66, 0xb02020, 0x1a1a1e, 0xe8e8e6].map(c => plastic(c));
const WHEEL_GEO = new THREE.TorusGeometry(0.3, 0.13, 8, 16), PANEL_GEO = new THREE.BoxGeometry(1, 0.08, 1);
function debris(pos, kind) {
  const mesh = new THREE.Mesh(kind === 'wheel' ? WHEEL_GEO : PANEL_GEO, kind === 'wheel' ? TIRE : pick(PANELS));
  if (kind !== 'wheel') mesh.scale.set(rand(0.5, 1.1), 1, rand(0.4, 0.8));
  mesh.castShadow = true;
  throwMesh(mesh, pos, { hx: 0.4, hy: kind === 'wheel' ? 0.3 : 0.06, hz: 0.4, vel: new THREE.Vector3(rand(-12, 12), rand(8, 16), rand(-12, 12)), kind: 'debris', noCollide: true, life: 5 });
}

// ---------- Ejected drivers: little ragdolls that fly, land, then run off screaming ----------
const SKIN = [0xf1c27d, 0xe0ac69, 0x8d5524, 0xffdbac, 0xc68642].map(c => plastic(c));
function driverModel(helmet) {
  const g = new THREE.Group(), shirt = plastic(pick([0xb83a34, 0x2f5a9a, 0xd8a72c, 0x3a7a55, 0xe8e4da, 0xc86a30]));
  const skin = pick(SKIN);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.3, 4, 10), shirt); body.position.y = 0.55; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), helmet ? plastic(0xff2a4a) : skin); head.position.y = 0.95; g.add(head);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), plastic(0xffffff)); e.position.set(s * 0.06, 0.98, -0.14); g.add(e); }
  for (const [x, y, m] of [[-0.22, 0.7, shirt], [0.22, 0.7, shirt], [-0.09, 0.32, plastic(0x2a3a5a)], [0.09, 0.32, plastic(0x2a3a5a)]]) {
    const piv = new THREE.Group(); piv.position.set(x, y, 0);
    const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.26, 4, 8), m); limb.position.y = -0.15; piv.add(limb);
    piv.userData.live = piv.userData.limb = true;
    g.add(piv);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return bake(g);
}
export function spawnDriver(pos, vel, helmet = false) {
  const g = variant('driver' + helmet, 8, () => driverModel(helmet)).clone(true);
  const limbs = g.children.filter(o => o.userData.limb);
  const b = throwMesh(g, pos, { hx: 0.25, hy: 0.5, hz: 0.25, vel: vel.clone().multiplyScalar(0.9).add(new THREE.Vector3(rand(-4, 4), 7, rand(-4, 4))), kind: 'ragdoll', noCollide: true, life: 9 });
  b.obj.children[0].position.y = -0.5;
  b.limbs = limbs;
  if (Math.random() < 0.7) sfxAt(pos).scream();
}

// ---------- Props: hydrants, lamps, barrels... ----------
export function breakProp(pr, lane, vel, credit = true) {
  const i = lane.props.indexOf(pr);
  if (i < 0) return;
  lane.props.splice(i, 1);
  const oi = lane.obstacles.indexOf(pr.obstacle);
  if (oi >= 0) lane.obstacles.splice(oi, 1);
  const pos = new THREE.Vector3(pr.x, 0, lane.z);
  lane.group.remove(pr.mesh); setFaded(pr.mesh, false);
  if (credit) tally('broke', pr.type);
  if (credit) addHit(25, pos.clone().setY(1.5), pick(['SMASH', 'CRUNCH', 'OOPS', 'VANDALISM']));
  if (pr.type === 'barrel') { explode(pos.clone().setY(0.6), 1, credit); return; }
  if (pr.type === 'hydrant') { geysers.push({ x: pr.x, z: lane.z, t: 6 }); sfxAt(pos).geyser(); }
  if (pr.type === 'mailbox') burst(pos.clone().setY(1), { count: 18, color: 0xffffff, speed: 4, up: 6, size: 0.12, life: 2.5, gravity: -3, drag: 2 });
  if (pr.type === 'shaker') burst(pos.clone().setY(1), { count: 40, color: 0xfff3c4, speed: 5, up: 6, size: 0.07, life: 2, gravity: -6, drag: 1.5 });
  if (pr.type === 'trash') burst(pos.clone().setY(0.8), { count: 14, color: [0x6a8a3a, 0x8a6a3a, 0xdddddd], speed: 4, up: 5, size: 0.14, life: 2 });
  if (pr.bits) burst(pos.clone().setY(1), { count: 26, color: pr.bits, speed: 4.5, up: 5, size: 0.11, life: 1.8, gravity: -9, drag: 1.4 });
  if (pr.type === 'lamp') sparks(pos.clone().setY(4), 16);
  const v = vel.clone().setY(Math.max(vel.y, 6));
  throwMesh(pr.mesh, pos, { hx: pr.hx, hy: pr.hy, hz: pr.hx, vel: v, kind: 'prop', mass: 0.6, explosive: false, life: 8 });
}

// Tongue-yanked props fly at you, then sit there waiting to be kicked.
export function yankProp(pr, lane, toward) {
  const i = lane.props.indexOf(pr); if (i < 0) return null;
  lane.props.splice(i, 1);
  const oi = lane.obstacles.indexOf(pr.obstacle); if (oi >= 0) lane.obstacles.splice(oi, 1);
  lane.group.remove(pr.mesh);
  const pos = new THREE.Vector3(pr.x, 0, lane.z);
  const v = toward.clone().sub(pos).setY(0);
  const t = 0.45;
  const vel = v.divideScalar(t).setY(-GRAV * t / 2);
  const b = throwMesh(pr.mesh, pos, { hx: pr.hx, hy: pr.hy, hz: pr.hx, vel, ang: new THREE.Vector3(0, 8, 0), kind: 'prop', mass: 0.6, life: 20 });
  b.explosive = pr.type === 'barrel';
  b.yanked = true;
  return b;
}

export const geysers = [];

// ---------- Simulation ----------
function groundAt(x, z) {
  const l = G.world.lane(laneOf(z));
  return l?.water ? -3 : G.world.ground(x, z);
}

export function updatePhysics(dt) {
  for (let i = bodies.length - 1; i >= 0; i--) {
    const b = bodies[i], o = b.obj;
    b.age += dt; b.grace -= dt;
    if (b.moon) { // G+K combo: it becomes a moon
      o.position.lerp(_v.set(o.position.x * 0.99, 70, G.player.pos.z - 160), dt * 0.8);
      o.scale.lerp(_w.set(8, 8, 8), dt);
      o.rotateY(dt);
      continue;
    }
    if (b.age > b.life || Math.abs(o.position.x) > 120 || o.position.y < -8) { removeBody(i); continue; }
    if (b.state === 'husk' && b.age > b.life - 1) { o.scale.multiplyScalar(Math.exp(-dt * 3)); if (b.vel.lengthSq() < 0.01) { o.position.y -= dt * 1.5; continue; } }

    if (b.state === 'run') { runAway(b, dt); continue; }

    // integrate
    b.vel.y += GRAV * dt;
    o.position.addScaledVector(b.vel, dt);
    const a = b.ang.length();
    if (a > 0.001) { _q.setFromAxisAngle(_v.copy(b.ang).divideScalar(a), a * dt); o.quaternion.premultiply(_q); }
    if (b.limbs) b.limbs.forEach((l, k) => { l.rotation.x = Math.sin(b.age * 25 + k * 2) * 1.6; l.rotation.z = Math.cos(b.age * 21 + k) * 0.8; });

    // ground contact using the box's true lowest point
    _m.makeRotationFromQuaternion(o.quaternion);
    const e = _m.elements;
    const ext = Math.abs(e[1]) * b.hx + Math.abs(e[5]) * b.hy + Math.abs(e[9]) * b.hz;
    const ground = groundAt(o.position.x, o.position.z);
    const low = o.position.y - ext;
    let contact = false;
    if (low < ground) {
      if (ground < -1 && b.vel.y < -1) { // fell in water / lava
        burst(o.position.clone().setY(0), { count: 20, color: { lava: 0xff6a10, sauce: 0xc83a20 }[G.world.lane(laneOf(o.position.z))?.type] ?? 0x9fe8ff, speed: 4, up: 6, glowy: G.world.lane(laneOf(o.position.z))?.type === 'lava' });
        sfxAt(o.position).splash(); removeBody(i); continue;
      }
      contact = true;
      o.position.y += ground - low;
      const impact = -b.vel.y;
      if (impact > 0) {
        b.vel.y = impact > 3 ? impact * 0.32 : 0;
        b.vel.x *= 0.72; b.vel.z *= 0.72; b.ang.multiplyScalar(0.7);
        if (impact > 5 && !b.noCollide) {
          sfxAt(o.position).crunch(); sparks(o.position.clone().setY(ground + 0.1), 8);
          G.camShake = Math.max(G.camShake, Math.min(0.5, impact * 0.02 * b.mass) * loudness(o.position));
          b.dmg++;
          if (b.kind === 'vehicle' && impact > 16) b.obj.children[0].scale.y = Math.max(0.55, b.obj.children[0].scale.y * 0.85); // crumple
        }
        if (impact > 4 && b.explosive && b.kind === 'prop') { blowUp(b); continue; }
        if (b.kind === 'vehicle' && impact > 22 && b.dmg > b.hp) { blowUp(b); continue; }
      }
      // sliding along the road leaves rubber
      const hs = Math.hypot(b.vel.x, b.vel.z);
      if (hs > 2 && b.kind === 'vehicle') {
        // two thin tyre-width marks, laid down every so often rather than every frame
        b.skid = (b.skid ?? 0) + hs * dt;
        if (b.skid > 0.35) { b.skid = 0; const yaw = Math.atan2(b.vel.x, b.vel.z), sx = Math.cos(yaw) * b.hz * 0.7, sz = -Math.sin(yaw) * b.hz * 0.7; for (const k of [-1, 1]) decal(o.position.x + sx * k, o.position.z + sz * k, yaw, 0.2, 0.42); }
        if (Math.random() < 0.3) sparks(o.position.clone().setY(0.1), 3); b.vel.x *= Math.exp(-dt * 2.5); b.vel.z *= Math.exp(-dt * 2.5); }
    }

    // settle into a smoking wreck (or for drivers: get up and run)
    if (contact && b.state === 'fly' && Math.hypot(b.vel.x, b.vel.z) < 1.4 && Math.abs(b.vel.y) < 1) {
      if (b.kind === 'ragdoll') { b.state = 'run'; b.runDir = Math.sign(o.position.x - G.player.pos.x) || 1; b.age = Math.min(b.age, b.life - 5); continue; }
      if (b.kind === 'vehicle') { b.state = 'wreck'; b.fuse = rand(2.5, 5.5); b.ang.set(0, 0, 0); }
      else if (b.kind === 'prop' && !b.yanked) { b.state = 'wreck'; b.fuse = Infinity; }
      else if (b.yanked) { b.state = 'wreck'; b.fuse = Infinity; b.ang.set(0, 0, 0); }
    }
    if (b.state === 'wreck') {
      b.vel.x *= 0.8; b.vel.z *= 0.8; b.ang.multiplyScalar(0.8);
      settleFlat(o, dt);
      if (b.kind === 'vehicle') {
        if (Math.random() < dt * 6) smoke(o.position.clone().setY(o.position.y + b.hy), 1, 0x44444a, 0.5);
        if (Math.random() < dt * 3) burst(o.position.clone().setY(o.position.y + b.hy * 0.5), { count: 1, color: 0xff7a1a, glowy: true, size: 0.25, speed: 0.5, up: 2, gravity: 1, life: 0.5 });
        b.fuse -= dt;
        if (b.fuse <= 0) {
          if (b.explosive) { blowUp(b); continue; }
          b.state = 'husk'; b.age = 0; b.life = 1.2; b.vel.set(0, 0, 0); // burnt out: sinks away
        }
      }
    }
    if (b.noCollide || b.state === 'husk' || b.grace > 0) continue;
    collideWithTraffic(b);
    collideWithProps(b);
  }
  // body vs body: knock wrecks into each other
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i]; if (a.noCollide || a.state === 'husk' || a.moon) continue;
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j]; if (b.noCollide || b.state === 'husk' || b.moon) continue;
      const ra = Math.max(a.hx, a.hz) * 0.7, rb = Math.max(b.hx, b.hz) * 0.7;
      _v.subVectors(b.obj.position, a.obj.position);
      const d = _v.length();
      if (d > ra + rb || d < 0.001) continue;
      _v.divideScalar(d);
      const rel = _w.subVectors(a.vel, b.vel).dot(_v);
      a.obj.position.addScaledVector(_v, -(ra + rb - d) / 2); b.obj.position.addScaledVector(_v, (ra + rb - d) / 2);
      if (rel > 3) {
        const ma = a.mass, mb = b.mass, imp = (2 * rel) / (ma + mb);
        a.vel.addScaledVector(_v, -imp * mb * 0.8); b.vel.addScaledVector(_v, imp * ma * 0.8);
        a.vel.y += 3; b.vel.y += 4;
        for (const x of [a, b]) { if (x.state === 'wreck') x.state = 'fly'; x.dmg++; x.ang.add(new THREE.Vector3(rand(-4, 4), rand(-4, 4), rand(-4, 4))); }
        sfxAt(a.obj.position).crunch(); sparks(a.obj.position.clone().addScaledVector(_v, ra), 10);
        if (rel > 12) { if (a.explosive) blowUp(a); if (b.explosive) blowUp(b); }
        if ((a.credit || b.credit) && rel > 6 && !(a.piled && b.piled)) { a.piled = b.piled = true; addHit(50, b.obj.position.clone(), 'PILEUP'); }
      }
    }
  }
  // fire hydrant geysers launch anything above them, including you
  for (let i = geysers.length - 1; i >= 0; i--) {
    const g = geysers[i];
    g.t -= dt;
    burst(_v.set(g.x, 0.3, g.z), { count: 3, color: [0xbff4ff, 0x7fd8ff], speed: 0.8, up: 16, size: 0.22, life: 1.1, gravity: -16 });
    const p = G.player;
    if (!p.dead && Math.abs(p.pos.x - g.x) < 0.9 && Math.abs(p.pos.z - g.z) < 0.9 && p.pos.y < 3) { p.vy = 20; p.onGround = false; p.pos.y = 0.5; sfx.whoosh(); }
    for (const b of bodies) if (Math.abs(b.obj.position.x - g.x) < 1 && Math.abs(b.obj.position.z - g.z) < 1) { b.vel.y = 18; b.state = 'fly'; }
    if (g.t <= 0) geysers.splice(i, 1);
  }
}

function settleFlat(o, dt) {
  // rotate toward the nearest resting orientation (on its wheels, side or roof)
  _m.makeRotationFromQuaternion(o.quaternion);
  const axes = [new THREE.Vector3().setFromMatrixColumn(_m, 0), new THREE.Vector3().setFromMatrixColumn(_m, 1), new THREE.Vector3().setFromMatrixColumn(_m, 2)];
  let best = axes[1], by = 0;
  for (const ax of axes) if (Math.abs(ax.y) > by) { by = Math.abs(ax.y); best = ax; }
  const target = best.y < 0 ? best.clone().negate() : best.clone();
  _q.setFromUnitVectors(target, UP);
  const goal = o.quaternion.clone().premultiply(_q);
  o.quaternion.slerp(goal, Math.min(1, dt * 6));
}

function runAway(b, dt) {
  const o = b.obj;
  o.quaternion.slerp(_q.setFromAxisAngle(UP, b.runDir > 0 ? -Math.PI / 2 : Math.PI / 2), Math.min(1, dt * 10));
  o.position.x += b.runDir * 7 * dt;
  o.position.y = 0.5 + Math.max(0, groundAt(o.position.x, o.position.z)) + Math.abs(Math.sin(b.age * 18)) * 0.12;
  b.limbs.forEach((l, k) => { l.rotation.z = 0; l.rotation.x = k < 2 ? Math.PI + Math.sin(b.age * 30 + k) * 0.5 : Math.sin(b.age * 18 + k * Math.PI) * 0.9; });
}

function collideWithTraffic(b) {
  const o = b.obj, speed = b.vel.length();
  if (speed < 8) return;
  const li = laneOf(o.position.z);
  const r = Math.max(b.hx, b.hz) * 0.55 + 0.2;
  _m.makeRotationFromQuaternion(o.quaternion);
  const e = _m.elements;
  const low = o.position.y - (Math.abs(e[1]) * b.hx + Math.abs(e[5]) * b.hy + Math.abs(e[9]) * b.hz);
  for (let k = li - 1; k <= li + 1; k++) {
    const l = G.world.lane(k);
    if (!l?.lethal) continue;
    for (const m of [...l.movers]) {
      const dx = Math.max(0, Math.abs(o.position.x - m.x) - m.w / 2), dz = Math.max(0, Math.abs(o.position.z - l.z) - (m.d ?? 1.6) / 2);
      if (dx * dx + dz * dz > r * r || low > m.h) continue;
      if (m.kind === 'train') { blowUp(b); sfxAt(o.position).trainHorn(); return; }
      // chain reaction: the flying thing smashes into traffic (weaker at each link)
      const depth = (b.depth ?? 0) + 1;
      if (depth > 3) { m.stopped = 0.5; b.vel.multiplyScalar(0.3); sfxAt(o.position).crunch(); return; }
      const push = _v.set(m.x - o.position.x, 0, l.z - o.position.z).normalize().multiplyScalar(5);
      const v = b.vel.clone().multiplyScalar(0.55 * Math.sqrt(b.mass / (m.mass ?? 1))).add(push).setY(Math.max(6, b.vel.y * 0.4 + 5));
      const nb = launch(m, l, { vel: v, credit: b.credit, depth });
      b.vel.multiplyScalar(0.45); b.dmg++;
      sfxAt(o.position).crunch(); sparks(o.position.clone(), 14); impactStar(o.position.clone(), 1.4, 0xffffff);
      G.camShake = Math.max(G.camShake, 0.35 * loudness(o.position));
      if (nb && b.credit) chainHit(nb, 'CHAIN');
      if (b.explosive && speed > 14) { blowUp(b); return; }
    }
  }
}

function collideWithProps(b) {
  const o = b.obj;
  const l = G.world.lane(laneOf(o.position.z));
  if (!l?.props?.length) return;
  for (const pr of [...l.props]) if (Math.abs(pr.x - o.position.x) < pr.hx + b.hx * 0.7 && o.position.y - b.hy < pr.hy * 2) breakProp(pr, l, b.vel.clone().multiplyScalar(0.7), b.credit);
}

// what is sitting in a lane (traffic brakes for wrecks)
export function blockersInLane(i) {
  const out = [];
  for (const b of bodies) {
    if (b.noCollide || b.state === 'husk' || b.moon) continue;
    if (laneOf(b.obj.position.z) === i && b.obj.position.y < 3) out.push({ x: b.obj.position.x, w: Math.max(b.hx, b.hz) * 2 });
  }
  return out;
}

// kick a loose body (a wreck or a yanked barrel)
export function kickBody(b, vel) {
  b.vel.copy(vel); b.state = 'fly'; b.credit = true; b.grace = 0.1; b.depth = 0;
  b.ang.set(rand(-10, 10), rand(-10, 10), rand(-10, 10));
}

export function clearPhysics() { while (bodies.length) removeBody(0); geysers.length = 0; }
