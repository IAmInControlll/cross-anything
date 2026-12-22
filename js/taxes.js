import * as THREE from 'three';
import { G, rand } from './game.js';

// Taxes: an avalanche of paperwork, with the taxman surfing it on his desk. The other thing that can chase you.
const { sin, cos, PI, max, min, exp, abs } = Math;
const WIDE = 100, DEEP = 18, SHEETS = 1100, REACH = 5.5, CW = 256, CH = 320;
const RED = '#c8201c', INK = '#2b2f3a';

// ---------- the paperwork ----------
function atlas() {
  const cv = document.createElement('canvas'); cv.width = CW * 4; cv.height = CH * 2; const x = cv.getContext('2d');
  const text = (s, px, py, size, color = INK, align = 'left') => { x.fillStyle = color; x.font = `800 ${size}px system-ui, sans-serif`; x.textAlign = align; x.fillText(s, px, py, CW - 30); };
  const lines = (y0, y1, step = 15) => { x.fillStyle = '#8b90a0'; for (let y = y0; y < y1; y += step) x.fillRect(22, y, 100 + Math.random() * 112, 4); };
  const boxes = (y, n) => { x.strokeStyle = INK; x.lineWidth = 2.5; for (let k = 0; k < n; k++) x.strokeRect(22 + k * 21, y, 21, 24); };
  const stamp = (s, a, py) => { x.save(); x.translate(CW / 2, py); x.rotate(a); x.strokeStyle = x.fillStyle = RED; x.lineWidth = 8; x.strokeRect(-108, -34, 216, 68); x.font = '900 44px system-ui, sans-serif'; x.textAlign = 'center'; x.fillText(s, 0, 16, 200); x.restore(); };
  const cells = [
    () => { text('FORM 27B', 22, 50, 38); lines(68, 120); boxes(134, 10); lines(176, 220); boxes(232, 10); lines(270, 300); },
    () => { x.fillStyle = RED; x.fillRect(0, 0, CW, 74); text('FINAL DEMAND', 128, 50, 33, '#fff', 'center'); lines(98, 200); text('PAY NOW', 128, 256, 48, RED, 'center'); lines(280, 304); },
    () => { text('TAX RETURN', 22, 46, 32); lines(64, 300); stamp('OVERDUE', -0.35, 180); },
    () => { x.fillStyle = '#f3e08a'; x.fillRect(0, 0, CW, CH); text('RECEIPT', 128, 48, 36, INK, 'center'); lines(70, 230, 18); text('1 frog', 22, 270, 26); text('%%%', 232, 270, 26, INK, 'right'); },
    () => { x.fillStyle = '#d5ab6c'; x.fillRect(0, 0, CW, CH); x.strokeStyle = '#a77f45'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, 0); x.lineTo(128, 130); x.lineTo(CW, 0); x.stroke(); x.fillStyle = '#fff'; x.fillRect(48, 176, 160, 78); text('YOU', 128, 230, 42, INK, 'center'); },
    () => { x.strokeStyle = '#7f9a86'; x.lineWidth = 2; for (let k = 0; k < 14; k++) { x.strokeRect(16, 40 + k * 18, 224, 18); } for (const c of [80, 134, 188]) { x.beginPath(); x.moveTo(c, 40); x.lineTo(c, 292); x.stroke(); } x.fillStyle = '#9fd3a8'; x.fillRect(16, 40, 224, 18); x.fillStyle = '#f0a8a0'; x.fillRect(134, 148, 54, 36); },
    () => { text('YOU OWE', 128, 56, 40, INK, 'center'); x.fillStyle = RED; x.beginPath(); x.moveTo(128, 180); x.arc(128, 180, 84, -1.2, 4.4); x.fill(); x.fillStyle = '#7fb06a'; x.beginPath(); x.moveTo(134, 172); x.arc(134, 172, 84, 4.4, 5.08); x.fill(); lines(284, 304); },
    () => { text('FORM 27C', 22, 48, 34); text('(see form 27B)', 22, 76, 22); lines(92, 150); boxes(164, 10); boxes(196, 10); lines(240, 300); stamp('LATE', 0.25, 232); },
  ];
  cells.forEach((draw, i) => {
    x.save(); x.translate(i % 4 * CW, (i >> 2) * CH); x.beginPath(); x.rect(0, 0, CW, CH); x.clip(); x.fillStyle = '#f5f1e4'; x.fillRect(0, 0, CW, CH); draw(); x.strokeStyle = '#0003'; x.lineWidth = 5; x.strokeRect(0, 0, CW, CH); x.restore();
  });
  // the same sheets heaped up, for the slope underneath
  const heap = document.createElement('canvas'); heap.width = heap.height = 1024; const h = heap.getContext('2d'); h.fillStyle = '#b9b4a4'; h.fillRect(0, 0, 1024, 1024);
  for (let n = 0; n < 300; n++) {
    const i = Math.floor(Math.random() * 8), px = Math.random() * 1024, py = Math.random() * 1024, a = Math.random() * 6.28, s = 0.42 + Math.random() * 0.2;
    for (const ox of [-1024, 0, 1024]) for (const oy of [-1024, 0, 1024]) { // wrapped, so it tiles
      if (px + ox < -200 || px + ox > 1224 || py + oy < -200 || py + oy > 1224) continue;
      h.save(); h.translate(px + ox, py + oy); h.rotate(a); h.scale(s, s); h.fillStyle = '#0000003a'; h.fillRect(-CW / 2 + 12, -CH / 2 + 14, CW, CH); h.drawImage(cv, i % 4 * CW, (i >> 2) * CH, CW, CH, -CW / 2, -CH / 2, CW, CH); h.restore();
    }
  }
  const tex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const pile = tex(heap); pile.wrapS = pile.wrapT = THREE.RepeatWrapping;
  return { sheets: tex(cv), pile };
}

const DITHER = 'float dith(){ return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }';
const slope = dz => 0.35 + dz * 0.56; // how high the heap is, this far back from its front

function wave(U) {
  const { sheets, pile } = atlas(), g = new THREE.Group();
  const uniforms = { ...U, map: { value: sheets }, heap: { value: pile } };
  const slab = new THREE.PlaneGeometry(WIDE, 1, 110, 26);
  const bank = new THREE.Mesh(slab, new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide,
    vertexShader: `uniform float t; uniform vec3 c; varying vec3 w; varying vec2 st; varying float back;
      float bump(vec2 p){ return sin(p.x * 0.9 + t * 1.1) * sin(p.y * 1.3 + t * 2.6) + 0.5 * sin(p.x * 2.3 - t * 1.7 + p.y); }
      void main(){
        float dz = (0.5 - position.y) * ${DEEP}.; back = dz; float x = position.x + c.x;
        float lip = smoothstep(0., 1.6, dz), z = c.z + dz + (sin(x * 0.55 + t * 1.3) * 0.5 + sin(x * 1.37 - t) * 0.25);
        float y = -0.12 + lip * (0.35 + dz * 0.56) + lip * bump(vec2(x, dz)) * 0.22;
        w = vec3(x, y + c.y, z); st = vec2(x, dz + t * 2.6) * 0.17; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
      }`,
    fragmentShader: `uniform sampler2D heap; varying vec3 w; varying vec2 st; varying float back; ${DITHER}
      void main(){
        if (dith() > smoothstep(2.5, 6., distance(w, cameraPosition))) discard;
        vec3 n = normalize(cross(dFdx(w), dFdy(w))); if (n.y < 0.) n = -n;
        float l = 0.5 + 0.62 * max(0., dot(n, normalize(vec3(-0.45, 0.8, 0.35))));
        gl_FragColor = vec4(texture2D(heap, st).rgb * l * mix(0.72, 1., smoothstep(0., 2.5, back)), 1.);
      }`,
  }));
  bank.frustumCulled = false; g.add(bank);
  // loose sheets tumbling over the top and skidding along in front
  const quad = new THREE.PlaneGeometry(0.8, 1, 1, 3), geo = new THREE.InstancedBufferGeometry(); geo.index = quad.index; geo.setAttribute('position', quad.attributes.position); geo.setAttribute('uv', quad.attributes.uv);
  const off = new Float32Array(SHEETS * 3), dat = new Float32Array(SHEETS * 3);
  for (let i = 0; i < SHEETS; i++) {
    const ahead = Math.random() < 0.16, dz = ahead ? -(Math.random() ** 1.5) * REACH : Math.random() ** 1.2 * DEEP;
    off.set([rand(-WIDE / 2, WIDE / 2), ahead ? rand(0.08, 0.7) : slope(dz) + Math.random() ** 2 * 1.5, dz], i * 3);
    dat.set([ahead ? rand(0.4, 0.62) : rand(0.6, 1.1), Math.random(), i % 8], i * 3);
  }
  geo.setAttribute('off', new THREE.InstancedBufferAttribute(off, 3)); geo.setAttribute('dat', new THREE.InstancedBufferAttribute(dat, 3)); geo.instanceCount = SHEETS;
  const loose = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 off; attribute vec3 dat; uniform float t; uniform vec3 c; varying vec2 st; varying float lit; varying float a; varying float far;
      mat3 turn(vec3 r){ vec3 s = sin(r), k = cos(r); return mat3(k.y, 0., -s.y, 0., 1., 0., s.y, 0., k.y) * mat3(1., 0., 0., 0., k.x, s.x, 0., -s.x, k.x) * mat3(k.z, s.z, 0., -s.z, k.z, 0., 0., 0., 1.); }
      void main(){
        float s = dat.y; vec3 o = off;
        o.x = mod(o.x - c.x + ${WIDE / 2}., ${WIDE}.) - ${WIDE / 2}.; a = smoothstep(${WIDE / 2}., ${WIDE / 2 - 6}., abs(o.x)); o.x += c.x + sin(t * 1.3 + s * 40.) * 0.5;
        o.z += c.z + sin(t * 1.7 + s * 60.) * 0.6; o.y += abs(sin(t * (1.2 + s) + s * 90.)) * 0.55;
        vec3 q = position * dat.x; q.z += sin(uv.y * 4. + t * 6. + s * 20.) * 0.09 * dat.x;
        mat3 m = turn(vec3(s * 6. + t * (0.8 + s * 2.), s * 40. + t * 0.7, s * 90. + t * (s - 0.5) * 2.));
        vec3 n = m * vec3(0., 0., 1.); lit = 0.66 + 0.42 * abs(dot(n, normalize(vec3(-0.45, 0.8, 0.35))));
        st = (vec2(mod(dat.z, 4.), 1. - floor(dat.z / 4.)) + uv) / vec2(4., 2.);
        vec3 w = o + m * q; w.y = max(w.y, 0.05) + c.y; far = distance(w, cameraPosition); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
      }`,
    fragmentShader: `uniform sampler2D map; varying vec2 st; varying float lit; varying float a; varying float far; ${DITHER}
      void main(){ if (dith() > a * smoothstep(3., 7., far)) discard; vec3 k = texture2D(map, st).rgb; gl_FragColor = vec4((gl_FrontFacing ? k : mix(k, vec3(0.86, 0.84, 0.77), 0.8)) * lit, 1.); }`,
  }));
  loose.frustumCulled = false; g.add(loose);
  return g;
}

// ---------- the taxman ----------
const mats = [];
const mat = o => { const m = new THREE.MeshPhysicalMaterial({ roughness: 0.8, ...o }); mats.push(m); return m; };
const at = (o, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); return o; };
function pinstripe() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#4b505c'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#7d8492'; x.fillRect(14, 0, 3, 64); x.fillRect(46, 0, 3, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(9, 1); return t;
}
// a capsule hanging down from the joint, thinner at the far end
function limb(r0, r1, len) {
  const g = new THREE.CapsuleGeometry(1, 1, 8, 18).scale(1, len / 3, 1).translate(0, -len / 2, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const r = r0 + (r1 - r0) * min(1, max(0, -p.getY(i) / len)); p.setXYZ(i, p.getX(i) * r, p.getY(i), p.getZ(i) * r); }
  g.computeVertexNormals(); return g;
}
export function makeTaxman() {
  const root = new THREE.Group(), ride = new THREE.Group(), body = new THREE.Group(); root.add(ride); ride.add(at(body, 0, 1.12, 0.1));
  const suit = mat({ map: pinstripe() }), skin = mat({ color: 0xe2b596, roughness: 0.65 }), white = mat({ color: 0xf4efe2 }), black = mat({ color: 0x1c1d22, roughness: 0.5 }), wood = mat({ color: 0x8a5a33, roughness: 0.55 }), dark = mat({ color: 0x5d3a20 }), brass = mat({ color: 0xe0b04a, metalness: 0.7, roughness: 0.3 }), red = mat({ color: 0xc8201c, roughness: 0.5 }), hair = mat({ color: 0x5a5148 });
  const add = (geo, m, x = 0, y = 0, z = 0, to = body) => { const o = at(new THREE.Mesh(geo, m), x, y, z); to.add(o); return o; };
  const lathe = (pts, n = 32) => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(p => new THREE.Vector2(...p))).getPoints(24), n);
  // his desk, which he rides like a surfboard
  add(new THREE.BoxGeometry(2.9, 0.14, 1.5), wood, 0, 1.0, 0, ride);
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(0.78, 0.95, 1.3), dark, s * 0.98, 0.46, 0, ride);
    for (let k = 0; k < 3; k++) { add(new THREE.BoxGeometry(0.66, 0.25, 0.05), wood, s * 0.98, 0.16 + k * 0.3, -0.67, ride); add(new THREE.SphereGeometry(0.045, 12, 8), brass, s * 0.98, 0.16 + k * 0.3, -0.72, ride); }
  }
  // in-tray, lamp and nameplate still on it
  add(new THREE.BoxGeometry(0.6, 0.3, 0.75), white, 1.05, 1.22, 0.1, ride).rotation.y = 0.12;
  add(new THREE.CylinderGeometry(0.14, 0.17, 0.06, 20), brass, -1.1, 1.1, -0.2, ride); add(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 8), brass, -1.1, 1.35, -0.2, ride); const shade = add(new THREE.CapsuleGeometry(0.12, 0.34, 6, 16), mat({ color: 0x2f6b4a, roughness: 0.35 }), -1.1, 1.63, -0.24, ride); shade.rotation.z = PI / 2;
  // legs braced apart, tailcoat, tie
  for (const s of [-1, 1]) { const leg = add(limb(0.19, 0.12, 1.15), suit, s * 0.2, 1.12, 0.02); leg.rotation.z = s * 0.2; const shoe = add(new THREE.SphereGeometry(0.17, 20, 14), black, s * 0.43, 0.02, -0.1); shoe.scale.set(0.85, 0.6, 1.6); }
  const coat = add(lathe([[0.36, 0.72], [0.35, 1.0], [0.29, 1.3], [0.36, 1.75], [0.37, 2.02], [0.24, 2.2], [0.1, 2.26]]), suit); coat.scale.z = 0.72;
  const shirt = add(new THREE.SphereGeometry(0.2, 20, 16), white, 0, 1.92, -0.13); shirt.scale.set(0.75, 1.55, 0.75);
  const tie = add(new THREE.ConeGeometry(0.085, 0.58, 4), red, 0, 1.86, -0.285); tie.rotation.x = PI; tie.rotation.y = PI / 4; tie.scale.z = 0.4; add(new THREE.SphereGeometry(0.055, 12, 10), red, 0, 2.15, -0.25);
  for (const s of [-1, 1]) { const lapel = add(new THREE.BoxGeometry(0.13, 0.52, 0.03), suit, s * 0.135, 1.92, -0.262); lapel.rotation.set(0.05, s * -0.35, s * -0.2); }
  // long thin face, all nose and disapproval, under a bowler
  const head = at(new THREE.Group(), 0, 2.5, -0.03); body.add(head);
  add(new THREE.CapsuleGeometry(0.09, 0.2, 6, 16), skin, 0, -0.26, 0.02, head);
  const skull = add(new THREE.SphereGeometry(0.25, 32, 24), skin, 0, 0, 0, head); skull.scale.set(0.84, 1.28, 0.92);
  const jaw = add(new THREE.SphereGeometry(0.15, 24, 16), skin, 0, -0.2, -0.07, head); jaw.scale.set(1.05, 0.8, 1);
  const nose = add(new THREE.ConeGeometry(0.062, 0.3, 16), skin, 0, -0.03, -0.27, head); nose.rotation.x = -1.95; add(new THREE.SphereGeometry(0.05, 14, 10), skin, 0, -0.085, -0.38, head);
  for (const s of [-1, 1]) {
    add(new THREE.SphereGeometry(0.06, 14, 10), skin, s * 0.215, -0.02, 0.02, head).scale.set(0.5, 1.2, 0.9);
    add(new THREE.TorusGeometry(0.077, 0.013, 8, 24), brass, s * 0.093, 0.04, -0.235, head);
    add(new THREE.CircleGeometry(0.073, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.45, 1.2), side: THREE.DoubleSide }), s * 0.093, 0.04, -0.232, head); // glinting: you never see his eyes
    const brow = add(new THREE.CapsuleGeometry(0.021, 0.11, 4, 8), hair, s * 0.1, 0.15, -0.235, head); brow.rotation.z = PI / 2 + s * 0.38;
    const tash = add(new THREE.CapsuleGeometry(0.02, 0.1, 4, 8), hair, s * 0.06, -0.15, -0.25, head); tash.rotation.z = PI / 2 - s * 0.28;
    const side = add(new THREE.SphereGeometry(0.09, 12, 10), hair, s * 0.17, 0.04, 0.09, head); side.scale.set(0.6, 1.4, 1);
  }
  const frown = add(new THREE.TorusGeometry(0.055, 0.011, 6, 14, PI), mat({ color: 0x8a4a3c }), 0, -0.255, -0.205, head); frown.rotation.x = 0.2;
  const hat = at(new THREE.Group(), 0, 0.2, 0.01); hat.rotation.x = 0.08; head.add(hat);
  add(lathe([[0.4, 0.05], [0.41, 0.02], [0.3, -0.01], [0.255, 0.02], [0.262, 0.16], [0.21, 0.3], [0.1, 0.355], [0.001, 0.365]]), black, 0, 0, 0, hat); add(new THREE.CylinderGeometry(0.267, 0.263, 0.07, 32, 1, true), red, 0, 0.065, 0, hat);
  // arms: briefcase in one hand, an enormous rubber stamp in the other
  const arm = s => {
    const sh = at(new THREE.Group(), s * 0.36, 2.04, 0); body.add(sh); add(limb(0.13, 0.1, 0.52), suit, 0, 0.05, 0, sh);
    const el = at(new THREE.Group(), 0, -0.45, 0); sh.add(el); add(limb(0.105, 0.085, 0.48), suit, 0, 0.05, 0, el); add(new THREE.CylinderGeometry(0.08, 0.08, 0.07, 18), white, 0, -0.44, 0, el);
    const hand = at(new THREE.Group(), 0, -0.55, 0); el.add(hand); add(new THREE.SphereGeometry(0.09, 16, 12), skin, 0, 0, 0, hand).scale.set(0.9, 1.1, 0.8); return { sh, el, hand };
  };
  const L = arm(-1), R = arm(1);
  add(new THREE.BoxGeometry(0.2, 0.52, 0.78), dark, 0, -0.42, 0, L.hand); add(new THREE.BoxGeometry(0.215, 0.05, 0.8), brass, 0, -0.28, 0, L.hand); const grip = add(new THREE.TorusGeometry(0.1, 0.025, 8, 16, PI), dark, 0, -0.16, 0, L.hand); grip.rotation.y = PI / 2;
  const stamp = new THREE.Group(); R.hand.add(stamp);
  add(lathe([[0.001, 0.36], [0.13, 0.32], [0.15, 0.2], [0.06, 0.08], [0.06, -0.24], [0.2, -0.34]], 24), wood, 0, 0, 0, stamp); add(new THREE.BoxGeometry(1.05, 0.2, 0.62), dark, 0, -0.44, 0, stamp); add(new THREE.BoxGeometry(1.0, 0.09, 0.57), red, 0, -0.58, 0, stamp);
  root.traverse(o => { if (o.isMesh) o.castShadow = true; }); root.scale.setScalar(1.18);
  return Object.assign(root, { rig: { ride, body, head, L, R, stamp, t: 0, near: 0, hit: 0 } });
}

// ---------- filing cabinets and calculators rolling in the front of it ----------
function junk() {
  const g = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: 0x6f8578, roughness: 0.5, metalness: 0.3 }), face = new THREE.MeshStandardMaterial({ color: 0x86a091, roughness: 0.5 }), bar = new THREE.MeshStandardMaterial({ color: 0xd8dbd4, roughness: 0.3, metalness: 0.6 }), shell = new THREE.MeshStandardMaterial({ color: 0x2f333c, roughness: 0.6 }), lcd = new THREE.MeshStandardMaterial({ color: 0xa9c08a, emissive: 0x3a4a22 }), key = new THREE.MeshStandardMaterial({ color: 0xe8e2d0 }), hot = new THREE.MeshStandardMaterial({ color: 0xd2502a });
  const box = (o, m, w, h, d, x, y, z) => o.add(at(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m), x, y, z));
  const cabinet = () => { const o = new THREE.Group(); box(o, steel, 0.8, 1.7, 0.8, 0, 0, 0); for (let k = 0; k < 3; k++) { box(o, face, 0.7, 0.48, 0.05, 0, -0.55 + k * 0.55, -0.41); box(o, bar, 0.24, 0.05, 0.06, 0, -0.45 + k * 0.55, -0.46); box(o, face, 0.7, 0.48, 0.05, 0, -0.55 + k * 0.55, 0.41); box(o, bar, 0.24, 0.05, 0.06, 0, -0.45 + k * 0.55, 0.46); } return o; };
  const calc = () => { const o = new THREE.Group(); box(o, shell, 0.75, 1.1, 0.16, 0, 0, 0); box(o, lcd, 0.6, 0.22, 0.03, 0, 0.36, -0.08); for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) box(o, a === 3 ? hot : key, 0.11, 0.11, 0.05, 0.24 - a * 0.16, 0.12 - b * 0.16, -0.09); return o; };
  return Array.from({ length: 9 }, (_, i) => { const o = i % 3 === 1 ? cabinet() : calc(); o.traverse(m => { m.castShadow = true; }); g.add(o); return { o, x: (i - 4.5) * 5.2 + rand(-1.5, 1.5), dz: rand(0.6, 3), spin: rand(1.6, 3.2), s: Math.random() * 6 }; }).reduce((acc, j) => (acc.list.push(j), acc), { g, list: [] });
}

export function buildTaxes(U) {
  const g = new THREE.Group(), man = makeTaxman(), bits = junk(); g.add(wave(U), man, bits.g);
  // near: 0 far behind you, 1 on top of you. strike: it's got you.
  g.move = (dt, { x, z, near, strike }) => {
    const r = man.rig, t = r.t += dt;
    r.near += (near - r.near) * (1 - exp(-3 * dt)); r.hit += ((strike ? 1 : 0) - r.hit) * (1 - exp(-(strike ? 9 : 3) * dt));
    man.position.set(x + sin(t * 0.5) * 0.9, 1.25 + sin(t * 1.9) * 0.22, z + 4.4 - r.hit * 1.4);
    r.ride.rotation.set(-0.1 + sin(t * 1.9 + 1) * 0.07, sin(t * 0.6) * 0.16, sin(t * 1.25) * 0.1);
    r.body.rotation.set(-0.1 - r.near * 0.14 - r.hit * 0.3, 0, -sin(t * 1.25) * 0.14); r.head.rotation.set(-0.12 - r.near * 0.1, sin(t * 0.9) * 0.14 * (1 - r.near), sin(t * 0.7) * 0.07);
    r.L.sh.rotation.set(0.15 + sin(t * 1.25) * 0.15, 0, -0.6 - sin(t * 1.25) * 0.2); r.L.el.rotation.x = 0.35;
    // stamping the air, faster and higher as he gets closer
    const beat = sin(t * (3 + r.near * 5)), up = 2.35 + beat * 0.25 * (0.4 + r.near); r.R.sh.rotation.set(up - r.hit * 1.5, 0, 0.35); r.R.el.rotation.x = 0.35 + beat * 0.2 - r.hit * 0.2; r.stamp.rotation.x = -r.R.sh.rotation.x - r.R.el.rotation.x + 0.35;
    for (const j of bits.list) { // they stay near you as you run along
      const wide = 47, jx = ((j.x - x + wide / 2) % wide + wide) % wide - wide / 2 + x; j.o.position.set(jx, 0.55 + slope(j.dz) * 0.5 + abs(sin(t * 2.2 + j.s)) * 0.7, z + j.dz); j.o.rotation.set(-t * j.spin, j.s, sin(t + j.s) * 0.5);
    }
    const d = G.camera ? G.camera.position.distanceTo(man.position.clone().setY(3)) : 99, op = min(1, max(0, (d - 3.5) / 5)); man.visible = op > 0.02;
    bits.g.visible = d > 5;
    for (const m of mats) { const tr = op < 0.99; if (m.transparent !== tr) { m.transparent = tr; m.depthWrite = !tr; m.needsUpdate = true; } m.opacity = op; }
  };
  return g;
}
