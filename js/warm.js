import * as THREE from 'three';
import { G } from './game.js';
import { chasers } from './roller.js';
import { planet } from './mission.js';
import { smearSheet } from './smear.js';
import { ballShell } from './numbers.js';

// A material that turns see-through is a new shader to the graphics card, and the first one stops the game while it is
// built. So build them all in the background while the menu is up. Nothing here is ever drawn.
export function seeThrough(...roots) {
  const g = new THREE.Group(), done = new Set();
  for (const root of roots) root.traverse(o => {
    const m = o.material; if (!(o.isMesh || o.isPoints) || !m || Array.isArray(m) || m.isShaderMaterial) return;
    const key = m.uuid + !!o.isInstancedMesh + !!o.instanceColor + Object.keys(o.geometry.attributes); if (done.has(key)) return; done.add(key);
    const n = m.clone(); n.onBeforeCompile = m.onBeforeCompile; n.customProgramCacheKey = m.customProgramCacheKey; n.transparent = true; n.depthWrite = false;
    const c = o.clone(false); c.material = n; g.add(c);
  });
  g.userData.loose = true; return g;
}
// For what seeThrough() returns, not for real models: it takes the group apart.
// A few at a time, or the graphics card is too busy building them to draw the menu
export async function inTurn(g, n = 3) { const all = [...g.children]; while (all.length) { const some = new THREE.Group(); some.add(...all.splice(0, n)); await G.compile(some); } }
const quiet = () => !G.running || G.paused || G.userPaused || G.player?.dead;
const later = () => new Promise(r => globalThis.requestIdleCallback ? requestIdleCallback(r, { timeout: 400 }) : setTimeout(r, 30));

// tall: everything that fades when it stands between the camera and you. rides: whatever you might be sitting on as a ghost
export async function warmShaders({ tall, rides }) {
  const jobs = [() => seeThrough(...chasers()), () => smearSheet(), () => seeThrough(G.player.rig.root), () => planet(), () => ballShell(), () => seeThrough(...tall), () => seeThrough(rides)];
  for (const [i, job] of jobs.entries()) {
    await later(); while (i && !quiet()) await new Promise(r => setTimeout(r, 400)); // the chaser is needed within a second, so it can't wait
    try { const o = job(); await (o.userData.loose ? inTurn(o, i ? 3 : 99) : G.compile(o)); } catch (e) { console.info('warming up: ' + e.message); }
  }
}
