import * as THREE from 'three';
import { G, LANE, rand, pick, laneOf } from './game.js';
import { sfx } from './fx.js';
import { C } from './combat.js';
import { bodies } from './physics.js';
import { chaser } from './chaser.js';
import { livingClones } from './actions.js';
import { mourning } from './funeral.js';
import { R, count, whatIs } from './record.js';

// When you die, the paper prints an obituary. Every number and every claim in it is something that happened in this run
// (record.js) or something standing near where you fell. The jokes are in how it is put, never in the facts.
const $ = id => document.getElementById(id), { max, min, abs, round, floor } = Math;
const W = 1080, SERIF = '"Old Standard TT", Georgia, "Times New Roman", serif', HEAD = '"Playfair Display", Georgia, serif', BLACK = '"UnifrakturCook", Georgia, serif', INK = '#1c1a17', SOFT = '#57514a';

// ---------- words ----------
const SMALL = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const num = n => SMALL[n] ?? n.toLocaleString('en-US'), Up = s => s[0].toUpperCase() + s.slice(1), times = n => (n === 1 ? 'once' : n === 2 ? 'twice' : `${num(n)} times`);
const and = a => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const title = s => s.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());
const clock = s => { s = floor(s); const m = floor(s / 60); return m ? `${m} ${m === 1 ? 'minute' : 'minutes'}${s % 60 ? ` ${s % 60}` : ''}` : `${s} ${s === 1 ? 'second' : 'seconds'}`; };

// what things are called: one, several. Anything not listed falls back to its own name, so new traffic still reads right.
export const THINGS = {
  rice: ['wedding guest with rice', 'wedding guests with rice'], cork: ['champagne cork', 'champagne corks'], cake: ['wedding cake', 'wedding cakes'], scoot: ['flower girl on a scooter', 'flower girls on scooters'], groom: ['runaway groom', 'runaway grooms'], dance: ['dancing wedding guest', 'dancing wedding guests'], chrome: ['chrome ball', 'chrome balls'],
  chair: ['office chair', 'office chairs'], 'manned chair': ['colleague on a chair', 'colleagues on chairs'], 'manned race': ['colleague in a chair race', 'colleagues in a chair race'], race: ['racing office chair', 'racing office chairs'], copier: ['photocopier', 'photocopiers'], mail: ['mail trolley', 'mail trolleys'], cooler: ['water cooler', 'water coolers'], meeting: ['meeting on wheels', 'meetings on wheels'],
  trolley: ['trolley', 'trolleys'], 'manned trolley': ['shopper in a trolley', 'shoppers in trolleys'], stack: ['long line of trolleys', 'long lines of trolleys'], pallet: ['pallet', 'pallets'], scrubber: ['floor scrubber', 'floor scrubbers'], scan: ['price scanner', 'price scanners'],
  car: ['car', 'cars'], taxi: ['taxi', 'taxis'], police: ['police car', 'police cars'], moto: ['motorbike', 'motorbikes'], truck: ['truck', 'trucks'], bus: ['bus', 'buses'], icecream: ['ice cream van', 'ice cream vans'], monster: ['monster truck', 'monster trucks'], tank: ['tank', 'tanks'],
  cyclist: ['cyclist', 'cyclists'], footballer: ['footballer', 'footballers'], football: ['football', 'footballs'], train: ['train', 'trains'], cutter: ['pizza cutter', 'pizza cutters'], asteroid: ['asteroid', 'asteroids'],
  skater: ['skater', 'skaters'], scooter: ['scooter', 'scooters'], board: ['skateboarder', 'skateboarders'], sweeper: ['street sweeper', 'street sweepers'],
  duck: ['giant rubber duck', 'giant rubber ducks'], cow: ['cow', 'cows'], 'banana car': ['banana car', 'banana cars'], 'cow-duck': ['cow-duck', 'cow-ducks'], businessman: ['businessman', 'businessmen'], pigeon: ['pigeon', 'pigeons'],
  trash: ['bin', 'bins'], hay: ['hay bale', 'hay bales'], churn: ['milk churn', 'milk churns'], bottle: ['water bottle', 'water bottles'], meter: ['parking meter', 'parking meters'], papers: ['newspaper box', 'newspaper boxes'], bags: ['pile of bags', 'piles of bags'], oil: ['bottle of oil', 'bottles of oil'], mill: ['pepper mill', 'pepper mills'], garlic: ['garlic bulb', 'garlic bulbs'], chunk: ['lump of cheese', 'lumps of cheese'], shaker: ['cheese shaker', 'cheese shakers'], cone: ['traffic cone', 'traffic cones'], bench: ['bench', 'benches'], dish: ['satellite dish', 'satellite dishes'], extinguisher: ['fire extinguisher', 'fire extinguishers'], hydrant: ['fire hydrant', 'fire hydrants'],
};
const thing = (k, n = 1) => { const t = THINGS[k] ?? [String(k).toLowerCase(), `${String(k).toLowerCase()}s`]; return n === 1 ? t[0] : t[1]; };
const a = k => `${/^[aeiou]/.test(thing(k)) ? 'an' : 'a'} ${thing(k)}`, some = (n, k) => (n === 1 ? a(k) : `${num(n)} ${thing(k, n)}`);
const WHO = { frog: 'Frog', kitten: 'Kitten', chicken: 'Chicken', shark: 'Shark', banana: 'Banana', robot: 'Robot', pigeons: 'Three Pigeons', cone: 'Traffic Cone', dogsitter: 'Dog Sitter', rustbucket: 'Rustbucket' };
const who = k => WHO[k] ?? title(String(k)), many = k => k === 'pigeons', aWho = k => (many(k) ? 'three pigeons' : `a ${who(k).toLowerCase()}`);
export const PLACES = { ROADS: 'on the road', RIVER: 'at the river', 'INSIDE A PIZZA': 'inside a pizza', OLYMPICS: 'at the Olympics', 'THE BIG MATCH': 'at the big match', SUBWAY: 'in the subway', 'THE FLOOR IS LAVA': 'where the floor is lava', SPACE: 'in space', 'SKATE PARK': 'at the skate park', 'THE WEDDING': 'at a wedding', 'THE PINBALL MACHINE': 'inside a pinball machine', OFFICE: 'at the office', SUPERMARKET: 'at the supermarket' };
const place = t => PLACES[t] ?? `in a place called ${title(t)}`;

// what each key did, for the one used most
const DID = {
  a: n => `Dropped ${n === 1 ? 'an anvil' : `${num(n)} anvils`}`, b: n => `Got on something with wheels ${times(n)}`, c: n => `Was cloned ${times(n)}`, d: n => `Started a disco ${times(n)}`, e: n => `Caused ${n === 1 ? 'an earthquake' : `${num(n)} earthquakes`}`,
  f: n => `Burped ${n === 1 ? 'a fireball' : `${num(n)} fireballs`}`, g: n => `Was enormous ${times(n)}`, h: n => `Floated off by the head ${times(n)}`, i: n => `Turned invisible ${times(n)}`, j: n => `Flew on fizzy drink ${times(n)}`,
  l: n => `Used laser eyes ${times(n)}`, m: n => `Made it rain cows ${times(n)}`, n: n => `Was a ghost ${times(n)}, as practice`, o: n => `Sang opera ${times(n)}`, p: n => `Got ahead by breaking wind ${times(n)}`, q: n => `Turned the traffic into ducks ${times(n)}`,
  s: n => `Became someone else ${times(n)}`, t: n => `Used the tongue ${times(n)}`, u: n => `Turned the world upside down ${times(n)}`, w: n => `Swung a wrecking ball ${times(n)}`, x: n => `Exploded on purpose ${times(n)}`, y: n => `Was picked up by a large hand ${times(n)}`,
  z: n => `Stopped time ${times(n)}`, ',': n => `Was the size of a comma ${times(n)}`, '.': n => `Told the traffic to stop ${times(n)}`, '/': n => `Cut the traffic in half ${times(n)}`,
};
const LIVED = { mum: ['Was rung by Mum on the way.', 'Mum had rung.'], rent: ['The rent was due.'], school: ['Was spotted by somebody from school.'], battery: ['The phone was low on battery.'], umbrella: ['Went out with an umbrella.'], parcel: ['Was expecting a parcel.'], wasp: ['There had been a wasp.'], gum: ['Had trodden in chewing gum.'], walkers: ['Had met some slow walkers.'], alarm: ['Had set an alarm.'] };
const SAW = { stampede: ['Was there for the stampede.', 'Saw the stampede and stayed.'], bigDuck: ['Saw a very large duck.', 'Met the big duck.'], airDrop: ['Was rained on by barrels.', 'Took delivery of some barrels.'], night: ['Saw the sun go out.', 'Was there when the sun left.'], moon: ['Enjoyed a short spell of moon gravity.'], jelly: ['Lived through jelly hour.'], rushHour: ['Went out in rush hour.'] };
const FINDS = { moon: 'Put a car in the sky and left it there.', cowduck: 'Introduced the cow-duck.', fireworks: 'Set off all the clones as fireworks.', statues: 'Turned the traffic to stone.', anvils: 'Went round and round with six anvils.', voice: 'Frightened the traffic by singing while invisible.', fuel: 'Mixed soda and gas. It worked.' };

// ---------- not saying the same thing twice ----------
const KEY = 'crossanything.obits'; let past = { n: 0, said: [] };
try { past = { ...past, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch {}
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(past)); } catch {} };
const NUMS = new RegExp(`\\b(${SMALL.slice(1).join('|')})\\b`, 'gi'), mark = s => s.replace(/[\d,]+/g, '#').replace(NUMS, '#').replace(new RegExp(Object.values(WHO).join('|'), 'gi'), '@').slice(0, 44); // the wording, whatever the numbers were
const age = s => { const i = past.said.lastIndexOf(mark(s)); return i < 0 ? 999 : past.said.length - i; };
function say(list) { const l = list.filter(Boolean); if (!l.length) return ''; const old = max(...l.map(age)), s = pick(l.filter(x => age(x) === old)); past.said.push(mark(s)); if (past.said.length > 260) past.said.splice(0, past.said.length - 260); return s; }

// ---------- what happened ----------
function around() { // everyone still standing within 15 metres
  const p = G.player, near = new Map(), put = (k, n = 1) => near.set(k, (near.get(k) ?? 0) + n), q = new THREE.Vector3(), close = (x, z) => Math.hypot(x - p.pos.x, z - p.pos.z) < 15;
  const c = livingClones().filter(r => close(r.root.position.x, r.root.position.z)).length; if (c) put('clone', c);
  for (const b of bodies) if (b.state === 'run' && close(b.obj.position.x, b.obj.position.z)) put('driver');
  for (const { m, l } of G.world.allMovers()) if (close(m.x, l.z) && m !== R.end.by && !m.statue) { const k = whatIs(m); if (['cyclist', 'footballer', 'skater', 'duck', 'cow'].includes(k)) put(k); }
  G.scene.traverse(o => { const k = o.userData.creature; if (k && o.visible) { o.getWorldPosition(q); if (close(q.x, q.z) && q.y < 6) put(k); } });
  for (const l of G.world.lanes.values()) for (const pr of l.props ?? []) if ((pr.type === 'gnome' || pr.type === 'scarecrow') && close(pr.x, l.z)) put(pr.type);
  return near;
}
export function died(cause, by, lane, atWork) {
  const p = G.player;
  R.end = { cause, by, what: by ? whatIs(by) : null, dir: lane?.dir ?? 0, lane: laneOf(p.pos.z), lanes: p.maxLane, as: p.species, atWork: !!atWork, place: G.world.theme(laneOf(p.pos.z)).name, giant: p.has('giant'), ghost: p.has('invisible'), dog: !!p.rig.pet };
  R.end.near = around();
  const next = (() => { for (let i = R.end.lane + 1; i < R.end.lane + 13; i++) if (G.world.theme(i).name !== R.end.place) return { n: i - R.end.lane, name: G.world.theme(i).name }; return null; })(); R.end.next = next;
  png = photo = page = null; shown = false; wanted = false; stage = 0;
}

function write() {
  const e = R.end, sink = ['water', 'lava', 'sauce', 'drain'].includes(e.cause), roller = e.cause === 'roller', tax = roller && chaser() === 'taxes', Chaser = chaser() === 'taxes' ? 'The taxman' : 'Death';
  const N = who(e.as), n = N.toLowerCase(), pl = many(e.as), was = pl ? 'were' : 'was', lanes = e.lanes, short = lanes < 6 || R.t < 4;
  const killer = e.what ?? (sink || roller ? null : e.cause), K = killer ? thing(killer) : { water: 'river', lava: 'lava', sauce: 'sauce', drain: 'drain' }[e.cause] ?? (tax ? 'taxes' : 'Death');
  const sum = o => Object.values(o ?? {}).reduce((s, v) => s + v, 0), kicks = R.hits.kick ?? {}, kicked = sum(kicks), laneWord = lanes === 1 ? 'lane' : 'lanes', born = R.forms[0] ?? e.as, forms = [...new Set(R.forms)];
  const worlds = [...new Set(R.worlds)], broke = sum(R.broke), f = [];
  const fact = (w, id, ...v) => { if (v.length) f.push({ w: w + rand(0, 3.2), id, v }); };

  // how it ended
  const from = e.dir ? `from the ${e.dir > 0 ? 'left' : 'right'}` : '';
  let how;
  if (R.trainKick) how = [`${N} kicked a train. The train carried on.`, `Died after kicking a train, which did not notice.`];
  else if (tax) how = [`It was not Death in the end. It was taxes.`, `${N} ${was} caught by the taxman ${place(e.place)}.`, `The taxman got there first.`];
  else if (roller) how = [`Death had been behind the whole time.`, `${N} ran from Death for ${clock(R.t)}, and then stopped running.`, `Death caught up ${place(e.place)}.`];
  else if (e.cause === 'water') how = [`${N} entered the river without a log.`, `The river was deeper than it looked.`, `Went into the river. Stayed there.`];
  else if (e.cause === 'lava') how = [`The floor was lava. It says so in the name.`, `${N} stepped in lava, once.`, `Went for a short swim in lava.`];
  else if (e.cause === 'sauce') how = [`${N} fell in the sauce.`, `Drowned in tomato sauce, which is allowed on a pizza.`, `${N} ${pl ? 'are' : 'is'} now a topping.`];
  else if (e.cause === 'drain') how = [`${N} went down the drain.`, `Fell between the plates of a pinball machine.`, `The ball was lost. So ${was} ${n}.`];
  else if (e.cause === 'scan') how = [`${N} ${was} scanned twice, and sold.`, `Went through the scanner a second time.`];
  else how = [`${N} ${was} hit by ${a(killer)} on lane ${e.lane}${from ? `. It came ${from}` : ''}.`, `It was ${a(killer)}. It came ${from || 'along the road'}.`, `${Up(a(killer))} and ${n} wanted the same bit of lane ${e.lane}.`, `Met ${a(killer)} on lane ${e.lane}. It was a short meeting.`, `${Up(a(killer))} came ${from || 'along'}. ${N} stayed where ${pl ? 'they' : 'it'} ${was}.`];
  if (e.atWork) how = [`${N} died at work, halfway through a word.`, `Was at a desk when it happened.`];

  // the rest of the life
  if (kicked) {
    const kinds = Object.keys(kicks), best = kinds.sort((x, y) => kicks[y] - kicks[x])[0], word = kinds.length === 1 ? some(kicked, best) : `${num(kicked)} vehicles`;
    fact(5 + min(4, kicked / 6), 'kick', kinds.length === 1 || kinds.every(k => ['car', 'taxi', 'police', 'moto', 'truck', 'bus', 'icecream', 'monster', 'tank'].includes(k)) ? `Kicked ${word}.` : `Kicked ${num(kicked)} things, among them ${a(best)}.`, `Kicked ${kinds.length === 1 ? word : `${num(kicked)} things`}${kicked > 2 ? ', none of which had asked' : kicked > 1 ? ', neither of which had asked' : ', and only the one'}.`, kicked === 1 ? `Leaves behind ${a(best)} with a dent.` : null);
    const odd = ['icecream', 'tank', 'bus', 'police', 'duck', 'cow', 'footballer', 'cyclist'].find(k => kicks[k]);
    if (odd && kinds.length > 1) fact(4, 'odd', odd === 'police' ? `Kicked ${some(kicks.police, 'police')}, which is a crime.` : kicks[odd] === 1 ? `Once kicked ${a(odd)}.` : `Kicked ${some(kicks[odd], odd)} in all.`);
  } else if (lanes > 9) fact(3, 'kick', `Never kicked anything. Never kicked anyone.`, `Kicked nothing.`);
  const sat = R.hits.giant ? sum(R.hits.giant) : 0; if (sat) fact(4.5, 'tread', `Trod on ${num(sat)} ${sat === 1 ? 'vehicle' : 'vehicles'} while enormous.`, `As a giant, was not careful with ${num(sat)} ${sat === 1 ? 'vehicle' : 'vehicles'}.`);
  const slid = sum(R.hits.slide); if (slid) fact(3.4, 'slid', `Slid into ${num(slid)} ${slid === 1 ? 'vehicle' : 'vehicles'} and won.`);
  const ball = sum(R.hits.ball) + sum(R.hits.anvil); if (ball) fact(3, 'ball', `Hit ${num(ball)} ${ball === 1 ? 'thing' : 'things'} with heavy equipment.`);
  if (R.close) fact(2.6 + min(3, R.close / 5), 'close', `Was nearly hit ${times(R.close)}${killer ? '. Then properly' : ''}.`, `Had ${R.close === 1 ? 'one narrow escape' : `${num(R.close)} narrow escapes`}. ${killer ? 'Not this one.' : ''}`.trim());
  const top = Object.entries(R.powers).filter(([k]) => DID[k] && k !== 'c' && k !== 'b').sort((x, y) => y[1] + Math.random() * 0.9 - x[1] - Math.random() * 0.9); if (top[0]) fact(4 + min(2, top[0][1] / 3), 'power', `${DID[top[0][0]](top[0][1])}.`);
  if (top[1]) fact(3, 'power2', `${DID[top[1][0]](top[1][1])}.`, top[2] ? `${DID[top[1][0]](top[1][1])}, and ${DID[top[2][0]](top[2][1]).replace(/^./, c => c.toLowerCase())}.` : null);
  if (R.last && DID[R.last.key] && R.t - R.last.t < 4 && !roller) fact(4.4, 'last', `${DID[R.last.key](1).replace(/ once(, as practice)?$/, '')} ${max(1, round(R.t - R.last.t)) === 1 ? 'a second' : `${num(round(R.t - R.last.t))} seconds`} before the end. It did not help.`);
  if (forms.length > 1) fact(5.5, 'forms', born !== e.as ? `Born ${aWho(born)}. Died ${aWho(e.as)}.` : null, born !== e.as ? `Started out as ${aWho(born)}. This did not last.` : null, `Was also, at times, ${and(forms.filter(x => x !== e.as).slice(0, 4).map(aWho))}.`);
  if (worlds.length > 1) fact(4, 'worlds', `Had been ${and(worlds.slice(-4).map(place))}.`, `Travelled widely: ${num(worlds.length)} worlds in ${clock(R.t)}.`, `Saw ${num(worlds.length)} worlds and crossed as much of them as possible.`);
  if (e.next && e.next.n <= 8) fact(e.next.n < 4 ? 5.4 : 3, 'next', `Fell ${num(e.next.n)} ${e.next.n === 1 ? 'lane' : 'lanes'} short of ${title(e.next.name)}.`, `${Up(num(e.next.n))} more ${e.next.n === 1 ? 'lane' : 'lanes'} and it would have been ${title(e.next.name)}.`);
  if (C.bestCombo > 4) fact(2.8 + min(2, C.bestCombo / 25), 'combo', `Once hit ${num(C.bestCombo)} things in a row.`, `Best run of hits: ${C.bestCombo}. It ended.`);
  if (G.coins > 0) fact(2 + min(2, G.coins / 20), 'coins', `Leaves ${num(G.coins)} ${G.coins === 1 ? 'coin' : 'coins'}.`, `Died with ${num(G.coins)} ${G.coins === 1 ? 'coin' : 'coins'} unspent.`);
  if (broke) { const b = Object.entries(R.broke).sort((x, y) => y[1] - x[1])[0]; fact(3 + (R.broke.gnome ? 2 : 0), 'broke', R.broke.gnome ? `Broke ${some(R.broke.gnome, 'gnome')}. ${R.broke.gnome === 1 ? 'It was somebody’s' : 'They were somebody’s'}.` : `Broke ${some(b[1], b[0])}.`, Object.keys(R.broke).length === 1 ? `Destroyed public property, namely ${some(b[1], b[0])}.` : `Destroyed ${num(broke)} pieces of public property, including ${a(b[0])}.`); }
  const ride = Object.keys(R.rode); if (ride.length) fact(3.6, 'rode', `Could ride ${and(ride.map(r => `a ${r}`))}, up to a point.`, `Rode ${and(ride.map(r => `a ${r}`))}.`);
  if (R.clones) fact(4, 'clones', R.lost ? `Was cloned ${times(R.powers.c ?? 1)}. ${Up(num(R.lost))} of the ${num(R.clones)} clones died first.` : `Made ${num(R.clones)} clones.`);
  if (R.funerals && !R.own) fact(6, 'funeral', R.funeralsHit ? `Held a funeral for a clone. The funeral was hit by traffic.` : `Held a funeral for a clone.`);
  if (R.own) fact(8, 'own', R.own.hit ? `A funeral was held at once. It was also run over.` : `A funeral was held at once, on the road.`);
  if (R.moons) fact(6, 'moon', `Put ${R.moons === 1 ? 'a new moon' : `${num(R.moons)} new moons`} in the sky. ${R.moons === 1 ? 'It was traffic' : 'They were traffic'} until then.`, `Leaves ${R.moons === 1 ? 'one moon' : `${num(R.moons)} moons`}.`);
  for (const c of new Set(R.combos)) if (c !== 'moon' && FINDS[c]) fact(4.6, 'find', FINDS[c]);
  for (const g of R.games) {
    if (g.id === 'mission') fact(4.6, 'game', g.won ? (g.perfect ? `Delivered a pizza in space without a scratch.` : `Delivered a pizza in space.`) : `Was trusted with a pizza in space. It did not arrive.`);
    else if (g.id === 'ring') fact(7, 'wed', g.won ? `Got married on the way.` : `Was left at the altar with a toaster.`, g.won ? `Leaves behind a spouse, Pat, of ${clock(max(1, R.t - (g.at ?? 0)))}.` : `Nearly got married. The ring did not go on.`);
    else if (g.title) fact(4.2, 'game', g.won ? `Won at ${title(g.title)}.` : `Lost at ${title(g.title)}.`, g.won ? `Once won ${title(g.title)}.` : `Tried ${title(g.title)}. Lost.`);
  }
  const job = R.work.at(-1); if (job) fact(4.8, 'work', `Last thing typed at work: “${job.word}”.`, job.typos ? `Typed “${job.word}” at work, after ${num(job.typos)} ${job.typos === 1 ? 'typo' : 'typos'}.` : `Typed “${job.word}” at work without one mistake.`);
  if (R.ads.length) fact(3, 'ads', `Sat through ${R.ads.length === 1 ? 'an advert' : `${num(R.ads.length)} adverts`}.`, R.ads.includes('shop') ? `Bought a brick.` : null, `Spent some of this short life watching ${R.ads.length === 1 ? 'an advert' : 'adverts'}.`);
  const saw = [...new Set(R.events)].filter(x => SAW[x]); if (saw.length) fact(2.6, 'saw', ...SAW[pick(saw)]);
  const lived = [...new Set(R.events)].filter(x => LIVED[x]); if (lived.length) fact(4.7, 'lived', ...LIVED[pick(lived)]);
  if (R.nearest < 5 && !roller) fact(3.6, 'near', `${Chaser} once got within ${max(1, Math.ceil(R.nearest))} ${Math.ceil(R.nearest) <= 1 ? 'metre' : 'metres'}. This was ${a(killer ?? 'thing')}.`.replace(/ This was a thing\.$/, ''));
  if (!roller && chaser() === 'death' && lanes > 14) fact(2.4, 'outran', `Outran Death for ${clock(R.t)}. Did not outrun ${killer ? a(killer) : `the ${K}`}.`);
  if (R.undone) fact(5, 'undone', `Had already died ${times(R.undone)} in this run, and taken it back.`);
  if (R.spare) fact(4.5, 'spare', `Had a spare life. Used it.`);
  if (R.perfect) fact(3, 'perfect', `Timed ${R.perfect === 1 ? 'one kick' : `${num(R.perfect)} kicks`} perfectly.`);
  if (e.dog) fact(2, 'dog', `Was walking a dog at the time.`);
  if (e.giant) fact(5, 'big', `Was enormous at the time.`);
  if (R.jumps > 3) fact(1.4, 'jumps', `Jumped ${times(R.jumps)}.`, `Jumped ${times(R.jumps)}. Should perhaps have jumped ${times(R.jumps + 1)}.`);
  fact(2, 'time', `Lived for ${clock(R.t)}.`, `The whole thing took ${clock(R.t)}.`);
  if (R.best) fact(3.4, 'best', `It was a personal best.`, `Had never got this many points before.`);
  f.sort((x, y) => y.w - x.w);

  // who is left
  if (R.own?.hit) { if (R.own.left) e.near.set('clone', R.own.left); else e.near.delete('clone'); } // some of the mourners didn't make it
  const near = [...e.near.entries()], living = near.filter(([k]) => !['gnome', 'scarecrow'].includes(k)), kin = [];
  const call = { clone: x => `${num(x)} ${x === 1 ? 'clone' : 'clones'}`, driver: x => (x === 1 ? 'a driver without a car' : `${num(x)} drivers without cars`) };
  for (const [k, x] of living.sort(() => Math.random() - 0.5).slice(0, 3)) kin.push(call[k]?.(x) ?? `${num(x)} ${thing(k, x)}`);
  if (e.dog) kin.unshift('the dog'); if (killer && !sink && kin.length < 3) kin.push(e.near.has(killer) ? `the ${K} responsible` : `the ${K}`); if (near.some(([k]) => k === 'gnome') && kin.length < 3) kin.push('a gnome');
  const left = kin.length ? say([`Survived by ${and(kin)}.`, `Leaves behind ${and(kin)}.`, `${Up(N)} ${pl ? 'are' : 'is'} survived by ${and(kin)}.`]) : say([`Survived by nobody within 15 metres.`, tax || roller ? `Survived by ${tax ? 'the taxman' : 'Death'}, who is fine.` : `Survived by the road.`]);

  // the headline
  const lens = !sink && !roller, heads = [`${N}, ${lanes} ${title(laneWord)}`, `${N} ${pl ? 'Stop' : 'Stops'} Crossing`, `${N} ${pl ? 'Leave' : 'Leaves'} The Road`, `So Long, ${N}`, `${N} ${pl ? 'Die' : 'Dies'} on Lane ${e.lane}`];
  if (killer) heads.push(`It Was ${title(a(killer)).replace(/^An? /, m => m.toLowerCase())}`, `${title(K)} 1, ${N} 0`, `${N} ${pl ? 'Meet' : 'Meets'} ${title(K)}`, `${title(K)} Meets ${N}`);
  if (lens) heads.push(`${N} Found on Camera`, `${N} ${pl ? 'Hit' : 'Hits'} the Glass`);
  if (e.cause === 'water') heads.push(`${N} ${pl ? 'Miss' : 'Misses'} Log`, `River 1, ${N} 0`); if (e.cause === 'lava') heads.push(`The Floor Was Lava`, `${N}, Well Done`); if (e.cause === 'sauce') heads.push(`${N}, Now a Topping`, `Sauce 1, ${N} 0`);
  if (tax) heads.push('It Was Taxes', `Taxes 1, ${N} 0`, 'Not Death. The Other One'); else if (roller) heads.push('Death Catches Up', `Death 1, ${N} 0`, `${N} ${pl ? 'Slow' : 'Slows'} Down`);
  if (born !== e.as) heads.push(`Born ${title(aWho(born)).replace(/^A /, 'a ')}, Died ${title(aWho(e.as)).replace(/^A /, 'a ')}`);
  if (R.best && !short) heads.push('A Personal Best, and a Last'); if (R.moons) heads.push(`${N} ${pl ? 'Leave' : 'Leaves'} ${R.moons === 1 ? 'a Moon' : `${title(num(R.moons))} Moons`}`); if (e.atWork) heads.push(`${N} ${pl ? 'Die' : 'Dies'} at Work`);
  if (kicked > 9) heads.push(`${N}, Who Kicked ${kicked}, ${pl ? 'Are' : 'Is'} Gone`);
  const sheds = short ? [`${N}. Briefly.`, `${N}: That Was Quick`, lanes ? `${N}, ${lanes} ${title(laneWord)}` : `${N}, No Lanes`, `${N} Had Only Just Started`] : heads;

  const caption = say(lens ? [`${N}, touching the camera.`, `The last known photograph.`, `${N}, moments after ${killer ? `the ${K}` : 'it happened'}.`, `${N} against the glass.`, `Photograph taken at the time.`] : sink ? [`The spot. ${N} ${pl ? 'are' : 'is'} further down.`, `The ${K}, with ${n}.`, `Last seen here.`] : [`${N}, leaving.`, `${tax ? 'The taxman' : 'Death'} at work.`, `${N}, on the way out.`]);
  const bye = say(['In lieu of flowers, look both ways.', 'No flowers. They would only get run over.', 'Donations may be left in the road.', 'The road will reopen shortly.', 'Please drive on.', 'There will be another one along in a minute.', 'Those who wish to pay respects should use the crossing.', 'Mourners are asked to park sensibly.', 'We ask for privacy, and a crossing.', 'Black tie. Bright shoes. Look left.', 'Do try the next lane.', 'A minute’s silence would hold up traffic.', 'If you knew them, wave.', 'Press Space to be next.']);
  const used = new Set(), facts = [], most = short ? 1 : 6;
  for (const x of f) { if (facts.length >= most) break; if (used.has(x.id)) continue; used.add(x.id); facts.push(say(x.v)); }
  const opening = say(how), numbers = [['Lanes', lanes], ['Kicked', kicked], ['Near misses', R.close], ['Jumps', R.jumps], ['Coins', G.coins], ['Best combo', C.bestCombo], ['Broken', broke], ['Time', `${floor(R.t / 60)}:${String(floor(R.t % 60)).padStart(2, '0')}`], ['Points', C.points.toLocaleString('en-US')], ['Moons', R.moons], ['Clones', R.clones]].filter(([, v], i) => v || i === 0 || i === 1).slice(0, 7);
  const head = say(sheds); past.n++; keep();
  return { head, dates: `Lane 0 – Lane ${lanes}`, opening, facts, left, bye, caption, numbers, short, N, issue: past.n, species: e.as, lanes, focus: lens ? 0.5 : 0.52 };
}

// ---------- the page ----------
let png = null, photo = null, page = null, shown = false, wanted = false, stage = 0, text = null, lastLook = '', grain = null;
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function wrap(x, words, width) { // width may depend on the line number
  const out = []; let line = '';
  for (const w of words.split(' ')) { const next = line ? `${line} ${w}` : w; if (line && x.measureText(next).width > (typeof width === 'function' ? width(out.length) : width)) { out.push(line); line = w; } else line = next; }
  if (line) out.push(line); return out;
}
const rule = (x, y, h = 2, l = 60, r = W - 60) => { x.fillStyle = INK; x.fillRect(l, y, r - l, h); };
function paper(x, H) {
  x.fillStyle = '#efe9da'; x.fillRect(0, 0, W, H);
  if (!grain) { grain = cv(256, 256); const g = grain.getContext('2d'), d = g.createImageData(256, 256); for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 13; } g.putImageData(d, 0, 0); }
  x.fillStyle = x.createPattern(grain, 'repeat'); x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(80,66,40,.16)'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, H * 0.5); x.lineTo(W, H * 0.5); x.stroke(); // where it was folded
}
function fitHead(x, s, w, big, lines = 2) { for (let z = big; z > 40; z -= 4) { x.font = `900 ${z}px ${HEAD}`; const l = wrap(x, s, w); if (l.length <= lines && l.every(t => x.measureText(t).width <= w)) return { z, l }; } return { z: 40, l: wrap(x, s, w) }; }
function lines(x, l, cx, y, lh, align = 'left') { x.textAlign = align; l.forEach((t, i) => x.fillText(t, cx, y + i * lh)); x.textAlign = 'left'; return y + l.length * lh; }
function print(x, px, py, w, h, shape) { // the photograph, in newspaper grey
  const s = photo, k = max(w / s.width, h / s.height) * s.zoom, sw = w / k, sh = h / k, sx = max(0, min(s.width - sw, s.at[0] * s.width - sw / 2)), sy = max(0, min(s.height - sh, s.at[1] * s.height - sh * 0.42));
  x.save(); x.beginPath(); if (shape === 'oval') x.ellipse(px + w / 2, py + h / 2, w / 2, h / 2, 0, 0, 7); else x.rect(px, py, w, h); x.clip();
  x.filter = `grayscale(1) contrast(1.22) brightness(${s.light})`; x.drawImage(s, sx, sy, sw, sh, px, py, w, h); x.filter = 'none';
  x.globalCompositeOperation = 'multiply'; x.fillStyle = '#efe6d2'; x.fillRect(px, py, w, h); x.fillStyle = dots(x); x.fillRect(px, py, w, h); x.restore();
  x.strokeStyle = INK; x.lineWidth = 3; x.beginPath(); if (shape === 'oval') x.ellipse(px + w / 2, py + h / 2, w / 2, h / 2, 0, 0, 7); else x.rect(px, py, w, h); x.stroke();
}
let dotTile = null; const dots = x => { if (!dotTile) { dotTile = cv(6, 6); const d = dotTile.getContext('2d'); d.fillStyle = 'rgba(30,26,20,.2)'; for (const [a, b] of [[1.5, 1.5], [4.5, 4.5]]) { d.beginPath(); d.arc(a, b, 1.15, 0, 7); d.fill(); } } return x.createPattern(dotTile, 'repeat'); };
function masthead(x, t) {
  x.fillStyle = INK; x.font = `700 94px ${BLACK}`; x.textAlign = 'center'; x.fillText('The Evening Kerb', W / 2, 122);
  rule(x, 150, 4); rule(x, 158, 1); x.font = `400 25px ${SERIF}`; x.textAlign = 'left'; x.fillText(`No. ${t.issue}`, 62, 188); x.textAlign = 'center'; x.fillText('OBITUARIES', W / 2, 188); x.textAlign = 'right'; x.fillText('One life', W - 62, 188); x.textAlign = 'left'; rule(x, 202, 2); return 202;
}
// the running text, shrunk and then trimmed until it fits
function body(x, t, y, bottom, width, left = 62, big = 40, small = 31, align = 'left') {
  let facts = [...t.facts];
  for (;;) {
    const s = [t.opening, ...facts].join(' ');
    for (let z = big; z >= small; z -= z - 2 < small && z > small ? z - small : 2) {
      x.font = `400 ${z}px ${SERIF}`; const lh = round(z * 1.3), a1 = wrap(x, s, typeof width === 'function' ? i => width(y + i * lh) : width); x.font = `italic 400 ${z}px ${SERIF}`; const from = a1.length + 0.45, a2 = wrap(x, t.left, typeof width === 'function' ? i => width(y + (i + from) * lh) : width), end = y + (a1.length + a2.length + 0.45) * lh;
      if (end > bottom && !(z === small && !facts.length)) continue;
      x.fillStyle = INK; x.font = `400 ${z}px ${SERIF}`; const cx = align === 'center' ? W / 2 : left, y2 = lines(x, a1, cx, y + z * 0.8, lh, align); x.font = `italic 400 ${z}px ${SERIF}`; return lines(x, a2, cx, y2 + lh * 0.45, lh, align) - z * 0.8;
    }
    facts.pop();
  }
}
const footer = (x, t, H) => { rule(x, H - 92, 2); x.fillStyle = INK; x.font = `italic 400 30px ${SERIF}`; x.textAlign = 'center'; x.fillText(t.bye, W / 2, H - 48); x.textAlign = 'left'; };
const small = (x, s, cx, y, w, align = 'left') => { x.fillStyle = SOFT; x.font = `italic 400 26px ${SERIF}`; const e = lines(x, wrap(x, s, w), cx, y, 32, align); x.fillStyle = INK; return e; };

const LOOKS = {
  wide(x, t, H) { // a big photograph, and the story under it
    let y = masthead(x, t); const h = fitHead(x, t.head, W - 120, 104); y += h.z * 0.98 + 14; x.font = `900 ${h.z}px ${HEAD}`; y = lines(x, h.l, W / 2, y, h.z * 1.04, 'center') - h.z * 0.62;
    x.font = `400 32px ${SERIF}`; x.textAlign = 'center'; x.fillText(t.dates, W / 2, y + 26); x.textAlign = 'left'; y += 50; print(x, 60, y, W - 120, 440); y += 474; y = small(x, t.caption, 62, y, W - 124); body(x, t, y + 6, H - 110, W - 124); footer(x, t, H);
  },
  side(x, t, H) { // the photograph on the right, and the story runs round it
    let y = masthead(x, t); const h = fitHead(x, t.head, W - 120, 116); y += h.z * 0.98 + 10; x.font = `900 ${h.z}px ${HEAD}`; y = lines(x, h.l, 60, y, h.z * 1.04) - h.z * 0.62;
    x.font = `400 32px ${SERIF}`; x.fillText(t.dates, 62, y + 26); y += 50; rule(x, y, 1); y += 24; const top = y, pw = 460, ph = 520; print(x, W - 60 - pw, top, pw, ph); const under = small(x, t.caption, W - 60 - pw, top + ph + 34, pw);
    body(x, t, top - 6, H - 110, yy => (yy < under - 4 ? W - 120 - pw - 36 : W - 124)); footer(x, t, H);
  },
  oval(x, t, H) { // the formal one, with the ribbon
    x.strokeStyle = INK; x.lineWidth = 12; x.strokeRect(34, 34, W - 68, H - 68); x.lineWidth = 2; x.strokeRect(50, 50, W - 100, H - 100);
    x.save(); x.beginPath(); x.rect(34, 34, 240, 240); x.clip(); x.translate(34, 34); x.rotate(-Math.PI / 4); x.fillStyle = INK; x.fillRect(-200, 120, 400, 40); x.restore();
    x.fillStyle = INK; x.font = `400 27px ${SERIF}`; x.textAlign = 'center'; x.fillText(`The Evening Kerb, No. ${t.issue}`, W / 2, 104); x.textAlign = 'left';
    print(x, W / 2 - 210, 136, 420, 510, 'oval'); let y = 690; y = small(x, t.caption, W / 2, y, 760, 'center'); const h = fitHead(x, t.head, W - 210, 84); y += h.z * 0.86; x.font = `900 ${h.z}px ${HEAD}`; y = lines(x, h.l, W / 2, y, h.z * 1.04, 'center') - h.z * 0.62; x.font = `400 32px ${SERIF}`; x.textAlign = 'center'; x.fillText(t.dates, W / 2, y + 24); x.textAlign = 'left';
    body(x, t, y + 48, H - 152, W - 210, 105, 37, 30, 'center'); x.font = `italic 400 30px ${SERIF}`; x.textAlign = 'center'; x.fillText(t.bye, W / 2, H - 88); x.textAlign = 'left';
  },
  numbers(x, t, H) { // the life, added up
    let y = masthead(x, t); const h = fitHead(x, t.head, W - 120, 104); y += h.z * 0.98 + 10; x.font = `900 ${h.z}px ${HEAD}`; y = lines(x, h.l, 60, y, h.z * 1.04) - h.z * 0.62; x.font = `400 32px ${SERIF}`; x.fillText(t.dates, 62, y + 26); y += 52;
    const ph = 420, pw = 560, bx = 60 + pw + 28, bw = W - 60 - bx; print(x, 60, y, pw, ph); x.strokeStyle = INK; x.lineWidth = 3; x.strokeRect(bx, y, bw, ph); x.fillStyle = INK; x.fillRect(bx, y, bw, 56); x.fillStyle = '#efe9da'; x.font = `700 30px ${SERIF}`; x.textAlign = 'center'; x.fillText('In numbers', bx + bw / 2, y + 38); x.fillStyle = INK;
    const row = (ph - 70) / max(5, t.numbers.length); t.numbers.forEach(([k, v], i) => { const ry = y + 62 + row * (i + 0.66); x.font = `400 30px ${SERIF}`; x.textAlign = 'left'; x.fillText(k, bx + 20, ry); x.font = `700 36px ${SERIF}`; x.textAlign = 'right'; x.fillText(String(v), bx + bw - 20, ry); if (i) { x.fillStyle = 'rgba(28,26,23,.3)'; x.fillRect(bx + 20, y + 62 + row * i, bw - 40, 1); x.fillStyle = INK; } }); x.textAlign = 'left';
    y = small(x, t.caption, 62, y + ph + 34, pw); body(x, t, y + 8, H - 110, W - 124); footer(x, t, H);
  },
  notice(x, t, H) { // a very short life gets a very short notice
    x.strokeStyle = INK; x.lineWidth = 10; x.strokeRect(40, 40, W - 80, H - 80); x.lineWidth = 2; x.strokeRect(56, 56, W - 112, H - 112); x.fillStyle = INK; x.font = `400 27px ${SERIF}`; x.textAlign = 'center'; x.fillText(`The Evening Kerb, No. ${t.issue}`, W / 2, 112); x.textAlign = 'left'; rule(x, 132, 2, 400, W - 400);
    const h = fitHead(x, t.head, W - 200, 92); let y = 132 + h.z * 1.1; x.font = `900 ${h.z}px ${HEAD}`; y = lines(x, h.l, W / 2, y, h.z * 1.04, 'center') - h.z * 0.62; x.font = `400 32px ${SERIF}`; x.textAlign = 'center'; x.fillText(t.dates, W / 2, y + 24); x.textAlign = 'left'; y += 52;
    const ph = min(470, H - y - 390); print(x, W / 2 - 300, y, 600, ph); y = small(x, t.caption, W / 2, y + ph + 34, 760, 'center'); body(x, t, y + 6, H - 140, W - 220, 110, 38, 30, 'center'); x.font = `italic 400 28px ${SERIF}`; x.textAlign = 'center'; x.fillText(t.bye, W / 2, H - 84); x.textAlign = 'left';
  },
};
function compose() {
  const t = text, H = t.short ? 1120 : 1350, c = $('obit'), look = t.short ? 'notice' : pick(Object.keys(LOOKS).filter(k => k !== 'notice' && k !== lastLook)); lastLook = look; t.look = look;
  c.width = W; c.height = H; const x = c.getContext('2d'); x.textBaseline = 'alphabetic'; paper(x, H); LOOKS[look](x, t, H); page = c;
  c.style.aspectRatio = `${W}/${H}`; c.style.setProperty('--r', W / H); c.setAttribute('aria-label', `Obituary. ${t.head}. ${t.dates}. ${t.opening} ${t.facts.join(' ')} ${t.left} ${t.bye}`);
}

// ---------- when ----------
export async function warmObit() { // the fonts, long before anybody dies
  if (!grain) { const c = cv(8, 8); paper(c.getContext('2d'), 8); }
  const css = document.querySelector('link[href*="css2?"]'); if (css && css.media !== 'all') await new Promise(r => css.addEventListener('load', r)); // their list loads late, so as not to hold up the game
  for (const f of ['700 40px "UnifrakturCook"', '900 40px "Playfair Display"', '400 30px "Old Standard TT"', 'italic 400 30px "Old Standard TT"', '700 30px "Old Standard TT"']) document.fonts?.load(f).catch(() => {});

}
const spot = new THREE.Vector3(), face = p => { p.rig.head.getWorldPosition(spot).project(G.camera); return (1 - spot.y) / 2; }; // how far down the screen the head is, 0 to 1
export function obitFrame(canvas) { // once a frame while dead, straight after the picture is drawn
  const p = G.player, t = p.deathT; if (!R.end) return;
  const now = R.end.cause === 'roller' ? t > 0.12 : ['water', 'lava', 'sauce'].includes(R.end.cause) ? t > 0.25 : (p.stuck && t > 0.75 && face(p) > 0.4) || t > 1.9; // the face slides into the picture
  if (!photo && now) { const k = min(1, 1100 / canvas.width); photo = cv(round(canvas.width * k), round(canvas.height * k)); photo.getContext('2d').drawImage(canvas, 0, 0, photo.width, photo.height); const y = face(p); photo.zoom = p.stuck ? 1 : 1.7; photo.light = R.end.cause === 'roller' ? 1.7 : 1.06; // it gets dark when they catch you
    photo.at = [max(0.2, min(0.8, (spot.x + 1) / 2)), max(0.2, min(0.8, y))]; return; }
  if (!p.shown || !photo) return;
  const wait = mourning() || (R.own && !R.own.hit && t < 6); // let the family finish
  if (stage === 0 && (wanted || (t > 2 && !(wait && t < 7)))) { text = write(); stage = 1; return; }
  if (stage === 1) { compose(); stage = 2; return; }
  if (stage === 2 && (wanted || t > 2.7)) { stage = 3; shown = true; $('obit').hidden = false; sfx.whoosh(); if (wanted) save(); else { const mine = text; page.toBlob(b => { if (text === mine) png = b; }, 'image/png'); } }
}
export function closeObit(rewound) {
  if (rewound && R.end) { count('undone'); R.end = null; R.own = null; R.trainKick = 0; }
  png = photo = page = null; shown = wanted = false; stage = 0; $('obit').hidden = true;
}
export function saveObit() { if (!R.end) return; if (page) { if (!shown) { wanted = true; return; } save(); } else wanted = true; }
function save() {
  wanted = false; const name = `life-${text.species}-${text.lanes}-lanes.png`;
  const u = png ? URL.createObjectURL(png) : page.toDataURL('image/png'), l = document.createElement('a'); l.href = u; l.download = name; l.click(); if (png) setTimeout(() => URL.revokeObjectURL(u), 4000); sfx.stamp();
  const s = $('saveBtn'), was = s.innerHTML; if (!s.dataset.said) { s.dataset.said = 1; s.innerHTML = '<b>S</b> saved'; setTimeout(() => { s.innerHTML = was; delete s.dataset.said; }, 1400); }
}
export const obitText = () => text; // for testing
