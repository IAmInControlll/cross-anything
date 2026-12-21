import { G, pick, rand } from './game.js';
import { burst } from './fx.js';

// What you do with yourself when nobody is pressing anything, and the knee slide after a goal.
const { sin, max, min, exp, atan2, cos } = Math;
const to = (j, w, x, y, z) => { if (!j) return; j.rotation.x += (x - j.rotation.x) * w; j.rotation.y += (y - j.rotation.y) * w; j.rotation.z += (z - j.rotation.z) * w; };
const arm = (r, s, w, [x, y, z, e]) => { to(r[s < 0 ? 'armL' : 'armR'], w, x, y, z); to(r[s < 0 ? 'elbowL' : 'elbowR'], w, e, 0, 0); };
const BITS = {
  stretch: { t: 2.8, go(r, w, t) { arm(r, -1, w, [0.1, 0, -2.75, 0.2]); arm(r, 1, w, [0.1, 0, 2.75, 0.2]); r.model.rotation.x += 0.12 * w; r.model.rotation.z += sin(t * 2.6) * 0.16 * w; r.head.rotation.x += 0.25 * w; } },
  collar: { t: 2.6, go(r, w, t) { const p = sin(t * 9) * 0.07; arm(r, -1, w, [1.0 + p, 0, 0.42, 1.75]); arm(r, 1, w, [1.0 - p, 0, -0.42, 1.75]); r.head.rotation.x += (0.14 + sin(t * 4) * 0.1) * w; r.head.rotation.z = sin(t * 3) * 0.16 * w; } },
  scratch: { t: 2.4, go(r, w, t) { arm(r, 1, w, [0.5, 0, 2.3, 1.5 + sin(t * 20) * 0.22]); r.head.rotation.z = -0.2 * w; r.head.rotation.y += 0.2 * w; } },
  watch: { t: 2.6, go(r, w, t) { arm(r, -1, w, [1.15, 0, 0.35, 1.25]); r.head.rotation.x -= 0.4 * w; r.head.rotation.y += (0.3 - r.head.rotation.y) * w; r.legR.rotation.x += max(0, sin(t * 11)) * 0.14 * w; } },
  chin: { t: 3, go(r, w, t) { arm(r, 1, w, [1.25, 0, -0.35, 1.9 + sin(t * 4) * 0.1]); arm(r, -1, w, [0.7, 0, 0.5, 1.2]); r.head.rotation.z = 0.14 * w; } },
  shake: { t: 2.2, go(r, w, t) { const k = sin(t * 24) * w; arm(r, -1, w, [0.3, 0, -0.5 + k * 0.2, 0.5]); arm(r, 1, w, [0.3, 0, 0.5 + k * 0.2, 0.5]); r.model.position.y += Math.abs(sin(t * 12)) * 0.05 * w; r.head.rotation.z = sin(t * 5) * 0.22 * w; } },
};
// Runs inside player.animate, before poses are blended.
export function idle(p, r, dt, still) {
  if (p.slide) return slidePose(p, r, dt);
  p.stillT = still ? (p.stillT ?? 0) + dt : 0;
  let want = 0;
  if (p.stillT > 1.2) {
    const s = sin(p.stillT * 0.9), k = min(1, p.stillT - 1.2); // weight from one foot to the other
    r.model.position.x += s * 0.045 * k; r.model.rotation.z -= s * 0.045 * k; r.legL.rotation.z += s * 0.05 * k; r.legR.rotation.z += s * 0.05 * k;
    if (p.stillT > 2 && G.eye) { const d = atan2(p.pos.x - G.eye.position.x, p.pos.z - G.eye.position.z) - p.yaw + 0.3; want = atan2(sin(d), cos(d)); } // turn round and see who's holding the keyboard
    if (!p.bit && p.stillT > (p.bitAt ?? 0)) { p.lastBit = pick(Object.keys(BITS).filter(b => b !== p.lastBit)); p.bit = { ...BITS[p.lastBit], at: 0 }; }
    if (p.bit) { const b = p.bit; b.at += dt; b.go(r, max(0, min(1, b.at * 4, (b.t - b.at) * 4)), b.at); if (b.at > b.t) { p.bit = null; p.bitAt = p.stillT + rand(1.2, 3); } }
  } else { if (p.bit) r.head.rotation.z = 0; p.bit = null; p.bitAt = rand(2.6, 3.6); }
  p.turned = (p.turned ?? 0) + (want - (p.turned ?? 0)) * (1 - exp(-(want ? 5 : 16) * dt));
}
function slidePose(p, r, dt) {
  const t = G.time, k = min(1, (p.slideT = (p.slideT ?? 0) + dt) * 5); p.turned = 0; p.stillT = 0;
  const shin = r.ankleL ? Math.abs(r.ankleL.position.y) : 0.15;
  r.model.rotation.set(0.3 * k + sin(t * 5) * 0.04, 0, sin(t * 7) * 0.07); r.model.position.y = -shin * 0.8 * k;
  for (const s of [-1, 1]) { const L = s < 0 ? 'L' : 'R'; r['leg' + L].rotation.set(-0.25 * k, 0, s * 0.22); if (r['knee' + L]) r['knee' + L].rotation.x = -1.75 * k; if (r['ankle' + L]) r['ankle' + L].rotation.x = -0.2; arm(r, s, k, [0.25, 0, s * (2.05 + sin(t * 10) * 0.18), 0.3]); }
  r.head.rotation.set(0.25, 0, 0);
  if (Math.random() < dt * 26) burst(p.pos.clone().setY(0.1), { count: 2, color: [0x4f8f3a, 0x6aa84a], speed: 3, up: 2.5, size: 0.08, life: 0.5 });
  if (Math.random() < dt * 9) burst(p.pos.clone().add({ x: rand(-6, 6), y: 5, z: rand(-7, 1) }), { count: 6, color: [0xffe27a, 0xff5a8a, 0x3aa0e0, 0xffffff], speed: 2, up: 0, gravity: 2, size: 0.09, life: 1.4 });
}
