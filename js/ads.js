import { G, pick, toast } from './game.js';
import { sfx } from './fx.js';
import { C } from './combat.js';
import { list } from './record.js';

// Ten fake adverts, on a telly, in the newspaper or up on a billboard. Each leaves you with something different.
const $ = id => document.getElementById(id), P = () => G.player;
const coins = n => { G.coins += n; sfx.coin(); };
const ADS = [
  { id: 'juice', on: 'billboard', html: '<h1>LANE JUICE</h1><p>Now with 40% more lanes.</p><small>Ask your doctor if Lane Juice is right for you.</small>', done() { G.boost = 10; toast('LANE JUICE: 2X SPEED'); } },
  { id: 'insure', on: 'paper', html: '<h2>Frog Insurance</h2><p>Have you been hit by a car that <em>was</em> your fault?</p><p class="big">8 seconds of full cover</p><small>Cover ends after 8 seconds. Does not cover amphibians.</small>', done() { P().grace = 8; toast('FULLY COVERED'); } },
  { id: 'cookie', on: 'billboard', html: '<h2>We value your privacy</h2><p>We and our 1,482 partners would like to know where you are crossing, why, and what you had for lunch.</p><div class="adrow"><span class="btn yes">Accept all</span><span class="btn no">Manage 1,482 options</span></div>', done() { coins(15); toast('15 COOKIES ACCEPTED'); } },
  { id: 'piano', on: 'paper', html: '<h2>Big Dave’s</h2><h1>Small Pianos</h1><div class="ivories"></div><p>They’re pianos. They’re small. <b>He’s Dave.</b></p>', done() { G.jelly = 10; toast('EVERYTHING SOUNDS LIKE A PIANO'); } },
  { id: 'dating', on: 'billboard', html: '<div class="heart"></div><h2>14 cars near you want to meet</h2><p><b>Gary, 2.4 tonnes</b><br>0.3 metres away. Likes: speeding, you.</p>', done() { G.rush = 9; toast('THEY’RE ALL COMING: DOUBLE POINTS'); } },
  { id: 'game', on: 'tv', html: '<p class="top">Only 1% can cross this road</p><div class="lane"><i></i><b></b></div><p class="fail">FAIL</p><small>Actual gameplay may contain a different game.</small>', done() { G.moonGravity = 10; toast('IQ 200: MOON GRAVITY'); } },
  { id: 'shop', on: 'tv', html: '<h2>THE BRICK</h2><div class="brick"></div><p class="price"><s>999 coins</s> 5 coins</p><p class="ticker">Only 3 left. Only 2 left. Somebody bought two. Only 2 left. Call now. It is a brick.</p>', done() { G.coins = Math.max(0, G.coins - 5); C.points += 2000; toast('YOU BOUGHT A BRICK +2000'); } },
  { id: 'weather', on: 'tv', html: '<h2>Tonight’s weather</h2><div class="days"><span>Now<b>Barrels</b></span><span>Later<b>More barrels</b></span><span>Tomorrow<b>Sunny, barrels</b></span></div><p>Take an umbrella. A strong one.</p>', done() { G.weather?.(); } },
  { id: 'scent', on: 'tv', html: '<h1>Puddle</h1><p>For people who smell like the road.</p><small>The new fragrance, by frog.</small>', done() { C.fury = 1; P().buffs.set('fury', 7); P().stamina = 1; toast('YOU SMELL INCREDIBLE'); } },
  { id: 'pill', on: 'paper', html: '<h2>Biggerol</h2><p>For when you are not big enough.</p><small>Side effects include: being big, wanting to be bigger, doorways, a sense of mild importance, hiccups, trees, sudden knowledge of Belgium, and being big. Do not take Biggerol if you are already big.</small>', done() { P().buffs.set('giant', 7); toast('YOU ARE BIG NOW'); } },
];
let deck = [], showing = null;

export function adBreak(which) {
  if (showing || G.mission || P().dead) return;
  if (!deck.length) deck = [...ADS].sort(() => Math.random() - 0.5);
  const ad = ADS.find(a => a.id === which) ?? deck.pop();
  $('ad').className = ad.on; $('adBody').className = ad.id; $('adBody').innerHTML = ad.html; $('ad').hidden = false;
  $('adPaper').innerHTML = ad.on === 'paper' ? paper() : ''; fit();
  G.paused = true; showing = { ad, left: 5 }; sfx.ding(); tick();
  showing.timer = setInterval(() => { showing.left--; tick(); if (showing.left <= 0) close(); }, 1000);
}
// the front page is about you
function paper() {
  const [head, sub] = pick([
    ['Frog crosses road', 'Witnesses unable to say why'],
    ['Traffic “kicked”, say drivers', `Damage put at ${C.points.toLocaleString('en-US')} points`],
    ['Death seen near bypass', 'Residents advised to walk slightly faster'],
    ['Council denies there are too many lanes', `Frog last seen at lane ${P().maxLane}`],
  ]);
  const col = '<i></i>'.repeat(9);
  return `<div class="mast">The Daily Crossing</div><div class="date">Late edition. Price: one coin</div><h3>${head}</h3><h4>${sub}</h4><div class="col a">${col}</div><div class="col b">${col}</div>`;
}
const fit = () => $('ad').style.setProperty('--fit', Math.min(innerWidth / 1180, innerHeight / 790));
addEventListener('resize', fit);
function tick() { $('adTimer').className = 'keyhint'; $('adTimer').innerHTML = showing.left > 3 ? `<span>Your run returns in ${showing.left}</span>` : `<span><b>Space</b> skip (${showing.left})</span>`; }
function close() {
  const { ad, timer } = showing;
  clearInterval(timer); showing = null; $('ad').hidden = true; G.keys.clear();
  if ($('pause').hidden) G.paused = false; // you may have clicked away and paused meanwhile
  P().grace = Math.max(P().grace, 1);
  ad.done(); list('ads', ad.id);
}
// while an advert is up, it has the keyboard
addEventListener('keydown', e => {
  if (!showing) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (!e.repeat && showing.left <= 3 && [' ', 'Enter', 'Escape', 'k', 'K'].includes(e.key)) close();
}, true);
