# How to add things

Each list has every place that needs a change. How the systems work: [`architecture.md`](architecture.md).

After any of these: `node tools/check.js`, look at it in the game, and update [`structure.md`](structure.md) if you added a file.

- [A world](#a-world)
- [A minigame](#a-minigame)
- [A key or power](#a-key-or-power)
- [A life event](#a-life-event)
- [A random event or an advert](#a-random-event-or-an-advert)
- [A character](#a-character)
- [A thing you can smash](#a-thing-you-can-smash)
- [A kind of traffic](#a-kind-of-traffic)
- [A way to die](#a-way-to-die)
- [A sound](#a-sound)

## A world

A plain world is a row in `THEMES`. A world with its own rules gets a file with a `kit`. Read `js/pinball.js` for the smallest complete example, and `js/airport.js` for one that lays out its rows and has a minigame.

1. `THEMES` in `js/world.js`: the row. Fields are explained in [`architecture.md`](architecture.md#worlds-and-lanes). A new world changes the roads of old "Beat my life" links; that is expected.
2. New lane types: `LANE_LOOK` in `js/world.js`. Give each one `speed: [min, max]`, because without it the traffic stands still, and `gap: [min, max]` if you want your own spacing. List every type in the theme's `hazard`, even if `plan()` decides the order, or it isn't built while loading. `plan()` returns one row for each of the `len` lanes; missing ones are left to chance. Traffic: see [A kind of traffic](#a-kind-of-traffic).
3. Its floor, if new: a painter and its size. Put them in a texture file and spread them into `DRAW` and `SURFACE` in `js/textures.js`, as the others are. Dust colour underfoot: `GROUND_DUST` in `js/player.js`.
4. Scenery: a case in `dress` (`js/scenery.js`), unless the `kit` does it all. A world without a `kit` also needs its `decor` in `LAWN` or `LITTER` there, or the game fails while loading. Props: `PROP_SETS` in `js/vehicles.js`.
5. The border: a style in `STYLES` in `js/edge.js`, by `decor`.
6. The phone map: lane and traffic colours in `COLOR` and `DOT`, and a new floor in `GROUND`, in `js/minimap.js`. World files export `COLORS` and `DOTS` for this.
7. Death titles for its traffic, and its words in the obituary: see [A way to die](#a-way-to-die). Also `PLACES` in `js/obituary.js`, for "at the airport".
8. Music: a score in `TRACKS` in `js/fx.js`, under exactly the world's name.
9. A `stock...` function that returns one of everything, called from `warmUp` in `js/world.js`.
10. If it keeps state between lanes: a reset, called from `wipe()` in `js/main.js`, and an update in `frame`.
11. `node preload.js`.

Check: `node tools/worlds.js "THE NAME"`, `node tools/edges.js "THE NAME"`, `node tools/same-road.js`.

## A minigame

1. `js/games/yours.js` with a default export. The contract is at the top of `js/minigame.js`; `js/games/exit.js` is the shortest.
   - `goal` is one sentence that says what to do. Check it against what the code really asks for.
   - `controls` lists `[keys, what they do]`. A space between two keys means two keys: `['← →', 'steer']`.
   - `warm()` returns a scene with everything in it.
   - Build inside `ctx.root`, and free what is yours alone in `dispose()`.
2. Its name in the `ready` list in `js/minigame.js`.
3. Where it starts. With nothing else it gets an arcade cabinet. To tie it to a world, set `place`, give the world a row for it with `play` in the theme, and set `lane.play = { id, then(result, lane) }` when that row is built. (The wedding, the waiting room and the gas station use `altar` instead, which has states of its own; `play` is the simple way.) The row should reach across the whole level, because you can arrive anywhere along it.
4. If losing kills you: return `dead: 'cause'` and add the cause.
5. A sentence about winning and losing it: the loop over `R.games` in `write()` in `js/obituary.js`, by `id`. Without one the paper only says that you stopped for a game.
6. It has to work for all ten characters. `poser` in `js/games/fight.js` poses any of them, `js/games/sit.js` sits them down, and `js/games/hands.js` has close-up hands.

Minigames are loaded with `import()`, so `preload.js` does not list the file itself, and that is fine.

Check: `node tools/games.js yours`. It opens the game directly, so also walk to its row or cabinet in a real run, and see that you come back properly.

## A key or power

Every key is taken, so this usually means changing one.

1. `ACTIONS` in `js/actions.js`, or `js/numbers.js` for the number row. `name` and `desc` appear in the key list. Return `false` if nothing happened.
2. If it lasts or has to recharge: `POWERS`, with `label` and `secs`, `on` or `wait`. All active powers recharge. Kick, tongue, jump, camera, species swap and blink mode are free.
3. If it leaves anything behind: clear it in `clearActions`.
4. If it turns something see-through or makes a big model: [Freezes](architecture.md#freezes).
5. What the paper says about it: `DID` in `js/obituary.js`. `used(key)` is recorded for you.

Two keys together: `COMBOS` in `js/combos.js`, and `FINDS` in the obituary.

Check: `node tools/powers.js keys`.

## A life event

1. An entry in `LIFE` in `js/lifeevents.js`: `{ can?(), go() }`. `can` says whether it makes sense right now. `go` returns `{ update(dt, slow), keys, key(k), stop() }`. A longer one gets its own file, as `js/wave.js` does; it is handed the helpers as `K`, and still needs its line in `LIFE`.
   - Put models in the world with `put()`, and they are cleared away at the end.
   - End it with `over(text, points)` or `stopLife()`. What `update` returns is ignored.
2. Models go in `PROPS` in `js/lifeprops.js`, which is built while the page loads. Add them to the group in `ready()` at the bottom of that file too, so that their shaders are compiled.
3. The frog's mother is **Frog’s mum**, whoever you are playing as. She writes, and has no voice.
4. What the paper says: `LIVED` in `js/obituary.js`.

Try it: `G.life('name')` in the console. Check: `node tools/powers.js life`.

## A random event or an advert

Random event: a function in `EVENTS` in `js/chaos.js`, or `addChaos(fn)` from elsewhere, with a function that has a name. It is in the deck once for each time it is listed. It is recorded under the name of the function, so add that name to `SAW` in the obituary.

Advert: a row in `ADS` in `js/ads.js`, with where it is shown (`on`: `tv`, `paper` or `billboard`) and `done()`, which leaves the player with something.

## A character

1. A function that returns a rig, in `js/characters.js` or, if it is long, `js/heroes.js`. Start from `biped` and end with `finish`.
2. `SPECIES`. **Add it at the end**: links store the character's place in the list.
3. Its close-up hand in `js/games/hands.js`.
4. What it leaves on the glass when it dies: `LEFT` in `js/smear.js` (sweat, if you leave it out). If it is more than one creature, like the pigeons, `many` in `js/obituary.js` and `js/rival.js`. `aWho` always writes "a", so a name that starts with a vowel needs a change there.
5. Its name in `WHO` in `js/obituary.js`, its price in `PRICE` in `js/market.js`, and what the airport finds on it in `FOUND` in `js/airport.js`.
6. Look at it from behind first, which is the view people see most. Then a bike, a skateboard, sitting (typing job, F1, the hill climb), the ring game and the obituary photo.

The standard is the frog. Original characters only, not copies of somebody else's.

## A thing you can smash

`PROPS` in `js/vehicles.js` (world files add their own): a function that returns `{ g, hx, hy, bits }`, the model, half its width and height, and the colours of the pieces. Then its name in a set in `PROP_SETS`, or `lane.addProp(name, x)`. If the paper should mention it: `SMASHED` in the obituary.

## A kind of traffic

- A road vehicle: `VEHICLES` in `js/vehicles.js`.
- Anything else: `MOVERS` exported from a world file and spread into `PARTY_MOVERS` in `js/world.js`, which also gets it built while loading. Or a case in `makeMover`, and then its name in the list of kinds in `warmUp` too. Use `shared(name, n, make)`, so that it is built once.
- Then: death titles, `DOT` in `js/minimap.js`, and `THINGS` in the obituary.
- Moving parts: `tick(m, dt, lane, near)` or `anim(m, dt, dir, lane)` on the mover.

## A way to die

1. Titles in `DEATHS` in `js/player.js`, or a `DEATHS` table exported by the world's file and spread into it. Without one you get the titles for a car.
2. If you go under instead of flying at the camera: `SINKS` in `js/player.js`. `js/camera.js` (`sinks`) and `js/obituary.js` (`sink` in `write`, and `now` in `obitFrame`) keep lists of their own.
3. Sound and particles: a branch in `die()` in `js/player.js`. Anything not listed there gets a splat and a car horn, even in a minigame.
4. The paper, in `js/obituary.js`. If something hit you: `THINGS`, as `[one, several]`, and optionally `AFTER`. If not, it takes more, all in `write()`. Search for `hill` and do the same for yours:
   - the list in `killer` (or `sink`, if you go under), or it says that the cause hit you
   - the words in `K`, `beat` and `against`
   - an `else if` with how it ended and the opening line
   - optionally a headline in `heads`
5. Call `G.player.die(cause, by, lane)`; from a minigame return `dead: cause`.

Look at the death screen, the obituary, and a rewind.

## A sound

`addSfx(({ tone, noise, sing }) => ({ name: () => { ... } }))`, near the thing that makes it. Then `sfx.name()`, or `sfxAt(pos).name()` for something in the world. Nobody can check a sound from code, so tell the owner which ones are new.
