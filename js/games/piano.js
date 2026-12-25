import * as THREE from 'three';
import { G, rand, pick, clamp, toast } from '../game.js';
import { burst, impactStar, sfx } from '../fx.js';
import { cloneVariant } from '../bake.js';
import { MATTE, GLOSS, LAMP, at, size, group, ball, tube, block } from '../kit.js';
import { labelSheet, fit } from '../labels.js';
import { slab } from '../shopfolk.js';
import { makeCharacter } from '../characters.js';
import { babyModel, dave, seatModel } from '../piano.js';
import { R } from '../record.js';
import { sitter } from './sit.js';
import { KEYS, TUNES, chart, referee } from './tunes.js';

// Dave's recital. Tiles come down a roll of paper in six columns, and each one is the next note of a real tune. The roll only moves when
// you play the right one, and the whole tune has to be played before the time runs out. The tunes and the rules are in tunes.js.
const { sin, abs, min, max, PI } = Math;
const BX = 0.95, P = 1, HITS = 1.95, TOP = 8.2, GAP = 0.95; // middle of the roll, width of a column, where the next tile waits, top of the roll, from one row to the next
const EBONY = 0x1b1b20, IVORY = 0xf6efdf, GOLD = 0xd8a840, RED = 0x8c2f38, X = c => BX + (c - 2.5) * P;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

const caps = labelSheet(KEYS, 3, 128, 128, (k, key, w, h) => { k.fillStyle = '#f6efdf'; k.fillRect(0, 0, w, h); k.fillStyle = '#a87614'; k.beginPath(); k.roundRect(10, 12, w - 20, h - 18, 22); k.fill(); k.fillStyle = '#e0a526'; k.beginPath(); k.roundRect(10, 8, w - 20, h - 24, 22); k.fill(); k.fillStyle = '#fff6dc'; k.strokeStyle = '#7a520a'; k.lineWidth = 7; k.lineJoin = 'round'; k.font = '84px "Lilita One", sans-serif'; k.strokeText(key.toUpperCase(), w / 2, 64); k.fillText(key.toUpperCase(), w / 2, 64); });
const stage = () => cloneVariant('recital stage', 1, () => {
  const g = group(at(block(40, 0.3, 16, 0x9a6638), 0, -0.15, -1)); for (let z = -6; z < 7; z += 0.8) g.add(at(block(40, 0.006, 0.03, 0x6f4522), 0, 0.003, z));
  for (let i = 0; i < 44; i++) g.add(at(tube(0.36, 0.42, 13, i % 2 ? RED : 0x7a2630, MATTE, 10), -15 + i * 0.7, 6, -3.6 - (i % 2) * 0.16)); // curtains
  const w = P * 6; g.add(at(slab(w + 1.1, TOP + 1.6, 0.7, EBONY, GLOSS, 0.08), BX, (TOP + 1.6) / 2, -0.75), at(block(w, TOP - 0.9, 0.05, 0xf4ead2), BX, (TOP + 0.9) / 2, -0.37)); // the roll
  for (let i = 0; i <= 6; i++) g.add(at(block(0.025, TOP - 0.9, 0.02, 0xcdbd97), BX + (i - 3) * P, (TOP + 0.9) / 2, -0.335)); g.add(at(block(P * 3 * 0.012, TOP - 0.9, 0.03, 0xa98f5c), BX, (TOP + 0.9) / 2, -0.33));
  for (const s of [-1, 1]) g.add(at(slab(0.5, 1.5, 1.9, EBONY, GLOSS, 0.07), BX + s * (w / 2 + 0.3), 0.75, 0.25), at(slab(0.22, TOP + 1, 0.2, GOLD, GLOSS, 0.05), BX + s * (w / 2 + 0.15), (TOP + 1) / 2, -0.32)); g.add(at(slab(w + 0.2, 0.72, 1.3, EBONY, GLOSS, 0.05), BX, 0.36, 0.1));
  for (const x of [-6.6, 6.5]) g.add(at(tube(0.05, 0.05, 2.6, GOLD, GLOSS, 12), x, 1.3, -1.8), at(tube(0.3, 0.34, 0.06, GOLD, GLOSS, 20), x, 0.03, -1.8), at(size(ball(0.3, 0xffdf9a, LAMP, 18, 12), 1, 1, 1), x, 2.75, -1.8)); return g;
});
const keyModel = () => cloneVariant('recital key', 1, () => group(at(slab(P - 0.06, 0.5, 1.3, IVORY, GLOSS, 0.04), 0, -0.25, 0)));
const lidModel = () => cloneVariant('recital lid', 1, () => group(at(slab(P * 6 + 0.1, 0.12, 1.5, EBONY, GLOSS, 0.04), 0, 0, 0.75), at(slab(1.3, 0.02, 0.26, GOLD, GLOSS, 0.008), 0, 0.07, 0.9)));
const std = (color, more) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, ...more }), INK = std(0x1b1b20), HIT = std(0xffc23c, { emissive: 0xc87800, emissiveIntensity: 0.55 });
let TILE = null; const tileGeo = () => (TILE ??= slab(P - 0.13, 0.62, 0.1, EBONY, GLOSS, 0.03).geometry);
const LINE = new THREE.MeshBasicMaterial({ color: 0xd8a840 }), glowMat = () => new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0, depthWrite: false }), COLUMN = new THREE.PlaneGeometry(P - 0.04, TOP - HITS);

let last = null; // never the same tune twice running
function create(ctx) {
  const { root, base: home, player } = ctx, tune = last = pick(TUNES.filter(t => t !== last)), song = chart(tune), ref = referee(song.tiles);
  const me = makeCharacter(player.species), seat = sitter(me), w = seat.pose.w, big = clamp(1.6 / me.height, 0.75, 1.15), man = dave(); me.root.scale.setScalar(big);
  const chair = at(seatModel(), -4.3, 0, -0.55), small = at(babyModel(), -4.2, 0, 0.75, 0, PI + 0.35); chair.scale.setScalar(0.75); small.scale.setScalar(0.62); man.scale.setScalar(1.25);
  root.add(stage(), me.root, chair, small, at(man, 5.4, 0, 0.3, 0, -0.35), at(new THREE.Mesh(new THREE.BoxGeometry(P * 6, 0.05, 0.03), LINE), BX, HITS, -0.31));
  const lid = at(lidModel(), BX, 1.42, -2); lid.visible = false; root.add(lid); // it slides out from inside the piano, so it never covers the gold line
  const keys = KEYS.map((_, c) => { const k = group(keyModel(), at(caps(c, 0.44, 0.44), 0, -0.25, 0.656)); at(k, X(c), 1.22, 0.32); const glow = at(new THREE.Mesh(COLUMN, glowMat()), X(c), (TOP + HITS) / 2, -0.32); root.add(k, glow); return { k, glow, push: 0, lit: 0 }; });
  const tiles = song.tiles.map(q => { const m = new THREE.Mesh(tileGeo(), INK); m.visible = false; root.add(m); q.m = m; q.since = 0; return q; });
  const words = document.getElementById('toast').style; words.top = '80%'; document.getElementById('toast').classList.remove('on');
  const S = { phase: 'play', t: 0, left: song.time, at: -4, hands: [0, 0], joy: 0 }; // at: the row that is on the gold line
  const spot = (c, y, z = 0) => home.clone().add(new THREE.Vector3(X(c), y, z));
  const game = {
    done: null, S, ref, tune, song, me, goal: `Play all of ${tune.name} within ${song.time} seconds. The tiles only move when you press the key for the one on the gold line.`,
    update(dt, camera, real) {
      S.t += dt; const t = G.time; if (S.phase === 'play') { const was = S.left; S.left = max(0, S.left - dt); if (S.left < 10 && Math.ceil(S.left) < Math.ceil(was)) sfx.tick(Math.ceil(S.left) % 2); }
      if (S.phase === 'play') KEYS.forEach((key, c) => {
        if (!ctx.pressed(key) || ref.over()) return; const k = keys[c], hit = ref.press(c); k.push = k.lit = 1; S.hands[c < 3 ? 0 : 1] = 1; k.glow.material.color.set(hit ? 0xffd98a : 0xd2302a);
        if (hit) { hit.m.material = HIT; sfx[`note${c}`](hit.notes, 0.26); S.joy = min(1, S.joy + 0.25); burst(spot(c, HITS, 0.1), { count: 5, color: [0xffe27a, 0xffb52e], glowy: true, speed: 2.4, up: 2.5, size: 0.07, life: 0.4 }); } else { sfx.sour(55 + c * 2); G.camShake = max(G.camShake, 0.2); S.joy = -1; }
      });
      if (S.phase === 'play' && ref.over()) { S.phase = 'won'; S.t = 0; sfx.roar(0.7); impactStar(spot(2.5, 4.4, 0.4), 1.6, 0xffe27a); toast(ref.wrong ? 'DAVE IS CLAPPING' : 'NOT ONE WRONG NOTE', 1.8); }
      else if (S.phase === 'play' && !S.left) { S.phase = 'lost'; S.t = 0; }
      if (S.phase === 'lost' && !S.shut && S.t > 0.3) { S.shut = true; sfx.lidslam(); G.camShake = 0.7; toast('DAVE SHUT THE LID', 1.6); }
      const end = S.phase === 'won' && S.t > 2.2 || S.phase === 'lost' && S.t > 2.2;
      if (end && !game.done) {
        const won = S.phase === 'won', wrong = ref.wrong; (R.recitals ??= []).push({ tune: tune.name, wrong, played: ref.played, of: tiles.length });
        game.done = won ? { won, points: 900 + ref.played * 10 + (wrong ? 0 : 800), coins: wrong ? 8 : 14, text: wrong ? 'THE RECITAL WENT WELL' : 'A PERFECT RECITAL' } : { won, points: ref.played * 5, text: 'THE RECITAL IS OVER' };
      }
      // the roll
      S.at = damp(S.at, ref.row(), S.t < 0.8 && !ref.played ? 5 : 16, dt);
      for (const q of tiles) {
        const m = q.m, y = HITS + (q.row - S.at) * GAP; if (q.done) q.since += dt; const fade = q.done ? 1 - q.since / 0.16 : 1; m.visible = y < TOP + 0.4 && y > 1 && fade > 0; if (!m.visible) continue;
        if (q.done) { q.y ??= y; m.position.set(X(q.c), q.y, -0.24); m.scale.set(0.6 + fade * 0.4 + 0.15, max(0.05, fade), 1); } else m.position.set(X(q.c), y, -0.27);
      }
      for (const k of keys) { k.push = damp(k.push, 0, 11, dt); k.lit = damp(k.lit, 0, 6, dt); k.k.rotation.x = k.push * 0.13; k.k.position.y = 1.22 - k.push * 0.09; k.glow.material.opacity = k.lit * 0.5; k.glow.visible = k.lit > 0.01; }
      if (S.shut) { lid.visible = true; lid.position.z = damp(lid.position.z, -0.36, 22, dt); }
      // you, playing the small one along with it
      seat.pose.clear(); for (const i of [0, 1]) S.hands[i] = damp(S.hands[i], 0, 9, dt); S.joy = damp(S.joy, 0, 0.8, dt); const won = S.phase === 'won', lost = S.phase === 'lost';
      if (won) { w.aLx = w.aRx = 2.7 + sin(t * 9) * 0.2; w.aLz = -0.4; w.aRz = 0.4; } else if (lost && S.shut) { w.aLx = w.aRx = 0.2; w.rx = -0.3; } else { w.aLx = 1.25 - S.hands[0] * 0.4; w.aRx = 1.25 - S.hands[1] * 0.4; w.rx = -0.08 + S.joy * 0.06; w.rz = sin(t * 3.1) * 0.05 * (1 + max(0, S.joy)); }
      me.root.position.set(-4.3, seat.y(0.95) + (won ? abs(sin(t * 8)) * 0.14 : 0), -0.5); me.root.rotation.y = PI + 0.35; seat.pose.apply(dt, { quick: 26 }); seat.sit(1, won ? sin(t * 9) : 0.15);
      man.position.y = won ? abs(sin(t * 8)) * 0.28 : lost ? 0 : abs(sin(t * 3.1)) * 0.05; man.rotation.z = lost ? 0 : sin(t * 3.1) * 0.04;
      if (won) { S.conf = (S.conf ?? 0) - dt; if (S.conf < 0) { S.conf = 0.16; burst(home.clone().add(new THREE.Vector3(rand(-5, 6), 6.2, rand(0, 1.5))), { count: 8, color: pick([0xb8404a, 0xf6efdf, 0xffc62e]), speed: 2.2, up: 0, size: 0.12, life: 2, gravity: -4, drag: 0.9 }); } }
      S.fov ??= camera.fov; camera.fov = 36; camera.updateProjectionMatrix(); const sh = G.camShake * 0.16; camera.position.set(home.x + 0.4 + rand(-sh, sh), home.y + 4.1 + rand(-sh, sh), home.z + 11.6); camera.lookAt(home.x + 0.4, home.y + 3.35, home.z);
      const secs = Math.ceil(S.left), name = tune.name[0].toUpperCase() + tune.name.slice(1), notes = `${ref.played} of ${tiles.length} notes played`;
      ctx.hud(`<div class="todo">${won ? 'Take a bow' : lost ? 'You ran out of time' : name}</div>${won ? (ref.wrong ? `You finished with ${secs} ${secs === 1 ? 'second' : 'seconds'} left.` : 'You didn’t play a single wrong note.') : lost ? notes : `<div class="todo"><b${secs <= 10 ? ' style="color:#ff6a4d"' : ''}>${secs} ${secs === 1 ? 'second' : 'seconds'} left</b></div>${notes}`}`);
      ctx.bar(ref.played / tiles.length);
    },
    dispose() { words.top = ''; for (const k of keys) k.glow.material.dispose(); if (S.fov) { G.camera.fov = S.fov; G.camera.updateProjectionMatrix(); } },
  };
  return game;
}

export default {
  id: 'piano', title: 'DAVE’S RECITAL', color: 0x8c2f38, place: 'piano', silent: true,
  goal: 'Play the whole tune before the time runs out. The tiles only move when you press the key for the one on the gold line.',
  controls: [['A S D', 'the three keys on the left'], ['F G H', 'the three keys on the right']],
  sky: { top: 0x4a1f28, bot: 0x7a3a34, near: 60, far: 220 },
  warm() { const g = group(stage(), keyModel(), lidModel(), caps(0, 1, 1), dave(), seatModel(), babyModel(), new THREE.Mesh(COLUMN, glowMat()), new THREE.Mesh(COLUMN, LINE)); for (const m of [INK, HIT, BAD]) g.add(new THREE.Mesh(tileGeo(), m)); return g; },
  create,
};
