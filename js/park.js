import { aside } from './seed.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, HALF_W, rand, pick, shuffle, clamp } from './game.js';
import { MATTE, GLOSS, PAINT, GLASS, LAMP, at, size, group, ball, tube, block, slab, pill, hoop, shell, rod, weld } from './kit.js';
import { groundMat } from './textures.js';
import { tint, variant } from './bake.js';

// The skate park: the only ground in the game that isn't flat.
// It is built from sections a few lanes deep. Each has a height function h(x, s), where s is metres into the section,
// and h is always 0 at both ends, so sections fit together in any order and the park meets its neighbours level.
const { min, max, abs, hypot, PI } = Math;
const EDGE = HALF_W + 4, ease = k => (k = clamp(k, 0, 1), k * k * (3 - 2 * k));
const between = (x, a, b, e) => clamp(min((x - a) / e, (b - x) / e), 0, 1); // 1 inside, sloping to 0 over e metres

// ---------------- Sections ----------------
// lanes: g ground, s skaters, w sweeper, ? either. up: lanes whose ramp throws you into the air. deck: flat but raised.
const spread = (n, gap, wobble) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * gap + rand(-wobble, wobble));
const kink = (list, e) => list.flatMap(([a, b]) => [a, a + e, b - e, b]);
const SECTIONS = {
  halfpipe() {
    const H = 1.5, tall = spread(4, 21, 4).map(x => [x - 4, x + 4]), A = x => 1 + 0.42 * max(...tall.map(([a, b]) => ease(between(x, a, b, 1.8))));
    const p = s => s < 2 ? ease(s / 2) : s < 4 ? 1 : s < 6 ? ((6 - s) / 2) ** 2 : s < 10 ? 0 : s < 12 ? ((s - 10) / 2) ** 2 : s < 14 ? 1 : ease((16 - s) / 2);
    return { lanes: 'ggg?sggg', up: [5], deck: [1, 6], h: (x, s) => H * A(x) * p(s), creases: [4, 12], cols: tall.flatMap(([a, b]) => [0, 0.3, 0.6, 0.9, 1.2, 1.5, 1.8].flatMap(d => [a + d, b - d])),
      coping: [[4], [12]], lines: spread(7, 12, 3), air: { 6: 1.5, 7: 1.5 }, tags: spread(5, 17, 4).flatMap(x => [[x, 5, 6.6], [x + 8, 0, 6]]) };
  },
  bowls() {
    const H = 1.45, R = 3.7, pools = spread(5, 18, 3).flatMap(x => Math.random() < 0.6 ? [[x, 6], [x + rand(3.6, 4.6), 6]] : [[x, 6]]);
    const h = (x, s) => { let y = H * ease(min(s, 12 - s) / 2); for (const [a, b] of pools) y = min(y, H * clamp((hypot(x - a, s - b) - 1.4) / (R - 1.4), 0, 1) ** 2); return y; };
    return { lanes: 'ggssgg', up: [3, 4], h, creases: [], cols: pools.flatMap(([a]) => Array.from({ length: 25 }, (_, i) => a - 3.84 + i * 0.32)), rings: pools.map(p => [...p, R, H]), lines: pools.map(p => p[0]), air: { 5: 1.2 }, tags: spread(6, 15, 4).map(x => [x, 0, 6]) };
  },
  funbox() {
    const H = 1.05, boxes = spread(7, 13, 1.6).map(x => { const w = rand(2.9, 4); return [x - w, x + w]; });
    const p = s => s < 0.2 ? 0 : s < 2 ? H * ((s - 0.2) / 1.8) ** 1.5 : s < 6 ? H : s < 7.8 ? H * (7.8 - s) / 1.8 : 0;
    const mid = boxes.map(([a, b]) => (a + b) / 2);
    return { lanes: 'gssg', up: [0], h: (x, s) => min(p(s), H * max(...boxes.map(([a, b]) => between(x, a, b, 1.2)))), creases: [2, 6, 7.8], cols: kink(boxes, 1.2), edges: boxes.map(([a, b]) => [a + 1.2, b - 1.2, 2]),
      rails: mid.filter((_, i) => i % 2 === 0).map(x => ({ x, pts: [[2.5, H + 0.42], [6, H + 0.42], [7.7, 0.45]] })), lines: mid, air: { 1: 0.9 }, tags: mid.filter((_, i) => i % 2).map(x => [x, 0, 4.4]) };
  },
  pyramid() {
    const H = 1.35, tops = spread(6, 15, 2);
    return { lanes: 'gssg', up: [0, 1], h: (x, s) => min(H, 0.66 * clamp(3.9 - min(...tops.map(t => abs(x - t))), 0, 4), 0.66 * clamp(3.9 - abs(s - 4), 0, 4)), creases: [0.1, 2.15, 5.85, 7.9], cols: tops.flatMap(t => [-3.9, -1.86, 1.86, 3.9].map(d => t + d)),
      lines: tops, air: { 2: 0.9, 3: 0.7 }, tags: tops.filter((_, i) => i % 2).map(x => [x, 0, 4]) };
  },
  kicker() {
    const H = 1.15, wedges = spread(6, 15, 2.5).map(x => { const w = rand(2.2, 3.1); return [x - w, x + w]; });
    const p = s => s < 0.2 ? 0 : s < 2 ? H * ((s - 0.2) / 1.8) ** 1.6 : s < 2.35 ? H * (2.35 - s) / 0.35 : 0, mid = wedges.map(([a, b]) => (a + b) / 2);
    return { lanes: 'gs?g', up: [0], h: (x, s) => min(p(s), H * max(...wedges.map(([a, b]) => between(x, a, b, 0.5)))), creases: [2, 2.35], cols: kink(wedges, 0.5), edges: wedges.map(([a, b]) => [a + 0.5, b - 0.5, 2]), lines: mid, air: { 1: 1.5, 2: 1.6, 3: 0.6 }, tags: mid.map(x => [x, 0, 4]) };
  },
  rollers() {
    const low = spread(4, 22, 5).map(x => [x - 3.4, x + 3.4]), A = x => 0.78 - 0.52 * max(...low.map(([a, b]) => ease(between(x, a, b, 1.6))));
    return { lanes: 'gsg', up: [0, 2], h: (x, s) => A(x) * Math.sin(PI * s / 3) ** 2, creases: [], cols: low.flatMap(([a, b]) => [0, 0.4, 0.8, 1.2, 1.6].flatMap(d => [a + d, b - d])), lines: spread(6, 14, 4), air: {}, tags: [] };
  },
  street() {
    const pads = spread(4, 23, 4).map(x => [x - 2.6, x + 2.6]), H = 0.3, xs = spread(8, 11, 1.5);
    return { lanes: 'gwsg', up: [], h: (x, s) => min(H * max(...pads.map(([a, b]) => between(x, a, b, 0.3))), H * between(s, 0.8, 7.2, 0.5)), creases: [0.8, 1.3, 6.7, 7.2], cols: kink(pads, 0.3),
      rails: xs.filter(x => pads.every(([a, b]) => x < a - 0.6 || x > b + 0.6)).map((x, i) => ({ x, pts: i % 2 ? [[1.2, 0.5], [7, 0.5]] : [[1.2, 0.35], [4, 0.9], [7, 0.35]] })), lines: xs, air: {}, tags: [] };
  },
};
const VARIANTS = 2, built = new Map();
function section(name, v) {
  const key = name + v; if (built.has(key)) return built.get(key);
  return aside(() => cut(key, name));
}
function cut(key, name) {
  const s = SECTIONS[name](); s.name = name; s.len = s.lanes.length;
  s.cols = [...new Set([-600, -EDGE - 6, EDGE + 6, 600, ...s.cols].map(x => +x.toFixed(3)))].sort((a, b) => a - b).filter((x, i, a) => !i || x - a[i - 1] > 0.02);
  s.parts = Array.from(s.lanes, (_, k) => slice(s, k));
  built.set(key, s); return s;
}

// ---------------- Building the ground ----------------
const STEEL = 0xc9cdd2, SAFETY = 0xe8b92e;
function slopeAt(h, x, s, e = 0.012) { return [(h(x + e, s) - h(x - e, s)) / (2 * e), (h(x, s + e) - h(x, s - e)) / (2 * e)]; }
// a sheet of ground (or paint on it) over the given columns and rows; z runs back from the near edge of the lane
function sheet(s, k, xs, ss, lift = 0) {
  const pos = [], nor = [], uv = [], idx = [], n = xs.length;
  for (const [j, q] of ss.entries()) for (const [i, x] of xs.entries()) {
    const [dx, ds] = slopeAt(s.h, x, q), l = hypot(dx, 1, ds);
    pos.push(x - dx / l * lift, s.h(x, q) + lift, 1 - (q - k * 2) + ds / l * lift); nor.push(-dx / l, 1 / l, ds / l); uv.push(i / (n - 1), j / (ss.length - 1));
    if (i < n - 1 && j < ss.length - 1) { const a = j * n + i; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}
function slice(s, k) {
  const g = new THREE.Group(), a = k * 2, rows = Array.from({ length: 15 }, (_, i) => a + i / 7), hazard = s.lanes[k] !== 'g';
  for (const c of s.creases) if (c > a && c < a + 2) rows.push(c - 0.02, c + 0.02); else if (c === a) rows.push(a + 0.02); else if (c === a + 2) rows.push(a + 1.98);
  const m = new THREE.Mesh(sheet(s, k, s.cols, rows.sort((p, q) => p - q)), groundMat(hazard ? 'skatelane' : 'skate')); m.receiveShadow = m.castShadow = true; m.frustumCulled = false; g.add(m);
  const bits = group(), z = q => 1 - (q - a), here = q => q > a && q <= a + 2;
  const pipe = (p, q, r, c, mat = PAINT) => bits.add(rod(p, q, r, c, mat, 7));
  for (const [q] of s.coping ?? []) if (here(q)) for (let i = 1; i < s.cols.length; i++) pipe([s.cols[i - 1], s.h(s.cols[i - 1], q) + 0.03, z(q)], [s.cols[i], s.h(s.cols[i], q) + 0.03, z(q)], 0.075, STEEL);
  for (const [x0, x1, q] of s.edges ?? []) if (here(q)) pipe([x0, s.h(x0, q) + 0.01, z(q)], [x1, s.h(x1, q) + 0.01, z(q)], 0.05, SAFETY, GLOSS);
  for (const [cx, cs, R, H] of s.rings ?? []) for (let i = 0; i < 36; i++) {
    const [p, q] = [i, i + 1].map(j => [cx + Math.cos(j / 36 * PI * 2) * R, cs + Math.sin(j / 36 * PI * 2) * R]), mx = (p[0] + q[0]) / 2, ms = (p[1] + q[1]) / 2;
    if (here(ms) && !s.rings.some(o => o[0] !== cx && hypot(mx - o[0], ms - o[1]) < R - 0.05)) pipe([p[0], H + 0.03, z(p[1])], [q[0], H + 0.03, z(q[1])], 0.07, STEEL);
  }
  for (const r of s.rails ?? []) for (let i = 1; i < r.pts.length; i++) { // each lane carries its own length of rail
    const [s0, y0] = r.pts[i - 1], [s1, y1] = r.pts[i], q0 = max(s0, a), q1 = min(s1, a + 2); if (q1 <= q0) continue;
    const y = q => y0 + (y1 - y0) * (q - s0) / (s1 - s0) - 0.05; pipe([r.x, y(q0), z(q0)], [r.x, y(q1), z(q1)], 0.055, 0xd8483a, GLOSS);
    const q = clamp(a + 1, q0 + 0.1, q1 - 0.1); bits.add(rod([r.x, s.h(r.x, q), z(q)], [r.x, y(q), z(q)], 0.04, 0x55595f), at(tube(0.13, 0.13, 0.03, 0x55595f, MATTE, 10), r.x, s.h(r.x, q) + 0.015, z(q)));
  }
  if (bits.children.length) g.add(...weld(bits).children.splice(0));
  const paint = [];
  for (const [i, [x, lane, w]] of (s.tags ?? []).entries()) if (lane === k && abs(x) + w / 2 < EDGE) {
    const t = sheet(s, k, Array.from({ length: 9 }, (_, j) => x - w / 2 + w * j / 8), Array.from({ length: 9 }, (_, j) => a + 0.32 + j * 0.18), 0.018); paint.push(onSheet(t, i * 5 + k * 3 + s.len));
  }
  if (paint.length) { const t = new THREE.Mesh(mergeGeometries(paint), tagMat()); t.receiveShadow = true; g.add(t); }
  return g;
}

// ---------------- Graffiti ----------------
const TAGS = ['WOBBLE', 'NO BRAKES', 'OW MY KNEES', 'GERALD', 'SOUP!', 'MIND THE BIT', 'FROG WAS HERE', 'I FELL HERE', 'WHEEEE', 'BEANS', 'SKATE OR WALK', 'WET PAINT', 'ASK YOUR MUM', 'TOAST CLUB', 'WHO ASKED', 'SEND SNACKS'];
const INKS = [['#e8553d', '#f6b13c', '#2a1a2e'], ['#128076', '#7fd6a4', '#0e2a30'], ['#f2c230', '#fbe9a8', '#7a2f26'], ['#6a36b8', '#e07ad0', '#1e1236'], ['#d22e48', '#ff8a5c', '#2c1018'], ['#1f5cc0', '#6fc4f4', '#0e1a36']];
let _tags;
function tagMat() {
  if (_tags) return _tags;
  const c = document.createElement('canvas'); c.width = 2048; c.height = 2048; const k = c.getContext('2d'); k.textAlign = 'center'; k.textBaseline = 'middle'; k.lineJoin = 'round';
  TAGS.forEach((word, i) => {
    const [a, b, dark] = INKS[i * 5 % INKS.length], x = i % 2 * 1024, y = (i >> 1) * 256; k.save(); k.beginPath(); k.rect(x + 4, y + 4, 1016, 248); k.clip(); k.translate(x + 512, y + 126);
    k.globalAlpha = 0.5; for (let n = 0; n < 16; n++) { k.fillStyle = n % 2 ? a : b; k.beginPath(); k.ellipse(rand(-400, 400), rand(-50, 50), rand(40, 100), rand(24, 46), 0, 0, 7); k.fill(); } k.globalAlpha = 1; // the cloud behind it
    let px = 180; do k.font = `${px -= 4}px "Lilita One", sans-serif`; while (k.measureText(word).width > 830);
    const letters = [...word], w = letters.map(l => k.measureText(l).width * 0.97), full = w.reduce((p, q) => p + q, 0), turn = letters.map((_, n) => Math.sin(n * 2.3 + i) * 0.1), hop = letters.map((_, n) => Math.sin(n * 1.7 + i * 2) * 13);
    const pass = fn => { let q = -full / 2; letters.forEach((l, n) => { k.save(); k.translate(q + w[n] / 2, hop[n] + 6); k.rotate(turn[n]); fn(l); k.restore(); q += w[n]; }); };
    pass(l => { k.strokeStyle = dark; k.lineWidth = 40; k.strokeText(l, 9, 11); }); pass(l => { k.strokeStyle = '#f7f3e6'; k.lineWidth = 13; k.strokeText(l, 0, 0); });
    const fade = k.createLinearGradient(0, -px / 2, 0, px / 2); fade.addColorStop(0.15, b); fade.addColorStop(0.75, a); pass(l => { k.fillStyle = fade; k.fillText(l, 0, 0); });
    k.strokeStyle = dark; k.lineCap = 'round'; for (let n = 0; n < 7; n++) { const q = rand(-full / 2, full / 2); k.lineWidth = rand(4, 8); k.beginPath(); k.moveTo(q, px * 0.42); k.lineTo(q, px * 0.42 + rand(14, 60)); k.stroke(); } // drips
    k.restore();
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return _tags = new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
}
function onSheet(g, i) { i = (i % TAGS.length + TAGS.length) % TAGS.length; const u = g.attributes.uv; for (let n = 0; n < u.count; n++) u.setXY(n, (i % 2 + 0.01 + u.getX(n) * 0.98) / 2, 1 - ((i >> 1) + 1 - u.getY(n)) / 8); return g; }
const tag = (i, w, h) => new THREE.Mesh(onSheet(new THREE.PlaneGeometry(w, h), i), tagMat());

// ---------------- The layout: a new one every time ----------------
const TYPE = { g: 'ground', s: 'skate', w: 'sweep' }, PLAZA = { type: 'ground', plaza: true };
export function parkLayout(len) {
  const px = G.player?.pos.x ?? 0, todo = ['halfpipe']; let room = len - 4 - 3 - 8; // the gate, two flat lanes, one at the end, and three more to spread about
  for (const n of shuffle(Object.keys(SECTIONS).filter(n => n !== 'halfpipe'))) { const l = section(n, 0).len; if (l <= room) { todo.push(n); room -= l; } }
  const order = shuffle(todo), out = [PLAZA, PLAZA, PLAZA]; let spare = room + 3;
  order.forEach((name, i) => {
    const s = section(name, Math.floor(rand(0, VARIANTS))), near = [...s.lines].sort((a, b) => abs(a - px) - abs(b - px)), lines = [near[0], near[rand(0, 1) < 0.5 ? 1 : 2]];
    for (let k = 0; k < s.len; k++) {
      const c = s.lanes[k] === '?' ? pick('ssw'.split('')) : s.lanes[k];
      out.push({ type: TYPE[c], s, k, up: s.up.includes(k), deck: s.deck?.includes(k), rails: s.rails?.filter(r => r.pts[0][0] < k * 2 + 2 && r.pts.at(-1)[0] > k * 2), y: (x, u) => s.h(x, k * 2 + u),
        coins: lines.map(x => ({ x, y: s.rails?.some(r => r.x === x) ? 0.6 : s.air[k] ?? 0 })) });
    }
    const gap = i === order.length - 1 ? spare : min(spare, spare > order.length - i ? 2 : 1); for (let k = 0; k < gap; k++) out.push(PLAZA); spare -= gap;
  });
  while (out.length < len) out.push(PLAZA);
  return out.slice(0, len);
}
export const parkGround = plan => plan.s.parts[plan.k].clone(true);
// the rail you are standing on, or over: its height and how it slopes
export function railAt(lane, x, z, reach = 0.5) {
  const u = lane.z + 1 - z + lane.plan.k * 2;
  for (const r of lane.plan.rails) if (abs(r.x - x) < reach) for (let i = 1; i < r.pts.length; i++) {
    const [s0, y0] = r.pts[i - 1], [s1, y1] = r.pts[i];
    if (u >= s0 && u <= s1) return { rail: r, x: r.x, y: y0 + (y1 - y0) * (u - s0) / (s1 - s0), up: (y1 - y0) / (s1 - s0) };
  }
  return null;
}
// is the start of a rail just ahead?
export const railAhead = (lane, x, z) => { const u = lane.z + 1 - z + lane.plan.k * 2; return lane.plan.rails.some(r => abs(r.x - x) < 0.45 && r.pts[0][0] - u > 0.1 && r.pts[0][0] - u < 1.15); };

// ---------------- Boards and the people on them ----------------
// nose towards -z, wheels on y = 0. parts: deck, front truck, back truck
export function boardParts(L, W, k, color, wheels = 0xf0e6cf) {
  const H = 0.115 * k, g = new THREE.BoxGeometry(W, 0.022, L, 8, 1, 30), p = g.attributes.position, n = g.attributes.normal, hl = L / 2;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i), t = abs(z) / hl, e = max(0, (t - 0.72) / 0.28); // round ends, kicked up
    p.setX(i, p.getX(i) * Math.sqrt(max(0.0004, 1 - e * e))); p.setY(i, p.getY(i) + max(0, abs(z) - hl * 0.64) ** 1.5 * 0.62 + (abs(p.getX(i)) / W * 2) ** 2 * 0.008);
  }
  const top = Array.from({ length: p.count }, (_, i) => n.getY(i) > 0.5); g.computeVertexNormals(); tint(g, color);
  const dark = new THREE.Color(0x2b2c31), c = g.attributes.color; for (let i = 0; i < p.count; i++) if (top[i]) c.setXYZ(i, dark.r, dark.g, dark.b);
  const deck = group(at(new THREE.Mesh(g, GLOSS), 0, H, 0), at(slab(W * 0.5, 0.012, L * 0.1, SAFETY, MATTE, 0.004), 0, H + 0.013, -L * 0.17)); // one stripe on the grip, so you see it flip
  const truck = z => { const t = group(rod([-W * 0.42, 0.045 * k, 0], [W * 0.42, 0.045 * k, 0], 0.013 * k, STEEL, PAINT), at(slab(W * 0.3, H - 0.055 * k, 0.05 * k, STEEL, PAINT, 0.006), 0, (H + 0.04 * k) / 2, 0)); for (const s of [-1, 1]) t.add(at(tube(0.045 * k, 0.045 * k, 0.05 * k, wheels, GLOSS, 14), s * W * 0.42, 0.045 * k, 0, 0, 0, PI / 2)); return at(group(weld(t)), 0, 0, z); };
  return { deck: weld(deck), front: truck(-L * 0.31), back: truck(L * 0.31), top: H + 0.011 };
}
const DECKS = [0xe0503a, 0x2a9d94, 0xf0b93a, 0x7a55b8, 0x3c74c4, 0xe87a9a], SKIN = [0xe0b090, 0x8d5524, 0xc68642, 0xf0c8a4], HOODS = [0xd0503c, 0x2f8f88, 0xe0a832, 0x6a4f9c, 0x3f6fb0, 0xece4d2, 0x4f7a3c, 0xd87a94];
const across = (L, W, k, c) => { const b = boardParts(L, W, k, c); return size(at(group(b.deck, b.front, b.back), 0, 0, 0, 0, -PI / 2, 0), 1, 1, 1); }; // rolling towards +x
let made = 0;
const POSES = { // feet, knees, hip, shoulders, hands
  low: { feet: [[-0.33, 0.13], [0.31, 0.13]], knees: [[-0.36, 0.44, 0.2], [0.34, 0.44, 0.22]], hip: [-0.05, 0.56, -0.08], chest: [0.1, 0.92, 0.08], hands: [[-0.5, 0.95, 0.12], [0.66, 0.86, 0.16]] },
  tall: { feet: [[-0.28, 0.13], [0.26, 0.13]], knees: [[-0.26, 0.48, 0.13], [0.24, 0.48, 0.15]], hip: [0, 0.8, -0.02], chest: [0.02, 1.2, 0.03], hands: [[-0.48, 0.9, 0.12], [0.5, 0.98, 0.14]] },
  push: { feet: [[0.24, 0.13], [-0.52, 0.05]], knees: [[0.38, 0.46, 0.08], [-0.2, 0.42, 0.1]], hip: [0.05, 0.74, 0], chest: [0.24, 1.12, 0.03], hands: [[-0.22, 0.92, 0.2], [0.68, 0.88, 0.1]] },
  whoa: { feet: [[-0.32, 0.13], [0.3, 0.13]], knees: [[-0.36, 0.42, 0.14], [0.28, 0.5, 0.18]], hip: [-0.12, 0.68, -0.05], chest: [-0.26, 1.06, 0.02], hands: [[-0.78, 1.34, 0.1], [0.24, 1.42, 0.14]] },
};
function kid(P, lift = 0) {
  const g = group(), i = made++, skin = SKIN[i % 4], top = HOODS[i * 3 % HOODS.length], legs = [0x34507c, 0x3a3a40, 0x8a7a5c][i % 3], shoe = [0xf0ece0, 0xd0503c, 0x2a2a2e][i % 3], [hx, hy, hz] = P.hip, [cx, cy, cz] = P.chest, up = v => [v[0], v[1] + lift, v[2] ?? 0];
  g.add(rod(up([hx, hy, hz]), up([cx, cy, cz]), 0.17, top, MATTE, 10), at(ball(0.175, top, MATTE, 12, 8), ...up([cx, cy, cz])), at(ball(0.165, legs, MATTE, 10, 7), ...up([hx, hy, hz])));
  P.feet.forEach(([x, y], n) => { const f = [x, y + 0.07, 0.03]; g.add(rod(up([hx + (n ? 0.08 : -0.08), hy, hz]), up(P.knees[n]), 0.085, legs, MATTE, 8), at(ball(0.085, i % 2 ? 0x2a2a2e : legs, GLOSS, 8, 6), ...up(P.knees[n])), rod(up(P.knees[n]), up(f), 0.066, i % 2 ? skin : legs, MATTE, 8), at(slab(0.13, 0.1, 0.27, shoe, GLOSS, 0.035), ...up([x, y + 0.045, 0.05]))); });
  P.hands.forEach((h, n) => { const s = [cx + (n ? 0.15 : -0.15), cy, cz], e = [(s[0] + h[0]) / 2 + (n ? 0.04 : -0.04), (s[1] + h[1]) / 2 - 0.05, (s[2] + h[2]) / 2 - 0.05]; g.add(rod(up(s), up(e), 0.068, top, MATTE, 8), rod(up(e), up(h), 0.056, top, MATTE, 8), at(ball(0.068, skin, MATTE, 8, 6), ...up(h))); });
  const y = cy + 0.34 + lift, x = cx + 0.05; g.add(at(ball(0.18, skin, MATTE, 14, 10), x, y, cz + 0.02));
  for (const s of [-1, 1]) g.add(at(ball(0.036, 0xffffff, GLOSS, 7, 6), x + 0.05 + s * 0.065, y + 0.02, cz + 0.175), at(ball(0.019, 0x1a1a1c, GLOSS, 6, 5), x + 0.06 + s * 0.065, y + 0.02, cz + 0.206));
  if (i % 3 === 0) g.add(at(size(ball(0.2, DECKS[i % 6], GLOSS, 16, 9), 1.12, 0.86, 1.05), x - 0.01, y + 0.08, cz - 0.02), at(slab(0.05, 0.03, 0.3, 0x2a2a2e), x, y + 0.24, cz - 0.02)); // helmet
  else if (i % 3 === 1) g.add(at(size(ball(0.19, DECKS[i % 6], MATTE, 14, 8), 1.05, 0.9, 1.05), x - 0.01, y + 0.09, cz - 0.02), at(ball(0.06, 0xf0ece0, MATTE, 8, 6), x - 0.01, y + 0.29, cz - 0.02)); // bobble hat
  else g.add(at(size(ball(0.19, DECKS[i % 6], MATTE, 14, 8), 1.04, 0.72, 1.04), x, y + 0.09, cz - 0.02), at(slab(0.24, 0.025, 0.2, DECKS[i % 6], MATTE, 0.01), x - 0.05, y + 0.1, cz - 0.24)); // cap, on backwards
  return g;
}
const facing = (g, dir) => { g.rotation.y = dir < 0 ? PI : 0; return group(g); };
// what crosses the lanes
export const RIDERS = {
  skater(dir) { const n = made, P = POSES[['low', 'push', 'tall', 'whoa'][n % 4]]; return { mesh: facing(group(size(across(1.05, 0.3, 1.15, DECKS[n % 6]), 1, 1, 1), kid(P)), dir), w: 1.25, h: 1.4, d: 0.8, mass: 0.6, hp: 1, score: 140, type: 'skater', soft: true, speedFactor: rand(0.85, 1.2) }; },
  scooter(dir) {
    const n = made, c = DECKS[(n + 2) % 6], g = group(at(slab(0.85, 0.05, 0.2, c, GLOSS, 0.015), -0.02, 0.13, 0), rod([0.5, 0.1, 0], [0.38, 1.0, 0], 0.028, STEEL, PAINT, 8), rod([0.38, 1.0, -0.24], [0.38, 1.0, 0.24], 0.024, 0x2a2a2e), rod([0.4, 0.14, 0], [0.47, 0.2, 0], 0.04, c, GLOSS)); for (const x of [-0.46, 0.5]) g.add(at(hoop(0.075, 0.035, 0xf0e6cf, GLOSS, 7, 16), x, 0.11, 0));
    g.add(kid({ feet: [[-0.02, 0.14], [-0.6, 0.12]], knees: [[0.14, 0.46, 0.1], [-0.28, 0.46, 0.1]], hip: [-0.1, 0.76, 0], chest: [0.05, 1.13, 0.02], hands: [[0.38, 1.02, -0.17], [0.38, 1.02, 0.17]] })); return { mesh: facing(g, dir), w: 1.25, h: 1.45, d: 0.7, mass: 0.6, hp: 1, score: 130, type: 'scooter', soft: true, speedFactor: rand(1, 1.3) };
  },
  board(dir) { const n = made++; return { mesh: facing(size(across(1.2, 0.36, 1.6, DECKS[n * 5 % 6]), 1, 1, 1), dir), w: 1.15, h: 0.3, d: 0.5, mass: 0.3, hp: 1, score: 60, type: 'board', soft: true, trip: true, speedFactor: rand(1.05, 1.4) }; },
  sweeper(dir) {
    const c = 0xe2a22c, g = group(at(slab(2.3, 0.9, 1.2, c, PAINT, 0.12), -0.15, 0.92, 0), at(slab(1.0, 0.85, 1.12, c, PAINT, 0.1), 0.62, 1.72, 0), at(slab(1.02, 0.5, 0.95, 0, GLASS, 0.03), 0.66, 1.78, 0), at(slab(0.6, 0.48, 1.14, 0, GLASS, 0.03), 0.6, 1.78, 0), at(slab(2.32, 0.16, 1.22, 0xf2ecdc, GLOSS, 0.02), -0.15, 0.72, 0), at(tube(0.07, 0.07, 0.5, 0x3a3c42), -1.05, 1.6, 0.35));
    for (const x of [-0.95, 0.5]) for (const z of [-0.5, 0.5]) g.add(at(tube(0.3, 0.3, 0.2, 0x26272b, MATTE, 16), x, 0.3, z, PI / 2), at(tube(0.13, 0.13, 0.22, 0xf2ecdc, GLOSS, 10), x, 0.3, z, PI / 2));
    g.add(at(tube(0.13, 0.13, 0.12, 0xff9a20, LAMP, 12), 0.6, 2.2, 0), at(tag(11, 1.5, 0.38), -0.45, 1.12, 0.615), at(slab(0.35, 0.1, 1.0, 0x55595f), 1.1, 0.55, 0));
    const all = group(g); for (const z of [-0.42, 0.42]) { const b = group(at(tube(0.18, 0.4, 0.28, 0x3c6fa8, MATTE, 16), 0, 0.17, 0)); for (let i = 0; i < 9; i++) b.add(at(block(0.07, 0.2, 0.04, i % 3 ? 0x2f5a8c : 0xf2ecdc), Math.cos(i * 0.698) * 0.4, 0.1, Math.sin(i * 0.698) * 0.4, 0, -i * 0.698)); weld(b); b.userData.live = b.userData.brush = true; all.add(at(b, 1.22, 0, z)); }
    const m = facing(all, dir); return { mesh: m, w: 3, h: 2.1, d: 1.4, mass: 3, hp: 2, score: 350, type: 'sweeper' };
  },
};

// ---------------- Around the edges ----------------
const order = {}, next = k => (order[k] = (order[k] ?? -1) + 1);
function fan(x, y, z, cheer) {
  const i = made++, c = HOODS[i * 5 % HOODS.length], skin = SKIN[i % 4], g = group(at(pill(0.16, 0.3, c, MATTE, 8), x, y + 0.34, z), at(ball(0.15, skin, MATTE, 10, 8), x, y + 0.78, z), at(size(ball(0.16, [0x2a1c14, 0x7a4a24, DECKS[i % 6], 0xd8b060][i % 4], MATTE, 10, 7), 1.05, 0.8, 1.05), x, y + 0.84, z - 0.02), at(slab(0.3, 0.13, 0.36, [0x34507c, 0x3a3a40, 0x8a7a5c][i % 3], MATTE, 0.04), x, y + 0.1, z + 0.12));
  for (const s of [-1, 1]) { g.add(rod([x + s * 0.17, y + 0.5, z], cheer ? [x + s * 0.3, y + 0.98, z + 0.05] : [x + s * 0.12, y + 0.26, z + 0.24], 0.055, c), at(ball(0.026, 0x1a1a1c, GLOSS, 5, 4), x + s * 0.055, y + 0.79, z + 0.135)); }
  return g;
}
const stock = (key, n, make) => () => variant('park ' + key, n, () => weld(make())).clone(true);
const EXTRAS = {
  bleachers: stock('bleachers', 3, () => {
    const g = group(), W = 6.4, crowd = [group(), group()];
    for (let r = 0; r < 3; r++) { const y = 0.42 + r * 0.42, z = 0.55 - r * 0.55; g.add(at(slab(W, 0.09, 0.42, [0xd0503c, 0xe8b92e, 0x2f8f88][r], GLOSS, 0.02), 0, y, z)); for (const x of [-W / 2 + 0.2, 0, W / 2 - 0.2]) g.add(rod([x, 0, z], [x, y, z], 0.045, 0x6a6e75)); for (let x = -W / 2 + 0.5; x < W / 2 - 0.3; x += rand(0.62, 1.25)) { const c = Math.random() < 0.45; (c ? crowd[r % 2] : g).add(fan(x, y + 0.03, z, c)); } }
    for (const x of [-W / 2, W / 2]) g.add(rod([x, 0, 0.75], [x, 1.7, -0.75], 0.045, 0x6a6e75), rod([x, 0, -0.75], [x, 2.1, -0.75], 0.045, 0x6a6e75)); g.add(rod([-W / 2, 2.1, -0.75], [W / 2, 2.1, -0.75], 0.045, 0x6a6e75));
    for (const c of crowd) if (c.children.length) { weld(c); c.userData.live = c.userData.fans = true; g.add(c); }
    return g;
  }),
  wall: stock('wall', 6, () => { const i = next('wall'); return group(at(slab(6.8, 2.2, 0.4, [0xb8b2a4, 0xa8b2ae, 0xc4b49c][i % 3], MATTE, 0.03), 0, 1.1, 0), at(slab(7, 0.14, 0.56, 0x8a867c, MATTE, 0.03), 0, 2.26, 0), at(tag([1, 6, 10, 12, 7, 2][i % 6], 6.4, 1.6), 0, 1.15, 0.225)); }),
  fence: stock('fence', 1, () => { const g = group(), W = 6, H = 2.6; for (const x of [-W / 2, 0, W / 2]) g.add(at(tube(0.06, 0.06, H, 0x8f959b, PAINT, 8), x, H / 2, 0)); for (const y of [0.08, H - 0.05]) g.add(rod([-W / 2, y, 0], [W / 2, y, 0], 0.04, 0x8f959b, PAINT)); for (let x = -W / 2 - H; x < W / 2; x += 0.42) for (const s of [0, 1]) { const a = max(x, -W / 2), b = min(x + H, W / 2); if (b > a) g.add(rod([a, s ? H - (a - x) : a - x, 0], [b, s ? H - (b - x) : b - x, 0], 0.012, 0xa8aeb4, PAINT, 3)); } return g; }),
  shoe: stock('shoe', 1, () => { // a monument to the last pair
    const g = group(at(slab(3.4, 0.6, 1.7, 0x9a958a, MATTE, 0.05), 0, 0.3, 0), at(shell([[-1.3, 0], [1.45, 0], [1.45, 0.3], [-1.35, 0.3]], 1.05, 0xf2ecdc, GLOSS, 0.05, 0.12), 0, 0.6, 0), at(shell([[-1.25, 0], [1.4, 0], [1.35, 0.5], [0.75, 0.75], [0.2, 1.05], [0.0, 1.75], [-1.2, 1.85], [-1.15, 0.9]], 0.92, 0xd0503c, GLOSS, 0.1, 0.2), 0, 0.9, 0), at(shell([[0.75, 0], [1.42, 0], [1.38, 0.42], [0.85, 0.5]], 0.96, 0xf2ecdc, GLOSS, 0.08, 0.12), 0, 0.88, 0));
    for (let i = 0; i < 5; i++) g.add(at(slab(0.09, 0.09, 0.7, 0xf2ecdc, GLOSS, 0.03), 0.68 - i * 0.14, 1.72 + i * 0.2, 0, 0, 0, 0.5)); return g;
  }),
  van: stock('van', 1, () => { const g = group(at(slab(3.6, 1.7, 1.5, 0x2f8f88, PAINT, 0.12), 0, 1.25, 0), at(slab(3.62, 0.35, 1.52, 0xf2ecdc, GLOSS, 0.03), 0, 0.72, 0), at(slab(1.7, 0.75, 0.1, 0x26343a, MATTE, 0.02), 0.3, 1.45, 0.72), at(slab(1.9, 0.06, 0.55, 0xf2ecdc), 0.3, 1.05, 0.95), at(slab(0.6, 0.6, 1.3, 0, GLASS, 0.03), -1.6, 1.5, 0), at(tag(9, 2, 0.5), 0.2, 2.35, 0.3), at(slab(2.1, 0.55, 0.1, 0x3a3240), 0.2, 2.35, 0.23)); for (let i = 0; i < 6; i++) g.add(at(slab(0.32, 0.05, 0.7, i % 2 ? 0xf2ecdc : 0xd0503c), -0.5 + i * 0.32, 1.92, 1.02, 0.35)); for (const x of [-1.1, 1.1]) g.add(at(tube(0.34, 0.34, 1.56, 0x26272b, MATTE, 16), x, 0.34, 0, PI / 2)); g.add(fan(0.3, 1.02, 0.55, true)); return g; }),
  rack: stock('rack', 2, () => { const g = group(); for (const y of [0.35, 0.95]) g.add(rod([-1.3, y, 0], [1.3, y, 0], 0.035, 0x55595f)); for (const x of [-1.3, 1.3]) g.add(rod([x, 0, 0.25], [x, 1.1, -0.05], 0.035, 0x55595f), rod([x, 0, -0.35], [x, 1.1, -0.05], 0.035, 0x55595f)); for (let i = 0; i < 6; i++) g.add(at(size(slab(0.24, 1.0, 0.04, DECKS[(i + next('rack')) % 6], GLOSS, 0.018), 1, 1, 1), -1.05 + i * 0.42, 0.56, 0.12, -0.2)); return g; }),
  floodlight: stock('floodlight', 1, () => { const g = group(at(tube(0.12, 0.2, 9, 0x8f959b, PAINT, 10), 0, 4.5, 0), at(slab(0.7, 0.5, 0.7, 0x9a958a), 0, 0.25, 0), at(slab(2.6, 1.3, 0.22, 0x44484f, MATTE, 0.04), 0, 9.2, 0, 0.25)); for (let a = -1; a <= 1; a++) for (const b of [-0.32, 0.32]) g.add(at(size(ball(0.27, 0xfff6d8, LAMP, 12, 8), 1, 1, 0.5), a * 0.82, 9.2 + b, 0.14 + b * -0.25)); return g; }),
};
export function dressPark(i, s, put, tree) {
  const spots = [rand(11.5, 14), rand(21, 25), rand(32, 38)], what = shuffle(['bleachers', 'bleachers', 'wall', 'wall', 'wall', 'fence', 'fence', 'rack', 'van', 'shoe']);
  spots.forEach((x, k) => { if (Math.random() < 0.85) put(EXTRAS[what[k]](), s * x); });
  if (i % 3 === (s > 0 ? 0 : 1)) put(EXTRAS.floodlight(), s * rand(17, 18.5));
  for (let k = 0; k < 3; k++) put(tree('suburb'), s * rand(52, 90));
}
// make every section and extra before play starts, and hand back one of each to compile
export function stockPark() {
  const g = new THREE.Group();
  for (const name of Object.keys(SECTIONS)) for (let v = 0; v < VARIANTS; v++) for (const p of section(name, v).parts) g.add(p.clone(true));
  for (const make of Object.values(EXTRAS)) for (let i = 0; i < 6; i++) g.add(make());
  return g;
}
