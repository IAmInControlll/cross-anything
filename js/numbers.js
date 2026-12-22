import * as THREE from 'three';
import { G, rand, pick, laneOf, groundAt, toast } from './game.js';
import { plastic, glow, burst, dust, shockwave, sfx } from './fx.js';
import { bodies, explode, launch, throwMesh } from './physics.js';
import { addHit } from './combat.js';
import { STYLES, announceStyle } from './player.js';
import { pushRollerBack } from './roller.js';
import { chaser, chaserInfo } from './chaser.js';
import { openHand } from './hand.js';

// The number row. actions.js hands over its helpers, so these behave like every other key.
const P = () => G.player, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const near = (pos, r) => G.world.allMovers().filter(({ m, l }) => l.lethal && Math.hypot(Math.max(0, Math.abs(m.x - pos.x) - m.w / 2), l.z - pos.z) < r);

// ---------- hamster ball ----------
const BALL = 1.22;
let ballModel = null;
export function ballShell() {
  if (!ballModel) {
    const clear = plastic(0xbfe8ff, { transparent: true, opacity: 0.2, roughness: 0.15, clearcoat: 1, depthWrite: false }), band = plastic(0xff7a2e, { transparent: true, opacity: 0.75, roughness: 0.4 }), dark = plastic(0x2b4a5a, { transparent: true, opacity: 0.55, roughness: 0.6 });
    ballModel = new THREE.Group();
    ballModel.add(new THREE.Mesh(new THREE.SphereGeometry(BALL, 40, 28), clear));
    const seam = new THREE.Mesh(new THREE.TorusGeometry(BALL, 0.045, 10, 64), band); seam.rotation.y = Math.PI / 2; ballModel.add(seam);
    for (const s of [-1, 1]) { const cap = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 8, 32), band); cap.position.x = s * BALL * 0.94; cap.rotation.y = Math.PI / 2; ballModel.add(cap); }
    for (let k = 0; k < 40; k++) { // air slots, so you can see it roll
      const y = 1 - (k + 0.5) / 20, a = k * 2.4, r = Math.sqrt(1 - y * y), slot = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.13, 3, 8), dark);
      slot.position.set(y, Math.cos(a) * r, Math.sin(a) * r).multiplyScalar(BALL); slot.lookAt(0, 0, 0); ballModel.add(slot);
    }
  }
  return ballModel.clone(true);
}

// ---------- eight ball ----------
let eightModel = null;
function eightBall() {
  if (!eightModel) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d');
    x.fillStyle = '#16171b'; x.fillRect(0, 0, 1024, 512);
    for (const cx of [256, 768]) { x.fillStyle = '#f3eee0'; x.beginPath(); x.arc(cx, 256, 92, 0, 7); x.fill(); x.fillStyle = '#16171b'; x.font = '130px "Lilita One", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('8', cx, 264); }
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    eightModel = new THREE.Mesh(new THREE.SphereGeometry(1.4, 36, 24), plastic(0xffffff, { map, roughness: 0.3, clearcoat: 0.8 })); eightModel.castShadow = true;
  }
  const g = new THREE.Group(), m = eightModel.clone(); m.position.y = 1.4; g.add(m); return g;
}

let trampModel = null;
function trampoline() {
  if (!trampModel) {
    trampModel = new THREE.Group();
    const mat = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.05, 36), plastic(0x23262e)), rim = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.12, 10, 40), plastic(0x2f7fd6));
    mat.position.y = 0.42; rim.position.y = 0.42; rim.rotation.x = Math.PI / 2; trampModel.add(mat, rim);
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2, leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.42, 8), plastic(0xb8bec6)); leg.position.set(Math.cos(a) * 1.18, 0.21, Math.sin(a) * 1.18); trampModel.add(leg); }
  }
  return trampModel.clone(true);
}

const HOLE = new THREE.MeshBasicMaterial({ color: 0x000000 });
const ringMat = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
const HOT = ringMat(0xff8a3a), VIOLET = ringMat(0x9a5cff);

export function numberKeys({ add, toggle, toggleG, facing, getOff, run }) {
  return {
    1: { name: 'Hamster ball', desc: 'roll about in a giant plastic ball. Traffic bounces you around like a pinball, and it floats.', run() {
      if (!toggle('ball')) { sfx.glass(); toast('POP'); return; }
      getOff(); toast('HAMSTER BALL'); sfx.jump();
      const p = P(), g = ballShell(), roll = new THREE.Quaternion(), step = new THREE.Quaternion(), axis = V(), was = p.pos.clone(); let vy = 0;
      G.scene.add(g);
      add({ obj: g, update() {
        const s = p.rig.root.scale.y || 1, dx = p.pos.x - was.x, dz = p.pos.z - was.z, d = Math.hypot(dx, dz);
        if (d > 1e-4 && d < 3) { axis.set(dz / d, 0, -dx / d); roll.premultiply(step.setFromAxisAngle(axis, d / BALL / s)); }
        was.copy(p.pos); g.quaternion.copy(roll); g.scale.setScalar(s); g.position.set(p.pos.x, p.pos.y + (BALL - 0.06) * s, p.pos.z);
        if (p.onGround && vy < -5) { p.vy = -vy * 0.55; p.onGround = false; sfx.land(); }
        vy = p.vy;
        if (!p.has('ball') || p.dead) { G.scene.remove(g); burst(g.position.clone(), { color: [0xbfe8ff, 0xff7a2e], count: 18, speed: 5, size: 0.12, life: 0.7 }); return false; }
        return true;
      } });
    } },

    2: { name: 'Trampoline', desc: 'one enormous bounce. Try to land on something.', run() {
      const p = P(), g = trampoline(); getOff();
      g.position.copy(p.pos).setY(groundAt(p.pos.x, p.pos.z)); G.scene.add(g);
      p.riding = p.dive = null; p.vy = 21; p.onGround = false; p.pos.y += 0.3; sfx.jump(); sfx.squeak(); toast('BOING');
      let t = 0, down = false;
      add({ obj: g, update(dt) {
        t += dt; g.scale.y = 1 + Math.sin(t * 30) * 0.35 * Math.exp(-t * 5);
        if (!down && t > 0.3 && p.vy < 0) p.grace = Math.max(p.grace, 0.35); // don't get run over by where you land
        if (!down && t > 0.3 && (p.onGround || p.dead || p.flying)) {
          down = true;
          if (p.onGround && !p.dead) { shockwave(p.pos, 6, 0xffffff); dust(p.pos, 14); sfx.boom(); G.camShake = Math.max(G.camShake, 0.8); for (const { m, l } of near(p.pos, 5)) if (launch(m, l, { vel: V((m.x - p.pos.x) * 2, rand(11, 16), (l.z - p.pos.z) * 3 - 2) })) addHit(m.score ?? 100, V(m.x, 1.5, l.z), pick(['BOING', 'BELLY FLOP', 'SPLASHDOWN'])); }
        }
        if (t > 6) { G.scene.remove(g); return false; }
        return true;
      } });
    } },

    3: { name: 'Magnet', desc: 'every coin nearby comes flying to you.', run() {
      if (!toggle('magnet')) return;
      sfx.wooo(); toast('MAGNETIC PERSONALITY');
      add({ update(dt) {
        const p = P(), here = laneOf(p.pos.z);
        if (!p.has('magnet') || p.dead) return false;
        for (let i = here - 6; i <= here + 9; i++) { const l = G.world.lane(i); if (l) for (const c of [...l.coins]) {
          const dx = p.pos.x - c.position.x, dz = p.pos.z - l.z - c.position.z, d = Math.hypot(dx, dz);
          if (d > 16) continue;
          if (d < 1) { l.group.remove(c); l.coins.splice(l.coins.indexOf(c), 1); G.coins++; sfx.coin(); p.updateNecklace(); continue; }
          const v = Math.min(d, dt * (10 + 60 / d)); c.position.x += dx / d * v; c.position.z += dz / d * v;
        } }
        return true;
      } });
    } },

    4: { name: 'Black hole', desc: 'swallows the traffic in front of you, then changes its mind.', run() {
      const at = P().pos.clone().addScaledVector(facing(), 8).setY(2.6), g = new THREE.Group(), held = new Set();
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.9, 32, 20), HOLE), a = new THREE.Mesh(new THREE.RingGeometry(1.05, 2, 48), HOT), b = new THREE.Mesh(new THREE.RingGeometry(1.3, 2.7, 48), VIOLET);
      a.rotation.x = -1.2; b.rotation.x = -1.35; b.rotation.y = 0.2; g.add(core, a, b); g.position.copy(at); G.scene.add(g);
      sfx.slowmo(); toast('BLACK HOLE'); let t = 0;
      add({ obj: g, update(dt) {
        t += dt; const s = Math.min(1, t * 3) * (1 + Math.sin(t * 25) * 0.03) * (t > 2.3 ? Math.max(0.05, 1 - (t - 2.3) * 4) : 1); g.scale.setScalar(s); a.rotation.z += dt * 9; b.rotation.z -= dt * 6;
        if (t < 2.1) for (const { m, l } of near(at, 3 + t * 3)) { const body = launch(m, l, { vel: V(0, 6, 0) }); if (body) { held.add(body); addHit(m.score ?? 100, V(m.x, 1.5, l.z), pick(['SLURP', 'EVENT HORIZON', 'SPAGHETTI'])); } }
        for (const body of bodies) if (held.has(body)) { const to = at.clone().sub(body.obj.position), d = to.length() || 1; body.vel.copy(to).multiplyScalar(Math.min(14, d * 5) / d).add(V(-to.z, 0, to.x).multiplyScalar(5 / d)); body.grace = 0.2; }
        if (t < 2.55) return true;
        G.scene.remove(g);
        for (const body of bodies) if (held.has(body)) body.vel.set(rand(-22, 22), rand(8, 18), rand(-20, 2));
        explode(at.clone(), 1.5, true); G.camShake = 1; return false;
      } });
    } },

    5: { name: 'High five', desc: 'a giant hand slaps the road ahead and flattens the traffic.', run() {
      const at = P().pos.clone().addScaledVector(facing(), 6.5), g = openHand(), low = at.y = groundAt(at.x, at.z); let t = 0, hit = false;
      g.scale.setScalar(4.2); g.rotation.y = P().yaw; G.scene.add(g); sfx.whoosh(); toast('HIGH FIVE');
      add({ obj: g, update(dt) {
        t += dt; const k = Math.min(1, t / 0.32); g.position.copy(at).setY(low + (t < 0.32 ? 16 * (1 - k * k) + 0.45 : t < 0.95 ? 0.45 : 0.45 + (t - 0.95) ** 2 * 60));
        if (!hit && k === 1) {
          hit = true; sfx.boom(); sfx.bigKick(); shockwave(at, 8, 0xffffff); dust(at, 24); G.camShake = Math.max(G.camShake, 1);
          for (const { m, l } of near(at, 3.6)) { if (m.kind === 'train') continue; m.mesh.scale.y = 0.18; m.h = 0.3; m.speedMul = 0.5; m.stopped = 1; addHit(m.score ?? 100, V(m.x, 1.5, l.z), pick(['UP TOP', 'DOWN LOW', 'TOO SLOW'])); }
        }
        if (t > 1.5) { G.scene.remove(g); return false; }
        return true;
      } });
    } },

    6: { name: 'Sixth sense', desc: 'everything goes into slow motion except you.', run() { if (toggleG('sixth')) { sfx.slowmo(); toast('SIXTH SENSE'); } else toast('BACK TO SPEED'); } },

    7: { name: 'Lucky seven', desc: 'pull the lever: fury, seven coins, full stamina, or cows.', run() {
      const p = P(), prize = pick(['fury', 'coins', 'stamina', 'cows']); sfx.jingle();
      let t = 0;
      toast('7 · 7 · ...');
      add({ update(dt) {
        t += dt; if (t < 0.7) return true;
        if (p.dead) return false;
        if (prize === 'fury') { p.buffs.set('fury', 7); toast('JACKPOT: FURY'); sfx.parry(); }
        else if (prize === 'coins') { G.coins += 7; p.updateNecklace(); toast('SEVEN COINS'); for (let k = 0; k < 7; k++) setTimeout(() => sfx.coin(), k * 70); burst(p.pos.clone().setY(2), { count: 24, color: [0xffe27a, 0xffb52e], glowy: true, speed: 5, up: 5, size: 0.1, life: 1 }); }
        else if (prize === 'stamina') { p.stamina = 1; p.dashT = 0; toast('FULL STAMINA'); sfx.ding(); }
        else run('m');
        return false;
      } });
    } },

    8: { name: 'Eight ball', desc: 'send a pool ball the size of a van through the traffic.', run() {
      const dir = facing(), g = eightBall(), at = P().pos.clone().addScaledVector(dir, 2.6).setY(0.1);
      const b = throwMesh(g, at, { hx: 1.3, hy: 1.4, hz: 1.3, vel: dir.clone().multiplyScalar(24).setY(2), ang: V(dir.z * 14, 0, -dir.x * 14), kind: 'ball', mass: 9, credit: true, life: 6 });
      b.grace = 0; sfx.bigKick(); toast('EIGHT BALL');
      let t = 0; add({ update(dt) { t += dt; b.vel.x = dir.x * 23; b.vel.z = dir.z * 23; return t < 1.3; } }); // nothing stops it for a while
    } },

    9: { name: 'Nine lives', desc: 'carry a spare life, so the next thing that kills you doesn’t.', run() {
      const p = P(); if (p.lives > 0) { toast('ONE AT A TIME'); return false; }
      p.lives = 1; sfx.ding(); toast('SPARE LIFE'); burst(p.pos.clone().setY(1), { count: 20, color: [0xff7aa8, 0xffffff], glowy: true, speed: 3, up: 3, size: 0.09, life: 0.8 });
    } },

    0: { name: 'Zero gravity', desc: 'you jump like an astronaut, and nearby cars just drift away.', run() {
      if (!toggleG('moonGravity')) return toast('GRAVITY IS BACK');
      sfx.wooo(); toast('ZERO GRAVITY');
      for (const { m, l } of near(P().pos, 9)) if (launch(m, l, { vel: V(l.speed * 0.4, rand(5, 9), rand(-2, 1)), ang: V(rand(-1, 1), rand(-1, 1), rand(-1, 1)), moon: true })) addHit(50, V(m.x, 1.5, l.z), 'ADRIFT');
    } },

    '-': { name: 'Minus', desc: 'subtracts everything on the next road.', run() {
      const from = laneOf(P().pos.z);
      for (let i = from + 1; i < from + 12; i++) {
        const l = G.world.lane(i); if (!l?.lethal || !l.movers.length) continue;
        const gone = l.movers.splice(0);
        for (const m of gone) { l.group.remove(m.mesh); if (Math.abs(m.x - P().pos.x) < 22) burst(V(m.x, 0.9, l.z), { color: 0xffffff, count: 8, speed: 3, size: 0.25, life: 0.6 }); }
        l.spawnT = 2.5; sfx.ding(); toast(`MINUS ${gone.length}`); return;
      }
      toast('NOTHING TO SUBTRACT'); return false;
    } },

    '=': { name: 'Equals', desc: 'evens the odds: whatever is chasing you is shoved a long way back.', run() { pushRollerBack(34); (chaser() === 'taxes' ? sfx.till : sfx.death)(); shockwave(P().pos, 9, 0xb58cff); G.camShake = Math.max(G.camShake, 0.5); toast(chaserInfo().seat); } },

    '`': { name: 'Funny walk', desc: 'cycles eight ways of running, from ninja to penguin.', run() { const p = P(); p.style = (p.style + 1) % STYLES.length; announceStyle(p.style); } },
  };
}

export const numberPowers = {
  1: { label: 'hamster ball', secs: 10, rest: 8, on: () => P().has('ball') }, 2: { label: 'trampoline', wait: 7 }, 3: { label: 'magnet', secs: 10, on: () => P().has('magnet') },
  4: { label: 'black hole', wait: 14 }, 5: { label: 'high five', wait: 7 }, 6: { label: 'sixth sense', secs: 5, rest: 9, on: () => G.sixth > 0 }, 7: { label: 'lucky seven', wait: 15 },
  8: { label: 'eight ball', wait: 6 }, 9: { label: 'spare life', rest: 40, on: () => P().lives > 0 }, 0: { label: 'zero gravity', secs: 8, on: () => G.moonGravity === Infinity },
  '-': { label: 'minus', wait: 8 }, '=': { label: 'equals', wait: 20 }, '?': { label: 'random', wait: 3 },
};
