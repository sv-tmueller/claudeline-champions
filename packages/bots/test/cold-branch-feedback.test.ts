import { describe, expect, it } from 'vitest';
import { SLOTS, createMatch, createTeamSight, teamSight } from '@claudeline/sim';
import type { ArenaDef, ChampionState, GameState, KitDef, MatchConfig, Slot, TeamSight } from '@claudeline/sim';
import { createBot } from '../src/bot';
import type { Bot } from '../src/bot';
import { abilityFor, createCastCues, createKitCache, exFor, refreshKitCache } from '../src/casting';
import { createFollower, followPathInto } from '../src/follow';
import { buildNavGrid, cellCenter, cellIndexAt } from '../src/grid';
import type { NavGrid, Vec2 } from '../src/grid';
import type { Intent } from '../src/intent';
import { createKiteScratch, kiteDirectionInto } from '../src/kite';
import { createMemory, explorePointInto, observe, searchPointInto } from '../src/memory';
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
 * And of #471, the targeting and casting rows of the same table:
 *
 *   `seekShot @35`: the first shot test of a second bot. `standShot` was a closure, one of each a bot.
 *   `seekShot @107`: the first search that finds no sight cell, and so walks to the target.
 *   `move @703` (`@606` since #472): the first advance of a second retreating bot, a closure again.
 *   `finisher @121`: the first enemy in reach that is as weak as the bot.
 *   `think @818`: the first think without an enemy in sight: the retreat hold, the search and the exploration.
 *   `aim @429`: the first cast of an ability whose first effect is of another type (a dash).
 *   `exFor @35` and `abilityFor @15`: the first EX variant a champion can pay for, and the first one cast.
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

type Place =
  | 'walk'
  | 'stand'
  | 'flee'
  | 'advance'
  | 'kite step'
  | 'kite shot'
  | 'kite search'
  | 'kite no cell'
  | 'cornered';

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
  // No enemy within the deadlock reach (13 m), so the bot advances on its target instead of fleeing.
  advance: [-12, 2, 12, 2],
  'kite step': [-3.5, -4, -1.5, -4],
  'kite shot': [-4, -3, 3, -3],
  // The pillar is between the two: a cell 4 m around the bot has a shot. In the second place none has.
  'kite search': [-3.5, 0, 3.5, 0],
  'kite no cell': [4.4, 2.25, -1.1, -1.95],
  cornered: [14.4, 9.4, 12.4, 7.4],
};

function place({ state }: Fight, at: Place): void {
  const [x, y, enemyX, enemyY] = PLACES[at];
  const [me, enemy] = [ch(state, 1), ch(state, 2)];
  me.x = x;
  me.y = y;
  enemy.x = enemyX;
  enemy.y = enemyY;
  me.health = at === 'flee' || at === 'advance' ? 0.2 * me.maxHealth : me.maxHealth;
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
function windowAt(fight: Fight, at: Place, intent: Intent = 'kite'): { figure: number; moves: number } {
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
  expect(fight.bot.inspect().intent, 'the intent of the bot in the window').toBe(intent);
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

describe('seekShot, the first shot a second bot tests', () => {
  // One bot alone has kited beyond `rangeMin`, with a shot and without; then a second one does, with none.
  it.runIf(MAGLEV)('keeps seekShot optimised when a second bot tests its shot', () => {
    const [first, second] = [createFight(), createFight()];
    for (const fight of [first, second]) visit(fight, ['walk', 'stand', 'flee', 'kite step']);
    visit(first, ['kite search', 'kite shot', 'kite search']);
    const { figure, moves } = windowAt(second, 'kite search');
    expect(moves, 'the bot walks to a sight cell').toBe(WINDOW);
    expect(figure, 'median bytes per think in the window').toBeLessThan(THINK_MAGLEV_LIMIT_BYTES);
  });
});

describe('seekShot, the first search with no sight cell', () => {
  // Every search of the bot has found a cell, so it never walked to the target from there.
  it.runIf(MAGLEV)('keeps seekShot optimised at the first search with no sight cell', () => {
    const fight = createFight();
    visit(fight, ['walk', 'stand', 'flee', 'kite step', 'kite shot', 'kite search']);
    const { figure, moves } = windowAt(fight, 'kite no cell');
    expect(moves, 'the bot walks to its target').toBe(WINDOW);
    expect(figure, 'median bytes per think in the window').toBeLessThan(THINK_MAGLEV_LIMIT_BYTES);
  });
});

describe('move, the first advance of a second bot', () => {
  // One retreating bot alone has advanced on its target (the deadlock rule); then a second one does.
  it.runIf(MAGLEV)('keeps move optimised when a second bot advances', () => {
    const [first, second] = [createFight(), createFight()];
    for (const fight of [first, second]) visit(fight, ['walk', 'stand', 'kite step', 'kite no cell', 'flee']);
    visit(first, ['advance']);
    visit(second, ['flee']);
    const { figure, moves } = windowAt(second, 'advance', 'retreat');
    expect(moves, 'the bot walks to its target').toBe(WINDOW);
    expect(figure, 'median bytes per think in the window').toBeLessThan(THINK_MAGLEV_LIMIT_BYTES);
  });
});

describe('finisher, the first weak enemy in reach', () => {
  // Quillon flees from the healthy champion 2 at 20 percent health. Champion 3, at 10 percent, was only ever
  // beyond `rangeMax`; then it stands within it, behind the pillar, so it is measured and tested for a shot
  // and is no target: the bot goes on as it did. It stood there in the warm-up too, healthy, so the place is
  // no first for any other function.
  it.runIf(MAGLEV)('keeps finisher optimised at the first weak enemy in reach', () => {
    const fight = createFight();
    const third = ch(fight.state, 3);
    third.alive = true;
    const stand = (x: number, y: number, share: number): void => {
      third.x = x;
      third.y = y;
      third.health = share * third.maxHealth;
    };
    stand(4, 2, 0.95);
    visit(fight, ['flee']);
    stand(9.5, -6, 0.1);
    visit(fight, ['flee']);
    stand(4, 2, 0.1);
    const { figure, moves } = windowAt(fight, 'flee', 'retreat');
    expect(fight.bot.inspect().targetId, 'the weak enemy is no target').toBe(2);
    expect(moves, 'the bot walks to its spawn').toBe(WINDOW);
    expect(figure, 'median bytes per think in the window').toBeLessThan(THINK_MAGLEV_LIMIT_BYTES);
  });
});

describe('think, the first think without an enemy in sight', () => {
  /** The thinks without an enemy: fewer than the 60 of the retreat hold. */
  const UNSEEN = 20;

  interface Hunt extends Fight {
    record: TeamSight;
  }

  /** `createFight` in the round phase, thinking on the record of its team, with champion 2 marked or not. */
  function createHunt(): Hunt {
    const fight = createFight();
    const state = createMatch({ ...configMirror(), roundsToWin: 3 }, arena01, 1, nineKits());
    if (state.match === undefined) throw new Error('the scene needs the match flow');
    state.match.phase = 'round';
    state.match.round = 1;
    for (const dead of [0, 3]) ch(state, dead).alive = false;
    ch(state, 1).cooldowns.fill(100);
    for (const c of state.champions) {
      c.x = 0.5;
      c.y = 0.5;
      // The aim of a champion that stands is copied into its input: two doubles, whole numbers or not.
      c.aimX = 100.5;
      c.aimY = 100.5;
    }
    return { state, bot: fight.bot, record: createTeamSight() };
  }

  function think({ state, bot, record }: Hunt, seen: boolean): ReturnType<Bot['think']> {
    record.champions[2] = seen ? 1 : 0;
    return bot.think(state, record);
  }

  /** The search and the exploration have functions of their own, warm here so that `think` alone meets a first. */
  function warmSearch({ state, record }: Hunt): void {
    const [me, enemy] = [ch(state, 1), ch(state, 2)];
    const grid = buildNavGrid(arena01);
    const sight = createSightScratch();
    const memory = createMemory();
    const out: Vec2 = { x: 0.5, y: 0.5 };
    enemy.x = 3.5;
    enemy.y = 0.1;
    me.x = -3.5;
    me.y = 0.1;
    record.champions[2] = 1;
    observe(memory, state, me, record);
    for (let i = 0; i < 2 * STAY; i++) {
      searchPointInto(out, memory, state, me, grid, sight);
      if (i % 10 === 0) explorePointInto(out, state, me, grid, sight);
    }
  }

  /** The places in order; the bot is in the last one when it loses sight of its enemy. */
  function warm(hunt: Hunt, places: readonly Place[]): void {
    teamSight(hunt.state, 'A', hunt.record);
    warmSearch(hunt);
    // The end of a round, which every match has had before a search this late: no enemy lives and the fog is
    // off, so the bot has no target and rests.
    const enemy = ch(hunt.state, 2);
    enemy.alive = false;
    hunt.record.fog = false;
    for (let i = 0; i < STAY; i++) think(hunt, false);
    enemy.alive = true;
    hunt.record.fog = true;
    for (const at of places) {
      place(hunt, at);
      for (let i = 0; i < STAY; i++) think(hunt, true);
    }
  }

  /** `think` is a method of the bot, so V8 tells its tier: no bytes to read it from. */
  function expectOptimisedUnseen(hunt: Hunt): void {
    expect(isOptimised(hunt.bot.think), 'think is optimised before the change').toBe(true);
    for (let i = 0; i < UNSEEN; i++) {
      const input = think(hunt, false);
      expect(input.moveX !== 0 || input.moveY !== 0, 'the bot walks').toBe(true);
    }
    expect(hunt.bot.inspect().intent, 'the bot has no enemy').toBe('idle');
    expect(isOptimised(hunt.bot.think), 'think is still optimised after it').toBe(true);
  }

  it.runIf(MAGLEV)('keeps think optimised at the first retreat hold', () => {
    const hunt = createHunt();
    warm(hunt, ['walk', 'stand', 'flee']);
    expectOptimisedUnseen(hunt);
  });

  it.runIf(MAGLEV)('keeps think optimised at the first search', () => {
    const hunt = createHunt();
    warm(hunt, ['walk', 'stand', 'kite search']);
    expectOptimisedUnseen(hunt);
  });

  it.runIf(MAGLEV)('keeps think optimised at the first exploration', () => {
    const hunt = createHunt();
    warm(hunt, ['walk', 'stand', 'kite search']);
    // The memory of the enemy runs out, so there is nothing to search for.
    hunt.state.tick += 400;
    expectOptimisedUnseen(hunt);
  });
});

describe('aim, the first cast that starts with a dash', () => {
  // Hargrim winds up a projectile, an area, a melee arc and a shield with a status, as in a match before his
  // first Charge; then he winds up the Charge, whose effect is of a type `aim` has not met.
  it.runIf(MAGLEV)('keeps aim optimised at the first cast of another type', () => {
    const state = createMatch(configMirror(), arena01, 1, nineKits());
    for (const dead of [1, 3]) ch(state, dead).alive = false;
    const [me, enemy] = [ch(state, 0), ch(state, 2)];
    me.x = -4.5;
    me.y = -3.1;
    enemy.x = 4.5;
    enemy.y = -3.1;
    expect(me.championId).toBe('hargrim');
    const bot = createBot(0, 'normal', SEED);
    madeBots.push(bot);
    const cast = (slot: Slot): void => {
      me.cast = { castId: 1, slot, ex: false, windupTicks: 30, windupLeft: 10 };
    };
    for (const slot of ['E', 'M2', 'M1', 'R', 'E', 'M2', 'M1', 'R'] as const) {
      cast(slot);
      for (let i = 0; i < STAY; i++) bot.think(state);
    }
    cast('SPACE');
    for (let i = 0; i < WINDOW; i++) {
      const emptyBefore = heap();
      bases[i] = heap() - emptyBefore;
      const before = heap();
      bot.think(state);
      deltas[i] = heap() - before;
    }
    const figure = median(deltas) - median(bases);
    console.log(`cold branch feedback, the first dash: ${Math.round(figure)} B per think`);
    expect(bot.inspect().intent, 'the bot aims at its target').toBe('engage');
    expect(figure, 'median bytes per think in the window').toBeLessThan(THINK_MAGLEV_LIMIT_BYTES);
  });
});

/** `warm`, never optimised: V8 inlines a function as small as `abilityFor` into the code that calls it, and then it gets none of its own. */
function apart(warm: (call: number) => void): (call: number) => void {
  (new Function('f', '%NeverOptimizeFunction(f)') as (f: unknown) => void)(warm);
  return warm;
}

/** The Quillon of the shipped kits: her M2 and E have an EX variant. */
function quillonOf(state: GameState): { kit: KitDef; me: ChampionState } {
  const kit = state.kits.find((k) => k.id === 'quillon');
  if (kit === undefined) throw new Error('no quillon');
  return { kit, me: ch(state, 1) };
}

describe('exFor, the first EX variant a champion can pay for', () => {
  it.runIf(MAGLEV)('keeps exFor optimised at the first energy for one', () => {
    const { kit, me } = quillonOf(createMatch(configMirror(), arena01, 1, nineKits()));
    const cache = createKitCache();
    refreshKitCache(cache, kit, 'quillon');
    const cues = createCastCues(createKiteScratch());
    me.energy = 100;
    me.energy = 0;
    warmUntilOptimised(exFor, apart((call) => void exFor(cache, call % SLOTS.length, me, cues)));
    me.energy = 25;
    expect(exFor(cache, SLOTS.indexOf('M2'), me, cues), 'the slot casts its EX variant').toBe(true);
    expect(isOptimised(exFor), 'exFor is still optimised after it').toBe(true);
  });
});

describe('abilityFor, the first EX variant', () => {
  it.runIf(MAGLEV)('keeps abilityFor optimised at the first EX variant', () => {
    const { kit } = quillonOf(createMatch(configMirror(), arena01, 1, nineKits()));
    warmUntilOptimised(abilityFor, apart((call) => void abilityFor(kit, SLOTS[call % SLOTS.length] as Slot, false)));
    expect(abilityFor(kit, 'M2', true), 'the variant').toBe(kit.slots.M2.ex);
    expect(isOptimised(abilityFor), 'abilityFor is still optimised after it').toBe(true);
  });
});
