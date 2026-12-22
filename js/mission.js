import { perish } from './minigame.js';
import { openBrief, tickBrief, closeBrief } from './brief.js';
import * as THREE from 'three';
import { G, rand, pick, clamp, toast } from './game.js';
import { plastic, glow, burst, sparks, flash, fireball, sfx } from './fx.js';
import { cloneVariant, shape } from './bake.js';
import { asteroidMesh, coinMesh, cow } from './world.js';
import { makeVehicle } from './vehicles.js';
import { makeCharacter } from './characters.js';
import { seated, steering } from './rides.js';
import { list } from './record.js';
import { C, addHit } from './combat.js';

// Space mission: fly a pizza through an asteroid field, then straight into a pizza the size of a planet.
// It happens high above the lanes, in the same scene, so particles and lights keep working.
const LENGTH = 30, SPEED = 46, HULL = 5, FAR = -190;
let M = null;

const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; };
function rocketModel() {
  const g = new THREE.Group(), red = plastic(0xd2202a), white = plastic(0xf4efe2), dark = plastic(0x2b2f3a), brass = plastic(0xffc62e, { metalness: 0.5 });
  const lathe = new THREE.LatheGeometry([[0, 1.9], [0.22, 1.65], [0.46, 1.1], [0.6, 0.3], [0.58, -0.7], [0.4, -1.4], [0, -1.4]].map(([x, y]) => new THREE.Vector2(x, y)), 20);
  const hull = mesh(lathe, white); hull.rotation.x = -Math.PI / 2; g.add(hull);
  const nose = mesh(new THREE.ConeGeometry(0.4, 0.9, 20), red, 0, 0, -1.65); nose.rotation.x = -Math.PI / 2; g.add(nose);
  const nozzle = mesh(new THREE.CylinderGeometry(0.3, 0.46, 0.4, 16), dark, 0, 0, 1.5); nozzle.rotation.x = -Math.PI / 2; g.add(nozzle);
  for (const a of [Math.PI / 2, Math.PI * 7 / 6, Math.PI * 11 / 6]) {
    const fin = mesh(new THREE.BoxGeometry(0.09, 0.95, 0.9), red, Math.cos(a) * 0.8, Math.sin(a) * 0.8 * (a < 2 ? 0 : 1) - (a < 2 ? 0.75 : 0), 1.05); fin.rotation.z = a < 2 ? 0 : a - Math.PI / 2; g.add(fin);
  }
  for (const s of [-1, 1]) g.add(mesh(new THREE.TorusGeometry(0.17, 0.05, 8, 18).rotateY(Math.PI / 2), brass, s * 0.58, 0.1, -0.35));
  // the delivery, strapped on behind the rider
  const boxM = plastic(0xd9b98a); g.add(mesh(new THREE.BoxGeometry(1.15, 0.2, 1.15), boxM, 0, 0.78, 0.75), mesh(new THREE.BoxGeometry(1.18, 0.05, 0.14), red, 0, 0.89, 0.75), mesh(new THREE.BoxGeometry(0.14, 0.05, 1.18), red, 0, 0.89, 0.75));
  return g;
}
function ufoModel() {
  const g = new THREE.Group(), dome = mesh(new THREE.SphereGeometry(0.75, 20, 12), plastic(0x8ff0d0, { emissive: 0x1a6a58 }), 0, 0.3, 0); dome.scale.y = 0.8;
  const disc = mesh(new THREE.SphereGeometry(1.6, 28, 12), plastic(0x8a90a8, { metalness: 0.7 })); disc.scale.y = 0.26; g.add(dome, disc);
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.add(mesh(new THREE.SphereGeometry(0.13, 8, 6), glow(i % 2 ? 0xff5a8a : 0xffe27a), Math.cos(a) * 1.4, -0.08, Math.sin(a) * 1.4)); }
  return g;
}
// A whole world of pizza: a cheese crust with lands and coasts over a sauce sea, toppings all the way round, a ring of crust and two moons.
const R = 60;
function planetModel() {
  const g = new THREE.Group(), spin = new THREE.Group(), n = new THREE.Vector3(), UP = new THREE.Vector3(0, 0, 1);
  const land = v => Math.sin(v.x * 3.1 + 1) * Math.cos(v.y * 2.7) + Math.sin(v.z * 3.7 + v.x * 2) * 0.7 + Math.sin(v.y * 7 + v.z * 6) * 0.35 + Math.sin(v.x * 13 + v.y * 11) * Math.cos(v.z * 12) * 0.22;
  const cheese = new THREE.SphereGeometry(R, 144, 96), q = cheese.attributes.position, col = [], c = new THREE.Color(), pale = new THREE.Color(0xf7c84e), brown = new THREE.Color(0xb8651f);
  for (let i = 0; i < q.count; i++) {
    n.fromBufferAttribute(q, i).normalize(); const h = land(n) + 0.55, up = clamp(h * 5, -3, 2.4) + (h > 0 ? Math.sin(n.x * 31) * Math.sin(n.y * 29) * Math.sin(n.z * 27) * 0.9 : 0);
    q.setXYZ(i, n.x * (R + up), n.y * (R + up), n.z * (R + up)); c.copy(pale).lerp(brown, clamp(0.12 + Math.sin(n.x * 17 + n.y * 9) * Math.sin(n.z * 19) * 0.7, 0, 0.75)); col.push(c.r, c.g, c.b);
  }
  cheese.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); cheese.computeVertexNormals();
  spin.add(mesh(cheese, plastic(0xffffff, { vertexColors: true, roughness: 0.5 })), mesh(new THREE.SphereGeometry(R - 0.4, 72, 48), plastic(0xb52c18, { roughness: 0.35 })));
  const pep = plastic(0xa8281e, { roughness: 0.55 }), rim = plastic(0x741711), olive = plastic(0x23262b, { roughness: 0.35 }), leaf = plastic(0x3d7a30), mush = plastic(0xe4d3b4);
  const top = (...parts) => { const o = new THREE.Group(); for (const [geo, mat, x, y, z, rx = 0] of parts) { const m = mesh(geo, mat, x, y, z); m.rotation.x = rx; o.add(m); } return o; }, H = Math.PI / 2;
  const slice = new THREE.CylinderGeometry(7.6, 7.9, 2.6, 28), curl = new THREE.TorusGeometry(7.6, 0.9, 8, 28), ring = new THREE.TorusGeometry(2.9, 1.3, 10, 20), blade = new THREE.SphereGeometry(4.6, 16, 10).scale(1, 0.5, 0.3), cap = new THREE.SphereGeometry(4.2, 18, 10, 0, 7, 0, H), stem = new THREE.CylinderGeometry(1.4, 1.7, 4, 12);
  for (let i = 0; i < 74; i++) { // evenly round the whole globe
    const y = 1 - (i + 0.5) / 74 * 2, a = i * 2.39996, r = Math.sqrt(1 - y * y), k = i % 5; n.set(Math.cos(a) * r, y, Math.sin(a) * r);
    const o = k < 2 ? top([slice, pep, 0, 0, 0.6, H], [curl, rim, 0, 0, 1.8]) : k === 2 ? top([ring, olive, 0, 0, 0.6]) : k === 3 ? top([blade, leaf, 0, 0, 1.2]) : top([cap, mush, 0, 0, 2.6, H], [stem, mush, 0, 0, 1, H]);
    o.position.copy(n).multiplyScalar(R + 2.2); o.quaternion.setFromUnitVectors(UP, n); o.rotateZ(i * 1.7); spin.add(o);
  }
  const crust = mesh(new THREE.TorusGeometry(R * 1.62, 8, 12, 110), plastic(0xc07d3a, { roughness: 0.9 })); crust.scale.z = 0.24; // the outer ring, flat like Saturn's
  const inner = mesh(new THREE.TorusGeometry(R * 1.38, 3, 10, 100), plastic(0xf2b63c, { roughness: 0.55 })); inner.scale.z = 0.3;
  const hoop = new THREE.Group(); hoop.add(crust, inner); hoop.rotation.set(H - 0.34, 0.3, 0); // tipped so that it passes under the nose of the rocket
  const air = mesh(new THREE.SphereGeometry(R * 1.09, 48, 32), new THREE.MeshBasicMaterial({ color: 0xffb45a, transparent: true, opacity: 0.16, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  const moons = [mesh(new THREE.SphereGeometry(9, 24, 16), olive), mesh(new THREE.SphereGeometry(6, 20, 14), plastic(0xc23a2a, { roughness: 0.4 }))];
  g.add(spin, hoop, air, ...moons); g.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.fog = false; o.castShadow = o.receiveShadow = false; } }); g.userData = { spin, moons }; return g;
}
let world = null;
export const planet = () => world ??= planetModel(); // built once

const $ = id => document.getElementById(id);
export function startMission(onDone) {
  const p = G.player, base = new THREE.Vector3(p.pos.x, 420, p.pos.z), root = new THREE.Group();
  root.position.copy(base); G.scene.add(root);
  const ship = new THREE.Group(); ship.add(cloneVariant('rocket', 1, rocketModel)); root.add(ship);
  const rig = makeCharacter(p.species); // whoever you are right now flies it
  seated(rig);
  rig.root.scale.setScalar(0.85); rig.root.position.set(0, 0.7 - 0.85 * Math.min(rig.legL?.position.y ?? 0.4, rig.height * 0.42), 0.02); // bottom on the hull, whatever the length of leg
  rig.legL.rotation.set(1.1, 0, -0.5); rig.legR.rotation.set(1.1, 0, 0.5); rig.armL.rotation.x = rig.armR.rotation.x = 1.2; rig.model.rotation.x = -0.25;
  ship.add(rig.root); const bars = steering(rig, ship, true);
  const flame = mesh(shape('Cone', 0.34, 1.7, 14), glow(0xffa02e), 0, 0, 2.5); flame.rotation.x = Math.PI / 2; ship.add(flame);
  const pizza = planet(); pizza.position.set(0, 0, -SPEED * LENGTH - R - 30); root.add(pizza);
  M = { bars, t: 0, root, base, ship, rig, flame, pizza, x: 0, y: 0, vx: 0, vy: 0, things: [], shots: [], spawn: 0, coins: 2, set: 3.2, fire: 0, hull: HULL, safe: 0, onDone, hits: 0, end: 0 };
  G.mission = true;
  for (let z = -75; z > FAR; z -= rand(2, 4.5)) drift(rand(-13, 13), rand(-7, 7), z); // already in the thick of it
  for (const l of G.world.lanes.values()) if (l.portal) { l.group.remove(l.gate); l.gate = l.portal = null; } // it shuts behind you
  whiteout(); sfx.whoosh();
  for (const l of G.world.lanes.values()) l.group.visible = false;
  p.rig.root.visible = false; if (p.rig.pet) p.rig.pet.visible = false;
  document.body.classList.add('mission'); $('mission').hidden = false;
  openBrief({ title: 'SPACE DELIVERY', goal: 'Fly the pizza to the pizza planet. If the rocket is hit five times, you die.', color: 0xe07a2a, keys: [['Arrows', 'steer'], ['Space', 'hold to shoot']] }); sfx.boom(); sfx.slowmo();
}

function drop(thing) { M.root.remove(thing.o); M.things.splice(M.things.indexOf(thing), 1); }
const worldAt = o => o.getWorldPosition(new THREE.Vector3());
function pop(thing) {
  const w = worldAt(thing.o);
  fireball(w, thing.r * 0.7, 9); burst(w, { count: 14, color: thing.kind === 'ufo' ? [0x8a90a8, 0x8ff0d0] : [0x8a7f98, 0x5f566c], speed: 9, up: 0, gravity: 0, size: 0.24, life: 0.9 });
  sparks(w, 8); flash(w, 0xffa040, 70); sfx.crunch(); sfx.boom(); G.camShake = Math.max(G.camShake, 0.4);
  addHit({ ufo: 120, car: 60, cow: 60, giant: 250 }[thing.kind] ?? 30, w, pick({ ufo: ['RIVAL DELIVERY', 'RETURNED TO SENDER'], car: ['SPACE TRAFFIC', 'NO PARKING', 'LOST ITS ORBIT'], cow: ['MOO', 'OVER THE MOON', 'GROUND CONTROL'], giant: ['THAT WAS A PLANET', 'BIG CRUMBS'] }[thing.kind] ?? ['ROCKED', 'DUST', 'SPACE JUNK', 'GRAVEL']));
  M.hits++;
  drop(thing);
}

export function updateMission(dt, camera, real) {
  const wait = tickBrief(real); if (wait) dt = 1e-4; // the card is up
  const m = M, k = c => !wait && G.keys.has(c) ? 1 : 0;
  m.t += dt; m.safe -= dt; m.fire -= dt;
  C.timer -= dt; if (C.timer <= 0 && C.combo) { C.combo = 0; C.mult = 1; }
  const left = LENGTH - m.t, hard = Math.min(1, m.t / 20);

  // ---- steering ----
  m.vx += ((k('ArrowRight') - k('ArrowLeft')) * 13 - m.vx) * (1 - Math.exp(-7 * dt));
  m.vy += ((k('ArrowUp') - k('ArrowDown')) * 10 - m.vy) * (1 - Math.exp(-7 * dt));
  m.x = clamp(m.x + m.vx * dt, -9.5, 9.5); m.y = clamp(m.y + m.vy * dt, -5, 5.5);
  if (left < 2.4) { m.x *= Math.exp(-1.5 * dt); m.y *= Math.exp(-1.5 * dt); }
  m.ship.position.set(m.x, m.y + Math.sin(m.t * 2.3) * 0.12, 0);
  m.ship.rotation.set(m.vy * 0.035, -m.vx * 0.02, -m.vx * 0.055);
  m.ship.visible = m.safe <= 0 || Math.sin(m.t * 40) > -0.2;
  m.rig.tails?.forEach((t, i) => { t.rotation.x = -1.5 + Math.sin(m.t * 22 + i) * 0.3; });
  m.bars.hold(-m.vx * 0.03);
  m.flame.scale.set(1, rand(0.75, 1.25) + (k('ArrowUp') ? 0.2 : 0), 1);
  const sw = worldAt(m.ship);
  if (Math.random() < dt * 40) burst(sw.clone().add(new THREE.Vector3(0, 0, 2.4)), { count: 1, color: [0xffc62e, 0xff7a1a], glowy: true, speed: 0.6, up: 0, gravity: 0, size: 0.16, life: 0.35 });

  // ---- shooting (hold Space) ----
  if (k(' ') && m.fire <= 0 && left > 1.5) {
    m.fire = 0.13; m.side = -(m.side ?? 1); sfx.laser();
    const o = mesh(SHOT_GEO, SHOT_MAT, m.x + m.side * 0.55, m.y, -1.8); m.root.add(o); m.shots.push({ o, t: 0 });
  }
  for (let i = m.shots.length - 1; i >= 0; i--) {
    const s = m.shots[i]; s.t += dt; s.o.position.z -= 120 * dt;
    const hit = m.things.find(a => a.kind !== 'coin' && Math.abs(a.o.position.z - s.o.position.z) < a.r + 1.6 && Math.hypot(a.o.position.x - s.o.position.x, a.o.position.y - s.o.position.y) < a.r + 0.55);
    if (hit) { if (--hit.hp <= 0) pop(hit); else { sparks(worldAt(hit.o), 6); sfx.crunch(); } }
    if (hit || s.t > 1.2) { m.root.remove(s.o); m.shots.splice(i, 1); }
  }

  // ---- things coming at you ----
  if ((m.spawn -= dt) <= 0 && left > 5) {
    m.spawn = rand(0.035, 0.09) * (1.25 - hard * 0.4);
    const aim = Math.random() < 0.16, x = aim ? m.x + rand(-1, 1) : rand(-13, 13), y = aim ? m.y + rand(-1, 1) : rand(-7, 7);
    if (m.t > 4 && Math.random() < 0.07) ufo(x, y); else drift(x, y);
  }
  if ((m.set -= dt) <= 0 && left > 6) { m.set = rand(2, 3) - hard * 0.7; m.last = pick(Object.keys(SETS).filter(s => s !== m.last)); SETS[m.last](m); }
  if ((m.coins -= dt) <= 0 && left > 6) {
    m.coins = rand(2.2, 3.6); const x = rand(-7, 7), y = rand(-3.5, 4), bend = rand(-0.7, 0.7);
    for (let i = 0; i < 6; i++) { const o = coinMesh(); o.scale.setScalar(1.9); add('coin', o, 1.5, 1, x + Math.sin(i * 0.6) * 3 * bend, y + i * 0.2 * bend, -190 - i * 5); }
  }
  for (const a of [...m.things]) {
    const o = a.o; o.position.z += SPEED * (a.kind === 'ufo' ? 0.72 : 1) * dt;
    if (a.kind === 'ufo') { o.position.x = a.x + Math.sin(m.t * 2 + a.x) * 4; o.rotation.y += dt * 4; o.rotation.z = Math.cos(m.t * 2 + a.x) * 0.3; }
    else if (a.kind === 'coin') o.rotation.y += dt * 4; else { o.rotation.x += dt * a.spin; o.rotation.y += dt * a.spin * 0.6; }
    const near = Math.abs(o.position.z) < a.r + 0.9 && Math.hypot(o.position.x - m.x, o.position.y - m.y) < a.r + 0.6;
    if (near && a.kind === 'coin') { G.coins++; sfx.coin(); burst(worldAt(o), { count: 8, color: 0xffe27a, glowy: true, speed: 4, up: 0, gravity: 0, size: 0.09, life: 0.4 }); drop(a); }
    else if (near && m.safe <= 0) { pop(a); m.hull--; m.safe = 1.4; G.camShake = 1.1; G.hitstop = 0.09; sfx.bigKick(); toast(m.hull > 0 ? pick(['MIND THE PIZZA', 'OW', 'THAT WAS A ROCK']) : 'OUT OF CONTROL'); if (m.hull <= 0 && left > 3.2) m.t = LENGTH - 3.2; }
    else if (o.position.z > 14) drop(a);
  }

  // ---- the pizza ----
  const far = Math.max(0, left) * SPEED + R + 9, seen = Math.min(1, 700 / far); m.pizza.position.z = -far * seen; m.pizza.scale.setScalar(seen); // drawn nearer and smaller while it is beyond what the camera can see
  m.pizza.userData.spin.rotation.set(0.35, m.t * 0.16, 0);
  m.pizza.userData.moons.forEach((o, i) => { const a = m.t * (0.35 + i * 0.2) + i * 2.6, d = R * (1.9 + i * 0.25); o.position.set(Math.cos(a) * d, Math.sin(a) * d * 0.35 + 18, Math.sin(a) * d * 0.5 - 20); });
  if (left < 3.4 && !m.warned) { m.warned = true; toast('PLANET PIZZA', 2); sfx.siren(); }
  if (left < 0.9) { G.camShake = Math.max(G.camShake, 0.8); G.speedlines = 0.2; }

  // ---- camera and readout ----
  const j = Math.min(1.2, G.camShake) ** 2 * 0.3, want = CAM.set(m.x * 0.72, m.y * 0.7 + 2.5, 9.5).add(m.base);
  if (m.t <= dt * 2) camera.position.copy(want).add(new THREE.Vector3(5, 3, 8));
  camera.position.lerp(want, 1 - Math.exp(-6 * real)).add(new THREE.Vector3(rand(-j, j), rand(-j, j), 0));
  camera.up.set(0, 1, 0); camera.lookAt(m.base.x + m.x * 0.85, m.base.y + m.y * 0.85 + 0.6, m.base.z - 16); camera.rotateZ(-m.vx * 0.006);
  camera.fov += ((left < 2 ? 88 : 64) - camera.fov) * (1 - Math.exp(-4 * real)); camera.updateProjectionMatrix();
  $('missionBar').style.width = `${Math.min(1, m.t / LENGTH) * 100}%`;
  const text = `Hull ${'■'.repeat(Math.max(0, m.hull))}${'□'.repeat(HULL - Math.max(0, m.hull))}`; if ($('missionHull').textContent !== text) $('missionHull').textContent = text;
  if (left <= 0) finish();
}
const CAM = new THREE.Vector3(), SHOT_GEO = new THREE.CapsuleGeometry(0.1, 1.5, 3, 8).rotateX(Math.PI / 2), SHOT_MAT = new THREE.MeshBasicMaterial({ color: 0xff6a4a, toneMapped: false });
const ufo = (x, y, z) => add('ufo', cloneVariant('ufo', 1, ufoModel), 1.7, 2, x, y, z);
function rock(x, y, z, r = rand(0.8, 2.6)) { const o = cloneVariant('asteroid', 6, asteroidMesh); o.children[0].position.set(0, 0, 0); o.scale.setScalar(r); add(r > 4 ? 'giant' : 'rock', o, r, r > 4 ? 14 : r > 1.9 ? 3 : 1, x, y, z); }
// mostly rocks, and whatever else has come loose down there
function drift(x, y, z) {
  const k = Math.random(); if (k > 0.2) return rock(x, y, z);
  const o = new THREE.Group(), it = k < 0.12 ? makeVehicle(pick(['car', 'car', 'taxi', 'moto']), 1).mesh : cloneVariant('skin cow', 1, cow); it.position.y = -0.7; o.add(it); o.rotation.set(rand(0, 6), rand(0, 6), 0); add(k < 0.12 ? 'car' : 'cow', o, 1.5, 1, x, y, z);
}
const SETS = {
  wall(m) { // rocks from edge to edge with one hole, never far from where you are
    const gx = clamp(m.x + rand(-6, 6), -8, 8), gy = clamp(m.y + rand(-4, 4), -4, 4.5);
    for (let x = -12; x <= 12; x += 3.4) for (let y = -6.5; y <= 7; y += 3.3) if (Math.hypot(x - gx, y - gy) > 3.9) rock(x + rand(-0.4, 0.4), y + rand(-0.4, 0.4), FAR + rand(-2, 2), rand(1.3, 1.8));
  },
  giant(m) { rock(clamp(m.x + rand(-3, 3), -8, 8), clamp(m.y + rand(-2, 2), -4, 5), FAR, rand(4.6, 5.8)); },
  squad(m) { const x = rand(-5, 5), y = rand(-3, 4); for (let k = -2; k <= 2; k++) ufo(x + k * 3, y + Math.abs(k) * 0.9, FAR - Math.abs(k) * 6); },
  tunnel() { const x = rand(-5, 5), y = rand(-2.5, 3), turn = rand(-0.25, 0.25); for (let i = 0; i < 5; i++) for (let k = 0; k < 9; k++) { const a = k * 0.698 + i * 0.3; rock(x + i * i * turn + Math.cos(a) * 5.4, y + Math.sin(a) * 5.4, FAR - i * 9, rand(1, 1.5)); } }, // coins down the middle would be too kind
};
function add(kind, o, r, hp, x, y, z = FAR) { o.position.set(x, y, z); M.root.add(o); M.things.push({ kind, o, r, hp, x, spin: rand(-2, 2) }); }

const whiteout = () => { const f = $('flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); };
function finish() {
  const m = M, delivered = m.hull > 0, perfect = m.hull === HULL; list('games', { id: 'mission', won: delivered, perfect, dead: !delivered });
  endMission();
  sfx.bigKick(); sfx.splat(); sfx.boom();
  whiteout();
  m.onDone();
  if (delivered) { const bonus = perfect ? 3000 : 1500; C.points += bonus; toast(`${perfect ? 'NOT A SCRATCH' : 'DELIVERED'} +${bonus}`, 2.2); }
  else perish('space');
}
export function endMission() {
  if (M) closeBrief();
  if (!M) return;
  G.scene.remove(M.root); M = null; G.mission = false;
  for (const l of G.world.lanes.values()) l.group.visible = true;
  document.body.classList.remove('mission'); $('mission').hidden = true;
}
