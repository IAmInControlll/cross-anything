import { RUN, seeded, aside } from './seed.js';
import * as THREE from 'three';
import { G, LANE, SPAN, HALF_W, rand, pick, shuffle, laneOf } from './game.js';
import { plastic, decal, dust, burst, sfx, sfxAt } from './fx.js';
import { groundMat } from './textures.js';
import { makeVehicle, pickVehicleType, makeProp, PROP_SETS, VEHICLES, stock } from './vehicles.js';
import { launch, blockersInLane } from './physics.js';
import { bake, cloneVariant, setFaded, shape } from './bake.js';
import { weld } from './kit.js';
import { arcadeFor } from './minigame.js';
import { parkLayout, parkGround, railAt, RIDERS, stockPark } from './park.js';
import { godHand, lightShaft, openHand } from './hand.js';
import { footballer, football, runLimbs } from './pitch.js';
import { officeTraffic, furnishOffice } from './office.js';
import { marketTraffic, furnishMarket } from './market.js';
import { duck, cow, bananaCar, standIn, cyclist, floater, lavaRock, slice, train, tree, clump, cover, dress, stockScenery } from './scenery.js';
import { WEDDING, ALTAR, LOOKS as WED_LOOKS, MOVERS as WED_MOVERS, stockWedding } from './wedding.js';
import { PINBALL, LOOKS as PIN_LOOKS, MOVERS as PIN_MOVERS, stockPinball } from './pinball.js';
import { BACKROOMS, layoutBack, LOOKS as BACK_LOOKS } from './backrooms.js';
import { stockBack } from './backkit.js';
import { AIRPORT, LOOKS as AIR_LOOKS, MOVERS as AIR_MOVERS, stockAirport } from './airport.js';
import { FLATPAKK, LOOKS as FLAT_LOOKS, MOVERS as FLAT_MOVERS, stockFlatpakk } from './flatpakk.js';
import { WARD, THEATRE, LOOKS as WARD_LOOKS, MOVERS as WARD_MOVERS, stockWard } from './ward.js';
import { SERVICES, SPACE_ROW, NIGHT_LOOKS, NIGHT_MOVERS, stockServices } from './services.js';
import { PIANO, LOOKS as PIANO_LOOKS, MOVERS as PIANO_MOVERS, stockPiano } from './piano.js';
import { NAME as PIANO_NAME, PLAY as PIANO_ROW } from './pianodata.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { nextSegment, thinType, thinLane } from './quiet.js';

import { edges } from './edge.js';
const WIDE = 600; // lanes run all the way to the horizon

// ---------------- Themes: the run keeps changing genre ----------------
// lanes: weights for the hazard lanes; 'ground' lanes are safe.
export const THEMES = [
  { name: 'ROADS', gentle: true, len: 20, skyTop: 0x4f8fcf, skyBot: 0xdfe6ea, ground: 0x5d8a3c, tex: 'grass', hazard: { road: 1 }, groundRatio: 0.35, trees: true, decor: 'suburb' },
  { name: 'RIVER', gentle: true, len: 14, skyTop: 0x5a96c8, skyBot: 0xe2eae6, ground: 0x5d8a3c, tex: 'grass', hazard: { river: 3, road: 1 }, groundRatio: 0.3, trees: true, decor: 'country' },
  // the way into the pizza is by rocket: crossing into this world starts the space mission
  { name: 'INSIDE A PIZZA', len: 24, mission: true, skyTop: 0xc4622a, skyBot: 0xffdf9e, ground: 0xeeb245, tex: 'cheese', hazard: { sauce: 3, cutter: 3, road: 2 }, groundRatio: 0.25, decor: 'pizza' },
  { name: 'OLYMPICS', gentle: true, len: 22, skyTop: 0x4a88c8, skyBot: 0xe8ecee, ground: 0x4f7f34, tex: 'grass', hazard: { track: 4, road: 1 }, groundRatio: 0.25, bike: true, decor: 'stadium' },
  // a match in progress. Reach the spot and you have to take the penalty; score and you slide the rest of the way
  { name: 'THE BIG MATCH', gentle: true, len: 26, skyTop: 0x3f86cc, skyBot: 0xdcebf2, ground: 0x4f8a34, tex: 'grass', hazard: { pitch: 1 }, groundRatio: 0.32, pitch: 11, decor: 'stadium' },
  { name: 'SUBWAY', len: 24, skyTop: 0x4a4a78, skyBot: 0xd89a7a, ground: 0x8a8984, tex: 'concrete', hazard: { rail: 2, road: 1 }, groundRatio: 0.3, autoRun: true, decor: 'city' },
  { name: 'THE FLOOR IS LAVA', len: 18, skyTop: 0x2a0a0a, skyBot: 0xb04a2a, ground: 0x3a3230, tex: 'rock', hazard: { lava: 3, road: 1 }, groundRatio: 0.25, decor: 'volcano' },
  { name: 'SPACE', len: 22, skyTop: 0x000008, skyBot: 0x1a1a3a, ground: 0x6a6a70, tex: 'moon', hazard: { asteroid: 3, road: 1 }, groundRatio: 0.3, lowGrav: true, decor: 'space' },
  // laid out by park.js, which also gives the ground its ups and downs
  { name: 'SKATE PARK', gentle: true, len: 24, skyTop: 0x4f79b4, skyBot: 0xf6d6b2, ground: 0xbdb7aa, tex: 'skate', hazard: { skate: 3, sweep: 1 }, park: true, ride: 'skateboard', decor: 'skate' },
  // these two are built by their own files (kit), lanes included. At the altar you play the ring game; get it on and you leave married
  { name: 'THE WEDDING', gentle: true, len: 28, skyTop: 0x86b0d4, skyBot: 0xf8e6dc, ground: 0xefe3d2, tex: 'carpet', hazard: { rice: 3, cork: 2, cake: 2, scoot: 2, dance: 3 }, groundRatio: 0.36, altar: ALTAR, decor: 'wedding', kit: WEDDING },
  { name: 'THE PINBALL MACHINE', gentle: true, len: 28, skyTop: 0x3a2a3a, skyBot: 0xc98a5a, ground: 0x234a63, tex: 'playfield', hazard: { bumper: 3, flipper: 2, chrome: 4, drain: 2 }, groundRatio: 0.3, decor: 'pinball', kit: PINBALL },
  { name: PIANO_NAME, gentle: true, len: 28, skyTop: 0x5a2a34, skyBot: 0xe0a878, ground: 0x1d1a1e, tex: 'lacquer', hazard: { hammers: 3, ticks: 2, stools: 3 }, groundRatio: 0.42, play: PIANO_ROW, decor: 'piano', kit: PIANO, mood: { fog: [46, 190], sun: 1.75, sunColor: 0xffdcb0, hemi: 0.5, rim: 0.8, shine: 0.26 } },
  // your boss (boss.js) hands out typing jobs here
  { name: 'OFFICE', len: 30, skyTop: 0xc9ccc4, skyBot: 0xe6e4d6, ground: 0x57707a, tex: 'officecarpet', hazard: { corridor: 4, race: 1 }, groundRatio: 0.36, indoors: true, boss: true, furnish: furnishOffice, decor: 'office' },
  { name: 'SUPERMARKET', gentle: true, len: 26, skyTop: 0xdfe6e2, skyBot: 0xf6f1e0, ground: 0xefe8d6, tex: 'lino', hazard: { trolley: 5, belt: 3, scan: 2 }, groundRatio: 0.34, indoors: true, tannoy: true, tills: true, furnish: furnishMarket, decor: 'market' },
  // no sign for this one (drop): the ground gives way. rare: not in every run, and never twice. backrooms.js lays it out and builds it
  { name: 'THE BACKROOMS', rare: true, drop: true, len: 23, skyTop: 0x4a4020, skyBot: 0x9c8a4c, ground: 0xb39c68, tex: 'dampcarpet', hazard: { hall: 1 }, groundRatio: 0.5, indoors: true, sun: 1.05, decor: 'backrooms', layout: layoutBack, kit: BACKROOMS },
  // these two also plan their own rows, in order. play: the row where their minigame is
  { name: 'AIRPORT', gentle: true, len: AIRPORT.len, skyTop: 0xa8c8e0, skyBot: 0xeef4f6, ground: 0xdfe0db, tex: 'terrazzo', hazard: { carts: 1, bags: 1, walk: 1, apron: 1 }, groundRatio: 0.35, indoors: true, play: AIRPORT.play, decor: 'airport', kit: AIRPORT },
  { name: 'FLATP\u00c5KK', gentle: true, len: FLATPAKK.len, skyTop: 0xd8b98a, skyBot: 0xf8ead0, ground: 0xd8b587, tex: 'pine', hazard: { flats: 1, meat: 1, fork: 1 }, groundRatio: 0.35, indoors: true, play: FLATPAKK.play, decor: 'flatpakk', kit: FLATPAKK },
  // too bright and too slow, then too dark and nearly empty. Both are built by their own files; mood is explained in mood.js
  { name: 'THE WAITING ROOM', gentle: true, len: 28, skyTop: 0xc4d8c6, skyBot: 0xe2ecdc, ground: 0xc4d6c1, tex: 'wardlino', hazard: { bedlane: 4, wheelies: 3, mopped: 2, tealane: 2 }, groundRatio: 0.36, altar: THEATRE, indoors: true, decor: 'ward', kit: WARD, mood: { fog: [34, 120], sun: 1.75, sunColor: 0xf0ffe6, hemi: 0.85, rim: 0.7 } },
  { name: 'EARLY MORNING GAS STATION', len: 26, skyTop: 0x161c26, skyBot: 0x3a4552, ground: 0x30353f, tex: 'wettarmac', hazard: { slip: 4, hgv: 1 }, groundRatio: 0.55, altar: SPACE_ROW, indoors: true, decor: 'services', kit: SERVICES, mood: { fog: [2, 21], sun: 0.5, sunColor: 0x9db6e8, hemi: 0.34, rim: 0.75, shine: 0.16, hush: 0.45 } },
];
const PARTY_MOVERS = { ...WED_MOVERS, ...PIN_MOVERS, ...AIR_MOVERS, ...FLAT_MOVERS, ...WARD_MOVERS, ...NIGHT_MOVERS, ...PIANO_MOVERS };

// ---------------- Mesh factories ----------------
const cap = (r, len, m) => new THREE.Mesh(shape('Capsule', r, len, 6, 14), m);
const sph = (r, m) => new THREE.Mesh(shape('Sphere', r, 20, 14), m);
const cyl = (r1, r2, h, m, s = 16) => new THREE.Mesh(shape('Cylinder', r1, r2, h, s), m);
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };

const TIRE = plastic(0x1a1a1a);

export { duck, cow, bananaCar };
const ROCK_MATS = [0x857c90, 0x8c8278, 0x6d7480].map(color => new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true }));
export function asteroidMesh() {
  // weld the corners first so pushing them around dents the rock instead of tearing it
  const geo = new THREE.IcosahedronGeometry(1, 2); geo.deleteAttribute('uv'); geo.deleteAttribute('normal');
  const g = mergeVertices(geo), p = g.attributes.position, v = new THREE.Vector3(), sy = rand(0.78, 1.05), sz = rand(0.78, 1.05), dents = Array.from({ length: Math.round(rand(4, 11)) }, () => new THREE.Vector3().randomDirection());
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let k = rand(0.94, 1.05);
    for (const d of dents) k -= Math.max(0, v.dot(d) - 0.78) * 1.1;
    p.setXYZ(i, v.x * k, v.y * k * sy, v.z * k * sz);
  }
  const out = g.toNonIndexed(); out.computeVertexNormals();
  out.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2));
  const m = new THREE.Mesh(out, pick(ROCK_MATS)); m.userData.live = m.userData.spin = true; m.castShadow = true;
  const root = new THREE.Group(); root.add(at(m, 0, 1, 0));
  return root;
}
function asteroid() {
  const mesh = cloneVariant('asteroid', 9, asteroidMesh);
  mesh.spin = mesh.children[0]; mesh.spin.rotation.set(rand(0, 6), rand(0, 6), 0);
  return { mesh, w: 2, h: 2, d: 1.8, mass: 3, hp: 2, score: 300, type: 'asteroid' };
}
// ---------------- Pizza things ----------------
const PEPPERONI = new THREE.MeshStandardMaterial({ color: 0xb23324, roughness: 0.55 });
const BLADE = new THREE.MeshStandardMaterial({ color: 0xdfe4e8, metalness: 0.8, roughness: 0.22 }), HANDLES = [0xb83a30, 0x8a5a36, 0x2f5f58].map(color => new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
const OLIVE = plastic(0x25282d, { roughness: 0.4 }), BASIL = plastic(0x3f8030, { roughness: 0.55 }), CRUST = new THREE.MeshStandardMaterial({ color: 0xc98a45, roughness: 0.95 });
// a runaway pizza cutter: a big wheel with the handle dragging behind
let _cut = 0;
function cutter(dir) {
  const g = new THREE.Group(), wheel = new THREE.Group(), k = _cut++ >> 1, HANDLE = HANDLES[k % 3];
  for (const [r1, d, m] of [[1.25, 0.07, BLADE], [0.36, 0.2, HANDLE]]) { const c = cyl(r1, r1, d, m, r1 > 1 ? 32 : 16); c.rotation.x = Math.PI / 2; wheel.add(c); }
  for (let k = 0; k < 5; k++) { const c = cyl(0.13, 0.13, 0.09, TIRE, 12), a = k * 1.257; c.rotation.x = Math.PI / 2; wheel.add(at(c, Math.cos(a) * 0.78, Math.sin(a) * 0.78, 0)); }
  if (k % 3) for (let i = 0; i < 22; i++) { const a = i * 0.2856; wheel.add(at(cyl(0.1, 0.1, 0.075, BLADE, 5), Math.cos(a) * 1.24, Math.sin(a) * 1.24, 0)); wheel.children.at(-1).rotation.x = Math.PI / 2; } // a crinkle cut
  wheel.position.y = 1.25; bake(wheel); wheel.userData.live = wheel.userData.spin = true; g.add(wheel);
  const arm = new THREE.Group(); arm.position.y = 1.25; arm.rotation.z = -dir * 0.95;
  for (const z of [-0.17, 0.17]) arm.add(at(bx(0.14, 1.7, 0.06, BLADE), 0, 0.85, z));
  arm.add(at(cap(0.21, 1.3, HANDLE), 0, 2.4, 0)); g.add(arm);
  return { mesh: g, w: 2.4, h: 2.4, d: 0.7, mass: 1.4, hp: 1, score: 220, type: 'cutter' };
}
const COIN_GOLD = new THREE.MeshStandardMaterial({ color: 0xffc62e, metalness: 0.35, roughness: 0.28, emissive: 0xc87800, emissiveIntensity: 0.55 });
const COIN_RIM = new THREE.MeshStandardMaterial({ color: 0xffe27a, metalness: 0.35, roughness: 0.25, emissive: 0xd89000, emissiveIntensity: 0.6 });
function coinModel() {
  // an old Chinese coin: round with a square hole
  const g = new THREE.Group(), s = new THREE.Shape(), hole = new THREE.Path(), q = 0.09;
  s.absarc(0, 0, 0.32, 0, Math.PI * 2); hole.moveTo(-q, -q); hole.lineTo(q, -q); hole.lineTo(q, q); hole.lineTo(-q, q); hole.closePath(); s.holes.push(hole);
  g.add(at(new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false, curveSegments: 12 }), COIN_GOLD), 0, 0, -0.03));
  g.add(new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 6, 22), COIN_RIM));
  return g;
}
export function coinMesh() {
  const g = cloneVariant('coin', 1, coinModel); g.position.y = 0.75; g.rotation.y = rand(0, 6);
  return g;
}

// Gates are fixed and span everywhere you can walk, so there is always one right in front of you.
const GATE_W = HALF_W * 2 + 6, BAYS = 6, BAY = GATE_W / BAYS;
function bannerTexture(text) {
  const c = document.createElement('canvas'); c.width = 1536; c.height = 184;
  const x = c.getContext('2d');
  x.fillStyle = '#e02a62'; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = '#fff3d6'; x.fillRect(0, 8, c.width, 7); x.fillRect(0, c.height - 15, c.width, 7);
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { // chevrons pointing the way
    const cx = 768 + s * (500 + k * 58); x.beginPath(); x.moveTo(cx - 24, 118); x.lineTo(cx, 70); x.lineTo(cx + 24, 118); x.lineWidth = 15; x.lineJoin = 'round'; x.strokeStyle = '#ffc64a'; x.stroke();
  }
  x.fillStyle = '#fff'; x.font = '104px "Lilita One", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  const wide = x.measureText(text).width; if (wide > 920) x.font = `${Math.floor(104 * 920 / wide)}px "Lilita One", sans-serif`; // a long name gets smaller letters, not squashed ones
  x.strokeStyle = '#5a0f2a'; x.lineWidth = 14; x.strokeText(text, 768, 97, 920); x.fillText(text, 768, 97, 920);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.x = BAYS; t.anisotropy = 8;
  return t;
}
const banner = text => cloneVariant('banner ' + text, 1, () => bannerModel(text));
function bannerModel(text) {
  const g = new THREE.Group(), paint = plastic(0xf2efe6, { roughness: 0.6 }), foot = plastic(0x4a4d55, { roughness: 0.85 }), edge = plastic(0xb01f4c), Y = 3.9;
  for (let k = 0; k <= BAYS; k++) { // a post at every join, never through the lettering
    const x = -GATE_W / 2 + k * BAY;
    g.add(at(cyl(0.13, 0.17, Y + 1.5, paint), x, (Y + 1.5) / 2, 0), at(cyl(0.34, 0.42, 0.34, foot), x, 0.17, 0), at(sph(0.2, edge), x, Y + 1.55, 0));
  }
  for (const y of [Y - 1.08, Y + 1.08]) { const rail = cyl(0.08, 0.08, GATE_W, paint, 10); rail.rotation.z = Math.PI / 2; g.add(at(rail, 0, y, 0)); }
  const map = bannerTexture(text), front = new THREE.MeshStandardMaterial({ map, roughness: 0.8, emissive: 0x222222 }), back = new THREE.MeshStandardMaterial({ map, roughness: 0.8 });
  g.add(at(new THREE.Mesh(new THREE.BoxGeometry(GATE_W, BAY * 184 / 1536, 0.16), [edge, edge, edge, edge, front, back]), 0, Y, 0));
  return g;
}

// The way into the pizza: one enormous stuffed-crust oval, wall to wall, full of churning sauce, cheese and space
const PORTAL_T = { value: 0 }, PORTAL_H = 7.6;
const EDDIES = [[-39.5, 0.3, 3.1, 1], [-29, -1, 2.3, -1], [-17.5, 0.6, 3.6, 1], [-6, -0.9, 2.1, -1], [4.5, 0.4, 3.4, -1], [17, -0.6, 2.6, 1], [25.5, 1, 2, -1], [36.5, -0.2, 3.7, 1]]; // x, y, size, which way it turns
const portal = () => cloneVariant('portal', 1, () => {
  const g = new THREE.Group(), r = PORTAL_H / 2, half = GATE_W / 2 - r, Y = r + 0.1;
  const oval = new THREE.Shape(); oval.moveTo(-half, -r); oval.lineTo(half, -r); oval.absarc(half, 0, r, -Math.PI / 2, Math.PI / 2); oval.lineTo(-half, r); oval.absarc(-half, 0, r, Math.PI / 2, Math.PI * 1.5);
  const inside = new THREE.Mesh(new THREE.ShapeGeometry(oval, 24), new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { t: PORTAL_T, half: { value: half }, r: { value: r }, eddy: { value: EDDIES.map(e => new THREE.Vector4(...e)) } },
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float t, half_, r; uniform vec4 eddy[${EDDIES.length}]; varying vec2 p;
      float h(vec2 q){ return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
      float n(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 q){ return n(q) * 0.55 + n(q * 2.1 + 7.) * 0.3 + n(q * 4.3 + 19.) * 0.15; }
      void main(){
        vec2 q = p * vec2(0.3, 0.75), warp = vec2(fbm(q + vec2(t * 0.22, 0.)), fbm(q + vec2(5.2, -t * 0.28)));
        float sum = smoothstep(0.3, 0.7, fbm(q * 1.2 + warp * 3.2 + vec2(-t * 0.15, 0.))) * 0.55, total = 0.55, hole = 0.;
        for (int k = 0; k < ${EDDIES.length}; k++) {
          vec2 d = p - eddy[k].xy; float s = length(d) / eddy[k].z, w = exp(-s * s * 1.3) * 3.;
          float a = atan(d.y, d.x) * eddy[k].w + 2.4 * log(s + 0.06) + t * (1.2 + 1.6 / eddy[k].z) + warp.x * 1.5;
          sum += w * (0.5 + 0.5 * sin(a * 3.)); total += w; hole = max(hole, smoothstep(0.42, 0.08, s + warp.y * 0.12));
        }
        float melt = sum / total;
        vec3 col = mix(vec3(0.5, 0.035, 0.012), vec3(1.4, 0.66, 0.1), smoothstep(0.38, 0.62, melt));
        col += vec3(0.5, 0.3, 0.12) * smoothstep(0.7, 0.95, melt);
        vec2 g = p * 5.; float star = step(0.9, h(floor(g))) * smoothstep(0.35, 0.05, length(fract(g) - 0.5));
        col = mix(col, vec3(0.012, 0.008, 0.05) + star * vec3(1.6), hole);
        float edge = r - length(vec2(max(abs(p.x) - half_, 0.), p.y));
        col += vec3(1.5, 0.6, 0.12) * smoothstep(1.3, 0.2, edge) * 0.6;
        gl_FragColor = vec4(col, 1.);
      }`,
  }));
  inside.material.uniforms.half_ = inside.material.uniforms.half; delete inside.material.uniforms.half;
  inside.userData.live = true; g.add(at(inside, 0, Y, 0));
  // the crust: a lumpy, unevenly baked tube all the way round
  const pts = []; for (const p of oval.getSpacedPoints(110)) pts.push(new THREE.Vector3(p.x, p.y, 0)); pts.pop();
  const tube = (grow, size, lump, mat, segs) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p.x + Math.sign(p.x) * grow * Math.max(0, Math.abs(p.x) - half) / r, p.y * (1 + grow / r), 0)), true);
    const geo = new THREE.TubeGeometry(curve, segs, size, 14, true), v = geo.attributes.position, c = new THREE.Vector3(), o = new THREE.Vector3();
    for (let i = 0; i < v.count; i++) { // swell each ring by the same amount all round, so the tube stays closed
      curve.getPointAt((Math.floor(i / 15) % segs) / segs, c); o.fromBufferAttribute(v, i).sub(c);
      const s = c.x * 0.9 + c.y * 1.7; o.multiplyScalar(1 + lump * (Math.sin(s * 1.3) + Math.sin(s * 2.9 + 1) * 0.6 + Math.sin(s * 0.41 + 2) * 0.8)); v.setXYZ(i, c.x + o.x, c.y + o.y, c.z + o.z);
    }
    geo.computeVertexNormals(); return new THREE.Mesh(geo, mat);
  };
  g.add(at(tube(0.35, 0.72, 0.11, CRUST, 420), 0, Y, 0), at(tube(-0.3, 0.3, 0.2, PEPPERONI, 420), 0, Y, 0.18));
  // cheese pulling down off the top edge, and toppings stuck on wherever they landed
  const cheese = plastic(0xf2b63c, { roughness: 0.45 });
  for (let x = -half; x < half; x += rand(0.7, 3.4)) {
    const long = Math.random() ** 2 * 2.1 + 0.35, w = rand(0.13, 0.3);
    const drip = new THREE.Mesh(new THREE.CapsuleGeometry(w, long, 5, 10), cheese); drip.scale.z = 0.6; g.add(at(drip, x, Y + r - 0.25 - long / 2, 0.2));
    if (long > 1) { const blob = sph(w * 1.5, cheese); blob.scale.y = 1.25; g.add(at(blob, x, Y + r - 0.3 - long, 0.2)); }
  }
  const topping = () => {
    const m = Math.random(), o = m < 0.45 ? cyl(0.5, 0.5, 0.13, PEPPERONI, 20) : m < 0.7 ? new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.12, 8, 16), OLIVE) : sph(0.4, BASIL);
    if (m < 0.45) o.rotation.x = Math.PI / 2; else if (m >= 0.7) o.scale.set(0.6, 1.25, 0.22);
    o.rotation.z += rand(-1.2, 1.2); o.scale.multiplyScalar(rand(0.75, 1.35)); return o;
  };
  for (let x = -half; x < half; x += rand(1.6, 5.5)) g.add(at(topping(), x, Y + r + rand(0.1, 0.6), 0.72));
  for (let k = 0; k < 3; k++) { // loose ones drifting in front, each group on its own beat
    const drift = new THREE.Group(); drift.userData.live = drift.userData.drift = true;
    for (let n = 0; n < 5; n++) drift.add(at(topping(), rand(-half, half), rand(-r * 0.6, r * 0.75), rand(0.7, 1.5)));
    bake(drift); g.add(at(drift, 0, Y, 0));
  }
  return g;
});
function spinPortal(g, dt) {
  PORTAL_T.value = G.time;
  g.children.filter(c => c.userData.drift).forEach((c, k) => { const t = G.time * (0.5 + k * 0.17) + k * 2; c.position.x = Math.sin(t) * 1.1; c.position.y = PORTAL_H / 2 + 0.1 + Math.sin(t * 1.7) * 0.4; });
  if (G.player && Math.abs(g.parent.position.z - G.player.pos.z) < 40 && Math.random() < dt * 30) {
    burst(new THREE.Vector3(G.player.pos.x + rand(-14, 14), rand(0.8, PORTAL_H), g.parent.position.z + 0.5), { count: 1, color: [0xffc64a, 0xff6a2a], glowy: true, speed: 1.2, up: 0, gravity: 1, size: 0.11, life: 0.9 });
  }
}

// ---------------- Scenery out to the horizon ----------------
const canvasTex = (w, h, draw, rx = 1, ry = 1) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  return t;
};
let _dash;
const dashMat = () => _dash ??= aside(() => new THREE.MeshBasicMaterial({ transparent: true, map: canvasTex(64, 8, (x, w, h) => { x.fillStyle = '#fff8d0'; x.fillRect(0, 0, w * 0.5, h); }, WIDE / 3, 1) }));
const bx = (w, h, d, m) => new THREE.Mesh(shape('Box', w, h, d), m);
const HILL_GEO = new THREE.SphereGeometry(1, 28, 16);
function hill(color) {
  const r = rand(10, 22), m = new THREE.Mesh(HILL_GEO, plastic(color, { roughness: 0.95 }));
  m.scale.set(r, r * rand(0.3, 0.5), r);
  return m;
}
// hazard lanes only get the far-away scenery, beyond where traffic loops
const scenery = (group, theme, i, ...rest) => seeded(`scenery ${i} ${rest.length}`, () => placeScenery(group, theme, i, ...rest)); // on its own, so nothing that follows depends on it
function placeScenery(group, theme, i, minX = 0, obstacles = null, tall = null, base = 0) {
  const box = new THREE.Box3();
  const put = (obj, x, y = 0, z = 0) => {
    if (Math.abs(x) < minX) return;
    obj.position.x = x; obj.position.y += y + base; obj.position.z = z; group.add(obj);
    // anything you can walk into is solid
    if (obstacles && Math.abs(x) < HALF_W + 3 && y < 2) {
      box.setFromObject(obj, obj.rotation.y !== 0);
      if (box.min.y > 1.5 + base) return; // floats overhead
      const o = { x: (box.min.x + box.max.x) / 2, r: (box.max.x - box.min.x) / 2, obj };
      obstacles.push(o);
      if (box.max.y - box.min.y > 1.8) tall?.push({ obj, x: o.x, hw: o.r });
    }
  };
  for (const s of [-1, 1]) dress(theme.decor, i, s, put, hill);
}

// ---------------- Lanes ----------------
const LANE_LOOK = {
  road: { tex: 'asphalt', kind: 'car', lethal: true },
  river: { tex: 'water', kind: 'log', water: true },
  track: { tex: 'track', kind: 'cyclist', lethal: true },
  pitch: { tex: 'grass', kind: 'footballer', lethal: true },
  rail: { tex: 'gravel', kind: 'train', lethal: true },
  lava: { tex: 'lava', kind: 'rock', water: true },
  sauce: { tex: 'sauce', kind: 'pepperoni', water: true },
  cutter: { tex: 'cheese', kind: 'cutter', lethal: true, tint: 0xd9a860 },
  asteroid: { tex: 'moon', kind: 'asteroid', lethal: true, tint: 0x70708c },
  skate: { tex: 'skatelane', kind: 'skater', lethal: true },
  sweep: { tex: 'skatelane', kind: 'sweeper', lethal: true },
  ...WED_LOOKS, ...PIN_LOOKS, ...BACK_LOOKS, ...AIR_LOOKS, ...FLAT_LOOKS, ...WARD_LOOKS, ...NIGHT_LOOKS, ...PIANO_LOOKS,
  corridor: { tex: 'corridor', kind: 'chair', lethal: true },
  race: { tex: 'corridor', kind: 'race', lethal: true, tint: 0xd9b28a },
  trolley: { tex: 'shopfloor', kind: 'trolley', lethal: true },
  belt: { tex: 'belt', kind: 'belt', own: true }, // own: furnish puts everything on it
  scan: { tex: 'scan', kind: 'scan', own: true },
};

const INDOOR = new Set(['chair', 'race', 'trolley']); // traffic that behaves like cars
const FLOATS = new Set(['log', 'rock', 'pepperoni', 'plate']); // things you stand on
// shared strips that every lane reuses
const GROUND_GEO = new THREE.BoxGeometry(WIDE, 0.4, LANE);
const DASH_GEO = new THREE.PlaneGeometry(WIDE, 0.14).rotateX(-Math.PI / 2), LINE_GEO = new THREE.BoxGeometry(WIDE, 0.02, 0.08), RAIL_GEO = new THREE.BoxGeometry(WIDE, 0.12, 0.1);
const LINE = new THREE.MeshStandardMaterial({ color: 0xf0ece0, roughness: 0.8 }), STEEL = new THREE.MeshStandardMaterial({ color: 0xc4c9ce, metalness: 0.75, roughness: 0.3 });
const KERB_GEO = new THREE.BoxGeometry(WIDE, 0.16, 0.2), PATH_GEO = new THREE.BoxGeometry(WIDE, 0.1, 0.62), BANK_GEO = new THREE.BoxGeometry(WIDE, 0.5, 0.3);
const KERB = new THREE.MeshStandardMaterial({ color: 0xcfcbc2, roughness: 0.85 }), MUD = new THREE.MeshStandardMaterial({ color: 0x86704e, roughness: 0.95 });
const sleepers = () => cloneVariant('sleepers', 1, () => { const g = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: 0x57402e, roughness: 0.95 }); for (let x = -110; x < 110; x += 0.9) g.add(at(bx(0.36, 0.08, 1.6, wood), x, 0.02, 0)); return g; });

function makeMover(kind, dir, d = 0) {
  if (G.duckMode && INDOOR.has(kind)) return makeMover('car', dir, d);
  switch (kind) {
    case 'car': return G.duckMode ? { mesh: standIn(duck, 2.6), w: 2.6, h: 1.6, d: 1.8, skin: 'duck' } : makeVehicle(pickVehicleType(d), dir);
    case 'cyclist': return shared('cyclist' + dir, 12, () => cyclist(dir));
    case 'footballer': {
      const loose = Math.random() < 0.18, m = loose ? shared('football', 1, football) : shared('footballer' + dir, 6, () => footballer(dir));
      if (loose) { m.kind = 'football'; m.mesh.spin = m.mesh.children.find(o => o.userData.spin); } else { m.legs = []; m.beat = rand(0, 6); m.mesh.traverse(o => { if (o.userData.limb) m.legs.push(o); }); }
      return m;
    }
    case 'chair': case 'race': return officeTraffic(dir, kind === 'race', shared);
    case 'trolley': return marketTraffic(dir, shared);
    case 'log': return shared('log', 15, floater);
    case 'rock': return shared('rock', 12, lavaRock);
    case 'train': return shared('train' + dir, 4, () => train(dir));
    case 'asteroid': return asteroid();
    case 'skater': { const k = pick(['skater', 'skater', 'skater', 'scooter', 'board']); return shared(k + dir, k === 'skater' ? 8 : 4, () => RIDERS[k](dir)); }
    case 'sweeper': { const m = shared('sweeper' + dir, 1, () => RIDERS.sweeper(dir)); m.brushes = []; m.mesh.traverse(o => { if (o.userData.brush) m.brushes.push(o); }); return m; }
    case 'pepperoni': return shared('pepperoni', 8, slice);
    case 'cutter': { const m = shared('cutter' + dir, 3, () => cutter(dir)); m.mesh.spin = m.mesh.children.find(o => o.userData.spin); return m; }
    default: return PARTY_MOVERS[kind](dir, shared);
  }
}

// a mover whose model is baked once and shared
const kinds = new Map();
function shared(key, n, make) {
  let list = kinds.get(key);
  if (!list) kinds.set(key, list = []);
  if (list.length < n) aside(() => { const m = make(); weld(m.mesh); list.push(m); });
  const m = pick(list);
  return { ...m, mesh: m.mesh.clone(true) };
}

const MOWN = [0xffffff, 0xc4e0a4], CHALK = new THREE.PlaneGeometry(WIDE, 0.16).rotateX(-Math.PI / 2), SPOT = new THREE.CircleGeometry(0.42, 24).rotateX(-Math.PI / 2), RING = new THREE.RingGeometry(5.9, 6.06, 64).rotateX(-Math.PI / 2);
class Lane {
  constructor(i, type, theme, tIndex, first, prev, plan = null, spot = false, local = 9) {
    this.i = i; this.type = type; this.theme = theme; this.plan = plan;
    const hilly = !!plan?.s, base = plan?.deck ? 1.5 : 0;
    this.z = -i * LANE;
    this.group = new THREE.Group();
    this.group.position.z = this.z;
    this.movers = []; this.obstacles = []; this.coins = []; this.tall = []; this.fans = [];
    const look = LANE_LOOK[type];
    const ground = hilly ? parkGround(plan) : new THREE.Mesh(GROUND_GEO, look ? groundMat(look.tex, look.tint ?? (theme.pitch ? MOWN[i & 1] : undefined)) : groundMat(theme.tex, theme.pitch ? MOWN[i & 1] : undefined));
    if (!hilly) { ground.position.y = look?.water ? -0.45 : -0.2 - (Math.abs(i) % 2) * 0.004; ground.receiveShadow = true; }
    this.group.add(ground);
    if (!look && !hilly && !theme.pitch && !theme.kit) this.group.add(cover(theme.decor));
    if (spot && theme.pitch) { this.penalty = true; const px = G.player?.pos.x ?? 0; for (const [geo, x, y] of [[CHALK, 0, 0.022], [SPOT, px, 0.024], [RING, px, 0.026]]) { const m = at(new THREE.Mesh(geo, LINE), x, y, 0); m.receiveShadow = true; this.group.add(m); if (geo !== CHALK) (this.spot ??= []).push(m); } }
    this.water = !!look?.water;
    this.lethal = !!look?.lethal;

    // the edge shared with the lane behind: dashes between two roads, a kerb or a bank where the surface changes
    const strip = (geo, mat, y, z, shade = true) => { const m = at(new THREE.Mesh(geo, mat), 0, y, z); m.receiveShadow = shade; m.castShadow = shade; this.group.add(m); };
    const edge = LANE / 2, pt = prev?.type;
    if (type === 'road' && pt === 'road') strip(DASH_GEO, dashMat(), 0.012, edge, false);
    for (const [here, side] of [[type, pt], [pt, type]]) {
      if (side === undefined || here === side || here !== 'ground') continue;
      const out = here === type ? -1 : 1; // which way the solid ground lies
      if (side === 'road') { strip(KERB_GEO, KERB, 0.04, edge + out * 0.1); strip(PATH_GEO, groundMat('concrete', 0xcac6be), 0.03, edge + out * 0.5); }
      else if (side === 'river' || side === 'sauce') strip(BANK_GEO, side === 'sauce' ? CRUST : MUD, -0.2, edge + out * 0.1);
      else if (side === 'track') strip(LINE_GEO, LINE, 0.01, edge, false);
    }
    if (type === 'track' && pt === 'track') strip(LINE_GEO, LINE, 0.005, edge, false);
    if (type === 'rail') {
      this.group.add(sleepers());
      for (const z of [-0.5, 0.5]) strip(RAIL_GEO, STEEL, 0.1, z);
      this.light = at(sph(0.25, new THREE.MeshBasicMaterial({ color: 0x440000 })), -12.5, 2.2, -LANE / 2 + 0.2);
      this.lightPole = at(cyl(0.06, 0.06, 2.2, plastic(0x333333)), -12.5, 1.1, -LANE / 2 + 0.2);
      this.group.add(this.light, this.lightPole);
    }

    this.props = [];
    if (look) {
      // hazard lane: things moving left or right
      const dir = Math.random() < 0.5 ? -1 : 1;
      this.dir = dir;
      const d = Math.min(1, i / 220);          // 0 at the start, 1 far away
      this.d = d;
      const diff = (1 + tIndex * 0.06) * (1 + d * 0.6);
      const base = { car: [3.5, 7], cyclist: [7, 11], log: [1.5, 3.2], rock: [1.5, 3], train: [28, 34], asteroid: [3, 6], pepperoni: [1.4, 3], cutter: [6, 10], footballer: [4.5, 7], skater: [4.2, 7], sweeper: [2.4, 3.6], chair: [3.4, 6.4], race: [6, 8.5], trolley: [3.5, 6.8], belt: [1.8, 2.9], scan: [0, 0] }[look.kind] ?? look.speed ?? [0, 0];
      this.speed = dir * rand(base[0], base[1]) * diff;
      this.span = look.kind === 'train' ? 120 : SPAN;
      this.kind = look.kind;
      if (look.own) seeded(`furnish ${i}`, () => theme.furnish(this, i, first, local, theme.len));
      else if (look.kind === 'train') this.addMover(-this.span + rand(0, 40));
      else if (look.kind) {
        // fill the loop with vehicles and gaps that shrink as it gets harder
        let x = -this.span + rand(0, 6);
        while (x < this.span - 4) {
          const m = this.addMover(0);
          m.x = x + m.w / 2; m.mesh.position.x = m.x; if (hilly) this.follow(m);
          const gap = look.gap ? rand(...look.gap) * (1 - d * 0.3) : FLOATS.has(look.kind) ? rand(2.5, 6) : rand(8, 18) * (1 - d * 0.5);
          x += m.w + gap;
        }
      }
      this.target = this.movers.length;
      this.spawnT = 0;
      if (!look.own) seeded(`furnish ${i}`, () => theme.furnish?.(this, i, first, local, theme.len));
      scenery(this.group, theme, i, HALF_W + SPAN + 6);
    } else {
      // safe ground: a few trees and smashable props to dodge, scenery out to the horizon
      if (first && !theme.drop) { // the way into each world, right across the level
        this.gate = theme.mission ? portal() : banner(theme.name); this.portal = !!theme.mission; this.group.add(this.gate);
        if (!this.portal) this.tall.push({ obj: this.gate, x: 0, hw: GATE_W / 2 });
      }
      if (theme.trees && theme.decor !== 'suburb') {
        for (let x = -HALF_W + 1; x < HALF_W; x += 2) {
          if (!first && Math.random() < 0.1 && Math.abs(x) > 1.5) {
            const wood = Math.random() < 0.55, t = wood ? tree(theme.decor) : clump(theme.decor); at(t, x + rand(-0.3, 0.3), 0, 0); this.group.add(t);
            this.obstacles.push({ x: t.position.x, r: wood ? 0.45 : 0.6, obj: t }); if (wood) this.tall.push({ obj: t, x: t.position.x, hw: 0.8 });
          }
        }
      }
      const set = PROP_SETS[theme.decor];
      if (set && i > 3 && !first && !hilly && !theme.pitch) {
        const n = Math.floor(rand(3, 8));
        for (let k = 0; k < n; k++) this.addProp(pick(set), rand(-HALF_W + 1, HALF_W - 1));
        if (i % 2 === 0 && (theme.decor === 'suburb' || theme.decor === 'city')) for (let x = -HALF_W + 4 + rand(0, 6); x < HALF_W; x += rand(9, 16)) this.addProp('lamp', x);
      }
      if (!hilly || (plan.deck && i % 2)) scenery(this.group, theme, i, 0, this.obstacles, this.tall, base);
      seeded(`furnish ${i}`, () => theme.furnish?.(this, i, first, local, theme.len));
      const cab = !first && i > 8 && !this.tills && !hilly && !theme.pitch && !theme.kit && seeded(`arcade ${i}`, () => arcadeFor(i));
      if (cab) { // on the clearest spot near you
        const px = G.player?.pos.x ?? 0, free = x => Math.min(9, ...this.obstacles.map(o => Math.abs(o.x - x) - o.r));
        const x = [-6, -4.5, -3, 3, 4.5, 6, 7.5, -7.5].map(d => px + d).filter(x => Math.abs(x) < HALF_W - 2).sort((a, b) => Math.min(1.6, free(b)) - Math.min(1.6, free(a)))[0];
        cab.x = x; cab.mesh.position.set(x, 0, 0); this.group.add(cab.mesh); this.arcade = cab; this.tall.push({ obj: cab.mesh, x, hw: 0.9 });
      }
    }
    if (theme.kit) seeded(`kit ${i}`, () => theme.kit.build(this, { first, spot, look }));
    if (hilly) for (const { x, y } of plan.coins) { // a line to follow, over the top and through the air
      const c = coinMesh(); c.high = plan.y(x, 1) + y; c.position.set(x, c.high + 0.75, 0); this.group.add(c); this.coins.push(c);
    }
    else if (!first && i > 2 && !theme.quiet) for (let k = 0; k < 3; k++) seeded(`coin ${i} ${k}`, () => {
      if (Math.random() > 0.4) return;
      const c = coinMesh(); c.position.x = rand(-HALF_W + 1, HALF_W - 1); this.group.add(c); this.coins.push(c);
    });
    edges(this, theme, !!look);
    this.group.traverse(o => { if (o.userData.fans) this.fans.push(o); });
    this.built = true; G.scene.add(this.group);
  }

  addMover(x) {
    const make = () => makeMover(this.kind, this.dir, this.d), m = this.built ? make() : seeded(`mover ${this.i} ${this.movers.length}`, make); // later arrivals are left to chance
    m.kind = m.kind ?? this.kind;
    m.d = m.d ?? { log: 0.9, rock: 1.7, pepperoni: 1.9, cyclist: 0.8, footballer: 0.7, train: 2, asteroid: 1.8 }[this.kind] ?? 1.5;
    m.cruise = Math.abs(this.speed) * (m.speedFactor ?? 1);
    m.v = m.cruise;
    m.x = x; m.mesh.position.x = x;
    this.group.add(m.mesh);
    this.movers.push(m);
    return m;
  }

  // skaters go up and down with the ground, tip with it, and hop anything they would hit
  follow(m) {
    const y = this.plan.y, e = 0.3, h = y(m.x, 1), rail = this.plan.rails?.find(r => Math.abs(r.x - m.x) < 1.5);
    m.y = h + (rail && m.kind !== 'sweeper' ? 1.05 * (1 - ((m.x - rail.x) / 1.5) ** 2) : 0);
    m.mesh.position.y += m.y; m.mesh.rotation.z = Math.atan((y(m.x + e, 1) - y(m.x - e, 1)) / (2 * e)); m.mesh.rotation.x = Math.atan((y(m.x, 1 + e) - y(m.x, 1 - e)) / (2 * e)) * 0.7;
  }

  addProp(type, x, placed = false) {
    if (!placed && this.props.some(p => Math.abs(p.x - x) < 1.4)) return;
    const pr = seeded(`prop ${this.i} ${this.props.length}`, () => makeProp(type));
    pr.x = x; pr.mesh.position.x = x;
    pr.obstacle = { x, r: pr.hx + 0.1, obj: pr.mesh };
    this.obstacles.push(pr.obstacle);
    this.group.add(pr.mesh);
    this.props.push(pr);
    if (pr.hy > 0.8) this.tall.push({ obj: pr.mesh, x, hw: 0.6 });
  }

  update(dt) {
    const ws = G.worldScale, dir = this.dir ?? 1;
    const traffic = this.kind === 'car' || this.kind === 'cyclist' || this.kind === 'skater' || INDOOR.has(this.kind), hilly = !!this.plan?.s;
    const blockers = traffic ? blockersInLane(this.i) : null;
    const p = G.player;
    const near = p && Math.abs(this.z - p.pos.z) < 26;
    const hides = p && this.z > p.pos.z + 0.8 && this.z < p.pos.z + 12;
    for (const t of this.tall) setFaded(t.obj, !!t.veil || !!hides && Math.abs(t.x - p.pos.x) < t.hw + 3);
    if (this.portal && this.gate) spinPortal(this.gate, dt);
    this.tick?.(dt * ws, near);
    this.fans.forEach((f, k) => { f.position.y = Math.max(0, Math.sin(G.time * 7 + this.i * 0.55 + k * 2)) * 0.22; });
    this.theme.kit?.tick(this, dt);
    // the penalty spot lines itself up with you until you are close enough to see it move
    if (this.penalty && G.player && G.player.pos.z - this.z > 12) for (const m of this.spot) m.position.x += (Math.max(-HALF_W + 4, Math.min(HALF_W - 4, G.player.pos.x)) - m.position.x) * (1 - Math.exp(-6 * dt));
    const cx = p ? p.pos.x : 0;  // traffic loops around wherever you are
    for (const m of [...this.movers]) {
      if (m.own) continue; // thrown things: their own file moves them
      if (m.statue) continue; // turned to stone: see combos.js
      if (m.stopped > 0) { m.stopped -= dt; m.v = 0; continue; }
      if (traffic) {
        // look ahead for the nearest car or wreck and brake for it
        let gap = Infinity, wreckAhead = false;
        for (const o of this.movers) {
          if (o === m) continue;
          const ahead = (((o.x - m.x) * dir) % (2 * this.span) + 2 * this.span) % (2 * this.span);
          gap = Math.min(gap, ahead - (m.w + o.w) / 2);
        }
        for (const b of blockers) {
          const ahead = (b.x - m.x) * dir;
          if (ahead > 0) { const g2 = ahead - (m.w + b.w) / 2; if (g2 < gap) { gap = g2; wreckAhead = true; } }
        }
        const want = gap < 0.8 + m.v * 0.45 ? 0 : m.cruise * (m.speedMul ?? 1) * (G.rush > 0 ? 1.6 : 1);
        const braking = want < m.v - 0.5;
        m.v += Math.max(-20 * dt, Math.min(6 * dt, want - m.v));
        if (braking && m.v > 3) {
          for (const s of [-1, 1]) decal(m.x - dir * m.w * 0.3, this.z + s * m.d * 0.32, Math.PI / 2, 0.2, Math.max(0.3, m.v * dt * 1.2));
          if (near && Math.random() < dt * 14) dust(new THREE.Vector3(m.x - dir * m.w * 0.35, 0.15, this.z), 1, 0xb8b8b8, 0.6, 0.35);
          if (!m.braking && near) sfxAt({ x: m.x, z: this.z }).screech();
        }
        m.braking = braking;
        if (wreckAhead && gap < 0.1 && m.v > 4 && m.kind !== 'train') {
          // too late: rear-ends the wreck. Pileup!
          launch(m, this, { vel: new THREE.Vector3(dir * m.v * 0.7, 6 + m.v * 0.3, rand(-2, 2)), credit: false, depth: 3 });
          continue;
        }
        if (near && p && !p.dead && Math.abs(p.pos.z - this.z) < 1 && (p.pos.x - m.x) * dir > 0 && (p.pos.x - m.x) * dir < 7 && !m.soft && Math.random() < dt * 0.6) (sfx[m.horn] ?? (m.mass >= 3 ? sfx.bigHorn : sfx.honk))();
      } else m.v = Math.abs(this.speed);
      m.x += dir * m.v * dt * ws;
      if (m.x - cx > this.span) m.x -= 2 * this.span;
      if (m.x - cx < -this.span) m.x += 2 * this.span;
      m.mesh.position.x = m.x; m.tick?.(m, dt * ws, this, near);
      if (m.wheels) for (const w of m.wheels) w.rotation.z -= m.v * dt * ws * 2.5;
      if (m.siren) { const on = Math.sin(G.time * 18) > 0; m.siren[0].color.setHex(on ? 0xff2030 : 0x300008); m.siren[1].color.setHex(on ? 0x081030 : 0x2060ff); }
      if (FLOATS.has(m.kind)) m.mesh.position.y = Math.sin(G.time * 2 + m.x) * 0.05;
      if (m.legs) m.mesh.position.y = runLimbs(m.legs, m.beat += m.v * dt * ws * 2.1);
      if (m.kind === 'football' && m.mesh.spin) { m.mesh.spin.rotation.z -= dir * m.v * dt * ws / 0.36; m.mesh.position.y = Math.abs(Math.sin(G.time * 4 + m.x * 0.3)) * 0.3; }
      else if (m.mesh.spin) { if (m.kind === 'cutter') m.mesh.spin.rotation.z -= dir * m.v * dt * ws / 1.25; else m.mesh.spin.rotation.x += dt * ws * 1.5; }
      if (G.quake > 0) m.mesh.position.y = Math.abs(Math.sin(G.time * 12 + m.x)) * 0.8;
      else if (traffic) m.mesh.position.y = Math.abs(Math.sin(G.time * 9 + m.x)) * 0.05; // bouncy cheap suspension
      else if (hilly) m.mesh.position.y = 0;
      if (hilly) this.follow(m);
      m.anim?.(m, dt * ws, dir, this);
      if (m.brushes) for (const b of m.brushes) b.rotation.y += dt * ws * 9;
      if (G.disco > 0 && !FLOATS.has(m.kind)) m.mesh.rotation.y += dt * 4;
    }
    // replace launched traffic, entering from the far end
    if (this.target && this.movers.length < this.target) {
      this.spawnT -= dt;
      const entry = cx - dir * this.span;
      if (this.spawnT <= 0 && !this.movers.some(m => Math.abs(m.x - entry) < m.w / 2 + 6)) {
        const m = this.addMover(entry);
        if (m.type === 'icecream' && near) sfxAt({ x: m.x, z: this.z }).jingle();
        this.spawnT = rand(0.3, 1.4) * (1 - (this.d ?? 0) * 0.5);
      }
    }
    for (const c of this.coins) { c.rotation.y += dt * 3; c.position.y = (c.high ?? 0) + 0.75 + Math.sin(G.time * 3 + c.position.x) * 0.09; }
    if (this.light) {
      const t = this.movers[0];
      const coming = t && Math.sign(this.speed) * (cx - t.x) > 0 && Math.abs(t.x - cx) < Math.abs(this.speed) * 2.4 + t.w / 2; // over two seconds before the nose arrives
      this.light.position.x = cx - 6;
      this.lightPole.position.x = cx - 6;
      this.light.material.color.setHex(coming && Math.sin(G.time * 20) > 0 ? 0xff0000 : 0x440000);
      if (coming && near && !this.horned) { this.horned = true; sfx.trainHorn(); }
      if (!coming) this.horned = false;
      if (coming && near && Math.sin(G.time * 20) > 0.95) sfx.bell();
    }
  }

  dispose() { G.scene.remove(this.group); } // geometry is shared, so there's nothing to free
}

// ---------------- The world: segments of themes, lanes generated ahead ----------------
const themeOf = s => s.theme ?? THEMES[s.t], endOf = s => s.end ?? s.start + THEMES[s.t].len; // the quiet stretch (quiet.js) isn't in the list, so it is never drawn
let lastOpening = -1;
export class World {
  // Every run shuffles the worlds: no repeats until you've seen them all, and a gentle one to start on.
  draw(opening) {
    if (opening) {
      if (RUN.open !== null) return this.last = lastOpening = RUN.open;
      if (G.attract) return 0; // the title screen needs a road
      const easy = THEMES.map((_, t) => t).filter(t => THEMES[t].gentle && t !== lastOpening);
      return this.last = lastOpening = pick(easy);
    }
    if (!this.deck.length) this.deck = shuffle(THEMES.map((_, t) => t).filter(t => t !== this.last || this.segments.length > 1)).filter(t => !THEMES[t].rare || (!G.attract && !this.rare && Math.random() < 0.6));
    if (this.deck[0] === this.last) this.deck.push(this.deck.shift());
    this.rare ||= !!THEMES[this.deck[0]].rare; return this.last = this.deck.shift();
  }
  constructor() {
    this.lanes = new Map();
    this.deck = [];
    this.segments = [{ start: 0, t: seeded('open', () => this.draw(true)), n: 0 }];
    this.run = 0; // consecutive hazard lanes
  }
  seg(i) {
    while (true) {
      const last = this.segments[this.segments.length - 1];
      if (i < endOf(last)) break;
      this.segments.push(nextSegment(endOf(last), last.n + 1, () => seeded(`world ${last.n + 1}`, () => this.draw()), THEMES.findIndex(t => t.name === (THEMES[last.t].name === 'RIVER' ? 'ROADS' : 'RIVER'))));
    }
    for (let k = this.segments.length - 1; k >= 0; k--) if (this.segments[k].start <= i) return this.segments[k];
    return this.segments[0];
  }
  theme(i) { return themeOf(this.seg(i)); }
  makeLane(i) { return seeded(`lane ${i}`, () => this.build(i)); }
  build(i) {
    const s = this.seg(i), theme = themeOf(s), local = i - s.start;
    const plan = theme.park && local >= 0 ? (s.park ??= seeded(`plan ${s.start}`, () => parkLayout(theme.len)))[local] : theme.layout && local >= 0 ? (s.laid ??= seeded(`plan ${s.start}`, () => theme.layout(theme.len)))[local] : theme.kit?.plan && local >= 0 && i >= 4 ? (s.plan ??= seeded(`plan ${s.start}`, () => theme.kit.plan()))[local] : null;
    let type = plan?.type ?? 'ground';
    const place = theme.pitch ?? theme.altar ?? theme.play, spot = !!place && local === place;
    if (!plan && !spot && i >= 4 && local >= 2 && !(theme.tills && local === theme.len - 1)) {
      const hazardous = this.run < 4 && Math.random() > theme.groundRatio;
      if (hazardous) type = pick(Object.entries(theme.hazard).flatMap(([k, n]) => Array(n).fill(k)));
    }
    type = thinType(i, type);
    this.run = type === 'ground' ? 0 : this.run + 1;
    const lane = new Lane(i, type, theme, s.n, local === 0 && i > 0 && !theme.quiet, this.lanes.get(i - 1), plan, spot, local);
    thinLane(lane);
    this.lanes.set(i, lane);
    return lane;
  }
  ensure(from, to) {
    for (let i = Math.max(-9, from); i <= to; i++) if (!this.lanes.has(i)) this.makeLane(i);
    for (const [i, l] of this.lanes) if (i < from - 2) { l.dispose(); this.lanes.delete(i); }
  }
  lane(i) { return this.lanes.get(i); }
  // how high the ground is. Only the skate park has any hills.
  ground(x, z) { const l = this.lanes.get(laneOf(z)); return l?.plan?.s ? l.plan.y(x, l.z + 1 - z) : 0; }
  rail(x, z) { const l = this.lanes.get(laneOf(z)); return l?.plan?.rails ? railAt(l, x, z) : null; }
  update(dt) { for (const l of this.lanes.values()) if (!l.away) l.update(dt); }

  // how far through the current world you are, 0 to 1
  progress(i) { const g = this.seg(i); return Math.max(0, Math.min(1, (i - g.start) / (endOf(g) - g.start))); }

  allMovers() {
    const out = [];
    for (const l of this.lanes.values()) for (const m of l.movers) out.push({ m, l });
    return out;
  }
  // swap every car-like mover's mesh (Q: ducks, sneeze: bananas)
  reskin(factory, kinds = ['car', 'cyclist', 'asteroid']) {
    for (const { m, l } of this.allMovers()) {
      if (!kinds.includes(m.kind) && !INDOOR.has(l.kind)) continue;
      m.tick = null; // it has no chair to turn any more
      l.group.remove(m.mesh);
      m.mesh = standIn(factory, m.w); m.skin = factory === duck ? 'duck' : factory === cow ? 'cow' : 'banana car';
      m.wheels = null; m.siren = null;
      m.mesh.position.x = m.x;
      if (this.lanes.get(l.i).speed < 0) m.mesh.rotation.y = Math.PI;
      l.group.add(m.mesh);
    }
  }
  // put the real vehicles back (Q pressed a second time)
  restoreSkins() {
    for (const { m, l } of this.allMovers()) {
      if (m.kind !== 'car' && m.kind !== 'cyclist' && !INDOOR.has(l.kind)) continue;
      l.group.remove(m.mesh);
      const fresh = INDOOR.has(l.kind) ? makeMover(l.kind, l.dir) : m.kind === 'cyclist' ? makeMover('cyclist', l.dir) : makeVehicle(m.type in VEHICLES ? m.type : 'car', l.dir);
      Object.assign(m, INDOOR.has(l.kind) ? { skin: null, ...fresh, parts: null } : { skin: null, mesh: fresh.mesh, w: fresh.w, h: fresh.h, d: fresh.d }); m.wheels = fresh.wheels; m.siren = fresh.siren;
      m.mesh.position.x = m.x;
      l.group.add(m.mesh);
    }
  }
  dispose() { for (const l of this.lanes.values()) l.dispose(); this.lanes.clear(); }
}

// Build one of everything before play starts, so nothing hitches the first time it appears.
// breathe(percent): a chance to move the loading bar. early(object): start on its shaders while the rest is being built
export async function warmUp(breathe, early) {
  await breathe(41); stock(); await breathe(45); stockScenery(); await breathe(50);
  for (const kind of ['cyclist', 'footballer', 'log', 'rock', 'train', 'asteroid', 'pepperoni', 'cutter', 'skater', 'sweeper', 'chair', 'race', 'trolley', ...Object.keys(PARTY_MOVERS)]) for (let k = 0; k < (kind === 'skater' ? 40 : INDOOR.has(kind) ? 90 : 15); k++) for (const dir of [-1, 1]) makeMover(kind, dir), await breathe(56);
  const made = [];
  for (const [t, theme] of THEMES.entries()) {
    for (const type of ['ground', ...Object.keys(theme.hazard)]) for (let k = 0; k < 2; k++) made.push(new Lane(-200 - made.length, type, theme, t, k === 0 && type === 'ground', undefined));
    for (const l of made.slice(early.n)) early(l.group); early.n = made.length; await breathe(62 + t / THEMES.length * 14);
  }
  for (const type of Object.keys(VEHICLES)) { const v = makeVehicle(type, 1); made[0].group.add(v.mesh); }
  await breathe(77);
  for (const [key, make] of [['skin duck', duck], ['skin cow', cow], ['skin banana', bananaCar]]) made[0].group.add(cloneVariant(key, 1, make)); // for the duck event and the traffic swaps
  for (const [i, make] of [lightShaft, stockPark, stockWedding, stockPinball, stockBack, stockAirport, stockFlatpakk, stockWard, stockServices, stockPiano].entries()) { made[0].group.add(make()); await breathe(78 + i * 1.5); }
  early(made[0].group);
  return { tidy: () => made.forEach(l => l.dispose()), tall: made.flatMap(l => l.tall.map(t => t.obj)) };
}
