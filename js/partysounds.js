// Noises for the wedding and the pinball machine. fx.js hands over its noise and tone makers.
const { random } = Math, rand = (a, b) => a + random() * (b - a);
export function partySounds({ noise, tone }) {
  return {
    // ---- wedding ----
    tink: () => { for (const [i, d] of [0, 0.19, 0.31, 0.39, 0.44].entries()) { tone({ type: 'sine', f0: 3100 - i * 60, dur: 0.22, vol: 0.13 * 0.8 ** i, delay: d }); tone({ type: 'sine', f0: 4730, dur: 0.09, vol: 0.06 * 0.8 ** i, delay: d }); } },
    sigh: () => { noise({ dur: 0.9, vol: 0.3, freq: 900, f1: 320, type: 'bandpass', q: 0.8 }); tone({ type: 'triangle', f0: 210, f1: 92, dur: 0.85, vol: 0.16, vibrato: 5 }); },
    tight: () => { noise({ dur: 0.09, vol: 0.32, freq: rand(1500, 2100), type: 'bandpass', q: 9 }); tone({ type: 'triangle', f0: rand(620, 760), f1: 540, dur: 0.07, vol: 0.12 }); },
    cork: () => { noise({ dur: 0.07, vol: 0.45, freq: 1500, f1: 500, type: 'bandpass', q: 1 }); tone({ type: 'sine', f0: 260, f1: 880, dur: 0.07, vol: 0.28 }); noise({ dur: 0.7, vol: 0.07, freq: 6200, type: 'highpass', delay: 0.05 }); },
    fizz: () => noise({ dur: 0.35, vol: 0.05, freq: 5200, f1: 7500, type: 'highpass' }),
    rice: () => { for (let i = 0; i < 7; i++) noise({ dur: 0.03, vol: 0.5, freq: rand(3200, 6000), type: 'bandpass', q: 3, delay: i * 0.018 + random() * 0.01 }); },
    cans: (k = 1) => { for (let i = 0; i < 3; i++) { const d = i * rand(0.03, 0.06), f = rand(1500, 2700); tone({ type: 'square', f0: f, f1: f * 0.94, dur: 0.06, vol: 0.06 * k, delay: d }); noise({ dur: 0.045, vol: 0.3 * k, freq: f * 1.5, type: 'bandpass', q: 5, delay: d }); } },
    bells: () => { for (const [i, f] of [784, 698, 659, 587, 523, 784].entries()) { tone({ type: 'sine', f0: f, dur: 1.1, vol: 0.1, delay: i * 0.17 }); tone({ type: 'sine', f0: f * 2.76, dur: 0.35, vol: 0.035, delay: i * 0.17 }); } },
    organ: () => { for (const [d, chord] of [[0, [196, 247, 294]], [0.42, [262, 330, 392]], [0.84, [294, 370, 440, 587]]]) for (const f of chord) { tone({ type: 'triangle', f0: f, dur: 0.55, vol: 0.06, delay: d }); tone({ type: 'sine', f0: f * 2, dur: 0.5, vol: 0.035, delay: d }); } },
    // ---- pinball ----
    bumper: (n = 0) => { noise({ dur: 0.05, vol: 0.32, freq: 1100, f1: 300, type: 'bandpass', q: 1 }); tone({ type: 'sine', f0: 190, f1: 70, dur: 0.1, vol: 0.32 }); const f = 740 * 2 ** ([0, 4, 7, 12][n % 4] / 12); tone({ type: 'triangle', f0: f, dur: 0.4, vol: 0.13, delay: 0.02 }); tone({ type: 'sine', f0: f * 2.4, dur: 0.2, vol: 0.04, delay: 0.02 }); },
    flipper: () => { noise({ dur: 0.045, vol: 0.38, freq: 1900, f1: 700, type: 'bandpass', q: 1.1 }); tone({ type: 'sine', f0: 125, f1: 52, dur: 0.13, vol: 0.38 }); noise({ dur: 0.03, vol: 0.2, freq: 1200, type: 'bandpass', q: 1, delay: 0.12 }); },
    target: () => { noise({ dur: 0.04, vol: 0.3, freq: 2300, type: 'bandpass', q: 1.5 }); tone({ type: 'triangle', f0: 1046, dur: 0.24, vol: 0.12 }); tone({ type: 'triangle', f0: 1318, dur: 0.3, vol: 0.12, delay: 0.09 }); },
    reel: () => { for (let i = 0; i < 5; i++) { noise({ dur: 0.02, vol: 0.13, freq: 2600, type: 'bandpass', q: 2, delay: i * 0.055 }); tone({ type: 'triangle', f0: 880, dur: 0.05, vol: 0.05, delay: i * 0.055 }); } },
    drain: () => { tone({ type: 'triangle', f0: 620, f1: 72, dur: 0.95, vol: 0.24 }); noise({ dur: 0.3, vol: 0.24, freq: 420, f1: 160, delay: 0.75 }); tone({ type: 'square', f0: 130, f1: 98, dur: 0.4, vol: 0.05, delay: 0.95 }); },
    ballroll: () => noise({ dur: 0.6, vol: 0.8, freq: 230, f1: 300, type: 'bandpass', q: 1.4 }),
  };
}
