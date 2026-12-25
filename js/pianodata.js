// Names, colours and floors for the piano world, for the map, the death screen and textures.js. No imports, so anything can read it.
export const NAME = 'BIG DAVE\u2019S SMALL PIANO', PLAY = 12;
export const PIANO_DEATHS = {
  hammer: ['HIT THE WRONG NOTE', 'FORTISSIMO', 'HAMMERED FLAT'], metronome: ['OUT OF TIME', 'YOU MISSED A BEAT', 'TICKED OFF'], stool: ['TAKE A SEAT', 'KNOCKED OUT BY THE FURNITURE'],
};
export const PIANO_LANES = { hammers: '#8c3a34', ticks: '#a5733f', stools: '#26262c' };
export const PIANO_DOTS = { hammer: '#f1e6cf', metronome: '#5f3520', stool: '#d2503f' };
export const PIANO_GROUND = { lacquer: '#efe8d8' }; // the keys, which cover it

const { random } = Math, r = (a, b) => a + random() * (b - a);
const grain = (x, s, n, k) => { for (let i = 0; i < n; i++) { const v = r(-1, 1); x.fillStyle = v > 0 ? `rgba(255,255,255,${k * v})` : `rgba(0,0,0,${-k * v})`; x.fillRect(r(0, s), r(0, s), r(1, 2.4), r(1, 2.4)); } };
const planks = (x, s, base, line, n) => { x.fillStyle = base; x.fillRect(0, 0, s, s); for (let i = 0; i < n; i++) { x.fillStyle = line(r(0.04, 0.16)); x.fillRect(r(-120, s), r(0, s), r(90, 420), r(1, 3)); } };
const strings = (x, s, n) => { for (let k = 0; k < n; k++) { const y = (k + 0.5) * s / n; x.fillStyle = 'rgba(20,6,4,0.42)'; x.fillRect(0, y + 5, s, 9); x.fillStyle = '#b98a36'; x.fillRect(0, y - 5, s, 10); x.fillStyle = '#f0cf7e'; x.fillRect(0, y - 3, s, 3); } };
export const PIANO_FLOORS = {
  lacquer: (x, s) => { planks(x, s, '#1d1a1e', a => `rgba(120,104,110,${a * 0.6})`, 160); grain(x, s, 5000, 0.04); },
  // under the lid: red felt with the strings stretched over it
  strings: (x, s) => { x.fillStyle = '#8c3a34'; x.fillRect(0, 0, s, s); grain(x, s, 22000, 0.13); strings(x, s, 4); },
  soundboard: (x, s) => { planks(x, s, '#a5733f', a => `rgba(70,36,14,${a})`, 240); grain(x, s, 7000, 0.05); strings(x, s, 2); },
  ebony: (x, s) => { planks(x, s, '#26262c', a => `rgba(170,176,196,${a * 0.7})`, 200); x.fillStyle = 'rgba(210,216,236,0.1)'; x.fillRect(0, s * 0.42, s, s * 0.05); grain(x, s, 5000, 0.04); },
};
export const PIANO_TILES = { lacquer: { tile: 6, vary: 0.1 }, strings: { tile: 2, vary: 0.1 }, soundboard: { tile: 2, vary: 0.12 }, ebony: { tile: 2, vary: 0.08, rough: 0.55 } };
