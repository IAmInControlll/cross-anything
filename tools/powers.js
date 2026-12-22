// Presses every letter, number and punctuation key, one at a time, then the life events. A worst frame over 50 ms is a freeze worth fixing.
// node tools/powers.js [keys|life]   (nothing: both)
const T = require('./lib.js'), only = process.argv[2];
const KEYS = [..."abcdefghijklmnopqrtuvwxyzs,./'[]-=`1234567890?"];
T.run(async () => {
  const jobs = { keys: async page => { for (const k of KEYS) { await T.phase(page, k); await page.keyboard.press(k); await page.waitForTimeout(600); await say(page, k, `key ${k}`); await page.evaluate(() => clearActions()); } },
    life: async page => { const names = await page.evaluate(() => { PILOT = false; G.keys.clear(); return G.lifeNames; }); for (const n of names) { await T.phase(page, n); const ran = await page.evaluate(n => G.life(n), n); await page.waitForTimeout(2000); await say(page, n, `life ${n}${ran ? '' : ' (not possible here)'}`); await page.evaluate(() => G.stopLife()); await page.waitForTimeout(150); }
      if (await page.evaluate(() => G.player.dead)) page.errors.push('the player died, so the later events were not tested'); } };
  const say = async (page, phase, label) => { const f = await T.frames(page, phase); console.log(label.padEnd(34), `worst ${f.worst}  new shaders ${f.shaders}${f.worst > 50 ? '   <-- SLOW' : ''}`); };
  const errors = await Promise.all(Object.keys(jobs).filter(j => !only || j === only).map(async j => {
    const { browser, page } = await T.open(); try { await T.setup(page); await page.waitForTimeout(9000); await page.evaluate(() => go('ROADS')); await page.waitForTimeout(4500); await jobs[j](page); } finally { await browser.close(); } return page.errors;
  }));
  T.finish([...new Set(errors.flat())]);
});
