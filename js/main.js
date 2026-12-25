import { RUN, newSeed } from './seed.js'; // first, always: see seed.js
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { G, LANE, rand, pick, laneOf, toast } from './game.js';
import { World, THEMES, warmUp } from './world.js';
import { Player, STYLES, announceStyle } from './player.js';
import { livingClones, runAction, updateActions, updatePowers, powerList, rechargeList, actionList, punt, equipVehicle, unequipVehicle, clearActions, stopBlink } from './actions.js';
import { updateFx, initFx, clearDecals, sfx, plastic, setMuted, audio, updateMusic } from './fx.js';
import { updatePhysics, clearPhysics } from './physics.js';
import { updateCombat, resetCombat, dash, kickPress, C } from './combat.js';
import { startMission, updateMission, endMission } from './mission.js';
import { startGame, updateGame, endGame, resetArcade } from './minigame.js';
import { drawMap } from './minimap.js';
import { adBreak } from './ads.js';
import { updateChaos, resetChaos, addChaos, EVENTS } from './chaos.js';
import { resetRoller, updateRoller, rollerGap, pushRollerBack, showBoth } from './roller.js';
import { stagePose, holdPose } from './title.js';
import { wipeSmear } from './smear.js';
import { GAMES } from './minigame.js';
import { startWork, updateWork, stopWork, workKey, working } from './work.js';
import { updateNotify, resetNotify } from './notify.js';
import { sixSeven, updateSixSeven, stopSixSeven, busy } from './sixseven.js';
import { answered, chaser, chaserInfo, setChaser, CHASERS } from './chaser.js';
import { warmRides } from './rides.js';
import { lifeEvent, updateLife, lifeKey, stopLife } from './lifeevents.js';
import { wed, updateWedding } from './wedding.js';
import { updatePinball } from './pinball.js';
import { updateBackrooms, resetBackrooms, exitRow, tookExit } from './backrooms.js';
import { warmBack } from './backkit.js';
import { humFrame } from './backsound.js';
import { updateBoss, resetBoss, bossRig } from './boss.js';
import { updateMarket, resetMarket } from './market.js';
import { updateAirport, resetAirport } from './airport.js';
import { updateFlatpakk, resetFlatpakk } from './flatpakk.js';
import { updatePaper, paperMesh } from './paper.js';
import { makeCharacter } from './characters.js';
import { groundMat, tickSurfaces } from './textures.js';
import { newRecord, tick, visit, R } from './record.js';
import { updateMoons, clearMoons, warmMoon } from './moons.js';
import { updateCombos, resetCombos, showCombos, warmCombos } from './combos.js';
import { updateFuneral, resetFuneral, yourFuneral, warmFuneral } from './funeral.js';
import { bury, updateGraves } from './graveyard.js';
import { setRoad, updateRival, rivalResult, copyLink, stopRival } from './rival.js';
import { updateBench, resetBench, resting, updateRest, restCamera, restKey, dusk, duskLight } from './bench.js';
import { died, obitFrame, closeObit, saveObit, warmObit } from './obituary.js';
import { initGfx, watchSpeed, gfxControl, texel } from './gfx.js';
import { warmShaders, seeThrough, inTurn, breathe, shadowKinds } from './warm.js';
import { initMood, resetMood, updateMood } from './mood.js';
import { resetWard } from './ward.js';
import { initCamera, updateCamera, placeCamera, parkCamera, startIntro, skipIntro, lensPass } from './camera.js';

// signs are painted on canvases, so the font has to be there first (but never wait long for it)
await Promise.race([document.fonts.load('90px "Lilita One"'), new Promise(r => setTimeout(r, 2000))]).catch(() => {});

// ---------------- renderer, scene, camera ----------------
const renderer = new THREE.WebGLRenderer({ powerPreference: 'high-performance' }); // edges are smoothed in the composer
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
document.getElementById('game').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 1000);
G.scene = scene; G.camera = camera; G.renderer = renderer;
// shiny studio reflections on every plastic surface
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.38;

window.G = G; // handy for poking at the game from the browser console

// over-saturated gradient sky dome
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: new THREE.Color(THEMES[0].skyTop) }, bot: { value: new THREE.Color(THEMES[0].skyBot) }, time: { value: 0 }, cloud: { value: 1 }, clouds: { value: 1 } },
  vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform vec3 top; uniform vec3 bot; uniform float time; uniform float cloud; uniform float clouds; varying vec3 vp;
    float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
    float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * n2(p); p *= 2.03; a *= .5; } return v; }
    void main(){
      float h = clamp(vp.y*1.4+0.25,0.,1.);
      vec3 col = mix(bot, top, pow(h,0.8));
      if (vp.y > 0.02 && cloud * clouds > 0.) {
        vec2 uv = vp.xz / (vp.y + 0.15) * 1.6 + vec2(time * 0.01, 0.);
        float c = smoothstep(0.5, 0.78, fbm(uv)) * smoothstep(0.02, 0.2, vp.y) * cloud;
        col = mix(col, mix(vec3(1.), bot, 0.25) * (0.8 + 0.25 * fbm(uv * 2.)), c * 0.85);
      }
      gl_FragColor = vec4(col, 1.);
    }`,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), skyMat);
scene.add(sky);

// stars for space
const starGeo = new THREE.BufferGeometry();
const sp = []; for (let i = 0; i < 1500; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(450); if (v.y > -50) sp.push(v.x, v.y, v.z); }
starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false }));
scene.add(stars);

const hemi = new THREE.HemisphereLight(0xcfe2f5, 0x66704a, 0.8);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffecc8, 2.7);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -26, near: 1, far: 90 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
// a cool light from up ahead, so characters stand out from the ground when seen from behind
const rim = new THREE.DirectionalLight(0xbfe0ff, 0.9);
scene.add(rim, rim.target);
scene.fog = new THREE.Fog(THEMES[0].skyBot, 70, 260);

// a huge floor under everything, so the world never ends in a void
const floor = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000).rotateX(-Math.PI / 2), groundMat('grass'));
floor.position.y = -0.7;
scene.add(floor);

// disco mirror ball (hidden until D)
const mirrorBall = new THREE.Mesh(new THREE.IcosahedronGeometry(3, 2), plastic(0xffffff, { metalness: 1, roughness: 0.05, flatShading: true }));
mirrorBall.visible = false;
scene.add(mirrorBall);
const discoLights = [0xff2a8a, 0x2affea, 0xffe02a].map(c => { const l = new THREE.PointLight(c, 0, 30); scene.add(l); return l; });

// multisampled, otherwise every edge goes jagged once effects are on
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth * renderer.getPixelRatio(), innerHeight * renderer.getPixelRatio(), { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.28, 0.5, 0.92);
composer.addPass(bloom);
composer.addPass(lensPass); // fisheye and double vision, off unless a view wants it
composer.addPass(new OutputPass());

addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

initFx(scene);
initMood({ scene, sun, hemi, rim, sky: skyMat.uniforms });
initGfx({ R: renderer, composer, bloom, sun, sky: skyMat });
// everything created above stays across restarts; the rest is cleared
const keep = new Set(scene.children);

initCamera(camera);

// ---------------- HUD ----------------
const $ = id => document.getElementById(id);
let purse = 0;
function scoreText(n) {
  if (n >= 1e7) return 'A LOT';
  return n.toLocaleString('en-US');
}
let best = 0, buffHtml = '';
try { best = +localStorage.getItem('crossanything.best') || 0; } catch {}
let shown = 0, lastCombo = 0;
const bump = el => { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); };
function updateHud(dt) {
  const p = G.player;
  G.score = C.points;
  // the score rolls up to its new value
  shown = C.points < shown ? C.points : Math.min(C.points, shown + Math.max(1, (C.points - shown) * Math.min(1, dt * 9)));
  $('score').textContent = scoreText(Math.round(shown));
  $('best').textContent = C.points > best && best > 0 ? 'new best!' : `best ${scoreText(best)}`;
  if (C.combo > lastCombo && C.combo >= 2) bump($('comboX'));
  lastCombo = C.combo;
  $('combo').hidden = C.combo < 2;
  if (C.combo >= 2) {
    $('comboN').textContent = `${C.combo} HITS`;
    $('comboX').textContent = `x${C.mult}`;
    $('comboBar').style.width = `${Math.max(0, C.timer / 2.6) * 100}%`;
    $('combo').style.setProperty('--heat', Math.min(1, C.combo / 30));
  }
  for (const [id, k, max] of [['cdK', 'kick', 0.36], ['cdT', 'tongue', 0.5], ['cdS', 'dash', 0.55]]) $(id).style.setProperty('--cd', Math.max(0, p.cd[k] / max));
  const gap = rollerGap();
  document.body.classList.toggle('danger', gap < 7 && !p.dead);
  $('speedlines').classList.toggle('on', (G.speedlines ?? 0) > 0 || (G.slow?.t ?? 0) > 0);
  if (G.running && G.coins > purse) C.points += (G.coins - purse) * 100; // you can't spend it, but it counts
  purse = G.coins; $('coins').textContent = G.coins;
  $('world').textContent = (lastTheme ?? G.world.theme(laneOf(p.pos.z))).name;
  $('worldBar').style.width = `${G.world.progress(laneOf(p.pos.z)) * 100}%`;
  $('warn').hidden = !(gap < 8 && !p.dead);
  $('stamina').firstElementChild.style.width = `${p.stamina * 100}%`;
  $('style').textContent = STYLES[p.style].name + (p.vehicle ? ` · on a ${p.vehicle.kind}` : '');
  const secs = v => v === Infinity ? '' : ` ${v.toFixed(1)}s`;
  $('fury').firstElementChild.style.width = `${C.fury * 100}%`;
  document.body.classList.toggle('fury', p.has('fury') && !p.dead);
  drawMap(dt); if (!busy()) updateNotify(dt, gap);
  const list = [...p.buffs].filter(([k, v]) => v > 0 && !['fury', 'tornado', 'giant', 'balloon', 'invisible', 'ghost', 'tiny', 'scrambled', 'ball', 'magnet'].includes(k)).map(([k, v]) => k + secs(v));
  list.push(...powerList());
  if (G.quake > 0 && G.quake < Infinity) list.push('earthquake');
  if (G.upsideDown > 0 && G.upsideDown < Infinity) list.push('upside-down');
  if (G.disco > 0 && G.disco < Infinity) list.push('disco');
  if (G.moonGravity > 0 && G.moonGravity < Infinity) list.push('moon gravity');
  if (G.boost > 0) list.push('Lane Juice');
  if (G.rush > 0) list.push('rush hour: double points');
  const waits = rechargeList();
  const html = list.map(t => `<div>${t}</div>`).join('') + (waits && `<p class="keyhint">${waits}</p>`);
  if (html !== buffHtml) $('buffs').innerHTML = buffHtml = html;
}
// every key, laid out like the real thing
const CAPS = Object.fromEntries(actionList().map(a => [a.key.toLowerCase(), a]));
const MORE = { ' ': ['Space', 'Jump', 'press it a moment before you land to bounce straight off. In the rocket it shoots.'], Shift: ['Shift', 'Dash', 'a quick burst. Hold it to sprint while your stamina lasts.'], ArrowUp: ['↑', 'Run', 'forwards.'], ArrowLeft: ['←', 'Left', 'run left.'], ArrowDown: ['↓', 'Back', 'run back, but only for a few lanes.'], ArrowRight: ['→', 'Right', 'right.'], Escape: ['Esc', 'Pause', 'stops everything, including whatever is behind you.'], Enter: ['Enter', 'Menu', 'starts a run, or goes to the main menu when you are dead.'] };
const ROWS = [['Escape', ...'1234567890-='], ['`', ...'qwertyuiop[]'], [...'asdfghjkl', "'", 'Enter'], ['Shift', ...'zxcvbnm,./', '?'], [' ', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight']];
const capInfo = k => MORE[k] ?? (CAPS[k] && [CAPS[k].key, CAPS[k].name, CAPS[k].desc]);
$('legendList').innerHTML = ROWS.map((r, i) => `<div class="kr r${i}">${r.map(k => { const [cap, name] = capInfo(k); return `<button type="button" class="cap${k.length > 1 || k === ' ' ? ' sys k' + (k === ' ' ? 'Space' : k) : ''}" data-k="${k === '"' ? '&quot;' : k}"><b>${cap}</b><span>${name}</span></button>`; }).join('')}</div>`).join('');
function showCap(k, tap) {
  const info = capInfo(k); if (!info) return;
  for (const c of $('legendList').querySelectorAll('.cap')) { const me = c.dataset.k === k; c.classList.toggle('lit', me); if (me && tap) { c.classList.remove('tap'); void c.offsetWidth; c.classList.add('tap'); } }
  $('capInfo').innerHTML = `<b>${info[0]}</b><span><strong>${info[1]}</strong> ${info[2]}</span>`; if (tap) sfx.key();
}
for (const c of $('legendList').querySelectorAll('.cap')) { c.onpointerenter = c.onfocus = () => showCap(c.dataset.k); c.onclick = () => showCap(c.dataset.k, true); }

// ---------------- chaos events ----------------
addChaos(() => adBreak()); addChaos(() => startWork()); addChaos(() => startWork()); G.life = lifeEvent; G.work = startWork; G.eye = camera;
G.chaos = EVENTS;

// ---------------- game flow ----------------
function clearScene() {
  for (const o of [...scene.children]) if (!keep.has(o)) scene.remove(o);
}
let introduced = false, lastKey = '';
function wipe() {
  bury(); resetBench(); stopRival();
  endMission(); endGame(); resetArcade(); stopSixSeven(); wipeSmear(); stopWork(); stopLife(); resetNotify(); resetBoss(); resetMarket(); resetAirport(); resetFlatpakk(); resetMood(); resetWard(); lastKey = '';
  closeObit(); clearMoons(); resetCombos(); resetFuneral(); newRecord(); resetBackrooms();
  clearScene();
  G.kHeld = undefined; shown = 0;
  clearActions(); stopBlink();
  clearPhysics();
  clearDecals();
  resetCombat();
  Object.assign(G, { coins: 0, score: 0, worldScale: 1, freeze: 0, disco: 0, quake: 0, slow: { t: 0, scale: 1 }, hitstop: 0, cine: 0, speedlines: 0, boost: 0, moonGravity: 0, night: 0, jelly: 0, rush: 0, upsideDown: 0, camShake: 0, duckMode: false, paused: false });
}
function newGame() {
  wipe(); G.attract = false; setRoad();
  G.world = new World();
  G.player = new Player('frog');
  G.world.ensure(-9, 34);
  resetRoller();
  lastTheme = null;
  resetChaos();
  $('dead').hidden = true;
  $('vhs').hidden = true;
  document.getElementById('toast').classList.remove('on');
  startIntro(!introduced); introduced = true; // a look back at what is chasing you
}
G.onDeath = (cause, by, lane) => { died(cause, by, lane, working()); yourFuneral(livingClones()); };
G.showDead = () => {
  const isBest = C.points > best; R.best = isBest;
  if (isBest) { best = C.points; try { localStorage.setItem('crossanything.best', String(best)); } catch {} }
  $('deadScore').textContent = C.points.toLocaleString('en-US');
  $('deadBest').textContent = isBest ? 'New best!' : `Best ${best.toLocaleString('en-US')}`;
  $('deadBest').classList.toggle('new', isBest);
  $('deadLanes').textContent = G.player.maxLane; $('deadCombo').textContent = C.bestCombo; $('deadCoins').textContent = G.coins;
  document.getElementById('toast').classList.remove('on');
  rivalResult(); $('dead').hidden = false;
};
G.onRewound = () => { $('vhs').hidden = true; };
G.onRewindStart = () => { $('dead').hidden = true; closeObit(true); };

function setPause(on) {
  if (on && (!G.running || G.player?.dead || G.paused)) return;
  G.userPaused = on; $('pause').hidden = !on; G.keys.clear();
}
$('resume').onclick = () => setPause(false);
for (const el of document.querySelectorAll('.gfx')) gfxControl(el, () => { document.activeElement?.blur(); sfx.key(); });
function showKeys(open) { $('legend').hidden = !open; if (G.running && !G.player.dead) { setPause(open); $('pause').hidden = true; } }
const press = (id, fn) => { $(id).onclick = () => { fn(); $(id).blur(); }; }; // or the space bar would press it again
press('keysBtn', () => showKeys($('legend').hidden)); press('keysClose', () => showKeys(false)); press('pauseBtn', () => setPause(!G.userPaused));
press('musicBtn', () => { audio.music = !audio.music; $('musicBtn').textContent = audio.music ? 'music on' : 'music off'; });
press('soundBtn', () => { setMuted(!audio.muted); $('soundBtn').textContent = audio.muted ? 'sound off' : 'sound on'; });

function start() {
  audio.unlocked = true; setPause(false);
  document.activeElement?.blur();
  document.body.classList.remove('title');
  $('overlay').hidden = true;
  if (!G.running) { G.running = true; }
  newGame();
}
$('play').onclick = () => (answered() ? start() : openQuiz(true));
$('again').onclick = start;

// Back to the title screen
function toMenu() {
  if (!G.running) return;
  setPause(false); wipe(); parkCamera(); camera.up.set(0, 1, 0);
  G.running = false; G.world = G.player = null; G.keys.clear(); lastTheme = null; // titleScene sets the stage again
  const day = THEMES[0]; skyMat.uniforms.top.value.set(day.skyTop); skyMat.uniforms.bot.value.set(day.skyBot); skyMat.uniforms.cloud.value = 1; scene.fog.color.set(day.skyBot);
  sun.intensity = 2.7; hemi.intensity = 0.8; stars.material.opacity = 0; mirrorBall.visible = false; for (const l of discoLights) l.intensity = 0;
  floor.material = groundMat(day.tex); floor.position.x = floor.position.z = 0; floor.visible = true;
  document.body.classList.remove('danger', 'fury'); document.body.classList.add('title');
  document.activeElement?.blur(); $('dead').hidden = $('vhs').hidden = true; $('overlay').hidden = false; $('combo').hidden = true; $('buffs').innerHTML = buffHtml = ''; $('toast').classList.remove('on'); $('speedlines').classList.remove('on');
}
$('menuBtn').onclick = toMenu; $('saveBtn').onclick = () => { saveObit(); $('saveBtn').blur(); }; showCombos(); warmObit();

// ---------------- the question ----------------
// Asked once, before your first run. After that only the button on the menu brings it back.
let thenPlay = false;
const picked = () => $('sheet').elements.fear.value;
function showFear() {
  const c = chaserInfo();
  $('fear').hidden = !answered(); $('fear').innerHTML = `<small>Running from</small><b>${c.name}</b><u>change</u>`;
  document.body.classList.toggle('taxes', chaser() === 'taxes'); $('mapWho').textContent = c.short; $('warn').textContent = c.warn;
  $('mapIcon').src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'>${chaser() === 'taxes' ? "<rect width='24' height='24' rx='6' fill='#c8201c'/><path d='M6 4h12v16l-2-1.500-2 1.500-2-1.500-2 1.500-2-1.500-2 1.500z' fill='#fff6dc'/><path d='M8.500 8h7M8.500 11h7M8.500 14h4' stroke='#c8201c' stroke-width='1.500'/>" : "<rect width='24' height='24' rx='6' fill='#2a1238'/><path d='M4 10l7 3-1 3-6-2zM20 10l-7 3 1 3 6-2z' fill='#ff2a1a'/>"}</svg>`);
}
function openQuiz(play) {
  thenPlay = play; $('sheet').reset(); $('lock').disabled = true; $('stamp').hidden = true;
  $('quizDate').textContent = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  if (answered()) { $('sheet').elements.fear.value = chaser(); $('lock').disabled = false; }
  $('quiz').hidden = false; document.activeElement?.blur(); sfx.whoosh();
}
function choose(k) { if ($('stamp').hidden) { $('sheet').elements.fear.value = k; $('lock').disabled = false; sfx.scribble(); } }
function lockIn() {
  if (!CHASERS[picked()] || !$('stamp').hidden) return;
  $('stamp').hidden = false; sfx.stamp();
  if (picked() !== chaser() || !answered()) introduced = false; // meet the new one properly
  setChaser(picked()); showFear();
  setTimeout(() => { $('quiz').hidden = true; if (thenPlay) start(); }, 850);
}
$('sheet').onsubmit = e => { e.preventDefault(); lockIn(); };
for (const r of $('sheet').elements.fear) r.onchange = () => choose(r.value);
$('fear').onclick = () => openQuiz(false);
function quizKey(e) {
  const k = e.key.toLowerCase();
  if (k === 'tab') return;
  e.preventDefault(); if (e.repeat) return;
  if (k === 'a' || k === 'arrowup' || k === 'arrowleft') choose('death');
  else if (k === 'b' || k === 'arrowdown' || k === 'arrowright') choose('taxes');
  else if (k === 'enter' || (k === ' ' && document.activeElement === $('lock'))) lockIn();
  else if (k === 'escape' && $('stamp').hidden) $('quiz').hidden = true;
}
showFear();

// ---------------- input ----------------
addEventListener('keydown', e => {
  if (document.body.classList.contains('loading')) return;
  const k = e.key;
  audio.unlocked = true;
  if (!$('quiz').hidden) { if (!e.ctrlKey && !e.metaKey && !e.altKey) quizKey(e); return; }
  if (!$('legend').hidden && k !== 'Escape') { if (!e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); showCap(k.length === 1 ? k.toLowerCase() : k, true); } return; }
  if (resting() && !G.userPaused && !e.ctrlKey && !e.metaKey && !e.altKey && restKey(k, e.repeat)) { e.preventDefault(); return; }
  if (working() && !G.userPaused && k !== 'Escape') { if (!e.ctrlKey && !e.metaKey) workKey(e); return; }
  if (k === 'Escape') { if (!$('legend').hidden) { $('legend').hidden = true; if (G.running) setPause(false); } else setPause(!G.userPaused); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return; // leave browser shortcuts alone
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(k)) e.preventDefault();
  if (k === 'Enter' && document.activeElement?.closest('.gfx')) return; // the button wants it
  if (k === 'Enter' && G.userPaused) { e.preventDefault(); setPause(false); return; }
  const over = G.running && G.player?.dead && G.player.shown;
  if (k === 'Enter') { // a held key must not run through the menu into a new game
    if (!G.running && document.activeElement === $('fear')) return; // the button wants it
    e.preventDefault(); if (e.repeat) return;
    if (over) toMenu(); else if (!G.running) $('play').onclick();
    return;
  }
  if (k === ' ' && over) { e.preventDefault(); if (!e.repeat) start(); return; }
  if (k.toLowerCase() === 'c' && over) { if (!e.repeat) copyLink(); return; }
  if (k.toLowerCase() === 's' && over) { if (!e.repeat) saveObit(); return; }
  if (/^[,./'[\]\-=`?]$/.test(k)) e.preventDefault(); // Firefox opens its search box on / and '
  if (!G.running || G.paused || G.userPaused) return;
  if (!G.mission && !busy() && !e.repeat && lifeKey(k.length === 1 ? k.toLowerCase() : k)) return; // a life event has this key
  G.keys.add(k.length === 1 ? k.toLowerCase() : k);
  skipIntro(); // already moving? get on with it
  if (e.repeat || G.mission || busy()) return; // the rocket reads held keys directly
  if (!/^(Arrow.*|Shift| )$/.test(k)) { const six = lastKey === '6'; lastKey = k; if (k === '7' && six && !G.handsFull && sixSeven(camera)) return; }
  if (k === ' ') G.player.jump();
  else if (k === 'Shift') dash();
  else if (/^[a-z0-9,./'[\]\-=`?]$/i.test(k)) runAction(k.toLowerCase());
});
addEventListener('keyup', e => { G.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key); if (e.key === 'Shift') G.keys.delete('Shift'); });
addEventListener('blur', () => { G.keys.clear(); if (G.running) setPause(true); });
addEventListener('pointerdown', () => { audio.unlocked = true; });

// ---------------- the loop ----------------
let lastTheme = null, last = performance.now(), prev = last;
const tmpTop = new THREE.Color(), tmpBot = new THREE.Color();

// the shadow camera moves in whole shadow-map texels, so shadow edges don't crawl as you run
function placeSun(x, z) {
  const t = texel(), sx = Math.round(x / t) * t, sz = Math.round((z - 7) / t) * t;
  sun.target.position.set(sx, 0, sz); sun.position.set(sx - 13, 24, sz + 9);
  rim.target.position.set(x, 0, z); rim.position.set(x + 6, 9, z - 14);
}

// Crossing into the pizza world: up in the rocket, down through the crust.
function blastOff() {
  const p = G.player;
  p.buffs.clear(); p.riding = p.dive = p.tongue = null; p.vel.set(0, 0, 0); clearActions(); resetChaos(); clearPhysics();
  Object.assign(G, { cine: 0, freeze: 0, quake: 0, upsideDown: 0 }); G.slow.t = 0;
  parkCamera();
  startMission(() => {
    p.rig.root.visible = true; if (p.rig.pet) p.rig.pet.visible = true;
    p.pos.y = 26; p.vy = -14; p.onGround = false; p.history = []; p.grace = 3;
    pushRollerBack(17);
    placeCamera(p.pos.clone().add(new THREE.Vector3(2, 6, 9)), p.pos);
    G.keys.clear();
  });
}
// The ground gave way over the backrooms: everything you had going stays up there
function letGo() {
  const p = G.player; p.buffs.clear(); updateActions(0); p.riding = p.dive = p.tongue = null; clearActions(); resetChaos(); clearPhysics();
  Object.assign(G, { cine: 0, freeze: 0, quake: 0, upsideDown: 0, night: 0, disco: 0, jelly: 0, duckMode: false }); G.slow.t = 0;
}
// Walked into an arcade cabinet
function playArcade(lane) {
  const { game, mesh } = lane.arcade;
  lane.group.remove(mesh); lane.tall = lane.tall.filter(t => t.obj !== mesh); lane.arcade = null; playGame(game);
}
// Reached the penalty spot. Score even one and you celebrate all the way off the pitch
function takePenalty(lane) {
  const game = GAMES.find(g => g.id === 'penalty'); lane.penalty = false; if (!game) return;
  if (G.player.vehicle) unequipVehicle();
  playGame(game, ({ points }) => { if (points > 0) { const p = G.player; p.slide = true; p.slideT = 0; p.vel.set(0, 0, -9); setTimeout(() => { if (p.slide) { toast('GOOOOOAL', 2.4); sfx.roar(); sfx.jingle(); } }, 900); } });
}
// Reached the altar. Get the ring on and you leave married, with tin cans; if not, you keep the toaster
function marry(lane) {
  const game = GAMES.find(g => g.id === (lane.altar.game ?? 'ring')); if (!game || lane.altar.state !== 'wait') return; lane.altar.state = 'done';
  if (G.player.vehicle) unequipVehicle();
  playGame(game, ({ won }) => (lane.altar.then ?? wed)(won, lane));
}
// Any other row with a game on it: lane.play = { id, then(result, lane) }
function playHere(lane) {
  const { id, then } = lane.play, game = GAMES.find(g => g.id === id); lane.play = null; if (!game) return;
  if (G.player.vehicle) unequipVehicle();
  playGame(game, result => then?.(result, lane));
}
function playGame(game, then) {
  const p = G.player, spot = p.pos.clone();
  p.buffs.clear(); p.riding = p.dive = p.tongue = null; p.vel.set(0, 0, 0); clearActions(); resetChaos(); clearPhysics();
  Object.assign(G, { cine: 0, freeze: 0, quake: 0, upsideDown: 0, disco: 0, moonGravity: 0 }); G.slow.t = 0; document.body.classList.remove('danger');
  parkCamera();
  startGame(game, result => {
    p.rig.root.visible = true; if (p.rig.pet) p.rig.pet.visible = true;
    p.pos.copy(spot).setY(0); p.vy = 0; p.history = []; p.grace = 3; pushRollerBack(17);
    placeCamera(p.pos.clone().add(new THREE.Vector3(2, 6, 9)), p.pos); G.keys.clear(); then?.(result);
  });
}
function miniFrame(dt, real) {
  const p = G.player, s = G.mini.sky;
  skyMat.uniforms.top.value.lerp(tmpTop.set(s.top), real * 8); skyMat.uniforms.bot.value.lerp(tmpBot.set(s.bot), real * 8);
  stars.material.opacity *= 1 - Math.min(1, real * 6);
  scene.fog.near = s.near ?? 70; scene.fog.far = s.far ?? 260; floor.visible = false;
  updateGame(dt, camera, real);
  sun.target.position.set(p.pos.x, 420, p.pos.z); sun.position.set(p.pos.x - 13, 444, p.pos.z + 9);
  rim.target.position.copy(sun.target.position); rim.position.set(p.pos.x + 6, 430, p.pos.z - 14);
  sky.position.copy(camera.position); stars.position.copy(camera.position);
  updateFx(dt); updateHud(real);
  if (!G.mission) { scene.fog.near = 70; scene.fog.far = 260; floor.visible = true; }
}
function missionFrame(dt, real) {
  const p = G.player;
  skyMat.uniforms.top.value.lerp(tmpTop.set(0x04040f), real * 5); skyMat.uniforms.bot.value.lerp(tmpBot.set(0x241a4a), real * 5); skyMat.uniforms.cloud.value = 0;
  stars.material.opacity += (1 - stars.material.opacity) * real * 4;
  scene.fog.near = 400; scene.fog.far = 1500; floor.visible = false;
  updateMission(dt, camera, real);
  sun.target.position.set(p.pos.x, 420, p.pos.z); sun.position.set(p.pos.x - 13, 440, p.pos.z + 16);
  rim.target.position.copy(sun.target.position); rim.position.set(p.pos.x + 6, 430, p.pos.z - 14);
  sky.position.copy(camera.position); stars.position.copy(camera.position);
  updateFx(dt); updateHud(real);
  if (!G.mission) { scene.fog.near = 70; scene.fog.far = 260; floor.visible = true; }
}

// Title screen: the frog stands by the road and boots whatever comes past.
let titleT = 0;
function titleScene(dt) {
  if (!G.world) {
    G.attract = true;
    Object.assign(G, { slow: { t: 0, scale: 1 }, hitstop: 0, cine: 0, coins: 5 });
    do { G.world?.dispose(); RUN.seed = newSeed(); RUN.open = null; G.world = new World(); G.world.ensure(-9, 24); } while (![...G.world.lanes.values()].some(l => l.type === 'road' && l.i < 7 && G.world.lane(l.i - 1).type === 'ground'));
    const road = [...G.world.lanes.values()].filter(l => l.type === 'road' && G.world.lane(l.i - 1).type === 'ground').sort((a, b) => a.i - b.i)[0];
    G.player = new Player('frog');
    G.player.pos.set(0, 0, road.z + 1.5); G.player.road = road;
    // clear the lanes between the camera and the frog
    for (const l of G.world.lanes.values()) if (l.i < road.i) { for (const t of l.tall) l.group.remove(t.obj); for (const pr of l.props) l.group.remove(pr.mesh); for (const c of l.coins) l.group.remove(c); l.tall = []; l.props = []; l.coins = []; }
    // nor anything standing where the pose goes
    const here = G.world.lane(laneOf(G.player.pos.z)); for (const o of here.obstacles) if (o.obj && Math.abs(o.x) < 2.2) here.group.remove(o.obj); for (const t of here.tall) if (Math.abs(t.x) < 2.2) here.group.remove(t.obj); for (const pr of here.props) if (Math.abs(pr.mesh.position.x) < 2.2) here.group.remove(pr.mesh);
    G.player.stance = stagePose(G.player, G.pose);
  }
  const p = G.player, road = p.road;
  G.camShake = Math.max(0, G.camShake - dt * 1.5);
  let ts = 1;
  if (G.hitstop > 0) { G.hitstop -= dt; ts = 0.02; }
  const w = dt * ts;
  titleT -= dt;
  const near = road.movers.find(m => (p.pos.x - m.x) * road.dir > 0 && Math.abs(m.x - p.pos.x) < m.w / 2 + 1.5);
  if (near && titleT <= 0 && p.stance.kicks) { titleT = 1.1; kickPress(); }
  p.vel.set(0, 0, 0); p.yaw += ((p.spinT > 0 ? 0 : p.stance.yaw) - p.yaw) * Math.min(1, dt * 5);
  G.world.update(w); p.animate(w, false); holdPose(p); updateCombat(w); updatePhysics(w); updateFx(w);
  placeSun(p.pos.x, p.pos.z);
  const a = Math.sin(G.time * 0.16) * 0.25, sh = Math.min(1, G.camShake) ** 2 * 0.12;
  camera.fov = 42; camera.updateProjectionMatrix();
  camera.position.set(p.pos.x - 2.6 + a * 3 + rand(-sh, sh), 2.3 + rand(-sh, sh), p.pos.z + 6.6);
  camera.lookAt(p.pos.x - 1.7, 1.75, p.pos.z - 1.5);
  sky.position.copy(camera.position);
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  watchSpeed((now - prev) / 1000);
  prev = now;
  const live = G.running && G.world && !G.paused && !G.userPaused;
  if (live || !G.running) G.time += dt;
  tickSurfaces(G.time);
  const over = G.running && G.player?.dead; audio.hush = !!(over && G.player.shown);
  if (G.world && G.player) updateMusic(over ? 'DEATH' : G.mini?.silent ? '' : G.mission && !G.mini?.quiet ? 'MISSION' : G.running ? (G.world.theme(laneOf(G.player.pos.z)).track ?? G.world.theme(laneOf(G.player.pos.z)).name) : 'ROADS', { heat: G.player.has('fury') || C.combo >= 10 ? 2 : C.combo >= 4 ? 1 : 0, slow: (G.slow?.t ?? 0) > 0, quiet: !live, fade: 1 - (G.running ? G.calm ?? 0 : 0) });
  humFrame();

  if (live) {
    const p = G.player;
    if (busy()) { updateSixSeven(dt, camera); updateHud(dt); composer.render(); return; }
    if (working()) { // at your desk: the world waits, what is behind you doesn't
      G.worldScale = 1; updateRoller(dt, Math.min(1, p.maxLane / 220), 0.4); if (p.dead) stopWork(); else { updateWork(dt); p.animate(dt, false); } updateBoss(dt); updateFx(dt); updateCamera(dt); updateHud(dt); composer.render(); return;
    }
    // timers
    for (const k of ['freeze', 'disco', 'quake', 'boost', 'moonGravity', 'night', 'jelly', 'rush', 'upsideDown']) G[k] = Math.max(0, (G[k] ?? 0) - dt);
    updatePowers(dt);
    G.camShake = Math.max(0, G.camShake - dt * 1.5);
    G.cine = Math.max(0, (G.cine ?? 0) - dt);
    G.speedlines = Math.max(0, (G.speedlines ?? 0) - dt);
    // hit-stop freezes everything for a few frames; slow motion scales time
    let ts = 1;
    if (G.hitstop > 0) { G.hitstop -= dt; ts = 0.02; }
    else if (G.slow?.t > 0) { G.slow.t -= dt; ts = G.slow.scale; }
    G.worldScale = G.freeze > 0 ? 0 : (G.boost > 0 ? 2 : 1) * (G.sixth > 0 ? 0.3 : 1) * (G.lifePace ?? 1);
    const wdt = dt * ts, pdt = dt * (ts < 1 ? Math.max(ts, ts * 1.6) : 1);

    if (G.mission) { (G.mini ? miniFrame : missionFrame)(wdt, dt); composer.render(); return; }

    G.world.ensure(p.maxLane - 11, p.maxLane + 34);
    G.world.update(wdt);
    updateBench(dt); updateGraves(pdt); updateRival(pdt);
    if (resting()) updateRest(dt); else p.update(pdt);
    updateCombat(pdt);
    updateActions(pdt);
    updatePhysics(wdt * (G.freeze > 0 ? 0 : 1));
    updateRoller(wdt, Math.min(1, p.maxLane / 220), Math.min(1, G.creep ?? G.lifePace ?? 1)); updateWedding(wdt); updatePinball(pdt);
    updateCombos(pdt); updateFuneral(wdt);
    if (!p.dead && !p.rewinding) tick(dt, rollerGap());

    updateBackrooms(dt, wdt * G.worldScale, letGo);
    // genre changes
    let theme = G.world.theme(laneOf(p.pos.z)); if (theme.drop && !G.under) theme = lastTheme ?? theme; // you don't know yet
    if (theme !== lastTheme) {
      visit('worlds', theme.name);
      if (lastTheme && !theme.quiet && !lastTheme.quiet) { toast(theme.name, 2); if (!theme.drop) sfx.ding(); }
      if (theme.pitch) sfx.whistle();
      if (theme.autoRun) setTimeout(() => { if (G.running && !G.player.dead) toast('HOLD ↓ TO STOP RUNNING', 3); }, lastTheme ? 2100 : 4200);
      const ride = theme.bike ? 'bicycle' : theme.ride; // some worlds lend you something to ride
      if (p.vehicle?.fromTheme && p.vehicle.kind !== ride) unequipVehicle();
      if (ride && !p.vehicle) equipVehicle(ride, 0, true);
      lastTheme = theme;
      if (theme.mission && !p.dead) blastOff();
    }
    const cab = !p.dead && !G.mission && G.world.lane(laneOf(p.pos.z));
    // the penalty and the altar start anywhere along their row, and nobody gets past them: jump, ride or fly over and it starts when you land.
    // The 0.3 is so that bumping into something standing on the row counts too
    if ((theme.altar || theme.pitch || theme.play) && !G.mission && !p.dead && !p.rewinding && !p.riding && !p.dive && !p.flying && p.pos.y < 2) for (const l of G.world.lanes.values()) if ((l.penalty || l.altar?.state === 'wait' || l.play) && G.world.theme(l.i) === theme && p.pos.z < l.z + LANE / 2 + 0.3 && l.z - p.pos.z < 60) { (l.penalty ? takePenalty : l.play ? playHere : marry)(l); if (G.mission) return; break; }
    const way = exitRow(), doors = way && GAMES.find(g => g.id === 'exit'); if (doors) { if (p.vehicle) unequipVehicle(); playGame(doors, r => tookExit(way, r)); return; } else if (way) tookExit(way, {});
    if (cab?.arcade && Math.abs(cab.arcade.x - p.pos.x) < 1.15 && Math.abs(cab.z - p.pos.z) < 1 && p.pos.y < 2) playArcade(cab);

    updateChaos(dt, wdt * (G.freeze > 0 ? 0 : 1)); updateLife(dt, wdt * (G.freeze > 0 ? 0 : 1)); updateBoss(dt); updateMarket(pdt); updateAirport(pdt); updateFlatpakk(pdt); updatePaper(wdt * (G.freeze > 0 ? 0 : 1));

    // jelly hour: every lane wobbles
    if (G.jelly > 0) for (const l of G.world.lanes.values()) l.group.scale.set(1 + Math.sin(G.time * 8 + l.i) * 0.08, l.plan?.s ? 1 : 1 + Math.sin(G.time * 11 + l.i) * 0.5, 1); // ramps stay put, you are standing on them
    else for (const l of G.world.lanes.values()) l.group.scale.set(1, 1, 1);

    // sky, light, disco, night
    tmpTop.set(theme.skyTop); tmpBot.set(theme.skyBot);
    if (G.night > 0) { tmpTop.set(0x050518); tmpBot.set(0x1a1040); }
    if (G.disco > 0) { tmpTop.setHSL((G.time * 0.5) % 1, 1, 0.3); tmpBot.setHSL((G.time * 0.5 + 0.5) % 1, 1, 0.5); }
    const cut = G.cut ? 1 : dt * 2; G.cut = false;
    dusk(tmpTop, tmpBot);
    skyMat.uniforms.top.value.lerp(tmpTop, cut);
    skyMat.uniforms.bot.value.lerp(tmpBot, cut);
    scene.fog.color.copy(skyMat.uniforms.bot.value);
    floor.material = groundMat(theme.tex);
    floor.position.x = p.pos.x; floor.position.z = p.pos.z; floor.visible = !p.falling;
    const dark = G.night > 0 || theme.name === 'SPACE';
    skyMat.uniforms.time.value = G.time;
    skyMat.uniforms.cloud.value = dark || theme.indoors || theme.name === 'THE FLOOR IS LAVA' ? 0 : 1;
    sun.intensity += ((G.night > 0 ? 0.15 : G.disco > 0 ? 0.5 : theme.name === 'THE FLOOR IS LAVA' ? 1.3 : theme.name === 'SPACE' ? 2.1 : theme.sun ?? theme.mood?.sun ?? 2.7) - sun.intensity) * cut;
    hemi.intensity += ((G.night > 0 ? 0.25 : theme.mood?.hemi ?? 0.8) - hemi.intensity) * dt * 2;
    updateMood(dt, theme);
    stars.material.opacity += ((dark ? 1 : 0) - stars.material.opacity) * dt * 2;
    mirrorBall.visible = G.disco > 0;
    discoLights.forEach((l, i) => {
      l.intensity = G.disco > 0 ? 60 : 0;
      l.position.copy(p.pos).add(new THREE.Vector3(Math.cos(G.time * 3 + i * 2) * 6, 4, Math.sin(G.time * 3 + i * 2) * 6 - 4));
    });
    mirrorBall.position.copy(p.pos).add(new THREE.Vector3(0, 14, -14));
    mirrorBall.rotation.y += dt;

    placeSun(p.pos.x, p.pos.z); duskLight(sun, rim, hemi);
    sky.position.copy(camera.position);
    stars.position.copy(camera.position);

    updateFx(wdt);
    if (resting()) restCamera(dt); else updateCamera(dt);
    updateMoons(dt);
    updateHud(dt);
  } else if (!G.running) {
    titleScene(dt);
  }
  composer.render();
  if (over) obitFrame(renderer.domElement); // the photo has to be taken before the browser clears the canvas
}
// draw one of everything now, both chasers and the lens included, so the opening shot doesn't stall on shaders
const early = o => { const was = renderer.getRenderTarget(); renderer.setRenderTarget(composer.readBuffer); renderer.compile(o, camera, scene); renderer.setRenderTarget(was); }; early.n = 0;
const { tidy, tall } = await warmUp(breathe, early), rides = warmRides(makeCharacter('frog'));
await breathe(88);
scene.add(rides, bossRig(), paperMesh(), warmMoon(), warmCombos(), warmFuneral(), shadowKinds(), warmBack());
resetRoller(); showBoth();
lensPass.enabled = true;
// compile a model's shaders in the background, for the same buffer the game draws into
const compile = obj => { const was = renderer.getRenderTarget(); renderer.setRenderTarget(composer.readBuffer); const done = renderer.compileAsync(obj, camera, scene); renderer.setRenderTarget(was); return done; };
await breathe(90); await compile(scene); loading(94); await breathe(95);
composer.render();
lensPass.enabled = false;
tidy(); clearScene();
// the menu is ready before the curtain goes up
titleScene(0.016); await breathe(97); await compile(scene); composer.render(); loading(100);
G.compile = compile; // from here on the characters, minigames and life events get themselves ready behind the menu
G.seeThrough = seeThrough; G.inTurn = inTurn; setTimeout(() => warmShaders({ tall, rides }), 50);
requestAnimationFrame(frame);
document.body.classList.remove('loading');
