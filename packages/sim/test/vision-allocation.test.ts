import { describe, expect, it } from 'vitest';
import arena03Json from '../../../data/test-arenas/arena03.json';
import {
  createMatch,
  createTeamSight,
  debug,
  hasLineOfSight,
  lineOfSight,
  parseArenaDef,
  step,
  teamSight,
} from '../src/index';
import type { GameState, MatchConfig, Point, TeamId, TeamSight } from '../src/index';
import { nextRandom } from '../src/rng';
import { arena01, champion } from './helpers';

/*
 * Platform gate: like the sim's allocation test, this gates on the native runner (a GitHub-hosted
 * x86 job or an Apple silicon host). Under emulation V8 does not optimise the code within the
 * measured window.
 *
 * The fog of war design (section 6.1) needs `teamSight` and the line-of-sight port to allocate
 * nothing: the client reads them every tick and the heap probe measures that frame, and a floor
 * refresh calls the port thousands of times. `hasLineOfSight` allocates about 128 B a call on
 * arena01 (each sweep returns a double V8 boxes), so a port that called it would read about
 * 128 B a segment here, and a `teamSight` that made one object a call would read at least 16 B.
 */

/**
 * The most a block may allocate above an empty block, in bytes. A block is `CALLS` calls, so the
 * limit is a quarter of a byte a call, and one boxed double a call (16 B) reads 16 times `CALLS`.
 * The harness itself reads up to 80 B a block whatever the number of calls (a measure loop that
 * V8 has tiered up differently from the empty one beside it), which a block of 50 calls and a
 * limit under 1 B a call could not tell from an allocation.
 */
const BLOCK_LIMIT_BYTES = 250;
const CALLS = 1000;
const WINDOW = 200;
const WARM_UP = 5000;
const ROUNDS = 3;
/** The most rounds a settling check reads before it gives up. */
const SETTLE_ROUNDS = 12;

const deltas = new Float64Array(WINDOW);
const bases = new Float64Array(WINDOW);
const sorted = new Float64Array(WINDOW);

function median(values: Float64Array, n: number): number {
  const part = sorted.subarray(0, n);
  part.set(values.subarray(0, n));
  part.sort();
  return ((part[Math.floor((n - 1) / 2)] ?? 0) + (part[Math.floor(n / 2)] ?? 0)) / 2;
}

function heap(): number {
  return process.memoryUsage().heapUsed;
}

/** A 3v3 in its round phase with bolts and areas of both teams in flight, some of them hidden. */
function scene(arena = arena01): GameState {
  const config: MatchConfig = {
    teamSize: 3,
    roundsToWin: 3,
    players: [
      { championId: 'hargrim', team: 'A' },
      { championId: 'quillon', team: 'A' },
      { championId: 'lumeth', team: 'A' },
      { championId: 'skerrow', team: 'B' },
      { championId: 'ondrel', team: 'B' },
      { championId: 'wrenna', team: 'B' },
    ],
  };
  const state = createMatch(config, arena, 1);
  while (state.match?.phase !== 'round') step(state, []);
  // Four bolts and four areas, two of each for each team. Where everything stands is drawn from a
  // seeded generator until each team has an enemy it sees and one it does not, on this arena.
  for (let i = 0; i < 4; i++) {
    debug.spawnProjectile(state, {
      ownerId: i % 2 === 0 ? 3 : 0,
      x: 0,
      y: 0,
      dirX: 1,
      dirY: 0,
      speed: 0.01,
      radius: 0.25,
      lifetimeTicks: 100000,
      pierce: false,
      effects: [{ type: 'damage', amount: 10 }],
    });
    debug.spawnArea(state, {
      ownerId: i % 2 === 0 ? 4 : 1,
      x: 0,
      y: 0,
      radius: 1,
      durationTicks: 100000,
      intervalTicks: 100000,
      targets: 'enemies',
      effects: [{ type: 'damage', amount: 5 }],
    });
  }
  const rng = { rng: 3 };
  const spot = (): number => (nextRandom(rng) - 0.5) * 24;
  const out = createTeamSight();
  for (let attempt = 0; attempt < 500; attempt++) {
    for (const c of state.champions) {
      c.x = spot();
      c.y = spot() * 0.7;
    }
    for (const e of [...state.projectiles, ...state.areas]) {
      e.x = spot();
      e.y = spot() * 0.7;
    }
    const a = enemyMarks(state, 'A', out);
    const b = enemyMarks(state, 'B', out);
    if (a.seen > 2 && a.hidden > 2 && b.seen > 2 && b.hidden > 2) return state;
  }
  throw new Error(`no scene with seen and hidden enemies on ${arena.id}`);
}

/** The segments the port is measured on: some blocked and some clear on arena01. */
function segments(): { from: Point; to: Point }[] {
  const list: { from: Point; to: Point }[] = [];
  for (const y of [-6, -3, 0, 3, 6]) {
    list.push({ from: { x: -9.5, y }, to: { x: 9.5, y: -y } });
    list.push({ from: { x: -6.5, y: 0.5 }, to: { x: 6.5, y: y + 0.25 } });
    list.push({ from: { x: -12, y: 8.5 }, to: { x: 12, y: y * 0.5 + 8.5 } });
  }
  return list;
}

/**
 * The bytes a block of `body` reads above an empty block: the median over the block's windows, and
 * for a round the one nearest to 0. With `settle`, rounds are read until one is under the limit in
 * absolute value, at most SETTLE_ROUNDS, and the figure is that nearest one: a body that allocates
 * reads far from 0 in every round, and one that does not reads 0 once V8's last tier has it.
 * Without it, ROUNDS rounds are read, all of them, for the control that a body does allocate.
 *
 * The figure is signed and a check bounds its absolute value. A block that allocates a lot has a
 * garbage collection fall in most of its windows, which pulls the median far below 0, so a figure
 * checked from above only (and a settle loop stopped by a negative round) would pass it (#390).
 *
 * The tier matters. Maglev of V8 13.6 (Node 24) does not inline `Math.sqrt` and boxes the double
 * it returns, 16 B a call, which the circle sweep makes; Turbofan inlines it and reads 0. The
 * default tiers reach Turbofan after a few thousand calls, on a background thread, so the first
 * rounds may read Maglev's 16 B a call.
 */
function measure(body: () => void, settle: boolean): number {
  for (let i = 0; i < WARM_UP; i++) body();
  let best = Infinity;
  const rounds = settle ? SETTLE_ROUNDS : ROUNDS;
  for (let round = 0; round < rounds; round++) {
    for (let i = 0; i < WINDOW; i++) {
      const emptyBefore = heap();
      bases[i] = heap() - emptyBefore;
      const before = heap();
      for (let c = 0; c < CALLS; c++) body();
      deltas[i] = heap() - before;
    }
    const bytes = median(deltas, WINDOW) - median(bases, WINDOW);
    if (Math.abs(bytes) < Math.abs(best)) best = bytes;
    if (settle && Math.abs(best) < BLOCK_LIMIT_BYTES) break;
  }
  return best;
}

/** The marks of the enemy of `team`: how many are 1 and how many 0 over champions, projectiles and areas. */
function enemyMarks(state: GameState, team: TeamId, out: TeamSight): { seen: number; hidden: number } {
  teamSight(state, team, out);
  let seen = 0;
  let hidden = 0;
  const count = (mark: number | undefined): void => {
    if (mark === 1) seen++;
    else hidden++;
  };
  for (const c of state.champions) if (c.team !== team) count(out.champions[c.id]);
  state.projectiles.forEach((p, i) => {
    if (p.team !== team) count(out.projectiles[i]);
  });
  state.areas.forEach((a, i) => {
    if (a.team !== team) count(out.areas[i]);
  });
  return { seen, hidden };
}

describe('vision allocation', () => {
  it('reads under the limit for teamSight of both teams on arena01 and arena03', () => {
    const arena03 = parseArenaDef(arena03Json);
    for (const arena of [arena01, arena03]) {
      const state = scene(arena);
      const out = createTeamSight();
      const body = (): void => {
        teamSight(state, 'A', out);
        teamSight(state, 'B', out);
      };
      const bytes = measure(body, true);
      // The calls ran the fog, and the scene has enemies that are seen and enemies that are not.
      expect(out.fog, arena.id).toBe(true);
      for (const team of ['A', 'B'] as const) {
        const { seen, hidden } = enemyMarks(state, team, out);
        expect(seen, `${arena.id} ${team} seen`).toBeGreaterThan(0);
        expect(hidden, `${arena.id} ${team} hidden`).toBeGreaterThan(0);
      }
      expect(
        Math.abs(bytes),
        `${arena.id}: bytes a block of ${CALLS} calls reads above an empty block (${bytes} read)`,
      ).toBeLessThan(BLOCK_LIMIT_BYTES);
    }
  });

  it('reads under the limit for the line-of-sight port, blocked and clear', () => {
    const state = scene();
    const list = segments();
    let clear = 0;
    let blocked = 0;
    let at = 0;
    const body = (): void => {
      const s = list[at % list.length] as { from: Point; to: Point };
      at++;
      if (lineOfSight(state, s.from, s.to)) clear++;
      else blocked++;
    };
    const bytes = measure(body, true);
    expect(clear).toBeGreaterThan(0);
    expect(blocked).toBeGreaterThan(0);
    expect(
      Math.abs(bytes),
      `bytes a block of ${CALLS} segments reads above an empty block (${bytes} read)`,
    ).toBeLessThan(BLOCK_LIMIT_BYTES);
  });

  it('measures an allocation: the sim hasLineOfSight, which the port replaces, reads far over the limit', () => {
    const state = scene();
    const list = segments();
    let clear = 0;
    let at = 0;
    const body = (): void => {
      const s = list[at % list.length] as { from: Point; to: Point };
      at++;
      if (hasLineOfSight(state, s.from, s.to)) clear++;
    };
    const bytes = measure(body, false);
    expect(clear).toBeGreaterThan(0);
    expect(bytes, `bytes a block of ${CALLS} calls of hasLineOfSight reads`).toBeGreaterThan(BLOCK_LIMIT_BYTES);
  });

  it('has champions to test: the scene has living allies and enemies of both teams', () => {
    const state = scene();
    for (const id of [0, 1, 2, 3, 4, 5]) expect(champion(state, id).alive).toBe(true);
    expect(state.projectiles).toHaveLength(4);
    expect(state.areas).toHaveLength(4);
    expect(state.match?.phase).toBe('round');
  });
});
