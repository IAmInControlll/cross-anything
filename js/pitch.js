import * as THREE from 'three';
import { MATTE, GLOSS, at, size, group, ball, tube, slab, rod } from './kit.js';

// The football pitch: a match is going on and you are running across it.
const TEAMS = [[0xd23a30, 0xf4efe2], [0x2f6fc0, 0x1d2a44], [0xf0c030, 0x2a7a48], [0xf4efe2, 0x26282c]], SKIN = [0xf1c27d, 0xc68642, 0x8d5524, 0x6a4326], HAIR = [0x2a1c14, 0x6a4020, 0xd8b050, 0x141416];
let n = 0;
export function footballer(dir) {
  const k = n++, [shirt, shorts] = TEAMS[(dir > 0 ? 0 : 1) + (k % 5 === 4 ? 2 : 0)], skin = SKIN[k % 4], hair = HAIR[(k * 3 + 1) % 4], g = group();
  g.add(rod([-0.02, 0.86, 0], [0.12, 1.32, 0], 0.19, shirt, MATTE, 10), at(ball(0.2, shirt), 0.13, 1.33, 0), at(size(ball(0.21, shorts), 1, 0.85, 1.05), -0.02, 0.82, 0));
  g.add(at(ball(0.165, skin, MATTE, 14, 11), 0.24, 1.64, 0), at(size(ball(0.178, hair), 1.02, 0.8, 1.04), 0.205, 1.7, 0), at(ball(0.035, skin), 0.405, 1.63, 0));
  if (k % 3 === 1) g.add(at(ball(0.075, hair), 0.05, 1.8, 0)); // a bun
  if (k % 3 === 2) g.add(at(tube(0.183, 0.183, 0.04, 0xffffff), 0.22, 1.7, 0, 0, 0, -0.15)); // a headband
  for (const s of [-1, 1]) { const el = [0.1 + s * 0.3, 1.08, s * 0.3], hand = [el[0] + 0.24, 1.22 + s * 0.05, s * 0.24]; g.add(rod([0.12, 1.36, s * 0.18], el, 0.075, shirt), rod(el, hand, 0.05, skin), at(ball(0.062, skin), ...hand)); }
  for (const s of [-1, 1]) { // legs swing from the hip in world.js
    const leg = at(group(rod([0, 0, 0], [0.14, -0.36, 0], 0.1, shorts), rod([0.14, -0.36, 0], [-0.06, -0.7, 0], 0.07, shirt), at(slab(0.26, 0.09, 0.12, 0x1a1a1c, GLOSS, 0.03), 0.02, -0.76, 0)), 0, 0.82, s * 0.11);
    leg.userData.live = true; leg.userData.leg = s; g.add(leg);
  }
  if (dir < 0) g.rotation.y = Math.PI;
  return { mesh: group(g), w: 0.95, h: 1.7, d: 0.7, mass: 0.6, hp: 1, score: 130, type: 'footballer', soft: true, speedFactor: 1 };
}
export function football() {
  const b = group(ball(0.36, 0xf6f3ea, GLOSS, 18, 14)), p = new THREE.IcosahedronGeometry(1, 0).attributes.position, seen = new Set();
  for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i).normalize(), key = v.toArray().map(a => a.toFixed(1)).join(); if (seen.has(key)) continue; seen.add(key); const d = size(ball(0.12, 0x1c1e22, GLOSS, 10, 6), 1, 1, 0.24); d.position.copy(v).multiplyScalar(0.342); d.lookAt(v.multiplyScalar(2)); b.add(d); }
  const roll = at(b, 0, 0.36, 0); roll.userData.live = roll.userData.spin = true;
  return { mesh: group(roll), w: 0.7, h: 0.7, d: 0.6, mass: 0.3, hp: 1, score: 60, type: 'football', soft: true, trip: true, speedFactor: 1 };
}
