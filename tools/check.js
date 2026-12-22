// Quick checks that need no browser: node tools/check.js
//   every script parses / index.html lists every script / ai-docs/structure.md lists every file / links in the docs lead somewhere / line endings are as they were
const fs = require('fs'), path = require('path'), { execFile, execFileSync } = require('child_process');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), bad = [];
const under = (dir, ext) => fs.readdirSync(path.join(root, dir)).filter(f => f.endsWith(ext)).map(f => (dir === '.' ? f : `${dir}/${f}`));
const scripts = [...under('js', '.js'), ...under('js/games', '.js')], tools = [...under('.', '.js'), ...under('tools', '.js')], docs = [...under('.', '.md'), ...under('ai-docs', '.md')], css = under('.', '.css');

// a few at a time, because each one is a process of its own
const parses = f => new Promise(done => { const p = execFile(process.execPath, ['--check', `--input-type=${scripts.includes(f) ? 'module' : 'commonjs'}`, '-'], (err, _, said) => { if (err) bad.push(`${f} does not parse:\n${said.split('\n').slice(0, 5).join('\n')}`); done(); }); p.stdin.on('error', () => {}); p.stdin.end(read(f)); });
async function syntax() { const todo = [...scripts, ...tools]; await Promise.all(Array.from({ length: 6 }, async () => { while (todo.length) await parses(todo.shift()); })); }

// what main.js reaches through ordinary imports has to be in the list that preload.js writes
const page = read('index.html'), seen = new Set(), visit = f => { if (seen.has(f)) return; seen.add(f); for (const m of read(f).matchAll(/^(?:import|export)\b[^'"]*?from\s*['"](\.[^'"]+)['"]|^import\s*['"](\.[^'"]+)['"]/gm)) visit(path.posix.join(path.posix.dirname(f), m[1] ?? m[2])); };
visit('js/main.js');
const listed = [...page.matchAll(/modulepreload" href="(js\/[^"]+)"/g)].map(m => m[1]);
if ([...seen].some(f => !listed.includes(f)) || listed.some(f => !seen.has(f))) bad.push('the script list in index.html is out of date. Run: node preload.js');
if (!/^import .*'\.\/seed\.js'/.test(read('js/main.js'))) bad.push('seed.js has to be the first import in js/main.js');

const map = fs.existsSync(path.join(root, 'ai-docs/structure.md')) ? read('ai-docs/structure.md') : '';
for (const f of [...scripts, ...tools, ...css]) if (!map.includes('`' + f + '`')) bad.push(`${f} is not described in ai-docs/structure.md`);
for (const m of map.matchAll(/`((?:js|tools)\/[\w/-]+\.js)`/g)) if (!fs.existsSync(path.join(root, m[1]))) bad.push(`ai-docs/structure.md describes ${m[1]}, which does not exist`);
for (const d of docs) for (const m of read(d).matchAll(/\]\((?!https?:|#)([^)#]+)(?:#[^)]*)?\)/g)) if (!fs.existsSync(path.join(root, path.dirname(d), m[1]))) bad.push(`${d} links to ${m[1]}, which does not exist`);

// line endings differ from file to file, so each one is compared with itself in git
const endings = t => { const all = t.split('\n').length - 1, crlf = t.split('\r\n').length - 1; return !all ? 'none' : crlf === all ? 'CRLF' : crlf ? 'a mix of CRLF and LF' : 'LF'; };
let converts = false; try { converts = /true|input/.test(execFileSync('git', ['config', 'core.autocrlf'], { cwd: root, stdio: 'pipe' })); } catch {} // then git changes them by itself, and there is nothing to compare
for (const f of [...scripts, ...tools, ...docs, ...css, 'index.html']) {
  const now = endings(read(f)); let was = null; if (!converts) try { was = endings(execFileSync('git', ['show', `HEAD:${f}`], { cwd: root, stdio: 'pipe', maxBuffer: 1e8 }).toString()); } catch {} // not in git yet
  if (was ? now !== was : now.startsWith('a mix')) bad.push(`${f} now has ${now} line endings${was ? `, and had ${was}` : ''}`);
}

syntax().then(() => { console.log(bad.length ? bad.join('\n') : `all good: ${scripts.length} scripts, ${docs.length} docs`); process.exitCode = bad.length ? 1 : 0; });
