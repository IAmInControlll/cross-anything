import * as THREE from 'three';

// A sheet of painted cells (signs, screens, packets) that many little planes share, so they all bake into one mesh.
// draw(k, item, w, h) paints one cell with its corner at 0, 0. Nothing is painted until the first plane is asked for,
// because the lettering has to have loaded by then.
export function labelSheet(items, cols, cw, ch, draw) {
  let mat = null; const W = cols * cw, H = Math.ceil(items.length / cols) * ch;
  const paint = () => {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const k = c.getContext('2d');
    items.forEach((it, i) => { k.save(); k.translate(i % cols * cw, Math.floor(i / cols) * ch); k.beginPath(); k.rect(0, 0, cw, ch); k.clip(); k.textAlign = 'center'; k.textBaseline = 'middle'; draw(k, it, cw, ch); k.restore(); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 });
  };
  // r: wrap it round a tin this big
  return (i, w, h, r = 0) => {
    mat ??= paint(); i %= items.length;
    const g = new THREE.PlaneGeometry(w, h, r ? 10 : 1, 1), p = g.attributes.position, uv = g.attributes.uv, x = i % cols * cw, y = Math.floor(i / cols) * ch;
    for (let n = 0; n < p.count; n++) uv.setXY(n, (x + 2 + uv.getX(n) * (cw - 4)) / W, 1 - (y + 2 + (1 - uv.getY(n)) * (ch - 4)) / H);
    if (r) { for (let n = 0; n < p.count; n++) { const a = p.getX(n) / r; p.setXYZ(n, Math.sin(a) * r, p.getY(n), Math.cos(a) * r - r); } g.computeVertexNormals(); }
    return new THREE.Mesh(g, mat);
  };
}
// the biggest lettering that fits, on one line or several
export function fit(k, text, x, y, w, big) {
  const lines = text.split('\n'); let s = big + 2;
  do k.font = `${s -= 2}px "Lilita One", sans-serif`; while (s > 10 && Math.max(...lines.map(l => k.measureText(l).width)) > w);
  lines.forEach((l, n) => k.fillText(l, x, y + (n - (lines.length - 1) / 2) * s));
}
