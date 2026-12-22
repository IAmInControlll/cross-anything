# Testing

There are no unit tests. The checks in `tools/` open the real game in a hidden Chrome window of their own, so they don't disturb anybody who is playing.

## Before the first time

1. The game has to be running: `node serve.js`. If http://localhost:5173 already answers, use that one. For another port set `PORT`.
2. Google Chrome has to be installed.
3. `npm install --prefix tools` (only needed if a check says that `playwright-core` is missing).

## Which check to run

| You changed | Run | Takes |
|---|---|---|
| Anything | `node tools/check.js` | seconds, no browser |
| Anything that runs | `node tools/play.js [low\|medium\|high\|max]` | about 25 s |
| A world, lanes, scenery, props | `node tools/worlds.js ["NAME" ...]` | all: about 1 min |
| Where solid things stand | `node tools/edges.js ["NAME" ...]` | under 1 min |
| Anything used while a lane is built | `node tools/same-road.js [lanes]` | under 1 min |
| A minigame, the opening card | `node tools/games.js [id ...]` | all: under 1 min |
| Keys, powers, life events | `node tools/powers.js [keys\|life]` | about 1 min |
| Something that could leak or pile up | `node tools/soak.js [seconds]` | 1 min or as long as you say |

They print `no errors` or a list, and exit with 1 if there were any. Pictures go to `tools/shots/`, which is not in git. **Open them.** A check can pass while a character has its head on backwards.

Known results that are fine:

- `edges.js`: AIRPORT and FLATPÅKK have a few boxed-in spots, because their walls are the maze.
- `same-road.js`: obstacles and coins may differ by a few centimetres. Worlds, lane types, speeds and traffic may not.
- `worlds.js` and `games.js` use three browsers at once, so read their frame times as a hint. For real numbers use `play.js` with nothing else running.
- `powers.js`: opening the terms and conditions or the call from Frog’s mum has one frame of about 60 to 75 ms. "Not possible here" means the event's own `can` said no, for example because there is nothing suitable nearby.
- A run that starts within a few seconds of loading can have one frame of about 200 ms, because the menu has not finished getting things ready. The checks wait 9 seconds for that reason.

## Writing your own

`tools/lib.js` does the work: `open`, `setup`, `phase`, `frames`, `shot`. After `setup`, traffic and whatever is behind can't kill the player, who walks forward alone. A deadly minigame still can. In the page, `page.evaluate` can use `go('SUBWAY')`, `startGame(...)`, `PILOT = false` and `MORTAL = true`.

Make sure the thing you are testing is happening. If the player is dead, paused or in a minigame, nothing goes wrong because nothing goes on.

## In the browser console

| Type | What it does |
|---|---|
| `G` | everything about the running game |
| `G.life('mum')` | starts a life event; `G.lifeNames` lists them, `G.stopLife()` ends it |
| `G.work()` | a typing job |
| `G.nearBench(5)` | puts you 5 lanes before the ending |
| `G.noChaos = true` | no random events |
| `G.player.grace = 999` | traffic can't hurt you, but trains can |
| `G.player.die('train')` | dies of that cause |

## What only a person can check

How a sound sounds, whether a minigame is fun, and whether the chaos is the good kind. Say so when you hand something over.
