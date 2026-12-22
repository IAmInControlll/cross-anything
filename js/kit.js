import * as THREE from 'three';
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { rand } from './game.js';
import { bake, tint } from './bake.js';

// The box of bricks every model is built from. Colour lives in the vertices, so any number of
// differently coloured parts share one of these few materials and bake down to one mesh each.
export const MATTE = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
export const GLOSS = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 });
export const PAINT = new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 0.38, roughness: 0.4, clearcoat: 0.7, clearcoatRoughness: 0.2 });
export const GLASS = new THREE.MeshPhysicalMaterial({ color: 0x1c2630, metalness: 0.2, roughness: 0.08, clearcoat: 1 });
export const PANE = new THREE.MeshStandardMaterial({ color: 0x35505f, roughness: 0.15, metalness: 0.2, emissive: 0xffc870, emissiveIntensity: 0.05 });
export const LAMP = new THREE.MeshBasicMaterial({ vertexColors: true });

const mesh = (geo, c, mat) => new THREE.Mesh(mat.vertexColors ? tint(geo, c) : geo, mat);
export const at = (o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); if (rx || ry || rz) o.rotation.set(rx, ry, rz); return o; };
export const size = (o, x, y, z) => { o.scale.set(x, y, z); return o; };
export const group = (...kids) => { const g = new THREE.Group(); if (kids.length) g.add(...kids); return g; };
export const ball = (r, c, mat = MATTE, w = 12, h = 9) => mesh(new THREE.SphereGeometry(r, w, h), c, mat);
export const tube = (r1, r2, h, c, mat = MATTE, s = 14) => mesh(new THREE.CylinderGeometry(r1, r2, h, s), c, mat);
export const block = (x, y, z, c, mat = MATTE) => mesh(new THREE.BoxGeometry(x, y, z), c, mat);
export const pill = (r, len, c, mat = MATTE, w = 10) => mesh(new THREE.CapsuleGeometry(r, len, 3, w), c, mat);
export const cone = (r, h, c, mat = MATTE, s = 12) => mesh(new THREE.ConeGeometry(r, h, s), c, mat);
export const hoop = (r, t, c, mat = MATTE, a = 8, b = 22, arc = Math.PI * 2) => mesh(new THREE.TorusGeometry(r, t, a, b, arc), c, mat);
export const lathe = (pts, c, mat = MATTE, s = 16) => mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), s), c, mat);
export const disc = (r, c, mat = MATTE, s = 12) => mesh(new THREE.CircleGeometry(r, s), c, mat); // faces +z
export const tread = (r, w, c, s = 13) => mesh(new THREE.CylinderGeometry(r, r, w, s, 1, true).rotateX(Math.PI / 2), c, MATTE);
export const gem = (r, c, mat = GLOSS) => mesh(new THREE.OctahedronGeometry(r, 0), c, mat);
// bake, then drop the empty groups left behind
export function weld(root) {
  bake(root);
  for (const c of [...root.children]) { let solid = false; c.traverse(o => { solid ||= o.isMesh; }); if (!solid) root.remove(c); }
  return root;
}
// a bar from one point to another
export function rod(a, b, r, c, mat = MATTE, s = 6) {
  const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), m = tube(r, r, d.length(), c, mat, s);
  m.position.set(...a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
}

// a closed outline with its corners rounded off
function outline(pts, r) {
  const s = new THREE.Shape(), n = pts.length, v = pts.map(p => new THREE.Vector2(...p));
  v.forEach((b, i) => {
    const a = v[(i + n - 1) % n], c = v[(i + 1) % n], k = Math.min(r, a.distanceTo(b) * 0.45, c.distanceTo(b) * 0.45);
    const p = a.clone().sub(b).setLength(k).add(b), q = c.clone().sub(b).setLength(k).add(b);
    i ? s.lineTo(p.x, p.y) : s.moveTo(p.x, p.y);
    if (k > 0.01) s.quadraticCurveTo(b.x, b.y, q.x, q.y);
  });
  s.closePath();
  return s;
}
// extrude a side profile (points in x, y) to a body `width` wide, centred on z, smooth round the edges
export function shell(pts, width, c, mat = PAINT, bevel = 0.06, round = 0.14) {
  const geo = new THREE.ExtrudeGeometry(outline(pts, round), { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 2 });
  geo.translate(0, 0, -(width - bevel * 2) / 2);
  return mesh(toCreasedNormals(geo, bevel > 0.05 ? 0.85 : 0.75), c, mat);
}
// a box with its edges softened
export const slab = (x, y, z, c, mat = MATTE, b = 0.04) => {
  const w = x / 2 - b, h = y / 2 - b;
  return shell([[-w, -h], [w, -h], [w, h], [-w, h]], z, c, mat, b, 0);
};
// a lumpy round thing, darker underneath: leaves, bushes, boulders
export function blob(r, c, { flat = 0.85, lump = 0.08, detail = 2, under = 0.6 } = {}, mat = MATTE) {
  const raw = new THREE.IcosahedronGeometry(r, detail); raw.deleteAttribute('uv'); raw.deleteAttribute('normal');
  const g = mergeVertices(raw), p = g.attributes.position, a = rand(0, 9);
  tint(g, c); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.count * 2), 2));
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + lump * (Math.sin(x / r * 4 + a) + Math.sin(y / r * 5 + a * 2) + Math.sin(z / r * 4.5 + a * 3));
    const s = under + (1.1 - under) * (y / r + 1) / 2, q = g.attributes.color;
    p.setXYZ(i, x * k, y * k * flat, z * k); q.setXYZ(i, q.getX(i) * s, q.getY(i) * s, q.getZ(i) * s);
  }
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}

// ---------------- Signs: every made-up business, painted onto one shared sheet ----------------
export const ADS = [
  ['LANE JUICE', 'now with real lanes', '#c23238', '#fff6dc'], ['HONK AIRLINES', 'mostly on the ground', '#24406b', '#ffc94a'], ['FROG INSURANCE', 'call us when you get squashed', '#47782f', '#fff6dc'], ['DRINK CONCRETE', 'sets you up for the day', '#dedace', '#2b2f3a'],
  ['BIG DAVE’S SMALL PIANOS', 'pedals sold separately', '#5a2f5a', '#ffd9a0'], ['GREY PAINT LTD', 'in one colour', '#8b8f94', '#f2f0ea'], ['MILDLY WARM SOUP', 'nationwide', '#d98a35', '#3a2416'], ['SOCKS BY POST', 'one at a time', '#2f6f78', '#f4efe0'],
  ['DAVE’S CHEESE', 'best before Tuesday', '#e3bd4c', '#4a3414'], ['KEVIN’S EELS', 'ask for Kevin', '#26353a', '#a9d6c4'], ['USED CANDLES', 'some wick remaining', '#efe6d2', '#9a3a2c'], ['SECOND BEST BEDS', 'lie down anyway', '#48588c', '#f6e7d8'],
  ['ANGRY GOOSE REMOVALS', 'your sofa or our goose', '#e9e6dc', '#28527a'], ['BEIGE HOLIDAYS', 'two weeks of beige', '#cdb891', '#4d3d28'], ['WET BREAD CO', 'freshly rained on', '#7fa3b8', '#fff8ea'], ['DAMP TOWELS DIRECT', 'next week delivery', '#e8efe9', '#2f7a6d'],
  ['GARY’S GRAVEL', 'it is gravel', '#4b4a48', '#e2b45a'], ['HALF A LADDER', 'for shorter walls', '#c9562f', '#fff2da'], ['MAYBE MILK', 'check the label', '#f3f1ea', '#3a68a4'], ['LOST PARCELS INC', 'we had it a minute ago', '#7a4a34', '#f2dcb8'],
];
const SHOPS = [
  ['THE DAMP BISCUIT', '#5b3a2a', '#f3dfb8'], ['JUST HINGES', '#2f4f5c', '#f1ede0'], ['SPOONS & SONS', '#7d2f35', '#f7e6c8'], ['LEFT SHOES ONLY', '#d9c9a4', '#3c2c20'], ['HAIR BY BRIAN', '#30635a', '#fff3da'], ['LOUD CARPETS', '#8a4f86', '#ffe9b0'],
  ['BAD KEYS CUT', '#33363d', '#ffc94a'], ['THE FISH SHOP', '#2f6394', '#f4f1e6'], ['VAGUE ANTIQUES', '#475c39', '#efe2bd'], ['THE OTHER BAKERY', '#e6d9bf', '#7a3b28'], ['EGGS BY NIGEL', '#e0b94f', '#3d2c12'], ['CLOSED SINCE 1987', '#77736b', '#e8e4d8'],
  ['THE FLAT HEDGEHOG', '#23402f', '#e6c877'], ['CHAIRS (STACKED)', '#a2492f', '#fbeed3'], ['SOUP', '#b9402f', '#fff4dc'], ['TOWN HALL', '#cfc8b8', '#3a3a40'], ['STEVE TOWER', '#2b2f3a', '#e9e4d6'], ['OFFICES TO LET', '#3d4b5e', '#dfe6ea'],
  ['HOT GROUND', '#e0b030', '#2a1c14'], ['NO SWIMMING', '#b9402f', '#fff4dc'], ['MOON CAFE', '#39406b', '#e8e6ff'], ['NO PARKING', '#e8e6de', '#a03228'], ['HOME', '#8a9099', '#ffffff'], ['PLEASE CLAP', '#24406b', '#ffe9a8'],
];
let _signs;
function signMat() {
  if (_signs) return _signs;
  const c = document.createElement('canvas'); c.width = c.height = 2048;
  const k = c.getContext('2d'); k.textAlign = 'center'; k.textBaseline = 'middle';
  const fit = (lines, w, big) => { let s = big; do k.font = `${s -= 3}px "Lilita One", sans-serif`; while (Math.max(...lines.map(l => k.measureText(l).width)) > w); return s; };
  ADS.forEach(([t, strap, bg, fg], i) => {
    const x = i % 4 * 512, y = (i >> 2) * 256, words = t.split(' ');
    k.fillStyle = bg; k.fillRect(x, y, 512, 256); k.fillStyle = fg;
    if (i % 3 === 1) k.fillRect(x, y + 190, 512, 66); // strapline in a band
    if (i % 3 === 2) { k.fillRect(x + 14, y + 14, 484, 5); k.fillRect(x + 14, y + 237, 484, 5); }
    const lines = words.length > 2 ? [words.slice(0, 2).join(' '), words.slice(2).join(' ')] : words, s = fit(lines, 450, 98);
    lines.forEach((l, n) => k.fillText(l, x + 256, y + 104 + (n - (lines.length - 1) / 2) * s * 0.94));
    if (i % 3 === 1) k.fillStyle = bg;
    fit([strap], 440, 41); k.fillText(strap, x + 256, y + 215);
  });
  SHOPS.forEach(([t, bg, fg], i) => {
    const x = i % 4 * 512, y = 1280 + (i >> 2) * 128;
    k.fillStyle = bg; k.fillRect(x, y, 512, 128); k.strokeStyle = fg; k.lineWidth = 4; k.strokeRect(x + 10, y + 10, 492, 108);
    k.fillStyle = fg; fit([t], 450, 84); k.fillText(t, x + 256, y + 68);
  });
  const m = new THREE.CanvasTexture(c); m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 4;
  return _signs = new THREE.MeshStandardMaterial({ map: m, roughness: 0.65 });
}
function sheet(w, h, x, y, cw, ch) {
  const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
  for (let i = 0; i < 4; i++) uv.setXY(i, (x + 3 + uv.getX(i) * (cw - 6)) / 2048, 1 - (y + 3 + (1 - uv.getY(i)) * (ch - 6)) / 2048);
  return new THREE.Mesh(g, signMat());
}
export const adSign = (i, w, h) => { i %= ADS.length; return sheet(w, h, i % 4 * 512, (i >> 2) * 256, 512, 256); };
export const shopSign = (name, w, h) => { const i = SHOPS.findIndex(s => s[0] === name); return sheet(w, h, i % 4 * 512, 1280 + (i >> 2) * 128, 512, 128); };
export const SHOP_NAMES = SHOPS.slice(0, 15).map(s => s[0]);
