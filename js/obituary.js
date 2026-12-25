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
  'luggage cart': ['luggage cart', 'luggage carts'], 'airport buggy': ['airport buggy', 'airport buggies'], 'cabin crew': ['line of cabin crew', 'lines of cabin crew'], 'passenger jet': ['passenger jet', 'passenger jets'], 'baggage tug': ['baggage tug', 'baggage tugs'], 'flight of steps': ['flight of steps', 'flights of steps'], 'runaway suitcase': ['runaway suitcase', 'runaway suitcases'], suitcase: ['suitcase', 'suitcases'],
  'flatbed trolley': ['flatbed trolley', 'flatbed trolleys'], 'child on a trolley': ['child on a trolley', 'children on trolleys'], wardrobe: ['walking wardrobe', 'walking wardrobes'], forklift: ['forklift', 'forklifts'], 'giant meatball': ['giant meatball', 'giant meatballs'],
  bed: ['hospital bed', 'hospital beds'], wheelchair: ['racing wheelchair', 'racing wheelchairs'], 'tea trolley': ['tea trolley', 'tea trolleys'], lodger: ['very tall stranger in a party hat', 'very tall strangers in party hats'],
  'bust of Dave': ['bust of Dave', 'busts of Dave'], 'pile of sheet music': ['pile of sheet music', 'piles of sheet music'], candelabra: ['candelabra', 'candelabras'],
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
const who = k => WHO[k] ?? title(String(k)), many = k => k === 'pigeons'; export const aWho = k => (many(k) ? 'three pigeons' : `a ${who(k).toLowerCase()}`);
export const PLACES = { ROADS: 'on the road', RIVER: 'at the river', 'INSIDE A PIZZA': 'inside a pizza', OLYMPICS: 'at the Olympics', 'THE BIG MATCH': 'at the big match', SUBWAY: 'in the subway', 'THE FLOOR IS LAVA': 'where the floor is lava', SPACE: 'in space', 'SKATE PARK': 'at the skate park', 'THE WEDDING': 'at a wedding', 'THE PINBALL MACHINE': 'inside a pinball machine', 'BIG DAVE\u2019S SMALL PIANO': 'inside a small piano', OFFICE: 'at the office', SUPERMARKET: 'at the supermarket', AIRPORT: 'at the airport', 'FLATP\u00c5KK': 'in a furniture shop', 'THE WAITING ROOM': 'in a hospital waiting room', 'EARLY MORNING GAS STATION': 'at a gas station early in the morning', 'THE BACKROOMS': 'in the backrooms' };
const place = t => PLACES[t] ?? `in a place called ${title(t)}`;

// the worlds worth boasting about, best first
const GRAND = ['INSIDE A PIZZA', 'SPACE', 'THE PINBALL MACHINE', 'BIG DAVE\u2019S SMALL PIANO', 'THE FLOOR IS LAVA', 'OLYMPICS', 'THE BIG MATCH', 'THE WEDDING', 'SUBWAY', 'RIVER', 'SKATE PARK', 'SUPERMARKET', 'OFFICE', 'AIRPORT', 'FLATP\u00c5KK', 'THE WAITING ROOM', 'THE BACKROOMS'];

// Obituaries are written the way a local paper would write them: whole sentences, joined up, and a straight face.
// § is the one who died: "They", or the name when "They" has been used. §was is that with was or were.
const span = s => { s = max(1, round(s)); return s < 90 ? `${num(s)} ${s === 1 ? 'second' : 'seconds'}` : `about ${num(round(s / 60))} minutes`; }; // how long, to say out loud
const MOTOR = new Set(['car', 'taxi', 'police', 'moto', 'truck', 'bus', 'icecream', 'monster', 'tank', 'banana car']);
const headline = s => title(s).replace(/ (A|An|The|In|On|Of|With)(?= )/g, m => m.toLowerCase()); // small words stay small
const again = n => (n === 1 ? '' : ` ${times(n)}`);
// the keys. who: after "Frog, who". say: a sentence of its own. last: "The last thing they did was"
const DID = {
  a: { who: n => `had dropped ${n === 1 ? 'an anvil' : `${num(n)} anvils`} on the traffic`, say: n => `§ dropped ${n === 1 ? 'an anvil' : `${num(n)} anvils`} on the traffic, which drove on, only flatter.`, last: 'drop an anvil' },
  d: { who: () => `had turned the sun into a mirror ball`, say: n => `§ turned the sun into a mirror ball${again(n)} and got the traffic to dance, which is more than the council has managed.`, last: 'start a disco' },
  e: { who: n => `had caused ${n === 1 ? 'an earthquake' : `${num(n)} earthquakes`}`, say: n => `§was behind ${n === 1 ? 'the earthquake' : n === 2 ? 'both earthquakes' : `all ${num(n)} earthquakes`} that readers have been writing in about.`, last: 'start an earthquake' },
  f: { who: () => `could burp fire`, say: n => `There is no polite way to say that they burped ${n === 1 ? 'a fireball' : `${num(n)} fireballs`} in public, so we will just say it.`, last: 'burp a fireball' },
  g: { who: () => `had been enormous for part of the journey`, say: () => `§was enormous for part of the journey and the usual size for the rest, and it was the rest that caused the trouble.` },
  h: { who: () => `had floated some of the way by the head`, say: n => `§ blew up like a balloon from the neck and floated off${again(n)}. Nobody had told them they could do that.`, last: 'float off by the head' },
  i: { who: () => `had been invisible for part of the journey`, say: () => `§was invisible for some of the journey, except for the eyes, and that was worse.`, last: 'turn invisible' },
  j: { who: () => `had flown some of the way on a bottle of fizzy drink`, say: () => `§ flew some of the way on a two-litre bottle of fizzy drink. The rest had to be done at road level.`, last: 'take off on a bottle of fizzy drink' },
  l: { who: () => `could shoot lasers from the eyes`, say: () => `§ had lasers for eyes, and the scorch marks on the road are theirs.`, last: 'switch on the laser eyes' },
  m: { who: () => `had made it rain burning cows`, say: n => `§ made burning cows fall out of the sky${again(n)}. The weather forecast had said nothing about cows.`, last: 'make it rain burning cows' },
  n: { who: () => `had already been a ghost that day`, say: n => `§ had already been a ghost${again(n)} that day, so there should not be much to learn.` },
  o: { who: () => `had stopped the traffic by singing opera at it`, say: () => `§ sang opera in the road until the windscreens broke and the traffic stopped, and most professionals would settle for that.`, last: 'sing opera' },
  p: { who: () => `had got ahead by breaking wind`, say: n => `§ found that breaking wind made them go faster, and did it ${n === 1 ? 'in front of everybody' : times(n)}.`, last: 'break wind' },
  q: { who: () => `had turned the cars into giant rubber ducks`, say: n => `§ turned the cars into giant rubber ducks${again(n)}, but a duck that size will still kill you.`, last: 'turn the cars into rubber ducks' },
  s: { who: () => `had not always looked like that`, last: 'become somebody else' },
  t: { who: () => `had stuck a very long tongue out at the traffic`, say: n => `§ stuck a very long tongue out at the traffic${again(n)}, and traffic has a long memory.`, last: 'stick out a very long tongue' },
  u: { who: () => `had turned the whole world upside down`, say: n => `§ turned the world upside down${again(n)}, for no reason that anybody has been able to give us.`, last: 'turn the world upside down' },
  w: { who: () => `had come out with a wrecking ball`, say: () => `§ crossed some of the lanes swinging a wrecking ball, a job that normally takes two people and a permit.`, last: 'swing a wrecking ball' },
  x: { who: () => `had already exploded that day`, say: n => `§ had already exploded${again(n)} that day, on purpose, and got over it.`, last: 'explode on purpose' },
  y: { who: () => `had been helped along by an enormous hand from the sky`, say: n => `An enormous hand came out of the sky${again(n)} and carried them over part of the road. It was not there at the end.`, last: 'get a lift from an enormous hand' },
  z: { who: () => `had been able to stop time`, say: n => (n === 1 ? `§ stopped time, had a look round, and let it start again.` : `§ stopped time ${times(n)}, and each time let it start again.`), last: 'stop time' },
  ',': { who: () => `had been the size of a comma`, say: () => `§ shrank to the size of a comma and the traffic went straight over the top. The mistake was growing back.`, last: 'shrink to the size of a comma' },
  '.': { who: () => `had told the traffic to stop`, say: n => `§ told the traffic to stop${again(n)}, and it did, for three seconds${n === 1 ? '' : ' each time'}.`, last: 'tell the traffic to stop' },
  '/': { who: () => `had taken a sword to the traffic`, say: n => `§ cut the traffic in half with a sword${again(n)}, and found that this makes twice as much of it.`, last: 'swing a sword at the traffic' },
};
// what the paper has to say about whatever did it
const AFTER = {
  car: ['We have had to print that sentence before, and expect to again.', 'It is the usual way to go around here.', 'The car was doing nothing unusual, for a car.', 'Witnesses agree that it was coming from the side, as cars do.', 'The road had been there for some time, and so had the traffic.', 'It was not a special car. There were several others just like it.'], taxi: ['There is never a taxi when you want one, and then there is.'], police: ['The police were first on the scene, having caused it.'], moto: ['It was very loud, which should have helped.'],
  truck: ['There was no arguing with it.', 'A truck has the right of way in the sense that matters.'], bus: ['People will tell you that a bus never comes.', 'Readers waiting for a bus are asked to do it from the pavement.'], icecream: ['There is no dignified way to print that, and we did try.'], monster: ['Going over things is what they are for.'], tank: ['A tank weighs about sixty tonnes, so it was quick.'],
  cyclist: ['Letters about cyclists may be sent to the usual address, where nobody reads them.'], footballer: ['Neither side has claimed him.'], football: ['We are aware of how small a football is.'], train: ['A train cannot swerve, and has never pretended otherwise.'], cutter: ['It is not a thing we had thought to warn people about.'], asteroid: ['Space is almost completely empty, so this took some doing.'],
  skater: ['It was over very quickly, though not very smoothly.'], scooter: ['Several readers will have been expecting something bigger.', 'It was the kind you push with one foot.'], board: ['Skateboarding has been called dangerous for years, but never for this reason.'], sweeper: ['The one comfort is that a street sweeper leaves nothing to clear up.'],
  duck: ['We have checked the spelling, and it was a duck.'], cow: ['We would like to stress that this was a cow.'], 'banana car': ['Please do not write in to ask whether it slipped.'],
  chair: ['An office chair has no engine, and that makes it worse.'], 'manned chair': ['Things will be awkward on Monday.'], 'manned race': ['It is not known who won.'], race: ['It is not known who won.'], copier: ['We would run this notice on both sides, but it seems unkind.'], mail: ['The post must get through, and it did.'], cooler: ['Now people really do have something to talk about around it.'], meeting: ['It is the first meeting we have heard of that got anything done.'],
  trolley: ['Anybody who has tried to steer one will understand.'], 'manned trolley': ['Anybody who has tried to steer one will understand.'], stack: ['Those take a long time to go past, and this one was no exception.'], scrubber: ['The floor, at least, is spotless.'],
  rice: ['Rice is thrown for luck, but it never says whose.'], cork: ['The champagne was for somebody else.'], cake: ['Cake is usually a much slower way to go.'], scoot: ['She is very young, and nobody is to say anything to her about it.'], groom: ['He was running away from somebody else at the time, so it was not personal.'], dance: ['We have not been able to find out what the dance was.'], chrome: ['In a pinball machine the ball has right of way.'],
  'piano hammer': ['It was aiming for the string.', 'It played one note, and we are told that it was in tune.'], metronome: ['It did not miss a beat.'], 'piano stool': ['Most people have a piano stool under them.'],
};
// earlier the same day
const LIVED = { mum: ['Frog’s mother had rung not long before, and will be ringing again.', 'Frog’s mother rang on the way, which is always when she rings.'], rent: ['Their landlord had been in touch about the rent, and is now showing people round.'], school: ['§ had bumped into somebody from school, who will be able to tell the others.'], battery: ['Their phone had been down to one per cent, and for a while that had seemed like the main problem.'], umbrella: ['§ had an umbrella for some of it, but it was the wrong sort of day for one.'], parcel: ['A parcel was on its way to them that day. Try next door.'], wasp: ['§ had been bothered by a wasp earlier, and may have thought that was the worst of it.'], gum: ['§ had trodden in chewing gum earlier, back when that counted as bad luck.'], walkers: ['§ had been stuck behind some slow walkers, and we have decided to blame them.'], alarm: ['An alarm clock had told them to get up. They would have done better to stay in bed.'] };
const SAW = { stampede: ['§ lived through a stampede of businessmen who were late for a meeting.'], bigDuck: ['An enormous rubber duck had crossed the same road earlier with no trouble at all.'], airDrop: ['Barrels had fallen on them from the sky earlier, and not one of those did the job.'], night: ['The sun had gone out for a bit that day, and in hindsight that was a hint.'], moon: ['There had been a short spell of low gravity, but it did not last.'], rushHour: ['Some of the crossing was done in rush hour, against all advice.'] };
const FINDS = { cowduck: ['§ crossed a cow with a duck, and the results fell out of the sky.'], fireworks: ['§ let off their own clones as fireworks, and the clones spelled out the score.'], statues: ['§ held a disco and then turned everybody in it to stone.'], anvils: ['§ spun on the spot with a ring of anvils, and people gave them room.'], voice: ['§ sang opera while invisible, and the traffic left.'], fuel: ['§ took off by mixing fizzy drink with a burst of wind, so please do not try it at home.'] };
// things people kick that need explaining, and things that got broken
const ODD = { police: () => `One of the things they kicked was a police car, which is an offence, though it is too late to do much about it.`, icecream: () => `One of the things they kicked was an ice cream van, so not everybody will be sorry.`, tank: () => `One of the things they kicked was a tank, and it was the tank that left.`, footballer: () => `One of the things they kicked was a footballer. That is the wrong way round.`, cow: () => `One of the things they kicked was a cow, and we have had letters.`, duck: () => `One of the things they kicked was a giant rubber duck.`, cyclist: () => `One of the things they kicked was a cyclist, and we have had letters. Most of them were in favour.`, bus: () => `One of the things they kicked was a bus, and anyone still waiting for it should go home.` };
const SMASHED = { gnome: n => (n === 1 ? `§ also broke a garden gnome, and the gnome will have its own notice on Thursday.` : `§ also broke ${num(n)} garden gnomes, and there will be a separate page for them on Thursday.`), papers: () => `§ smashed a newspaper box on the way, and we are trying to be fair about it.`, mailbox: () => `§ knocked over a postbox, so some of the sympathy cards may be late.`, meter: () => `§ destroyed a parking meter, and several people have asked where to send flowers.`, bench: () => `§ broke a bench, so mourners will have to stand.`, hydrant: () => `§ broke a fire hydrant, and somebody should probably see to that.`, scarecrow: () => `§ also knocked down a scarecrow. The crows have sent a card.` };

// ---------- not saying the same thing twice ----------
const KEY = 'crossanything.obits'; let past = { n: 0, said: [] };
try { past = { ...past, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch {}
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(past)); } catch {} };
const NUMS = new RegExp(`\\b(${SMALL.slice(1).join('|')})\\b`, 'gi'), mark = s => s.replace(/[\d,]+/g, '#').replace(NUMS, '#').replace(new RegExp(Object.values(WHO).join('|'), 'gi'), '@').slice(0, 44); // the wording, whatever the numbers were
const age = s => { const i = past.said.lastIndexOf(mark(s)); return i < 0 ? 999 : past.said.length - i; };
// so: what this obituary has already said. Anything that would repeat one of its habits waits for another day.
const HABITS = [/, which|, who/, /, and (it|there|they|this|that|the|nobody|anyone|somebody|several|people|most|may|we)\b/, /\b(we|our|us)\b/i, /\bletters?\b/, /, but\b/, /, so\b/, /\bearlier|not long before|that day\b/, /some of the/, /\blast\b/, /\bhad already\b/, /\bclones?\b/, /things they kicked/, /\b(seconds?|minutes?)\b/, /on the way/], clash = (s, so) => HABITS.filter(h => h.test(s) && h.test(so)).length;
function say(list, so = '') { const l = list.filter(Boolean); if (!l.length) return ''; const least = min(...l.map(x => clash(x, so))), ok = l.filter(x => clash(x, so) === least), old = max(...ok.map(age)), s = pick(ok.filter(x => age(x) === old)); past.said.push(mark(s)); if (past.said.length > 260) past.said.splice(0, past.said.length - 260); return s; }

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

// the one good ending (bench.js)
function peaceful() {
  const e = R.end, lanes = max(e.lanes, e.lane), N = who(e.as), pl = many(e.as), kicked = Object.values(R.hits.kick ?? {}).reduce((s, v) => s + v, 0), tax = chaser() === 'taxes';
  const facts = [`They had crossed ${num(lanes)} lanes to get there${R.t > 60 ? `, which took ${span(R.t)}` : ''}.`, tax ? 'The taxman had followed them the whole way. When he found them he took off his hat, sat down beside them and did not bring up the money.' : 'Death had followed them the whole way. When it found them it sat down beside them, and it did not hurry them.'];
  if (kicked > 4) facts.splice(1, 0, `They had kicked ${num(kicked)} things on the way, and it is thought that all of them have been forgiven.`);
  const head = say([`${N} ${pl ? 'Sit' : 'Sits'} Down`, `${N} ${pl ? 'Find' : 'Finds'} a Bench`, `A Good Evening for ${N}`, `${N} ${pl ? 'Stay' : 'Stays'} for the Sunset`]); past.n++; keep();
  return { head, dates: `Lane 0 – Lane ${lanes}`, opening: say([`${N} died peacefully on lane ${num(e.lane)}, on a bench, watching the sun go down.`, `${N} reached a bench on lane ${num(e.lane)}, sat down to watch the sunset, and decided to stay.`]), facts, left: 'The bench is still there, and anybody who gets that far is welcome to use it.', bye: 'The family says there is no need to rush.', caption: `${N}, on the ${R.side ?? 'left'}, with somebody they had known for a long time.`,
    numbers: [['Lanes', lanes], ['Kicked', kicked], ['Jumps', R.jumps], ['Coins', G.coins], ['Time', `${floor(R.t / 60)}:${String(floor(R.t % 60)).padStart(2, '0')}`], ['Sat down', span(R.sat ?? 1)], ['Points', C.points.toLocaleString('en-US')]].filter(([, v]) => v), short: false, N, issue: past.n, species: e.as, lanes, focus: 0.5 };
}
function write() {
  if (R.end.cause === 'bench') return peaceful();
  const e = R.end, sink = ['water', 'lava', 'sauce', 'drain', 'bags', 'dark'].includes(e.cause), roller = e.cause === 'roller', tax = roller && chaser() === 'taxes', Chaser = chaser() === 'taxes' ? 'The taxman' : 'Death';
  const N = who(e.as), pl = many(e.as), was = pl ? 'were' : 'was', lanes = e.lanes, short = lanes < 6 || R.t < 4;
  const killer = e.what ?? (sink || roller || ['scan', 'hill', 'space'].includes(e.cause) ? null : e.cause), K = killer ? thing(killer) : { water: 'river', lava: 'lava', sauce: 'sauce', drain: 'drain', bags: 'baggage belt', scan: 'price scanner', hill: 'hill', space: 'pizza planet', dark: 'dark' }[e.cause] ?? (tax ? 'taxes' : 'Death'), aK = killer ? a(killer) : `the ${K}`;
  const sum = o => Object.values(o ?? {}).reduce((s, v) => s + v, 0), kicks = R.hits.kick ?? {}, kicked = sum(kicks), laneWord = lanes === 1 ? 'lane' : 'lanes', born = R.forms[0] ?? e.as, forms = [...new Set(R.forms)];
  const worlds = [...new Set(R.worlds)], broke = sum(R.broke), f = [], q = R.powers, things = (n, w = 'vehicle') => `${num(n)} ${w}${n === 1 ? '' : 's'}`;
  const fact = (w, id, v, lead) => f.push({ w: w + rand(0, 3.2), id, v: v.filter(Boolean), lead }); // lead: what comes after "Frog, who"

  // how it ended
  const on = `on lane ${e.lane}`, at = e.place === 'ROADS' ? on : `${on}, ${place(e.place)}`, there = e.place === 'ROADS' ? on : place(e.place), side = e.dir ? (e.dir > 0 ? 'left' : 'right') : '', aged = span(R.t), wed = R.games.find(g => g.id === 'ring' && g.won);
  // end: "was killed by a bus on lane 9". open: whole sentences. after: a second sentence that goes with any of them
  let end, open, after = [];
  if (R.trainKick) { end = `died ${on} after kicking a train`; open = [`${N} kicked a train ${on}, and the train won.`, `${N} died ${at}, after kicking a train.`]; after = ['The train did not notice.', ...AFTER.train]; }
  else if (e.atWork) { end = `died at their ${pl ? 'desks' : 'desk'} ${on}, when ${killer ? `${aK} came through` : `${tax ? 'the taxman' : 'Death'} arrived`}`; open = [`${N} died at work, which was ${on} at the time.`, `${N} died at their ${pl ? 'desks' : 'desk'} ${on}, part of the way through the job.`]; after = [`It was ${killer ? aK : tax ? 'the taxman' : aK.replace('the ', '')}, and not the hours.`]; }
  else if (tax) { end = `${was} caught by the taxman ${at}`; open = [`${N} got away from the taxman for ${aged} and ${was} caught ${at}.`, `The taxman caught up with ${N} ${at}.`]; after = ['Only two things in life are certain, and this was the other one.', 'Death was some way behind him.']; }
  else if (roller) { end = `${was} caught by Death ${at}`; open = [`${N} ran from Death for ${aged}, and then stopped running.`, `Death caught up with ${N} ${at}, after ${aged} of trying.`, `${N} died ${at}, of Death, who had been behind them all the way.`]; after = ['Death never gets tired, and that is the main thing to know about it.', 'It was nothing personal.']; }
  else if (e.cause === 'water') { end = `drowned ${at.replace(', at the river', '')}`; open = [`${N} drowned in the river ${on}, after a life of ${aged}.`, `${N} went into the river ${on} and has not come out.`, e.as === 'frog' ? `Frog, a frog, has drowned.` : e.as === 'shark' ? `Shark, a shark, has drowned.` : null]; after = ['There were logs.', e.as === 'frog' || e.as === 'shark' ? `It is not a thing we ever expected to print about a ${N.toLowerCase()}.` : 'The river was deeper than it looked.']; }
  else if (e.cause === 'lava') { end = `fell in the lava ${on}`; open = [`${N} died ${on} after stepping in lava.`, `${N} fell in the lava ${on}, at the age of ${aged}.`]; after = ['The floor was lava, as children have been saying for years.', 'There is nothing to bury.']; }
  else if (e.cause === 'sauce') { end = `drowned in tomato sauce ${on}`; open = [`${N} drowned in tomato sauce ${on}, inside a pizza.`, `${N} fell in the sauce ${on} and ${pl ? 'are' : 'is'} now a topping.`]; after = ['The pizza is still going out.', 'It is a good sauce, for what that is worth.']; }
  else if (e.cause === 'drain') { end = `went down the drain of a pinball machine ${on}`; open = [`${N} fell between the plates of a pinball machine ${on} and went down the drain.`]; after = ['There were no extra balls.', 'It is how most games of pinball end.']; }
  else if (e.cause === 'bags') { end = `fell onto a baggage belt ${on} and ${was} sent away`; open = [`${N} fell between two suitcases at the airport ${on} and ${was} carried off by the baggage belt.`]; after = ['We are told that most bags turn up in the end.', 'Nobody has said where the belt goes.']; }
  else if (e.killer === 'lodger' || e.what === 'lodger') { end = `${was} carried off by ${aK} in the backrooms`; open = [`${N} moved while the lights were out, and ${was} carried away under the arm of ${aK}.`]; after = ['Anybody who meets him should stand still.', 'He is said to have been carrying some cake as well.']; }
  else if (e.cause === 'hill') { end = `died driving up a very steep hill ${on}`; open = [`${N} went for a drive in the hills ${on} and landed upside down.`, `${N} died ${on}, at the wheel of a small car, on a very steep hill.`, `${N} drove off the top of a hill ${on}, and the car came down the wrong way up.`]; after = ['The car is also gone.', 'The hill is open again.', 'They had been told to slow down at the top.']; }
  else if (e.cause === 'space') { end = `died in space ${on} while delivering a pizza`; open = [`${N} died in space ${on}, on the way to deliver a pizza.`, `${N} flew a rocket into one rock too many ${on}, with a pizza on board.`]; after = ['The customer has asked for a refund.', 'The pizza has not been found.', 'It would have been cold by then in any case.']; }
  else if (e.cause === 'dark') { end = `${was} lost in the backrooms when the lights went out`; open = [`${N} ${was} still looking for the way out of the backrooms when the lights went out.`, `${N} got lost in the backrooms ${on} and ${was} not seen again.`]; after = ['The right door was one of the three.', 'The lights came back on shortly afterwards.', 'The wallpaper is said to be the last thing they looked at.']; }
  else if (e.cause === 'scan') { end = `${was} scanned twice at the supermarket, and sold`; open = [`${N} went through the scanner at the supermarket a second time and ${was} sold.`]; after = ['We do not know the price.', 'It is too late to take them back.']; }
  else {
    end = pick([`${was} killed by ${aK} ${at}`, `${was} hit and killed by ${aK} ${on}`]);
    open = [`${N} died ${at}, at the age of ${aged}, after being hit by ${aK}.`, `${N} ${was} killed by ${aK} ${at}.`, `We are sorry to report that ${aK} has killed ${N}.`, `${N} met ${aK} ${at}, and came second.`, lanes > 9 && e.lane >= lanes - 1 ? `${N} had crossed ${num(e.lane - 1)} lanes and ${was} partway over the next when ${aK} came along.` : null];
    after = [...(AFTER[killer] ?? []), ...(AFTER[killer] ?? []), side ? `It came from the ${side}, one of the two places to look.` : null].filter(Boolean);
  }

  // the rest of the life
  const same = kicks[killer] ?? 0;
  if (same) fact(8, 'kick', [`§ had already kicked ${same === 1 ? `a different ${K}` : `${num(same)} other ${thing(killer, same)}`} that day, and word may have got round.`, `§ had kicked ${some(same, killer)} on the way there, so ${same === 1 ? 'that makes it one all' : `the final score is ${num(same)} to one`}.`], `had kicked ${some(same, killer)} without any trouble`);
  if (kicked) {
    const kinds = Object.keys(kicks).sort((x, y) => kicks[y] - kicks[x]), motor = kinds.every(k => MOTOR.has(k)), word = kinds.length === 1 ? some(kicked, kinds[0]) : things(kicked, motor ? 'vehicle' : 'thing'), rate = round(R.t / kicked);
    if (!same) fact(5 + min(4, kicked / 6), 'kick', [kicked === 1 ? `§ kicked ${word} on the way, and evidently felt that one was enough.` : `§ kicked ${word} on the way, and not one of them had started it.`, kicked > 1 ? `§ kicked ${word} on the way. If one of them was yours, you can have it back now.` : null, kicked > 3 ? `Kicking was their great interest in life, and they got through ${word} in ${aged}.` : null, kicked > 3 && rate > 1 && rate < 40 ? `§ kicked ${word} in all, or about one every ${num(rate)} seconds.` : null], `had kicked ${word} on the way there`);
    const odd = Object.keys(ODD).filter(k => kicks[k] && k !== killer); if (odd.length) fact(5, 'kick', [kinds.length > 1 ? ODD[pick(odd)]() : null]);
  } else if (lanes > 14) fact(3, 'kick', [`In ${num(lanes)} lanes they never kicked a single thing, and look where good manners got them.`], `had never kicked anything`);
  const sat = sum(R.hits.giant); if (sat) fact(5, 'k:g', [`§was enormous for a while, and in that time trod on ${things(sat)}.`, `§ trod on ${things(sat)} while enormous, and it is hard to see how the ${sat === 1 ? 'driver' : 'drivers'} will explain that to the insurance.`], `had been enormous for a while and trodden on ${things(sat)}`);
  const slid = sum(R.hits.slide); if (slid) fact(3, 'slid', [`§ also slid into ${things(slid)} feet first, and came off better.`]);
  const ball = sum(R.hits.ball); if (ball) fact(5, 'k:w', [`§ took a wrecking ball to ${things(ball)}, and nobody thanked them.`, `§ knocked ${things(ball)} off the road with a wrecking ball, a job that normally needs a permit.`], `had come out with a wrecking ball`);
  if (R.close > 1) fact(2.6 + min(3, R.close / 5), 'close', [`§ had ${num(R.close)} narrow escapes on the way, and took the wrong lesson from them.`, `§was nearly hit ${times(R.close)} on the way and cannot have been paying attention.`, killer ? `There had been ${num(R.close)} near misses before this one, which did not miss.` : null], `had survived ${num(R.close)} near misses`);
  else if (R.close) fact(2, 'close', [`§ had one narrow escape on the way, and took the wrong lesson from it.`]);
  if (killer === 'duck' && q.q && !R.events.includes('sneeze')) fact(9, 'k:q', [`The duck had been ordinary traffic until they turned it into a duck.`], `had turned all the cars into ducks`);
  const skip = new Set([sat && 'g', ball && 'w', R.last?.key === 'q' && killer === 'duck' && 'q']), top = Object.entries(q).filter(([k]) => DID[k]?.say && !skip.has(k) && !(k === 'g' && e.giant)).sort((x, y) => y[1] + Math.random() * 1.8 - x[1] - Math.random() * 1.8);
  top.slice(0, 3).forEach(([k, n], i) => fact(4.6 - i * 0.7 + min(1.5, n / 4), `k:${k}`, [DID[k].say(n)], DID[k].who(n)));
  const ago = R.last ? max(1, round(R.t - R.last.t)) : 99; if (DID[R.last?.key]?.last && ago < 5 && !roller && !e.atWork) fact(5, `k:${R.last.key}`, [`The last thing they did was ${DID[R.last.key].last}, ${ago === 1 ? 'a second' : `${num(ago)} seconds`} before the end, and it did not help.`]);
  if (born !== e.as) fact(6, 'forms', [`§ started the run as ${aWho(born)} and finished it as ${aWho(e.as)}, and there is some debate over what to put on the stone.`, born === 'pigeons' ? null : `§was born ${aWho(born)}, and anybody who knew them then may not recognise the photograph.`, born === 'pigeons' ? null : `Old friends will remember them as ${aWho(born)}.`], `${was} ${aWho(born)} when all this started`);
  else if (forms.length > 1) fact(4.6, 'forms', [`§ had also been ${and(forms.filter(x => x !== e.as).slice(0, 2).map(aWho))} for a time, but went back to being ${aWho(e.as)} for the end.`], `had also been ${aWho(forms.find(x => x !== e.as))} for a time`);
  const been = GRAND.filter(w => worlds.includes(w) && w !== e.place).slice(0, 2).map(place);
  if (been.length > 1) fact(4.4, 'worlds', [`In ${aged} they had been both ${and(been)}, and never sent a card.`, `§ had travelled, and in the space of ${aged} had been both ${and(been)}.`], `had earlier been ${been[0]}`);
  else if (been.length) fact(3, 'worlds', [`§ had already been ${been[0]} that day, and seemed no worse for it.`]);
  if (e.next && e.next.n <= 8) fact(e.next.n < 4 ? 5.4 : 3, 'next', [`${Up(num(e.next.n))} more ${e.next.n === 1 ? 'lane' : 'lanes'} and they would have been ${place(e.next.name)}.`, e.next.n > 1 ? `There were only ${num(e.next.n)} lanes to go before they would have been ${place(e.next.name)}.` : null]);
  if (G.coins > 1) fact(2 + min(2, G.coins / 20), 'coins', [`§ left ${num(G.coins)} coins and no instructions.`]);
  if (broke) {
    const got = Object.keys(R.broke), best = got.filter(k => SMASHED[k]), most = got.sort((x, y) => R.broke[y] - R.broke[x])[0];
    if (best.length) { const k = R.broke.gnome ? 'gnome' : pick(best); fact(k === 'gnome' ? 5.5 : 4.6, 'broke', [SMASHED[k](R.broke[k])], k === 'gnome' ? `had broken ${some(R.broke.gnome, 'garden gnome')}` : null); }
    else fact(3, 'broke', [got.length === 1 ? `§ broke ${some(broke, most)} on the way, and had not been asked to.` : `§ broke ${num(broke)} things that belonged to other people, including ${a(most)}.`]);
  }
  const ride = Object.keys(R.rode); if (ride.length) fact(3.8, 'rode', [ride.length > 1 ? `§ travelled partly by ${ride[0]} and partly by ${ride[1]}, though neither is recommended on a road.` : `§ did part of the journey by ${ride[0]}, and we have not been able to find out why.`], `had come part of the way by ${ride[0]}`);
  if (R.clones) fact(5, 'clones', [R.lost ? `§ made ${num(R.clones)} clones, and ${R.lost === 1 ? 'one' : num(R.lost)} of those died first. We do not print notices for clones.` : null, !R.lost && killer ? `§ had made ${num(R.clones)} clones, but the ${K} got the original.` : null, `§ had made ${num(R.clones)} clones of themselves, so this is not as final as it sounds.`], `had made ${num(R.clones)} clones`);
  if (R.funerals && !R.own) fact(6.5, 'clones', [R.funeralsHit ? `§ had lost a clone earlier and held a funeral for it in the road, where the funeral was run over.` : `§ had lost a clone earlier, and there was a proper funeral with a small coffin.`]);
  if (R.own) fact(12, 'own', [R.own.hit ? `The clones held a funeral on the spot, and it was ${killer ? 'also ' : ''}run over.` : `The clones held a funeral on the spot, which is the quickest we have known.`]);
  if (R.moons) fact(6.5, 'moon', [R.moons === 1 ? `§ kicked something so hard that it is now a moon. It should be visible after dark.` : `§ kicked ${num(R.moons)} things so hard that they are now moons. They should be visible after dark.`], `had put ${R.moons === 1 ? 'a second moon' : `${num(R.moons)} extra moons`} in the sky`);
  for (const c of new Set(R.combos)) if (FINDS[c]) fact(5, 'find', FINDS[c]);
  let recital = 0; // which one
  for (const g of R.games) {
    if (g.dead) continue; // that is how they died, or nearly did
    if (g.id === 'mission') fact(5, 'game', [g.won ? `§ had found time to deliver a pizza in space, and it arrived ${g.perfect ? 'without a mark on it' : 'a bit battered'}.` : `Somewhere in space there is still a customer waiting for a pizza that they had promised to deliver.`], g.won ? `had delivered a pizza in space` : null);
    else if (g.id === 'ring') fact(7, 'wed', [g.won ? `§ got married on the way, so it had been a good day up to then.` : `§ had tried to get married on the way, but the ring would not go on, and they left with a toaster.`], g.won ? `had got married on the way` : `had nearly got married`);
    else if (g.id === 'fight') fact(4.6, 'game', [g.won ? `§ won a fight in the street on the way, and that may have given them ideas.` : `§ lost a fight in the street on the way, got up, and carried on.`], g.won ? `had won a fight in the street` : null);
    else if (g.id === 'penalty') fact(4.6, 'game', [g.won ? `§ scored so many penalties that a goalkeeper called Tiny cried.` : `§ lost a penalty shoot-out to a goalkeeper called Tiny, and he danced.`], g.won ? `had made a goalkeeper cry` : null);
    else if (g.id === 'lap') fact(4.2, 'game', [g.won ? `§ entered a motor race and finished on the podium, so the driving was never the problem.` : `§ entered a motor race and did not trouble the podium.`]);
    else if (g.id === 'climb') fact(4.2, 'game', [g.won ? `§ drove to the top of a very steep hill and seemed pleased.` : `§ tried to drive up a very steep hill and did not get to the top.`]);
    else if (g.id === 'bag') fact(4.6, 'game', [g.won ? `§ packed a suitcase at the airport and got it shut by jumping on it.` : `§ tried to shut a suitcase at the airport, and it burst open in front of everybody.`]);
    else if (g.id === 'chair') { // three things it could have been, and the title says which
      const [it, broke, how] = g.title === 'BUILD THE DESK' ? ['desk', R.deskBroke, 'put a cup of tea on it'] : g.title === 'BUILD THE BOOKSHELF' ? ['bookshelf', R.shelfBroke, 'put a book on it'] : ['chair', R.chairBroke, 'sat on it'];
      fact(4.6, 'game', [broke ? `§ built a ${it} on the way, and it broke as soon as somebody else ${how}.` : g.won ? `§ built a ${it} on the way and had one screw left over.` : `§ tried to build a ${it} on the way and did not finish it.`]);
    }
    else if (g.id === 'operation') fact(5, 'game', [g.won ? `§ carried out an operation on the way, with no training, and the patient is doing well.` : `§ tried to operate on a man at the hospital, but he was too ticklish.`], g.won ? `had carried out a successful operation` : null);
    else if (g.id === 'parking') fact(4.6, 'game', [g.won ? `§ had parallel parked in front of a queue of people, and it was the proudest moment of the trip.` : `§ failed to parallel park in front of a queue of people, and somebody else took the space.`], g.won ? `had parallel parked in front of an audience` : null);
    else if (g.id === 'piano') { const r = R.recitals[recital++], n = `had played ${r.tune} at a recital`; fact(5, 'game', [g.won ? `§ played ${r.tune} at a recital on the way${r.wrong ? `, with ${num(r.wrong)} wrong ${r.wrong === 1 ? 'note' : 'notes'} in it` : ' without a single wrong note'}.` : `§ sat down to play ${r.tune} at a recital, and the owner shut the lid after ${num(r.played)} of the ${num(r.of)} notes.`], g.won ? n : null); }
    else if (g.id === 'exit') fact(5, 'game', [g.won ? `§ found the way out of the backrooms, which not many people have done.` : `§ got lost in the backrooms and chose a lot of wrong doors.`], g.won ? `had found the way out of the backrooms` : null);
    else if (g.title) fact(4, 'game', [`§ stopped for a game of ${title(g.title)}, and ${g.won ? 'won' : 'lost'}.`]);
  }
  if (R.called) fact(6, 'called', [`§ waited at the hospital with ticket number 94, and it really was called.`], `had once had their number called at a hospital`);
  if (R.stranger) fact(5, 'stranger', [`A stranger gave them a cup of tea at a gas station before it was light. It is the kindest thing we have to report.`], `had been given a cup of tea by a stranger`);
  if (R.searched) fact(3.8, 'searched', [`§was searched by airport security ${times(R.searched)}, and nothing was found.`]);
  if (R.fooled) fact(4.2, 'fooled', [`§ followed the arrows in a furniture shop, and the arrows were wrong${R.fooled > 1 ? ` ${times(R.fooled)}` : ''}.`]);
  if (R.collapsed > 1) fact(3.6, 'collapsed', [`§ landed on ${num(R.collapsed)} pieces of furniture in a shop, and all of them fell apart.`]);
  if (R.looped) fact(4.4, 'looped', [`§ walked through a door that said it went back to where they had just been, and it did.`]);
  if (R.stoodStill) fact(4.6, 'still', [`§ had met a very tall man in the dark and stood still until he went away, and that is the right thing to do.`]);
  const job = R.work.at(-1); if (job) fact(4.8, 'work', [`Their last written words were “${job.word}”, sent from work${job.typos ? ` after ${num(job.typos)} typing ${job.typos === 1 ? 'mistake' : 'mistakes'}` : ''}.`]);
  if (R.ads.includes('shop')) fact(5, 'ads', [`§ had bought a brick off the television, and nobody knows who gets it.`], `had recently bought a brick`); else if (R.ads.length) fact(2.6, 'ads', [`§ spent some of that time watching ${R.ads.length === 1 ? 'an advert' : 'adverts'}, and will not be getting it back.`]);
  const saw = [...new Set(R.events)].filter(x => SAW[x]), lived = [...new Set(R.events)].filter(x => LIVED[x]); if (saw.length) fact(3, 'saw', SAW[pick(saw)]); if (lived.length) fact(4.8, 'lived', LIVED[pick(lived)]);
  const beat = roller || lanes < 15 ? '' : { water: 'and then drowned', lava: 'and then trod in lava', sauce: 'and then drowned in a pizza', drain: 'and then fell down a drain', bags: 'and then went off with the luggage', scan: 'only to be sold in a supermarket', hill: 'and then died on a hill in a borrowed car', space: 'and then died delivering a pizza', dark: 'and then got lost in the dark' }[e.cause] ?? (killer ? `only to be beaten by ${aK}` : ''), m = Math.ceil(R.nearest);
  if (beat) fact(3.6, 'chase', [`§ outran ${Chaser.replace('The', 'the')} for ${aged}, ${beat}.`], `had outrun ${Chaser.replace('The', 'the')} for ${aged}`);
  if (R.nearest < 5 && !roller) fact(4, 'chase', [`${Chaser} had been within ${m <= 1 ? 'a metre' : `${num(m)} metres`} of them earlier${killer ? `, and will not be happy about the ${K}` : ' and will be annoyed to have missed it'}.`]);
  if (R.undone) fact(5.5, 'undone', [`§ had already died ${R.undone === 1 ? '' : `${times(R.undone)} `}in the same run and taken it back, so most of this notice was already written.`], `had already died ${R.undone === 1 ? 'a little earlier' : times(R.undone)} and taken it back`);
  if (R.spare) fact(4.8, 'spare', [`§ had been carrying a spare life, and had used it up on an earlier mistake.`], `had already used up a spare life`);
  if (e.giant) fact(6, 'k:g', [`§was enormous at the time, and clearing up may take until the weekend.`]);
  if (R.jumps > 6) fact(1.8, 'jumps', [`§ jumped ${num(R.jumps)} times, and ${killer ? `${num(R.jumps + 1)} would have been better` : 'it should have been more'}.`]);
  if (R.best && !short) fact(3.4, 'best', [`It was a personal best, for what use that is now.`]);
  if (short) { fact(3.4, 'brief', [lanes > 1 ? `§ had crossed ${num(lanes)} lanes, and the first ${lanes === 2 ? 'one' : `${num(lanes - 1)}`} had gone well.` : `§ had only just set out.`, R.t < 20 ? `There was not time for a middle part.` : `§ had not got far, but nobody could say they had rushed.`]); }
  else fact(1.6, 'time', [`From start to finish it took ${aged}.`]);
  for (const x of f) if (x.v.length) x.w -= max(0, 5 - max(...x.v.map(age)) / 8); // let the ones it hasn't told lately go first
  f.sort((x, y) => y.w - x.w);

  // who is left
  if (R.own?.hit) { if (R.own.left) e.near.set('clone', R.own.left); else e.near.delete('clone'); } // some of the mourners didn't make it
  const near = [...e.near.entries()], living = near.filter(([k]) => !['gnome', 'scarecrow'].includes(k)).sort(() => Math.random() - 0.5), kin = [];
  if (wed) kin.push(`their spouse, Pat, to whom they were married for ${span(max(1, R.t - (wed.at ?? 0)))}`); if (e.dog) kin.push('the dog');
  for (const [k, x] of living.slice(0, kin.length ? 1 : 2)) kin.push(k === 'driver' ? (x === 1 ? 'a driver with no car' : `${num(x)} drivers with no cars`) : k === 'clone' ? (x === 1 ? 'a clone' : `${num(x)} clones`) : some(x, k));
  if (!living.length && kin.length < 2 && near.some(([k]) => k === 'gnome')) kin.push('a garden gnome');
  const list = wed && kin.length > 1 ? `${kin[0]}, and by ${and(kin.slice(1))}` : and(kin), theK = killer ? (e.near.has(killer) ? `the ${K} responsible` : `the ${K}`) : '', are = pl ? 'are' : 'is';
  const left = !kin.length ? say(killer ? [`They are survived by ${theK}.`, `They leave no family within fifteen metres.`, `Nobody was near enough to be called family, unless you count ${theK}.`] : roller ? [`${tax ? 'The taxman' : 'Death'} survives them, as usual.`, `They leave no family within fifteen metres.`] : [`They leave no family within fifteen metres.`, `Nobody was near enough to be called family.`])
    : say([`They are survived by ${list}.`, wed ? null : `They leave behind ${list}.`, killer && !R.own ? `${N} ${are} survived by ${list}. ${Up(theK)} is not expected at the funeral.` : null, wed || e.dog ? null : `The nearest thing to family at the scene was ${list}.`]);

  // the headline
  const lens = !sink && !roller, heads = [`${N}, ${lanes} ${title(laneWord)}`, `${N} ${pl ? 'Stop' : 'Stops'} Crossing`, `${N} ${pl ? 'Leave' : 'Leaves'} the Road`, `So Long, ${N}`, `${N} ${pl ? 'Die' : 'Dies'} on Lane ${e.lane}`];
  if (killer) heads.push(`It Was ${headline(aK).replace(/^An? /, m => m.toLowerCase())}`, `${headline(K)} 1, ${N} 0`, `${N} ${pl ? 'Meet' : 'Meets'} ${headline(aK).replace(/^An? /, m => m.toLowerCase())}`, `${headline(aK)} Got ${N}`);
  if (lens) heads.push(`${N} ${pl ? 'Hit' : 'Hits'} the Glass`);
  if (e.cause === 'water') heads.push(`${N} ${pl ? 'Miss' : 'Misses'} the Log`, `River 1, ${N} 0`); if (e.cause === 'lava') heads.push(`The Floor Was Lava`, `Lava 1, ${N} 0`); if (e.cause === 'sauce') heads.push(`${N}, Now a Topping`, `Sauce 1, ${N} 0`);
  if (e.cause === 'hill') heads.push(`Hill 1, ${N} 0`, `${N}, Upside Down`); if (e.cause === 'space') heads.push(`${N}, Lost in Space`, 'The Pizza Will Be Late'); if (e.cause === 'dark') heads.push('Lights Out', `${N} ${pl ? 'Take' : 'Takes'} the Wrong Door`);
  if (tax) heads.push('It Was Taxes', `Taxes 1, ${N} 0`, 'Not Death, the Other One'); else if (roller) heads.push('Death Catches Up', `Death 1, ${N} 0`, `${N} ${pl ? 'Slow' : 'Slows'} Down`);
  if (born !== e.as) heads.push(`Born ${title(aWho(born)).replace(/^A /, 'a ')}, Died ${title(aWho(e.as)).replace(/^A /, 'a ')}`);
  if (R.best && !short) heads.push('A Personal Best, and a Last'); if (R.moons) heads.push(`${N} ${pl ? 'Leave' : 'Leaves'} ${R.moons === 1 ? 'a Moon' : `${title(num(R.moons))} Moons`}`); if (e.atWork) heads.push(`${N} ${pl ? 'Die' : 'Dies'} at Work`);
  if (kicked > 9) heads.push(`${N}, Who Kicked ${kicked}, ${pl ? 'Are' : 'Is'} Gone`);
  const sheds = short ? [`${N}, Briefly`, `${N}: That Was Quick`, lanes ? `${N}, ${lanes} ${title(laneWord)}` : `${N}, No Lanes`, `${N} Had Only Just Started`] : heads;

  const caption = say(lens ? [`${N}, up against the camera.`, `The last known photograph of ${N}.`, `${N}, moments after ${killer ? `the ${K}` : 'it happened'}.`, `${N}, taken from the other side of the glass.`] : sink ? [`The spot. ${N} ${are} a little further down.`, `Where ${N} ${was} last seen.`] : [`${N}, on the way out.`, `${tax ? 'The taxman' : 'Death'} at work.`, `The last known photograph of ${N}.`]);
  const bye = say(['In lieu of flowers, look both ways.', 'No flowers, please. They would only get run over.', 'Donations may be left in the road.', 'The road will reopen shortly.', 'Mourners should use the crossing.', 'Mourners are asked to park sensibly.', 'The family asks for privacy, and a crossing.', 'There will be no minute’s silence, as it holds up the traffic.', 'The service will be held on the pavement.', 'Press Space to be next.']);

  // put together: either straight in with the death, or with the best thing they did and then the death
  const they = s => s.replaceAll('§was', 'They were').replaceAll('§', 'They'), named = s => s.replaceAll('§was', `${N} ${was}`).replaceAll('§', N), used = new Set(), facts = [];
  const lead = !short && !R.own && Math.random() < 0.45 ? f.slice(0, 5).find(x => x.lead && age(x.lead) > 40) : null; let opening, so;
  if (lead) { if (e.atWork) after = []; used.add(lead.id); past.said.push(mark(lead.lead)); opening = `${N}, who ${lead.lead}, ${end}.`; if (after.length && Math.random() < 0.6) opening += ` ${say(after, opening)}`; }
  else { opening = say(open); if (after.length && (short || e.atWork || opening.length < 40 || Math.random() < 0.7)) opening += ` ${say(after, opening)}`; }
  so = opening; const most = short ? 1 : pick([2, 2, 3]);
  // two smaller things in one sentence, so that it reads as a life and not a list
  const did = short ? [] : f.filter(x => !used.has(x.id) && /^had (?!already|earlier|also|recently|nearly|never|not)/.test(x.lead ?? '') && !/ and |on the way/.test(x.lead) && age(x.lead) > 30).slice(0, 6), one = did[0], two = did.find(x => x.id !== one.id && !(/traffic/.test(one.lead) && /traffic/.test(x.lead)));
  const against = killer ? `against ${aK}` : { water: 'in a river', lava: 'in lava', sauce: 'in tomato sauce', drain: 'in a pinball machine', scan: 'at the checkout', hill: 'on a hill that steep', space: 'in space', dark: 'in the dark' }[e.cause] ?? (tax ? 'against the taxman' : 'against Death');
  if (two && Math.random() < 0.6) {
    const A = one.lead.slice(4), B = two.lead.slice(4); for (const x of [one, two]) { used.add(x.id); past.said.push(mark(x.lead)); }
    const s = say([one.id === 'chase' || two.id === 'chase' ? null : `In ${aged} they had ${A} and ${B}, but none of that is any help ${against}.`, [one.id, two.id].some(i => i === 'chase' || i === 'close') ? null : `By then they had ${A} and ${B}. Nobody had asked them to do either.`, `They should also be remembered for having ${A} and for having ${B}.`, `It is only fair to mention that they had ${A} and ${B}.`], so); so += ` ${s}`; facts.push(s);
  }
  for (const strict of [true, false]) for (const x of f) {
    if (facts.length >= (strict ? most : 1)) break; if (used.has(x.id) || !x.v.length) continue;
    if (strict && min(...x.v.map(v => clash(v, so))) > 0) continue;
    used.add(x.id); const s = say(x.v, so); so += ` ${s}`; facts.push(facts.length % 2 ? named(s) : they(s));
  }
  while (facts.length > 2 && so.length + left.length > 500) { facts.pop(); so = [opening, ...facts].join(' '); } // two good ones beat three that don't fit
  const numbers = [['Lanes', lanes], ['Kicked', kicked], ['Near misses', R.close], ['Jumps', R.jumps], ['Coins', G.coins], ['Best combo', C.bestCombo], ['Broken', broke], ['Time', `${floor(R.t / 60)}:${String(floor(R.t % 60)).padStart(2, '0')}`], ['Points', C.points.toLocaleString('en-US')], ['Moons', R.moons], ['Clones', R.clones]].filter(([, v], i) => v || i === 0 || i === 1).slice(0, 7);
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
// how tall the photograph can be if all of the text is to go under it. y: where the photograph starts, plus whatever else has to fit
function photoRoom(x, t, y, bottom, width, z, least, most) {
  x.font = `400 ${z}px ${SERIF}`; const a1 = wrap(x, [t.opening, ...t.facts].join(' '), width).length; x.font = `italic 400 ${z}px ${SERIF}`; const a2 = wrap(x, t.left, width).length;
  return round(max(least, min(most, bottom - y - (a1 + a2 + 0.45) * round(z * 1.3) - 4)));
}
const footer = (x, t, H) => { rule(x, H - 92, 2); x.fillStyle = INK; x.font = `italic 400 30px ${SERIF}`; x.textAlign = 'center'; x.fillText(t.bye, W / 2, H - 48); x.textAlign = 'left'; };
const small = (x, s, cx, y, w, align = 'left') => { x.fillStyle = SOFT; x.font = `italic 400 26px ${SERIF}`; const e = lines(x, wrap(x, s, w), cx, y, 32, align); x.fillStyle = INK; return e; };

const LOOKS = {
  wide(x, t, H) { // a big photograph, and the story under it
    let y = masthead(x, t); const h = fitHead(x, t.head, W - 120, 104); y += h.z * 0.98 + 14; x.font = `900 ${h.z}px ${HEAD}`; y = lines(x, h.l, W / 2, y, h.z * 1.04, 'center') - h.z * 0.62;
    x.font = `400 32px ${SERIF}`; x.textAlign = 'center'; x.fillText(t.dates, W / 2, y + 26); x.textAlign = 'left'; y += 50; const ph = photoRoom(x, t, y + 72, H - 110, W - 124, 34, 290, 440); print(x, 60, y, W - 120, ph); y += ph + 34; y = small(x, t.caption, 62, y, W - 124); body(x, t, y + 6, H - 110, W - 124); footer(x, t, H);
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
    const h = fitHead(x, t.head, W - 210, 84), ph = photoRoom(x, t, 136 + 44 + 32 + h.z * (0.24 + 1.04 * h.l.length) + 48, H - 152, W - 210, 32, 330, 510), pw = round(ph * 0.824); print(x, W / 2 - pw / 2, 136, pw, ph, 'oval'); let y = 136 + ph + 44; y = small(x, t.caption, W / 2, y, 760, 'center'); y += h.z * 0.86; x.font = `900 ${h.z}px ${HEAD}`; y = lines(x, h.l, W / 2, y, h.z * 1.04, 'center') - h.z * 0.62; x.font = `400 32px ${SERIF}`; x.textAlign = 'center'; x.fillText(t.dates, W / 2, y + 24); x.textAlign = 'left';
    body(x, t, y + 48, H - 152, W - 210, 105, 37, 30, 'center'); x.font = `italic 400 30px ${SERIF}`; x.textAlign = 'center'; x.fillText(t.bye, W / 2, H - 88); x.textAlign = 'left';
  },
  numbers(x, t, H) { // the life, added up
    let y = masthead(x, t); const h = fitHead(x, t.head, W - 120, 104); y += h.z * 0.98 + 10; x.font = `900 ${h.z}px ${HEAD}`; y = lines(x, h.l, 60, y, h.z * 1.04) - h.z * 0.62; x.font = `400 32px ${SERIF}`; x.fillText(t.dates, 62, y + 26); y += 52;
    const ph = photoRoom(x, t, y + 74, H - 110, W - 124, 33, 330, 420), pw = 560, bx = 60 + pw + 28, bw = W - 60 - bx; print(x, 60, y, pw, ph); x.strokeStyle = INK; x.lineWidth = 3; x.strokeRect(bx, y, bw, ph); x.fillStyle = INK; x.fillRect(bx, y, bw, 56); x.fillStyle = '#efe9da'; x.font = `700 30px ${SERIF}`; x.textAlign = 'center'; x.fillText('In numbers', bx + bw / 2, y + 38); x.fillStyle = INK;
    const rows = t.numbers.slice(0, floor((ph - 70) / 48)), row = (ph - 70) / max(5, rows.length); rows.forEach(([k, v], i) => { const ry = y + 62 + row * (i + 0.66); x.font = `400 30px ${SERIF}`; x.textAlign = 'left'; x.fillText(k, bx + 20, ry); x.font = `700 36px ${SERIF}`; x.textAlign = 'right'; x.fillText(String(v), bx + bw - 20, ry); if (i) { x.fillStyle = 'rgba(28,26,23,.3)'; x.fillRect(bx + 20, y + 62 + row * i, bw - 40, 1); x.fillStyle = INK; } }); x.textAlign = 'left';
    y = small(x, t.caption, 62, y + ph + 34, pw); body(x, t, y + 8, H - 110, W - 124); footer(x, t, H);
  },
  notice(x, t, H) { // a very short life gets a very short notice
    x.strokeStyle = INK; x.lineWidth = 10; x.strokeRect(40, 40, W - 80, H - 80); x.lineWidth = 2; x.strokeRect(56, 56, W - 112, H - 112); x.fillStyle = INK; x.font = `400 27px ${SERIF}`; x.textAlign = 'center'; x.fillText(`The Evening Kerb, No. ${t.issue}`, W / 2, 112); x.textAlign = 'left'; rule(x, 132, 2, 400, W - 400);
    const h = fitHead(x, t.head, W - 200, 92); let y = 132 + h.z * 1.1; x.font = `900 ${h.z}px ${HEAD}`; y = lines(x, h.l, W / 2, y, h.z * 1.04, 'center') - h.z * 0.62; x.font = `400 32px ${SERIF}`; x.textAlign = 'center'; x.fillText(t.dates, W / 2, y + 24); x.textAlign = 'left'; y += 52;
    const ph = photoRoom(x, t, y + 72, H - 140, W - 220, 34, 260, 470); print(x, W / 2 - 300, y, 600, ph); y = small(x, t.caption, W / 2, y + ph + 34, 760, 'center'); body(x, t, y + 6, H - 140, W - 220, 110, 38, 30, 'center'); x.font = `italic 400 28px ${SERIF}`; x.textAlign = 'center'; x.fillText(t.bye, W / 2, H - 84); x.textAlign = 'left';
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
  const now = R.end.cause === 'roller' ? t > 0.12 : ['water', 'lava', 'sauce', 'dark'].includes(R.end.cause) ? t > 0.25 : (p.stuck && t > 0.75 && face(p) > 0.4) || t > 1.9; // the face slides into the picture
  if (!photo && now) { const k = min(1, 1100 / canvas.width); photo = cv(round(canvas.width * k), round(canvas.height * k)); photo.getContext('2d').drawImage(canvas, 0, 0, photo.width, photo.height); const y = face(p); photo.zoom = p.stuck ? 1 : 1.7; photo.light = R.end.cause === 'roller' ? 1.7 : 1.06; // it gets dark when they catch you
    photo.at = [max(0.2, min(0.8, (spot.x + 1) / 2)), max(0.2, min(0.8, y))]; if (R.end.cause === 'bench') { photo.zoom = 1.12; photo.light = 1.25; photo.at = [0.5, 0.48]; } return; } // both of them in it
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
export const headNow = () => (stage ? text : write()).head; // for the gravestone, even if you didn't wait for the paper
