import * as THREE from 'three';
import { G } from './game.js';
import { bake, tint } from './bake.js';
import { MATTE, GLOSS, at, size, group, ball, tube, slab as cut, lathe, rod, hoop } from './kit.js';

// The people at the airport and in the furniture shop, and the bits and pieces both worlds are built with.
// Everyone faces +x, the way traffic goes. Legs are separate so they can walk.
const { sin, cos, abs, PI } = Math;
export const SKIN = [0xf1c27d, 0x8d5524, 0xe8b89a, 0xc68642, 0x5f3a22], HAIR = [0x2a1c14, 0xa8482a, 0xd8b050, 0x8a8a88, 0x5a3a22];

// a part that keeps moving after the rest has been baked together, and how to find it again
export const moving = (name, g) => { bake(g); g.userData.live = true; g.userData.bit = name; return g; };
export const bits = mesh => { const b = {}; mesh.traverse(o => { if (o.userData.bit) (b[o.userData.bit] ??= []).push(o); }); return b; };
// Rounding the edges of a box is the slow part of making anything here, and most boxes are cut to a size that has been cut before
const sizes = new Map();
export function slab(x, y, z, c, mat = MATTE, b = 0.04) { const k = [x, y, z, b].map(v => v.toFixed(3)).join(), had = sizes.get(k); if (!had) { const m = cut(x, y, z, c, mat, b); sizes.set(k, m.geometry); return new THREE.Mesh(m.geometry.clone(), mat); } return new THREE.Mesh(tint(had.clone(), c), mat); }
export const live = (m, anim) => { m.bits = bits(m.mesh); m.anim = anim; m.beat = Math.random() * 6; return m; };
// everything is made facing right. This turns one round, so left and right share a model
export const facing = (dir, m) => { if (dir < 0) { m.mesh.rotation.y = PI; m.mesh = group(m.mesh); } return m; };
export const near = lane => G.player && abs(lane.z - G.player.pos.z) < 26;
export const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
// quiet: nobody casts a shadow through glass
export const quiet = g => { g.traverse(o => { if (o.isMesh) o.castShadow = false; }); return g; };

const ARMS = { // shoulder is at 1.06; elbow and hand for each side
  push: [[0.14, 0.84, 0.29], [0.44, 0.92, 0.22]], swing: [[-0.05, 0.82, 0.29], [0.1, 0.62, 0.27]], carry: [[0.12, 0.84, 0.3], [0.42, 0.74, 0.24]], up: [[0.05, 1.3, 0.32], [0.12, 1.62, 0.26]], lap: [[0.06, 0.84, 0.28], [0.3, 0.72, 0.13]], hips: [[-0.1, 0.88, 0.42], [0.04, 0.72, 0.22]],
};
export function folk(k, { top = 0x3f6a94, legs = 0x3a4256, arms = 'swing', armR = arms, hat = null, sit = false, walk = !sit, tie = 0, vest = 0, mouth = 'flat', long = k % 3 === 1 } = {}) {
  const skin = SKIN[k % 5], hair = HAIR[(k * 3 + 1) % 5], g = group();
  g.add(at(size(lathe([[0, 0.56], [0.17, 0.56], [0.215, 0.66], [0.21, 0.86], [0.215, 1.0], [0.16, 1.12], [0.07, 1.18], [0, 1.19]], top, MATTE, 16), 0.76, 1, 1.04), 0, 0, 0), at(tube(0.065, 0.075, 0.12, skin, MATTE, 10), 0.01, 1.2, 0));
  g.add(at(size(ball(0.185, skin, MATTE, 18, 13), 0.96, 1.06, 0.94), 0.03, 1.39, 0), at(ball(0.036, skin, MATTE, 8, 6), 0.215, 1.38, 0)); // head and nose
  g.add(at(size(ball(0.2, hair, MATTE, 16, 11), 0.98, 0.82, 1.03), -0.025, 1.47, 0)); if (long) g.add(at(size(ball(0.16, hair, MATTE, 12, 9), 0.6, 1.25, 1.1), -0.12, 1.3, 0));
  for (const s of [-1, 1]) {
    g.add(at(size(ball(0.03, 0xfbf8f0, GLOSS, 9, 7), 0.6, 1.15, 1), 0.185, 1.43, s * 0.07), at(ball(0.016, 0x17181b, GLOSS, 7, 5), 0.206, 1.43, s * 0.068), at(size(ball(0.04, skin, MATTE, 8, 6), 0.6, 1, 0.5), 0.02, 1.39, s * 0.18), rod([0.175, 1.49 + (mouth === 'cross' ? -0.015 : 0.01), s * 0.035], [0.17, 1.5 + (mouth === 'cross' ? 0.02 : 0), s * 0.1], 0.013, hair, MATTE, 5));
    const [el, ha] = ARMS[s > 0 ? armR : arms]; g.add(at(ball(0.078, top, MATTE, 10, 8), 0, 1.06, s * 0.2), rod([0, 1.06, s * 0.2], [el[0], el[1], s * el[2]], 0.066, top, MATTE, 9), at(ball(0.062, top, MATTE, 9, 7), el[0], el[1], s * el[2]), rod([el[0], el[1], s * el[2]], [ha[0], ha[1], s * ha[2]], 0.05, skin, MATTE, 8), at(ball(0.062, skin, MATTE, 9, 7), ha[0], ha[1], s * ha[2]));
  }
  if (mouth === 'oh') g.add(at(size(ball(0.045, 0x5a1f1a, MATTE, 9, 7), 0.5, 1.1, 0.9), 0.185, 1.3, 0)); else if (mouth === 'grin') g.add(at(size(ball(0.06, 0xfbf8f0, GLOSS, 9, 6), 0.4, 0.45, 1.1), 0.18, 1.305, 0)); else g.add(at(slab(0.02, 0.016, 0.09, 0x6a2a22, MATTE, 0.005), 0.193, 1.305, 0));
  if (tie) g.add(at(slab(0.025, 0.3, 0.06, tie, MATTE, 0.01), 0.16, 0.98, 0, 0, 0, 0.12), at(slab(0.03, 0.05, 0.07, tie, MATTE, 0.01), 0.135, 1.14, 0));
  if (vest) for (const s of [-1, 1]) g.add(at(size(hoop(0.222, 0.022, vest, MATTE, 6, 20), 1.04, 0.78, 1), 0, s > 0 ? 0.92 : 0.74, 0, PI / 2));
  if (hat === 'pilot') g.add(at(tube(0.2, 0.18, 0.1, 0x20283c, MATTE, 18), -0.01, 1.57, 0), at(tube(0.235, 0.2, 0.05, 0x20283c, MATTE, 18), -0.01, 1.64, 0), at(size(tube(0.2, 0.2, 0.02, 0x17181b, GLOSS, 16), 0.7, 1, 0.9), 0.14, 1.53, 0, 0, 0, -0.18), at(ball(0.03, 0xe8b532, GLOSS, 8, 6), 0.19, 1.59, 0));
  else if (hat === 'crew') g.add(at(size(ball(0.15, top, MATTE, 14, 9), 1.15, 0.5, 0.9), -0.05, 1.62, 0.03, 0.2, 0, 0.1), at(ball(0.02, 0xe8b532, GLOSS, 7, 5), 0.1, 1.63, 0.08));
  else if (hat === 'hard') g.add(at(size(ball(0.21, 0xf2b632, GLOSS, 16, 10), 1, 0.75, 1), 0, 1.52, 0), at(tube(0.24, 0.24, 0.02, 0xf2b632, GLOSS, 18), 0.02, 1.5, 0));
  else if (hat === 'cap') g.add(at(size(ball(0.2, top, MATTE, 16, 10), 1, 0.72, 1), -0.01, 1.52, 0), at(size(tube(0.13, 0.13, 0.02, top, MATTE, 14), 1.1, 1, 1), 0.2, 1.5, 0));
  if (sit) for (const s of [-1, 1]) g.add(at(ball(0.1, legs, MATTE, 9, 7), 0, 0.6, s * 0.1), rod([0, 0.6, s * 0.1], [0.4, 0.58, s * 0.12], 0.085, legs, MATTE, 9), at(ball(0.08, legs, MATTE, 9, 7), 0.4, 0.58, s * 0.12), rod([0.4, 0.58, s * 0.12], [0.42, 0.2, s * 0.12], 0.066, legs, MATTE, 9), at(size(ball(0.085, 0x26201c, GLOSS, 9, 7), 1.5, 0.7, 0.85), 0.47, 0.15, s * 0.12));
  else for (const s of [-1, 1]) { const l = group(at(ball(0.1, legs, MATTE, 9, 7), 0, 0, 0), rod([0, 0, 0], [0.02, -0.3, 0], 0.09, legs, MATTE, 9), rod([0.02, -0.3, 0], [0, -0.56, 0], 0.07, legs, MATTE, 9), at(size(ball(0.085, 0x26201c, GLOSS, 9, 7), 1.5, 0.7, 0.85), 0.05, -0.58, 0)); g.add(at(walk ? moving(s < 0 ? 'legA' : 'legB', l) : l, 0, 0.63, s * 0.1)); }
  return g;
}
// left, right, left, right
export function stride(b, t, k = 0.75) {
  b.legA?.forEach((l, i) => { l.rotation.z = sin(t + i * 1.3) * k; }); b.legB?.forEach((l, i) => { l.rotation.z = -sin(t + i * 1.3) * k; });
}
export const bob = (t, k = 0.05) => abs(cos(t)) * k;
