import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { G, clamp, laneOf, groundAt, toast } from './game.js';
import { sfx } from './fx.js';
import { setFaded } from './bake.js';
import { bodies } from './physics.js';
import * as Roller from './roller.js';
import { chaser, chaserInfo } from './chaser.js';

// Every view looks up the lanes (never turned more than about 20 degrees), so the arrow keys always
// mean what they look like. Each frame a view says where it wants to be; switching blends between them.
const VIEWS = ['classic', 'chase', "frog's eye", "bird's eye", 'dollhouse', "death's eye", 'security cam', 'fisheye', 'one too many'];
const $ = id => document.getElementById(id), V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rad = THREE.MathUtils.degToRad, deg = THREE.MathUtils.radToDeg, ease = t => t * t * (3 - 2 * t), decay = (k, dt) => 1 - Math.exp(-k * dt);
const mix = THREE.MathUtils.lerp;

G.nextCamera = () => { G.camMode = (G.camMode + 1) % VIEWS.length; toast(VIEWS[G.camMode] === "death's eye" ? chaserInfo().eye : VIEWS[G.camMode].toUpperCase(), 1.1); };

// ---------------- lens: fisheye bend and seeing double ----------------
export const lensPass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, bend: { value: 0 }, ghost: { value: new THREE.Vector2() }, aspect: { value: 1.78 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float bend, aspect; uniform vec2 ghost; varying vec2 vUv;
    void main(){
      vec2 c = (vUv - .5) * vec2(aspect, 1.); float R = length(vec2(aspect, 1.)) * .5, r = length(c) / R;
      float k = bend > .001 ? tan(r * bend) / (tan(bend) * max(r, .0001)) : 1.;
      vec2 uv = c * k / vec2(aspect, 1.) + .5;
      vec4 col = texture2D(tDiffuse, uv);
      if (dot(ghost, ghost) > 1e-8) col = mix(col, texture2D(tDiffuse, uv + ghost), .36);
      col.rgb *= 1. - smoothstep(.72, 1.02, r) * min(1., bend * 1.1);
      gl_FragColor = col;
    }`,
});
lensPass.enabled = false;

// ---------------- overlays ----------------
const overlay = css => { const d = document.createElement('div'); d.style.cssText = `position:absolute;inset:0;pointer-events:none;opacity:0;${css}`; $('game').append(d); return d; };
// the dollhouse is a tiny model, so only the middle of it is in focus
const blurry = overlay('backdrop-filter:blur(3px);-webkit-mask:linear-gradient(#000,#0000 20%,#0000 86%,#000);mask:linear-gradient(#000,#0000 20%,#0000 86%,#000)');
const eyelids = overlay('background:radial-gradient(ellipse 74% 78% at 50% 48%,#0000 60%,#4a0512b0 82%,#0a020c 104%)');
const show = (el, v) => { const s = v.toFixed(2); if (el.style.opacity !== s) { el.style.opacity = s; el.style.display = v < 0.01 ? 'none' : 'block'; } };
// the stylesheet's CCTV look is too harsh to spot a log in, so soften it, and keep the captions off the map
Object.assign($('cctv').style, { alignItems: 'flex-start', justifyContent: 'center', gap: '26px', paddingTop: '14px', fontSize: '17px', textShadow: '0 1px 3px #000' });
let clockT = 0;

// ---------------- state ----------------
let camera;
const pose = (pos = V3(), look = V3(), fov = 50) => ({ pos, look, fov, roll: 0, bend: 0, ghost: 0 });
const cur = pose(V3(0, 10, 8));                  // where the camera is
const at = V3(), vel = V3(), prevP = V3();       // the player's position, smoothed
let size = 1, key = '', from = null, blendT = 1, blendDur = 0.55, flip = 0, cineA = 0, zoom = 0, intro = null, deadAt = null, gy = 0; // gy: height of the ground you are on, smoothed
const cPos = V3(), cLook = V3(), ahead = V3(); let cFov = 50;
const mount = V3(), aim = V3();

export function initCamera(cam) { camera = cam; }

// Put the camera somewhere (after the mission); it eases into the current view from there.
export function placeCamera(pos, look, fov = 60) {
  const p = G.player;
  at.copy(p.pos); prevP.copy(p.pos); vel.set(0, 0, 0); mount.copy(p.pos); aim.copy(p.pos); ahead.set(0, 0, 0);
  gy = groundAt(p.pos.x, p.pos.z); size = 1; flip = zoom = 0; intro = null; deadAt = null;
  Object.assign(cur, { fov, roll: 0, bend: 0, ghost: 0 }); cur.pos.copy(pos); cur.look.copy(look);
  key = '';
}

// The mission flies its own camera: take every filter off.
export function parkCamera() {
  lensPass.enabled = false; show(blurry, 0); show(eyelids, 0); $('cctv').hidden = true;
  G.renderer.domElement.style.filter = '';
  clearFades();
}

// ---------------- the views ----------------
// The smoothed player position lags by a fixed distance at a fixed speed, whatever the frame rate.
function follow(dt) {
  const p = G.player, moved = V3().subVectors(p.pos, prevP);
  if (moved.lengthSq() > 100) { at.add(moved); moved.set(0, 0, 0); mount.copy(at); aim.copy(at); } // teleported
  prevP.copy(p.pos);
  if (dt <= 0) return;
  gy += (groundAt(p.pos.x, p.pos.z) - gy) * decay(3.5, dt); if (Math.abs(gy) < 1e-3) gy = 0;
  for (const [a, k] of [['x', 9], ['y', 12], ['z', 9]]) {
    const lag = moved[a] / dt / k, was = p.pos[a] - moved[a];
    at[a] = p.pos[a] - lag + (at[a] - was + lag) * Math.exp(-k * dt);
  }
  at.y = Math.min(at.y, p.pos.y + 1); // keep up with long drops
  vel.x += (clamp(p.vel.x, -14, 14) - vel.x) * decay(3, dt); vel.z += (clamp(p.vel.z, -14, 14) - vel.z) * decay(3, dt);
  if (!p.dead) size += (p.rig.root.scale.y - size) * decay(5, dt);
}

// Death's mist slopes up behind its front edge: stay above it, so it never comes between you and the camera.
function aboveMist(o) {
  const deep = o.z - Roller.rollerGap() + 1.5;
  if (deep > 0) o.y = Math.max(o.y, 1.8 + deep * 0.85);
  return o;
}

function view(mode, dt) {
  const p = G.player, big = 1 + (size - 1) * 0.55, t = G.time;
  const v = pose(), rel = (x, y, z, lx, ly, lz, fov, lift = 0.5) => {
    aboveMist(v.pos.set(x, y, z)); v.look.set(lx, ly, lz); v.fov = fov;
    for (const o of [v.pos, v.look]) { o.x += at.x; o.z += at.z; o.y += gy + (at.y - gy) * lift; }
  };
  switch (mode) {
    case 'chase': // low and close behind
      rel(-vel.x * 0.05, 4.2 * big, 5.7 * big, vel.x * 0.16, 0.2 * big, -5, 58 + Math.min(7, Math.hypot(vel.x, vel.z) * 0.5), 0.7);
      v.roll = -vel.x * 0.003; break;
    case "frog's eye": { // right behind its head
      const s = size * (1 + Math.max(0, p.rig.head.scale.x - 1.5) * 0.7); // a balloon needs more room
      rel(0, 2.75 * s, 2 * s, vel.x * 0.12, 0.6 * size, -4.6 * Math.max(0.6, size), 80, 1);
      v.roll = -vel.x * 0.005; break;
    }
    case "bird's eye": rel(0, 21 * big, 8 * big, 0, 0, -2.8 * big, 38, 0.3); break;
    case 'dollhouse': { // tips further over as Death closes in, to see past the mist
      const tip = ease(clamp((8 - Roller.rollerGap()) / 6, 0, 1));
      rel(14 - tip * 5, 40 + tip * 15, 43 - tip * 20, 0, 0, -3.2, 13 * big, 0.3); break;
    }
    case "death's eye": { // what it sees: you, running away. The lens tightens as you get ahead.
      const gap = Math.max(1.5, Roller.rollerGap());
      v.pos.set(at.x + Math.sin(t * 0.7) * 0.35, 5.8 + gap * 0.22 + Math.sin(t * 1.1) * 0.18 + at.y * 0.3 + gy * 0.7, at.z + gap + 1.2);
      const d = Math.hypot(v.pos.y - 1, gap + 1.2);
      v.look.set(at.x, 2.5 * big + at.y * 0.6 + gy * 0.4, at.z); v.fov = clamp(2 * deg(Math.atan(4.6 * big / d)), 26, 64);
      break;
    }
    case 'security cam': { // bolted to a pole up on the right; it slides along when you leave its patch
      for (const [a, r] of [['x', 2.2], ['z', 2]]) mount[a] = clamp(mount[a], at[a] - r, at[a] + r);
      aim.x += (at.x - aim.x) * decay(4, dt); aim.z += (at.z - aim.z) * decay(6, dt);
      rel(0, 0, 0, 0, 0, 0, 46, 0.3);
      const o = aboveMist(V3(3.4 * big, 9.5 * big, 11 * big));
      v.pos.set(mount.x + o.x, o.y + at.y * 0.3 + gy * 0.7, mount.z + o.z); v.look.set(aim.x, at.y * 0.4 + gy * 0.6, aim.z - 2.6);
      break;
    }
    case 'fisheye':
      rel(vel.x * 0.04, 2.5 * big, 3.3 * big, vel.x * 0.1, 1.1 * big, -3.2, 98, 0.8);
      v.bend = 1; v.roll = -vel.x * 0.006; break;
    case 'one too many': // swaying, but the road stays the right way up
      rel(Math.sin(t * 0.8) * 1.5, 6.6 * big + Math.sin(t * 1.15) * 0.6, 7.4 * big + Math.cos(t * 0.65) * 0.9, Math.sin(t * 0.8 + 0.7) * 0.9, 0.4, -3.4 + Math.sin(t * 0.5) * 0.4, 52 + Math.sin(t * 0.7) * 5);
      v.roll = Math.sin(t * 0.95) * 0.1; v.ghost = 1; break;
    case 'death': { // somewhere sensible to be splatted onto
      const taken = p.deathCause === 'roller'; // pulled backwards into the mist, so watch from above it
      v.pos.copy(deadAt).add(taken ? V3(1.4, 9, 7.5) : V3(1.2, 5.6, 7)); v.look.copy(deadAt).add(V3(0, 0.6, taken ? 0.4 : -2)); break;
    }
  }
  return v;
}

// The classic view, and the subway (played from behind).
function classic(dt, behind, fresh) {
  const p = G.player, s = p.scale, pos = p.pos, v = pose();
  if (behind) { v.pos.copy(pos).add(V3(0, 3 * s, 6 * s)); v.look.copy(pos).add(V3(0, s, -6)); v.fov = 65; }
  else {
    ahead.lerp(V3(p.vel.x * 0.16, 0, Math.min(0, p.vel.z) * 0.14), decay(2.5, dt));
    v.pos.copy(pos).add(V3(1.4, 5.8 + s * 2, 6.6 + s)).add(ahead); v.pos.y -= (pos.y - gy) * 0.45;
    v.look.copy(pos).add(V3(0, 0.2, -3.6)).add(ahead); v.look.y -= (pos.y - gy) * 0.45;
    v.fov = 50 + Math.min(8, Math.hypot(p.vel.x, p.vel.z) * 0.45);
  }
  if (G.cine > 0) { // a close-up orbit during big hits
    cineA += dt * 1.2;
    v.pos.copy(pos).add(V3(Math.cos(cineA) * 5.5, 2.4, Math.sin(cineA) * 3 + 4)); v.look.copy(pos).add(V3(0, 1, -1.5)); v.fov = 38;
  }
  const k = fresh ? 1 : decay(G.cine > 0 ? 4 : 7, dt);
  cPos.lerp(v.pos, k); cLook.lerp(v.look, k); cFov += (v.fov - cFov) * (fresh ? 1 : decay(5, dt));
  v.pos.copy(cPos); v.look.copy(cLook); v.fov = cFov;
  return v;
}

// ---------------- opening shot ----------------
// Look back past the frog at what is coming, then swing round behind it. Shorter after the first time.
export function startIntro(first) {
  const p = G.player;
  placeCamera(p.pos, p.pos);
  intro = { t: 0, first, hold: first ? 1.3 : 0.18, swing: first ? 0.8 : 0.5 };
  G.intro = intro.hold + intro.swing;
  if (first) { toast(chaserInfo().out, 1.35); (chaser() === 'taxes' ? sfx.audit : sfx.death)(); sfx.rumble(); }
  else toast('GO', 0.8);
  Roller.stageRoller?.(first ? 7 : 4);
}
export function skipIntro() {
  if (!intro || intro.skipped) return;
  if (intro.t < intro.hold) { intro.hold = intro.t; intro.swing = 0.3; }
  else { const e = (intro.t - intro.hold) / intro.swing; intro.swing = Math.min(intro.swing, 0.35); intro.t = intro.hold + e * intro.swing; }
  intro.skipped = true;
  go();
}
function go() {
  if (!intro.first || intro.gone) return;
  intro.gone = true; toast('GO', 0.9); sfx.whoosh(); G.speedlines = 0.25;
}
function introPose(v, dt) {
  const i = intro, p = G.player;
  i.t += dt; p.grace = Math.max(p.grace, 0.2);
  const h = Math.min(1, i.t / i.hold || 1), e = i.t <= i.hold ? 0 : ease(Math.min(1, (i.t - i.hold) / i.swing));
  if (!e || !i.from) i.from = { /* a key held at the start can skip the first frame */ a: -2.72 + h * 0.06, r: 4 - h * 0.45, y: 0.95 - h * 0.1, look: V3(-0.75 + h * 0.4, 2.5 + h * 0.4, 5), fov: 54 - h * 4 };
  if (i.first && !i.startled && h > 0.86) { i.startled = true; p.squashV = 5; G.camShake = Math.max(G.camShake, 0.5); sfx.rumble(); }
  const off = V3().subVectors(v.pos, at), f = i.from, a = mix(f.a, Math.atan2(off.x, off.z), e), r = mix(f.r, Math.hypot(off.x, off.z), e ** 4);
  // it comes much closer than it really is, then goes back to its real place once it is out of shot
  Roller.stageRoller?.(Math.abs(a) > 0.75 && e < 1 ? (i.first ? mix(7, 1.2, h * h) : 4) : null);
  v.pos.set(at.x + Math.sin(a) * r, mix(f.y, v.pos.y, e * e), at.z + Math.cos(a) * r);
  // the aim bends through the frog on its way round, so it stays in shot
  const start = f.look.clone().add(at), mid = V3(0.8, 1.1, -1.2).add(at);
  v.look.lerpVectors(start.lerp(mid, e), mid.lerp(v.look, e), e); v.fov = mix(f.fov, v.fov, e);
  for (const k of ['roll', 'bend', 'ghost']) v[k] *= e;
  if (e > 0.75) go();
  G.intro = Math.max(0, i.hold + i.swing - i.t);
  if (e >= 1) { intro = null; Roller.stageRoller?.(null); }
}

// ---------------- see-through ----------------
// world.js fades trees just behind you. This does the same for traffic, wrecks and anything further back.
const mine = new Set(), box = new THREE.Box3(), ext = V3();
function clearFades() { for (const o of mine) setFaded(o, false); mine.clear(); }
function clearView(cam) {
  const p = G.player.pos, chest = p.y + 0.9 * size, dz = cam.z - p.z, now = new Set();
  const zA = Math.min(cam.z, p.z), zB = Math.max(cam.z, p.z);
  const check = (o, x, z, hw, hd, top) => {
    if (z + hd < zA + 0.5 || z - hd > zB + 0.4) return;
    const near = Math.abs(z - cam.z) < hd + 1.6 && Math.abs(x - cam.x) < hw + 1.5 && top > cam.y - 1.2;
    const k1 = clamp((z - hd - p.z) / dz, 0, 1), k2 = clamp((z + hd - p.z) / dz, 0, 1), xs = [mix(p.x, cam.x, k1), mix(p.x, cam.x, k2)];
    const low = Math.min(mix(chest, cam.y, k1), mix(chest, cam.y, k2));
    if (near || (Math.min(...xs) < x + hw + 0.4 && Math.max(...xs) > x - hw - 0.4 && low < top + 0.15 && Math.max(k1, k2) > 0.02)) now.add(o);
  };
  if (Math.abs(dz) > 0.5) {
    for (const l of G.world.lanes.values()) {
      if (l.z < zA - 2 || l.z > zB + 2 || Math.abs(l.z - p.z) < 0.9) continue;
      if (l.lethal) for (const m of l.movers) check(m.mesh, m.x, l.z, m.w / 2, (m.d ?? 1.6) / 2, (m.h ?? 1.4) + 0.2 + (m.y ?? 0));
      for (const o of l.tall) { const h = o.top ??= box.setFromObject(o.obj).max.y; check(o.obj, o.x, l.z, o.hw, 0.8, h); }
    }
    for (const b of bodies) { const q = b.obj.position, r = Math.max(b.hx, b.hy, b.hz); if (q.distanceTo(p) > 1.5) check(b.obj, q.x, q.z, r, r, q.y + r); }
  }
  for (const o of mine) if (!now.has(o)) { setFaded(o, false); mine.delete(o); }
  for (const o of now) { setFaded(o, true); mine.add(o); }
}

// ---------------- per frame ----------------
export function updateCamera(dt) {
  if (G.mission) return; // took off this very frame
  const p = G.player, sinks = ['water', 'lava', 'sauce', 'drain', 'dark', 'roller'].includes(p.deathCause);
  let mode = VIEWS[G.camMode] ?? 'classic';
  const plain = mode === 'classic';
  if (plain && p.dead && !sinks && !intro) return; // freeze the camera so you can splat on it
  if (plain) { if (G.world.theme(laneOf(p.pos.z)).autoRun) mode = 'subway'; }
  else if (p.dead) { if (mode !== "death's eye" || !sinks) mode = 'death'; }
  if (!p.dead) deadAt = null; else deadAt ??= p.pos.clone().setY(Math.max(0, p.pos.y));
  follow(dt);

  // classic and subway share one running camera, so going between them needs no blend
  const next = plain ? 'classic' : mode, changed = next !== key;
  const v = plain ? classic(dt, mode === 'subway', changed) : view(mode, dt);
  if (changed) {
    from = { ...cur, pos: V3().subVectors(cur.pos, at), look: V3().subVectors(cur.look, at) };
    blendT = 0; blendDur = mode === 'death' ? 0.3 : 0.55; key = next;
  }
  if (intro) { introPose(v, dt); blendT = blendDur; }
  if (blendT < blendDur) {
    blendT += dt;
    const e = ease(Math.min(1, blendT / blendDur)), off = V3().subVectors(v.pos, at), lk = V3().subVectors(v.look, at);
    // blend the size things appear, not the lens angle, or long lenses swoop
    const half = mix(from.pos.length() * Math.tan(rad(from.fov / 2)), off.length() * Math.tan(rad(v.fov / 2)), e);
    v.pos.lerpVectors(from.pos, off, e).add(at); v.look.lerpVectors(from.look, lk, e).add(at);
    v.fov = clamp(2 * deg(Math.atan(half / V3().subVectors(v.pos, at).length())), 10, 95);
    for (const k of ['roll', 'bend', 'ghost']) v[k] = mix(from[k], v[k], e);
  }
  Object.assign(cur, v);

  // big hits: the other views punch in instead of circling, so your keys stay true
  zoom += ((!plain && G.cine > 0 ? 1 : 0) - zoom) * decay(7, dt);
  const fov = v.fov * (1 - zoom * 0.2);
  camera.position.copy(v.pos); const under = groundAt(v.pos.x, v.pos.z); if (under) camera.position.y = Math.max(camera.position.y, under + 0.9); // never inside a ramp
  // shake: smooth and quadratic, so small knocks stay small and big ones really kick
  const sh = Math.min(1.2, G.camShake) ** 2, st = performance.now() * 0.001, look = v.look.clone();
  // it should look about as strong through every lens
  const amp = plain ? 1 : clamp(v.pos.distanceTo(p.pos) * Math.tan(rad(fov / 2)) / 4.6, 0.3, 1.6);
  if (sh > 0) {
    const s = V3(Math.sin(st * 71) + Math.sin(st * 113), Math.sin(st * 83 + 2) + Math.sin(st * 127), Math.sin(st * 97 + 4)).multiplyScalar(sh * 0.22 * amp);
    camera.position.add(s); if (!plain) look.add(s);
  }
  camera.up.set(0, 1, 0); camera.lookAt(look);
  if (sh > 0) camera.rotateZ(Math.sin(st * 61) * sh * (plain ? 0.035 : 0.022));
  camera.rotateZ(v.roll);
  flip += ((G.upsideDown > 0 ? 1 : 0) - flip) * decay(4, dt);
  if (flip > 0.001) camera.rotateZ(Math.PI * flip);
  camera.fov = fov; camera.updateProjectionMatrix();

  if (plain && !intro && blendT >= blendDur) { if (mine.size) clearFades(); } else clearView(camera.position);

  // lens and overlays fade in with the view
  const u = lensPass.uniforms, on = m => (key === m ? (intro ? 0 : Math.min(1, blendT / blendDur)) : 0);
  u.bend.value = v.bend; u.aspect.value = camera.aspect;
  u.ghost.value.set(Math.sin(G.time * 0.9) * 0.009, Math.cos(G.time * 0.7) * 0.004).multiplyScalar(v.ghost);
  lensPass.enabled = v.bend > 0.005 || v.ghost > 0.02;
  show(blurry, on('dollhouse')); show(eyelids, on("death's eye"));
  const cctv = key === 'security cam' && !intro;
  if ($('cctv').hidden === cctv) { $('cctv').hidden = !cctv; G.renderer.domElement.style.filter = cctv ? 'grayscale(.82) contrast(1.18) brightness(1.04)' : ''; }
  if (cctv && (clockT -= dt) <= 0) { clockT = 0.5; $('cctvTime').textContent = new Date().toLocaleString(); }
}
