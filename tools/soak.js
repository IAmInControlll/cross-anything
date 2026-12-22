// A long run through the worlds, hurried along, watching for errors and for memory that only goes up. node tools/soak.js [seconds]
const T = require('./lib.js'), SECS = Number(process.argv[2]) || 60;
T.run(async () => {
  const { browser, page } = await T.open();
  try {
    await T.setup(page); await page.evaluate(async () => { window.stopWork = (await import('/js/work.js')).stopWork; G.noChaos = false; }); await page.waitForTimeout(3000); await page.keyboard.press('Enter'); await page.waitForTimeout(1500);
    let last = ''; const from = Date.now();
    while (Date.now() - from < SECS * 1000) {
      await page.waitForTimeout(400);
      const s = await page.evaluate(() => {
        stopWork(); if (G.mission) { endGame(); endMission(); G.player.rig.root.visible = true; }
        const p = G.player, i = G.renderer.info, seg = G.world.seg(p.maxLane), world = G.world.theme(p.maxLane), left = seg.start + (world.len ?? 25) - p.maxLane;
        if (!p.falling && !G.under && left > 14 && Math.random() < 0.5) p.pos.z -= 10; // skip ahead
        return { world: world.name, lane: p.maxLane, shapes: i.memory.geometries, textures: i.memory.textures, heapMB: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6) };
      });
      if (s.world !== last) { last = s.world; console.log(JSON.stringify(s)); }
    }
  } finally { await browser.close(); }
  T.finish([...new Set(page.errors)]);
});
