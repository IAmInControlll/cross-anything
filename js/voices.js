// Sounds with a throat, a crowd or an engine in them. fx.js hands over its audio context, output and noise maker.
const { random, min, max, floor, sin } = Math, rand = (a, b) => a + random() * (b - a), pick = a => a[floor(random() * a.length)];
// where the mouth is: the first three resonances of each vowel, for a grown man
const VOWEL = { a: [730, 1090, 2440], o: [570, 840, 2410], u: [320, 800, 2240], e: [530, 1840, 2480], i: [290, 2250, 2900], ae: [660, 1720, 2410] };
export function voices({ ctx, out, noise, tone }) {
  let long = null, clip = null;
  const hiss = a => { if (!long) { long = a.createBuffer(1, a.sampleRate * 4, a.sampleRate); const d = long.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = random() * 2 - 1; } const s = a.createBufferSource(); s.buffer = long; s.loop = true; return s; };
  // points are [time 0-1, value]
  const along = (param, pts, t, dur, k = 1) => pts.forEach(([x, v], i) => i ? param.linearRampToValueAtTime(v * k, t + x * dur) : param.setValueAtTime(v * k, t));
  // a buzz from the throat shaped by a moving mouth
  function sing({ pitch, mouth, dur, vol = 0.3, size = 1, breath = 0.1, wobble = 0, rate = 6, rasp = 0, env = [[0, 0], [0.08, 1], [0.7, 0.9], [1, 0]], delay = 0 }) {
    const a = ctx(), t = a.currentTime + delay, o = a.createOscillator(), src = a.createGain(), g = a.createGain(), h = hiss(a), hg = a.createGain();
    o.type = 'sawtooth'; along(o.frequency, pitch, t, dur); hg.gain.value = breath; o.connect(src); h.connect(hg).connect(src);
    const mod = (freq, depth, param) => { const l = a.createOscillator(), lg = a.createGain(); l.frequency.value = freq; lg.gain.value = depth; l.connect(lg).connect(param); l.start(t); l.stop(t + dur); };
    if (wobble) mod(rate, wobble, o.frequency); if (rasp) mod(rand(55, 75), rasp, src.gain);
    let end = g; if (rasp) { clip ??= Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 4)); const w = a.createWaveShaper(); w.curve = clip; end = w; w.connect(g); }
    for (let f = 0; f < 3; f++) { const b = a.createBiquadFilter(), bg = a.createGain(); b.type = 'bandpass'; b.Q.value = [6, 9, 10][f]; bg.gain.value = [1.6, 1.1, 0.5][f]; along(b.frequency, mouth.map(([x, v]) => [x, VOWEL[v][f]]), t, dur, size); src.connect(b).connect(bg).connect(end); }
    along(g.gain, env, t, dur, vol); g.connect(out()); o.start(t); h.start(t, random() * 3); o.stop(t + dur + 0.02); h.stop(t + dur + 0.02);
  }
  const crowd = (k, dur, mouth, slide) => {
    const a = ctx(), t = a.currentTime, h = hiss(a), g = a.createGain();
    for (const [f, q, v] of [[520, 1.1, 1], [1150, 1.4, 0.7], [2500, 1.2, 0.22]]) { const b = a.createBiquadFilter(), bg = a.createGain(); b.type = 'bandpass'; b.frequency.setValueAtTime(f * 0.8, t); b.frequency.linearRampToValueAtTime(f * slide, t + dur * 0.25); b.frequency.linearRampToValueAtTime(f * 0.75, t + dur); b.Q.value = q; bg.gain.value = v; h.connect(b).connect(bg).connect(g); }
    along(g.gain, [[0, 0], [0.07, 1], [0.4, 0.75], [1, 0]], t, dur, 0.55 * k); g.connect(out()); h.start(t, random() * 3); h.stop(t + dur + 0.05);
    for (let i = 0; i < 9; i++) { const f = rand(150, 420), d = rand(0.5, 0.8) * dur; sing({ pitch: [[0, f], [0.25, f * slide], [1, f * 0.8]], mouth, dur: d, vol: 0.035 * k, size: f > 260 ? 1.18 : 1, breath: 0.3, wobble: 6, delay: rand(0, 0.35) }); }
  };
  // engines keep running for as long as something calls them every frame, and die away when it stops
  const running = {};
  function engine(kind, rev, load) {
    const a = ctx(), t = a.currentTime, race = kind === 'race', e = running[kind] ??= (() => {
      const g = a.createGain(), lp = a.createBiquadFilter(), os = (race ? [['sawtooth', 1, 0.5], ['sawtooth', 1.506, 0.28], ['square', 0.5, 0.3]] : [['sawtooth', 1, 0.5], ['square', 0.5, 0.55], ['triangle', 2.01, 0.25]]).map(([type, m, v]) => { const o = a.createOscillator(), og = a.createGain(); o.type = type; og.gain.value = v; o.connect(og).connect(lp); o.start(); return { o, m }; });
      const chug = a.createOscillator(), cg = a.createGain(), am = a.createGain(); chug.type = 'triangle'; cg.gain.value = race ? 0.12 : 0.45; am.gain.value = 0.75; chug.connect(cg).connect(am.gain); chug.start(); // each cylinder going off
      g.gain.value = 0; lp.type = 'lowpass'; lp.Q.value = 2; lp.connect(am).connect(g).connect(out()); return { g, lp, os, chug };
    })();
    const f = race ? 85 + rev * 250 : 48 + rev * 85;
    for (const { o, m } of e.os) o.frequency.setTargetAtTime(f * m, t, 0.035);
    e.chug.frequency.setTargetAtTime(race ? f / 4 : f / 5, t, 0.05); e.lp.frequency.setTargetAtTime((race ? 500 : 260) + rev * 900 + load * (race ? 1500 : 700), t, 0.05);
    e.g.gain.cancelScheduledValues(t); e.g.gain.setTargetAtTime((race ? 0.1 : 0.17) * (0.55 + load * 0.45), t, 0.04); e.g.gain.setTargetAtTime(0, t + 0.16, 0.07);
  }
  return {
    sing,
    // a referee's whistle: two notes beating against each other with a pea rattling about
    whistle: (blasts = 1) => {
      const a = ctx(); let at = a.currentTime;
      for (let i = 0; i < blasts; i++) {
        const dur = i === blasts - 1 ? 0.75 : 0.2, g = a.createGain(), am = a.createGain(), l = a.createOscillator(), lg = a.createGain(); l.frequency.value = 38; lg.gain.value = 0.4; am.gain.value = 0.6; l.connect(lg).connect(am.gain); l.start(at); l.stop(at + dur);
        for (const f of [2310, 2790]) { const o = a.createOscillator(); o.frequency.setValueAtTime(f * 0.94, at); o.frequency.linearRampToValueAtTime(f, at + 0.03); o.connect(am); o.start(at); o.stop(at + dur + 0.02); }
        am.connect(g).connect(out()); along(g.gain, [[0, 0], [0.05, 1], [0.85, 1], [1, 0]], at, dur, 0.13); noise({ dur, vol: 0.06, freq: 4200, type: 'bandpass', q: 1.5, when: at }); at += dur + 0.1;
      }
    },
    roar: (k = 1) => crowd(k, 3.4, [[0, 'e'], [0.2, 'ae'], [1, 'a']], 1.3),
    groan: () => crowd(0.6, 1.7, [[0, 'a'], [0.4, 'o'], [1, 'u']], 0.85),
    // the boss: no words, all of the feeling
    yell: (text = '') => {
      const n = max(3, min(8, Math.round(text.length / 4.5))); let at = 0;
      for (let i = 0; i < n; i++) {
        const last = i === n - 1, dur = last ? 0.42 : rand(0.1, 0.17), f = rand(185, 250) * (last ? 1.2 : 1), v = pick(['a', 'o', 'ae', 'e', 'a']);
        sing({ pitch: [[0, f * 0.85], [0.25, f * 1.12], [1, f * (last ? 0.62 : 0.92)]], mouth: [[0, pick(['u', 'i'])], [0.3, v], [1, last ? 'a' : v]], dur, vol: 0.2, breath: 0.25, rasp: 0.45, env: [[0, 0], [0.12, 1], [0.75, 0.9], [1, 0]], delay: at });
        if (random() < 0.6) noise({ dur: 0.035, vol: 0.16, freq: rand(1800, 4200), type: 'bandpass', q: 1, delay: at }); // consonants
        at += dur + rand(0.015, 0.05);
      }
    },
    // the shop's loudspeaker: bing, bong, and somebody holding the microphone too close
    tannoy: () => {
      tone({ type: 'triangle', f0: 784, dur: 0.7, vol: 0.2 }); tone({ type: 'triangle', f0: 622, dur: 0.9, vol: 0.2, delay: 0.32 }); let at = 1;
      for (let i = 0; i < 9; i++) { const f = rand(165, 200) * (i > 6 ? 0.88 : 1), dur = rand(0.1, 0.17); sing({ pitch: [[0, f], [0.4, f * 1.08], [1, f * 0.93]], mouth: [[0, pick(['u', 'i'])], [0.4, pick(['a', 'e', 'o', 'ae'])], [1, pick(['e', 'u'])]], dur, vol: 0.14, size: 1.25, breath: 0.35, rasp: 0.2, delay: at }); at += dur + rand(0.02, 0.07); }
    },
    scream: () => { const f = rand(430, 640), dur = rand(0.75, 1.1); sing({ pitch: [[0, f * 0.8], [0.12, f * 1.45], [0.45, f * 1.3], [1, f * 0.55]], mouth: [[0, 'e'], [0.15, 'a'], [0.7, 'a'], [1, 'o']], dur, vol: 0.2, size: 1.15, breath: 0.3, wobble: 22, rate: 8, rasp: 0.25 }); },
    moo: () => { const f = rand(92, 118), dur = rand(1.2, 1.6); sing({ pitch: [[0, f * 0.85], [0.3, f * 1.3], [0.7, f * 1.22], [1, f * 0.7]], mouth: [[0, 'u'], [0.22, 'u'], [0.5, 'o'], [0.85, 'o'], [1, 'u']], dur, vol: 0.42, size: 0.72, breath: 0.12, wobble: 2.5, rate: 5, env: [[0, 0], [0.12, 0.6], [0.4, 1], [0.8, 0.8], [1, 0]] }); },
    quack: () => { const n = pick([1, 2, 2, 3]); for (let i = 0; i < n; i++) { const f = rand(215, 260) * (1 - i * 0.06); sing({ pitch: [[0, f], [0.2, f * 1.25], [1, f * 0.72]], mouth: [[0, 'e'], [0.25, 'ae'], [1, 'a']], dur: 0.17, vol: 0.27 * (1 - i * 0.15), size: 1.35, breath: 0.15, rasp: 0.6, env: [[0, 0], [0.08, 1], [0.5, 0.8], [1, 0]], delay: i * 0.21 }); } },
    // gears: the note climbs, drops and climbs again
    race: (speed, load) => { const g = min(0.999, max(0, speed)) * 5, n = floor(g); engine('race', min(1, 0.12 + n * 0.09 + (g - n) * 0.5), load); },
    motor: (speed, load) => engine('motor', max(0, min(1.2, speed)), load),
  };
}
