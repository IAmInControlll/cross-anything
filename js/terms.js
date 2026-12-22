import * as THREE from 'three';
import { G, rand, pick, shuffle, clamp, laneOf, toast } from './game.js';
import { sfx, addSfx, burst } from './fx.js';
import { C } from './combat.js';
import { throwMesh } from './physics.js';
import { rollerGap, pushRollerBack } from './roller.js';
import { ready } from './characters.js';
import { cow } from './scenery.js';
import { PROPS, copy } from './lifeprops.js';
import { at, group, slab, ball, tube, weld, MATTE, GLOSS } from './kit.js';
import { R } from './record.js';

// Life event: the terms and conditions. The world waits while you read them. What is behind you doesn't.
// Accept, and one of the real clauses (DEALS) comes true a little later.
const { min, max, abs, exp } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
addSfx(({ tone, noise }) => ({
  unroll: () => { noise({ dur: 0.5, vol: 0.4, freq: 700, f1: 2600, type: 'bandpass', q: 0.8 }); tone({ type: 'sine', f0: 120, f1: 60, dur: 0.2, vol: 0.4, delay: 0.38 }); },
  smallprint: () => noise({ dur: 0.05, vol: 0.09, freq: 3200, f1: 2200, type: 'bandpass', q: 1.2 }),
}));

// ---------- your shoes, leaving ----------
function shoe() { const g = group(); g.add(at(slab(0.2, 0.09, 0.46, 0xf2ecdc, MATTE, 0.03), 0, 0.05, 0), at(slab(0.18, 0.13, 0.28, 0xc8402e, MATTE, 0.05), 0, 0.14, 0.08), at(ball(0.1, 0xc8402e, MATTE, 14, 10), 0, 0.12, -0.12), at(tube(0.085, 0.09, 0.12, 0xc8402e, MATTE, 14), 0, 0.23, 0.12)); for (const z of [-0.04, 0.02]) g.add(at(slab(0.13, 0.016, 0.022, 0xf6f1e4, GLOSS, 0.005), 0, 0.215, z)); return weld(g); }
const SHOE = shoe();
(function warm() { if (!G.compile) return setTimeout(warm, 90); G.compile(group(copy(SHOE))).catch(() => {}); })();

// say: the small print, exactly as you agreed to it. go(p): start it, and return { update(dt), stop() }
const over = (p, name, secs) => p.buffs.set(name, max(secs, p.buffs.get(name) ?? 0));
export const DEALS = {
  shoes: { say: 'Your shoes now belong to us.', secs: 9, go(p) {
    for (const s of [-1, 1]) { const m = copy(SHOE); m.traverse(o => { o.castShadow = true; }); throwMesh(m, p.pos.clone().add(V(s * 0.2, 0.3, 0)), { hx: 0.12, hy: 0.14, hz: 0.24, vel: V(s * 4, 11, 3), ang: V(rand(-8, 8), 3, rand(-8, 8)), kind: 'prop', mass: 0.2, life: 6, noCollide: true }); }
    sfx.pop(); const v = p.vel.clone(); // nothing to hold on with: you keep going the way you were going
    return { update(dt) { if (p.flying || p.vehicle || p.dashT > 0 || p.carry > 0) return void v.copy(p.vel); v.lerp(p.vel, 1 - exp(-3.2 * dt)); v.y = p.vel.y; p.vel.set(v.x * 1.02, p.vel.y, v.z * 1.02); if (p.onGround && v.length() > 3 && Math.random() < dt * 22) burst(p.pos.clone().setY(p.pos.y + 0.06), { count: 2, color: 0xf2ecdc, speed: 1.2, up: 0.8, size: 0.06, life: 0.4 }); } };
  } },
  coins: { say: 'We may collect any coins we notice on you.', secs: 9, go(p) {
    let next = 0; return { update(dt) { if ((next -= dt) > 0) return; next = 0.42; const n = G.coins > 0; if (n) { G.coins--; p.updateNecklace(); } else C.points = max(0, C.points - 60); burst(p.pos.clone().setY(p.pos.y + 1.2), { count: n ? 4 : 2, color: [0xffe27a, 0xffb52e], glowy: true, speed: 1.6, up: 9, size: 0.1, life: 0.9, gravity: -3 }); sfx.till(); } };
  } },
  cows: { say: 'Traffic may be replaced with cattle at any time.', secs: 11, go() { const w = G.world; w.reskin(cow); sfx.ding(); return { stop() { if (G.world === w) w.restoreSkins(); } }; } },
  gravity: { say: 'Full gravity is only included in the paid version.', secs: 9, go() { return { update() { G.moonGravity = max(G.moonGravity, 0.2); } }; } },
  flip: { say: 'We may turn your view over to check underneath.', secs: 6, go() { sfx.whoosh(); return { update() { G.upsideDown = max(G.upsideDown, 0.1); } }; } },
  light: { say: 'Your trial of daylight may end without notice.', secs: 10, go() { return { update() { G.night = max(G.night, 0.2); } }; } },
  size: { say: 'You may turn out smaller than shown in the picture.', secs: 9, can: p => !p.has('giant'), go(p) { sfx.squeak(); return { update() { over(p, 'tiny', 0.2); } }; } },
  parcels: { say: 'You agree to receive parcels from our partners.', secs: 9, go(p) {
    let next = 0; return { update(dt) { if ((next -= dt) > 0) return; next = rand(0.25, 0.45); const g = new THREE.Vector3(p.pos.x + rand(-7, 7), p.pos.y + 15, p.pos.z - rand(2, 13)); throwMesh(copy(PROPS.parcel), g, { hx: 0.35, hy: 0.28, hz: 0.3, vel: V(rand(-1, 1), -8, 0), ang: V(rand(-3, 3), rand(-2, 2), rand(-3, 3)), kind: 'prop', mass: 0.5, credit: true, life: 10 }); } };
  } },
  double: { say: 'We may send somebody else in your place.', secs: 10, can: p => !p.vehicle && [...ready].some(s => s !== p.species), go(p) {
    const was = p.species, now = pick([...ready].filter(s => s !== was)), swap = k => { p.setSpecies(k); p.rig.root.position.copy(p.pos); sfx.pop(); burst(p.pos.clone().setY(p.pos.y + 1), { count: 14, color: 0xffffff, speed: 3, up: 2, size: 0.1, life: 0.5 }); }; swap(now);
    return { stop() { if (G.player === p && !p.dead && p.species === now) swap(was); } };
  } },
  queue: { say: 'When we are busy, everybody else goes first.', secs: 9, go() { sfx.bigHorn(); return { update() { G.rush = max(G.rush, 0.2); } }; } },
};
const PADDING = ['In this agreement, “you” means you and “we” does not.', 'By reading this you agree to have read it.', 'These terms replace the last ones, which you didn’t read either.', 'Nothing here is legal advice, or any other kind of advice.', 'If you are unhappy you may write to us, and we will keep the letter in a drawer.', 'We use cookies and we will not be sharing them.', 'You may cancel at any time before you were born.', 'This is the only paragraph that contains the word “free”.',
  'Your call may be recorded and played at parties.', 'We are not responsible for weather, regret or Tuesdays.', 'Our prices may go up as well as further up.', 'Any luck you find on the premises belongs to the premises.', 'You will be asked to rate this agreement out of five.', 'We take your privacy seriously, and then we sell it.', 'Section 9 has been removed and we would rather not talk about it.', 'Batteries were included in the previous version of this agreement.', 'If any part of this turns out to be nonsense, the rest still counts.', 'You confirm that you are not a robot, unless you are the robot.', 'Side effects may include walking, talking and Mondays.', 'Staff are asked not to shake the customer.', 'This paragraph is only here to make the scroll longer.'];

let deal = null, unread = []; // what you signed, and when it comes for you
export const termsPage = items => `<div class="tcCreep"></div><div class="tcRoll"><i class="rod"></i><div class="tcPage"><h2>Terms and conditions</h2><div class="tcSee"><div class="tcText"><p class="lead">We have updated the terms of being alive. This is version 48.2, and you should read all of it.</p>${items.join('')}<p class="end">You have reached the end, and nobody has done that before.</p></div></div><div class="tcKeys keyhint"></div><div class="tcBar"><i></i></div></div><i class="rod"></i></div>`;
export const terms = K => ({ can: () => !G.player.flying && !G.world.theme(laneOf(G.player.pos.z)).autoRun, go() {
  const p = G.player, all = shuffle([...Object.keys(DEALS), ...PADDING]), no = {}; let sec = 1, sub = 0;
  const items = all.map(x => { if (++sub > 4) { sec++; sub = 1; if (sec === 9) sec++; } const n = `${sec}.${sub}`; if (DEALS[x]) no[x] = n; return `<p><b>${n}</b> ${DEALS[x]?.say ?? x}</p>`; });
  let y = 0, t = 0, long = 1, v = 0, tick = 0;
  K.show(termsPage(items), 'tc');
  const $ = s => K.sheet.querySelector(s), text = $('.tcText'), keys = $('.tcKeys'), bar = $('.tcBar i'), creep = $('.tcCreep'); let state = '';
  const draw = () => { const now = y >= long - 2 ? 'end' : 'top'; if (now === state) return; state = now; keys.innerHTML = `<span><b>A</b> accept it all</span>` + (now === 'end' ? '<span class="now"><b>D</b> decline</span>' : '<span><b>↓</b> hold to read on</span><span class="dim">You can only decline at the bottom</span>'); };
  const wheel = e => { y += e.deltaY * 0.8; }; addEventListener('wheel', wheel, { passive: true });
  p.vel.set(0, 0, 0); G.keys.clear(); pushRollerBack(13); G.creep = 0.4; G.lifePace = 0.001; sfx.unroll(); draw();
  const shut = () => { p.grace = max(p.grace, 1.6); p.iframes = max(p.iframes, 1.2); pushRollerBack(8); };
  return {
    keys: { includes: () => true }, // nothing else works while you are holding this
    stop() { removeEventListener('wheel', wheel); G.creep = undefined; G.keys.delete('ArrowDown'); G.keys.delete('ArrowUp'); },
    key(k) {
      if (t < 0.45) return;
      if (k === 'ArrowDown' || k === 'ArrowUp') { G.keys.add(k); y += k === 'ArrowDown' ? 26 : -26; return; }
      if (k === ' ') { y += 220; return; }
      if (k === 'a') {
        if (!unread.length) unread = shuffle(Object.keys(DEALS)); const i = unread.findIndex(d => DEALS[d].can?.(p) ?? true), d = unread.splice(max(0, i), 1)[0];
        deal = { d, no: no[d], wait: rand(9, 16), world: G.world }; R.terms = 'accepted'; sfx.stamp(); shut(); K.over('YOU AGREED TO ALL OF IT');
      } else if (k === 'd') {
        if (state !== 'end') { sfx.wrong(); keys.classList.remove('no'); void keys.offsetWidth; keys.classList.add('no'); return; }
        R.terms = 'declined'; sfx.ding(); shut(); K.over('YOU ACTUALLY READ IT ALL', 1500);
      }
    },
    update(dt) {
      t += dt; p.drag = 0; p.vel.set(0, p.vel.y, 0); p.grace = max(p.grace, 0.3); p.iframes = max(p.iframes, 0.3); G.lifePace = 0.001; if (p.dead) return;
      long = max(1, text.scrollHeight - text.parentElement.clientHeight); // held down it takes about five seconds, however big the screen
      const want = (G.keys.has('ArrowDown') ? 1 : 0) - (G.keys.has('ArrowUp') ? 1 : 0); v += (want * long / 5 - v) * (1 - exp(-7 * dt)); y = clamp(y + v * dt, 0, long);
      text.style.transform = `translateY(${-y.toFixed(1)}px)`; bar.style.height = `${(y / long * 100).toFixed(1)}%`; if (abs(v) > 30 && (tick -= dt) < 0) { tick = 0.11; sfx.smallprint(); } draw();
      creep.style.setProperty('--near', max(0, min(1, 1 - (rollerGap() - 1.7) / 11.3)).toFixed(3));
    },
  };
} });

// is it time? Signed for in one run, void in the next
export function dealDue(dt) {
  if (!deal) return false; if (deal.world !== G.world) { deal = null; return false; }
  return (deal.wait -= dt) <= 0;
}
export function dealGo(K) {
  const { d, no } = deal, p = G.player, D = DEALS[d]; if (!(D.can?.(p) ?? true)) { deal.wait = 4; return null; }
  deal = null; R.clause = d; toast(`CLAUSE ${no} STARTS NOW`, 1.8); sfx.stamp(); const fx = D.go(p); let t = 0;
  K.hint([], `You agreed to clause ${no}: “${D.say}”`);
  return { keys: '', key() {}, stop() { fx.stop?.(); }, update(dt) { t += dt; fx.update?.(dt); if (t > D.secs) K.over('THAT CLAUSE HAS RUN OUT'); } };
}
// for testing: sign for a particular one
G.signFor = (d, wait = 0) => { if (DEALS[d]) deal = { d, no: '4.2', wait, world: G.world }; return Object.keys(DEALS); };
