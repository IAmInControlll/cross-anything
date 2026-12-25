# Piano world and minigame: design

Status: approved by the owner on 2026-12-25.

## Intent

Another genre for the world to turn into: a giant piano you run across, with a Piano Tiles minigame in it that makes you feel you are really playing.

## What the owner decided

- A piano level, whose minigame is basically Piano Tiles.
- Tiles fall in six columns, played with A S D and F G H (first J K L, then changed by the owner).
- Für Elise and two or three other tunes, for variation.
- In the level itself, the floor makes sounds.
- Tiles that fell at a set speed were too difficult, even slowed down. They only move as you play, mistakes are unlimited, progress is shown, and you have to finish before a timer runs out.
- The rest of the design below was proposed to them and approved.

## The world: BIG DAVE’S SMALL PIANO

- You are tiny. Safe ground is ivory keys that sink and play a note as you step on them.
- Every lane you can stand on makes a sound, so running across the level is always audible.
- Dangerous lanes: felt hammers slamming down, metronomes sliding across, runaway piano stools.
- Its own border, music, map colours, death titles and obituary words.
- A row across the whole level, partway through, starts the minigame wherever you arrive along it.

## The minigame

- Any of the ten characters sits at the piano. Six columns, labelled A S D F G H.
- Each correct tile plays the next note of a real tune. The tune varies between runs: Für Elise, Ode to Joy and two others that are out of copyright.
- You get about 0.8 seconds for each tile, so 35 to 50 seconds. Some two-key chords, no held notes.
- A wrong key plays a sour note and nothing moves. If the time runs out, Dave shuts the lid: you go back to the run alive, without the prize.
- Finishing gives points and coins, and more for a perfect performance.
- The obituary reports how you played, using only recorded facts.

## Approaches

1. **One mistake ends it**, as in the classic. Tense, but over in seconds with six keys.
2. **Three mistakes end it.** Picked first, and turned down by the owner after playing it.
3. **Tiles that wait for you, against a timer.** What the owner asked for instead.
4. **Mistakes kill you.** Too harsh for a game that turns up at random.

For the code there is one sensible way: a world file with a `kit`, a file in `js/games/`, and `lane.play`, as the airport does.

## Constraints

- The rules in `CLAUDE.md`: chance through `aside()`, nothing heavy built mid-run, resets in `wipe()`, line endings kept.
- Adding a world changes the roads of old "Beat my life" links. This is expected.
- Nothing is committed or pushed unless the owner asks.

## Not included

Held notes, a choice of song, difficulty settings, a phone version.

## Left to the builder

The two other tunes, exact speeds and points, the look of props, and the wording of titles.
