import { seeded } from './seed.js';
import * as THREE from 'three';
import { G, HALF_W, rand, pick, clamp, laneOf } from './game.js';
import { burst, dust, popup, sfx, sfxAt } from './fx.js';
import { cloneVariant } from './bake.js';
import { MATTE, GLOSS, LAMP, at, size, group, ball, tube, block, slab, hoop, rod, lathe } from './kit.js';
import { addHit } from './combat.js';
import { R } from './record.js';
import { makeVehicle } from './vehicles.js';
import { moving, bits, face, SKIN } from './patients.js';
import { notice } from './nightprops.js';
import './ward.js'; // which adds the sounds for both

// EARLY MORNING GAS STATION. A motorway service station, wet, foggy and nearly empty.
// There are hardly any cars, but each one comes out of the fog fast. The rule that keeps it fair: a car's lights always
// run along the road well ahead of it, and you hear it before that. See LEAD and HEAR.
// Halfway through is a parking space and the queue for it (games/parking.js).
const { sin, abs, min, max, PI, hypot, random, exp } = Math, HALF = PI / 2, v3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const SERVICES_NAME = 'EARLY MORNING GAS STATION', SPACE_ROW = 13, FRIEND = 19, TOP = 17; // TOP: nothing goes faster than this, however far you get
const LEAD = 1.5, HEAR = 2.5; // seconds before a car reaches you that its lights do, and its noise does
// Each lane has one vehicle on its whole loop, so gaps that wide mean about ten quiet seconds.
export const NIGHT_LOOKS = {
  slip: { tex: 'wettarmac', kind: 'nightcar', lethal: true, speed: [9, 12], gap: [125, 140] },
  hgv: { tex: 'wettarmac', tint: 0xc4ccd8, kind: 'nightlorry', lethal: true, speed: [7, 9.5], gap: [125, 140] },
};
const kindOf = () => { const r = random(); return r < 0.66 ? 'car' : r < 0.8 ? 'taxi' : 'moto'; };
export const NIGHT_MOVERS = { nightcar: dir => makeVehicle(kindOf(), dir), nightlorry: dir => makeVehicle(random() < 0.75 ? 'truck' : 'bus', dir) };

// ======================= light =======================
// Everything that glows is one additive material: a soft shape, tinted per corner, that fades with distance from you and
// not with the fog, because light is how you find things in it. Shapes on the ground break up in the wet.
const U = { p: { value: new THREE.Vector3() }, t: { value: 0 } };
const GLOW = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, uniforms: U, side: THREE.DoubleSide,
  vertexShader: 'varying vec2 q; varying vec3 c, w; void main(){ q = uv; c = color; vec4 g = modelMatrix * vec4(position, 1.); w = g.xyz; gl_Position = projectionMatrix * viewMatrix * g; }',
  // uv.x under 1 is a round pool, 1 to 2 a beam (narrow end first), 2 to 3 a streak on wet ground
  fragmentShader: `uniform vec3 p; uniform float t; varying vec2 q; varying vec3 c, w;
    float h(vec2 a){ a = fract(a * vec2(0.1031, 0.1030)); a += dot(a, a.yx + 33.33); return fract((a.x + a.y) * a.x * 7.13); }
    float n(vec2 a){ vec2 i = floor(a), f = fract(a); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
    void main(){
      float k, u = fract(q.x), v = q.y - 0.5;
      if (q.x < 1.) { k = smoothstep(0.5, 0., length(vec2(u - 0.5, v))); k *= k; }
      else if (q.x < 2.) { float wide = 0.14 + 0.36 * u; k = smoothstep(wide, 0., abs(v)) * smoothstep(0., 0.05, u) * pow(1. - u, 1.25); }
      else k = smoothstep(0.5, 0.05, abs(v)) * smoothstep(0., 0.08, u) * pow(1. - u, 1.6);
      if (w.y < 0.12) k *= 0.45 + 0.85 * n(w.xz * vec2(5., 1.6) + vec2(0., t * 0.4)) * (q.x < 2. ? 1. : 1.4);
      gl_FragColor = vec4(c * k * smoothstep(36., 9., distance(w, p)), 1.);
    }`,
});
// kind: 0 pool, 1 beam, 2 streak. A quad w by d, flat on the ground unless turned
function glow(kind, w, d, c, power = 1) {
  const g = new THREE.PlaneGeometry(w, d), uv = g.attributes.uv, a = new Float32Array(12), k = new THREE.Color(c).multiplyScalar(power); for (let i = 0; i < 4; i++) { uv.setX(i, kind + 0.0005 + uv.getX(i) * 0.999); k.toArray(a, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); const m = new THREE.Mesh(g, GLOW); m.renderOrder = 3; return m;
}
export const glowAt = (p, t) => { U.p.value.copy(p); U.t.value = t; };
export const pool = (w, d, c, power) => { const m = glow(0, w, d, c, power); m.rotation.x = -HALF; return m; };
export const halo = (r, c, power) => { const m = glow(0, r * 2, r * 2, c, power); m.rotation.x = -0.5; return m; }; // tipped towards the camera, which is always above and behind
export const streak = (w, d, c, power) => { const m = glow(2, d, w, c, power); m.rotation.set(-HALF, 0, -HALF); m.position.z = d / 2; return group(m); }; // runs towards you, like a reflection
const lit = g => { g.userData.live = true; return g; }; // keep it out of the baking, so it never throws a shadow
const one = (key, make) => cloneVariant('night ' + key, 1, () => group(lit(make())));
const WHITE = 0xfff0cf, SODIUM = 0xff9440, RED = 0xff2a18;
// lights for something driving along +x with its nose at 0: a metre of beam, stretched to length as it goes
export const beams = () => one('beams', () => { const g = group(); for (const z of [-0.45, 0.45]) { const b = glow(1, 1, 2.3, WHITE, 0.95); b.rotation.x = -HALF; g.add(at(b, 0.5, 0.05, z)); } for (const [tip, p] of [[-0.25, 0.3], [-1.1, 0.2]]) { const f = glow(1, 0.6, 1.9, WHITE, p); f.rotation.x = tip; g.add(at(f, 0.3, 0.8, 0)); } return g; });
export const noses = () => one('noses', () => { const g = group(); for (const z of [-0.6, 0.6]) g.add(at(halo(1.1, WHITE, 1.3), 0.05, 0.75, z), at(halo(0.34, 0xffffff, 2.4), 0.08, 0.75, z)); g.add(at(streak(1.1, 3.4, WHITE, 0.5), 0.1, 0.045, 0.7)); return g; });
export const tails = () => one('tails', () => { const g = group(); for (const z of [-0.6, 0.6]) g.add(at(halo(0.6, RED, 1.3), -0.05, 0.8, z)); const s = glow(2, 5, 1.5, RED, 0.55); s.rotation.set(-HALF, 0, PI); g.add(at(s, -2.5, 0.045, 0), at(streak(0.9, 2.4, RED, 0.35), 0, 0.045, 0.7)); return g; });

// ======================= traffic =======================
function headlights(lane, dt) {
  const p = G.player, dir = lane.dir, near = abs(lane.z - p.pos.z);
  lane.movers.forEach((m, k) => {
    let s = lane.beam[k]; if (!s) { s = lane.beam[k] = group(beams(), noses(), tails()); if (dir < 0) s.rotation.y = PI; lane.group.add(s); }
    s.visible = !m.statue; if (m.statue) return;
    // the light reaches you LEAD seconds before the bumper does, whatever the speed
    const [b, n, t] = s.children, v = max(m.v, abs(lane.speed) * 0.5); s.position.x = m.x; b.position.x = n.position.x = m.w / 2; t.position.x = -m.w / 2; b.scale.x = clamp(v * LEAD + 5, 14, 32); s.position.y = m.mesh.position.y;
    const gap = (p.pos.x - m.x) * dir - m.w / 2, eta = gap / max(v * G.worldScale, 0.5);
    if (gap > 0 && eta < HEAR && near < 9 && !m.told) { m.told = 1; sfx.comingcar(1 - near / 13, m.mass > 2 ? 1 : 0); }
    if (gap < 0 && m.told === 1) { m.told = 2; if (near < 9) sfx.goingcar(1 - near / 13); }
    if (gap < -20) m.told = 0;
    if (gap > 0 && gap < 11 && near < 1 && !m.honked && !p.dead) { m.honked = true; m.mass > 2 ? sfx.bigHorn() : sfx.honk(); } else if (gap < 0) m.honked = false;
    if (near < 12 && abs(gap) < 16 && random() < dt * 16) dust(v3(m.x - dir * (m.w / 2 - 0.3), 0.15, lane.z + rand(-0.5, 0.5)), 1, 0x8f9db0, 1.3, 0.2); // spray
  });
  for (let k = lane.movers.length; k < lane.beam.length; k++) lane.beam[k].visible = false;
}

// ======================= the car park =======================
const POST = 0x4a5058;
const lamppost = () => cloneVariant('night lamp', 1, () => group(at(tube(0.17, 0.2, 0.5, POST, GLOSS, 12), 0, 0.25, 0), at(tube(0.06, 0.09, 5, POST, GLOSS, 10), 0, 2.6, 0), rod([0, 5.05, 0], [0.95, 5.35, 0], 0.045, POST, GLOSS), at(slab(0.7, 0.13, 0.26, POST, GLOSS, 0.05), 1.15, 5.36, 0), at(slab(0.5, 0.05, 0.2, 0xffc48a, LAMP, 0.01), 1.17, 5.28, 0)));
const deadpost = () => cloneVariant('night dead lamp', 1, () => group(at(tube(0.17, 0.2, 0.5, POST, GLOSS, 12), 0, 0.25, 0), at(tube(0.06, 0.09, 5, POST, GLOSS, 10), 0, 2.6, 0), rod([0, 5.05, 0], [0.8, 4.7, 0], 0.045, POST, GLOSS), at(slab(0.7, 0.13, 0.26, 0x3a4048, GLOSS, 0.05), 0.95, 4.55, 0, 0, 0, -0.5)));
const lamplight = () => one('lamplight', () => group(at(pool(9.5, 6.4, SODIUM, 0.62), 1.15, 0.05, 0.2), at(halo(1.9, SODIUM, 0.7), 1.17, 5.2, 0.1), at(halo(0.5, 0xffd2a0, 1.6), 1.17, 5.24, 0.14), at(streak(0.8, 6.5, SODIUM, 0.8), 1.15, 0.055, 0.3)));
// the sign. One of its letters is not well
const SIGN_MATS = [0, 1].map(() => new THREE.MeshBasicMaterial({ color: 0xdfeaff, transparent: true, depthWrite: false })), HEALTHY = new THREE.Color(0xdfeaff);
let letters = null;
function lettering() {
  if (letters) return letters; const c = document.createElement('canvas'); c.width = 1024; c.height = 192; const k = c.getContext('2d'); k.fillStyle = '#fff'; k.textBaseline = 'middle'; k.font = '170px "Lilita One", sans-serif'; const wide = s => k.measureText(s).width, s = 980 / wide('GAS STATION'), cut = (22 + wide('GAS S') * s) / 1024, end = (22 + wide('GAS ST') * s) / 1024;
  k.setTransform(s, 0, 0, 1, 22, 0); k.fillText('GAS STATION', 0, 104); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; for (const m of SIGN_MATS) m.map = t; return letters = { cut, end };
}
let signs = 0;
const totem = () => cloneVariant('night totem', 3, () => {
  const { cut, end } = lettering(), g = group(at(slab(6.2, 1.5, 0.3, 0x1b3f7a, GLOSS, 0.08), 0, 5.2, 0), at(slab(3.4, 1.05, 0.2, 0x26303c, GLOSS, 0.05), 0, 3.55, 0), at(notice([7, 8, 11][signs++ % 3], 3.1, 0.85), 0, 3.55, 0.11)); for (const x of [-2.3, 2.3]) g.add(at(tube(0.13, 0.15, 5.2, POST, GLOSS, 12), x, 2.6, -0.05));
  const part = (a, b, mat) => { const p = new THREE.PlaneGeometry(5.7 * (b - a), 1.07), uv = p.attributes.uv; for (let i = 0; i < 4; i++) uv.setX(i, a + uv.getX(i) * (b - a)); return at(new THREE.Mesh(p, mat), 5.7 * ((a + b) / 2 - 0.5), 5.2, 0.17); };
  g.add(lit(group(part(0, cut, SIGN_MATS[0]), part(end, 1, SIGN_MATS[0]), part(cut, end, SIGN_MATS[1])))); return g;
});
const totemlight = () => one('totemlight', () => group(at(halo(4.2, 0x3f78ff, 0.32), 0, 5.2, 0.3), at(pool(11, 6, 0x4f86ff, 0.4), 0, 0.05, 1.4), at(streak(4.6, 7, 0x6f9cff, 0.55), 0, 0.055, 0.4)));
const machinelight = () => one('machinelight', () => group(at(pool(3.6, 3.4, 0x9fe4ff, 0.75), 0, 0.05, 1.2), at(halo(1.3, 0x9fe4ff, 0.3), 0, 1.2, 0.6), at(streak(0.9, 3.4, 0x9fe4ff, 0.7), -0.1, 0.055, 0.5)));
const markings = () => cloneVariant('night bays', 1, () => { const g = group(); for (let x = -HALF_W - 12; x <= HALF_W + 12; x += 6) g.add(at(block(0.13, 0.012, 1.9, 0x9aa2ac), x, 0.008, 0)); g.add(at(block(HALF_W * 2 + 24, 0.012, 0.13, 0x9aa2ac), 0, 0.008, -0.93)); return g; });

// one person. Hood up, cup of tea, been here a while. Also stands on the pavement in the parking game
export const friend = () => cloneVariant('night friend', 1, () => {
  const COAT = 0x7a4a3a, g = group(lathe([[0, 0.42], [0.34, 0.42], [0.31, 0.6], [0.24, 1.1], [0.2, 1.32], [0.08, 1.4]], COAT, MATTE, 18)); for (const s of [-1, 1]) g.add(at(tube(0.085, 0.075, 0.5, 0x2a2e36), s * 0.12, 0.28, 0), at(size(ball(0.1, 0x23211f, GLOSS, 9, 7), 0.9, 0.62, 1.5), s * 0.12, 0.05, 0.05));
  for (let i = 0; i < 4; i++) g.add(at(size(ball(0.024, 0xe8d8b0, MATTE, 7, 5), 1.4, 1, 1), 0, 0.72 + i * 0.16, 0.33 - i * 0.035)); g.add(at(hoop(0.17, 0.05, 0xc9a04c, MATTE, 8, 20), 0, 1.38, 0, HALF), at(slab(0.12, 0.34, 0.04, 0xc9a04c, MATTE, 0.012), 0.1, 1.22, 0.21, -0.1));
  g.add(at(moving('head', group(face(2, 'none', true), at(size(ball(0.235, COAT, MATTE, 16, 12), 1, 1.06, 0.95), 0, 0.03, -0.075), at(size(hoop(0.185, 0.045, COAT, MATTE, 8, 22), 1, 1.08, 1), 0, 0.02, 0.07))), 0, 1.6, 0));
  g.add(rod([-0.22, 1.22, 0], [-0.36, 0.94, 0.02], 0.078, COAT), rod([-0.36, 0.94, 0.02], [-0.32, 0.72, 0.1], 0.07, COAT), at(ball(0.06, SKIN[2]), -0.32, 0.66, 0.11));
  g.add(at(moving('arm', group(rod([0, 0, 0], [0.12, -0.26, 0.08], 0.078, COAT), rod([0.12, -0.26, 0.08], [-0.02, -0.16, 0.36], 0.07, COAT), at(ball(0.06, SKIN[2]), -0.04, -0.14, 0.4), at(tube(0.06, 0.045, 0.15, 0xf0e8d8, MATTE, 12), -0.05, -0.06, 0.44), at(tube(0.052, 0.052, 0.01, 0x8a5a34, GLOSS, 12), -0.05, 0.012, 0.44))), 0.22, 1.24, 0)); return g;
});
const kerb = () => cloneVariant('night kerb', 1, () => { const g = group(at(block(HALF_W * 2 + 40, 0.12, 0.3, 0x8d949e), 0, 0.05, -0.98)); for (let x = -HALF_W; x <= HALF_W; x += 7.5) g.add(at(block(0.13, 0.012, 1.7, 0xd8dce0), x, 0.008, 0)); return g; });

export const SERVICES = {
  build(lane, { first, spot, look }) {
    const g = lane.group, i = lane.i, solid = (obj, x, r, tall = 0) => { g.add(at(obj, x, 0, 0)); lane.obstacles.push({ x, r, obj }); if (tall) lane.tall.push({ obj, x, hw: tall }); }, free = (x, r) => !lane.obstacles.some(o => abs(o.x - x) < o.r + r);
    if (look) { lane.beam = []; lane.speed = Math.sign(lane.speed) * min(TOP, abs(lane.speed)); const off = rand(-50, 50); for (const m of lane.movers) { m.cruise = m.v = abs(lane.speed); m.x += off; } return; } // one car each, so they must not all set off together
    if (spot) {
      const px = G.player?.pos.x ?? 0, set = group(); [-7.4, 0.2, 5.6].forEach((x, k) => { const v = makeVehicle(['car', 'taxi', 'car'][k], 1), l = group(noses(), tails()); l.children[0].position.x = v.w / 2; l.children[1].position.x = -v.w / 2; v.mesh.position.x = l.position.x = x; set.add(v.mesh, l); });
      set.position.set(px - 3, 0, 0); g.add(kerb(), set); lane.altar = { state: 'wait', game: 'parking', then: parkedIt, set, x: px }; return;
    }
    if (first || i < 4) return; const local = i - G.world.seg(i).start; lane.sleepers = [];
    if (local === FRIEND) { // one lamp, one person
      const px = clamp(G.player?.pos.x ?? 0, -38, 38), f = friend(), set = group(lamppost(), lamplight(), at(f, 1.5, 0, 0.35)); g.add(at(set, px, 0, 0)); lane.friend = { set, who: f, b: bits(f), x: px, state: 'wait' }; return;
    }
    if (local === 5 || local === 21) { lane.sign = true; for (let x = -HALF_W + 6 + rand(0, 8); x < HALF_W; x += 24) { const t = totem(); g.add(at(t, x, 0, 0), at(totemlight(), x, 0, 0)); lane.tall.push({ obj: t, x, hw: 3 }); for (const s of [-1, 1]) lane.obstacles.push({ x: x + s * 2.3, r: 0.16 }); for (const s of [-1.7, 1.7]) if (abs(x + 12 + s) < HALF_W) lane.addProp('gaspump', x + 12 + s, true); g.add(at(machinelight(), x + 12, 0, 0)); } return; }
    if (local % 3 === 2 && local !== 20) for (let x = -HALF_W - 6 + rand(0, 10); x < HALF_W + 8; x += rand(15, 21)) { const dead = random() < 0.28; solid(dead ? deadpost() : lamppost(), x, 0.16, 0.7); if (!dead) g.add(at(lamplight(), x, 0, 0)); }
    if (local % 2 === 0) { g.add(markings()); if (local !== FRIEND - 1 && local !== 20) for (let k = -8; k < 8; k++) if (random() < 0.16) { const x = k * 6 + 3 + rand(-0.4, 0.4), dir = pick([-1, 1]), wakes = random() < 0.4, v = seeded(`parked ${i} ${k}`, () => makeVehicle('car', dir)); if (!free(x, v.w / 2 + 0.4)) continue; solid(v.mesh, x, v.w / 2); lane.sleepers.push({ x, w: v.w, dir, wakes }); } }
    else for (let x = -HALF_W - 4 + rand(0, 8); x < HALF_W + 4; x += rand(7, 15)) { if (!free(x, 1.6)) continue; const type = pick(['picnic', 'picnic', 'vending', 'nightbin', 'bollard', 'bollard', 'losttrolley']); lane.addProp(type, x, true); if (type === 'vending') { const l = machinelight(); g.add(at(l, x, 0, 0)); (lane.machines ??= []).push({ l, pr: lane.props.at(-1) }); } }
  },
  tick(lane, dt) {
    const p = G.player; if (!p || !G.running) return; glowAt(p.pos, G.time);
    if (clock !== G.time) { clock = G.time; atmosphere(dt); } const gap = p.pos.z - lane.z; if (abs(gap) > 46) return;
    if (lane.beam) headlights(lane, dt);
    if (lane.machines) for (const { l, pr } of lane.machines) l.visible = lane.props.includes(pr); // kicked over, it goes dark
    if (lane.sleepers) for (const s of lane.sleepers) if (s.wakes && !s.lamp && !p.dead && hypot(s.x - p.pos.x, gap) < 4.4) { // somebody was in there the whole time
      s.lamp = group(beams(), noses()); s.lamp.children[0].scale.x = 13; for (const c of s.lamp.children) c.position.x = s.w / 2; if (s.dir < 0) s.lamp.rotation.y = PI; s.lamp.position.x = s.x; lane.group.add(s.lamp); const here = sfxAt({ x: s.x, z: lane.z }); here.clack(); here.comingcar(0.4); popup(v3(s.x, 2, lane.z), pick(['I WAS TRYING TO SLEEP', 'PLEASE GO AWAY', 'THIS SPACE IS TAKEN', 'WHO IS OUT THERE'])); }
    if (lane.friend) meet(lane.friend, lane, gap, dt);
    const a = lane.altar; if (a?.state === 'wait') { const want = clamp(p.pos.x, -HALF_W + 6, HALF_W - 6); a.x += (want - a.x) * (1 - exp(-(gap > 15 ? 4 : 2.5) * dt)); a.set.position.x = a.x - 3; if (gap < 14 && gap > 2 && !a.said && !p.dead) { a.said = true; sfx.queuehorn(1); popup(v3(a.x + 2.6, 2.4, lane.z), 'HURRY UP AND PARK', 'big'); } }
  },
};
let clock = -1, wind = 2;
function atmosphere(dt) {
  const p = G.player, i = laneOf(p.pos.z); if (G.world.theme(i).name !== SERVICES_NAME) return;
  // the tired letter: sags and comes back over a second or two
  const s = sin(G.time * 1.9) * sin(G.time * 0.7 + 2); SIGN_MATS[1].color.copy(HEALTHY).multiplyScalar(0.3 + 0.7 * clamp(0.75 + s, 0, 1));
  if ((wind -= dt) < 0) { wind = rand(5, 9); sfx.nightwind(); } if (random() < dt * 0.25) for (const l of G.world.lanes.values()) if (l.sign) { sfxAt({ x: p.pos.x, z: l.z }).signbuzz(); break; }
}
function meet(f, lane, gap, dt) {
  const p = G.player; if (f.state === 'gone') return;
  if (f.state === 'wait' && gap > 24) { f.x += (clamp(p.pos.x - 3, -40, 38) - f.x) * (1 - exp(-3 * dt)); f.set.position.x = f.x; } // still lost in the fog, so nobody sees the lamp move
  const hx = f.x + 1.5, dx = p.pos.x - hx, h = f.b.head[0]; h.rotation.y += (clamp(gap < 0 ? Math.sign(dx) * 1.5 : Math.atan2(dx, max(0.4, gap - 0.35)), -1.5, 1.5) - h.rotation.y) * min(1, dt * 3); f.b.arm[0].rotation.x = max(0, sin(G.time * 0.8)) ** 6 * -0.75; // a sip, now and then
  if (f.state === 'wait' && hypot(dx, gap - 0.35) < 2.7 && !p.dead) { f.state = 'met'; R.stranger = true; sfx.kettle(); p.stamina = 1; addHit(300, p.pos.clone(), 'YOU GOT A CUP OF TEA', { big: true }); popup(v3(hx, 2.5, lane.z), pick(['MIND HOW YOU GO', 'YOU LOOK COLD', 'IT IS QUIET TONIGHT', 'YOU HAVE A LONG WAY TO GO']), 'big'); burst(v3(hx, 1.6, lane.z + 0.4), { count: 8, color: 0xffffff, speed: 0.5, up: 1.2, gravity: 0.5, size: 0.1, life: 1.3 }); }
  if (gap < -7) { f.state = 'gone'; f.who.visible = false; } // look back and there is only the lamp
}
function parkedIt(won) { const p = G.player; R.parked = won; popup(v3(p.pos.x, 2.6, p.pos.z - 1), won ? 'NOW YOU HAVE TO WALK' : 'YOU HAVE TO WALK FROM HERE', 'big'); }
// one of everything, before play starts
export function stockServices() { return group(lamppost(), deadpost(), lamplight(), totem(), totem(), totem(), totemlight(), machinelight(), markings(), friend(), kerb(), beams(), noses(), tails()); }
