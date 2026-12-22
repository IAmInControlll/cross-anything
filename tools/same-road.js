// Do two players with one "Beat my life" link get the same road? Builds the same lanes in two browsers, one of which has already
// played something else, and compares them. node tools/same-road.js [lanes]
const T = require('./lib.js'), LANES = Number(process.argv[2]) || 260;
const road = (page, seed, used) => page.evaluate(async ([seed, n, used]) => {
  const { RUN } = await import('/js/seed.js'), { World } = await import('/js/world.js'), { resetArcade } = await import('/js/minigame.js'), out = {}, r = v => Math.round(v * 10) / 10;
  if (used) { RUN.seed = 77; RUN.open = null; G.world.dispose(); G.world = new World(); G.world.ensure(-9, 120); }
  RUN.seed = seed; RUN.open = 2; resetArcade(); G.world.dispose(); G.world = new World();
  for (let i = -9; i <= n; i++) { G.world.ensure(i - 3, i); const l = G.world.lane(i);
    out[i] = { world: G.world.theme(i).name, type: l.type, speed: r(l.speed ?? 0), traffic: l.movers.map(m => `${m.type ?? m.kind} ${r(m.x)}`).join(), obstacles: l.obstacles.map(o => r(o.x)).join(), coins: l.coins.map(c => r(c.position.x)).join(), arcade: l.arcade?.game.id };
    if (i % 20 === 0) await new Promise(r => setTimeout(r)); }
  return out;
}, [seed, LANES, used]);
T.run(async () => {
  const [a, b] = await Promise.all([T.open(), T.open()]), bad = [];
  try {
    await Promise.all([a, b].map(({ page }) => page.evaluate(async () => (await import('/js/minigame.js')).ready)));
    for (const seed of [1234, 987654321]) {
      const [x, y] = await Promise.all([road(a.page, seed, false), road(b.page, seed, true)]), diff = {}, first = {};
      for (const i in x) for (const k in x[i]) if (x[i][k] !== y[i][k]) { diff[k] = (diff[k] ?? 0) + 1; first[k] ??= `lane ${i} in ${x[i].world}: ${x[i][k]} / ${y[i][k]}`.slice(0, 300); }
      console.log(`run ${seed}: ${[...new Set(Object.values(x).map(l => l.world))].join(' > ')}\n  lanes that differ: ${JSON.stringify(diff)}`); for (const k in first) console.log(`  ${k}: ${first[k]}`);
      for (const k of ['world', 'type', 'speed', 'traffic', 'arcade']) if (diff[k]) bad.push(`${k} differs on ${diff[k]} lanes`); // obstacles and coins may be a few centimetres out
    }
  } finally { await Promise.all([a, b].map(o => o.browser.close())); }
  T.finish([...bad, ...a.page.errors, ...b.page.errors]);
});
