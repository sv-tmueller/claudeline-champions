// Vision (rules 1.4, fog of war design sections 4, 6.1 and 10): the line-of-sight port and the
// team's sight. The port must give the answer of `hasLineOfSight`, which these tests compare it
// with on random segments and on a grid of every arena.
import { describe, expect, it } from 'vitest';
import arena02Json from '../../../data/test-arenas/arena02.json';
import arena03Json from '../../../data/test-arenas/arena03.json';
import {
  CHAMPION_RADIUS,
  ROUND_END_TICKS,
  WARMUP_TICKS,
  checksum,
  cloneState,
  createMatch,
  createTeamSight,
  debug,
  hasLineOfSight,
  lineOfSight,
  parseArenaDef,
  step,
  teamSight,
} from '../src/index';
import type { ArenaDef, GameState, MatchConfig, Point, TeamId } from '../src/index';
import { nextRandom } from '../src/rng';
import { arena01, champion, config2v2, openArena, place } from './helpers';

const arena02 = parseArenaDef(arena02Json);
const arena03 = parseArenaDef(arena03Json);
const arenas: ArenaDef[] = [arena01, arena02, arena03];

/** A mix of blockers and non-blockers, circles and rects, for the random comparison. */
const mixed: ArenaDef = {
  ...arena01,
  id: 'mixed',
  obstacles: [
    { type: 'circle', x: 1, y: 1, r: 1, height: 2, blocksProjectiles: true },
    { type: 'rect', x: -4, y: 2, w: 3, h: 1, height: 2, blocksProjectiles: true },
    { type: 'rect', x: 4, y: -2, w: 1, h: 4, height: 2, blocksProjectiles: false },
    { type: 'circle', x: -3, y: -3, r: 0.5, height: 2, blocksProjectiles: false },
    { type: 'rect', x: 0, y: -5, w: 6, h: 0.5, height: 2, blocksProjectiles: true },
  ],
};

function stateOf(arena: ArenaDef): GameState {
  return createMatch(config2v2(), arena, 1);
}

/** One blocking pillar of radius 1.5 at the origin on open ground, so each test's geometry is easy to read. */
const pillar: ArenaDef = openArena([
  { type: 'circle', x: 0, y: 0, r: 1.5, height: 2, blocksProjectiles: true },
]);

/** A 2v2 with match flow, in its round phase: champions 0 and 1 are team A, 2 and 3 team B. */
function roundOf(arena: ArenaDef = pillar): GameState {
  const config: MatchConfig = { ...config2v2(), roundsToWin: 3 };
  const state = createMatch(config, arena, 1);
  for (let i = 0; i < WARMUP_TICKS; i++) step(state, []);
  expect(state.match?.phase).toBe('round');
  return state;
}

function sightOf(state: GameState, team: TeamId) {
  const out = createTeamSight();
  teamSight(state, team, out);
  return out;
}

function pos(x: number, y: number): Point {
  return { x, y };
}

describe('lineOfSight', () => {
  function agree(state: GameState, from: Point, to: Point): void {
    expect(lineOfSight(state, from, to), `(${from.x}, ${from.y}) to (${to.x}, ${to.y})`).toBe(
      hasLineOfSight(state, from, to),
    );
  }

  it('gives the answer of hasLineOfSight on random segments, blocked and clear', () => {
    const rng = { rng: 7 };
    let blocked = 0;
    let clear = 0;
    for (const arena of [arena01, arena02, arena03, mixed, openArena()]) {
      const state = stateOf(arena);
      for (let i = 0; i < 20000; i++) {
        const from = pos((nextRandom(rng) - 0.5) * 30, (nextRandom(rng) - 0.5) * 20);
        const to = pos((nextRandom(rng) - 0.5) * 30, (nextRandom(rng) - 0.5) * 20);
        agree(state, from, to);
        if (hasLineOfSight(state, from, to)) clear++;
        else blocked++;
      }
    }
    // Both answers are common, so a port that always said yes or no would fail.
    expect(blocked).toBeGreaterThan(5000);
    expect(clear).toBeGreaterThan(5000);
  });

  it('gives the answer of hasLineOfSight, and the same one reversed, for every pair of a grid on each arena', () => {
    let pairs = 0;
    let blocked = 0;
    for (const arena of arenas) {
      const state = stateOf(arena);
      const points: Point[] = [];
      // Every 2 m, offset 0.25 m so that no point sits on an obstacle edge of the arena files.
      for (let x = -14.75; x < 15; x += 2) {
        for (let y = -9.75; y < 10; y += 2) points.push(pos(x, y));
      }
      for (const a of points) {
        for (const b of points) {
          agree(state, a, b);
          expect(lineOfSight(state, a, b), `${arena.id} (${a.x}, ${a.y}) to (${b.x}, ${b.y})`).toBe(
            lineOfSight(state, b, a),
          );
          pairs++;
          if (!lineOfSight(state, a, b)) blocked++;
        }
      }
    }
    expect(pairs).toBeGreaterThan(60000);
    expect(blocked).toBeGreaterThan(5000);
  });

  it('is symmetric on random segments', () => {
    const rng = { rng: 11 };
    for (const arena of [arena01, arena03, mixed]) {
      const state = stateOf(arena);
      for (let i = 0; i < 20000; i++) {
        const a = pos((nextRandom(rng) - 0.5) * 30, (nextRandom(rng) - 0.5) * 20);
        const b = pos((nextRandom(rng) - 0.5) * 30, (nextRandom(rng) - 0.5) * 20);
        expect(lineOfSight(state, a, b), `(${a.x}, ${a.y}) and (${b.x}, ${b.y})`).toBe(
          lineOfSight(state, b, a),
        );
      }
    }
  });

  it('gives the answer of hasLineOfSight on axis-aligned, zero-length, touching and inside segments', () => {
    const state = stateOf(arena01);
    const coordinates = [-2, -1.5, -0.5, 0, 0.5, 1.5, 2, 5];
    for (const fx of coordinates) {
      for (const fy of coordinates) {
        for (const tx of coordinates) {
          for (const ty of coordinates) agree(state, pos(fx, fy), pos(tx, ty));
        }
      }
    }
    // Tangent to the pillar (radius 1.5) and to the top of the box at (-8, 0), which is 1.5 high.
    agree(state, pos(-5, 1.5), pos(5, 1.5));
    agree(state, pos(-5, -1.5), pos(5, -1.5));
    agree(state, pos(-9, 1.5), pos(-7, 1.5));
    agree(state, pos(-8.5, 1.5), pos(-8.5, 3));
    // Along the edges of the box at (-8, 0), 1 m by 3 m.
    agree(state, pos(-8.5, -3), pos(-8.5, 3));
    agree(state, pos(-7.5, -3), pos(-7.5, 3));
    agree(state, pos(-10, -1.5), pos(-6, -1.5));
    // A start inside an obstacle.
    agree(state, pos(0, 0), pos(5, 0));
    expect(lineOfSight(state, pos(-5, 1.5), pos(5, 1.5))).toBe(false);
    expect(lineOfSight(state, pos(-5, 1.5 + 1e-9), pos(5, 1.5 + 1e-9))).toBe(true);
  });

  it('is blocked by a blocking circle and a blocking rect, and skips one that does not block', () => {
    const state = stateOf(arena01);
    expect(lineOfSight(state, pos(-5, 0), pos(5, 0))).toBe(false);
    expect(lineOfSight(state, pos(-10, 0), pos(-6, 0))).toBe(false);
    // The low wall at (-6, 5) does not block projectiles.
    expect(lineOfSight(state, pos(-9, 5), pos(-3, 5))).toBe(true);
    expect(lineOfSight(state, pos(-10, -8), pos(10, -8))).toBe(true);
  });

  it('reads the arena of the state it is given, also after another arena and for a clone', () => {
    const pillar = stateOf(arena01);
    const empty = stateOf(openArena());
    const from = pos(-5, 0);
    const to = pos(5, 0);
    expect(lineOfSight(pillar, from, to)).toBe(false);
    expect(lineOfSight(empty, from, to)).toBe(true);
    expect(lineOfSight(pillar, from, to)).toBe(false);
    expect(lineOfSight(cloneState(pillar), from, to)).toBe(false);
    expect(lineOfSight(cloneState(empty), from, to)).toBe(true);
    // The same arena values in a new object.
    const copy = stateOf({ ...arena01, obstacles: arena01.obstacles.map((o) => ({ ...o })) });
    expect(lineOfSight(copy, from, to)).toBe(false);
  });
});

describe('teamSight, the rule', () => {
  // The pillar is a circle of radius 1.5 at the origin. Champions 0 and 1 are team A, 2 and 3
  // team B, and the spawns are out of the way once each is placed.
  function setup(): GameState {
    const state = roundOf();
    place(state, 0, -8, 0);
    place(state, 1, -8, 8);
    place(state, 2, 8, 0);
    place(state, 3, 8, 8);
    // The champion 1 is dead, so the champion 0 alone gives the sight, unless a test wakes 1.
    champion(state, 1).alive = false;
    return state;
  }

  it('sees an enemy on a clear segment and not one behind the pillar', () => {
    const state = setup();
    // 0 at (-8, 0) looks along y = 0 through the pillar to 2 at (8, 0): hidden. 3 at (8, 8) is
    // clear of it from 0.
    const sight = sightOf(state, 'A');
    expect(sight.champions[2]).toBe(0);
    expect(sight.champions[3]).toBe(1);
  });

  it('has no range limit: an enemy across the whole arena is seen', () => {
    const state = setup();
    place(state, 0, -14, -8);
    place(state, 3, 14, -8);
    expect(hasLineOfSight(state, champion(state, 0), champion(state, 3))).toBe(true);
    expect(sightOf(state, 'A').champions[3]).toBe(1);
  });

  it('shares the sight: an enemy only the second living ally sees is seen', () => {
    const state = setup();
    champion(state, 1).alive = true;
    place(state, 2, 8, 8);
    place(state, 3, 8, 0);
    // 2 at (8, 8) is clear from 1 at (-8, 8) and from 0 at (-8, 0); 3 at (8, 0) is hidden from 0
    // by the pillar and clear from 1.
    expect(hasLineOfSight(state, champion(state, 0), champion(state, 3))).toBe(false);
    expect(hasLineOfSight(state, champion(state, 1), champion(state, 3))).toBe(true);
    expect(sightOf(state, 'A').champions[3]).toBe(1);
  });

  it('gives no sight from a dead champion', () => {
    const state = setup();
    place(state, 2, 8, 8);
    place(state, 3, 8, 0);
    // Only 1 at (-8, 8) sees 3 at (8, 0); 0 is behind the pillar from it and sees 2.
    champion(state, 1).alive = true;
    expect(sightOf(state, 'A').champions[3]).toBe(1);
    champion(state, 1).alive = false;
    const sight = sightOf(state, 'A');
    expect(sight.champions[3]).toBe(0);
    expect(sight.champions[2]).toBe(1);
  });

  it('sees nothing of the enemy when every ally is dead', () => {
    const state = setup();
    place(state, 2, 8, 8);
    champion(state, 0).alive = false;
    champion(state, 1).alive = false;
    const sight = sightOf(state, 'A');
    expect(sight.fog).toBe(true);
    expect(sight.champions[2]).toBe(0);
    expect(sight.champions[3]).toBe(0);
  });

  it('tests a living enemy and a dead one alike', () => {
    const state = setup();
    champion(state, 3).alive = false;
    expect(sightOf(state, 'A').champions[3]).toBe(1);
    champion(state, 2).alive = false;
    expect(sightOf(state, 'A').champions[2]).toBe(0);
  });

  it('marks the whole of the own team seen, the dead included', () => {
    const state = setup();
    champion(state, 0).alive = false;
    place(state, 1, 0, 0.5);
    const sight = sightOf(state, 'A');
    expect(sight.champions[0]).toBe(1);
    expect(sight.champions[1]).toBe(1);
    const other = sightOf(state, 'B');
    expect(other.champions[2]).toBe(1);
    expect(other.champions[3]).toBe(1);
  });

  it('uses the centre to centre segment: an enemy half out of the shadow is not seen', () => {
    const state = setup();
    // The segment from (-8, 0) to (8, 1.4) passes the pillar (radius 1.5) at y = 0.7: blocked,
    // although a body of radius 0.5 at (8, 1.4) has a line to its far edge. At y = 3 it is clear.
    place(state, 2, 8, 1.4);
    expect(sightOf(state, 'A').champions[2]).toBe(0);
    place(state, 2, 8, 5);
    expect(sightOf(state, 'A').champions[2]).toBe(1);
  });

  it('is symmetric: what a lone ally sees of an enemy, the lone enemy sees of that ally', () => {
    const rng = { rng: 5 };
    let seen = 0;
    let hidden = 0;
    for (const arena of arenas) {
      const state = roundOf(arena);
      for (let i = 0; i < 400; i++) {
        place(state, 0, (nextRandom(rng) - 0.5) * 28, (nextRandom(rng) - 0.5) * 18);
        place(state, 2, (nextRandom(rng) - 0.5) * 28, (nextRandom(rng) - 0.5) * 18);
        // Champions 1 and 3 are dead, so 0 alone gives sight to A and 2 alone to B.
        champion(state, 1).alive = false;
        champion(state, 3).alive = false;
        const aSeesTwo = sightOf(state, 'A').champions[2] === 1;
        const bSeesZero = sightOf(state, 'B').champions[0] === 1;
        expect(aSeesTwo, `${arena.id} ${i}`).toBe(bSeesZero);
        if (aSeesTwo) seen++;
        else hidden++;
      }
    }
    expect(seen).toBeGreaterThan(200);
    expect(hidden).toBeGreaterThan(200);
  });
});

describe('teamSight, projectiles and areas', () => {
  /** Champion 1 is dead, so champion 0 at (-8, 0) alone gives the team A its sight. */
  function setup(): GameState {
    const state = roundOf();
    place(state, 0, -8, 0);
    place(state, 1, -8, 8);
    place(state, 2, 8, 0);
    place(state, 3, 8, 8);
    champion(state, 1).alive = false;
    return state;
  }

  function bolt(state: GameState, ownerId: number, x: number, y: number): number {
    return debug.spawnProjectile(state, {
      ownerId,
      x,
      y,
      dirX: 1,
      dirY: 0,
      speed: 0.1,
      radius: 0.25,
      lifetimeTicks: 1000,
      pierce: false,
      effects: [{ type: 'damage', amount: 10 }],
    });
  }

  function zone(state: GameState, ownerId: number, x: number, y: number, radius = 1): number {
    return debug.spawnArea(state, {
      ownerId,
      x,
      y,
      radius,
      durationTicks: 1000,
      intervalTicks: 30,
      targets: 'enemies',
      effects: [{ type: 'damage', amount: 5 }],
    });
  }

  it('sees an enemy projectile by its centre and hides one behind the pillar', () => {
    const state = setup();
    bolt(state, 2, 4, 6);
    bolt(state, 2, 4, 0);
    const sight = sightOf(state, 'A');
    expect(state.projectiles).toHaveLength(2);
    expect(hasLineOfSight(state, champion(state, 0), pos(4, 6))).toBe(true);
    expect(hasLineOfSight(state, champion(state, 0), pos(4, 0))).toBe(false);
    expect(sight.projectiles[0]).toBe(1);
    expect(sight.projectiles[1]).toBe(0);
  });

  it('always sees the own team projectiles and areas, and an enemy behind the pillar does not', () => {
    const state = setup();
    // The shot and the area are at (-2, 0); the pillar hides them from the whole east side, where
    // the champion 0 of their own team stands with the champion 2 of the other.
    bolt(state, 0, -2, 0);
    zone(state, 0, -2, 0);
    place(state, 0, 8, 0);
    place(state, 2, 14, 0);
    champion(state, 3).alive = false;
    expect(hasLineOfSight(state, champion(state, 0), pos(-2, 0))).toBe(false);
    expect(hasLineOfSight(state, champion(state, 2), pos(-2, 0))).toBe(false);
    const own = sightOf(state, 'A');
    expect(own.projectiles[0]).toBe(1);
    expect(own.areas[0]).toBe(1);
    const other = sightOf(state, 'B');
    expect(other.projectiles[0]).toBe(0);
    expect(other.areas[0]).toBe(0);
  });

  it('sees an enemy area by its centre', () => {
    const state = setup();
    zone(state, 2, 4, 6);
    zone(state, 2, 4, 0);
    const sight = sightOf(state, 'A');
    expect(sight.areas[0]).toBe(1);
    expect(sight.areas[1]).toBe(0);
  });

  it('sees an enemy area a living ally stands in reach of, whatever hides its centre', () => {
    const state = setup();
    // The centre (1.25, 0) is inside the pillar, so no segment reaches it. The ally at (2.5, 0) is
    // 1.25 m from it, inside the reach of radius 1 plus the champion radius 0.5: the area applies
    // to that ally.
    zone(state, 2, 1.25, 0, 1);
    place(state, 1, 2.5, 0);
    champion(state, 1).alive = true;
    expect(hasLineOfSight(state, champion(state, 0), pos(1.25, 0))).toBe(false);
    expect(hasLineOfSight(state, champion(state, 1), pos(1.25, 0))).toBe(false);
    expect(sightOf(state, 'A').areas[0]).toBe(1);
    // Just outside the reach: not seen.
    place(state, 1, 1.25 + 1 + CHAMPION_RADIUS + 0.01, 0);
    expect(sightOf(state, 'A').areas[0]).toBe(0);
    // Exactly at the reach it is seen, as `stepAreas` counts a champion at the reach.
    place(state, 1, 1.25 + 1 + CHAMPION_RADIUS, 0);
    expect(sightOf(state, 'A').areas[0]).toBe(1);
    // A dead ally in reach does not see it.
    place(state, 1, 2.5, 0);
    champion(state, 1).alive = false;
    expect(sightOf(state, 'A').areas[0]).toBe(0);
  });

  it('refreshes a record that held a longer list before', () => {
    const state = setup();
    for (let i = 0; i < 20; i++) bolt(state, 2, 4, 6);
    const out = createTeamSight();
    teamSight(state, 'A', out);
    expect(Array.from(out.projectiles.subarray(0, 20))).toEqual(new Array(20).fill(1));
    state.projectiles.length = 3;
    const second = state.projectiles[1];
    if (!second) throw new Error('no projectile');
    second.x = 4;
    second.y = 0;
    teamSight(state, 'A', out);
    expect(out.projectiles[0]).toBe(1);
    expect(out.projectiles[1]).toBe(0);
    expect(out.projectiles[2]).toBe(1);
  });
});

describe('teamSight, when the fog applies', () => {
  /** Champions 0 and 2 on the two sides of the pillar, 1 and 3 dead, so only the pillar decides. */
  function behindPillar(state: GameState): void {
    place(state, 0, -8, 0);
    place(state, 1, -8, 8);
    place(state, 2, 8, 0);
    place(state, 3, 8, 8);
    debug.spawnProjectile(state, {
      ownerId: 2,
      x: 4,
      y: 0,
      dirX: 1,
      dirY: 0,
      speed: 0.1,
      radius: 0.25,
      lifetimeTicks: 1000,
      pierce: false,
      effects: [{ type: 'damage', amount: 10 }],
    });
    champion(state, 1).alive = false;
  }

  function expectEverythingSeen(state: GameState, label: string): void {
    for (const team of ['A', 'B'] as const) {
      const sight = sightOf(state, team);
      expect(sight.fog, `${label} ${team} fog`).toBe(false);
      for (const c of state.champions) expect(sight.champions[c.id], `${label} ${team} champion ${c.id}`).toBe(1);
      state.projectiles.forEach((_, i) => expect(sight.projectiles[i], `${label} ${team} projectile ${i}`).toBe(1));
    }
  }

  it('hides in the round phase', () => {
    const state = roundOf();
    behindPillar(state);
    const sight = sightOf(state, 'A');
    expect(sight.fog).toBe(true);
    expect(sight.champions[2]).toBe(0);
    expect(sight.projectiles[0]).toBe(0);
  });

  it('sees everything in free play, a match with no match flow', () => {
    const state = stateOf(arena01);
    expect(state.match).toBeUndefined();
    behindPillar(state);
    expectEverythingSeen(state, 'free play');
  });

  it('sees everything in the warmup', () => {
    const config: MatchConfig = { ...config2v2(), roundsToWin: 3 };
    const state = createMatch(config, arena01, 1);
    expect(state.match?.phase).toBe('warmup');
    behindPillar(state);
    expectEverythingSeen(state, 'warmup');
  });

  it('sees everything in the pause after a round and after the match', () => {
    const state = roundOf();
    behindPillar(state);
    const match = state.match;
    if (!match) throw new Error('no match');
    match.phase = 'roundEnd';
    match.phaseTicks = ROUND_END_TICKS - 1;
    expectEverythingSeen(state, 'roundEnd');
    match.phase = 'matchEnd';
    expectEverythingSeen(state, 'matchEnd');
    match.phase = 'round';
    expect(sightOf(state, 'A').fog).toBe(true);
  });

  it('resets a record that was fogged when the fog goes off', () => {
    const state = roundOf();
    behindPillar(state);
    const out = createTeamSight();
    teamSight(state, 'A', out);
    expect(out.champions[2]).toBe(0);
    if (!state.match) throw new Error('no match');
    state.match.phase = 'roundEnd';
    teamSight(state, 'A', out);
    expect(out.fog).toBe(false);
    expect(out.champions[2]).toBe(1);
    expect(out.projectiles[0]).toBe(1);
  });
});

describe('teamSight, what it leaves alone', () => {
  it('does not change the state', () => {
    const state = roundOf();
    place(state, 0, -8, 0);
    place(state, 2, 8, 0);
    debug.spawnProjectile(state, {
      ownerId: 2,
      x: 4,
      y: 0,
      dirX: 1,
      dirY: 0,
      speed: 0.1,
      radius: 0.25,
      lifetimeTicks: 1000,
      pierce: false,
      effects: [{ type: 'damage', amount: 10 }],
    });
    const before = checksum(state);
    const copy = cloneState(state);
    sightOf(state, 'A');
    sightOf(state, 'B');
    expect(checksum(state)).toBe(before);
    expect(state).toEqual(copy);
  });

  it('does not change what step does: a match stepped with a sight read each tick keeps its checksum', () => {
    const config: MatchConfig = { ...config2v2(), roundsToWin: 3 };
    const plain = createMatch(config, arena01, 3);
    const watched = createMatch(config, arena01, 3);
    const out = createTeamSight();
    for (let i = 0; i < 600; i++) {
      step(plain, []);
      step(watched, []);
      teamSight(watched, 'A', out);
      teamSight(watched, 'B', out);
    }
    expect(checksum(watched)).toBe(checksum(plain));
  });
});
