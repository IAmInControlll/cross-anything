# Where everything is

One line per file. `node tools/check.js` fails if a script or stylesheet is missing from this page. How the parts work together: [`architecture.md`](architecture.md).

## Page and tools

| File | What it is |
|---|---|
| `index.html` | all the HTML: loading screen, HUD, menu, question sheet, pause, death screen, cards. Also the import map and the script list |
| `style.css` | almost all styles |
| `lifeevents.css` | styles for life events and the phone calls |
| `night.css` | styles for the waiting room and gas station games |
| `fonts/` | Lilita One. The newspaper fonts come from Google |
| `serve.js`, `start.bat` | the local server; `PORT` changes the port |
| `preload.js` | rewrites the script list in `index.html` |
| `tools/check.js` | checks that need no browser |
| `tools/lib.js` | shared by the browser checks below |
| `tools/play.js`, `tools/worlds.js`, `tools/games.js`, `tools/powers.js` | does it run; every world; every minigame; every key and life event |
| `tools/edges.js`, `tools/same-road.js`, `tools/soak.js` | getting boxed in; shared links; long runs |

## The core

| File | What it is |
|---|---|
| `js/main.js` | start-up, renderer, HUD, menu, keyboard, `wipe` / `newGame` / `toMenu`, the frame loop |
| `js/game.js` | `G`, the shared state, and small helpers: `rand`, `pick`, `clamp`, `laneOf`, `groundAt`, `toast` |
| `js/seed.js` | controlled chance: `seeded`, `aside`, `RUN` |
| `js/world.js` | `THEMES`, `LANE_LOOK`, building and moving lanes, the order of worlds, `warmUp` |
| `js/player.js` | movement, collisions, running styles, death, rewind |
| `js/actions.js` | what every key does (`ACTIONS`) and how long it lasts (`POWERS`) |
| `js/numbers.js` | the number row, and minus and equals |
| `js/combos.js` | two keys that do something together |
| `js/combat.js` | hitting things, dash, kick, tongue, score, multiplier, fury |
| `js/physics.js` | everything that flies: launched cars, wreckage, drivers, explosions |
| `js/record.js` | what happened this run |
| `js/camera.js` | the nine views, the opening shot, the lens |
| `js/warm.js` | getting shaders ready early, `breathe` |
| `js/gfx.js` | graphics levels |
| `js/mood.js` | fog and light per world |

## Characters

| File | What it is |
|---|---|
| `js/characters.js` | sculpting tools, and eight of the ten characters |
| `js/heroes.js` | the Dogsitter and Rustbucket |
| `js/run.js` | the sprint |
| `js/idle.js` | fidgets when standing still, the knee slide |
| `js/title.js` | poses on the menu |
| `js/rides.js` | bikes, trolleys, skateboard and the rest, fitted to whoever gets on |
| `js/sixseven.js` | 6 then 7 |
| `js/hand.js` | the hand from the sky, the open palm |

## What chases you

| File | What it is |
|---|---|
| `js/chaser.js` | your answer: Death or Taxes |
| `js/roller.js` | moving the chaser, and Death's cloud |
| `js/reaper.js` | the hooded one in the cloud |
| `js/taxes.js` | the avalanche of paperwork |
| `js/notify.js` | its texts to your phone |

## Models, floors and effects

| File | What it is |
|---|---|
| `js/kit.js` | simple parts and shared materials that models are built from |
| `js/bake.js` | merging models, `cloneVariant`, shared shapes, turning see-through |
| `js/labels.js` | many printed labels on one texture |
| `js/vehicles.js` | cars, trucks, tanks, and the things you can smash |
| `js/scenery.js` | trees, buildings, animals, trains, and `dress` for each world |
| `js/edge.js` | the border of the map, and keeping it clear |
| `js/textures.js` | floors |
| `js/partytextures.js`, `js/backtextures.js`, `js/shoptextures.js`, `js/nightfloors.js` | floors for the wedding and pinball; backrooms; airport and FLATPÅKK; waiting room and gas station |
| `js/fx.js` | particles, marks on the ground, floating text, all basic sounds, music |
| `js/voices.js` | sounds with a throat, a crowd or an engine |
| `js/partysounds.js`, `js/backsound.js`, `js/shopsounds.js`, `js/nightsounds.js` | sounds for the same four groups of worlds |

## Worlds with their own files

Roads, river, pizza, Olympics, subway, lava and space are built in `js/world.js` and `js/scenery.js`.

| File | World |
|---|---|
| `js/pitch.js` | The Big Match: the footballers |
| `js/park.js` | Skate Park: hills, ramps, rails, skaters |
| `js/wedding.js`, `js/wedcast.js` | The Wedding, and its guests |
| `js/pinball.js` | The Pinball Machine |
| `js/piano.js` | Big Dave’s Small Piano: the keys that play, what drives on it, piano sounds |
| `js/pianodata.js` | names, colours and floors for it |
| `js/office.js`, `js/boss.js`, `js/paper.js` | Office, the floating boss, loose paper |
| `js/market.js` | Supermarket |
| `js/airport.js`, `js/flatpakk.js`, `js/shopfolk.js` | Airport, FLATPÅKK, and the people in both |
| `js/ward.js`, `js/patients.js` | The Waiting Room, and its people |
| `js/services.js` | Early Morning Gas Station |
| `js/nightdata.js`, `js/nightprops.js` | names, colours and props for those two |
| `js/backrooms.js`, `js/backkit.js` | The Backrooms, and what they are built from |
| `js/quiet.js`, `js/bench.js` | the way to the bench, and the ending |

## Minigames

| File | What it is |
|---|---|
| `js/minigame.js` | the contract, arcade cabinets, starting and finishing |
| `js/brief.js` | the opening card |
| `js/games/fight.js` | Road Rage. Also exports crowds, poses and speech bubbles to other games |
| `js/games/penalty.js` | Spot Kick |
| `js/games/lap.js` | Lap of Honour, the F1 one |
| `js/games/climb.js` | Hill Trouble |
| `js/games/ring.js`, `js/games/hands.js` | The Ring, and close-up hands for every character |
| `js/games/bag.js` | Bag Check, at the airport |
| `js/games/chair.js` | chair, desk or bookshelf, in FLATPÅKK |
| `js/games/operation.js` | The Operation, in the waiting room |
| `js/games/parking.js` | Parallel Parking, at the gas station |
| `js/games/piano.js`, `js/games/tunes.js` | Dave’s Recital, in the piano; and its tunes and rules |
| `js/games/exit.js` | The Way Out, in the backrooms |
| `js/games/sit.js` | sits any character on something |
| `js/mission.js` | Space Delivery, the rocket |
| `js/work.js` | typing jobs |

## Interruptions and everything around a run

| File | What it is |
|---|---|
| `js/chaos.js` | random events, and when they happen |
| `js/lifeevents.js`, `js/lifeprops.js` | life events, and their models |
| `js/wave.js`, `js/terms.js` | two life events with files of their own |
| `js/ads.js` | adverts |
| `js/funeral.js` | clones carry a tiny coffin |
| `js/moons.js` | cars kicked into the sky |
| `js/minimap.js` | the phone with the map |
| `js/obituary.js` | the newspaper page when you die |
| `js/smear.js` | what you leave on the glass |
| `js/graveyard.js` | stones where you died before |
| `js/rival.js` | Beat my life: links and the ghost |
| `js/phone.js` | what a phone gets instead of the game |
