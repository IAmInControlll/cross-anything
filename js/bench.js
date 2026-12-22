import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, LANE, rand, pick, clamp, laneOf } from './game.js';
import { sfx, addSfx } from './fx.js';
import { at, group, slab, rod, cone, blob, weld, MATTE, GLOSS } from './kit.js';
import { tint } from './bake.js';
import { seated, solve } from './rides.js';
import { makeReaper } from './reaper.js';
import { makeTaxman } from './taxes.js';
import { chaser } from './chaser.js';
import { pushRollerBack } from './roller.js';
import { placeCamera, parkCamera } from './camera.js';
import { clearActions, unequipVehicle } from './actions.js';
import { resetChaos } from './chaos.js';
import { clearPhysics } from './physics.js';
import { R } from './record.js';
import { died } from './obituary.js';
import { BENCH, QUIET, QUIET_FROM, QUIET_TO, THIN } from './quiet.js';

// The only ending in the game: a bench, a very long way out, with the sun going down in front of it.
// Walk up to it and you sit. What has been chasing you comes and sits down too. Get up whenever you like, or stay.
const { sin, cos, abs, min, max, PI, exp, hypot, atan2 } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ease = k => (k = clamp(k, 0, 1), k * k * (3 - 2 * k)), decay = (k, dt) => 1 - exp(-k * dt), mix = (a, b, k) => a + (b - a) * k, turnTo = (a, b, k) => a + atan2(sin(b - a), cos(b - a)) * k;
const SEAT = 0.56, SEAT_Z = 0.12, SLOT = 0.74, STAY = 30; // height of the seat, how far back you sit, how far from the middle, seconds before the choice appears
const COMES = 5;                                          // seconds before you have company

addSfx(({ tone, noise }) => ({
  breeze: () => { noise({ dur: 5, vol: 0.05, freq: 300, f1: 620, type: 'lowpass', q: 0.4 }); noise({ dur: 4.5, vol: 0.035, freq: 520, f1: 260, type: 'lowpass', q: 0.4, delay: 2.2 }); },
  cricket: () => { for (let i = 0; i < 3; i++) tone({ type: 'sine', f0: 4300, f1: 4250, dur: 0.045, vol: 0.012, delay: i * 0.07 }); },
  creak: () => { tone({ type: 'triangle', f0: 150, f1: 118, dur: 0.16, vol: 0.1, vibrato: 14 }); noise({ dur: 0.12, vol: 0.06, freq: 500, f1: 260 }); },
}));

// ---------------- the bench, and the old tree beside it ----------------
function benchModel() {
  const g = group(), wood = [0x8a5f3a, 0x7d5533, 0x93683f], iron = 0x2c3130;
  for (let i = 0; i < 5; i++) g.add(at(slab(3.1, 0.055, 0.13, wood[i % 3], MATTE, 0.018), 0, SEAT - 0.03, -0.27 + i * 0.15));
  for (let i = 0; i < 4; i++) g.add(at(slab(3.1, 0.13, 0.05, wood[(i + 1) % 3], MATTE, 0.018), 0, SEAT + 0.17 + i * 0.16, 0.46 + i * 0.042, 0.26));
  for (const x of [-1.42, 0, 1.42]) {
    g.add(rod([x, SEAT - 0.07, -0.33], [x, SEAT - 0.07, 0.42], 0.032, iron, GLOSS, 10), rod([x, SEAT - 0.07, 0.4], [x, SEAT + 0.76, 0.63], 0.032, iron, GLOSS, 10));
    g.add(rod([x, SEAT - 0.07, -0.28], [x, 0.03, -0.36], 0.036, iron, GLOSS, 10), rod([x, SEAT - 0.07, 0.36], [x, 0.03, 0.5], 0.036, iron, GLOSS, 10));
    for (const z of [-0.36, 0.5]) g.add(at(slab(0.13, 0.04, 0.17, iron, GLOSS, 0.012), x, 0.02, z));
    if (x) { const s = Math.sign(x); g.add(rod([x, SEAT - 0.05, -0.27], [x + s * 0.03, SEAT + 0.25, -0.3], 0.028, iron, GLOSS, 10), at(slab(0.1, 0.05, 0.82, wood[0], MATTE, 0.02), x + s * 0.03, SEAT + 0.28, 0.08)); }
  }
  // grass that nobody has cut, round the feet of it
  for (let i = 0; i < 150; i++) { const near = i % 3 ? pick([-1.42, 0, 1.42]) + rand(-0.16, 0.16) : rand(-1.75, 1.75), z = Math.random() < 0.4 ? rand(-0.5, -0.24) : rand(0.38, 0.66), h = rand(0.1, 0.34); g.add(at(cone(0.014, h, [0x6f8a3a, 0x97a04a, 0x5d7a36][i % 3], MATTE, 3), near, h / 2, z, rand(-0.35, 0.35), 0, rand(-0.35, 0.35))); }
  return weld(g);
}
const LEAF = [0xd98a2c, 0xc96f24, 0xe0a63c, 0xb85a22];
function treeModel() {
  const g = group(), bark = 0x5a4231;
  // trunk and branches: one bent, tapering piece each
  const branch = (pts, r0, r1, seg = 10) => { const c = new THREE.CatmullRomCurve3(pts.map(q => V(...q))), n = 14, geo = new THREE.TubeGeometry(c, n, 1, seg), q = geo.attributes.position, o = V(); for (let i = 0; i < q.count; i++) { const k = Math.floor(i / (seg + 1)) / n, w = mix(r0, r1, k) * (1 + (pts[0][1] < 0 ? 0.9 * (1 - k) ** 9 : 0)) * (1 + 0.06 * sin(i % (seg + 1) * 2.1)); c.getPointAt(k, o); q.setXYZ(i, o.x + (q.getX(i) - o.x) * w, o.y + (q.getY(i) - o.y) * w, o.z + (q.getZ(i) - o.z) * w); } geo.deleteAttribute('uv'); geo.deleteAttribute('normal'); const one = mergeVertices(geo, 1e-3); one.computeVertexNormals(); one.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(one.attributes.position.count * 2), 2)); return new THREE.Mesh(tint(one, bark), MATTE); };
  g.add(branch([[0, -0.1, 0], [0.02, 0.7, 0], [0.13, 1.6, 0.04], [0.02, 2.5, 0], [-0.05, 3.6, -0.1]], 0.27, 0.11, 14));
  for (const [x, z] of [[0.5, 0.12], [-0.46, 0.22], [0.08, -0.5], [-0.1, 0.5]]) g.add(branch([[x * 0.15, 0.45, z * 0.15], [x * 0.55, 0.16, z * 0.55], [x * 1.15, -0.06, z * 1.15]], 0.13, 0.05, 8));
  for (const [a, b, c, r] of [[[0.1, 1.9, 0.02], [0.6, 2.6, 0.2], [1.4, 3.5, 0.3], 0.11], [[0.04, 2.3, 0], [-0.6, 3, -0.1], [-1.4, 3.7, -0.2], 0.11], [[0, 2.8, 0], [0.1, 3.7, -0.3], [0.3, 4.6, -0.5], 0.1], [[0.1, 1.7, 0.03], [0.25, 2.4, 0.5], [0.5, 3.3, 1.1], 0.08]]) g.add(branch([a, b, c], r, 0.035, 8));
  // leaves in many small handfuls, darker underneath
  const heart = [[1.4, 3.75, 0.3, 1], [-1.45, 3.9, -0.2, 1.05], [0.3, 4.8, -0.5, 1.15], [0.5, 3.65, 1.2, 0.8], [-0.6, 4.5, 0.7, 0.95], [0.9, 4.45, 0.6, 0.9], [-0.5, 3.7, -1, 0.85]];
  heart.forEach(([x, y, z, r], n) => { for (let i = 0; i < 13; i++) { const h = 1 - 2 * (i + 0.5) / 13, a = i * 2.4 + n, w = Math.sqrt(1 - h * h) * r * 0.78, s = r * rand(0.34, 0.5); g.add(at(blob(s, LEAF[h < -0.35 ? 3 : h < 0.1 ? 1 : (i + n) % 3 === 0 ? 2 : 0], { flat: 0.8, lump: 0.16, detail: 2, under: 0.8 }), x + cos(a) * w, y + h * r * 0.72, z + sin(a) * w, rand(-0.4, 0.4), rand(0, 6), rand(-0.4, 0.4))); } });
  for (let i = 0; i < 40; i++) { const a = rand(0, 6.28), r = rand(0.4, 2.6); g.add(at(slab(0.11, 0.012, 0.08, LEAF[i % 4], MATTE, 0.004), cos(a) * r, 0.02, sin(a) * r, rand(-0.2, 0.2), a, rand(-0.2, 0.2))); }
  return weld(g);
}

// ---------------- the ones who sit down next to you ----------------
const solid = root => { const own = new Map(); root.traverse(o => { if (!o.isMesh) return; if (!own.has(o.material)) { const m = o.material.clone(); m.transparent = false; m.opacity = 1; m.depthWrite = true; own.set(o.material, m); } o.material = own.get(o.material); }); return root; }; // its own materials: the one in the mist fades with distance
function death() {
  const root = solid(makeReaper()), r = root.rig, S = 0.6, H = SEAT / S; root.scale.setScalar(S); r.robe.visible = false;
  for (const e of r.eyes) e.material.color.setRGB(1.6, 0.16, 0.1);
  // a robe that can bend: rings of cloth along a line from the neck, over the lap, to the ground. [y, z, half width, thickness]
  const STAND = [[3.86, 0, 0.2, 0.17], [3.4, 0, 0.72, 0.58], [2.9, 0, 0.7, 0.56], [2.2, 0, 0.84, 0.67], [1.6, 0, 1, 0.8], [1, 0, 1.18, 0.95], [0.5, 0, 1.34, 1.07], [0.02, 0, 1.5, 1.2]];
  const SIT = [[H + 2.02, 0.12, 0.2, 0.17], [H + 1.58, 0.14, 0.72, 0.55], [H + 1.05, 0.2, 0.68, 0.5], [H + 0.5, 0.16, 0.76, 0.5], [H + 0.3, -0.42, 0.78, 0.36], [H + 0.1, -0.98, 0.74, 0.36], [H * 0.5, -1.2, 0.8, 0.36], [0.02, -1.3, 0.98, 0.46]];
  const RINGS = 34, SEG = 72, geo = new THREE.BufferGeometry(), pos = new Float32Array((RINGS + 1) * SEG * 3), ix = [];
  for (let i = 0; i < RINGS; i++) for (let j = 0; j < SEG; j++) { const a = i * SEG + j, b = i * SEG + (j + 1) % SEG; ix.push(a, b, a + SEG, b, b + SEG, a + SEG); }
  geo.setIndex(ix); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const cloth = new THREE.Mesh(geo, r.robe.material); cloth.castShadow = true; cloth.frustumCulled = false; root.add(cloth);
  const drape = k => {
    const q = STAND.map((a, i) => a.map((v, j) => mix(v, SIT[i][j], k))), line = new THREE.CatmullRomCurve3(q.map(a => V(0, a[0], a[1]))), wide = new THREE.CatmullRomCurve3(q.map(a => V(a[2], a[3], 0)));
    for (let i = 0; i <= RINGS; i++) {
      const u = i / RINGS, c = line.getPoint(u), w = wide.getPoint(u), t = line.getTangent(u), ny = t.z, nz = -t.y;
      for (let j = 0; j < SEG; j++) { const a = j / SEG * PI * 2, f = 1 + 0.2 * u * (sin(a * 9) * 0.6 + sin(a * 19 + 1.3) * 0.4) * (1 - k * 0.35), n = (i * SEG + j) * 3, z = sin(a) * w.y * f; pos[n] = cos(a) * w.x * f; pos[n + 1] = max(0.01, c.y + ny * z); pos[n + 2] = c.z + nz * z; }
    }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
    r.body.position.set(0, mix(0, H + 2.02 - 3.86, k), mix(0, 0.12, k));
  };
  root.add(r.scythe); let was = -1;
  return { root, x: SLOT, pose(k, t, look, go) {
    if (abs(k - was) > 0.0005) { drape(k); was = k; }
    const breath = sin(t * 1.1) * 0.012; r.body.rotation.set(-0.05 * (1 - k) + 0.04 * k + breath, 0, 0); r.head.rotation.set(mix(-0.08, 0.1, k) + breath, look, look * 0.12); r.body.position.y += go * abs(sin(t * 2.4)) * 0; root.position.y = go * (0.05 + sin(t * 2.2) * 0.04);
    r.R.sh.rotation.set(mix(1.15, 0.86, k), 0, mix(0.35, -0.2, k)); r.L.sh.rotation.set(mix(0.5, 0.86, k), 0, mix(-0.2, 0.2, k));
    // the scythe is put down, against the end of the bench
    const s = Math.sign(this.x), e = ease(k); r.scythe.position.set(mix(0.98, s * 1.52, e), mix(3, 2.72, e), mix(-1.18, 0.35, e)); r.scythe.rotation.set(mix(-0.1, 0.1, e), mix(0, s > 0 ? 0 : PI, e), mix(-0.2, 0.05 * s, e));
    const c = t % 5.3, lid = min(1, abs(c - 0.15) / 0.12); for (const o of r.eyes) o.scale.y = max(0.04, lid);
  } };
}
function limb(r0, r1, len) { const g = new THREE.CapsuleGeometry(1, 1, 8, 18).scale(1, len / 3, 1).translate(0, -len / 2, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const r = mix(r0, r1, min(1, max(0, -p.getY(i) / len))); p.setXYZ(i, p.getX(i) * r, p.getY(i), p.getZ(i) * r); } g.computeVertexNormals(); return g; }
function taxman() {
  const root = solid(makeTaxman()), r = root.rig, S = 0.86, H = SEAT / S; root.scale.setScalar(S); r.ride.rotation.set(0, 0, 0);
  for (const o of r.ride.children) if (o !== r.body) o.visible = false; // no desk today
  const [leg, shoe] = r.body.children; for (const o of r.body.children.slice(0, 4)) o.visible = false;
  const THIGH = 0.62, SHIN = 0.66, HIP = 0.93, legs = [-1, 1].map(s => {
    const hip = at(group(), s * 0.17, HIP, 0), knee = at(group(), 0, -THIGH, 0), foot = at(group(), 0, -SHIN, 0), add = (geo, m, to) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; to.add(o); return o; };
    add(limb(0.175, 0.13, THIGH), leg.material, hip); add(limb(0.128, 0.1, SHIN), leg.material, knee); const sh = add(shoe.geometry, shoe.material, foot); sh.scale.set(0.72, 0.5, 1.35); sh.position.set(0, 0.0, -0.09); hip.add(knee); knee.add(foot); r.body.add(hip); return { hip, knee, foot };
  });
  // the briefcase goes on his knees, and the hat on top of that
  const cases = r.L.hand.children.slice(1), bag = group(...cases); bag.position.y = 0.42; const hold = group(bag); r.stamp.visible = false;
  const stamp = r.stamp.clone(true); stamp.visible = true; root.add(stamp); r.ride.add(hold);
  const hat = r.head.children.find(o => o.isGroup), hatOn = V(0, 0.2, 0.01); r.ride.add(hat); const a = V(), b = V();
  return { root, x: SLOT, pose(k, t, look, go) {
    const e = ease(k), stride = sin(t * 7) * 0.5 * go, seatY = H + 0.17 - HIP; r.body.position.set(0, mix(THIGH + SHIN + 0.1 - HIP, seatY, e), mix(0, 0.1, e));
    legs.forEach((l, i) => { const w = i ? stride : -stride; l.hip.rotation.x = mix(w, PI / 2 - 0.04, e); l.knee.rotation.x = mix(-max(0, -w) * 0.9 - 0.03 * go, -PI / 2 + 0.02, e); l.foot.rotation.x = mix(0, 0.02, e); });
    const breath = sin(t * 1.3) * 0.01; r.body.rotation.set(0, 0, 0); r.head.rotation.set(mix(-0.05, 0.02, e) + breath, look, 0);
    r.L.sh.rotation.set(mix(-stride * 0.4, 0.5, e), 0, mix(-0.08, 0.12, e)); r.L.el.rotation.set(mix(0.15, 0.95, e), 0, mix(0, 0.35, e)); r.R.sh.rotation.set(mix(stride * 0.8, 0.5, e), 0, mix(0.08, -0.12, e)); r.R.el.rotation.set(mix(0.15, 0.95, e), 0, mix(0, -0.35, e));
    r.ride.updateMatrixWorld(true); // where the hand is, and where the lap is
    r.ride.worldToLocal(r.L.hand.getWorldPosition(a)); a.y -= 0.42; b.set(0, H + 0.36, -0.42); hold.position.lerpVectors(a, b, e); hold.rotation.set(0, mix(0, PI / 2, e), mix(0, PI / 2, e)); bag.position.y = mix(0.42, 0.42, e);
    r.ride.worldToLocal(r.head.localToWorld(a.copy(hatOn))); b.set(0.02, H + 0.5, -0.4); const off = ease((this.sat ?? 0) / 1.6); hat.position.lerpVectors(a, b, off); hat.position.y += sin(off * PI) * 0.16; hat.position.z -= sin(off * PI) * 0.22; hat.rotation.set(mix(0.08 + r.head.rotation.x, 0, off), look * (1 - off), 0);
    const s = Math.sign(this.x); stamp.visible = k > 0.02; stamp.position.set(s * 1.5, 0.64, 0.05); stamp.rotation.y = 0.3;
  } };
}

// ---------------- what there is to look at ----------------
function viewModel() {
  const g = group();
  const glow = (size, soft, color) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, blending: soft ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { c: { value: new THREE.Color(...color) }, a: { value: 1 } }, vertexShader: 'varying vec2 p; void main(){ p = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: soft ? 'uniform vec3 c; uniform float a; varying vec2 p; void main(){ float d = max(0., 1. - length(p)); gl_FragColor = vec4(c * d * d * d * a, 1.); }' : 'uniform vec3 c; uniform float a; varying vec2 p; void main(){ gl_FragColor = vec4(mix(c * 0.8, c * 1.1, p.y * .5 + .5), a * smoothstep(1., .97, length(p))); }' })); m.renderOrder = soft ? -8 : -9; m.frustumCulled = false; return m; };
  const disc = glow(46, false, [2.6, 1.35, 0.5]), halo = glow(330, true, [0.9, 0.4, 0.12]), sun = group(halo, disc);
  // three lines of hills, each paler than the one in front
  const hills = [[125, 7, 0x55612f, 0.021], [185, 15, 0x6d6240, 0.014], [262, 27, 0x8d6a50, 0.0095]].map(([d, h, color, f], n) => {
    const pts = [], N = 150, W = 640; for (let i = 0; i <= N; i++) { const x = (i / N - 0.5) * W; pts.push(x, -6, 0, x, h * (0.55 + 0.3 * sin(x * f + n * 2.1) + 0.2 * sin(x * f * 2.7 + n) + 0.05 * sin(x * f * 9 + n * 5)) - n * 2, -h * 1.6); }
    const ix = []; for (let i = 0; i < N; i++) ix.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); geo.setIndex(ix); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 1 })); m.position.z = -d; m.frustumCulled = false; return m;
  });
  const under = new THREE.Mesh(new THREE.PlaneGeometry(260, 100).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ color: 0x7d8a34, roughness: 1 })); under.position.set(0, -0.012, -29); under.receiveShadow = true; g.add(under); // seen only through the cracks between lanes, when you are down this low
  g.add(sun, ...hills); return Object.assign(g, { sun, disc, halo });
}
function driftModel() { // seeds in the light, and now and then a leaf
  const n = 90, geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [rand(-11, 11), rand(0.2, 4.5), rand(-12, 5)][i % 3]), 3)); geo.setAttribute('seed', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => Math.random()), 1));
  const seeds = new THREE.Points(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, a: { value: 0 } }, vertexShader: 'attribute float seed; uniform float t; varying float s; void main(){ vec3 q = position; q.x = mod(q.x + t * (.25 + seed * .2) + 11., 22.) - 11.; q.y += sin(t * .5 + seed * 40.) * .35; s = seed; vec4 m = modelViewMatrix * vec4(q, 1.); gl_PointSize = (26. + seed * 30.) / -m.z; gl_Position = projectionMatrix * m; }', fragmentShader: 'uniform float t, a; varying float s; void main(){ float d = max(0., 1. - length(gl_PointCoord * 2. - 1.)); gl_FragColor = vec4(vec3(1., .72, .4) * d * d * a * (.5 + .4 * sin(t * .9 + s * 50.)), 1.); }' })); seeds.frustumCulled = false;
  const leaves = Array.from({ length: 7 }, (_, i) => { const m = new THREE.Mesh(LEAFGEO, LEAFMAT[i % 2]); m.castShadow = true; m.userData = { s: i / 7 * 12, x: rand(-1.6, 1.6), z: rand(-1.2, 1.2) }; return m; });
  return Object.assign(group(seeds, ...leaves), { seeds, leaves });
}
const LEAFGEO = new THREE.CircleGeometry(0.075, 6).scale(0.7, 1.2, 1), LEAFMAT = [0xd98a2c, 0xc96f24].map(color => new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide }));

// ---------------- made behind the menu ----------------
const made = {}, PARTS = { bench: benchModel, tree: treeModel, view: viewModel, drift: driftModel, death, taxes: taxman }, get = k => (made[k] ??= PARTS[k]());
(async function ready() {
  while (!G.compile) await new Promise(r => setTimeout(r, 120));
  for (const k of Object.keys(PARTS)) {
    await new Promise(r => setTimeout(r, 900)); while (G.running && !G.userPaused && !G.player?.dead) await new Promise(r => setTimeout(r, 400));
    const m = get(k); if (m.pose) m.pose(0.5, 0, 0, 0); await G.compile(m.root ?? m).catch(() => {});
  }
})();

// ---------------- the way there ----------------
let place = null, S = null, guest = null, left = false, dim = 0, lights = null, windT = 0, chirpT = 3; // place: the bench in this world. S: you, on it
const spot = V(), gone = () => { place = S = guest = null; left = false; };
export const resting = () => !!S;
export function resetBench() {
  if (made.view) made.view.removeFromParent(); gone(); G.peace = G.still = false; G.calm = dim = 0; if (lights) tintLights(0); document.body.classList.remove('resting', 'peace'); line('');
}
const inQuiet = i => i >= QUIET_FROM && i < QUIET_TO;
export function updateBench(dt) {
  const p = G.player, w = G.world, i = laneOf(p.pos.z);
  if (place && place.world !== w) gone();
  const near = i > QUIET_FROM - THIN - 2 && i < QUIET_TO + 14, was = G.peace;
  G.still = i >= QUIET_FROM - THIN && i < QUIET_TO; G.peace = inQuiet(i); G.calm = !near ? 0 : i >= QUIET_TO ? clamp(1 - (i - QUIET_TO) / 5, 0, 1) : clamp((i - QUIET_FROM + THIN) / THIN, 0, 1);
  dim += ((!near ? 0 : i >= QUIET_TO - 3 ? clamp((QUIET_TO + 5 - i) / 8, 0, 1) : ease((i - QUIET_FROM + THIN) / (THIN + 4))) - dim) * decay(1.6, dt); if (!near && dim < 0.01) dim = 0;
  if (G.peace !== was) document.body.classList.toggle('peace', G.peace); // nothing to keep score of
  if (G.peace && !was) { G.stopLife?.(); resetChaos(); }
  if (was && !G.peace) pushRollerBack(17); // a fair start
  if (!near) { if (made.view?.parent) made.view.removeFromParent(); return; }
  const lane = w.lane(BENCH); if (lane && !lane.bench) install(lane, p);
  if (dim > 0.01) { const v = get('view'); if (!v.parent) G.scene.add(v); v.position.set(G.camera.position.x, 0, place ? place.z : -BENCH * LANE); v.sun.position.set(-34, 21, -420); v.sun.visible = !(G.night > 0); v.sun.lookAt(G.camera.position); v.disc.material.uniforms.a.value = v.halo.material.uniforms.a.value = dim; }
  if (!place) return;
  if (p.rewinding && p.pos.z - place.z < 6) left = true; // back where you were, not straight back onto the bench
  if (p.rewinding && S) { S = null; left = true; document.body.classList.remove('resting'); line(''); placeCamera(G.camera.position.clone(), p.pos, G.camera.fov); }
  // it is always somewhere you can see: it keeps level with you until it comes into view, and after that only moves while it is out of sight
  const ahead = p.pos.z - place.z, dx = place.x - p.pos.x;
  if (!S && !guest) { const wide = (ahead + 8) * 0.83 + 4; if (ahead > 44 && abs(dx) > 5) shift(p.pos.x + Math.sign(dx) * 5); else if (ahead > 0 && abs(dx) > wide) shift(p.pos.x + Math.sign(dx) * wide); }
  if (dim > 0.5) { if ((windT -= dt) < 0) { windT = rand(4, 7); sfx.breeze(); } if ((chirpT -= dt) < 0) { chirpT = rand(0.7, 3.2); sfx.cricket(); } }
  const d = place.drift; d.seeds.material.uniforms.t.value = G.time; d.seeds.material.uniforms.a.value = dim; for (const m of d.leaves) { const q = m.userData, t = (G.time + q.s) % 12, k = t / 6; m.visible = k < 1.4; const y = max(0.02, 3.4 - k * 3.5); m.position.set(place.treeX + q.x + (y > 0.03 ? sin(t * 1.5 + q.s) * 0.4 : 0) - min(k, 1) * 1.2, y, -1.5 + q.z); if (y > 0.03) m.rotation.set(sin(t * 2) * 0.8 + PI / 2, t, cos(t * 1.7) * 0.6); }
  company(dt);
  const reach = abs(dx) < 2.2 && abs(p.pos.z - place.z) < 1.3; if (left && !p.rewinding && (abs(dx) > 2.9 || abs(p.pos.z - place.z) > 2.6)) left = false;
  if (!S && reach && !left && !p.dead && !p.rewinding && !p.riding && !p.dive && !p.flying && p.pos.y < 1.2 && !(p.spinT > 0) && !G.mission) sit();
}
function install(lane, p) {
  const g = group(get('bench').clone(true)), tree = get('tree').clone(true), drift = get('drift'), x = clamp(p.pos.x + (Math.random() < 0.5 ? -1 : 1) * 2.6, -38, 38), side = 1; // the sun is a little to the left
  tree.position.set(side * 4.1, 0, -1.7); g.add(tree, drift); g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } }); lane.group.add(g); lane.bench = true;
  for (let i = BENCH - 5; i <= BENCH + 2; i++) { const l = G.world.lane(i); if (l) l.bench = true; } // a gravestone doesn't stand here, but it may be in the view
  place = { world: G.world, lane, g, z: lane.z, x: 0, drift, treeX: side * 4.1, solid: [-1, 0, 1].map(k => ({ x: 0, k, r: 0.55, h: 1 })) }; lane.obstacles.push(...place.solid); shift(x);
}
function shift(x) { place.x = clamp(x, -40, 40); place.g.position.x = place.x; for (const o of place.solid) o.x = place.x + o.k * 1.05; }

// ---------------- the light ----------------
const DUSK = { top: new THREE.Color(QUIET.skyTop), bot: new THREE.Color(QUIET.skyBot), sun: new THREE.Color(2.3, 0.92, 0.3), rim: new THREE.Color(0.34, 0.22, 0.3), sky: new THREE.Color(0.5, 0.36, 0.5), ground: new THREE.Color(0.42, 0.25, 0.14) };
export function dusk(top, bot) { if (dim > 0 && !(G.night > 0) && !(G.disco > 0)) { top.lerp(DUSK.top, dim); bot.lerp(DUSK.bot, dim); } }
function tintLights(k) { const { sun, rim, hemi, was } = lights; sun.color.copy(was[0]).lerp(DUSK.sun, k); rim.color.copy(was[1]).lerp(DUSK.rim, k); hemi.color.copy(was[2]).lerp(DUSK.sky, k); hemi.groundColor.copy(was[3]).lerp(DUSK.ground, k); G.scene.environmentIntensity = mix(was[4], was[4] * 0.42, k); }
export function duskLight(sun, rim, hemi) {
  lights ??= { sun, rim, hemi, was: [sun.color.clone(), rim.color.clone(), hemi.color.clone(), hemi.groundColor.clone(), G.scene.environmentIntensity] }; if (dim <= 0 && !lights.on) return; lights.on = dim > 0; tintLights(dim);
  const t = sun.target.position; sun.position.set(t.x + mix(-13, -5, dim), mix(24, 13.5, dim), t.z + mix(9, -42, ease(dim))); // round behind the hills in front of you
  rim.position.set(rim.target.position.x + mix(6, 9, dim), mix(9, 7, dim), rim.target.position.z + mix(-14, 14, dim)); // and a little cool light from behind, so nobody is only an outline
}

// ---------------- sitting down ----------------
const line = html => { let el = document.getElementById('benchLine'); if (!el) { if (!html) return; el = document.createElement('div'); el.id = 'benchLine'; el.className = 'keyhint'; document.body.append(el); } if (html) el.innerHTML = html; el.classList.toggle('on', !!html); };
function sit() {
  const p = G.player, side = p.pos.x - place.x < 0 ? -1 : 1, s = guest ? -Math.sign(guest.who.x) : side; // the free side
  if (p.vehicle) unequipVehicle(); p.buffs.clear(); p.riding = p.dive = p.tongue = null; p.slide = false; p.spinT = 0; clearActions(); resetChaos(); clearPhysics(); G.stopLife?.();
  Object.assign(G, { cine: 0, freeze: 0, quake: 0, upsideDown: 0, disco: 0, moonGravity: 0, night: 0, jelly: 0, boost: 0, rush: 0, camShake: 0, hitstop: 0, speedlines: 0 }); if (G.slow) G.slow.t = 0;
  document.getElementById('toast').classList.remove('on'); document.body.classList.add('resting'); parkCamera(); G.keys.clear(); p.vel.set(0, 0, 0); p.vy = 0;
  const way = [], z = p.pos.z - place.z, x = p.pos.x - place.x;
  if (z > -0.45) { if (abs(x) < 1.85 || z > 0.7) way.push([side * 2, max(0.75, min(z, 1.2))]); way.push([side * 2, -0.75]); }
  if (s !== side) way.push([side * 1.2, -1.15]); way.push([s * SLOT, -0.62]);
  S = { s, way, state: 'walk', t: 0, sat: 0, k: 0, from: { pos: G.camera.position.clone(), q: G.camera.quaternion.clone(), fov: G.camera.fov }, cam: 0, end: 0, look: 0 }; R.sat = R.sat ?? 0;
}
const m1 = new THREE.Matrix4(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), POLE = V(), a = V(), b = V(), hipAt = V();
// the body on the seat, feet on the ground if they reach, hands in the lap
function pose(p, w, t) {
  const r = p.rig, B = seated(r), m = r.model; if (!B) return; const lean = -0.1 + sin(t * 1.25) * 0.012, k = min(1, w);
  q1.setFromAxisAngle(a.set(1, 0, 0), -lean); b.set(0, B.crotch, B.hip.z).applyQuaternion(q1); const pos = V(0, SEAT, 0).sub(b);
  m.position.lerp(pos, k); m.position.y += sin(k * PI) * (B.L < 0.5 ? 0.22 : 0.05); m.quaternion.slerp(q1, k); m.scale.lerp(a.set(1, 1, 1), k); m.updateMatrix(); m1.copy(m.matrix).invert(); q2.copy(m.quaternion).invert();
  const legs = [[r.legL, r.kneeL, r.ankleL], [r.legR, r.kneeR, r.ankleR]], floor = -B.sole;
  legs.forEach(([hip, knee, ankle], i) => {
    const n = i ? 1 : -1; hipAt.set(n * B.hip.x, B.hip.y, B.hip.z).applyMatrix4(m.matrix); let y = hipAt.y - B.s * 0.98, z = hipAt.z - B.t * 0.97, pitch = 0;
    if (B.skirt || B.L < 0.34) { y = hipAt.y - B.L * 0.18; z = hipAt.z - B.L * 0.95; pitch = 0.5; } // legs too short for the edge of the seat stick straight out
    else if (y < floor) { y = floor; const drop = hipAt.y - floor, r2 = B.L * 0.985; z = hipAt.z - min(B.t * 1.02 + 0.05, Math.sqrt(max(0.01, r2 * r2 - drop * drop))); }
    else { const swing = sin(t * 1.7 + i * 2.2) * 0.13; z += swing * B.s; y += abs(swing) * 0.05; pitch = -0.18 + swing * 0.5; } // off the ground: they swing a little
    a.set(hipAt.x * 1.05, y, z).applyMatrix4(m1); POLE.set(n * 0.1, B.bird ? 0.1 : 0.9, B.bird ? 1 : -0.9).normalize();
    const shin = solve(hip, knee, B.t, B.s, B.bird ? 1 : -1, a, POLE, k); ankle.quaternion.slerp(shin.invert().multiply(q2).multiply(new THREE.Quaternion().setFromAxisAngle(b.set(1, 0, 0), pitch)).multiply(new THREE.Quaternion().setFromAxisAngle(b, B.flat)), k);
  });
  [[r.armL, r.elbowL], [r.armR, r.elbowR]].forEach(([arm, elbow], i) => { const n = i ? 1 : -1; a.set(n * max(0.07, B.hip.x * 0.85), SEAT + 0.17, SEAT_Z * 0 - max(0.2, B.t * 0.55)).applyMatrix4(m1); if (B.winged) POLE.set(n * 0.4, 0.8, 0.5); else POLE.set(n * 0.55, -0.7, 0.45); solve(arm, elbow, B.up, B.palm, B.winged ? -1 : 1, a, POLE.normalize(), k); });
}
export function updateRest(dt) {
  const p = G.player, s = S, X = place.x, Z = place.z; s.t += dt; s.cam += dt; p.grace = max(p.grace, 1); p.iframes = max(p.iframes, 1); p.stillT = 0; p.onGround = true;
  if (s.state === 'walk') {
    const [x, z] = s.way[0], dx = X + x - p.pos.x, dz = Z + z - p.pos.z, d = hypot(dx, dz), v = 2.7; p.pos.y = max(0, p.pos.y - dt * 6);
    if (d < v * dt + 0.03) { p.pos.x = X + x; p.pos.z = Z + z; s.way.shift(); if (!s.way.length) { s.state = 'turn'; s.t = 0; } } else { p.pos.x += dx / d * v * dt; p.pos.z += dz / d * v * dt; p.vel.set(dx / d * v, 0, dz / d * v); }
  } else p.vel.set(0, 0, 0);
  if (s.state === 'turn') { p.yaw = turnTo(p.yaw, 0, decay(9, dt)); if (s.t > 0.4) { s.state = 'sit'; s.t = 0; } }
  if (s.state === 'sit') { s.k = min(1, s.k + dt / 0.85); if (s.k >= 1) { s.state = 'sat'; s.t = 0; sfx.creak(); } }
  if (s.state === 'sat') { s.sat += dt; if (!p.dead) R.sat += dt; if (s.sat > STAY && !s.asked && !p.dead) { s.asked = true; line('<span><b>Arrows</b> get up</span><span><b>E</b> stay here for good</span>'); } }
  if (s.state === 'up') { s.k = max(0, s.k - dt / 0.5); if (s.k <= 0) return leave(); }
  const e = ease(s.k); if (s.state !== 'walk' && s.state !== 'turn') { p.yaw = turnTo(p.yaw, 0, decay(12, dt)); p.pos.z = Z + mix(s.state === 'up' ? -0.85 : -0.62, SEAT_Z, e); }
  p.animate(dt, false); if (e > 0) pose(p, e, G.time);
  // once somebody has sat down next to you, you look at them, and then you both look at the sun
  const c = guest?.sat ?? 0, to = c > 1.2 && c < 4 ? 0.75 * s.s : 0; s.look += (to - s.look) * decay(2.4, dt); if (e > 0) { p.rig.head.rotation.y = s.look * e; p.rig.head.rotation.x = mix(p.rig.head.rotation.x, 0, e); }
  if (p.rig.pet) { const q = p.rig.pet; q.position.lerp(a.set(X + s.s * 1.95, 0, Z - 0.55), decay(4, dt)); q.rotation.y = turnTo(q.rotation.y, 0, decay(4, dt)); }
  if (p.dead) { s.end += dt; p.deathT = s.end * 0.55; if (p.deathT > 1.6 && !p.shown) { p.shown = true; G.showDead(); } }
}
function leave() { const p = G.player, c = G.camera; S = null; left = true; line(''); document.body.classList.remove('resting'); p.pos.z = place.z - 0.95; p.grace = 2; p.history = []; const d = V(); c.getWorldDirection(d); placeCamera(c.position.clone(), c.position.clone().addScaledVector(d, 7), c.fov); }
export function restKey(k, repeat) {
  const s = S, p = G.player; if (k === 'Escape' || p.dead) return false;
  if (/^(Arrow.*|Shift| )$/.test(k)) { if (/^Arrow/.test(k)) G.keys.add(k); if (!repeat && s.state !== 'up') { if (s.k < 0.02 && s.state === 'walk') return true; s.state = 'up'; s.t = 0; line(''); if (s.k > 0.5) sfx.creak(); } }
  else if (k.toLowerCase() === 'e' && s.asked && s.state === 'sat' && !repeat) stay();
  return true;
}
function stay() {
  const p = G.player; line(''); p.dead = true; p.shown = false; p.deathCause = 'bench'; p.deathT = 0; p.deathFrom = p.pos.clone(); R.side = S.s < 0 ? 'left' : 'right';
  document.getElementById('deadTitle').textContent = 'YOU STAYED'; died('bench');
}

// ---------------- company ----------------
function company(dt) {
  if (!guest) { if (!S || S.state !== 'sat' || S.sat < COMES) return; const who = get(chaser() === 'taxes' ? 'taxes' : 'death'), n = -S.s; who.x = n * SLOT; who.sat = 0; who.root.position.set(n * 9, 0, 5.5); who.root.rotation.y = 0; place.g.add(who.root); guest = { who, way: [[n * 2.35, 0.9], [n * 2.35, -0.95], [n * SLOT, -0.8]], k: 0, sat: 0, yaw: n * 0.9, look: 0, go: 1 }; }
  const g = guest, o = g.who.root; let v = 0;
  if (g.way.length) {
    const [x, z] = g.way[0], dx = x - o.position.x, dz = z - o.position.z, d = hypot(dx, dz); v = 1.75;
    if (d < 0.06) g.way.shift(); else { o.position.x += dx / d * v * dt; o.position.z += dz / d * v * dt; g.yaw = turnTo(g.yaw, atan2(-dx, -dz), decay(4, dt)); }
  } else if (g.k < 1) { g.yaw = turnTo(g.yaw, 0, decay(4.5, dt)); if (abs(g.yaw) < 0.12) { if (!g.k) g.z = o.position.z; g.k = min(1, g.k + dt / 1.5); o.position.z = mix(g.z, SEAT_Z, ease(g.k)); if (g.k >= 1) sfx.creak(); } }
  else { g.sat += dt; g.yaw = turnTo(g.yaw, 0, decay(4, dt)); }
  g.go += ((v ? 1 : 0) - g.go) * decay(5, dt); g.who.sat = g.sat; const t = g.sat % 41, look = S && t > 5.5 && t < 9 && g.sat < 41 ? Math.sign(g.who.x) * 0.7 : 0; g.look += (look - g.look) * decay(1.8, dt); // looks at you once
  o.rotation.y = g.yaw; g.who.pose(g.k > 0 && g.k < 1 ? ease(g.k) : g.k, G.time, g.look, g.go);
}

// ---------------- the camera: behind the two of you, and never quite still ----------------
const cq = new THREE.Quaternion(), look = V(), cp = V();
export function restCamera(dt) {
  const c = G.camera, s = S.s, t = G.time, k = ease(S.cam / 3.4), far = ease(S.sat / 40), e = ease(S.end / 9), mid = ease(S.end / 3);
  cp.set(place.x + s * mix(mix(3.1, 1.1, far), 0.5, mid) + sin(t * 0.13) * 0.14, mix(1.95, 1.72, far) + sin(t * 0.17) * 0.04 + e * 0.9, place.z + mix(5.2, 5.9, far) + mid * 0.8 + e); look.set(place.x - s * mix(mix(0.35, 0.1, far), 0, mid), mix(1.05, 1.28, far) + e * 1.1, place.z - 2.5);
  m1.lookAt(cp, look, c.up.set(0, 1, 0)); cq.setFromRotationMatrix(m1); c.position.lerpVectors(S.from.pos, cp, k); c.quaternion.slerpQuaternions(S.from.q, cq, k); c.fov = mix(S.from.fov, 40, k); c.updateProjectionMatrix();
}

// for testing, from the browser console only: G.nearBench() puts you 30 lanes short of it, G.nearBench(5) five
G.nearBench = (n = 30) => { const p = G.player; if (!G.running || !p) return; let i = BENCH - n; p.maxLane = i; p.pos.set(p.pos.x, 0, -i * LANE); G.world.ensure(i - 11, i + 34); while (G.world.lane(i)?.type !== 'ground') i--; p.pos.z = -i * LANE; p.vel.set(0, 0, 0); p.history = []; p.grace = 3; pushRollerBack(16); placeCamera(p.pos.clone().add(V(1.4, 7.8, 7.6)), p.pos.clone()); return i; };
