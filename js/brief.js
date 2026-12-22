import { G } from './game.js';
import { sfx } from './fx.js';

// The card every minigame opens with: its name, what to do, and the keys. The game waits behind it.
export const BRIEF = 4; // seconds
const $ = id => document.getElementById(id);
const CAPS = { Arrows: ['←', '↑', '↓', '→'] };
let left = 0, skip = false;
addEventListener('keydown', e => { if (left > 0 && !G.userPaused && e.key === 'Enter' && !e.repeat && left < BRIEF - 0.3) skip = true; });

export const briefing = () => left > 0;
// keys: [['← →', 'steer'], ...]. A space between two keys means two keys
export function openBrief({ title, goal, color, keys }) {
  left = BRIEF; skip = false; $('briefTitle').textContent = title; $('briefGoal').textContent = goal ?? '';
  $('briefCard').style.setProperty('--c', `#${color.toString(16).padStart(6, '0')}`);
  $('briefKeys').innerHTML = keys.map(([k, does]) => `<span>${(CAPS[k] ?? k.split(' ')).map(c => `<kbd>${c}</kbd>`).join('')}</span><span>${does}</span>`).join('');
  $('briefBar').style.width = '100%'; $('brief').hidden = false; document.body.classList.add('briefing');
}
// true while the card is up
export function tickBrief(real) {
  if (left <= 0) return false;
  left -= real; if (left <= 0 || skip) { closeBrief(); sfx.ding(); return false; }
  $('briefBar').style.width = `${left / BRIEF * 100}%`; return true;
}
export function closeBrief() { left = 0; $('brief').hidden = true; document.body.classList.remove('briefing'); }
