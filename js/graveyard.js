import * as THREE from 'three';
import { G, rand, pick, clamp } from './game.js';
import { sfx, addSfx, popup, dust } from './fx.js';
import { R } from './record.js';
import { headNow } from './obituary.js';
import { at, group, slab, shell, blob, tube, ball, pill, rod, lathe, weld, MATTE, GLOSS } from './kit.js';

// Every life you lose leaves a stone on the lane where it ended, with the headline from its obituary. You run past them ever after.
// The last KEEP are remembered. Newest first when there isn't room for everybody.
const KEY = 'crossanything.graves', KEEP = 20, REACH = 9; // how many lanes away from the right one a stone may end up
const HALF = 0.8, GAP = 2.45, ROW = 3, CROWD = 5;          // half a stone's width, room between two on one lane, most on a lane, most in view
const { sin, cos, abs, PI, max, min } = Math;

let graves = [], done = null; export const guests = []; // stones that came in a link (rival.js). They are never saved
try { const saved = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(saved)) graves = saved.filter(g => g && Number.isFinite(g.lane) && Number.isFinite(g.x) && typeof g.head === 'string' && g.head).map(g => ({ lane: Math.round(g.lane), x: clamp(g.x, -40, 40), head: g.head.slice(0, 70) })).slice(-KEEP); } catch {}

// called when a run is over for good, so a death you rewound never gets one
export function bury() {
  const e = R.end, p = G.player; if (!e || !p?.dead || e === done) return; done = e;
  let head = `Here, on Lane ${e.lane}`; try { head = headNow(); } catch {}
  graves.push({ lane: e.lane, x: Math.round(p.pos.x * 10) / 10, head }); while (graves.length > KEEP) carved.get(graves[0])?.dispose(), graves.shift();
  try { localStorage.setItem(KEY, JSON.stringify(graves)); } catch {}
  carve(graves.at(-1));
}
addEventListener('pagehide', bury);

addSfx(({ tone, noise }) => ({ stone: () => { noise({ dur: 0.09, vol: 0.5, freq: 900, f1: 260 }); tone({ type: 'triangle', f0: 190, f1: 96, dur: 0.16, vol: 0.35 }); noise({ dur: 0.3, vol: 0.12, freq: 420, f1: 160, delay: 0.08 }); } }));

// ---------- the stones ----------
const arc = (r, y, from, to, n = 9) => Array.from({ length: n }, (_, i) => { const a = from + (to - from) * i / (n - 1); return [cos(a) * r, y + sin(a) * r]; });
const GREY = [0xa9a7b0, 0xb5aea2, 0x9aa39c];
const SHAPES = [
  [[-HALF, 0], [HALF, 0], ...arc(HALF, 0.72, 0, PI, 13).map(([x, y]) => [x, 0.72 + (y - 0.72) * 0.85])],
  [[-HALF, 0], [HALF, 0], [HALF, 1.02], ...arc(0.56, 1.02, 0, PI, 11).map(([x, y]) => [x, 1.02 + (y - 1.02) * 0.72]), [-HALF, 1.02]],
  [[-HALF, 0], [HALF, 0], [HALF, 1.12], [0.6, 1.4], [-0.6, 1.4], [-HALF, 1.12]],
];
const jar = (x, z) => { const g = group(at(lathe([[0, 0], [0.07, 0], [0.08, 0.13], [0.06, 0.15], [0.065, 0.18], [0, 0.17]], 0x9fc0c4, GLOSS, 14), x, 0.02, z)); for (let i = 0; i < 6; i++) { const a = i * 1.05, r = i ? 0.1 : 0.02; g.add(rod([x, 0.12, z], [x + cos(a) * r, 0.34 + (i % 2) * 0.05, z + sin(a) * r], 0.008, 0x4f7a3a), at(ball(0.052, [0xc8402e, 0xf2e6cc, 0xe2a22c][i % 3], MATTE, 10, 8), x + cos(a) * r, 0.36 + (i % 2) * 0.05, z + sin(a) * r)); } return g; };
function model(k) {
  const root = group(), top = group(); top.userData.live = true; top.name = 'stone';
  top.add(shell(SHAPES[k], 0.24, GREY[k], MATTE, 0.035, 0.05)); weld(top);
  root.add(at(slab(1.86, 0.15, 0.5, 0x8b8a90, MATTE, 0.03), 0, 0.07, 0));
  root.add(at(blob(0.62, 0x7a5f42, { flat: 0.24, lump: 0.03, detail: 3, under: 0.7 }), 0, 0.01, 0.52)); // still settling
  for (let i = 0; i < 16; i++) { const x = rand(-0.95, 0.95), z = abs(x) > 0.6 ? rand(0.2, 0.8) : pick([0.32, 0.98]); root.add(rod([x, 0, z], [x + rand(-0.06, 0.06), rand(0.12, 0.24), z + rand(-0.05, 0.05)], 0.013, pick([0x5f8a3a, 0x6f9a44]))); }
  if (k !== 2) root.add(jar(k ? -0.62 : 0.62, 0.36));
  else root.add(at(tube(0.075, 0.085, 0.2, 0xf4ecd6, GLOSS, 12), 0.6, 0.11, 0.36), at(pill(0.008, 0.03, 0x2a2420), 0.6, 0.23, 0.36)); // a candle, blown out by traffic
  weld(root); root.add(top); return root;
}
const models = []; const stone = k => (models[k] ??= model(k)).clone(true);

// ---------- the lettering, cut into the stone ----------
const FACE = new THREE.PlaneGeometry(1.5, 1.05), carved = new Map(), W = 512, H = 358;
function carve(g) {
  if (carved.has(g)) return carved.get(g);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  const wrap = w => { const out = []; let line = ''; for (const word of g.head.split(' ')) { const next = line ? `${line} ${word}` : word; if (line && x.measureText(next).width > w) { out.push(line); line = word; } else line = next; } out.push(line); return out; };
  let s = 148, lines; do { s -= 4; x.font = `${s}px "Lilita One", sans-serif`; lines = wrap(W - 34); } while (s > 34 && (lines.length * s * 0.98 > H - 72 || lines.some(l => x.measureText(l).width > W - 30)));
  const y0 = 26 + s * 0.5 + max(0, (H - 72 - lines.length * s * 0.98) / 2) - 8, put = (text, y) => { x.fillStyle = '#ffffff70'; x.fillText(text, W / 2 + 2, y + 4); x.fillStyle = '#28262d'; x.fillText(text, W / 2, y); };
  lines.forEach((l, i) => put(l, y0 + i * s * 0.98)); x.font = '46px "Lilita One", sans-serif'; if (!/lane \d/i.test(g.head)) put(`lane ${g.lane}`, H - 28);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; G.renderer?.initTexture(map);
  const m = new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 });
  const made = { m, dispose() { map.dispose(); m.dispose(); carved.delete(g); } }; carved.set(g, made); return made;
}

// ---------- where they stand ----------
let world = null, waiting = [], standing = [];
const fine = l => l && l.type === 'ground' && l.i > 3 && !l.water && !l.lethal && !l.gate && !l.penalty && !l.altar && !l.tills && !l.bench && !l.plan?.s;
function spot(l, x0) { // the clearest place on this lane near where it happened, with room to walk by on both sides
  const row = standing.filter(s => s.lane === l); if (row.length >= ROW) return null;
  for (const d of [0, 1, -1, 2, -2, 3, -3, 4, -4]) {
    const x = clamp(x0 + d * GAP, -41, 41); if (abs(x - x0) > 11) continue;
    if (l.arcade && abs(l.arcade.x - x) < 2.6) continue;
    if (!l.obstacles.some(o => abs(o.x - x) < o.r + HALF + 0.78)) return x;
  }
  return null;
}
function raise(g) {
  const lanes = []; for (let i = g.lane - REACH; i <= g.lane + REACH; i++) { const l = G.world.lane(i); if (fine(l)) lanes.push(l); }
  lanes.sort((a, b) => abs(a.i - g.lane) - abs(b.i - g.lane) || a.i - b.i);
  if (standing.filter(s => abs(s.lane.i - g.lane) < 8 && abs(s.x - g.x) < 12).length >= CROWD) return; // it's getting full. The older ones wait for a quieter day
  for (const l of lanes) {
    const x = spot(l, g.x); if (x === null) continue;
    const k = (g.lane + g.head.length) % 3, o = stone(k), top = o.getObjectByName('stone'), text = new THREE.Mesh(FACE, carve(g).m); text.position.set(0, [0.76, 0.72, 0.74][k], 0.124); text.scale.setScalar([0.94, 0.98, 1][k]); text.receiveShadow = true; top.add(text);
    const tilt = ((g.lane * 7 + g.head.length * 3) % 9 - 4) * 0.013; top.rotation.set(-0.17, 0, tilt); o.position.set(x, 0, -0.28); l.group.add(o);
    l.obstacles.push({ x, r: HALF, h: 1.4 }); l.tall.push({ obj: o, x, hw: HALF }); // no obj on the obstacle: nothing ploughs up a grave
    standing.push({ lane: l, x, top, tilt, a: 0, v: 0, b: 0, w: 0, hit: 0 }); return;
  }
}
const SAYS = ['PLEASE LET ME REST', 'THAT’S YOUR OWN GRAVE', 'SHOW SOME RESPECT', 'I WAS ASLEEP']; let said = 0;
export function updateGraves(dt) {
  const p = G.player;
  if (G.world !== world) { world = G.world; standing = []; waiting = [...guests, ...[...graves].reverse()]; }
  if (waiting.length) { let far = p.maxLane; while (G.world.lane(far + 1)) far++; waiting = waiting.filter(g => { if (g.lane + REACH > far) return true; if (g.lane >= p.maxLane - 11) raise(g); return false; }); }
  for (const s of standing) {
    if (s.lane.i < p.maxLane - 12) continue; // long gone
    const dx = s.x - p.pos.x, dz = s.lane.z - p.pos.z; s.hit -= dt;
    if (s.hit <= 0 && !p.dead && (p.spinT > 0 || p.dashT > 0 || p.has('tornado') || p.has('fury') || p.has('giant') || p.dive) && Math.hypot(dx, dz) < 2.1 * p.scale && p.pos.y < 2.6 * p.scale) {
      s.hit = 0.45; s.v += (Math.sign(dx) || 1) * -5.5; s.w += (Math.sign(-dz) || -1) * 3.2; sfx.stone(); const o = new THREE.Vector3(s.x, 0.2, s.lane.z); dust(o, 7, 0xb8b2a8, 1.8, 0.18); popup(o.setY(1.7), SAYS[said++ % SAYS.length]);
    }
    if (!s.a && !s.v && !s.b && !s.w) continue;
    const h = min(dt, 0.033); s.v += (-s.a * 150 - s.v * 4.2) * h; s.a += s.v * h; s.w += (-s.b * 150 - s.w * 4.6) * h; s.b += s.w * h; // a tooth that never quite comes out
    if (abs(s.a) + abs(s.b) < 0.002 && abs(s.v) + abs(s.w) < 0.02) s.a = s.v = s.b = s.w = 0;
    s.top.rotation.set(-0.17 + clamp(s.b, -0.35, 0.35), 0, s.tilt + clamp(s.a, -0.5, 0.5));
  }
}
// all of it is made behind the menu
(function ready() {
  if (!G.compile) return setTimeout(ready, 80);
  for (const g of graves) carve(g);
  const c = document.createElement('canvas'); c.width = c.height = 4; const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const all = group(stone(0), stone(1), stone(2), new THREE.Mesh(FACE, new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 }))); all.children[3].receiveShadow = true;
  G.compile(all).catch(() => {});
})();
