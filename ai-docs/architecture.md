# How the game works

Read the part you are about to change. Where each file is: [`structure.md`](structure.md). Steps for adding things: [`recipes.md`](recipes.md).

- [The world in numbers](#the-world-in-numbers)
- [Starting up](#starting-up)
- [One frame](#one-frame)
- [Starting and ending a run](#starting-and-ending-a-run)
- [Worlds and lanes](#worlds-and-lanes)
- [Chance, and why it is controlled](#chance-and-why-it-is-controlled)
- [The player and characters](#the-player-and-characters)
- [Keys and powers](#keys-and-powers)
- [Dying](#dying)
- [Minigames](#minigames)
- [Things that interrupt a run](#things-that-interrupt-a-run)
- [What happened, and the obituary](#what-happened-and-the-obituary)
- [Models and materials](#models-and-materials)
- [Freezes](#freezes)
- [Sound and music](#sound-and-music)
- [What is saved](#what-is-saved)
- [Traps](#traps)

## The world in numbers

Forward is **-z**. A lane is `LANE` = 2 metres deep, so lane `i` is at `z = -2i`; `laneOf(z)` converts back. You can move between `-HALF_W` and `HALF_W` (45) in x. Traffic loops within `SPAN` (45) of the player, not of the map. Characters face -z, traffic is built facing +x. Heights come from `groundAt(x, z)`, which is 0 everywhere except the skate park.

`G` (`js/game.js`) holds the shared state: `G.player`, `G.world`, `G.keys` (keys held now), `G.running`, `G.mission` (in a minigame or the rocket), `G.mini` (the minigame, if it is one), `G.paused` (the game paused itself), `G.userPaused` (you did), `G.under` (in the backrooms), `G.still` (at the bench), `G.lifeOn` (the life event going on).

## Starting up

`index.html` holds all the HTML, the import map for Three.js, and the list of scripts to download at once. `js/phone.js` takes over on anything without a keyboard. `js/main.js` then:

1. waits up to 2 seconds for the lettering font, because signs are painted onto canvases
2. makes the renderer, lights and effects
3. calls `warmUp` (`js/world.js`), which builds one of everything, with `breathe(percent)` in between so the loading bar moves
4. compiles the shaders and sets `G.compile`
5. shows the menu and starts `frame`

Setting `G.compile` is the signal for the rest (other characters, minigames, big hands, see-through materials) to get ready in small pieces behind the menu.

## One frame

`frame` in `js/main.js` runs one of these, in this order of importance:

| State | What runs |
|---|---|
| 6 then 7 was pressed (`busy()`) | only that animation |
| a typing job is up (`working()`) | the job, and what is chasing you, more slowly |
| `G.mission` | `missionFrame` (rocket) or `miniFrame` (minigame) |
| running | the world, player, combat, physics, chaser, events, camera, HUD |
| not running | `titleScene`: the menu |

There are three clocks. `dt` is real time. `pdt` is the player's time, slowed by slow motion. `wdt` is the world's, slowed more, and most things multiply it by `G.worldScale`, which is 0 while time is stopped. Use the world's clock for traffic and the player's for the player.

## Starting and ending a run

`newGame()` = `wipe()`, then a new road, `World` and `Player`. `toMenu()` also calls `wipe()`. **`wipe()` is the one place that resets everything**: it calls each system's own reset, clears the record and sets the fields of `G` back to nothing. It also removes every object from the scene that was not there from the start, so models that live through several runs have to be added again.

## Worlds and lanes

`THEMES` in `js/world.js` is the list of worlds. `World` strings them together as `segments` in shuffled order: no repeats until all have been seen, starting with one marked `gentle`. `ensure(from, to)` makes lanes ahead of you and drops those behind. `js/quiet.js` takes over near lane 1000, where the bench is.

What a theme can say:

| Field | Meaning |
|---|---|
| `name`, `len` | the sign over the entrance, and how many lanes |
| `skyTop`, `skyBot`, `sun`, `mood` | sky colours; brightness of the sun; fog and light (`js/mood.js`) |
| `ground`, `tex` | `tex` is the floor, a name in `js/textures.js` |
| `hazard` | which dangerous lanes, and how often: `{ road: 2, rail: 1 }` |
| `groundRatio` | how much of it is safe ground |
| `decor` | scenery (`dress` in `js/scenery.js`), props (`PROP_SETS` in `js/vehicles.js`) and the border (`STYLES` in `js/edge.js`) |
| `gentle` | may be the first world of a run |
| `rare`, `drop` | not in every run; no sign, the ground gives way |
| `indoors` | no clouds |
| `ride`, `bike`, `autoRun`, `lowGrav`, `park` | lends you something to ride, runs by itself, low gravity, hilly ground |
| `pitch`, `altar`, `play` | the row, counted from the start of the world, where its own minigame starts |
| `mission` | you get there by rocket |
| `furnish(lane, i, first, local, len)` | adds to lanes that are otherwise built the usual way |
| `layout(len)` or `kit.plan()` | lays out the rows in order, instead of by chance |
| `kit: { build(lane, { first, spot, look }), tick(lane, dt), plan?() }` | the world builds its own lanes, in its own file |
| `boss`, `tannoy`, `tills`, `trees`, `quiet`, `track` | extras for one or two worlds; search for where they are read |

A `Lane` is safe `ground` or a type from `LANE_LOOK`, which gives its floor, what drives on it (`kind`) and whether it is `lethal` (traffic) or `water` (you sink unless you stand on something). A lane carries:

- `movers`: traffic, `{ kind, x, w, h, d, mesh, ... }`, made by `makeMover`
- `obstacles`: solid things, `{ x, r, h?, obj? }`
- `props`: things you can smash, added with `lane.addProp(type, x)`
- `tall`: things that turn see-through when they stand between you and the camera, `{ obj, x, hw }`
- `coins`, `arcade`, and whatever the world's own file adds

`js/edge.js` runs last for each lane. It puts up the visible border and removes obstacles within 2.8 metres of the edge, so you can't be cornered. It can only remove obstacles that have an `obj`. Worlds in its `OWN` set look after their own edges, and nearly solid rows in worlds with `play` keep their walls.

`warmUp` builds sample lanes with numbers below -100. A `kit.build` can check `lane.i < -100` and then build one of everything it might ever need.

## Chance, and why it is controlled

"Beat my life" (`js/rival.js`) puts a whole run into a link, after the `#`, with no server. The other player has to get the same road. So while a lane is built, `Math.random` follows numbers that depend only on the run and the lane:

- `seeded(key, make)`: chance inside `make` depends on the run and `key`. Used for each lane, and for each part of a lane that may use up a varying amount of chance.
- `aside(make)`: chance inside `make` is really random and uses up none of the run's numbers. **For anything made once and then kept**, since only the first player to need it would use the numbers.
- Everything outside lane building is as random as usual.

Adding, removing or reordering worlds changes the roads that old links lead to. Those links still open and say so.

Check with `node tools/same-road.js`.

## The player and characters

`Player` in `js/player.js` does movement, collisions, animation, dying and rewinding. `p.has('ghost')` asks whether a lasting effect is on. `p.grace` is a short time in which ordinary traffic can't hurt you; trains ignore it, but not `p.iframes`.

`SPECIES` in `js/characters.js` has the ten characters. The last two are built in `js/heroes.js`. Each returns a rig: pivots such as `rig.head`, `rig.armL`, `rig.legL` that the animation turns, so that running, riding and poses work for every body. Shapes are sculpted from soft blobs (`sculpt`, `blob`, `biped`), which takes seconds for all of them, so `inSlices` does it a few milliseconds at a time. A function used with `inSlices` may be **stopped and started again from the top**, so everything expensive in it has to go through `memo`, `kit` or `blob`, which remember what is finished.

`js/rides.js` measures whoever gets on and solves the joints so hands and feet reach. `js/run.js` does the same for the sprint.

## Keys and powers

Most keys go through the `keydown` listener in `js/main.js`. Three others exist: `js/ads.js` takes every key while an advert is up, `js/minigame.js` collects taps, and `js/brief.js` looks for Enter. The main one asks in order: the question sheet, the key list, the bench, a typing job, pause, the menu and death screen, a life event that has borrowed the key, then the game itself.

`ACTIONS` in `js/actions.js` says what each key does: `{ name, desc, run() }`. The number row comes from `js/numbers.js`. Returning `false` from `run` means nothing happened, so it costs nothing. `POWERS` says how long an effect lasts (`secs`), how to tell it is `on`, and how long until it can be used again (`wait` or `rest`). A key with no entry there is always free. `js/combos.js` watches for two keys that do something together.

## Dying

`G.player.die(cause, by, lane)`:

1. uses up a spare life if you have one (key 9), and then nothing else happens
2. shows a title from `DEATHS[cause]` in `js/player.js`; worlds add their own causes
3. animates: causes in `SINKS` go under, `roller` is whatever was chasing you, the backrooms carry you off (`carried`), and anything else throws you at the camera and you slide down the glass
4. calls `G.onDeath`, which starts the obituary and perhaps a funeral
5. `G.showDead` puts up the death screen

The bench ends a run without `die()`. R rewinds, even from the death screen. `js/graveyard.js` puts up a gravestone only when the run is really over.

Files named after the steamroller (`js/roller.js`, `resetRoller`, cause `roller`) are about what chases you, Death or Taxes. The steamroller is long gone.

## Minigames

The contract is at the top of `js/minigame.js`. One file per game in `js/games/`. A game is built in the same scene, 420 metres up, inside `ctx.root`, and the lanes are hidden meanwhile.

- Every game opens with a card (`js/brief.js`): name, goal and keys, for 4 seconds, or until Enter. **While it is up, `update` runs with almost no time and no keys**, so the first frame has to look right.
- Setting `done` leaves the game. `done.dead` is a cause of death, and it ends the run. Hill Trouble (`hill`) and The Way Out (`dark`) do this. The rocket calls `perish('space')` itself.
- `silent: true` on a game turns the music off while it is played (the recital makes its own), and `quiet: true` leaves the music of the world on.
- Games start from an arcade cabinet, unless they have a `place`. Those start at their row in a world. The penalty is on the football pitch.
- The rocket is `js/mission.js`, which is not in the list of games but uses the same card. Typing jobs (`js/work.js`) are not minigames and have no card.

## Things that interrupt a run

`js/chaos.js` starts something every 9 to 14 seconds, taking turns between its own events and life events (`js/lifeevents.js`). It waits while a life event is on. Adverts and typing jobs are in its deck too.

A life event borrows keys, slows the world with `G.lifePace`, and has to leave no trace: `stopLife()` puts everything back.

## What happened, and the obituary

`js/record.js` has no imports, so anything can write to it: `count`, `tally`, `list`, `visit`, `struck`, `used`. `js/obituary.js` turns it into a newspaper page and may only use what is written there or what is standing near where you fell. It has a table of words for each kind of thing: `THINGS` (what hit you), `PLACES` (worlds), `DID` (powers), `AFTER`, `LIVED` (life events), `SAW`, `FINDS`. Something that is missing gets a plain fallback, so nothing breaks, but it reads worse.

## Models and materials

Everything is made in code. `js/kit.js` is the box of bricks for things: colour lives in the vertices, so parts of many colours share one material and merge into one mesh (`weld`). Characters use the sculpting in `js/characters.js`.

- `cloneVariant(name, n, make)`: makes up to `n` versions, merges each, then hands out clones. Clones share geometry, so **never bend or dispose of it**.
- A part that has to keep moving after merging gets `userData.live = true`.
- `labelSheet` (`js/labels.js`): many printed labels on one texture.
- Lanes are never freed piece by piece, because their geometry is shared.

`js/gfx.js` has the graphics levels. No level changes traffic or what can hit you.

## Freezes

The first time a material is drawn in a new way, the graphics card has to compile it, and the game stops. The same goes for sculpting a character. So:

- New world: build one of everything in a `stock...` function called from `warmUp`, or when `lane.i < -100`.
- New minigame: give it `warm()`, which returns the scene.
- Something that turns see-through in the middle of a run: add it to `warmShaders` in `js/warm.js`. See-through is a different shader.
- Something big: build it in pieces with `inSlices`.
- A large panel in HTML: the browser also stops the first time it draws one. `js/lifeevents.js` shows the call, the terms and the rent letter once behind the menu, too faint to see (`#lifeSheet.unseen`). Add yours to that list.
- A picture made in code: save it as a PNG. Chrome draws a JPEG in a way of its own, and the first one costs about 60 ms.

A frame over 50 ms in `node tools/powers.js` or a number above 0 under "new shaders" shows what was missed.

## Sound and music

All sound is made with Web Audio in `js/fx.js`. `sfx.crunch()` plays at full volume; `sfxAt(pos).crunch()` fades with distance and more once it is behind you, so **use that for anything in the world**. Other files add sounds with `addSfx`. The same sound twice within 40 ms is played once, so a chord has to be one call, and keys that can be pressed together need a sound each (`note0` to `note5` in `js/piano.js`). Music is a short score per world in `TRACKS`, found by the name of the world, or by `track` if the theme has one. A world without a score is silent, as the backrooms are on purpose.

## What is saved

In `localStorage`, all with the prefix `crossanything.`: `best`, `combos` (found), `fear` (Death or Taxes), `gfx`, `graves` (the last 20 deaths), `obits` (phrases used lately, so the paper doesn't repeat itself).

## Traps

Things that have cost time before:

- **A check that says everything is fine may be testing nobody.** If the player is dead or in a minigame, nothing happens and nothing fails. Look at the lane number and a picture.
- Line endings differ from file to file. `sed -i` in Git Bash turns CRLF into LF, and then the whole file shows up as changed.
- The lettering font arrives late. Paint signs when they are first needed, not when the file loads.
- `js/heroes.js` and `js/characters.js` import each other, so nothing at the top level of `heroes.js` may use the other file.
- Checks for `G.paused` alone miss the player's own pause, `G.userPaused`. A `keydown` listener of your own has to look at both.
- The browser's tab may be in the background, where timers crawl. Loading uses `breathe` for that reason.
- Several browsers open at once make frame times look terrible. Measure with one.
