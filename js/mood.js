import * as THREE from 'three';
import { G } from './game.js';

// Fog and light for worlds that want something other than a nice day. A theme may carry
//   mood: { fog: [near, far], sun, sunColor, hemi, rim, shine, hush }
// Fog is measured from the player, not from the camera, so it hides the same things in every view.
// The numbers live here and are written out every frame, so a minigame can borrow the fog and it comes back as it was.
const DAY = { near: 60, far: 250, rim: 0.9, shine: 0.38 }, now = { ...DAY }, SUN = new THREE.Color(0xffecc8), tint = new THREE.Color(), way = new THREE.Vector3(), to = new THREE.Vector3();
let L = null, fresh = true;
export function initMood(lights) { L = lights; }

// a new run starts in its own weather, not in the last one's
export function resetMood() {
  Object.assign(now, DAY); fresh = true; if (!L) return;
  L.scene.fog.near = 70; L.scene.fog.far = 260; L.sun.color.copy(SUN); L.rim.intensity = DAY.rim; L.scene.environmentIntensity = DAY.shine;
}
export function updateMood(dt, theme) {
  const m = theme.mood ?? {}, k = fresh ? 1 : 1 - Math.exp(-1.9 * dt), want = { near: m.fog?.[0] ?? DAY.near, far: m.fog?.[1] ?? DAY.far, rim: m.rim ?? DAY.rim, shine: m.shine ?? DAY.shine };
  // distances blend as fractions, or fog would seem to arrive all at once
  for (const n in now) now[n] = n === 'near' || n === 'far' ? Math.exp(Math.log(now[n]) + (Math.log(want[n]) - Math.log(now[n])) * k) : now[n] + (want[n] - now[n]) * k;
  L.sun.color.lerp(tint.set(m.sunColor ?? SUN), k); L.rim.intensity = now.rim; L.scene.environmentIntensity = now.shine;
  if (fresh) { L.sky.top.value.set(theme.skyTop); L.sky.bot.value.set(theme.skyBot); L.scene.fog.color.set(theme.skyBot); if (m.sun !== undefined) L.sun.intensity = m.sun; if (m.hemi !== undefined) L.hemi.intensity = m.hemi; fresh = false; }
  const cam = G.camera, deep = Math.max(0, to.subVectors(G.player.pos, cam.position).dot(cam.getWorldDirection(way)));
  L.scene.fog.near = deep + now.near; L.scene.fog.far = deep + now.far;
}
// a minigame's own light. The world's comes back by itself, because updateMood runs again afterwards
export function lightFor({ sun = 2.7, sunColor = 0xffecc8, hemi = 0.8, rim = DAY.rim, shine = DAY.shine } = {}) {
  L.sun.intensity = sun; L.sun.color.set(sunColor); L.hemi.intensity = hemi; L.rim.intensity = rim; L.scene.environmentIntensity = shine;
}
