import * as THREE from 'three';
import { G } from './game.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// The one at the front of the cloud: a hooded figure, waist-deep in the mist, with a scythe.
const { sin, cos, PI, max, min, exp } = Math;
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
const mats = [];
const mat = o => { const m = new THREE.MeshPhysicalMaterial(o); mats.push(m); return m; };

export function makeReaper() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const cloth = mat({ color: 0x0b090f, roughness: 0.95, side: THREE.DoubleSide, sheen: 1, sheenColor: 0x7a4fb0, sheenRoughness: 0.35 });
  const bone = mat({ color: 0xcfc6ae, roughness: 0.7 }), wood = mat({ color: 0x2c1d14, roughness: 0.8 }), steel = mat({ color: 0xb9c0cc, metalness: 0.85, roughness: 0.25, emissive: 0x400808 });
  const add = (geo, m, x = 0, y = 0, z = 0, to = body) => { const o = at(new THREE.Mesh(geo, m), x, y, z); to.add(o); return o; };
  // cloth hangs in folds that deepen towards the hem, which is torn
  const drape = (pts, folds, deep, torn = 0) => {
    const g = new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(p => new THREE.Vector2(...p))).getPoints(26), 84), p = g.attributes.position, top = pts[pts.length - 1][1], low = pts[0][1];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), t = (top - y) / (top - low), f = 1 + deep * t * (sin(a * folds) * 0.6 + sin(a * (folds * 2 + 1) + 1.3) * 0.4);
      p.setXYZ(i, x * f, y - torn * t ** 6 * (0.5 + 0.5 * sin(a * folds * 1.5 + 0.7) * sin(a * 5)), z * f);
    }
    g.deleteAttribute('uv'); const w = mergeVertices(g, 1e-3); w.computeVertexNormals(); return w;
  };
  const robe = add(drape([[1.55, 0], [1.2, 1], [0.86, 2.1], [0.74, 2.9], [0.8, 3.35], [0.52, 3.72], [0.2, 3.86]], 9, 0.24, 0.8), cloth); robe.scale.z = 0.8;
  add(drape([[1.12, 0], [1.0, 0.35], [0.72, 0.72], [0.3, 0.95]], 7, 0.16, 0.35), cloth, 0, 2.98, 0).scale.z = 0.85;       // shoulder cape
  // hood: a pointed cowl, open at the front, with nothing inside but two eyes
  const head = new THREE.Group(); at(head, 0, 4.1, -0.12); body.add(head);
  const cowl = new THREE.SphereGeometry(0.62, 48, 32), p = cowl.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const face = max(0, -z / 0.62), open = max(0, 1 - Math.hypot(x / 0.4, (y + 0.03) / 0.5));
    if (z < 0) z += min(1, open * 3) * 0.95 * face;                                                // push the front in: the opening
    if (z < 0) z -= (1 - min(1, open * 3)) * face * 0.2;                                           // and its rim forward
    const peak = max(0, (y - 0.25) / 0.37); y += peak * peak * 0.3; z += peak * peak * 0.34;
    if (y < -0.3) { x *= 1.2; z *= 1.1; }
    p.setXYZ(i, x * 0.95, y * 1.12, z);
  }
  cowl.computeVertexNormals(); add(cowl, cloth, 0, 0, 0, head);
  add(new THREE.SphereGeometry(0.4, 24, 16), new THREE.MeshBasicMaterial({ color: 0x010101 }), 0, -0.02, -0.02, head).scale.set(0.98, 1.2, 1);
  const lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.09, 0.07), toneMapped: false }), eyes = [];
  for (const s of [-1, 1]) { // flat brow, round underneath, like the others in the cloud
    const sh = new THREE.Shape(); sh.moveTo(-0.13, 0); sh.lineTo(0.13, 0); sh.quadraticCurveTo(0.08, -0.105, -0.02, -0.095); sh.quadraticCurveTo(-0.1, -0.075, -0.13, 0);
    const e = add(new THREE.ShapeGeometry(sh, 16), lit, s * 0.17, 0.05, -0.45, head); e.rotation.set(0, PI, 0); e.scale.x = -s; e.rotation.z = -s * 0.36; e.material.side = THREE.DoubleSide; eyes.push(e);
  }
  // arms: wide sleeves, bony hands
  const arm = s => {
    const sh = at(new THREE.Group(), s * 0.68, 3.42, -0.05); body.add(sh);
    const sleeve = add(drape([[0.46, -1.35], [0.34, -0.9], [0.24, -0.4], [0.27, 0], [0.1, 0.16]], 6, 0.2, 0.3), cloth, 0, 0, 0, sh); sleeve.scale.z = 0.85;
    const hand = at(new THREE.Group(), 0, -1.32, 0); sh.add(hand);
    add(new THREE.CapsuleGeometry(0.05, 0.4, 4, 8), bone, 0, 0.1, 0, hand); add(new THREE.SphereGeometry(0.1, 12, 8), bone, 0, -0.16, 0, hand).scale.set(1, 1, 0.6);
    for (let f = 0; f < 4; f++) for (let k = 0; k < 3; k++) { const o = add(new THREE.CapsuleGeometry(0.022 - k * 0.003, 0.085, 3, 6), bone, (f - 1.5) * 0.055, -0.26 - k * 0.085 + (k === 2 ? 0.03 : 0), -0.02 - k * k * 0.045, hand); o.rotation.x = 0.25 + k * 0.6; }
    return { sh, hand };
  };
  const L = arm(-1), R = arm(1);
  R.sh.rotation.set(1.15, 0, 0.35); L.sh.rotation.set(0.75, 0, -0.32);
  // scythe, held across and up over the shoulder
  const scythe = at(new THREE.Group(), 0.98, 3.0, -1.18); body.add(scythe); scythe.rotation.set(-0.1, 0, -0.2);
  const pole = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.12, -2.6, 0], [0, -1, 0], [0.05, 0.6, 0], [-0.05, 2.35, 0]].map(v => new THREE.Vector3(...v))), 24, 0.055, 8); add(pole, wood, 0, 0, 0, scythe);
  const sh = new THREE.Shape(); sh.moveTo(0.12, 2.2); sh.quadraticCurveTo(-1.2, 2.95, -2.35, 1.5); sh.quadraticCurveTo(-1.25, 2.42, 0.05, 1.92); sh.closePath();
  add(new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelThickness: 0.03, bevelSize: 0.02, bevelSegments: 2, curveSegments: 24 }), steel, 0, 0.12, -0.015, scythe);
  add(new THREE.CylinderGeometry(0.085, 0.085, 0.3, 10), steel, -0.03, 2.2, 0, scythe);
  root.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return Object.assign(root, { rig: { body, head, eyes, L, R, scythe, robe, t: 0, swing: 0, near: 0 } });
}

// near: 0 far behind you, 1 on top of you. strike: it's got you.
export function moveReaper(root, dt, { x, z, near, strike }) {
  const r = root.rig, t = r.t += dt;
  r.near += (near - r.near) * (1 - exp(-3 * dt)); r.swing += ((strike ? 1 : 0) - r.swing) * (1 - exp(-(strike ? 9 : 3) * dt));
  // it stands back far enough not to come between the camera and you
  root.position.set(x + sin(t * 0.5) * 0.7, -0.15 + sin(t * 1.3) * 0.16, z + 4.3 - r.swing * 1.6);
  r.body.rotation.set(-0.12 - r.near * 0.16 - r.swing * 0.3, 0, sin(t * 0.7) * 0.05);
  r.robe.rotation.y = sin(t * 0.6) * 0.12;
  r.head.rotation.set(-0.08 - r.near * 0.12, sin(t * 0.9) * 0.16 * (1 - r.near), sin(t * 0.6) * 0.1);
  const lift = r.near * 0.5;
  r.scythe.rotation.set(-0.1 - r.swing * 1.5, 0, -0.2 + sin(t * 0.8) * 0.05 + lift * 0.3 + r.swing * 0.5);
  r.scythe.position.y = 3.0 + lift * 0.5; r.R.sh.rotation.x = 1.15 + lift * 0.45;
  r.L.sh.rotation.set(0.75 + r.near * 0.75 + r.swing * 0.3 + sin(t * 1.1) * 0.06, 0, -0.32 + r.near * 0.2); // reaching out as it closes in
  const c = t % 4.1, lid = min(1, Math.abs(c - 0.12) / 0.09); for (const e of r.eyes) e.scale.y = max(0.04, lid);
  // thins out if the camera gets close
  const near2cam = G.camera ? G.camera.position.distanceTo(root.position.clone().setY(2.6)) : 99, op = min(1, max(0, (near2cam - 3.5) / 5));
  root.visible = op > 0.02;
  for (const m of mats) { const tr = op < 0.99; if (m.transparent !== tr) { m.transparent = tr; m.depthWrite = !tr; m.needsUpdate = true; } m.opacity = op; }
}
