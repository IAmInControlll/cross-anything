// Opens minigames, checks the opening card, plays a few seconds with random keys, takes two pictures. node tools/games.js [id ...]
const T = require('./lib.js');
T.run(async () => {
  let list = process.argv.slice(2);
  const { browser, page } = await T.open(); await T.setup(page); await page.evaluate(async () => (await import('/js/minigame.js')).ready);
  if (!list.length) list = await page.evaluate(() => GAMES.map(g => g.id));
  await browser.close();
  T.finish(await T.share([...list, ...(process.argv[2] ? [] : ['space'])], 3, async (page, id) => {
    await page.evaluate(async () => { await (await import('/js/minigame.js')).ready; if (!G.running || G.player.dead) go('ROADS'); }); await page.waitForTimeout(1200);
    await page.evaluate(id => { if (id === 'space') return startMission(() => {}); const g = GAMES.find(g => g.id === id); if (!g) throw Error(`there is no minigame called ${id}`); startGame(g, () => {}); }, id);
    await page.waitForTimeout(1500); await T.shot(page, `game ${id} card`);
    const card = await page.evaluate(() => { const c = document.getElementById('briefCard').getBoundingClientRect(); return { up: !document.getElementById('brief').hidden, fits: c.top >= 0 && c.left >= 0 && c.right <= innerWidth && c.bottom <= innerHeight, title: document.getElementById('briefTitle').textContent }; });
    if (!card.up) page.errors.push(`${id}: no opening card`); else if (!card.fits) page.errors.push(`${id}: the opening card runs off the screen`);
    await page.keyboard.press('Enter'); await T.phase(page, id);
    for (let i = 0; i < 12; i++) { const k = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '][Math.floor(Math.random() * 5)]; await page.keyboard.down(k); await page.waitForTimeout(250); await page.keyboard.up(k); }
    await T.shot(page, `game ${id}`); const f = await T.frames(page, id); console.log(id.padEnd(10), card.title.padEnd(28), `median ${f.median}  worst ${f.worst}  new shaders ${f.shaders}`);
    await page.evaluate(() => { endGame(); endMission(); G.player.rig.root.visible = true; });
  }));
});
