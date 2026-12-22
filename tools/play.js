// Does it load, start and run? Prints the load time and frame times. node tools/play.js [low|medium|high|max]
const T = require('./lib.js');
T.run(async () => {
  const level = process.argv[2] ?? 'high', { browser, page } = await T.open({ width: 1920, height: 1080, store: { 'crossanything.gfx': level } });
  try {
    await T.setup(page); await page.waitForTimeout(6000); // the menu gets the rest ready in the background
    await T.phase(page, 'opening'); await page.keyboard.press('Enter'); await page.waitForTimeout(4000); await T.shot(page, 'play');
    await T.phase(page, 'running'); await page.waitForTimeout(8000); await T.phase(page, 'done');
    console.log(`${level}: loaded in ${page.loadMs} ms`);
    for (const p of ['opening', 'running']) console.log(p.padEnd(8), JSON.stringify(await T.frames(page, p)));
    console.log('lanes covered', await page.evaluate(() => G.player.maxLane));
  } finally { await browser.close(); }
  T.finish(page.errors);
});
