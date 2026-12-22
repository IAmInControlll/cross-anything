import * as THREE from 'three';
import { G, rand, pick, clamp, shuffle, laneOf, groundAt, toast } from './game.js';
import { sfx, sfxAt, addSfx, burst, dust, shockwave, popup, smoke } from './fx.js';
import { C, addHit } from './combat.js';
import { throwMesh, launch, spawnDriver, explode } from './physics.js';
import { makeVehicle } from './vehicles.js';
import { pushRollerBack } from './roller.js';
import { makeCharacter, ready } from './characters.js';
import { measure, cadence, sprint } from './run.js';
import { seated, solve } from './rides.js';
import { textFrom } from './notify.js';
import { working } from './work.js';
import { busy } from './sixseven.js';
import { PROPS, copy, MUM } from './lifeprops.js';
import { list } from './record.js';
import { wave } from './wave.js';
import { terms, termsPage, dealDue, dealGo } from './terms.js';

// Life happens while you are busy running from Death. One event at a time, a few seconds each.
// Each entry in LIFE starts an event and returns { update(dt, slow), keys, key(k), stop() }:
// dt is your time, slow is the world's; keys are the keys it borrows; stop() undoes anything stopLife() doesn't.
const { sin, cos, min, max, abs, PI, hypot, sign, atan2, exp } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const P = () => G.player, near = (k, dt) => 1 - exp(-k * dt), turnTo = (a, b, k) => a + atan2(sin(b - a), cos(b - a)) * k;
let S = null, pending = 0, deck = [], last = '';

addSfx(({ tone, noise, sing }) => ({
  ring: () => { [659, 784, 988, 784, 659, 988].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.17, vol: 0.15, delay: i * 0.12 })); for (const d of [0, 0.4]) tone({ type: 'square', f0: 74, f1: 70, dur: 0.3, vol: 0.06, delay: d }); },
  // somebody talking, no words: pitch is how high the voice is
  natter: (pitch = 300, n = 6, big = 1.12) => { let at = 0; for (let i = 0; i < n; i++) { const d = rand(0.09, 0.16), f = pitch * rand(0.86, 1.18), v = pick(['a', 'o', 'ae', 'e', 'i']); sing({ pitch: [[0, f], [0.4, f * 1.12], [1, f * (i === n - 1 ? 1.35 : 0.9)]], mouth: [[0, pick(['u', 'i'])], [0.4, v], [1, v]], dur: d, vol: 0.2, size: big, breath: 0.12, delay: at }); at += d + rand(0.01, 0.05); } },
  waspBuzz: (k = 1) => { const f = rand(195, 215) * k; tone({ type: 'sawtooth', f0: f, f1: f * rand(0.92, 1.1), dur: 0.24, vol: 0.26, vibrato: 14 }); },
  bells: (k = 1) => { for (let i = 0; i < 10; i++) for (const f of [1870, 2430]) tone({ type: 'triangle', f0: f / k, dur: 0.09, vol: 0.11, delay: i * 0.055 }); },
  boing: () => { tone({ type: 'sine', f0: 130, f1: 520, dur: 0.35, vol: 0.6, vibrato: 40 }); tone({ type: 'triangle', f0: 260, f1: 900, dur: 0.2, vol: 0.2 }); },
  stretch: (k = 1) => tone({ type: 'triangle', f0: 150 + k * 60, f1: 175 + k * 80, dur: 0.18, vol: 0.32, vibrato: 20 }),
  knock: () => { for (const d of [0, 0.16, 0.32]) { noise({ dur: 0.07, vol: 0.4, freq: 700, f1: 200, delay: d }); tone({ type: 'sine', f0: 170, f1: 90, dur: 0.09, vol: 0.3, delay: d }); } },
  flat: () => [880, 740, 587, 440].forEach((f, i) => tone({ type: 'sine', f0: f, dur: 0.2, vol: 0.16, delay: i * 0.14 })),
  boot: () => [440, 587, 880].forEach((f, i) => tone({ type: 'sine', f0: f, dur: 0.24, vol: 0.16, delay: i * 0.13 })),
  tut: () => { for (const d of [0, 0.17]) noise({ dur: 0.05, vol: 0.4, freq: 2600, f1: 1500, type: 'bandpass', q: 1.5, delay: d }); },
  gust: () => noise({ dur: 1.4, vol: 0.75, freq: 420, f1: 1100, type: 'bandpass', q: 0.7 }),
}));

// ---------------- the screen ----------------
const box = document.createElement('div'); box.id = 'life'; box.innerHTML = '<div id="lifeSheet" hidden></div><div id="lifeTag" hidden></div><div id="lifeHint" hidden><div class="keyhint"></div><p></p></div>'; document.body.insertBefore(box, document.getElementById('flash'));
const sheet = box.children[0], tag = box.children[1], tip = box.children[2], spot2 = new THREE.Vector3();
// a name floating over somebody's head, kept on the screen
function label(text, pos) { spot2.copy(pos).project(G.camera); tag.hidden = spot2.z > 1; if (tag.textContent !== text) tag.textContent = text; tag.style.transform = `translate(-50%,-100%) translate(${clamp((spot2.x * 0.5 + 0.5) * innerWidth, 250, innerWidth - 130).toFixed(1)}px,${clamp((0.5 - spot2.y * 0.5) * innerHeight, 215, innerHeight - 170).toFixed(1)}px)`; }
const flat = document.createElement('div'); flat.id = 'flatPhone'; flat.innerHTML = '<svg viewBox="0 0 60 30"><rect x="2" y="2" width="50" height="26" rx="6" fill="none" stroke="currentColor" stroke-width="3"/><path d="M54 11h4v8h-4z" fill="currentColor"/><path class="juice" d="M6 6h4v18H6z"/></svg><b></b>'; document.querySelector('#map .screen').append(flat);
const caps = list => list.map(([k, does]) => `<span><b>${k}</b> ${does}</span>`).join('');
let hinted = '';
function hint(list, line = '') { // what to press, and what is being said to you
  const html = caps(list), all = html + line; if (all === hinted) return; hinted = all;
  tip.children[0].innerHTML = html; tip.children[1].textContent = line; tip.hidden = false;
}
const unhint = () => { hinted = ''; tip.hidden = true; };
function show(html, cls) { sheet.className = cls; sheet.innerHTML = html; sheet.hidden = false; }

// a call you have answered: the big phone shrinks into the corner where the map is, and what they say goes in a bubble beside it
const bubble = document.createElement('div'); bubble.id = 'callSays'; bubble.hidden = true; box.append(bubble);
function pickUp() {
  const m = document.getElementById('map').getBoundingClientRect(), r = m.height ? m : { left: 16, right: 180, top: innerHeight - 330, height: 316, width: 164 }, h = sheet.firstChild.offsetHeight;
  sheet.classList.add('small'); Object.assign(sheet.style, { left: `${r.left + r.width / 2}px`, top: `${r.top + r.height / 2}px`, scale: r.height / h }); sheet.querySelector('small').textContent = 'on the phone'; sheet.querySelector('.scr>p').textContent = 'to you';
  bubble.style.left = `${r.right + 26}px`; bubble.style.bottom = `${innerHeight - r.top - r.height * 0.45}px`; document.body.classList.add('onCall');
}
function hangUp() { if (!document.body.classList.contains('onCall')) return; document.body.classList.remove('onCall'); bubble.hidden = sheet.hidden = true; for (const k of ['left', 'top', 'scale']) sheet.style[k] = ''; }

// ---------------- helpers ----------------
const put = o => { G.scene.add(o); S.things.push(o); return o; };
const drop = o => { if (!o) return; G.scene.remove(o); const i = S?.things.indexOf(o) ?? -1; if (i >= 0) S.things.splice(i, 1); };
const pay = (n, pos) => { C.points += n; popup((pos ?? P().pos).clone().setY((pos ?? P().pos).y + 2), `+${n}`, 'big'); };
function over(text, points = 0) { if (points) pay(points); stopLife(); if (text) toast(text, 1.9); }
const lashing = p => p.spinT > 0 || p.has('tornado') || p.has('fury') || p.has('giant') || p.dive || p.dashT > 0;
const kicked = (pos, r = 1.9) => { const p = P(); return lashing(p) && hypot(pos.x - p.pos.x, pos.z - p.pos.z) < r * p.scale && abs(pos.y - p.pos.y) < 2.5 * p.scale; };
const away = (pos, v = 13, up = 7) => pos.clone().sub(P().pos).setY(0).normalize().multiplyScalar(v).setY(up);
const wet = z => !!G.world.lane(laneOf(z))?.water;
// sweep traffic out of the way of something that isn't stopping
function bowl(pos, dir, r = 1.4) { for (const l of G.world.lanes.values()) if (l.lethal && abs(l.z - pos.z) < r) for (const m of [...l.movers]) if (m.kind !== 'train' && abs(m.x - pos.x) < m.w / 2 + r) { launch(m, l, { vel: V(dir.x * 13 + rand(-3, 3), rand(9, 13), dir.z * 9 + rand(-3, 3)), credit: false, depth: 1 }); sfxAt(pos).crunch(); } }
// put a hand somewhere (a point in the world); returns where the palm got to
const palm = V(), pole = V(), reachAt = V();
function reach(rig, i, world, w = 1) {
  const B = seated(rig), arm = i ? rig.armR : rig.armL, el = i ? rig.elbowR : rig.elbowL, side = i ? 1 : -1; if (!B || !el) return null;
  rig.root.updateMatrixWorld(true); arm.parent.worldToLocal(reachAt.copy(world));
  if (B.winged) pole.set(side * 0.4, 0.8, 0.5); else pole.set(side * 0.7, -0.75, 0.2);
  solve(arm, el, B.up, B.palm, B.winged ? -1 : 1, reachAt, pole.normalize(), w); arm.updateMatrixWorld(true);
  return el.localToWorld(palm.set(0, -B.palm, 0));
}
const heads = new Map(), hb = new THREE.Box3();
function headSize(rig) { // half its width and height, once per character
  let h = heads.get(rig.name); if (h) return h;
  const q = rig.head.quaternion.clone(), yaw = rig.root.rotation.y, k = rig.root.scale.x; rig.head.quaternion.identity(); rig.root.rotation.y = 0; rig.root.updateMatrixWorld(true);
  hb.setFromObject(rig.head); const c = rig.head.getWorldPosition(V()); h = { wide: clamp((hb.max.x - hb.min.x) / 2 / k, 0.13, 0.3), top: max(0.1, (hb.max.y - c.y) / k), mid: clamp((hb.max.y + hb.min.y) / 2 / k - c.y / k, -0.1, 0.2) };
  rig.head.quaternion.copy(q); rig.root.rotation.y = yaw; heads.set(rig.name, h); return h;
}

const HANDSET = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6.6 10.8c1.500 2.800 3.800 5.100 6.600 6.600l2.200-2.200c.3-.3.7-.4 1-.2 1.100.4 2.300.6 3.600.6.600 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.600 21 3 13.400 3 4c0-.6.4-1 1-1h3.500c.6 0 1 .4 1 1 0 1.200.2 2.400.6 3.600.1.3 0 .7-.2 1z"/></svg>';
const ringing = n => `<div class="phone"><div class="scr"><small>${n ? 'she knows you hung up' : 'mobile'}</small><h2>Frog’s mum</h2><div class="who"><img src="${MUM}" alt=""></div><p>${n ? 'calling again' : 'is calling'}</p><div class="btns"><span class="no">${HANDSET}</span><span class="yes">${HANDSET}</span></div><div class="keyhint"><span><b>D</b> decline</span><span><b>A</b> answer</span></div></div></div>`; // n: how many times you have hung up on her
const letter = n => `<div class="letter"><small>By hand, at speed</small><h2>Rent</h2><p>Dear tenant,</p><p>It is due. It was due yesterday too.</p><p class="sum">You owe: <b>whatever you’ve got</b></p><p class="sum">You have: <b>${n} coin${n === 1 ? '' : 's'}</b></p><p>The boiler is your problem.</p><p class="sig">Your landlord</p><div class="due">Due</div><div class="keyhint"><span><b>P</b> pay</span><span><b>N</b> not today</span></div></div>`;

// The first time the browser draws one of these panels it has to stop and work out how. So each is shown once while nobody is
// running, too faint to see. The photo of Mum comes last of all the things that get ready behind the menu, so wait for that.
const pause = ms => new Promise(r => setTimeout(r, ms)), quiet = () => !S && sheet.hidden && (!G.running || P()?.dead);
(async () => {
  while (!MUM) await pause(200);
  for (const [html, cls] of [[ringing(0), 'mum'], [termsPage([]), 'tc'], [letter(3), 'rent']]) {
    while (!quiet()) await pause(400);
    show(html, cls + ' unseen'); await pause(800); if (!S) sheet.hidden = true;
  }
})();

// ======================= the events =======================
// what the events in files of their own (wave.js, terms.js) get to work with
const K = { put, drop, over, kicked, away, bowl, hint, show, sheet, stroll: s => { G.scene.add(s.g); strays.push(s); }, get face() { return FACE; } };
const LIFE = {
  wave: wave(K), terms: terms(K),
  // ---------- your mum rings ----------
  mum: { go() {
    const ASK = [['Are you eating properly?', 'a'], ['Have you got a coat on?', 'a'], ['That isn’t traffic, is it?', 'd'], ['You’re not near a road?', 'a'], ['Is somebody chasing you?', 'd'], ['Did you get my email?', 'a'], ['Am I on speaker?', 'd'], ['Are you sitting down?', 'a'], ['Is this a bad time?', 'd']];
    const HELLO = ['Hello love, it’s only me.', 'Oh, you’re alive then.', 'Finally! I’ve been ringing all day.', 'Hello? Is this thing on?', 'It’s your mother. I won’t keep you.', 'I had a feeling something was chasing you.'], BYE = { all: 'Good. Love you. Look both ways.', some: 'We’ll talk about this on Sunday.', none: 'I’m not angry, I’m just disappointed.' };
    const say = (text, keys = []) => { bubble.innerHTML = `<p>${text}</p>${keys.length ? `<div class="keyhint">${caps(keys)}</div>` : ''}`; bubble.hidden = false; bubble.style.animation = 'none'; void bubble.offsetWidth; bubble.style.animation = ''; sfx.push(); };
    let phase = '', t = 0, n = 0, beep = 0, asks = [], right = 0, cur = null, phone = null, cloud = null;
    const ring = () => {
      phase = 'ring'; t = 0; beep = 0; G.lifePace = 0.3; unhint();
      show(ringing(n), 'mum');
    };
    const talk = () => {
      pickUp(); G.lifePace = 0.75; asks = shuffle(ASK).slice(0, 3); phone = put(copy(PROPS.phone)); G.handsFull = true; phase = 'hello'; t = 0; unhint(); say(P().species === 'frog' ? pick(HELLO) : pick(['Hello love. You sound different.', 'That’s not my Frog. Well, you’ll do.', 'You’re not Frog. Are you eating, though?']));
    };
    const next = () => { t = 0; cur = asks.pop(); if (cur) { phase = 'talk'; say(cur[0], [['A', 'yes'], ['D', 'no']]); } else { phase = 'bye'; say(right === 3 ? BYE.all : right ? BYE.some : BYE.none); } };
    const done = () => { drop(phone); G.handsFull = false; hangUp(); if (right === 3) { P().grace = max(P().grace, 6); over('SHE BELIEVED ALL OF IT', 2000); } else if (right) over('SHE HAS HER DOUBTS', 500); else sulk('SHE’S JUST DISAPPOINTED'); };
    const sulk = text => { phase = 'sulk'; t = 0; sheet.hidden = true; G.lifePace = 1; toast(text, 2.2); cloud = put(copy(PROPS.guilt)); cloud.scale.setScalar(0.01); P().drag = 0.72; hint([['A', 'say sorry']], 'Guilt slows you down.'); };
    ring();
    return {
      get keys() { return phase === 'sulk' ? 'a' : phase === 'gap' || phase === 'police' || phase === 'hello' || phase === 'bye' ? '' : 'ad'; },
      key(k) {
        if (phase === 'ring') {
          if (t < 0.35) return; // you were already pressing it
          if (k === 'a') { sfx.boot(); talk(); return; }
          sfx.flat(); sheet.hidden = true;
          if (n++) { textFrom('Frog’s mum', MUM, 'Fine.'); sulk('SHE’S JUST DISAPPOINTED'); } else { phase = 'gap'; t = 0; G.lifePace = 1; textFrom('Frog’s mum', MUM, 'Did you just hang up on me?'); }
        } else if (phase === 'talk') { const ok = k === cur[1]; if (ok) { right++; sfx.ding(); } else { sfx.wrong(); popup(P().pos.clone().setY(2.2), 'WRONG ANSWER'); } next(); }
        else if (phase === 'sulk') { sfx.ding(); over('SHE’S BRINGING SOUP', 300); }
      },
      update(dt) {
        const p = P(); t += dt;
        if (phase === 'ring') {
          sheet.style.setProperty('--in', min(1, t / 7).toFixed(3)); if ((beep -= dt) <= 0) { beep = 1.5; sfx.ring(); }
          if (t > 7.5) { // rang out: she assumes the worst
            phase = 'police'; t = 0; sheet.hidden = true; G.lifePace = 1; textFrom('Frog’s mum', MUM, 'No answer so I’ve rung the police x'); toast('SHE REPORTED YOU MISSING', 2.2); sfx.siren();
            const cars = G.world.allMovers().filter(({ m, l }) => m.kind === 'car' && m.type !== 'police' && l.z < p.pos.z + 3 && l.z > p.pos.z - 24).slice(0, 9);
            for (const { m, l } of cars) { l.group.remove(m.mesh); const v = makeVehicle('police', l.dir); m.wheels = null; Object.assign(m, { mesh: v.mesh, w: v.w, h: v.h, d: v.d, siren: v.siren, type: 'police', mass: v.mass, hp: v.hp, score: v.score }); m.mesh.position.x = m.x; l.group.add(m.mesh); }
          }
        } else if (phase === 'gap') { if (t > 1.7) ring(); }
        else if (phase === 'police') { if (t > 3) over(''); }
        else if (phase === 'hello') { if (t > 2.6) next(); hold(); }
        else if (phase === 'bye') { if (t > 2.2) done(); else hold(); }
        else if (phase === 'talk') { if (t > 4.2) { sfx.wrong(); next(); } hold(); }
        else if (phase === 'sulk') {
          const k = min(1, t * 3) * min(1, max(0.01, 8 - t) * 2); cloud.scale.setScalar(k * p.scale); cloud.position.lerp(V(p.pos.x, p.pos.y + (p.rig.height + 1.15) * p.scale + sin(t * 2) * 0.06, p.pos.z), t < 0.1 ? 1 : near(9, dt));
          if (Math.random() < dt * 45) burst(cloud.position.clone().add(V(rand(-0.7, 0.7), -0.2, rand(-0.3, 0.3))), { count: 1, color: 0x9fc4dc, speed: 0.2, up: -4, size: 0.045, life: 0.45, gravity: -14 });
          if (t > 8) over('SHE WON’T FORGET THIS');
        }
      },
    };
    function hold() { // phone against the ear
      const p = P(), r = p.rig, k = r.root.scale.x, h = headSize(r); if (!r.elbowR) { phone.visible = false; return; }
      r.head.rotation.z = -0.24; r.root.updateMatrixWorld(true); const ear = V(h.wide + 0.05, h.mid, -0.02).applyMatrix4(r.head.matrixWorld), at = reach(r, 1, ear, min(1, t * 5 + (asks.length < 2 ? 1 : 0)));
      phone.position.copy(at); r.head.getWorldQuaternion(phone.quaternion); phone.rotateY(PI / 2); phone.rotateX(-0.12); phone.scale.setScalar(k);
    }
  } },

  // ---------- the rent ----------
  rent: { go() {
    let phase = 'due', t = 0, knock = 0, thing = null, left = 0, y = 0; const n = G.coins;
    G.lifePace = 0.3;
    show(letter(n), 'rent');
    const evict = text => { phase = 'out'; t = 0; left = 9; G.lifePace = 1; sheet.hidden = true; toast(text, 2); sfx.bigHorn(); hint([['K', 'kick your things']], 'Your landlord is throwing your things out.'); };
    return {
      get keys() { return phase === 'due' ? 'pn' : ''; },
      key(k) {
        if (t < 0.35) return;
        if (k === 'n') return evict('EVICTED');
        if (!n) return evict('YOU COULDN’T PAY');
        const p = P(); burst(p.pos.clone().setY(p.pos.y + 1), { count: min(60, 8 + n * 3), color: [0xffe27a, 0xffb52e], speed: 3, up: 11, size: 0.12, life: 1.3 }); sfx.till(); G.coins = 0; p.updateNecklace();
        phase = 'home'; t = 0; G.lifePace = 1; sheet.hidden = true; p.grace = max(p.grace, 8); p.iframes = max(p.iframes, 8); toast('YOU PAID THE RENT', 2); hint([], 'Nothing can hit you while you have a roof.'); thing = put(copy(PROPS.roof)); y = 7;
      },
      update(dt) {
        const p = P(); t += dt;
        if (phase === 'due') { if ((knock -= dt) <= 0) { knock = 2.4; sfx.knock(); G.camShake = max(G.camShake, 0.3); } if (t > 8) evict('YOU’VE BEEN EVICTED'); }
        else if (phase === 'home') { // it drops into place, then the lease runs out
          y += (0 - y) * near(7, dt); const s = p.scale, h = headSize(p.rig), lift = (p.rig.head.getWorldPosition(palm).y - p.pos.y) + h.top * s + 0.28 * s, gone = max(0, t - 7.6);
          thing.position.set(p.pos.x, p.pos.y + lift + y + gone * gone * 60, p.pos.z); thing.scale.setScalar(s * 0.85); thing.rotation.set(-clamp(p.vel.z, -9, 9) * -0.012, p.yaw, -clamp(p.vel.x, -9, 9) * 0.02);
          if (Math.random() < dt * 5) smoke(thing.position.clone().add(V(0.4, 1, 0.2)), 1, 0xb8b4ac, 0.16);
          if (t > 8.2) over('THAT WAS THIS MONTH');
        } else if ((t -= dt * 2) < 0 && left > 0) { // t counts down between deliveries
          t = rand(0.25, 0.45); const h = PROPS.home[left % PROPS.home.length], at = V(p.pos.x + rand(-6, 6), p.pos.y + 15, p.pos.z - rand(3.5, 11)); left--;
          throwMesh(copy(h.mesh), at, { hx: h.hx, hy: h.hy, hz: h.hz, vel: V(rand(-1, 1), -7, 0), ang: V(rand(-3, 3), rand(-2, 2), rand(-3, 3)), kind: 'prop', mass: 0.8, credit: true, life: 13 });
          if (!left) t = 3.5;
        } else if (t < 0) over('');
      },
    };
  } },

  // ---------- somebody you were at school with ----------
  school: { can: () => [...ready].some(s => s !== P().species && s !== 'dogsitter'), go() {
    const p = P(), kind = pick([...ready].filter(s => s !== p.species && s !== 'dogsitter')), rig = makeCharacter(kind), who = pick(['GAZ', 'BIG TINA', 'LITTLE PAUL', 'THAT ONE WHO ATE GLUE', 'STINKY STEVE', 'HEAD GIRL HELEN']), low = rand(150, 290);
    const LINES = shuffle(['So what do you do now?', 'You haven’t changed at all!', 'Do you remember Mr Pemberton? He died.', 'I sell bathroom tiles now.', 'We should do a reunion!', 'Are you still into frogs?', 'I’ve got four kids and a boat.', 'Do you ever see Craig?']);
    const pos = V(clamp(p.pos.x + rand(4, 8) * pick([-1, 1]), -40, 40), 0, p.pos.z - 13); let phase = 'wave', t = 0, ph = 0, gait = 0, spd = 0, yaw = PI, said = 0, line = '', chat = 0, side = 0;
    put(rig.root); toast('SOMEONE FROM SCHOOL', 1.7); sfxAt(pos).natter(low, 5, 1); hint([], 'They’ve seen you.');
    const escape = (text, pts) => over(text, pts);
    return {
      get keys() { return phase === 'chat' ? ' ' : ''; },
      key() { if (t < 0.3) return; said++; sfx.natter(p.species === 'robot' ? 160 : 240, 3); p.squashV = 3; popup(p.pos.clone().setY(p.pos.y + 1.6), ['ANYWAY…', 'RIGHT, WELL…', 'I’LL LET YOU GO'][said - 1]); if (said >= 3) { p.grace = max(p.grace, 1.5); escape('YOU GOT AWAY', 600); } },
      update(dt, slow) {
        t += dt; const dx = p.pos.x - pos.x, dz = p.pos.z - pos.z, d = hypot(dx, dz), want = atan2(-dx, -dz);
        if (kicked(pos)) { // it was always going to come to this
          const body = rig.root; S.things.splice(S.things.indexOf(body), 1); body.position.set(0, 0, 0); body.rotation.set(0, yaw, 0); const g = new THREE.Group(); g.add(body); body.position.y = 0;
          throwMesh(g, pos.clone(), { hx: 0.3, hy: rig.height / 2, hz: 0.3, vel: away(pos, 17, 13), kind: 'prop', noCollide: true, life: 5 }); sfx.bigKick(); sfx.scream(); addHit(300, pos.clone(), 'SCHOOL’S OUT'); return over('');
        }
        if (phase === 'wave') { if (t > 1.5) { phase = 'come'; t = 0; hint([], 'They’re coming over. Run before they catch you.'); } }
        else if (phase === 'come') {
          spd += ((d > 1.3 ? 4.7 : 0) - spd) * near(4, dt); pos.x += dx / d * spd * slow; pos.z += dz / d * spd * slow; bowl(pos, V(dx / d, 0, -0.7), 1); // traffic doesn't put them off either
          if (wet(pos.z) && Math.random() < dt * 14) burst(pos.clone().setY(0.05), { count: 3, color: 0xbfe8f4, speed: 2, up: 2.5, size: 0.07, life: 0.4 });
          if (d < 1.5 && !p.flying && p.pos.y - groundAt(p.pos.x, p.pos.z) < 1.4) { phase = 'chat'; t = chat = 0; pushRollerBack(9); G.lifePace = 0.3; p.drag = 0; toast('SMALL TALK', 1.3); }
          else if (t > 12 || pos.z > p.pos.z + 13) { textFrom(who.charAt(0) + who.slice(1).toLowerCase(), FACE, 'Was that you?? Call me!!'); return escape('YOU DIDN’T SEE THEM', 800); }
        } else {
          p.grace = max(p.grace, 0.3); p.iframes = max(p.iframes, 0.3); spd = 0; if (p.dashT > 0) return escape('YOU LEFT THEM TALKING', 400); p.yaw = turnTo(p.yaw, atan2(dx, dz), near(10, dt));
          side ||= dx > 0 ? -1 : 1; pos.x += (p.pos.x + side * 1.35 - pos.x) * near(6, dt); pos.z += (p.pos.z - 0.35 - pos.z) * near(6, dt); // beside you, so you can both be seen; comes along if your log does
          if ((chat -= dt) <= 0) { chat = 2.2; line = LINES.pop() ?? 'Anyway, enough about me.'; sfx.natter(low, 8, 1); }
          hint([['Space', `make an excuse (${3 - said} more)`]], `“${line}”`);
          if (t > 9) return escape('THEY HAVE YOUR NUMBER');
        }
        // walk, wave, talk with the hands
        yaw = turnTo(yaw, want, near(9, dt)); measure(rig); gait += (min(1, spd / 3) - gait) * near(10, dt); ph += dt * (spd > 0.3 && rig.run ? cadence(rig, spd) : 1.5);
        const m = rig.model; m.rotation.set(0, 0, 0); m.position.set(0, 0, 0); for (const o of [rig.legL, rig.legR, rig.armL, rig.armR]) o.rotation.set(0, 0, 0); rig.armL.rotation.x = rig.armR.rotation.x = rig.armBase;
        rig.flex?.(ph, gait, false); if (rig.run && gait > 0.02) sprint(rig, { phase: ph, spd: max(spd, 0.5), g: gait, lean: 0.1 }); else m.position.y -= (0.03 + sin(G.time * 3) * 0.015) * (1 - gait);
        if (phase === 'chat') { const k = sin(t * 7) * 0.35; rig.armL.rotation.set(0.75 + k, 0, -0.35); rig.armR.rotation.set(0.75 - k, 0, 0.35); m.rotation.y = sin(t * 2.3) * 0.12; }
        else { rig.armR.rotation.set(0.15, 0, 2.55 + sin(t * 13) * 0.32); rig.elbowR && (rig.elbowR.rotation.x = 0.35); if (phase === 'wave') m.position.y += abs(sin(t * 9)) * 0.14; }
        rig.root.position.copy(pos).setY(groundAt(pos.x, pos.z)); rig.root.rotation.y = yaw; label(who, pos.clone().setY(rig.root.position.y + rig.height + 0.45));
      },
    };
  } },

  // ---------- 1% ----------
  battery: { go() {
    let phase = 'low', t = 0, plug = null, halo = null, beep = 0; const body = document.body, num = flat.querySelector('b'); num.textContent = '1%';
    body.classList.add('lowPhone'); toast('YOUR PHONE IS ON 1%', 1.7); sfx.flat(); hint([], 'It was on 60 when you left.');
    const place = () => {
      const p = P(); let best = null; for (let i = laneOf(p.pos.z) + 5; i < laneOf(p.pos.z) + 12 && !best; i++) { const l = G.world.lane(i); if (!l || l.lethal || l.water || l.arcade || l.penalty) continue; for (const k of shuffle([-3, -1, 0, 2, 4])) { const x = clamp(p.pos.x + k, -40, 40); if (!l.obstacles.some(o => abs(o.x - x) < o.r + 1)) { best = V(x, groundAt(x, l.z), l.z); break; } } }
      best ??= V(p.pos.x, 0, p.pos.z - 12); plug.position.copy(best); halo.position.copy(best).setY(best.y + 0.06);
    };
    return { keys: '', key() {}, stop() { body.classList.remove('lowPhone', 'deadPhone', 'charging'); G.phoneDead = false; },
      update(dt) {
        const p = P(); t += dt;
        if (phase === 'low') { if ((beep -= dt) <= 0) { beep = 1.3; sfx.push(); } if (t > 3.4) { phase = 'dead'; t = 0; G.phoneDead = true; body.classList.replace('lowPhone', 'deadPhone'); num.textContent = ''; sfx.flat(); toast('YOUR PHONE DIED', 1.7); hint([], 'There’s a charger up ahead.'); plug = put(copy(PROPS.charger)); halo = put(copy(PROPS.ring)); plug.scale.setScalar(1.8); place(); } return; }
        if (phase === 'dead') {
          plug.children.forEach(c => { c.position.y = 0.12 + sin(G.time * 3.2) * 0.1; }); plug.rotation.y = G.time * 1.6; halo.scale.setScalar(1 + sin(G.time * 5) * 0.09);
          if (hypot(p.pos.x - plug.position.x, p.pos.z - plug.position.z) < 1.35 * p.scale && p.pos.y - plug.position.y < 2.4) { drop(plug); drop(halo); phase = 'on'; t = 0; G.phoneDead = false; num.textContent = '4%'; body.classList.replace('deadPhone', 'charging'); sfx.boot(); pay(1000); toast('YOUR PHONE IS AT 4%', 1.6); hint([], 'It only works if you hold it at an angle.'); burst(p.pos.clone().setY(p.pos.y + 1), { count: 16, color: [0xffe27a, 0xffffff], glowy: true, speed: 3, up: 4, size: 0.07, life: 0.6 }); return; }
          if (plug.position.z > p.pos.z + 6) place(); // walked straight past it
          if (t > 18) { G.phoneDead = false; over('IT WAS AT 40% ALL ALONG'); }
        } else if (t > 1.8) { textFrom('Frog’s mum', MUM, pick(['37 missed messages', 'Is your phone off? Ring me', 'Never mind, sorted it x'])); over(''); }
      } };
  } },

  // ---------- a windy day ----------
  umbrella: { can: () => !P().vehicle && !P().flying && !!P().rig.elbowR && !G.world.theme(laneOf(P().pos.z)).autoRun, go() {
    const u = put(copy(PROPS.umbrella)), top = u.getObjectByName('canopy'); let t = 0, wind = pick([-1, 1]), gust = 0, blow = 0, tilt = 0, shot = null, open = 0; G.handsFull = true;
    toast('IT’S GETTING WINDY', 1.6); sfx.gust(); hint([['Space', 'jump and glide'], ['U', 'let go of it']]);
    return { get keys() { return shot ? '' : 'u'; }, stop() { G.handsFull = false; },
      key() { const p = P(); if (t < 0.3) return; const f = V(-sin(p.yaw), 0, -cos(p.yaw)); shot = { v: f.multiplyScalar(19).add(V(wind * 4, 3, 0)), n: 0, t: 0 }; G.handsFull = false; unhint(); sfx.whoosh(); toast('SOMEONE ELSE’S PROBLEM', 1.5); },
      update(dt, slow) {
        const p = P(), r = p.rig, s = r.root.scale.x; t += dt; open = min(1, open + dt * 4);
        if (shot) { // now it is a weapon
          shot.t += dt; u.position.addScaledVector(shot.v, slow); shot.v.y -= 2.2 * dt; u.position.y = max(u.position.y, groundAt(u.position.x, u.position.z) + 0.5); u.rotation.set(-PI / 2 + sin(shot.t * 9) * 0.2, atan2(shot.v.x, shot.v.z) + PI, shot.t * 13, 'YXZ');
          for (const l of G.world.lanes.values()) if (l.lethal && abs(l.z - u.position.z) < 1.3) for (const m of [...l.movers]) if (m.kind !== 'train' && abs(m.x - u.position.x) < m.w / 2 + 1 && u.position.y < m.h + 1.6) { launch(m, l, { vel: V(shot.v.x * 0.6, 14, shot.v.z * 0.7), credit: true }); shot.n++; sfx.bigKick(); addHit(150, u.position.clone(), 'UMBRELLA’D'); }
          if (shot.t > 1.8) over(''); return;
        }
        if (p.vehicle || p.flying || !r.elbowR) return over('THERE IT GOES');
        // gusts: a push that swells and drops, and sometimes changes its mind
        if ((gust -= dt) <= 0) { gust = rand(1.6, 2.4); if (Math.random() < 0.4) wind *= -1; sfx.gust(); }
        const push = max(0, sin((2 - min(2, gust)) * PI / 2)); blow += (wind * push - blow) * near(4, dt); p.vel.x += blow * dt * (p.onGround ? 24 : 34);
        if (!p.onGround && p.vy < -1.3 && !G.world.theme(laneOf(p.pos.z)).lowGrav) p.vy = -1.3; // floats down like a very worried dandelion
        if (Math.random() < dt * 26 * push) burst(p.pos.clone().add(V(-wind * rand(4, 9), rand(0.4, 3), rand(-5, 2))), { count: 1, color: [0xb98a3c, 0x8a9a4a, 0xc8603a][t * 9 % 3 | 0], speed: 0.4, up: 0.2, size: 0.09, life: 1.2, gravity: -0.6, drag: 0.1 });
        const B = seated(r), at = r.armR.position.clone().add(V(0.04, B.A * 0.18, -B.A * 0.62)); r.root.updateMatrixWorld(true); r.armR.parent.localToWorld(at); const hand = reach(r, 1, at, min(1, t * 5));
        tilt += (-blow * 0.5 + p.vel.x * 0.03 - tilt) * near(6, dt); u.position.copy(hand); u.rotation.set(clamp(p.vel.z * 0.02, -0.2, 0.2) - (p.onGround ? 0 : 0.1), p.yaw * 0.2, tilt * -1, 'XYZ');
        const lift = max(0, r.head.getWorldPosition(palm).y + headSize(r).top * s - hand.y - 1.1 * s); top.position.y = 1.25 + lift / s; u.scale.set(s, s, s); top.scale.set(open, open * (p.onGround ? 1 : 1.12), open);
        if (t > 12) { top.scale.y = -1; sfx.pop(); shot = { v: V(wind * 8, 9, -4), n: 0, t: 0.6 }; unhint(); G.handsFull = false; toast('THERE GOES THE UMBRELLA', 1.6); }
      } };
  } },

  // ---------- your delivery ----------
  parcel: { can: () => !P().flying, go() {
    const p = P(), v = put(copy(PROPS.van)), wheels = v.children.filter(o => o.name === 'wheel'), at = V(), from = V(), box = put(copy(PROPS.parcel)), mark = put(copy(PROPS.ring)); box.visible = mark.visible = false;
    let dir = pick([-1, 1]), n = 1, fly = -1, thrown = false, beep = 0; const line = () => hint([], `Stand in the ring to sign for it. Attempt ${n} of 3.`);
    const pass = () => { thrown = false; at.set(p.pos.x - dir * 25, 0, p.pos.z - 8.5); v.rotation.y = dir > 0 ? 0 : PI; line(); }; pass(); toast('YOUR PARCEL IS HERE', 1.6);
    const IN = [() => { p.grace = p.iframes = max(p.grace, 7); return 'YOU GOT BUBBLE WRAP'; }, () => { C.fury = 1; p.buffs.set('fury', 7); p.stamina = 1; return 'YOU BOUGHT AN EXERCISE BIKE'; }, () => { pay(2500); return 'THERE’S A SMALLER BOX INSIDE'; }, () => { p.buffs.set('magnet', max(8, p.buffs.get('magnet') ?? 0)); return '400 FRIDGE MAGNETS'; }, () => { pay(1500); return 'THEY SENT ONE SOCK'; }, () => { G.moonGravity = max(8, G.moonGravity); return 'YOU ORDERED HELIUM?'; }];
    return { keys: '', key() {},
      update(dt, slow) {
        at.x += dir * 12.5 * slow; v.position.copy(at).setY(groundAt(at.x, at.z) + abs(sin(at.x * 1.7)) * 0.03); for (const w of wheels) w.rotation.z -= 12.5 * slow / 0.34; bowl(at, V(dir, 0, 0), 1.9);
        if ((beep -= dt) <= 0) { beep = 1.1; sfxAt(at).honk(); }
        if (kicked(at, 3.2)) { // sign for that
          S.things.splice(S.things.indexOf(v), 1); v.position.set(0, 0, 0); throwMesh(v, at.clone(), { hx: 1.7, hy: 1, hz: 0.8, vel: away(at, 15, 12), kind: 'prop', mass: 2, credit: true, life: 9 }); spawnDriver(at.clone().setY(1.5), V(dir * 6, 9, 0));
          for (let i = 0; i < 7; i++) throwMesh(copy(PROPS.parcel), at.clone().setY(1.5), { hx: 0.35, hy: 0.28, hz: 0.3, vel: V(rand(-9, 9), rand(9, 16), rand(-8, 4)), kind: 'prop', mass: 0.4, credit: true, life: 9 });
          sfx.bigKick(); sfx.crunch(); addHit(500, at.clone().setY(1.5), 'EVERYONE’S PARCELS', { big: true }); return over('');
        }
        if (!thrown && (at.x - p.pos.x) * dir > -3) { thrown = true; fly = 0; from.copy(at).setY(2.3); const z = p.pos.z - rand(1, 5); mark.position.set(clamp(p.pos.x + dir * rand(1.5, 5), -40, 40), 0, z); mark.position.y = groundAt(mark.position.x, z) + 0.07; box.visible = mark.visible = true; sfxAt(at).whoosh(); }
        if (fly >= 0) {
          fly += slow / 1.7; const k = min(1, fly), to = mark.position; box.position.lerpVectors(from, to, k); box.position.y += sin(k * PI) * 6; box.rotation.set(k * 7, k * 9, 0); mark.scale.setScalar(1.75 - k * 0.6); if (k >= 1) box.rotation.set(0, box.rotation.y, 0);
          const d = hypot(p.pos.x - to.x, p.pos.z - to.z);
          if (k > 0.86 && d < 1.55 * p.scale && p.pos.y - to.y < 3) { burst(p.pos.clone().setY(p.pos.y + 1.2), { count: 22, color: [0xb98a52, 0xe3d3ae], speed: 4, up: 5, size: 0.12, life: 0.8 }); sfx.pop(); sfx.ding(); const text = pick(IN)(); return over(text); }
          if (k >= 1) { // nobody in
            fly = -1; mark.visible = box.visible = false; dust(to.clone(), 8, 0xc8b48a, 2, 0.3); sfxAt(to).thud(); throwMesh(copy(PROPS.parcel), to.clone(), { hx: 0.35, hy: 0.28, hz: 0.3, vel: V(rand(-2, 2), 4, -2), kind: 'prop', mass: 0.4, credit: true, life: 9 });
            if (n === 3) { textFrom('Your parcel', BOX, 'Left somewhere safe: under a bus'); return over('RETURNED TO SENDER'); }
            textFrom('Your parcel', BOX, `Sorry we missed you! (${n} of 3)`); n++; dir *= -1; pass();
          }
        }
      } };
  } },

  // ---------- a wasp ----------
  wasp: { can: () => !P().flying, go() {
    const p = P(), all = []; let t = 0, cross = 0, still = 0, buzz = 0, was = false, stung = 0; const add = () => all.push({ g: put(copy(PROPS.wasp)), a: rand(0, 6), k: rand(0.8, 1.25), pos: p.pos.clone().add(V(rand(-7, 7), 3, -7)) });
    add(); toast('A WASP', 1.4); hint([], 'Stand still and it will get bored.');
    return { keys: '', key() {},
      update(dt, slow) {
        t += dt; if (stung) { stung -= dt; const k = min(1, stung * 2); p.rig.head.scale.setScalar(1 + 0.65 * k * (1 + sin(t * 18) * 0.05)); if (stung <= 0) { stung = 0; over(''); } return; }
        const going = hypot(p.vel.x, p.vel.z) > 1.2, s = p.scale;
        if (going) { cross += dt / 7.5 * (all.length * 0.35 + 0.65); still = max(0, still - dt * 2); } else { still += dt; }
        const mad = min(1, cross), h = (p.rig.height + 0.15) * s;
        const kick = lashing(p); if (kick && !was && t > 1) { if (all.length < 4) { add(); all.at(-1).pos.copy(all[0].pos); } cross = min(0.8, cross + 0.1); sfx.whoosh(); popup(all[0].pos.clone(), all.length > 3 ? 'HITTING IT MADE ANOTHER ONE' : 'NOW THERE ARE MORE'); hint([], 'You can’t fight wasps, so stand still.'); } was = kick;
        for (const w of all) {
          w.a += dt * (2.6 + mad * 4) * w.k; const r = (still > 0 ? 0.75 + still * 0.35 : 1.15 - mad * 0.45) * s, to = V(p.pos.x + cos(w.a) * r, p.pos.y + h * 0.88 + sin(w.a * 2.3) * 0.28, p.pos.z + 0.25 + sin(w.a * 1.3) * r);
          w.pos.lerp(to, near(7, dt)); w.g.position.copy(w.pos); w.g.rotation.set(0.25, atan2(w.pos.x - p.pos.x, w.pos.z - p.pos.z) + sin(w.a * 3) * 0.3, sin(w.a * 5) * 0.2); w.g.scale.setScalar(1.15 + mad * 0.35);
          w.g.traverse(o => { if (o.name === 'wing') o.rotation.z = o.userData.side * (0.2 + sin(t * 95) * 0.6); });
        }
        if ((buzz -= dt) <= 0) { buzz = 0.17; sfxAt(all[0].pos).waspBuzz(1 + mad * 0.5 + (all.length - 1) * 0.06); }
        if (still > 2.3) { for (const w of all) burst(w.pos, { count: 3, color: 0xf2b81c, speed: 1, up: 1, size: 0.05, life: 0.4 }); return over('IT GOT BORED OF YOU', 900); }
        if (cross >= 1) { stung = 4.5; for (const w of all) drop(w.g); unhint(); sfx.scream(); sfx.squeak(); toast('STUNG', 1.6); p.vy = 13; p.onGround = false; p.pos.y += 0.2; p.vel.z = -11; p.carry = 0.8; p.grace = max(p.grace, 2); burst(p.pos.clone().setY(p.pos.y + 1), { count: 12, color: [0xffe27a, 0xd2202a], speed: 4, up: 4, size: 0.09, life: 0.6 }); G.camShake = max(G.camShake, 0.4); }
      } };
  } },

  // ---------- chewing gum ----------
  gum: { can: () => { const p = P(), l = G.world.lane(laneOf(p.pos.z)); return p.onGround && !p.vehicle && !p.flying && !!p.rig.ankleR && !p.has('giant') && !p.has('ball') && l && !l.lethal && !l.water && !G.world.theme(laneOf(p.pos.z)).autoRun; }, go() {
    const p = P(), g = put(copy(PROPS.gum)), [blobby, strand, wad] = g.children, spot = p.pos.clone(), foot = V(), a = V(), b = V(); let t = 0, d = 0, creak = 0, far = 0; blobby.position.copy(spot).setY(groundAt(spot.x, spot.z) + 0.03);
    toast('CHEWING GUM', 1.5); sfx.slurp(); hint([['Arrows', 'stretch it'], ['Space', 'let it go']]);
    return { keys: ' ', key() {
      if (d < 0.9) { sfx.stretch(1); popup(p.pos.clone().setY(1.8), 'RUN FIRST'); p.squashV = 4; return; }
      const f = p.pos.clone().sub(spot).setY(0).normalize(), k = clamp(d / 3, 0.35, 1.15); p.vel.copy(f).multiplyScalar(13 + 14 * k); p.carry = 0.35 + 0.35 * k; p.vy = 6 + 5 * k; p.onGround = false; p.pos.y += 0.1; p.grace = max(p.grace, 1.6); G.speedlines = 0.4; sfx.boing(); sfx.whoosh(); shockwave(p.pos, 3, 0xf08aa8);
      burst(p.pos.clone().setY(0.3), { count: 14, color: 0xf08aa8, speed: 3, up: 3, size: 0.09, life: 0.6 }); over(k > 0.95 ? 'THE GUM LET GO' : 'PING', Math.round(k * 800));
    },
      update(dt) {
        t += dt; if (p.flying || p.vehicle || p.has('giant')) return over('IT TOOK THE SHOE'); if (d > 6) return over('');
        a.copy(p.pos).sub(spot).setY(0); d = a.length(); far = max(far, d);
        if (d > 0.05 && p.dashT <= 0) { const pull = max(0, d - 0.35) * 23 * dt; p.vel.addScaledVector(a.divideScalar(d), -min(pull, 9)); }
        if (d > 3.1) { const k = 3.1 / d; p.pos.x = spot.x + (p.pos.x - spot.x) * k; p.pos.z = spot.z + (p.pos.z - spot.z) * k; }
        p.rig.root.updateMatrixWorld(true); p.rig.ankleR.getWorldPosition(foot); foot.y = max(foot.y - 0.07, groundAt(foot.x, foot.z) + 0.04); wad.position.copy(foot);
        b.copy(foot).sub(blobby.position); const len = max(0.05, b.length()); strand.position.copy(blobby.position).addScaledVector(b, 0.5); strand.quaternion.setFromUnitVectors(a.set(0, 1, 0), b.divideScalar(len)); const thick = 0.1 / Math.sqrt(1 + len * 1.4); strand.scale.set(thick, len, thick);
        if ((creak -= dt) <= 0 && d > 1.2) { creak = 0.4; sfx.stretch(d); }
        if (t > 9) { p.wobT = 1.1; p.vel.multiplyScalar(0.2); p.squashV = -5; sfx.pop(); p.grace = max(p.grace, 1); over(far < 1 ? 'YOU LIVE HERE NOW' : 'IT GOT BORED FIRST'); }
      } };
  } },

  // ---------- people who walk side by side, slowly ----------
  walkers: { can: () => !P().flying, go() {
    const p = P(), N = 9, dirs = shuffle([...PROPS.people, PROPS.people[2]]), row = { x: p.pos.x, z: p.pos.z - 6.5 }, people = dirs.map((m, i) => ({ g: put(copy(m)), ox: (i - (N - 1) / 2) * 1.02, at: 0, z: rand(-0.12, 0.12), ph: rand(0, 6), yaw: 0 }));
    for (const w of people) w.limbs = w.g.children.filter(o => o.userData.live);
    let t = 0, asked = 0, chat = 1.5, behind = 0, hits = 0; const CHAT = shuffle(['…so I said to her, I said…', '…no, YOU choose where we eat…', '…we’ve got all day…', '…is that shop still there?…', '…ooh, look, a bench…', '…hang on, my shoe…']);
    toast('SLOW WALKERS', 1.6); const ask = () => hint([['E', 'excuse me'], ['K', 'don’t bother asking']], CHAT[0]); ask();
    return { get keys() { return asked ? '' : 'e'; }, key() { asked = 0.01; row.gap = p.pos.x; sfx.natter(p.species === 'robot' ? 160 : 260, 3); popup(p.pos.clone().setY(p.pos.y + 1.7), 'EXCUSE ME'); setHint('“Ooh, sorry love!”'); },
      update(dt, slow) {
        t += dt; const z0 = row.z; if (!asked || asked > 2.6) row.z -= 1.55 * slow; if (asked) asked += dt;
        if (!asked && p.pos.z > row.z) row.x += clamp(p.pos.x - row.x, -1.9 * dt, 1.9 * dt); // always, somehow, exactly where you want to go
        if (!asked && (chat -= dt) <= 0) { chat = 2.6; CHAT.push(CHAT.shift()); sfxAt(V(row.x, 0, row.z)).natter(rand(230, 340), 6); ask(); }
        for (const w of [...people]) {
          const x0 = row.x + w.ox, side = sign(x0 - (row.gap ?? 0)) || 1, room = 1.7 + abs(w.ox) * 0.1, want = asked ? max(0, room + abs(x0 - row.gap) * 0.25 - abs(x0 - row.gap)) * side : 0; w.at += (want - w.at) * near(3.4, dt);
          const x = x0 + w.at, z = row.z + w.z, lane = G.world.lane(laneOf(z)), wading = lane?.water, moving = z0 !== row.z || abs(want - w.at) > 0.1; w.ph += dt * (moving ? 6.2 : 0);
          w.yaw = turnTo(w.yaw, asked && asked < 2.4 ? atan2(-(p.pos.x - x), -(p.pos.z - z)) : 0, near(6, dt));
          w.g.position.set(x, (wading ? -0.24 : groundAt(x, z)) + abs(sin(w.ph)) * 0.03, z); w.g.rotation.set(0, w.yaw, sin(w.ph) * 0.05); for (const l of w.limbs) l.rotation.x = sin(w.ph + (l.userData.beat > 0 ? PI : 0)) * (moving ? l.name === 'leg' ? 0.42 : 0.3 : 0);
          if (wading && Math.random() < dt * 2) burst(V(x, 0.05, z), { count: 2, color: 0xbfe8f4, speed: 1, up: 1.5, size: 0.06, life: 0.4 });
          if (lane?.lethal) for (const m of [...lane.movers]) { const gap = (x - m.x) * sign(lane.speed || 1) - m.w / 2; if (m.kind !== 'train') { if (gap > 0 && gap < 3.4) m.stopped = max(m.stopped ?? 0, 0.35); else if (abs(x - m.x) < m.w / 2 + 0.2) launch(m, lane, { vel: V(rand(-4, 4), 12, -8), credit: false, depth: 1 }); } else if (abs(x - m.x) < m.w / 2 + 0.4) { w.hit = true; } }
          const pos = V(x, w.g.position.y, z);
          if (w.hit || kicked(pos, 1.7)) { drop(w.g); people.splice(people.indexOf(w), 1); spawnDriver(pos.clone().setY(0.7), w.hit ? V(rand(-9, 9), 9, 0) : away(pos, 12, 7)); if (!w.hit) { hits++; sfxAt(pos).kick(); addHit(60, pos, pick(['HOW RUDE', 'WELL REALLY', 'I NEVER', 'TUT'])); } sfx.tut(); continue; }
          if (abs(x - p.pos.x) < 0.68 && p.pos.y - w.g.position.y < 1.35 && !p.has('ghost')) { const dz = p.pos.z - z; if (dz > -0.1 && dz < 0.72) { p.pos.z = z + 0.72; p.vel.z = max(p.vel.z, -1.5); behind += dt; } else if (dz <= -0.1 && dz > -0.6) p.pos.z = z - 0.6; }
        }
        if (!people.length || hits >= 4) return over(hits ? 'PAVEMENT CLEARED' : '', hits ? 400 : 0);
        if (p.pos.z < row.z - 1.4) return leave(asked ? ['MANNERS COST NOTHING', 900] : hits ? ['EXCUSED YOURSELF', 200] : p.onGround ? ['WENT THE LONG WAY ROUND', 500] : ['OVER THE TOP', 700]);
        if (t > 17) return leave(['THEY STOPPED FOR COFFEE', 0]);
      } };
    function setHint(line) { hint([], line); }
    function leave([text, pts]) { for (const w of people) { drop(w.g); stroll(w); } over(text, pts); }
    function stroll(w) { G.scene.add(w.g); strays.push({ g: w.g, limbs: w.limbs, ph: w.ph, t: 9 }); } // they carry on behind you, at their own pace
  } },

  // ---------- 6:30 in the morning ----------
  alarm: { can: () => !P().flying, go() {
    const p = P(), g = put(copy(PROPS.clock)), legs = g.children.filter(o => o.name === 'leg'), bells = g.getObjectByName('bells'); let n = 0, t = 0, rung = 0, hop = 0, gone = 0, big = 1, body = null; const pos = V(p.pos.x + rand(-3, 3), 9, p.pos.z - 4); let vy = 0;
    const LINE = ['Get up.', 'You said five minutes.', 'You said that last time.']; toast('6:30 AM', 1.5); const line = () => hint([['K', 'snooze'], ['O', 'get up']], LINE[n]); line();
    return { get keys() { return gone ? '' : 'o'; },
      key() { if (t < 0.3) return; sfx.boot(); burst(pos.clone().setY(pos.y + 1), { count: 12, color: 0xf2e6cc, speed: 3, up: 3, size: 0.09, life: 0.6 }); drop(g); late('YOU GOT UP', 1.3, 800); },
      update(dt, slow) {
        t += dt; if (S.late) { if ((S.late -= dt) <= 0) over(''); return; }
        if (gone > 0) { if ((gone -= dt) <= 0) { G.scene.add(g); S.things.push(g); big = 1 + n * 0.4; pos.set(p.pos.x + rand(-2, 2), 10, p.pos.z - 3.5); vy = 0; toast(n === 1 ? '6:39 AM' : '6:48 AM', 1.4); line(); } return; }
        // hops along just ahead of you, ringing its head off
        const floor = groundAt(pos.x, pos.z); vy -= 30 * slow; pos.y += vy * slow; if (pos.y <= floor) { pos.y = floor; vy = 6.2; hop++; sfxAt(pos).clack(); dust(pos.clone(), 3, 0xc8c0b0, 1.2, 0.18); }
        const to = V(p.pos.x + sin(t * 0.9) * 1.6, 0, p.pos.z - 1.7 - big * 0.25); pos.x += clamp(to.x - pos.x, -9 * dt, 9 * dt); pos.z += clamp(to.z - pos.z, -11 * dt, 11 * dt); bowl(pos, V(rand(-1, 1), 0, -1), 0.9 * big);
        g.position.copy(pos); g.scale.setScalar(big * 1.05); g.rotation.set(0, atan2(pos.x - p.pos.x, pos.z - p.pos.z), sin(t * 60) * 0.06); bells.rotation.z = sin(t * 75) * 0.12; for (const l of legs) l.rotation.x = vy > 0 ? 0.7 * l.userData.beat : -0.2;
        if ((rung -= dt) <= 0) { rung = 0.62; sfx.bells(1 + n * 0.09); G.camShake = max(G.camShake, 0.12 + n * 0.1); }
        if (t > 0.5 && kicked(pos, 2.1 + big * 0.3)) {
          drop(g); const c = copy(g); c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); throwMesh(c, pos.clone(), { hx: 0.42 * big, hy: 0.6 * big, hz: 0.2 * big, vel: away(pos, 16, 14), kind: 'prop', mass: 0.6, credit: true, life: 6 }); sfx.bigKick(); G.hitstop = max(G.hitstop ?? 0, 0.05);
          if (++n >= 3) { explode(pos.clone().setY(1), 0.7, true, 1); return late('YOU ARE NOW LATE', 1.45, 500); }
          addHit(120, pos.clone(), 'FIVE MORE MINUTES'); gone = 3; t = 0; unhint(); return;
        }
        if (t > 9) { drop(g); toast('YOU WOKE THE STREET', 2); G.lifePace = 1.6; S.late = 5; for (const k of [0, 1]) sfx.bigHorn(); sfx.honk(); unhint(); hint([], 'Everyone is awake now, and driving to work.'); }
      } };
    function late(text, fast, pts) { pay(pts); toast(text, 1.8); p.stamina = 1; p.drag = fast; S.late = 6; hint([], 'Running late: you’re faster for a bit.'); gone = 0; }
  } },
};
const strays = []; // things from a finished event that wander off by themselves
const icon = (bg, art) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><rect width='24' height='24' rx='6' fill='${bg}'/>${art}</svg>`);
const BOX = icon('#4a6a52', "<path d='M4 8l8-3 8 3v9l-8 3-8-3z' fill='#c89a5c'/><path d='M4 8l8 3 8-3M12 11v9' stroke='#6a4a24' stroke-width='1.500' fill='none'/>"), FACE = icon('#4d6a86', "<circle cx='12' cy='9.500' r='4' fill='#f1c27d'/><path d='M4 21c0-9 16-9 16 0z' fill='#b98a3c'/>");

// ======================= running them =======================
const free = () => { const p = P(); return G.running && p && !S && !G.still && !p.dead && !p.rewinding && !p.dive && !p.riding && !p.slide && !p.tongue && !G.under && !p.falling && !G.mission && !G.paused && !(G.intro > 0) && !(G.freeze > 0) && !working() && !G.bossCall && !busy() && !!MUM; };
// With a name: that one. Without: the next in a shuffled deck that makes sense right now, or a little later if none does.
export function lifeEvent(name) {
  if (!free()) { if (!name) pending = 8; return false; }
  if (!name) { if (!deck.length) deck = shuffle(Object.keys(LIFE)).sort((a, b) => (a === last) - (b === last)); const i = deck.findIndex(k => LIFE[k].can?.() ?? true); if (i < 0) { pending = 8; return false; } name = deck.splice(i, 1)[0]; }
  else if (!LIFE[name] || !(LIFE[name].can?.() ?? true)) return false;
  pending = 0; last = name; S = { things: [], name }; G.lifeOn = name; list('events', name); S.is = LIFE[name].go(); return name;
}
// is this key taken? If so the event gets it and its usual power doesn't fire
export function lifeKey(k) { const is = S?.is; if (!is?.keys || !is.keys.includes(k) || P().dead || P().rewinding) return false; is.key(k); return true; }
export function updateLife(dt, slow) {
  const p = P();
  for (let i = strays.length - 1; i >= 0; i--) { const s = strays[i]; s.t -= dt; s.ph += dt * 6.2; s.g.position.z -= 1.55 * slow; s.g.position.y = groundAt(s.g.position.x, s.g.position.z) - (wet(s.g.position.z) ? 0.24 : 0); for (const l of s.limbs) l.rotation.x = sin(s.ph + (l.userData.beat > 0 ? PI : 0)) * 0.4; if (s.t < 0) { G.scene.remove(s.g); strays.splice(i, 1); } }
  if (p.dead || p.rewinding) { if (S) stopLife(); pending = 0; return; }
  if (S) return S.is.update(dt, slow);
  if (dealDue(dt) && free()) { S = { things: [], name: 'clause' }; const is = dealGo(K); if (is) { S.is = is; G.lifeOn = 'clause'; } else S = null; return; } // something you agreed to
  if (pending > 0) { pending -= dt; const was = pending; lifeEvent(); if (!S) pending = was; }
}
// put everything back, whatever was going on
export function stopLife() {
  hangUp();
  G.lifePace = 1; G.handsFull = false; G.phoneDead = false; if (G.player) G.player.drag = 1;
  if (!G.running || G.player?.dead || !S) { for (const s of strays.splice(0)) G.scene.remove(s.g); }
  sheet.hidden = tag.hidden = true; unhint(); if (!S) { G.lifeOn = ''; return; }
  const was = S; S = null; G.lifeOn = ''; was.is?.stop?.(); for (const o of was.things) G.scene.remove(o);
}
G.stopLife = () => { pending = 0; stopLife(); };
G.lifeNames = Object.keys(LIFE);
