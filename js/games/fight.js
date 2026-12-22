import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, rand, pick, clamp, toast } from '../game.js';
import { burst, sparks, dust, smoke, flash, fireball, impactStar, glow, sfx } from '../fx.js';
import { cloneVariant, tint } from '../bake.js';
import { MATTE, GLOSS, PAINT, LAMP, at, size, group, ball, tube, block, slab, pill, cone, hoop, rod, blob, shell, shopSign, weld } from '../kit.js';
import { groundMat } from '../textures.js';
import { makeVehicle, makeProp } from '../vehicles.js';
import { makeCharacter } from '../characters.js';
import { measure, cadence, sprint } from '../run.js';
import { C, addHit, setSlow, hitstop } from '../combat.js';

// A street brawl seen from the side. You against somebody with a grievance.
const { sin, cos, abs, min, max, sign, PI } = Math;
const EDGE = 5.6, LIMIT = 36, GRAV = -27;
const grp = (p, x = 0, y = 0, z = 0) => { const g = at(new THREE.Group(), x, y, z); p.add(g); return g; };

// ======================= shared with the other games =======================
// A crowd: two instanced meshes (clothes, and skin with hair), hopping in the vertex shader.
let bodyGeo, skinGeo;
export function people(list) { // [{ x, y, z, yaw?, s? }]
  if (!bodyGeo) {
    const mark = (g, lift) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); g.setAttribute('lift', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(lift), 1)); return g; };
    bodyGeo = mergeGeometries([mark(tint(new THREE.CapsuleGeometry(0.2, 0.36, 2, 7).translate(0, 0.62, 0), 0xffffff), 0), mark(tint(new THREE.CylinderGeometry(0.17, 0.14, 0.44, 6, 1, true).translate(0, 0.22, 0), 0x3a3f4c), 0)]);
    const arm = s => mark(tint(new THREE.CylinderGeometry(0.045, 0.055, 0.5, 5).rotateZ(s * -0.3).translate(s * 0.27, 1.05, 0), 0xffffff), 1);
    skinGeo = mergeGeometries([mark(tint(new THREE.SphereGeometry(0.17, 8, 6).translate(0, 1.12, 0), 0xffffff), 0), mark(tint(new THREE.SphereGeometry(0.182, 8, 4, 0, 6.3, 0, 1.5).rotateX(-0.25).translate(0, 1.14, 0), 0x4a3426), 0), arm(-1), arm(1)]);
  }
  const u = { t: { value: 0 }, hype: { value: 0 } }, mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  mat.onBeforeCompile = s => {
    s.uniforms.uT = u.t; s.uniforms.uHype = u.hype;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float lift; uniform float uT; uniform float uHype;').replace('#include <begin_vertex>', `#include <begin_vertex>
      float rn = fract(sin(dot(instanceMatrix[3].xz, vec2(12.98, 78.23))) * 43758.5), hp = clamp(uHype * 1.6 - rn * 0.6, 0., 1.);
      transformed.y += abs(sin(uT * (6. + rn * 3.) + rn * 6.28)) * hp * 0.34 - lift * (1. - hp) * 0.42;
      transformed.x += sin(uT * 1.3 + rn * 6.28) * 0.03 * position.y;`);
  };
  mat.customProgramCacheKey = () => 'people';
  const body = new THREE.InstancedMesh(bodyGeo, mat, list.length), skin = new THREE.InstancedMesh(skinGeo, mat, list.length), o = new THREE.Object3D(), c = new THREE.Color();
  list.forEach((p, i) => {
    o.position.set(p.x, p.y, p.z); o.rotation.y = p.yaw ?? 0; o.scale.setScalar((p.s ?? 1) * rand(0.9, 1.1)); o.updateMatrix(); body.setMatrixAt(i, o.matrix); skin.setMatrixAt(i, o.matrix);
    body.setColorAt(i, c.set(p.shirt ?? pick([0xa83e38, 0x3a5f94, 0xd6d0c2, 0xc89c38, 0x4a7a5c, 0x54586a, 0xb8683a, 0x7a5a8a]))); skin.setColorAt(i, c.set(pick([0xf1c27d, 0xe0ac69, 0x8d5524, 0xffdbac, 0x6a4326])));
  });
  const g = group(body, skin); let want = 0.1, now = 0.1;
  g.cheer = v => { want = max(want, v); };
  g.tick = (dt, calm = 0.08) => { want += (calm - want) * (1 - Math.exp(-0.9 * dt)); now += (want - now) * (1 - Math.exp(-9 * dt)); u.hype.value = now; u.t.value += dt; };
  return g;
}
// Poses any rig: rig.flex and the sprint give the legs, then a pose is added on top and eased towards.
const REST = { aLx: 0, aLz: 0, aRx: 0, aRz: 0, eL: 0, eR: 0, lL: 0, lR: 0, lz: 0, kick: 0, rx: 0, ry: 0, rz: 0, y: 0, z: 0, fist: 0, fistL: 0, sq: 0 };
export function poser(rig) {
  measure(rig);
  const q = { ...REST }, w = { ...REST }; let phase = rand(0, 6), gait = 0;
  return {
    w, clear() { Object.assign(w, REST); }, snap() { Object.assign(q, w); },
    apply(dt, { spd = 0, back = false, air = false, quick = 18 } = {}) {
      const k = 1 - Math.exp(-quick * dt), m = rig.model, R = rig.run;
      for (const n in q) q[n] += (w[n] - q[n]) * k;
      gait += ((spd > 0.4 && !air ? min(1, spd / 3) : 0) - gait) * (1 - Math.exp(-12 * dt));
      phase += dt * (back ? -1 : 1) * (R ? cadence(rig, spd) : 4 + spd * 1.9);
      m.rotation.set(0, 0, 0); m.position.set(0, 0, 0); m.scale.set(1 - q.sq * 0.5, 1 + q.sq, 1 - q.sq * 0.5);
      for (const j of [rig.legL, rig.legR]) j?.rotation.set(0, 0, 0);
      rig.flex?.(phase, gait * 0.8, air);
      if (R && gait > 0.02 && !air) sprint(rig, { phase, spd, g: gait, lean: 0.05, arms: false });
      else if (!R && rig.legL) { const s = sin(phase) * 0.8 * gait; rig.legL.rotation.x = s; rig.legR.rotation.x = -s; m.position.y = abs(cos(phase)) * 0.1 * gait; m.rotation.z = cos(phase) * 0.06 * gait; }
      if (rig.flex) m.position.y -= (0.03 + sin(G.time * 3) * 0.015) * (1 - gait);
      m.rotation.x += q.rx; m.rotation.y += q.ry; m.rotation.z += q.rz; m.position.y += q.y; m.position.z += q.z;
      rig.armL.rotation.set(q.aLx, 0, q.aLz); rig.armR.rotation.set(q.aRx, 0, q.aRz);
      if (rig.legL) { rig.legL.rotation.x += q.lL; rig.legR.rotation.x += q.lR; rig.legL.rotation.z -= q.lz; rig.legR.rotation.z += q.lz; rig.legR.scale.setScalar(1 + q.kick * 0.45); }
      if (rig.kneeR && q.kick > 0.01) { const flat = R?.back ? 0 : -(rig.kneeR.parent === rig.legR ? 0 : rig.kneeR.parent.rotation.x) * 0.4; rig.kneeR.rotation.x += (flat - rig.kneeR.rotation.x) * q.kick; }
      if (!R?.winged && rig.elbowL) { rig.elbowL.rotation.x = q.eL; rig.elbowR.rotation.x = q.eR; }
      (rig.elbowL ?? rig.armL).scale.setScalar(1 + q.fistL * 0.8); (rig.elbowR ?? rig.armR).scale.setScalar(1 + q.fist * 0.8);
    },
  };
}
// a word on a bubble, for telling people what to do
export function bubble(word, small, bg, tall = 1) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
  x.lineJoin = 'round'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = bg; x.strokeStyle = '#17201a'; x.lineWidth = 16;
  x.beginPath(); x.roundRect(14, 14, 484, 182, 44); x.moveTo(216, 190); x.lineTo(256, 246); x.lineTo(300, 190); x.stroke(); x.fill();
  x.fillStyle = '#fff6dc'; x.lineWidth = 12; x.font = '112px "Lilita One", sans-serif'; x.strokeText(word, 256, small ? 84 : 108, 450); x.fillText(word, 256, small ? 84 : 108, 450);
  if (small) { x.font = '44px "Lilita One", sans-serif'; x.fillText(small, 256, 162, 440); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, toneMapped: false, fog: false })); s.renderOrder = 20; s.scale.set(1.9 * tall, 0.95 * tall, 1); s.visible = false;
  return s;
}

// ======================= the street =======================
let street = null;
const lost = () => group(at(block(3.8, 3.6, 1.5, 0xc2b8a6), 0, 1.8, 0)); // in case the scenery pool is empty
function buildStreet() {
  const g = new THREE.Group(), flat = (w, d, mat, x, y, z) => { const m = at(new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-PI / 2), mat), x, y, z); m.receiveShadow = true; g.add(m); };
  flat(80, 12, groundMat('concrete'), 0, 0, 3.8); flat(80, 7.4, groundMat('asphalt'), 0, -0.14, -5.9); flat(80, 14, groundMat('concrete'), 0, 0, -16.6);
  const bits = new THREE.Group();
  for (const z of [-2.24, -9.56]) for (let x = -39; x < 40; x += 2) bits.add(at(slab(1.97, 0.18, 0.22, x % 4 ? 0xb4b0a6 : 0xa6a298, MATTE, 0.02), x, -0.07, z));
  for (let x = -38; x < 40; x += 4) bits.add(at(block(1.9, 0.01, 0.13, 0xe8e2cc), x, -0.13, -5.9));
  for (let x = -38; x < 40; x += 2) bits.add(at(block(0.03, 0.006, 12, 0x8d897f), x, 0.002, 3.8)); // paving joints
  for (const z of [-0.6, 1.4, 3.4]) bits.add(at(block(80, 0.006, 0.03, 0x8d897f), 0, 0.002, z));
  bits.add(at(tube(0.5, 0.5, 0.015, 0x5a5d60, GLOSS, 24), -2.6, 0.005, 1.6), at(tube(0.42, 0.42, 0.02, 0x4a4d50, GLOSS, 24), -2.6, 0.007, 1.6));
  weld(bits); bits.traverse(o => { if (o.isMesh) o.receiveShadow = true; }); g.add(bits);
  for (let i = 0, x = -22; x < 24; i++) { const tall = i % 3 === 1, m = cloneVariant(tall ? 'city tenement' : 'home shop', 1, lost), w = tall ? 5.7 : 4.1; m.position.set(x + w / 2, 0, -12.4); g.add(m); x += w; }
  for (let i = 0; i < 9; i++) { const m = cloneVariant('city ' + ['slab', 'stepped', 'office', 'wedge'][i % 4], 1, lost); m.position.set(-34 + i * 8.6, 0, -23 - i % 2 * 6); m.scale.setScalar(0.8); g.add(m); }
  for (const [k, x, z, r] of [['lamp', -4.6, -1.75, 0], ['lamp', 5.2, -1.75, 0], ['trash', -6.6, -1.6, 0], ['hydrant', -3.1, -1.75, 0], ['papers', -7.8, -1.5, 0.2], ['bags', 7.3, -1.3, 0], ['meter', -5.7, -1.85, 0], ['planter', 8.6, 1.2, 0], ['planter', -8.8, 1.2, 0], ['bench', -10.4, -1.2, PI]]) { const p = makeProp(k).mesh; at(p, x, 0, z, 0, r); g.add(p); }
  // people who have stopped to watch
  g.crowd = people([...Array.from({ length: 30 }, (_, i) => ({ x: -15 + i * 1.03 + rand(-0.3, 0.3), y: 0, z: -10.4 - i % 2 * 0.6 + rand(-0.2, 0.2), s: 1.25 })), ...[-10.6, -9.7, -9.1, 9.3, 10, 10.9].map(x => ({ x, y: 0, z: rand(-0.8, 0.6), yaw: -sign(x) * 1.3, s: 1.25 }))]);
  g.add(g.crowd);
  return g;
}

// ======================= the opposition =======================
// They all face -z and share joint names with the playable characters, so the same poses fit everybody.
const part = (parent, key, make, x = 0, y = 0, z = 0) => { const m = cloneVariant('fight ' + key, 1, make); m.position.set(x, y, z); m.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); parent.add(m); return m; };
function frame({ hipY, hipX, shoulderY, shoulderX, upper }) {
  const root = new THREE.Group(), model = grp(root), arm = s => { const a = grp(model, s * shoulderX, shoulderY), e = grp(a, 0, -upper); return [a, e]; };
  const [armL, elbowL] = arm(-1), [armR, elbowR] = arm(1);
  return { root, model, armL, armR, elbowL, elbowR, legL: grp(model, -hipX, hipY), legR: grp(model, hipX, hipY) };
}
const SKIN = 0xe59a78, VEST = 0xf0ead8;
function gary() {
  const r = frame({ hipY: 0.72, hipX: 0.27, shoulderY: 1.62, shoulderX: 0.58, upper: 0.42 });
  part(r.model, 'gary body', () => {
    const g = group(at(size(ball(0.6, VEST, MATTE, 24, 18), 1.05, 1.0, 0.98), 0, 1.13, -0.06), at(size(ball(0.5, VEST, MATTE, 20, 14), 1.02, 0.7, 0.72), 0, 1.5, 0.02), at(size(ball(0.565, 0x34486a, MATTE, 24, 14), 1.04, 0.62, 0.95), 0, 0.84, -0.02), at(size(hoop(0.57, 0.05, 0x3a2418, GLOSS, 8, 30), 1.04, 0.97, 1), 0, 0.99, -0.03, PI / 2), at(slab(0.18, 0.14, 0.05, 0xd8b048, PAINT, 0.02), 0, 0.97, -0.62));
    for (const s of [-1, 1]) { g.add(at(size(ball(0.2, SKIN, MATTE, 14, 10), 1, 0.9, 0.95), s * 0.53, 1.62, 0.02)); g.add(at(size(hoop(0.585, 0.035, 0xc23238, MATTE, 6, 40), 1, 1.28, 1.6), s * 0.23, 1.24, -0.03, 0, PI / 2 - s * 0.12)); }
    g.add(at(size(ball(0.12, 0xd98a68, MATTE, 10, 8), 1.4, 0.5, 0.5), 0, 0.78, -0.55)); // the belly gets out
    for (let i = 0; i < 7; i++) g.add(at(ball(0.035, 0x6a4026, MATTE, 5, 4), sin(i * 2.4) * 0.14, 1.62 + cos(i * 1.7) * 0.05, -0.3 - abs(cos(i * 1.7)) * 0.03));
    return g;
  });
  r.head = grp(r.model, 0, 1.9, -0.1);
  r.face = part(r.head, 'gary head', () => {
    const g = group(at(size(ball(0.3, SKIN, MATTE, 24, 18), 1, 1.06, 1), 0, 0.12, 0), at(ball(0.085, 0xd8705c, MATTE, 14, 10), 0, 0.09, -0.32), at(size(ball(0.2, 0xe08a6c, MATTE, 14, 10), 1.2, 0.6, 0.8), 0, -0.08, -0.12));
    for (const s of [-1, 1]) g.add(at(size(ball(0.15, 0xb8501c, MATTE, 14, 10), 1.35, 0.62, 0.62), s * 0.13, -0.015, -0.29, 0, 0, s * -0.35), at(cone(0.06, 0.2, 0xb8501c, MATTE, 8), s * 0.35, -0.02, -0.27, 0, 0, s * -1.2), at(ball(0.085, 0xf6f2e6, GLOSS, 12, 9), s * 0.115, 0.2, -0.245), at(ball(0.036, 0x18181a, GLOSS, 8, 6), s * 0.1, 0.19, -0.325), at(slab(0.21, 0.065, 0.08, 0x9a4218, MATTE, 0.02), s * 0.12, 0.3, -0.29, 0, 0, s * 0.42), at(ball(0.075, SKIN, MATTE, 10, 8), s * 0.3, 0.1, 0.02), at(size(ball(0.15, 0xb8501c, MATTE, 12, 9), 0.6, 1, 1.1), s * 0.25, 0.09, 0.12));
    g.add(at(size(ball(0.15, 0xffd9c0, GLOSS, 10, 6), 1, 0.2, 0.8), -0.06, 0.415, -0.07, -0.1)); return g; // the shine
  });
  for (const [a, e, s] of [[r.armL, r.elbowL, -1], [r.armR, r.elbowR, 1]]) {
    part(a, 'gary upper', () => group(at(pill(0.135, 0.26, SKIN, MATTE, 12), 0, -0.2, 0)));
    part(e, 'gary fore', () => { const g = group(at(pill(0.115, 0.22, SKIN, MATTE, 12), 0, -0.14, 0), at(size(ball(0.17, 0x5a3a26, GLOSS, 14, 10), 0.9, 1, 1.05), 0, -0.37, 0), at(tube(0.12, 0.14, 0.1, 0x4a2e1c, GLOSS), 0, -0.25, 0)); for (let i = 0; i < 4; i++) g.add(at(ball(0.06, SKIN, MATTE, 8, 6), 0, -0.47, -0.105 + i * 0.07)); return g; });
    if (s > 0) part(e, 'gary wheel', () => { const g = group(at(hoop(0.36, 0.05, 0x24262a, GLOSS, 10, 28), 0, 0, 0), at(tube(0.1, 0.1, 0.08, 0x3a3d44, GLOSS), 0, 0, 0, PI / 2), at(tube(0.03, 0.03, 0.5, 0xb8bcc0, PAINT, 8), 0, 0, 0.26, PI / 2)); for (const t of [0, 2.1, 4.2]) g.add(at(block(0.07, 0.32, 0.03, 0xb8bcc0, PAINT), sin(t) * 0.18, cos(t) * 0.18, 0, 0, 0, -t)); g.rotation.y = PI / 2; return group(g); }, 0, -0.75, 0);
  }
  for (const l of [r.legL, r.legR]) part(l, 'gary leg', () => group(at(tube(0.25, 0.21, 0.32, 0x34486a, MATTE, 14), 0, -0.08, 0), at(tube(0.11, 0.1, 0.42, SKIN, MATTE, 12), 0, -0.36, 0), at(tube(0.115, 0.11, 0.2, 0xf2efe6, MATTE, 12), 0, -0.54, 0), at(slab(0.24, 0.07, 0.46, 0x6a4326, MATTE, 0.03), 0, -0.68, -0.07), at(slab(0.26, 0.06, 0.1, 0x6a4326, MATTE, 0.02), 0, -0.59, -0.15), at(size(ball(0.12, 0xf2efe6, MATTE, 12, 8), 0.95, 0.6, 1.6), 0, -0.61, -0.08)));
  return r;
}
function souper() {
  const r = frame({ hipY: 0.42, hipX: 0.34, shoulderY: 1.5, shoulderX: 0.78, upper: 0.42 }), RED = 0xb8392e;
  part(r.model, 'soup body', () => {
    const g = group(at(slab(1.4, 2.1, 0.86, RED, GLOSS, 0.09), 0, 1.45, 0), at(slab(1.14, 1.0, 0.06, 0x2a2320, MATTE, 0.02), 0, 1.36, -0.42), at(slab(1.28, 0.42, 0.08, 0xf2e3c0, GLOSS, 0.03), 0, 0.63, -0.42), at(slab(0.8, 0.2, 0.06, 0x2a2320, MATTE, 0.02), 0, 0.62, -0.46), at(slab(1.46, 0.1, 0.92, 0x8a2a22, GLOSS, 0.03), 0, 0.42, 0));
    for (let y = 0; y < 3; y++) { g.add(at(block(1.12, 0.03, 0.14, 0xb8bcc0, PAINT), 0, 0.93 + y * 0.32, -0.47)); for (let i = 0; i < 5; i++) if (!(y === 2 && i === 3)) g.add(at(tube(0.085, 0.085, 0.21, [0xd8b048, 0xe8e2d0, 0x5a8a4a, 0xd06a30][(i + y * 2) % 4], GLOSS, 12), -0.42 + i * 0.21, 1.05 + y * 0.32, -0.48), at(tube(0.088, 0.088, 0.025, 0xc4c8cc, PAINT, 12), -0.42 + i * 0.21, 1.165 + y * 0.32, -0.48)); }
    const s = shopSign('SOUP', 1.16, 0.3); s.rotation.y = PI; g.add(at(s, 0, 2.03, -0.45, 0, PI)); return g;
  });
  r.head = grp(r.model, 0, 2.5, 0);
  r.face = part(r.head, 'soup eyes', () => { const g = group(at(tube(0.4, 0.52, 0.16, 0xe8e2d0, GLOSS, 20), 0, 0.02, 0), at(ball(0.15, 0xffa030, LAMP, 14, 8), 0, 0.12, 0.12)); for (const s of [-1, 1]) g.add(at(ball(0.2, 0xf6f2e6, GLOSS, 16, 12), s * 0.23, 0.16, -0.26), at(ball(0.075, 0x18181a, GLOSS, 10, 8), s * 0.2, 0.15, -0.44), at(slab(0.42, 0.12, 0.16, 0x7a241c, GLOSS, 0.03), s * 0.23, 0.34, -0.34, 0, 0, s * 0.45)); return g; });
  for (const [a, e] of [[r.armL, r.elbowL], [r.armR, r.elbowR]]) {
    const hose = n => { const g = group(at(tube(0.075, 0.075, n * 0.075, 0x3a3d44, MATTE, 10), 0, -n * 0.0375, 0)); for (let i = 0; i < n; i++) g.add(at(hoop(0.08, 0.026, 0x6a6f78, GLOSS, 6, 14), 0, -i * 0.075 - 0.03, 0, PI / 2)); return g; };
    part(a, 'soup hose', () => group(at(ball(0.14, 0x4a4d54, GLOSS), 0, 0, 0), hose(6)));
    part(e, 'soup glove', () => group(hose(5), at(size(ball(0.25, 0xe0a030, GLOSS, 18, 12), 0.95, 1.1, 1.05), 0, -0.54, 0), at(size(ball(0.11, 0xe0a030, GLOSS, 12, 8), 1, 1.4, 1), 0, -0.44, -0.22, 0.5), at(tube(0.15, 0.18, 0.14, 0xf0ead8, GLOSS), 0, -0.36, 0)));
  }
  for (const l of [r.legL, r.legR]) part(l, 'soup leg', () => group(at(tube(0.12, 0.12, 0.3, 0x4a4d54, GLOSS), 0, -0.13, 0), at(slab(0.34, 0.2, 0.56, 0x2a2c32, GLOSS, 0.06), 0, -0.31, -0.08)));
  return r;
}
function bird(i) { // one large, hard pigeon. Its feet are at the origin
  const g = new THREE.Group(), c = [0x7d8796, 0x98a0ac, 0x6a7280][i];
  part(g, 'bird body' + i, () => {
    const b = group(at(size(ball(0.44, c, MATTE, 22, 16), 1, 0.92, 1.12), 0, 0.42, 0.02), at(size(ball(0.3, 0x4f7d72, GLOSS, 18, 12), 1, 0.85, 1), 0, 0.72, -0.18), at(size(ball(0.27, 0x7a4f86, GLOSS, 18, 12), 1.05, 0.5, 1.08), 0, 0.62, -0.21), at(size(ball(0.24, c, MATTE, 18, 14), 1, 1, 1.05), 0, 0.98, -0.24), at(cone(0.075, 0.24, 0x3a3a40, GLOSS, 10), 0, 0.94, -0.56, -PI / 2 - 0.15), at(size(ball(0.075, 0xe8e6e0, MATTE, 10, 8), 1.2, 0.8, 1), 0, 1.0, -0.47), at(slab(0.5, 0.05, 0.55, c, MATTE, 0.02), 0, 0.42, 0.62, 0.35), at(slab(0.52, 0.055, 0.12, 0x33383f, MATTE, 0.02), 0, 0.33, 0.84, 0.35));
    for (const s of [-1, 1]) b.add(at(ball(0.075, 0xf08a28, GLOSS, 12, 8), s * 0.155, 1.03, -0.4), at(ball(0.036, 0x141416, GLOSS, 8, 6), s * 0.165, 1.03, -0.465), at(slab(0.16, 0.05, 0.07, 0x3a424e, MATTE, 0.015), s * 0.14, 1.12, -0.41, 0, 0, s * 0.45));
    if (i === 0) for (let k = 0; k < 9; k++) { const a = k / 8 * PI * 1.1 - PI * 0.55; b.add(at(hoop(0.05, 0.02, 0xe8b830, PAINT, 6, 12), sin(a) * 0.31, 0.66 - cos(a) * 0.12, -0.2 - cos(a) * 0.3, k % 2, a)); } // the leader has a chain
    if (i === 1) b.add(at(size(ball(0.26, 0xb8392e, MATTE, 18, 10), 1, 0.62, 1), 0, 1.1, -0.2), at(slab(0.36, 0.03, 0.26, 0xb8392e, MATTE, 0.012), 0, 1.08, -0.46)); // a cap
    if (i === 2) b.add(at(slab(0.44, 0.1, 0.05, 0x17171a, GLOSS, 0.02), 0, 1.03, -0.475), at(slab(0.03, 0.18, 0.03, 0xd8b080, MATTE, 0.01), 0.1, 0.92, -0.62, 1.2)); // shades
    return b;
  });
  g.wings = [-1, 1].map(s => { const w = grp(g, s * 0.4, 0.62, -0.02); part(w, 'bird wing' + i + s, () => { const b = group(at(size(ball(0.3, c, MATTE, 14, 10), 0.32, 1.35, 1), 0, -0.24, 0.05)); for (let k = 0; k < 4; k++) b.add(at(slab(0.05, 0.42 - k * 0.04, 0.12, k % 2 ? 0x4a525e : c, MATTE, 0.02), 0, -0.5 + k * 0.03, -0.1 + k * 0.11, 0.15 * k)); return b; }); return w; });
  return g;
}
function cooCrew() { // three pigeons, stacked, looking for trouble
  const r = frame({ hipY: 0.34, hipX: 0.17, shoulderY: 0.9, shoulderX: 0.42, upper: 0.3 }); r.model.remove(r.armL, r.armR);
  for (const l of [r.legL, r.legR]) part(l, 'bird leg', () => { const g = group(at(tube(0.045, 0.045, 0.32, 0xd8705a, GLOSS, 8), 0, -0.15, 0)); for (const a of [-0.5, 0, 0.5]) g.add(rod([0, -0.31, 0], [sin(a) * 0.24, -0.33, -cos(a) * 0.26], 0.035, 0xd8705a, GLOSS)); return g; });
  r.birds = []; let on = grp(r.model, 0, 0.3, 0);
  for (let i = 2; i >= 0; i--) { const b = bird(i); on.add(b); r.birds.unshift(b); on = b; b.position.y = i === 2 ? 0 : 0.86; } // [leader on top, middle, bottom]
  [r.armL, r.armR] = r.birds[1].wings; r.elbowL = r.elbowR = null; r.face = r.birds[0]; r.head = r.birds[0];
  r.extra = (f, dt, t) => {
    f.wob = (f.wob ?? 0) + (f.wobV ??= 0) * dt; f.wobV += (-f.wob * 190 - f.wobV * 7) * dt;
    r.birds.forEach((b, i) => {
      if (b.gone) return;
      b.rotation.z = f.wob * (0.5 + (2 - i) * 0.3) + sin(t * 4 - i) * 0.03; if (i < 2) b.position.y = 0.86 + abs(sin(t * 7 + i)) * 0.03;
      if (i !== 1) b.wings.forEach((w, k) => { w.rotation.x = r.armR.rotation.x * 0.85; w.rotation.z = (k ? 1 : -1) * (abs(r.armR.rotation.z) + sin(t * 12 + i) * 0.05); });
    });
  };
  return r;
}
// tell: what to do about it. smash and throw can be blocked, charge and stomp have to be jumped
const FOES = [
  { id: 'gary', name: 'GARY THE PARKER', short: 'GARY', make: gary, tall: 2.3, wide: 0.6, bits: [0xb8501c, 0xf0ead8, 0xc23238], moves: ['smash', 'charge', 'smash', 'throw'], won: 'PARKING DISPUTE SETTLED', lost: 'GARY PARKS WHERE HE LIKES', hi: 'THAT IS MY SPACE',
    shot: () => group(at(hoop(0.27, 0.11, 0x1c1c1f, MATTE, 10, 22), 0, 0, 0), at(tube(0.17, 0.17, 0.12, 0xb8bcc2, PAINT, 12), 0, 0, 0, PI / 2)) },
  { id: 'soup', name: 'ANGRY SOUP MACHINE', short: 'SOUP MACHINE', make: souper, tall: 2.8, wide: 0.75, bits: [0xe8882c, 0xd8b048, 0xe8e2d0], moves: ['stomp', 'smash', 'throw', 'smash'], won: 'REFUND RECEIVED', lost: 'NO REFUNDS', hi: 'EXACT CHANGE ONLY',
    shot: () => group(at(tube(0.17, 0.17, 0.42, 0xd06a30, GLOSS), 0, 0, 0), at(tube(0.175, 0.175, 0.05, 0xc4c8cc, PAINT), 0, 0.2, 0), at(tube(0.175, 0.175, 0.05, 0xc4c8cc, PAINT), 0, -0.2, 0)) },
  { id: 'coo', name: 'THE COO CREW', short: 'THE COO CREW', make: cooCrew, tall: 3.1, wide: 0.5, bits: [0x7d8796, 0xb8c0cc, 0x4f7d72], moves: ['smash', 'throw', 'charge', 'smash'], won: 'GANG DISBANDED', lost: 'PIGEONS RUN THIS STREET', hi: 'THIS IS OUR BENCH',
    shot: () => group(at(slab(0.5, 0.42, 0.16, 0xc98a45, MATTE, 0.06), 0, 0, 0), at(slab(0.42, 0.34, 0.18, 0xf0d8a8, MATTE, 0.05), 0, 0, 0)) },
];
const signModel = () => group(at(tube(0.42, 0.42, 0.05, 0xc8282e, GLOSS, 28), 0, 0, 0, PI / 2), at(tube(0.45, 0.45, 0.035, 0xf2efe6, GLOSS, 28), 0, 0, 0.005, PI / 2), at(slab(0.56, 0.14, 0.07, 0xf2efe6, GLOSS, 0.01), 0, 0, -0.005), at(tube(0.03, 0.03, 1.1, 0x9a9ea6, GLOSS, 8), 0, -0.55, 0.05));
let lastFoe = null, signs = null;
const tells = () => signs ??= { BLOCK: bubble('BLOCK!', 'Down', '#2f6fb8'), JUMP: bubble('JUMP!', 'Space', '#c8302e') };

const ATK = {
  punch: { dur: 0.24, hit: 0.075, reach: 1.5, dmg: 3, kb: 1.6, stop: 0.05, meter: 0.08 },
  kick: { dur: 0.4, hit: 0.14, reach: 1.75, dmg: 5.6, kb: 4.4, stop: 0.09, meter: 0.12 },
  dive: { dur: 0.5, hit: 0.05, reach: 1.6, dmg: 6.5, kb: 5, stop: 0.1, meter: 0.14 },
};
const WORDS = { punch: ['BOP', 'BIFF', 'DONK', 'JAB', 'POK'], kick: ['THWACK', 'WHAM', 'HOOF', 'KA-BOOT'], dive: ['FLYING FOOT', 'KAPOW', 'AIR MAIL'] };
const RIDES = [['bus', 'IT WAS DUE ANYWAY'], ['icecream', 'ICE CREAM VAN'], ['truck', 'EXPRESS DELIVERY'], ['taxi', 'TAXI'], ['monster', 'BIG TRUCK']];
const ORB = new THREE.OctahedronGeometry(0.11), GOLD = glow(0xffd23a);

function create(ctx) {
  const { root, base, player } = ctx, foe = pick(FOES.filter(f => f !== lastFoe)); lastFoe = foe;
  street ??= buildStreet(); root.add(street);
  const V = (x, y, z = 0) => new THREE.Vector3(base.x + x, base.y + y, base.z + z);
  const mk = (rig, x, face) => { root.add(rig.root); return { rig, pose: poser(rig), x, y: 0, z: 0, vx: 0, vy: 0, face, hp: 100, shown: 100, st: 'idle', t: 0, safe: 0, spin: 0, yaw: -face * (PI / 2 + 0.35) }; };
  const me = mk(makeCharacter(player.species), -2.6, 1), it = mk(foe.make(), 2.4, -1);
  const shield = cloneVariant('fight sign', 1, signModel); shield.visible = false; root.add(shield);
  const car = makeVehicle('car', 1); car.mesh.position.set(2.7, -0.14, -3.5); root.add(car.mesh);
  const roof = car.h - 0.35;
  const traffic = [['taxi', -5.2, 1, 7], ['car', -7.6, -1, 8], ['moto', -5.2, 1, 7], ['truck', -7.6, -1, 8]].map(([k, z, d, v], i) => { const m = makeVehicle(k, d).mesh; m.position.set((i % 2 ? 1 : -1) * (8 + i * 7), -0.14, z); root.add(m); return { m, d, v }; });
  const stars = Array.from({ length: 5 }, () => { const m = new THREE.Mesh(ORB, GOLD); m.visible = false; root.add(m); return m; });
  const shots = Array.from({ length: 3 }, () => { const m = cloneVariant('fight shot ' + foe.id, 1, foe.shot); m.visible = false; root.add(m); return { m, on: false, x: 0, y: 0, v: 0, mine: false }; });
  const t2 = tells(); root.add(t2.BLOCK, t2.JUMP);
  const drop = []; // birds knocked off the pile
  const S = { t: 0, clock: LIMIT, phase: 'intro', pt: 0, meter: 0, chain: 0, chainT: 0, cool: 1.1, mv: 0, bus: null, zoom: 0, buf: '', bufT: 0, jab: 0, blockT: 9, hits: 0, slowDone: false, by: 1 };
  const game = { done: null, state: { S, me, it, foe } };
  const words = document.getElementById('toast').style; words.top = '84%'; // clear of the health bars and the bubbles
  toast(foe.name, 1.5); sfx.honk();
  const phase = p => { S.phase = p; S.pt = 0; };
  const set = (f, st) => { f.st = st; f.t = 0; f.did = false; };
  const face = f => { const o = f === me ? it : me; if (abs(o.x - f.x) > 0.15) f.face = sign(o.x - f.x); };
  const shake = k => { G.camShake = max(G.camShake, k); };
  const chest = f => V(f.x, f.y + (f === it ? foe.tall * 0.55 : 0.95), f.z + 0.4);

  // ---- hurting people ----
  function hurtFoe(dmg, dir, { kb = 2, stop = 0.05, word, big = false, heavy = false } = {}) {
    if (it.hp <= 0 || S.phase !== 'fight') return;
    const at0 = chest(it); at0.x -= dir * foe.wide * 0.7;
    it.hp = max(0, it.hp - dmg); S.hits++; S.chain++; S.chainT = 1.1; it.wobV = (it.wobV ?? 0) + dir * (heavy ? 9 : 5);
    impactStar(at0, big ? 1.5 : heavy ? 0.95 : 0.55); sparks(at0, heavy ? 16 : 7); burst(at0, { count: heavy ? 16 : 7, color: foe.bits, speed: heavy ? 7 : 4, up: 2.5, size: 0.09, life: 0.6 });
    addHit(big ? 60 : heavy ? 25 : 10, at0, word, { big }); C.timer = 2.6;
    if (heavy) sfx.bigKick(); else sfx.kick(); if (foe.id === 'soup') sfx.crunch(); if (foe.id === 'coo' && heavy) sfx.quack();
    hitstop(stop); shake(big ? 0.95 : heavy ? 0.5 : 0.22); street.crowd.cheer(heavy ? 0.9 : 0.45);
    if (foe.id === 'coo') for (const [i, lim] of [[0, 66], [1, 33]]) if (it.hp <= lim && !it.rig.birds[i].gone) shed(i, dir);
    if (it.hp <= 0) return knockout(it, dir);
    const armoured = it.st === 'act' || (it.st === 'wind' && (!heavy || it.t > 0.4 || it.cross)); // a kick only stops a wind-up early on, and not twice running
    if (!armoured && S.chain >= 6 || big) { S.chain = 0; it.vx = dir * 7.5; it.vy = 7; set(it, 'down'); sfx.whoosh(); }
    else if (!armoured) { if (it.st === 'wind') { it.cross = true; addHit(20, chest(it), 'INTERRUPTED'); set(it, 'dizzy'); it.t = 0.7; } else if (it.st !== 'dizzy') set(it, 'hurt'); it.vx = dir * kb; }
  }
  function shed(i, dir) { // one bird fewer in the pile
    const b = it.rig.birds[i], w = new THREE.Vector3(); b.gone = true; b.getWorldPosition(w);
    root.attach(b); drop.push({ b, vx: dir * rand(3, 6), vy: 8, vz: -4 }); burst(w, { count: 26, color: [0x9aa2ae, 0xd2d7de], speed: 5, up: 3, gravity: -4, drag: 2, size: 0.09, life: 1.3 }); sfx.quack(); toast(i ? 'ONE LEFT' : 'TWO LEFT', 0.9);
    if (i === 1) { [it.rig.armL, it.rig.armR] = it.rig.birds[2].wings; it.rig.face = it.rig.birds[2]; }
  }
  function hurtMe(dmg, dir, move) {
    if (me.safe > 0 || me.st === 'ko' || S.phase !== 'fight') return false;
    const facing = me.face === -dir, p = chest(me); p.x -= dir * 0.4;
    if (me.st === 'block' && facing && (move === 'smash' || move === 'throw')) {
      const good = S.blockT < 0.28; impactStar(p, 0.7, 0xbff8ff); sparks(p, 14); sfx.parry(); hitstop(good ? 0.12 : 0.06); me.vx = dir * (good ? 1 : 3.5); shake(0.3); street.crowd.cheer(0.7);
      if (good) { S.meter = min(1, S.meter + 0.2); addHit(40, p, 'PERFECT BLOCK', { big: true }); } else me.hp = max(1, me.hp - 2);
      if (move === 'smash') { set(it, 'dizzy'); it.t = good ? 0 : 0.8; it.vx = -dir * 2; }
      me.safe = 0.25; return 'blocked';
    }
    me.hp = max(0, me.hp - dmg); me.safe = 0.95; me.vx = dir * 7; me.vy = 4.5; S.chain = 0; set(me, 'hurt');
    impactStar(p, 1.05, 0xff8a6a); burst(p, { count: 14, color: [0xffe27a, 0xffffff, 0xff8a6a], speed: 6, up: 3, size: 0.09, life: 0.6 }); flash(p, 0xff6040, 25);
    sfx.bigKick(); sfx.scream(); hitstop(0.1); shake(0.75); street.crowd.cheer(0.5);
    if (me.hp <= 0) knockout(me, dir);
    return true;
  }
  function knockout(f, dir) {
    phase('over'); S.won = f === it; S.lastMeter = S.meter; set(f, 'ko'); f.spin = 0; S.slowDone = false;
    const p = chest(f); fireball(p, 0.28, 6); flash(p, 0xffc060, 30); sfx.boom(); hitstop(0.22); setSlow(0.85, 0.2); shake(1.1); street.crowd.cheer(1); G.speedlines = 0.7;
    if (S.won) { const T = 0.82; f.vx = (car.mesh.position.x - f.x) / T; f.vz = -3.5 / T; f.vy = (roof + 0.2 - f.y - 0.5 * GRAV * T * T) / T; }
    else { f.vx = dir * 9; f.vy = 9; f.vz = 0; }
    for (const s of shots) { s.on = false; s.m.visible = false; }
  }

  // ---- your turn ----
  function control(dt) {
    const l = ctx.held('ArrowLeft'), r = ctx.held('ArrowRight'), down = ctx.held('ArrowDown'), ground = me.y <= 0;
    for (const [k, a] of [['k', 'punch'], ['l', 'kick'], ['j', 'special'], [' ', 'jump'], ['ArrowUp', 'jump']]) if (ctx.pressed(k)) { S.buf = a; S.bufT = 0.2; }
    S.bufT -= dt; S.blockT += dt; if (S.bufT <= 0) S.buf = '';
    const act = ATK[me.st];
    if (me.st === 'hurt') { if (me.t > 0.38 && ground) set(me, 'idle'); }
    else if (me.st === 'call') { if (me.t > 0.9) set(me, 'idle'); }
    else if (act) {
      if (!me.did && me.t >= act.hit) { const hit = strike(act); if (hit) me.did = true; else if (me.t > act.hit + (me.st === 'dive' ? 0.4 : 0.07)) me.did = true; }
      if (me.t > act.dur || (me.st === 'dive' && ground && me.t > 0.1)) set(me, 'idle');
      else if (S.buf === 'punch' && me.st === 'punch' && me.t > 0.15) set(me, 'idle'); // quick hands
    }
    if (me.st === 'idle' || me.st === 'block') {
      const dir = (r ? 1 : 0) - (l ? 1 : 0); face(me);
      if (S.buf === 'special' && S.meter >= 1 && !S.bus && it.st !== 'down') callRide();
      else if (S.buf === 'jump' && ground) { S.buf = ''; me.vy = 9.8; set(me, 'idle'); sfx.jump(); dust(V(me.x, 0.1), 5); }
      else if (S.buf === 'punch' || S.buf === 'kick') { const k = ground ? S.buf : 'dive'; S.buf = ''; set(me, k); S.jab++; me.vx = k === 'dive' ? me.face * 5 : me.face * (k === 'kick' ? 3 : 2); sfx.dash(); }
      else if (down && ground) { if (me.st !== 'block') { set(me, 'block'); S.blockT = 0; } me.vx *= Math.exp(-14 * dt); }
      else { if (me.st === 'block') set(me, 'idle'); me.vx += (dir * 5.4 - me.vx) * (1 - Math.exp(-(ground ? 16 : 5) * dt)); }
    } else if (ground) me.vx *= Math.exp(-7 * dt);
  }
  function strike(a) {
    for (const s of shots) if (s.on && !s.mine && abs(s.x - me.x) < 1.3 && sign(s.x - me.x) === me.face) { sendBack(s); return true; }
    const dx = it.x - me.x;
    if (abs(dx) > a.reach + foe.wide || (sign(dx) !== me.face && abs(dx) > 0.4) || it.st === 'down' || it.safe > 0 || me.y > foe.tall * 0.8) return false;
    S.meter = min(1, S.meter + a.meter); const heavy = me.st !== 'punch';
    hurtFoe(a.dmg, me.face, { kb: a.kb, stop: a.stop, word: pick(WORDS[me.st]), heavy });
    return true;
  }
  function sendBack(s) { s.mine = true; s.v = me.face * 15; const p = V(s.x, s.y, 0.3); impactStar(p, 0.7, 0xbff8ff); sfx.parry(); hitstop(0.07); addHit(30, p, 'RETURN TO SENDER'); }
  function callRide() {
    S.buf = ''; S.meter = 0; set(me, 'call'); const [kind, word] = pick(RIDES), v = makeVehicle(kind, me.face); v.mesh.position.set(me.x - me.face * 21, 0, 0.1); root.add(v.mesh);
    S.bus = { m: v.mesh, word, d: me.face, w: v.w / 2, hit: false }; set(it, 'stare'); it.vx = 0; me.safe = 1.8; toast(word, 1.1); sfx.bigHorn(); sfx.squeak(); hitstop(0.12); shake(0.4);
  }
  function ride(dt) {
    const b = S.bus; if (!b) return; const x = (b.m.position.x += b.d * 24 * dt), nose = x + b.d * b.w; shake(0.35); G.speedlines = 0.15;
    if (Math.random() < dt * 30) dust(V(x - b.d * b.w, 0.2), 2, 0xc8bfa8, 2, 0.4);
    if (!b.hop && (nose - me.x) * b.d > -4.5) { b.hop = true; me.vy = 13.5; me.vx = 0; sfx.jump(); }
    if (!b.hit && (nose - it.x) * b.d > -foe.wide) { b.hit = true; sfx.boom(); sfx.crunch(); fireball(chest(it), 0.35, 6); hurtFoe(25, b.d, { stop: 0.16, word: 'RUSH HOUR', heavy: true, big: true }); if (it.st !== 'ko') { it.vx = b.d * 11; it.vy = 9.5; } }
    if (abs(x) > 24 && x * b.d > 0) { root.remove(b.m); S.bus = null; }
  }

  // ---- their turn ----
  const TELL = { smash: 'BLOCK', throw: 'BLOCK', charge: 'JUMP', stomp: 'JUMP' };
  function think(dt) {
    const dx = me.x - it.x, d = abs(dx), ground = it.y <= 0, mad = 1 - it.hp / 100, wind = 0.85 - mad * 0.22;
    it.tell = '';
    switch (it.st) {
      case 'idle': {
        face(it); S.cool -= dt; const reach = 1.75 + foe.wide, want = S.cool > 0.45 ? 3.1 : reach * 0.85;
        it.vx += ((d > want + 0.2 ? it.face * (2.1 + mad) : d < want - 0.8 ? -it.face * 1.7 : 0) - it.vx) * (1 - Math.exp(-8 * dt));
        if (S.cool <= 0) { const m = foe.moves[S.mv % foe.moves.length]; if (m !== 'smash' || d < reach + 0.4) { S.mv++; if (Math.random() < 0.25) S.mv++; it.move = m; set(it, 'wind'); sfx.close(); if (m === 'charge') sfx.honk(); } else S.cool = 0; }
        break;
      }
      case 'wind':
        face(it); it.vx *= Math.exp(-10 * dt); it.tell = TELL[it.move];
        if (it.t > wind) { set(it, 'act'); sfx.whoosh(); if (it.move === 'charge') { it.dir = it.face; sfx.bigHorn(); } if (it.move === 'stomp') it.vy = 10.5; }
        break;
      case 'act':
        it.cross = false;
        if (it.move === 'smash') {
          if (it.t < 0.12) it.vx = it.face * 6; else it.vx *= Math.exp(-12 * dt);
          if (!it.did && it.t > 0.09) { it.did = true; if (abs(me.x - it.x) < 2.0 + foe.wide && sign(me.x - it.x) === it.face && me.y < 1.5) hurtMe(15, it.face, 'smash'); else sfx.thud(); if (it.st === 'act') { dust(V(it.x + it.face * 1.5, 0.1), 10); shake(0.35); } }
          if (it.st === 'act' && it.t > 0.3) { set(it, 'rest'); it.rest = 0.55; }
        } else if (it.move === 'charge') {
          it.vx = it.dir * (10 + mad * 2); if (Math.random() < dt * 40) dust(V(it.x, 0.1), 2); it.tell = me.y <= 0 && (me.x - it.x) * it.dir > 0 ? 'JUMP' : '';
          if (!it.did && abs(me.x - it.x) < 0.55 + foe.wide && me.y < 0.75) { it.did = true; hurtMe(18, it.dir, 'charge'); }
          if (it.t > 0.95 || it.x * it.dir > EDGE - 0.05) { const wall = it.x * it.dir > EDGE - 0.1; if (wall) { shake(0.7); sfx.bigKick(); sfx.crunch(); dust(V(it.x, 0.8), 14, 0xc8bfa8, 2.5, 0.35); it.wobV = 12; } it.vx = -it.dir * 2.5; if (it.did) { set(it, 'rest'); it.rest = 0.6; } else { set(it, 'dizzy'); S.meter = min(1, S.meter + 0.1); street.crowd.cheer(0.9); if (wall) addHit(40, chest(it), 'MISSED', { big: true }); } }
        } else if (it.move === 'stomp') {
          it.vx = it.face * 1.6; if (!it.did && it.t > 0.12 && it.vy < 0) it.tell = 'JUMP'; else it.tell = '';
          if (it.t > 0.2 && ground) { shake(0.95); sfx.boom(); hitstop(0.05); for (let i = -4; i <= 4; i++) dust(V(it.x + i * 0.9, 0.1, 0.4), 3, 0xc8bfa8, 2.5, 0.34); sparks(V(it.x, 0.2, 0.5), 14); if (me.y < 0.35 && abs(me.x - it.x) < 5) hurtMe(16, sign(me.x - it.x) || 1, 'stomp'); set(it, 'rest'); it.rest = 0.75; }
        } else {
          const n = it.hp < 50 ? 3 : 2; it.shot ??= 0;
          if (it.t > 0.08 + it.shot * 0.42 && it.shot < n) { const s = shots[it.shot++]; Object.assign(s, { on: true, mine: false, x: it.x + it.face * 0.8, y: 1.05, v: it.face * 8.2 }); s.m.visible = true; sfx.dash(); }
          it.tell = shots.some(s => s.on && !s.mine) ? 'BLOCK' : '';
          if (it.t > 0.4 + n * 0.42) { it.shot = 0; set(it, 'rest'); it.rest = 0.35; }
        }
        break;
      case 'rest': it.vx *= Math.exp(-9 * dt); if (it.t > it.rest) { set(it, 'idle'); S.cool = rand(0.5, 0.95) - mad * 0.25; } break;
      case 'hurt': it.vx *= Math.exp(-6 * dt); if (it.t > 0.34) { set(it, 'idle'); S.cool = min(S.cool, 0.35); } break;
      case 'dizzy': it.vx *= Math.exp(-5 * dt); if (it.t > 1.45) { set(it, 'idle'); S.cool = 0.4; } break;
      case 'stare': it.vx = 0; if (!S.bus) set(it, 'idle'); break;
      case 'down':
        if (ground && it.t > 0.1) { if (!it.did) { it.did = true; it.lay = it.t; it.vx *= 0.3; shake(0.4); sfx.thud(); dust(V(it.x, 0.1), 12); } it.vx *= Math.exp(-8 * dt); if (it.t > it.lay + 0.55) { set(it, 'idle'); it.safe = 0.5; S.cool = 0.25; } }
        break;
    }
    if (it.st !== 'act') it.shot = 0;
  }
  function flying(dt) {
    for (const s of shots) {
      if (!s.on) continue; s.x += s.v * dt; s.y = 1.05 + sin(s.x * 2) * 0.06; at(s.m, s.x, s.y, 0.05); s.m.rotation.z -= sign(s.v) * dt * 13;
      if (!s.mine && abs(s.x - me.x) < 0.5 && me.y < 1.05) { const r = hurtMe(9, sign(s.v), 'throw'); if (r === 'blocked') { sendBack(s); continue; } if (r) s.on = false; }
      if (s.mine && abs(s.x - it.x) < foe.wide + 0.2 && it.st !== 'down') { s.on = false; hurtFoe(8, sign(s.v), { kb: 4, word: 'OWN GOAL', heavy: true, stop: 0.08 }); }
      if (abs(s.x) > 12) s.on = false; if (!s.on) { s.m.visible = false; burst(V(s.x, s.y), { count: 8, color: foe.bits, speed: 4, up: 2, size: 0.08, life: 0.5 }); }
    }
    for (const b of drop) { b.vy += GRAV * 0.8 * dt; b.b.position.x += b.vx * dt; b.b.position.y += b.vy * dt; b.b.position.z += b.vz * dt; b.b.rotation.x += dt * 9; b.b.rotation.z += dt * 6; b.b.wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * (1.5 + sin(S.t * 40)); }); if (b.b.position.y < -6) b.b.visible = false; if (b.b.position.y < 0.2 && b.b.visible && b.vy < 0 && !b.bounced) { b.bounced = true; b.vy = 11; b.vz = -8; sfx.quack(); } }
  }

  // ---- after the last punch ----
  function over(dt) {
    const f = S.won ? it : me;
    if (S.time) { if (S.pt > 1.7) finish(); return; } // the bell went
    if (!f.landed) {
      f.z += f.vz * dt; f.spin += dt * 9;
      if ((S.won && f.vy < 0 && f.y < roof + 0.25) || (!S.won && f.y <= 0 && S.pt > 0.2)) {
        f.landed = true; f.vx = f.vz = f.vy = 0; S.pt = 0.8; shake(1.2); sfx.boom(); sfx.crunch(); toast(S.won ? 'K.O.' : 'KNOCKED OUT', 1.8); hitstop(0.08); street.crowd.cheer(1);
        const p = V(f.x, 1.1, f.z + 0.5); dust(p, 16, 0xc8bfa8, 3, 0.4);
        if (S.won) { sfx.glass(); sfx.siren(); smoke(p, 7); fireball(p, 0.4, 9); sparks(p, 24); burst(p, { count: 30, color: [0xbfe0ea, 0xffffff, ...foe.bits], speed: 8, up: 5, size: 0.09, life: 1 }); car.squash = 1; f.y = car.h * 0.62 - 0.25; }
      }
    } else if (S.won) {
      if (Math.random() < dt * 5) smoke(V(car.mesh.position.x + 1.2, 0.9, -3.2), 1, 0x55555a, 0.4);
      if (Math.random() < dt * 9) burst(V(me.x + rand(-3, 3), 4.5, rand(-1, 1)), { count: 5, color: [0xffe27a, 0xff5a8a, 0x3aa0e0, 0x7ad860], speed: 2, up: 0, gravity: -5, drag: 1.5, size: 0.07, life: 1.6 });
    }
    if (S.pt > (S.won ? 3.6 : 2.6)) finish();
  }
  function finish() {
    const pts = S.won ? 900 + Math.round(me.hp) * 9 + Math.round(max(0, S.clock)) * 22 : Math.round((100 - it.hp) * 5);
    game.done = { won: S.won, points: pts, coins: S.won ? 4 + Math.floor(me.hp / 17) : it.hp < 50 ? 1 : 0, text: S.won ? foe.won : foe.lost };
  }

  // ---- how everybody is standing ----
  function stand(f, dt) {
    const p = f.pose, w = p.w, t = f.t, mine = f === me; p.clear(); let quick = 18, air = f.y > 0.05 && f.st !== 'ko' && f.st !== 'down';
    const bob = sin(S.t * 9 + (mine ? 0 : 2)) * 0.03;
    Object.assign(w, { aLx: 1.35 + bob * 3, aRx: 1.05 - bob * 3, aLz: 0.18, aRz: -0.12, eL: 1.35, eR: 1.6, rx: -0.08, ry: 0.12, y: bob });
    if (foe.id === 'coo' && !mine) Object.assign(w, { aLx: 0.1, aRx: 0.1, aLz: -0.3, aRz: 0.3 });
    if (foe.id === 'gary' && !mine) Object.assign(w, { aRx: 0.75, eR: 1.0, aLx: 0.95, eL: 1.2, aLz: -0.15 });
    switch (f.st) {
      case 'punch': { const out = t > 0.045 && t < 0.17, L = S.jab % 2; quick = 42; w.ry = (L ? -1 : 1) * (out ? 0.5 : -0.35); w.z = out ? -0.2 : 0.05; w.rx = -0.2; if (out) L ? Object.assign(w, { aLx: 1.62, eL: 0.02, fistL: 1 }) : Object.assign(w, { aRx: 1.62, eR: 0.02, fist: 1 }); else L ? (w.aLx = 0.3) : (w.aRx = 0.3); break; }
      case 'kick': { const out = t > 0.1 && t < 0.28; quick = 36; Object.assign(w, { rx: out ? 0.5 : -0.15, lR: out ? 1.35 : -0.6, kick: out ? 1 : 0, ry: out ? 0.35 : -0.3, z: out ? -0.12 : 0, aLx: 0.3, aRx: -0.5, aLz: -0.8, aRz: 0.8, eL: 0.6, eR: 0.6 }); break; }
      case 'dive': quick = 32; Object.assign(w, { rx: 0.65, lR: 1.15, lL: -0.4, kick: 1, aLz: -1.3, aRz: 1.3, aLx: 0, aRx: 0, eL: 0.4, eR: 0.4 }); break;
      case 'block': quick = 30; Object.assign(w, { aLx: 1.55, aRx: 1.55, aLz: 0.35, aRz: -0.35, eL: 0.6, eR: 0.6, rx: 0.12, sq: -0.08, ry: 0 }); break;
      case 'hurt': quick = 30; Object.assign(w, { rx: 0.65, aLx: 0.6, aRx: 0.6, aLz: -1.2, aRz: 1.2, eL: 0.3, eR: 0.3, rz: sin(t * 40) * 0.08 }); break;
      case 'call': Object.assign(w, { aRx: 2.9, eR: 0.1, aLx: 2.2, eL: 2.2, fist: 0.6, rx: 0.1 }); break;
      case 'stare': Object.assign(w, { rx: 0.2, aLx: 2.4, aRx: 2.4, aLz: -0.5, aRz: 0.5, eL: 0.4, eR: 0.4, rz: sin(t * 45) * 0.05 }); break;
      case 'wind': {
        const j = sin(t * 60) * 0.025; quick = 14; w.rz = j;
        if (f.move === 'smash') Object.assign(w, { aRx: 2.9, eR: 0.35, aLx: foe.id === 'coo' ? 2.9 : 1.2, rx: 0.36, fist: 0.35, sq: 0.06 }); else if (f.move === 'charge') Object.assign(w, { rx: -0.42, aLx: -0.9, aRx: -0.9, eL: 0.5, eR: 0.5, lL: sin(t * 18) * 0.7, z: 0.2, sq: -0.1 });
        else if (f.move === 'stomp') Object.assign(w, { sq: -0.24, aLx: -0.8, aRx: -0.8, lz: 0.3, eL: 0.2, eR: 0.2 }); else Object.assign(w, { aRx: -1.1, eR: 0.7, rx: 0.25, ry: -0.6, aLx: 1.6 }); break;
      }
      case 'act':
        if (f.move === 'smash') { quick = 40; Object.assign(w, { aRx: 0.95, eR: 0, aLx: 0.9, eL: 0, rx: foe.id === 'coo' ? -0.85 : -0.45, fist: 0.7, z: -0.25 }); }
        else if (f.move === 'charge') Object.assign(w, { rx: -0.75, aLx: 1.7, aRx: 1.7, eL: 0, eR: 0, y: 0.05 });
        else if (f.move === 'stomp') Object.assign(w, { sq: f.vy > 0 ? 0.14 : -0.02, aLz: -2.2, aRz: 2.2, aLx: 0, aRx: 0, eL: 0.2, eR: 0.2, lz: 0.35 });
        else { const u = ((t - 0.08) % 0.42) / 0.42; quick = 34; Object.assign(w, u < 0.4 ? { aRx: 1.9, eR: 0.1, ry: 0.4, rx: -0.3 } : { aRx: -0.8, eR: 0.8, ry: -0.5, rx: 0.15 }); }
        break;
      case 'rest': Object.assign(w, { rx: -0.35, aLx: 0.3, aRx: 0.3, eL: 0.2, eR: 0.2, y: -0.04, sq: sin(t * 16) * 0.03 }); break;
      case 'dizzy': Object.assign(w, { rz: sin(t * 7) * 0.24, rx: 0.1 + cos(t * 7) * 0.1, aLx: 0.1, aRx: 0.1, eL: 0.2, eR: 0.2, aLz: -0.25, aRz: 0.25 }); break;
      case 'down': { const flat = f.did ? 1 : min(1, t * 3.2); quick = 26; Object.assign(w, { rx: flat * PI / 2 * 0.96, y: flat * 0.42, aLz: -1.6, aRz: 1.6, aLx: 0, aRx: 0, eL: 0.2, eR: 0.2, lL: 0.3, lR: 0.8 }); break; }
      case 'ko': quick = 30; if (f.landed) Object.assign(w, { rx: 1.35, y: mine ? 0.3 : 0.3, aLz: -1.9, aRz: 1.9, aLx: 0, aRx: 0, eL: 0.2, eR: 0.2, lL: 0.9, lR: 0.5, lz: 0.4 }); else Object.assign(w, { rx: 1.2, aLz: -2, aRz: 2, aLx: 0, aRx: 0, eL: 0.1, eR: 0.1, lL: 0.7, lR: -0.3 }); break;
      case 'win': { const h = abs(sin(t * 7)); Object.assign(w, { aLx: 0.2, aRx: 0.2, aLz: -2.6, aRz: 2.6, eL: 0.3, eR: 0.3, rx: 0.12, y: h * 0.32, sq: h * 0.08 - 0.03, ry: 0, lz: h * 0.25, rz: sin(t * 7) * 0.1 }); break; }
    }
    p.apply(dt, { spd: ['idle', 'act'].includes(f.st) && f.y <= 0 ? abs(f.vx) : 0, back: f.vx * f.face < 0, air, quick });
    const r = f.rig.root; r.position.set(f.x, f.y, f.z);
    let yaw = f.st === 'win' ? PI : -f.face * (PI / 2 + 0.38); if (f.st === 'ko') yaw = -f.face * PI / 2;
    f.yaw += (yaw - f.yaw) * (1 - Math.exp(-14 * dt)); r.rotation.set(0, f.yaw, f.st === 'ko' && !f.landed ? f.face * f.spin : 0);
    f.rig.extra?.(f, dt, S.t);
    if (!mine && f.rig.face !== r) { const g = f.rig.face; if (g && foe.id !== 'coo') g.rotation.x = f.st === 'dizzy' ? sin(t * 9) * 0.2 : 0; }
  }
  function move(f, dt) {
    f.t += dt; f.safe -= dt; f.x += f.vx * dt;
    if (f.y > 0 || f.vy > 0) { f.vy += GRAV * dt; f.y += f.vy * dt; if (f.y <= 0 && !(f.st === 'ko' && S.won)) { f.y = 0; f.vy = 0; if (f === me && f.st !== 'ko') { sfx.land(); dust(V(f.x, 0.08), 4); } } }
    if (f.st !== 'ko') f.x = clamp(f.x, -EDGE, EDGE);
  }

  const cam = new THREE.Vector3(), look = new THREE.Vector3(); let html = '', camT = 0;
  const bar = (hp, ghost, col, right) => `<div style="flex:1;height:20px;border-radius:7px;background:#0009;position:relative;overflow:hidden;box-shadow:0 0 0 2px #0006"><i style="position:absolute;top:0;bottom:0;${right ? 'left' : 'right'}:0;width:${Math.round(ghost)}%;background:#fff1c8"></i><i style="position:absolute;top:0;bottom:0;${right ? 'left' : 'right'}:0;width:${Math.ceil(hp)}%;background:${col}"></i></div>`;
  function view(real) {
    camT += real; const mid = clamp((me.x + it.x) / 2, -3.2, 3.2), d = abs(me.x - it.x), dist = 7.1 + max(0, d - 2.6) * 0.62 + (S.bus ? 1.5 : 0); let k = 5, fov = 40;
    if (S.phase === 'intro') { const u = S.pt < 1.15; if (u) { cam.set(it.x - 2.1, 1.5, 3.4); look.set(it.x + 0.1, foe.tall * 0.72, 0); } else { cam.set(mid, 1.7, dist); look.set(mid, 2.0, 0); k = 7; } }
    else if (S.phase === 'over' && !S.time) { const f = S.won ? it : me; if (!f.landed) { cam.set(f.x * 0.7 - f.face * 1.2, 1.7, 6.2 + f.z * 0.5); look.set(f.x, 0.9 + f.y * 0.5, f.z); fov = 34; k = 9; } else if (S.won) { const u = S.pt - 0.8; cam.set(0.7 + u * 0.3, 1.75, 5.4); look.set(1.5, 1.35, -1.5); k = 3.5; } else { cam.set(me.x * 0.6 + it.x * 0.4, 1.8, 7.2); look.set((me.x + it.x) / 2, 1.1, 0); k = 3; } }
    else { cam.set(mid * 0.92, 1.7 + max(0, me.y) * 0.12, dist); look.set(mid, 2.0 + max(0, me.y) * 0.1, 0); }
    const c = G.camera, j = min(1.2, G.camShake) ** 2 * 0.24; cam.add(base); look.add(base);
    if (camT <= real * 2) { c.position.copy(cam); view.at = look.clone(); }
    c.position.lerp(cam, 1 - Math.exp(-k * real)); view.at.lerp(look, 1 - Math.exp(-(k + 2) * real));
    c.up.set(0, 1, 0); c.lookAt(view.at); c.position.x += rand(-j, j); c.position.y += rand(-j, j); c.rotateZ(rand(-j, j) * 0.12);
    c.fov += (fov - c.fov) * (camT <= real * 2 ? 1 : 1 - Math.exp(-6 * real)); c.updateProjectionMatrix();
  }

  game.update = (dt, camera, real) => {
    S.t += dt; S.pt += dt; S.chainT -= dt; if (S.chainT <= 0) S.chain = 0;
    C.timer -= dt; if (C.timer <= 0 && C.combo) { C.combo = 0; C.mult = 1; }
    if (S.phase === 'intro') {
      if (!S.said && S.pt > 0.35) { S.said = true; toast(foe.hi, 1.0); }
      if (S.pt > 1.9 || (S.pt > 0.5 && (ctx.pressed('k') || ctx.pressed('l') || ctx.pressed(' ')))) { phase('fight'); toast('FIGHT', 0.7); sfx.bell(); sfx.ding(); }
    } else if (S.phase === 'fight') {
      S.clock -= dt; control(dt); if (S.phase === 'fight') think(dt); if (S.phase === 'fight') { ride(dt); flying(dt); }
      const near = 0.85 + foe.wide, dx = it.x - me.x;
      if (S.phase === 'fight' && abs(dx) < near && me.y < foe.tall * 0.55 && it.st !== 'down' && !(it.st === 'act' && it.move === 'charge') && !S.bus) { const s = sign(dx) || 1, o = near - abs(dx); me.x -= s * o * 0.6; it.x += s * o * 0.4; if (abs(it.x) >= EDGE) me.x -= s * o * 0.4; }
      if (S.phase === 'fight' && S.clock <= 0) { phase('over'); S.time = true; S.won = me.hp > it.hp; set(S.won ? me : it, 'win'); set(S.won ? it : me, 'dizzy'); me.vx = it.vx = 0; toast(S.won ? 'YOU WIN ON TIME' : 'TIME', 1.5); sfx.bell(); street.crowd.cheer(1); }
      if (S.clock < 8 && Math.ceil(S.clock) !== S.tick && S.clock > 0) { S.tick = Math.ceil(S.clock); sfx.bell(); }
    } else { over(dt); if (S.bus) ride(dt); flying(dt); const w = S.won ? me : it, f = S.won ? it : me; if (w.st !== 'win' && (f.landed || S.time) && w.y <= 0) { const d = S.won && !S.time ? 0.2 - w.x : 0; if (abs(d) > 0.25 && S.pt < 1.9) { if (w.st !== 'idle') set(w, 'idle'); w.face = sign(d); w.vx = w.face * 6; } else { set(w, 'win'); w.vx = 0; if (S.won) sfx.jingle(); } } else if (w.st !== 'win') w.vx *= Math.exp(-6 * dt); // steps aside so you can see the damage
      if (S.time) { me.vx = it.vx = 0; } }
    move(me, dt); move(it, dt);
    if (it.st === 'ko' && !it.landed && it.y < 0) it.y = 0;
    stand(me, dt); stand(it, dt);
    me.rig.root.visible = !(me.safe > 0 && me.st !== 'ko' && !S.bus && S.phase === 'fight' && sin(S.t * 45) > 0.4 && me.st !== 'block');

    shield.visible = me.st === 'block';
    if (shield.visible) { at(shield, me.x + me.face * 0.62, 1.02 + sin(S.t * 30) * 0.012, 0.15, 0, -me.face * (PI / 2 - 0.55), 0); const k = min(1, me.t * 12); shield.scale.setScalar(0.6 + k * 0.55); }
    for (const k of ['BLOCK', 'JUMP']) { const s = t2[k], on = S.phase === 'fight' && it.tell === k; s.visible = on; if (on) { const z = 1 + sin(S.t * 22) * 0.06; at(s, me.x - sign(it.x - me.x) * 0.7, me.y * 0.5 + 2.45, 0.6); s.scale.set(1.9 * z, 0.95 * z, 1); } }
    const sick = it.st === 'dizzy' || (it.st === 'ko' && it.landed) ? it : me.st === 'ko' && me.landed ? me : null, up = sick === it ? (it.st === 'ko' ? 1.3 : foe.id === 'coo' ? [3, 2.2, 1.4][it.rig.birds.filter(b => b.gone).length] : foe.tall + 0.1) : 0.9;
    stars.forEach((s, i) => { s.visible = !!sick; if (sick) { const a = S.t * 5 + i * PI * 0.4; at(s, sick.x + cos(a) * 0.55, sick.y + up + sin(a * 2) * 0.06, sick.z + sin(a) * 0.45, a, a); } });
    for (const v of traffic) { v.m.position.x += v.d * v.v * dt; if (v.m.position.x * v.d > 21) v.m.position.x = -v.d * rand(21, 27); }
    if (car.squash) { const k = max(0, 1 - (S.pt - 0.8) * 3); car.mesh.scale.set(1.04, 0.62 + sin(S.pt * 30) * 0.1 * k, 1.08); if ((S.alarm = (S.alarm ?? 0) - dt) < 0) { S.alarm = 0.45; sfx.honk(); flash(V(4.4, 0.8, -2.2), 0xffa020, 30); } }
    street.crowd.tick(dt);

    for (const f of [me, it]) f.shown += (f.hp - f.shown) * (1 - Math.exp(-(f.shown - f.hp > 0.5 ? 3 : 20) * real));
    const full = S.meter >= 1;
    html = `<div style="display:flex;gap:12px;align-items:center;width:min(640px,78vw)">${bar(me.hp, me.shown, me.hp < 30 ? '#e2483a' : '#7ac043')}<b style="font:400 26px 'Lilita One';width:44px;color:${S.clock < 8 ? '#ff8a6a' : '#fff6dc'}">${Math.max(0, Math.ceil(S.clock))}</b>${bar(it.hp, it.shown, '#e8862c', true)}</div><div style="display:flex;justify-content:space-between;margin-top:4px"><span>YOU</span><span style="color:var(--gold);font:400 18px 'Lilita One'">${full ? 'SPECIAL READY: PRESS J' : 'special'}</span><span>${foe.short}</span></div>`;
    ctx.hud(html); ctx.bar(S.meter);
    view(real);
  };
  game.dispose = () => { words.top = ''; root.remove(street); };
  return game;
}

export default {
  id: 'fight', title: 'ROAD RAGE', color: 0xc8302e, sky: { top: 0x3f7fc0, bot: 0xf2d3a4, near: 45, far: 120 },
  goal: 'Win the fight before the time runs out.',
  controls: [['← →', 'move'], ['Space', 'jump'], ['↓', 'block'], ['K', 'punch'], ['L', 'kick'], ['J', 'special move, when the bar is full']],
  warm() {
    street ??= buildStreet(); const g = new THREE.Group(), t = tells(); g.add(street, t.BLOCK, t.JUMP, cloneVariant('fight sign', 1, signModel), new THREE.Mesh(ORB, GOLD));
    for (const f of FOES) g.add(f.make().root, cloneVariant('fight shot ' + f.id, 1, f.shot));
    for (const s of Object.values(t)) { s.visible = true; G.renderer.initTexture(s.material.map); }
    return g;
  },
  create,
};
