import * as THREE from 'three';
import { G, toast } from './game.js';
import { sfx } from './fx.js';

// Press 6, then 7. Everything stops, you turn to the camera and do the hands.
const IN = 0.4, HOLD = 2.6, OUT = 0.4, { sin, min, max, PI } = Math, ease = k => k * k * (3 - 2 * k);
let S = null;
export const busy = () => !!S;
export function stopSixSeven() { S = null; document.body.classList.remove('gesture'); }
export function sixSeven(camera) {
  const p = G.player;
  if (S || p.dead || p.rewinding || p.dive || p.riding || p.slide) return false;
  p.stillT = p.turned = 0; p.bit = null;
  S = { t: 0, pos: camera.position.clone(), quat: camera.quaternion.clone(), up: camera.up.clone(), fov: camera.fov, yaw: p.yaw, vel: p.vel.clone(), gait: p.gait, shown: p.rig.root.visible, beat: -1 };
  // where to film from: the side the camera is already on (or behind you, if it is looking out of your eyes)
  const d = S.dir = S.pos.clone().sub(p.pos).setY(0); if (d.length() < 1.5 * p.scale) d.set(0, 0, 1).applyQuaternion(S.quat).setY(0);
  d.normalize(); S.root = p.rig.root.rotation.y; document.body.classList.add('gesture');
  p.rig.root.visible = true; sfx.whoosh(); return true;
}
const eye = new THREE.Vector3(), to = new THREE.Vector3(), look = new THREE.Matrix4(), q = new THREE.Quaternion(), own = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
export function updateSixSeven(dt, camera) {
  const s = S, p = G.player, r = p.rig; s.t += dt;
  const k = ease(min(1, s.t / IN)) * (1 - ease(min(1, max(0, s.t - IN - HOLD) / OUT)));
  // turn to face wherever the camera already is, so it only has to come closer
  let turn = Math.atan2(-s.dir.x, -s.dir.z) - s.yaw; turn = Math.atan2(sin(turn), Math.cos(turn));
  p.vel.set(0, 0, 0); p.yaw = s.yaw + turn * k; p.spinT = 0; p.animate(dt, false);
  r.root.rotation.y = p.yaw; r.model.rotation.y *= 1 - k; if (!p.vehicle) { r.model.rotation.x *= 1 - k; r.model.rotation.z *= 1 - k; } // chest square on, even side-on to a skateboard or mid-spin
  const beat = (s.t - IN) * 2.6 * PI, a = s.t > IN ? sin(beat) : 0, arm = (sh, el, side) => {
    if (!el) return;
    const w = el.rotation.x < -0.05 ? -1 : 1, up = side * a; // wings bend the other way
    sh.rotation.x += (0.35 + up * 0.32 - sh.rotation.x) * k; sh.rotation.y *= 1 - k; sh.rotation.z += (side * 0.3 - sh.rotation.z) * k;
    el.rotation.x += (w * (1.25 + up * 0.3) - el.rotation.x) * k; el.rotation.y += (-side * PI / 2 - el.rotation.y) * k; // palms up
  };
  arm(r.armL, r.elbowL, -1); arm(r.armR, r.elbowR, 1);
  const n = Math.floor(beat / PI); if (s.t > IN && s.t < IN + HOLD && n !== s.beat) { s.beat = n; document.body.dataset.six = n % 2 ? '7' : '6'; toast(n % 2 ? '7' : '6', 0.5); sfx.thud(); }
  // in to face height, then back to exactly where it was
  const size = r.root.scale.x; r.root.updateMatrixWorld(true); r.head.getWorldPosition(eye); eye.y -= 0.12 * size;
  to.copy(s.dir).multiplyScalar(2.7 * size * max(1, r.head.scale.x * 0.8)).add(eye); to.y += 0.12 * size;
  look.lookAt(to, eye, UP); q.setFromRotationMatrix(look);
  camera.position.lerpVectors(s.pos, to, k); camera.quaternion.slerpQuaternions(s.quat, q, k); camera.fov = s.fov + (40 - s.fov) * k; camera.updateProjectionMatrix();
  // and stare straight down the lens
  look.lookAt(eye, camera.position, UP); q.setFromRotationMatrix(look); r.head.parent.getWorldQuaternion(own).invert(); own.multiply(q); r.head.quaternion.slerp(own, k); r.head.rotateZ(a * 0.07 * k);
  if (s.t < IN + HOLD + OUT) return;
  for (const el of [r.elbowL, r.elbowR]) if (el) el.rotation.y = 0;
  p.yaw = s.yaw; p.vel.copy(s.vel); p.gait = s.gait; r.root.visible = s.shown; camera.fov = s.fov; camera.updateProjectionMatrix(); stopSixSeven();
}
