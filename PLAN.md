# Life: game plan

(Called Cross Anything until 22 December 2026. The folder and the saved best score keep the old name.)

Working name.

## How to run
- Double-click `start.bat`, or run `node serve.js`, then open http://localhost:5173
- Code: `js/main.js` (loop, cameras, HUD, chaos events), `js/world.js` (worlds, lanes, scenery),
  `js/player.js` (running, styles, deaths, rewind), `js/actions.js` (A–Z), `js/characters.js`, `js/fx.js` (materials, particles, sound)

## Built so far (v1)
- Arrow keys run, Shift sprints, Space jumps, 1–8 running styles, ? shows every key
- All 26 letters do something, and so do , . / ' [ ] and the whole number row (numbers.js). ? runs a random one. The key list, music and sound are buttons bottom right; lasting effects toggle off when you press the key again
- Lasting powers run out after 6 to 15 seconds, and every active key recharges (seconds shown top right). Kick, tongue, jump, camera, species swap and blink mode are free. The table is POWERS in actions.js
- Every hit on anything fills fury. While it lasts you smash through whatever you touch: traffic, trains, trees, street furniture, buildings
- Yeet is a hand from the heavens (hand.js) that carries you to safe ground a few lanes on
- Worlds: roads, river, Olympics (you're on a bike), subway (auto-run), lava, space
- 10 characters on S: frog (the main one), kitten, chicken, shark on legs, banana, robot, pigeons in a trench coat, traffic cone, the Dogsitter (sharp suit, pistol, very happy dachshund), Rustbucket (home-made armour built from an old enamel cooker). The last two live in js/heroes.js
- Camera modes on V (redone in v3), 5 random chaos events, splat-on-the-lens death, R rewinds even after you die

## Built so far (v2: the kung fu frog update)
- K: spin kick that deflects cars back down their lane into the traffic behind them. Timed just as a car arrives it's a PERFECT DEFLECT (double points, slow-mo). In the air, K is a homing dive kick. Hold K for a tornado
- T: tongue grapple. Zip onto a car and ride its roof, swing to a lamp post, or yank a barrel over and kick it into traffic
- Shift: dash with invincibility frames (hold to sprint). Space: jump
- Traffic: cars, taxis, police, motorbikes, trucks, buses, ice cream vans, monster trucks, tanks. Heavy ones take 2 to 5 hits (dents first)
- Physics: launched vehicles tumble, bounce, slide with skid marks, crash into other traffic (chains fade out after 3 links), become smoking wrecks, some explode. Drivers get thrown out, land, and run off screaming
- Smashable props: hydrants (geysers that launch you), lamp posts, mailboxes, bins, benches, cones, explosive barrels
- Game feel: hit-stop, slow-mo, screen shake, impact stars, shockwaves, speed lines, a dramatic camera orbit on big hits, angry eyebrows when fighting
- Combos and multiplier (up to x10), floating score text, best score saved, instant restart with Space or Enter
- Something chases you from behind so you can't camp. Difficulty ramps: faster, denser, heavier traffic
- The world is about 4x wider to roam; traffic flows around wherever you are; scenery is solid

## Built so far (v3: the polish and chaos update)
- W is now a wrecking ball on a chain: it swings round you, and pressing W again lets it go. The old "skip to the next world" is gone
- Minimap on the left: lanes ahead, traffic, coins, and Death coming up behind, with the distance in metres. It flashes red when it's close
- The steamroller is now Death: a wall of dark mist full of blinking red eyes, led by one hooded reaper with a scythe (`js/reaper.js`). The first shot of a run looks back at it, then swings round to GO
- Worlds come in a random order every run, starting on one marked `gentle`
- Arcade cabinets stand in the lanes (pink on the phone map). Walk in to play a minigame: `js/minigame.js`, one file per game in `js/games/`
- World banners are fixed gates that span the whole level. The pizza world has one giant wall-to-wall portal instead
- Ten fake adverts (`js/ads.js`) on a TV set, in a newspaper or on a billboard, each with its own look and its own reward or side effect
- Fury bar: every hit fills it. When it's full you're unstoppable for 7 seconds
- Space mission: getting to the pizza world means flying a rocket through asteroids and rival flying saucers, then crashing into a planet-sized pizza. 30 seconds, arrows steer, hold K or Space to shoot. Losing all three hull points still lands you, without the bonus
- New world, INSIDE A PIZZA: sauce rivers with pepperoni to stand on, runaway pizza cutters, parmesan shakers to smash
- New world, SKATE PARK: you are on a skateboard, the ground goes up and down, ramps throw you into tricks, rails can be ground
- Roads turn up in every world, so there is always something to kick
- Chaos events: late businessmen stampede, a giant rubber duck, barrel air drop, rush hour (double points), moon gravity, night, jelly hour, swapped traffic, fake adverts. They come from a shuffled deck, so they don't repeat until you've seen them all
- Flat-out sprint (`js/run.js`): legs are solved from foot paths, so feet plant instead of sliding
- The frog has a red silk jacket, gold sash, topknot, long moustache and beard. The kitten has real fur. The other six were remodelled to match
- S goes through every character before repeating. They are built and their shaders compiled in the background, never mid-run, so swapping doesn't freeze
- Nine new camera views on V (`js/camera.js`), all looking up the lanes so the arrows always make sense; things in the way turn see-through
- Much more variety (`js/scenery.js`, `js/kit.js`, `js/vehicles.js`): 12 car shapes, 9 trucks, 10 tree species, new buildings, cows, ducks, signs and breakable props
- Key prompts are a gold key with a cream label, no boxes
- Close call bonus, jump buffering, short grace after walking off an edge, stopped cars push you instead of killing you
- Music for each world. 9 turns music off, 0 mutes everything, Esc pauses
- New code files: `js/bake.js` (merging meshes), `js/minimap.js`, `js/chaos.js` (random events), `js/mission.js` (space mission), `js/combat.js`, `js/physics.js`, `js/roller.js`, `js/textures.js`, `js/vehicles.js`
- Minigames built: fight, penalty, F1 lap, hill climb (`js/games/`), and work, a typing game that pops up mid-run (`js/work.js`)
- Hill climb courses are random: 3 or 4 set pieces out of 7, three hill styles, four places. F1 has four circuits (duck pond, desert, snow, teatime), each also mirrored. Never the same one twice running
- Life events (`js/lifeevents.js`, models in `js/lifeprops.js`, styles in `lifeevents.css`): mum, rent, school, battery, umbrella, parcel, wasp, gum, walkers, alarm. Test with `G.life('mum')`. They take turns with the ordinary chaos events. While one runs `G.lifeOn` holds its name and chaos waits; it borrows keys through `lifeKey`; `stopLife()` resets everything
- THE WEDDING (`js/wedding.js`): rice, corks, rolling cake, scooters, dance floor, bouquet. The altar at lane 13 starts the ring game (`js/games/ring.js`, hands per character in `js/games/hands.js`). Win: newlyweds with tin cans. Lose: you drag a toaster
- THE PINBALL MACHINE (`js/pinball.js`): bumpers, flippers, slingshots, drop targets, score reels; chrome balls and the drain kill
- Worlds can build themselves: give a theme a `kit` with `build(lane, ...)` and `tick(lane, dt)`. A minigame with `place` stays out of the arcade cabinets
- OFFICE (`js/office.js`, `js/boss.js`, `js/paper.js`): chair traffic, drifting paper, and the boss's floating head, who hands out the typing game 2 or 3 times per crossing. He waits for a life event to finish
- SUPERMARKET (`js/market.js`): belts, runaway trolleys, scanner (first hit tags you, second kills), puddles, tills, tannoy
- `js/labels.js`: many printed labels sharing one texture
- Obituary on death (`js/obituary.js`, The Evening Kerb): true facts only, from `js/record.js`. S saves it as a PNG. New features should record what happened there and add names to `THINGS`, `PLACES` and `LIVED`
- Key combos (`js/combos.js`, `js/moons.js`): 7, found ones are listed under the keys
- Clone funeral (`js/funeral.js`): when a clone dies, and sometimes when you do
- THE BIG MATCH: a football pitch to cross (`js/pitch.js`). The penalty is on its centre spot; score one and you knee slide off the pitch
- Death or Taxes: a question before the first run picks what chases you (`js/chaser.js`, `js/taxes.js`). It texts you as it gets closer (`js/notify.js`)
- Menu poses (`js/title.js`), standing-still fidgets (`js/idle.js`), 6 then 7 (`js/sixseven.js`), slime on the glass when you die (`js/smear.js`)
- Not built yet: more key combos, more worlds from IDEAS.md

## Core idea
- Looks like a normal lane-crossing game at first: get across roads without getting hit
- Then it goes off the rails: every letter key does something, the world keeps changing genre under you, and the camera does wild things
- Original characters, art and name. We take the genre, not any specific game's look

## Look: "cheap 3D render"
- Not blocky or voxel. Smooth, rounded, slightly-too-shiny low-budget CGI, like a 2000s screensaver, a mobile ad or a bargain-bin PS2 game
- Glossy plastic materials, big soft shadows, lens flare, bloom glow, over-saturated sky gradients
- Characters made of spheres, capsules and cylinders: googly eyes, rubbery limbs, wobbly squash and stretch
- Slightly janky on purpose: ragdoll flops, objects clipping, cars that bounce too much
- Built with Three.js, with all the shapes made in code. Bloom and other effects come from Three.js post-processing

## Movement: running instead of hopping
- You move freely and smoothly, no grid hops. The arrow keys run (decided), with momentum and skids, so all 26 letters are free for actions
- Running styles you can switch between, each feeling different:
  - Normal jog
  - Action-movie sprint: arms pumping, motion blur, slight slow-mo when you dodge close to a car
  - Naruto run: fast and low, hard to steer
  - Penguin waddle: slow but you can belly-slide
  - Cartwheel: fast but you go a bit random
  - Moonwalk: you run backwards
  - Crab walk: sideways only, very fast
  - Gallop on all fours
- Shift = sprint burst (stamina bar), Space = jump or dive roll

## Controls: open questions (let's talk these through)
- Decided: the arrow keys move and all 26 letters are actions
- Should actions be on a cooldown, or can you spam them?
- Should some keys combo? (e.g. fireball while in flight mode = meteor dive)
- Mouse: aim fireballs and lasers, or keyboard-only?
- Number keys: running styles? camera modes? jump to a world?
- Shift / Ctrl / Tab / Enter / Backspace: also do something?

## Draft key ideas (to be cut down and assigned)
- Fireball, kick, flight mode, jetpack, grow giant, shrink tiny, switch species, cycle camera
- Summon bike, hoverboard, car; rewind 3 seconds; slow-mo; explode all cars
- Meteor shower, ghost/noclip, disco party mode, flip gravity, shield bubble, earthquake
- Invisibility, upside-down world, laser eyes, yeet yourself, dash, anvil drop
- Clone yourself, freeze time, rain of cows, turn every car into a duck, big-head mode
- Fart boost, tornado, magnet (pull in coins), trampoline, become a ragdoll

## Main character (decided): a Chinese bipedal frog
- A frog that walks upright and stars in every run and on the title screen
- Design ideas (to confirm):
  - Glossy green plastic skin and big shiny googly eyes, in the cheap-render style
  - Wears a red silk tang jacket with knot buttons and black kung fu slippers
  - A nod to the Chan Chu, the lucky money toad of Chinese folklore: carries a gold coin it flips when idle; coins it collects get strung on a cord round its neck
  - Moves: frog-leap jump, tongue grab (could be one of the letter keys), kung fu stance in the fight scenes
  - The culture shows in the outfit and folklore, never in mocking stereotypes (no fake accents or caricatured features)
- Name: to decide
- Pressing S still swaps species; it turns back into the frog when you die or restart

## Species to switch between
- Chicken, shark on legs, dinosaur, robot, cat, frog, businessman, banana, tiny horse

## Worlds (each lasts a stretch, then morphs into the next)
- Roads and traffic
- River with floating logs and lily pads
- Olympic track: you're on a bike racing cyclists, with hurdles
- Endless subway runner: 3 lanes, trains coming at you, auto-run forward
- Later: lava floor, space with asteroids, giant kitchen counter, others

## Minigame interruptions (not everything is running)
- Sometimes the run stops and you're dropped into a short, simple scene with its own controls, then dumped back into the run
- Triggered by what you run past or into. The camera snaps to whatever view suits the scene
- Ideas so far:
  - Fight scene: 2.5D side-on brawler, very simple (punch, kick, block, one special). A car driver gets out and fights you, or a pigeon gang
  - Soccer stadium: run through one and you have to take a penalty against a giant goalkeeper
  - F1 track: run past one and you do a lap in a bird's-eye top-down racer
- Each one is 20–40 seconds, wins give coins or a power-up, losing just sends you back to the run
- More to come from the brainstorm

## Camera modes
- Classic tilted top-down, first person, side-on, fisheye spin, slow cinematic orbit, drunk wobble cam
- Some worlds force a camera (the subway runner is behind-the-back)

## Game loop
- Score is distance travelled; coins are just for chaos
- Get hit = ragdoll fly-off and quick restart, unless you're giant, a ghost or invisible
- Random chaos events every so often

## Tech
- One HTML page plus a few JS files, Three.js from a CDN, runs in any PC browser
- Sound effects made in code with Web Audio
- Lives in this folder; can also be published as a private claude.ai link to share

## Build order
1. Free running movement, roads, cars, getting hit, score, the cheap-render look
2. Running styles and sprint
3. Letter-key actions, about 8 at a time
4. Species and camera modes
5. World morphing: river, Olympics bike, subway runner
6. Chaos events, sound, screen shake, particles, key legend

## Still to decide
- The game's name
- Which control layout (a, b or c above)
- Silly-cartoon or intense-explosions, or both

## Graphics levels and freezes (22 December 2026)
- `js/gfx.js`: Low, Medium, High (default) and Max, on the menu and the pause screen, saved as `crossanything.gfx`. The table at the top says what each one changes. No level touches traffic or hitboxes.
- If a computer can't keep up, `watchSpeed` draws fewer pixels, and puts them back if that didn't help.
- `js/warm.js`: builds the see-through versions of materials while the menu is up. Anything new that turns see-through mid-run should be added there, or the first time will freeze the game.
- Characters are sculpted a few milliseconds at a time (`inSlices` in `js/characters.js`).
- `shape()` in `js/bake.js` shares plain shapes. Never bend one it gives you.

## Loading (22 December 2026)

- The loading screen is `#load` in `index.html`: the frog runs from Death along a road that is the progress bar. The first 40% is files arriving, the rest is `breathe(percent)` calls in `main.js` and `warmUp`.
- `index.html` lists every script so they download together. Run `node preload.js` after adding or removing a file.
- Only what the first run can need at once is built while loading. The hands, minigames, Mum's photo and the other characters get ready in small slices behind the menu, once `G.compile` exists.
- Lilita One is stored in `fonts/`. The obituary fonts still come from Google and load late.

## New worlds, the bench and Beat my life (22 December 2026)
- Worlds: Airport (`airport.js`), FLATPÅKK (`flatpakk.js`), The Waiting Room (`ward.js`), Early Morning Gas Station (`services.js`) and the Backrooms (`backrooms.js`, at most once a run). Their minigames are `bag`, `chair`, `operation`, `parking` and `exit` in `js/games/`.
- `graveyard.js`: the last 20 deaths leave a stone on the lane where they happened. `wave.js`: somebody waves at you. `terms.js`: terms and conditions. `phone.js`: phones are told to come back with a keyboard.
- `bench.js` and `quiet.js`: the ending, at lane 1000. `G.nearBench(5)` in the console puts you just before it.
- Beat my life: `rival.js` packs a finished run into the link after `#life=`, with no server. `seed.js` makes the road the same for both players.
  - `seed.js` must stay the first import in `main.js`.
  - Anything made once and kept (a material, a shared model) must be made inside `aside()`, or two players get different roads.
  - Adding, removing or renaming a world changes the roads old links lead to. Those links still open, and say so.
