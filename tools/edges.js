// Can you get boxed in between the edge of the map and something solid? For every safe lane, measures how far you must walk in from the
// edge to get past what is in the way. AIRPORT and FLATPÅKK are allowed a few (their walls are the maze). node tools/edges.js [NAME ...]
const T = require('./lib.js');
T.run(async () => {
  const { browser, page } = await T.open(); let out;
  try {
    out = await page.evaluate(async names => {
      const { World, THEMES } = await import('/js/world.js'), { HALF_W } = await import('/js/game.js'), old = G.world, draw = World.prototype.draw, res = {};
      for (const name of names.length ? names : THEMES.map(t => t.name)) {
        const t = THEMES.findIndex(x => x.name === name), r = res[name] = { lanes: 0, boxedIn: 0, worst: 0 }; if (t < 0) throw Error(`there is no world called ${name}`);
        World.prototype.draw = function () { return this.last = t; }; const w = G.world = new World();
        try { w.ensure(0, 70); for (let i = 4; i < 66; i++) { const l = w.lane(i); if (l.look || l.water || l.lethal) continue; r.lanes++;
          for (const s of [-1, 1]) { let x = HALF_W; while (x > 0 && l.obstacles.some(o => Math.abs(o.x - x * s) < o.r + 0.3)) x -= 0.2; const far = HALF_W - x; if (far > 2.4) { r.boxedIn++; r.worst = Math.max(r.worst, +far.toFixed(1)); } } } }
        finally { World.prototype.draw = draw; w.dispose(); G.world = old; }
      }
      return res;
    }, process.argv.slice(2));
  } finally { await browser.close(); }
  for (const k in out) console.log(k.padEnd(28), JSON.stringify(out[k]));
  T.finish([...page.errors, ...Object.keys(out).filter(k => out[k].boxedIn && !['AIRPORT', 'FLATPÅKK'].includes(k)).map(k => `${k} can box you in`)]);
});
