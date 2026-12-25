# Piano world plan

**Goal:** a piano world whose floor plays notes, with a Piano Tiles minigame in it.

**Spec:** [`../specs/2026-12-25-piano-world-design.md`](../specs/2026-12-25-piano-world-design.md)

**How:** built in one session, without commits, because the owner has not asked for any.

## Files

| File | Job |
|---|---|
| `js/games/tunes.js` | the four tunes, turning them into falling tiles, and the rules for a hit or a mistake. No imports, so node can test it |
| `js/games/piano.js` | the minigame: scene, keys, card, winning and losing |
| `js/pianodata.js` | names, colours, floors and death titles. No imports |
| `js/piano.js` | the world: keys that sink, lanes, traffic, scenery, sounds |

## Tasks

- [x] Tunes and rules, checked in node: every tune lasts 24 to 36 seconds, uses all six columns, and never puts two tiles in one column at once
- [x] The world, registered everywhere in `ai-docs/recipes.md`
- [x] The minigame, with a line in the obituary
- [x] Play it in a browser: a perfect run, a run with three mistakes, all ten characters, the floor, and the real walk into the row
- [x] `check.js`, `worlds.js`, `edges.js`, `same-road.js`, `games.js`, and the docs

## What could go wrong

- Two keys pressed within 40 ms: both notes have to sound, although the game normally drops a repeat of the same sound that fast.
- One slip should cost one mistake, not two (the wrong key, and then the tile it was meant for).
- Pressing slightly too early in the right column should not be punished.
- Keys pressed while the game is paused should not count afterwards.
- Walking along the edge of the map should still find keys underfoot.
