import { G, pick, toast, laneOf } from './game.js';
import { sfx } from './fx.js';
import { C } from './combat.js';
import { rollerGap, pushRollerBack } from './roller.js';
import { push } from './notify.js';
import { list } from './record.js';

// Work: your computer pops up mid-run and your boss wants something NOW. Type it without a mistake.
// Whatever is chasing you keeps coming the whole time, only slower.
const $ = id => document.getElementById(id), esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const code = (file, lines) => `<div class="tabs"><b>${file}</b><i>README_FINAL2.md</i></div><ol class="code">${lines.map(l => `<li>${l}</li>`).join('')}</ol>`;
const sheet = (rows, bar) => `<div class="fx"><b>fx</b>${bar}</div><table><tr><th></th>${'ABCD'.split('').map(c => `<th>${c}</th>`).join('')}</tr>${rows.map((r, i) => `<tr><th>${i + 1}</th>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>`;
const IN = '<span class="type"></span>';
const JOBS = [
  { app: 'Visual Stupido', kind: 'ide', words: ['return coffee;', 'while(alive){', 'delete bugs;', 'git push --pray', 'catch(feelings)'], draw: () => code('life.js', ['<em>function</em> getThroughTheDay(you) {', '&nbsp; <em>const</em> plan = <q>null</q>;', '&nbsp; <u>// TODO: fix before 2019</u>', `&nbsp; ${IN}`, '}', '<u>// do not touch. nobody knows why it works</u>']), boss: ['THE WEBSITE IS DOWN! FIX IT', 'JUST MAKE IT AN APP'] },
  { app: 'Sadsheets', kind: 'cells', words: ['=SUM(B2:B4)', '=MAX(stress)', '=IF(rich,quit)', '=TODAY()-hope'], draw: () => sheet([['Item', 'Cost', 'Mood', ''], ['Rent', '9,400', 'bad', ''], ['Snacks', '9,401', 'good', ''], ['Therapy', '12', 'mixed', ''], ['<b>Total</b>', `<div class="cell">${IN}</div>`, '', '']], IN), boss: ['I NEED THESE NUMBERS', 'MAKE THE GRAPH GO UP'] },
  { app: 'Wordish', kind: 'doc', words: ['synergy', 'per my last email', 'going forward', 'stakeholders', 'deliverables'], draw: () => `<div class="page"><h4>Quarterly Report (final) (final 3)</h4><p>This quarter we did a number of things, some of them on purpose. The key word is</p><p>${IN}</p><p>and we feel strongly that there should be more of it, ideally by Friday.</p></div>`, boss: ['I NEED THIS REPORT', 'WHERE IS MY REPORT'] },
  { app: 'Outlooming', kind: 'mail', words: ['Kind regards', 'Sorry for the delay', 'Noted with thanks', 'Sounds great!', 'I quit (joking)'], draw: () => `<div class="to"><b>To:</b> Everyone (by accident)</div><div class="to"><b>Subject:</b> RE: RE: RE: FW: RE: Fridge</div><div class="mailtext"><p>Hi all,</p><p>Whoever took my yoghurt, I know. I have always known.</p><p>${IN}</p></div>`, boss: ['REPLY TO THE CLIENT', 'WHY IS THAT NOT SENT'] },
  { app: 'PowerPointless', kind: 'deck', words: ['Thank you!', 'Any questions?', 'Q4 vision', 'Think bigger', 'Next steps'], draw: () => `<div class="slide"><h3>${IN}</h3><div class="bars"><i style="height:30%"></i><i style="height:45%"></i><i style="height:38%"></i><i style="height:92%"></i></div><small>Source: a feeling</small></div>`, boss: ['THE MEETING IS NOW! FINISH THE SLIDES', 'MAKE THE LOGO BIGGER'] },
  { app: 'Terminal', kind: 'term', words: ['sudo fix it', 'cd ../outside', 'rm -rf monday', 'ping happiness', 'sleep 28800'], draw: () => `<pre>C:\\work> status\n  servers ........ on fire\n  backups ........ what backups\n  coffee ......... 4%\n\nC:\\work> ${IN}</pre>`, boss: ['THE SERVERS ARE ON FIRE', 'TURN IT OFF AND ON AGAIN'] },
  { app: 'Slacking', kind: 'chat', words: ['on it!', 'you’re on mute', 'quick call?', 'lgtm', 'circling back'].map(w => w.replace('’', "'")), draw: () => `<div class="msg"><b>Your boss</b> are you there</div><div class="msg"><b>Your boss</b> hello</div><div class="msg"><b>Your boss</b> I can see you typing</div><div class="reply">${IN}</div>`, boss: ['ANSWER YOUR MESSAGES', 'WHY ARE YOU OFFLINE'] },
];
const LATE = ['WHERE IS IT?!', 'I’M NOT ANGRY, I’M SHOUTING', 'MY DOG TYPES FASTER', 'IT’S ONLY ONE LINE', 'DO YOU EVEN WORK HERE'], DONE = ['FINE.', 'WHO ASKED FOR THIS?', 'ACTUALLY WE CANCELLED THAT', 'NOW DO IT AGAIN IN BLUE', 'YOU’RE STILL FIRED'];
let S = null, deck = [];
export const working = () => !!S;
export function startWork(app, boss = false) {
  const p = G.player; if (S || G.lifeOn || G.mission || G.paused || p.dead || p.rewinding || p.dive || p.riding) return;
  if (!app && !boss && G.world.theme(laneOf(p.pos.z)).boss) return; // in the office only he hands it out
  if (!deck.length) deck = [...JOBS].sort(() => Math.random() - 0.5);
  const job = JOBS.find(j => j.kind === app) ?? deck.pop(), word = pick(job.words), secs = Math.round(6 + word.length * 0.45);
  S = { job, word, n: 0, left: secs, secs, shout: pick(job.boss), typos: 0, tries: 1, out: 0, told: 0 }; p.vel.set(0, 0, 0); G.keys.clear(); pushRollerBack(12);
  $('workApp').textContent = job.app; $('workBody').className = job.kind; $('workBody').innerHTML = job.draw(); $('workBox').className = ''; $('work').hidden = false; document.body.classList.add('working');
  sfx.ding(); sfx.yell(S.shout); draw();
}
function draw() {
  const k = S.word[S.n] ?? ''; $('workNext').textContent = k === ' ' ? 'Space' : k; $('workDo').firstElementChild.textContent = S.typos && !S.n ? 'Typo! Again:' : 'Type this:';
  $('workDo').children[1].innerHTML = `<b>${esc(S.word.slice(0, S.n))}</b>${esc(S.word.slice(S.n))}`;
  for (const el of $('workBody').querySelectorAll('.type')) el.innerHTML = `<b>${esc(S.word.slice(0, S.n))}</b><mark>${esc(S.word[S.n] ?? '')}</mark>${esc(S.word.slice(S.n + 1))}`;
}
const say = () => { $('bossText').innerHTML = S.out ? S.shout : `${S.shout}<br>ON MY DESK IN <b>${Math.max(0, Math.ceil(S.left))}</b> SECOND${Math.ceil(S.left) === 1 ? '' : 'S'}`; };
export function workKey(e) {
  if (e.key.length !== 1) { if (e.key === 'Backspace' || e.key === 'Tab') e.preventDefault(); return; }
  e.preventDefault(); if (S.out || e.repeat) return;
  if (e.key.toLowerCase() === S.word[S.n].toLowerCase()) {
    S.n++; sfx.key(); draw(); if (S.n < S.word.length) return;
    list('work', { app: S.job.app, kind: S.job.kind, word: S.word, typos: S.typos, tries: S.tries });
    const bonus = S.typos ? 400 : 1000; C.points += bonus; S.out = 1.1; S.shout = pick(DONE); S.bonus = bonus; $('workBox').className = 'sent'; sfx.ding(); sfx.yell(S.shout); say();
  } else { // one typo and it's from the top
    S.typos++; S.n = 0; sfx.wrong(); draw(); const b = $('workBox'); b.className = ''; void b.offsetWidth; b.className = 'typo';
  }
}
// true while you are at your desk
export function updateWork(dt) {
  if (G.player.dead) { stopWork(); return; }
  if (S.out) { if ((S.out -= dt) <= 0) { const { bonus, typos } = S; stopWork(); G.player.grace = Math.max(G.player.grace, 2); pushRollerBack(8); toast(`${typos ? 'GOOD ENOUGH' : 'NO TYPOS'} +${bonus}`, 1.8); } return; }
  S.left -= dt; if ((S.told += dt) > 5 && S.told < 99) { S.told = 99; push('work'); }
  if (S.left <= 0) { S.tries++; S.left = S.secs = Math.max(6, S.secs - 1); S.shout = pick(LATE); S.n = 0; draw(); sfx.yell(S.shout); $('boss').classList.remove('yell'); void $('boss').offsetWidth; $('boss').classList.add('yell'); }
  say();
  const k = Math.max(0, Math.min(1, 1 - (rollerGap() - 1.7) / 11)); $('creep').style.setProperty('--near', k.toFixed(3));
}
export function stopWork() { if (!S) return; S = null; $('work').hidden = true; document.body.classList.remove('working'); G.keys.clear(); }
