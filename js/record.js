// What really happened this run. The obituary (obituary.js) may only say things that are written down here,
// or that can be seen from where you fell. No imports, so anything can write to it.
export const R = {};
export function newRecord() {
  for (const k in R) delete R[k];
  Object.assign(R, {
    t: 0,                 // seconds on the road, minigames not counted
    hits: {},             // how -> what -> how many: hits.kick.bus = 2
    powers: {},           // key -> times switched on
    worlds: [], forms: [], // in order
    broke: {}, rode: {},  // street furniture, rides
    combos: [], events: [], ads: [], games: [], work: [],
    close: 0, perfect: 0, jumps: 0, launched: 0, moons: 0, clones: 0, lost: 0, funerals: 0, funeralsHit: 0,
    nearest: 99,          // how close whatever is behind you got, in metres
    spare: 0, undone: 0,  // spare lives used, deaths taken back with R
    last: null,           // the last key that did something, and when
    end: null,            // how it ended
  });
}
newRecord();
const up = (o, k, n = 1) => { o[k] = (o[k] ?? 0) + n; };

export const count = (what, n = 1) => up(R, what, n);
export const tally = (list, key, n = 1) => up(R[list], key, n);
export const list = (name, v) => { R[name].push(v); };
export const visit = (name, v) => { if (R[name].at(-1) !== v) R[name].push(v); };
// what something was at the time: a car that has been turned into a duck is a duck
export const whatIs = m => m.skin ?? (m.type === 'staffed' ? 'manned ' + m.kind : m.type) ?? m.kind ?? 'thing';
export function struck(how, m) { up(R.hits[how] ??= {}, whatIs(m)); }
export function used(key) { up(R.powers, key); R.last = { key, t: R.t }; }
export function tick(dt, gap) { R.t += dt; if (gap < R.nearest) R.nearest = Math.max(0, gap); }
