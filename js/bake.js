import { aside } from './seed.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pick } from './game.js';

// Collapse a model built from many little meshes into one mesh per material, so a street full of
// detailed cars and houses stays cheap to draw. Children marked userData.live keep moving on their own.
export function bake(root) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), byMat = new Map(), old = [];
  (function walk(o) {
    if (o !== root && o.userData.live) return;
    if (o.isMesh && !Array.isArray(o.material)) {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', ...(o.material.vertexColors ? ['color'] : [])].includes(name)) g.deleteAttribute(name);
      g.applyMatrix4(inv.clone().multiply(o.matrixWorld));
      if (!byMat.has(o.material)) byMat.set(o.material, []);
      byMat.get(o.material).push(g);
      old.push(o);
    }
    o.children.forEach(walk);
  })(root);
  for (const o of old) if (o !== root) o.parent?.remove(o);
  for (const [mat, geos] of byMat) {
    const m = new THREE.Mesh(mergeGeometries(geos), mat);
    m.castShadow = true;
    root.add(m);
  }
  return root;
}

// Build a handful of versions of a model once, then hand out clones that share their geometry.
const pools = new Map();
export function variant(key, n, make) {
  let list = pools.get(key);
  if (!list) pools.set(key, list = []);
  if (list.length < n) list.push(aside(make));
  return pick(list);
}
export const cloneVariant = (key, n, make) => variant(key, n, () => bake(make())).clone(true);

// Plain shapes, made once per size and shared. Never bend the one you get: it belongs to everybody.
const shapes = new Map();
export function shape(kind, ...size) {
  const key = kind + size; if (!shapes.has(key)) shapes.set(key, aside(() => new THREE[kind + 'Geometry'](...size))); return shapes.get(key);
}

// Give every vertex of a geometry one colour (for merged crowds, grass and flowers).
const _c = new THREE.Color();
export function tint(geo, color) {
  const n = geo.attributes.position.count, a = new Float32Array(n * 3);
  _c.set(color);
  for (let i = 0; i < n; i++) _c.toArray(a, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}

// Things standing between the camera and you turn see-through.
const faded = new Map();
export function setFaded(obj, on) {
  if (!!obj.userData.faded === on) return;
  obj.userData.faded = on;
  if (obj.userData.aside) { obj.visible = !on; return; } // hanging signs and lights: out of the way altogether
  obj.traverse(o => {
    if (!o.isMesh) return;
    if (Array.isArray(o.material) || Array.isArray(o.solidMat)) { o.visible = !on; o.solidMat = null; return; } // signs just step aside
    if (on) {
      const base = o.material;
      if (!faded.has(base)) { const f = base.clone(); f.transparent = true; f.opacity = 0.16; f.depthWrite = false; faded.set(base, f); }
      o.solidMat = base; o.material = faded.get(base);
    } else if (o.solidMat) { o.material = o.solidMat; o.solidMat = null; }
  });
}
