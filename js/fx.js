import { aside } from './seed.js';
import { voices } from './voices.js';
import { partySounds } from './partysounds.js';
import * as THREE from 'three';
import { G, rand, groundAt } from './game.js';

// ---------- Materials ----------
const matCache = new Map();
export function plastic(color, opts = {}) {
  const { unique, ...rest } = opts;
  const key = color + JSON.stringify(rest);
  if (!unique && matCache.has(key)) return matCache.get(key);
  const m = aside(() => new THREE.MeshPhysicalMaterial({
    color, roughness: 0.62, metalness: 0, clearcoat: 0, clearcoatRoughness: 0.4, ...rest, ...(rest.clearcoat ? { clearcoat: rest.clearcoat * 0.4 } : {}), ...(rest.roughness !== undefined ? { roughness: Math.max(rest.roughness, 0.35) } : {}),
  }));
  if (!unique) matCache.set(key, m);
  return m;
}
export const glow = color => new THREE.MeshBasicMaterial({ color });
export const charMat = new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: 0.9 });

// ---------- Particles: two big instanced pools (glowing and solid) ----------
class Pool {
  constructor(material, cap) {
    this.cap = cap;
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), material, cap);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.p = new Float32Array(cap * 3); this.v = new Float32Array(cap * 3);
    this.life = new Float32Array(cap); this.max = new Float32Array(cap);
    this.size = new Float32Array(cap); this.grav = new Float32Array(cap);
    this.drag = new Float32Array(cap); this.grow = new Float32Array(cap);
    this.next = 0; this.lim = cap;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < cap; i++) { this.mesh.setMatrixAt(i, zero); this.mesh.setColorAt(i, new THREE.Color(1, 1, 1)); }
  }
  spawn(pos, vel, { life, size, gravity, drag, grow, color }) {
    const i = this.next % this.lim; this.next = i + 1;
    this.p.set([pos.x, pos.y, pos.z], i * 3); this.v.set([vel.x, vel.y, vel.z], i * 3);
    this.life[i] = this.max[i] = life; this.size[i] = size; this.grav[i] = gravity; this.drag[i] = drag; this.grow[i] = grow;
    this.mesh.setColorAt(i, _c.set(color));
    this.mesh.instanceColor.needsUpdate = true;
  }
  update(dt) {
    const { p, v, life, max, size } = this; let top = 0; // only draw as far as the last live one
    for (let i = 0; i < this.cap; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt; top = i + 1;
      const k = i * 3;
      v[k + 1] += this.grav[i] * dt;
      const d = Math.exp(-this.drag[i] * dt);
      v[k] *= d; v[k + 1] *= d; v[k + 2] *= d;
      p[k] += v[k] * dt; p[k + 1] += v[k + 1] * dt; p[k + 2] += v[k + 2] * dt;
      if (p[k + 1] < 0.05 && this.grav[i] < 0) { p[k + 1] = 0.05; v[k + 1] *= -0.35; v[k] *= 0.6; v[k + 2] *= 0.6; }
      const t = Math.max(0, life[i] / max[i]);
      // grow: puffs swell then shrink; otherwise shrink as they die
      const s = life[i] <= 0 ? 0 : size[i] * (this.grow[i] ? (1 + this.grow[i] * (1 - t)) * Math.min(1, t * 3) : Math.sqrt(t));
      _m.makeScale(s, s, s).setPosition(p[k], p[k + 1], p[k + 2]);
      this.mesh.setMatrixAt(i, _m);
    }
    this.mesh.count = top; if (top) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
export function setBits(n) { for (const p of [glowPool, solidPool]) p.lim = n; }
const _c = new THREE.Color(), _m = new THREE.Matrix4(), _v = new THREE.Vector3();
// Smoke and dust: soft camera-facing puffs instead of solid balls.
class Puffs {
  constructor(cap) {
    this.cap = cap; this.next = 0;
    this.v = new Float32Array(cap * 3); this.life = new Float32Array(cap); this.max = new Float32Array(cap);
    this.base = new Float32Array(cap); this.grow = new Float32Array(cap); this.a0 = new Float32Array(cap); this.rise = new Float32Array(cap);
    const g = new THREE.BufferGeometry(), attr = n => new THREE.BufferAttribute(new Float32Array(cap * n), n).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', attr(3)); g.setAttribute('tint', attr(3)); g.setAttribute('size', attr(1)); g.setAttribute('alpha', attr(1));
    this.g = g;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { h: { value: 800 } },
      vertexShader: 'attribute vec3 tint; attribute float size; attribute float alpha; uniform float h; varying vec3 c; varying float a; void main(){ c = tint; a = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = alpha <= 0. ? 0. : size * projectionMatrix[1][1] * h / -mv.z; }',
      fragmentShader: 'varying vec3 c; varying float a; void main(){ vec2 p = gl_PointCoord * 2. - 1.; float d = length(p); float k = smoothstep(1., 0.25, d) * a; if (k < 0.01) discard; gl_FragColor = vec4(c * (1.05 - 0.4 * p.y * smoothstep(0., 1., d + 0.3)), k); }',
    });
    this.mesh = new THREE.Points(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  spawn(pos, vel, { life, size, grow = 2, alpha = 0.6, rise = 1, color, hot = 1 }) {
    const i = this.next; this.next = (i + 1) % this.cap;
    const at = this.g.attributes;
    at.position.setXYZ(i, pos.x, pos.y, pos.z); _c.set(color).multiplyScalar(hot); at.tint.setXYZ(i, _c.r, _c.g, _c.b); at.tint.needsUpdate = true;
    this.v.set([vel.x, vel.y, vel.z], i * 3);
    this.life[i] = this.max[i] = life; this.base[i] = size; this.grow[i] = grow; this.a0[i] = alpha; this.rise[i] = rise;
  }
  update(dt) {
    const at = this.g.attributes, p = at.position.array, d = Math.exp(-1.6 * dt);
    this.mat.uniforms.h.value = G.renderer.domElement.height;
    for (let i = 0; i < this.cap; i++) {
      if (this.life[i] <= 0) { at.alpha.array[i] = 0; continue; }
      this.life[i] -= dt;
      const t = Math.max(0, this.life[i] / this.max[i]), k = i * 3;
      this.v[k] *= d; this.v[k + 1] = this.v[k + 1] * d + this.rise[i] * dt; this.v[k + 2] *= d;
      p[k] += this.v[k] * dt; p[k + 1] = Math.max(0.05, p[k + 1] + this.v[k + 1] * dt); p[k + 2] += this.v[k + 2] * dt;
      at.size.array[i] = this.base[i] * (1 + this.grow[i] * (1 - t));
      at.alpha.array[i] = this.a0[i] * Math.min(1, t * 1.6) * Math.min(1, (1 - t) * 12 + 0.3);
    }
    at.position.needsUpdate = at.size.needsUpdate = at.alpha.needsUpdate = true;
  }
}
let glowPool, solidPool, puffs;
export function initFx(scene) {
  glowPool = new Pool(new THREE.MeshBasicMaterial({ toneMapped: false }), 2500);
  solidPool = new Pool(new THREE.MeshStandardMaterial({ roughness: 0.6 }), 2500);
  puffs = new Puffs(700);
  initDecals();
  scene.add(glowPool.mesh, solidPool.mesh, puffs.mesh, decals);
  flashes = [0, 1].map(() => { const l = new THREE.PointLight(0xffa040, 0, 22, 1.6); scene.add(l); return l; });
}

// burst(): the general particle spray used everywhere
export function burst(pos, { count = 20, color = 0xffaa00, speed = 6, size = 0.15, life = 0.8, gravity = -12, up = 4, glowy = false, drag = 0.5, grow = 0, spread = 1 } = {}) {
  const pool = glowy ? glowPool : solidPool;
  if (!pool) return;
  for (let i = 0; i < count; i++) {
    _v.set(rand(-1, 1) * speed * spread, rand(0, 1) * speed + up, rand(-1, 1) * speed * spread);
    pool.spawn(pos, _v, { life: life * rand(0.7, 1.3), size: size * rand(0.6, 1.4), gravity, drag, grow, color: Array.isArray(color) ? color[i % color.length] : color });
  }
}
export function smoke(pos, n = 6, color = 0x55555a, size = 0.5) {
  for (let i = 0; i < n && puffs; i++) puffs.spawn(pos, _v.set(rand(-1.3, 1.3), rand(0.8, 2.4), rand(-1.3, 1.3)), { life: rand(1.1, 2), size: size * rand(0.8, 1.4), grow: 2.4, alpha: 0.55, color });
}
// a rolling ball of fire: bright soft puffs that cool into smoke
export function fireball(pos, size = 1, n = 16) {
  for (let i = 0; i < n && puffs; i++) {
    _v.set(rand(-1, 1), rand(-0.3, 1), rand(-1, 1)).normalize().multiplyScalar(rand(2, 8) * size);
    puffs.spawn(pos, _v, { life: rand(0.3, 0.65), size: size * rand(0.8, 1.5), grow: 1.5, alpha: 0.95, rise: 5, color: [0xffd23a, 0xff8a1a, 0xff4a10][i % 3], hot: 2.4 });
  }
}
// kicked-up ground: footsteps, landings, skids
export function dust(pos, n = 4, color = 0xc8bfa8, speed = 1.6, size = 0.22) {
  for (let i = 0; i < n && puffs; i++) puffs.spawn(pos, _v.set(rand(-1, 1) * speed, rand(0.2, 0.9), rand(-1, 1) * speed), { life: rand(0.35, 0.7), size: size * rand(0.7, 1.3), grow: 1.8, alpha: 0.42, rise: 0.4, color });
}
export function sparks(pos, n = 12) {
  burst(pos, { count: n, color: [0xfff2a0, 0xffb040], glowy: true, speed: 9, up: 3, size: 0.06, life: 0.4, gravity: -20 });
}

// ---------- Skid marks and scorch decals ----------
let decals, decalNext = 0;
const DECALS = 900;
function initDecals() {
  decals = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x15151a, transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), DECALS);
  decals.frustumCulled = false;
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < DECALS; i++) decals.setMatrixAt(i, zero);
  decals.renderOrder = 1;
}
export function clearDecals() { const zero = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < DECALS; i++) decals.setMatrixAt(i, zero); decals.instanceMatrix.needsUpdate = true; }
const _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _qt = new THREE.Quaternion();
export function decal(x, z, yaw = 0, sx = 0.25, sz = 0.6, y = 0.02) {
  const e = 0.2, gx = groundAt(x + e, z) - groundAt(x - e, z), gz = groundAt(x, z + e) - groundAt(x, z - e); y += groundAt(x, z);
  _q.setFromAxisAngle(_up, yaw); if (gx || gz) _q.premultiply(_qt.setFromUnitVectors(_up, _v.set(-gx, 2 * e, -gz).normalize())); // lies along a slope
  _s.set(sx, 1, sz);
  _m.compose(_v.set(x, y, z), _q, _s);
  decals.setMatrixAt(decalNext, _m);
  decalNext = (decalNext + 1) % DECALS;
  decals.instanceMatrix.needsUpdate = true;
}

// ---------- One-off effects that animate themselves: rings, stars, flashes ----------
const anims = [];
let flashes = [], flashI = 0;
export function flash(pos, color = 0xffa040, power = 60) {
  const l = flashes[flashI++ % flashes.length];
  if (!l) return;
  l.color.set(color); l.position.copy(pos).setY(Math.max(1.5, pos.y)); l.intensity = power;
}
export function shockwave(pos, radius = 6, color = 0xffffff) {
  const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, toneMapped: false, side: THREE.DoubleSide, depthWrite: false }));
  m.position.copy(pos).setY(0.15 + groundAt(pos.x, pos.z));
  G.scene.add(m);
  anims.push({ t: 0, dur: 0.45, m, update(k) { m.scale.setScalar(1 + k * radius); m.material.opacity = 1 - k; } });
}
const ringGeo = new THREE.RingGeometry(0.8, 1, 40).rotateX(-Math.PI / 2);
const starGeo = (() => {
  const s = new THREE.Shape();
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = i % 2 ? 0.45 : 1; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  return new THREE.ShapeGeometry(s);
})();
// comic-book impact star, always facing the camera
export function impactStar(pos, size = 1.6, color = 0xfff4a0) {
  const m = new THREE.Mesh(starGeo, new THREE.MeshBasicMaterial({ color, transparent: true, toneMapped: false, depthTest: false }));
  m.position.copy(pos); m.renderOrder = 10;
  G.scene.add(m);
  const spin = rand(-1, 1);
  anims.push({ t: 0, dur: 0.22, m, update(k) { m.quaternion.copy(G.camera.quaternion); m.rotateZ(spin + k); m.scale.setScalar(size * (0.4 + k * 1.2)); m.material.opacity = 1 - k * k; } });
}
// a glowing blade of air that sweeps round something (spin kick trail)
const bladeGeo = (() => {
  const g = new THREE.RingGeometry(0.95, 1.95, 48, 1, 0, Math.PI * 1.35).rotateX(-Math.PI / 2), p = g.attributes.position, c = [];
  for (let i = 0; i < p.count; i++) {
    const a = ((Math.atan2(-p.getZ(i), p.getX(i)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 1.35);
    const k = Math.pow(Math.min(1, a), 2) * (Math.hypot(p.getX(i), p.getZ(i)) > 1.5 ? 1 : 0.12);
    c.push(k, k, k);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return g;
})();
export function swoosh(follow, color = 0xbff8ff, size = 1) {
  const m = new THREE.Mesh(bladeGeo, new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, toneMapped: false, depthWrite: false, side: THREE.DoubleSide }));
  G.scene.add(m);
  anims.push({ t: 0, dur: 0.34, m, update(k) { m.position.copy(follow.position).setY(follow.position.y + 0.75 * follow.scale.x); m.rotation.set(0.12, k * Math.PI * 4, 0); m.material.opacity = 1 - k * k; m.scale.setScalar(follow.scale.x * size * (0.85 + k * 0.3)); } });
}
// see-through copies of a character left behind during dashes and dives
export function afterimage(obj, color = 0x7ff0ff) {
  const ghost = obj.clone(true);
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, depthWrite: false, toneMapped: false });
  ghost.traverse(o => { if (o.userData.fuzz) o.visible = false; else if (o.isMesh) { o.material = mat; o.castShadow = false; } });
  G.scene.add(ghost);
  anims.push({ t: 0, dur: 0.22, m: ghost, update(k) { mat.opacity = 0.45 * (1 - k); } });
}

export function updateFx(dt) {
  glowPool?.update(dt); solidPool?.update(dt); puffs?.update(dt);
  for (const l of flashes) l.intensity *= Math.exp(-dt * 9);
  for (let i = anims.length - 1; i >= 0; i--) {
    const a = anims[i];
    a.t += dt;
    const k = Math.min(1, a.t / a.dur);
    a.update(k);
    if (k >= 1) { G.scene.remove(a.m); a.m.material?.dispose(); anims.splice(i, 1); }
  }
}

// ---------- Floating score text ----------
const popLayer = () => document.getElementById('popups');
export function popup(pos, text, cls = '') {
  if (G.attract) return;
  const v = pos.clone().project(G.camera);
  if (v.z > 1) return;
  const el = document.createElement('div');
  el.className = 'pop ' + cls;
  el.textContent = text;
  el.style.left = `${Math.min(innerWidth - 150, Math.max(150, (v.x * 0.5 + 0.5) * innerWidth))}px`;
  el.style.top = `${Math.min(innerHeight - 140, Math.max(130, (-v.y * 0.5 + 0.5) * innerHeight))}px`;
  el.style.setProperty('--r', `${rand(-12, 12)}deg`);
  popLayer().appendChild(el);
  setTimeout(() => el.remove(), 1100);
}

// ---------- Sound: everything is synthesized, no files ----------
let ac = null, master = null;
export const audio = { hush: false, muted: false, unlocked: false, music: true };
function ctx() {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 6;
    master = ac.createGain(); master.gain.value = 0.9;
    master.connect(comp).connect(ac.destination);
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
export function setMuted(m) { audio.muted = m; if (master) master.gain.value = m ? 0 : 0.9; }
let muffled = null;
const out = () => muffled ?? master;
function tone({ type = 'square', f0 = 440, f1 = f0, dur = 0.15, vol = 0.15, vibrato = 0, delay = 0, when, dest }) {
  const a = ctx(), t = when ?? a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  if (vibrato) {
    const l = a.createOscillator(), lg = a.createGain();
    l.frequency.value = 6; lg.gain.value = vibrato;
    l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + dur);
  }
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(dest ?? out());
  o.start(t); o.stop(t + dur + 0.02);
}
let noiseBuf = null;
function noise({ dur = 0.4, vol = 0.3, freq = 800, q = 1, type = 'lowpass', f1 = freq, delay = 0, when, dest }) {
  const a = ctx(), t = when ?? a.currentTime + delay;
  if (!noiseBuf) {
    noiseBuf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = a.createBufferSource(); s.buffer = noiseBuf;
  const f = a.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(g).connect(dest ?? out());
  s.start(t, Math.random()); s.stop(t + dur);
}

const OVER = new Set(['squeak', 'rewind', 'ding', 'whoosh', 'scribble', 'stamp']);
// the same sound can't stack more than once every few frames
const lastPlayed = {};
const throttle = (name, fn, gap = 0.04) => (...a) => {
  const now = performance.now() / 1000;
  if (!audio.unlocked || now - (lastPlayed[name] ?? 0) < gap) return;
  lastPlayed[name] = now;
  if (audio.hush && !OVER.has(name)) return; // the world goes quiet once you are dead
  if (!audio.muted) fn(...a);
};

const SFX = {
  ...voices({ ctx, out, noise, tone }),
  ...partySounds({ noise, tone }),
  jump: () => tone({ type: 'square', f0: 300, f1: 700, dur: 0.15, vol: 0.06 }),
  coin: () => { tone({ type: 'square', f0: 990, dur: 0.07, vol: 0.06 }); tone({ type: 'square', f0: 1320, dur: 0.15, vol: 0.06, delay: 0.07 }); },
  boom: () => { noise({ dur: 0.9, vol: 0.6, freq: 600, f1: 80 }); tone({ type: 'sine', f0: 110, f1: 28, dur: 0.7, vol: 0.45 }); },
  honk: () => { tone({ type: 'sawtooth', f0: 330, dur: 0.25, vol: 0.05 }); tone({ type: 'sawtooth', f0: 415, dur: 0.25, vol: 0.05 }); },
  bigHorn: () => { for (const f of [110, 138, 165]) tone({ type: 'sawtooth', f0: f, dur: 0.7, vol: 0.05 }); },
  trainHorn: () => { for (const f of [185, 233, 277]) tone({ type: 'sawtooth', f0: f, dur: 1.2, vol: 0.05, vibrato: 2 }); },
  bell: () => { tone({ type: 'triangle', f0: 1400, dur: 0.2, vol: 0.06 }); },
  splat: () => { noise({ dur: 0.25, vol: 0.4, freq: 600 }); tone({ type: 'sine', f0: 200, f1: 60, dur: 0.25, vol: 0.2 }); },
  squeak: () => tone({ type: 'sine', f0: 1400, f1: 1800, dur: 1.2, vol: 0.05, vibrato: 60 }),
  splash: () => noise({ dur: 0.6, vol: 0.35, freq: 1800, type: 'bandpass', q: 0.7 }),
  opera: () => tone({ type: 'sine', f0: 1046, f1: 1100, dur: 2.2, vol: 0.1, vibrato: 25 }),
  fart: () => { tone({ type: 'sawtooth', f0: 90, f1: 55, dur: 0.6, vol: 0.15, vibrato: 30 }); noise({ dur: 0.5, vol: 0.12, freq: 200 }); },
  ding: () => tone({ type: 'sine', f0: 1568, dur: 0.6, vol: 0.1 }),
  laser: () => tone({ type: 'sawtooth', f0: 1800, f1: 200, dur: 0.25, vol: 0.05 }),
  whoosh: () => noise({ dur: 0.3, vol: 0.25, freq: 600, f1: 2500, type: 'bandpass', q: 0.8 }),
  rewind: () => tone({ type: 'square', f0: 200, f1: 1600, dur: 1, vol: 0.04, vibrato: 80 }),
  disco: () => [523, 659, 784, 1046].forEach((f, i) => tone({ type: 'square', f0: f, dur: 0.12, vol: 0.05, delay: i * 0.11 })),
  thud: () => tone({ type: 'sine', f0: 90, f1: 40, dur: 0.3, vol: 0.3 }),
  wooo: () => tone({ type: 'sine', f0: 300, f1: 500, dur: 1.2, vol: 0.07, vibrato: 40 }),
  train: () => { tone({ type: 'square', f0: 520, dur: 0.6, vol: 0.04 }); tone({ type: 'square', f0: 620, dur: 0.6, vol: 0.04 }); },
  // ---- fighting ----
  kick: () => { noise({ dur: 0.12, vol: 0.5, freq: 3000, f1: 600, type: 'bandpass', q: 0.6 }); tone({ type: 'sine', f0: 160, f1: 45, dur: 0.18, vol: 0.5 }); },
  bigKick: () => { noise({ dur: 0.25, vol: 0.7, freq: 4000, f1: 300, type: 'bandpass', q: 0.5 }); tone({ type: 'sine', f0: 120, f1: 30, dur: 0.4, vol: 0.7 }); tone({ type: 'square', f0: 90, f1: 40, dur: 0.15, vol: 0.15 }); },
  crunch: () => { noise({ dur: 0.35, vol: 0.4, freq: 1800, f1: 400, type: 'bandpass', q: 1.5 }); tone({ type: 'square', f0: 80, f1: 50, dur: 0.12, vol: 0.12 }); },
  glass: () => { noise({ dur: 0.3, vol: 0.2, freq: 6000, type: 'highpass' }); for (let i = 0; i < 4; i++) tone({ type: 'sine', f0: rand(2500, 5000), dur: 0.15, vol: 0.03, delay: i * 0.03 }); },
  screech: () => noise({ dur: 0.5, vol: 0.12, freq: 2800, f1: 2200, type: 'bandpass', q: 8 }),
  thwip: () => tone({ type: 'sine', f0: 1600, f1: 300, dur: 0.12, vol: 0.12 }),
  slurp: () => tone({ type: 'triangle', f0: 300, f1: 900, dur: 0.18, vol: 0.12 }),
  dash: () => noise({ dur: 0.2, vol: 0.3, freq: 800, f1: 3500, type: 'bandpass', q: 0.7 }),
  parry: () => { tone({ type: 'triangle', f0: 1760, dur: 0.5, vol: 0.12 }); tone({ type: 'triangle', f0: 2637, dur: 0.5, vol: 0.06 }); },
  slowmo: () => { noise({ dur: 0.8, vol: 0.25, freq: 2000, f1: 150, type: 'lowpass' }); tone({ type: 'sine', f0: 300, f1: 70, dur: 0.8, vol: 0.2 }); },
  combo: n => [0, 4, 7, 12].slice(0, 2 + Math.min(2, n)).forEach((s, i) => tone({ type: 'square', f0: 523 * 2 ** (s / 12), dur: 0.1, vol: 0.05, delay: i * 0.06 })),
  geyser: () => noise({ dur: 1.2, vol: 0.2, freq: 1200, type: 'bandpass', q: 0.4 }),
  jingle: () => [784, 988, 1175, 988, 784, 659].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.14, vol: 0.04, delay: i * 0.15 })),
  siren: () => { for (let i = 0; i < 3; i++) tone({ type: 'sine', f0: 700, f1: 1100, dur: 0.35, vol: 0.04, delay: i * 0.35 }); },
  step: (k = 0.6) => { const f = rand(0.85, 1.2); noise({ dur: 0.055, vol: 0.1 + 0.12 * k, freq: 1500 * f, f1: 500, type: 'bandpass', q: 0.9 }); tone({ type: 'sine', f0: 210 * f, f1: 80, dur: 0.06, vol: 0.05 + 0.07 * k }); }, // plap
  pop: () => { noise({ dur: 0.05, vol: 0.34, freq: 1700, f1: 700, type: 'bandpass', q: 1.2 }); tone({ type: 'triangle', f0: 420, f1: 190, dur: 0.07, vol: 0.2 }); noise({ dur: 0.18, vol: 0.05, freq: 900, f1: 2200, type: 'bandpass', q: 0.8, delay: 0.04 }); }, // tail of a skateboard
  clack: () => { for (const d of [0, 0.035]) { noise({ dur: 0.05, vol: 0.3, freq: 1300, f1: 500, type: 'bandpass', q: 1.4, delay: d }); tone({ type: 'triangle', f0: 260, f1: 110, dur: 0.07, vol: 0.14, delay: d }); } },
  roll: (k = 0.5) => noise({ dur: 0.17, vol: 0.05 + 0.07 * k, freq: 260 + 260 * k, f1: 220 + 200 * k, type: 'bandpass', q: 0.9 }),
  grind: () => noise({ dur: 0.12, vol: 0.12, freq: 2300, f1: 1900, type: 'bandpass', q: 3 }),
  land: () => { noise({ dur: 0.1, vol: 0.12, freq: 500 }); tone({ type: 'sine', f0: 130, f1: 60, dur: 0.1, vol: 0.12 }); },
  close: () => tone({ type: 'triangle', f0: 700, f1: 1500, dur: 0.14, vol: 0.08 }),
  heart: (k = 1) => { for (const [d, v] of [[0, 1], [0.17, 0.7]]) tone({ type: 'sine', f0: 78, f1: 36, dur: 0.2, vol: 0.55 * k * v, delay: d }); noise({ dur: 0.7, vol: 0.12 * k, freq: 420, f1: 140 }); },
  death: () => { tone({ type: 'sawtooth', f0: 82, f1: 31, dur: 1.6, vol: 0.2, vibrato: 5 }); tone({ type: 'sawtooth', f0: 87, f1: 33, dur: 1.6, vol: 0.16, vibrato: 7 }); noise({ dur: 1.7, vol: 0.4, freq: 900, f1: 110 }); },
  // one note of a very small funeral, a chord at a time
  dirge: (n = 0) => { const [b, ...top] = [[110, 262, 330], [110, 262, 330], [98, 247, 294], [110, 262, 330], [87, 220, 349], [87, 220, 330], [82, 208, 294], [82, 208, 247]][n % 8]; tone({ type: 'triangle', f0: b, dur: 0.75, vol: 0.2 }); for (const f of top) { tone({ type: 'triangle', f0: f, dur: 0.7, vol: 0.07, vibrato: 2 }); tone({ type: 'sawtooth', f0: f / 2, dur: 0.6, vol: 0.018 }); } },
  push: () => { tone({ type: 'sine', f0: 1180, dur: 0.09, vol: 0.11 }); tone({ type: 'sine', f0: 1570, dur: 0.16, vol: 0.11, delay: 0.09 }); },
  key: () => { noise({ dur: 0.03, vol: 0.22, freq: rand(2200, 3200), type: 'bandpass', q: 1.2 }); tone({ type: 'triangle', f0: rand(240, 300), f1: 140, dur: 0.03, vol: 0.06 }); },
  wrong: () => tone({ type: 'square', f0: 150, f1: 120, dur: 0.22, vol: 0.08 }),
  stamp: (k = 1) => { noise({ dur: 0.07, vol: 0.5 * k, freq: 900, f1: 200 }); tone({ type: 'sine', f0: 150, f1: 48, dur: 0.14, vol: 0.5 * k }); noise({ dur: 0.05, vol: 0.12 * k, freq: 3200, type: 'bandpass', q: 1.5, delay: 0.16 }); },
  till: () => { noise({ dur: 0.12, vol: 0.2, freq: 2400, f1: 900, type: 'bandpass', q: 1 }); tone({ type: 'triangle', f0: 2093, dur: 0.6, vol: 0.1, delay: 0.1 }); tone({ type: 'triangle', f0: 2637, dur: 0.7, vol: 0.08, delay: 0.17 }); },
  audit: () => { noise({ dur: 1.5, vol: 0.32, freq: 2600, f1: 500, type: 'bandpass', q: 0.6 }); for (const [i, f] of [196, 185, 175, 147].entries()) tone({ type: 'sawtooth', f0: f, f1: i === 3 ? f * 0.85 : f, dur: i === 3 ? 0.8 : 0.24, vol: 0.09, vibrato: 5, delay: i * 0.25 }); },
  scribble: () => { for (let i = 0; i < 4; i++) noise({ dur: 0.07, vol: 0.1, freq: 3200 + i * 300, type: 'bandpass', q: 1.2, delay: i * 0.08 }); },
  beep: (k = 0) => tone({ type: 'sine', f0: k > 1 ? 1175 : 880, dur: 0.12, vol: 0.26 }),
  scan: () => { tone({ type: 'square', f0: 1980, dur: 0.16, vol: 0.09 }); tone({ type: 'sine', f0: 1980, dur: 0.2, vol: 0.14 }); },
  paper: () => noise({ dur: 0.09, vol: 0.32, freq: 4200, f1: 2600, type: 'bandpass', q: 0.9 }),
  rumble: (k = 1) => { noise({ dur: 0.7, vol: 0.4 * k, freq: 170, f1: 90 }); tone({ type: 'sawtooth', f0: 46, f1: 40, dur: 0.6, vol: 0.12 * k }); },
};
export const soundDesk = () => (audio.unlocked ? { a: ctx(), out: master } : null); // for a sound that runs on by itself: see backsound.js
export const addSfx = make => { for (const [k, f] of Object.entries(make({ tone, noise, sing: SFX.sing }))) sfx[k] = throttle(k, f); }; // more sounds, from other files
export const sfx = Object.fromEntries(Object.entries(SFX).map(([k, f]) => [k, throttle(k, f, { scream: 0.3, roar: 0.6, groan: 0.6, yell: 0.5, race: 0, motor: 0 }[k] ?? 0.045)]));

// How loud something is from where you stand: it fades with distance, and much sooner once it is behind you.
export function loudness(pos) {
  const p = G.player; if (!p) return 1;
  const dx = pos.x - p.pos.x, dz = pos.z - p.pos.z;
  return Math.min(1, Math.max(0, (30 - Math.hypot(dx, dz > 0 ? dz * 2.2 : dz)) / 22)) ** 1.5;
}
// sfxAt(pos).crunch() is sfx.crunch() heard from over there
export const sfxAt = pos => new Proxy(sfx, { get: (all, name) => (...a) => {
  const k = loudness(pos); if (k < 0.02 || !audio.unlocked) return;
  if (k > 0.98) return all[name](...a);
  const g = ctx().createGain(); g.gain.value = k; g.connect(master); muffled = g;
  try { all[name](...a); } finally { muffled = null; }
  setTimeout(() => g.disconnect(), 5000);
} });

// ---------- Music: a little step sequencer, one groove per world ----------
// Digits are notes of the world's scale, dots are rests. More layers come in as your combo grows.
const TRACKS = {
  ROADS: { bpm: 116, root: 45, scale: [0, 2, 4, 7, 9], bass: '0..0..2.3..3..2.', lead: ['5.7.8.7.5...7...', '9.8.7.5.7.......', '5.7.8.9.8.7.5.4.', '7...5...4.5.....'], wave: 'square' },
  RIVER: { bpm: 96, root: 43, scale: [0, 2, 4, 7, 9], bass: '0.....2.3.....2.', lead: ['7..8..9...8..7..', '5..7..5.........', '7..8..9..11..9..', '8..7..5.........'], wave: 'triangle' },
  OLYMPICS: { bpm: 132, root: 48, scale: [0, 2, 4, 5, 7, 9, 11], bass: '0.0.4.4.5.5.4.4.', lead: ['7...7.7.9...7...', '9...11..13......', '7...7.7.9...11..', '13..11..9...7...'], wave: 'sawtooth' },
  'THE BIG MATCH': { bpm: 124, root: 43, scale: [0, 2, 4, 5, 7, 9, 11], bass: '0...0.0.3...4.4.', lead: ['7.7.9.9.11..9...', '7.7.9.9.7.......', '11..11..9.9.7...', '4.5.7...7.......'], wave: 'square' },
  'THE WEDDING': { bpm: 118, root: 48, scale: [0, 2, 4, 5, 7, 9, 11], bass: '0...4.0.3...4.4.', lead: ['4..4.4.7....7.8.', '9..8.7.8........', '4..4.4.7....9.11', '10.9.8.7........'], wave: 'triangle' },
  // the floor plays the tune in there, so this is only somebody's left hand, a long way off
  'BIG DAVE\u2019S SMALL PIANO': { bpm: 72, bare: true, root: 48, scale: [0, 2, 4, 5, 7, 9, 11], bass: '0.......4.......', lead: ['................', '........4.......', '................', '........2.......'], wave: 'sine' },
  'THE PINBALL MACHINE': { bpm: 148, root: 41, scale: [0, 3, 5, 6, 7, 10], bass: '0.0.3.0.2.0.5.4.', lead: ['6.8.6.9.8.6.....', '6.8.6.9.11..9...', '12..11.9.8.9.8..', '6...4.5.6.......'], wave: 'square' },
  // a slow, sorry little waltz for whoever is sliding down the screen
  DEATH: { bpm: 66, soft: true, root: 45, scale: [0, 2, 3, 5, 7, 8, 11], bass: '0.....4.....2...', lead: ['9...8...7...6...', '7.....4.........', '10..9...8...7...', '6...8...7.......'], wave: 'triangle' },
  SUBWAY: { bpm: 126, root: 40, scale: [0, 3, 5, 6, 7, 10], bass: '0.00..0.0.00.35.', lead: ['6..6..8.....6...', '......11..10.8..', '6..6..8..10.....', '11.10.8.6.......'], wave: 'square' },
  'THE FLOOR IS LAVA': { bpm: 140, root: 38, scale: [0, 1, 4, 5, 7, 8, 10], bass: '0.0.0.1.0.0.4.1.', lead: ['7.8.10..8.7.....', '7.8.10.11.10.8..', '14..11..10..8...', '7.8.7...........'], wave: 'sawtooth' },
  'INSIDE A PIZZA': { bpm: 138, root: 45, scale: [0, 2, 3, 5, 7, 8, 11], bass: '0...4...0...4...', lead: ['7.7.9.8.7.....4.', '6.6.8.7.6.....4.', '9.9.11.10.9...7..', '8.7.6.8.7.......'], wave: 'triangle' },
  MISSION: { bpm: 144, root: 41, scale: [0, 2, 3, 5, 7, 8, 10], bass: '0.00.0000.00.040', lead: ['7...7.9.11......', '12..11..9...7...', '7...7.9.11..14..', '13..12..11......'], wave: 'sawtooth' },
  'SKATE PARK': { bpm: 152, root: 40, scale: [0, 2, 4, 5, 7, 9, 10], bass: '0.0000.03.3334.4', lead: ['7.7.9.7.11..9.7.', '10..9.7.....4.7.', '7.7.9.7.11..14..', '13.11.9.11.9.7..'], wave: 'square' },
  // a bossa nova for photocopiers, and something nobody asked for coming out of the ceiling
  OFFICE: { bpm: 104, root: 43, scale: [0, 2, 3, 5, 7, 9, 10], bass: '0...4.0.3...7.3.', lead: ['7..9..8...7.....', '7..9..11..9.....', '10..9..8..7..6..', '7.....4.........'], wave: 'triangle' },
  SUPERMARKET: { bpm: 112, root: 48, scale: [0, 2, 4, 5, 7, 9, 11], bass: '0..4..0.5..2..4.', lead: ['9...7.9.11..9...', '8...7.8.10......', '9...11..14..11..', '12..11..9...7...'], wave: 'sine' },
  // hold music, and something cheerful in a language nobody speaks
  AIRPORT: { bpm: 100, root: 45, scale: [0, 2, 4, 5, 7, 9, 11], bass: '0.....4.5.....3.', lead: ['11....9.7.......', '8....7..4.......', '9....8..7..5....', '4...5...7.......'], wave: 'sine' },
  'FLATP\u00c5KK': { bpm: 122, root: 43, scale: [0, 2, 3, 5, 7, 9, 10], bass: '0..0..4.3..3..4.', lead: ['7.9.10..9.7.6...', '7.9.10..11..9...', '11..10..9.7.9.6.', '7...4...7.......'], wave: 'triangle' },
  'THE WAITING ROOM': { bpm: 76, soft: true, root: 48, scale: [0, 2, 4, 5, 7, 9, 11], bass: '0.......4.......', lead: ['4...6...9.......', '8.....7.6.......', '5...7...9.......', '8...............'], wave: 'sine' },
  // four notes a minute, somewhere behind the building
  'EARLY MORNING GAS STATION': { bpm: 50, bare: true, root: 38, scale: [0, 2, 3, 7, 8], bass: '0...............', lead: ['................', '........7.......', '................', '....6...........'], wave: 'sine' },
  SPACE: { bpm: 88, root: 41, scale: [0, 2, 4, 6, 7, 9, 11], bass: '0.......4.......', lead: ['7...11..9.......', '13......11......', '7...9...11..14..', '13..............'], wave: 'sine' },
};
let bus = null, lp = null, step = 0, nextT = 0, playing = '';
const parse = str => { const out = []; for (let i = 0; i < str.length; i++) { const two = str.slice(i, i + 2); if (/^1\d$/.test(two)) { out.push(+two, null); i++; } else out.push(str[i] === '.' ? null : +str[i]); } return out; };
for (const t of Object.values(TRACKS)) { t.bass = parse(t.bass); t.lead = t.lead.map(parse); }
export function updateMusic(world, { heat = 0, slow = false, quiet = false, fade = 1 } = {}) {
  if (!audio.unlocked || !TRACKS[world]) return;
  const a = ctx();
  if (!bus) { bus = a.createGain(); lp = a.createBiquadFilter(); lp.type = 'lowpass'; bus.gain.value = 0; bus.connect(lp).connect(master); }
  bus.gain.setTargetAtTime((!audio.music ? 0 : quiet ? 0.25 : 0.55) * fade, a.currentTime, 0.15);
  lp.frequency.setTargetAtTime(slow ? 380 : quiet ? 900 : 9000, a.currentTime, 0.06);
  if (playing !== world) { playing = world; step = 0; }
  if (nextT < a.currentTime) nextT = a.currentTime + 0.05;
  const t = TRACKS[world], len = 60 / t.bpm / 4, hz = n => 440 * 2 ** ((t.root + 12 * Math.floor(n / t.scale.length) + t.scale[n % t.scale.length] - 69) / 12);
  while (nextT < a.currentTime + 0.12) {
    const i = step % 16, bar = Math.floor(step / 16), when = nextT, dest = bus;
    if (audio.music) {
      const b = t.bass[i], l = t.lead[bar % 4][i];
      if (b != null) tone({ type: 'triangle', f0: hz(b), dur: len * 2.2, vol: 0.3, when, dest });
      if (l != null) tone({ type: t.wave, f0: hz(l + t.scale.length), dur: len * 2.6, vol: t.wave === 'sine' || t.wave === 'triangle' ? 0.13 : 0.05, when, dest });
      if (t.bare) { step++; nextT += len; continue; }
      if (t.soft) { if (i % 4 === 2) for (const k of [2, 4]) tone({ type: 'sine', f0: hz((b ?? [0, 4, 2, 0][i >> 2]) + k + t.scale.length), dur: len * 3, vol: 0.05, when, dest }); step++; nextT += len; continue; } // no drums at a funeral
      if (i % 8 === 0 || (heat > 1 && i === 6)) tone({ type: 'sine', f0: 130, f1: 42, dur: 0.16, vol: 0.4, when, dest });
      if (i % 8 === 4) noise({ dur: 0.12, vol: 0.12 + heat * 0.03, freq: 1900, type: 'bandpass', q: 0.7, when, dest });
      if (i % 2 === 0 || heat > 0) noise({ dur: 0.03, vol: i % 4 === 2 ? 0.07 : 0.04, freq: 7500, type: 'highpass', when, dest });
      if (heat > 1) tone({ type: 'square', f0: hz(t.scale.length * 2 + [0, 2, 4, 2][i % 4]), dur: len * 0.8, vol: 0.022, when, dest });
    }
    step++; nextT += len;
  }
}
