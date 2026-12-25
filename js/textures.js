import { aside } from './seed.js';
import * as THREE from 'three';
import { PARTY_FLOORS, PARTY_TILES } from './partytextures.js';
import { BACK_FLOORS, BACK_TILES } from './backtextures.js';
import { SHOP_FLOORS, SHOP_TILES } from './shoptextures.js';
import { NIGHT_FLOORS, NIGHT_TILES } from './nightfloors.js';
import { PIANO_FLOORS, PIANO_TILES } from './pianodata.js';

// Ground surfaces. Fine detail comes from small tiled canvases laid out in world space; big soft
// patches of light and dark are added in the shader so the tiling never shows.

const r = (a, b) => a + Math.random() * (b - a);
const pick3 = a => a[Math.floor(Math.random() * a.length)];
const cache = new Map();
const make = (key, size, draw) => cache.get(key) ?? aside(() => drawn(key, size, draw));
function drawn(key, size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  cache.set(key, t);
  return t;
}
function speckle(x, s, base, n, size, alpha) {
  x.fillStyle = base; x.fillRect(0, 0, s, s);
  for (let i = 0; i < n; i++) {
    const v = r(-1, 1);
    x.fillStyle = v > 0 ? `rgba(255,255,255,${alpha * v})` : `rgba(0,0,0,${-alpha * v})`;
    const w = r(size[0], size[1]);
    x.fillRect(r(0, s), r(0, s), w, w);
  }
}
// draw something so it wraps round the edges of the tile
function wrapped(s, px, py, rad, fn) {
  for (const ox of [-s, 0, s]) for (const oy of [-s, 0, s]) {
    const cx = px + ox, cy = py + oy;
    if (cx > -rad && cx < s + rad && cy > -rad && cy < s + rad) fn(cx, cy);
  }
}

const DRAW = {
  asphalt: (x, s) => {
    speckle(x, s, '#54565c', 16000, [1, 2.5], 0.13);
    for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(210,210,205,${r(0.05, 0.22)})`; x.fillRect(r(0, s), r(0, s), 2, 2); }
    x.strokeStyle = 'rgba(25,25,28,0.4)'; x.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) { x.beginPath(); let px = r(80, s - 80), py = r(80, s - 80); x.moveTo(px, py); for (let k = 0; k < 7; k++) { px += r(-14, 14); py += r(-10, 10); x.lineTo(px, py); } x.stroke(); }
  },
  grass: (x, s) => {
    x.fillStyle = '#648c45'; x.fillRect(0, 0, s, s);
    // short overlapping blades rather than noise
    const greens = ['#567c3a', '#6c964b', '#608942', '#769f55', '#527536'];
    x.lineCap = 'round';
    for (let i = 0; i < 9000; i++) {
      const px = r(0, s), py = r(0, s), dx = r(-3, 3), dy = -r(5, 11);
      x.strokeStyle = greens[i % 5]; x.globalAlpha = 0.45; x.lineWidth = r(1, 2.2);
      wrapped(s, px, py, 12, (cx, cy) => { x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + dx, cy + dy); x.stroke(); });
    }
    x.globalAlpha = 1;
  },
  concrete: (x, s) => {
    speckle(x, s, '#a19e96', 14000, [1, 2.5], 0.1);
    x.lineWidth = 3;
    for (let k = 0; k < 2; k++) {
      const p = k * s / 2 + 2;
      x.strokeStyle = 'rgba(70,68,64,0.5)';
      x.beginPath(); x.moveTo(0, p); x.lineTo(s, p); x.moveTo(p, 0); x.lineTo(p, s); x.stroke();
      x.strokeStyle = 'rgba(255,255,255,0.18)';
      x.beginPath(); x.moveTo(0, p + 3); x.lineTo(s, p + 3); x.moveTo(p + 3, 0); x.lineTo(p + 3, s); x.stroke();
    }
  },
  skate: (x, s) => { // smooth poured concrete: broom marks, a few scuffs, joints far apart
    speckle(x, s, '#bdb7aa', 11000, [1, 2.5], 0.07);
    for (let i = 0; i < 90; i++) { x.strokeStyle = `rgba(40,38,40,${r(0.05, 0.16)})`; x.lineWidth = r(1, 2.5); x.beginPath(); const a = r(0, s), b = r(0, s), t = r(0, 6), l = r(12, 60); x.moveTo(a, b); x.quadraticCurveTo(a + Math.cos(t) * l, b + Math.sin(t) * l, a + Math.cos(t + 0.5) * l * 1.7, b + Math.sin(t + 0.5) * l * 1.7); x.stroke(); }
    x.strokeStyle = 'rgba(80,76,72,0.45)'; x.lineWidth = 2.5; x.strokeRect(1, 1, s - 2, s - 2);
  },
  gravel: (x, s) => {
    x.fillStyle = '#5b554e'; x.fillRect(0, 0, s, s);
    for (let i = 0; i < 5200; i++) {
      const v = r(75, 150), rad = r(2, 5), a = r(0, 3);
      wrapped(s, r(0, s), r(0, s), 6, (cx, cy) => {
        x.fillStyle = 'rgba(25,22,20,0.5)'; x.beginPath(); x.ellipse(cx + 1, cy + 1.5, rad, rad * 0.7, a, 0, 7); x.fill();
        x.fillStyle = `rgb(${v},${v * 0.95},${v * 0.88})`; x.beginPath(); x.ellipse(cx, cy, rad, rad * 0.7, a, 0, 7); x.fill();
      });
    }
  },
  track: (x, s) => speckle(x, s, '#c0503e', 16000, [1, 2.5], 0.12),
  rock: (x, s) => {
    speckle(x, s, '#4b4340', 9000, [1, 4], 0.16);
    x.lineWidth = 2;
    for (let i = 0; i < 26; i++) { x.strokeStyle = `rgba(20,14,12,${r(0.2, 0.5)})`; x.beginPath(); let px = r(40, s - 40), py = r(40, s - 40); x.moveTo(px, py); for (let k = 0; k < 4; k++) { px += r(-18, 18); py += r(-18, 18); x.lineTo(px, py); } x.stroke(); }
  },
  cheese: (x, s) => {
    x.fillStyle = '#eeb245'; x.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i++) { const rad = r(12, 46), c = pick3(['255,226,130', '224,142,44', '250,205,96']); wrapped(s, r(0, s), r(0, s), rad, (cx, cy) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, rad); g.addColorStop(0, `rgba(${c},0.6)`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, rad, 0, 7); x.fill(); }); }
    for (let i = 0; i < 26; i++) { const rad = r(5, 15); wrapped(s, r(0, s), r(0, s), rad, (cx, cy) => { x.fillStyle = 'rgba(150,74,20,0.4)'; x.beginPath(); x.ellipse(cx, cy, rad, rad * 0.7, i, 0, 7); x.fill(); x.fillStyle = 'rgba(110,46,14,0.35)'; x.beginPath(); x.ellipse(cx, cy, rad * 0.6, rad * 0.4, i, 0, 7); x.fill(); }); }
  },
  moon: (x, s) => {
    speckle(x, s, '#8b8b98', 12000, [1, 3], 0.1);
    for (let i = 0; i < 22; i++) {
      const rad = r(5, 26);
      wrapped(s, r(0, s), r(0, s), rad + 4, (cx, cy) => {
        x.fillStyle = 'rgba(40,40,55,0.28)'; x.beginPath(); x.arc(cx, cy, rad, 0, 7); x.fill();
        x.strokeStyle = 'rgba(235,235,255,0.35)'; x.lineWidth = 2.5; x.beginPath(); x.arc(cx, cy, rad, 0.4, 3); x.stroke();
      });
    }
  },
};

// ---- indoors ----
DRAW.officecarpet = (x, s) => { // carpet tiles, each laid with the pile the other way
  const q = s / 4;
  for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
    const k = r(-5, 5) + ((a + b) % 2 ? 7 : -7); x.fillStyle = `rgb(${84 + k},${112 + k},${120 + k})`; x.fillRect(a * q, b * q, q, q);
    for (let i = 0; i < 420; i++) { x.fillStyle = pick3(['rgba(20,34,40,0.2)', 'rgba(190,214,214,0.14)', 'rgba(214,170,96,0.2)']); const w = r(4, 13); (a + b) % 2 ? x.fillRect(a * q + r(0, q - w), b * q + r(0, q), w, 1.6) : x.fillRect(a * q + r(0, q), b * q + r(0, q - w), 1.6, w); }
  }
  x.strokeStyle = 'rgba(22,34,40,0.5)'; x.lineWidth = 2; for (let a = 0; a < 4; a++) { x.beginPath(); x.moveTo(a * q + 1, 0); x.lineTo(a * q + 1, s); x.moveTo(0, a * q + 1); x.lineTo(s, a * q + 1); x.stroke(); }
};
DRAW.corridor = (x, s) => { // speckled vinyl with castor marks
  speckle(x, s, '#b9b09b', 9000, [1, 3], 0.13);
  for (let i = 0; i < 500; i++) { x.fillStyle = pick3(['rgba(120,96,70,0.35)', 'rgba(70,96,104,0.35)', 'rgba(236,230,214,0.5)']); x.fillRect(r(0, s), r(0, s), 3, 2.2); }
  for (let i = 0; i < 16; i++) { x.strokeStyle = `rgba(48,42,38,${r(0.08, 0.2)})`; x.lineWidth = r(1.5, 3); const y = r(0, s), a = r(0, s), l = r(60, 200); x.beginPath(); x.moveTo(a, y); x.quadraticCurveTo(a + l / 2, y + r(-22, 22), a + l, y + r(-14, 14)); x.stroke(); }
};
DRAW.lino = (x, s) => { // big checks, mopped a lot
  const q = s / 4; for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { x.fillStyle = (a + b) % 2 ? '#d9cfb8' : '#8db39e'; x.fillRect(a * q, b * q, q, q); }
  for (let i = 0; i < 5000; i++) { x.fillStyle = r(0, 1) > 0.5 ? 'rgba(255,255,255,0.1)' : 'rgba(60,70,60,0.08)'; x.fillRect(r(0, s), r(0, s), 2, 2); }
  x.strokeStyle = 'rgba(96,104,92,0.4)'; x.lineWidth = 1.5; for (let a = 0; a < 4; a++) { x.beginPath(); x.moveTo(a * q, 0); x.lineTo(a * q, s); x.moveTo(0, a * q); x.lineTo(s, a * q); x.stroke(); }
};
DRAW.shopfloor = (x, s) => { // where the trolleys go
  speckle(x, s, '#6b7e8c', 9000, [1, 2.5], 0.09);
  for (let i = 0; i < 26; i++) { x.strokeStyle = `rgba(34,40,48,${r(0.07, 0.2)})`; x.lineWidth = r(1.5, 3); const y = r(0, s), a = r(0, s); x.beginPath(); x.moveTo(a, y); x.lineTo(a + r(50, 190), y + r(-7, 7)); x.stroke(); }
};
DRAW.belt = (x, s) => speckle(x, s, '#3b3f46', 9000, [1, 2.5], 0.1);
DRAW.scan = (x, s) => { x.fillStyle = '#2b3338'; x.fillRect(0, 0, s, s); x.strokeStyle = 'rgba(214,84,66,0.34)'; x.lineWidth = 3; for (let k = -4; k < 8; k++) { x.beginPath(); x.moveTo(k * s / 4, 0); x.lineTo(k * s / 4 + s, s); x.moveTo(k * s / 4 + s, 0); x.lineTo(k * s / 4, s); x.stroke(); } };

const TIME = { value: 0 };
export const tickSurfaces = t => { TIME.value = t; };
const NOISE = `
  varying vec2 vWp; uniform float uTime;
  float gh(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
  float gn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(gh(i), gh(i+vec2(1,0)), f.x), mix(gh(i+vec2(0,1)), gh(i+vec2(1,1)), f.x), f.y); }`;

function worldSpace(m, key, tile, colour, emissive = '') {
  m.onBeforeCompile = s => {
    s.uniforms.uTime = TIME;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWp;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>\nvWp = (modelMatrix * vec4(position, 1.)).xz;${tile ? `\nvMapUv = vWp / ${tile.toFixed(2)};` : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + NOISE)
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + colour)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + emissive);
  };
  m.customProgramCacheKey = () => key;
  return m;
}

// how strongly each surface varies over distance, and how many metres one tile covers
Object.assign(DRAW, PARTY_FLOORS, BACK_FLOORS, SHOP_FLOORS, NIGHT_FLOORS, PIANO_FLOORS);
const SURFACE = {
  ...PARTY_TILES, ...BACK_TILES, ...SHOP_TILES, ...NIGHT_TILES, ...PIANO_TILES,
  asphalt: { tile: 7, vary: 0.2 }, grass: { tile: 6, vary: 0.34 }, concrete: { tile: 4, vary: 0.14 }, skate: { tile: 6, vary: 0.1 }, skatelane: { tile: 6, vary: 0.1 }, gravel: { tile: 4, vary: 0.2 },
  track: { tile: 5, vary: 0.12 }, rock: { tile: 6, vary: 0.4 }, moon: { tile: 9, vary: 0.25 }, cheese: { tile: 6, vary: 0.2 },
  officecarpet: { tile: 4, vary: 0.08 }, corridor: { tile: 5, vary: 0.05 }, lino: { tile: 4, vary: 0.04 }, shopfloor: { tile: 5, vary: 0.05 }, belt: { tile: 3, vary: 0.04 }, scan: { tile: 2, vary: 0.03 },
};
const mats = new Map();
export const groundMat = (kind, tintColor) => aside(() => groundOf(kind, tintColor));
function groundOf(kind, tintColor = 0xffffff) {
  const key = kind + tintColor;
  if (mats.has(key)) return mats.get(key);
  let m;
  if (kind === 'water') {
    m = worldSpace(new THREE.MeshStandardMaterial({ color: 0x2c7a9c, roughness: 0.42 }), 'water', 0, `
      float wa = gn(vWp * vec2(0.55, 0.9) + vec2(uTime * 0.7, uTime * 0.15)) + 0.5 * gn(vWp * vec2(1.3, 2.1) - vec2(uTime * 0.5, uTime * 0.3));
      float line = 1. - smoothstep(0.015, 0.07 + fwidth(wa) * 1.5, abs(wa - 0.8));
      diffuseColor.rgb *= 0.72 + 0.5 * wa;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.95, 1.), line * 0.26);`);
  } else if (kind === 'sauce') {
    m = worldSpace(new THREE.MeshStandardMaterial({ color: 0xb5301c, roughness: 0.35 }), 'sauce', 0, `
      float sa = gn(vWp * 0.8 + vec2(uTime * 0.25, 0.)) + 0.5 * gn(vWp * 2.3 - vec2(uTime * 0.2, uTime * 0.1));
      diffuseColor.rgb *= 0.65 + 0.55 * sa;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.42, 0.1), smoothstep(1.05, 1.25, sa) * 0.6);
      vec2 herb = floor(vWp * 5.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.08, 0.2, 0.04), step(0.965, gh(herb)) * 0.8);`);
  } else if (kind === 'lava') {
    m = worldSpace(new THREE.MeshStandardMaterial({ color: 0x2a0d06, roughness: 0.8 }), 'lava', 0, `
      float la = gn(vWp * 0.7 + vec2(uTime * 0.22, uTime * 0.08)) + 0.5 * gn(vWp * 1.7 - vec2(uTime * 0.17, 0.));
      float crack = 1. - smoothstep(0.02, 0.24, abs(la - 0.76));`,
    'totalEmissiveRadiance += mix(vec3(0.42, 0.035, 0.), vec3(1.7, 0.5, 0.05), crack * crack) * (0.4 + crack * 0.8);');
  } else if (kind === 'skate' || kind === 'skatelane') {
    // a mural right across the park: big flat shapes in worn paint. Anything sloping is left bare and pale, so ramps stand out.
    const lane = kind === 'skatelane';
    m = worldSpace(new THREE.MeshStandardMaterial({ map: make('skate', 512, DRAW.skate), roughness: 0.9 }), kind, SURFACE[kind].tile, `
      vec3 wpos = vec3(vWp.x, vHi, vWp.y); float flatK = smoothstep(0.965, 0.985, abs(normalize(cross(dFdx(wpos), dFdy(wpos))).y)); // slope of the face itself, so paint ends cleanly at the edge
      vec2 pq = vWp * vec2(0.075, 0.1); float pf = gn(pq + 0.9 * gn(pq * 1.6 + 4.)), fw = fwidth(pf) + 0.002, wear = smoothstep(0.12, 0.5, gn(vWp * 2.3) * 0.7 + gn(vWp * 9.) * 0.5);
      vec3 ink = mix(vec3(0.05, 0.27, 0.27), vec3(0.62, 0.17, 0.08), smoothstep(0.47 - fw, 0.47 + fw, pf)); ink = mix(ink, vec3(0.78, 0.45, 0.08), smoothstep(0.66 - fw, 0.66 + fw, pf));
      float inkK = 1. - smoothstep(0.3 - fw, 0.3 + fw, pf) * (1. - smoothstep(0.47 - fw, 0.47 + fw, pf)); // one band stays concrete
      float white = 0.; for (int i = 0; i < 3; i++) { float c = i == 0 ? 0.3 : i == 1 ? 0.47 : 0.66; white = max(white, 1. - smoothstep(0.011, 0.011 + fw, abs(pf - c))); }
      // ramps: smooth blue-grey, darker low down, with a painted line at every step in height so you can read them
      float hiK = clamp(vHi / 1.6, 0., 1.), fh = fwidth(vHi) + 0.003, step2 = abs(fract(vHi / 0.5 + 0.5) - 0.5) * 0.5; vec3 ramp = diffuseColor.rgb * mix(vec3(0.09, 0.19, 0.31), vec3(0.24, 0.42, 0.56), hiK);
      diffuseColor.rgb *= 0.62;
      ${lane ? `diffuseColor.rgb *= vec3(0.42, 0.43, 0.5);
      float ed = abs(fract(vWp.y * 0.5) - 0.5) * 2., line = smoothstep(0.1, 0.12, ed) * (1. - smoothstep(0.19, 0.21, ed)) * step(0.3, fract(vWp.x * 0.4));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.77, 0.68), line * wear * 0.85);`
      : `diffuseColor.rgb = mix(diffuseColor.rgb, ink * (0.75 + diffuseColor.r * 0.6), inkK * wear * flatK * 0.72);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.78, 0.68), white * wear * flatK * 0.8);`}
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(ramp, vec3(0.85, 0.8, 0.68), (1. - smoothstep(0.022, 0.022 + fh, step2)) * step(0.2, vHi) * wear * 0.75), 1. - flatK);`);
    const paint = m.onBeforeCompile; m.onBeforeCompile = s => {
      paint(s);
      s.vertexShader = s.vertexShader.replace('varying vec2 vWp;', 'varying vec2 vWp; varying float vHi;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvHi = (modelMatrix * vec4(position, 1.)).y;');
      s.fragmentShader = s.fragmentShader.replace('varying vec2 vWp;', 'varying vec2 vWp; varying float vHi;');
    };
  } else {
    const { tile, vary, rough = 0.93, wet = '' } = SURFACE[kind];
    m = worldSpace(new THREE.MeshStandardMaterial({ map: make(kind, 512, DRAW[kind]), roughness: rough, color: tintColor }), 'ground' + tile + vary + (wet && kind), tile, `
      float gv = 0.6 * gn(vWp * 0.11) + 0.4 * gn(vWp * 0.37 + 9.);
      diffuseColor.rgb *= 1. + (gv - 0.5) * ${(vary * 2).toFixed(2)};`, wet);
  }
  mats.set(key, m);
  return m;
}

// fine bumps for the frog's skin
export const skinBump = () => make('skin', 256, (x, s) => {
  x.fillStyle = '#808080'; x.fillRect(0, 0, s, s);
  for (let i = 0; i < 420; i++) {
    const rad = r(3, 9);
    wrapped(s, r(0, s), r(0, s), rad, (cx, cy) => {
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, rad);
      g.addColorStop(0, 'rgba(230,230,230,0.7)'); g.addColorStop(1, 'rgba(128,128,128,0)');
      x.fillStyle = g; x.beginPath(); x.arc(cx, cy, rad, 0, 7); x.fill();
    });
  }
});
