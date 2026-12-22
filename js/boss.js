import * as THREE from 'three';
import { G, clamp, laneOf, pick, rand } from './game.js';
import { sfx, sfxAt } from './fx.js';
import { C } from './combat.js';
import { startWork, working } from './work.js';
import { MATTE, GLOSS, pill, at, size, group, ball, slab, rod, tube, weld } from './kit.js';

// Your boss: a head the size of a van that floats over the office, watches you, and hands out work.
const FACE = 0xd4654d, HAIR = 0x4a3426, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const SAY = {
  hello: ['OH GOOD. YOU’RE HERE', 'NICE OF YOU TO JOIN US', 'YOU’RE LATE. FOR WHAT? EVERYTHING'],
  watch: ['WALK FASTER', 'I CAN SEE YOU', 'THIS COULD HAVE BEEN AN EMAIL', 'WE’RE LIKE A FAMILY HERE', 'IS THAT A PERSONAL CROSSING?', 'SMILE. IT’S IN YOUR CONTRACT', 'WE HAD PIZZA ONCE. REMEMBER THAT', 'LUNCH? INTERESTING', 'MY DOOR IS ALWAYS OPEN. IT FELL OFF', 'QUICK QUESTION. IT’S LONG', 'I’M NOT HERE. CARRY ON', 'ARE YOU BLINKING ON MY TIME?'],
  broke: ['THAT’S COMING OUT OF YOUR PAY', 'THAT WAS LEASED', 'HE WAS MY BEST CHAIR', 'I’M WRITING THIS DOWN', 'HR WILL HEAR ABOUT THIS'],
  call: ['YOU. YES, YOU', 'GOT A SECOND? GREAT', 'DROP EVERYTHING', 'TINY FAVOUR', 'WHILE YOU’RE UP', 'ONE MORE THING'],
  after: ['DON’T GET COMFY', 'THERE’S MORE WHERE THAT CAME FROM', 'WAS THAT SO HARD?', 'OFF YOU GO. FASTER'],
  bye: ['SEE YOU MONDAY', 'THAT’S HALF A DAY’S HOLIDAY', 'WHO’S GOING TO DO YOUR WORK? YOU. LATER'],
};
const used = {};
const line = kind => { if (!used[kind]?.length) used[kind] = [...SAY[kind]].sort(() => Math.random() - 0.5); return used[kind].pop(); };

let rig = null, box = null, S = null;
export function bossRig() {
  if (rig) return rig.root;
  const root = group(), head = group(), still = group(), lids = [], eyes = [], brows = [];
  still.add(size(ball(1, FACE, MATTE, 40, 30), 0.88, 1.06, 0.86), at(size(ball(0.52, FACE, MATTE, 24, 18), 1, 0.8, 0.8), -0.36, -0.55, 0.3), at(size(ball(0.52, FACE, MATTE, 24, 18), 1, 0.8, 0.8), 0.36, -0.55, 0.3), at(size(ball(0.4, FACE, MATTE, 20, 14), 1.25, 0.7, 0.8), 0, -0.86, 0.36));
  still.add(at(size(ball(0.2, 0xc65540, MATTE, 20, 14), 0.95, 1.05, 1.1), 0, -0.04, 0.9)); // nose
  for (const s of [-1, 1]) {
    still.add(at(size(ball(0.2, FACE, MATTE, 16, 12), 0.5, 1.15, 0.8), s * 0.9, 0.02, 0), at(size(ball(0.16, HAIR, MATTE, 14, 10), 0.75, 2, 1.7), s * 0.8, 0.44, 0.08)); // ears, sideburns
    still.add(at(size(ball(0.225, 0xf6f2e6, GLOSS, 24, 18), 1.05, 1, 0.75), s * 0.33, 0.26, 0.66), at(size(ball(0.2, 0xb8503d, MATTE, 16, 10), 1.1, 0.4, 0.5), s * 0.34, 0.03, 0.72)); // eyes, bags under them
    const eye = at(group(at(ball(0.088, 0x17181b, GLOSS, 16, 12), 0, 0, 0.165), at(ball(0.026, 0xffffff, GLOSS, 8, 6), 0.03, 0.035, 0.245)), s * 0.33, 0.26, 0.66); eyes.push(eye);
    const lid = at(group(new THREE.Mesh(new THREE.SphereGeometry(0.247, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xc65a44, roughness: 0.85, side: THREE.DoubleSide }))), s * 0.33, 0.26, 0.64); lid.children[0].scale.set(1.04, 1, 0.8); lids.push(lid);
    const brow = at(group(size(pill(0.085, 0.36, HAIR, MATTE, 14), 1, 1, 1.1)), s * 0.35, 0.56, 0.84, 0, s * 0.35, s * 0.3); brow.children[0].rotation.z = Math.PI / 2; brows.push(brow);
    head.add(eye, lid, brow);
  }
  // a very confident side parting
  const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 36, 14, 0, Math.PI * 2, 0, 1.12)); cap.material = new THREE.MeshStandardMaterial({ color: HAIR, roughness: 0.85 });
  still.add(at(size(cap, 0.93, 1.1, 0.92), 0, 0.02, -0.06, -0.16), at(size(ball(0.4, HAIR, MATTE, 18, 12), 1.5, 0.55, 0.7), 0.2, 0.93, 0.38, 0, 0, -0.16), at(size(ball(0.3, HAIR, MATTE, 16, 10), 1.1, 0.6, 0.7), -0.42, 0.88, 0.36, 0, 0, 0.3));
  // collar and tie, holding on to nothing
  for (const s of [-1, 1]) still.add(at(slab(0.52, 0.26, 0.08, 0xf4f0e4, MATTE, 0.03), s * 0.27, -1.2, 0.6, 0.25, s * 0.35, s * 0.45));
  still.add(at(tube(0.6, 0.66, 0.2, 0xf4f0e4, MATTE, 24), 0, -1.12, 0.02));
  const tie = at(group(at(slab(0.2, 0.17, 0.13, 0xc23238, MATTE, 0.04), 0, 0, 0), at(slab(0.26, 0.62, 0.06, 0xc23238, MATTE, 0.025), 0, -0.38, 0), at(slab(0.26, 0.07, 0.065, 0xe0b24a, MATTE, 0.02), 0, -0.3, 0.002), at(slab(0.26, 0.07, 0.065, 0xe0b24a, MATTE, 0.02), 0, -0.48, 0.002)), 0, -1.2, 0.74);
  const mouth = at(group(size(ball(0.3, 0x4a1512, MATTE, 24, 16), 1.05, 0.8, 0.35), at(slab(0.44, 0.1, 0.07, 0xf6f2e6, GLOSS, 0.025), 0, 0.15, 0.06), at(size(ball(0.15, 0xc8706a, MATTE, 14, 8), 1.2, 0.5, 0.4), 0, -0.14, 0.05)), 0, -0.46, 0.79);
  const lip = at(size(ball(0.3, HAIR, MATTE, 20, 12), 1.35, 0.32, 0.5), 0, -0.24, 0.86); still.add(lip); // moustache
  weld(still); head.add(still, tie, mouth); root.add(head); root.traverse(o => { if (o.isMesh) o.castShadow = true; });
  rig = { root, head, lids, eyes, brows, tie, mouth }; root.scale.setScalar(1.55);
  return root;
}
function bubble() {
  if (box) return box;
  box = document.createElement('div'); box.id = 'bark'; box.innerHTML = '<p></p>'; document.body.append(box); return box;
}
export function resetBoss() { S = null; G.bossCall = false; rig?.root.removeFromParent(); box?.classList.remove('on'); }

function say(kind, near = false) {
  const text = line(kind); bubble().firstChild.textContent = text; box.classList.remove('on'); void box.offsetWidth; box.classList.add('on');
  S.talk = 0.35 + text.length * 0.035; S.hush = 1.5 + text.length * 0.055; S.quiet = 0;
  (near ? sfx : sfxAt(rig.root.position)).yell(text);
}
// two or three jobs a crossing, spread out, and never as you walk in
function plan() { const a = Math.round(rand(6, 8)), b = a + Math.round(rand(8, 10)); return Math.random() < 0.6 ? [a, b, b + Math.round(rand(7, 8))] : [a, b]; }

const goal = V(), look = V(), tmp = V();
export function updateBoss(dt) {
  const p = G.player, i = laneOf(p.pos.z), seg = G.world.seg(i), inside = !!G.world.theme(i).boss;
  if (!inside && !S) return;
  if (!S) { S = { seg, state: 'watch', t: 0, since: 0, quiet: 0, talk: 0, hush: 0, gone: 0, side: 1, wander: rand(0, 6), blink: 2, combo: C.combo, next: 1.4, hi: false }; seg.jobs ??= plan(); bossRig(); rig.root.position.set(p.pos.x + 6, 11, p.pos.z - 15); }
  if (!rig.root.parent) G.scene.add(rig.root);
  if (inside && S.seg !== seg) { S.seg = seg; seg.jobs ??= plan(); }
  const root = rig.root, busy = working();
  root.visible = !busy; if (busy) { box?.classList.remove('on'); S.state = 'work'; G.bossCall = false; return; } // he is on your screen now
  S.t += dt; S.wander += dt; S.quiet += dt; S.talk -= dt; S.hush -= dt;
  if (S.state === 'work') { S.state = 'watch'; S.since = 0; S.t = 0; root.position.set(p.pos.x + 3, 6.5, p.pos.z - 8); S.next = 1; S.after = true; }

  if (!inside) { // you made it out
    if (S.state !== 'leave') { S.state = 'leave'; S.t = 0; if (!p.dead) say('bye'); }
    if (S.t > 2.4) { resetBoss(); return; }
  } else if (S.state === 'leave') S.state = 'watch';
  if (p.dead || p.rewinding) { if (S.state === 'call') S.since = 2; S.state = 'watch'; box?.classList.remove('on'); }
  else if (S.state === 'watch' && inside) {
    S.since += dt;
    const local = i - seg.start, due = seg.jobs.length && local >= seg.jobs[0] && S.since > 5 && !G.lifeOn && p.onGround && !p.riding && !p.dive && !p.flying && !p.rewinding && !p.vehicle?.air;
    if (due) { S.state = 'call'; S.t = 0; say('call', true); }
    else if (S.quiet > S.next && S.hush < 0) { say(S.after ? 'after' : S.hi ? 'watch' : 'hello'); S.after = false; S.hi = true; S.next = rand(4.5, 7.5); }
    else if (C.combo > S.combo && S.quiet > 3.4 && Math.random() < 0.7) { say('broke'); S.next = rand(5, 8); }
    S.combo = C.combo;
  } else if (S.state === 'call') {
    const ready = !p.riding && !p.dive && !p.rewinding;
    if (S.t > 1.25 && ready) { startWork(null, true); if (working()) seg.jobs.shift(); else if (S.t > 3) { S.state = 'watch'; S.since = 2; } }
  }

  // where he floats: up and to the right, clear of the lanes in front of you and of everything on the screen's edges
  const calling = G.bossCall = S.state === 'call', k = calling ? 1 - (1 - Math.min(1, S.t / 1.1)) ** 2 : 0;
  goal.set(p.pos.x + 6.6 + Math.sin(S.wander * 0.5) * 1.4, 2.85 + Math.sin(S.wander * 1.3) * 0.18, p.pos.z - 13.5);
  if (S.state === 'leave') goal.y += S.t * S.t * 4;
  if (calling) goal.lerp(tmp.set(p.pos.x + 2.8, 3.1, p.pos.z - 7.5), k);
  root.position.x += (goal.x - root.position.x) * (1 - Math.exp(-3.2 * dt)); root.position.y += (goal.y - root.position.y) * (1 - Math.exp(-3 * dt));
  root.position.z += (goal.z - root.position.z) * (1 - Math.exp(-6 * dt));
  // turn the whole head a little, and the eyes the rest of the way
  look.copy(p.pos).setY(p.pos.y + 1).sub(root.position); const yaw = Math.atan2(look.x, look.z), pitch = Math.atan2(-look.y, Math.hypot(look.x, look.z));
  root.rotation.set(pitch * 0.55, yaw * 0.6, Math.sin(S.wander * 0.9) * 0.05);
  for (const e of rig.eyes) e.rotation.set(clamp(pitch * 0.45 + 0.12, -0.5, 0.6), clamp(yaw * 0.7, -0.6, 0.6), 0);
  if ((S.blink -= dt) < 0) S.blink = Math.random() < 0.25 ? 0.28 : rand(1.8, 4.5);
  const shut = S.blink < 0.14 ? 1 - Math.abs(S.blink - 0.07) / 0.07 : 0; // lids roll down over the front
  rig.lids.forEach(l => { l.rotation.x = (calling ? 0.05 : 0.28) + shut * 1.2; });
  const open = S.talk > 0 ? 0.3 + Math.abs(Math.sin(S.wander * 17)) * 0.75 : 0.16; rig.mouth.scale.y += (open - rig.mouth.scale.y) * (1 - Math.exp(-26 * dt));
  const cross = S.talk > 0 || calling ? 1 : 0; rig.brows.forEach((b, n) => { const s = n ? 1 : -1; b.rotation.z += (s * (0.2 + cross * 0.28) - b.rotation.z) * (1 - Math.exp(-10 * dt)); b.position.y += (0.6 - cross * 0.07 - b.position.y) * (1 - Math.exp(-10 * dt)); });
  rig.tie.rotation.z = Math.sin(S.wander * 1.7) * 0.1 - clamp(p.vel.x * 0.02, -0.15, 0.15); rig.tie.rotation.x = 0.1 + Math.sin(S.wander * 2.1) * 0.05;

  // no light hangs between you and his face
  const face = tmp.copy(root.position).project(G.camera).x;
  for (const l of G.world.lanes.values()) if (l.lights) for (const t of l.lights) t.veil = l.z > root.position.z - 1 && Math.abs(tmp.set(t.x, 5.4, l.z).project(G.camera).x - face) < 0.32;

  if (box) {
    if (S.hush < 0) box.classList.remove('on');
    tmp.set(root.position.x, root.position.y + 0.3, root.position.z).project(G.camera); const edge = 1.6 * 1.55 / (root.position.distanceTo(G.camera.position) * Math.tan(G.camera.fov * Math.PI / 360) * 2) * innerHeight * 0.62;
    const x = (tmp.x * 0.5 + 0.5) * innerWidth, y = (-tmp.y * 0.5 + 0.5) * innerHeight, w = box.offsetWidth, flip = x + edge + w > innerWidth - 14;
    box.classList.toggle('flip', flip); box.style.visibility = tmp.z > 1 ? 'hidden' : '';
    box.style.transform = `translate(${Math.round(flip ? x - edge - w : x + edge)}px, ${Math.round(clamp(y - box.offsetHeight / 2, 70, innerHeight * 0.6))}px)`;
  }
}
