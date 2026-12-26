import { describe, expect, it } from 'vitest';
import { checksum, createMatch, createTeamSight, parseArenaDef, teamSight } from '@claudeline/sim';
import type { ChampionState, GameState, MatchConfig, TeamSight } from '@claudeline/sim';
import meridianJson from '../../../data/arenas/meridian.json';
import { createBot } from '../src/bot';
import type { Bot } from '../src/bot';
import type { Intent } from '../src/intent';
import { configMirror, nineKits } from './helpers';
import { spawnBolt } from './scenes';

/*
 * The heap check of a think at the largest block count: `think(state, sight)` on The Meridian
 * (42 x 28 m, 17 blocks, where the other checks stand on arena01's 30 x 20 m), with the limit of
 * allocation.test.ts in the default tiers, 128 B a think. A think walks the obstacles for its lines
 * of sight, its cells and its paths, so a number that is boxed once an obstacle would show here. It
 * is a file of its own for the reason of fog-allocation.test.ts, whose manner it has: the pins of
 * allocation.test.ts move when that file changes (#290, the comment of vitest.heap.config.ts). It
 * is not in the Maglev project, whose limit was measured on arena01's scenes.
 *
 * Platform gate: like the other allocation tests, native x86 or Apple silicon.
 */
const THINK_ALLOCATION_LIMIT_BYTES = 128;

const meridian = parseArenaDef(meridianJson);

const WARM_UP = 20000;
const WINDOW = 600;
const ROUNDS = 3;
/** The most settle windows read in the default tiers, as in allocation.test.ts. */
const SETTLE_WINDOWS = 20;
const deltas = new Float64Array(WINDOW);
const sorted = new Float64Array(WINDOW);
const bases = new Float64Array(WINDOW);

function heap(): number {
  return process.memoryUsage().heapUsed;
}

function median(values: Float64Array, n: number): number {
  const ordered = sorted.subarray(0, n);
  ordered.set(values.subarray(0, n));
  ordered.sort();
  return ((ordered[Math.floor((n - 1) / 2)] ?? 0) + (ordered[Math.floor(n / 2)] ?? 0)) / 2;
}

function roundedList(figures: readonly number[]): string {
  return figures.map((f) => Math.round(f)).join(', ');
}

function ch(state: GameState, id: number): ChampionState {
  const c = state.champions[id];
  if (c === undefined) throw new Error(`no champion ${id}`);
  return c;
}

function put(state: GameState, id: number, x: number, y: number): void {
  const c = ch(state, id);
  c.x = x;
  c.y = y;
}

interface Scene {
  name: string;
  state: GameState;
  bot: Bot;
  record: TeamSight;
  /** The intent the bot acts on at the end. */
  intent: Intent;
  presses: boolean;
  moves: boolean;
  /** The move every think of the scene makes (the state is frozen, so it does not change), when it is pinned. */
  move?: readonly [number, number];
}

/** Every scene made, kept alive for the whole file, for the reason of `madeScenes` in allocation.test.ts. */
const madeScenes: Scene[] = [];

/** What a scene does to the record `teamSight` wrote, by hand. */
interface Marks {
  /** Enemy champions the record marks whatever the arena hides. */
  seen?: readonly number[];
  /** Enemy champions the record does not mark. */
  hidden?: readonly number[];
  /** Projectiles (by index) the record does not mark. */
  hiddenProjectiles?: readonly number[];
  /** `fog` of the record, true by default. */
  fog?: boolean;
}

/**
 * A frozen mirror match on The Meridian in its round phase (so the fog applies), nothing steps: the bot
 * is `id` on a normal tier with seed 5. Champions 0, 1 and 3 are dead unless the scene needs them,
 * as in allocation.test.ts. The record is the one `teamSight` writes for the bot's team, then the
 * scene's hand edits.
 */
function scene(
  name: string,
  id: number,
  intent: Intent,
  presses: boolean,
  moves: boolean,
  arrange: (state: GameState, bot: Bot, record: TeamSight) => void,
  marks: Marks = { seen: [2] },
  move?: readonly [number, number],
  config: MatchConfig = { ...configMirror(), roundsToWin: 3 },
): Scene {
  const state = createMatch(config, meridian, 1, nineKits());
  if (state.match === undefined) throw new Error('the scenes need the match flow');
  state.match.phase = 'round';
  state.match.round = 1;
  for (const dead of [0, 1, 2, 3]) if (dead !== id && dead !== 2) ch(state, dead).alive = false;
  const bot = createBot(id, 'normal', 5);
  const record = createTeamSight();
  const team = ch(state, id).team;
  const write = (): void => {
    teamSight(state, team, record);
    for (const c of marks.seen ?? []) record.champions[c] = 1;
    for (const c of marks.hidden ?? []) record.champions[c] = 0;
    for (const p of marks.hiddenProjectiles ?? []) record.projectiles[p] = 0;
    if (marks.fog === false) {
      record.fog = false;
      record.champions.fill(0);
      record.projectiles.fill(0);
      record.areas.fill(0);
    }
  };
  arrange(state, bot, record);
  write();
  const made: Scene = { name, state, bot, record, intent, presses, moves, ...(move !== undefined ? { move } : {}) };
  madeScenes.push(made);
  return made;
}

/** Thinks until the reaction delay has passed, so the bot acts on what it decided. */
function settle(bot: Bot, state: GameState, record: TeamSight, team: 'A' | 'B'): void {
  for (let i = 0; i < 20; i++) {
    teamSight(state, team, record);
    record.champions[2] = 1;
    bot.think(state, record);
  }
}


function buildScenes(): Scene[] {
  return [
    // A press on a clear lane south of the divider and the barrels.
    scene('press, enemy marked', 1, 'engage', true, false, (state) => {
      put(state, 1, -4, -3);
      put(state, 2, 4, -3);
      ch(state, 1).energy = 60;
    }),
    // A path follow across the whole arena, 32 m from spawn to spawn.
    scene('path follow, enemy marked', 0, 'engage', false, true, (state) => {
      put(state, 0, -16, 2);
      put(state, 2, 16, 2);
    }),
    // A kite with the divider between: the scan for a sight cell and the path to it.
    scene('kite, no clear shot, enemy marked', 1, 'kite', false, true, (state, bot, record) => {
      put(state, 1, -3.5, -4);
      put(state, 2, -0.5, -4);
      settle(bot, state, record, 'A');
      put(state, 1, -3.5, 0);
      put(state, 2, 3.5, 0);
      settle(bot, state, record, 'A');
    }),
    scene('retreat, enemy marked', 1, 'retreat', false, true, (state) => {
      put(state, 1, -4, -3);
      put(state, 2, 16, 2);
      ch(state, 1).health = 0.2 * ch(state, 1).maxHealth;
    }),
    scene('deadlock advance, enemy marked', 1, 'retreat', false, true, (state) => {
      put(state, 1, -10, -2);
      put(state, 2, 10, 2);
      ch(state, 1).health = 0.2 * ch(state, 1).maxHealth;
    }),
    // Two marked bolts and one the record does not mark, as in fog-allocation.test.ts.
    scene(
      'dodge, two bolts marked and one not',
      1,
      'engage',
      false,
      true,
      (state) => {
        put(state, 1, -4, -3);
        put(state, 2, 4, -3);
        ch(state, 1).cooldowns.fill(100);
        spawnBolt(state, { from: [3, -3], dir: [-1, 0] });
        spawnBolt(state, { from: [-7, 0], dir: [1, -1] });
        spawnBolt(state, { from: [-4, 5], dir: [0, -1] });
      },
      { seen: [2], hiddenProjectiles: [2] },
    ),
    // Nothing marked, nothing remembered: the bot explores, reading the grid of the whole arena.
    scene(
      'explore, nothing marked, nothing remembered',
      1,
      'idle',
      false,
      true,
      (state, bot, record) => {
        put(state, 1, -4, -3);
        put(state, 2, -1, -3);
        for (let i = 0; i < 2; i++) {
          teamSight(state, 'A', record);
          record.champions[2] = 0;
          bot.think(state, record);
        }
        state.tick = 400;
      },
      { hidden: [2] },
    ),
    // The enemy was seen beside the divider and is remembered: a search toward the last seen place.
    scene(
      'search, enemy remembered',
      1,
      'idle',
      false,
      true,
      (state, bot, record) => {
        put(state, 1, -4, 0);
        put(state, 2, 4, 0);
        settle(bot, state, record, 'A');
        put(state, 2, 16, 6);
      },
      { hidden: [2] },
    ),
  ];
}

describe('think allocation on the largest block count', () => {
  it('plays 17 blocks', () => {
    expect(meridian.obstacles).toHaveLength(17);
  });

  it('allocates under the limit per think in every scene on meridian', { timeout: 20_000 }, () => {
    const thinkLimit = THINK_ALLOCATION_LIMIT_BYTES;
    const scenes = buildScenes();
    const lines: string[] = [];
    const checksums = scenes.map((s) => checksum(s.state));
    const marksOf = (r: TeamSight): string =>
      JSON.stringify([r.fog, [...r.champions], [...r.projectiles], [...r.areas]]);
    const records = scenes.map((s) => marksOf(s.record));
    const failures: string[] = [];

    for (const s of scenes) {
      for (let i = 0; i < WARM_UP; i++) s.bot.think(s.state, s.record);
      let best = Infinity;
      let presses = 0;
      let moves = 0;
      let onPinnedMove = 0;
      const pinnedX = s.move === undefined ? 0 : s.move[0];
      const pinnedY = s.move === undefined ? 0 : s.move[1];
      const figures: number[] = [];
      // The settle of the default tiers (the measured loop twice, word for word, as in
      // allocation.test.ts): windows read like a round until one is under the limit.
      const settleFigures: number[] = [];
      for (let w = 0; w < SETTLE_WINDOWS; w++) {
        for (let i = 0; i < WINDOW; i++) {
          const emptyBefore = heap();
          bases[i] = heap() - emptyBefore;
          const before = heap();
          const input = s.bot.think(s.state, s.record);
          const after = heap();
          deltas[i] = after - before;
          if (input.buttons !== 0) presses++;
          if (input.moveX !== 0 || input.moveY !== 0) moves++;
          if (input.moveX === pinnedX && input.moveY === pinnedY) onPinnedMove++;
        }
        const figure = median(deltas, WINDOW) - median(bases, WINDOW);
        settleFigures.push(figure);
        if (figure < thinkLimit) break;
      }
      for (let round = 0; round < ROUNDS; round++) {
        for (let i = 0; i < WINDOW; i++) {
          const emptyBefore = heap();
          bases[i] = heap() - emptyBefore;
          const before = heap();
          const input = s.bot.think(s.state, s.record);
          const after = heap();
          deltas[i] = after - before;
          if (input.buttons !== 0) presses++;
          if (input.moveX !== 0 || input.moveY !== 0) moves++;
          if (input.moveX === pinnedX && input.moveY === pinnedY) onPinnedMove++;
        }
        const figure = median(deltas, WINDOW) - median(bases, WINDOW);
        figures.push(figure);
        best = Math.min(best, figure);
        lines.push(`${s.name} round ${round + 1}: ${Math.round(figure)} B per think`);
      }
      const series = settleFigures.length > 0 ? `settle ${roundedList(settleFigures)}; ` : '';
      console.log(`meridian think allocation, ${s.name}: ${series}${roundedList(figures)} B per think`);
      if (!(best < thinkLimit)) failures.push(`${s.name}: lowest round ${Math.round(best)} B, ${roundedList(figures)}`);
      // The scene is live: the bot acts on the intent the scene is built for.
      const read = (settleFigures.length + ROUNDS) * WINDOW;
      expect(s.bot.inspect().intent, s.name).toBe(s.intent);
      if (s.presses) expect(presses, `${s.name} presses`).toBe(read);
      else expect(presses, `${s.name} presses`).toBe(0);
      if (s.moves) expect(moves, `${s.name} moves`).toBe(read);
      else expect(moves, `${s.name} moves`).toBe(0);
      // A pinned move is the move of every think read: the scene is frozen, so it is the same on each.
      if (s.move !== undefined) expect(onPinnedMove, `${s.name} makes the move ${s.move.join(',')}`).toBe(read);
    }

    expect(failures, `scenes whose lowest round is at or over ${thinkLimit} B per think; ${lines.join('; ')}`).toEqual([]);
    // think never mutates the state, and a record is read, never written.
    scenes.forEach((s, i) => expect(checksum(s.state), s.name).toBe(checksums[i]));
    scenes.forEach((s, i) => expect(marksOf(s.record), `${s.name}: the record`).toBe(records[i]));
  });

  // The retreat hold (#460, bots.md, Fog of war: the exploration) lasts `RETREAT_HOLD_TICKS` (60) thinks after a
  // retreat, so a scene that is read for 600 thinks a window would measure the search the hold ends in. This
  // one re-arms it: the bot retreats from the enemy the record marks for 20 thinks (the reaction delay is
  // 15, so the hold is set), the record then hides the enemy for 60, and only the thinks 10 to 49 of those
  // are read, after the follower has been made and planned (that think allocates by design, and so does the
  // first think after a sighting). The enemy is remembered east and the spawn is west, so a think that walks
  // west is a think of the hold, and a search would walk east. A hold that made a follower on every think
  // (`follower = createFollower()`) reads far over the limits.
});
