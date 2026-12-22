import * as THREE from 'three';
import { bake } from './bake.js';
import { MATTE, at, size, group, ball as sphere, tube, slab, pill as capsule, hoop as ring, rod as stick } from './kit.js';

// People who have been waiting a while, and the staff who walk past them. Everyone faces +z, towards the camera.
const { PI, sin, cos, min } = Math, HALF = PI / 2;
// there can be a hundred of them on screen, so small round things get few sides, and one material means one draw per crowd
const ball = (r, c, m, w = 9, h = 7) => { const n = r < 0.05 ? 5 : r < 0.1 ? 7 : r < 0.16 ? 8 : 12; return sphere(r, c, m, min(w, n), min(h, r < 0.05 ? 4 : r < 0.16 ? 6 : 9)); }, rod = (a, b, r, c, m) => stick(a, b, r, c, m, r < 0.03 ? 4 : 6), pill = (r, l, c, m) => capsule(r, l, c, m, 9), hoop = (r, t, c, m, a, b, arc) => ring(r, t, c, m, 4, min(b ?? 14, 14), arc);
export const SKIN = [0xf1c27d, 0xc68642, 0x8d5524, 0xe8b89a, 0x6a4326], HAIR = [0x2a1c14, 0x6a4020, 0xc9a04c, 0x9a9690, 0xa8482a, 0xe8e4da];
const TOPS = [0x5f7f9a, 0xb8644c, 0x6d8a5e, 0xc8963c, 0x7a668c, 0x9a4a52, 0x3f7a78], LEGS = [0x3a4150, 0x5a4a3c, 0x2f3a36, 0x6a6a70], GAUZE = 0xfbf8ee, BLUE = 0x7fb4c4, NAVY = 0x35506e;

// a part that keeps moving after the rest has been baked together
export const moving = (name, g) => { bake(g); g.userData.live = true; g.userData.bit = name; return g; };
export const bits = mesh => { const b = {}; mesh.traverse(o => { if (o.userData.bit) (b[o.userData.bit] ??= []).push(o); }); return b; };

// what they came in with
export const AILMENTS = ['bandage', 'bucket', 'icepack', 'sling', 'plaster', 'thermometer', 'spots', 'none'];
export function face(k, what = 'none', tired = true) {
  const skin = SKIN[k % 5], hair = HAIR[(k * 5 + 2) % 6], g = group(ball(0.185, skin, MATTE, 16, 12), at(ball(0.036, skin, MATTE, 8, 6), 0, -0.015, 0.185));
  for (const s of [-1, 1]) g.add(at(ball(0.034, 0xf8f5ea, MATTE, 9, 7), s * 0.068, 0.03, 0.155), at(ball(0.017, 0x18181c, MATTE, 6, 5), s * 0.066, 0.024, 0.182), at(ball(0.032, skin, MATTE, 7, 5), s * 0.185, -0.005, 0)); // ears too
  if (tired) for (const s of [-1, 1]) g.add(at(size(ball(0.037, skin, MATTE, 9, 6), 1, 0.62, 1), s * 0.068, 0.05, 0.157), at(size(ball(0.03, 0x8a5a58, MATTE, 7, 5), 1.1, 0.35, 0.5), s * 0.068, -0.012, 0.162));
  g.add(at(size(hoop(0.045, 0.011, 0x7a2f2c, MATTE, 5, 12, PI), 1, 0.55, 1), 0, -0.1, 0.158));
  if (what === 'bucket') { g.add(at(tube(0.27, 0.215, 0.34, 0xb8483c, MATTE, 20), 0, 0.14, 0), at(hoop(0.2, 0.014, 0xc9ced2, MATTE, 5, 18, PI), 0, 0.0, 0, 0, 0, PI), at(tube(0.225, 0.225, 0.02, 0x8a342c, MATTE, 20), 0, 0.32, 0)); return g; } // nobody has asked
  if (k % 4 === 0) g.add(at(size(ball(0.2, hair, MATTE, 14, 10), 1.02, 0.9, 1), 0, 0.055, -0.045), at(ball(0.1, hair, MATTE, 10, 8), 0, 0.23, -0.06));
  else if (k % 4 === 1) for (const s of [-1, 1]) g.add(at(size(ball(0.085, hair, MATTE, 9, 7), 0.6, 1, 1.4), s * 0.17, 0.03, -0.05));
  else if (k % 4 === 2) g.add(at(size(ball(0.203, hair, MATTE, 14, 10), 1.04, 0.86, 1), 0, 0.06, -0.04), at(size(ball(0.12, hair, MATTE, 10, 8), 1, 1.5, 0.8), -0.13, -0.1, -0.09), at(size(ball(0.12, hair, MATTE, 10, 8), 1, 1.5, 0.8), 0.13, -0.1, -0.09));
  else g.add(at(size(ball(0.2, hair, MATTE, 14, 10), 1.02, 0.78, 1.02), 0, 0.075, -0.03));
  if (what === 'bandage') { for (const [y, t] of [[0.09, 0.1], [0.13, -0.12], [0.17, 0.05]]) g.add(at(size(hoop(0.187, 0.034, GAUZE, MATTE, 6, 22), 1, 1.02, 1), 0, y, 0, HALF + t, 0, 0)); g.add(at(slab(0.09, 0.045, 0.03, 0xd8574a, MATTE, 0.008), 0.08, 0.12, 0.2, 0, 0.3, 0)); }
  if (what === 'icepack') g.add(at(size(ball(0.15, 0x6fa8c8, MATTE, 14, 10), 1.1, 0.65, 1), 0.03, 0.24, 0), at(tube(0.05, 0.06, 0.06, 0xf0ece0, MATTE, 10), 0.05, 0.35, 0));
  if (what === 'thermometer') g.add(rod([0.02, -0.1, 0.17], [0.16, -0.13, 0.36], 0.013, 0xf8f8f4, MATTE), at(ball(0.02, 0xc8302a, MATTE, 7, 5), 0.165, -0.131, 0.37));
  if (what === 'spots') for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.05 + (i % 4) * 0.032; g.add(at(ball(0.014, 0xd2503f, MATTE, 5, 4), cos(a) * r, sin(a) * r - 0.01, Math.sqrt(Math.max(0, 0.034 - r * r)))); }
  return g;
}
// sitting, hips at 0, 0, 0, feet on the floor 0.46 below
export function sitting(k, what = AILMENTS[k % 8]) {
  const g = group(), top = what === 'plaster' ? 0xb8cfc0 : TOPS[(k * 3) % 7], legs = LEGS[k % 4], skin = SKIN[k % 5];
  g.add(at(size(pill(0.19, 0.3, top, MATTE, 12), 1.08, 1, 0.86), 0, 0.29, -0.03), at(size(ball(0.21, legs, MATTE, 12, 8), 1.1, 0.7, 1), 0, 0.06, 0), at(face(k, what), 0, 0.77, 0.02, k % 3 === 0 ? 0.24 : 0.06, (k % 5 - 2) * 0.16, k % 7 === 3 ? 0.35 : 0));
  for (const s of [-1, 1]) {
    const cast = what === 'plaster' && s > 0, foot = cast ? [s * 0.16, -0.02, 0.86] : [s * 0.15, -0.4, 0.44];
    g.add(rod([s * 0.1, 0.05, 0], [s * 0.14, 0.05, 0.4], cast ? 0.13 : 0.095, cast ? GAUZE : legs, MATTE, 10), at(ball(cast ? 0.13 : 0.095, cast ? GAUZE : legs), s * 0.14, 0.05, 0.4), rod([s * 0.14, 0.05, 0.4], foot, cast ? 0.125 : 0.075, cast ? GAUZE : legs, MATTE, 10));
    g.add(cast ? at(ball(0.07, skin, MATTE, 9, 7), foot[0], foot[1] + 0.02, foot[2] + 0.08) : at(size(ball(0.09, k % 3 ? 0x2a2624 : 0xc87a86, MATTE, 9, 7), 0.9, 0.62, 1.55), foot[0], foot[1] - 0.01, foot[2] + 0.06));
    const slung = what === 'sling' && s < 0, up = what === 'icepack' && s > 0, sh = [s * 0.23, 0.48, 0], el = up ? [s * 0.38, 0.6, 0.12] : [s * 0.31, 0.22, 0.05], hand = slung ? [0.1, 0.26, 0.24] : up ? [0.1, 0.96, 0.08] : [s * 0.12, 0.14, 0.27];
    g.add(rod(sh, el, 0.07, slung ? GAUZE : top, MATTE, 9), at(ball(0.07, slung ? GAUZE : top), ...el), rod(el, hand, slung ? 0.09 : 0.055, slung ? GAUZE : k % 2 ? top : skin, MATTE, 9), at(ball(0.062, skin, MATTE, 9, 7), ...hand)); if (slung) g.add(rod([-0.1, 0.24, 0.2], [0.14, 0.62, 0.06], 0.02, GAUZE), at(ball(0.09, GAUZE), 0.06, 0.25, 0.22));
  }
  if (k % 3 === 1 && what !== 'sling' && what !== 'icepack') g.add(at(slab(0.32, 0.22, 0.015, 0xf0e2b8, MATTE, 0.004), 0, 0.27, 0.31, -0.7), at(slab(0.14, 0.1, 0.018, 0xc8604a, MATTE, 0.004), -0.05, 0.29, 0.31, -0.7)); // a magazine from 2009
  return g;
}
// on their feet, legs swinging as `legA` and `legB`. reach: both hands out in front, holding whatever they push
export function walking(k, { scrubs = [BLUE, 0x8fb58a, NAVY][k % 3], reach = false, hat = false } = {}) {
  const g = group(at(size(pill(0.2, 0.36, scrubs, MATTE, 12), 1.05, 1, 0.85), 0, 1.12, 0), at(size(ball(0.2, scrubs, MATTE, 12, 8), 1.05, 0.8, 0.9), 0, 0.84, 0), at(face(k, 'none', false), 0, 1.66, 0.02), at(slab(0.09, 0.12, 0.02, 0xf8f6ea, MATTE, 0.005), 0.09, 1.2, 0.175)), skin = SKIN[k % 5];
  if (hat) g.add(at(size(ball(0.205, scrubs, MATTE, 14, 9), 1.04, 0.75, 1.04), 0, 1.78, -0.02), at(size(ball(0.12, 0xdce9e4, MATTE, 12, 8), 1.15, 0.8, 0.7), 0, 1.58, 0.13)); // cap and mask
  for (const s of [-1, 1]) {
    const sh = [s * 0.24, 1.32, 0], el = reach ? [s * 0.3, 1.08, 0.18] : [s * 0.33, 1.04, 0], hand = reach ? [s * 0.24, 1.0, 0.46] : [s * 0.31, 0.8, 0.1]; g.add(rod(sh, el, 0.075, scrubs, MATTE, 9), at(ball(0.07, skin), ...el), rod(el, hand, 0.052, skin, MATTE, 9), at(ball(0.062, skin), ...hand));
    g.add(at(moving(s < 0 ? 'legA' : 'legB', group(rod([0, 0, 0], [0, -0.38, 0.03], 0.095, scrubs, MATTE, 9), rod([0, -0.38, 0.03], [0, -0.74, 0], 0.075, scrubs, MATTE, 9), at(size(ball(0.095, 0xf2f0e8, MATTE, 9, 7), 0.85, 0.62, 1.55), 0, -0.77, 0.05))), s * 0.1, 0.84, 0));
  }
  return g;
}
// lying on their back along x, head at -x, flat on y = 0
export function lying(k, blanket) {
  const g = group(at(face(k, AILMENTS[(k * 3) % 8 === 1 ? 0 : (k * 3) % 8]), -0.92, 0.2, 0)); g.children[0].rotation.set(-HALF, 0, HALF, 'YXZ');
  g.add(at(slab(1.75, 0.3, 0.92, blanket, MATTE, 0.12), 0.28, 0.12, 0), at(slab(0.26, 0.31, 0.93, GAUZE, MATTE, 0.08), -0.5, 0.13, 0), at(size(ball(0.3, blanket, MATTE, 14, 9), 1.5, 0.62, 0.95), -0.12, 0.2, 0));
  for (const s of [-1, 1]) g.add(at(size(ball(0.12, blanket, MATTE, 10, 8), 0.8, 1.35, 0.8), 1.0, 0.3, s * 0.13), rod([-0.5, 0.24, s * 0.26], [-0.1, 0.36, s * 0.32], 0.06, 0xb8cfc0, MATTE, 8), at(ball(0.065, SKIN[k % 5], MATTE, 8, 6), -0.07, 0.36, s * 0.32));
  return g;
}
export const stride = (b, t, k = 0.7) => { if (b.legA) { b.legA[0].rotation.x = sin(t) * k; b.legB[0].rotation.x = -sin(t) * k; } };
