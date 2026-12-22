import * as THREE from 'three';
import { G, pick } from './game.js';
import { MATTE, GLOSS, LAMP, at, group, ball, tube, slab, block, weld } from './kit.js';
import { makeProp } from './vehicles.js';

// What the frog is up to on the menu. One is picked each time you come back to it.
// yaw 2.76 faces the camera. pose(r, t, m) runs after the usual idle animation and bends the joints.
const { sin, cos, PI, max } = Math, FACE = 2.76;
const legs = (r, L, R) => [[r.legL, r.kneeL, r.ankleL, L], [r.legR, r.kneeR, r.ankleR, R]].forEach(([hip, knee, ankle, [x, z, k, a]]) => { hip.rotation.set(x, 0, z); knee.rotation.x = k; ankle.rotation.x = a; });
const arms = (r, L, R) => [[r.armL, r.elbowL, L], [r.armR, r.elbowR, R]].forEach(([sh, el, [x, y, z, e]]) => { sh.rotation.set(x, y, z); if (el) el.rotation.set(e, 0, 0); });

function lamp() {
  const iron = 0x2f4a44, g = group(at(tube(0.2, 0.24, 0.3, iron), 0, 0.15), at(tube(0.05, 0.07, 3.3, iron), 0, 1.9), at(tube(0.3, 0.12, 0.2, iron), 0, 3.6), at(ball(0.2, 0xffe9b0, LAMP), 0, 3.42)); return weld(g);
}
function towel() {
  const g = group(); for (let i = 0; i < 8; i++) g.add(at(slab(1.15, 0.03, 0.27, i % 2 ? 0xf4efe2 : 0xd2402f, MATTE, 0.01), 0, 0.17, -0.95 + i * 0.27));
  g.add(at(slab(0.7, 0.16, 0.34, 0xffc62e, MATTE, 0.06), 0, 0.26, 0.82), at(tube(0.09, 0.07, 0.24, 0xf0f0ea, GLOSS), 0.85, 0.27, 0.5), at(tube(0.012, 0.012, 0.3, 0xd2402f), 0.87, 0.45, 0.5)); return weld(g);
}

const POSES = {
  kick: { kicks: true, yaw: FACE - 0.2, pose(r, t, m, p) { // hands on hips, waiting for something to kick
    if (p.spinT > 0) return;
    const look = max(0, sin(t * 0.7)) ** 0.5; // over the shoulder: anything coming?
    m.position.y = -0.01 + sin(t * 2.4) * 0.008; m.rotation.set(0, 0, 0.05);
    legs(r, [0, -0.14, -1.25, 2.27], [0.12, 0.2, -1.25, 2.15 + max(0, sin(t * 7)) * 0.28]);
    arms(r, [-1.85, -0.2, -1.5, 2.17], [-1.85, 0.2, 1.5, 2.17]);
    r.head.rotation.set(0, look * 0.95, 0);
  } },
  bench: { yaw: FACE - 0.12, prop: () => makeProp('bench').mesh, pose(r, t, m) {
    m.position.set(0, -0.12, 0.02); m.rotation.set(0.06, 0, 0);
    const a = max(0, sin(t * 2.2)) * 0.45, b = max(0, -sin(t * 2.2)) * 0.45; // feet swinging
    legs(r, [1.0 + a * 0.2, -0.12, -1.5 + a, 1.45], [1.0 + b * 0.2, 0.12, -1.5 + b, 1.45]);
    arms(r, [0.75, 0, -0.1, 0.5], [-0.35, 0, 1.25, 0.25]);
    r.head.rotation.set(-0.04, sin(t * 0.5) * 0.7, 0);
  } },
  lean: { yaw: FACE + 0.25, prop: () => at(lamp(), 0.66, 0, 0.1), pose(r, t, m) { // shoulder on the post, arms folded, one foot tapping
    m.rotation.z = -0.2; m.position.x = -0.02;
    legs(r, [0, 0.12, -1.25, 2.27], [0.25, -0.12, -1.25, 2.1 + max(0, sin(t * 6)) * 0.25]);
    arms(r, [0.35, 0, 0.3, 1.2], [0.45, 0, -0.3, 1.2]);
    r.head.rotation.set(0.04, -0.1 + sin(t * 0.4) * 0.3, 0.2);
  } },
  taichi: { yaw: FACE - 0.4, pose(r, t, m) {
    const s = sin(t * 0.8), c = cos(t * 0.8), up = max(0, sin(t * 0.4)); // slow, and on one leg half the time
    m.rotation.set(0, s * 0.35, s * 0.04); m.position.y = -0.03;
    legs(r, [up * 1.15, -0.1, -1.25 - up * 0.5, 2.27 - up * 0.5], [0, 0.08, -1.25, 2.27]);
    arms(r, [1.25 + s * 0.45, 0, -0.45 - c * 0.35, 0.5 - s * 0.3], [1.25 - s * 0.45, 0, 0.45 - c * 0.35, 0.5 + s * 0.3]);
    r.head.rotation.set(0, -s * 0.3, 0);
  } },
  stretch: { yaw: FACE, pose(r, t, m) {
    const k = t % 8 < 4, s = sin(t * PI / 2 * 2); // four seconds of side bends, four of star jumps
    if (k) { m.rotation.z = s * 0.26; m.position.y = Math.abs(s) * 0.09; legs(r, [0, -0.28, -1.25, 2.27], [0, 0.28, -1.25, 2.27]); arms(r, [0.1, 0, s < 0 ? -2.7 : -0.7, s < 0 ? 0.3 : 1.4], [0.1, 0, s > 0 ? 2.7 : 0.7, s > 0 ? 0.3 : 1.4]); }
    else { const j = Math.abs(sin(t * 5)); m.position.y = j * 0.28; legs(r, [0, -0.5 * j, -1.25, 2.27], [0, 0.5 * j, -1.25, 2.27]); arms(r, [0, 0, -0.3 - j * 2.3, 0.15], [0, 0, 0.3 + j * 2.3, 0.15]); }
    r.head.rotation.set(0, 0, 0);
  } },
  sunbathe: { yaw: FACE + 1.35, prop: towel, pose(r, t, m) {
    m.rotation.set(PI / 2, 0, 0); m.position.set(0, 0.4, -0.85);
    legs(r, [0.75, -0.05, -1.9, 1.9], [1.25, -0.3, -1.45, 1.6 + sin(t * 3) * 0.3]); // one foot up, tapping along
    arms(r, [0.2, 0, -2.5, 1.5], [0.2, 0, 2.5, 1.5]);
    r.head.rotation.set(0.2, sin(t * 0.4) * 0.25, 0);
  } },
};
let now = null, last = null;
export const poseName = () => last;
export function stagePose(p, want) {
  last = want ?? pick(Object.keys(POSES).filter(k => k !== last)); now = POSES[last]; p.yaw = now.yaw;
  const prop = now.prop?.(); if (!prop) return now;
  const stand = new THREE.Group(); stand.add(prop); stand.position.copy(p.pos); stand.rotation.y = now.yaw; stand.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); G.scene.add(stand);
  return now;
}
export function holdPose(p) { now.pose?.(p.rig, G.time, p.rig.model, p); }
