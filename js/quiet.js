import * as THREE from 'three';
import { rand, HALF_W } from './game.js';
import { cover, tree } from './scenery.js';
import { shape } from './bake.js';

// The way to the bench (bench.js). Nothing says it is there. A country road first, then less and less traffic,
// then a wide stretch of grass where nothing is chasing you.
export const BENCH = 1000;                      // the lane the bench is on
export const QUIET_FROM = BENCH - 8, QUIET_TO = BENCH + 42, THIN = 15; // where it is quiet, and how many lanes the traffic takes to thin out
const LEAD = 45;                                // the world just before it is always a plain road, and this is the longest it gets

const TUFTS = [0xd9a23c, 0xe8d9b0, 0xb0608a].map(color => new THREE.MeshStandardMaterial({ color, roughness: 0.9 })), STALK = new THREE.MeshStandardMaterial({ color: 0x8a8a3c, roughness: 0.95 });
const BLADE = [0x7d9440, 0x94a24c, 0x6b8438].map(color => new THREE.MeshStandardMaterial({ color, roughness: 0.95 }));
function blades(lane) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), at = new THREE.Vector3(), size = new THREE.Vector3(), n = 700, g = new THREE.InstancedMesh(shape('Cone', 0.013, 0.3, 3), BLADE[Math.abs(lane.i) % 3], n); let cx = 0, cz = 0;
  for (let i = 0; i < n; i++) { if (i % 7 === 0) { cx = rand(-HALF_W - 5, HALF_W + 5); cz = rand(-0.95, 0.95); } const h = rand(0.4, 1.15); g.setMatrixAt(i, m.compose(at.set(cx + rand(-0.12, 0.12), 0.14 * h, cz + rand(-0.12, 0.12)), q.setFromEuler(e.set(rand(-0.35, 0.35), rand(0, 6), rand(-0.35, 0.35))), size.set(1, h, 1))); }
  g.castShadow = g.receiveShadow = true; g.frustumCulled = false; lane.group.add(g);
}
function build(lane) {
  lane.quiet = true; if (Math.abs(lane.i - BENCH + 1) > 3) lane.group.add(cover('country')); else blades(lane); // the usual ground cover isn't made to be looked at from this close
  // seed heads and a few flowers, taller than the lawn
  const m = new THREE.Matrix4(), n = 90, stalks = new THREE.InstancedMesh(shape('Cylinder', 0.006, 0.011, 0.6, 4), STALK, n), heads = new THREE.InstancedMesh(shape('Sphere', 0.03, 7, 6), TUFTS[Math.abs(lane.i) % 3], n); let cx = 0;
  for (let i = 0; i < n; i++) { if (i % 6 === 0) cx = rand(-HALF_W - 25, HALF_W + 25); const x = cx + rand(-0.9, 0.9), z = rand(-0.95, 0.95), h = rand(0.45, 1.05); /* they grow in patches */ stalks.setMatrixAt(i, m.makeScale(1, h, 1).setPosition(x, 0.3 * h, z)); heads.setMatrixAt(i, m.makeScale(1, 2.1, 1).setPosition(x, 0.6 * h, z)); }
  stalks.castShadow = heads.castShadow = true; stalks.frustumCulled = heads.frustumCulled = false; lane.group.add(stalks, heads);
  for (const s of [-1, 1]) if (Math.random() < 0.4) { const t = tree('country'); t.position.set(s * rand(HALF_W + 8, HALF_W + 50), 0, 0); lane.group.add(t); }
}
export const QUIET = { name: 'SOMEWHERE QUIET', quiet: true, track: 'RIVER', len: QUIET_TO - QUIET_FROM, skyTop: 0x4a5a94, skyBot: 0xffb074, ground: 0x6d8a3c, tex: 'grass', hazard: {}, groundRatio: 1, decor: 'quiet', kit: { build, tick() {} } };

// which world comes next. Everything is shuffled except this
export function nextSegment(start, n, draw, plain) {
  if (start >= QUIET_FROM && start < QUIET_TO) return { start, end: QUIET_TO, theme: QUIET, t: plain, n };
  if (start >= QUIET_FROM - LEAD && start < QUIET_FROM) return { start, end: QUIET_FROM, t: plain, n };
  return { start, t: draw(), n };
}
const thinness = i => (i < QUIET_FROM - THIN || i >= QUIET_FROM ? 0 : (i - QUIET_FROM + THIN + 1) / (THIN + 1));
export const thinType = (i, type) => { const k = thinness(i); return !k || type === 'ground' ? type : Math.random() < k * 0.75 ? 'ground' : 'road'; }; // no rivers: with fewer logs there would be no way over
export function thinLane(lane) {
  const k = thinness(lane.i); if (!k) return;
  // a road that became grass gets trees and hedges like any other, so they thin out too, or there would be a wood in the way
  for (const o of [...lane.obstacles]) if (o.obj && Math.random() < 0.35 + k * 0.6) {
    o.obj.removeFromParent(); for (const list of [lane.obstacles, lane.tall, lane.props]) for (let i = list.length; i--;) if (list[i] === o || list[i].obj === o.obj || list[i].obstacle === o) list.splice(i, 1);
  }
  for (const m of [...lane.movers]) if (Math.random() < k) { lane.group.remove(m.mesh); lane.movers.splice(lane.movers.indexOf(m), 1); } else { m.cruise *= 1 - k * 0.45; m.v = m.cruise; }
  lane.target = lane.movers.length;
}
