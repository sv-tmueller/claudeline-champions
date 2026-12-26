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
import { arena01 } from './helpers';

/*
 * The allocation check of `teamSight` and the line-of-sight port (vision-allocation.test.ts) in
 * Maglev alone, the tier a browser match runs the sim's callers in: the `bots-heap-maglev` project
 * of vitest.heap.config.ts runs this file with `--maglev --no-turbofan --no-concurrent-recompilation
 * --no-use-osr` and `BOTS_HEAP_TIER=maglev`. Every other run, `npm run test` included, skips it: the
 * default tiers are vision-allocation.test.ts's, which settles to Turbofan, and a run of this file
 * in them would read Turbofan's figures under a name that says Maglev. The scene and the segments
 * are those of vision-allocation.test.ts, written out again so that the file that stays in the
 * unit job does not change.
 *
 * Maglev of V8 13.6 (Node 24) does not inline `Math.sqrt` and boxes the double it returns, which
 * the circle sweep calls, so this file needs Node 26 (V8 14.6) like the bots' Maglev project, and
 * its guard test says so on Node 24. The check is a block of 1000 calls against 250 B, a quarter
 * of a byte a call: one boxed double a call reads 16 000 B a block. The control is
 * `hasLineOfSight`, which boxes in this tier too, so the tier cannot have gone vacuous.
 *
 * Platform gate: like the other allocation tests, native x86 or Apple silicon.
 */
const MAGLEV = process.env['BOTS_HEAP_TIER'] === 'maglev';

const BLOCK_LIMIT_BYTES = 250;
const CALLS = 1000;
const WINDOW = 200;
const WARM_UP = 5000;
const ROUNDS = 3;
/** What a call of `hasLineOfSight` reads in Maglev, at least, in bytes a call. */
const CONTROL_FLOOR_BYTES_PER_CALL = 16;

const deltas = new Float64Array(WINDOW);
const bases = new Float64Array(WINDOW);
const sorted = new Float64Array(WINDOW);

/**
 * Every state a scene made. V8 drops the optimised code of a function whose embedded weak objects
 * (here the state of a scene) died in a major GC, and the next window reads the baseline code; the
 * bots' heap test keeps its bots alive for the same reason (#290).
 */
const madeStates: GameState[] = [];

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
  madeStates.push(state);
  while (state.match?.phase !== 'round') step(state, []);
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
  // Where everything stands is drawn from a seeded generator until each team has an enemy it sees
  // and one it does not, on this arena.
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

/** How many enemies of `team` are marked 1 and how many 0, over champions, projectiles and areas. */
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

/**
 * The bytes a block of `body` reads above an empty block: the median over the block's windows, and
 * the round of ROUNDS nearest to 0. Maglev alone does not tier up again, so the rounds are read as
 * they come and there is no settle.
 *
 * The figure is signed and a check bounds its absolute value. A block that allocates a lot has a
 * garbage collection fall in most of its windows, which pulls the median far below 0, so a figure
 * checked from above only would pass it (#390).
 */
function measure(body: () => void): number {
  for (let i = 0; i < WARM_UP; i++) body();
  let best = Infinity;
  for (let round = 0; round < ROUNDS; round++) {
    for (let i = 0; i < WINDOW; i++) {
      const emptyBefore = heap();
      bases[i] = heap() - emptyBefore;
      const before = heap();
      for (let c = 0; c < CALLS; c++) body();
      deltas[i] = heap() - before;
    }
    const bytes = median(deltas, WINDOW) - median(bases, WINDOW);
    if (Math.abs(bytes) < Math.abs(best)) best = bytes;
  }
  return best;
}

describe('vision allocation in Maglev', () => {
  // The Maglev figures are only worth their name with the flags applied: a worker that lost its
  // execArgv runs the default tiers, and one that compiles on a background thread or replaces its
  // loops on the stack reads other figures (see vitest.heap.config.ts). The engine matters as much:
  // Maglev of V8 13.6 (Node 24) boxes every `Math.sqrt` (16 to 32 B a call), and the port keeps the
  // sqrt of the circle sweep, as the bots' copy keeps its own, so only V8 14 (Node 26) can read 0.
  it.runIf(MAGLEV)('runs on Node 26 (V8 14) with the Maglev-only flags of the config', () => {
    const v8Major = Number.parseInt(process.versions.v8.split('.')[0] ?? '0', 10);
    const wanted = ['--maglev', '--no-turbofan', '--no-concurrent-recompilation', '--no-use-osr'];
    const missing = wanted.filter((flag) => !process.execArgv.includes(flag));
    const problem = `the Maglev heap check needs Node 26 (V8 14.6) and ${wanted.join(' ')}: found V8 ${process.versions.v8}, missing ${missing.join(' ') || 'nothing'}`;
    expect(v8Major >= 14 && missing.length === 0, problem).toBe(true);
  });

  it.runIf(MAGLEV)('measures a Maglev that boxes: hasLineOfSight reads at least 16 B a call', () => {
    const state = scene();
    const list = segments();
    let clear = 0;
    let at = 0;
    const body = (): void => {
      const s = list[at % list.length] as { from: Point; to: Point };
      at++;
      if (hasLineOfSight(state, s.from, s.to)) clear++;
    };
    const bytes = measure(body);
    console.log(`vision maglev control, hasLineOfSight: ${bytes / CALLS} B per call`);
    expect(clear).toBeGreaterThan(0);
    expect(bytes / CALLS, 'bytes a call of hasLineOfSight reads').toBeGreaterThanOrEqual(
      CONTROL_FLOOR_BYTES_PER_CALL,
    );
  });

  it.runIf(MAGLEV)('reads under the limit for teamSight of both teams on arena01 and arena03', () => {
    const arena03 = parseArenaDef(arena03Json);
    for (const arena of [arena01, arena03]) {
      const state = scene(arena);
      const out = createTeamSight();
      const body = (): void => {
        teamSight(state, 'A', out);
        teamSight(state, 'B', out);
      };
      const bytes = measure(body);
      console.log(`vision maglev, teamSight on ${arena.id}: ${bytes} B per block of ${CALLS} calls`);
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

  it.runIf(MAGLEV)('reads under the limit for the line-of-sight port, blocked and clear', () => {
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
    const bytes = measure(body);
    console.log(`vision maglev, lineOfSight: ${bytes} B per block of ${CALLS} segments`);
    expect(clear).toBeGreaterThan(0);
    expect(blocked).toBeGreaterThan(0);
    expect(
      Math.abs(bytes),
      `bytes a block of ${CALLS} segments reads above an empty block (${bytes} read)`,
    ).toBeLessThan(BLOCK_LIMIT_BYTES);
  });
});
