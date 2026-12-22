// Everything painted for the backrooms: damp carpet, stale wallpaper, ceiling tiles and the signs. No imports, so textures.js can use it.
const { PI, random, floor } = Math, r = (a, b) => a + random() * (b - a);
const grain = (x, w, h, n, k) => { for (let i = 0; i < n; i++) { const v = r(-1, 1); x.fillStyle = v > 0 ? `rgba(255,246,200,${k * v})` : `rgba(50,34,6,${-k * v})`; x.fillRect(r(0, w), r(0, h), r(1, 2.6), r(1, 2.6)); } };
const blot = (x, cx, cy, rad, c, a) => { const g = x.createRadialGradient(cx, cy, rad * 0.2, cx, cy, rad); g.addColorStop(0, `rgba(${c},${a})`); g.addColorStop(0.75, `rgba(${c},${a * 0.8})`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, rad, 0, 7); x.fill(); };

export const BACK_FLOORS = {
  // cord carpet with old damp in it
  dampcarpet: (x, s) => {
    x.fillStyle = '#b39c68'; x.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 8) { x.fillStyle = 'rgba(70,50,18,0.16)'; x.fillRect(0, y, s, 3); x.fillStyle = 'rgba(255,238,184,0.1)'; x.fillRect(0, y + 4, s, 2); }
    for (const [cx, cy, n] of [[150, 170, 60], [215, 205, 44], [120, 235, 34], [390, 380, 26]]) blot(x, cx, cy, n * 1.5, '74,54,24', 0.17); // one big damp patch and a small one, soft at the edges
    grain(x, s, s, 17000, 0.16);
  },
};
export const BACK_TILES = { dampcarpet: { tile: 5, vary: 0.3 } };

// ---------------- the wallpaper ----------------
// One sheet of eight wall panels, each 3 m by 2.6 m. The pattern is ours: keyholes, with nothing behind them. Usually.
export const CELL = { plain: 0, damp: 1, peel: 2, socket: 3, sign: 4, eyes: 5, notice: 6, picture: 7 };
const S = 512, INK = '#957a31';
function keyhole(x, cx, cy, k, c) { x.fillStyle = c; x.beginPath(); x.arc(cx, cy - 5 * k, 7 * k, 0, 7); x.fill(); x.beginPath(); x.moveTo(cx - 3.4 * k, cy - 2 * k); x.lineTo(cx + 3.4 * k, cy - 2 * k); x.lineTo(cx + 7 * k, cy + 15 * k); x.lineTo(cx - 7 * k, cy + 15 * k); x.fill(); }
function paper(x, eyes) {
  x.fillStyle = '#ccb055'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 8; i++) { x.fillStyle = '#c3a549'; x.fillRect(i * 64, 0, 32, S); x.fillStyle = 'rgba(140,112,38,0.5)'; x.fillRect(i * 64, 0, 2, S); x.fillRect(i * 64 + 30, 0, 2, S); }
  for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) {
    const cx = a * 64 + 48, cy = b * 64 + (a % 2 ? 44 : 12);
    x.strokeStyle = INK; x.lineWidth = 1.6; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(cx, cy + 22); x.quadraticCurveTo(cx + s * 15, cy + 14, cx + s * 12, cy - 4); x.quadraticCurveTo(cx + s * 9, cy - 15, cx, cy - 18); x.stroke(); }
    keyhole(x, cx, cy, 0.82, INK);
    if (eyes && (a * 3 + b * 5) % 7 === 2) { x.fillStyle = '#f6efd8'; x.beginPath(); x.ellipse(cx, cy - 4, 5.4, 4.4, 0, 0, 7); x.fill(); x.fillStyle = '#20180a'; x.beginPath(); x.arc(cx + 1.2, cy - 3.8, 2.3, 0, 7); x.fill(); }
  }
  const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, 'rgba(70,48,10,0.32)'); g.addColorStop(0.16, 'rgba(70,48,10,0)'); g.addColorStop(0.72, 'rgba(70,48,10,0)'); g.addColorStop(1, 'rgba(62,44,14,0.42)'); x.fillStyle = g; x.fillRect(0, 0, S, S);
  grain(x, S, S, 9000, 0.09); x.fillStyle = 'rgba(80,58,18,0.35)'; x.fillRect(0, 0, 1.5, S); // the join between two rolls
}
const words = (x, t, cx, cy, w, big, c) => { const l = t.split('\n'); let s = big + 2; x.fillStyle = c; x.textAlign = 'center'; x.textBaseline = 'middle'; do x.font = `${s -= 2}px "Lilita One", sans-serif`; while (s > 10 && Math.max(...l.map(q => x.measureText(q).width)) > w); l.forEach((q, i) => x.fillText(q, cx, cy + (i - (l.length - 1) / 2) * s * 1.02)); };
const plate = (x, cx, cy, w, h, c, edge) => { x.fillStyle = 'rgba(40,28,6,0.35)'; x.fillRect(cx - w / 2 + 5, cy - h / 2 + 7, w, h); x.fillStyle = edge; x.fillRect(cx - w / 2, cy - h / 2, w, h); x.fillStyle = c; x.fillRect(cx - w / 2 + 7, cy - h / 2 + 7, w - 14, h - 14); };
const EXTRA = {
  damp: x => { blot(x, 180, 20, 150, '92,70,26', 0.5); blot(x, 320, 0, 110, '92,70,26', 0.45); for (let i = 0; i < 9; i++) { const a = 90 + i * 36, l = r(90, 330); const g = x.createLinearGradient(0, 40, 0, 40 + l); g.addColorStop(0, 'rgba(84,62,22,0.4)'); g.addColorStop(1, 'rgba(84,62,22,0)'); x.fillStyle = g; x.fillRect(a, 40, r(5, 13), l); } },
  peel: x => { x.fillStyle = '#ddd0a6'; x.beginPath(); x.moveTo(250, 0); x.lineTo(352, 0); x.lineTo(346, 210); x.quadraticCurveTo(312, 262, 262, 236); x.fill(); x.fillStyle = 'rgba(40,28,6,0.35)'; x.beginPath(); x.moveTo(262, 238); x.quadraticCurveTo(312, 268, 348, 212); x.lineTo(356, 330); x.quadraticCurveTo(312, 372, 268, 336); x.fill(); x.fillStyle = '#e8dcb4'; x.beginPath(); x.moveTo(258, 226); x.quadraticCurveTo(312, 262, 346, 204); x.lineTo(344, 316); x.quadraticCurveTo(306, 352, 260, 318); x.fill(); },
  socket: x => { plate(x, 256, 150, 62, 44, '#efe8d2', '#cfc6ac'); x.fillStyle = '#2a2212'; for (const s of [-1, 1]) x.fillRect(256 + s * 12 - 2, 143, 4, 9); x.fillRect(254, 156, 4, 7); },
  sign: x => { plate(x, 256, 190, 240, 150, '#efe4c0', '#6d5a26'); words(x, 'YOU ARE\nHERE AGAIN', 256, 192, 200, 48, '#57441a'); },
  eyes: () => {},
  notice: x => { plate(x, 250, 186, 178, 218, '#f0ead2', '#d8cda6'); words(x, 'LOST', 250, 122, 140, 44, '#a03a26'); words(x, 'one slice\nof birthday\ncake', 250, 208, 146, 32, '#4a3c1a'); },
  picture: x => { plate(x, 256, 180, 210, 160, '#c3a549', '#5e4420'); for (let a = 0; a < 6; a++) { x.fillStyle = a % 2 ? '#ccb055' : '#c3a549'; x.fillRect(158 + a * 33, 107, 33, 146); keyhole(x, 174 + a * 33, 180 + (a % 2) * 22 - 11, 0.8, INK); } }, // a picture of the wallpaper
};
// Each sheet starts out plain and is painted a piece at a time behind the menu (see stockLater in backkit.js)
export const blank = (w, h, colour) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = colour; x.fillRect(0, 0, w, h); return c; };
export function paintWall(c, i) {
  const x = c.getContext('2d'), name = Object.keys(CELL)[i];
  { x.save(); x.translate(i % 4 * S, floor(i / 4) * S); x.beginPath(); x.rect(0, 0, S, S); x.clip(); paper(x, name === 'eyes'); EXTRA[name]?.(x); x.restore(); }
}

// ---------------- the ceiling ----------------
export function paintCeiling(c) {
  const s = 512, x = c.getContext('2d'); x.fillStyle = '#d8cda4'; x.fillRect(0, 0, s, s);
  for (let i = 0; i < 1500; i++) { x.fillStyle = `rgba(70,56,24,${r(0.12, 0.4)})`; x.beginPath(); x.arc(r(0, s), r(0, s), r(0.8, 2.4), 0, 7); x.fill(); }
  blot(x, 130, 390, 96, '122,88,34', 0.36); x.strokeStyle = 'rgba(100,70,24,0.4)'; x.lineWidth = 4; x.beginPath(); x.ellipse(130, 390, 78, 66, 0.4, 0, 7); x.stroke();
  for (let k = 0; k < 2; k++) for (const [a, b, w, h] of [[k * 256, 0, 12, s], [0, k * 256, s, 12]]) { x.fillStyle = '#efe7c8'; x.fillRect(a, b, w, h); x.fillStyle = 'rgba(70,52,16,0.5)'; w < h ? x.fillRect(a + 12, 0, 3, s) : x.fillRect(0, b + 12, s, 3); }
}

// ---------------- signs over doorways ----------------
// 1: a doorway that puts you back where you were, and says so. 2: the row of doors with the game behind it. 3: the real way out
export const SIGNS = [
  ['THIS WAY'], ['KEEP GOING'], ['PROBABLY THIS WAY'], ['A DIFFERENT ROOM'], ['MIND THE CARPET'], ['ROOM 94'],
  ['BACK TO THE START', 1], ['SAME ROOM AGAIN', 1], ['WHERE YOU JUST WERE', 1],
  ['EXIT', 2], ['MAYBE THE EXIT', 2], ['NOT QUITE THE EXIT', 2], ['NOT THE EXIT', 2], ['THE OTHER EXIT', 2], ['FIRE EXIT', 3], ['WAY OUT', 3],
];
export function paintSigns(c) {
  const W = 512, H = 128, x = c.getContext('2d');
  SIGNS.forEach(([t, kind], i) => {
    const [bg, fg] = kind === 1 ? ['#a63f28', '#fbeed0'] : kind === 2 ? ['#e9dfc0', '#2f6a46'] : kind === 3 ? ['#2f7a50', '#fbf6e2'] : ['#efe4c0', '#57441a'];
    x.save(); x.translate(i % 4 * W, floor(i / 4) * H); x.fillStyle = bg; x.fillRect(0, 0, W, H); x.strokeStyle = fg; x.lineWidth = 6; x.strokeRect(11, 11, W - 22, H - 22);
    if (kind === 1) { x.lineWidth = 11; x.lineJoin = x.lineCap = 'round'; x.beginPath(); x.moveTo(82, 40); x.lineTo(82, 66); x.arc(62, 66, 20, 0, PI); x.lineTo(42, 48); x.moveTo(27, 62); x.lineTo(42, 44); x.lineTo(57, 62); x.stroke(); words(x, t, 296, 68, 366, 66, fg); } else words(x, t, 256, 68, 440, 72, fg);
    x.restore();
  });
}
