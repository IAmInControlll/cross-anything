import { addSfx } from './fx.js';

// Noises for the airport, the furniture shop, and the two games that live in them.
const { random } = Math, rand = (a, b) => a + random() * (b - a);
addSfx(({ tone, noise }) => ({
  // bing bong, then somebody important with a sock over the microphone
  mumble: () => { tone({ type: 'sine', f0: 740, dur: 0.7, vol: 0.09 }); tone({ type: 'sine', f0: 554, dur: 0.9, vol: 0.09, delay: 0.32 }); let d = 1; for (let i = 0; i < 15; i++) { const l = rand(0.07, 0.17), f = rand(120, 175) * (i % 6 === 5 ? 0.8 : 1); tone({ type: 'triangle', f0: f, f1: f * rand(0.85, 1.15), dur: l, vol: 0.09, delay: d }); noise({ dur: l, vol: 0.12, freq: rand(320, 720), type: 'bandpass', q: 3, delay: d }); d += l * rand(0.8, 1.7); } },
  buggy: () => { for (const d of [0, 0.22]) tone({ type: 'square', f0: 1180, dur: 0.1, vol: 0.05, delay: d }); },
  arch: () => { for (let i = 0; i < 4; i++) tone({ type: 'square', f0: i % 2 ? 880 : 1320, dur: 0.09, vol: 0.09, delay: i * 0.1 }); },
  wand: () => tone({ type: 'sine', f0: rand(500, 700), f1: rand(900, 1300), dur: 0.22, vol: 0.09, vibrato: 30 }),
  jet: () => { noise({ dur: 1.4, vol: 0.2, freq: 500, f1: 900, type: 'bandpass', q: 0.7 }); tone({ type: 'sawtooth', f0: 210, f1: 330, dur: 1.2, vol: 0.02 }); },
  travel: () => { for (let i = 0; i < 4; i++) noise({ dur: 0.05, vol: 0.12, freq: 900, type: 'bandpass', q: 3, delay: i * 0.07 }); },
  planks: () => { for (let i = 0; i < 8; i++) { const d = i * rand(0.03, 0.07), f = rand(260, 620); tone({ type: 'triangle', f0: f, f1: f * 0.6, dur: 0.09, vol: 0.16, delay: d }); noise({ dur: 0.05, vol: 0.32, freq: f * 3, type: 'bandpass', q: 2, delay: d }); } },
  creak: () => { for (let i = 0; i < 5; i++) tone({ type: 'sawtooth', f0: rand(170, 260), f1: rand(260, 400), dur: 0.09, vol: 0.045, delay: i * 0.08, vibrato: 20 }); },
  slam: () => { noise({ dur: 0.16, vol: 0.6, freq: 700, f1: 160 }); tone({ type: 'sine', f0: 140, f1: 50, dur: 0.2, vol: 0.4 }); },
  latch: () => { noise({ dur: 0.03, vol: 0.4, freq: 3400, type: 'bandpass', q: 2 }); tone({ type: 'square', f0: 1700, f1: 900, dur: 0.05, vol: 0.06 }); noise({ dur: 0.05, vol: 0.4, freq: 1500, type: 'bandpass', q: 2, delay: 0.06 }); },
  stuff: () => { noise({ dur: 0.22, vol: 0.3, freq: 500, f1: 1400, type: 'bandpass', q: 0.8 }); tone({ type: 'triangle', f0: 300, f1: 160, dur: 0.14, vol: 0.12, delay: 0.08 }); },
  boing: () => tone({ type: 'triangle', f0: 180, f1: 520, dur: 0.32, vol: 0.18, vibrato: 45 }),
  ratchet: (k = 0) => { noise({ dur: 0.025, vol: 0.34, freq: 2400 + k * 1500, type: 'bandpass', q: 3 }); tone({ type: 'triangle', f0: 320 + k * 420, dur: 0.045, vol: 0.09 }); },
  screw: () => { for (const [i, d] of [0, 0.16, 0.27, 0.34, 0.39].entries()) tone({ type: 'sine', f0: 2500 - i * 90, dur: 0.12, vol: 0.09 * 0.8 ** i, delay: d }); },
  page: () => noise({ dur: 0.2, vol: 0.25, freq: 2600, f1: 4200, type: 'bandpass', q: 0.8 }),
}));
