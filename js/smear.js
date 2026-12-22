import * as THREE from 'three';
import { G } from './game.js';

// What you leave on the glass as you slide down it: slime, sweat, oil or worse, depending on who you were.
const LEFT = { frog: [0x9fe03a, 1.05], banana: [0xf0d95a, 0.8], robot: [0x1d1a18, 0.8], rustbucket: [0x4a2a16, 0.8], pigeons: [0xf4f1e6, 0.85], cone: [0xf08a3a, 0.7], shark: [0x8fd3ee, 0.5] }, SWEAT = [0xd6eefa, 0.7];
const GEO = new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0);
const MAT = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { len: { value: 0 }, wide: { value: 1 }, tint: { value: new THREE.Color() }, thick: { value: 0.7 }, seed: { value: 0 }, t: { value: 0 } },
  vertexShader: 'varying vec2 p; uniform float len; uniform float wide; void main(){ p = vec2(position.x * wide, -position.y * len); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec2 p; uniform float len, wide, thick, seed, t; uniform vec3 tint;
    float h(vec2 q){ q = fract(q * vec2(123.34, 456.21)); q += dot(q, q + 45.32); return fract(q.x * q.y); }
    float n(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    // how deep the goo is: a wide smear from the belly, one from each hand, and beads running down
    float goo(vec2 q){
      float edge = n(vec2(q.y * 5. + seed, 3.)) * 0.05, belly = smoothstep(0.23, 0.13, abs(q.x + (n(vec2(q.y * 2., seed)) - 0.5) * 0.06) - edge);
      float hand = smoothstep(0.055, 0.02, abs(abs(q.x) - 0.36 - (n(vec2(q.y * 3., seed + sign(q.x) * 9.)) - 0.5) * 0.07));
      float streak = 0.4 + 0.75 * n(vec2(q.x * 34. + seed, q.y * 1.4)) - 0.25 * n(vec2(q.x * 90., q.y * 2.));
      float d = max(belly * streak, hand * (0.45 + 0.5 * n(vec2(q.x * 60., q.y * 2. + seed))));
      for (int i = 0; i < 7; i++) { float k = float(i), x = (h(vec2(k, seed)) - 0.5) * 0.8, y = mod(h(vec2(seed, k)) * 1.3 + t * (0.05 + 0.09 * h(vec2(k, k))), max(0.2, len)); vec2 b = q - vec2(x + 0.012 * sin(q.y * 14. + k), y); // bead and its tail
        d = max(d, max(smoothstep(0.026, 0.008, length(b * vec2(1., 0.75))) * 1.15, smoothstep(0.009, 0.003, abs(b.x)) * step(b.y, 0.) * smoothstep(-0.3, 0., b.y) * 0.6)); }
      return d * smoothstep(0., 0.14, q.y + n(vec2(q.x * 20., seed)) * 0.08) * smoothstep(0., 0.05, len - q.y);
    }
    void main(){
      float d = goo(p); if (d < 0.03) discard;
      vec2 e = vec2(0.006, 0.); vec3 nrm = normalize(vec3(goo(p - e.xy) - goo(p + e.xy), goo(p + e.yx) - goo(p - e.yx), 0.34));
      float shine = pow(max(0., dot(nrm, normalize(vec3(-0.45, 0.6, 0.75)))), 26.), rim = 1. - nrm.z;
      gl_FragColor = vec4(tint * (0.75 + 0.5 * nrm.y + 0.2 * d) + vec3(1.1) * shine, clamp(d * thick + shine * 0.7 + rim * 0.12, 0., 0.94));
    }`,
});
export const smearSheet = () => new THREE.Mesh(GEO, MAT); // for warming up
let mesh = null;
const up = new THREE.Vector3(), dir = new THREE.Vector3();
// lens: where the feet first stuck. slid: how far down they have gone since.
export function smear(p, lens, slid) {
  const cam = G.camera, u = MAT.uniforms;
  if (!mesh) { mesh = new THREE.Mesh(GEO, MAT); mesh.renderOrder = 8; mesh.frustumCulled = false; u.seed.value = Math.random() * 50; const [c, a] = LEFT[p.species] ?? SWEAT; u.tint.value.set(c); u.thick.value = a; }
  if (!mesh.parent) G.scene.add(mesh);
  up.set(0, 1, 0).applyQuaternion(cam.quaternion); cam.getWorldDirection(dir);
  const len = Math.max(0.001, slid + 0.45); u.len.value = len; u.wide.value = 1.1; u.t.value = p.deathT;
  mesh.position.copy(lens).addScaledVector(up, p.rig.height * 1.16).addScaledVector(dir, 0.12); mesh.quaternion.copy(cam.quaternion); mesh.scale.set(1.1, len, 1); mesh.visible = slid > 0;
}
export function wipeSmear() { mesh?.removeFromParent(); mesh = null; }
