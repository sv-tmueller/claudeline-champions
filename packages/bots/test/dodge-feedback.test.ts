import { describe, expect, it } from 'vitest';
import { createMatch } from '@claudeline/sim';
import type { ChampionState, GameState, ProjectileState } from '@claudeline/sim';
import { createBot } from '../src/bot';
import type { Bot } from '../src/bot';
import { arena01, configMirror, nineKits } from './helpers';
import { spawnBolt } from './scenes';

/*
 * The first time `dodgeInto` meets a case (#346, slice 2 of #303). `dodgeInto` is hot from the first
 * tick, so V8 compiles it in Maglev before a projectile has ever reached most of it, and an operation
 * that has not run has no type feedback: the first think that reaches it deoptimizes the function,
 * and it runs in baseline code, which boxes the doubles of the threat scan, for about 1200 thinks.
 * Three such cases were measured in a browser match (docs/architecture/bots.md, "The drops of #303,
 * measured (#318)"): a projectile that has hit a champion already (the load behind `hitIds.length`),
 * and the first coin that is a yes and the first time two threats have a yes (the two compares of
 * the pick).
 *
 * Each pin warms the bot up on a scene that never reaches its case, changes the scene to reach it,
 * and reads the two windows after the change (the shape of the -0 pins of allocation.test.ts): a
 * function that deoptimizes at the change is in a lower tier for both windows, so the lower of the two
 * must be under the limit of Maglev alone. It is a file of its own, as fog-allocation.test.ts is: V8
 * keeps the type feedback per function and shares it by every bot of a process, so a scene of
 * allocation.test.ts that reaches a case warms it for every pin after it. Here no pin reaches the
 * case of another: pin 1 never draws a yes, pin 2 never has two yes at once, pin 3 never has a bolt
 * that has hit; each is also red on its own (`-t`) against the code before the change.
 *
 * Maglev alone only (Node 26.7, the `bots-heap-maglev` project of vitest.heap.config.ts): the default
 * tiers are compared in allocation.test.ts.
 */
const THINK_MAGLEV_LIMIT_BYTES = 8;
const MAGLEV = process.env['BOTS_HEAP_TIER'] === 'maglev';

const WARM_UP = 20000;
const WINDOW = 600;
/** A new projectile id (so a new coin) every this many thinks: the reaction delay of a normal bot is 8. */
const RENUMBER_EVERY = 9;
/** The seed whose first coin for the bolt of `arrange` is a no (the dodge scene of allocation.test.ts uses it). */
const SEED_FIRST_COIN_NO = 5;

const deltas = new Float64Array(WINDOW);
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
  nextId: number;
}

/**
 * Quillon (champion 1) at (-4, -3) with every slot on cooldown, so she stands and presses nothing,
 * 8 m from the enemy Hargrim, and bolt A of that Hargrim's team flying at her. The state is frozen.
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
  const bot = createBot(1, 'normal', seed);
  madeBots.push(bot);
  return { state, bot, boltA, nextId: 5000 };
}

/** A bolt B that also hits her: from (-7, 0) on a diagonal, hits in sweep 11. */
function addBoltB(scene: Scene): ProjectileState {
  return spawnBolt(scene.state, { from: [-7, 0], dir: [1, -1] });
}

/** Gives each bolt a new id, so the bot starts its reaction over and draws a new coin on each. */
function renumber(scene: Scene): void {
  for (let k = 0; k < scene.state.projectiles.length; k++) {
    (scene.state.projectiles[k] as ProjectileState).id = scene.nextId++;
  }
}

/**
 * Thinks `WARM_UP` times in the scene as built (`renumbering` says whether the bolts get a new id
 * every `RENUMBER_EVERY` thinks), calls `change`, and returns the median bytes a think of each of the
 * two windows after it, less the empty pair, with the number of thinks that moved the bot (a dodge).
 */
function windowsAfter(
  scene: Scene,
  renumberingBefore: boolean,
  change: () => void,
  window = WINDOW,
  rounds = 2,
): { figures: number[]; moves: number } {
  const { bot, state } = scene;
  for (let i = 0; i < WARM_UP; i++) {
    if (renumberingBefore && i % RENUMBER_EVERY === 0) renumber(scene);
    bot.think(state);
  }
  change();
  const figures: number[] = [];
  let moves = 0;
  for (let round = 0; round < rounds; round++) {
    for (let i = 0; i < window; i++) {
      if (i % RENUMBER_EVERY === 0) renumber(scene);
      const emptyBefore = heap();
      bases[i] = heap() - emptyBefore;
      const before = heap();
      const input = bot.think(state);
      deltas[i] = heap() - before;
      if (input.moveX !== 0 || input.moveY !== 0) moves++;
    }
    figures.push(median(deltas, window) - median(bases, window));
  }
  return { figures, moves };
}

function expectClean(name: string, figures: readonly number[]): void {
  console.log(`dodge feedback, ${name}: ${figures.map((f) => Math.round(f)).join(', ')} B per think`);
  expect(
    Math.min(...figures),
    `${name}: lowest of the two windows after the change, median bytes per think: ${figures.map(Math.round).join(', ')}`,
  ).toBeLessThan(THINK_MAGLEV_LIMIT_BYTES);
}

describe('dodgeInto, the first time it meets a case', () => {
  it.runIf(MAGLEV)('runs on Node 26 (V8 14) with the Maglev-only flags of the config', () => {
    const v8Major = Number.parseInt(process.versions.v8.split('.')[0] ?? '0', 10);
    const wanted = ['--maglev', '--no-turbofan', '--no-concurrent-recompilation', '--no-use-osr'];
    const missing = wanted.filter((flag) => !process.execArgv.includes(flag));
    const problem = `the Maglev heap check needs Node 26 (V8 14.6) and ${wanted.join(' ')}: found V8 ${process.versions.v8}, missing ${missing.join(' ') || 'nothing'}`;
    expect(v8Major >= 14 && missing.length === 0, problem).toBe(true);
  });

  // Pin 1: the first coin that is a yes. Warmed on a bolt that keeps one id, so its one coin is a no
  // (seed 5) and `best` stays -1 on every think; then the bolt gets a new id every nine thinks, and a
  // coin in two is a yes. The compare of the pick (`best < 0`) and the sidestep behind it had no
  // feedback: the first yes deoptimized `dodgeInto` at the compare.
  it.runIf(MAGLEV)('keeps dodgeInto optimised at the first coin that is a yes', () => {
    const scene = makeScene(SEED_FIRST_COIN_NO);
    const { figures, moves } = windowsAfter(scene, false, () => {});
    expect(moves, 'thinks that moved the bot after the change').toBeGreaterThan(0);
    expectClean('the first yes coin', figures);
  });

  // Pin 2: the first time two threats both have a yes. Warmed on one bolt with a new id every nine
  // thinks, so coins are drawn and some are a yes, but only one threat is ever picked from; then bolt
  // B joins, and the thinks where both coins are a yes compare their sweeps (`sweep < bestSweep`),
  // which had no feedback.
  it.runIf(MAGLEV)('keeps dodgeInto optimised when two threats both have a yes', () => {
    const scene = makeScene(SEED_FIRST_COIN_NO);
    const { figures, moves } = windowsAfter(scene, true, () => {
      addBoltB(scene);
    });
    expect(moves, 'thinks that moved the bot after the change').toBeGreaterThan(0);
    expectClean('two yes coins', figures);
  });

  // Pin 3: a bolt that has hit a champion already, which is not the bot. Warmed on bolts that have hit
  // nobody, so the loop over `hitIds` never ran its body; then A has hit champion 0 (dead, and not
  // the bot), still a threat to her. The keyed load of `hitIds[k]` had no feedback. This deopt
  // recovers sooner than the other two (the first window of 600 thinks reads 208 B and the second 0
  // on the code before the change), so the pin reads one window of 300 thinks.
  it.runIf(MAGLEV)('keeps dodgeInto optimised when a bolt has hit a champion already', () => {
    const scene = makeScene(SEED_FIRST_COIN_NO);
    const { figures, moves } = windowsAfter(scene, true, () => {
      scene.boltA.hitIds.push(0);
    }, 300, 1);
    expect(scene.boltA.hitIds, 'bolt A has hit champion 0').toEqual([0]);
    expect(moves, 'thinks that moved the bot after the change: A is still a threat').toBeGreaterThan(0);
    expectClean('a bolt that has hit', figures);
  });
});
