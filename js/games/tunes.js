// What you play in the recital, and the rules for playing it. No imports, so it can be tested without a browser.
// A tune is a row of tiles: 'A4,A2,E3@1' is one tile that plays A4 and A2 now and E3 one BEAT later. 'C5&A2' is two tiles at once.
// How long the notes last isn't written down, because you play them at your own pace. All four composers have been dead for over a century.
export const KEYS = ['a', 's', 'd', 'f', 'g', 'h'];
const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const midi = n => { const [, l, sharp, o] = n.match(/^([A-G])(#?)(\d)$/); return 12 * (+o + 1) + STEP[l] + (sharp ? 1 : 0); };

const ELISE = 'E5 D#5 E5 B4 D5 C5 A4,A2,E3@1,A3@2 C4 E4 A4 B4,E2,E3@1,G#3@2 ', TURN = 'E4 G#4 B4 C5&A2,E3@1,A3@2 E4 E5 D#5 ', HOME = 'E4 C5 B4 ';
const JOY = 'E5&C3,G3 E5 F5 G5 G5&E3,G3 F5 E5 D5 C5&C3,G3 C5 D5 E5 ', REST = 'E5&G2,G3 D5 D5 ', END = 'D5&G2,G3 C5 C5,C3,E4 ';
const KING = 'A3&A2 B3 C4 D4 E4 C4 E4 D#4 B3 D#4 D4 A#3 D4 A3&A2 B3 C4 D4 E4 C4 E4 A4 G4 E4 C4 E4 G4 ';
const MARCH = 'B4 A4 G#4 A4 C5,A3,C4@1,E4@2 D5 C5 B4 C5 E5,A3,C4@1,E4@2 F5 E5 D#5 E5 B5 A5 G#5 A5 B5 A5 G#5 A5 C6&A3,E4 A5,E4 C6 B5,E4 A5 G5,B3 A5 B5,E4 A5 G5,B3 A5 B5,E4 A5 G5,B3 F#5 E5&E3 ';
// parts: [notes, how many semitones to move them]
export const TUNES = [
  { name: 'Für Elise', parts: [['E5 D#5 ' + ELISE + TURN + ELISE + HOME + 'A4&A2,E3@1,A3@2', 0]] },
  { name: 'Ode to Joy', parts: [[JOY + REST + JOY + END, 0]] },
  { name: 'In the Hall of the Mountain King', parts: [[KING, 0], [KING, 12]] },
  { name: 'the Turkish March', parts: [[MARCH, 0]] },
];
const BEAT = 0.3; // seconds

// Lays a tune out as tiles: { row, c: column, notes: [[midi, delay], ...] }, in order. Tiles in the same row are played together.
// The columns follow the tune, up to the right and down to the left, and turn round at the edges.
export function chart(tune, random = Math.random) {
  let c; for (let i = 0; i < 40; i++) { c = lay(tune, random); if (new Set(c.tiles.map(q => q.c)).size === 6) break; } // a short tune can miss a key altogether
  return c;
}
function lay(tune, random) {
  const rows = tune.parts.flatMap(([text, up]) => text.trim().split(/\s+/).map(w => w.split('&').map(x => x.split(',').map(n => { const [name, late] = n.split('@'); return [midi(name) + up, +(late ?? 0) * BEAT]; }))));
  const tiles = []; let c = 1 + Math.floor(random() * 4), was = null;
  rows.forEach((hands, row) => {
    const top = hands[0][0][0];
    if (was !== null && top !== was) { const way = Math.sign(top - was), far = Math.abs(top - was) > 4 || random() < 0.45 ? 2 : 1; c += way * far; if (c < 0 || c > 5) c -= way * far * 2; }
    was = top; hands.forEach((notes, i) => tiles.push({ row, c: (c + i * 3) % 6, notes })); // the second one is for the other hand
  });
  return { tiles, rows: rows.length, time: Math.round(5 + tiles.length * PACE) };
}

// The rules: only the right key moves the tune on, you can be wrong as often as you like, and it has to be finished in time.
export const PACE = 0.8; // seconds you get for each tile
export function referee(tiles) {
  const R = { wrong: 0, played: 0 }, left = () => tiles.filter(q => !q.done);
  R.row = () => left()[0]?.row ?? tiles.at(-1).row + 1; // the one that is waiting to be played
  R.press = c => { const row = R.row(), hit = tiles.find(q => !q.done && q.row === row && q.c === c); if (hit) { hit.done = true; R.played++; } else R.wrong++; return hit; };
  R.over = () => R.played === tiles.length;
  return R;
}
