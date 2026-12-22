import * as THREE from 'three';
import { G, rand, pick, clamp, toast } from '../game.js';
import { sfx } from '../fx.js';
import { MATTE, LAMP, at, group, block } from '../kit.js';
import { groundMat } from '../textures.js';
import { CELL } from '../backtextures.js';
import { hum, backSounds } from '../backsound.js';
import { TOP, OPEN, Batch, backMats, kindParts, lamps, pools, ceilingPlane, chair, cake, doorLeaf, newLodger, poseLodger } from '../backkit.js';

// Three doors, one of them right, three times over. Each room has one clue and tells you what to look for.
// The wrong door brings you back to the room you were in, which will have got slightly worse.
const { sin, cos, abs, min, max, PI } = Math;
const LIMIT = 24, NEED = 3, DOORS = [-3, 0, 3], FAR = -9, EYE = 1.5, HALF = PI / 2, [DW, DH] = OPEN.door;
const CLUES = {
  light: 'Walk through the door with <b>daylight</b> under it',
  paper: 'Walk through the door where the <b>wallpaper moves</b>',
  lamp: 'Walk through the door where the lamp is <b>not shaking</b>',
};
const WORSE = ['', 'THE CHAIR WAS NOT UP THERE BEFORE', 'THE FLOOR IS NOT LEVEL ANY MORE', 'THE LODGER HAS COME TO LOOK', 'THE ROOM IS UPSIDE DOWN NOW'];
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), _c = new THREE.Color();
const DAY = 0xf4fbff, GLUM = 0x9a6a24;

// a strip of wallpaper that has come away at the bottom
const PW = 0.62, PL = 1.35;
function strip() { const g = new THREE.PlaneGeometry(PW, PL, 1, 9).translate(0, -PL / 2, 0), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.01 + u.getX(i) * PW / 12, 0.55 + u.getY(i) * PL / 5.2); return new THREE.Mesh(g, backMats().paper); }
function blow(m, k, t) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const d = -p.getY(i) / PL; p.setZ(i, 0.05 + d * d * (0.1 + k * 0.62 + k * 0.2 * sin(t * 9 - d * 4)) + (p.getX(i) > 0 ? 0.05 * d * (1 + k) : 0)); } p.needsUpdate = true; m.geometry.computeVertexNormals(); }

function room() {
  const g = group(), any = () => Math.random() < 0.6 ? CELL.plain : pick([CELL.damp, CELL.peel, CELL.socket, CELL.sign, CELL.notice, CELL.picture]);
  const plain = [...[-1.5, -4.5, -7.5].flatMap(z => [-1, 1].map(s => ({ x: s * 4.5, z, ry: -s * HALF, cell: any() }))), ...DOORS.map(x => ({ x, z: 0, ry: PI, cell: any() }))];
  const far = new Batch(DOORS.map(x => ({ x, z: FAR, cell: 0 })), kindParts('hole')), walls = new Batch(plain, kindParts('full')), look = new Batch(plain.map(p => ({ ...p, cell: CELL.eyes, gone: true })), kindParts('full'));
  const floor = at(block(9.4, 0.4, 9.6, 0xffffff), 0, -0.2, -4.6); floor.material = groundMat('dampcarpet');
  g.add(...far.meshes, ...walls.meshes, ...look.meshes, floor, at(ceilingPlane(9.4, 9.6), 0, TOP + 0.05, -4.6));
  const tubes = [...DOORS.map(x => ({ x, y: TOP - 0.08, z: FAR + 1.1, sx: 0.8 })), { x: -2, y: TOP - 0.06, z: -4 }, { x: 2, y: TOP - 0.06, z: -4 }], lamp = lamps(tubes), glow = pools([...DOORS.map(x => ({ x, y: 0.02, z: FAR + 0.7, sx: 0.26, sz: 0.5 })), { x: -2, y: 0.015, z: -4 }, { x: 2, y: 0.015, z: -4 }]); g.add(...lamp.meshes, ...glow.meshes);
  const doors = DOORS.map(x => { const hinge = at(group(at(doorLeaf(DW - 0.04, DH - 0.09), DW / 2 - 0.02, 0.06, 0)), x - DW / 2 + 0.02, 0, FAR), sill = at(block(DW - 0.04, 0.075, 0.05, 0xffffff, new THREE.MeshBasicMaterial({ color: GLUM })), x, 0.035, FAR + 0.015), back = at(block(1.7, 2.5, 0.1, 0xffffff, new THREE.MeshBasicMaterial({ color: 0x140d05 })), x, 1.2, FAR - 0.7), s = at(strip(), x + 1.13, 2.12, FAR + 0.1); g.add(hinge, sill, back, s); return { x, hinge, sill, back, strip: s, gust: 0 }; });
  // what goes wrong
  const up = chair(); at(up, 1.7, TOP, -5.6, PI, 0.7); const c = cake(2); at(c, -3.7, 0, -5.2); const L = newLodger(); L.scale.setScalar(0.84); at(L, 1.5, 0, FAR + 0.55); poseLodger(L, 0, 0, 0.12); for (const o of [up, c, L]) { o.visible = false; g.add(o); }
  const veil = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), new THREE.MeshBasicMaterial({ color: 0x0a0702, transparent: true, opacity: 0, side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); veil.renderOrder = 99;
  g.traverse(o => { if (o.isMesh) o.castShadow = false; if (o.isInstancedMesh) o.frustumCulled = false; });
  return { g, far, walls, look, plain, lamp, glow, tubes, doors, up, cake: c, L, veil };
}

function create(ctx) {
  const { root, base } = ctx, R = room(), spin = group(R.g), turn = group(spin); at(R.g, 0, -TOP / 2, 0); at(turn, 0, TOP / 2, 0); root.add(turn, R.veil); backSounds();
  const order = ['light', 'paper', 'lamp'].sort(() => Math.random() - 0.5);
  const S = { phase: 'play', t: 0, left: LIMIT, got: 0, wrong: 0, x: 0, z: -0.8, vx: 0, vz: 0, right: 0, begun: false, bob: 0, door: null, veil: 1, white: false, look: 0, foot: 0, roll: 0 };
  function set() { // a fresh room with the same clue, or the next one
    S.clue = order[S.got]; const was = S.right; do S.right = Math.floor(rand(0, 3)); while (S.wrong && S.right === was && Math.random() < 0.7); S.x = 0; S.z = -0.8; S.vx = S.vz = 0; S.phase = 'play'; S.t = 0; S.door = null; S.beat = rand(0.2, 0.8);
    R.doors.forEach((d, i) => { const good = i === S.right; d.hinge.rotation.y = 0; d.gust = 0; d.sill.material.color.set(S.clue === 'light' && good ? DAY : GLUM); d.back.material.color.set(good ? 0xfff6dc : 0x140d05); d.back.visible = false; d.strip.visible = S.clue === 'paper'; blow(d.strip, 0, 0);
      R.glow.tint(i, S.clue === 'light' && good ? _c.setRGB(2.3, 2.5, 2.7) : _c.setRGB(1.12, 0.95, 0.7)); });
    const w = S.wrong; R.up.visible = w > 0; R.plain.forEach((p, i) => { R.look.list[i].gone = !(w > 0 && i % 2); R.walls.list[i].gone = w > 0 && !!(i % 2); R.look.put(i); R.walls.put(i); }); S.roll = w > 1 ? 0.1 : 0; R.cake.visible = w > 1; R.L.visible = w > 2; spin.rotation.z = w > 3 ? PI : 0;
    ctx.hud(`<div class="todo">${CLUES[S.clue]}</div><div>${NEED - S.got === 1 ? 'Last door' : `${NEED - S.got} doors to go`}</div>`);
  }
  const words = document.getElementById('toast').style; words.top = '78%'; document.getElementById('toast').classList.remove('on'); // clear of the instruction
  set(); ctx.bar(1);
  const game = {
    done: null, S,
    update(dt, camera, real) {
      const t = G.time, flip = S.wrong > 3, X = i => DOORS[i] * (flip ? -1 : 1); S.t += dt; let h = 0, v = 0;
      if (S.phase === 'play') {
        h = (ctx.held('ArrowRight') || ctx.held('d') ? 1 : 0) - (ctx.held('ArrowLeft') || ctx.held('a') ? 1 : 0); v = (ctx.held('ArrowUp') || ctx.held('w') ? 1 : 0) - (ctx.held('ArrowDown') || ctx.held('s') ? 1 : 0); if (h || v) S.begun = true;
        S.vx = damp(S.vx, h * 3.4, 10, dt); S.vz = damp(S.vz, -v * 3.6, 10, dt); S.x = clamp(S.x + S.vx * dt, -3.6, 3.6); S.z = clamp(S.z + S.vz * dt, FAR + 1.25, -0.6);
        if (S.begun) S.left -= dt; ctx.bar(S.left / LIMIT);
        if (S.left < 8 && !S.warned) { S.warned = true; toast('THE LIGHTS ARE GOING OUT', 1.6); sfx.dimming(); }
        if (S.left <= 0) { S.phase = 'lost'; S.t = 0; sfx.dimming(); toast('THE LIGHTS WENT OUT', 1.6); }
        else if (v > 0 && S.z < FAR + 1.3) { const i = [0, 1, 2].find(k => abs(S.x - X(k)) < 0.95); if (i !== undefined) { S.door = i; S.phase = 'through'; S.t = 0; R.doors[i].back.visible = true; sfx.hinge(); } }
      } else if (S.phase === 'through') {
        const good = S.door === S.right, last = good && S.got === NEED - 1; R.doors[S.door].hinge.rotation.y = damp(R.doors[S.door].hinge.rotation.y, 1.75, 7, dt); S.x = damp(S.x, X(S.door), 8, dt); S.z -= dt * (S.t > 0.22 ? 2.6 : 0.4); S.white = good;
        if (S.t > 0.95) { if (!good) { S.wrong++; toast(WORSE[min(S.wrong, 4)], 1.9); sfx.wrong(); set(); } else if (last) { S.got++; S.phase = 'won'; S.t = 0; sfx.pushbar(); } else { S.got++; sfx.ding(); toast('THAT WAS THE RIGHT DOOR', 1.3); set(); } }
      }
      if (S.phase === 'won' && S.t > 0.35) game.done = { won: true, points: 1200 + Math.round(S.left) * 30 + (S.wrong ? 0 : 500), coins: 8, text: 'YOU FOUND THE WAY OUT' };
      if (S.phase === 'lost' && S.t > 1.5) game.done = { won: false, dead: 'dark' };
      // the clues
      const dark = clamp(1 - S.left / 9, 0, 1); S.beat -= dt; if (S.beat < 0) { S.beat = 1.9; S.gust = 1.1; } S.gust = max(0, (S.gust ?? 0) - dt);
      R.doors.forEach((d, i) => { const good = i === S.right; if (S.clue === 'paper') { d.gust = damp(d.gust, good && S.gust > 0 ? 1 : 0, good && S.gust > 0 ? 7 : 3, dt); blow(d.strip, d.gust, t); }
        const buzz = S.clue === 'lamp' && !good, o = R.tubes[i]; o.x = DOORS[i] + (buzz ? sin(t * 71 + i) * 0.055 : 0); o.y = TOP - 0.08 + (buzz ? sin(t * 83 + i * 2) * 0.035 : 0); o.ry = buzz ? sin(t * 63 + i) * 0.03 : 0; R.lamp.put(i); const b = (buzz ? 0.42 + 0.08 * sin(t * 6 + i * 2) : 1) * (1 - dark * 0.7); R.lamp.tint(i, _c.setRGB(1.3 * b, 1.2 * b, 0.95 * b)); });
      for (const i of [3, 4]) { const b = 1 - dark * 0.85; R.lamp.tint(i, _c.setRGB(1.3 * b, 1.2 * b, 0.95 * b)); R.glow.tint(i, _c.setRGB(0.6 + 0.8 * b, 0.55 + 0.77 * b, 0.5 + 0.5 * b)); }
      const close = 1 - min(1, abs(S.x - X(S.right)) / 2.6); if (S.phase !== 'lost' && S.phase !== 'won') hum(S.clue === 'lamp' ? 1.15 - close * 0.95 : 0.6, S.clue === 'lamp' ? 0.75 * (1 - close) : 0.06);
      if (R.L.visible) { poseLodger(R.L, 0, 0, 0.12, sin(t * 0.5) * 0.3 + 0.2); }
      // you
      const pace = Math.hypot(S.vx, S.vz); S.bob += pace * dt * 2.1; const f = Math.floor(S.bob / PI); if (f !== S.foot && pace > 0.6) { S.foot = f; sfx.step(0.35); }
      turn.rotation.z = damp(turn.rotation.z, S.roll, 3, dt); S.look = damp(S.look, h * 0.12, 5, dt);
      camera.up.set(0, 1, 0); camera.fov = 54; camera.updateProjectionMatrix(); camera.position.set(base.x + S.x, base.y + EYE + abs(sin(S.bob)) * 0.045, base.z + S.z + 0.35); camera.lookAt(camera.position.x + sin(S.look) * 4, base.y + EYE - 0.12, camera.position.z - 4);
      const want = S.phase === 'lost' ? 0.97 : S.phase === 'won' ? 1 : S.phase === 'through' && S.t > 0.5 ? 1 : dark * 0.45; S.veil = damp(S.veil, want, S.phase === 'through' ? 9 : 5, dt); R.veil.material.opacity = S.veil; R.veil.material.color.set(S.white && S.phase !== 'play' ? 0xfff6e0 : 0x0a0702); R.veil.position.copy(camera.position).sub(base); R.veil.visible = S.veil > 0.004;
      if (S.phase === 'play' && S.t > 0.5) S.white = false;
    },
    dispose() { words.top = ''; for (const b of [R.far, R.walls, R.look, R.lamp, R.glow]) for (const m of b.meshes) m.dispose(); },
  };
  return game;
}

export default { id: 'exit', title: 'THE WAY OUT', color: 0xccb055, place: 'backrooms', quiet: true, goal: 'Read the clue and walk through the right door, three times over. If the lights go out, you die.', controls: [['← →', 'sidestep'], ['↑', 'walk'], ['↓', 'step back']], sky: { top: 0x2a220e, bot: 0x2a220e, near: 14, far: 40 }, warm: () => { const r = room(); r.g.add(r.veil); return r.g; }, create };
