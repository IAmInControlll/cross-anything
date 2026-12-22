import * as THREE from 'three';
import { MATTE, GLOSS, at, size, group, ball, tube, slab, rod } from './kit.js';

// The football pitch: a match is going on and you are running across it.
const TEAMS = [[0xd23a30, 0xf4efe2], [0x2f6fc0, 0x1d2a44], [0xf0c030, 0x2a7a48], [0xf4efe2, 0x26282c]], SKIN = [0xf1c27d, 0xc68642, 0x8d5524, 0x6a4326], HAIR = [0x2a1c14, 0x6a4020, 0xd8b050, 0x141416];
let n = 0;
export function footballer(dir) {
  const k = n++, [shirt, shorts] = TEAMS[(dir > 0 ? 0 : 1) + (k % 5 === 4 ? 2 : 0)], skin = SKIN[k % 4], hair = HAIR[(k * 3 + 1) % 4], g = group();
  g.add(rod([-0.02, 0.86, 0], [0.09, 1.33, 0], 0.19, shirt, MATTE, 10), at(ball(0.2, shirt), 0.1, 1.34, 0), at(size(ball(0.21, shorts), 1, 0.85, 1.05), -0.02, 0.82, 0));
  g.add(at(ball(0.165, skin, MATTE, 14, 11), 0.24, 1.64, 0), at(size(ball(0.178, hair), 1.02, 0.8, 1.04), 0.205, 1.7, 0), at(ball(0.035, skin), 0.405, 1.63, 0));
  if (k % 3 === 1) g.add(at(ball(0.075, hair), 0.05, 1.8, 0)); // a bun
  if (k % 3 === 2) g.add(at(tube(0.183, 0.183, 0.04, 0xffffff), 0.22, 1.7, 0, 0, 0, -0.15)); // a headband
  // legs with knees and arms with elbows. runLimbs moves them
  const joint = (name, s, x, y, z, ...parts) => { const j = at(group(...parts), x, y, z); j.userData.live = true; j.userData.limb = name; j.userData.side = s; return j; };
  for (const s of [-1, 1]) {
    const shin = joint('knee', s, 0.02, -0.37, 0, rod([0, 0, 0], [0, -0.33, 0], 0.068, shirt), at(slab(0.26, 0.09, 0.12, 0x1a1a1c, MATTE, 0.03), 0.06, -0.38, 0));
    g.add(joint('hip', s, 0, 0.84, s * 0.1, rod([0, 0, 0], [0.02, -0.37, 0], 0.098, shorts), shin));
    g.add(joint('arm', s, 0.1, 1.36, s * 0.22, ball(0.085, shirt), rod([0, 0, 0], [-0.02, -0.27, s * 0.05], 0.07, shirt), rod([-0.02, -0.27, s * 0.05], [0.22, -0.2, -s * 0.02], 0.048, skin), at(ball(0.06, skin), 0.24, -0.19, -s * 0.02)));
  }
  if (dir < 0) g.rotation.y = Math.PI;
  return { mesh: group(g), w: 0.95, h: 1.7, d: 0.7, mass: 0.6, hp: 1, score: 130, type: 'footballer', soft: true, speedFactor: 1 };
}
// t goes up by one full turn every two steps. A leg swings through bent and comes down nearly straight, and each arm goes with the other leg
export function runLimbs(limbs, t) {
  for (const l of limbs) { const { limb, side } = l.userData, a = t + (side > 0 ? 0 : Math.PI), s = Math.sin(a), through = Math.max(0, Math.cos(a)); l.rotation.z = limb === 'hip' ? 0.14 + s * 0.78 : limb === 'knee' ? -0.16 - 1.45 * through ** 1.3 : 0.05 - s * 0.85; }
  return Math.abs(Math.sin(t)) * 0.09; // off the ground when the legs are widest apart
}
export function football() {
  const b = group(ball(0.36, 0xf6f3ea, GLOSS, 18, 14)), p = new THREE.IcosahedronGeometry(1, 0).attributes.position, seen = new Set();
  for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i).normalize(), key = v.toArray().map(a => a.toFixed(1)).join(); if (seen.has(key)) continue; seen.add(key); const d = size(ball(0.12, 0x1c1e22, GLOSS, 10, 6), 1, 1, 0.24); d.position.copy(v).multiplyScalar(0.342); d.lookAt(v.multiplyScalar(2)); b.add(d); }
  const roll = at(b, 0, 0.36, 0); roll.userData.live = roll.userData.spin = true;
  return { mesh: group(roll), w: 0.7, h: 0.7, d: 0.6, mass: 0.3, hp: 1, score: 60, type: 'football', soft: true, trip: true, speedFactor: 1 };
}
