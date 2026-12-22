import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { G } from './game.js';
import { setBits } from './fx.js';
import { setFur } from './characters.js';

// Graphics levels, picked on the menu or the pause screen. None of them changes what is on the road.
// ratio: pixels per screen pixel. shade: 'near' draws shadows only for whoever is running and the lanes around them.
// every: redraw shadows once in this many frames. soft: contact shadows in corners and under things.
const LEVELS = {
  low: { ratio: 0.67, edges: 0, bloom: 0, shadow: 1024, shade: 'near', every: 1, bits: 800, fur: 5, clouds: 0 },
  medium: { ratio: 1, edges: 2, bloom: 0.5, shadow: 2048, every: 2, bits: 800, fur: 5, clouds: 1 },
  high: { ratio: 1, edges: 4, bloom: 1, shadow: 2048, every: 1, bits: 2500, fur: 11, clouds: 1 },
  max: { ratio: 1.5, edges: 4, bloom: 1, shadow: 4096, every: 1, bits: 2500, fur: 20, clouds: 1, soft: true },
};
const KEY = 'crossanything.gfx', MOST = 8.3e6; // Max never draws more pixels than a 4K screen has
let level = 'high'; try { const k = localStorage.getItem(KEY); if (Object.hasOwn(LEVELS, k)) level = k; } catch {}
export const gfxLevel = () => level;

let R, composer, bloom, sun, sky, smooth, soft = null, full = 1, ratio = 1, tick = 0;
export const texel = () => 60 / sun.shadow.mapSize.x; // how much ground one dot of the shadow map covers

function fullRatio() {
  const own = Math.min(devicePixelRatio, 2), want = own * LEVELS[level].ratio;
  return want <= own ? want : Math.max(own, Math.min(want, Math.sqrt(MOST / (innerWidth * innerHeight))));
}
function draw(r) { ratio = r; R.setPixelRatio(r); composer.setPixelRatio(r); }
const buffers = () => [composer.renderTarget1, composer.renderTarget2];

// contact shadows, worked out at half size from the depth the picture already has
function setSoft(on) {
  if (!on === !soft?.enabled) return;
  for (const b of buffers()) { b.dispose(); b.depthTexture?.dispose(); b.depthTexture = on ? new THREE.DepthTexture(b.width, b.height, THREE.UnsignedIntType) : null; }
  if (on && !soft) {
    soft = new GTAOPass(G.scene, G.camera, 8, 8); soft.setGBuffer(composer.renderTarget2.depthTexture);
    soft.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.4, thickness: 1.5, scale: 1.2, samples: 16 });
    const size = soft.setSize, render = soft.render;
    soft.setSize = function (w, h) { size.call(this, Math.ceil(w / 2), Math.ceil(h / 2)); };
    soft.render = function (r, to, from, ...rest) { this.gtaoMaterial.uniforms.tDepth.value = this.pdMaterial.uniforms.tDepth.value = from.depthTexture; render.call(this, r, to, from, ...rest); };
    composer.insertPass(soft, 1);
  }
  if (soft) soft.enabled = on;
}

export function setGfx(name) {
  const L = LEVELS[name]; if (!L) return;
  level = name; try { localStorage.setItem(KEY, name); } catch {}
  apply(L);
}
function apply(L) {
  for (const b of buffers()) if (b.samples !== L.edges) { b.samples = L.edges; b.dispose(); }
  if (sun.shadow.mapSize.x !== L.shadow) { sun.shadow.mapSize.set(L.shadow, L.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  smooth.enabled = !L.edges; bloom.enabled = L.bloom > 0; bloom.part = L.bloom || 1; sky.uniforms.clouds.value = L.clouds;
  setBits(L.bits); setFur(L.fur); setSoft(!!L.soft);
  tick = 0; slowT = calm = 0; trial = null; useless = false; draw(full = fullRatio());
}

export function initGfx(o) {
  ({ R, composer, bloom, sun, sky } = o);
  const size = bloom.setSize; bloom.part = 1; bloom.setSize = function (w, h) { size.call(this, w * this.part, h * this.part); };
  smooth = new ShaderPass(FXAAShader); smooth.setSize = (w, h) => smooth.uniforms.resolution.value.set(1 / w, 1 / h); composer.addPass(smooth);
  // shadows are drawn one object at a time, so this is where a slow computer gets its time back
  const shadows = R.shadowMap.render, few = new THREE.Object3D();
  R.shadowMap.render = (lights, scene, camera) => {
    const L = LEVELS[level];
    if (scene === G.scene) {
      if (tick++ % L.every && sun.shadow.map) return;
      if (L.shade === 'near' && G.world && G.player && !G.mission) {
        const far = new Set(); for (const l of G.world.lanes.values()) if (Math.abs(l.z - G.player.pos.z) > 5) far.add(l.group);
        few.children = scene.children.filter(c => !far.has(c)); scene = few;
      }
    }
    shadows.call(R.shadowMap, lights, scene, camera);
  };
  apply(LEVELS[level]);
  addEventListener('resize', () => { R.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); draw(full = fullRatio()); });
}

// If this machine can't keep up, quietly draw fewer pixels. If that doesn't help, pixels were never the problem: put them back.
let slowT = 0, calm = 0, trial = null, useless = false;
export function watchSpeed(dt) {
  if (performance.now() < 9000 || dt > 0.25) { slowT = 0; trial = null; return; } // loading, or a one-off stall: not a slow machine
  if (trial) {
    trial.t += dt; if (trial.t > 0.5) { trial.sum += dt; trial.n++; }
    if (trial.t > 2.5) { if (trial.sum / trial.n > trial.was * 0.92) { useless = true; draw(trial.from); } trial = null; slowT = 0; }
    return;
  }
  calm = dt < 1 / 55 ? calm + dt : 0; if (calm > 12 && ratio < full) { calm = 0; draw(Math.min(full, ratio / 0.8)); }
  if (dt > 1 / 45) { slowT += dt; slowN++; slowSum += dt; } else slowT = Math.max(0, slowT - dt * 2);
  if (!slowT) slowN = slowSum = 0;
  if (slowT > 2 && ratio > full * 0.55 && !useless) { trial = { t: 0, sum: 0, n: 0, was: slowSum / slowN, from: ratio }; slowT = slowN = slowSum = 0; draw(Math.max(full * 0.55, ratio * 0.8)); }
}
let slowN = 0, slowSum = 0;

// ---------- the control ----------
export function gfxControl(el, onPick) {
  const names = Object.keys(LEVELS); el.innerHTML = `<span>Graphics</span>${names.map(n => `<button type="button" data-g="${n}">${n[0].toUpperCase() + n.slice(1)}</button>`).join('')}`;
  el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Graphics');
  for (const b of el.querySelectorAll('button')) b.onclick = () => { if (b.dataset.g !== level) { setGfx(b.dataset.g); showGfx(); } onPick?.(); };
  showGfx();
}
function showGfx() { for (const b of document.querySelectorAll('.gfx button')) b.setAttribute('aria-pressed', b.dataset.g === level); }
