import { describe, expect, it } from 'vitest';
import { createMatch, createTeamSight, lineOfSight, teamSight } from '@claudeline/sim';
import type { ChampionState, GameState, ProjectileState } from '@claudeline/sim';
import { AIM_ERROR_HOLD, createBot } from '../src/bot';
import type { Bot } from '../src/bot';
import { segmentClear } from '../src/geometry';
import { TIERS } from '../src/difficulty';
import { buildNavGrid } from '../src/grid';
import type { Vec2 } from '../src/grid';
import { cellFree } from '../src/kite';
import { createRng } from '../src/rng';
import { steerTowardInto } from '../src/steer';
import type { MoveCommand } from '../src/steer';
import { arena01, configMirror, nineKits } from './helpers';
import { spawnBolt } from './scenes';

/*
 * The first time `dodgeInto` meets a case (#346, slice 2 of #303). `dodgeInto` is hot from the first
 * tick, so V8 compiles it in Maglev before a projectile has ever reached most of it, and an operation
 * that has not run has no type feedback: the first think that reaches it deoptimizes the function,
 * and it runs in baseline code, which boxes the doubles of the threat scan, for hundreds of thinks.
 * Three such cases were found: a projectile that has hit a champion already (the load behind
 * `hitIds[k]`), the first coin that is a yes (`best < 0` in the pick) and the first time two threats
 * have a yes (`sweep < bestSweep`). The browser match (docs/architecture/bots.md, "The drops of #303,
 * measured (#318)") dropped on the `hitIds` load and on `best < 0`; the two-yes compare is pinned in
 * Node only. Two are pinned here. The first yes coin is not: the sidestep behind its compare has
 * operations of its own that no think has run, in Node's Maglev, so a pin of it reads a deopt with the
 * compare fixed too; the Chromium trace of the match is what shows it (bots.md).
 *
 * Each pin warms the bot up on a scene that never reaches its case, changes the scene to reach it,
 * and reads the window after the change (the shape of the -0 pins of allocation.test.ts): a function
 * that deoptimizes at the change is in a lower tier for the window, so the median of a think in it
 * must be under the limit of Maglev alone. It is a file of its own, as fog-allocation.test.ts is: V8
 * keeps the type feedback per function and shares it by every bot of a process, so a scene of
 * allocation.test.ts that reaches a case warms it for every pin after it. Here no pin reaches the
 * case of another (pin 1 never has a bolt that has hit, pin 2 never has two yes coins at once), and
 * each is red on its own (`-t`) against the code before the change.
 *
 * A third pin is of the same kind for the search of #439 (`searchPointInto`): the first time it drops
 * a place that the team sees empty. See the head of that pin.
 *
 * Maglev alone only (Node 26.7, the `bots-heap-maglev` project of vitest.heap.config.ts).
 */
const THINK_MAGLEV_LIMIT_BYTES = 8;
const MAGLEV = process.env['BOTS_HEAP_TIER'] === 'maglev';

const WARM_UP = 20000;
/**
 * The thinks of the one window read after the change. A deopt of a first-time case leaves the function
 * in a lower tier for 300 to 1200 thinks in Node's Maglev (the window of 300 reads 416 to 848 B on the
 * code before the change, and a second window of 600 already reads 0), so the window is the first
 * thinks after it.
 */
const WINDOW = 300;
/** A new projectile id (so a new coin) every this many thinks: the reaction delay of a normal bot is 8. */
const RENUMBER_EVERY = 9;
/** The seed of the bot, the one of the dodge scene of allocation.test.ts. */
const SEED = 5;
/** Thinks of fighting from every side before the search of pin 3: the order of a match's first round. */
const FIGHT_THINKS = 6000;

const deltas = new Float64Array(WINDOW);
/** The move of every think of the window, for the model of the coins (`expectTwoYesCoinsReached`). */
const moveXs = new Float64Array(WINDOW);
const moveYs = new Float64Array(WINDOW);
const bases = new Float64Array(WINDOW);
const sorted = new Float64Array(WINDOW);

function heap(): number {
  return process.memoryUsage().heapUsed;
}

function median(values: Float64Array, n: number): number {
  const ordered = sorted.subarray(0, n);
  ordered.set(values.subarray(0, n));
  ordered.sort();
  return ((ordered[Math.floor((n - 1) / 2)] ?? 0) + (ordered[Math.floor(n / 2)] ?? 0)) / 2;
}

function ch(state: GameState, id: number): ChampionState {
  const c = state.champions[id];
  if (c === undefined) throw new Error(`no champion ${id}`);
  return c;
}

/** Every bot made, kept alive for the whole file, for the reason of `madeScenes` in allocation.test.ts. */
const madeBots: Bot[] = [];

interface Scene {
  state: GameState;
  bot: Bot;
  /** Bolt A: along the lane from the east, hits the bot in sweep 19 if it stands still. */
  boltA: ProjectileState;
  /** Bolt B: a diagonal that hits in sweep 11, a bolt of the bot's own team until `activateBoltB`. */
  boltB: ProjectileState;
  /** The team B has when it is a threat. */
  enemyTeam: ProjectileState['team'];
  nextId: number;
}

/**
 * The pins give a bolt a new id and bolt B becomes a threat, which the sim never does, and V8 tracks a
 * field that is never written again as constant: the first write of a new value would deoptimize every
 * function that loads it ("dependent field type constness changed"), a deopt of the test and not of
 * the code under test. A write of two values makes each field of the projectile map mutable before
 * any code is compiled (`allocation.test.ts` does the same by renumbering during its warm-up).
 */
function makeMutable(bolt: ProjectileState): void {
  const { id, team } = bolt;
  bolt.id = id + 1;
  bolt.id = id;
  bolt.team = team === 'A' ? 'B' : 'A';
  bolt.team = team;
}

/**
 * Quillon (champion 1) at (-4, -3) with every slot on cooldown, so she stands and presses nothing,
 * 8 m from the enemy Hargrim, and bolt A of that Hargrim's team flying at her. Bolt B is there too,
 * of her own team, so that nothing is made or shaped at the change that brings it in. The state is
 * frozen.
 */
function makeScene(seed: number): Scene {
  const state = createMatch(configMirror(), arena01, 1, nineKits());
  for (const dead of [0, 3]) ch(state, dead).alive = false;
  const me = ch(state, 1);
  me.x = -4;
  me.y = -3;
  me.cooldowns.fill(100);
  const enemy = ch(state, 2);
  enemy.x = 4;
  enemy.y = -3;
  const boltA = spawnBolt(state, { from: [3, -3], dir: [-1, 0] });
  const boltB = spawnBolt(state, { from: [-7, 0], dir: [1, -1] });
  const enemyTeam = boltB.team;
  makeMutable(boltA);
  makeMutable(boltB);
  boltB.team = me.team;
  const bot = createBot(1, 'normal', seed);
  madeBots.push(bot);
  return { state, bot, boltA, boltB, enemyTeam, nextId: 5000 };
}

/** Bolt B becomes a threat. */
function activateBoltB(scene: Scene): void {
  scene.boltB.team = scene.enemyTeam;
}

/**
 * The sidestep calls `cellFree`, `segmentClear` and `steerTowardInto`, which a bot that stands still
 * has never called: in a match they have run long before (the kite, the path follower), so what a
 * pin measures is `dodgeInto` and not those three climbing the tiers from cold. They are called here
 * on the arena of the scene, over points that are free, blocked and outside the boundary, the way
 * the move code calls them, with the shapes the sidestep passes (a champion and a point) and with
 * fractions, as the points of a sidestep have (a whole-number point would give them integer feedback).
 */
function warmHelpers(scene: Scene): void {
  const grid = buildNavGrid(arena01);
  const me = ch(scene.state, 1);
  const out: MoveCommand = { moveX: 0, moveY: 0 };
  const to: Vec2 = { x: 0.5, y: 0.5 };
  for (let i = 0; i < 6000; i++) {
    to.x = -14.37 + (i % 29) * 0.973;
    to.y = -9.21 + (Math.floor(i / 29) % 19) * 0.941;
    cellFree(grid, to);
    segmentClear(grid, me, to);
    steerTowardInto(out, me, to);
  }
}

/** Gives each bolt a new id, so the bot starts its reaction over and draws a new coin on each. */
function renumber(scene: Scene): void {
  for (let k = 0; k < scene.state.projectiles.length; k++) {
    (scene.state.projectiles[k] as ProjectileState).id = scene.nextId++;
  }
}

/**
 * Thinks `WARM_UP` times in the scene as built (the bolts get a new id every `RENUMBER_EVERY` thinks,
 * so coins are drawn and some are a yes), calls `change`, and returns the median bytes a think of the
 * `WINDOW` thinks after it, less the empty pair, with the number of thinks that moved the bot (a dodge).
 */
function windowAfter(scene: Scene, change: () => void): { figure: number; moves: number } {
  const { bot, state } = scene;
  warmHelpers(scene);
  for (let i = 0; i < WARM_UP; i++) {
    if (i % RENUMBER_EVERY === 0) renumber(scene);
    bot.think(state);
  }
  change();
  let moves = 0;
  for (let i = 0; i < WINDOW; i++) {
    if (i % RENUMBER_EVERY === 0) renumber(scene);
    const emptyBefore = heap();
    bases[i] = heap() - emptyBefore;
    const before = heap();
    const input = bot.think(state);
    deltas[i] = heap() - before;
    moveXs[i] = input.moveX;
    moveYs[i] = input.moveY;
    if (input.moveX !== 0 || input.moveY !== 0) moves++;
  }
  return { figure: median(deltas, WINDOW) - median(bases, WINDOW), moves };
}

/**
 * Pin 1 reaches its case: on some think of the window both bolts have a yes coin. The coins are draws
 * of the bot's own generator (mulberry32 of the seed, rng.ts), so the test draws the same stream. A
 * bot acts on what it decided `delay` thinks ago and idles until then, so the aim and the dodge run
 * from think `delay` on: the aim error draw is the first draw, and one more every `AIM_ERROR_HOLD`
 * thinks; the coin of bolt A is drawn on the think a block of `RENUMBER_EVERY` thinks reaches the
 * reaction delay (the block must have started once the bot acts), and in the window the coin of bolt
 * B follows it; a yes is a draw under the tier's chance. The pick is the threat that hits first among
 * the yes coins, which is B (sweep 11) whenever its coin is a yes and A (sweep 19) when only its own
 * is, and the sidestep tells the two apart: A flies along x, so the step is along y, and B's is a
 * diagonal. A scene that does not reach the case moves the bot on other thinks, or to the other side,
 * than the draws say, and the pick of each think is compared with the draw's.
 */
function expectTwoYesCoinsReached(): void {
  const { dodgeChance, castDelay, delay } = TIERS.normal;
  const rng = createRng(SEED);
  const expected: number[] = [];
  let both = 0;
  for (let t = delay; t < WARM_UP + WINDOW; t++) {
    if ((t - delay) % AIM_ERROR_HOLD === 0) rng.next();
    const inWindow = t >= WARM_UP;
    const j = inWindow ? t - WARM_UP : t;
    const drawn = j % RENUMBER_EVERY === castDelay && t - castDelay >= delay;
    const a = drawn && rng.next() < dodgeChance;
    const b = drawn && inWindow && rng.next() < dodgeChance;
    if (!inWindow) continue;
    if (a && b) both++;
    expected.push(b ? 2 : a ? 1 : 0);
  }
  const observed = Array.from(moveXs, (x, i) => {
    if (x === 0 && moveYs[i] === 0) return 0;
    return x === 0 ? 1 : 2;
  });
  expect(observed, 'the pick of each think of the window (0 none, 1 bolt A, 2 bolt B), as the coins say').toEqual(
    expected,
  );
  expect(both, 'blocks of the window where both coins are a yes').toBeGreaterThan(0);
}

function expectClean(name: string, figure: number): void {
  console.log(`dodge feedback, ${name}: ${Math.round(figure)} B per think`);
  expect(figure, `${name}: median bytes per think in the window after the change`).toBeLessThan(
    THINK_MAGLEV_LIMIT_BYTES,
  );
}

describe('dodgeInto, the first time it meets a case', () => {
  it.runIf(MAGLEV)('runs on Node 26 (V8 14) with the Maglev-only flags of the config', () => {
    const v8Major = Number.parseInt(process.versions.v8.split('.')[0] ?? '0', 10);
    const wanted = ['--maglev', '--no-turbofan', '--no-concurrent-recompilation', '--no-use-osr'];
    const missing = wanted.filter((flag) => !process.execArgv.includes(flag));
    const problem = `the Maglev heap check needs Node 26 (V8 14.6) and ${wanted.join(' ')}: found V8 ${process.versions.v8}, missing ${missing.join(' ') || 'nothing'}`;
    expect(v8Major >= 14 && missing.length === 0, problem).toBe(true);
  });

  // Pin 1: the first time two threats both have a yes. Warmed on one bolt with a new id every nine
  // thinks, so coins are drawn and some are a yes, but only one threat is ever picked from; then bolt
  // B joins, and the thinks where both coins are a yes compare their sweeps (`sweep < bestSweep`),
  // which had no feedback.
  it.runIf(MAGLEV)('keeps dodgeInto optimised when two threats both have a yes', () => {
    const scene = makeScene(SEED);
    const { figure, moves } = windowAfter(scene, () => {
      activateBoltB(scene);
    });
    expect(moves, 'thinks that moved the bot after the change').toBeGreaterThan(0);
    expectTwoYesCoinsReached();
    expectClean('two yes coins', figure);
  });

  // Pin 2: a bolt that has hit a champion already, which is not the bot. Warmed on bolts that have hit
  // nobody, so the loop over `hitIds` never ran its body; then A has hit champion 0 (dead, and not
  // the bot), still a threat to her. The keyed load of `hitIds[k]` had no feedback.
  it.runIf(MAGLEV)('keeps dodgeInto optimised when a bolt has hit a champion already', () => {
    const scene = makeScene(SEED);
    const { figure, moves } = windowAfter(scene, () => {
      scene.boltA.hitIds.push(0);
    });
    expect(scene.boltA.hitIds, 'bolt A has hit champion 0').toEqual([0]);
    expect(moves, 'thinks that moved the bot after the change: A is still a threat').toBeGreaterThan(0);
    expectClean('a bolt that has hit', figure);
  });

  // Pin 3: the first drop of a place (#439). `searchPointInto` writes the entry of every candidate, with its
  // own value when the place is kept, so that the store has feedback before the first place that is seen
  // empty. A store inside the branch of the drop has none, and the first drop, which a match has some time
  // after the bots compile (the search starts with the first round), deoptimizes `searchPointInto`
  // ("Insufficient type feedback for generic keyed access") and the bot runs in baseline code for
  // hundreds of thinks: 336 B a think on the window with the store in the branch, 0 with it as built. The
  // bot is warmed on fights from every side (as every match has them before the first search under fog,
  // so the line-of-sight test has met every direction), then on a search for two places that it does not
  // see, and then moves to where it sees the nearer one with nobody there: it drops it and goes on to
  // the other. The search goes on through the window, so no path that the warm-up did not run (the idle
  // stand) is in the figure. (The warm-up of the search itself deoptimizes `think`, `decide`,
  // `segmentClear` and `lineOfSight` once each, as the first search after a compile does; it is not
  // what the pin reads.)
  it.runIf(MAGLEV)('keeps searchPointInto optimised at the first place it drops', () => {
    const state = createMatch({ ...configMirror(), roundsToWin: 3 }, arena01, 1, nineKits());
    const match = state.match;
    if (match === undefined) throw new Error('the scene needs the match flow');
    match.phase = 'round';
    match.round = 1;
    ch(state, 0).alive = false;
    const me = ch(state, 1);
    const near = ch(state, 2);
    const far = ch(state, 3);
    const bot = createBot(1, 'normal', SEED);
    madeBots.push(bot);
    const record = createTeamSight();
    const marks = (seen: boolean): void => {
      teamSight(state, 'A', record);
      record.champions[2] = seen ? 1 : 0;
      record.champions[3] = seen ? 1 : 0;
    };
    // Fights from every side, with a spread of positions that is the same on every run.
    let word = 12345;
    const unit = (): number => {
      word = (Math.imul(word, 1664525) + 1013904223) >>> 0;
      return word / 4294967296;
    };
    for (let i = 0; i < FIGHT_THINKS; i++) {
      if (i % 10 === 0) {
        for (const c of [me, near, far]) {
          c.x = (unit() - 0.5) * 24;
          c.y = (unit() - 0.5) * 16;
        }
      }
      marks(true);
      bot.think(state, record);
    }
    // The bot at (-4, 0) sees both places and then loses them: (4, 0) behind the pillar, and (10, 0) behind the
    // pillar and the wall at (8, 0). From (0, 3) the line to (4, 0) is clear, and (10, 0) is still hidden.
    me.x = -4;
    me.y = 0;
    near.x = 4;
    near.y = 0;
    far.x = 10;
    far.y = 0;
    marks(true);
    for (let i = 0; i < 30; i++) bot.think(state, record);
    const place = { x: 4, y: 0 };
    const other = { x: 10, y: 0 };
    expect(lineOfSight(state, me, place), 'from (-4, 0) the nearer place is hidden').toBe(false);
    expect(lineOfSight(state, me, other), 'from (-4, 0) the farther place is hidden').toBe(false);
    near.x = 12;
    near.y = 6;
    far.x = 12;
    far.y = -6;
    marks(false);
    for (let i = 0; i < WARM_UP; i++) bot.think(state, record);
    me.x = 0;
    me.y = 3;
    expect(lineOfSight(state, me, place), 'from (0, 3) the nearer place is seen, empty').toBe(true);
    expect(lineOfSight(state, me, other), 'from (0, 3) the farther place is hidden').toBe(false);
    let walking = 0;
    for (let i = 0; i < WINDOW; i++) {
      const emptyBefore = heap();
      bases[i] = heap() - emptyBefore;
      const before = heap();
      const input = bot.think(state, record);
      deltas[i] = heap() - before;
      if (input.moveX !== 0 || input.moveY !== 0) walking++;
    }
    expect(walking, 'thinks that walk: the search goes on to the other place').toBe(WINDOW);
    expectClean('the first dropped place', median(deltas, WINDOW) - median(bases, WINDOW));
  });
});
