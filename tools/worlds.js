// Runs through worlds for a few seconds each and takes a picture. node tools/worlds.js [NAME ...]   (no names: all of them)
const T = require('./lib.js');
T.run(async () => {
  let list = process.argv.slice(2);
  if (!list.length) { const { browser, page } = await T.open(); await T.setup(page); list = await page.evaluate(() => THEMES.map(t => t.name)); await browser.close(); }
  T.finish(await T.share(list, 3, async (page, name) => {
    await page.evaluate(n => go(n), name); await page.waitForTimeout(3500); await T.phase(page, name); await page.waitForTimeout(3500);
    const f = await T.frames(page, name); await T.shot(page, `world ${name}`);
    const at = await page.evaluate(() => ({ lane: G.player.maxLane, world: G.world.theme(G.player.maxLane).name })); if (at.world !== name) page.errors.push(`asked for ${name}, got ${at.world}`);
    console.log(name.padEnd(28), `lane ${at.lane}`.padEnd(9), `median ${f.median}  worst ${f.worst}  new shaders ${f.shaders}`);
  }));
});
