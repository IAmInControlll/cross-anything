import * as THREE from 'three';
import { G, rand, pick, laneOf, groundAt, toast } from './game.js';
import { plastic, burst, dust, sfx, sfxAt, popup, shockwave } from './fx.js';
import { at, size, group, ball, tube, cone, block, rod, weld, MATTE, GLOSS, PAINT } from './kit.js';
import { cloneVariant } from './bake.js';
import { launch, throwMesh } from './physics.js';
import { C, addHit, hitVehicle } from './combat.js';
import { list } from './record.js';
import { mourning, takeMourners } from './funeral.js';
import { addEnt, livingClones, operaPlaying } from './actions.js';

// Two keys that do something together. Once found, a combo stays in the key list.
export const COMBOS = [
  { id: 'moon', keys: ['G', 'K'], name: 'NEW MOON', desc: 'a car kicked by a giant stays up there.' },
  { id: 'cowduck', keys: ['Q', 'M'], name: 'COW-DUCKS', desc: 'the falling cows are part duck, and they quack.' },
  { id: 'fireworks', keys: ['C', 'X'], name: 'WENT WITH A BANG', desc: 'the clones go up and spell your score.' },
  { id: 'statues', keys: ['D', 'Z'], name: 'STATUE GARDEN', desc: 'the traffic turns to stone, and you can push it about.' },
  { id: 'anvils', keys: ['K', 'A'], hold: true, name: 'ANVIL TORNADO', desc: 'the anvils come round with you.' },
  { id: 'voice', keys: ['O', 'I'], name: 'VOICE FROM NOWHERE', desc: 'the traffic can hear you but not see you, so it drives off.' },
  { id: 'fuel', keys: ['J', 'P'], name: 'DOUBLE FUEL', desc: 'soda and gas together send you a lot higher.' },
];
const KEY = 'crossanything.combos'; let found = new Set();
try { found = new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]')); } catch {}
const $ = id => document.getElementById(id);
const caps = c => c.keys.map(k => `<b>${k}</b>`).join(c.hold ? ' held, then ' : ' then ');

let tipT = 0;
export function combo(id) {
  const c = COMBOS.find(c => c.id === id); list('combos', id);
  toast(c.name, 1.8);
  if (found.has(id)) return;
  setTimeout(() => { if (!G.player.dead) toast(c.name, 1.8); }, 400); // the hit itself may have shouted something over it
  found.add(id); try { localStorage.setItem(KEY, JSON.stringify([...found])); } catch {}
  $('comboTip').innerHTML = `<span>${caps(c)}</span><span>combo ${COMBOS.filter(c => found.has(c.id)).length} of ${COMBOS.length}</span>`; $('comboTip').hidden = false;
  clearTimeout(tipT); tipT = setTimeout(() => { $('comboTip').hidden = true; }, 2600); showCombos();
}
export function showCombos() {
  $('comboList').innerHTML = COMBOS.map(c => found.has(c.id) ? `<li class="got"><span class="keyhint">${caps(c)}</span><span>${c.desc}</span></li>` : '<li><span class="keyhint">? ? ?</span></li>').join('');
  $('comboCount').textContent = `${COMBOS.filter(c => found.has(c.id)).length} of ${COMBOS.length} found`;
}

// after any key has done its own thing
export function comboKey(key, on) {
  if (key === 'x' && (livingClones().length || mourning())) fireworks();
  if ((key === 'i' && on && operaPlaying()) || (key === 'o' && on && G.player.has('invisible'))) voice();
}

// ---------- Q then M: half cow, half duck ----------
function cowDuckModel(k) {
  const g = group(), hide = [0xf0ece2, 0xb06a34, 0xf0ece2][k % 3], patch = [0x26262a, 0xf0e6d4, 0x8a4a2e][k % 3], bill = 0xe2892c, seed = k * 1.9;
  const body = ball(0.62, hide, MATTE, 28, 20), p = body.geometry.attributes.position, q = body.geometry.attributes.color, c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) * 1.6, y = p.getY(i) * 1.6, z = p.getZ(i) * 1.6; if (Math.sin(x * 4.2 + seed) + Math.sin(y * 3.4 + z * 2.6 + seed * 2) + Math.sin(z * 4 - x * 2 + seed) > 0.7) c.set(patch).toArray(q.array, i * 3); }
  g.add(at(size(body, 1.5, 0.98, 1), 0, 1.02, 0), at(size(ball(0.15, 0xe09a98), 1.1, 0.8, 1), -0.25, 0.46, 0));
  for (const [x, z] of [[-0.45, 0.26], [-0.45, -0.26], [0.42, 0.26], [0.42, -0.26]]) g.add(at(tube(0.06, 0.05, 0.5, bill, MATTE, 8), x, 0.3, z), at(size(ball(0.17, bill, MATTE, 12, 8), 1.35, 0.28, 1.1), x + 0.09, 0.05, z)); // webbed feet, four of them
  for (const z of [-1, 1]) g.add(at(size(ball(0.36, patch, MATTE, 14, 10), 1.35, 0.72, 0.36), -0.1, 1.14, z * 0.57, 0, 0, 0.22)); // wings
  g.add(at(size(ball(0.26, hide), 1.2, 0.6, 0.75), -0.95, 1.32, 0, 0, 0, -0.65), rod([0.62, 1.2, 0], [0.86, 1.72, 0], 0.22, hide, MATTE, 12));
  const head = group(size(ball(0.36, hide, MATTE, 20, 14), 1.06, 1, 0.95), at(size(ball(0.23, bill, GLOSS, 14, 10), 1.45, 0.34, 1.05), 0.43, -0.03, 0), at(size(ball(0.2, 0xc8701e, GLOSS, 14, 8), 1.3, 0.26, 1), 0.38, -0.12, 0), at(size(ball(0.2, patch), 0.8, 0.5, 1.1), -0.05, 0.24, 0));
  for (const z of [-1, 1]) head.add(at(ball(0.075, 0xf6f3ea, GLOSS, 12, 9), 0.25, 0.14, z * 0.19), at(ball(0.04, 0x151517, GLOSS, 8, 6), 0.31, 0.15, z * 0.21), at(size(ball(0.13, hide, MATTE, 10, 7), 0.5, 0.5, 1.5), -0.08, 0.1, z * 0.42, z * 0.35), rod([-0.02, 0.28, z * 0.15], [0.02, 0.5, z * 0.27], 0.045, 0xe0d4b8, MATTE, 8));
  g.add(at(head, 0.98, 1.95, 0), at(tube(0.06, 0.1, 0.15, 0xc8a040, PAINT, 10), 0.92, 1.36, 0));
  return weld(g);
}
let herd = 0;
export const cowDuck = () => cloneVariant('cow-duck', 3, () => cowDuckModel(herd++));

// ---------- hold K, then A: anvils come round with you ----------
const anvilModel = () => cloneVariant('anvil', 1, () => { const c = 0x3a3f48; return weld(group(at(block(1.4, 0.36, 0.62, c, PAINT), 0, 0.72, 0), at(block(0.55, 0.4, 0.42, c, PAINT), 0, 0.4, 0), at(block(0.95, 0.22, 0.6, c, PAINT), 0, 0.11, 0), at(cone(0.27, 0.62, c, PAINT, 10), 0.98, 0.74, 0, 0, 0, -Math.PI / 2))); });
let whirl = null;
export function anvilTornado() {
  if (whirl) return false;
  const p = G.player, set = [0, 1, 2, 3, 4, 5].map(i => { const g = new THREE.Group(); g.add(anvilModel()); g.scale.setScalar(0.85); G.scene.add(g); return { g, a: i / 6 * Math.PI * 2, y: 0.5 + (i % 3) * 0.75, hit: new Map() }; });
  whirl = { set, t: 0 }; sfx.whoosh(); combo('anvils');
  const flat = new THREE.Vector3();
  addEnt({ update(dt) {
    const w = whirl; if (!w) return false; w.t += dt; const r = 3.3 * Math.sqrt(p.scale) * Math.min(1, 0.25 + w.t * 1.6);
    for (const s of set) {
      s.a += dt * 6.5; s.g.position.set(p.pos.x + Math.cos(s.a) * r, p.pos.y + s.y * Math.sqrt(p.scale) + Math.sin(w.t * 5 + s.a) * 0.15, p.pos.z + Math.sin(s.a) * r); s.g.rotation.set(0.35, -s.a + w.t * 3, 0.25);
      for (const l of G.world.lanes.values()) if (l.lethal && Math.abs(l.z - s.g.position.z) < 1.4) for (const m of [...l.movers]) {
        if (Math.abs(m.x - s.g.position.x) > m.w / 2 + 0.6 || (s.hit.get(m) ?? -1) > w.t) continue;
        s.hit.set(m, w.t + 0.5); if (hitVehicle(m, l, 'tornado', 'anvil') === 'train') sfx.bigKick(); else sfxAt(flat.copy(s.g.position)).thud();
      }
    }
    if (w.t < 5.2 && !p.dead) return true;
    for (const s of set) { const b = throwMesh(s.g, s.g.position.clone(), { hx: 0.6, hy: 0.42, hz: 0.4, vel: new THREE.Vector3(-Math.sin(s.a) * 16, 6, Math.cos(s.a) * 16), kind: 'prop', mass: 4, credit: !p.dead, life: 5 }); b.grace = 0; }
    whirl = null; return false;
  } });
}

// ---------- O then I: nobody is there, and they are singing ----------
function voice() {
  const p = G.player, n = { all: 0 }; combo('voice'); sfx.opera(); sfx.wooo(); shockwave(p.pos, 26, 0xe8f2ff);
  for (const { m, l } of G.world.allMovers()) {
    if (!l.lethal || m.kind === 'train' || m.statue || Math.abs(m.x - p.pos.x) > 34 || l.z > p.pos.z + 6 || l.z < p.pos.z - 30) continue;
    const out = Math.sign(m.x - p.pos.x) || 1, turn = out !== l.dir ? Math.PI : 0, from = m.mesh.rotation.y, wait = Math.abs(m.x - p.pos.x) * 0.018 + rand(0, 0.12), home = m.mesh.position.y; let t = -wait, v = 0;
    n.all++; if (n.all < 4) setTimeout(() => popup(new THREE.Vector3(m.x, 2.2, l.z), pick(['NOPE', 'EEK', 'NO THANK YOU', 'WHO SAID THAT'])), 250 + n.all * 170);
    addEnt({ update(dt) {
      if (!l.movers.includes(m)) return false; // kicked in the meantime
      t += dt; m.stopped = Infinity; if (t < 0) return true;
      const k = Math.min(1, t / 0.42); m.mesh.position.y = home + Math.sin(k * Math.PI) * 0.9; m.mesh.rotation.y = from + turn * k * k * (3 - 2 * k); // jumps out of its skin, and round
      if (k < 1) return true;
      if (!v) { v = 6; sfxAt({ x: m.x, z: l.z }).screech(); dust(new THREE.Vector3(m.x, 0.1, l.z), 5, 0xb8b8b8, 2, 0.35); }
      v = Math.min(34, v + dt * 38); m.x += out * v * dt; m.mesh.position.x = m.x;
      if (Math.abs(m.x - G.player.pos.x) < 45) return true;
      l.movers.splice(l.movers.indexOf(m), 1); l.group.remove(m.mesh); l.spawnT = Math.max(l.spawnT ?? 0, 3); return false;
    } });
  }
  if (n.all) addHit(40 * n.all, p.pos.clone(), `${n.all} SCARED OFF`, { big: true });
}

// ---------- C then X: the clones go up, and spell your score ----------
const DOTS = { 0: '01110100011001110101110011000101110', 1: '00100011000010000100001000010001110', 2: '01110100010000100010001000100011111', 3: '11111000100010000010000011000101110', 4: '00010001100101010010111110001000010', 5: '11111100001111000001000011000101110', 6: '00110010001000011110100011000101110', 7: '11111000010001000100010000100001000', 8: '01110100011000101110100011000101110', 9: '01110100011000101111000010001001100' };
const SPARKS = 420; let sky = null, show = null;
function sparkMesh() {
  if (sky) return sky;
  sky = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false, fog: false, depthTest: false, transparent: true }), SPARKS); sky.renderOrder = 5; sky.frustumCulled = false; sky.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < SPARKS; i++) { sky.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); sky.setColorAt(i, new THREE.Color(1, 1, 1)); }
  return sky;
}
function fireworks() {
  const gone = [...livingClones().splice(0), ...takeMourners()], text = String(C.points).slice(0, 9); combo('fireworks'); sfx.whoosh();
  gone.forEach((rig, i) => { // each one takes off
    rig.gone = false; rig.mourning = true; const o = rig.root; let t = -i * 0.12;
    rig.armL.rotation.set(0, 0, -2.8); rig.armR.rotation.set(0, 0, 2.8); rig.legL.rotation.set(0, 0, 0); rig.legR.rotation.set(0, 0, 0);
    addEnt({ obj: o, update(dt) {
      t += dt; if (t < 0) return true;
      o.position.y += (8 + t * 40) * dt; o.rotation.y += dt * 14;
      burst(o.position, { count: 2, color: [0xffd27a, 0xff8a3a], glowy: true, speed: 0.8, up: -5, gravity: -4, size: 0.11, life: 0.45 });
      if (t < 0.55) return true;
      G.scene.remove(o); sfxAt(o.position).boom(); burst(o.position, { count: 34, color: [[0xffc62e, 0xfff2c0], [0xff6a5a, 0xffd0a0], [0x7fd0ff, 0xffffff], [0x9fe07a, 0xf4ffd0], [0xff9ad0, 0xffffff]][i % 5], glowy: true, speed: 9, up: 1, gravity: -7, size: 0.14, life: 1.1 }); return false;
    } });
  });
  const wide = text.length * 6 - 1, dots = [], tints = [0xffc62e, 0xff7a5a, 0x7fd0ff, 0x9fe07a, 0xff9ad0].map(c => new THREE.Color(c));
  [...text].forEach((ch, n) => { [...(DOTS[ch] ?? '')].forEach((on, i) => { if (on === '1' && dots.length < SPARKS) dots.push({ x: n * 6 + i % 5 - (wide - 1) / 2, y: 3 - Math.floor(i / 5), cx: n * 6 + 2 - (wide - 1) / 2, n, seed: Math.random() }); }); });
  const mesh = sparkMesh(); dots.forEach((d, i) => mesh.setColorAt(i, tints[d.n % 5])); mesh.instanceColor.needsUpdate = true; mesh.count = dots.length;
  show = { mesh, dots, t: -0.75, bang: -1, step: Math.min(0.5, 12 / wide) }; G.scene.add(mesh);
}
const _m = new THREE.Matrix4(), _v = new THREE.Vector3(), out = new THREE.Vector3();
function updateShow(dt) { // hangs in front of the camera, wherever you run
  const s = show; s.t += dt; const { mesh, dots } = s, cam = G.camera, t = Math.max(0, s.t);
  out.set(0, 0.16, 0.5).unproject(cam).sub(cam.position).normalize(); mesh.position.copy(cam.position).addScaledVector(out, 15); mesh.quaternion.copy(cam.quaternion);
  const n = Math.floor(s.t / 0.13); if (s.t > 0 && n > s.bang && n <= dots.at(-1).n) { s.bang = n; sfx.pop(); }
  const k0 = Math.tan(cam.fov * Math.PI / 360) / 0.466 * s.step;
  dots.forEach((d, i) => {
    const a = t - d.n * 0.13, k = a <= 0 ? 0 : 1 - Math.exp(-a * 9), fall = Math.max(0, a - 2.1), r = a <= 0 ? 0 : 0.42 * (0.8 + 0.25 * Math.sin(a * 16 + d.seed * 40)) * Math.max(0, 1 - fall / (0.5 + d.seed * 0.5)) * k0;
    _m.makeScale(r, r, r).setPosition(_v.set((d.cx + (d.x - d.cx) * k + (d.seed - 0.5) * fall * 3) * k0, (d.y * k - fall * fall * 7) * k0, 0)); mesh.setMatrixAt(i, _m);
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (t > dots.at(-1).n * 0.13 + 3.2) { G.scene.remove(mesh); show = null; }
}

// ---------- D and Z together: stone traffic ----------
const MARBLE = new THREE.MeshStandardMaterial({ color: 0xdcd8cc, roughness: 0.72 });
let garden = null;
function carve() {
  garden = []; combo('statues'); sfx.clack();
  for (const { m, l } of G.world.allMovers()) {
    if (!l.lethal || m.kind === 'train' || Math.abs(m.x - G.player.pos.x) > 40 || Math.abs(l.z - G.player.pos.z) > 44) continue;
    const old = []; m.mesh.traverse(o => { if (o.isMesh) { old.push([o, o.material]); o.material = MARBLE; } });
    m.mesh.position.y = m.y ?? 0; m.statue = { push: 0, tip: 0, dir: 0 }; garden.push({ m, l, old });
  }
}
function thaw() {
  for (const { m, l, old } of garden) {
    const st = m.statue; m.statue = null; if (!l.movers.includes(m)) continue; // somebody kicked it: it stays stone
    for (const [o, mat] of old) if (o.material === MARBLE) o.material = mat;
    if (st?.dir) launch(m, l, { vel: new THREE.Vector3(rand(-3, 3), 8, st.dir * 4), credit: false });
  }
  garden = null;
}
// walking into one: from the side it slides, from the front it goes over
export function pushStatue(p, m, lane, dt) {
  const s = m.statue; if (s.dir) return;
  const ox = m.w / 2 + 0.31 - Math.abs(p.pos.x - m.x), oz = (m.d ?? 1.6) / 2 + 0.31 - Math.abs(p.pos.z - lane.z), side = Math.sign(p.pos.z - lane.z) || 1;
  if (oz >= ox) { m.x += (Math.sign(m.x - p.pos.x) || 1) * ox; m.mesh.position.x = m.x; if (Math.random() < 0.25) { sfx.grind(); dust(new THREE.Vector3(m.x, 0.1, lane.z), 1, 0xe0dcd0, 1, 0.25); } return; }
  p.pos.z += oz * side; if (p.vel.z * side > -0.5) return;
  s.push += dt; if (s.push < 0.22) return;
  s.dir = -side; sfx.crunch(); addHit(80, new THREE.Vector3(m.x, 1.5, lane.z), pick(['MIND THE ART', 'IT WAS A COPY', 'PLEASE DO NOT TOUCH', 'PRICELESS']));
}

// ---------- per frame ----------
export function updateCombos(dt) {
  if (show) updateShow(dt);
  const on = G.disco > 0 && G.freeze > 0;
  if (on && !garden) carve(); else if (!on && garden) thaw();
  if (garden) for (const { m, l } of garden) { // the ones that are going over
    const s = m.statue; if (!s?.dir || s.tip >= 1) continue;
    s.tip = Math.min(1, s.tip + dt * (0.6 + s.tip * 5)); const lean = s.dir * s.tip * 1.5; m.mesh.rotation.order = 'XYZ'; m.mesh.rotation.x = lean; m.mesh.position.y = (m.y ?? 0) + Math.sin(Math.abs(lean)) * (m.d ?? 1.6) * 0.45;
    if (s.tip >= 1) { sfxAt({ x: m.x, z: l.z }).thud(); dust(new THREE.Vector3(m.x, 0.1, l.z + s.dir), 8, 0xe0dcd0, 3, 0.4); G.camShake = Math.max(G.camShake, 0.3); }
  }
}
export function resetCombos() { show = null; garden = null; whirl = null; $('comboTip').hidden = true; }

export function warmCombos() {
  const g = new THREE.Group(), stone = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), MARBLE); stone.castShadow = stone.receiveShadow = true;
  g.add(stone, sparkMesh().clone(), anvilModel()); for (let k = 0; k < 9; k++) g.add(cowDuck()); return g;
}
