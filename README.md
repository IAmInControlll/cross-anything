# Life

A browser game about crossing roads, more or less. You run, something is behind you, every key on the keyboard does something, and the world keeps changing into a different one.

**Play it: https://iamincontrolll.github.io/cross-anything/**

You need a computer with a keyboard. It does not work on a phone.

## How to play

| Key | What it does |
|---|---|
| Arrows | run |
| Space | jump |
| Shift | dash; hold it to sprint |
| K | kick whatever is about to hit you |
| R | rewind, even after you die |
| V | change the camera |
| S | become somebody else |
| Everything else | find out, or open the list of keys in the game |
| Esc | pause |

At the start you are asked what you fear more, death or taxes. Your answer is what chases you.

When you die, you can copy a link that lets somebody else run the same road against your ghost.

## Run it yourself

You need [Node](https://nodejs.org) and an internet connection, because Three.js comes from a CDN. There is nothing to install.

```
node serve.js
```

Then open http://localhost:5173. On Windows you can double-click `start.bat` instead.

## Change it

It is plain JavaScript with [Three.js](https://threejs.org): no build step, and every model, texture and sound is made in code. Start with [`CLAUDE.md`](CLAUDE.md), which is written for AI agents and works just as well for people.
