# Life: agent guide

"Life" is a browser game in plain JavaScript and Three.js. You run forward across lanes of traffic, Death or Taxes is behind you, and the world keeps turning into something else. The name is the point: it is "kinda what life feels like". It should feel like **fun chaos**.

There is no build step, no framework and no `package.json` for the game. The folder and the saved data still use the old name, `cross-anything`.

- Run it: `node serve.js`, then http://localhost:5173 (or double-click `start.bat`). Reload to see a change.
- It is live at https://iamincontrolll.github.io/cross-anything/. **Pushing to `main` publishes it** about a minute later, from the root of the repository.

This file holds the rules for every task. Details live in `ai-docs/`, one topic per file.

## Which doc to read

| Before you... | Read |
|---|---|
| Look for where something lives | [`ai-docs/structure.md`](ai-docs/structure.md): every file, one line each |
| Change how something works: the frame loop, lanes, deaths, minigames, chance, loading | [`ai-docs/architecture.md`](ai-docs/architecture.md) |
| Add a world, minigame, key, life event, character, prop, sound or way to die | [`ai-docs/recipes.md`](ai-docs/recipes.md): every place each one has to be registered |
| Change how anything looks, reads or plays, or suggest a feature | [`ai-docs/design.md`](ai-docs/design.md): what the owner has decided, and what they turned down |
| Test anything | [`ai-docs/testing.md`](ai-docs/testing.md): the checks in `tools/` and the console shortcuts |
| Look for something new to build | [`ai-docs/ideas.md`](ai-docs/ideas.md) |

## Rules that break the game when forgotten

1. **`js/seed.js` stays the first import in `js/main.js`.** It replaces `Math.random`, so that a "Beat my life" link gives two players the same road.
2. **Anything made once and kept has to be made inside `aside()`** if it uses chance: a shared material, a cached model. `cloneVariant`, `variant` and `shape` already do this. Otherwise the second player gets a different road.
3. **After adding or removing a file, or changing a static import, run `node preload.js`.** It rewrites the script list in `index.html`, and needs an internet connection.
4. **Nothing heavy may happen for the first time in the middle of a run.** A new model or a new kind of material stops the game while it is built. Build it while loading or behind the menu: see "Freezes" in the architecture doc.
5. **Undo what you change.** Anything that lasts longer than a moment needs a reset that `wipe()` in `js/main.js` calls, or it carries over into the next run.
6. **The obituary only prints facts.** A new feature writes what happened to `js/record.js`, and gives `js/obituary.js` words for it. Never let it make something up.
7. **Keep each file's own line endings.** Some files use CRLF and some LF. `sed -i` in Git Bash strips CRLF, and `grep` there hides it. In Python, open files with `newline=''`. `tools/check.js` tells you if a file changed.
8. **Saved data keeps its `crossanything.` prefix** in `localStorage`, or players lose their best score.

## Working in this code

- Lines are long and dense. Search first, then read a range; `cut -c1-250` keeps output readable. Match the style of the file you are in: small helpers, few comments, and comments that say why.
- Find things by name, not by line number. The docs name functions and tables for the same reason.
- The state everybody shares is `G` in `js/game.js`. It is on `window`, so you can use it in the browser console.
- The owner is often playing the local version while you work. Save files in a working state, and don't start a second server if port 5173 already answers.
- Characters have to look right **everywhere**: running, sitting, on a bike, in every minigame, from behind. (The menu only ever shows the frog.) All ten have different bodies, so check more than the frog.
- `_anatomy.html`, `.backups/` and the chat transcripts (`20*-*.txt`) are the owner's and are not in git. Leave them alone.
- The repository is public. No personal names, emails or paths from somebody's computer in anything you commit.

## Write down what the owner decides

When the owner decides something about the game or turns an idea down, add it to [`ai-docs/design.md`](ai-docs/design.md) in the same piece of work, without being asked. Ideas they turned down go under "Turned down", so that nobody suggests them again. If a new decision replaces an old one, change the old line instead of adding a second. Only write down what they said, not what you think they would want.

## Words in the game

The owner calls clipped, comma-spliced writing "sloppified" and wants none of it. Text in the game is **one natural phrase that says what happened or what to do**.

| Not this | This |
|---|---|
| "tiny, in goal" | "Score at least two of your three kicks against Tiny, the goalkeeper." |
| "services, 3am" | "Early Morning Gas Station" |

Be funny through what is said, not through the rhythm. In single-quoted strings use the curly ’ for apostrophes.

## Before you say it is done

1. `node tools/check.js`: takes seconds and needs no browser.
2. Look at the change in the real game. Take a picture and open it; most mistakes here are visual.
3. Run the check in `tools/` that covers what you touched (table in [`ai-docs/testing.md`](ai-docs/testing.md)).
4. Update the doc that owns the fact you changed. Each fact lives in **one** place:

| You changed | Update |
|---|---|
| Added, removed or repurposed a file | `ai-docs/structure.md` (`tools/check.js` fails until you do) |
| How a system works, or a trap you fell into | `ai-docs/architecture.md` |
| The steps for adding something | `ai-docs/recipes.md` |
| A decision by the owner, or an idea they turned down | `ai-docs/design.md` |
| An idea that got built | `ai-docs/ideas.md` |
| A check or console shortcut | `ai-docs/testing.md` |

Commit and push only when the owner asks. Say plainly what you did not test: nobody but a person can hear whether a sound is right.
