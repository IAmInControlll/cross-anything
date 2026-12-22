import { addSfx, soundDesk } from './fx.js';

// The backrooms have no music, only the lights. hum(how loud) has to be asked for on every frame: the moment nobody asks
// (paused, dead, gone), it fades out, and if the page itself stops running it still dies away by itself.
let H = null, want = 0, bad = 0;
export function hum(v, buzz = 0) { want = v; bad = buzz; }
export function humFrame() {
  const v = want, b = bad; want = 0; bad = 0;
  if (!H && !v) return;
  const d = soundDesk(); if (!d) return; const { a, out } = d, now = a.currentTime;
  if (!H) {
    const mix = a.createGain(), rasp = a.createGain(), soft = a.createBiquadFilter(); mix.gain.value = rasp.gain.value = 0; soft.type = 'lowpass'; soft.frequency.value = 620;
    for (const [type, f, vol, to] of [['triangle', 100, 0.5, mix], ['sine', 200.6, 0.4, mix], ['sine', 299, 0.16, mix], ['sine', 401.5, 0.09, mix], ['sawtooth', 100.4, 0.5, rasp]]) { const o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.value = f; g.gain.value = vol; o.connect(g).connect(to); o.start(); }
    rasp.connect(soft).connect(mix); mix.connect(out); H = { mix, rasp };
  }
  for (const [g, k] of [[H.mix.gain, v * 0.13], [H.rasp.gain, b]]) { g.cancelScheduledValues(now); g.setTargetAtTime(k, now, 0.07); g.setTargetAtTime(0, now + 0.35, 0.07); }
}
export const humLevel = () => H ? H.mix.gain.value : 0;

let made = false; const rand = (a, b) => a + Math.random() * (b - a);
export function backSounds() {
  if (made) return; made = true;
  addSfx(({ tone, noise }) => ({
    crack: () => { for (const [i, d] of [0, 0.05, 0.13].entries()) noise({ dur: 0.09, vol: 0.2, freq: 900 - i * 220, f1: 220, type: 'bandpass', q: 1.1, delay: d }); tone({ type: 'sine', f0: 240, f1: 60, dur: 0.5, vol: 0.1 }); },
    carpet: () => { noise({ dur: 0.2, vol: 0.3, freq: 420, f1: 130 }); tone({ type: 'sine', f0: 96, f1: 48, dur: 0.2, vol: 0.2 }); noise({ dur: 0.3, vol: 0.05, freq: 1500, f1: 700, type: 'bandpass', q: 1, delay: 0.06 }); }, // a squelch at the end of it
    follow: () => { noise({ dur: 0.09, vol: 0.13, freq: rand(300, 380), f1: 140 }); tone({ type: 'sine', f0: 92, f1: 54, dur: 0.1, vol: 0.1 }); }, // somebody else's foot
    tread: () => { noise({ dur: 0.16, vol: 0.18, freq: 300, f1: 110 }); tone({ type: 'sine', f0: 78, f1: 44, dur: 0.2, vol: 0.2 }); },
    dimming: () => { tone({ type: 'sine', f0: 200, f1: 84, dur: 1.5, vol: 0.09 }); tone({ type: 'triangle', f0: 100, f1: 46, dur: 1.6, vol: 0.07 }); },
    hm: () => tone({ type: 'triangle', f0: 118, f1: 86, dur: 0.6, vol: 0.15, vibrato: 3 }),
    tucked: () => { noise({ dur: 0.35, vol: 0.18, freq: 700, f1: 240, type: 'bandpass', q: 0.8 }); tone({ type: 'triangle', f0: 170, f1: 74, dur: 0.7, vol: 0.14, vibrato: 4 }); },
    hinge: () => { for (let i = 0; i < 5; i++) tone({ type: 'triangle', f0: 330 + i * 26 + rand(-12, 12), f1: 300 + i * 30, dur: 0.1, vol: 0.05, delay: i * 0.08 }); noise({ dur: 0.05, vol: 0.2, freq: 900, type: 'bandpass', q: 2 }); },
    pushbar: () => { noise({ dur: 0.07, vol: 0.32, freq: 1200, f1: 500, type: 'bandpass', q: 1.2 }); tone({ type: 'triangle', f0: 180, f1: 90, dur: 0.12, vol: 0.2 }); noise({ dur: 0.7, vol: 0.12, freq: 500, f1: 2600, type: 'bandpass', q: 0.6, delay: 0.07 }); },
    plaster: () => { noise({ dur: 0.28, vol: 0.34, freq: 1300, f1: 260, type: 'bandpass', q: 0.8 }); tone({ type: 'sine', f0: 140, f1: 56, dur: 0.18, vol: 0.28 }); },
  }));
}
