// Noises for the waiting room, the services and their two games. fx.js hands over its noise and tone makers.
const { random } = Math, rand = (a, b) => a + random() * (b - a);
export function nightSounds({ noise, tone }) {
  return {
    // ---- the waiting room ----
    bingbong: () => { for (const [f, d] of [[659, 0], [523, 0.32]]) { tone({ type: 'sine', f0: f, dur: 0.7, vol: 0.12, delay: d }); tone({ type: 'sine', f0: f * 2.01, dur: 0.3, vol: 0.03, delay: d }); } },
    ticket: () => { for (let i = 0; i < 5; i++) noise({ dur: 0.03, vol: 0.16, freq: 2800, type: 'bandpass', q: 3, delay: i * 0.05 }); noise({ dur: 0.12, vol: 0.3, freq: 4200, f1: 1800, type: 'bandpass', q: 1, delay: 0.3 }); },
    lightbuzz: () => tone({ type: 'sawtooth', f0: 118, f1: 120, dur: 0.9, vol: 0.012, vibrato: 2 }),
    castor: () => { for (let i = 0; i < 3; i++) tone({ type: 'sine', f0: rand(1700, 2300), f1: rand(1500, 1900), dur: 0.07, vol: 0.03, delay: i * 0.09 }); },
    bellring: () => { for (const d of [0, 0.13]) { tone({ type: 'triangle', f0: 2350, dur: 0.22, vol: 0.07, delay: d }); tone({ type: 'sine', f0: 3140, dur: 0.18, vol: 0.04, delay: d }); } },
    teacups: () => { for (let i = 0; i < 4; i++) tone({ type: 'sine', f0: rand(2600, 4200), dur: 0.08, vol: 0.035, delay: i * rand(0.04, 0.08) }); },
    // ---- operation ----
    buzzer: () => { tone({ type: 'sawtooth', f0: 98, f1: 92, dur: 0.4, vol: 0.13 }); tone({ type: 'square', f0: 147, f1: 139, dur: 0.4, vol: 0.05 }); },
    zip: (k = 1) => { for (let i = 0; i < 12; i++) noise({ dur: 0.02, vol: 0.13 * k, freq: 1600 + i * 190, type: 'bandpass', q: 4, delay: i * 0.024 }); },
    sniff: () => { for (const [d, f] of [[0, 1500], [0.28, 1900], [0.52, 2500]]) noise({ dur: 0.2, vol: 0.16, freq: f, f1: f * 1.5, type: 'bandpass', q: 1.6, delay: d }); },
    sneeze: () => { noise({ dur: 0.45, vol: 0.6, freq: 2600, f1: 500, type: 'bandpass', q: 0.6 }); tone({ type: 'sawtooth', f0: 330, f1: 110, dur: 0.24, vol: 0.12 }); },
    monitor: () => tone({ type: 'sine', f0: 940, dur: 0.07, vol: 0.05 }),
    plop: () => { tone({ type: 'sine', f0: 300, f1: 820, dur: 0.09, vol: 0.2 }); noise({ dur: 0.05, vol: 0.2, freq: 1100, type: 'bandpass', q: 1.5 }); },
    clank: () => { for (const f of [820, 1460, 2210]) tone({ type: 'triangle', f0: f, dur: 0.35, vol: 0.05 }); noise({ dur: 0.05, vol: 0.25, freq: 2600, type: 'bandpass', q: 1.5 }); },
    giggle: (n = 5) => { for (let i = 0; i < n; i++) tone({ type: 'triangle', f0: 430 + (i % 2) * 90 + rand(0, 40), f1: 330 + rand(0, 40), dur: 0.09, vol: 0.14, delay: i * 0.115 }); },
    // ---- the services ----
    comingcar: (k = 1, big = 0) => { noise({ dur: 1.5, vol: 0.5 * k, freq: big ? 130 : 220, f1: big ? 420 : 900, type: 'bandpass', q: 0.8 }); tone({ type: 'sawtooth', f0: big ? 46 : 74, f1: big ? 60 : 118, dur: 1.4, vol: 0.06 * k }); },
    goingcar: (k = 1) => { noise({ dur: 0.9, vol: 0.5 * k, freq: 1500, f1: 240, type: 'bandpass', q: 0.7 }); noise({ dur: 0.6, vol: 0.12 * k, freq: 5200, f1: 2600, type: 'highpass' }); tone({ type: 'sawtooth', f0: 120, f1: 62, dur: 0.8, vol: 0.05 * k }); },
    nightwind: () => noise({ dur: 3, vol: 0.09, freq: 260, f1: 420, type: 'bandpass', q: 2.2 }),
    signbuzz: () => { tone({ type: 'sawtooth', f0: 100, dur: 0.5, vol: 0.014 }); tone({ type: 'square', f0: 200, dur: 0.12, vol: 0.01, delay: 0.1 }); },
    kettle: () => { tone({ type: 'triangle', f0: 523, dur: 0.5, vol: 0.08 }); tone({ type: 'triangle', f0: 659, dur: 0.7, vol: 0.08, delay: 0.14 }); },
    // ---- parking ----
    engine: (v = 0) => { tone({ type: 'sawtooth', f0: 52 + v * 34, f1: 50 + v * 34, dur: 0.16, vol: 0.035 + v * 0.015 }); noise({ dur: 0.14, vol: 0.05, freq: 180 + v * 160 }); },
    reversing: () => tone({ type: 'square', f0: 1040, dur: 0.22, vol: 0.022 }),
    queuehorn: (n = 0) => { const f = [330, 294, 392, 247][n % 4]; for (const d of n > 3 ? [0, 0.22, 0.4] : [0]) { tone({ type: 'sawtooth', f0: f, dur: n > 3 ? 0.17 : 0.3, vol: 0.05, delay: d }); tone({ type: 'sawtooth', f0: f * 1.26, dur: n > 3 ? 0.17 : 0.3, vol: 0.045, delay: d }); } },
    prang: () => { noise({ dur: 0.12, vol: 0.45, freq: 900, f1: 250, type: 'bandpass', q: 0.8 }); tone({ type: 'sine', f0: 140, f1: 55, dur: 0.16, vol: 0.35 }); },
    caralarm: () => { for (let i = 0; i < 6; i++) tone({ type: 'square', f0: i % 2 ? 620 : 830, dur: 0.17, vol: 0.03, delay: i * 0.18 }); },
    handbrake: () => { for (let i = 0; i < 5; i++) noise({ dur: 0.025, vol: 0.28, freq: 1900 + i * 160, type: 'bandpass', q: 3, delay: i * 0.035 }); },
  };
}
