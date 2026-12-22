import * as THREE from 'three';
import { G, rand, pick, clamp, toast } from '../game.js';
import { plastic, glow, burst, sparks, dust, smoke, impactStar, popup, sfx } from '../fx.js';
import { bake, cloneVariant } from '../bake.js';
import { MATTE, GLOSS, PAINT, at, size, group, ball, tube, block, slab, pill, cone, hoop, lathe, rod, shell, blob, adSign } from '../kit.js';
import { groundMat } from '../textures.js';
import { tree, cow } from '../scenery.js';
import { makeCharacter } from '../characters.js';
import { seated, steering } from '../rides.js';

// One lap of a small circuit, seen from above. Track space is x and z around ctx.base, up the screen is -z.
// A heading r points along (-sin r, -cos r), the same way the characters face.
const HALF = 5.2, WALL = HALF + 5.4, N = 760, LIMIT = 45, RIVALS = 5;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- the circuit ----------
// Each lap starts at the first point, heading right past the stand; half the time the whole thing is mirrored.
// words: [text, how far round, width]. room: the landmark in the middle, [x, z, radius].
const TRACKS = [
  { name: 'DUCK POND RING', look: 'park', room: [57.5, -28.5, 9], pts: [[-14, -8], [20, -8], [50, -9], [70, -17], [74, -35], [61, -48], [43, -44], [32, -33], [15, -32], [6, -44], [8, -62], [-6, -76], [-24, -71], [-32, -56], [-46, -48], [-64, -54], [-80, -46], [-83, -27], [-72, -11], [-50, -8]],
    words: [['HONK HERE', 0.09], ['SLOW DOWN', 0.165], ['DUCK HAIRPIN', 0.265], ['COW ESSES', 0.37], ['PIZZA CORNER', 0.5], ['NO NAPPING', 0.665], ['LAST BEND', 0.8], ['FULL BEANS', 0.94]] },
  { name: 'CACTUS GRAND PRIX', look: 'desert', pts: [[-14, -8], [25, -8], [58, -9], [80, -20], [86, -42], [72, -59], [51, -58], [34, -47], [16, -44], [1, -54], [-8, -70], [-25, -81], [-45, -77], [-58, -61], [-76, -46], [-83, -27], [-71, -11], [-48, -8]],
    words: [['HONK HERE', 0.09], ['HOT', 0.17], ['HOTTER', 0.27], ['MIND THE SPIKES', 0.4], ['STILL HOT', 0.55], ['NO WATER', 0.68], ['LAST BEND', 0.83], ['FULL BEANS', 0.94]] },
  { name: 'SNOWMAN LOOP', look: 'snow', pts: [[-14, -8], [20, -8], [52, -8], [76, -15], [84, -33], [70, -48], [48, -46], [30, -42], [14, -48], [8, -64], [12, -82], [0, -97], [-20, -94], [-30, -78], [-38, -60], [-56, -51], [-77, -45], [-83, -27], [-71, -11], [-46, -8]],
    words: [['HONK HERE', 0.08], ['BRR', 0.16], ['HAIRPIN', 0.24], ['YELLOW SNOW', 0.38], ['MORE BENDS', 0.5], ['COLD FEET', 0.64], ['LAST BEND', 0.82], ['FULL BEANS', 0.94]] },
  { name: 'TEATIME SPEEDWAY', look: 'dusk', pts: [[-14, -8], [30, -8], [68, -11], [90, -32], [84, -60], [58, -74], [30, -66], [12, -50], [-8, -40], [-28, -46], [-38, -64], [-56, -78], [-78, -70], [-88, -48], [-84, -24], [-64, -10], [-40, -8]],
    words: [['HONK HERE', 0.09], ['FAST BIT', 0.19], ['FASTER BIT', 0.31], ['DINNER', 0.44], ['ELBOWS OUT', 0.56], ['LIGHTS ON', 0.7], ['LAST BEND', 0.84], ['FULL BEANS', 0.94]] },
];
const LOOKS = {
  park: { ground: ['grass', 0xffffff, 0xd6e6c4], plant: () => tree('country'), bush: [0x4a7d3a, 0x5b8a3c, 0x3f6b38], sky: { top: 0x5aa7e8, bot: 0xbfe3f2 } },
  desert: { ground: ['', 0xcc9850, 0xc28c46], plant: () => cactus(), bush: [0xb98a52, 0xa87844, 0x8f9a4a], sky: { top: 0x4a96d6, bot: 0xf8dfb4 } },
  snow: { ground: ['', 0xa9b8c9, 0x9dadc0], plant: () => pine(), bush: [0xe8eef5, 0xdce5ee, 0xf4f8fc], sky: { top: 0x7fa6cf, bot: 0xe6eef5 } },
  dusk: { ground: ['grass', 0xe8c890, 0xd0b080], plant: () => tree('country'), bush: [0x6a6a3a, 0x7a5a3a, 0x5a6038], sky: { top: 0x54468c, bot: 0xf6b48c } },
};
function layout(track, flip) {
  const pts = track.pts.map(([x, z]) => [x, z]), make = k => new THREE.CatmullRomCurve3(pts.map(([x, z]) => V(x * k * flip, 0, (z + 8) * k - 8)), true, 'centripetal');
  const curve = make(LAP / make(1).getLength()); curve.arcLengthDivisions = 1200; // every circuit is the same length, so the clock is fair
  const at = curve.getSpacedPoints(N).slice(0, N), len = curve.getLength(), step = len / N, x = at.map(p => p.x), z = at.map(p => p.z);
  const tx = [], tz = [], raw = [], k = [];
  for (let i = 0; i < N; i++) { const a = (i + N - 1) % N, b = (i + 1) % N, dx = x[b] - x[a], dz = z[b] - z[a], l = Math.hypot(dx, dz); tx.push(dx / l); tz.push(dz / l); }
  for (let i = 0; i < N; i++) { const b = (i + 1) % N; raw.push((tx[i] * tz[b] - tz[i] * tx[b]) / step); } // positive bends right
  for (let i = 0; i < N; i++) { let s = 0; for (let j = -6; j <= 6; j++) s += raw[(i + j + N) % N]; k.push(s / 13); }
  return { track, flip, len, step, x, z, tx, tz, k };
}
const LAP = new THREE.CatmullRomCurve3(TRACKS[0].pts.map(([x, z]) => V(x, 0, z)), true, 'centripetal').getLength();
let P = layout(pick(TRACKS), pick([-1, 1])); // the circuit being raced
const wrap = i => ((i % N) + N) % N;
// where a distance along the lap and an offset to the right end up
function spot(s, lat, out) {
  const f = s / P.step, i = wrap(Math.floor(f)), j = (i + 1) % N, u = f - Math.floor(f);
  const tx = P.tx[i] + (P.tx[j] - P.tx[i]) * u, tz = P.tz[i] + (P.tz[j] - P.tz[i]) * u;
  out.x = P.x[i] + (P.x[j] - P.x[i]) * u - tz * lat; out.z = P.z[i] + (P.z[j] - P.z[i]) * u + tx * lat; out.r = Math.atan2(-tx, -tz);
  return out;
}
const bend = s => P.k[wrap(Math.round(s / P.step))];

// ---------- models ----------
const TYRE = 0x1b1b1e, DARK = 0x24262d;
const wheel = w => group(at(tube(0.45, 0.45, w, TYRE, MATTE, 18), 0, 0, 0, Math.PI / 2), at(tube(0.27, 0.27, w + 0.03, 0xe8e4d6, GLOSS, 12), 0, 0, 0, Math.PI / 2), at(tube(0.1, 0.1, w + 0.06, 0xffc62e, GLOSS, 8), 0, 0, 0, Math.PI / 2));
// an open-wheel racer, nose along +x, ground at y = 0
function racer(col, trim) {
  const g = group();
  g.add(shell([[-2, 0.3], [2.15, 0.3], [2.3, 0.4], [1.35, 0.62], [0.72, 0.84], [-0.62, 0.86], [-0.85, 1.28], [-1.3, 1.18], [-2.1, 0.62]], 0.94, col, PAINT, 0.09));
  g.add(at(slab(2.6, 0.12, 0.2, trim, GLOSS), 1.05, 0.7, 0, 0, 0, -0.21), at(slab(1.1, 0.16, 0.22, trim, GLOSS), -1.55, 1.0, 0, 0, 0, 0.5));
  for (const s of [-1, 1]) {
    g.add(at(slab(1.75, 0.42, 0.52, col, PAINT, 0.1), -0.5, 0.5, s * 0.72), at(slab(0.12, 0.3, 0.42, DARK), 0.38, 0.52, s * 0.72), at(slab(0.9, 0.05, 0.3, trim, GLOSS), -0.55, 0.735, s * 0.74));
    g.add(at(slab(0.62, 0.3, 0.08, trim, GLOSS), 2.15, 0.32, s * 1.14), at(slab(0.7, 0.62, 0.08, trim, GLOSS), -2.2, 1.12, s * 0.92));
    g.add(rod([1.35, 0.45, 0], [1.35, 0.45, s * 1.0], 0.05, DARK), rod([1.0, 0.5, 0], [1.35, 0.45, s * 1.0], 0.04, DARK), rod([-1.42, 0.45, 0], [-1.42, 0.45, s * 1.0], 0.06, DARK));
    g.add(at(wheel(0.56), -1.42, 0.45, s * 1.05), at(tube(0.09, 0.11, 0.5, 0xb8bcc2, PAINT, 10), -2.05, 0.62, s * 0.3, 0, 0, Math.PI / 2));
  }
  g.add(at(slab(0.52, 0.07, 2.2, col, PAINT), 2.12, 0.26, 0), at(slab(0.26, 0.06, 2.1, trim, GLOSS), 1.86, 0.38, 0), at(slab(0.5, 0.08, 1.8, col, PAINT), -2.2, 1.38, 0), at(slab(0.22, 0.07, 1.8, trim, GLOSS), -2.46, 1.5, 0), at(slab(0.3, 0.7, 0.1, DARK), -2.05, 1.0, 0));
  const hole = hoop(0.46, 0.09, DARK, MATTE, 8, 20); hole.rotation.x = Math.PI / 2; hole.scale.set(1.15, 0.95, 1); g.add(at(hole, -0.06, 0.88, 0, Math.PI / 2));
  g.add(at(tube(0.42, 0.42, 0.04, 0x101114, MATTE, 18), -0.06, 0.87, 0));
  return g;
}
const eyes = (x, y, z, r = 0.07) => [-1, 1].flatMap(s => [at(ball(r, 0xffffff, GLOSS, 10, 8), x, y, s * z), at(ball(r * 0.55, 0x15151a, GLOSS, 8, 6), x + r * 0.7, y + 0.01, s * z)]);
// who else turned up, facing +x and sitting at y = 0
const DRIVERS = [
  ['duck', 0x2f7fd0, 0xffffff, () => group(at(size(ball(0.42, 0xffd23a), 1.1, 0.9, 1), 0, 0.15, 0), at(ball(0.36, 0xffd23a, MATTE, 16, 12), 0.05, 0.72, 0), at(size(ball(0.2, 0xff8a1a), 1.3, 0.4, 1), 0.42, 0.68, 0), ...eyes(0.28, 0.86, 0.17), at(hoop(0.33, 0.05, 0x2b2f3a, MATTE, 6, 18), 0.02, 0.88, 0, Math.PI / 2))],
  ['pig', 0x3c9a4e, 0xffe27a, () => group(at(ball(0.42, 0xf29aa8), 0, 0.12, 0), at(ball(0.4, 0xf4a6b3, MATTE, 16, 12), 0.04, 0.7, 0), at(tube(0.17, 0.19, 0.16, 0xe27f92), 0.42, 0.68, 0, 0, 0, Math.PI / 2), ...eyes(0.31, 0.88, 0.17), ...[-1, 1].map(s => at(cone(0.13, 0.24, 0xe27f92, MATTE, 8), -0.02, 1.08, s * 0.24, s * 0.4, 0, 0)))],
  ['cactus', 0x8a3fb0, 0xffa53a, () => group(at(tube(0.42, 0.32, 0.4, 0xc8653a), 0, 0.12, 0), at(size(pill(0.24, 0.6, 0x4d9a4a, MATTE, 12), 1, 1, 1), 0, 0.72, 0), at(pill(0.11, 0.2, 0x4d9a4a), 0, 0.92, 0.36), at(pill(0.09, 0.2, 0x4d9a4a), 0, 0.72, 0.28, Math.PI / 2), at(pill(0.11, 0.16, 0x4d9a4a), 0, 0.82, -0.36), at(pill(0.09, 0.2, 0x4d9a4a), 0, 0.66, -0.28, Math.PI / 2), at(ball(0.15, 0xff5a8a), 0, 1.3, 0), ...eyes(0.2, 0.95, 0.1, 0.075))],
  ['egg', 0xe8e6de, 0xd2202a, () => group(at(lathe([[0, 0.98], [0.2, 0.9], [0.38, 0.62], [0.42, 0.3], [0.32, 0], [0, -0.08]], 0xf6ecd8, GLOSS, 18), 0, 0.12, 0), at(size(ball(0.3, 0xd2202a, GLOSS, 14, 8), 1.05, 0.55, 1.05), -0.02, 1, 0), at(slab(0.3, 0.05, 0.42, 0xd2202a, GLOSS), 0.27, 0.95, 0), ...eyes(0.36, 0.7, 0.13, 0.08))],
  ['cow', 0x2b2f3a, 0xff7ab0, () => group(at(ball(0.44, 0xf4f0e6), 0, 0.12, 0), at(size(ball(0.38, 0xf4f0e6, MATTE, 16, 12), 1.05, 1, 0.95), 0.05, 0.72, 0), at(size(ball(0.24, 0x2b2320), 1, 0.7, 0.8), -0.08, 0.98, 0.16), at(size(ball(0.24, 0xf0a8a8), 0.9, 0.75, 1.1), 0.36, 0.6, 0), ...eyes(0.31, 0.9, 0.17), ...[-1, 1].flatMap(s => [at(cone(0.07, 0.26, 0xd8cba8, MATTE, 8), 0, 1.13, s * 0.22, s * 0.35, 0, 0), at(size(ball(0.14, 0x2b2320), 0.6, 0.5, 1.2), 0, 0.86, s * 0.42)]))],
];
function carObject(key, col, trim, driver) {
  const o = group(), tilt = group(), body = cloneVariant('racer ' + key, 1, () => { const g = racer(col, trim); if (driver) g.add(at(driver(), -0.06, 0.84, 0), at(hoop(0.17, 0.035, DARK, MATTE, 6, 14), 0.42, 1.0, 0, 0, Math.PI / 2, 0)); return g; });
  body.rotation.y = Math.PI / 2; tilt.add(body); o.add(tilt);
  const front = [-1, 1].map(s => { const w = group(), t = cloneVariant('racer wheel', 1, () => wheel(0.46)); t.rotation.y = Math.PI / 2; w.add(t); w.position.set(s * 1.08, 0.45, -1.35); tilt.add(w); return w; });
  o.scale.setScalar(1.12);
  return { o, tilt, front };
}
// Sit any character down: hips at the seat, legs out of sight, hands forward. Also used by the hill climb.
export function seatDriver(species, tall = 1.75, room = 0.62) {
  const rig = makeCharacter(species), seat = group(), hip = Math.min(rig.legL?.position.y ?? 0.4, rig.height * 0.4), B = seated(rig);
  const wide = B ? Math.max(...B.body.map(p => Math.abs(p.x))) : 0.4, s = Math.min(tall * 0.6 / (rig.height - hip), room / wide); // everyone sits equally tall, and fits between the doors
  rig.root.scale.setScalar(s); rig.root.position.set(0, -hip * s, 0); rig.root.rotation.set(0, 0, 0); seat.add(rig.root);
  for (const l of [rig.legL, rig.legR]) if (l) l.visible = false;
  if (rig.necklace) rig.necklace.visible = false;
  const base = rig.root.getObjectByName('sits on it'); if (base) base.visible = false; // a traffic cone's square foot is wider than the car
  const { hold, gap, wheel } = steering(rig, seat); hold();
  return { seat, rig, hold, gap, wheel, top: s * (rig.height - hip) };
}

// ---------- the ground and everything on it ----------
function ribbon(a, b, lat0, lat1, y, mat, colour) {
  if (lat0 > lat1) [lat0, lat1] = [lat1, lat0];
  const pos = [], col = [], c = new THREE.Color(), e = (k, l) => [P.x[k] - P.tz[k] * l, y, P.z[k] + P.tx[k] * l];
  for (let n = a; n < b; n++) {
    const hex = colour && colour(n); if (colour && hex == null) continue;
    const i = wrap(n), j = wrap(n + 1), A = e(i, lat0), B = e(i, lat1), C = e(j, lat0), D = e(j, lat1);
    pos.push(...A, ...B, ...C, ...B, ...D, ...C); if (colour) { c.set(hex); for (let v = 0; v < 6; v++) col.push(c.r, c.g, c.b); }
  }
  const g = new THREE.BufferGeometry(), up = pos.map((_, i) => i % 3 === 1 ? 1 : 0);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(up, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  if (colour) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
}
function paint(WORDS) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const x = c.getContext('2d');
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#f6f1e2';
  WORDS.forEach((w, i) => { let s = 120; do x.font = `${s -= 4}px "Lilita One", sans-serif`; while (x.measureText(w).width > 980); x.fillText(w, 512, 64 + i * 128); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
}
function word(i, w, mat) {
  const g = new THREE.PlaneGeometry(w, w / 8 * 2.3), uv = g.attributes.uv; for (let k = 0; k < 4; k++) uv.setY(k, 1 - (i + 1 - uv.getY(k)) / 8);
  g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
}
const clearOf = (x, z, d) => { for (let i = 0; i < N; i += 3) if (Math.hypot(P.x[i] - x, P.z[i] - z) < d) return false; return true; };

function giantDuck() {
  const y = 0xffd23a, g = group(at(size(ball(3.6, y, GLOSS, 28, 18), 1.15, 0.72, 1), 0, 1.7, 0), at(ball(2.2, y, GLOSS, 26, 18), 1.9, 5, 0), at(size(ball(1.2, 0xff7a1a, GLOSS, 18, 12), 1.3, 0.42, 1.1), 4.2, 4.7, 0), at(size(cone(1.5, 2.6, y, GLOSS, 14), 1, 1, 0.8), -4, 3.4, 0, 0, 0, 0.9));
  for (const s of [-1, 1]) g.add(at(size(ball(2, y, GLOSS, 18, 12), 1.1, 0.6, 0.35), -0.5, 2.6, s * 3.2), at(ball(0.42, 0xffffff, GLOSS), 3.4, 5.7, s * 1), at(ball(0.26, 0x15151a, GLOSS), 3.72, 5.78, s * 1.05));
  return g;
}
function pizza(r) {
  const g = group(at(tube(r, r, 0.5, 0xc98a45, MATTE, 40), 0, 0.25, 0), at(tube(r * 0.9, r * 0.9, 0.1, 0xf2b63c, MATTE, 40), 0, 0.52, 0), at(hoop(r * 0.96, 0.42, 0xb87838, MATTE, 8, 40), 0, 0.45, 0, Math.PI / 2));
  for (let i = 0; i < 17; i++) { const a = i * 2.4, q = Math.sqrt((i + 0.6) / 17) * r * 0.78, x = Math.cos(a) * q, z = Math.sin(a) * q; g.add(i % 4 === 3 ? at(hoop(0.42, 0.16, 0x23262b, GLOSS, 6, 14), x, 0.62, z, Math.PI / 2) : i % 4 === 2 ? at(size(ball(0.7, 0x3d7a30), 1, 0.15, 0.55), x, 0.62, z, 0, a, 0) : at(tube(0.95, 0.95, 0.14, 0xb52e22, MATTE, 18), x, 0.6, z)); }
  return g;
}
// one stand: benches, a striped roof edge and a crowd in two halves that bounce in turn
function stand(w, crowds) {
  const g = group(), shirts = [0xd2202a, 0xffc62e, 0x3aa0e0, 0xf4efe2, 0x56b83a, 0xff7ab0, 0x8a3fb0, 0xff8a1a];
  for (let r = 0; r < 5; r++) {
    g.add(at(block(w, 0.7 + r * 0.7, 1.5, r % 2 ? 0x9aa0a8 : 0x868c95), 0, (0.7 + r * 0.7) / 2, -r * 1.5));
    for (let i = 0; i < w / 1.15 - 1; i++) { if (Math.random() < 0.12) continue; const c = crowds[(i + r) % 2], x = -w / 2 + 1 + i * 1.15 + rand(-0.12, 0.12), y = 0.7 + r * 0.7, z = -r * 1.5; c.add(at(pill(0.3, 0.4, pick(shirts), MATTE, 7), x, y + 0.45, z), at(ball(0.27, pick([0xf1c27d, 0xc68642, 0x8d5524, 0x6cc04a, 0xffdbac]), MATTE, 8, 6), x, y + 1.15, z)); if (Math.random() < 0.3) c.add(at(rod([0.2, 0, 0], [0.35, 1.1, 0], 0.03, 0xe8e4d6), x, y + 0.8, z), at(block(0.6, 0.4, 0.04, pick(shirts)), x + 0.66, y + 1.8, z)); }
  }
  for (let i = 0; i < w / 2; i++) g.add(at(block(2, 0.18, 1.1, i % 2 ? 0xd2202a : 0xf4efe2, GLOSS), -w / 2 + 1 + i * 2, 6.2, -7.4));
  for (const s of [-1, 0, 1]) g.add(at(tube(0.12, 0.12, 6.2, 0x55595f), s * (w / 2 - 0.4), 3.1, -7.4));
  return g;
}
const cactus = (s = 1) => { const t = cloneVariant('lap cactus', 3, () => { const g = group(at(pill(0.5, 2.6, 0x5c9a4a, MATTE, 12), 0, 1.8, 0)); for (const k of [-1, 1]) { const y = rand(1.4, 2.4); g.add(at(pill(0.3, 0.7, 0x5c9a4a, MATTE, 10), k * 0.75, y, 0, 0, 0, Math.PI / 2), at(pill(0.3, 1, 0x68a854, MATTE, 10), k * 1.25, y + 0.65, 0)); } g.add(at(ball(0.3, 0xe85a8a, MATTE, 10, 8), 0, 3.6, 0)); return g; }); t.scale.setScalar(s * rand(0.9, 1.3)); t.rotation.y = rand(0, 6); return t; };
const pine = () => { const t = cloneVariant('lap pine', 2, () => { const g = group(at(tube(0.2, 0.28, 1, 0x6a4c36), 0, 0.5, 0)); for (let i = 0; i < 4; i++) g.add(at(cone(1.9 - i * 0.42, 1.7, i % 2 ? 0x3f6b52 : 0x4a7a5c, MATTE, 11), 0, 1.6 + i * 1.05, 0), at(cone(1.35 - i * 0.3, 1.0, 0xf6f9fc, MATTE, 11), 0, 2.02 + i * 1.05, 0)); return g; }); t.scale.setScalar(rand(0.85, 1.25)); return t; };
const snowman = () => { const w = 0xf4f8fc, g = group(at(ball(3.4, w, MATTE, 26, 18), 0, 2.8, 0), at(ball(2.4, w, MATTE, 24, 16), 0, 7.2, 0), at(ball(1.7, w, MATTE, 22, 16), 0, 10.6, 0), at(cone(0.4, 2.2, 0xff7a1a, MATTE, 12), 2.5, 10.6, 0, 0, 0, -Math.PI / 2), at(tube(1.9, 1.9, 0.25, 0x23262b), 0, 11.9, 0), at(tube(1.25, 1.3, 1.9, 0x23262b), 0, 12.9, 0), at(hoop(1.9, 0.5, 0xd2202a, MATTE, 8, 26), 0, 9.1, 0, Math.PI / 2)); for (const s of [-1, 1]) g.add(at(ball(0.26, 0x15151a, GLOSS), 1.5, 11.1, s * 0.6), rod([0, 7.4, s * 2], [0.4, 9.2, s * 5], 0.16, 0x5a4030)); for (let i = 0; i < 3; i++) g.add(at(ball(0.26, 0x15151a, GLOSS), 2.35 - Math.abs(i - 1) * 0.15, 6.3 + i * 0.95, 0)); return g; };
const teapot = () => { const c = 0xd8573c, g = group(at(size(ball(4.2, c, GLOSS, 30, 20), 1, 0.82, 1), 0, 3.6, 0), at(size(ball(2.1, 0xf4efe2, GLOSS, 22, 12), 1, 0.4, 1), 0, 6.9, 0), at(ball(0.6, c, GLOSS), 0, 8, 0), at(tube(0.55, 1, 4.4, c, GLOSS, 16), 5, 4.6, 0, 0, 0, -0.8), at(hoop(1.9, 0.45, c, GLOSS, 10, 24), -4.6, 4, 0), at(tube(7, 5.6, 0.5, 0xf4efe2, GLOSS, 36), 0, 0.3, 0)); for (let i = 0; i < 8; i++) { const a = i * 0.785; g.add(at(ball(0.42, 0xf4efe2, GLOSS), Math.cos(a) * 4.1, 3.6, Math.sin(a) * 4.1)); } return g; };
// the biggest bits of grass that are near enough to the road to be seen
function gaps(r, n) {
  const all = []; for (let x = -92; x <= 92; x += 3) for (let z = -100; z <= -14; z += 3) { let d = 1e9; for (let i = 0; i < N; i += 4) d = Math.min(d, Math.hypot(P.x[i] - x, P.z[i] - z)); if (d > WALL + r * 0.75 && d < WALL + r + 9) all.push({ x, z, d, k: d - Math.hypot(x, z + 45) * 0.05 }); }
  const out = []; for (const p of all.sort((a, b) => b.k - a.k)) if (out.length < n && out.every(o => Math.hypot(o.x - p.x, o.z - p.z) > r * 3)) out.push(p); return out;
}
let W = null; const drop = w => w.root.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.isMesh && o.geometry !== MARK) o.geometry.dispose(); });
const MARK = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
function circuit() {
  if (W) return W;
  const T = P.track, look = LOOKS[T.look], root = group(), still = group(), crowds = [group(), group()], letters = paint(T.words.map(w => w[0])), room = gaps(8, 2), big = T.room ? { x: T.room[0] * P.flip, z: T.room[1] } : room[0] ?? { x: 0, z: -70 }, second = T.room ? { x: -11 * P.flip, z: -57 } : room[1];
  // mown stripes
  const strips = [[], []];
  for (let i = 0; i < 30; i++) strips[i % 2].push(i);
  strips.forEach((list, k) => { const h = group(), tone = look.ground[k ? 1 : 2], mat = look.ground[0] ? groundMat(look.ground[0], tone) : plastic(tone, { roughness: 0.95 }); for (const i of list) h.add(at(new THREE.Mesh(new THREE.PlaneGeometry(8, 180).rotateX(-Math.PI / 2), mat), -120 + i * 8, -0.12, -42)); bake(h); h.children[0].castShadow = false; h.children[0].receiveShadow = true; root.add(h); });
  // tarmac, lines, kerbs
  root.add(ribbon(0, N, -HALF, HALF, 0.03, groundMat('asphalt', 0xe6e6ee)));
  const paintM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1 });
  const tight = n => { for (let j = -8; j <= 8; j += 4) if (Math.abs(P.k[wrap(n + j)]) > 0.03) return true; return false; };
  for (const s of [-1, 1]) {
    root.add(ribbon(0, N, s * (HALF - 0.42), s * (HALF - 0.2), 0.05, paintM, () => 0xf2eee0));
    root.add(ribbon(0, N, s * (HALF - 0.1), s * (HALF + 1.05), 0.06, paintM, n => tight(n) ? (Math.floor(n / 3) % 2 ? 0xc81e28 : 0xd8d3c4) : null));
  }
  // the line, the grid and the words
  const sq = group(); for (let r = 0; r < 3; r++) for (let i = 0; i < 12; i++) sq.add(at(block(0.86, 0.02, 0.86, (i + r) % 2 ? 0x15161b : 0xf6f1e2), (r - 1) * 0.86, 0.06, (i - 5.5) * 0.86));
  const put = (o, s, lat, y = 0, turn = 0) => { const q = spot(s, lat, {}); o.position.set(q.x, y, q.z); o.rotation.y = q.r + turn; return o; };
  still.add(put(sq, 0, 0, 0, Math.PI / 2));
  for (let i = 0; i <= RIVALS; i++) { const g = group(at(block(3, 0.02, 0.16, 0xf6f1e2), 0, 0.055, -2.9), at(block(0.16, 0.02, 1.2, 0xf6f1e2), -1.5, 0.055, -2.3), at(block(0.16, 0.02, 1.2, 0xf6f1e2), 1.5, 0.055, -2.3)); still.add(put(g, gridS(i), gridLat(i))); }
  T.words.forEach(([, f], i) => root.add(put(word(i, i % 4 === 2 ? 8 : 7.5, letters), f * P.len, 0, 0.08)));
  // start gantry
  const ga = group(at(tube(0.22, 0.22, 7, 0x55595f), -HALF - 1.4, 3.5, 0), at(tube(0.22, 0.22, 7, 0x55595f), HALF + 1.4, 3.5, 0)); for (let i = 0; i < 14; i++) ga.add(at(block(0.98, 0.7, 0.5, i % 2 ? 0x15161b : 0xf6f1e2), (i - 6.5) * 0.98, 7, 0)); still.add(put(ga, 1.5, 0));
  // tyre walls, wherever they fit
  const spots = []; for (const s of [-1, 1]) for (let d = 0; d < P.len; d += 1.15) { const q = spot(d, s * (WALL + 0.9), {}); if (clearOf(q.x, q.z, WALL + 0.7) && Math.hypot(q.x - big.x, q.z - big.z) > 9.8 && !spots.some(o => Math.hypot(o.x - q.x, o.z - q.z) < 1)) spots.push(q); }
  const tyres = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.58, 0.58, 1, 12), new THREE.MeshStandardMaterial({ roughness: 0.8 }), spots.length), m = new THREE.Matrix4(), c = new THREE.Color();
  spots.forEach((q, i) => { tyres.setMatrixAt(i, m.makeTranslation(q.x, 0.5, q.z)); tyres.setColorAt(i, c.set([0xb81c26, 0xb81c26, 0xcfcabc, 0xcfcabc][i % 4])); }); tyres.castShadow = tyres.receiveShadow = true; root.add(tyres);
  // something enormous in the middle
  const wet = T.look === 'park', duck = bake({ park: giantDuck, desert: () => { const g = group(cactus(3.4)); g.children[0].rotation.y = 0; return g; }, snow: snowman, dusk: teapot }[T.look]()); duck.position.set(big.x, 0, big.z); duck.scale.setScalar(0.9); root.add(duck);
  if (wet) { const pond = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), groundMat('water')); pond.scale.set(8.5, 1, 7.6); pond.position.set(big.x, 0.04, big.z); pond.receiveShadow = true; root.add(pond); }
  for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283; still.add(at(blob(rand(0.35, 0.7), 0x9a958a, { detail: 1 }), big.x + Math.cos(a) * 8.8, 0.1, big.z + Math.sin(a) * 7.9)); }
  if (second) still.add(at(pizza(6.6), second.x, 0, second.z)); // and dinner
  // stands along the start straight, with the crowd in the front rows facing the track
  const st = stand(46, crowds); still.add(at(st, 8, 0, 5, 0, Math.PI, 0)); for (const k of crowds) at(k, 8, 0, 5, 0, Math.PI, 0);
  // signs lie back so they read from above
  const boards = [[42, 9, 3], [-32, 9, 5]]; for (const [n, f] of [[0, 0.22], [12, 0.38], [13, 0.56], [16, 0.72]]) for (const side of [-1, 1]) { const q = spot(f * P.len, side * (WALL + 6), {}); if (clearOf(q.x, q.z, WALL + 4.5) && Math.hypot(q.x - big.x, q.z - big.z) > 14 && (!second || Math.hypot(q.x - second.x, q.z - second.z) > 12)) { boards.push([q.x, q.z, n]); break; } }
  boards.forEach(([x, z, i]) => { const g = group(at(adSign(i, 9, 4.5), 0, 1.5, 0, -1.05), at(slab(9.4, 4.9, 0.2, DARK), 0, 1.38, -0.06, -1.05)); let i0 = 0, d = 1e9; for (let i = 0; i < N; i++) { const q = Math.hypot(P.x[i] - x, P.z[i] - z); if (q < d) { d = q; i0 = i; } } still.add(at(g, x, 0, z, 0, Math.atan2(-P.tx[i0], -P.tz[i0]), 0)); });
  let n = 0; for (let i = 0; i < 700 && n < 74; i++) { const x = rand(-104, 100), z = rand(-96, 14); if (!clearOf(x, z, WALL + 4) || Math.hypot(x - big.x, z - big.z) < 13 || (second && Math.hypot(x - second.x, z - second.z) < 11) || boards.some(b => Math.hypot(x - b[0], z - b[1]) < 7) || z > 1) continue; n++; still.add(at(n % 4 ? look.plant() : blob(rand(1, 1.8), pick(look.bush)), x, 0, z)); }
  let herd = 0; for (let i = 0; i < 300 && herd < 8; i++) { const x = rand(-90, 90), z = rand(-90, -14); if (!clearOf(x, z, WALL + 2) || Math.hypot(x - big.x, z - big.z) < 12 || (second && Math.hypot(x - second.x, z - second.z) < 9)) continue; herd++; const k = cow(); k.position.set(x, 0, z); k.rotation.y = rand(0, 6); k.scale.multiplyScalar(1.5); still.add(k); }
  bake(still); for (const o of still.children) if (o.isMesh) o.receiveShadow = true;
  root.add(still); for (const k of crowds) { bake(k); root.add(k); }
  // start lights
  const lamps = [0, 1, 2].map(i => { const l = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 10), new THREE.MeshBasicMaterial({ color: 0x3a1010 })); root.add(put(l, 1.0, (i - 1) * 1.7, 7.6)); return l; });
  // rubber on the road, one buffer that goes round and round
  const marks = new THREE.InstancedMesh(MARK, new THREE.MeshBasicMaterial({ color: 0x101014, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), 1500);
  marks.frustumCulled = false; marks.renderOrder = 1; root.add(marks);
  // things to run over
  const bits = { cone: new THREE.InstancedMesh(bake(group(at(cone(0.34, 0.95, 0xff7a1a, MATTE, 14), 0, 0.5, 0), at(tube(0.2, 0.25, 0.2, 0xf6f1e2, MATTE, 14), 0, 0.5, 0), at(slab(0.8, 0.08, 0.8, 0xff7a1a), 0, 0.04, 0))).children[0].geometry, MATTE, 16), bale: new THREE.InstancedMesh(bake(group(at(slab(1.7, 0.95, 1, 0xdcb25a, MATTE, 0.08), 0, 0.48, 0), at(block(0.1, 0.98, 1.04, 0xb23a2a), -0.45, 0.48, 0), at(block(0.1, 0.98, 1.04, 0xb23a2a), 0.45, 0.48, 0))).children[0].geometry, MATTE, 14) };
  for (const b of Object.values(bits)) { b.frustumCulled = false; b.castShadow = true; root.add(b); }
  return W = { root, crowds, duck, lamps, marks, bits };
}
const gridS = i => -4 - i * 5.2, gridLat = i => i % 2 ? 2.3 : -2.3;

// ---------- the race ----------
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = V(), _p = V(), _e = new THREE.Euler(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const PLACE = ['1st', '2nd', '3rd', '4th', '5th', '6th'], PAY = [[2500, 10], [1800, 7], [1300, 5], [900, 3], [700, 2], [500, 1]];

let raced = false;
function create(ctx) {
  if (raced) { const old = W; P = layout(pick(TRACKS.filter(t => t !== P.track)), pick([-1, 1])); W = null; if (old) drop(old); } raced = true; Object.assign(SKY, LOOKS[P.track.look].sky); // a different circuit every time
  document.getElementById('miniTitle').textContent = P.track.name;
  const { root, base, player, held, hud, bar } = ctx, w = circuit(), home = player.pos.clone();
  root.add(w.root); panel('left:auto;right:20px;transform:none'); G.scene.fog.color.set(SKY.bot);
  let mark = 0; for (let i = 0; i < w.marks.count; i++) w.marks.setMatrixAt(i, ZERO); w.marks.instanceMatrix.needsUpdate = true;

  // you, at the back of the grid
  const me = { ...carObject('you', 0xffc62e, 0xd2202a), x: 0, z: 0, r: 0, w: 0, vf: 0, vl: 0, i: 0, s: gridS(RIVALS), lat: gridLat(RIVALS), spin: 0, spinV: 0, hop: 0, hopV: 0, lx: null };
  const { seat, rig, hold, gap } = seatDriver(player.species, 2, 0.5); seat.position.set(0, 0.8, 0.12); me.tilt.add(seat); root.add(me.o);
  Object.assign(me, spot(me.s, me.lat, {})); me.i = wrap(Math.round(me.s / P.step)); me.prev = me.i;
  const flames = [-1, 1].map(s => { const f = new THREE.Mesh(FLAME, FIRE); f.position.set(s * 0.3, 0.62, 2.7); f.visible = false; me.tilt.add(f); return f; });

  const order = [0, 1, 2, 3, 4].sort(() => Math.random() - 0.5);
  const rivals = order.map((d, i) => {
    const [name, col, trim, driver] = DRIVERS[d], c = { ...carObject(name, col, trim, driver), s: gridS(i), lat: gridLat(i), lane: gridLat(i), latV: 0, v: 0, spin: 0, spinV: 0, hop: 0, hopV: 0, skill: 1.0 - i * 0.022 + rand(-0.015, 0.015), t: rand(0, 9), silly: Math.random() < 0.45 ? rand(0.25, 0.8) * P.len : 1e9, name };
    root.add(c.o); return c;
  });

  // cones and bales stand on the corners until somebody finds them
  const bits = [];
  const lay = (kind, list) => { const mesh = w.bits[kind]; for (let i = 0; i < mesh.count; i++) { const a = list[i]; if (!a) { mesh.setMatrixAt(i, ZERO); continue; } const q = spot(a[0], a[1], {}); bits.push({ mesh, i, x: q.x, y: 0, z: q.z, r: q.r + (a[2] ?? 0), a: 0, vx: 0, vy: 0, vz: 0, w: 0, live: false, hit: false }); } mesh.instanceMatrix.needsUpdate = true; };
  const apex = []; for (let i = 0; i < N; i += 4) { const k = P.k[i]; if (Math.abs(k) > 0.055 && Math.abs(k) >= Math.abs(P.k[wrap(i - 6)]) && Math.abs(k) >= Math.abs(P.k[wrap(i + 6)]) && (!apex.length || i - apex.at(-1).i > 40)) apex.push({ i, side: Math.sign(k) }); }
  lay('cone', apex.slice(0, 5).flatMap(a => [-1, 0, 1].map(j => [a.i * P.step + j * 2.2, a.side * (HALF + 0.75)])));
  lay('bale', apex.slice(0, 7).flatMap(a => [0, 1].map(j => [a.i * P.step + 7 + j * 2, -a.side * (HALF + 2.6)])));
  const drawBit = b => { _m.compose(_p.set(b.x, b.y, b.z), _q.setFromEuler(_e.set(b.a, b.r, 0)), _s.set(1, 1, 1)); b.mesh.setMatrixAt(b.i, _m); b.mesh.instanceMatrix.needsUpdate = true; };
  bits.forEach(drawBit);

  const world = (x, y, z) => V(base.x + x, base.y + y, base.z + z);
  const skid = (x0, z0, x1, z1, wide) => {
    const l = Math.hypot(x1 - x0, z1 - z0); if (l > 4 || l < 0.02) return;
    _m.compose(_p.set((x0 + x1) / 2, 0.075, (z0 + z1) / 2), _q.setFromEuler(_e.set(0, Math.atan2(x1 - x0, z1 - z0), 0)), _s.set(wide, 1, l + 0.08)); w.marks.setMatrixAt(mark, _m); mark = (mark + 1) % w.marks.count; w.marks.instanceMatrix.needsUpdate = true;
  };
  // rubber from both back tyres while a car slides
  const trail = (c, on) => {
    const cs = Math.cos(c.face), sn = Math.sin(c.face), bx = c.x + sn * 1.6, bz = c.z + cs * 1.6, a = [bx + cs * 1.15, bz - sn * 1.15, bx - cs * 1.15, bz + sn * 1.15];
    if (on && c.last) { skid(c.last[0], c.last[1], a[0], a[1], 0.42); skid(c.last[2], c.last[3], a[2], a[3], 0.42); }
    (c.last ??= [])[0] = a[0]; c.last[1] = a[1]; c.last[2] = a[2]; c.last[3] = a[3]; if (!on) c.last = null;
  };

  let phase = 'grid', t = 0, race = 0, lit = 0, boost = 1, boosting = false, bumps = 0, place = RIVALS + 1, end = 0, slide = 0, noise = 0, camR = me.r, grassy = false, wrong = 0, bobV = 0, turned = 0, bob = 0, lean = 0;
  const game = { done: null, update, dispose, debug: { rig, gap, me, rivals, get P() { return P; }, spot, get phase() { return phase; }, get race() { return race; }, get place() { return place; }, get boost() { return boost; } } };

  function bump(c, dx, dz, d) {
    // push apart, trade speed, and send the lighter argument spinning
    const nx = dx / d, nz = dz / d, sn = Math.sin(me.r), cs = Math.cos(me.r), over = 2.35 - d;
    const mvx = -sn * me.vf + cs * me.vl, mvz = -cs * me.vf - sn * me.vl, q = spot(c.s, c.lat, {}), rvx = -Math.sin(q.r) * c.v, rvz = -Math.cos(q.r) * c.v;
    const hit = (mvx - rvx) * nx + (mvz - rvz) * nz; me.x -= nx * over * 0.6; me.z -= nz * over * 0.6;
    const rx = Math.cos(q.r), rz = -Math.sin(q.r), side = nx * rx + nz * rz, ahead = -(nx * Math.sin(q.r) + nz * Math.cos(q.r)); c.lat += side * over * 0.5; c.s += ahead * over * 0.4;
    if (hit <= 0.4) return;
    const px = mvx - nx * hit * 0.75, pz = mvz - nz * hit * 0.75; me.vf = -(px * sn + pz * cs); me.vl = px * cs - pz * sn;
    c.latV += side * hit * 0.9; c.v = Math.max(3, c.v + ahead * hit * 0.55);
    if (noise > 0) return; noise = 0.35; bumps++;
    const at = world((me.x + q.x) / 2 + nx * 0.2, 1, (me.z + q.z) / 2);
    sparks(at, 10); sfx.crunch(); pick([sfx.honk, sfx.quack, sfx.moo])(); G.camShake = Math.max(G.camShake, clamp(hit * 0.05, 0.25, 0.7));
    if (hit > 4) { impactStar(at.setY(base.y + 2.5), 1.8); c.spinV = (side >= 0 ? -1 : 1) * rand(9, 13); c.hopV = 5; me.hopV = 2.5; popup(at, pick(['SORRY', 'BONK', 'INSURANCE!', 'MY LANE', 'OOPS', 'HE STARTED IT']), 'big'); }
  }

  function driveMe(dt) {
    const go = phase === 'race', k = c => go && held(c) ? 1 : 0;
    const gas = phase === 'end' ? (me.vf > 9 ? 0 : 0.5) : k('ArrowUp'), brake = k('ArrowDown'); let steer = k('ArrowLeft') - k('ArrowRight');
    if (phase === 'end') { const q = spot(me.s + 9, 0, {}); let d = Math.atan2(-(q.x - me.x), -(q.z - me.z)) - me.r; d = Math.atan2(Math.sin(d), Math.cos(d)); steer = clamp(d * 3, -1, 1); }
    const off = Math.abs(me.lat) > HALF + 1.05, kerb = !off && Math.abs(me.lat) > HALF - 0.6 && Math.abs(P.k[me.i]) > 0.03;
    boosting = !!k(' ') && boost > 0.02 && me.vf > 2; if (boosting) boost = Math.max(0, boost - dt * 0.42);
    const top = boosting ? 35 : 25.5;
    if (gas || boosting) me.vf += Math.max(0, 1 - me.vf / top) * (boosting ? 46 : 21) * dt; else me.vf -= me.vf * 0.5 * dt;
    if (brake) me.vf += me.vf > 0.5 ? -34 * dt : (me.vf > -8 ? -14 * dt : 0);
    if (me.vf > top) me.vf -= (me.vf - top) * 1.6 * dt;
    if (off && me.vf > 10 && !boosting) me.vf -= (me.vf - 10) * 2.6 * dt; else if (off && me.vf > 17) me.vf -= (me.vf - 17) * 2 * dt;
    const want = steer * 2.75 * clamp(me.vf / 7, -1, 1) * (1 - 0.22 * clamp(me.vf / 32, 0, 1)) * (brake && me.vf > 6 ? 1.25 : 1); me.w += (want - me.w) * (1 - Math.exp(-10 * dt));
    const turn = me.w * dt; me.r += turn;
    // turning leaves the old momentum behind as sideways slip; the tyres then argue it back
    const f = me.vf, l = me.vl, cs = Math.cos(turn), sn = Math.sin(turn); me.vf = f * cs - l * sn; me.vl = l * cs + f * sn;
    const grip = off ? 2.4 : brake && me.vf > 6 ? 2.6 : boosting ? 3.6 : 5.6, lost = me.vl * (1 - Math.exp(-grip * dt)); me.vl -= lost; me.vf += Math.abs(lost) * 0.42 * Math.sign(me.vf || 1);
    const sr = Math.sin(me.r), cr = Math.cos(me.r); me.x += (-sr * me.vf + cr * me.vl) * dt; me.z += (-cr * me.vf - sr * me.vl) * dt;
    // where on the lap is that?
    let best = 1e9, bi = me.i; for (let j = -14; j <= 14; j++) { const i = wrap(me.i + j), d = (P.x[i] - me.x) ** 2 + (P.z[i] - me.z) ** 2; if (d < best) { best = d; bi = i; } }
    let di = bi - me.i; if (di > N / 2) di -= N; if (di < -N / 2) di += N; me.i = bi; me.s += di * P.step; me.lat = (me.x - P.x[bi]) * -P.tz[bi] + (me.z - P.z[bi]) * P.tx[bi];
    if (Math.abs(me.lat) > WALL) { // tyre wall: springy
      const s = Math.sign(me.lat), nx = -P.tz[bi] * s, nz = P.tx[bi] * s, over = Math.abs(me.lat) - WALL, vx = -sr * me.vf + cr * me.vl, vz = -cr * me.vf - sr * me.vl, hit = vx * nx + vz * nz; me.x -= nx * over; me.z -= nz * over; me.lat = s * WALL;
      if (hit > 0) { const px = vx - nx * hit * 1.45, pz = vz - nz * hit * 1.45; me.vf = -(px * sr + pz * cr); me.vl = px * cr - pz * sr; if (hit > 3 && noise <= 0) { noise = 0.3; sfx.thud(); sfx.crunch(); me.hopV = 3; G.camShake = Math.max(G.camShake, 0.4); burst(world(me.x + nx * 1.6, 0.8, me.z + nz * 1.6), { count: 10, color: [0xd2202a, 0xf4efe2, TYRE], speed: 5, size: 0.18, life: 0.7 }); } }
    }
    const slipping = Math.abs(me.vl) > 2.9 && me.vf > 5; slide = slipping ? slide + dt : Math.max(0, slide - dt * 3);
    if (slipping && !off && go) boost = Math.min(1, boost + dt * 0.2);
    me.face = me.r; trail(me, (slipping || (brake && me.vf > 8) || (go && race < 0.7 && gas)) && !off);
    const sp = Math.abs(me.vf); noise -= dt;
    if (slipping && Math.random() < dt * 30) dust(world(me.x + sr * 1.7, 0.3, me.z + cr * 1.7), 1, off ? 0x8a7a4a : 0xe4e2dc, 1.4, 0.5);
    if (slide > 0.22 && noise <= 0) { noise = 0.42; sfx.screech(); }
    if (off && sp > 4) { if (Math.random() < dt * 34) burst(world(me.x + sr * 1.5, 0.3, me.z + cr * 1.5), { count: 2, color: [0x5b8a3c, 0x7a5a34], speed: 3, up: 3, size: 0.12, life: 0.6 }); if (noise <= 0) { noise = 0.5; sfx.rumble(0.5); } }
    if (kerb && sp > 6) { me.hop = Math.max(me.hop, Math.random() * 0.07); if (noise <= 0) { noise = 0.12; sfx.step(1); } }
    grassy = off;
    if (boosting && !flames[0].visible) { sfx.dash(); sfx.boom(); G.camShake = Math.max(G.camShake, 0.25); }
    flames.forEach(f => { f.visible = boosting; f.scale.set(1, 1, rand(0.8, 1.5)); });
    if (boosting) { G.speedlines = 0.12; if (Math.random() < dt * 40) burst(world(me.x + sr * 3, 0.7, me.z + cr * 3), { count: 1, color: [0xffc62e, 0xff7a1a], glowy: true, speed: 0.8, up: 0.4, gravity: 0, size: 0.17, life: 0.35 }); }
    // going the wrong way
    const along = -sr * P.tx[bi] - cr * P.tz[bi]; wrong = go && along < -0.4 && me.vf > 3 ? wrong + dt : 0; if (wrong > 0.8) { wrong = -1.5; toast('OTHER WAY', 1.2); sfx.honk(); }
    // body: roll into the slide, squat under power
    lean += (clamp(me.vl * 0.02, -0.16, 0.16) - lean) * (1 - Math.exp(-9 * dt)); me.steer = steer; me.gas = gas;
  }

  const _qq = {};
  function driveRival(c, i, dt) {
    c.t += dt; const go = phase !== 'grid';
    // brake for what is coming, then get on with it
    let k = 0; for (let d = 0; d <= 14; d += 3.5) k = Math.max(k, Math.abs(bend(c.s + d))); const gap = c.s - me.s, band = gap > 0 ? 1 - Math.min(0.1, gap * 0.0028) : 1 + Math.min(0.09, -gap * 0.004);
    const want = go ? Math.min(25.8, Math.sqrt(21 / Math.max(k, 0.001))) * c.skill * band * (c.spinV ? 0.35 : 1) : 0;
    c.v += clamp(want - c.v, -30 * dt, 13.5 * dt); c.s += c.v * dt;
    if (c.s > c.silly && phase === 'race') { c.silly = 1e9; c.spinV = 12 * (Math.random() < 0.5 ? -1 : 1); c.hopV = 4; const q = spot(c.s, c.lat, _qq); smoke(world(q.x, 1, q.z), 6); if (gap > -7 && gap < 26) { popup(world(q.x, 2.5, q.z), pick(['BANANA', 'WASP IN CAR', 'SNEEZED', 'DROPPED SANDWICH']), ''); sfx.screech(); } }
    // cut to the inside of a bend, wander on the straights, go round slower cars
    const ahead = bend(c.s + 8); let aim = clamp(ahead * 60, -3.2, 3.2) + Math.sin(c.t * 0.5 + i * 2) * 1.2 + (i - 2) * 0.55;
    for (const o of rivals) if (o !== c) { const g = o.s - c.s, l = o.lat - c.lat; if (g > -1 && g < 9 && Math.abs(l) < 2.7) aim = o.lat + (l > 0 ? -3.2 : 3.2); if (Math.abs(g) < 4.9 && Math.abs(l) < 2.5) { c.latV -= Math.sign(l || i - 2.5) * 16 * dt; if (g > 0 && c.v > o.v - 1) c.v -= 30 * dt; } }
    { const g = me.s - c.s, l = me.lat - c.lat; if (g > 1 && g < 7 && Math.abs(l) < 2.4) aim = me.lat + (l > 0 ? -3 : 3); }
    c.latV += (clamp(aim, -HALF + 1, HALF - 1) - c.lat) * 3.2 * dt; c.latV *= Math.exp(-3.4 * dt); c.lat = clamp(c.lat + c.latV * dt, -WALL + 1, WALL - 1);
    if (c.spinV) { c.spin += c.spinV * dt; if (Math.abs(c.spin) > Math.PI * 2) { c.spin = c.spinV = 0; } }
    const q = spot(c.s, c.lat, _qq), kk = bend(c.s + 3), drift = clamp(-kk * c.v * 0.42, -0.6, 0.6); c.drift = (c.drift ?? 0) + (drift - (c.drift ?? 0)) * (1 - Math.exp(-6 * dt));
    c.x = q.x; c.z = q.z; c.r = q.r; c.face = q.r + c.drift + c.spin - Math.atan2(c.latV, Math.max(6, c.v)) * 0.8;
    const sliding = Math.abs(c.drift) > 0.27 || c.spinV; trail(c, sliding && Math.abs(c.lat) < HALF + 1);
    if (sliding && Math.random() < dt * 11) dust(world(c.x + Math.sin(c.face) * 1.7, 0.3, c.z + Math.cos(c.face) * 1.7), 1, 0xe4e2dc, 1.2, 0.42);
    if (Math.abs(c.x - me.x) < 6 && Math.abs(c.z - me.z) < 6) { // two circles each, nose and tail
      let d = 9, nx = 0, nz = 0; for (const a of [-1.2, 1.2]) for (const b of [-1.2, 1.2]) { const dx = c.x - Math.sin(c.r) * a - me.x + Math.sin(me.r) * b, dz = c.z - Math.cos(c.r) * a - me.z + Math.cos(me.r) * b, l = Math.hypot(dx, dz); if (l < d) { d = l; nx = dx; nz = dz; } }
      if (d < 2.35 && d > 0.01) bump(c, nx, nz, d);
    }
    place1(c, dt, -kk * 3);
  }
  // put a car where its numbers say it is
  function place1(c, dt, steer) {
    c.hopV -= 26 * dt; c.hop += c.hopV * dt; if (c.hop < 0) { c.hop = 0; c.hopV = 0; }
    c.o.position.set(c.x, 0.03 + c.hop, c.z); c.o.rotation.y = c.face;
    for (const f of c.front) f.rotation.y += (clamp(steer, -0.55, 0.55) - f.rotation.y) * Math.min(1, dt * 14);
  }

  function update(dt, camera, real) {
    t += dt;
    if (phase === 'grid') {
      const n = Math.floor((t - 0.7) / 0.6); while (lit <= n && lit < 3) { w.lamps[lit].material.color.set(0xff3020); sfx.ding(); lit++; }
      if (t > 2.65) { phase = 'race'; for (const l of w.lamps) l.material.color.set(0x40ff50); toast('GO!', 0.9); sfx.bigHorn(); sfx.kick(); }
    } else if (phase === 'race') {
      race += dt; place = 1 + rivals.filter(c => c.s > me.s).length;
      if (me.s >= P.len) finish(); else if (race >= LIMIT) { const f = clamp(me.s / P.len, 0, 1); game.done = { won: false, points: Math.round(f * 40) * 10, coins: 0, text: 'YOU RAN OUT OF TIME' }; }
    } else if ((end += real) > 1.9) { const [points, coins] = PAY[place - 1]; game.done = { won: place <= 3, points, coins, text: place === 1 ? 'YOU WON THE RACE' : place <= 3 ? `${PLACE[place - 1]} PLACE, ON THE PODIUM` : place === 6 ? 'YOU CAME LAST' : `${PLACE[place - 1]} PLACE` }; }
    driveMe(dt); place1(me, dt, me.steer * 0.5); sfx.race(phase === 'grid' ? (held('ArrowUp') ? 0.35 : 0.02) : Math.abs(me.vf) / 36, me.gas > 0.1 || held('ArrowUp') || boosting ? 1 : 0.1); me.tilt.rotation.set(clamp(me.gas * 0.04 + (boosting ? 0.07 : 0) - (held('ArrowDown') ? 0.05 : 0), -0.1, 0.12), 0, lean);
    rivals.forEach((c, i) => { driveRival(c, i, dt); c.tilt.rotation.z = -c.drift * 0.2; });
    // the driver leans into it and looks where they are going
    bobV += (-bob * 130 - bobV * 9) * dt + me.hopV * dt * 2; bob += bobV * dt; seat.rotation.z += (me.steer * 0.2 - seat.rotation.z) * Math.min(1, dt * 9); seat.rotation.x = -me.gas * 0.02 + bob * 0.4; if (rig.head) rig.head.rotation.y = me.steer * 0.35;
    turned += (me.steer * 0.8 - turned) * Math.min(1, dt * 10); hold(turned);
    rig.tails?.forEach((q, i) => { q.rotation.x = -0.6 - me.vf * 0.03 + Math.sin(t * 19 + i) * 0.25; });
    // cones and bales
    for (const b of bits) {
      if (!b.hit) for (const c of [me, ...rivals]) { if (Math.abs(c.x - b.x) > 1.9 || Math.abs(c.z - b.z) > 1.9 || Math.hypot(c.x - b.x, c.z - b.z) > 1.75) continue; const v = c === me ? me.vf : c.v; b.hit = b.live = true; b.vx = -Math.sin(c.r) * v * 0.8 + rand(-3, 3); b.vz = -Math.cos(c.r) * v * 0.8 + rand(-3, 3); b.vy = rand(5, 9); b.w = rand(-12, 12); if (c === me) { me.vf *= b.mesh === w.bits.bale ? 0.86 : 0.96; sfx.kick(); G.camShake = Math.max(G.camShake, 0.2); } if (b.mesh === w.bits.bale) burst(world(b.x, 0.8, b.z), { count: 16, color: [0xdcb25a, 0xc99a3c, 0xf0d080], speed: 6, up: 4, size: 0.12, life: 0.9 }); break; }
      if (b.live) { b.vy -= 24 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.a += b.w * dt; b.r += b.w * 0.4 * dt; if (b.y < 0) { b.y = 0; b.vy *= -0.4; b.vx *= 0.6; b.vz *= 0.6; b.w *= 0.5; if (Math.abs(b.vy) < 1) { b.live = false; b.a = b.mesh === w.bits.cone ? Math.PI / 2 : 0; b.y = b.mesh === w.bits.cone ? 0.3 : 0; } } drawBit(b); }
    }
    w.crowds.forEach((c, i) => { c.position.y = Math.max(0, Math.sin(t * 9 + i * Math.PI)) * 0.35; }); w.duck.rotation.y = t * 0.35; w.duck.position.y = Math.sin(t * 1.6) * 0.18;

    // camera: high above, turning lazily with the car, further back when it is going fast
    let d = me.r - camR; d = Math.atan2(Math.sin(d), Math.cos(d)); camR += d * (1 - Math.exp(-(phase === 'end' ? 1 : 2.6) * real));
    const intro = phase === 'grid' ? Math.max(0, 1 - t / 1.9) ** 2 : 0, fx = -Math.sin(camR), fz = -Math.cos(camR), fast = clamp(me.vf / 35, 0, 1), high = 29 + fast * 7 + intro * 46 + end * 3, j = Math.min(1.2, G.camShake) ** 2 * 0.7;
    LOOK.x += (me.x + fx * (6 + fast * 6) - LOOK.x) * (t <= dt * 2 ? 1 : 1 - Math.exp(-9 * real)); LOOK.z += (me.z + fz * (6 + fast * 6) - LOOK.z) * (t <= dt * 2 ? 1 : 1 - Math.exp(-9 * real));
    camera.position.set(base.x + LOOK.x - fx * high * 0.36 + rand(-j, j), base.y + high, base.z + LOOK.z - fz * high * 0.36 + rand(-j, j));
    camera.up.set(fx, 0, fz); camera.lookAt(base.x + LOOK.x, base.y, base.z + LOOK.z); camera.fov += ((boosting ? 54 : 46) - camera.fov) * (1 - Math.exp(-5 * real)); camera.updateProjectionMatrix();
    player.pos.x = Math.round(base.x + LOOK.x); player.pos.z = Math.round(base.z + Math.min(0, LOOK.z)); // the sun follows the player, so shadows do too

    const blocks = Math.ceil(boost * 5 - 0.05);
    hud(`<span style="font:400 34px 'Lilita One';color:${place === 1 ? '#ffc62e' : '#fff6dc'}">${PLACE[place - 1]}</span> of 6 &nbsp; ${Math.max(0, Math.ceil(LIMIT - race))}s &nbsp; Boost <span style="letter-spacing:2px;color:#ff9a3a">${'■'.repeat(blocks)}${'□'.repeat(5 - blocks)}</span>`);
    bar(clamp(me.s / P.len, 0, 1));
  }
  function finish() {
    phase = 'end'; place = 1 + rivals.filter(c => c.s > me.s).length; toast(place === 1 ? 'FIRST!' : place <= 3 ? `${PLACE[place - 1].toUpperCase()}!` : pick(['CHEQUERED FLAG', 'NEARLY', 'IT IS OVER']), 1.6); sfx.bigHorn(); if (place <= 3) sfx.jingle(); me.hopV = 5;
    for (const s of [-1, 1]) burst(world(P.x[0], 3, P.z[0] + s * 6), { count: place <= 3 ? 50 : 14, color: [0xffe27a, 0xff5a8a, 0x3aa0e0, 0xffffff], speed: 8, up: 7, size: 0.2, life: 1.6, gravity: -9 });
  }
  function dispose() { panel(''); player.pos.copy(home); G.camera.up.set(0, 1, 0); root.remove(w.root); for (const l of w.lamps) l.material.color.set(0x3a1010); }
  LOOK.set(me.x, 0, me.z);
  return game;
}
const panel = css => { document.getElementById('mini').style.cssText = css; }; // the readout moves out of the way of the road ahead
const LOOK = V(), FLAME = new THREE.ConeGeometry(0.2, 1.3, 10).rotateX(Math.PI / 2), FIRE = glow(0xffa02e);
const SKY = { top: 0x5aa7e8, bot: 0xbfe3f2, near: 120, far: 320 };

export default {
  id: 'lap', title: 'LAP OF HONOUR', color: 0x2f7fd0, sky: SKY,
  goal: 'Race one lap and finish in the top three.',
  controls: [['↑', 'go'], ['↓', 'brake'], ['← →', 'steer'], ['Space', 'boost']],
  warm() { const g = group(carObject('you', 0xffc62e, 0xd2202a).o, new THREE.Mesh(FLAME, FIRE)); for (const [n, c, t, d] of DRIVERS) g.add(carObject(n, c, t, d).o); g.add(circuit().root); return g; },
  create,
};
