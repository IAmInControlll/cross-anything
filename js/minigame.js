import * as THREE from 'three';
import { G, rand, pick, toast } from './game.js';
import { plastic, sfx, burst } from './fx.js';
import { cloneVariant } from './bake.js';
import { C } from './combat.js';
import { list, R } from './record.js';
import { inSlices } from './characters.js';
import { openBrief, tickBrief, closeBrief } from './brief.js';

// Minigames: walk into an arcade cabinet and you are in the game on its screen for 20 to 40 seconds.
// Each game is one file in js/games/ with a default export:
//   { id, title, goal, color, controls: [['Arrows', 'move'], ...], sky: { top, bot, near, far },
//     warm?() -> Object3D to compile while the title screen is up,
//     create(ctx) -> { update(dt, camera, real), done: null | { won, points, coins, text, dead }, dispose?() } }
// ctx: { root, base, player, held(key), pressed(key), hud(html), bar(0..1) }. Build everything inside ctx.root
// (it sits high above the lanes at ctx.base). Set done to leave.
// dead: you died in there, and that ends the run. It is the cause, for the titles in player.js and the notice in obituary.js.
// title and goal (what to do, in one sentence) go on the opening card with the controls; what create() returns can replace them.
// While the card is up, update() is called with almost no time and no keys, so the scene should look right straight away.
// quiet: the music of the world goes on instead of the arcade tune. silent: no music at all. Keys use KeyboardEvent.key, letters in lower case.
const GAMES = [];
export const ready = Promise.all(['fight', 'penalty', 'lap', 'climb', 'ring', 'exit', 'bag', 'chair', 'operation', 'parking', 'piano'].map(name => import(`./games/${name}.js`).then(async m => {
  const g = m.default; GAMES.push(g);
  while (!G.compile) await new Promise(r => setTimeout(r, 100));
  let o; while (g.warm && !(o = inSlices(() => g.warm(), 7))) await new Promise(r => setTimeout(r, 8));
  if (o) await G.compile(o);
}).catch(e => console.info(`minigame ${name} is not available: ${e.message}`))));
export { GAMES };

// ---------- the cabinet ----------
function marquee(game) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const x = c.getContext('2d'), hex = '#' + new THREE.Color(game.color).getHexString();
  x.fillStyle = '#11131a'; x.fillRect(0, 0, 512, 512); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  x.fillStyle = hex; x.fillRect(0, 0, 512, 150); x.font = '84px "Lilita One", sans-serif'; x.strokeStyle = '#11131a'; x.lineWidth = 14; x.fillStyle = '#fff6dc'; x.strokeText(game.title, 256, 80, 470); x.fillText(game.title, 256, 80, 470);
  x.fillStyle = hex; for (let k = 0; k < 9; k++) x.fillRect(0, 200 + k * 36, 512, 3);
  x.fillStyle = '#ffc62e'; x.font = '64px "Lilita One", sans-serif'; x.fillText('WALK IN', 256, 300); x.fillText('TO PLAY', 256, 380);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function cabinetModel(game) {
  const g = new THREE.Group(), side = plastic(0x23262f, { roughness: 0.7 }), trim = plastic(game.color, { roughness: 0.55 }), dark = plastic(0x14161c);
  const shape = new THREE.Shape(); [[-0.7, 0], [0.62, 0], [0.62, 1.05], [0.86, 1.2], [0.8, 1.32], [0.42, 1.42], [0.2, 2.3], [0.62, 2.45], [0.62, 2.95], [-0.7, 2.95]].forEach(([x, y], i) => i ? shape.lineTo(x, y) : shape.moveTo(x, y));
  const body = new THREE.ExtrudeGeometry(shape, { depth: 1.3, bevelEnabled: false }).translate(0, 0, -0.65).rotateY(-Math.PI / 2);
  const wall = new THREE.ExtrudeGeometry(shape, { depth: 0.09, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.02, bevelSegments: 2 }).rotateY(-Math.PI / 2);
  g.add(new THREE.Mesh(body, side)); for (const s of [-1, 1]) { const w = new THREE.Mesh(wall, trim); w.position.x = s * 0.7 + 0.045; g.add(w); }
  const map = marquee(game), lit = new THREE.MeshBasicMaterial({ map, toneMapped: false });
  const uv = (geo, y0, y1) => { const a = geo.attributes.uv; for (let i = 0; i < a.count; i++) a.setY(i, y0 + a.getY(i) * (y1 - y0)); return geo; };
  const top = new THREE.Mesh(uv(new THREE.PlaneGeometry(1.24, 0.42), 0.71, 1), lit); top.position.set(0, 2.7, 0.635);
  const screen = new THREE.Mesh(uv(new THREE.PlaneGeometry(1.16, 0.84), 0, 0.68), lit); screen.position.set(0, 1.87, 0.325); screen.rotation.x = -0.245; g.add(top, screen);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.2, 8), dark), knob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), plastic(0xd2202a)); stick.position.set(-0.3, 1.45, 0.62); knob.position.set(-0.3, 1.56, 0.62); g.add(stick, knob);
  [0xffc62e, 0x3aa0e0, 0x56b83a].forEach((c, i) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 16), plastic(c)); b.position.set(0.08 + i * 0.17, 1.39, 0.64); g.add(b); });
  return g;
}
let next = 9, last = null;
export function resetArcade() { next = 9; last = null; }
// Called for every new stretch of safe ground. Returns a cabinet now and then.
export function arcadeFor(i) {
  if (!GAMES.length || i < next) return null;
  next = i + Math.round(rand(13, 19));
  if (!GAMES.some(g => !g.place && g.id !== 'penalty')) return null;
  const game = pick(GAMES.filter(g => !g.place && g.id !== 'penalty' && (g !== last || GAMES.length < 3)).sort((a, b) => (a.id < b.id ? -1 : 1))); last = game; // penalties live on the football pitch, and games with a place live there
  const g = cloneVariant('arcade ' + game.id, 1, () => cabinetModel(game)); g.scale.setScalar(1.15);
  return { game, mesh: g };
}

// ---------- playing ----------
const $ = id => document.getElementById(id);
let S = null;
const taps = new Set(); // so a tap shorter than one frame still counts
addEventListener('keydown', e => { if (S && !e.repeat && !G.userPaused) taps.add(e.key.length === 1 ? e.key.toLowerCase() : e.key); });
const whiteout = () => { const f = $('flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); };
export function startGame(game, onDone) {
  const p = G.player, base = new THREE.Vector3(p.pos.x, 420, p.pos.z), root = new THREE.Group(); root.position.copy(base); G.scene.add(root);
  const now = new Set(); taps.clear();
  S = { game, root, onDone, now, t: 0 };
  G.mission = true; G.mini = game; whiteout(); sfx.whoosh(); sfx.jingle();
  for (const l of G.world.lanes.values()) l.group.visible = false;
  p.rig.root.visible = false; if (p.rig.pet) p.rig.pet.visible = false;
  document.body.classList.add('mission', 'mini'); $('mini').hidden = false; $('miniTitle').textContent = game.title; $('miniHud').innerHTML = ''; $('miniBar').parentElement.hidden = true;
  $('miniKeys').innerHTML = game.controls.map(([k, d]) => `<span><b>${k}</b> ${d}</span>`).join('');
  let html = '';
  S.play = game.create({ root, base, player: p, held: k => !S.wait && G.keys.has(k), pressed: k => now.has(k),
    hud: h => { if (h !== html) $('miniHud').innerHTML = html = h; }, bar: v => { $('miniBar').parentElement.hidden = false; $('miniBar').style.width = `${Math.max(0, Math.min(1, v)) * 100}%`; } });
  S.title = S.play.title ?? game.title; $('miniTitle').textContent = S.title;
  openBrief({ title: S.title, goal: S.play.goal ?? game.goal, color: game.color, keys: game.controls });
}
export function updateGame(dt, camera, real) {
  const s = S; s.wait = tickBrief(real); if (s.wait) { s.now.clear(); taps.clear(); s.play.update(1e-4, camera, 1e-4); return; }
  s.t += real;
  s.now.clear(); for (const k of taps) s.now.add(k); taps.clear();
  s.play.update(dt, camera, real);
  if (s.play.done) finish(s.play.done);
}
// back on the lanes, and dead (unless you had a life to spare)
export function perish(cause) { const p = G.player; p.pos.y = 0; p.vy = 0; p.onGround = true; p.rig.root.position.copy(p.pos); p.die(cause); }
function finish({ won, points = 0, coins = 0, text, dead }) {
  const s = S; list('games', { id: s.game.id, title: s.title, won, dead, at: R.t }); endGame(); whiteout();
  if (points) C.points += points;
  if (coins) { G.coins += coins; G.player.updateNecklace(); sfx.coin(); }
  s.onDone({ won, points }); if (dead) return perish(dead);
  if (won) { sfx.ding(); sfx.jingle(); burst(G.player.pos.clone().setY(1.5), { count: 30, color: [0xffe27a, 0xff5a8a, 0x3aa0e0], glowy: true, speed: 6, up: 5, size: 0.1, life: 1 }); }
  toast(`${text ?? (won ? 'WINNER' : 'GAME OVER')}${points ? ` +${points}` : ''}`, 2.2);
}
export function endGame() {
  if (!S) return;
  closeBrief(); S.play?.dispose?.(); G.scene.remove(S.root); S = null; G.mission = false; G.mini = null;
  for (const l of G.world.lanes.values()) l.group.visible = true;
  document.body.classList.remove('mission', 'mini'); $('mini').hidden = true;
}
