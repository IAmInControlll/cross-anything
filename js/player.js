import { idle } from './idle.js';
import * as THREE from 'three';
import { G, LANE, HALF_W, pick, clamp, laneOf, groundAt, toast } from './game.js';
import { makeCharacter } from './characters.js';
import { sfx, burst, shockwave, dust, popup, sparks } from './fx.js';
import { hitVehicle, plough, rideUpdate, rideJump, progress, addHit } from './combat.js';
import { pushRollerBack } from './roller.js';
import { chaser, chaserInfo } from './chaser.js';
import { smear, wipeSmear } from './smear.js';
import { measure, cadence, sprint } from './run.js';
import { rideAnimate, refitRide, crashRide, rewindRide } from './rides.js';
import { railAhead } from './park.js';
import { launch } from './physics.js';
import { DEATHS as WED_DEATHS } from './wedding.js';
import { BACK_DEATHS, carried } from './backrooms.js';
import { DEATHS as AIR_DEATHS } from './airport.js';
import { DEATHS as FLAT_DEATHS } from './flatpakk.js';
import { NIGHT_DEATHS } from './nightdata.js';
import { PIANO_DEATHS } from './pianodata.js';
import { count, visit } from './record.js';
import { pushStatue } from './combos.js';

// Running styles, on keys 1-8.
export const STYLES = [
  { name: 'jog', speed: 5.5 },
  { name: 'action-movie sprint', speed: 7.5, lean: 0.32 },
  { name: 'ninja run', speed: 10, lean: 0.75, steer: 3, ninja: true },
  { name: 'penguin waddle', speed: 3, penguin: true },
  { name: 'cartwheel', speed: 7.5, cartwheel: true },
  { name: 'moonwalk', speed: 5, moonwalk: true },
  { name: 'crab walk', speed: 4, side: 2.4, crab: true },
  { name: 'gallop', speed: 9, lean: 1.1, gallop: true },
];

const SINKS = new Set(['water', 'lava', 'sauce', 'drain', 'bags', 'dark']); // deaths where you go under
const GROUND_DUST = { cheese: 0xf6d58a, grass: 0xb9b48a, concrete: 0xcfccc4, rock: 0x7a6a62, moon: 0xb8b8c8, skate: 0xd8d2c4, carpet: 0xf3dcd8, playfield: 0xb9c6cc, officecarpet: 0x9aaeb2, lino: 0xe8e6da, dampcarpet: 0xcdbf90, terrazzo: 0xe4e6e4, pine: 0xe6cfa8, lacquer: 0xf3ead8 };

const DEATHS = {
  car: ['SPLAT', 'ROADKILL', 'BONK', 'YOU GOT HONKED'],
  cyclist: ['DISQUALIFIED', 'LAPPED'],
  footballer: ['RED CARD', 'HE GOT THE BALL', 'STRETCHER PLEASE'], football: ['GOOD HEADER', 'OFF THE POST'],
  train: ['MIND THE GAP', 'SCHEDULED STOP'],
  water: ['SPLOOSH', 'SLEEPING WITH THE FISHES'],
  lava: ['CRISPY', 'THE FLOOR WAS LAVA'],
  sauce: ['EXTRA TOPPING', 'IN THE SAUCE', 'MARINARA TRENCH'],
  cutter: ['SLICED', 'EIGHT PIECES PLEASE', 'THIN CRUST'],
  hill: ['YOU LANDED ON YOUR ROOF', 'THE HILL WON', 'DOWNHILL FROM HERE'], space: ['THE PIZZA NEVER ARRIVED', 'YOU MISSED THE PLANET', 'FAILED DELIVERY'], dark: ['THE LIGHTS WENT OUT', 'YOU NEVER FOUND THE WAY OUT'], // in the minigames
  asteroid: ['LOST IN SPACE', 'HIT BY A SPACE ROCK'],
  skater: ['WIPEOUT', 'BAILED', 'PAVEMENT TESTED'], scooter: ['SCOOTED', 'SHIN FIRST'], board: ['BAILED', 'TWO LEFT FEET'], sweeper: ['SWEPT UP', 'SPOTLESS'],
  ...WED_DEATHS, ...NIGHT_DEATHS,
  ...WED_DEATHS, ...BACK_DEATHS, ...AIR_DEATHS, ...FLAT_DEATHS, ...PIANO_DEATHS,
  chair: ['LET GO', 'RESTRUCTURED', 'OUT OF OFFICE'], copier: ['COPIED', 'PAPER JAM', 'DOUBLE SIDED'], mail: ['RETURN TO SENDER', 'SIGNED FOR'], cooler: ['WATERED DOWN', 'HYDRATED'], meeting: ['MINUTED', 'THIS COULD HAVE BEEN AN EMAIL'],
  trolley: ['TROLLEYED', 'CLEAN UP ON LANE 4'], stack: ['PLEASE RETURN YOUR TROLLEY', 'STACKED'], pallet: ['DELIVERED', 'THIS WAY UP'], scrubber: ['MOPPED UP', 'SQUEAKY CLEAN'], scan: ['SOLD', 'NO REFUNDS', 'CHECKED OUT'],
};

const TRICKS = { // half turns, board flips, and what to shout
  spin: { turns: 1, flips: 0, names: ['FULL SPIN', 'DIZZY SPELL', 'ROUND TRIP'] }, flip: { turns: 0, flips: 1, names: ['BOARD FLIP', 'PANCAKE', 'STUCK THE LANDING'] },
  both: { turns: 1, flips: 1, names: ['THE WASHING MACHINE', 'EVERYTHING AT ONCE'] }, big: { turns: 2, flips: 1, names: ['CALL AN AMBULANCE', 'RETURN TO ORBIT'] },
};
const UP = new THREE.Vector3(0, 1, 0), lay = new THREE.Vector3(), tip = new THREE.Quaternion();

const tallBox = new THREE.Box3();
const heightOf = o => o.h ??= o.obj ? (tallBox.setFromObject(o.obj), tallBox.max.y - tallBox.min.y) : 9;

export class Player {
  constructor(species = 'frog') {
    this.pos = new THREE.Vector3(0, 0, 0);
    this.vel = new THREE.Vector3();
    this.vy = 0;
    this.yaw = 0;
    this.phase = 0;
    this.style = 0;
    this.stamina = 1;
    this.buffs = new Map();   // name -> seconds left
    this.maxLane = 0;
    this.history = [];
    this.dead = false;
    this.grace = 0;           // seconds of "can't die" after a rewind
    this.vehicle = null;
    this.cd = { kick: 0, dive: 0, tongue: 0, dash: 0 };
    this.spinT = 0; this.iframes = 0; this.dashT = 0; this.carry = 0;
    this.riding = null; this.tongue = null; this.dive = null;
    this.onGround = true;
    this.air = 0; this.jumpWish = 0;   // coyote time and early-press buffer
    this.squash = 0; this.squashV = 0; // springy body: + stretched, - squashed
    this.floor = 0; this.rise = 0; this.hill = 0; this.lip = false; this.lipT = 0; // the ground under you: height, how fast it climbs, what the slope does to your speed
    this.tilt = new THREE.Quaternion(); this.grind = null; this.trick = null; this.wobT = 0;
    this.lean = 0; this.close = null; this.gait = 0; this.plaps = 0; this.modeT = 0;
    this.setSpecies(species);
  }

  setSpecies(name) {
    const old = this.rig;
    if (old) { G.scene.remove(old.root); if (old.pet) G.scene.remove(old.pet); }
    this.species = name; visit('forms', name);
    this.rig = makeCharacter(name);
    G.scene.add(this.rig.root);
    if (this.rig.pet) { this.rig.pet.position.copy(this.pos).add(new THREE.Vector3(1, 0, 1)); G.scene.add(this.rig.pet); }
    refitRide(this); // same ride, new size
    this.updateNecklace();
  }
  updateNecklace() {
    if (!this.rig.necklace) return;
    this.rig.necklace.children.forEach((c, i) => { c.visible = i < G.coins; });
  }

  has(b) { return (this.buffs.get(b) ?? 0) > 0; }
  get invincible() { return this.slide || this.wed || this.has('ghost') || this.has('invisible') || this.has('giant') || this.has('tornado') || this.has('fury') || this.has('ball') || this.grace > 0 || this.iframes > 0 || !!this.dive; }
  get skating() { return this.vehicle?.kind === 'skateboard'; }
  get flying() { return this.has('jetpack') || this.has('balloon') || this.has('yeet'); }
  get scale() { return this.has('giant') ? 4 : 1; }

  update(dt) {
    if (this.dead) { this.updateDeath(dt); return; }
    if (this.rewinding) { this.updateRewind(dt); return; }
    const theme = G.world.theme(laneOf(this.pos.z));
    const st = STYLES[this.style];
    for (const [k, v] of this.buffs) this.buffs.set(k, v - dt);
    this.grace -= dt; this.iframes -= dt; this.jumpWish -= dt;
    if (this.dive || this.falling) return;  // combat.js flies the dive kick
    if (this.riding) { this.tilt.identity(); this.floor = groundAt(this.pos.x, this.pos.z); this.trick = this.grind = null; }
    if (this.riding && rideUpdate(this, dt)) { this.collect(); this.animate(dt, false); return; }

    // ---- input ----
    let ix = (G.keys.has('ArrowRight') ? 1 : 0) - (G.keys.has('ArrowLeft') ? 1 : 0);
    let iz = (G.keys.has('ArrowDown') ? 1 : 0) - (G.keys.has('ArrowUp') ? 1 : 0);
    if (theme.autoRun && !G.keys.has('ArrowDown')) iz = -1;
    if (st.crab) ix *= st.side;
    if (this.slide) { iz = -1; if (!theme.pitch) { this.slide = false; this.vy = 7; this.onGround = false; this.grace = 1.5; } } // knees all the way to the touchline
    this.pushing = !!(ix || iz);
    const sprinting = G.keys.has('Shift') && this.stamina > 0.05 && (ix || iz);
    this.stamina = clamp(this.stamina + (sprinting ? -0.45 : 0.25) * dt, 0, 1);
    let speed = st.speed * (sprinting ? 1.6 : 1);
    if (this.slide) speed = 8.5;
    if (this.wed) speed *= 1.35; // newlyweds in a hurry
    if (this.vehicle) speed *= this.vehicle.speed;
    if (theme.bike && !this.vehicle) speed *= 1.5;
    if (this.has('fart')) speed *= 2.2;
    if (this.has('giant')) speed *= 1.4;
    if (this.has('tiny')) speed *= 0.75;
    if (this.has('ball')) speed *= 1.7;
    if (this.has('fury')) speed *= 1.5;
    if (this.wobT > 0) { this.wobT -= dt; speed *= 0.6; }
    if (this.hill) speed *= 1 + this.hill;
    speed *= this.drag ?? 1; // life events hold you back
    const target = new THREE.Vector3(ix, 0, iz);
    if (target.lengthSq() > 1) target.normalize();
    target.multiplyScalar(speed);
    if (st.cartwheel && target.lengthSq() > 0) target.x += Math.sin(G.time * 3.1) * 3;
    const k = 1 - Math.exp(-(this.has('ball') ? 2.4 : st.steer ?? (this.skating ? 7 : 12)) * dt);
    if (this.dashT > 0) { this.dashT -= dt; this.vel.copy(this.dashDir).multiplyScalar(24); }
    else if (this.carry > 0) { this.carry -= dt; this.vel.lerp(target, k * 0.15); }
    else this.vel.lerp(target, k);

    // ---- move, one axis at a time so trees block nicely ----
    const wantX = this.pos.x + this.vel.x * dt, nx = clamp(wantX, -HALF_W, HALF_W);
    if (!this.blocked(nx, this.pos.z)) this.pos.x = nx; else this.vel.x *= this.has('ball') ? -0.8 : 0;
    if (wantX !== nx) { const hard = Math.abs(this.vel.x) > 9; if (hard) { sfx.thud(); this.squashV = 3; G.camShake = Math.max(G.camShake, 0.12); } this.vel.x *= this.has('ball') ? -0.8 : hard ? -0.45 : 0; this.dashT = 0; } // the edge of the map
    const backLimit = -(this.maxLane - 4 - (this.looped ?? 0)) * LANE; // looped: sent back that many lanes (backrooms.js)
    const nz = Math.min(this.pos.z + this.vel.z * dt, Math.min(backLimit, LANE));
    if (!this.blocked(this.pos.x, nz)) this.pos.z = nz; else this.vel.z *= this.has('ball') ? -0.8 : 0;

    // ---- vertical ----
    const lane = G.world.lane(laneOf(this.pos.z));
    let groundY = groundAt(this.pos.x, this.pos.z), ride = null;
    const fell = this.vy, wasAir = !this.onGround;
    if (groundY || this.floor || this.grind || this.hill || this.tilt.w < 0.99999 || lane?.plan?.s) groundY = this.follow(groundY, lane, dt);
    if (lane?.water) {
      ride = lane.movers.find(m => Math.abs(m.x - this.pos.x) < m.w / 2 + 0.1);
      groundY = ride ? 0.45 : this.has('ball') ? -0.1 : -0.6;
    }
    if (this.flying) {
      const h = groundY + (this.has('balloon') ? 6 : this.has('yeet') ? this.yeetY ?? 4 : 3.5);
      this.pos.y += (h - this.pos.y) * (1 - Math.exp(-3 * dt));
      this.vy = 0;
    } else {
      const grav = G.gravity * (theme.lowGrav || G.moonGravity > 0 ? 0.3 : 1);
      this.vy += grav * dt;
      this.pos.y += this.vy * dt;
      if (this.pos.y <= groundY) {
        if (lane?.water && !ride && !this.invincible && this.pos.y < 0.3) return this.die(SINKS.has(lane.type) ? lane.type : 'water');
        if (this.vy < -16) { shockwave(this.pos, 2.5, 0xffffff); sfx.thud(); G.camShake = Math.max(G.camShake, 0.25); }
        this.pos.y = groundY; this.vy = 0; this.onGround = true; this.air = 0;
        if (wasAir && fell < -4) {
          this.squashV = Math.max(-7, fell * 0.45); this.skating ? sfx.clack() : sfx.land();
          if (!lane?.water) dust(this.pos, 7, GROUND_DUST[theme.tex], 2.4, 0.2);
        }
        if (this.trick) this.landTrick();
        if (this.jumpWish > 0) this.jump();
      } else { this.onGround = false; this.air += dt; }
    }
    if (ride && this.pos.y < 1) this.pos.x = clamp(this.pos.x + lane.speed * dt * G.worldScale, -HALF_W - 1, HALF_W + 1);
    if (Math.abs(this.pos.x) > HALF_W + 0.9 && lane?.water && !this.invincible) return this.die('water');

    // ---- traffic ----
    // nothing on the ground touches you while you fly, and you get a moment to land
    if (this.flying) this.landing = 1.1; else this.landing = Math.max(0, (this.landing ?? 0) - dt);
    if (this.landing > 0) this.iframes = Math.max(this.iframes, 0.05);
    if (lane?.lethal && !this.flying) {
      for (const m of [...lane.movers]) {
        if (Math.abs(this.pos.z - lane.z) > ((m.d ?? 1.6) / 2 + 0.3) * this.scale) continue;
        if (Math.abs(m.x - this.pos.x) < m.w / 2 + 0.3 * this.scale && this.pos.y - (m.y ?? 0) < m.h * (m.mesh.scale.y || 1) * (this.onGround ? 1 : 0.8)) { // jumping is forgiving
          if (this.has('ball') && !this.has('fury') && !this.has('giant')) { this.pinball(m, lane); continue; }
          if (m.kind === 'train') { if (this.has('fury')) { hitVehicle(m, lane, 'fury'); continue; } if (this.iframes > 0 || this.has('ghost')) continue; return this.die('train', m, lane); }
          // one kick is one hit, however long the car stays inside it
          if (this.spinT > 0 || this.has('tornado')) { if (!this.spinHit?.has(m)) { (this.spinHit ??= new Set()).add(m); hitVehicle(m, lane, this.spinT > 0 ? 'spin' : 'tornado'); } continue; }
          if (this.slide || this.wed || this.has('giant') || this.has('fury')) { hitVehicle(m, lane, this.has('giant') ? 'giant' : 'fury'); continue; }
          if (m.statue) { pushStatue(this, m, lane, dt); continue; }
          if (this.invincible || this.has('tiny')) continue;
          if (m.trip && !(this.wobT > 0 && this.wobT < 0.85)) { if (this.wobT <= 0) this.stumble(m, lane); continue; } // a loose board: a wobble the first time, a bail if you hit another
          if (m.v < 1 && lane.kind !== 'asteroid') { // a stopped car is an obstacle, not a killer
            const ox = m.w / 2 + 0.31 - Math.abs(this.pos.x - m.x), oz = (m.d ?? 1.6) / 2 + 0.31 - Math.abs(this.pos.z - lane.z);
            if (oz < ox) this.pos.z += oz * (Math.sign(this.pos.z - lane.z) || 1); else this.pos.x += ox * (Math.sign(this.pos.x - m.x) || 1);
            continue;
          }
          return this.die(m.kind, m, lane);
        }
      }
      // a car nearly had you: remember it, and pay out if you get clear
      const inLane = Math.abs(this.pos.z - lane.z) < 0.85;
      for (const m of lane.movers) {
        const front = (this.pos.x - m.x) * lane.dir - m.w / 2;
        if (inLane && !this.invincible && this.pos.y - (m.y ?? 0) < m.h && front > 0 && front < 2.2 && m.v > 3 && !m.missed) this.close = { m, t: 0.4, lane };
      }
      // close call slow-mo in the action-movie sprint
      if (st.name === 'action-movie sprint' && lane.movers.some(m => Math.abs(m.x - this.pos.x) < m.w / 2 + 1.5)) G.slow = { t: 0.15, scale: 0.35 };
    }

    if (this.close) {
      const { m, lane: l } = this.close;
      this.close.t -= dt;
      if (Math.abs(this.pos.z - l.z) > 0.95 || this.pos.y - (m.y ?? 0) > m.h) { if (l.movers.includes(m)) { m.missed = true; count('close'); sfx.close(); addHit(25, this.pos.clone(), 'CLOSE CALL'); } this.close = null; }
      else if (this.close.t <= 0) this.close = null;
    }

    this.collect();
    const newMax = Math.max(this.maxLane, laneOf(this.pos.z));
    if (newMax > this.maxLane) progress(newMax - this.maxLane);
    this.maxLane = newMax;
    this.history.push({ x: this.pos.x, y: this.pos.y, z: this.pos.z, yaw: this.yaw, t: G.time });
    while (this.history.length && G.time - this.history[0].t > 3) this.history.shift();

    this.animate(dt, sprinting);
  }

  collect() {
    for (const i of [laneOf(this.pos.z) - 1, laneOf(this.pos.z), laneOf(this.pos.z) + 1]) {
      const l = G.world.lane(i); if (!l) continue;
      for (const c of [...l.coins]) {
        const d = Math.hypot(c.position.x - this.pos.x, l.z - this.pos.z);
        if (c.high !== undefined && !this.has('magnet') && Math.abs(this.pos.y - c.high) > 1.3 * this.scale) continue; // up in the air: jump for it
        if (d < 0.9 * this.scale || (this.has('magnet') && d < 6)) {
          l.group.remove(c); l.coins.splice(l.coins.indexOf(c), 1);
          G.coins++; sfx.coin(); this.updateNecklace(); popup(new THREE.Vector3(c.position.x, 1.5 + (c.high ?? 0), l.z), '+100');
          burst(new THREE.Vector3(c.position.x, 0.9 + (c.high ?? 0), l.z), { count: 9, color: [0xffe27a, 0xffb52e], glowy: true, speed: 2.5, up: 2, size: 0.06, life: 0.45 });
        }
      }
    }
  }

  // Hills: stay stuck to the ground, unless it is a ramp and it drops away faster than you do. Returns the height to stand on.
  follow(y, lane, dt) {
    const rail = this.has('ball') || this.flying || !lane ? null : G.world.rail(this.pos.x, this.pos.z), wheels = !!this.vehicle, plan = lane?.plan;
    if (this.skating && this.onGround && !this.grind && this.vel.z < -3 && plan?.rails && railAhead(lane, this.pos.x, this.pos.z)) { this.vy = 7.2; this.onGround = false; this.air = 1; sfx.pop(); } // up onto it
    if (rail && this.pos.y > rail.y - 0.22 && (this.vy <= 0.5 || this.grind)) {
      if (this.onGround || this.pos.y + this.vy * dt <= rail.y + 0.02) {
        y = rail.y; this.pos.x += (rail.x - this.pos.x) * Math.min(1, dt * 14);
        if (!this.grind) { this.grind = { t: 0, z: this.pos.z }; this.pos.y = Math.max(this.pos.y, y); if (wheels) sfx.clack(); }
      }
    } else if (this.grind) { // off the end
      const far = Math.abs(this.pos.z - this.grind.z); this.grind = null; this.onGround = false; this.air = 1; this.vy = Math.max(this.vy, 2.5); this.floor = y; this.rise = 0;
      if (wheels && far > 1) addHit(Math.round(60 + far * 40), this.pos.clone(), pick(['GRIND', 'RAIL TOAST', 'NICE GRIND']));
    }
    if (this.grind && wheels) { this.grind.t += dt; const at = this.pos.clone(); if (Math.random() < dt * 40) sparks(at, 2); sfx.grind(); }
    this.lipT -= dt;
    if (this.onGround && !this.flying) {
      const rise = clamp((y - this.floor) / dt, -13, 13), was = this.rise;
      this.rise = rise;
      if (this.lip && !this.grind && was > 2.2 && (was - rise) / dt > 66) { // over the lip
        this.vy = Math.min(10.5, was * 0.9 + 0.5); this.onGround = false; this.air = 1; this.lipT = 0.12; this.rise = 0;
        if (this.skating) { sfx.pop(); this.startTrick(this.vy > 7.5 ? pick(['spin', 'flip', 'both', 'both', 'big']) : this.vy > 4 ? pick(['spin', 'flip']) : null); }
      } else if (Math.abs(y - this.pos.y) < 1.2 || y > this.pos.y) { this.pos.y = y; this.vy = 0; }
    } else this.rise = 0;
    // downhill quicker, uphill slower
    const to = this.onGround ? clamp(-this.rise * 0.09, -0.34, 0.55) * (wheels ? 1 : 0.5) : this.hill;
    this.hill += (to - this.hill) * (1 - Math.exp(-(Math.abs(to) > Math.abs(this.hill) ? 6 : 1.8) * dt));
    if (Math.abs(this.hill) < 0.004) this.hill = 0;
    // lie along the slope
    const e = 0.28, gx = this.grind ? 0 : (groundAt(this.pos.x + e, this.pos.z) - groundAt(this.pos.x - e, this.pos.z)) / (2 * e), gz = this.grind ? -(rail?.up ?? 0) : (groundAt(this.pos.x, this.pos.z + e) - groundAt(this.pos.x, this.pos.z - e)) / (2 * e), k = this.onGround ? wheels ? 0.95 : 0.55 : 0;
    this.tilt.slerp(tip.setFromUnitVectors(UP, lay.set(-gx * k, 1, -gz * k).normalize()), 1 - Math.exp(-(this.onGround ? 16 : 4) * dt));
    this.lip = !!plan?.up; this.floor = y;
    return y;
  }
  startTrick(kind) { this.trick = kind ? { ...TRICKS[kind], t: 0 } : null; if (kind) this.trickN = (this.trickN ?? 0) + 1; }
  landTrick() {
    const { names, t } = this.trick; this.trick = null;
    if (t < 0.35 || !this.skating) return;
    addHit(Math.round(60 + t * 130), this.pos.clone(), pick(names)); if (t > 0.8) { sfx.ding(); G.camShake = Math.max(G.camShake, 0.25); }
  }
  // clipped a loose board: arms everywhere, but still upright
  stumble(m, lane) {
    this.wobT = 1.3; this.vel.multiplyScalar(0.3); this.vel.x += Math.sign(lane.speed) * 3; this.squashV = -5; this.trick = null;
    launch(m, lane, { vel: new THREE.Vector3(Math.sign(lane.speed) * 5, 8, -3), credit: false });
    sfx.squeak(); sfx.clack(); G.camShake = Math.max(G.camShake, 0.3); popup(this.pos.clone().setY(this.pos.y + 1.6), pick(['WHOA', 'WOBBLE', 'NEARLY']));
  }

  // in the hamster ball: traffic knocks you flying instead of killing you
  pinball(m, lane) {
    if (this.bumpT > G.time) return;
    this.bumpT = G.time + 0.35;
    const big = m.kind === 'train', side = Math.sign(lane.speed) || 1;
    this.vel.set(side * (big ? 30 : 15), 0, -4 + Math.random() * 5); this.carry = big ? 1.1 : 0.6; this.vy = big ? 13 : 8; this.onGround = false;
    if (!big) m.stopped = Math.max(m.stopped ?? 0, 0.5);
    sfx.bigKick(); sfx.squeak(); G.camShake = Math.max(G.camShake, 0.4); addHit(big ? 200 : 40, this.pos.clone(), big ? 'EXPRESS' : 'BOINK');
  }

  blocked(x, z) {
    if (this.has('ghost') || this.has('giant') || this.flying) return false;
    const lane = G.world.lane(laneOf(z));
    if (lane && (this.has('fury') || this.wed)) { plough(lane, x); return false; }
    // in the air you clear anything that isn't tall. If you come down inside something you can walk out of it.
    const air = this.pos.y - this.floor > 0.25, here = laneOf(this.pos.z) === laneOf(z);
    return !!lane?.obstacles.some(o => Math.abs(o.x - x) < o.r + 0.3 && !(air && heightOf(o) < 2.3) && !(here && Math.abs(o.x - this.pos.x) < o.r + 0.29)) || !!lane?.solid?.(x, z, this);
  }

  jump() {
    if (this.riding) return rideJump(this);
    if (this.dead || this.flying) return;
    if (!this.onGround && (this.air > 0.1 || this.vy > 0) && !(this.lipT > 0)) { this.jumpWish = 0.13; return; } // pressed a touch early: jump on landing
    this.jumpWish = 0; this.air = 1; this.squashV = 5; count('jumps');
    const kick = this.lipT > 0 ? this.vy : Math.max(0, this.rise) * 0.7; this.lipT = 0; this.rise = 0; this.grind = null; // off a ramp you go up with it
    if (!G.world.lane(laneOf(this.pos.z))?.water) dust(this.pos, 5, GROUND_DUST[G.world.theme(laneOf(this.pos.z)).tex], 1.8, 0.18);
    this.vy = this.species === 'frog' ? 11 : 9;
    if (G.world.theme(laneOf(this.pos.z)).lowGrav) this.vy *= 0.7;
    if (kick) this.vy = Math.min(15, this.vy + kick);
    this.onGround = false;
    if (this.skating) { sfx.pop(); if (!this.trick) this.startTrick(this.vy > 12.5 ? 'big' : pick(['flip', 'flip', 'spin'])); } else sfx.jump();
  }

  animate(dt, sprinting) {
    const r = this.rig, st = STYLES[this.style];
    const spd = Math.hypot(this.vel.x, this.vel.z);
    const moving = spd > 0.4;
    if (moving) {
      let yaw = Math.atan2(-this.vel.x, -this.vel.z);
      if (st.moonwalk) yaw += Math.PI;
      if (st.crab) yaw = Math.atan2(-this.vel.x, -this.vel.z) + (this.vel.x > 0 ? Math.PI / 2 : -Math.PI / 2) * Math.min(1, Math.abs(this.vel.x) / 2);
      let d = yaw - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * (1 - Math.exp(-12 * dt));
    }
    const beat = Math.floor(this.phase / Math.PI);
    // the stride keeps pace with the ground, and eases in and out rather than switching on
    this.gait += ((moving ? Math.min(1, spd / 3.5) : 0) - this.gait) * (1 - Math.exp(-11 * dt));
    measure(r);
    const legs = r.run && (this.style < 2 || st.ninja), pace = spd / this.scale;
    this.phase += dt * (legs ? cadence(r, pace) : Math.min(17, 1.5 + spd * 1.75));
    if (moving && !this.slide && this.onGround && !this.vehicle && !this.riding && Math.floor(this.phase / Math.PI) !== beat) {
      const l = G.world.lane(laneOf(this.pos.z));
      if (!l?.water) { sfx.step(spd / 8);
        const foot = this.pos.clone(), out = (beat % 2 ? -1 : 1) * 0.16 * this.scale; foot.x += Math.cos(this.yaw) * out; foot.z -= Math.sin(this.yaw) * out;
        if (spd > 4) dust(foot, spd > 7 ? 4 : 2, l?.lethal ? 0xb4b2ae : GROUND_DUST[l?.theme.tex], 1, 0.16 * this.scale);
        if (spd > 6.5 && legs && ++this.plaps % 3 === 0) popup(foot, 'plap', 'plap');
      }
    }
    // body spring: stretch on take-off, squash on landing
    this.squashV += (-this.squash * 260 - this.squashV * 16) * Math.min(dt, 0.033);
    this.squash = clamp(this.squash + this.squashV * dt, -0.4, 0.4);
    const s = Math.sin(this.phase) * this.gait;
    const amp = st.amp ?? 1;
    const m = r.model;
    const was = this.capturePose(r);
    m.rotation.set(0, 0, 0); m.position.set(0, 0, 0);
    m.scale.set(1 - this.squash * 0.55, 1 + this.squash, 1 - this.squash * 0.55);
    r.armL.rotation.set(r.armBase, 0, 0); r.armR.rotation.set(r.armBase, 0, 0);
    r.legL.rotation.set(0, 0, 0); r.legR.rotation.set(0, 0, 0);

    if (this.vehicle) {
      // just stand there: rides.js works out the riding pose below
    } else if (!this.onGround && !this.flying) {
      r.legL.rotation.x = 0.6; r.legR.rotation.x = -0.6;
      r.legL.rotation.z = -0.5; r.legR.rotation.z = 0.5;
      r.armL.rotation.z = -2.4; r.armR.rotation.z = 2.4;
    } else if (st.ninja) {
      m.rotation.x = -st.lean * Math.min(1, spd / 3);
      if (!legs) { r.legL.rotation.x = s * 1.3; r.legR.rotation.x = -s * 1.3; }
      r.armL.rotation.x = r.armR.rotation.x = -1.5;
    } else if (st.penguin) {
      if (sprinting && moving) { m.rotation.x = -1.45; m.position.y = 0.3; r.armL.rotation.x = r.armR.rotation.x = -2.8; }
      else {
        m.rotation.z = s * 0.25;
        r.legL.rotation.x = s * 0.3; r.legR.rotation.x = -s * 0.3;
        r.armL.rotation.z = -0.6; r.armR.rotation.z = 0.6;
      }
    } else if (st.cartwheel && moving) {
      const a = this.phase * 0.8, c = 0.7;
      m.rotation.z = a;
      m.position.set(c * Math.sin(a), c - c * Math.cos(a), 0);
      r.armL.rotation.z = -2.6; r.armR.rotation.z = 2.6; r.legL.rotation.z = -0.5; r.legR.rotation.z = 0.5;
    } else if (st.crab) {
      m.position.y = -0.05;
      r.legL.rotation.z = -0.5 + s * 0.3; r.legR.rotation.z = 0.5 + s * 0.3;
      r.armL.rotation.z = -2.5 + s * 0.3; r.armR.rotation.z = 2.5 - s * 0.3;
    } else if (st.gallop) {
      m.rotation.x = -st.lean * Math.min(1, spd / 3);
      r.legL.rotation.x = r.legR.rotation.x = s * 1.2;
      r.armL.rotation.x = r.armR.rotation.x = 1.2 - s * 1.2;
    } else if (st.moonwalk) {
      m.rotation.x = 0.1;
      r.legL.rotation.x = Math.max(0, s) * 0.6; r.legR.rotation.x = Math.max(0, -s) * 0.6;
      r.armL.rotation.z = -0.4; r.armR.rotation.x = 2.6; // hand on the hat
    } else {
      m.rotation.x = -(st.lean ?? 0.08) * Math.min(1, spd / 4);
      if (!legs) { // no knees: just swing them
      r.legL.rotation.x = s * 0.82 * amp; r.legR.rotation.x = -s * 0.82 * amp;
      r.armL.rotation.x = r.armBase - s * 0.75 * amp; r.armR.rotation.x = r.armBase + s * 0.75 * amp;
      // two soft bounces a stride, hips rolling over the planted foot, shoulders turning against the legs
      m.position.y = (0.5 + 0.5 * Math.cos(this.phase * 2)) * 0.09 * this.gait * amp;
      m.rotation.z = Math.cos(this.phase) * 0.045 * this.gait;
      m.rotation.y = s * 0.13;
      }
    }
    // bank into turns
    this.lean += (clamp(-this.vel.x * Math.cos(this.yaw) * 0.022, -0.2, 0.2) * (moving ? 1 : 0) - this.lean) * (1 - Math.exp(-10 * dt));
    if (!st.cartwheel && !st.crab) m.rotation.z += this.lean;
    const air = !this.onGround && !this.flying && !this.vehicle;
    r.flex?.(this.phase, this.gait * Math.min(1, 0.55 + spd / 12), air);
    const running = legs && !this.slide && !this.vehicle && !air && !this.flying && !(this.spinT > 0) && !this.dive;
    if (running) { const bank = this.lean; sprint(r, { phase: this.phase, spd: pace, g: this.gait, lean: st.ninja ? 0.8 : (st.lean ?? 0.12) + Math.min(0.12, spd * 0.01), arms: !st.ninja }); m.rotation.z += bank; }
    if (r.flex) m.position.y -= (0.03 + Math.sin(G.time * 3) * 0.015) * (1 - this.gait); // breathing crouch
    idle(this, r, dt, !moving && !this.pushing && !air && !this.flying && !this.vehicle && !this.riding && !this.dive && !(this.spinT > 0) && !this.has('tornado') && !this.has('ball') && !G.attract && this.style !== 2);
    // ease between poses when what you're doing changes, then follow the new one exactly: any lag would lift the feet off the floor
    const mode = `${this.style}${air}${this.flying}${!!this.vehicle}${this.spinT > 0 || !!this.dive}${!!this.slide}${!!this.bit}`;
    if (mode !== this.mode) { this.mode = mode; this.modeT = 0; }
    this.modeT += dt;
    const settle = Math.min(1, this.modeT / 0.22);
    this.blendPose(r, was, running && settle === 1 ? 1 : 1 - Math.exp(-(16 + settle * settle * (running ? 120 : 8)) * dt), st.cartwheel && moving);
    rideAnimate(this, dt, sprinting);
    // idle frog flips his lucky coin
    for (const p of r.pupils) { p.position.x = Math.sin(G.time * 23 + p.id) * 0.025 * (moving ? 1 : 0.2); }

    r.root.position.copy(this.pos);
    if (this.trick) this.trick.t += dt;
    r.root.rotation.set(0, this.yaw + (G.attract ? 0 : this.turned ?? 0), 0);
    const sc = this.scale * (this.has('tiny') ? 0.4 : 1);
    r.root.scale.lerp(new THREE.Vector3(sc, sc, sc), 1 - Math.exp(-8 * dt));
    if (this.has('tornado')) r.root.rotation.y = G.time * 25;
    if (this.tilt.w < 0.99999) r.root.quaternion.premultiply(this.tilt);
    if (this.has('balloon')) r.head.scale.setScalar(Math.min(3, r.head.scale.x + dt * 3)); else r.head.scale.lerp(new THREE.Vector3(1, 1, 1), 0.2);

    if (r.pet) {
      const behind = new THREE.Vector3(Math.sin(this.yaw) * 1.3 + 0.6, 0, Math.cos(this.yaw) * 1.3).multiplyScalar(Math.max(1, sc)).add(this.pos);
      const low = r.pet.position.y - (r.pet.hop ?? 0); behind.y = groundAt(behind.x, behind.z); r.pet.position.y = low;
      r.pet.position.lerp(behind, 1 - Math.exp(-6 * dt));
      r.pet.position.y += r.pet.hop = Math.abs(Math.sin(G.time * 12)) * 0.15 * (moving ? 1 : 0);
      r.pet.rotation.y = this.yaw;
      r.pet.scale.setScalar(r.root.scale.x); // giant, tiny: the dog too
      r.pet.tail.rotation.z = Math.sin(G.time * 25) * 0.6;
    }
  }

  // Poses blend from wherever the limbs were last frame (even mid-kick), so nothing snaps.
  capturePose(r) {
    r.joints ??= [r.model, r.legL, r.legR, r.armL, r.armR, r.kneeL, r.kneeR, r.ankleL, r.ankleR, r.elbowL, r.elbowR].filter(Boolean);
    return r.joints.map(j => [j.rotation.x, j.rotation.y, j.rotation.z, j.position.x, j.position.y]);
  }
  blendPose(r, was, k, skipBody) {
    const mix = (a, b) => { const d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return b - d * (1 - k); }; // the short way round
    r.joints.forEach((j, i) => {
      if (i === 0 && skipBody) return;
      const w = was[i], e = j.rotation;
      e.set(mix(w[0], e.x), mix(w[1], e.y), mix(w[2], e.z));
      if (i === 0) { j.position.x += (w[3] - j.position.x) * (1 - k); j.position.y += (w[4] - j.position.y) * (1 - k); }
    });
  }

  // ---------------- death ----------------
  die(cause, by, lane) { // by: what hit you, if something did
    if (this.dead || this.rewinding) return;
    if (this.lives > 0) { // nine lives: this one didn't count
      count('spare'); this.lives = 0; this.riding = this.dive = this.tongue = null; this.spinT = 0;
      this.grace = 2.5; this.iframes = 2.5; this.vy = 13; this.pos.y = Math.max(this.pos.y, 0.5); this.onGround = false;
      if (cause === 'roller') pushRollerBack(16);
      sfx.parry(); sfx.ding(); shockwave(this.pos, 7, 0xff9ac0); G.camShake = 0.6; toast('EIGHT LEFT'); return;
    }
    this.dead = true;
    this.riding = null; this.dive = null; this.tongue = null; this.spinT = 0;
    this.deathCause = cause; this.slide = false; this.turned = 0;
    this.deathT = 0;
    this.deathFrom = this.rig.root.position.clone(); this.trick = this.grind = null; this.wobT = 0; this.tilt.identity();
    if (cause !== 'roller' && !SINKS.has(cause)) crashRide(this);
    const titles = cause === 'roller' ? chaserInfo().ends : DEATHS[cause] ?? DEATHS.car;
    document.getElementById('deadTitle').textContent = titles[Math.floor(Math.random() * titles.length)];
    if (cause === 'water' || cause === 'sauce') { sfx.splash(); burst(this.pos.clone().setY(0), { color: cause === 'sauce' ? 0xc83a20 : 0x9fe8ff, count: 30, speed: 3, up: 6 }); }
    else if (cause === 'drain') sfx.drain();
    else if (cause === 'lava') { sfx.splat(); burst(this.pos.clone(), { color: 0xff5a00, count: 30, glowy: true }); }
    else if (cause === 'dark') sfx.dimming();
    else if (cause === 'lodger') sfx.tucked();
    else if (cause === 'roller') {
      G.camShake = 0.8;
      if (chaser() === 'taxes') { sfx.audit(); sfx.stamp(); } else sfx.death();
    }
    else { sfx.splat(); sfx.honk(); burst(this.pos.clone().setY(0.8), { color: 0xffffff, count: 14, speed: 4 }); }
    G.onDeath?.(cause, by, lane);
  }

  updateDeath(dt) {
    this.deathT += dt;
    const t = this.deathT, root = this.rig.root, cam = G.camera;
    if (this.deathCause === 'roller') {
      // lifted off your feet and pulled backwards into the dark
      const k = Math.min(1, t / 1.1);
      root.position.set(this.deathFrom.x + Math.sin(t * 9) * 0.15, this.deathFrom.y + Math.sin(k * 1.9) * 1.7, this.deathFrom.z + k * k * 5);
      root.rotation.set(0.9 * k, this.yaw + Math.sin(t * 14) * 0.25, Math.sin(t * 11) * 0.3);
      root.scale.setScalar(Math.max(0.02, 1 - k * k)); // gone
    } else if (SINKS.has(this.deathCause)) {
      root.position.y -= dt * 1.5;
      if (this.deathCause === 'lava') root.scale.y = Math.max(0.05, root.scale.y - dt);
      root.rotation.y += dt * 5;
    } else if (this.deathCause === 'lodger') carried(this, t, dt);
    else {
      // fly into the camera lens, stick, then slide down the glass
      const dir = new THREE.Vector3(); cam.getWorldDirection(dir);
      const lens = cam.position.clone().addScaledVector(dir, 1.4).addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion), -this.rig.height * 0.68); // face to the glass, not feet
      if (t < 0.55) {
        const k = t / 0.55;
        root.position.lerpVectors(this.deathFrom, lens, k * k);
        root.position.y += Math.sin(k * Math.PI) * 2;
        root.rotation.x += dt * 14; root.rotation.z += dt * 9;
      } else {
        if (!this.stuck) { this.stuck = true; sfx.thud(); setTimeout(() => sfx.squeak(), 300); }
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
        root.position.copy(lens).addScaledVector(up, -Math.max(0, t - 0.75) * 0.5);
        root.quaternion.copy(cam.quaternion);
        root.rotateY(Math.PI); // face the viewer
        root.scale.set(1.5, 1.2, 0.15);
        smear(this, lens, Math.max(0, t - 0.75) * 0.5);
      }
    }
    if (t > 1.5 && !this.shown) { this.shown = true; G.showDead?.(); }
  }

  // ---------------- R: VHS rewind (also undoes death) ----------------
  rewind() {
    if (this.rewinding) return false;
    if (this.history.length < 2) { const f = { x: this.pos.x, y: Math.max(0, this.pos.y), z: this.pos.z, yaw: this.yaw, t: G.time }; this.history = [f, f]; } // died straight after the last one
    this.rewinding = true; wipeSmear();
    pushRollerBack(14); // it kept coming while you lay there
    this.rewindT = 0;
    this.tape = [...this.history].reverse();
    // stop on safe ground, not in front of the thing that got you
    const safe = f => { const l = G.world.lane(laneOf(f.z)); return l && !l.lethal && !l.water && f.y < 0.6 + groundAt(f.x, f.z); };
    const stop = this.tape.findLastIndex(safe); if (stop > 0) this.tape.length = stop + 1; else this.unsafe = true;
    this.dead = false; this.stuck = false; this.shown = false; this.trick = this.grind = null; this.wobT = this.rise = this.hill = 0;
    rewindRide(this);
    this.rig.root.scale.setScalar(1);
    this.rig.root.rotation.set(0, 0, 0);
    return true;
  }
  updateRewind(dt) {
    this.rewindT += dt;
    const k = Math.min(1, this.rewindT / 0.9);
    const f = this.tape[Math.floor(k * (this.tape.length - 1))];
    this.pos.set(f.x, f.y, f.z); this.yaw = f.yaw;
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.set(0, this.yaw + Math.sin(G.time * 40) * 0.2, 0);
    if (k >= 1) {
      this.rewinding = false; this.grace = 2; this.iframes = 2; this.landing = this.unsafe ? 2.5 : 0; if (this.unsafe) this.grace = 2.5; this.unsafe = false; this.vel.set(0, 0, 0); this.vy = 0; this.floor = groundAt(this.pos.x, this.pos.z); this.tilt.identity();
      this.history = [];
      pushRollerBack(9); // don't come back to life inside it
      G.onRewound?.();
    }
  }

  dispose() {
    G.scene.remove(this.rig.root);
    if (this.rig.pet) G.scene.remove(this.rig.pet);
  }
}

export function announceStyle(i) {
  toast(STYLES[i].name.toUpperCase());
}
