import * as THREE from 'three';
import { G, rand, pick, laneOf, groundAt, toast } from './game.js';
import { plastic, sfx, sfxAt, burst, dust, shockwave } from './fx.js';
import { bake, variant, cloneVariant } from './bake.js';
import { duck, cow, bananaCar } from './world.js';
import { makeProp } from './vehicles.js';
import { launch, breakProp, spawnDriver, throwMesh } from './physics.js';
import { addHit } from './combat.js';
import { list } from './record.js';

// Random events that interrupt the run. Each one gives you something new to kick.
const actors = [];
const lanesNear = (z, r) => [...G.world.lanes.values()].filter(l => Math.abs(l.z - z) < r);

// ---------- a stampede of businessmen ----------
function suitModel() {
  const g = new THREE.Group(), suit = plastic(0x2b2f3a), skin = plastic(pick([0xf1c27d, 0xe0ac69, 0x8d5524, 0xffdbac])), add = (geo, m, x, y, z, to = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); to.add(o); return o; };
  add(new THREE.CapsuleGeometry(0.19, 0.42, 4, 10), suit, 0, 0.95, 0);
  add(new THREE.BoxGeometry(0.1, 0.3, 0.05), plastic(0xffffff), 0, 1.08, -0.17);
  add(new THREE.BoxGeometry(0.045, 0.28, 0.05), plastic(0xd2202a), 0, 1.06, -0.19);
  add(new THREE.SphereGeometry(0.16, 12, 9), skin, 0, 1.46, 0);
  add(new THREE.SphereGeometry(0.168, 12, 8, 0, 7, 0, 1.4), plastic(0x2a1c12), 0, 1.49, 0.02);
  for (const [x, y, len, k] of [[-0.1, 0.62, 0.42, 0], [0.1, 0.62, 0.42, 1], [-0.25, 1.18, 0.36, 1], [0.25, 1.18, 0.36, 0]]) {
    const piv = new THREE.Group(); piv.position.set(x, y, 0); piv.userData.live = true; piv.userData.beat = k;
    add(new THREE.CapsuleGeometry(0.065, len, 3, 8), suit, 0, -len / 2, 0, piv);
    if (x === 0.25) add(new THREE.BoxGeometry(0.08, 0.26, 0.38), plastic(0x5a3420), 0, -0.55, 0, piv);
    g.add(piv);
  }
  return bake(g);
}
function stampede() {
  toast('LATE FOR A MEETING'); sfx.siren();
  const dir = pick([-1, 1]), p = G.player;
  for (let i = 0; i < 34; i++) {
    const g = variant('suit', 5, suitModel).clone(true), limbs = g.children.filter(o => o.userData.live);
    const pos = new THREE.Vector3(p.pos.x - dir * rand(17, 38), 0, p.pos.z - rand(-1, 11)), v = rand(7.5, 10);
    g.rotation.y = dir > 0 ? -Math.PI / 2 : Math.PI / 2; g.userData.creature = 'businessman'; G.scene.add(g);
    actors.push({ g, t: 0, update(dt) {
      this.t += dt; pos.x += dir * v * dt;
      const ph = this.t * 15 + i;
      g.position.copy(pos).setY(groundAt(pos.x, pos.z) + Math.abs(Math.sin(ph)) * 0.09);
      for (const l of limbs) l.rotation.x = Math.sin(ph + (l.userData.beat ? Math.PI : 0)) * 1;
      const d = Math.hypot(pos.x - p.pos.x, pos.z - p.pos.z), kicking = p.spinT > 0 || p.has('tornado') || p.has('fury') || p.has('giant') || p.dive || p.dashT > 0;
      const l = G.world.lane(laneOf(pos.z)), run = l?.lethal && l.movers.some(m => Math.abs(m.x - pos.x) < m.w / 2 && Math.abs(l.z - pos.z) < 0.9);
      if ((kicking && d < 2 * p.scale) || run) {
        const away = pos.clone().sub(p.pos).setY(0).normalize();
        spawnDriver(pos.clone().setY(0.6), run ? new THREE.Vector3(Math.sign(l.speed) * 9, 7, 0) : away.multiplyScalar(13).setY(6));
        if (!run) { sfxAt(pos).kick(); addHit(40, pos.clone(), pick(['FIRED', 'PINK SLIP', 'OUT OF OFFICE', 'DOWNSIZED'])); }
        return false;
      }
      if (d < 0.6 && !p.dead) { p.vel.x = dir * 9; p.carry = 0.12; } // shoved along by the crowd
      return Math.abs(pos.x - p.pos.x) < 45;
    } });
  }
}

// ---------- one enormous rubber duck ----------
function bigDuck() {
  toast('BIG DUCK'); sfx.quack();
  const p = G.player, dir = pick([-1, 1]), g = new THREE.Group(), d = cloneVariant('skin duck', 1, duck); g.add(d);
  d.scale.setScalar(3.6); if (dir < 0) d.rotation.y = Math.PI;
  const pos = new THREE.Vector3(p.pos.x - dir * 38, 0, p.pos.z - 7); G.scene.add(g);
  let q = 0;
  actors.push({ g, t: 0, update(dt) {
    this.t += dt; q -= dt; pos.x += dir * 13 * dt;
    g.position.copy(pos).setY(groundAt(pos.x, pos.z) + Math.abs(Math.sin(this.t * 5)) * 0.8); g.rotation.x = Math.sin(this.t * 5) * 0.14;
    if (q <= 0) { q = 0.63; sfxAt(pos).thud(); if (Math.abs(pos.x - p.pos.x) < 22) { sfxAt(pos).quack(); G.camShake = Math.max(G.camShake, 0.4); } dust(pos.clone(), 10, 0xc8c0b0, 4, 0.5); }
    for (const l of lanesNear(pos.z, 3.6)) {
      if (l.lethal) for (const m of [...l.movers]) if (m.kind !== 'train' && Math.abs(m.x - pos.x) < m.w / 2 + 3.6) { launch(m, l, { vel: new THREE.Vector3(dir * rand(12, 20), rand(12, 18), rand(-7, 7)), credit: false, depth: 1 }); sfx.crunch(); }
      for (const pr of [...l.props]) if (Math.abs(pr.x - pos.x) < 3.6) breakProp(pr, l, new THREE.Vector3(dir * 16, 9, rand(-5, 5)), false);
    }
    if (!p.dead && !p.riding && Math.hypot(pos.x - p.pos.x, pos.z - p.pos.z) < 4 && p.pos.y < 3) { p.vy = 17; p.onGround = false; p.pos.y += 0.3; p.grace = Math.max(p.grace, 1.3); p.vel.x = dir * 8; p.carry = 0.4; sfx.whoosh(); toast('DUCKED'); }
    return Math.abs(pos.x - p.pos.x) < 55;
  } });
}

// ---------- barrels from the sky ----------
function airDrop() {
  toast('BARREL DELIVERY'); sfx.siren();
  let left = 14, t = 0.5; const p = G.player;
  actors.push({ g: null, update(dt) {
    t -= dt; if (t > 0) return left > 0;
    t = rand(0.15, 0.4); left--;
    const pos = new THREE.Vector3(p.pos.x + rand(-11, 11), 18, p.pos.z - rand(3, 15)), pr = makeProp('barrel');
    const b = throwMesh(pr.mesh, pos, { hx: pr.hx, hy: pr.hy, hz: pr.hx, vel: new THREE.Vector3(0, -6, 0), kind: 'prop', mass: 0.6, explosive: true, life: 10 });
    b.depth = 1; shockwave(pos.clone().setY(0), 1.5, 0xff6a3a);
    return left > 0;
  } });
}

const rushHour = () => { G.rush = 9; toast('RUSH HOUR: DOUBLE POINTS'); sfx.bigHorn(); };
const moon = () => { G.moonGravity = 10; toast('MOON GRAVITY'); };
const night = () => { G.night = 14; toast('WHO TURNED THE SUN OFF'); };
const sneeze = () => { G.world.reskin(pick([bananaCar, cow, duck])); sfx.ding(); toast('THE NARRATOR SNEEZED'); };
const jelly = () => { G.jelly = 10; toast('JELLY HOUR'); };

// a shuffled deck, so events don't repeat until you've seen them all
const EVENTS = [stampede, bigDuck, airDrop, rushHour, stampede, bigDuck, airDrop, rushHour, moon, night, sneeze, jelly];
let deck = [], wait = 12, turn = Math.random() < 0.5;
export function resetChaos() { G.stopLife?.(); for (const a of actors) if (a.g) G.scene.remove(a.g); actors.length = 0; wait = rand(9, 13); }
export function addChaos(fn) { EVENTS.push(fn); }
G.weather = airDrop;
export { EVENTS };
export function updateChaos(dt, slowDt) {
  for (let i = actors.length - 1; i >= 0; i--) if (!actors[i].update(slowDt)) { if (actors[i].g) G.scene.remove(actors[i].g); actors.splice(i, 1); }
  if (G.player.dead || G.noChaos || G.lifeOn || G.under || G.still) return; // one thing at a time, and nothing at all near the bench
  if ((wait -= dt) > 0) return;
  wait = rand(9, 14); if (G.life && (turn = !turn)) return void G.life(); // life events and plain chaos take turns
  if (!deck.length) deck = [...EVENTS].sort(() => Math.random() - 0.5);
  const event = deck.pop(); list('events', event.name); event();
}
