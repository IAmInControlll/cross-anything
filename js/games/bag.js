import * as THREE from 'three';
import { G, rand, pick, clamp, shuffle, toast } from '../game.js';
import { burst, dust, impactStar, sfx } from '../fx.js';
import { cloneVariant } from '../bake.js';
import { MATTE, GLOSS, at, size, group, ball, tube, block } from '../kit.js';
import { makeCharacter } from '../characters.js';
import { sitter } from './sit.js';
import { STUFF, stuff, setPacked } from '../airport.js';
import { folk, slab } from '../shopfolk.js';

// Pack as much as you dare, then bounce on the lid in time with the ring until it shuts, and snap the catches. More things are worth more points, but only if the case closes.
const { sin, cos, abs, min, max, PI } = Math, HALF = PI / 2;
const LIMIT = 13, BEAT = 0.92, GOOD = 0.15, PERFECT = 0.055, SNAP = 1.7;
const HARD = [[2, 'easy to shut'], [4.2, 'a bit of a squeeze'], [6.4, 'hard to shut'], [99, 'very hard to shut']], hard = bulk => HARD.find(([b]) => bulk < b)[1];
const CASE = 0xdc6a4c, BASE_H = 0.62, W = 1.9, D = 1.15;
// name, what it is worth, how much room it takes, how big to draw it, and which way up it goes in
const ITEMS = [['sock', 50, 0.35, 1.2], ['cheese', 150, 1, 1.1], ['lamp', 200, 1.3, 1], ['cactus', 250, 1.5, 0.95], ['trombone', 250, 1.6, 1], ['bowling ball', 200, 1.2, 1.1], ['flamingo', 300, 1.9, 0.9], ['goose', 350, 2, 0.95], ['anvil', 400, 2.4, 1]];
const SAY = { sock: 'YOU PACKED ONE SOCK', cheese: 'THE CHEESE IS IN', lamp: 'SOMEBODY WILL MISS THAT', cactus: 'MIND YOUR HANDS', trombone: 'THE TROMBONE NEARLY FITS', 'bowling ball': 'THAT IS VERY HEAVY', flamingo: 'THE FLAMINGO IS IN', goose: 'THE GOOSE IS NOT HAPPY', anvil: 'WHO PACKS AN ANVIL' };
const NEED = { sock: 'ONE SOCK SHOULD DO', cheese: 'YOU ALWAYS NEED CHEESE', lamp: 'IN CASE IT GETS DARK', cactus: 'FOR COMPANY', trombone: 'YOU NEVER KNOW', 'bowling ball': 'IN CASE THERE IS BOWLING', flamingo: 'YOU CANNOT GO WITHOUT ONE', goose: 'THE GOOSE IS ESSENTIAL', anvil: 'EVERYBODY NEEDS AN ANVIL' };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

const room = () => cloneVariant('bag room', 1, () => {
  const g = group(at(block(60, 0.3, 40, 0xa9b2b3), 0, -0.15, -8), at(block(60, 0.5, 0.6, 0x17646c), 0, 6.4, -13), at(block(60, 0.2, 0.3, 0xb6bdc0), 0, 1.1, -13), at(block(70, 0.2, 30, 0x8f918f), 0, -0.4, -29)); for (let x = -28; x <= 28; x += 4) g.add(at(slab(0.24, 6.6, 0.4, 0xf2f3ef, MATTE, 0.04), x, 3.2, -13)); for (let x = -28; x < 28; x += 4) g.add(at(block(0.05, 0.012, 40, 0x8f7c50), x, 0.006, -8)); for (let z = -12; z < 10; z += 4) g.add(at(block(60, 0.012, 0.05, 0x8f7c50), 0, 0.006, z));
  g.add(at(slab(3.2, 0.16, 1.9, 0xb6bdc0, GLOSS, 0.05), 0, 0.08, 0), at(slab(2.9, 0.03, 1.6, 0x2a3036, MATTE, 0.01), 0, 0.17, 0)); // the scales
  g.add(at(slab(4.2, 0.75, 1.1, 0x8b969b, GLOSS, 0.06), 4.6, 0.4, -0.7), at(slab(4.1, 0.05, 0.86, 0x2a3036, MATTE, 0.02), 4.6, 0.79, -0.7)); for (let i = 0; i < 9; i++) g.add(at(slab(0.06, 0.02, 0.8, 0x5a636a, MATTE, 0.006), 2.9 + i * 0.42, 0.82, -0.7)); // the belt your things arrive on
  g.add(at(slab(2.4, 1.15, 0.9, 0xf2f3ef, MATTE, 0.06), -4.3, 0.58, -2.4), at(slab(2.6, 0.1, 1.1, 0x17646c, GLOSS, 0.03), -4.3, 1.2, -2.4)); for (const [x, z] of [[-8, -6], [8.5, -6], [6, -10]]) g.add(at(tube(0.5, 0.36, 0.8, 0xf2f3ef, GLOSS, 20), x, 0.4, z), at(ball(1, 0x4f8a5a, MATTE, 14, 10), x, 1.7, z), at(ball(0.7, 0x3f7a4c, MATTE, 12, 9), x + 0.6, 2.2, z + 0.2)); return g;
});
const base = () => cloneVariant('bag base', 1, () => { const g = group(at(slab(W, 0.1, D, CASE, GLOSS, 0.03), 0, 0.09, 0)); for (const s of [-1, 1]) g.add(at(slab(W, BASE_H, 0.09, CASE, GLOSS, 0.035), 0, BASE_H / 2 + 0.05, s * (D / 2 - 0.045)), at(slab(0.09, BASE_H, D, CASE, GLOSS, 0.035), s * (W / 2 - 0.045), BASE_H / 2 + 0.05, 0)); for (let i = -4; i <= 4; i++) g.add(at(slab(0.05, BASE_H * 0.86, 0.04, CASE, GLOSS, 0.015), i * 0.2, BASE_H / 2 + 0.05, D / 2 + 0.012)); g.add(at(slab(W - 0.18, 0.03, D - 0.18, 0xf0dca8, MATTE, 0.01), 0, 0.16, 0)); for (const s of [-1, 1]) g.add(at(slab(W + 0.03, 0.05, 0.11, 0xb6bdc0, GLOSS, 0.015), 0, BASE_H + 0.03, s * (D / 2 - 0.04)), at(slab(0.11, 0.05, D + 0.03, 0xb6bdc0, GLOSS, 0.015), s * (W / 2 - 0.04), BASE_H + 0.03, 0)); return g; });
const LID_H = 0.26;
const lidModel = () => cloneVariant('bag lid', 1, () => { const g = group(at(slab(W, LID_H, D, CASE, GLOSS, 0.06), 0, LID_H / 2, D / 2)); for (let i = -4; i <= 4; i++) g.add(at(slab(0.05, LID_H + 0.03, D * 0.94, CASE, GLOSS, 0.015), i * 0.2, LID_H / 2, D / 2)); g.add(at(slab(W - 0.1, 0.05, D - 0.1, 0xf0dca8, MATTE, 0.02), 0, -0.012, D / 2)); for (const s of [-1, 1]) g.add(at(slab(W + 0.03, 0.05, 0.05, 0xb6bdc0, GLOSS, 0.015), 0, 0.02, D / 2 + s * D / 2), at(slab(0.05, 0.05, D + 0.03, 0xb6bdc0, GLOSS, 0.015), s * W / 2, 0.02, D / 2)); g.add(at(tube(0.18, 0.18, 0.02, 0xf4efe0, MATTE, 20), 0.62, LID_H + 0.02, D * 0.5), at(tube(0.11, 0.11, 0.026, 0x17646c, MATTE, 18), 0.62, LID_H + 0.02, D * 0.5)); return g; });
const latch = () => cloneVariant('bag latch', 1, () => group(at(slab(0.24, 0.3, 0.06, 0xf0a92e, GLOSS, 0.02), 0, 0, 0), at(slab(0.14, 0.08, 0.05, 0xb6bdc0, GLOSS, 0.015), 0, -0.05, 0.05)));
const officer = () => cloneVariant('bag officer', 1, () => { const p = folk(6, { top: 0x20545c, arms: 'lap', tie: 0xf0a92e, walk: false, mouth: 'cross' }); p.rotation.y = -HALF + 0.35; return group(p); });

const RING = new THREE.RingGeometry(0.86, 1, 48), CORE = new THREE.RingGeometry(0.34, 0.42, 40), flat = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false });

function create(ctx) {
  const { root, base: home, player } = ctx, me = makeCharacter(player.species), seat = sitter(me), w = seat.pose.w, cop = officer(); setPacked([]);
  const big = clamp(1.55 / me.height, 0.75, 1.05); me.root.scale.setScalar(big); root.add(room(), me.root, at(cop, -4.3, 0.12, -3.1)); cop.scale.setScalar(1.25);
  const box = at(group(), 0, 0.18, 0), hinge = at(group(lidModel()), 0, BASE_H + 0.05, -D / 2); box.add(base(), hinge); root.add(box); const latches = [-0.62, 0.62].map(x => { const l = at(latch(), x, 0.02, D + 0.05); hinge.add(l); return l; });
  const mark = [new THREE.Mesh(RING, flat(0xffffff)), new THREE.Mesh(CORE, flat(0xffc62e))]; for (const m of mark) { m.renderOrder = 9; m.visible = false; root.add(m); }
  const needs = Math.random() < 0.5; // the same daft things, but this time you are being sensible
  // six things, always one easy one and one stupid one
  const deck = shuffle([ITEMS[0], ...shuffle(ITEMS.slice(1, 6)).slice(0, 3), ...shuffle(ITEMS.slice(6)).slice(0, 2)]).map(([k, worth, bulk, s]) => { const o = stuff(k), h = group(o); o.scale.setScalar(s); h.visible = false; root.add(h); return { k, worth, bulk, o: h, x: 6, y: 0.85, z: -0.7, s: 1 }; });
  const words = document.getElementById('toast').style; words.top = '86%';
  const S = { phase: 'intro', t: 0, left: LIMIT, i: 0, gap: 0, bulk: 0, worth: 0, beat: 0, catches: 0, flash: 0, streak: 0, pressed: false, lid: 1.9, squash: 0, begun: false, fly: [], cam: 0 };
  const say = (t, s = 1.1) => toast(t, s), phase = p => { S.phase = p; S.t = 0; }, packed = [];
  const lidY = z => 0.18 + BASE_H + 0.05 + LID_H * cos(S.lid) + sin(S.lid) * (z + D / 2); // how high the top of the lid is, this far forward
  const show = () => { const d = deck[S.i]; if (d) { d.o.visible = true; d.x = 5.4; } };
  function enough() { for (const d of deck.slice(S.i)) if (d.o.visible) { d.state = 'bin'; d.t = 0; d.fx = d.x; d.fy = d.y; } S.i = deck.length; sfx.whoosh(); phase('climb'); }
  function put(d) {
    d.state = 'in'; d.t = 0; d.fx = d.x; d.fy = d.y; { packed.push(d); S.bulk += d.bulk; S.worth += d.worth; sfx.stuff(); if (d.k === 'goose') sfx.honk?.(); say((needs ? NEED : SAY)[d.k], 0.9); }
    S.i++; if (S.i < deck.length) show(); else phase('climb');
  }
  function slam(e) { // e: how many seconds out you were
    const a = abs(e), push = 0.2 / (0.75 + S.bulk * 0.09); S.begun = true;
    if (a < PERFECT) { S.gap -= push * 1.7; S.streak++; say(S.streak > 1 ? 'PERFECT AGAIN' : 'PERFECT LANDING', 0.6); impactStar(home.clone().add(new THREE.Vector3(0, lidY(0), 0.4)), 0.9, 0xffe27a); G.camShake = 0.3; S.flash = 1; }
    else if (a < GOOD) { S.gap -= push; S.streak = 0; say('GOOD LANDING', 0.4); G.camShake = 0.2; S.flash = 0.6; } else { S.gap += 0.035; S.streak = 0; say(e < 0 ? 'TOO EARLY' : 'TOO LATE', 0.6); sfx.boing(); S.squash = 0.2; return; }
    sfx.slam(); S.squash = 0.32; S.gap = max(0, S.gap); dust(home.clone().add(new THREE.Vector3(0, 0.2, 0.8)), 6, 0xe4e6e4, 1.6, 0.15);
  }
  function burstOpen() { phase('lost'); sfx.boom?.(); sfx.boing(); G.camShake = 0.6; say('THE CASE BURST OPEN', 1.8); setPacked(packed.map(d => d.k)); packed.forEach((d, i) => { d.o.visible = true; d.o.scale.setScalar(1); const a = i / packed.length * PI * 2; S.fly.push({ o: d.o, v: new THREE.Vector3(cos(a) * 3, rand(6, 9), 1 + sin(a) * 2.5), w: rand(-6, 6) }); d.o.position.set(cos(a) * 0.4, 1, 0); }); S.jump = 7; }

  const game = {
    done: null, S, me, deck, goal: needs ? 'Pack only the necessities, then bounce on the lid in time with the ring until it shuts.' : 'Pack as much as you dare, then bounce on the lid in time with the ring until it shuts.',
    update(dt, camera, real) {
      S.t += dt; const t = G.time, sp = ctx.pressed(' ') || ctx.pressed('ArrowUp') || ctx.pressed('w'), right = ctx.pressed('ArrowRight') || ctx.pressed('d');
      if (S.phase === 'intro' && S.t > 1.6) { phase('pack'); show(); }
      if (S.phase === 'pack') { const d = deck[S.i]; d.x = damp(d.x, 1.9, 7, dt); if (d.x < 2.7) { if (sp) put(d); else if (right) { if (packed.length) enough(); else say('PACK AT LEAST ONE THING', 1); } } }
      if (S.phase === 'sit' && (S.begun ||= S.t > 3)) { S.left -= dt; if (S.left <= 0) { S.left = 0; burstOpen(); } }
      // things on their way in, or away
      for (const d of deck) {
        if (d.state === 'in' && !S.fly.length) { d.t += dt / 0.36; const u = min(1, d.t), n = packed.indexOf(d), tx = ((n * 0.37) % 1 - 0.5) * (W - 1.1), ty = 0.42 + min(1.1, S.pile * n * 0.19); d.o.position.set(d.fx + (tx - d.fx) * u, d.fy + (ty - d.fy) * u + sin(u * PI) * 1.1, -0.7 + (((n * 0.61) % 1 - 0.5) * 0.4 + 0.75) * u); d.o.rotation.set(0, u * 3 + n, u * (0.5 + n * 0.7)); d.o.scale.setScalar(1 - 0.28 * u); }
        else if (d.state === 'bin') { d.t += dt; d.o.position.set(d.fx + d.t * 7, d.fy + d.t * 5 - d.t * d.t * 9, -0.7); d.o.rotation.z = -d.t * 7; if (d.t > 1.2) d.o.visible = false; }
        else if (!d.state) { d.o.position.set(d.x, d.y + abs(sin(t * 5)) * 0.03, d.z); d.o.rotation.y = -0.4 + sin(t * 1.6) * 0.35; }
      }
      for (const f of S.fly) { f.v.y -= 14 * dt; f.o.position.addScaledVector(f.v, dt); f.o.rotation.z += f.w * dt; f.o.rotation.x += f.w * 0.6 * dt; if (f.o.position.y < 0.2) { f.o.position.y = 0.2; f.v.y *= -0.4; f.v.x *= 0.7; f.v.z *= 0.7; f.w *= 0.6; } }
      S.pile = damp(S.pile ?? 1, S.phase === 'pack' || S.phase === 'intro' ? 1 : S.gap * 0.5, 12, dt); // squashed flat as the lid comes down
      if (S.phase === 'climb') { if (S.t > 0.2 && !S.gap) S.gap = clamp(0.1 + S.bulk * 0.085, 0.34, 0.92); if (S.t > 0.95) { S.top = S.gap; phase('sit'); S.beat = 0; sfx.slam(); S.squash = 0.3; say('NOW BOUNCE ON IT', 1); } }
      if (S.phase === 'sit') { // up, down, up, down
        S.beat += dt; S.gap = min(0.98, S.gap + dt * 0.012 * (1 + S.bulk * 0.12)); const from = S.beat - BEAT;
        if (sp && !S.pressed && S.beat > BEAT * 0.45) { S.pressed = true; if (from > -GOOD) slam(from); else S.early = from; } // pressed on the way down
        if (S.beat >= BEAT + (S.pressed ? 0 : GOOD * 0.6)) { if (S.early !== undefined) slam(S.early); else if (!S.pressed) { sfx.thud(); S.squash = 0.14; S.streak = 0; } S.beat = S.pressed && from >= 0 ? from : S.beat - BEAT; S.pressed = false; S.early = undefined; if (S.gap <= 0.03) { S.gap = 0; phase('snap'); S.catches = 0; sfx.ding(); say('SNAP THE CATCHES', 0.9); } }
      }
      else if (S.phase === 'snap') {
        if (sp && S.t > 0.1) { latches[S.catches].userData.shut = true; S.catches++; S.t = 0; sfx.latch(); G.camShake = 0.12; if (S.catches === 2) { phase('won'); sfx.jingle(); say(needs ? 'ONLY THE NECESSITIES' : pick(['IT ACTUALLY SHUT', 'DO NOT OPEN IT AGAIN']), 1.8); } }
        else if (S.t > SNAP) { latches.forEach(l => { l.userData.shut = false; }); S.gap = 0.2; S.catches = 0; phase('sit'); S.beat = 0; S.pressed = false; sfx.boing(); say('IT SPRANG OPEN', 1); }
      }
      if (S.phase === 'won' && S.t > 2.2) game.done = { won: true, points: 300 + S.worth + Math.round(S.left) * 25, coins: 4 + packed.length, text: 'READY TO FLY' };
      if (S.phase === 'lost' && S.t > 2.5) game.done = { won: false, points: 0, coins: 0, text: 'IT DID NOT SHUT' };

      // the lid
      S.squash = damp(S.squash, 0, 9, dt); const on = S.phase === 'sit' || S.phase === 'snap' || S.phase === 'won', open = S.phase === 'lost' ? 2.3 : on || S.phase === 'climb' && S.t > 0.62 ? S.gap * 0.72 - S.squash * 0.25 * S.gap + (S.phase === 'snap' ? sin(t * 38) * 0.008 : 0) : 1.9;
      S.lid = damp(S.lid, open, S.phase === 'lost' ? 14 : on ? 26 : 9, dt); hinge.rotation.x = -S.lid; box.rotation.z = on ? sin(t * 31) * 0.004 * S.gap : 0; box.scale.y = 1 - S.squash * 0.12;
      if (on) for (const d of packed) d.o.scale.setScalar(0.72 * (0.62 + S.gap * 0.42)); if (on && S.gap < 0.02) for (const d of packed) d.o.visible = false; else if (S.phase === 'sit') for (const d of packed) d.o.visible = true;
      latches.forEach(l => { l.rotation.x = damp(l.rotation.x, l.userData.shut ? 0 : -1.25, 20, dt); });

      // you
      seat.pose.clear(); let x = -1.75, y = 0, z = 0.1, turn = PI + 0.45, sit = 0, kick = 0; const zed = D / 2 - 0.1; // on the front edge, legs over the side
      if (S.phase === 'climb') { const u = clamp((S.t - 0.15) / 0.8, 0, 1); x = -1.75 * (1 - u); z = 0.1 + (zed - 0.1) * u; y = seat.y(lidY(zed)) * u + sin(u * PI) * 1.3; turn = PI + 0.45 * (1 - u); sit = u > 0.55 ? (u - 0.55) / 0.45 : 0; w.aLx = w.aRx = 2.6 * sin(u * PI); }
      else if (on) { const u = S.phase === 'sit' ? clamp(S.beat / BEAT, 0, 1) : 0, hop = S.phase === 'sit' ? 4 * u * (1 - u) * 0.46 : S.phase === 'won' ? abs(sin(S.t * 5)) * 0.12 : 0; x = 0; y = seat.y(lidY(zed)) + hop - S.squash * 0.1; turn = PI; sit = 1; kick = sin(t * 11) * (hop > 0.05 ? 0.5 : 0.15); w.sq = -S.squash * 0.5 + hop * 0.12; const up = S.phase === 'won' ? 2.8 : 0.5 + hop * 3.2; w.aLx = w.aRx = up; w.aLz = -0.5 - hop * 0.6; w.aRz = 0.5 + hop * 0.6; z = zed; }
      else if (S.phase === 'lost') { S.jump -= 13 * dt; S.up = max(0, (S.up ?? 1) + S.jump * dt); x = 0; z = S.up > 0 ? 0.6 + S.t * 1.2 : S.landZ ??= 0.6 + S.t * 1.2; y = S.up; w.rx = S.up > 0 ? S.t * 6 : 0; w.aLx = w.aRx = S.up > 0 ? 2.8 : 0.1; if (S.up <= 0) w.sq = -0.05; }
      else { w.aRx = S.phase === 'pack' ? 1.1 : 0.3; w.aLx = 0.3; w.sq = sin(t * 3) * 0.012; w.ry = S.phase === 'pack' ? -0.25 : 0; }
      me.root.position.set(x, y, z); me.root.rotation.y = turn; seat.pose.apply(dt, { quick: on ? 30 : 18 }); if (sit) seat.sit(sit, kick);
      cop.rotation.z = sin(t * 2) * 0.02; cop.scale.y = 1.25 * (1 + sin(t * 2.6) * 0.008);

      // the target: a ring that closes as you come down. Press when it reaches the middle
      const aim = S.phase === 'sit'; for (const m of mark) { m.visible = aim; m.position.set(1.8, 1.55, 0.6); } if (aim) { const near = 1 - clamp(S.beat / BEAT, 0, 1), ok = abs(S.beat - BEAT) < GOOD; mark[0].scale.setScalar(0.42 + near * 0.5); mark[0].material.opacity = 0.35 + (1 - near) * 0.65; mark[0].material.color.set(ok ? 0x5fd12e : 0xffffff); mark[1].material.color.set(S.flash > 0.05 ? 0x5fd12e : 0xffc62e); mark[1].scale.setScalar(1 + S.flash * 0.6); } S.flash = damp(S.flash, 0, 8, dt);
      if (S.phase === 'won') { S.conf = (S.conf ?? 0) - dt; if (S.conf < 0) { S.conf = 0.2; burst(home.clone().add(new THREE.Vector3(rand(-3, 3), 3.4, rand(-1, 1))), { count: 8, color: pick([0xf0a92e, 0x17646c, 0xdc6a4c, 0xf4efe0]), speed: 2.2, up: 0, size: 0.12, life: 1.8, gravity: -4, drag: 0.9 }); } }

      S.cam = damp(S.cam, S.phase === 'pack' || S.phase === 'intro' ? 0 : S.phase === 'lost' ? -0.6 : 1, 3, real); S.fov ??= camera.fov; camera.fov = 34; camera.updateProjectionMatrix(); const sh = G.camShake * 0.18; camera.position.set(home.x + 0.55 - S.cam * 0.35 + rand(-sh, sh), home.y + 2.5 + rand(-sh, sh), home.z + 8.3 - S.cam * 0.4); camera.lookAt(home.x + 0.45 - S.cam * 0.25, home.y + 1.5 + S.cam * 0.36, home.z);
      const d = deck[S.i], todo = S.phase === 'pack' && d ? `Press <b>Space</b> to pack the ${d.k}${packed.length ? ', or <b>→</b> to close the case' : ''}` : S.phase === 'intro' ? needs ? 'Pack only the necessities' : 'Pack as much as you dare' : S.phase === 'climb' ? 'Get on the lid' : S.phase === 'sit' ? 'Press <b>Space</b> when the ring turns green' : S.phase === 'snap' ? `Press <b>Space</b> to snap the ${S.catches ? 'other' : 'first'} catch` : S.phase === 'won' ? 'You shut it' : 'It burst open';
      ctx.hud(`<div class="todo">${todo}</div>${S.phase === 'intro' ? 'The more you pack, the harder it is to shut.' : S.phase === 'pack' && d ? `The ${d.k} is worth ${d.worth} points. With it in, the case will be ${hard(S.bulk + d.bulk)}.` : S.phase === 'won' ? `${S.worth} points for everything in it.` : S.phase === 'lost' ? 'You ran out of time.' : `${S.worth} points if it shuts${S.phase === 'sit' ? `. The lid is ${Math.round(clamp(1 - S.gap / S.top, 0, 1) * 100)}% shut` : ''}`}`); ctx.bar(S.phase === 'sit' ? S.left / LIMIT : 1);
    },
    dispose() { words.top = ''; if (S.fov) { G.camera.fov = S.fov; G.camera.updateProjectionMatrix(); } },
  };
  return game;
}

export default {
  id: 'bag', title: 'BAG CHECK', color: 0x17646c, place: 'airport',
  goal: 'Pack what you like, then bounce on the lid in time with the ring until it shuts.',
  controls: [['Space', 'pack it, bounce on the lid, snap the catches'], ['→', 'stop packing and close the case']],
  sky: { top: 0xa8c8e0, bot: 0xeef4f6, near: 60, far: 220 },
  warm() { return group(room(), base(), lidModel(), latch(), officer(), ...Object.keys(STUFF).map(stuff)); },
  create,
};
