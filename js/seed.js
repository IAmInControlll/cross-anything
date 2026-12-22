// Runs that can be run twice. While a lane is being built, chance comes from a number kept with the run, so the same number
// gives the same worlds, lanes and traffic to anybody. Everything else stays as random as ever.
// main.js imports this before anything else: many files keep their own copy of Math.random, and it has to be this one.
const real = Math.random; let from = real;
Math.random = () => from();
export const RUN = { seed: 0, open: null }; // open: which world it starts in, if that is decided
export const newSeed = () => Math.floor(real() * 4294967296) >>> 0;
const stream = (seed, key) => { // mulberry32, started from the run and the place
  let h = seed ^ 0x9e3779b9; for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};
export function seeded(key, make) { const was = from; from = stream(RUN.seed, key); try { return make(); } finally { from = was; } }
// for anything that is only made the first time it is needed: it must not use up the run's numbers, or a second run would differ
export function aside(make) { const was = from; from = real; try { return make(); } finally { from = was; } }
