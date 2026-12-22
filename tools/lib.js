// Shared by the browser checks in this folder. Opens the running game in its own hidden Chrome, so it never touches
// the window somebody is playing in. See ai-docs/testing.md.
const fs = require('fs'), path = require('path');

// playwright-core from tools/node_modules, or a copy that npx has already downloaded
function findPlaywright() {
  for (const name of ['playwright-core', 'playwright']) try { return require(name); } catch {}
  const cache = process.env.npm_config_cache ?? (process.platform === 'win32' ? path.join(process.env.LOCALAPPDATA ?? '', 'npm-cache') : path.join(process.env.HOME ?? '', '.npm')), npx = path.join(cache, '_npx');
  if (fs.existsSync(npx)) for (const d of fs.readdirSync(npx)) { const p = path.join(npx, d, 'node_modules', 'playwright-core'); if (fs.existsSync(p)) return require(p); }
  console.error('playwright-core is missing. Run: npm install --prefix tools'); process.exit(1);
}
const { chromium } = findPlaywright();

exports.PORT = Number(process.env.PORT) || 5173;
exports.SHOTS = path.join(__dirname, 'shots'); fs.mkdirSync(exports.SHOTS, { recursive: true });

// runs in the page before the game does: times every frame, and counts new shaders (each one can be a freeze)
const watch = () => {
  window.FRAMES = []; window.PHASE = 'load'; let last = 0, shaders = 0;
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = cb => (cb.name !== 'frame' ? raf(cb) : raf(t => {
    const from = performance.now(); cb(t); const n = window.G?.renderer?.info.programs.length ?? 0;
    FRAMES.push({ phase: PHASE, ms: from - last, cpu: performance.now() - from, shaders: Math.max(0, n - shaders) }); last = from; shaders = n;
  }));
};

// options: width, height, store (localStorage values to start with)
exports.open = async ({ width = 1280, height = 720, store = {} } = {}) => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])] });
  const page = await (await browser.newContext({ viewport: { width, height } })).newPage(); page.errors = [];
  page.on('pageerror', e => page.errors.push((e.stack || e.message).slice(0, 400)));
  page.on('crash', () => page.errors.push('the page crashed'));
  // X3595 is a harmless note from the Windows shader compiler
  page.on('console', m => { if (['error', 'warning'].includes(m.type()) && !m.text().includes('X3595')) page.errors.push(`${m.type()}: ${m.text().slice(0, 300)}`); });
  await page.addInitScript(watch);
  await page.addInitScript(s => { for (const k in s) if (localStorage.getItem(k) === null) localStorage.setItem(k, s[k]); }, { 'crossanything.fear': 'death', ...store }); // the question is already answered
  const from = Date.now();
  await page.goto(`http://localhost:${exports.PORT}/`).catch(() => { throw Error(`nothing is running on port ${exports.PORT}. Start it with: node serve.js`); });
  await page.waitForFunction(() => window.G?.player && FRAMES.length > 1, null, { timeout: 90000 });
  page.loadMs = Date.now() - from;
  return { browser, page };
};

// An invisible, immortal player who walks forward by itself and steps round things. Also puts these on window for page.evaluate:
//   go(world)  start a run that only contains that world      PILOT = false  stop walking
//   MORTAL = true  let it die                                 GAMES, startGame, endGame, startMission, endMission, clearActions
exports.setup = page => page.evaluate(async () => {
  const { World, THEMES } = await import('/js/world.js'), roller = await import('/js/roller.js'), mini = await import('/js/minigame.js'), mission = await import('/js/mission.js'), actions = await import('/js/actions.js');
  Object.assign(window, { THEMES, GAMES: mini.GAMES, startGame: mini.startGame, endGame: mini.endGame, startMission: mission.startMission, endMission: mission.endMission, clearActions: actions.clearActions, PILOT: true, MORTAL: false });
  G.noChaos = true; // no random events unless a check asks for them
  let only = -1; const draw = World.prototype.draw;
  World.prototype.draw = function (opening) { return G.attract || only < 0 ? draw.call(this, opening) : this.last = only; };
  window.go = name => {
    only = THEMES.findIndex(t => t.name === name); if (only < 0) throw Error(`there is no world called ${name}`);
    THEMES[only].mission = false; // skip the rocket
    if (G.running) document.getElementById('menuBtn').onclick();
    document.getElementById('play').onclick();
  };
  let z = 0, stuck = 0, side = 1;
  setInterval(() => {
    const p = G.player; if (!p || !G.running || MORTAL) return;
    p.grace = p.iframes = 9999; if (G.mission) return; roller.pushRollerBack(17); // or standing still gets you caught
    if (!PILOT) return;
    G.keys.add('ArrowUp'); G.keys.delete('ArrowLeft'); G.keys.delete('ArrowRight');
    if (Math.abs(p.pos.z - z) < 0.3) { if (stuck++ % 4 === 1) side = -side; G.keys.add(side > 0 ? 'ArrowRight' : 'ArrowLeft'); } else stuck = 0;
    z = p.pos.z;
  }, 250);
});

exports.phase = (page, name) => page.evaluate(n => { PHASE = n; }, name);
// frame times in one phase, in milliseconds. The first frame is left out because it includes the wait before it
exports.frames = (page, name) => page.evaluate(n => {
  const f = FRAMES.filter(x => x.phase === n).slice(1), ms = f.map(x => x.ms).sort((a, b) => a - b), at = q => +(ms[Math.min(ms.length - 1, Math.floor(ms.length * q))] ?? 0).toFixed(1);
  return { frames: f.length, median: at(0.5), p99: at(0.99), worst: at(1), shaders: f.reduce((s, x) => s + x.shaders, 0) };
}, name);
exports.shot = (page, name) => page.screenshot({ path: path.join(exports.SHOTS, `${name.replace(/[^\w-]+/g, '_')}.png`) });

// share a list between a few browsers at once. Good for finding errors; frame times are only fair with one
exports.share = async (list, browsers, work) => {
  const todo = [...list], errors = [];
  await Promise.all(Array.from({ length: Math.min(browsers, list.length) }, async () => {
    const { browser, page } = await exports.open();
    try { await exports.setup(page); await page.waitForTimeout(9000); /* the menu is still getting things ready */ while (todo.length) await work(page, todo.shift()); } finally { errors.push(...page.errors); await browser.close(); }
  }));
  return [...new Set(errors)];
};
exports.finish = errors => { console.log(errors.length ? `\n${errors.length} ERRORS\n${errors.slice(0, 8).join('\n')}` : '\nno errors'); process.exitCode = errors.length ? 1 : 0; };
exports.run = main => main().catch(e => { console.error(`FAILED: ${e.message}`); process.exit(1); });
