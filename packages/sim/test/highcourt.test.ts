// High Court (#550): the test arena with a marked plateau in the north, x -7.75 to 7.75 and y 7.25 to 14.
//
// The plateau is a picture. Its edge is made of normal walls, so the rules under test are the sim's own: no shot and
// no sight goes from the plateau to the floor south of y = 6, and a champion of either team walks up both ramps.
import { describe, expect, it } from 'vitest';
import highcourtJson from '../../../data/test-arenas/highcourt.json';
import { CHAMPION_RADIUS, createMatch, hasLineOfSight, parseArenaDef, step } from '../src/index';
import type { ArenaDef, GameState, Obstacle, RectObstacle } from '../src/index';
import type { Point } from '../src/geometry';
import { TOLERANCE, champion, checkInvariants, config2v2, input } from './helpers';

const highcourt: ArenaDef = parseArenaDef(highcourtJson);

const PLATEAU_X = 7.75;
const PLATEAU_SOUTH = 7.25;
/** Sight and shots start at a champion's centre, and the arena wall keeps the centre this far south of y = 14. */
const PLATEAU_NORTH = highcourt.size.height / 2 - CHAMPION_RADIUS;
/** The floor that nobody on the plateau may reach. */
const SOUTH = 6;

/** The two diagonals that the 0.5 m grid of the handover missed. */
const DIAGONALS: readonly (readonly [side: string, from: Point, to: Point])[] = [
  ['east', { x: 7.7, y: 13.5 }, { x: 9.74, y: 5 }],
  ['west', { x: -7.7, y: 13.5 }, { x: -9.74, y: 5 }],
];

function isSideWall(o: Obstacle): o is RectObstacle {
  return o.type === 'rect' && Math.abs(o.x) === 8;
}

/** The layout of the handover, before the approval: the side walls end at y = 11 and the openings are 3 m wide. */
const shortWalls: ArenaDef = {
  ...highcourt,
  obstacles: highcourt.obstacles.map((o) => (isSideWall(o) ? { ...o, y: 9.125, h: 3.75 } : o)),
};

function start(arena: ArenaDef): GameState {
  return createMatch(config2v2(), arena, 1);
}

/** The part of the line through a and b, as a range of t with 0 at a and 1 at b, that is on the plateau, or null. */
function onPlateau(a: Point, b: Point): [number, number] | null {
  let low = -Infinity;
  let high = Infinity;
  const slabs = [
    [a.x, b.x - a.x, -PLATEAU_X, PLATEAU_X],
    [a.y, b.y - a.y, PLATEAU_SOUTH, PLATEAU_NORTH],
  ] as const;
  for (const [from, d, min, max] of slabs) {
    if (d === 0) {
      if (from < min || from > max) return null;
      continue;
    }
    low = Math.max(low, Math.min((min - from) / d, (max - from) / d));
    high = Math.min(high, Math.max((min - from) / d, (max - from) / d));
  }
  return low <= high ? [low, high] : null;
}

/**
 * Every clear sightline from the plateau to the floor south of SOUTH that a search of the corners finds; none means
 * that there is none, with no grid that can miss one.
 *
 * On one line the shortest segment between the two areas is the hardest to block, because both are convex and every
 * longer segment holds it. And a clear line can be moved until it rests on two corners, of walls or of the plateau,
 * and it is clear until then. So the lines through each two corners, each corner moved by a hair in all directions,
 * hold a line of every clear family that is wider than a hair. The circles are left out as rests: they can only
 * block more, and no family here needs one.
 */
function clearSightlines(arena: ArenaDef): [Point, Point][] {
  const hair = 1e-4;
  const state = start(arena);
  const corners: Point[] = [];
  const add = (x: number, y: number) => corners.push({ x, y });
  for (const x of [-PLATEAU_X, PLATEAU_X]) for (const y of [PLATEAU_SOUTH, PLATEAU_NORTH]) add(x, y);
  for (const x of [-arena.size.width / 2, arena.size.width / 2]) add(x, SOUTH);
  for (const o of arena.obstacles) {
    if (o.type !== 'rect' || !o.blocksProjectiles || o.y + o.h / 2 < SOUTH) continue;
    for (const x of [o.x - o.w / 2, o.x + o.w / 2]) for (const y of [o.y - o.h / 2, o.y + o.h / 2]) add(x, y);
  }
  const moved = corners.map((c) =>
    [-hair, 0, hair].flatMap((dx) => [-hair, 0, hair].map((dy) => ({ x: c.x + dx, y: c.y + dy }))),
  );
  const clear: [Point, Point][] = [];
  moved.forEach((first, i) => {
    for (const second of moved.slice(i + 1)) {
      for (const a of first) {
        for (const b of second) {
          const range = onPlateau(a, b);
          if (range === null || a.y === b.y) continue;
          const at = (t: number): Point => ({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
          const to = at((SOUTH - a.y) / (b.y - a.y));
          if (Math.abs(to.x) > arena.size.width / 2) continue;
          // The end of the plateau part that is nearer to the south.
          const from = b.y < a.y ? at(range[1]) : at(range[0]);
          if (hasLineOfSight(state, from, to)) clear.push([from, to]);
        }
      }
    }
  });
  return clear;
}

/** Walks champion `id` from its spawn along the points with the eight directions of the keys; the ticks it takes. */
function walk(id: number, points: readonly Point[]): number {
  const state = start(highcourt);
  const near = 0.1;
  let ticks = 0;
  for (const point of points) {
    for (;;) {
      const c = champion(state, id);
      const dx = point.x - c.x;
      const dy = point.y - c.y;
      if (Math.abs(dx) <= near && Math.abs(dy) <= near) break;
      if (ticks === 1200) throw new Error(`champion ${id} is stuck at ${c.x}, ${c.y} on the way to ${point.x}, ${point.y}`);
      const key = (d: number) => (Math.abs(d) <= near ? 0 : d > 0 ? 1 : -1);
      step(state, state.champions.map((other) => (other.id === id ? input(key(dx), key(dy)) : undefined)));
      expect(checkInvariants(state)).toEqual([]);
      ticks++;
    }
  }
  const { x, y } = champion(state, id);
  expect(Math.abs(x)).toBeLessThan(PLATEAU_X);
  expect(y).toBeGreaterThan(PLATEAU_SOUTH);
  return ticks;
}

function mirrored(points: readonly Point[]): Point[] {
  return points.map(({ x, y }) => ({ x: -x, y }));
}

describe('the High Court layout', () => {
  it('parses to exactly the data file, its plateau walls up to y = 12', () => {
    expect(highcourt).toStrictEqual(highcourtJson);
    const walls = highcourt.obstacles.filter(isSideWall);
    expect(walls.map((o) => [o.x, o.y - o.h / 2, o.y + o.h / 2])).toEqual([
      [-8, PLATEAU_SOUTH, 12],
      [8, PLATEAU_SOUTH, 12],
    ]);
  });

  it('is its own mirror image, so both teams have the same plateau', () => {
    const { obstacles, spawns } = highcourt;
    for (const o of obstacles) expect(obstacles).toContainEqual({ ...o, x: 0 - o.x });
    expect(spawns.teamB).toEqual(spawns.teamA.map(([x, y]) => [-x, y]));
  });
});

describe('the sightlines from the High Court plateau', () => {
  it.each(DIAGONALS)('blocks the %s diagonal, which the shorter walls left open', (_, from, to) => {
    expect(hasLineOfSight(start(highcourt), from, to)).toBe(false);
    expect(hasLineOfSight(start(shortWalls), from, to)).toBe(true);
  });

  it('has none to the floor south of y = 6', () => {
    expect(clearSightlines(highcourt)).toEqual([]);
  });

  it('would have some on both sides with the shorter walls', () => {
    const sides = new Set(clearSightlines(shortWalls).map(([, to]) => Math.sign(to.x)));
    expect([...sides].sort()).toEqual([-1, 1]);
  });
});

// The routes of team A; team B walks the mirror images.
const ROUTES: readonly (readonly [name: string, points: readonly Point[]])[] = [
  ['its own ramp, past the end of the screen', [{ x: -13.5, y: 5.5 }, { x: -12, y: 13.25 }, { x: -6, y: 13.25 }]],
  ['its own ramp, between the wall and the screen', [{ x: -13.5, y: 5.5 }, { x: -9, y: 5.5 }, { x: -9, y: 13 }, { x: -6, y: 13 }]],
  ['the far ramp, past the end of the screen', [{ x: -13.5, y: 5.5 }, { x: 13.5, y: 5.5 }, { x: 12, y: 13.25 }, { x: 6, y: 13.25 }]],
  ['the far ramp, between the wall and the screen', [{ x: -13.5, y: 5.5 }, { x: 9, y: 5.5 }, { x: 9, y: 13 }, { x: 6, y: 13 }]],
];

describe('the way up to the High Court plateau', () => {
  it.each(ROUTES)('lets both teams up %s, in the same time', (_, points) => {
    const [a, b] = [0, 2];
    const state = start(highcourt);
    expect([champion(state, a).team, champion(state, b).team]).toEqual(['A', 'B']);
    expect(champion(state, a).x).toBeCloseTo(-champion(state, b).x, 9);
    expect(Math.abs(walk(a, points) - walk(b, mirrored(points)))).toBeLessThanOrEqual(TOLERANCE);
  });
});
