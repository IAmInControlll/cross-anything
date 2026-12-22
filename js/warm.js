import * as THREE from 'three';
import { G } from './game.js';
import { chasers } from './roller.js';
import { planet } from './mission.js';
import { smearSheet } from './smear.js';
import { ballShell } from './numbers.js';
import { inSlices } from './characters.js';
import { godHand, openHand } from './hand.js';

// Long jobs while loading call this between pieces: it moves the loading bar and lets the browser draw it.
// Not a timer, because those crawl when the tab is in the background.
const gap = new MessageChannel(), waiting = []; gap.port1.onmessage = () => waiting.shift()?.();
let since = 0;
export async function breathe(percent) {
  if (performance.now() - since < 25) return;
  globalThis.loading?.(percent); await new Promise(r => { waiting.push(r); gap.port2.postMessage(0); }); since = performance.now();
}

// compile() leaves out the shaders that draw shadows. Bendy and two-sided things have their own, so draw one of each behind the curtain
export function shadowKinds() {
  const g = new THREE.Group(), box = new THREE.BoxGeometry(0.01, 0.01, 0.01), n = box.attributes.position.count; box.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4)); box.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => i % 4 ? 0 : 1), 4));
  for (const side of [THREE.FrontSide, THREE.DoubleSide]) for (const bendy of [false, true]) {
    const m = new THREE.MeshStandardMaterial({ side }), o = bendy ? new THREE.SkinnedMesh(box, m) : new THREE.Mesh(box, m); if (bendy) { const b = new THREE.Bone(); o.add(b); o.bind(new THREE.Skeleton([b])); }
    o.castShadow = true; o.frustumCulled = false; g.add(o);
  }
  return g;
}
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
  const hands = [godHand, openHand]; // sculpted a sliver at a time, even mid-run, so they are ready before you press the key
  const jobs = [() => seeThrough(...chasers()), ...hands, () => smearSheet(), () => seeThrough(G.player.rig.root), () => planet(), () => ballShell(), () => seeThrough(...tall), () => seeThrough(rides)];
  for (const [i, job] of jobs.entries()) {
    await later(); while (i && !hands.includes(job) && !quiet()) await new Promise(r => setTimeout(r, 400)); // the chaser is needed within a second, so it can't wait
    try { let o; while (!(o = inSlices(job, quiet() ? 7 : 1.5))) await new Promise(r => setTimeout(r, 12)); await (o.userData.loose ? inTurn(o, i ? 3 : 99) : G.compile(o)); } catch (e) { console.info('warming up: ' + e.message); }
  }
}
