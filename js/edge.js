import { HALF_W } from './game.js';
import { cloneVariant } from './bake.js';
import { MATTE, GLOSS, LAMP, at, group, ball, tube, block, slab, blob } from './kit.js';

// The two sides of the map. Every world gets a border you can see, and a clear path just inside it, so you never
// get stuck between the edge and a building. Traffic lanes get striped posts instead, because things drive through there.
export const PATH = 2.8, LINE = HALF_W + 0.85; // how wide the clear path is, and where the border stands
const OWN = new Set(['backrooms', 'pinball', 'wedding']); // these keep their edges clear themselves
const isWall = lane => lane.obstacles.reduce((n, o) => n + o.r * 2, 0) > HALF_W; // a row that is mostly solid is meant to be a wall, with its own way through
const { PI } = Math, WHITE = 0xf2f0e8, RED = 0xc8432f, STEEL = 0xaab2b8, WOOD = 0x8a5f3c;
const posts = (n, make) => Array.from({ length: n }, (_, i) => make(-1 + (i + 0.5) * 2 / n));

// each is two metres of border, seen from inside. x grows outwards
const STYLES = {
  suburb: () => [...posts(6, z => at(slab(0.07, 0.95, 0.2, WHITE, MATTE, 0.03), 0, 0.5, z)), ...[0.32, 0.72].map(y => at(block(0.06, 0.09, 2, WHITE), 0.06, y, 0))],
  country: () => [...posts(1, z => at(tube(0.1, 0.12, 1.15, WOOD), 0, 0.56, z)), ...[0.42, 0.85].map(y => at(tube(0.055, 0.055, 2, 0xa27448), 0, y, 0, PI / 2))],
  pizza: () => posts(3, z => at(group(at(tube(0.2, 0.22, 0.9, 0xd9a050), 0, 0.45, 0), at(ball(0.23, 0xe0ac5e), 0, 0.92, 0)), 0, 0, z)), // breadsticks
  stadium: () => [at(slab(0.12, 0.85, 1.98, 0x2f6fae, MATTE, 0.03), 0, 0.46, 0), at(block(0.14, 0.16, 1.98, WHITE), 0, 0.5, 0), at(block(0.3, 0.06, 1.98, 0x26323c), 0.05, 0.03, 0)],
  city: () => [at(slab(0.5, 0.36, 1.96, 0xb4b1a8, MATTE, 0.06), 0, 0.18, 0), at(slab(0.24, 0.8, 1.96, 0xc0bdb4, MATTE, 0.06), 0, 0.5, 0), at(block(0.26, 0.14, 0.9, RED), 0, 0.66, -0.4)],
  volcano: () => posts(3, z => at(blob(0.48, 0x4a3c38, { flat: 1.1, lump: 0.16 }), 0.1, 0.25, z)).concat(posts(2, z => at(ball(0.1, 0xff8a3a, LAMP, 8, 6), -0.36, 0.2, z))),
  space: () => [at(tube(0.08, 0.14, 0.9, 0xd8dce2, GLOSS), 0, 0.45, 0), at(ball(0.13, 0x7ff0ff, LAMP), 0, 0.98, 0), at(block(0.03, 0.03, 2, 0x7ff0ff, LAMP), 0, 0.62, 0)],
  skate: () => [...posts(2, z => at(tube(0.05, 0.05, 1, STEEL, GLOSS), 0, 0.5, z)), ...[0.45, 1].map(y => at(tube(0.05, 0.05, 2, STEEL, GLOSS), 0, y, 0, PI / 2))],
  wedding: () => [at(tube(0.05, 0.05, 0.95, 0xd8b45a, GLOSS), 0, 0.48, 0), at(tube(0.2, 0.22, 0.05, 0xd8b45a, GLOSS), 0, 0.03, 0), at(ball(0.1, 0xd8b45a, GLOSS), 0, 1, 0), ...[-1, 1].map(s => at(tube(0.05, 0.05, 1.02, 0xb8405a), 0, 0.76, s * 0.5, PI / 2 + s * 0.16))],
  office: () => [at(slab(0.12, 1.15, 1.97, 0x7d98a0, MATTE, 0.03), 0, 0.6, 0), at(block(0.15, 0.06, 1.98, 0xd6d8d2), 0, 1.2, 0)],
  market: () => [...posts(1, z => at(tube(0.06, 0.06, 0.95, STEEL, GLOSS), 0, 0.48, z)), at(tube(0.06, 0.06, 2, 0xd0402f, GLOSS), 0, 0.92, 0, PI / 2), at(slab(0.14, 0.3, 1.98, 0xd0402f, MATTE, 0.03), 0, 0.3, 0)],
  airport: () => [at(slab(0.1, 0.9, 1.9, 0xbfd6dc, GLOSS, 0.02), 0, 0.5, 0), at(tube(0.06, 0.06, 2, STEEL, GLOSS), 0, 1, 0, PI / 2), at(block(0.2, 0.08, 2, 0x5a636a), 0, 0.04, 0)],
  flatpakk: () => [at(slab(0.14, 1.3, 1.98, 0xd9b27c, MATTE, 0.02), 0, 0.65, 0), at(block(0.18, 0.1, 1.98, 0x2458a6), 0, 1.32, 0)],
  ward: () => [at(slab(0.14, 1.05, 1.98, 0xdfe9dc, MATTE, 0.02), 0, 0.53, 0), at(tube(0.06, 0.06, 2, 0x2c7a58, GLOSS), -0.14, 0.82, 0, PI / 2)],
  piano: () => [at(slab(0.5, 0.75, 2, 0x2a1a18, GLOSS, 0.06), 0.15, 0.36, 0), at(block(0.1, 0.05, 2, 0xd8a840, GLOSS), 0.02, 0.75, 0)], // the wooden cheek at the end of the keys
  services: () => [at(slab(0.1, 0.32, 2, 0x9aa2ac, GLOSS, 0.03), 0, 0.62, 0), at(block(0.12, 0.07, 2, 0x6d7580), 0, 0.62, 0), at(tube(0.07, 0.07, 0.7, 0x6d7580), 0.1, 0.35, 0), at(ball(0.07, 0xffb04a, LAMP, 8, 6), -0.07, 0.62, 0)],
};
const post = () => group(...[-0.95, 0.95].flatMap(z => [at(tube(0.09, 0.1, 0.9, WHITE), 0, 0.45, z), at(tube(0.1, 0.105, 0.2, RED), 0, 0.72, z), at(tube(0.1, 0.105, 0.2, RED), 0, 0.3, z)]));
const both = make => { const g = group(); for (const s of [-1, 1]) { const side = group(...make()); side.position.x = s * LINE; side.rotation.y = s < 0 ? PI : 0; g.add(side); } return g; };
export const border = (decor, traffic) => cloneVariant(`edge ${traffic ? 'posts' : decor}`, 1, () => both(traffic ? () => [post()] : STYLES[decor]));

// Take away whatever stands on the path. Things made of several parts share an x, so they go together.
function clearPath(lane) {
  const on = lane.obstacles.filter(o => o.obj && Math.abs(o.x) + o.r > HALF_W - PATH && Math.abs(o.x) - o.r < LINE + 0.35); if (!on.length) return;
  const gone = new Set(on.map(o => o.obj)); for (const o of [...gone]) for (const c of lane.group.children) if (c.position.x === o.position.x && Math.abs(c.position.x) > 1) gone.add(c);
  for (const o of gone) o.removeFromParent();
  for (const k of ['obstacles', 'tall']) lane[k] = lane[k].filter(o => !gone.has(o.obj)); lane.props = lane.props.filter(q => !gone.has(q.mesh));
}
export function edges(lane, theme, traffic) {
  if (!OWN.has(theme.decor) && !(theme.play && isWall(lane))) clearPath(lane);
  if (!STYLES[theme.decor]) return; const b = border(theme.decor, traffic); if (lane.water) b.position.y = -0.35; else if (lane.plan?.s) b.position.y = Math.max(0, lane.plan.y(HALF_W, 1)); lane.group.add(b);
}
