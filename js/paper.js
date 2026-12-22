import * as THREE from 'three';
import { G, LANE, rand, laneOf } from './game.js';

// Loose sheets of paper all over the office. They lie about until something goes past, then flap up and settle again.
const N = 170, LEFT = 24, AHEAD = 44, BEHIND = 9;
let mesh = null, next = 0;
const sheets = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
const inOffice = z => !!G.world.lane(laneOf(z))?.theme.boss;

function build() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 176; const k = c.getContext('2d');
  k.fillStyle = '#f7f5ec'; k.fillRect(0, 0, 128, 176); k.fillStyle = '#3f5563'; k.fillRect(14, 14, 58, 11); k.fillStyle = '#9ea6a8';
  for (let i = 0; i < 10; i++) k.fillRect(14, 38 + i * 11, i % 4 === 3 ? 52 : 98, 4);
  k.strokeStyle = '#c23238'; k.lineWidth = 4; k.strokeRect(74, 148, 40, 17);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.PlaneGeometry(0.36, 0.5, 1, 4).rotateX(-Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, (p.getZ(i) * 2) ** 2 * 0.09); // curled at the ends
  g.computeVertexNormals();
  mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, side: THREE.DoubleSide }), N);
  mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < N; i++) sheets.push({ x: 0, y: 0, z: 1e6, vx: 0, vy: 0, vz: 0, rx: 0, ry: rand(0, 6), rz: 0, beat: rand(0, 6), up: false, on: false });
}
export function paperMesh() { if (!mesh) build(); return mesh; }

function drop(s, z, fall) {
  s.x = G.player.pos.x + rand(-LEFT, LEFT); s.z = z; s.on = inOffice(z); s.up = fall; s.y = fall ? rand(4, 7) : 0;
  s.vx = s.vz = 0; s.vy = -0.5; s.rx = s.rz = 0; s.ry = rand(0, 6);
}
function flick(s, vx, vy, vz) { s.up = true; s.vx = vx; s.vy = vy; s.vz = vz; }
// a sheet comes out of something (a photocopier, a filing cabinet)
export function spit(x, y, z, vx, vy, vz) {
  if (!mesh?.visible) return;
  const s = sheets[next = (next + 1) % N]; s.on = true; s.x = x; s.y = y; s.z = z; flick(s, vx, vy, vz);
}

export function updatePaper(dt) {
  const p = G.player, here = laneOf(p.pos.z);
  if (!mesh) build();
  const any = !G.mission && !!(G.world.theme(here).boss || G.world.theme(here + 20).boss || G.world.theme(here - 4).boss);
  if (!any) { mesh.visible = false; return; }
  if (!mesh.visible || !mesh.parent) { mesh.visible = true; if (!mesh.parent) G.scene.add(mesh); for (const s of sheets) drop(s, p.pos.z + rand(-AHEAD, BEHIND), false); }
  const run = Math.hypot(p.vel.x, p.vel.z);
  for (let i = 0; i < N; i++) {
    const s = sheets[i];
    if (s.z > p.pos.z + BEHIND) drop(s, p.pos.z - rand(AHEAD - 12, AHEAD), false);
    else if (s.z < p.pos.z - AHEAD - 4) drop(s, p.pos.z + rand(2, BEHIND - 1), false);
    else if (!s.on && Math.random() < dt) drop(s, p.pos.z - rand(16, AHEAD), false);
    if (s.x > p.pos.x + LEFT) s.x -= LEFT * 2; else if (s.x < p.pos.x - LEFT) s.x += LEFT * 2;
    if (s.on) {
      if (!s.up || s.y < 1) {
        const l = G.world.lane(laneOf(s.z));
        if (l?.lethal) for (const m of l.movers) if (m.v > 1 && Math.abs(m.x - s.x) < m.w / 2 + 0.25) { flick(s, l.dir * m.v * rand(0.3, 0.8), rand(1.6, 3.6), rand(-1.8, 1.8)); break; }
        if (run > 4 && !p.dead && p.pos.y < 0.8 && Math.abs(s.x - p.pos.x) < 0.7 && Math.abs(s.z - p.pos.z) < 0.7) flick(s, p.vel.x * 0.35 + rand(-1.5, 1.5), rand(1.2, 2.6), p.vel.z * 0.2 + rand(-1, 1));
      }
      if (s.up) { // falls like paper: slowly, sliding from side to side
        s.beat += dt * 3.4; s.vy = Math.max(-1.05, s.vy - 7 * dt); const drag = Math.exp(-1.6 * dt); s.vx *= drag; s.vz *= drag;
        s.x += (s.vx + Math.sin(s.beat) * 0.8) * dt; s.z += (s.vz + Math.cos(s.beat * 0.7) * 0.3) * dt; s.y += s.vy * dt;
        s.rx = Math.sin(s.beat * 1.3) * 0.7; s.rz = Math.sin(s.beat) * 0.8; s.ry += dt * 1.2;
        if (s.y <= 0) { s.y = 0; s.up = false; }
      } else { const k = Math.exp(-9 * dt); s.rx *= k; s.rz *= k; }
      if (!s.up && Math.random() < dt * 0.012) drop(s, p.pos.z - rand(4, AHEAD - 8), true); // now and then one comes down from the ceiling
    }
    M.compose(P.set(s.x, s.y + 0.03 + (i % 9) * 0.002, s.z), Q.setFromEuler(E.set(s.rx, s.ry, s.rz)), S.setScalar(s.on ? 1 : 0)); mesh.setMatrixAt(i, M);
  }
  mesh.instanceMatrix.needsUpdate = true;
}
