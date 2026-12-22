import * as THREE from 'three';
import { G, rand, pick, clamp, shuffle, laneOf, groundAt, toast } from './game.js';
import { sfx, sfxAt, burst, popup } from './fx.js';
import { PROPS, copy } from './lifeprops.js';
import { spawnDriver } from './physics.js';
import { addHit } from './combat.js';
import { pushRollerBack } from './roller.js';
import { textFrom } from './notify.js';
import { R } from './record.js';

// Life event: somebody waves at you. Wave back, and it was for the person behind you. Don't, and it was for you.
const { sin, abs, min, max, PI, hypot, atan2, exp } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const near = (k, dt) => 1 - exp(-k * dt), turnTo = (a, b, k) => a + atan2(sin(b - a), Math.cos(b - a)) * k;

export const wave = K => ({ can: () => !G.player.flying && !G.player.vehicle && G.world.theme(laneOf(G.player.pos.z)).name !== 'THE FLOOR IS LAVA', go() {
  const p = G.player, [one, two] = shuffle([...PROPS.people]), side = p.pos.x > 0 ? -1 : 1;
  const make = (m, x, z) => { const g = K.put(copy(m)), part = n => g.children.filter(o => o.name === n); g.rotation.order = 'YXZ'; return { g, legs: part('leg'), arms: part('arm').sort((a, b) => a.position.x - b.position.x), pos: V(x, 0, z), yaw: PI, ph: rand(0, 6), spd: 0, lean: 0, mode: 'wave' }; };
  const them = make(one, clamp(p.pos.x + side * rand(0.8, 2.2), -40, 40), p.pos.z - 10); let friend = null, phase = 'see', t = 0, call = 0, oh = false;
  toast('SOMEBODY IS WAVING AT YOU', 1.6); K.hint([['W', 'wave back']], 'Do you know them?');
  // walk, wave, open arms, hug, or not
  const pose = (w, dt) => {
    w.ph += dt * (w.spd > 0.2 ? 3 + w.spd * 1.5 : 0); const wet = G.world.lane(laneOf(w.pos.z))?.water, run = min(1, w.spd / 3);
    const [L, Rt] = w.arms; const to = { wave: [[0, -0.1], [0.1, 2.6 + sin(t * 12) * 0.42]], open: [[0.9, -1.15], [0.9, 1.15]], hug: [[1.35, 0.5], [1.35, -0.5]], sad: [[0.1, -0.05], [0.1, 0.05]] }[w.mode], e = near(w.mode === 'sad' ? 3 : 14, dt);
    for (const [a, q] of [[L, to[0]], [Rt, to[1]]]) { a.rotation.x += (q[0] - a.rotation.x) * e; a.rotation.z += (q[1] - a.rotation.z) * e; }
    w.legs.forEach(l => { l.rotation.x = sin(w.ph + (l.userData.beat > 0 ? PI : 0)) * 0.65 * run; });
    w.lean += ((w.mode === 'sad' ? -0.2 : w.mode === 'hug' ? -0.08 : 0) - w.lean) * near(4, dt);
    w.g.position.copy(w.pos).setY((wet ? -0.24 : groundAt(w.pos.x, w.pos.z)) + abs(sin(w.ph)) * 0.05 * run + (w.mode === 'wave' ? abs(sin(t * 6)) * 0.1 : w.mode === 'hug' ? abs(sin(t * 7)) * 0.05 : 0)); w.g.rotation.set(w.lean, w.yaw, w.mode === 'hug' ? sin(t * 3.5) * 0.09 : 0);
    if (wet && w.spd > 0.5 && Math.random() < dt * 12) burst(w.pos.clone().setY(0.05), { count: 2, color: 0xbfe8f4, speed: 1.6, up: 2, size: 0.06, life: 0.4 });
  };
  const walk = (w, x, z, v, dt, clear) => { const dx = x - w.pos.x, dz = z - w.pos.z, d = hypot(dx, dz), s = min(v, d * 6); w.spd = s; if (d > 0.02) { w.pos.x += dx / d * min(d, s * dt); w.pos.z += dz / d * min(d, s * dt); if (d > 0.3) w.yaw = turnTo(w.yaw, atan2(-dx, -dz), near(10, dt)); } if (clear) K.bowl(w.pos, V(dx / (d || 1), 0, -0.6), 0.9); return d; };
  const face = (w, o, dt) => { w.yaw = turnTo(w.yaw, atan2(w.pos.x - o.x, w.pos.z - o.z), near(9, dt)); };
  const off = (w, sad) => { K.drop(w.g); w.g.rotation.set(sad ? -0.2 : 0, 0, 0); K.stroll({ g: w.g, limbs: w.g.children.filter(o => o.userData.live), ph: w.ph, t: 9 }); };
  const arm = (x, z, e, w) => { const r = p.rig, k = r.elbowR?.rotation.x < -0.05 ? -1 : 1; r.armR.rotation.x += (x - r.armR.rotation.x) * w; r.armR.rotation.y *= 1 - w; r.armR.rotation.z += (z - r.armR.rotation.z) * w; if (r.elbowR) r.elbowR.rotation.x += (k * e - r.elbowR.rotation.x) * w; };
  return {
    get keys() { return phase === 'see' ? 'w' : ''; },
    key() {
      if (t < 0.3) return; phase = 'back'; t = 0; R.waved = 'back'; K.hint([], 'You wave back with a big smile.'); sfx.natter(p.species === 'robot' ? 160 : 260, 3); pushRollerBack(11); p.vel.set(0, 0, 0);
      friend = make(two, clamp(p.pos.x + side * 1.75, -41, 41), p.pos.z + 6.5); friend.yaw = 0; friend.mode = 'open'; them.mode = 'open'; sfxAt(them.pos).natter(300, 6);
    },
    update(dt) {
      t += dt;
      for (const w of friend ? [them, friend] : [them]) if (K.kicked(w.pos)) {
        for (const o of friend ? [them, friend] : [them]) { K.drop(o.g); spawnDriver(o.pos.clone().setY(0.7), K.away(o.pos, 12, 8)); }
        sfx.bigKick(); addHit(150, w.pos.clone(), phase === 'see' ? 'THEY WERE ONLY WAVING' : 'YOU KICKED THEM APART'); return K.over('');
      }
      if (phase === 'see') {
        if (t < 3.4 && them.pos.z > p.pos.z - 6.5) { them.spd = max(2, -p.vel.z); them.pos.z -= them.spd * dt; K.bowl(them.pos, V(0, 0, -1), 0.9); } else if (them.pos.z < p.pos.z - 6.8) { them.spd = 3.5; them.pos.z += them.spd * dt; K.bowl(them.pos, V(0, 0, 1), 0.9); } else them.spd = 0; // comes close enough to be seen, then jogs backwards to stay in front of you, still waving
        face(them, p.pos, dt); if ((call -= dt) <= 0) { call = 1.5; sfxAt(them.pos).natter(310, 3); }
        if (t > 5.5 || them.pos.z > p.pos.z - 2.6) { phase = 'hurt'; t = 0; R.waved = 'ignored'; them.mode = 'sad'; them.spd = 0; toast('THEY REALLY WERE WAVING AT YOU', 2); sfxAt(them.pos).groan?.(); K.hint([], 'They lower their hand.'); }
      } else if (phase === 'hurt') {
        them.pos.z = min(them.pos.z, p.pos.z - 1.6); if (t < 0.8) face(them, p.pos, dt); else them.yaw = turnTo(them.yaw, 0, near(2.5, dt));
        if (t > 3) { off(them, true); textFrom('Somebody', K.face, pick(['I was waving at you earlier, by the way', 'I saw you today but you didn’t see me', 'Did I do something to upset you?'])); return K.over(''); }
      } else {
        p.grace = max(p.grace, 0.3); p.iframes = max(p.iframes, 0.3); p.drag = 0; p.stillT = 0; G.lifePace = 0.5;
        const hx = clamp(p.pos.x + side * 1.75, -41, 41), hz = p.pos.z + 0.75, met = phase === 'hug';
        if (!met) { // straight past you, arms out
          const beside = them.pos.z < p.pos.z - 1.2, d1 = walk(them, beside ? hx - side * 0.5 : hx - side * 0.25, beside ? p.pos.z - 1 : hz, t > 2.5 ? 10 : 6.5, dt, true), d2 = walk(friend, hx + side * 0.25, hz, t > 2.5 ? 7 : 3.4, dt, false);
          if (!beside && d1 < 0.14 && d2 < 0.14 || t > 6) { phase = 'hug'; t = 0; them.mode = friend.mode = 'hug'; toast('THEY WERE WAVING AT SOMEBODY ELSE', 2.2); sfxAt(them.pos).natter(320, 7); K.hint([], 'They haven’t seen each other in years.'); }
        } else {
          them.pos.set(hx - side * 0.23, 0, hz); friend.pos.set(hx + side * 0.23, 0, hz); them.spd = friend.spd = 0; them.yaw = turnTo(them.yaw, -side * PI / 2, near(12, dt)); friend.yaw = turnTo(friend.yaw, side * PI / 2, near(12, dt)); // side on, so you get a good view of it
          if (t > 0.9 && !oh) { oh = true; popup(p.pos.clone().setY(p.pos.y + 1.9), 'OH NO'); sfx.squeak(); }
        }
        // you: turn and wave, then watch them go by, then find something to do with the hand
        const look = met ? friend.pos : them.pos; p.yaw = turnTo(p.yaw, atan2(p.pos.x - look.x, p.pos.z - look.z), near(met ? 4 : 9, dt));
        if (!met) arm(0.15, 2.5 + sin(t * 13) * 0.35, 0.35, min(1, t * 6)); else if (t < 1.2) arm(0.15, 2.5 - t * 0.5, 0.4, 1); else arm(0.5, 2.3, 1.5 + sin(t * 20) * 0.2, 1);
        if (met && t > 3) { p.grace = max(p.grace, 1.5); off(them); off(friend); return K.over('PRETEND YOU WERE STRETCHING', 300); }
      }
      pose(them, dt); if (friend) pose(friend, dt);
    },
    stop() {},
  };
} });
