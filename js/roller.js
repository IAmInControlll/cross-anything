import * as THREE from 'three';
import { G, rand, groundAt } from './game.js';
import { smoke, sfx } from './fx.js';
import { chaser } from './chaser.js';
import { buildTaxes } from './taxes.js';
import { makeReaper, moveReaper } from './reaper.js';
import { launch } from './physics.js';

// What chases you, so you can't stand still forever: Death (a wall of dark mist with red eyes) or Taxes (taxes.js).
// (The file and its functions kept their names from when this was a steamroller.)
const WIDE = 100, DEEP = 18, PUFFS = 900, REACH = 5.5;
let cloud = null, bills = null, taxed = false, z = 0, warnedAt = 0, eyeX = 0, staged = null, reaper = null;
const U = { t: { value: 0 }, c: { value: new THREE.Vector3() }, wake: { value: 0 } };

const NOISE = `
  float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p){ return 0.55 * vn(p) + 0.3 * vn(p * 2.1 + 7.) + 0.15 * vn(p * 4.3 + 3.); }`;

function quads(n, geo, mat, fill) {
  const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; g.setAttribute('position', geo.attributes.position);
  const off = new Float32Array(n * 3), dat = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { const [x, y, dz, size, seed] = fill(i); off.set([x, y, dz], i * 3); dat.set([size, seed], i * 2); }
  g.setAttribute('off', new THREE.InstancedBufferAttribute(off, 3)); g.setAttribute('dat', new THREE.InstancedBufferAttribute(dat, 2)); g.instanceCount = n;
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; return m;
}
// Billboards that wrap round you sideways, so the mist stays put as you run along it.
// Anything close to the camera thins out, so it never hides you.
const vertex = (wrap, spin) => `
  attribute vec3 off; attribute vec2 dat; uniform float t; uniform vec3 c; varying vec2 p; varying float seed; varying float a; varying float high;
  void main(){
    p = position.xy; seed = dat.y; vec3 o = off;
    ${wrap ? `o.x = mod(o.x - c.x + ${WIDE / 2}., ${WIDE}.) - ${WIDE / 2}.; a = smoothstep(${WIDE / 2}., ${WIDE / 2 - 12}., abs(o.x)); o.x += c.x;` : 'a = 1.; o.x += c.x;'}
    o.z += c.z + sin(t * 0.7 + seed * 40.) * 0.5; o.y += sin(t * 0.9 + seed * 60.) * 0.3; high = o.y;
    o.y += c.y; vec4 mv = viewMatrix * vec4(o, 1.);
    a *= smoothstep(3.5, 9., -mv.z) * smoothstep(-${REACH}, 0.3, off.z);
    float r = ${spin ? 'seed * 6.28 + t * (seed - 0.5) * 0.5' : '0.'}; mat2 m = mat2(cos(r), sin(r), -sin(r), cos(r));
    mv.xy += m * position.xy * dat.x * step(0.01, a);
    gl_Position = projectionMatrix * mv;
    // depth-tested as if a bit nearer, so the ground doesn't slice the mist off in a straight line
    vec4 n = projectionMatrix * vec4(mv.xy, min(mv.z + dat.x * 1.3, -0.2), 1.); gl_Position.z = n.z / n.w * gl_Position.w;
  }`;

function build() {
  const g = new THREE.Group();
  const mist = quads(PUFFS, new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: U, vertexShader: vertex(true, true),
    fragmentShader: `uniform float t; varying vec2 p; varying float seed; varying float a; varying float high; ${NOISE}
      void main(){
        float d = length(p), n = fbm(p * 1.6 + seed * 50. + t * vec2(0.12, -0.2));
        float k = smoothstep(1., 0.1, d + (n - 0.5) * 0.9) * a * 0.88; if (k < 0.01) discard;
        vec3 col = mix(vec3(0.006, 0.003, 0.012), vec3(0.085, 0.035, 0.12), n * n * 1.5);
        col += vec3(0.16, 0.006, 0.012) * smoothstep(0.62, 0.8, n) * (0.6 + 0.4 * sin(t * 2. + seed * 30.));
        gl_FragColor = vec4(col, k);
      }`,
  }), () => {
    // low at the front, towering further back: always under the line from the camera to you
    // thin fingers of it creep along the ground ahead, so you see it coming before it has you
    if (Math.random() < 0.26) return [rand(-WIDE / 2, WIDE / 2), rand(0.1, 0.45), -Math.random() * REACH, rand(0.9, 1.7), Math.random()];
    const dz = Math.pow(Math.random(), 1.25) * DEEP, top = 0.5 + dz * 0.62;
    return [rand(-WIDE / 2, WIDE / 2), Math.random() < 0.3 ? 0.2 : rand(0.2, top), dz, rand(1.3, 2) + dz * 0.13, Math.random()];
  });
  mist.renderOrder = 6;
  // eyes: solid red, flat along the brow and round underneath, each pair blinking in its own time
  const eyes = quads(64, new THREE.PlaneGeometry(2, 1), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: U, vertexShader: vertex(true, false),
    fragmentShader: `uniform float t; uniform float wake; varying vec2 p; varying float seed; varying float a;
      void main(){
        float every = 2.2 + seed * 3.6, c = mod(t + seed * 37., every);
        float lid = min(smoothstep(0., 0.09, abs(c - 0.12)), seed > 0.6 ? smoothstep(0., 0.07, abs(c - 0.42)) : 1.); // some blink twice
        vec2 q = vec2(abs(p.x) - 0.47, p.y); float tilt = 0.42; q = mat2(cos(tilt), -sin(tilt), sin(tilt), cos(tilt)) * q;
        float bowl = length(vec2(q.x / 0.34, (q.y - 0.07) / (0.27 * max(0.03, lid)))), top = 0.07 - q.y;
        float body = smoothstep(1., 0.86, bowl) * smoothstep(-0.012, 0.012, top);
        float glow = exp(-dot(q * vec2(1., 1.5), q * vec2(1., 1.5)) * 13.) * 0.6 * lid;
        float k = max(body, glow) * a * smoothstep(1., 0.75, max(abs(p.x), abs(p.y) * 2.)); if (k < 0.01) discard;
        gl_FragColor = vec4(mix(vec3(1.1, 0.012, 0.015), vec3(3.1 + wake, 0.05, 0.05), body), k);
      }`,
  }), i => {
    const dz = i < 24 ? rand(0.3, 4) : rand(4, 17); // small and many at the back, bigger towards the front
    return [((i * 0.618) % 1) * WIDE - WIDE / 2, 0.8 + dz * 0.55 + rand(0, 0.7), dz, rand(0.45, 0.95) * (dz < 4 ? 1.15 : 0.95), Math.random()];
  });
  eyes.renderOrder = 7; g.add(mist, eyes);
  const place = (r, s, c, geo, mat) => { U.c.value.x = G.player?.pos.x ?? 0; mat.uniformsNeedUpdate = true; };
  mist.onBeforeRender = eyes.onBeforeRender = place;
  g.add(reaper = makeReaper());
  return g;
}

export function resetRoller() {
  cloud ??= build(); bills ??= buildTaxes(U);
  taxed = chaser() === 'taxes';
  G.scene.add(cloud, bills); cloud.visible = !taxed; bills.visible = taxed;
  z = 14; eyeX = 0; staged = null;
  U.c.value.set(0, 0, z); cloud.position.y = bills.position.y = 0;
}

export const chasers = () => [cloud, bills];
export function showBoth() { cloud.visible = bills.visible = true; } // for warming up
const lead = (dt, o) => { if (taxed) bills.move(dt, o); else moveReaper(reaper, dt, o); };

export function pushRollerBack(gap) { if (G.player) z = Math.max(z, G.player.pos.z + gap); }

// how far behind you it is (for the HUD warning)
export const rollerGap = () => (G.player ? z - G.player.pos.z : 99);

// For the opening shot: show it this far behind you without moving the real thing. null puts it back.
export function stageRoller(gap) { staged = gap; }

export function updateRoller(dt, d, pace = 1) {
  if (!cloud || !G.player) return;
  const p = G.player, took = p.dead && p.deathCause === 'roller';
  if (!cloud.parent) G.scene.add(cloud, bills);
  if (staged !== null) { eyeX = p.pos.x; U.t.value = G.time; U.c.value.z = p.pos.z + staged; U.wake.value = 1; lead(dt, { x: eyeX, z: p.pos.z + staged, near: 0.5, strike: false }); return; }
  if (G.peace) { U.t.value = G.time; lead(dt, { x: eyeX, z, near: 0, strike: false }); cloud.visible = !taxed && z - p.pos.z < 15; bills.visible = taxed && z - p.pos.z < 15; return; } // it stops at the edge of the quiet and lets you go
  if (!cloud.visible && !bills.visible) { cloud.visible = !taxed; bills.visible = taxed; }
  // speeds up the further you get; catches up quickly if you sprint far ahead
  const speed = took ? 7 * Math.max(0, 1 - p.deathT) : (1.25 + d * 2.5) * pace; // when it has you, it closes over you
  z -= speed * dt * (G.worldScale > 0 ? 1 : 0);
  z = Math.min(z, p.pos.z + 16);
  eyeX += (p.pos.x - eyeX) * (1 - Math.exp(-2.2 * dt));
  const hill = Math.max(groundAt(p.pos.x, z), groundAt(p.pos.x, z + 1.5)); U.c.value.y += (hill - U.c.value.y) * (1 - Math.exp(-4 * dt)); cloud.position.y = bills.position.y = U.c.value.y; // it comes up over the ramps after you
  const gap = z - p.pos.z;
  U.t.value = G.time; U.c.value.z = z; U.wake.value += ((gap < 8 ? 1 : 0) - U.wake.value) * Math.min(1, dt * 4);
  lead(dt, { x: eyeX, z, near: 1 - Math.min(1, Math.max(0, gap - 2) / 9), strike: took });
  // tatters curling off the front
  if (!taxed && Math.random() < dt * 14) smoke(new THREE.Vector3(p.pos.x + rand(-16, 16), 0.4, z - 0.4), 1, 0x140a1c, 0.8);
  // traffic in its way is snatched up into the dark
  for (const l of G.world.lanes.values()) {
    if (!l.lethal || l.z < z - 1 || l.z > z + 3) continue;
    for (const m of [...l.movers]) if (m.kind !== 'train' && Math.abs(m.x - p.pos.x) < 30) launch(m, l, { vel: new THREE.Vector3(rand(-3, 3), 11, rand(7, 12)), credit: false });
  }
  if (p.dead || p.rewinding) return;
  if (gap < 1.7 && p.pos.y - groundAt(p.pos.x, p.pos.z) < 3.4) p.die('roller');
  else if (gap < 11) {
    const beat = 0.45 + gap * 0.07; // its heartbeat quickens as it gets closer
    if (G.time - warnedAt > beat) { warnedAt = G.time; (taxed ? sfx.stamp : sfx.heart)(Math.min(1, 1.25 - gap / 11) * (G.world.theme(Math.round(-p.pos.z / 2)).mood?.hush ?? 1)); if (gap < 7) G.camShake = Math.max(G.camShake, 0.3); }
  }
}
