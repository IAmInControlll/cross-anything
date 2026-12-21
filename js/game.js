// Shared game state. main.js fills this in; every other module reads it.
export const G = {
  scene: null, camera: null, renderer: null,
  player: null,      // see player.js
  world: null,       // see world.js
  time: 0,           // seconds since load
  worldScale: 1,     // time scale for everything except the player (freeze, slow-mo)
  gravity: -30,
  running: false,
  coins: 0,
  score: 0,
  keys: new Set(),
  camMode: 0,
  camShake: 0,
  upsideDown: 0,     // seconds left
};

export const LANE = 2;      // depth of one lane in world units
export const HALF_W = 45;    // the player can roam between -HALF_W and HALF_W
export const SPAN = 45;     // traffic loops within SPAN of the player, far off-screen

export const rand = (a, b) => a + Math.random() * (b - a);
export const shuffle = list => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const pick = arr => arr[Math.floor(Math.random() * arr.length)];
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const laneOf = z => Math.round(-z / LANE);
export const groundAt = (x, z) => G.world?.ground(x, z) ?? 0; // height of the ground: 0 everywhere except the skate park

// Toasts: big wobbly WordArt text in the middle of the screen.
let toastTimer = 0;
export function toast(text, secs = 1.4) {
  const el = document.getElementById('toast');
  el.textContent = text;
  el.classList.remove('on');
  void el.offsetWidth;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), secs * 1000);
}
