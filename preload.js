// Lists every script the game uses in index.html, so the browser fetches them all at once instead of finding them one by one.
// Run `node preload.js` after adding, removing or importing a file. A missing one still loads, just later.
const fs = require('fs'), path = require('path');
const CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/', page = path.join(__dirname, 'index.html');

(async () => {
  const seen = new Map();
  const visit = async url => {
    if (seen.has(url)) return; seen.set(url, null);
    const code = url.startsWith('http') ? await (await fetch(url)).text() : fs.readFileSync(path.join(__dirname, url), 'utf8');
    const next = [...code.matchAll(/^(?:import|export)\b[^'"]*?from\s*['"]([^'"]+)['"]|^import\s*['"]([^'"]+)['"]/gm)].map(m => m[1] ?? m[2]);
    await Promise.all(next.map(n => visit(n === 'three' ? CDN + 'build/three.module.min.js' : n.startsWith('three/addons/') ? CDN + 'examples/jsm/' + n.slice(13)
      : url.startsWith('http') ? new URL(n, url).href : path.posix.join(path.posix.dirname(url), n))));
  };
  await visit('js/main.js');
  const html = fs.readFileSync(page, 'utf8'), nl = html.includes('\r\n') ? '\r\n' : '\n';
  const list = [...seen.keys()].sort((a, b) => b.startsWith('http') - a.startsWith('http') || a.localeCompare(b)).map(u => `<link rel="modulepreload" href="${u}">`);
  const out = html.replace(/<!-- preload -->[^]*<!-- \/preload -->/, ['<!-- preload -->', ...list, '<!-- /preload -->'].join(nl));
  if (out !== html) fs.writeFileSync(page, out);
  console.log(`${list.length} files listed in index.html`);
})();
