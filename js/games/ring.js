import * as THREE from 'three';
import { G, rand, pick, clamp, toast } from '../game.js';
import { burst, sparks, impactStar, sfx } from '../fx.js';
import { cloneVariant } from '../bake.js';
import { MATTE, GLOSS, LAMP, at, size, group, ball, tube, block, slab, disc, hoop, lathe } from '../kit.js';
import { makeCharacter, inSlices, ready, SPECIES_NAMES } from '../characters.js';
import { poser } from './fight.js';
import { pat, vicar } from '../wedcast.js';
import { FINGERS, HAND_NAMES, RINGS, holding, patHand, ringModel } from './hands.js';

// The ring goes on the finger next to the little one. There are four other places it can go.
// Arrows float your hand about, Space pushes. Once the finger is in the hole you have to stay in line with it,
// and the knuckle is a tight fit.
const { sin, cos, abs, min, max, hypot, PI } = Math;
const LIMIT = 24, LIVES = 3, FIT = 0.125, SNUG = 0.085, SEAT = 1.22, KNUCKLE = [0.56, 0.8];
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const WRONG = ['THAT ONE IS FOR POINTING', 'RUDE', '', 'THAT ONE HOLDS TEACUPS', 'THAT IS A THUMB'];

const TARGET = new THREE.RingGeometry(0.27, 0.34, 40), DOT = new THREE.CircleGeometry(0.045, 16);

let church = null;
function building() {
  if (church) return church;
  const g = cloneVariant('ring church', 1, () => {
    const o = group(), STONE = 0xe2d4bc, SHADE = 0xcdbb9e, WOOD = 0x7a5236;
    o.add(at(block(60, 24, 0.4, STONE), 0, 7, -17), at(block(60, 0.3, 26, 0xb98a5c), 0, -4.25, -8), at(block(10, 0.12, 26, 0xb8505a), 0, -4.08, -8));
    for (const x of [-14.2, -4.7, 4.7, 14.2]) { o.add(at(tube(0.75, 0.75, 20, SHADE, MATTE, 18), x, 5, -15.6), at(slab(2.1, 0.7, 2, STONE, MATTE, 0.12), x, -3.6, -15.6)); }
    // tall arched windows; the panes glow because it is a nice day outside, for now
    for (const x of [-9.4, 0, 9.4]) { const w = group(at(block(4.6, 7, 0.3, SHADE), 0, 0, 0), at(tube(2.3, 2.3, 0.3, SHADE, MATTE, 32), 0, 3.5, 0, PI / 2)); at(w, x, 2.8, -16.75);
      const C = [0xe8c46a, 0xd98a8a, 0x8fb8b0, 0xf0dcae, 0xb596c0]; for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) w.add(at(block(1.2, 1.22, 0.2, C[(r * 2 + c * 3 + (x > 0)) % 5], LAMP), (c - 1) * 1.32, r * 1.34 - 2.75, 0.12)); w.add(at(tube(1.75, 1.75, 0.2, 0xf0dcae, LAMP, 24), 0, 4.0, 0.11, PI / 2), at(tube(0.8, 0.8, 0.2, 0xd98a8a, LAMP, 20), 0, 4.15, 0.16, PI / 2)); o.add(w); }
    // flowers on stands, and bunting somebody's aunt insisted on
    for (const x of [-8.6, 8.8, -3.4, 3.4]) { const far = abs(x) < 5, z = far ? -14 : -10; o.add(at(tube(0.3, 0.7, 3, 0xe8dcc4), x, -2.6, z)); for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 1.15 * Math.sqrt(i / 26); o.add(at(ball(0.36 + (i % 3) * 0.07, [0xf6f0e4, 0xe59aa0, 0xd9606a, 0x7f9a62][i % 4], MATTE, 9, 7), x + sin(a) * r, -0.7 + cos(i * 1.3) * 0.5 + (1 - r) * 0.5, z + cos(a) * r * 0.7)); } }
    for (let i = 0; i < 25; i++) { const k = i / 24, x = (k - 0.5) * 34, y = 8.1 - abs(sin(k * PI * 3)) * 1.3, f = disc(0.62, [0xd9606a, 0xf6f0e4, 0x7fae9c, 0xe8b45a][i % 4], MATTE, 3); f.rotation.z = -PI / 2; o.add(at(size(f, 1.2, 0.85, 1), x, y - 0.3, -13.2, 0, 0, -PI / 2)); }
    o.add(at(slab(5.4, 1.9, 1.5, WOOD, MATTE, 0.08), 0, -3.2, -12.4), at(slab(5.8, 0.25, 1.9, 0xf4ecdc, MATTE, 0.1), 0, -2.15, -12.4), at(tube(0.11, 0.11, 1.1, 0xf6f0e4), -2.1, -1.5, -12.4), at(tube(0.11, 0.11, 0.8, 0xf6f0e4), 2.1, -1.6, -12.4)); for (const [x, y] of [[-2.1, -0.8], [2.1, -1.08]]) o.add(at(size(ball(0.1, 0xffd27a, LAMP, 8, 6), 1, 1.7, 1), x, y, -12.4));
    return o;
  });
  return church = g;
}

function create(ctx) {
  const { root, base, player } = ctx, tmp = new THREE.Vector3(); root.add(building());
  const stage = group(); at(stage, 0, -0.75, 0, 0, 0.46); root.add(stage);
  // the couple and the vicar, far enough back that their hands can be this big
  const P = pat(), V = vicar(), me = makeCharacter(player.species), pose = poser(me); root.add(P.root, V.root, me.root);
  P.root.scale.setScalar(2.35); at(P.root, 5.6, -4.1, -8.6, 0, PI - 0.6); V.root.scale.setScalar(2.35); at(V.root, 0.2, -4.0, -10.6, 0, PI); me.root.scale.setScalar(2.5); at(me.root, -5.4, -4.1, -8.6, 0, PI + 0.6);
  me.root.visible = false; // that is your hand in front, so you are not also standing at the back. You turn up for the ending
  const hers = patHand(), mine = group(), hand = holding(player.species); hand.name = 'hand'; stage.add(hers.root, mine); mine.add(hand);
  const rings = RINGS.map(ringModel); rings.forEach(r => { r.visible = false; stage.add(r); r.traverse(o => { if (o.isMesh) o.castShadow = true; }); });
  // where to go: a target on the right finger, and dots leading there from the ring
  const mark = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }), goal = new THREE.Mesh(TARGET, mark(0xffc62e)), dots = Array.from({ length: 5 }, () => new THREE.Mesh(DOT, goal.material)); for (const m of [goal, ...dots]) { m.renderOrder = 9; m.visible = false; stage.add(m); }
  const words = document.getElementById('toast').style; words.top = '90%';
  const S = { phase: 'intro', t: 0, left: LIMIT, used: 0, x: -1.7, y: 0.5, vx: 0, vy: 0, on: -1, u: 0, off: 0, stuck: 0, nerves: 0.09, seed: rand(0, 99), wig: rand(0, 9), hold: 0, poked: 0, near: false, watch: false, mood: 'calm', back: 0, rx: -1.7, ry: 0.5, dropped: null, cam: 0, squeak: 0, shy: 0 };
  let ring = rings[0]; ring.visible = true;
  const say = (t, s = 1.4) => toast(t, s), phase = p => { S.phase = p; S.t = 0; };

  // where Pat's fingers are right now. d is how far from the tip towards the hand
  const spin = (i, q) => { const f = FINGERS[i], a = hers.bones[i].rotation.z, dx = q[0] - f.a[0], dy = q[1] - f.a[1], c = cos(a), s = sin(a); return [f.a[0] + dx * c - dy * s + hers.root.position.x, f.a[1] + dx * s + dy * c + hers.root.position.y]; };
  const on = (i, d) => { const f = FINGERS[i], c = spin(i, f.c), b = spin(i, f.b), a = spin(i, f.a), l = hypot(b[0] - c[0], b[1] - c[1]); const [p, q, k, m] = d < l ? [c, b, d / l, l] : [b, a, (d - l) / hypot(a[0] - b[0], a[1] - b[1]), hypot(a[0] - b[0], a[1] - b[1])]; return { x: p[0] + (q[0] - p[0]) * k, y: p[1] + (q[1] - p[1]) * k, slope: Math.atan2(q[1] - p[1], q[0] - p[0]) }; };
  const world = (x, y, z = 0) => stage.localToWorld(new THREE.Vector3(x, y, z));

  function mistake(text, how) {
    S.used++; S.nerves += 0.03; say(text, 1.6); P.set(how === 'drop' ? 'sigh' : 'cross'); if (how === 'drop') sfx.sigh(); else { sfx.wrong(); sfx.yell?.(); }
    S.dropped = { ring, vx: rand(-0.6, 0.2), vy: how === 'drop' ? 0.6 : 2.6, spin: rand(4, 8), tinks: 0 }; S.on = -1; phase('drop');
  }
  function nextRing() {
    if (S.used >= LIVES) return lose();
    ring = rings[S.used]; ring.visible = true; S.x = S.rx = -3.6; S.y = rand(0.2, 0.7); S.vx = S.vy = 0; S.u = 0; P.set('worry'); phase('fetch'); say(['', 'USE THE ONION RING', 'THIS CAME OFF A TRACTOR'][S.used], 1.5);
  }
  function lose() { phase('lost'); P.set('sigh'); sfx.sigh(); sfx.groan(); say(S.left <= 0 ? 'THE VICAR HAS ANOTHER ONE AT THREE' : 'NO RINGS LEFT', 2.2); }
  function win() { phase('won'); P.set('love'); sfx.bells(); sfx.roar(); say(S.used ? pick(['CLOSE ENOUGH', 'IT COUNTS']) : 'IT FITS', 2); const w = world(ring.position.x, ring.position.y); impactStar(w, 1.1, 0xffe27a); sparks(w, 14); G.camShake = 0.25; }

  const game = {
    done: null, S, me,
    update(dt, camera, real) {
      S.t += dt; S.nerves += dt * 0.0028; const t = G.time, playing = S.phase === 'play' || S.phase === 'fetch';
      const late = S.left < 8;
      // Pat is nervous too. The fingers fidget, a little more each minute
      const away = S.phase === 'won' ? max(0, S.t - 1) ** 2 * 26 : 0; // once everyone has seen the ring
      hers.root.position.set(1.0 + away + sin(t * 0.8 + S.wig) * 0.05, sin(t * 1.15 + S.wig) * 0.1, 0);
      hers.bones.forEach((b, i) => { const curl = (S.phase === 'won' && i !== 2) ? 0.1 : 0; b.rotation.z = damp(b.rotation.z, sin(t * (1.1 + i * 0.23) + i * 1.9 + S.wig) * (S.on === i ? 0.018 : 0.055) + curl + (S.shy > 0 && i === S.poked ? 0.16 : 0), 10, dt); }); S.shy = max(0, S.shy - dt);
      if (playing || S.phase === 'intro') {
        const h = (ctx.held('ArrowRight') || ctx.held('d') ? 1 : 0) - (ctx.held('ArrowLeft') || ctx.held('a') ? 1 : 0), v = (ctx.held('ArrowUp') || ctx.held('w') ? 1 : 0) - (ctx.held('ArrowDown') || ctx.held('s') ? 1 : 0), push = ctx.held(' ') || ctx.pressed(' ');
        const live = S.phase === 'play', n = S.nerves * (live ? 1 : 0.4), sway = (sin(t * 1.7 + S.seed) * 0.62 + sin(t * 2.9 + S.seed * 2) * 0.5) * n * 1.7 + sin(t * 17) * n * 0.07;
        S.vy = damp(S.vy, live ? v * 1.35 : 0, 11, dt); S.y = clamp(S.y + S.vy * dt, -1.7, 1.9);
        if (S.phase === 'fetch') { S.x = damp(S.x, -1.5, 5, dt); if (S.t > 0.85) { phase('play'); P.set('calm'); } }
        if (S.phase === 'intro' && (S.t > 2.4 || (S.t > 0.5 && (ctx.pressed(' ') || ctx.pressed('Enter'))))) { phase('play'); say('PUT THE RING ON', 1.4); }
        const y = S.y + sway;
        if (S.on < 0) {
          S.vx = damp(S.vx, live ? (push ? 1.15 : h * 0.95) : 0, 10, dt); if (S.back > 0) { S.back -= dt; S.vx = -1.3; } S.x = clamp(S.x + S.vx * dt, S.phase === 'fetch' ? -9 : -2.1, 4); S.rx = S.x; S.ry = y;
          if (live) for (let i = 0; i < 5; i++) { // has the ring got to anybody's fingertip?
            const f = on(i, 0); if (S.back > 0 || S.x < f.x - 0.1 || S.x > f.x + 0.16) continue; const e = abs(y - f.y);
            if (e < FIT + 0.02) { S.on = i; S.u = 0; S.off = y - f.y; S.wrong = 0; sfx.push(); break; }
            if (e < 0.33) { S.back = 0.28; S.poked = i; S.shy = 0.5; P.set('ow'); S.ouch = 0.6; sfx.thud(); G.camShake = 0.12; if (!S.saidOw || rand(0, 1) < 0.4) say(pick(['THAT IS A NAIL', 'OW', 'LINE IT UP']), 0.9); S.saidOw = true; break; }
          }
          if (live && S.x > 1.45 + hers.root.position.x) mistake('THAT IS A GAP', 'drop');
        } else {
          const f = on(S.on, S.u); S.off = y - f.y; const tight = S.on === 2 && S.u > KNUCKLE[0] && S.u < KNUCKLE[1], ok = abs(S.off) < (tight ? SNUG : FIT); S.tight = tight;
          let go = 0; if (push && live) { if (ok) go = tight ? 0.15 : 0.5; else { S.stuck += dt; S.squeak -= dt; if (S.squeak < 0) { S.squeak = 0.13; sfx.tight(); } } } else if (h < 0) go = -0.8;
          if (ok) S.stuck = 0; else if (abs(S.off) > 0.4) S.y -= Math.sign(S.off) * dt * 0.9; // the finger keeps hold of the ring, so your hand can only wander so far
          if (go > 0) { S.squeak -= dt; if (S.squeak < 0) { S.squeak = tight ? 0.16 : 0.24; sfx.tight(); } }
          if (live && S.on === 2 && S.u >= KNUCKLE[1]) { go = 1.1; S.stuck = 0; } // over the knuckle is on: it slides home by itself
          S.u += go * dt; const g = on(S.on, max(0, S.u)); S.rx = S.x = g.x; S.ry = g.y + clamp(S.off, -0.09, 0.09); S.slope = g.slope;
          P.set(S.stuck > 0.12 ? 'ow' : tight ? 'worry' : 'calm');
          if (S.stuck > 0.5 && !S.told) { S.told = true; say('STAY IN LINE', 1); } if (tight && !S.knuckle) { S.knuckle = true; say('MIND THE KNUCKLE', 1.1); }
          if (S.u < 0) { S.on = -1; S.x -= 0.14; S.back = 0.12; }
          else if (S.on !== 2 && S.u > 0.42) { const i = S.on; mistake(WRONG[i], 'throw'); }
          else if (S.on === 2 && S.u >= SEAT) win();
        }
        if (S.ouch > 0) { S.ouch -= dt; if (S.ouch <= 0) P.set('calm'); }
        if (h || v || push) S.begun = true; if (live && S.begun) { S.left -= dt; if (late && !S.watch) { S.watch = true; say('THE VICAR IS CHECKING HIS WATCH', 1.5); sfx.bell(); } if (S.left <= 0 && S.phase === 'play') { S.dropped = { ring, vx: -0.3, vy: 0.4, spin: 5, tinks: 0 }; S.on = -1; lose(); } }
        ring.position.set(S.rx, S.ry, 0); ring.rotation.set(0, 0, S.on >= 0 ? S.slope + S.off * 1.2 : sin(t * 1.9) * 0.04);
        mine.position.copy(ring.position); mine.rotation.set(sin(t * 1.3) * 0.02, 0, S.on >= 0 ? S.slope * 0.7 + S.off * 0.5 : S.vy * 0.05 + sin(t * 1.9) * 0.02);
      } else {
        // hand back out of the way; the ring stays on the finger, or finds the floor
        const won = S.phase === 'won', bye = won || S.phase === 'lost'; mine.position.x = damp(mine.position.x, bye ? -11 : -3.4, 5, dt); mine.position.y = damp(mine.position.y, bye ? -5 : -0.6, 4, dt);
        if (bye && S.t > 0.35) { me.root.visible = true; me.root.position.x = -5.4 - 9 * max(0, 1 - (S.t - 0.35) / 0.45) ** 2; } mine.rotation.z = damp(mine.rotation.z, won ? 0.35 + sin(t * 9) * 0.12 : -0.15, 8, dt);
        if (won) { const f = on(2, SEAT); ring.position.set(f.x, f.y, 0); ring.rotation.z = f.slope; }
        const D = S.dropped; if (D && (S.phase === 'drop' || S.phase === 'lost')) { D.vy -= 11 * dt; D.ring.position.x += D.vx * dt; D.ring.position.y += D.vy * dt; D.ring.position.z += dt * 1.2; D.ring.rotation.z += D.spin * dt; D.ring.rotation.x += D.spin * 0.7 * dt; if (D.ring.position.y < -3.6 && !D.tinks) { D.tinks = 1; D.ring.visible = false; D.ring.rotation.set(0, 0, 0); (S.used === 2 ? sfx.splat : sfx.tink)(); } }
        if (S.phase === 'drop' && S.t > 1.45) nextRing();
        if (S.phase === 'won') { S.conf = (S.conf ?? 0) - dt; if (S.conf < 0) { S.conf = 0.16; burst(tmp.set(base.x + rand(-6, 6), base.y + 5.5, base.z - rand(2, 7)), { count: 9, color: pick([0xe59aa0, 0xf6f0e4, 0xe8b45a, 0x7fae9c]), speed: 2.4, up: 0, size: 0.16, life: 2.2, gravity: -4, drag: 0.9 }); }
          if (S.t > 2.9) game.done = { won: true, points: 1500 + Math.round(max(0, S.left)) * 50 + (S.used ? 0 : 500), coins: 10, text: 'JUST MARRIED' }; }
        if (S.phase === 'lost' && S.t > 2.7) game.done = { won: false, points: 0, coins: 0, text: 'YOU KEEP THE TOASTER' };
      }
      const bird = hand.userData.bird; if (bird) { bird.rotation.z = sin(t * 7) * 0.03; bird.position.y = hand.userData.home.y + abs(sin(t * 3.5)) * 0.006; }
      // the three of them behind
      if (S.phase === 'lost') { P.root.position.x += dt * max(0, S.t - 0.9) * 4; V.root.position.x += dt * max(0, S.t - 1.1) * 4; }
      const gone = S.phase === 'lost' && S.t > 0.9; if (gone) { P.root.rotation.y = damp(P.root.rotation.y, PI * 1.5, 8, dt); V.root.rotation.y = damp(V.root.rotation.y, PI * 1.5, 8, dt); hers.root.position.x += (S.t - 0.9) * 7; if (S.on >= 0) { ring.position.x += (S.t - 0.9) * 7; } }
      P.tick(dt, { run: gone ? 6 : 0, look: gone ? 0 : 0.35, air: S.phase === 'won' ? 0.75 + sin(t * 9) * 0.2 : 0 }); if (!gone && S.phase !== 'won') { P.armL.rotation.set(1.25, 0, -0.1); }
      V.tick(dt, S.phase === 'drop' || S.phase === 'lost' ? 'wince' : late && S.phase !== 'won' ? 'watch' : 'read', gone ? 1 : 0);
      pose.clear(); const w = pose.w; if (S.phase === 'won') { w.aLx = w.aRx = 2.9; w.aLz = -0.35; w.aRz = 0.35; w.y = abs(sin(t * 8)) * 0.25; } else if (S.phase === 'lost') { w.rx = -0.22; w.aLx = w.aRx = 0.1; w.sq = -0.06; } else { w.aRx = 1.35 + S.vy * 0.1; w.aLx = 0.25; w.rx = -0.05; w.sq = sin(t * 2.2) * 0.012; } pose.apply(dt);
      me.pupils?.forEach(p => { p.rotation.y = -0.2; });
      // camera: leans in for the fiddly part, falls back to see the faces at the end
      const end = S.phase === 'won' || S.phase === 'lost', close = S.on === 2 ? 1 : 0; S.cam = damp(S.cam, end ? -1 : close, 3, real);
      const back = max(0, -S.cam), near = max(0, S.cam), wide = camera.aspect; if (S.fov === undefined) { S.fov = camera.fov; } camera.fov = 33; camera.updateProjectionMatrix();
      const sh = G.camShake * 0.25; camera.position.set(base.x + near * 0.35 + rand(-sh, sh), base.y + 0.5 - near * 0.25 + back * 1.1 + rand(-sh, sh), base.z + 11.2 - near * 2.1 + back * 1.2); camera.lookAt(base.x + near * 0.4, base.y + 0.32 - near * 0.42 + back * 0.6, base.z);
      hers.root.visible = !(gone && S.t > 1.9);
      // say what to do right now
      const tip = on(2, S.on === 2 ? SEAT : 0), gap = S.on < 0 ? S.ry - on(2, 0).y : S.off; S.lined = abs(gap) < (S.lined ? 0.15 : 0.1); const guide = S.phase === 'play' || S.phase === 'intro' || S.phase === 'fetch', way = gap < 0 ? '<b>↑</b>' : '<b>↓</b>';
      goal.visible = guide; goal.position.set(tip.x, tip.y, 0.3); goal.scale.setScalar(1 + sin(t * 6) * 0.08); goal.material.color.set(S.on >= 0 && S.on !== 2 ? 0xd2202a : S.lined ? 0x5fd12e : 0xffc62e);
      dots.forEach((d, i) => { const k = (i + 1) / 6; d.visible = guide && S.on < 0 && tip.x - S.rx > 0.5; d.position.set(S.rx + (tip.x - S.rx) * k, S.ry + (tip.y - S.ry) * k, 0.3); });
      const todo = S.phase === 'won' ? 'You did it' : S.phase === 'lost' ? 'The wedding is off' : S.phase === 'drop' || S.phase === 'fetch' ? 'Getting another ring' : S.on >= 0 && S.on !== 2 ? 'Wrong finger. Hold <b>←</b> to pull it off' : S.lined ? (S.on === 2 ? 'Keep holding <b>Space</b>' : 'Lined up. Hold <b>Space</b>') : S.on === 2 && S.u >= KNUCKLE[1] ? 'It is on' : S.on === 2 ? `Hold ${way} to straighten it` : `Hold ${way} to reach the circled finger`;
      ctx.hud(`<div class="todo">${todo}</div>Ring ${min(S.used + 1, LIVES)} of ${LIVES}`); ctx.bar(S.left / LIMIT);
    },
    dispose() { words.top = ''; if (S.fov) { G.camera.fov = S.fov; G.camera.updateProjectionMatrix(); } root.remove(church); },
  };
  P.root.updateMatrixWorld(true); sfx.organ(); say('WITH THIS RING', 1.6); return game;
}

// everybody's hand, one at a time while nobody is running about (a fifth of a second each)
const queue = [...HAND_NAMES], idle = () => {
  if (!queue.length) return; if (!G.compile || ready.size < SPECIES_NAMES.length || (G.running && !G.paused && !G.userPaused && !G.player?.dead)) return setTimeout(idle, 500);
  const name = queue[max(0, queue.indexOf(G.player?.species))], hand = inSlices(() => holding(name)); if (!hand) return setTimeout(idle, 8); queue.splice(queue.indexOf(name), 1); G.compile(hand).catch(() => {}).then(() => globalThis.requestIdleCallback ? requestIdleCallback(idle) : setTimeout(idle, 50));
};
setTimeout(idle, 2500);

export default {
  id: 'ring', title: 'THE RING', color: 0xd9606a, place: 'wedding',
  goal: 'Put the ring on the circled finger before the guests give up.',
  controls: [['↑ ↓', 'line up the ring'], ['Space', 'hold to push it on'], ['←', 'pull it off the wrong finger']],
  sky: { top: 0xe9d9c0, bot: 0xf3e6d0, near: 60, far: 220 },
  // sculpted while the title screen is up
  warm() { const g = group(building().clone(), pat().root, vicar().root, patHand().root, ...RINGS.map(ringModel)); return g; },
  create,
};
