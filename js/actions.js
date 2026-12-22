import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { G, LANE, rand, pick, laneOf, groundAt, toast, shuffle } from './game.js';
import { shape } from './bake.js';
import { plastic, glow, burst, sfx, sfxAt, loudness, flash, decal } from './fx.js';
import { makeCharacter, ready, SPECIES_NAMES } from './characters.js';
import { duck, cow, bananaCar } from './world.js';
import { THEMES } from './world.js';
import { launch, breakProp, throwMesh } from './physics.js';
import { handOfGod } from './hand.js';
import { numberKeys, numberPowers } from './numbers.js';
import { addHit, kickPress, tongue, hitVehicle } from './combat.js';
import { LIFT, mountRide, leaveRide, updateLoose } from './rides.js';
import { count, tally, used } from './record.js';
import { comboKey, combo, cowDuck, anvilTornado } from './combos.js';
import { funeralFor, endFuneral } from './funeral.js';

// Things that live for a while after a key press: fireballs, flying cars, cows, clones...
const ents = [];
const add = e => ents.push(e);
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
const P = () => G.player;
const facing = () => new THREE.Vector3(-Math.sin(P().yaw), 0, -Math.cos(P().yaw));
const worldPos = m => m.mesh.getWorldPosition(new THREE.Vector3());

// ---------- shared helpers ----------
// Launch a car out of traffic (used by the chaos keys). Physics does the flying.
export function punt(m, lane, { moon = false, vel } = {}) {
  const v = vel ?? new THREE.Vector3(rand(-6, 6), rand(14, 20), rand(-10, -4));
  const b = launch(m, lane, { vel: v, credit: true, moon });
  if (!b) return;
  addHit(m.score ?? 100, b.obj.position.clone(), pick(['ZAP', 'TOASTED', 'GONE', 'YEET']));
  G.camShake = Math.max(G.camShake, 0.4);
}

function nearestMover(range = 18, ahead = true) {
  let best = null, bd = range;
  for (const { m, l } of G.world.allMovers()) {
    if (!l.lethal) continue;
    const p = worldPos(m);
    if (ahead && p.z > P().pos.z + 1) continue;
    const d = p.distanceTo(P().pos);
    if (d < bd) { bd = d; best = { m, l }; }
  }
  return best;
}

function moversNear(point, r) {
  return G.world.allMovers().filter(({ m, l }) => l.lethal && worldPos(m).setY(0).distanceTo(point.clone().setY(0)) < r + m.w / 2);
}

function buff(name, secs) { P().buffs.set(name, secs); }
// Toggle a buff: first press switches it on (until pressed again), second press switches it off.
function toggle(name, on, off) {
  if (P().has(name)) { P().buffs.set(name, 0); off?.(); return false; }
  P().buffs.set(name, Infinity); on?.(); return true;
}
// Same for world-wide effects kept on G (disco, quake, freeze...)
function toggleG(name, on, off) {
  if (G[name] > 0) { G[name] = 0; off?.(); return false; }
  G[name] = Infinity; on?.(); return true;
}
const clones = [];
let lineup = [];
let laserOn = false, operaOn = false, ballOn = false;

// ---------- vehicles (B, and the Olympics bike): the models and riding live in rides.js ----------
const VSPEED = { bicycle: 1.6, unicycle: 1.2, 'shopping cart': 1.4, 'rocket office chair': 2.4, skateboard: 1.5 };
export function equipVehicle(kind, secs, fromTheme = false) {
  unequipVehicle();
  P().vehicle = { kind, mesh: null, speed: VSPEED[kind], lift: LIFT[kind], left: secs, fromTheme };
  mountRide(P(), kind);
}
export function unequipVehicle() {
  if (!P().vehicle) return;
  leaveRide(P());
  P().vehicle = null;
}

// ---------- ghost and invisible need per-character material tricks ----------
export function setGhost(rig, on) {
  for (const root of [rig.root, rig.pet]) root?.traverse(o => {
    if (!o.isMesh) return;
    if (on && !o.userData.realMat) { const real = o.userData.realMat = o.material; o.material = real.clone(); o.material.onBeforeCompile = real.onBeforeCompile; o.material.customProgramCacheKey = real.customProgramCacheKey; o.material.transparent = true; o.material.opacity = 0.3; if (o.material.emissive) { o.material.emissive.set(0x66ccff); o.material.emissiveIntensity = 0.4; } }
    if (!on && o.userData.realMat) { o.material = o.userData.realMat; delete o.userData.realMat; }
  });
  rig.ghosted = on;
}
function setInvisible(rig, on) {
  const eyes = new Set();
  for (const p of rig.pupils) for (const c of p.parent.children) c.traverse(o => eyes.add(o)); // some eyes are made of several parts
  for (const root of [rig.root, rig.pet]) root?.traverse(o => { if (o.isMesh && !eyes.has(o)) o.visible = !on; });
  if (rig.necklace) rig.necklace.visible = !on; // each new coin shows itself, so hide the whole string
  if (P().vehicle) P().vehicle.mesh.traverse(o => { o.visible = true; });
  rig.invis = on;
  if (!on) P().updateNecklace(); // only show the coins you've earned
}

// ---------- the A-Z map ----------
export const ACTIONS = {
  a: { name: 'Anvil', desc: 'drops an anvil on the nearest car, which keeps driving anyway.', run() {
    if (P().has('tornado')) return anvilTornado(); // hold K, then A
    const t = nearestMover(25);
    if (!t) { toast('NOTHING TO DROP IT ON'); return false; }
    const anvil = new THREE.Group(), iron = plastic(0x3a3f48, { metalness: 0.8 });
    anvil.add(at(new THREE.Mesh(shape('Box', 1.4, 0.4, 0.8), iron), 0, 0.6, 0));
    anvil.add(at(new THREE.Mesh(shape('Box', 0.6, 0.5, 0.6), iron), 0, 0.2, 0));
    anvil.add(at(new THREE.Mesh(shape('Cone', 0.4, 0.7, 4), iron), 0.9, 0.6, 0).rotateZ(-Math.PI / 2));
    t.l.group.add(anvil);
    let y = 18;
    sfx.whoosh();
    add({ update(dt) {
      y -= dt * 30; anvil.position.set(t.m.x, Math.max(y, 0.5) + (t.m.y ?? 0), 0);
      if (y <= t.m.h) {
        if (!this.hit) { this.hit = true; sfx.thud(); sfx.honk(); G.camShake = 0.5; t.m.mesh.scale.y = 0.25; t.m.h = 0.4; t.m.speedMul = 0.6; burst(worldPos(t.m).setY(0.5), { color: 0xcccccc, count: 12 }); }
        anvil.position.y = 0.4 + (t.m.y ?? 0);
        this.t = (this.t ?? 0) + dt;
        if (this.t > 3) { t.l.group.remove(anvil); return false; }
      }
      return true;
    } });
  } },

  b: { name: 'Bike(ish)', desc: 'a random ride: bicycle, unicycle, shopping cart, skateboard or rocket office chair. Press again to get off.', run() {
    if (P().vehicle && !P().vehicle.fromTheme) { unequipVehicle(); toast('ON FOOT'); return; }
    const kind = pick(Object.keys(LIFT));
    equipVehicle(kind, Infinity); tally('rode', kind);
    sfx.ding(); toast(kind.toUpperCase());
  } },

  c: { name: 'Clones', desc: 'five copies of you run off in random directions. Press again to get rid of them.', run() {
    if (clones.length) {
      for (const c of clones.splice(0)) { burst(c.root.position.clone().setY(1), { color: 0xffffff, count: 10, speed: 3 }); c.gone = true; }
      sfx.ding(); toast('POOF'); return;
    }
    sfx.ding(); toast('CLONE ARMY');
    for (let k = 0; k < 5; k++) {
      const rig = makeCharacter(P().species); count('clones');
      rig.root.scale.setScalar(0.8);
      const pos = P().pos.clone().add(new THREE.Vector3(rand(-1, 1), 0, rand(-0.5, 0.5)));
      const dir = new THREE.Vector3(rand(-1, 1), 0, rand(-1.4, -0.2)).normalize();
      G.scene.add(rig.root);
      if (rig.pet) rig.pet = null;
      let ph = rand(0, 6), life = Infinity;
      clones.push(rig);
      burst(pos.clone().setY(1), { color: 0xffffff, count: 8 });
      add({ update(dt) {
        life -= dt; ph += dt * 12;
        pos.addScaledVector(dir, dt * 5);
        if (Math.abs(pos.x - P().pos.x) > 12) dir.x = -Math.sign(pos.x - P().pos.x) * Math.abs(dir.x);
        rig.root.position.copy(pos).setY(groundAt(pos.x, pos.z));
        rig.root.rotation.y = Math.atan2(-dir.x, -dir.z);
        rig.legL.rotation.x = Math.sin(ph); rig.legR.rotation.x = -Math.sin(ph);
        rig.armL.rotation.x = -Math.sin(ph); rig.armR.rotation.x = Math.sin(ph);
        const lane = G.world.lane(laneOf(pos.z));
        const hit = lane?.lethal && Math.abs(pos.z - lane.z) < 0.8 && lane.movers.some(m => Math.abs(m.x - pos.x) < m.w / 2 + 0.3);
        const drown = lane?.water && !lane.movers.some(m => Math.abs(m.x - pos.x) < m.w / 2);
        if (rig.gone) { G.scene.remove(rig.root); return false; }
        if (rig.mourning) return false; // the funeral has them now
        if (Math.abs(pos.z - P().pos.z) > 60) dir.z *= -1; // stay roughly near you
        if (hit || drown || life <= 0) {
          G.scene.remove(rig.root);
          clones.splice(clones.indexOf(rig), 1);
          if (hit || drown) {
            sfxAt(pos).splat(); count('lost'); funeralFor(pos, clones);
            const stone = new THREE.Group();
            stone.add(at(new THREE.Mesh(shape('Capsule', 0.25, 0.3, 4, 10), plastic(0x9a9aa8)), 0, 0.4, 0));
            stone.add(at(new THREE.Mesh(shape('Box', 0.06, 0.3, 0.06), plastic(0x444444)), 0, 0.5, -0.24));
            stone.add(at(new THREE.Mesh(shape('Box', 0.2, 0.06, 0.06), plastic(0x444444)), 0, 0.55, -0.24));
            // the tombstone stays on the next safe spot of ground
            stone.position.set(pos.x, groundAt(pos.x, pos.z), pos.z);
            G.scene.add(stone);
            add({ t: 0, update(dt) { this.t += dt; if (this.t > 20) { G.scene.remove(stone); return false; } return true; } });
          }
          return false;
        }
        return true;
      } });
    }
  } },

  d: { name: 'Disco', desc: 'the sun becomes a mirror ball and the traffic dances.', run() { if (toggleG('disco')) { sfx.disco(); toast('DISCO INFERNO'); } else toast('PARTY OVER'); } },

  e: { name: 'Earthquake', desc: 'the cars bounce like popcorn.', run() { if (toggleG('quake')) { G.camShake = 1.2; sfx.boom(); toast('EARTHQUAKE'); } else toast('AFTERSHOCK OVER'); } },

  f: { name: 'Fireball', desc: 'you burp a fireball. Cars explode.', run() {
    const dir = facing();
    const ball = new THREE.Mesh(shape('Sphere', 0.4, 16, 12), glow(0xff7a10));
    flash(P().pos, 0xff7a10, 40); // borrowed from a fixed pool: adding a light would make every material recompile
    const pos = P().pos.clone().add(new THREE.Vector3(0, 1.2 * P().scale, 0)).addScaledVector(dir, 0.6);
    ball.position.copy(pos);
    G.scene.add(ball);
    P().rig.head.scale.set(1.4, 1.1, 1.2);
    sfx.whoosh();
    let t = 0;
    add({ update(dt) {
      t += dt;
      pos.addScaledVector(dir, 20 * dt); pos.y = Math.max(pos.y, groundAt(pos.x, pos.z) + 0.5);
      ball.position.copy(pos);
      ball.scale.setScalar(1 + Math.sin(t * 40) * 0.15);
      if (Math.random() < 0.6) burst(pos.clone(), { color: 0xffc020, count: 1, size: 0.12, glowy: true, gravity: 2, up: 0, speed: 1, life: 0.4 });
      const hits = moversNear(pos, 0.6);
      if (hits.length || t > 1.6) {
        hits.forEach(({ m, l }) => punt(m, l));
        G.scene.remove(ball);
        burst(pos.clone(), { color: 0xff5a00, count: 20, glowy: true });
        return false;
      }
      return true;
    } });
  } },

  g: { name: 'Giant', desc: 'grow huge, so cars are the size of toys. Try kicking one with K.', run() { if (toggle('giant')) { G.camShake = 0.6; sfx.thud(); toast('MEGA MODE'); } else toast('NORMAL SIZE'); } },

  h: { name: 'Balloon head', desc: 'your head inflates and floats you away, legs dangling.', run() { if (toggle('balloon')) { sfx.wooo(); toast('BIG HEAD ENERGY'); } else { sfx.fart(); toast('DEFLATED'); } } },

  i: { name: 'Invisible', desc: 'your body vanishes and only your eyes are left.', run() { if (toggle('invisible')) { sfx.wooo(); toast('NOBODY HERE'); } else toast('THERE YOU ARE'); } },

  j: { name: 'Jetpack', desc: 'fly on a two-litre soda bottle until it runs out.', run() {
    if (P().has('jetpack')) { P().buffs.set('jetpack', 0); return; }
    buff('jetpack', rand(6, 10));
    const bottle = new THREE.Group();
    bottle.add(new THREE.Mesh(shape('Capsule', 0.16, 0.5, 4, 12), plastic(0x2fbf4a, { transparent: true, opacity: 0.7 })));
    bottle.add(at(new THREE.Mesh(shape('Cylinder', 0.07, 0.07, 0.1), plastic(0xff2a2a)), 0, -0.45, 0));
    bottle.position.set(0, 1, 0.4); bottle.rotation.x = 0.2;
    P().rig.root.add(bottle);
    sfx.whoosh(); toast('SODA POWER');
    add({ update(dt) {
      if (Math.random() < 0.8) burst(P().pos.clone().add(new THREE.Vector3(0, 0.6, 0.4)), { color: 0xd8ffe0, count: 2, speed: 1, up: -6, size: 0.1, life: 0.5 });
      if (!P().has('jetpack')) { P().rig.root.remove(bottle); toast('OUT OF SODA'); sfx.fart(); return false; }
      return true;
    } });
  } },

  k: { name: 'Kick', desc: 'spin kick that sends whatever it hits flying. In the air: dive kick. Hold: tornado, until your stamina runs out.', run() { kickPress(); } },
  l: { name: 'Laser eyes', desc: 'fire two red beams from your eyes. Press again to stop.', run() {
    if (laserOn) { laserOn = false; return; }
    laserOn = true;
    sfx.laser();
    const beams = [-1, 1].map(() => {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 8), glow(0xff1030));
      b.geometry.translate(0, 0.5, 0); b.geometry.rotateX(Math.PI / 2); // lookAt points +z at the target
      G.scene.add(b); return b;
    });
    let t = 0;
    add({ update(dt) {
      t += dt;
      const p = P(), dir = facing();
      const head = p.rig.head.getWorldPosition(new THREE.Vector3());
      const eyes = p.rig.eyes.map(e => e.getWorldPosition(new THREE.Vector3())).sort((a, b) => b.y - a.y); // the top pair, if there are several heads
      beams.forEach((b, i) => {
        if (eyes.length > 1) b.position.copy(eyes[i]).addScaledVector(dir, 0.06 * p.scale);
        else b.position.copy(head).add(new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar((i ? 1 : -1) * 0.15 * p.scale));
        b.lookAt(b.position.clone().add(dir).add(new THREE.Vector3(0, -0.06, 0)));
        b.scale.set(p.scale, p.scale, 22);
      });
      if (Math.random() < 0.05) sfx.laser();
      for (let d = 1; d < 22; d += 1) {
        const pt = head.clone().addScaledVector(dir, d);
        for (const { m, l } of moversNear(pt, 0.3)) punt(m, l);
      }
      if (Math.random() < 0.5) {
        const at2 = head.clone().addScaledVector(dir, rand(3, 14));
        decal(at2.x, at2.z, rand(0, 3), rand(0.3, 0.6), rand(0.3, 0.6));
      }
      if (!laserOn || P().dead) { laserOn = false; beams.forEach(b => G.scene.remove(b)); return false; }
      return true;
    } });
  } },

  m: { name: 'Moo-teor shower', desc: 'flaming cows fall from the sky.', run() {
    const ducks = G.duckMode, cry = ducks ? 'quack' : 'moo'; // Q then M
    if (ducks) combo('cowduck'); else toast('MOO-TEOR SHOWER'); sfx[cry]();
    for (let k = 0; k < 8; k++) {
      const c = ducks ? cowDuck() : cow();
      const target = new THREE.Vector3(P().pos.x + rand(-10, 10), 0, P().pos.z - rand(4, 22));
      if (Math.abs(target.x - P().pos.x) < 2) target.x += 4;
      const low = target.y = groundAt(target.x, target.z);
      const pos = target.clone().add(new THREE.Vector3(rand(-6, 6), 30 + k * 6, 10));
      c.position.copy(pos);
      G.scene.add(c);
      let landed = 0;
      add({ update(dt) {
        if (!landed) {
          pos.lerp(target, Math.min(1, dt * 2.2));
          pos.y -= dt * 8;
          c.position.copy(pos); c.rotation.x += dt * 6; c.rotation.z += dt * 4;
          burst(pos.clone().setY(pos.y + 1), { color: pick([0xff6a00, 0xffc020]), count: 1, glowy: true, size: 0.3, gravity: 3, up: 2, speed: 1, life: 0.5 });
          if (pos.y <= 0.05 + low) {
            landed = 0.01; c.position.y = low; c.rotation.set(0, rand(0, 6), 0);
            sfxAt(target).boom(); G.camShake = Math.max(G.camShake, 0.5 * loudness(target)); setTimeout(() => sfxAt(target)[cry](), 400); c.userData.creature = ducks ? 'cow-duck' : 'cow';
            burst(target.clone().setY(0.3), { color: 0x8a6a4a, count: 20 });
            const crater = new THREE.Mesh(shape('Circle', 1.4, 16), new THREE.MeshBasicMaterial({ color: 0x2a1a10 }));
            crater.rotation.x = -Math.PI / 2; crater.position.copy(target).setY(0.03 + low);
            G.scene.add(crater); setTimeout(() => G.scene.remove(crater), 10000);
            for (const { m, l } of moversNear(target, 2)) punt(m, l);
          }
        } else {
          landed += dt;
          if (ducks) { c.position.x -= Math.cos(c.rotation.y) * dt * -1.6; c.position.z -= Math.sin(c.rotation.y) * dt * 1.6; c.rotation.y += dt * 0.7; c.rotation.x = Math.sin(landed * 11) * 0.16; c.position.y = low + Math.abs(Math.sin(landed * 11)) * 0.12; } // waddles off
          else c.rotation.y += dt * 3; // dazed
          if (landed > 4) { G.scene.remove(c); return false; }
        }
        return true;
      } });
    }
  } },

  n: { name: 'Noclip ghost', desc: 'turn see-through, so cars and trees pass right through you.', run() { if (toggle('ghost')) { sfx.wooo(); toast('wooOOoo'); } else toast('SOLID AGAIN'); } },

  o: { name: 'Opera', desc: 'sing a note so high that windshields shatter and the traffic stops to applaud. Press again to stop.', run() {
    operaOn = !operaOn;
    if (!operaOn) { for (const { m } of G.world.allMovers()) m.stopped = 0; toast('ENCORE OVER'); return; }
    sfx.opera(); toast('♪ AAAAAAAAH ♪');
    for (const { m, l } of G.world.allMovers()) {
      if (!l.lethal) continue;
      m.stopped = Infinity;
      burst(worldPos(m).setY(1.1), { color: 0xbfefff, count: 6, speed: 3 });
    }
  } },

  p: { name: 'Propulsion', desc: 'a burst of speed that nearby drivers will not thank you for.', run() {
    const p = P();
    if (p.has('jetpack')) { // J+P combo
      combo('fuel'); sfx.fart(); sfx.boom();
      buff('yeet', 1.4); p.yeetY = 12; p.vel.z = -24; return;
    }
    buff('fart', 2); sfx.fart(); toast('PFFFT');
    burst(p.pos.clone().add(new THREE.Vector3(0, 0.6, 0.6)), { color: 0x8ad24a, count: 30, speed: 2.5, up: 1, gravity: 0.5, size: 0.35, life: 1.6 });
    for (const { m } of moversNear(p.pos, 7)) m.stopped = 2;
  } },

  q: { name: 'Quack', desc: 'every car turns into a giant rubber duck, and they can still run you over.', run() {
    G.duckMode = !G.duckMode;
    sfx.quack();
    if (G.duckMode) { G.world.reskin(duck, ['car', 'cyclist']); toast('QUACK'); }
    else { G.world.restoreSkins(); toast('CARS AGAIN'); }
  } },

  r: { name: 'Rewind', desc: 'VHS rewind, three seconds back. Always works when you are dead.', run() {
    if (!P().rewind()) return false;
    { sfx.rewind(); document.getElementById('vhs').hidden = false; G.onRewindStart?.(); }
  } },

  s: { name: 'Species swap', desc: 'turn into a different character.', run() {
    const p = P();
    if (!lineup.length) lineup = shuffle(SPECIES_NAMES.filter(n => n !== p.species)); // everyone gets a turn before anyone repeats
    lineup = lineup.filter(n => n !== p.species);
    const i = lineup.findIndex(n => ready.has(n)), next = lineup.splice(Math.max(0, i), 1)[0] ?? 'frog';
    burst(p.pos.clone().setY(1), { color: 0xffffff, count: 26, speed: 3, up: 2, size: 0.3, gravity: 1, life: 1 });
    p.setSpecies(next);
    sfx.ding(); toast(p.rig.name.toUpperCase());
  } },

  t: { name: 'Tongue', desc: 'grapple: zip onto a car and ride it, swing to a lamp post, or yank a barrel over to kick.', run() { tongue(); } },
  u: { name: 'Upside-down', desc: 'the world flips over.', run() { if (toggleG('upsideDown')) { sfx.wooo(); toast('ʎʇᴉʌɐɹƃ'); } else toast('GRAVITY'); } },

  v: { name: 'View', desc: 'cycle the camera: nine ways to watch yourself get run over.', run() { G.nextCamera?.(); } },

  w: { name: 'Wrecking ball', desc: 'a wrecking ball swings round you on a chain. Press again to let go of it.', run() {
    if (ballOn) { ballOn = false; return; }
    ballOn = true; sfx.thud(); toast('WRECKING BALL');
    const iron = plastic(0x3a3f48, { metalness: 0.7 }), ball = new THREE.Group(), links = [];
    ball.add(at(new THREE.Mesh(shape('Sphere', 0.95, 24, 16), iron), 0, 0.95, 0));
    ball.traverse(o => { o.castShadow = true; });
    for (let i = 0; i < 9; i++) { const l = new THREE.Mesh(shape('Torus', 0.13, 0.04, 6, 12), iron); links.push(l); G.scene.add(l); }
    G.scene.add(ball);
    let a = P().yaw, r = 0.5, spin = 2; const pos = new THREE.Vector3(), hit = new Map();
    const strike = (key, fn) => { if ((hit.get(key) ?? -1) < G.time) { hit.set(key, G.time + 0.6); fn(); } };
    add({ update(dt) {
      const p = P();
      spin = Math.min(4.6, spin + dt * 3); a += spin * dt; r += (4.1 * Math.sqrt(p.scale) - r) * Math.min(1, dt * 2.5);
      pos.set(p.pos.x + Math.cos(a) * r, 0, p.pos.z + Math.sin(a) * r); pos.y = 0.25 + Math.max(groundAt(pos.x, pos.z), p.pos.y * 0.6);
      ball.position.copy(pos);
      const hand = p.pos.clone().setY(p.pos.y + 1), end = pos.clone().setY(pos.y + 0.95);
      links.forEach((l, i) => { const k = (i + 0.5) / links.length; l.position.lerpVectors(hand, end, k); l.position.y -= Math.sin(k * Math.PI) * 0.25; l.rotation.set(i % 2 ? Math.PI / 2 : 0, -a, 0); });
      if (!ballOn || p.dead) {
        links.forEach(l => G.scene.remove(l)); G.scene.remove(ball);
        if (!p.dead) { // let go: it flies off and flattens whatever is in the way
          const b = throwMesh(ball, pos, { hx: 0.95, hy: 0.95, hz: 0.95, vel: new THREE.Vector3(-Math.sin(a) * 24, 5, Math.cos(a) * 24), kind: 'ball', mass: 5, credit: true, life: 6 });
          b.grace = 0; sfx.whoosh(); toast('STRIKE');
        }
        ballOn = false; return false;
      }
      for (const { m, l } of moversNear(pos, 1)) strike(m, () => { if (hitVehicle(m, l, 'tornado', 'ball') === 'train') { sfx.bigKick(); spin = 1; } });
      for (const l of G.world.lanes.values()) if (Math.abs(l.z - pos.z) < 1.6) for (const pr of [...l.props]) if (Math.abs(pr.x - pos.x) < 1.2) breakProp(pr, l, new THREE.Vector3(-Math.sin(a) * 15, 8, Math.cos(a) * 15), true);
      return true;
    } });
  } },

  x: { name: 'eXplode', desc: 'burst apart and put yourself back together wrong.', run() {
    const p = P();
    sfx.boom(); G.camShake = 0.8;
    burst(p.pos.clone().setY(1), { color: 0x46c94a, count: 25, speed: 7, size: 0.25 });
    if (!toggle('scrambled')) return toast('FIXED IT');
    toast('SOME ASSEMBLY REQUIRED');
  } },

  y: { name: 'Yeet', desc: 'a hand reaches down from the heavens, picks you up and drops you a few lanes on.', run() {
    const ride = handOfGod();
    if (!ride) { toast('THE HEAVENS ARE BUSY'); return false; }
    add(ride);
  } },

  z: { name: 'Zzz', desc: 'time freezes for everyone except you and one pigeon.', run() {
    if (!toggleG('freeze')) return toast('TIME RESUMES');
    toast('TIME STOP'); sfx.rewind();
    const pg = new THREE.Group(), grey = plastic(0x8a8f9c);
    const body = new THREE.Mesh(shape('Sphere', 0.3, 16, 12), grey); body.scale.set(0.8, 0.8, 1.2); pg.add(at(body, 0, 0.35, 0));
    const head = at(new THREE.Mesh(shape('Sphere', 0.15, 14, 10), plastic(0x6a7aa0)), 0, 0.65, -0.25); pg.add(head);
    const beak = new THREE.Mesh(shape('Cone', 0.04, 0.12, 6), plastic(0x333333)); beak.rotation.x = -Math.PI / 2; head.add(at(beak, 0, 0, -0.18));
    for (const x of [-0.1, 0.1]) pg.add(at(new THREE.Mesh(shape('Cylinder', 0.02, 0.02, 0.2), plastic(0xe08a9a)), x, 0.08, 0));
    const pos = P().pos.clone().add(new THREE.Vector3(-8, 0, -3));
    pg.rotation.y = -Math.PI / 2; pg.userData.creature = 'pigeon';
    G.scene.add(pg);
    let t = 0;
    add({ update(dt) {
      t += dt;
      pos.x += dt * 2.2;
      pg.position.copy(pos);
      head.position.z = -0.25 + Math.sin(t * 10) * 0.08; // head bob
      if (G.freeze <= 0 && t > 1) { G.scene.remove(pg); return false; }
      return true;
    } });
  } },

  ',': { name: 'Comma', desc: 'shrink so small that cars pass right over you, but you run slower too.', run() { if (toggle('tiny')) { sfx.squeak(); toast('comma'); } else { sfx.ding(); toast('FULL SIZE'); } } },

  '.': { name: 'Full stop', desc: 'every car slams on its brakes, then speeds up to make up the time.', run() {
    toast('FULL STOP.'); sfx.screech(); G.camShake = Math.max(G.camShake, 0.5);
    const held = G.world.allMovers().filter(({ m, l }) => l.lethal && m.kind !== 'train').map(({ m }) => m);
    for (const m of held) m.stopped = Math.max(m.stopped ?? 0, 3);
    let t = 0, late = false;
    add({ update(dt) {
      t += dt;
      if (!late && t > 3) { late = true; sfx.honk(); for (const m of held) { m.wasMul = m.speedMul; m.speedMul = (m.speedMul ?? 1) * 1.5; } }
      if (t > 6) { for (const m of held) m.speedMul = m.wasMul; return false; }
      return true;
    } });
  } },

  '/': { name: 'Slash', desc: 'a giant sword cuts everything in front of you in half.', run() {
    const dir = facing(), blade = new THREE.Group(), pos = P().pos.clone().setY(P().pos.y + 0.75), cut = new Set();
    const arc = new THREE.Mesh(SLASH_GEO, glow(0x7fe9ff)); blade.add(arc);
    blade.rotation.set(0, P().yaw, 0); arc.rotation.z = 0.12; G.scene.add(blade);
    sfx.whoosh(); sfx.parry(); G.camShake = Math.max(G.camShake, 0.35);
    let t = 0;
    add({ obj: blade, update(dt) {
      t += dt; pos.addScaledVector(dir, 34 * dt); pos.y = Math.max(pos.y, groundAt(pos.x, pos.z) + 0.5); blade.position.copy(pos);
      const k = Math.min(1, t / 0.1); blade.scale.set(k, 1, k * (1 - t * 0.8));
      for (const { m, l } of G.world.allMovers()) {
        if (!l.lethal || cut.has(m)) continue;
        const d = worldPos(m).setY(0).sub(pos.clone().setY(0)), along = d.dot(dir), side = Math.abs(d.x * dir.z - d.z * dir.x);
        if (Math.abs(along) > 1.4 || side > 3.4 + m.w * 0.3 * Math.abs(dir.z)) continue;
        cut.add(m);
        const wp = worldPos(m), half = m.mesh.clone(true), w = m.w, h = m.h, vel = s => new THREE.Vector3(s * rand(5, 8), rand(8, 12), dir.z * 5);
        const b = launch(m, l, { vel: vel(-1), credit: true });
        if (!b) continue; // trains don't cut
        half.scale.x *= 0.5; m.mesh.scale.x *= 0.5; b.hx = w / 4; b.obj.position.x -= w / 4;
        throwMesh(half, wp.clone().setX(wp.x + w / 4), { hx: w / 4, hy: h / 2, hz: (m.d ?? 1.6) / 2, vel: vel(1), life: 8 });
        addHit(m.score ?? 100, wp, pick(['SLICED', 'HALF PRICE', 'TWO FOR ONE'])); sfx.glass();
        burst(wp.setY(1), { color: [0xc8f6ff, 0xffffff], count: 10, glowy: true, speed: 6, life: 0.4 });
      }
      if (t > 0.45) { G.scene.remove(blade); return false; }
      return true;
    } });
  } },

  "'": { name: 'Blink mode', desc: 'the screen blinks every so often, as if you had eyelids. Press again to stop.', run() {
    blinkIn = blinkOn ? Infinity : 0.4; blinkOn = !blinkOn;
    sfx.squeak(); toast(blinkOn ? 'BLINK MODE' : 'EYES WIDE OPEN');
  } },

  '[': { name: 'Left bracket', desc: 'a giant bracket shoves the traffic away to the left.', run() { shove(-1); } },
  ']': { name: 'Right bracket', desc: 'a giant bracket shoves the traffic away to the right.', run() { shove(1); } },
};

Object.assign(ACTIONS, numberKeys({ add, toggle, toggleG, facing, getOff: () => { if (P().vehicle && !P().vehicle.fromTheme) unequipVehicle(); }, run: k => ACTIONS[k].run() }), {
  '?': { name: 'Surprise', desc: 'does one of the other keys at random.', run() {
    const k = pick(Object.keys(POWERS).filter(k => !'r?'.includes(k) && !recharge[k] && !POWERS[k].on?.()));
    if (!k) { toast('NOTHING IS READY YET'); return false; }
    runAction(k);
  } },
});

// ---------- the punctuation ----------
const SLASH_GEO = (() => { // a flat crescent, points swept back
  const s = new THREE.Shape(); s.moveTo(-4, -1.9); s.quadraticCurveTo(0, 3.4, 4, -1.9); s.quadraticCurveTo(0, 0.4, -4, -1.9);
  return new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false, curveSegments: 24 }).rotateX(-Math.PI / 2);
})();
const BRACKET_GEO = [new RoundedBoxGeometry(0.9, 2.4, 13, 3, 0.22), new RoundedBoxGeometry(2.6, 2.4, 0.9, 3, 0.22)];
function shove(dir) { // out from you: dir 1 goes right, -1 left
  const g = new THREE.Group(), gold = plastic(0xffb81c, { roughness: 0.6 }), z = P().pos.z - 4.5, x0 = P().pos.x;
  g.add(at(new THREE.Mesh(BRACKET_GEO[0], gold), 0, 1.25, 0));
  for (const s of [-1, 1]) g.add(at(new THREE.Mesh(BRACKET_GEO[1], gold), -dir * 0.85, 1.25, s * 6.05));
  g.traverse(o => { o.castShadow = true; }); G.scene.add(g);
  sfx.whoosh(); toast(dir < 0 ? '[ SHOVE' : 'SHOVE ]');
  let t = 0, hit = false;
  add({ obj: g, update(dt) {
    t += dt;
    const k = Math.min(1, t / 0.55), x = x0 + dir * (0.6 + 24 * k * k * (3 - 2 * k)); // starts beside you and sweeps the road clear
    g.position.set(x, 0, z); g.scale.y = Math.min(1, t / 0.1) * (t > 0.8 ? Math.max(0.01, 1 - (t - 0.8) / 0.3) : 1);
    if (t < 0.6) for (const { m, l } of G.world.allMovers()) {
      const p = worldPos(m), ahead = (p.x - x) * dir;
      if (!l.lethal || Math.abs(p.z - z) > 6.6 || ahead < -1 || ahead > m.w / 2 + 1.6) continue;
      punt(m, l, { vel: new THREE.Vector3(dir * rand(18, 26), rand(4, 8), rand(-3, 1)) }); sfx.crunch();
    }
    if (!hit && k === 1) { hit = true; sfx.bigKick(); G.camShake = Math.max(G.camShake, 0.6); }
    if (t > 1.1) { G.scene.remove(g); return false; }
    return true;
  } });
}
// Blink mode: now and then the eyelids close for a moment. Slow and dark, never a flash.
let blinkOn = false, blinkIn = Infinity;
export const stopBlink = () => { blinkOn = false; blinkIn = Infinity; document.getElementById('eyelids').classList.remove('shut'); }; // a new run starts with your eyes open
function blink() {
  const el = document.getElementById('eyelids');
  el.classList.remove('shut'); void el.offsetWidth; el.classList.add('shut');
  blinkIn = Math.random() < 0.2 ? 0.75 : rand(2.5, 6); // sometimes a quick second one
}

// ---------- every active key recharges: secs = how long it lasts, wait = recharge for the instant ones ----------
// Kick, tongue, jump, the camera, the species swap and blink mode are always free.
const RECHARGE = 6;
const has = name => () => P().has(name);
const POWERS = {
  a: { label: 'anvil', wait: 4 }, f: { label: 'fireball', wait: 2 }, m: { label: 'moo-teors', wait: 12 }, p: { label: 'propulsion', wait: 4 },
  r: { label: 'rewind', wait: 15 }, y: { label: 'yeet', wait: 9 },
  b: { label: 'ride', on: () => !!P().vehicle && !P().vehicle.fromTheme }, // stays until you get off
  c: { label: 'clones', secs: 15, on: () => clones.length > 0 }, d: { label: 'disco', secs: 12, on: () => G.disco > 0 }, e: { label: 'earthquake', secs: 8, on: () => G.quake > 0 },
  q: { label: 'ducks', secs: 12, on: () => !!G.duckMode }, u: { label: 'upside-down', secs: 10, on: () => G.upsideDown > 0 }, x: { label: 'scrambled', secs: 12, on: has('scrambled') },
  g: { label: 'giant', secs: 8, on: has('giant') }, h: { label: 'big head', secs: 6, on: has('balloon') },
  i: { label: 'invisible', secs: 8, on: has('invisible') }, n: { label: 'ghost', secs: 8, on: has('ghost') },
  j: { label: 'jetpack', on: has('jetpack') }, // brings its own timer
  l: { label: 'laser eyes', secs: 6, on: () => laserOn }, o: { label: 'opera', secs: 7, on: () => operaOn },
  w: { label: 'wrecking ball', secs: 10, on: () => ballOn }, z: { label: 'time stopped', secs: 6, on: () => G.freeze > 0 },
  ',': { label: 'comma', secs: 7, on: has('tiny') }, // the rest happen at once, so they only recharge
  ...numberPowers,
  '.': { label: 'full stop', wait: 10 }, '/': { label: 'slash', wait: 4 }, '[': { label: 'shove left', wait: 6 }, ']': { label: 'shove right', wait: 6 },
};
const left = {}, recharge = {};
export function updatePowers(dt) {
  const p = P();
  if (p.dead && recharge.r && (recharge.r -= dt) <= 0) delete recharge.r;
  if (p.dead || p.rewinding) return;
  for (const k in recharge) if ((recharge[k] -= dt) <= 0) delete recharge[k];
  for (const k in left) {
    const w = POWERS[k];
    if (w.on() && (left[k] -= dt) <= 0) ACTIONS[k].run(); // same as pressing it again
    if (!w.on()) { delete left[k]; recharge[k] = w.rest ?? RECHARGE; if ('ghinj,1'.includes(k)) p.grace = Math.max(p.grace, 1.5); } // time to get clear
  }
}
export const powerList = () => [...Object.keys(left).filter(k => POWERS[k].secs).map(k => `${POWERS[k].label} ${Math.max(0, left[k]).toFixed(1)}s`), ...(P().lives > 0 ? ['spare life'] : []), ...(blinkOn ? ['blink mode'] : [])];
export const rechargeList = () => Object.keys(recharge).map(k => `<span>${POWERS[k].label}<b>${Math.ceil(recharge[k])}</b></span>`).join('');

export const actionList = () => Object.entries(ACTIONS).sort(([a], [b]) => /\d/.test(a) - /\d/.test(b)).map(([k, a]) => ({ key: k.toUpperCase(), name: a.name, desc: a.desc + (POWERS[k]?.secs ? ` Lasts ${POWERS[k].secs} seconds.` : '') }));

export function runAction(key) {
  if (G.player) G.player.stillT = 0; // stop fidgeting
  const a = ACTIONS[key];
  if (!a) return;
  if (P().dead && key !== 'r') return;
  const w = POWERS[key], wasOn = w?.on?.();
  if (w && !w.on?.() && recharge[key] && !P().dead) return toast(`READY IN ${Math.ceil(recharge[key])}`);
  if (a.run() === false) return; // it didn't happen, so it costs nothing
  if (!wasOn && key !== 'r') used(key);
  comboKey(key, !wasOn);
  if (w?.wait) recharge[key] = w.wait;
  else if (w?.on()) left[key] = w.secs ?? Infinity;
}

// ---------- per-frame upkeep ----------
export function updateActions(dt) {
  if (blinkOn && (blinkIn -= dt) <= 0) blink();
  for (let i = ents.length - 1; i >= 0; i--) if (!ents[i].update(dt)) ents.splice(i, 1);
  updateLoose(dt);
  const p = P(), rig = p.rig;
  if (p.has('ghost') !== !!rig.ghosted) setGhost(rig, p.has('ghost'));
  if (p.has('invisible') !== !!rig.invis) setInvisible(rig, p.has('invisible'));
  if (p.has('scrambled') && !p.dead) {
    // head where your butt was, upside down; arms where the legs go
    rig.head.position.y = 0.35; rig.head.rotation.z = Math.PI;
    rig.armL.rotation.z = Math.PI; rig.armR.rotation.z = -Math.PI;
  } else if (rig.headY !== undefined) { rig.head.position.y = rig.headY; rig.head.rotation.z = 0; }
  if (rig.headY === undefined) rig.headY = rig.head.position.y;
  if (p.vehicle && !p.vehicle.fromTheme) {
    p.vehicle.left -= dt;
    if (p.vehicle.left <= 0) unequipVehicle();
  }
  if (rig.head.scale.x > 1.05 && !p.has('balloon')) rig.head.scale.lerp(new THREE.Vector3(1, 1, 1), 0.15);
}

export const livingClones = () => clones, operaPlaying = () => operaOn;
export const addEnt = add; // anything with an update(dt) that lasts a while
export function clearActions() {
  for (const o of [left, recharge]) for (const k in o) delete o[k];
  for (const e of ents) if (e.obj) G.scene.remove(e.obj);
  for (const c of clones) G.scene.remove(c.root); endFuneral();
  G.sixth = 0; ents.length = 0; clones.length = 0; laserOn = false; operaOn = false; ballOn = false;
}

export { THEMES };
