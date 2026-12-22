import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G } from './game.js';
import { bake, cloneVariant, tint } from './bake.js';
import { MATTE, GLOSS, LAMP, at, size, group, ball, tube, block, slab, cone, hoop, rod } from './kit.js';
import { blank, paintWall, paintCeiling, paintSigns, SIGNS } from './backtextures.js';

// What the backrooms are built from. Walls, doorways and lights are drawn in batches (one call for a whole row), and each
// piece picks its bit of wallpaper or its sign off a shared sheet with a "cell".
export const CW = 3, TOP = 2.6, CEIL = 2.98;
const { PI, sin, cos } = Math, HALF = PI / 2, WOOD = 0x6f5226, SKIRT = 0xe2d5a6, GREEN = 0x2f6f4c;

// ---------------- materials ----------------
const tex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
function sheetMat(map, cols, rows, name) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.95 });
  m.onBeforeCompile = s => {
    s.uniforms.sheet = { value: new THREE.Vector2(cols, rows) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 cell; uniform vec2 sheet;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = (vMapUv + vec2(cell.x, sheet.y - 1. - cell.y)) / sheet;');
  };
  m.customProgramCacheKey = () => 'sheet'; m.name = name; return m;
}
let mats = null;
export const backMats = () => mats ??= (() => {
  const wall = tex(blank(2048, 1024, '#ccb055')), ceil = tex(blank(512, 512, '#d8cda4')), sign = tex(blank(2048, 512, '#efe4c0')); ceil.wrapS = ceil.wrapT = THREE.RepeatWrapping;
  return { wall: sheetMat(wall, 4, 2, 'wall'), sign: sheetMat(sign, 4, 4, 'sign'), paper: new THREE.MeshStandardMaterial({ map: wall, roughness: 0.95, side: THREE.DoubleSide }), ceiling: new THREE.MeshStandardMaterial({ map: ceil, roughness: 1 }) };
})();

// ---------------- batches ----------------
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
// list: [{ x, y, z, ry, sx, cell }]. Every mesh in `parts` is drawn at each of those places.
export class Batch {
  constructor(list, parts, { dim = false } = {}) {
    this.list = list; const n = list.length, mat = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16); mat.setUsage(THREE.DynamicDrawUsage); this.mat = mat;
    this.meshes = parts.map(({ geo, mat: m, cols, shade, tints }) => {
      let g = geo;
      if (cols) { g = new THREE.BufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); const a = new Float32Array(n * 2); list.forEach((o, i) => { const c = o[cols.key] ?? 0; a[i * 2] = c % cols.n; a[i * 2 + 1] = Math.floor(c / cols.n); }); g.setAttribute('cell', new THREE.InstancedBufferAttribute(a, 2)); }
      const o = new THREE.InstancedMesh(g, m, n); o.instanceMatrix = mat; o.castShadow = !!shade; o.receiveShadow = !m.isShaderMaterial && !m.isMeshBasicMaterial;
      if (dim || tints) { for (let i = 0; i < n; i++) o.setColorAt(i, C.set(0xffffff)); (this.tinted ??= []).push(o); }
      return o;
    });
    list.forEach((o, i) => this.put(i)); for (const m of this.meshes) m.computeBoundingSphere();
  }
  put(i) {
    const o = this.list[i]; if (o.gone) M.copy(ZERO); else M.compose(P.set(o.x, o.y ?? 0, o.z ?? 0), Q.setFromAxisAngle(UP, o.ry ?? 0), S.set(o.sx ?? 1, 1, o.sz ?? 1));
    M.toArray(this.mat.array, i * 16); this.mat.needsUpdate = true;
  }
  tint(i, c) { for (const m of this.tinted ?? []) { m.setColorAt(i, c); m.instanceColor.needsUpdate = true; } }
}

// ---------------- walls and doorways ----------------
// a box whose wallpaper lines up with its neighbours
function papered(x0, x1, y0, y1, d) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, d).translate((x0 + x1) / 2, (y0 + y1) / 2, 0), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
  for (let i = 0; i < p.count; i++) Math.abs(n.getZ(i)) > 0.5 ? u.setXY(i, 0.004 + (p.getX(i) + CW / 2) / CW * 0.992, 0.004 + p.getY(i) / TOP * 0.992) : u.setXY(i, 0.03, 0.2 + p.getY(i) / TOP * 0.6);
  return g;
}
const D = 0.17;
const bars = (...list) => { const g = mergeGeometries(list.map(([x, y, z, px, py, pz, c]) => tint(new THREE.BoxGeometry(x, y, z).translate(px, py, pz), c))); return g; };
const lip = (x0, x1) => [[x1 - x0, 0.15, D + 0.07, (x0 + x1) / 2, 0.075, 0, SKIRT], [x1 - x0, 0.035, D + 0.035, (x0 + x1) / 2, 0.165, 0, 0xcbbd8a]];
const cap = [CW, 0.07, D + 0.05, 0, TOP + 0.02, 0, 0x8a7434];
const casing = (w, h, c) => [...[-1, 1].map(s => [0.13, h + 0.06, D + 0.1, s * (w / 2 + 0.02), (h + 0.06) / 2, 0, c]), [w + 0.3, 0.13, D + 0.1, 0, h + 0.05, 0, c]];
const holed = (w, h) => mergeGeometries([papered(-CW / 2, -w / 2, 0, TOP, D), papered(w / 2, CW / 2, 0, TOP, D), papered(-w / 2, w / 2, h, TOP, D)]);
const lips = w => [...lip(-CW / 2, -w / 2 - 0.05), ...lip(w / 2 + 0.05, CW / 2)];
const leaf = (w, h, z = 0) => [[w, h, 0.07, 0, h / 2, z, 0x8a6a34], ...[-1, 1].flatMap(s => [[w * 0.34, h * 0.3, 0.1, s * w * 0.22, h * 0.72, z, 0x7a5c2b], [w * 0.34, h * 0.34, 0.1, s * w * 0.22, h * 0.27, z, 0x7a5c2b]]), [0.13, 0.05, 0.2, w * 0.38, h * 0.48, z, 0xcaa64a]];
const lazy = make => { let v; return () => v ??= make(); };
const signGeo = lazy(() => new THREE.BoxGeometry(1.5, 0.375, 0.05).translate(0, 2.36, D / 2 + 0.07));
export const OPEN = { frame: [2.3, 2.12], door: [1.3, 2.08], fire: [2.0, 2.12] };
const wallCols = { key: 'cell', n: 4 }, signCols = { key: 'sign', n: 4 };
const KINDS = {
  full: lazy(() => [{ geo: papered(-CW / 2, CW / 2, 0, TOP, D), mat: backMats().wall, cols: wallCols, shade: true, tints: true }, { geo: bars(...lip(-CW / 2, CW / 2), cap), mat: MATTE }]),
  frame: lazy(() => [{ geo: holed(...OPEN.frame), mat: backMats().wall, cols: wallCols, shade: true, tints: true }, { geo: bars(...lips(OPEN.frame[0]), ...casing(...OPEN.frame, WOOD), cap), mat: MATTE }, { geo: signGeo(), mat: backMats().sign, cols: signCols }]),
  door: lazy(() => [{ geo: holed(...OPEN.door), mat: backMats().wall, cols: wallCols, shade: true, tints: true }, { geo: bars(...lips(OPEN.door[0]), ...casing(...OPEN.door, WOOD), ...leaf(OPEN.door[0] - 0.08, OPEN.door[1] - 0.04), cap), mat: MATTE }, { geo: signGeo(), mat: backMats().sign, cols: signCols }]),
  hole: lazy(() => [{ geo: holed(...OPEN.door), mat: backMats().wall, cols: wallCols, tints: true }, { geo: bars(...lips(OPEN.door[0]), ...casing(...OPEN.door, WOOD), cap), mat: MATTE }]), // for the game: its doors open
  fire: lazy(() => [{ geo: holed(...OPEN.fire), mat: backMats().wall, cols: wallCols, shade: true, tints: true }, { geo: bars(...lips(OPEN.fire[0]), ...casing(...OPEN.fire, GREEN), cap), mat: MATTE }, { geo: signGeo(), mat: backMats().sign, cols: signCols },
    { geo: tint(new THREE.BoxGeometry(OPEN.fire[0], OPEN.fire[1], 0.03).translate(0, OPEN.fire[1] / 2, -0.3), 0xfffbe6), mat: LAMP }]),
};
export const kindParts = k => KINDS[k]();
export const signsOf = kind => SIGNS.map(([, k], i) => (k ?? 0) === kind ? i : -1).filter(i => i >= 0);

// ---------------- strip lights, and the light they make ----------------
// The pool on the floor multiplies what is under it: above 1 is light, below 1 is dark.
export const POOL = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.MultiplyBlending, toneMapped: false,
  vertexShader: 'varying vec2 p; varying vec3 c; varying float d; void main(){ p = uv * 2. - 1.; c = instanceColor; vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.); d = -mv.z; gl_Position = projectionMatrix * mv; }',
  fragmentShader: 'varying vec2 p; varying vec3 c; varying float d; void main(){ float k = smoothstep(1., 0.1, length(p)) * smoothstep(44., 14., d); gl_FragColor = vec4(mix(vec3(1.), c, k), 1.); }',
});
const lampParts = lazy(() => [
  { geo: mergeGeometries([-0.17, 0.17].map(z => tint(new THREE.CylinderGeometry(0.06, 0.06, 2.3, 8).rotateZ(HALF).translate(0, 0, z), 0xfff3c4))), mat: LAMP, tints: true },
  { geo: bars([2.5, 0.09, 0.16, 0, 0.03, 0, 0xa8955c], [0.1, 0.16, 0.5, -1.2, 0, 0, 0x8a7743], [0.1, 0.16, 0.5, 1.2, 0, 0, 0x8a7743]), mat: MATTE },
]);
const poolParts = lazy(() => [{ geo: new THREE.PlaneGeometry(8.4, 6.2).rotateX(-HALF), mat: POOL, tints: true }]);
export const lamps = list => new Batch(list, lampParts()), pools = list => new Batch(list, poolParts());
// seen from underneath only, so the view from above looks straight through it
export function ceilingPlane(w, d) { const g = new THREE.PlaneGeometry(w, d).rotateX(HALF), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, u.getX(i) * w / 2.4, u.getY(i) * d / 2.4); return at(new THREE.Mesh(g, backMats().ceiling), 0, CEIL + 0.06, 0); }

// ---------------- things that should not be there ----------------
export const chair = () => cloneVariant('br chair', 1, () => {
  const c = 0x5b3a4a, D2 = 0x2a2620, g = group(at(tube(0.045, 0.055, 0.3, 0x9aa1a6, GLOSS, 12), 0, 0.27, 0), at(slab(0.58, 0.12, 0.56, c, MATTE, 0.05), 0, 0.47, 0), at(slab(0.52, 0.66, 0.1, c, MATTE, 0.045), 0, 0.92, 0.3, -0.12), rod([0, 0.44, 0.2], [0, 0.72, 0.33], 0.035, D2));
  for (let i = 0; i < 5; i++) { const a = i * 1.257, x = cos(a) * 0.36, z = sin(a) * 0.36; g.add(rod([0, 0.17, 0], [x, 0.12, z], 0.035, D2, GLOSS), at(ball(0.06, 0x17150f, GLOSS, 9, 7), x, 0.06, z)); }
  for (const s of [-1, 1]) g.add(rod([s * 0.3, 0.46, 0], [s * 0.31, 0.68, 0], 0.024, D2), at(slab(0.07, 0.05, 0.32, D2, MATTE, 0.018), s * 0.31, 0.7, -0.03)); return g;
});
// n: how many slices have gone
const SLICES = 8, wedge = (r, h, c, a, len) => new THREE.Mesh(tint(new THREE.CylinderGeometry(r, r, h, Math.max(3, Math.round(len * 6)), 1, false, a, len), c), MATTE);
export const slice = () => { const len = PI * 2 / SLICES, g = group(); for (const [y, h, c, r] of [[0.06, 0.1, 0xd9a860, 0.42], [0.13, 0.035, 0xb8404a, 0.42], [0.2, 0.1, 0xd9a860, 0.42], [0.27, 0.05, 0xf2e6cc, 0.44]]) g.add(at(wedge(r, h, c, -len / 2, len), 0, y, -0.2)); for (const s of [-1, 1]) { const w = at(block(0.01, 0.24, 0.42, 0xd9a860), s * 0.082, 0.14, 0.0); w.rotation.y = s * len / 2; g.add(w); } g.add(at(ball(0.045, 0xc23238, GLOSS, 9, 7), 0, 0.32, 0.06)); return g; };
export const cake = n => cloneVariant('br cake ' + n, 1, () => {
  const g = group(at(tube(0.52, 0.46, 0.06, 0xcfae62, MATTE, 28), 0, 0.71, 0), at(tube(0.05, 0.07, 0.66, 0x7a5c2b, MATTE, 12), 0, 0.36, 0), at(tube(0.3, 0.34, 0.06, 0x7a5c2b, MATTE, 20), 0, 0.03, 0), at(tube(0.5, 0.5, 0.02, 0xf6f0de, GLOSS, 28), 0, 0.75, 0)), step = PI * 2 / SLICES, len = PI * 2 - n * step, a0 = n * step / 2, b = group();
  for (const [y, h, c, r] of [[0.06, 0.1, 0xd9a860, 0.4], [0.13, 0.035, 0xb8404a, 0.4], [0.2, 0.1, 0xd9a860, 0.4], [0.27, 0.05, 0xf2e6cc, 0.42]]) b.add(at(wedge(r, h, c, a0, len), 0, y, 0));
  for (const a of [a0, a0 + len]) for (const [y, h, c] of [[0.06, 0.1, 0xd9a860], [0.13, 0.035, 0xb8404a], [0.2, 0.1, 0xd9a860], [0.27, 0.05, 0xf2e6cc]]) { const f = at(block(0.015, h, 0.4, c), 0, y, 0.2), h2 = group(f); h2.rotation.y = a; b.add(h2); }
  for (let i = n; i < SLICES; i++) { const a = (i + 0.5) * step - n * step / 2; b.add(at(ball(0.05, 0xc23238, GLOSS, 9, 7), sin(a) * 0.32, 0.32, cos(a) * 0.32)); if (i % 2 === 0 || i === SLICES - 1) { const x = sin(a) * 0.17, z = cos(a) * 0.17; b.add(at(tube(0.016, 0.016, 0.17, i % 4 ? 0x5f93b0 : 0xe59aa0, MATTE, 7), x, 0.38, z), at(size(ball(0.024, 0xffd27a, LAMP, 7, 6), 1, 1.8, 1), x, 0.5, z)); } }
  g.add(at(b, 0, 0.76, 0)); return g;
});
// a door with no wall
export const loneDoor = () => cloneVariant('br lone door', 1, () => { const g = group(new THREE.Mesh(bars(...casing(1.2, 2.1, WOOD), [1.75, 0.05, 0.5, 0, 0.025, 0, WOOD]), MATTE)), l = new THREE.Mesh(bars(...leaf(1.14, 2.05)), MATTE), hinge = group(at(l, 0.57, 0.04, 0)); g.add(at(hinge, -0.58, 0, 0, 0, 1.15)); return g; });
export const doorLeaf = (w, h) => new THREE.Mesh(bars(...leaf(w, h)), MATTE);
export const chunk = () => cloneVariant('br chunk', 3, () => { const s = 0.7 + Math.random() * 0.5; return group(at(slab(1.1 * s, 0.85 * s, D, 0xc9ac50, MATTE, 0.03), 0, 0, 0), at(slab(0.7 * s, 0.5 * s, D + 0.05, 0xddd0a6, MATTE, 0.03), 0.3, -0.2, 0, 0, 0, 0.5)); });

// ---------------- the lodger ----------------
// Tall, thin, and papered to match the walls. He has the missing slice. He is taking it somewhere, and he can't see.
const PAPER = [0xccb055, 0xb1923c], DARK = 0x241a0a;
function lodger() {
  const g = group(), live = (name, o) => { bake(o); o.userData.live = true; o.name = name; return o; }, limb = (a, b, r) => group(rod(a, b, r, PAPER[0], MATTE, 10), ...[0, 2.1, 4.2].map(q => rod([a[0] + cos(q) * r * 0.55, a[1], a[2] + sin(q) * r * 0.55], [b[0] + cos(q) * r * 0.55, b[1], b[2] + sin(q) * r * 0.55], r * 0.6, PAPER[1], MATTE, 6)));
  const body = group(at(size(ball(0.2, PAPER[0], MATTE, 16, 12), 1, 0.7, 0.7), 0, 1.5, 0), at(size(ball(0.21, PAPER[0], MATTE, 16, 12), 1.05, 0.6, 0.72), 0, 2.28, -0.12));
  for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2; body.add(rod([cos(a) * 0.15, 1.46, sin(a) * 0.1], [cos(a) * 0.17, 2.3, -0.12 + sin(a) * 0.115], 0.062, PAPER[i % 2], MATTE, 8)); }
  for (const y of [1.72, 1.96, 2.2]) { const z = -0.115 - (y - 1.5) * 0.15; body.add(at(ball(0.026, DARK, MATTE, 8, 6), 0, y, z - 0.045), at(block(0.02, 0.05, 0.02, DARK), 0, y - 0.035, z - 0.045)); } // keyholes for buttons
  g.add(live('body', body));
  // the head hangs forward under the ceiling. Where a face would be there is a keyhole
  const h = group(rod([0, 0, 0], [0, 0.1, -0.2], 0.06, PAPER[1], MATTE, 10), at(size(ball(0.17, PAPER[0], MATTE, 22, 16), 0.86, 1.22, 0.9), 0, 0.12, -0.3)); for (let i = 0; i < 6; i++) h.add(at(size(hoop(0.165, 0.012, PAPER[1], MATTE, 5, 26), 0.84, 1.24, 1), 0, 0.12, -0.3, 0, i * PI / 6 + HALF / 3));
  h.add(at(size(ball(0.052, DARK, MATTE, 14, 10), 1, 1, 0.4), 0, 0.17, -0.455), at(cone(0.05, 0.13, DARK, MATTE, 14), 0, 0.09, -0.44)); h.children.at(-1).scale.z = 0.5;
  const hat = group(at(cone(0.105, 0.25, 0xc8574a, MATTE, 18), 0, 0.12, 0), at(ball(0.036, 0xf6e6b8, MATTE, 9, 7), 0, 0.255, 0)); for (let i = 0; i < 7; i++) hat.add(at(ball(0.017, 0xf6e6b8, MATTE, 6, 5), cos(i * 2.4) * (0.09 - i * 0.009), 0.03 + i * 0.026, sin(i * 2.4) * (0.09 - i * 0.009))); h.add(at(hat, 0.05, 0.3, -0.26, -0.1, 0, -0.32));
  g.add(at(live('head', h), 0, 2.38, -0.13));
  for (const s of [-1, 1]) {
    const leg = group(limb([0, 0, 0], [0, -0.72, -0.02], 0.062)), shin = group(limb([0, 0, 0], [0, -0.7, 0.03], 0.05), at(size(ball(0.085, DARK, GLOSS, 12, 9), 0.75, 0.5, 1.9), 0, -0.71, -0.07), at(ball(0.062, PAPER[0]), 0, 0, 0)); g.add(at(live(s < 0 ? 'legL' : 'legR', leg), s * 0.1, 1.47, 0)); leg.add(at(live(s < 0 ? 'shinL' : 'shinR', shin), 0, -0.72, -0.02));
  }
  const hand = (g2, x, y, z) => { g2.add(at(size(ball(0.055, PAPER[0], MATTE, 10, 8), 1, 1.1, 0.7), x, y, z)); for (let i = 0; i < 4; i++) g2.add(rod([x + (i - 1.5) * 0.025, y, z], [x + (i - 1.5) * 0.045, y - 0.24, z - 0.05], 0.012, PAPER[1], MATTE, 5)); return g2; };
  g.add(at(live('armR', hand(group(limb([0, 0, 0], [0.05, -0.6, 0.05], 0.045), limb([0.05, -0.6, 0.05], [0.02, -1.22, -0.08], 0.038)), 0.02, -1.26, -0.09)), 0.24, 2.24, -0.12));
  g.add(at(live('armL', group(limb([0, 0, 0], [-0.1, -0.5, 0.08], 0.045), limb([-0.1, -0.5, 0.08], [0.06, -0.52, -0.5], 0.038), at(tube(0.2, 0.15, 0.025, 0xf6f0de, GLOSS, 20), 0.07, -0.47, -0.62), at(size(slice(), 0.62, 0.62, 0.62), 0.07, -0.46, -0.64))), -0.24, 2.24, -0.12));
  g.traverse(o => { if (o.isMesh) o.castShadow = true; }); return g;
}
let first = null;
export function newLodger() { const g = (first ??= lodger()).clone(true); g.parts = {}; g.traverse(o => { if (o.userData.live) g.parts[o.name] = o; }); return g; }
// walk: 0 to 1, how much he is striding. bend: 0 to 1, how far he is leaning over to look at something
export function poseLodger(g, t, walk, bend = 0, turn = 0) {
  const p = g.parts, s = sin(t) * walk, c = cos(t) * walk; p.legL.rotation.x = s * 0.55 + bend * 0.12; p.legR.rotation.x = -s * 0.55 + bend * 0.12; p.shinL.rotation.x = -Math.max(0, c) * 0.75; p.shinR.rotation.x = -Math.max(0, -c) * 0.75;
  const a = -bend * 0.78, lean = bend * 0.62; p.body.rotation.set(a, 0, s * 0.025); p.body.position.set(0, 1.47 * (1 - cos(a)), -1.47 * sin(a)); p.head.position.set(0, 2.38 - bend * 0.3, -0.13 - lean); // he folds at the hips p.head.rotation.set(bend * -0.75, turn, sin(t * 0.5) * 0.06 + bend * 0.35);
  for (const [k, x] of [['armL', -0.24], ['armR', 0.24]]) p[k].position.set(x, 2.24 - bend * 0.27, -0.12 - lean * 0.88); p.armR.rotation.set(s * 0.4 - bend * 0.1, 0, 0); p.armL.rotation.set(-s * 0.05, 0, 0);
}

// ---------------- getting it all ready ----------------
// one of each batch, for the loading screen to compile
export function stockBack() {
  const o = [{ x: 0 }], g = group(ceilingPlane(2, 2), new THREE.Mesh(new THREE.PlaneGeometry(1, 1), backMats().paper)); for (const b of [...Object.values(KINDS).map(k => new Batch(o, k())), lamps(o), pools(o)]) g.add(...b.meshes); return g;
}
// the same, small enough to miss, for the one frame that is really drawn while loading: that is when shadows get their shaders
export function warmBack() { const g = stockBack(); g.traverse(o => { o.frustumCulled = false; }); g.scale.setScalar(0.001); return g; }
// the painting and modelling, a piece at a time behind the menu. You can't get here for the first world or two.
(async () => {
  while (!G.compile) await new Promise(r => setTimeout(r, 200));
  const { wall, sign, ceiling } = backMats(), jobs = [...Array.from({ length: 8 }, (_, i) => () => paintWall(wall.map.image, i)), () => paintSigns(sign.map.image), () => paintCeiling(ceiling.map.image),
    ...[wall, sign, ceiling].map(m => () => { m.map.needsUpdate = true; G.renderer.initTexture(m.map); }), newLodger, chair, () => cake(1), () => cake(2), () => cake(3), loneDoor, chunk, chunk, chunk];
  for (const job of jobs) { await new Promise(r => globalThis.requestIdleCallback ? requestIdleCallback(r, { timeout: 500 }) : setTimeout(r, 40)); job(); }
})();
