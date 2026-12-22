import * as THREE from 'three';
import { G, LANE, clamp, toast, groundAt } from './game.js';
import { RUN, newSeed } from './seed.js';
import { THEMES } from './world.js';
import { R } from './record.js';
import { C } from './combat.js';
import { SPECIES_NAMES, makeCharacter } from './characters.js';
import { setGhost } from './actions.js';
import { guests } from './graveyard.js';
import { aWho, headNow } from './obituary.js';
import { chaser } from './chaser.js';
import { measure, cadence, sprint } from './run.js';
import { sfx, popup, burst, smoke } from './fx.js';

// Beat my life. A finished run fits in a link: the number its lanes were made from, where they ran and when, and how it ended.
// Whoever opens it gets the same road, with the other life running on it as a ghost and its stone waiting where it died.
// It is all after the # in the address, which never leaves the browser. There is no server.
const VERSION = 1, HOME = 'https://iamincontrolll.github.io/cross-anything/', EVERY = 0.25, MOST = 420; // MOST: points in the path, or the link gets too long to send
const { round, abs, min, max, floor, hypot } = Math, $ = id => document.getElementById(id);
// if the worlds have changed since the link was made the road will not be the same one
const worldsNow = () => { let h = 7; for (const t of THEMES) for (const c of t.name + t.len) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) & 0xffff; };

// ---------------- in and out of the link ----------------
class Out {
  b = []; byte(v) { this.b.push(v & 255); return this; }
  num(v) { v = max(0, round(v)); while (v > 127) { this.b.push((v % 128) | 128); v = floor(v / 128); } this.b.push(v); return this; }
  int(v) { v = round(v); return this.num(v < 0 ? -v * 2 - 1 : v * 2); }
  text(s) { const t = new TextEncoder().encode(s); this.num(t.length); this.b.push(...t); return this; }
  get link() { return btoa(String.fromCharCode(...this.b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
}
class In {
  i = 0; constructor(s) { this.b = Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)); }
  byte() { if (this.i >= this.b.length) throw Error('short'); return this.b[this.i++]; }
  num() { let v = 0, m = 1, c; do { c = this.byte(); v += (c & 127) * m; m *= 128; } while (c > 127 && m < 2 ** 42); return v; }
  int() { const v = this.num(); return v % 2 ? -(v + 1) / 2 : v / 2; }
  text() { const n = this.num(); if (n > 400 || this.i + n > this.b.length) throw Error('text'); const t = new TextDecoder().decode(this.b.slice(this.i, this.i + n)); this.i += n; return t; }
}
// keep only the corners: every point left out is within `slack` of the straight line between its neighbours, at that moment
function corners(p, slack) {
  const keep = new Set([0, p.length - 1]), todo = [[0, p.length - 1]];
  while (todo.length) {
    const [a, b] = todo.pop(); let worst = slack, at = -1;
    for (let i = a + 1; i < b; i++) { const k = (p[i].t - p[a].t) / (p[b].t - p[a].t || 1), d = hypot(p[a].x + (p[b].x - p[a].x) * k - p[i].x, p[a].z + (p[b].z - p[a].z) * k - p[i].z); if (d > worst) { worst = d; at = i; } }
    if (at > 0) { keep.add(at); todo.push([a, at], [at, b]); }
  }
  return [...keep].sort((a, b) => a - b).map(i => p[i]);
}
let path = [];
export function pack() {
  const p = G.player, e = R.end; if (!p || !e) return ''; const all = [...path, { t: R.t, x: p.pos.x, z: p.pos.z }];
  let slack = 0.35, few = corners(all, slack); while (few.length > MOST) few = corners(all, slack *= 1.5);
  const o = new Out().byte(VERSION).byte(worldsNow() >> 8).byte(worldsNow()); for (const s of [24, 16, 8, 0]) o.byte(RUN.seed >>> s);
  o.num(G.world.segments[0].t).num(max(0, SPECIES_NAMES.indexOf(p.species))).byte((chaser() === 'taxes' ? 1 : 0) + (e.cause === 'bench' ? 2 : 0)).num(max(p.maxLane, e.lane)).num(max(0, C.points)).num(e.lane).text(headNow().slice(0, 90)).num(few.length);
  let t = 0, x = 0, z = 0; for (const q of few) { const T = round(q.t * 10), X = round(q.x * 4), Z = round(q.z * 4); o.num(T - t).int(X - x).int(Z - z); t = T; x = X; z = Z; }
  return o.link;
}
export function unpack(s) {
  const i = new In(s); if (i.byte() !== VERSION) return { old: true }; const same = ((i.byte() << 8) | i.byte()) === worldsNow(); let seed = 0; for (let k = 0; k < 4; k++) seed = seed * 256 + i.byte();
  const open = i.num(), species = SPECIES_NAMES[i.num()], flags = i.byte(), lanes = i.num(), points = i.num(), lane = i.num(), head = i.text(), n = i.num(), pts = []; if (!species || n < 1 || n > 5000 || lanes > 1e6) throw Error('odd');
  let t = 0, x = 0, z = 0; for (let k = 0; k < n; k++) { t += i.num(); x += i.int(); z += i.int(); pts.push({ t: t / 10, x: clamp(x / 4, -60, 60), z: z / 4 }); }
  return { seed, open: THEMES[open] ? open : null, same, species, taxes: !!(flags & 1), bench: !!(flags & 2), lanes, points, lane, head, path: pts };
}

// ---------------- the other life ----------------
export let rival = null; let ghost = null, at = 0, gone = false, passed = false, line = '';
const name = () => { const w = aWho(rival.species); return w[0].toUpperCase() + w.slice(1); }, many = () => rival.species === 'pigeons', lanesOf = n => `${n.toLocaleString('en-US')} ${n === 1 ? 'lane' : 'lanes'}`;
const the = () => (many() ? 'The pigeons' : `The ${aWho(rival.species).replace(/^an? /, '')}`), is = () => (many() ? 'are' : 'is');
function read() {
  const m = /[#&]life=([\w-]+)/.exec(location.hash); drop(false); if (!m) return card();
  try { rival = unpack(m[1]); } catch { rival = null; }
  if (!rival || rival.old) { rival = null; return card(m && 'That link did not work, so this is an ordinary run.'); }
  guests.push({ lane: rival.lane, x: rival.path.at(-1).x, head: rival.head.slice(0, 70) }); card(); dress();
}
function drop(clear) { rival = null; guests.length = 0; if (ghost) ghost.root.removeFromParent(); ghost = null; if (clear) history.replaceState(null, '', location.pathname + location.search); }
function card(problem) {
  const c = $('rivalCard'); c.hidden = !rival && !problem; if (c.hidden) return; $('rivalNo').hidden = !rival;
  $('rivalSay').innerHTML = ''; const b = document.createElement('b'), s = document.createElement('span'); b.textContent = problem || `${name()} ${rival.bench ? 'made it all the way to the bench.' : `got to lane ${rival.lanes.toLocaleString('en-US')}.`}`; $('rivalSay').append(b);
  if (rival) { s.textContent = rival.same ? 'You get the same road and the same traffic. See if you can get further.' : 'This link is from a different version of the game, so the road will not be the same.'; $('rivalSay').append(s); }
}
export function refuse() { if (!rival) return false; drop(true); card(); return true; }
function dress() { // behind the menu, like everything else that takes a moment
  if (!G.compile) return setTimeout(dress, 120); if (!rival || ghost) return;
  const rig = makeCharacter(rival.species); setGhost({ root: rig.root }, true); rig.root.traverse(o => { o.castShadow = false; if (o.material?.emissive) { o.material.opacity = 0.55; o.material.emissiveIntensity = 0.75; } }); ghost = rig; const g = new THREE.Group(); g.add(rig.root); G.compile(g);
}
// before a new road is made
export function setRoad() { RUN.seed = rival ? rival.seed : newSeed(); RUN.open = rival ? rival.open : null; path = []; at = 0; gone = passed = false; line = ''; $('rivalLine').textContent = ''; }
let phase = 0, gait = 0;
function stride(r, v, dt) {
  gait += (min(1, v / 3.5) - gait) * (1 - Math.exp(-11 * dt)); measure(r); phase += dt * (r.run ? cadence(r, v) : min(17, 1.5 + v * 1.75)); const s = Math.sin(phase) * gait * 0.82;
  r.model.rotation.set(0, 0, 0); r.model.position.set(0, 0, 0); r.armL.rotation.set(r.armBase ?? 0, 0, 0); r.armR.rotation.set(r.armBase ?? 0, 0, 0); r.legL.rotation.set(0, 0, 0); r.legR.rotation.set(0, 0, 0);
  if (r.run) sprint(r, { phase, spd: v, g: gait }); else { r.legL.rotation.x = s; r.legR.rotation.x = -s; r.armL.rotation.x += -s; r.armR.rotation.x += s; }
}
export function stopRival() { stop(); }
function stop() { if (ghost?.root.parent) ghost.root.removeFromParent(); }

export function updateRival(dt) {
  const p = G.player; if (!p || !G.running || G.attract) return;
  if (!p.dead && !p.rewinding && (!path.length || R.t - path.at(-1).t >= EVERY)) path.push({ t: R.t, x: p.pos.x, z: p.pos.z });
  if (!rival) return;
  const P = rival.path, end = P.at(-1); while (at < P.length - 2 && P[at + 1].t < R.t) at++;
  const a = P[at], b = P[min(at + 1, P.length - 1)], k = clamp((R.t - a.t) / (b.t - a.t || 1), 0, 1), x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k, over = R.t >= end.t;
  if (ghost) {
    const near = abs(z - p.pos.z) < 60 && !over; if (!near) stop(); else {
      if (ghost.root.parent !== G.scene) G.scene.add(ghost.root);
      const v = b.t > a.t ? hypot(b.x - a.x, b.z - a.z) / (b.t - a.t) : 0; ghost.root.position.set(x, groundAt(x, z), z); if (v > 0.6) { const want = Math.atan2(-(b.x - a.x), -(b.z - a.z)); ghost.root.rotation.y += Math.atan2(Math.sin(want - ghost.root.rotation.y), Math.cos(want - ghost.root.rotation.y)) * min(1, dt * 10); }
      stride(ghost, v, dt);
    }
  }
  if (over && !gone) { gone = true; stop(); if (!rival.bench && abs(end.z - p.pos.z) < 45) { const o = new THREE.Vector3(end.x, 1, end.z); smoke(o, 8); popup(o.setY(2.2), many() ? 'THIS IS WHERE THEY DIED' : `THE ${aWho(rival.species).replace(/^an? /, '').toUpperCase()} DIED HERE`, 'big'); } }
  if (!passed && !p.dead && p.maxLane > rival.lanes) { passed = true; C.points += 2000; toast('YOU OUTLIVED THEM +2000', 2.4); sfx.jingle?.(); burst(p.pos.clone().setY(2), { count: 40, color: [0xffd23a, 0xff5a7a, 0x5ad0ff, 0xffffff], speed: 7, up: 8, size: 0.11, life: 1.6 }); }
  const theirs = over ? rival.lanes : max(0, round(-z / LANE)), d = theirs - max(0, round(-p.pos.z / LANE));
  const say = passed ? `You are ${lanesOf(max(0, p.maxLane - rival.lanes))} past ${the().toLowerCase()}` : over ? `${the()} died on lane ${rival.lane}` : d > 0 ? `${the()} ${is()} ${lanesOf(d)} ahead` : d < 0 ? `${the()} ${is()} ${lanesOf(-d)} behind` : `${the()} ${is()} right next to you`;
  if (say !== line) $('rivalLine').textContent = line = say;
}
export function rivalResult() { // on the death screen
  const s = $('deadRival'); s.hidden = !rival; $('linkBtn').innerHTML = LABEL; if (!rival) return; const d = G.player.maxLane - rival.lanes, who = the().toLowerCase();
  s.textContent = d > 0 ? `You got ${lanesOf(d)} further than ${who}` : d < 0 ? `${the()} got ${lanesOf(-d)} further than you` : `You died on the same lane as ${who}`;
}
const LABEL = '<b>C</b> copy a link so a friend can race this life';
export async function copyLink() {
  const data = pack(); if (!data) return; const base = /^(localhost|127\.|\[::1\])/.test(location.hostname) || location.protocol === 'file:' ? HOME : location.origin + location.pathname, url = `${base}#life=${data}`; let done = true;
  try { await navigator.clipboard.writeText(url); } catch { const t = document.createElement('textarea'); t.value = url; document.body.append(t); t.select(); try { done = document.execCommand('copy'); } catch { done = false; } t.remove(); }
  $('linkBtn').innerHTML = done ? '<b>C</b> copied, now send it to somebody' : '<b>C</b> the browser would not let me copy it'; if (done) sfx.stamp(); $('linkBtn').blur();
}
addEventListener('hashchange', () => { if (!G.running || G.attract) read(); });
$('rivalNo').onclick = () => { refuse(); $('rivalNo').blur(); }; $('linkBtn').onclick = copyLink; read();
