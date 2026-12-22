// Floors for the wedding and the pinball machine, one tile each. textures.js lays them out in world space.
const { PI, cos, sin, random } = Math, r = (a, b) => a + random() * (b - a);
const grain = (x, s, n, k) => { for (let i = 0; i < n; i++) { const v = r(-1, 1); x.fillStyle = v > 0 ? `rgba(255,255,255,${k * v})` : `rgba(0,0,0,${-k * v})`; x.fillRect(r(0, s), r(0, s), r(1, 2.4), r(1, 2.4)); } };
const spot = (x, cx, cy, rad, c) => { x.fillStyle = c; x.beginPath(); x.arc(cx, cy, rad, 0, 7); x.fill(); };
const star = (x, cx, cy, R, q, c, n = 5, a0 = -PI / 2) => { x.fillStyle = c; x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = a0 + i * PI / n, d = i % 2 ? q : R; x.lineTo(cx + cos(a) * d, cy + sin(a) * d); } x.fill(); };
export const PARTY_FLOORS = {
  // ivory carpet with a woven sprig in it, and petals nobody has swept up
  carpet: (x, s) => {
    x.fillStyle = '#dcc5ab'; x.fillRect(0, 0, s, s);
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { const cx = (a + (b % 2 ? 0.75 : 0.25)) * s / 4, cy = (b + 0.5) * s / 4; for (let k = 0; k < 6; k++) { const t = k * PI / 3; x.fillStyle = '#cfb497'; x.beginPath(); x.ellipse(cx + cos(t) * 13, cy + sin(t) * 13, 11, 5, t, 0, 7); x.fill(); } spot(x, cx, cy, 5, '#c6a988'); }
    grain(x, s, 15000, 0.07);
    for (let i = 0; i < 15; i++) { x.save(); x.translate(r(16, s - 16), r(16, s - 16)); x.rotate(r(0, 6)); x.fillStyle = ['#e2949c', '#d97a86', '#f3bcc0'][i % 3]; x.beginPath(); x.ellipse(0, 0, 10, 6.5, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,0.35)'; x.beginPath(); x.ellipse(-2, -2, 5, 2, 0, 0, 7); x.fill(); x.restore(); }
  },
  velvet: (x, s) => { x.fillStyle = '#f0e8e4'; x.fillRect(0, 0, s, s); for (let k = 0; k < 8; k++) { x.fillStyle = k % 2 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.16)'; x.fillRect(0, k * s / 8, s, s / 8); } grain(x, s, 16000, 0.09); },
  dancefloor: (x, s) => { for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { x.fillStyle = (a + b) % 2 ? '#2f2a33' : '#f0e8da'; x.fillRect(a * s / 4, b * s / 4, s / 4, s / 4); x.strokeStyle = 'rgba(120,96,70,0.5)'; x.lineWidth = 3; x.strokeRect(a * s / 4, b * s / 4, s / 4, s / 4); } grain(x, s, 9000, 0.06); },
  parquet: (x, s) => { const n = 4, q = s / n; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) for (let k = 0; k < 4; k++) { x.fillStyle = ['#b98850', '#c4935a', '#ad7c46', '#be8d52'][(a * 3 + b * 5 + k * 7) % 4]; (a + b) % 2 ? x.fillRect(a * q, b * q + k * q / 4, q, q / 4) : x.fillRect(a * q + k * q / 4, b * q, q / 4, q); x.strokeStyle = 'rgba(80,48,22,0.35)'; x.lineWidth = 2; (a + b) % 2 ? x.strokeRect(a * q, b * q + k * q / 4, q, q / 4) : x.strokeRect(a * q + k * q / 4, b * q, q / 4, q); } grain(x, s, 9000, 0.07); },
  // painted plywood: a deep blue board with the artwork a machine like this would have had in about 1974
  playfield: (x, s) => {
    x.fillStyle = '#234a63'; x.fillRect(0, 0, s, s);
    x.save(); x.translate(s / 2, s / 2); for (let k = 0; k < 16; k += 2) { x.fillStyle = '#2b5872'; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, s * 0.8, k * PI / 8, (k + 1) * PI / 8); x.fill(); } x.restore();
    for (const [rad, c] of [[92, '#efe2c4'], [80, '#d2573c'], [54, '#efe2c4'], [44, '#e3a838']]) spot(x, s / 2, s / 2, rad, c); star(x, s / 2, s / 2, 36, 15, '#234a63');
    for (const [cx, cy] of [[0, 0], [s, 0], [0, s], [s, s]]) { spot(x, cx, cy, 44, '#efe2c4'); spot(x, cx, cy, 35, '#234a63'); star(x, cx, cy, 26, 11, '#e3a838'); }
    for (const [cx, cy] of [[s / 2, 0], [s / 2, s], [0, s / 2], [s, s / 2]]) star(x, cx, cy, 20, 8, '#efe2c4', 4, 0);
    grain(x, s, 14000, 0.06);
  },
  // the lane the bumpers live on
  bumperboard: (x, s) => { x.fillStyle = '#c9583e'; x.fillRect(0, 0, s, s); x.fillStyle = '#d66a4c'; for (let k = -2; k < 6; k++) { x.beginPath(); x.moveTo(k * s / 4, 0); x.lineTo(k * s / 4 + s / 8, 0); x.lineTo(k * s / 4 + s / 8 + s / 2, s); x.lineTo(k * s / 4 + s / 2, s); x.fill(); } grain(x, s, 14000, 0.06); },
  flipboard: (x, s) => { x.fillStyle = '#dba53f'; x.fillRect(0, 0, s, s); for (let k = 0; k < 4; k++) { const cx = (k + 0.5) * s / 4; for (const cy of [s * 0.25, s * 0.75]) { x.strokeStyle = '#efe0b8'; x.lineWidth = 12; x.lineJoin = 'miter'; x.beginPath(); x.moveTo(cx - 26, cy - 18); x.lineTo(cx, cy + 16); x.lineTo(cx + 26, cy - 18); x.stroke(); } } grain(x, s, 14000, 0.06); },
  gully: (x, s) => { x.fillStyle = '#8d959b'; x.fillRect(0, 0, s, s); for (let i = 0; i < 420; i++) { x.fillStyle = `rgba(${random() < 0.5 ? '255,255,255' : '30,36,42'},${r(0.03, 0.12)})`; x.fillRect(r(-60, s), r(0, s), r(30, 160), r(1, 2.5)); } },
  pit: (x, s) => { x.fillStyle = '#15171d'; x.fillRect(0, 0, s, s); for (let k = 0; k < 5; k++) { x.strokeStyle = `rgba(210,96,64,${0.2 - k * 0.03})`; x.lineWidth = 10; x.beginPath(); x.arc(s / 2, s / 2, 40 + k * 44, 0, 7); x.stroke(); } grain(x, s, 6000, 0.05); },
};
export const PARTY_TILES = { carpet: { tile: 7, vary: 0.12 }, velvet: { tile: 5, vary: 0.14 }, dancefloor: { tile: 4, vary: 0.06 }, parquet: { tile: 5, vary: 0.16 }, playfield: { tile: 9, vary: 0.12 }, bumperboard: { tile: 5, vary: 0.1 }, flipboard: { tile: 5, vary: 0.1 }, gully: { tile: 7, vary: 0.2 }, pit: { tile: 5, vary: 0.1 } };
