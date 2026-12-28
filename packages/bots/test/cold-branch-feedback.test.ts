import { describe, expect, it } from 'vitest';
import { createMatch } from '@claudeline/sim';
import type { ArenaDef, ChampionState, GameState, MatchConfig } from '@claudeline/sim';
import { createBot } from '../src/bot';
import type { Bot } from '../src/bot';
import { createFollower, followPathInto } from '../src/follow';
import { buildNavGrid, cellCenter, cellIndexAt } from '../src/grid';
import type { NavGrid, Vec2 } from '../src/grid';
import { kiteDirectionInto } from '../src/kite';
import { explorePointInto } from '../src/memory';
import { findPath } from '../src/path';
import { createSightScratch } from '../src/sight';
import { arena01, arena02, configMirror, nineKits } from './helpers';

/*
 * Functions that a match compiles in Maglev before one of their branches has ever run (#351, slice 7
 * of #303). An operation that has not run has no type feedback, so the first think that reaches it
 * deoptimizes the function, which then runs in baseline code until it is hot again: for the
 * thousands of ticks that a rare caller takes, in the traces of docs/architecture/bots.md ("The drops
 * of #303, measured (#318)", and "... after fog (#351, slice 7 of #303)"). Two functions had such a
 * branch in the local match (fog on):
 *
 *   `findPath @79`, C5: the path from a cell to itself, `[cellCenter(grid, goal)]`. An array literal
 *     has no feedback until it has run twice, so a function compiled before the first same-cell plan
 *     drops at it, and `plan` is a rare caller (open to the match end, 2670 ticks).
 *   `ownSpawnInto @38` and `@104` (C2, C1 and C5; `@125` in 02dc630): the spawn of the bot's slot. A
 *     champion of slot 0 never runs `slot++`, and a bot of team A never loads `spawns.teamB`, so
 *     whichever bot reaches the function first (the cornered kite and the retreat both call it)
 *     leaves one of the two cold.
 *
 * Four more of #472, the movement and path rows of "The ten configurations on main, traced again (#505)":
 *
 *   `kiteDirectionInto @213`: the fifth direction of a kite, a negation no call before it ran.
 *   `explorePointInto @451`: the turn of team B, the same.
 *   `plan @185`: the first plan of a bot that stands in a blocked cell. The first plan to a goal in one
 *     (`@79`) is the same drop.
 *   `move @324`, `@353` and `@419`: the first cornered kite, and the first cornered kite and the first
 *     shot sought by a second bot. `follow` and `seekShot` are closures, one of each a bot, so a call that
 *     one bot alone has reached speculates on that bot's closure ("wrong call target").
 *
 * Each pin is in a describe block of its own, red alone (`-t`) against the code before the change.
 * It is a file of its own for the reason `dodge-feedback.test.ts` is: V8 keeps the feedback of a
 * function per function and shares it by every bot of a process, so a scene of allocation.test.ts
 * that reaches a case warms it for every pin after it.
 *
 * Maglev alone only (Node 26.7, the `bots-heap-maglev` project of vitest.heap.config.ts).
 */
const THINK_MAGLEV_LIMIT_BYTES = 8;
const MAGLEV = process.env['BOTS_HEAP_TIER'] === 'maglev';

function heap(): number {
  return process.memoryUsage().heapUsed;
}

function ch(state: GameState, id: number): ChampionState {
  const c = state.champions[id];
  if (c === undefined) throw new Error(`no champion ${id}`);
  return c;
}

describe('the Maglev tier of this file', () => {
  it.runIf(MAGLEV)('runs on Node 26 (V8 14) with the Maglev-only flags of the config', () => {
    const v8Major = Number.parseInt(process.versions.v8.split('.')[0] ?? '0', 10);
    const wanted = ['--maglev', '--no-turbofan', '--no-concurrent-recompilation', '--no-use-osr'];
    const missing = wanted.filter((flag) => !process.execArgv.includes(flag));
    const problem = `the Maglev heap check needs Node 26 (V8 14.6) and ${wanted.join(' ')}: found V8 ${process.versions.v8}, missing ${missing.join(' ') || 'nothing'}`;
    expect(v8Major >= 14 && missing.length === 0, problem).toBe(true);
  });
});

const WARM_UP = 20000;
/**
 * The thinks of the one window read after the change. A deopt of a first-time case leaves the function
 * in a lower tier for hundreds of thinks in Node's Maglev (dodge-feedback.test.ts), so the window is the
 * first thinks after it.
 */
const WINDOW = 300;
const SEED = 5;

const deltas = new Float64Array(WINDOW);
const bases = new Float64Array(WINDOW);
const sorted = new Float64Array(WINDOW);

function median(values: Float64Array): number {
  sorted.set(values);
  sorted.sort();
  return ((sorted[Math.floor((WINDOW - 1) / 2)] ?? 0) + (sorted[Math.floor(WINDOW / 2)] ?? 0)) / 2;
}

/** Every bot made, kept alive for the whole file, for the reason of `madeScenes` in allocation.test.ts. */
const madeBots: Bot[] = [];

/** Three Quillons a side: ranged, so an enemy 7 m away is in the reach that makes a bot flee. */
function configQuillons(): MatchConfig {
  const team = (side: 'A' | 'B'): MatchConfig['players'] =>
    [0, 1, 2].map(() => ({ championId: 'quillon', team: side }));
  return { teamSize: 3, players: [...team('A'), ...team('B')] };
}

/**
 * Quillon (champion 2, team A, slot 2 of its team) at 20 percent health at (-3, -3), 7 m from the enemy
 * champion 3 at (4, -3) on a clear lane of arena02. That enemy is at full health, so it is no finisher
 * (which would keep the bot from retreating): every think of the bot walks the path to its own spawn
 * (`ownSpawnInto`). The arena is arena02 with a double in every spawn (x of 12.5 in all six): baseline
 * code stores a whole number into the point it writes without a box and a double with one, and the
 * spawns of arena02 and arena03 have a double only at slot 2, so a scene with whole numbers at the
 * other slots reads 0 B whether `ownSpawnInto` is optimised or not, and one that meets the double
 * first at slot 2 deoptimizes `ownSpawnInto` for another reason (`spawn[0]`, a wrong map: an array of
 * whole numbers and one of doubles are two maps). The other four champions are dead; a dead champion
 * still counts in the slot of a bot above it. The state is frozen: nothing steps inside the scene.
 *
 * The pins change the `team` of champions, which the sim never does, and V8 tracks a field that is never
 * written again as constant: the first write of a new value would deoptimize every function that loads
 * it ("dependent field type constness changed"), a deopt of the test and not of the code under test. A
 * write of both values makes the field mutable before any code is compiled.
 */
function fleeScene(): { state: GameState; bot: Bot } {
  const spawns: ArenaDef['spawns'] = {
    teamA: [
      [-12.5, 0],
      [-12.5, 1.5],
      [-12.5, -1.5],
    ],
    teamB: [
      [12.5, 0],
      [12.5, 1.5],
      [12.5, -1.5],
    ],
  };
  const arena: ArenaDef = { ...arena02, spawns };
  const state = createMatch(configQuillons(), arena, 1, nineKits());
  for (const c of state.champions) {
    c.cooldowns.fill(100);
    const { team } = c;
    c.team = team === 'A' ? 'B' : 'A';
    c.team = team;
    c.alive = c.id === 2 || c.id === 3;
  }
  const me = ch(state, 2);
  me.x = -3;
  me.y = -3;
  me.health = 0.2 * me.maxHealth;
  const enemy = ch(state, 3);
  enemy.x = 4;
  enemy.y = -3;
  const bot = createBot(2, 'normal', SEED);
  madeBots.push(bot);
  return { state, bot };
}

/**
 * Thinks `WARM_UP` times in the scene as built, calls `change`, and returns the median bytes a think
 * of the `WINDOW` thinks after it, less the empty pair, with the number of them that moved the bot.
 */
function windowAfter(
  { state, bot }: { state: GameState; bot: Bot },
  change: () => void,
): { figure: number; moves: number } {
  for (let i = 0; i < WARM_UP; i++) bot.think(state);
  expect(bot.inspect().intent, 'the bot flees before the change').toBe('retreat');
  change();
  let moves = 0;
  for (let i = 0; i < WINDOW; i++) {
    const emptyBefore = heap();
    bases[i] = heap() - emptyBefore;
    const before = heap();
    const input = bot.think(state);
    deltas[i] = heap() - before;
    if (input.moveX !== 0 || input.moveY !== 0) moves++;
  }
  expect(bot.inspect().intent, 'the bot flees after the change').toBe('retreat');
  return { figure: median(deltas) - median(bases), moves };
}

function expectClean(name: string, figure: number, moves: number): void {
  console.log(`cold branch feedback, ${name}: ${Math.round(figure)} B per think, ${moves} thinks that move`);
  expect(moves, `${name}: thinks of the window that walk to the spawn`).toBeGreaterThan(WINDOW / 2);
  expect(figure, `${name}: median bytes per think in the window`).toBeLessThan(THINK_MAGLEV_LIMIT_BYTES);
}

describe('ownSpawnInto, the first bot above slot 0', () => {
  // Warmed with champions 0 and 1 (dead) on team B, so no teammate of the bot has a lower id: it is slot 0,
  // `slot++` never runs and the spawn is (-12.5, 0). Then they join team A, the bot is slot 2, and the
  // count runs, for the spawn with the double in it.
  it.runIf(MAGLEV)('keeps ownSpawnInto optimised at the first count above slot 0', () => {
    const scene = fleeScene();
    const first = [ch(scene.state, 0), ch(scene.state, 1)];
    for (const c of first) c.team = 'B';
    const { figure, moves } = windowAfter(scene, () => {
      for (const c of first) c.team = 'A';
    });
    expectClean('slot 2 after slot 0', figure, moves);
  });
});

describe('ownSpawnInto, the first bot of team B', () => {
  // Warmed on team A, so `spawns.teamB` was never loaded; then every champion changes team (a mirror
  // of the scene, in which no champion is added or moved): the bot is on team B and loads it.
  it.runIf(MAGLEV)('keeps ownSpawnInto optimised at the first load of the spawns of team B', () => {
    const scene = fleeScene();
    const { figure, moves } = windowAfter(scene, () => {
      for (const c of scene.state.champions) c.team = c.team === 'A' ? 'B' : 'A';
    });
    expectClean('team B after team A', figure, moves);
  });
});

describe('findPath, the path from a cell to itself', () => {
  /**
   * V8's optimization status of a function, `%GetOptimizationStatus`, which the Maglev project turns on
   * with `--allow-natives-syntax` (a function that deoptimizes leaves no extra bytes to read here: the
   * baseline code of `findPath` allocates what Maglev's does, so the pin reads the tier). Bit 4 (16) is
   * "optimized", Maglev alone here; a deoptimized function is in the interpreter or in baseline code.
   */
  const OPTIMIZED = 16;

  it.runIf(MAGLEV)('keeps findPath optimised at the first path from a cell to itself', () => {
    expect(process.execArgv, 'the config turns the natives on').toContain('--allow-natives-syntax');
    const statusOf = new Function('f', 'return %GetOptimizationStatus(f)') as (f: unknown) => number;
    const grid: NavGrid = buildNavGrid(arena01);
    const from: Vec2 = { x: -10.2, y: 1.3 };
    const to: Vec2 = { x: 9.7, y: -2.1 };
    expect(findPath(grid, from, to).length, 'the warm-up path is a real one').toBeGreaterThan(2);
    let calls = 1;
    while ((statusOf(findPath) & OPTIMIZED) === 0 && calls < 100_000) {
      findPath(grid, from, to);
      calls++;
    }
    expect(statusOf(findPath) & OPTIMIZED, `findPath is optimised after ${calls} calls, before the change`).toBe(OPTIMIZED);
    // A cell of the grid that is free, and a point inside it that is not its centre.
    const cell = cellIndexAt(grid, { x: 3.3, y: 2.2 });
    expect(grid.blocked[cell], 'the cell of (3.3, 2.2) is free').toBe(false);
    const centre = cellCenter(grid, cell);
    const inside: Vec2 = { x: centre.x + 0.1, y: centre.y - 0.1 };
    expect(cellIndexAt(grid, inside), 'both points are in the cell').toBe(cell);
    const path = findPath(grid, inside, centre);
    expect(path, 'the path is the centre of the cell').toEqual([centre]);
    expect(
      statusOf(findPath) & OPTIMIZED,
      'findPath is still optimised after the first path from a cell to itself',
    ).toBe(OPTIMIZED);
  });
});

/**
 * V8's `%GetOptimizationStatus` of a function, bit 16 (see the pin of `findPath`): true when it has optimized
 * code, Maglev's here.
 */
function isOptimised(f: unknown): boolean {
  expect(process.execArgv, 'the config turns the natives on').toContain('--allow-natives-syntax');
  const statusOf = new Function('f', 'return %GetOptimizationStatus(f)') as (f: unknown) => number;
  return (statusOf(f) & 16) !== 0;
}

/** Calls `warm` until `f` is optimised, at most 100 000 times. */
function warmUntilOptimised(f: unknown, warm: (call: number) => void): void {
  let calls = 0;
  while (!isOptimised(f) && calls < 100_000) for (let i = 0; i < 100; i++) warm(calls++);
  expect(isOptimised(f), `optimised after ${calls} calls, before the change`).toBe(true);
}

describe('kiteDirectionInto, the fifth direction', () => {
  // Warmed on the first four directions, so the negation of `away.x` (-90 degrees) never ran.
  it.runIf(MAGLEV)('keeps kiteDirectionInto optimised at the first -90 degree step', () => {
    const away: Vec2 = { x: 0.6, y: 0.8 };
    const dir: Vec2 = { x: 0.5, y: 0.5 };
    warmUntilOptimised(kiteDirectionInto, (call) => kiteDirectionInto(dir, away, call % 4));
    kiteDirectionInto(dir, away, 4);
    expect(dir, 'the fifth direction is -90 degrees from `away`').toEqual({ x: 0.8, y: -0.6 });
    expect(isOptimised(kiteDirectionInto), 'kiteDirectionInto is still optimised after it').toBe(true);
  });
});

describe('explorePointInto, the first bot of team B', () => {
  // Warmed on a bot of team A, so the negation of the turn never ran; then a bot of team B explores.
  it.runIf(MAGLEV)('keeps explorePointInto optimised at the first turn of team B', () => {
    const state = createMatch(configMirror(), arena01, 1, nineKits());
    const grid = buildNavGrid(arena01);
    const sight = createSightScratch();
    const out: Vec2 = { x: 0.5, y: 0.5 };
    const [a, b] = [ch(state, 0), ch(state, 2)];
    expect([a.team, b.team]).toEqual(['A', 'B']);
    for (const c of [a, b]) {
      c.x = -6.3;
      c.y = 0.4;
    }
    warmUntilOptimised(explorePointInto, () => explorePointInto(out, state, a, grid, sight));
    expect(out.y, 'team A turns counter-clockwise').toBeLessThan(0);
    expect(explorePointInto(out, state, b, grid, sight), 'team B has a place to walk to').toBe(true);
    expect(out.y, 'team B turns clockwise').toBeGreaterThan(0);
    expect(isOptimised(explorePointInto), 'explorePointInto is still optimised after it').toBe(true);
  });
});

describe('plan, the first end in a blocked cell', () => {
  /**
   * The start and the goal are the two ends, with a call of their own each in the code before the change.
   * `plan` is private, so the pin reads its bytes: baseline code boxes the two doubles of the goal it copies.
   * The goal is behind a wall across the whole arena, so no plan has a path and `splitPath` returns at once:
   * its own first exit point (a row of its own) is not reached and does not hide in the figure.
   */
  const wall = { type: 'rect', x: 1.25, y: 0, w: 1.3, h: 4, height: 1.5, blocksProjectiles: true } as const;
  const free: Vec2 = { x: -2.2, y: 0.3 };
  const goal: Vec2 = { x: 3.2, y: 0.3 };
  // Points a champion can stand on in cells whose centres are too near the wall, one on each side of it.
  const blockedStart: Vec2 = { x: 0.05, y: 0.3 };
  const blockedGoal: Vec2 = { x: 2.45, y: 0.3 };

  function expectClean(changed: { from: Vec2; to: Vec2 }): void {
    const grid = buildNavGrid({ ...arena01, size: { width: 8, height: 4 }, obstacles: [wall] });
    const blockedAt = (p: Vec2): boolean | undefined => grid.blocked[cellIndexAt(grid, p)];
    expect([free, goal, blockedStart, blockedGoal].map(blockedAt)).toEqual([false, false, true, true]);
    const command = { moveX: 0, moveY: 0 } as Parameters<typeof followPathInto>[0];
    const planBytes = (from: Vec2, to: Vec2): number => {
      const follower = createFollower();
      const before = heap();
      followPathInto(command, grid, follower, from, to);
      const bytes = heap() - before;
      expect(follower.points.length, 'no plan has a path').toBe(0);
      return bytes;
    };
    const figure = (): number => {
      for (let i = 0; i < WINDOW; i++) deltas[i] = planBytes(free, goal);
      return median(deltas);
    };
    for (let i = 0; i < WARM_UP / 4; i++) planBytes(free, goal);
    const before = figure();
    planBytes(changed.from, changed.to);
    const extra = figure() - before;
    console.log(`cold branch feedback, the first blocked end of a plan: ${before} B per plan before, ${extra} B more after`);
    expect(before, 'a plan allocates its goal and its empty path').toBeGreaterThan(0);
    expect(extra, 'median bytes per plan after the change, over those before').toBeLessThan(THINK_MAGLEV_LIMIT_BYTES);
  }

  it.runIf(MAGLEV)('keeps plan optimised at the first plan from a blocked cell', () => {
    expectClean({ from: blockedStart, to: goal });
  });

  it.runIf(MAGLEV)('keeps plan optimised at the first plan to a blocked cell', () => {
    expectClean({ from: free, to: blockedGoal });
  });
});

/**
 * Quillon (champion 1) and the enemy Hargrim (champion 2) on arena01, every slot of hers on cooldown, the
 * other two champions dead. `place` puts them where the acted intent and the branch of `move` are the ones
 * named; nothing steps, and each scene has its own bot, so its own closures.
 */
interface Fight {
  state: GameState;
  bot: Bot;
}

type Place = 'walk' | 'stand' | 'flee' | 'kite step' | 'kite shot' | 'cornered';

function createFight(): Fight {
  const state = createMatch(configMirror(), arena01, 1, nineKits());
  for (const dead of [0, 3]) ch(state, dead).alive = false;
  ch(state, 1).cooldowns.fill(100);
  // A field that has held whole numbers alone changes its representation at the first double, and that
  // throws every function that reads it out of optimized code: a deopt of the test. So: doubles first.
  for (const c of state.champions) {
    c.x = 0.5;
    c.y = 0.5;
  }
  const bot = createBot(1, 'normal', SEED);
  madeBots.push(bot);
  return { state, bot };
}

const PLACES: Record<Place, readonly [number, number, number, number]> = {
  walk: [-12, 2, 12, 2],
  stand: [-4, -3, 4, -3],
  flee: [-6, -3, 1, -3],
  'kite step': [-3.5, -4, -1.5, -4],
  'kite shot': [-4, -3, 3, -3],
  cornered: [14.4, 9.4, 12.4, 7.4],
};

function place({ state }: Fight, at: Place): void {
  const [x, y, enemyX, enemyY] = PLACES[at];
  const [me, enemy] = [ch(state, 1), ch(state, 2)];
  me.x = x;
  me.y = y;
  enemy.x = enemyX;
  enemy.y = enemyY;
  me.health = at === 'flee' ? 0.2 * me.maxHealth : me.maxHealth;
}

/**
 * Thinks of one place in the warm-up: enough for `move` to be optimised again after the branch of the place
 * dropped it. The first 15 still act on the intent of the place before it.
 */
const STAY = 10_000;

/**
 * Thinks `STAY` times at each place in turn. The order is the caller's: a kiting bot that is moved out of
 * `rangeMin` acts on the kite for the reaction delay, which is the kite's shot, so a bot that must not reach
 * it leaves the kite through the flight or ends on it.
 */
function visit(fight: Fight, places: readonly Place[]): void {
  for (const at of places) {
    place(fight, at);
    for (let i = 0; i < STAY; i++) fight.bot.think(fight.state);
  }
}

/** The median bytes a think of the `WINDOW` thinks after the fight is moved to `at`, less the empty pair. */
function windowAt(fight: Fight, at: Place): { figure: number; moves: number } {
  place(fight, at);
  let moves = 0;
  for (let i = 0; i < WINDOW; i++) {
    const emptyBefore = heap();
    bases[i] = heap() - emptyBefore;
    const before = heap();
    const input = fight.bot.think(fight.state);
    deltas[i] = heap() - before;
    if (input.moveX !== 0 || input.moveY !== 0) moves++;
  }
  expect(fight.bot.inspect().intent, 'the bot kites in the window').toBe('kite');
  const figure = median(deltas) - median(bases);
  console.log(`cold branch feedback, ${at}: ${Math.round(figure)} B per think, ${moves} of ${WINDOW} thinks move`);
  return { figure, moves };
}

describe('move, the first cornered kite', () => {
  // The bot has walked, stood, fled and kited, and no bot has been cornered: the spawn of the cornered kite
  // was never looked up.
  it.runIf(MAGLEV)('keeps move optimised at the first cornered kite', () => {
    const fight = createFight();
    visit(fight, ['walk', 'stand', 'flee', 'kite step']);
    const { figure, moves } = windowAt(fight, 'cornered');
    expect(moves, 'the cornered bot walks to its spawn').toBe(WINDOW);
    expect(figure, 'median bytes per think in the window').toBeLessThan(THINK_MAGLEV_LIMIT_BYTES);
  });
});

describe('move, the first cornered kite of a second bot', () => {
  it.runIf(MAGLEV)('keeps move optimised when a second bot is cornered', () => {
    const [first, second] = [createFight(), createFight()];
    for (const places of [['walk', 'stand', 'flee'], ['kite step']] as const) {
      visit(first, places);
      visit(second, places);
    }
    visit(first, ['cornered']);
    visit(second, ['kite step']);
    const { figure, moves } = windowAt(second, 'cornered');
    expect(moves, 'the cornered bot walks to its spawn').toBe(WINDOW);
    expect(figure, 'median bytes per think in the window').toBeLessThan(THINK_MAGLEV_LIMIT_BYTES);
  });
});

describe('move, the first shot a second bot seeks', () => {
  it.runIf(MAGLEV)('keeps move optimised when a second kiting bot seeks its shot', () => {
    const [first, second] = [createFight(), createFight()];
    for (const places of [['walk', 'stand', 'flee'], ['kite step']] as const) {
      visit(first, places);
      visit(second, places);
    }
    visit(first, ['kite shot']);
    visit(second, ['kite step']);
    const { figure, moves } = windowAt(second, 'kite shot');
    expect(moves, 'the bot has its shot and stands').toBe(0);
    expect(figure, 'median bytes per think in the window').toBeLessThan(THINK_MAGLEV_LIMIT_BYTES);
  });
});
