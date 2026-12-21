// The sprint: chest up, one hand chopping up beside the face, the other flung straight back,
// heel kicked up behind, and the front foot slapping flat onto the floor.
// Each foot follows a path; the leg joints are solved from it, so a planted foot stays put while the body drives over it.
const { sin, cos, atan2, acos, min, max, sqrt, PI } = Math;
const clamp = (v, a, b) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k);
const STANCE = 0.29;     // share of the cycle a foot spends on the floor

// Swing phase, lift-off to touch-down: [forward (in strides), height (in leg lengths), foot pitch (toes up is positive)]
const SWING = [[-0.46, 0, -0.75], [-0.62, 0.02, -1.0], [-0.98, 0.5, -2.0], [-0.42, 0.66, -1.35], [0.4, 0.55, -0.15], [0.86, 0.24, 0.5], [0.52, 0.015, 0.42], [0.4, 0, 0.1]];
function swing(w) { // Catmull-Rom through the middle six
  const x = clamp(w, 0, 0.9999) * 5, i = Math.floor(x), t = x - i, [a, b, c, d] = [SWING[i], SWING[i + 1], SWING[i + 2], SWING[i + 3]];
  return [0, 1, 2].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t));
}

// read the skeleton once, while it's still standing at rest
export function measure(r) {
  if (r.run !== undefined || !r.kneeL) return r.run ??= null;
  const k = r.kneeL, t = -k.position.y, s = -r.ankleL.position.y, a = k.parent === r.legL ? 0 : k.parent.rotation.x, b = a + k.rotation.x;
  return r.run = { t, s, len: t + s, hipY: r.legL.position.y, hipZ: r.legL.position.z, flat: b + r.ankleL.rotation.x,
    sole: r.legL.position.y - t * cos(a) - s * cos(b), foot: 0.42 * (t + s), back: !!r.limbs?.back, winged: r.elbowL.rotation.x < 0 };
}

// radians of stride per second, quick enough that the planted foot matches the ground
export const cadence = (r, spd) => { const L = r.run?.len ?? 0.88; return min(22, 3.5 + spd * 1.55 * Math.pow(0.88 / L, 0.35)); };

// g: how much of the run to blend in, 0 to 1
export function sprint(r, { phase, spd, g, lean = 0.13, arms = true }) {
  const R = r.run, m = r.model; if (!R) return;
  const L = R.len, rate = cadence(r, spd), stride = clamp(spd * STANCE * 2 * PI / rate, 0.25 * L, 1.02 * L);
  const mid = PI * STANCE; // middle of the left foot's time on the floor
  m.rotation.x = -lean * g;
  m.position.y = (-0.045 - 0.075 * cos(2 * (phase - mid))) * L * g; // sinks onto each foot, floats between them
  const fwd = cos(phase + 0.45); // left leg forward
  m.rotation.y = fwd * 0.2 * g;
  m.rotation.z = cos(phase - mid) * 0.05 * g;
  const mx = m.rotation.x, hy = m.position.y + R.hipY * cos(mx) - R.hipZ * sin(mx), hf = -(R.hipY * sin(mx) + R.hipZ * cos(mx));
  for (const [hip, knee, ankle, off, side] of [[r.legL, r.kneeL, r.ankleL, 0, -1], [r.legR, r.kneeR, r.ankleR, PI, 1]]) {
    const u = (((phase + off) / (2 * PI)) % 1 + 1) % 1;
    let f, y, p;
    if (u < STANCE) { // heel lands, sole slaps down, rolls off the toes
      const w = u / STANCE; f = mix(0.52, -0.46, w) * stride; y = 0;
      p = w < 0.16 ? mix(0.42, 0, ease(w / 0.16)) : w > 0.55 ? -0.75 * ease((w - 0.55) / 0.45) : 0;
    } else { [f, y, p] = swing((u - STANCE) / (1 - STANCE)); f *= stride; y *= L; }
    // up on the toes the ankle rises and comes forward
    const lift = R.foot * max(0, sin(clamp(-p, 0, PI / 2)));
    y = max(y + R.sole, R.sole + lift); if (p < 0 && u < STANCE) f += R.foot * (1 - cos(p));
    const df = f + hf * 0.75 - hf, dy = y - hy, D = clamp(sqrt(df * df + dy * dy), Math.abs(R.t - R.s) + 0.02, L - 0.004);
    const to = atan2(df, -dy), A = acos(clamp((R.t * R.t + D * D - R.s * R.s) / (2 * R.t * D), -1, 1)), B = acos(clamp((R.s * R.s + D * D - R.t * R.t) / (2 * R.s * D), -1, 1)), way = R.back ? -1 : 1;
    const thigh = to + A * way, shin = to - B * way, tilt = knee.parent === hip ? 0 : knee.parent.rotation.x;
    hip.rotation.x = mix(hip.rotation.x, thigh - mx - tilt, g);
    hip.rotation.z = -side * 0.12 * g; // feet land nearer the middle
    knee.rotation.x = mix(knee.rotation.x, shin - thigh, g);
    ankle.rotation.x = mix(ankle.rotation.x, R.flat + p - shin, g);
  }
  if (!arms) return;
  for (const [arm, elbow, side] of [[r.armL, r.elbowL, -1], [r.armR, r.elbowR, 1]]) {
    const e = 0.5 + 0.5 * sin(clamp(fwd * side * 1.15, -1, 1) * PI / 2); // 1 in front, 0 behind; lingers at both ends
    if (R.winged) { arm.rotation.x = mix(arm.rotation.x, mix(-0.9, 0.7, e), g); continue; }
    arm.rotation.x = mix(arm.rotation.x, mix(-1.45, 1.3, e) - mx, g);
    arm.rotation.z = side * mix(0.42, 0.2, e) * g;
    elbow.rotation.x = mix(elbow.rotation.x, mix(0.18, 1.85, e), g);
  }
}
