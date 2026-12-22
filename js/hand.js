import * as THREE from 'three';
import { G, rand, laneOf, groundAt, toast } from './game.js';
import { plastic, burst, dust, shockwave, sfx } from './fx.js';
import { carve, memo, rod, ball } from './characters.js';

// A hand reaches down out of the clouds, picks you up by the scruff, and puts you somewhere else.
const SKIN = plastic(0xffffff, { vertexColors: true, roughness: 0.72 });
const LINEN = plastic(0xf6f1e4, { roughness: 0.9, side: THREE.DoubleSide }), GOLD = plastic(0xe0a93a, { roughness: 0.45, metalness: 0.35 }), CLOUD = plastic(0xffffff, { roughness: 1, emissive: 0x8a8478 });
const RAY = new THREE.MeshBasicMaterial({ color: 0xffe9b0, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });

// Thumb and first finger pinch at the origin; the other three fan out behind.
const FINGERS = [
  [[0.2, 0.86, 0.02], [0.45, 0.5, -0.03], [0.32, 0.17, -0.03], [0.07, 0.02, 0], 0.105],
  [[0.24, 0.9, 0.19], [0.6, 0.62, 0.17], [0.66, 0.31, 0.15], [0.52, 0.08, 0.13], 0.108],
  [[0.2, 0.95, 0.35], [0.64, 0.8, 0.41], [0.82, 0.53, 0.42], [0.8, 0.27, 0.38], 0.1],
  [[0.12, 1.02, 0.48], [0.48, 1, 0.63], [0.73, 0.83, 0.69], [0.86, 0.62, 0.68], 0.084],
  [[-0.14, 1.02, 0.1], [-0.4, 0.74, 0.02], [-0.36, 0.36, 0], [-0.075, 0.02, 0.01], 0.118],
];
// can be put down half finished and picked up again, so it never holds up the menu
const slowly = (key, prims, opts) => memo(key, () => carve(key, () => prims, opts));
let model = null;
function build() {
  const prims = [rod(0, 1.32, 0.24, 0.17, 0, 2.3, 0.26, 0.2, { k: 0.12 }), ball(0.03, 1.08, 0.23, 0.23, 0.27, 0.27, { k: 0.1 }), ball(-0.13, 1, 0.13, 0.15, 0.2, 0.15, { k: 0.1 })];
  for (const [a, b, c, d, r] of FINGERS) {
    prims.push(rod(0.02, 1.2, 0.24, 0.12, ...a, r * 1.08, { k: 0.09 }), rod(...a, r * 1.05, ...b, r * 0.94, { k: 0.05 }), rod(...b, r * 0.94, ...c, r * 0.84, { k: 0.035 }), rod(...c, r * 0.84, ...d, r * 0.7, { k: 0.035 }));
    prims.push(ball(...b, r * 1.03, undefined, undefined, { k: 0.05 })); // knuckle
  }
  const tips = FINGERS.map(f => f[3]), joints = FINGERS.flatMap(f => [f[0], f[1], f[2]]), pink = new THREE.Color(0xd98a6c);
  const near = (list, x, y, z, s) => Math.max(...list.map(p => Math.exp(-((x - p[0]) ** 2 + (y - p[1]) ** 2 + (z - p[2]) ** 2) / s)));
  const g = new THREE.Group();
  g.add(new THREE.Mesh(slowly('hand of god', prims, { cell: 0.028, k: 0.06, color: 0xe9b48e, paint(c, x, y, z) { c.lerp(pink, near(tips, x, y, z, 0.012) * 0.55 + near(joints, x, y, z, 0.012) * 0.3); } }), SKIN));
  // the sleeve: folded linen that widens upwards, with a gold hem
  const ring = 48, rows = 14, pos = [], idx = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= ring; i++) {
    const v = j / rows, a = i / ring * Math.PI * 2, r = 0.36 + v * 0.42 + Math.sin(a * 7 + v * 2) * 0.035 * (1.2 - v * 0.4) + Math.sin(a * 3 + 1) * 0.04;
    pos.push(Math.cos(a) * r, 1.62 + v * 2.3 + Math.sin(a * 2 + 0.6) * 0.07 * (1 - v), 0.25 + Math.sin(a) * r);
    if (j < rows && i < ring) { const k = j * (ring + 1) + i; idx.push(k, k + ring + 1, k + 1, k + 1, k + ring + 1, k + ring + 2); }
  }
  const cloth = new THREE.BufferGeometry(); cloth.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cloth.setIndex(idx); cloth.computeVertexNormals();
  g.add(new THREE.Mesh(cloth, LINEN));
  const hem = new THREE.CatmullRomCurve3(Array.from({ length: ring }, (_, i) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])), true);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(hem, 96, 0.045, 8, true), GOLD));
  for (let k = 0; k < 15; k++) {
    const a = k * 2.4, r = 0.45 + (k % 4) * 0.24, puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42 + (k % 3) * 0.13, 3), CLOUD);
    puff.position.set(Math.cos(a) * r, 3.5 + (k % 5) * 0.17, 0.25 + Math.sin(a) * r); puff.scale.y = 0.72; g.add(puff);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = o.material !== CLOUD; });
  return g;
}
export const godHand = () => (model ??= build()).clone(true);

// An open palm, fingers forward, for slapping things flat.
let palm = null;
export function openHand() {
  if (!palm) {
    const prims = [ball(0, 0, 0.05, 0.42, 0.13, 0.44, { k: 0.1 }), ball(0.02, 0.02, 0.36, 0.3, 0.13, 0.25, { k: 0.12 }), rod(0, 0.05, 0.5, 0.2, 0, 0.75, 1.05, 0.2, { k: 0.12 }), rod(0, 0.75, 1.05, 0.2, 0, 3.4, 1.7, 0.27, { k: 0.15 })];
    for (const [x, len, r] of [[-0.3, 0.56, 0.095], [-0.1, 0.68, 0.102], [0.11, 0.63, 0.1], [0.31, 0.47, 0.086]]) prims.push(rod(x, 0, -0.28, r * 1.1, x * 1.25, 0.03, -0.3 - len * 0.5, r, { k: 0.05 }), rod(x * 1.25, 0.03, -0.3 - len * 0.5, r, x * 1.4, 0, -0.3 - len, r * 0.8, { k: 0.03 }));
    prims.push(rod(-0.28, 0, 0.18, 0.15, -0.62, 0.02, -0.1, 0.11, { k: 0.08 }), rod(-0.62, 0.02, -0.1, 0.11, -0.74, 0, -0.36, 0.085, { k: 0.03 }));
    palm = new THREE.Mesh(slowly('open hand', prims, { cell: 0.03, k: 0.06, color: 0xe9b48e }), SKIN); palm.castShadow = true;
  }
  const g = new THREE.Group(); g.add(palm.clone()); return g;
}

let rayGeo = null;
export function lightShaft() {
  if (!rayGeo) {
    rayGeo = new THREE.CylinderGeometry(1.1, 1.8, 16, 40, 32, true).translate(0, 8, 0);
    const p = rayGeo.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) c.fill(0.2 * Math.max(0, 1 - p.getY(i) / 16) ** 1.4 * Math.min(1, p.getY(i) / 2.5), i * 3, i * 3 + 3);
    rayGeo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  return new THREE.Mesh(rayGeo, RAY);
}

// Somewhere safe to be put down: solid ground a few lanes on, clear of trees, and never past the pizza portal.
function dropSpot(p) {
  const from = laneOf(p.pos.z); let best = null;
  for (let i = from + 1; i <= from + 10; i++) {
    const l = G.world.lane(i);
    if (!l || l.portal) break;
    if (l.lethal || l.water) continue;
    const clear = [0, 1.3, -1.3, 2.6, -2.6].map(d => p.pos.x + d).find(x => ![...l.obstacles, ...l.props].some(o => Math.abs(o.x - x) < (o.r ?? 0.6) + 0.55));
    if (clear !== undefined) { best = { x: clear, z: l.z }; if (i >= from + 5) break; }
  }
  return best;
}

const ease = k => k * k * (3 - 2 * k);
const SIZE = 1.9, DOWN = 0.55, LIFT = 0.95, CARRY = 2, AWAY = 2.7;
// Returns something to update every frame, or null when there is nowhere to go.
export function handOfGod() {
  const p = G.player, to = dropSpot(p);
  if (!to) return null;
  const hand = godHand(), ray = lightShaft(), obj = new THREE.Group(), grip = new THREE.Vector3(), start = new THREE.Vector3();
  obj.add(hand, ray); G.scene.add(obj);
  sfx.opera(); toast('A HAND FROM ABOVE');
  let t = 0, held = false, let_go = false;
  const release = () => { held = false; let_go = true; p.buffs.set('yeet', 0); p.vel.set(0, 0, 0); p.vy = -7; p.grace = Math.max(p.grace, 1.6); };
  return { obj, update(dt) {
    t += dt;
    if ((p.dead || p.rewinding) && !let_go) { release(); t = Math.max(t, CARRY); }
    if (!let_go) { p.rig.head.getWorldPosition(grip); grip.y += 0.24 * p.scale; }
    const size = SIZE * Math.sqrt(p.scale);
    if (t < DOWN) {
      const k = t / DOWN; hand.position.copy(grip); hand.position.y += 15 * (1 - k) ** 2; hand.rotation.set(0, 0, (1 - k) * 0.25);
    } else if (!let_go) {
      if (!held) { held = true; start.copy(p.pos); p.riding = p.dive = null; p.yeetY = 4.2; sfx.thwip(); G.camShake = Math.max(G.camShake, 0.25); }
      p.buffs.set('yeet', 0.2); p.vel.set(0, 0, 0); p.grace = Math.max(p.grace, 0.3);
      const k = ease(Math.min(1, Math.max(0, (t - LIFT) / (CARRY - LIFT))));
      p.pos.x = start.x + (to.x - start.x) * k; p.pos.z = start.z + (to.z - start.z) * k;
      hand.position.copy(grip); hand.rotation.set(-Math.sin(k * Math.PI) * 0.16, 0, Math.sin(t * 9) * 0.03);
      if (Math.random() < dt * 30) burst(grip.clone().add(new THREE.Vector3(rand(-1, 1), rand(-1, 1), 0)), { count: 1, color: [0xffe9b0, 0xffc64a], glowy: true, speed: 0.6, up: 0, gravity: 1, size: 0.08, life: 0.7 });
      if (t >= CARRY) { release(); sfx.whoosh(); toast('YEET'); }
    } else { // fingers off, back to heaven
      const k = Math.max(0, t - CARRY) / (AWAY - CARRY); hand.position.y += dt * (3 + k * 34); hand.rotation.z = -k * 0.2;
      if (!this.landed && p.onGround && !p.dead) { this.landed = true; shockwave(p.pos, 3, 0xffe9b0); dust(p.pos, 10); sfx.thud(); G.camShake = Math.max(G.camShake, 0.35); }
    }
    hand.scale.setScalar(size * (let_go ? 1.04 : 1));
    if (!let_go) ray.position.set(p.pos.x, groundAt(p.pos.x, p.pos.z), p.pos.z);
    const glow = Math.min(1, t / 0.3) * (t > CARRY ? Math.max(0, 1 - (t - CARRY) / 0.5) : 1); ray.scale.set(glow, 1, glow); ray.visible = glow > 0.01;
    if (t > AWAY) { G.scene.remove(obj); return false; }
    return true;
  } };
}
