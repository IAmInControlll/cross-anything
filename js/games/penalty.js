import * as THREE from 'three';
import { G, rand, pick, clamp, toast } from '../game.js';
import { burst, sparks, dust, impactStar, sfx } from '../fx.js';
import { cloneVariant } from '../bake.js';
import { MATTE, GLOSS, LAMP, at, size, group, ball, tube, block, slab, pill, cone, hoop, adSign, weld } from '../kit.js';
import { groundMat } from '../textures.js';
import { makeCharacter } from '../characters.js';
import { C, setSlow, hitstop } from '../combat.js';
import { people, poser } from './fight.js';

// Three penalties against a goalkeeper who is far too big for the goal. The world runs away from you along -z.
const { sin, cos, abs, min, max, sign, PI } = Math;
const LINE = -13, HALF = 5.3, HIGH = 4.1, DEEP = 2.7, R = 0.24, KICKS = 3, NEED = 2, THINK = 7;
const grp = (p, x = 0, y = 0, z = 0) => { const g = at(new THREE.Group(), x, y, z); p.add(g); return g; };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

// ======================= the stadium =======================
let ground = null;
function board() { // the big screen, painted once and repainted when something happens
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'), map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(13, 6.5), new THREE.MeshBasicMaterial({ map, toneMapped: false, fog: false }));
  let was = '';
  mesh.show = (top, big, col = '#ffc62e') => {
    if (was === top + big) return; was = top + big;
    x.fillStyle = '#10141c'; x.fillRect(0, 0, 1024, 512); x.fillStyle = '#ffffff0c'; for (let i = 0; i < 512; i += 12) x.fillRect(0, i, 1024, 5);
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#e8dfc4'; x.font = '72px "Lilita One", sans-serif'; x.fillText(top, 512, 96, 940); x.fillStyle = col; x.font = '230px "Lilita One", sans-serif'; x.fillText(big, 512, 310, 960); map.needsUpdate = true;
  };
  mesh.map = map; mesh.show('TODAY: YOU V TINY', '0 - 0'); return mesh;
}
function buildGround() {
  const g = new THREE.Group(), bits = new THREE.Group(), fans = [];
  for (let i = 0; i < 16; i++) { const m = at(new THREE.Mesh(new THREE.PlaneGeometry(60, 3.2).rotateX(-PI / 2), groundMat('grass', i % 2 ? 0xb8d890 : 0x98c070)), 0, 0, 21 - i * 3.2); m.receiveShadow = true; g.add(m); }
  const line = (w, d, x, z) => bits.add(at(block(w, 0.012, d, 0xf4f2e8), x, 0.008, z));
  line(52, 0.16, 0, LINE); line(20, 0.14, 0, LINE + 5.2); line(34, 0.14, 0, LINE + 17.5); for (const s of [-1, 1]) { line(0.14, 5.2, s * 10, LINE + 2.6); line(0.14, 17.5, s * 17, LINE + 8.75); }
  bits.add(at(tube(0.2, 0.2, 0.014, 0xf4f2e8), 0, 0.009, 0));
  // the frame of the goal
  for (const s of [-1, 1]) bits.add(at(tube(0.13, 0.13, HIGH + 0.13, 0xfaf8f0, GLOSS, 16), s * HALF, HIGH / 2, LINE), at(tube(0.05, 0.05, DEEP + 0.4, 0xc8ccd0, GLOSS, 8), s * HALF, HIGH - 0.1, LINE - DEEP / 2, PI / 2), at(tube(0.05, 0.05, HIGH, 0xc8ccd0, GLOSS, 8), s * HALF, HIGH / 2, LINE - DEEP - 0.1));
  bits.add(at(tube(0.13, 0.13, HALF * 2 + 0.26, 0xfaf8f0, GLOSS, 16), 0, HIGH, LINE, 0, 0, PI / 2));
  // four stands of steps, and everybody in them
  const ROWS = 9, stand = (w, place) => { for (let r = 0; r < ROWS; r++) { const h = 1.5 + r * 0.95, [x, z, yaw] = place(0, r); bits.add(at(block(w, h, 1.5, r % 2 ? 0x8d9299 : 0x7e848c), x, h / 2, z, 0, yaw)); for (let i = 0; i < w / 0.98; i++) if (Math.random() < 0.94) { const [px, pz] = place((i + 0.5) * 0.98 - w / 2 + rand(-0.12, 0.12), r); fans.push({ x: px, y: h, z: pz, yaw, s: 1.12, shirt: Math.random() < 0.6 ? (px > 0 ? 0xc23238 : 0x2f6fb8) : undefined }); } } };
  stand(56, (u, r) => [u, LINE - 9 - r * 1.5, 0]); stand(46, (u, r) => [-25 - r * 1.5, u + 1, PI / 2]); stand(46, (u, r) => [25 + r * 1.5, -u + 1, -PI / 2]); stand(56, (u, r) => [-u, 25 + r * 1.5, PI]);
  // adverts round the edge
  for (let i = 0; i < 9; i++) bits.add(at(slab(5, 1.05, 0.14, 0x2a2d34), -20.4 + i * 5.1, 0.52, LINE - 6.6), at(adSign(i * 3 + 1, 4.8, 0.92), -20.4 + i * 5.1, 0.54, LINE - 6.52));
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) bits.add(at(slab(0.14, 1.05, 5, 0x2a2d34), s * 22.6, 0.52, -13 + i * 5.1), at(adSign(i * 3 + (s > 0 ? 2 : 8), 4.8, 0.92), s * 22.5, 0.54, -13 + i * 5.1, 0, -s * PI / 2));
  // roof over the far stand, floodlights, screen
  bits.add(at(slab(60, 0.4, 13, 0xc8ccd2, GLOSS), 0, 16.4, LINE - 17, 0.1)); for (let x = -28; x <= 28; x += 14) bits.add(at(tube(0.18, 0.18, 16, 0x8a9098, GLOSS, 8), x, 8, LINE - 22));
  for (const [x, z] of [[-29, LINE - 12], [29, LINE - 12], [-29, 22], [29, 22]]) { bits.add(at(tube(0.35, 0.5, 24, 0x9aa0a8, GLOSS, 10), x, 12, z), at(slab(6, 3.2, 0.5, 0x3a3e46), x, 24.5, z, 0, -sign(x) * 0.5 + (z > 0 ? PI : 0))); for (let i = 0; i < 8; i++) bits.add(at(ball(0.42, 0xfffbe6, LAMP, 10, 8), x + (i % 4 - 1.5) * 1.2, 23.9 + (i >> 2) * 1.3, z + (z > 0 ? -0.5 : 0.5))); }
  bits.add(at(slab(9.6, 5.1, 0.6, 0x2a2d34), 11.6, 8.6, LINE - 7.6), at(tube(0.2, 0.2, 7, 0x5a5f66), 8.6, 3.4, LINE - 7.8), at(tube(0.2, 0.2, 7, 0x5a5f66), 14.6, 3.4, LINE - 7.8));
  weld(bits); bits.traverse(o => { if (o.isMesh) { o.receiveShadow = true; o.castShadow = true; } }); g.add(bits);
  g.screen = size(at(board(), 11.6, 8.6, LINE - 7.25), 0.69, 0.69, 1); g.add(g.screen);
  g.fans = people(fans); g.add(g.fans);
  // the net: one stretchy sheet at the back, fixed ones at the sides and on top
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.strokeStyle = '#fff'; x.lineWidth = 5; x.strokeRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(c); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 8;
  const mat = new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false }), sheet = (w, h, a = 1, b = 1) => { const geo = new THREE.PlaneGeometry(w, h, a, b), uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 0.3, uv.getY(i) * h / 0.3); return new THREE.Mesh(geo, mat); };
  g.net = at(sheet(HALF * 2, HIGH, 34, 14), 0, HIGH / 2, LINE - DEEP); g.net.frustumCulled = false;
  g.add(g.net, at(sheet(DEEP, HIGH), -HALF, HIGH / 2, LINE - DEEP / 2, 0, PI / 2), at(sheet(DEEP, HIGH), HALF, HIGH / 2, LINE - DEEP / 2, 0, PI / 2), at(sheet(HALF * 2, DEEP), 0, HIGH, LINE - DEEP / 2, PI / 2));
  return g;
}

// ======================= Tiny =======================
const SKIN = 0xe0a07c, KIT = 0xe8a020, INK = 0x2a2438;
const part = (parent, key, make, x = 0, y = 0, z = 0) => { const m = cloneVariant('keeper ' + key, 1, make); m.position.set(x, y, z); m.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); parent.add(m); return m; };
// Four metres of goalkeeper with a very small head. Faces +z. `lean` turns the whole of him about his middle when he dives.
function tiny() {
  const root = new THREE.Group(), lean = grp(root, 0, 1.75, 0), body = grp(lean, 0, -1.75, 0), torso = grp(body, 0, 1.2, 0);
  part(torso, 'body', () => {
    const g = group(at(size(ball(1.02, KIT, MATTE, 30, 22), 1.08, 1.06, 0.86), 0, 0.72, 0), at(size(ball(0.86, KIT, MATTE, 26, 18), 1.18, 0.72, 0.8), 0, 1.4, -0.03), at(size(ball(0.96, INK, MATTE, 28, 16), 1.08, 0.62, 0.86), 0, 0.14, 0), at(size(hoop(0.98, 0.05, 0xf4efe0, MATTE, 8, 40), 1.1, 0.88, 1), 0, 0.36, 0, PI / 2));
    // a number 1 on the front, and a collar
    g.add(at(slab(0.17, 0.62, 0.08, INK, MATTE, 0.03), 0.03, 0.92, 0.86, -0.12), at(slab(0.2, 0.14, 0.08, INK, MATTE, 0.03), -0.08, 1.14, 0.83, -0.2, 0, 0.6), at(size(hoop(0.3, 0.07, INK, MATTE, 8, 24), 1, 0.9, 1), 0, 1.93, 0, PI / 2));
    for (const s of [-1, 1]) g.add(at(size(ball(0.42, KIT, MATTE, 18, 14), 1, 0.95, 0.95), s * 0.95, 1.5, 0)); return g;
  });
  const head = grp(torso, 0, 2.02, 0.02);
  part(head, 'head', () => {
    const g = group(at(tube(0.17, 0.22, 0.25, SKIN), 0, 0, 0), at(size(ball(0.32, SKIN, MATTE, 22, 16), 0.95, 1.08, 0.95), 0, 0.32, 0), at(size(ball(0.2, SKIN, MATTE, 14, 10), 1.25, 0.7, 0.8), 0, 0.12, 0.13), at(ball(0.075, 0xd07f62, MATTE, 12, 8), 0, 0.29, 0.32));
    g.add(at(size(ball(0.33, 0x3a2418, MATTE, 20, 12), 1.02, 0.6, 1.02), 0, 0.5, -0.05), at(size(ball(0.14, 0x3a2418, MATTE, 12, 8), 1.1, 1, 1), 0, 0.72, -0.05)); // a bun
    for (const s of [-1, 1]) g.add(at(ball(0.07, SKIN, MATTE, 10, 8), s * 0.31, 0.3, 0), at(size(ball(0.12, 0x3a2418, MATTE, 12, 8), 1.4, 0.45, 0.5), s * 0.11, 0.17, 0.3, 0, 0, s * -0.25)); return g;
  });
  const eyes = [-1, 1].map(s => { const e = grp(head, s * 0.12, 0.38, 0.265); part(e, 'eye', () => ball(0.085, 0xf8f5ea, GLOSS, 14, 10)); const p = part(e, 'pupil', () => ball(0.04, 0x141416, GLOSS, 8, 6), 0, 0, 0.065); return { e, p }; });
  const brows = [-1, 1].map(s => part(head, 'brow', () => slab(0.2, 0.05, 0.07, 0x3a2418, MATTE, 0.02), s * 0.12, 0.5, 0.3));
  const mouth = part(head, 'mouth', () => size(ball(0.09, 0x5a1f1c, MATTE, 12, 8), 1.2, 1, 0.5), 0, 0.09, 0.28);
  const arms = [-1, 1].map(s => {
    const a = grp(torso, s * 1.05, 1.52, 0), e = grp(a, 0, -0.78, 0);
    part(a, 'sleeve', () => group(at(pill(0.27, 0.5, KIT, MATTE, 14), 0, -0.36, 0))); part(e, 'fore', () => group(at(pill(0.21, 0.42, KIT, MATTE, 14), 0, -0.27, 0), at(tube(0.24, 0.24, 0.12, INK), 0, -0.5, 0)));
    const glove = part(e, 'glove', () => { const g = group(at(size(ball(0.42, 0xf4f0e4, MATTE, 20, 14), 0.95, 1, 0.55), 0, -0.2, 0), at(slab(0.5, 0.2, 0.36, 0x46a06a, MATTE, 0.06), 0, 0.12, 0)); for (let i = 0; i < 4; i++) g.add(at(pill(0.105, 0.3, 0xf4f0e4, MATTE, 10), -0.3 + i * 0.2, -0.62 + abs(i - 1.5) * 0.05, 0), at(slab(0.13, 0.24, 0.05, 0x46a06a, MATTE, 0.02), -0.3 + i * 0.2, -0.6, 0.1)); g.add(at(pill(0.11, 0.2, 0xf4f0e4, MATTE, 10), 0.42, -0.2, 0.04, 0, 0, 0.8)); return g; }, 0, -0.68, 0);
    if (s > 0) glove.scale.x = -1; return { a, e, glove };
  });
  const legs = [-1, 1].map(s => { const l = grp(body, s * 0.46, 1.12, 0); part(l, 'leg', () => group(at(tube(0.42, 0.37, 0.42, INK, MATTE, 16), 0, -0.14, 0), at(tube(0.2, 0.17, 0.4, SKIN, MATTE, 12), 0, -0.5, 0), at(tube(0.2, 0.17, 0.42, 0xf4efe0, MATTE, 12), 0, -0.76, 0), at(slab(0.36, 0.22, 0.72, 0x24262c, GLOSS, 0.07), 0, -1.0, 0.13))); return l; });
  return { root, lean, body, torso, head, eyes, brows, mouth, arms, legs };
}
const ballModel = () => { const g = group(ball(R, 0xf6f3ea, GLOSS, 22, 16)), v = new THREE.Vector3(), t = (1 + Math.sqrt(5)) / 2; for (const [a, b] of [[1, t], [1, -t], [-1, t], [-1, -t]]) for (const p of [[0, a, b], [a, b, 0], [b, 0, a]]) { const d = tube(0.075, 0.075, 0.02, 0x23262e, GLOSS, 5); v.set(...p).normalize(); d.position.copy(v).multiplyScalar(R * 0.975); d.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v); g.add(d); } return g; };
const SAVED = ['TINY SAYS NO', 'SWATTED', 'EATEN', 'NOT TODAY'], SCORED = ['GOAL', 'GET IN', 'WHAT A GOAL', 'TOP BINS'], WIDE = ['INTO ROW Z', 'STILL RISING', 'THAT WAS A PIGEON', 'WRONG STADIUM'];
const DOT = new THREE.SphereGeometry(0.075, 10, 8), MARK = new THREE.RingGeometry(0.36, 0.47, 36), CROSS = new THREE.CircleGeometry(0.09, 16);
const markMat = new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, depthTest: false, toneMapped: false, fog: false }), dotMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, toneMapped: false, fog: false });

function create(ctx) {
  const { root, base, player } = ctx; ground ??= buildGround(); root.add(ground);
  ground.screen.show('TODAY: YOU V TINY', '0 - 0');
  const V = (x, y, z) => new THREE.Vector3(base.x + x, base.y + y, base.z + z);
  const me = { rig: makeCharacter(player.species), x: -1.5, y: 0, z: 2.1, vy: 0, yaw: 0, turn: 0 }; me.pose = poser(me.rig); root.add(me.rig.root); me.rig.root.scale.setScalar(1.12);
  const k = { ...tiny(), x: 0, y: 0, z: LINE + 0.35, vx: 0, vy: 0, a: 0, mood: 'wait', t: 0, dir: 0, look: 0, pose: { l: 0.35, r: 0.35, lf: 0, rf: 0, e: 0.2, sq: 0, mouth: 0.4, brow: 0.3, crouch: 0, hop: 0, fwd: 0, spread: 0.08 } }; root.add(k.root);
  const orb = cloneVariant('penalty ball', 1, ballModel); orb.traverse(o => { o.castShadow = true; }); root.add(orb);
  const mark = new THREE.Group(); const ring = new THREE.Mesh(MARK, markMat), dot = new THREE.Mesh(CROSS, markMat); ring.renderOrder = dot.renderOrder = 15; mark.add(ring, dot); root.add(mark);
  const dots = new THREE.InstancedMesh(DOT, dotMat, 15); dots.frustumCulled = false; root.add(dots);
  const words = document.getElementById('toast').style; words.top = '82%';
  const S = { phase: 'intro', t: 0, all: 0, n: 0, goals: 0, marks: [], ax: 0, ay: 1.6, pow: 0, bend: 0, charging: false, bulge: 0, bx: 0, by: 0, bt: 9, slow: 0, cam: 'intro' };
  const B = { x: 0, y: R, z: 0, vx: 0, vy: 0, vz: 0, u: 0, T: 1, live: false, spin: 0, tail: 0 };
  const game = { done: null, state: { S, B, k, me } }, cp = new THREE.Vector3(), cl = new THREE.Vector3(), eye = new THREE.Vector3(), M4 = new THREE.Matrix4(), P = new THREE.Vector3(), Q = [0, 1, 2, 3].map(() => new THREE.Vector3());
  toast('MEET TINY', 1.5); sfx.wooo();
  const phase = p => { S.phase = p; S.t = 0; }, mood = m => { k.mood = m; k.t = 0; k.did = false; };
  const roar = v => { ground.fans.cheer(v); if (v > 0.8) sfx.roar(); };

  // where the ball is, u of the way there. It always ends up at the target: bend only changes how
  const path = (u, ax, ay, bend, pow, out) => out.set(ax * u + bend * 4 * u * (1 - u) * 1.05, R + (ay - R) * u + (0.25 + (1 - pow) * 0.9) * 4 * u * (1 - u), LINE * u);
  function setUp() {
    Object.assign(B, { x: 0, y: R, z: 0, vx: 0, vy: 0, vz: 0, live: false, spin: 0 }); Object.assign(S, { ax: 0, ay: 1.6, pow: 0, bend: 0, charging: false, up: 1, res: null, cam: 'aim' });
    Object.assign(me, { x: -1.5, y: 0, z: 2.1, vy: 0, yaw: -0.5, turn: 0 }); Object.assign(k, { x: 0, y: 0, vx: 0, vy: 0, a: 0, va: 0 }); mood('wait'); phase('aim'); sfx.whistle(); C.combo = 0;
  }
  function shoot() {
    const p = S.pow; B.live = true; B.u = 0; B.T = 13 / (13 + p * 21); B.ax = S.ax + (p > 0.9 ? rand(-0.5, 0.5) : 0); B.ay = max(R, S.ay + max(0, p - 0.88) * 21); B.bend = S.bend * 1.5; B.pow = p;
    sfx.bigKick(); if (p > 0.6) sfx.whoosh(); hitstop(0.05 + p * 0.05); G.camShake = max(G.camShake, 0.25 + p * 0.45); impactStar(V(0, R, 0.1), 0.35 + p * 0.4); dust(V(0, 0.1, 0.2), 8, 0x7fa860); if (p > 0.7) { sparks(V(0, R, 0), 12); G.speedlines = 0.5; }
    // He reads the way it sets off, so bend fools him, unless he has started to expect it
    const wise = [0.1, 0.3, 0.45][S.n], wrong = p < 0.45 ? 0.05 : [0.42, 0.34, 0.28][S.n], sees = B.ax + (Math.random() < wise ? 0 : B.bend * 3.4);
    let to = sees + rand(-0.6, 0.6); if (Math.random() < wrong) to = abs(to) < 1.6 ? pick([-4, 4]) : -to;
    k.dive = { to: clamp(to, -4.7, 4.7), high: clamp(B.ay + rand(-0.6, 0.6), 0.6, 3.8), wait: 0.15 + rand(0, 0.08), stay: abs(to) < 1.1 };
    phase('fly'); S.cam = 'fly'; mood('read'); roar(0.5);
  }
  const seg = (p, a, b) => { const abx = b.x - a.x, aby = b.y - a.y, h = clamp(((p.x - a.x) * abx + (p.y - a.y) * aby) / (abx * abx + aby * aby || 1), 0, 1); return Math.hypot(p.x - a.x - abx * h, p.y - a.y - aby * h); };
  function touches() { // measured on the model itself: what you see is what saves
    k.root.updateMatrixWorld(true); const at0 = (o, v, y = 0) => { v.set(0, y, 0); o.localToWorld(v).sub(base); return v; }, p = P.set(B.x, B.y, 0);
    const hips = at0(k.torso, Q[0], 0.35), neck = at0(k.torso, Q[1], 1.5); if (seg(p, hips, neck) < 0.98 + R) return 'body'; if (seg(p, at0(k.head, Q[2], 0.3), neck) < 0.4 + R) return 'face';
    for (const { a, glove } of k.arms) if (seg(p, at0(a, Q[2]), at0(glove, Q[3], -0.35)) < 0.36 + R) return 'glove';
    for (const l of k.legs) if (seg(p, at0(l, Q[2]), at0(l, Q[3], -1)) < 0.3 + R) return 'leg';
    return '';
  }
  function result(res, how) {
    S.res = res; S.how = how; S.marks.push(res); phase('after'); const at1 = V(B.x, B.y, B.z);
    if (res === 'goal') {
      S.goals++; S.cam = 'net'; mood(pick(['cry', 'thump', 'blame'])); toast(B.ay > 2.9 && abs(B.ax) > 3 ? 'TOP BINS' : pick(SCORED.slice(0, 3)), 1.5); roar(1); setSlow(0.75, 0.28); sfx.disco(); G.camShake = max(G.camShake, 0.5);
      for (const s of [-1, 1]) burst(V(s * 7, 0.5, LINE + 1), { count: 40, color: [0xffe27a, 0xff5a8a, 0x3aa0e0, 0x7ad860], speed: 5, up: 9, gravity: -7, drag: 0.8, size: 0.1, life: 2.2 });
    } else if (res === 'save') {
      S.cam = 'keeper'; sfx.groan(); toast(how === 'face' ? 'SAVED WITH HIS FACE' : pick(SAVED), 1.5); sfx.kick(); sfx.splat(); hitstop(0.12); impactStar(at1, 0.9, 0xbff8ff); G.camShake = max(G.camShake, 0.6); burst(at1, { count: 12, color: [0xffffff, KIT], speed: 5, up: 2, size: 0.08, life: 0.5 }); roar(0.55); k.next = pick(['flex', 'dance']);
      B.vx = (B.x - k.x) * 1.4 + rand(-2, 2); B.vy = rand(4, 7); B.vz = rand(5, 9);
    } else {
      S.cam = 'miss'; sfx.groan(); if (how === 'post') { toast('OFF THE POST', 1.5); sfx.bell(); sfx.parry(); sfx.crunch(); hitstop(0.1); sparks(at1, 16); G.camShake = 0.7; B.vz = 9; B.vx = -sign(B.x) * rand(1, 4); B.vy = 3; } else toast(pick(WIDE), 1.5); sfx.scream(); k.next = 'dance'; roar(0.3);
    }
    if (k.mood !== 'dive' && res !== 'goal') mood(k.next); ground.screen.show(res === 'goal' ? 'TINY IS UPSET' : res === 'save' ? 'TINY IS PLEASED' : 'OH DEAR', res === 'goal' ? 'GOAL!' : res === 'save' ? 'SAVED' : 'MISSED', res === 'goal' ? '#7ad860' : '#ff6a4a');
  }
  function flight(dt) {
    if (S.phase === 'fly') {
      const pz = B.z, px = B.x, py = B.y; B.u += dt / B.T; path(B.u, B.ax, B.ay, B.bend, B.pow, P); B.x = P.x; B.y = max(R, P.y); B.z = P.z; if (dt > 0.0001) { B.vx = (B.x - px) / dt; B.vy = (B.y - py) / dt; B.vz = (B.z - pz) / dt; }
      if ((B.tail -= dt) < 0) { B.tail = 0.012; burst(V(B.x, B.y, B.z + 0.2), { count: 1, color: B.pow > 0.75 ? [0xffb040] : [0xffffff], glowy: true, speed: 0.15, up: 0, gravity: 0, size: 0.1, life: 0.28 }); }
      if (B.z < LINE + 1.0 && B.z > LINE - 0.35) { const how = touches(); if (how) return result('save', how); }
      if (B.z <= LINE) {
        const gx = abs(B.x), post = (abs(gx - HALF) < 0.13 + R * 0.7 && B.y < HIGH + 0.2) || (abs(B.y - HIGH) < 0.13 + R * 0.7 && gx < HALF);
        if (post) return result('miss', 'post'); if (gx < HALF && B.y < HIGH) result('goal'); else result('miss');
      }
      return;
    }
    if (S.phase !== 'after' && S.phase !== 'end') return;
    B.vy -= 14 * dt; B.x += B.vx * dt; B.y += B.vy * dt; B.z += B.vz * dt;
    if (B.y < R) { B.y = R; B.vy = abs(B.vy) > 1 ? abs(B.vy) * 0.5 : 0; B.vx *= 0.85; B.vz *= 0.85; } if (B.y <= R + 0.01) { B.vx *= Math.exp(-0.9 * dt); B.vz *= Math.exp(-0.9 * dt); }
    if (S.res === 'goal') { // caught in the net
      if (B.z < LINE - DEEP && !S.netted) { S.netted = true; S.bx = B.x; S.by = B.y; S.bt = 0; S.bulge = 0.9 + B.pow * 1.1; sfx.splash(); sfx.dash(); G.camShake = max(G.camShake, 0.4); }
      if (B.z < LINE - DEEP - 0.1) { const out = LINE - DEEP - (S.bt < 0.5 ? S.bulge * Math.exp(-S.bt * 3.4) : 0); if (B.z < out) { B.z = out; B.vz *= Math.exp(-14 * dt); B.vx *= Math.exp(-9 * dt); if (S.bt > 0.16) B.vz = 1.5; } }
      B.x = clamp(B.x, -HALF + R, HALF - R); B.y = min(B.y, HIGH - R);
    } else if (B.z < LINE - 6.3 && B.z > LINE - 7 && B.y < 1.3) { B.vz = 4; } // off the boards
  }
  function net(dt) {
    S.bt += dt; if (S.bt > 3) return; const p = ground.net.geometry.attributes.position, a = S.bulge * min(1, S.bt * 16) * Math.exp(-S.bt * 2.6) * cos(max(0, S.bt - 0.1) * 9);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) + HIGH / 2, d = (x - S.bx) ** 2 + (y - S.by) ** 2, edge = min(1, (HALF - abs(x)) * 1.6) * min(1, (HIGH - y) * 1.6); p.setZ(i, edge * (-a * Math.exp(-d / 2.2) - 0.12 * a * sin(Math.sqrt(d) * 3 - S.bt * 14)) || 0); } p.needsUpdate = true;
  }

  // ---- Tiny's inner life ----
  function keeper(dt) {
    k.t += dt; const t = k.t, w = { l: 0.4, r: 0.4, lf: 0.25, rf: 0.25, e: 0.35, sq: 0, mouth: 0.4, brow: 0.3, crouch: 0, hop: 0, fwd: 0.06, spread: 0.1 }; let quick = 12, lookX = clamp((S.ax - k.x) * 0.12, -0.5, 0.5);
    const beat = 4.5 + S.n * 1.4;
    switch (k.mood) {
      case 'wait': { // hops from foot to foot, and gets sillier each time
        const amp = [0.7, 1.2, 1.6][S.n] ?? 1, b = sin(S.all * beat * 0.5); k.x = damp(k.x, b * amp, 6, dt); w.hop = abs(sin(S.all * beat)) * 0.16; w.crouch = 0.12; w.l = 0.9 + sin(S.all * beat) * 0.2; w.r = 0.9 - sin(S.all * beat) * 0.2; w.e = 0.5; w.lf = w.rf = 0.5; w.fwd = 0.16; w.spread = 0.2; w.brow = 0.45;
        if (S.n && S.charging) { const j = abs(sin(S.all * 9)); w.l = w.r = 0.7 + j * 2; w.hop = j * 0.4; w.spread = 0.1 + j * 0.3; w.mouth = 1.6; w.e = 0.1; } // trying to put you off
        break; }
      case 'read': {
        const d = k.dive; w.crouch = 0.35; w.sq = -0.08; w.mouth = 1.3; w.l = w.r = 0.7; quick = 20; lookX = clamp(d.to, -1, 1) * 0.5;
        if (t > d.wait) { mood('dive'); k.dir = d.stay ? 0 : sign(d.to - k.x); const go = d.to - k.x, reach = d.stay ? 0 : max(0, abs(go) - 2.35); k.vx = k.dir * (2.6 + reach * 2.9); k.vy = d.stay ? 5 : 3 + max(0, d.high - 1) * 1.55; k.tilt = d.stay ? 0 : -k.dir * clamp(1.52 - (d.high - 0.8) * 0.2, 0.9, 1.5) * clamp(abs(go) / 3, 0.4, 1); sfx.jump(); }
        break; }
      case 'dive': {
        quick = 30; const air = k.y > 0 || k.vy > 0; k.x = clamp(k.x + k.vx * dt, -4.4, 4.4); w.mouth = 2; w.e = 0; w.spread = 0.25;
        if (k.dir) { w.l = w.r = 2.85; w.lf = w.rf = 0.1; k.a = damp(k.a, k.tilt, 9, dt); } else { w.l = w.r = 2.0 + sin(t * 30) * 0.2; w.spread = 0.5; }
        k.vy -= 15 * dt; k.y += k.vy * dt; const floor = -abs(sin(k.a)) * 0.78;
        if (k.y < floor) { k.y = floor; k.vx *= Math.exp(-9 * dt); if (air && !k.did && k.vy < -1) { k.did = true; if (k.dir) { sfx.boom(); G.camShake = max(G.camShake, 0.65); for (let i = -2; i <= 2; i++) dust(V(k.x + i * 0.9, 0.1, k.z + 0.5), 5, 0x9fb870, 2, 0.35); ground.fans.cheer(0.8); } else sfx.land(); } k.vy = 0; if (S.phase !== 'fly' && t > 0.95 && S.res !== 'goal') mood(k.next); }
        break; }
      // sorry for himself: these start wherever he landed
      case 'cry': k.up = true; w.l = w.r = 1.5 + sin(t * 8) * 0.12; w.lf = w.rf = 1.1; w.e = 2.0; w.crouch = 0.95; w.mouth = 2.2 + sin(t * 20) * 0.4; w.brow = -0.7; w.fwd = 0.2; lookX = 0; if (t > 0.45 && Math.random() < dt * 46) for (const s of [-1, 1]) burst(V(k.x + s * 0.3, 2.2, k.z + 0.6), { count: 1, color: 0x8fd8ff, speed: 1.4, up: 4, gravity: -13, size: 0.11, life: 1 }); if (!k.did && t > 0.5) { k.did = true; sfx.squeak(); } break;
      case 'thump': k.up = true; { const b = abs(sin(t * 8)); w.crouch = 0.9; w.fwd = 0.75; w.l = w.r = 0.5; w.lf = w.rf = 0.6 + b * 1.9; w.e = 0.3; w.mouth = 2; w.brow = 0.8; const n = Math.floor(t * 8 / PI); if (t > 0.45 && n !== k.n) { k.n = n; sfx.thud(); G.camShake = max(G.camShake, 0.4); dust(V(k.x, 0.1, k.z + 1.2), 6, 0x9fb870); ground.fans.cheer(0.9); } } break;
      case 'blame': k.up = true; w.rf = 1.0 + sin(t * 9) * 0.25; w.r = 0.1; w.e = 0.05; w.l = 0.9; w.lf = -0.3; w.brow = 0.8; w.mouth = 1 + abs(sin(t * 14)); w.fwd = 0.35; lookX = sin(t * 5) * 0.5; break; // it was the grass
      case 'flex': k.up = true; w.l = w.r = 1.65; w.e = 2.2; w.lf = w.rf = 0; w.sq = sin(t * 9) * 0.05; w.mouth = 1.4; w.brow = 0.2; w.spread = 0.25; lookX = sin(t * 4) * 0.4; break;
      case 'dance': k.up = true; { const b = sin(t * 9); w.l = 1.6 + b * 1.2; w.r = 1.6 - b * 1.2; w.hop = abs(b) * 0.35; w.e = 0.3; w.mouth = 1.6; w.brow = -0.2; k.x += cos(t * 4.5) * dt * 1.8; w.spread = 0.1 + abs(b) * 0.25; } break;
    }
    if (k.mood !== 'read' && k.mood !== 'dive') { k.a = damp(k.a, k.mood === 'dance' ? sin(t * 9) * 0.12 : 0, 7, dt); k.y = damp(k.y, 0, 9, dt); }
    const q = k.pose, e = 1 - Math.exp(-quick * dt); for (const n in w) q[n] += (w[n] - q[n]) * e;
    const sit = q.crouch; k.root.position.set(k.x, k.y + q.hop - sit * 0.75, k.z); k.lean.rotation.set(0, 0, k.a); k.body.scale.set(1 - q.sq, 1 + q.sq, 1 - q.sq);
    k.torso.rotation.x = q.fwd; k.torso.position.y = 1.2 + sin(S.all * 5) * 0.015;
    k.legs.forEach((l, i) => { const s = i ? 1 : -1; l.rotation.set(-min(1.45, sit * 1.6), 0, s * (q.spread + sit * 0.2)); });
    k.arms.forEach(({ a, e }, i) => { const s = i ? 1 : -1; a.rotation.set(-(i ? q.rf : q.lf), 0, s * (i ? q.r : q.l)); e.rotation.set(-q.e * 0.7, 0, s * q.e * (k.mood === 'flex' ? 1 : -0.25)); });
    k.look = damp(k.look, lookX, 8, dt); k.head.rotation.set(-q.fwd * 0.6, k.look, 0); k.eyes.forEach(({ p }) => { p.position.x = k.look * 0.07; p.position.y = B.live ? 0.01 : -0.015; }); k.brows.forEach((b, i) => { b.rotation.z = (i ? 1 : -1) * q.brow; b.position.y = 0.5 + max(0, q.mouth - 1) * 0.03; }); k.mouth.scale.set(1, max(0.25, q.mouth) * 0.7, 1);
  }

  // ---- you ----
  function kicker(dt) {
    const w = me.pose.w; me.pose.clear(); let spd = 0, quick = 16, yaw = me.yaw; Object.assign(w, { aLx: 0.25, aRx: 0.25, aLz: -0.2, aRz: 0.2, eL: 0.6, eR: 0.6 });
    if (S.phase === 'aim') { if (S.charging) Object.assign(w, { rx: 0.12 + S.pow * 0.12, lR: -0.5 - S.pow * 0.5, aLz: -0.8, aRz: 0.8, sq: sin(S.all * 40) * 0.012 * S.pow }); yaw = -0.5; }
    else if (S.phase === 'run') { const u = min(1, S.t / 0.3); me.x = -1.5 + u * 1.12; me.z = 2.1 - u * 1.65; spd = 6; Object.assign(w, { aLz: -0.7, aRz: 0.7 }); if (u >= 1) { spd = 0; quick = 40; Object.assign(w, { lR: -0.9, rx: 0.1 }); } }
    else if (S.phase === 'fly' || (S.phase === 'after' && S.t < 0.25)) { quick = 34; Object.assign(w, { rx: 0.42, lR: 1.5, kick: 0.9, ry: -0.3, aLz: -1.4, aRz: 1.2, aLx: 0.5, aRx: -0.4 }); }
    else if (S.phase === 'after' || S.phase === 'end') {
      const good = S.phase === 'end' ? S.goals >= NEED : S.res === 'goal', t = S.t;
      if (good) { me.vy -= 22 * dt; me.y += me.vy * dt; if (me.y <= 0) { me.y = 0; me.vy = 6.5; me.turn = me.turn > 5 ? 0 : me.turn; } me.turn += dt * 6; yaw = PI + sin(t * 5) * 0.5; Object.assign(w, { aLz: -2.5, aRz: 2.5, aLx: 0.2, aRx: 0.2, eL: 0.3, eR: 0.3, lz: me.y * 0.5, rx: 0.1 }); }
      else { yaw = -0.3; Object.assign(w, { aLx: 2.7, aRx: 2.7, aLz: 0.35, aRz: -0.35, eL: 1.7, eR: 1.7, rx: 0.15, y: -0.06, rz: sin(t * 9) * 0.05 }); me.y = 0; }
    }
    me.yaw = damp(me.yaw, yaw, 10, dt); me.pose.apply(dt, { spd, air: me.y > 0.05, quick }); const r = me.rig.root; r.position.set(me.x, me.y, me.z); r.rotation.y = me.yaw;
  }

  function view(real) {
    const c = G.camera; let q = 5, fov = 34; const cut = S.cam !== S.shot; const u = S.t;
    switch (S.cam) {
      case 'intro': cp.set(k.x - 1.4 + u * 0.7, 0.55 + u * 0.2, LINE + 5.2); cl.set(k.x + 0.1, 3.1, LINE); fov = 54; break;
      case 'aim': cp.set(1.0 + S.ax * 0.06, 2.55, 9.2); cl.set(0.1 + S.ax * 0.05, 2.25, LINE); fov = 33 - S.pow * 2.5; q = 6; break;
      case 'fly': cp.set(1.9 + B.x * 0.2, 2.5, 9.2 + B.z * 0.45); cl.set(B.x * 0.45, 2.1 + B.y * 0.15, LINE); fov = 36; q = 7; break;
      case 'net': // from behind the net, then round to the front for the sulking
        if (u < 0.78) { cp.set(clamp(B.x * 0.55, -3, 3), 1.7, LINE - DEEP - 3.6); cl.set(B.x * 0.75, 1.75, LINE + 1); fov = 66; } else { cp.set(k.x * 0.5 + 1.8, 1.1 + u * 0.15, LINE + 7.4); cl.set(k.x * 0.8, 2.7, LINE); fov = 48; } break;
      case 'keeper': cp.set(k.x * 0.7 + 1.2, 1.6, LINE + 8.6 - u * 0.5); cl.set(k.x * 0.85, 2.75, LINE); fov = 47; break;
      case 'miss': cp.set(0.6, 2.4, 2 - u * 0.4); cl.set(B.x * 0.2, 2.6, LINE); fov = 44; break;
      case 'end': cp.set(me.x + 1.7 - u * 0.5, 1.15, me.z - 4.6); cl.set(me.x - 0.1, 1.65 + me.y * 0.3, me.z); fov = 48; q = 4; break;
      case 'lost': cp.set(k.x + 1.4, 1.3, LINE + 7.2); cl.set(k.x, 3.1, LINE); fov = 54; break;
    }
    if (S.cam === 'net' && u >= 0.78 && !S.round) { S.round = true; S.hard = true; }
    cp.add(base); cl.add(base); const jump = cut && ['net', 'aim', 'end', 'lost', 'intro'].includes(S.cam) || S.hard; S.shot = S.cam; S.hard = false;
    const e = jump ? 1 : 1 - Math.exp(-q * real); if (jump) eye.copy(cp); eye.lerp(cp, e); cam.lerp(cl, e); if (jump) c.fov = fov; c.fov += (fov - c.fov) * e;
    const j = min(1.2, G.camShake) ** 2 * 0.22; c.position.copy(eye); c.up.set(0, 1, 0); c.lookAt(cam); c.position.x += rand(-j, j); c.position.y += rand(-j, j); c.rotateZ(rand(-j, j) * 0.1); c.updateProjectionMatrix();
  }
  const cam = new THREE.Vector3(0, 2, LINE).add(base);

  game.update = (dt, camera, real) => {
    S.t += dt; S.all += dt; C.timer -= dt; if (C.timer <= 0 && C.combo) { C.combo = 0; C.mult = 1; }
    if (S.phase === 'intro') { if (S.t > 2 || (S.t > 0.4 && (ctx.pressed(' ') || ctx.pressed('Enter')))) { ctx.pressed(' '); setUp(); toast('BEST OF THREE', 1); } }
    else if (S.phase === 'aim') {
      const h = (ctx.held('ArrowRight') ? 1 : 0) - (ctx.held('ArrowLeft') ? 1 : 0), v = (ctx.held('ArrowUp') ? 1 : 0) - (ctx.held('ArrowDown') ? 1 : 0), left = THINK - S.t;
      if (S.charging) { // left and right now bend it
        S.pow += S.up * dt * 0.95; if (S.pow >= 1) { S.pow = 1; S.up = -1; } if (S.pow < 0.05 && S.up < 0) S.up = 1; S.bend = clamp(S.bend + h * dt * 2.2, -1, 1);
        if (!ctx.held(' ') || left < -1.5) { S.charging = false; phase('run'); sfx.dash(); }
      } else { S.ax = clamp(S.ax + h * dt * 6.4, -5.7, 5.7); S.ay = clamp(S.ay + v * dt * 4.4, 0.35, 4.3); if ((ctx.held(' ') || ctx.pressed(' ')) && S.t > 0.25) { S.charging = true; S.pow = 0.05; S.up = 1; } else if (left < 0) { S.pow = 0.45; phase('run'); toast('YOU TOOK TOO LONG', 0.9); sfx.siren(); } }
    } else if (S.phase === 'run') { if (S.t > 0.36) shoot(); }
    else if (S.phase === 'after') {
      if (S.res === 'goal' && S.t > 0.3 && Math.random() < dt * 14) burst(V(rand(-8, 8), 7, LINE + rand(0, 6)), { count: 6, color: [0xffe27a, 0xff5a8a, 0x3aa0e0, 0x7ad860], speed: 2, up: 0, gravity: -4, drag: 1.5, size: 0.08, life: 2 });
      if (S.t > 2.5) {
        S.n++; S.netted = S.round = false; ground.screen.show(`KICK ${S.n + 1} OF ${KICKS}`, `${S.goals} - ${S.n - S.goals}`); const over = S.goals >= NEED && S.n >= KICKS || S.n >= KICKS || S.n - S.goals > KICKS - NEED;
        if (!over) setUp(); else { const won = S.goals >= NEED; phase('end'); sfx.whistle(3); S.cam = won ? 'end' : 'lost'; mood(won ? 'cry' : 'dance'); toast(won ? (S.goals === KICKS ? 'PERFECT' : 'YOU WIN') : 'TINY WINS', 1.8); ground.screen.show('FULL TIME', won ? 'YOU!' : 'TINY'); roar(1); if (won) sfx.jingle(); else sfx.death(); }
      }
    } else if (S.phase === 'end' && S.t > 2.4) { const won = S.goals >= NEED; game.done = { won, points: won ? (S.goals === KICKS ? 2500 : 1600) : S.goals * 300, coins: won ? S.goals * 3 + (S.goals === KICKS ? 1 : 0) : S.goals, text: won ? (S.goals === KICKS ? 'TINY HAS RETIRED' : 'TINY NEEDS A HUG') : 'TINY SAVED THE DAY' }; }
    keeper(dt); flight(dt); net(dt); kicker(dt); ground.fans.tick(dt, S.phase === 'aim' ? 0.12 + S.pow * 0.2 : 0.2);
    // rolls the way it is going, or spins on the spot when bent
    orb.position.set(B.x, B.y, B.z); if (B.live) { orb.rotation.x += B.vz * dt / R * 0.35; orb.rotation.y += (B.bend ?? 0) * dt * 14; }
    const aim = S.phase === 'aim'; mark.visible = dots.visible = aim;
    if (aim) {
      const z = 1 + sin(S.all * 8) * 0.08 - S.pow * 0.25; mark.position.set(S.ax, S.ay, LINE + 0.05); mark.scale.setScalar(z * 1.25); markMat.color.set(S.pow > 0.9 ? 0xff4a2a : S.pow > 0.6 ? 0x7ae05a : 0xffd23a);
      for (let i = 0; i < 15; i++) { const u = (i + 1 + (S.all * 1.6 % 1)) / 16.5; path(u, S.ax, S.ay, S.bend * 1.5, S.pow, P); const s = 0.75 + u * 1.2; M4.makeScale(s, s, s).setPosition(P); dots.setMatrixAt(i, M4); } dots.instanceMatrix.needsUpdate = true;
    }
    const pip = i => { const r = S.marks[i], c = r === 'goal' ? '#7ac043' : r ? '#e2483a' : '#fff3'; return `<i style="display:inline-block;width:22px;height:22px;border-radius:50%;background:${c};box-shadow:0 0 0 ${i === S.n && S.phase !== 'end' ? '3px #ffc62e' : '2px #0006'};margin:0 6px;vertical-align:middle"></i>`; };
    const tip = !aim ? '&nbsp;' : S.charging ? (S.pow > 0.9 ? 'TOO HARD' : S.pow > 0.6 ? 'NOW' : 'Left and Right to bend it') : `${max(0, Math.ceil(THINK - S.t))} seconds`;
    ctx.hud(`<div style="margin-top:6px">${[0, 1, 2].map(pip).join('')}</div><div style="margin-top:6px;font:400 18px 'Lilita One';color:${S.pow > 0.9 && aim ? '#ff8a6a' : S.pow > 0.6 && aim ? '#9be87a' : '#fff6dc'}">${tip}</div>`); ctx.bar(aim || S.phase === 'run' ? S.pow : 0);
    view(real);
  };
  game.dispose = () => { words.top = ''; dots.dispose(); root.remove(ground); const p = ground.net.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0); p.needsUpdate = true; };
  return game;
}

export default {
  id: 'penalty', title: 'SPOT KICK', color: 0x2f8a4a, sky: { top: 0x2f78cc, bot: 0xcfe6f2, near: 60, far: 170 },
  goal: 'Score at least two of your three kicks against Tiny, the goalkeeper.',
  controls: [['Arrows', 'aim'], ['Space', 'hold for power, and let go to shoot'], ['← →', 'bend the ball while you hold Space']],
  warm() {
    ground ??= buildGround(); G.renderer.initTexture(ground.screen.map); const g = new THREE.Group(), dots = new THREE.InstancedMesh(DOT, dotMat, 1); g.add(ground, tiny().root, cloneVariant('penalty ball', 1, ballModel), new THREE.Mesh(MARK, markMat), dots); return g;
  },
  create,
};
