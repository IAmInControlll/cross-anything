import * as THREE from 'three';
import { G, groundAt } from './game.js';
import { sfx, burst } from './fx.js';
import { bodies } from './physics.js';
import { count } from './record.js';
import { combo } from './combos.js';

// G then K: a car kicked by a giant goes up and stays up, for the rest of the run.
// Most views look down at the road and never see the sky, so the moons hang low, near the top of whatever you can see.
const MOST = 8, WIDE = 2.4; // how many fit, and how wide each looks from 20 metres
const SLOTS = [[0.3, 0.8], [-0.2, 0.84], [0.6, 0.74], [0.05, 0.62], [-0.42, 0.68], [0.44, 0.52], [0.7, 0.42], [-0.2, 0.46]];
const moons = [], box = new THREE.Box3(), dim = new THREE.Vector3(), ray = new THREE.Vector3(), to = new THREE.Vector3(), back = new THREE.Vector3();

let glowMat = null;
function halo() {
  if (!glowMat) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.scale(2, 2); const g = x.createRadialGradient(64, 64, 38, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,246,214,.8)'); g.addColorStop(0.4, 'rgba(255,240,196,.3)'); g.addColorStop(1, 'rgba(255,238,190,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const face = x.createRadialGradient(52, 50, 6, 64, 64, 42); face.addColorStop(0, '#fffbe9'); face.addColorStop(0.7, '#f3e8c4'); face.addColorStop(1, '#cfc096'); x.fillStyle = face; x.beginPath(); x.arc(64, 64, 41, 0, 7); x.fill(); // a proper moon, with a car parked in front
    for (const [a, b, r] of [[42, 44, 6], [84, 40, 8], [92, 70, 5], [40, 82, 8], [66, 94, 6], [62, 32, 4], [32, 64, 4], [82, 88, 4]]) { x.fillStyle = 'rgba(176,160,116,.55)'; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); x.fillStyle = 'rgba(255,250,228,.5)'; x.beginPath(); x.arc(a + 1.2, b + 1.4, r * 0.8, 0, 7); x.fill(); }
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; glowMat = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false });
  }
  return new THREE.Sprite(glowMat);
}
export const warmMoon = halo;
export const moonCount = () => moons.length;
export function clearMoons() { for (const m of moons) { G.scene.remove(m.obj); G.scene.remove(m.halo); } moons.length = 0; }

let lastAt = -9;
export function newMoon(b) {
  if (moons.length >= MOST || G.time - lastAt < 0.3) return; // one a kick: the rest just fly
  const i = bodies.indexOf(b); if (i < 0) return;
  lastAt = G.time; bodies.splice(i, 1); // physics lets go of it here
  const obj = b.obj; box.setFromObject(obj).getSize(dim);
  obj.traverse(o => { if (o.isMesh) o.castShadow = false; });
  moons.push({ obj, halo: null, t: 0, vel: new THREE.Vector3(b.vel.x * 0.5, 34, b.vel.z * 0.5 - 8), size: Math.max(dim.x, dim.y, dim.z, 1), slot: SLOTS[moons.length], k: 1, tilt: 0.25 + moons.length * 0.13 });
  count('moons'); sfx.whoosh(); combo('moon');
}

// after the camera has moved
export function updateMoons(dt) {
  if (!moons.length) return;
  const cam = G.camera; cam.updateMatrixWorld();
  for (const m of moons) {
    m.t += dt; const o = m.obj;
    if (m.t < 1.1) { // up, out of sight
      o.position.addScaledVector(m.vel, dt); o.rotateX(dt * 9); o.rotateY(dt * 5);
      if (Math.random() < dt * 40) burst(o.position, { count: 1, color: 0xfff0c0, glowy: true, speed: 0.6, up: 0, gravity: 0, size: 0.1, life: 0.5 });
      continue;
    }
    ray.set(m.slot[0], m.slot[1], 0.5).unproject(cam).sub(cam.position).normalize();
    // never lower than a few metres off the ground, never further than the haze starts
    const low = groundAt(cam.position.x, cam.position.z) + 3.1, far = ray.y < -0.02 ? Math.min(45, Math.max(7, (cam.position.y - low) / -ray.y)) : 45;
    to.copy(cam.position).addScaledVector(ray, far); const size = WIDE / m.size * far / 20 * Math.tan(cam.fov * Math.PI / 360) / 0.466;
    if (!m.halo) { // and down into its place among the others
      m.halo = halo(); G.scene.add(m.halo); o.rotation.set(m.tilt, 0, m.tilt * 0.6); o.position.copy(to).add(ray.clone().setY(0).normalize().multiplyScalar(4)); o.position.y += far * 0.45; sfx.ding();
    }
    if (o.position.distanceTo(to) > 60) o.position.copy(to); // back from a minigame
    o.position.lerp(to, 1 - Math.exp(-(m.t < 3 ? 2.6 : 7) * dt)); m.k += (size - m.k) * (m.t < 1.2 ? 1 : 1 - Math.exp(-5 * dt)); o.scale.setScalar(m.k);
    o.rotateY(dt * 0.45);
    back.copy(o.position).sub(cam.position).normalize(); m.halo.position.copy(o.position).addScaledVector(back, m.size * m.k * 0.55); m.halo.scale.setScalar(m.size * m.k * 2.15 * Math.min(1, (m.t - 1.1) * 1.2));
  }
}
