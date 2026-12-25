import { G, LANE, laneOf } from './game.js';
import { rollerGap } from './roller.js';
import { chaser } from './chaser.js';
import { COLORS as WED, DOTS as WED_DOTS } from './wedding.js';
import { NIGHT_LANES, NIGHT_DOTS, NIGHT_GROUND } from './nightdata.js';
import { PIANO_LANES, PIANO_DOTS, PIANO_GROUND } from './pianodata.js';
import { COLORS as PIN, DOTS as PIN_DOTS } from './pinball.js';
import { COLORS as BACK, mapWalls } from './backrooms.js';
import { COLORS as AIR, DOTS as AIR_DOTS } from './airport.js';
import { COLORS as FLAT, DOTS as FLAT_DOTS } from './flatpakk.js';

// The map on the left: lanes ahead, traffic, you, and Death coming up from below.
const W = 132, H = 224, PX = 4.7, YOU = 128; // PX: pixels per metre, YOU: how far down the frog sits
const COLOR = { road: '#4a4d55', river: '#2f86ad', track: '#b5503f', rail: '#6d655c', lava: '#ff6a1a', asteroid: '#45455c', sauce: '#b5301c', cutter: '#c9923e', skate: '#6f7280', sweep: '#6f7280', corridor: '#cfc6b0', race: '#c39a74', trolley: '#7d8f9c', belt: '#3b3f46', scan: '#8a2f28', ...WED, ...PIN, ...BACK, ...AIR, ...FLAT, ...NIGHT_LANES, ...PIANO_LANES };
const GROUND = { grass: '#6c9a48', concrete: '#a8a59c', rock: '#5a4c46', moon: '#9a9aa8', cheese: '#eeb245', skate: '#d2c3a4', carpet: '#efe0cc', playfield: '#234a63', officecarpet: '#57707a', lino: '#cfdcc6', dampcarpet: '#b39c68', terrazzo: '#dfe0db', pine: '#d8b587', ...NIGHT_GROUND, ...PIANO_GROUND };
const DOT = { log: '#7a5238', rock: '#2f211d', train: '#ffffff', asteroid: '#b9aecb', pepperoni: '#7e1c15', cyclist: '#ffffff', skater: '#ffb03a', sweeper: '#e2a22c', chair: '#33506a', copier: '#3a3d44', mail: '#8a5c38', cooler: '#3a78b0', meeting: '#8a3b34', ...WED_DOTS, ...PIN_DOTS, ...AIR_DOTS, ...FLAT_DOTS, ...NIGHT_DOTS, ...PIANO_DOTS };
const cv = document.getElementById('mapCanvas'), x = cv.getContext('2d'), label = document.getElementById('mapGap'), box = document.getElementById('map'), clock = document.getElementById('mapTime');
const D = Math.min(2, devicePixelRatio || 1) * 1.28; // the phone is zoomed by this much in style.css
cv.width = W * D; cv.height = H * D;
let creep = 0;

export function drawMap(dt) {
  const p = G.player, gap = rollerGap(), sx = v => W / 2 + (v - p.pos.x) * PX, sy = z => YOU + (z - p.pos.z) * PX;
  x.setTransform(D, 0, 0, D, 0, 0);
  x.fillStyle = G.under ? '#9c8a4c' : '#6c9a48'; x.fillRect(0, 0, W, H);
  const from = laneOf(p.pos.z) - Math.ceil((H - YOU) / PX / LANE) - 1, to = laneOf(p.pos.z) + Math.ceil(YOU / PX / LANE) + 1;
  for (let i = from; i <= to; i++) {
    const l = G.world.lane(i); if (!l || l.away) continue;
    x.fillStyle = l.pass ? GROUND[l.pass] : COLOR[l.type] ?? GROUND[l.theme.tex]; x.fillRect(0, sy(l.z) - LANE * PX / 2, W, LANE * PX + 0.5);
    if (l.plan?.s) for (let u = 0; u < 3; u++) for (let k = 0; k < 12; k++) { const px = k * W / 12, g = l.plan.y(p.pos.x + (px + W / 24 - W / 2) / PX, 0.33 + u * 0.67); if (g > 0.15) { x.fillStyle = `rgba(255,244,214,${Math.min(0.6, g * 0.36)})`; x.fillRect(px, sy(l.z) + (0.5 - (u + 1) / 3) * LANE * PX, W / 12 + 0.5, LANE * PX / 3 + 0.5); } } // high ground is paler
    if (l.maze) mapWalls(x, l, sx, sy, PX);
    for (const m of l.movers) { x.fillStyle = DOT[m.kind] ?? (m.mass >= 3 ? '#ff9a4a' : '#f4ecd2'); x.fillRect(sx(m.x) - m.w * PX / 2, sy(l.z) - 2.5, m.w * PX, 5); }
    x.fillStyle = '#ffc62e'; for (const c of l.coins) { x.beginPath(); x.arc(sx(c.position.x), sy(l.z), 1.8, 0, 7); x.fill(); }
  }
  for (let i = from; i <= to; i++) { const l = G.world.lane(i); if (l?.arcade && !l.away) { x.fillStyle = '#ff4fa0'; x.strokeStyle = '#fff6dc'; x.lineWidth = 1.5; x.beginPath(); x.roundRect(sx(l.arcade.x) - 5, sy(l.z) - 7, 10, 14, 2.5); x.fill(); x.stroke(); } }
  // Death: dark mist rolling up the map, with eyes in it
  const y = sy(p.pos.z + gap);
  creep += dt;
  if (chaser() === 'taxes') bills(y); else mist(y);
  // you
  x.fillStyle = '#17201a'; x.beginPath(); x.arc(W / 2, YOU, 7.5, 0, 7); x.fill();
  x.fillStyle = '#9be035'; x.beginPath(); x.arc(W / 2, YOU, 5.5, 0, 7); x.fill();
  const m = Math.max(0, Math.round(gap - 1.7));
  label.textContent = `${m} m behind you`;
  box.classList.toggle('near', gap < 8);
  const d = new Date(), now = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; if (clock.textContent !== now) clock.textContent = now;
}
function bills(y) { // a jagged heap of paper with red stamps on it
  x.fillStyle = '#cfc9b6'; x.fillRect(0, y + 8, W, H);
  for (let k = 0; k < 34; k++) { const r = k * 0.618 % 1, px = (k * 41) % (W + 16) - 8, py = y + 4 + r * 46 + Math.sin(creep * 4 + k) * 1.6; x.save(); x.translate(px, py); x.rotate(k * 1.7 + Math.sin(creep * 2 + k) * 0.25); x.fillStyle = k % 6 === 0 ? '#d5ab6c' : '#f7f3e6'; x.strokeStyle = '#8d8877'; x.lineWidth = 0.8; x.fillRect(-7, -9, 14, 18); x.strokeRect(-7, -9, 14, 18); x.fillStyle = k % 3 ? '#a5a294' : '#d2202a'; x.fillRect(-4, -5, 8, k % 3 ? 1.5 : 4); if (k % 3) x.fillRect(-4, 0, 8, 1.5); x.restore(); }
}
function mist(y) {
  for (const [c, lift] of [['#2a1238', 0], ['#0c0612', 5]]) {
    x.fillStyle = c; x.beginPath(); x.moveTo(0, H);
    for (let k = 0; k <= W; k += 6) x.lineTo(k, y + lift + Math.sin(k * 0.11 + creep * 2 + lift) * 3 + Math.sin(k * 0.23 - creep * 3) * 2);
    x.lineTo(W, H); x.fill();
  }
  x.fillStyle = '#ff2a1a';
  for (const [ex, ey] of [[W / 2, 17], [24, 24], [W - 26, 22]]) for (const s of [-1, 1]) { x.beginPath(); x.ellipse(ex + s * 6, y + ey, 4.2, Math.sin(creep * 1.3 + ex) > 0.97 ? 0.3 : 1.9, s * -0.45, 0, 7); x.fill(); }
}
