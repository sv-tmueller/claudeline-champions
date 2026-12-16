import { describe, expect, it } from 'vitest';
import { RECOVERABLE_PERCENT, SLOTS, TICK_RATE, checksum, createMatch, createTeamSight, teamSight } from '@claudeline/sim';
import type { ChampionState, GameState, MatchConfig, TeamSight } from '@claudeline/sim';
import { RETREAT_HOLD_TICKS, createBot } from '../src/bot';
import type { Bot } from '../src/bot';
import { hypot2 } from '../src/hypot';
import type { Intent } from '../src/intent';
import { PROJECT_TICKS } from '../src/memory';
import { arena01, configLumeth, configMirror, nineKits, oracleBlocked } from './helpers';
import { spawnBolt } from './scenes';

/*
 * The heap check of a think with a sight record (fog of war F5a, docs/architecture/bots.md,
 * Allocation): `think(state, sight)` allocates nothing, with a record that marks the enemies, one
 * that marks none, one with `fog` off, and bolts the record marks and does not mark. It is a file of
 * its own because the pins of allocation.test.ts moved when that file changed (#290, the comment of
 * vitest.heap.config.ts), as vision-allocation-maglev.test.ts of the sim (#382) is. It runs in the
 * default tiers (the unit job and the `bots-heap` project) and in Maglev alone (`bots-heap-maglev`,
 * Node 26.7 only), in the manner of allocation.test.ts: the same warm-up, the same windows, the
 * median of a window less the median of an empty pair, the lowest of three rounds, the same two
 * limits. The scenes are those of allocation.test.ts that read an enemy (the press, the stand, the
 * path follow, the kite, the retreat and the deadlock, the dodge, the orb contest), with the record
 * of the bot's team written by `teamSight` and the enemies the scene needs the bot to act on marked
 * by hand where the arena hides them, since a frozen scene is built for the bot's moves and not for
 * its view. Two more scenes read the record's other outcomes: nothing marked, and `fog` off.
 *
 * Platform gate: like the other allocation tests, native x86 or Apple silicon.
 */
const THINK_ALLOCATION_LIMIT_BYTES = 128;
const THINK_MAGLEV_LIMIT_BYTES = 8;
const MAGLEV = process.env['BOTS_HEAP_TIER'] === 'maglev';

const WARM_UP = 20000;
const WINDOW = 600;
const ROUNDS = 3;
/** The most settle windows read in the default tiers, as in allocation.test.ts. */
const SETTLE_WINDOWS = 20;
const CONTROL_CALLS = 20;
const CONTROL_FLOOR_BYTES_PER_CALL = 16;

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
 * A frozen mirror match on arena01 in its round phase (so the fog applies), nothing steps: the bot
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
  const state = createMatch(config, arena01, 1, nineKits());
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

/** `settle`, with champion 3 (alive in the scene) marked as well. */
function settleBoth(bot: Bot, state: GameState, record: TeamSight): void {
  for (let i = 0; i < 20; i++) {
    teamSight(state, 'A', record);
    record.champions[2] = 1;
    record.champions[3] = 1;
    bot.think(state, record);
  }
}

/**
 * The Lumeth heal of allocation.test.ts on the fog scene: Lumeth (champion 1) at (-8, -3), her ally (champion 0)
 * at (-1, -3) missing 60 with `band` in its recoverable band, the enemy (champion 2) at (-2, 3), M2 ready.
 */
function arrangeHeal(state: GameState, band: number): void {
  put(state, 1, -8, -3);
  put(state, 2, -2, 3);
  ch(state, 0).alive = true;
  put(state, 0, -1, -3);
  ch(state, 0).health = ch(state, 0).maxHealth - 60;
  expect(band, 'the band is within its cap').toBeLessThanOrEqual((ch(state, 0).maxHealth * RECOVERABLE_PERCENT) / 100);
  ch(state, 0).recoverable = band;
  const me = ch(state, 1);
  me.cooldowns.fill(100);
  me.cooldowns[SLOTS.indexOf('M2')] = 0;
}

function buildScenes(): Scene[] {
  return [
    // A press on a clear lane with the enemy marked: chooseCast, the aim lead, the error rotation.
    scene('press, enemy marked', 1, 'engage', true, false, (state) => {
      put(state, 1, -4, -3);
      put(state, 2, 4, -3);
      ch(state, 1).energy = 60;
    }),
    scene('engage stand, enemy marked', 0, 'engage', false, false, (state) => {
      put(state, 0, -3, 3);
      put(state, 2, -1.5, 3);
      ch(state, 0).cooldowns.fill(100);
    }),
    scene('path follow, enemy marked', 0, 'engage', false, true, (state) => {
      put(state, 0, -12, 2);
      put(state, 2, 12, 2);
    }),
    scene('kite, no clear shot, enemy marked', 1, 'kite', false, true, (state, bot, record) => {
      put(state, 1, -3.5, -4);
      put(state, 2, -0.5, -4);
      settle(bot, state, record, 'A');
      put(state, 1, -3.5, 0);
      put(state, 2, 3.5, 0);
      settle(bot, state, record, 'A');
    }),
    scene('kite step, enemy marked', 1, 'kite', false, true, (state) => {
      put(state, 1, -3.5, -4);
      put(state, 2, -1.5, -4);
      ch(state, 1).cooldowns.fill(100);
    }),
    // The retreat scenes run the team sums, the finisher scan and the deadlock entry loop.
    scene('retreat, enemy marked', 1, 'retreat', false, true, (state) => {
      put(state, 1, -4, -3);
      put(state, 2, 12, 2);
      ch(state, 1).health = 0.2 * ch(state, 1).maxHealth;
    }),
    scene('deadlock advance, enemy marked', 1, 'retreat', false, true, (state) => {
      put(state, 1, -10, -2);
      put(state, 2, 10, 2);
      ch(state, 1).health = 0.2 * ch(state, 1).maxHealth;
    }),
    scene('deadlock flee, enemy marked', 1, 'retreat', true, true, (state) => {
      put(state, 1, -6, -3);
      put(state, 2, 1, -3);
      ch(state, 1).health = 0.2 * ch(state, 1).maxHealth;
    }),
    scene('deadlock stand, enemy marked', 1, 'retreat', false, false, (state, bot, record) => {
      put(state, 1, -10, -2);
      put(state, 2, 10, 2);
      ch(state, 1).health = 0.2 * ch(state, 1).maxHealth;
      settle(bot, state, record, 'A');
      put(state, 2, -3, -3);
      ch(state, 1).cooldowns.fill(100);
    }),
    // The dodge scene of allocation.test.ts (two bolts that hit the bot, seed 5: the second one's
    // coin is a yes, so she steps aside on every think) with the record marking both, and a third
    // bolt at her from the north that it does not mark: the threat scan skips it on every think.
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
    // The orb contest: the orb is up, the enemy is marked, 8 m off, and the bot is nearer.
    scene(
      'orb contest, enemy marked',
      1,
      'engage',
      false,
      true,
      (state) => {
        put(state, 1, -3, 2.5);
        put(state, 2, 4, -6);
        ch(state, 1).cooldowns.fill(100);
        const match = state.match;
        if (match === undefined) throw new Error('no match flow');
        match.phaseTicks = 1200;
        match.orb = { x: 0, y: 2.5, taken: false };
      },
      { seen: [2] },
    ),
    // Nothing is marked and nothing is remembered: the bot has no target. The unmarked
    // enemy is next to it, in reach, with a bolt at it: all of it unread. The first think of a bot in a
    // round remembers where the enemies spawn, so the bot thinks twice at tick 0, nothing marked, and
    // the state is then 400 ticks on: the memory of 300 has run out. A ring of no size leaves the
    // exploration (#460) no cell to walk to, so the bot stands, the idle of Decisions.
    scene(
      'nothing marked, nothing remembered, no place to explore',
      1,
      'idle',
      false,
      false,
      (state, bot, record) => {
        put(state, 1, -4, -3);
        put(state, 2, -1, -3);
        spawnBolt(state, { from: [3, -3], dir: [-1, 0] });
        if (state.match === undefined) throw new Error('no match flow');
        state.match.ring = { x: 0, y: 0, radius: 0, damagePerTick: 0 };
        for (let i = 0; i < 2; i++) {
          teamSight(state, 'A', record);
          record.champions[2] = 0;
          bot.think(state, record);
        }
        state.tick = 400;
      },
      { hidden: [2], hiddenProjectiles: [0] },
    ),
    // The same with a place to explore (#460, bots.md, Fog of war: the exploration): no ring, so the goal is
    // the free cell of the whole arena nearest to the bot's position turned 45 degrees about the centre. The
    // bot walks, a path follow toward it, with the scan of the grid read for the goal on every think.
    scene(
      'explore, nothing marked, nothing remembered',
      1,
      'idle',
      false,
      true,
      (state, bot, record) => {
        put(state, 1, -4, -3);
        put(state, 2, -1, -3);
        spawnBolt(state, { from: [3, -3], dir: [-1, 0] });
        for (let i = 0; i < 2; i++) {
          teamSight(state, 'A', record);
          record.champions[2] = 0;
          bot.think(state, record);
        }
        state.tick = 400;
      },
      { hidden: [2], hiddenProjectiles: [0] },
    ),
    // The stall of #460: the 3 m end circle, the bot west of the pillar and the enemy, hidden by it, east of it.
    // The scan reads the ring's bounding box, and the goal is a cell on the band round the pillar.
    scene(
      'explore, end circle with the pillar between',
      1,
      'idle',
      false,
      true,
      (state, bot, record) => {
        put(state, 1, -2.5, 0);
        put(state, 2, 2.5, 0);
        if (state.match === undefined) throw new Error('no match flow');
        state.match.ring = { x: 0, y: 0, radius: 3, damagePerTick: 10 / 60 };
        for (let i = 0; i < 2; i++) {
          teamSight(state, 'A', record);
          record.champions[2] = 0;
          bot.think(state, record);
        }
        state.tick = 400;
      },
      { hidden: [2] },
    ),
    // The bot saw the enemy, lost it (it is out of sight, 8 m off, behind the pillar at the centre) and
    // remembers where it was: it searches, a path follow toward the last seen place, with the memory read
    // for the search point. The place is out of the bot's sight, so the bot does not drop it (#439): with
    // a place in view the scene would be the one below.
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
        put(state, 2, 12, 6);
      },
      { hidden: [2] },
    ),
    // The search's obstacle fallback (memory.ts, `searchPointInto`): the enemy was last seen at (3, 0)
    // running west at 3 m/s, so `PROJECT_TICKS` ticks (30, half a second) on it would be at (1.5, 0), inside
    // the arena's pillar (r 1.5 at the origin, 2 m for a champion's centre), and the search goes to the last
    // seen place instead. The state is `PROJECT_TICKS` ticks on from the sighting, since a frozen scene has no
    // age to project over; the guard computes the projection from the constants, so a shorter projection that
    // no longer reaches the pillar fails it.
    scene(
      'search, remembered velocity into an obstacle',
      1,
      'idle',
      false,
      true,
      (state, bot, record) => {
        put(state, 1, -4, -3);
        put(state, 2, 3, 0);
        ch(state, 2).vx = -3;
        // The scene is only worth its figure if the projection is blocked and the sighting is not.
        const projectedX = 3 + (-3 * PROJECT_TICKS) / TICK_RATE;
        expect(oracleBlocked(arena01, projectedX, 0), `the projected place (${projectedX}, 0) is inside the pillar`).toBe(true);
        expect(oracleBlocked(arena01, 3, 0), 'the last seen place is clear').toBe(false);
        settle(bot, state, record, 'A');
        put(state, 2, 12, 6);
        state.tick = PROJECT_TICKS;
      },
      { hidden: [2] },
    ),
    // Search v2 (#439), the drop. Two places are remembered: champion 2's, 6 m north of the bot, in plain view
    // with nobody there, and champion 3's, behind the pillar. The first think drops the first, and the bot
    // goes on to the second: the drop is in the warm-up, and the thinks that are read scan one place and test
    // that nobody sees it (the line-of-sight test on a place that is hidden).
    scene(
      'search, a place seen empty is dropped, the next is searched',
      1,
      'idle',
      false,
      true,
      (state, bot, record) => {
        ch(state, 3).alive = true;
        put(state, 1, -4, 0);
        put(state, 2, -4, 6);
        put(state, 3, 4, 0);
        settleBoth(bot, state, record);
        put(state, 2, 12, 6);
        put(state, 3, 12, -6);
      },
      { hidden: [2, 3] },
      // North east, toward champion 3's place behind the pillar, and not north (0, 1), toward the nearer
      // place of champion 2, which the bot has dropped.
      [1, 1],
    ),
    // Search v2 (#439), the dodge: the bot searches the place behind the pillar, and three bolts of the
    // enemy, stacked a metre apart, fly at it from the north, all marked by the record. The dodge reads
    // them on every think; of the three coins one is a yes for the seed of the scene, so the bot steps
    // aside, east ((1, 0)), where the search would walk it north east ((1, 1)).
    scene(
      'search, dodge bolts marked',
      1,
      'idle',
      false,
      true,
      (state, bot, record) => {
        put(state, 1, -4, 0);
        put(state, 2, 4, 0);
        settle(bot, state, record, 'A');
        put(state, 2, 12, 6);
        for (const y of [6, 7, 8]) spawnBolt(state, { from: [-4, y], dir: [0, -1] });
      },
      { hidden: [2] },
      [1, 0],
    ),
    // The same bolts, that the record does not mark: they are not read, and the bot walks on as it searches.
    scene(
      'search, bolts not marked',
      1,
      'idle',
      false,
      true,
      (state, bot, record) => {
        put(state, 1, -4, 0);
        put(state, 2, 4, 0);
        settle(bot, state, record, 'A');
        put(state, 2, 12, 6);
        for (const y of [6, 7, 8]) spawnBolt(state, { from: [-4, y], dir: [0, -1] });
      },
      { hidden: [2], hiddenProjectiles: [0, 1, 2] },
      [1, 1],
    ),
    // The orb contest with the memory read for the enemies it counts as near: the enemy it remembers
    // (and one that spawns in the memory) is farther from the orb than the bot, so the bot walks to it.
    scene(
      'orb contest, enemy remembered',
      1,
      'idle',
      false,
      true,
      (state, bot, record) => {
        put(state, 1, -3, 2.5);
        put(state, 2, 4, -6);
        ch(state, 1).cooldowns.fill(100);
        const match = state.match;
        if (match === undefined) throw new Error('no match flow');
        match.phaseTicks = 1200;
        match.orb = { x: 0, y: 2.5, taken: false };
        settle(bot, state, record, 'A');
        put(state, 2, 5, 6);
      },
      { hidden: [2] },
    ),
    // A Lumeth heal under fog (#463): her Hargrim ally, missing 60 with a full band of 48, is 7 m off, the
    // enemy is marked 8.5 m away, and Soothing Surge is ready: every ally scan reads the ally's `recoverable`
    // (an ally is whole under fog; an unseen enemy's is zeroed and a scan never reaches it, since it
    // filters on the team first), and M2 is pressed on every think. The same scene with the band empty
    // reads it too and rejects the ally: no press, the bot stands.
    scene(
      'lumeth heal, band full, enemy marked',
      1,
      'engage',
      true,
      false,
      (state) => arrangeHeal(state, 48),
      { seen: [2] },
      undefined,
      { ...configLumeth(), roundsToWin: 3 },
    ),
    scene(
      'lumeth heal, band empty, enemy marked',
      1,
      'engage',
      false,
      false,
      (state) => arrangeHeal(state, 0),
      { seen: [2] },
      undefined,
      { ...configLumeth(), roundsToWin: 3 },
    ),
    // `fog` off with marks that say unseen: the bot reads everything and presses, as with no record.
    scene(
      'fog off',
      1,
      'engage',
      true,
      false,
      (state) => {
        put(state, 1, -4, -3);
        put(state, 2, 4, -3);
        ch(state, 1).energy = 60;
      },
      { fog: false },
    ),
  ];
}

describe('think allocation with a sight record', () => {
  // The guard and the control of allocation.test.ts: the Maglev run is worth its figures on V8 14 with
  // the flags of the config, and the tier boxes, which a loop of hypot2 calls proves.
  it.runIf(MAGLEV)('runs on Node 26 (V8 14) with the Maglev-only flags of the config', () => {
    const v8Major = Number.parseInt(process.versions.v8.split('.')[0] ?? '0', 10);
    const wanted = ['--maglev', '--no-turbofan', '--no-concurrent-recompilation', '--no-use-osr'];
    const missing = wanted.filter((flag) => !process.execArgv.includes(flag));
    const problem = `the Maglev heap check needs Node 26 (V8 14.6) and ${wanted.join(' ')}: found V8 ${process.versions.v8}, missing ${missing.join(' ') || 'nothing'}`;
    expect(v8Major >= 14 && missing.length === 0, problem).toBe(true);
  });

  it.runIf(MAGLEV)('measures a Maglev that boxes: a loop of hypot2 calls reads at least 16 B a call', () => {
    const out = new Float64Array(CONTROL_CALLS);
    const loop = (seed: number): void => {
      for (let i = 0; i < CONTROL_CALLS; i++) out[i] = hypot2(seed + i * 0.25, 3 + i);
    };
    for (let i = 0; i < 2000; i++) loop(i);
    for (let i = 0; i < WINDOW; i++) {
      const before = heap();
      deltas[i] = heap() - before;
    }
    const emptyMedian = median(deltas, WINDOW);
    for (let i = 0; i < WINDOW; i++) {
      const before = heap();
      loop(i);
      deltas[i] = heap() - before;
    }
    const perCall = (median(deltas, WINDOW) - emptyMedian) / CONTROL_CALLS;
    console.log(`fog maglev control, hypot2 into a Float64Array: ${perCall} B per call`);
    expect(perCall, 'median bytes per hypot2 call in the control loop, floor 16').toBeGreaterThanOrEqual(
      CONTROL_FLOOR_BYTES_PER_CALL,
    );
  });

  it('allocates under the limit per think with a record, in every scene', { timeout: 20_000 }, () => {
    const thinkLimit = MAGLEV ? THINK_MAGLEV_LIMIT_BYTES : THINK_ALLOCATION_LIMIT_BYTES;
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
      for (let w = 0; w < (MAGLEV ? 0 : SETTLE_WINDOWS); w++) {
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
      console.log(`fog think allocation, ${s.name}: ${series}${roundedList(figures)} B per think`);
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
  it('allocates under the limit per think inside a retreat hold, re-armed every cycle', { timeout: 20_000 }, () => {
    const thinkLimit = MAGLEV ? THINK_MAGLEV_LIMIT_BYTES : THINK_ALLOCATION_LIMIT_BYTES;
    const s = scene(
      'retreat hold, enemy remembered',
      1,
      'idle',
      false,
      true,
      (state) => {
        put(state, 1, -4, -3);
        put(state, 2, 12, 2);
        ch(state, 1).health = 0.2 * ch(state, 1).maxHealth;
      },
      { hidden: [2] },
    );
    const SEEN_THINKS = 20;
    const HOLD_THINKS = RETREAT_HOLD_TICKS;
    const READ_FROM = 10;
    const READ_TO = 50;
    const checksumBefore = checksum(s.state);
    let held = 0;
    let read = 0;
    /** One cycle: the enemy marked, then hidden for the hold. Reads the thinks READ_FROM to READ_TO of the hold into `deltas` from `at`. */
    const cycle = (at: number): number => {
      let n = at;
      s.record.champions[2] = 1;
      for (let i = 0; i < SEEN_THINKS; i++) s.bot.think(s.state, s.record);
      s.record.champions[2] = 0;
      for (let i = 0; i < HOLD_THINKS; i++) {
        if (at < 0 || i < READ_FROM || i >= READ_TO) {
          s.bot.think(s.state, s.record);
          continue;
        }
        const emptyBefore = heap();
        bases[n] = heap() - emptyBefore;
        const before = heap();
        const input = s.bot.think(s.state, s.record);
        const after = heap();
        deltas[n] = after - before;
        n++;
        read++;
        if (input.moveX < 0) held++;
      }
      return n;
    };
    const window = (): number => {
      let n = 0;
      while (n + (READ_TO - READ_FROM) <= WINDOW) n = cycle(n);
      return median(deltas, n) - median(bases, n);
    };
    for (let i = 0; i < WARM_UP / (SEEN_THINKS + HOLD_THINKS); i++) cycle(-1);
    const settleFigures: number[] = [];
    for (let w = 0; w < (MAGLEV ? 0 : SETTLE_WINDOWS); w++) {
      const figure = window();
      settleFigures.push(figure);
      if (figure < thinkLimit) break;
    }
    const figures: number[] = [];
    for (let round = 0; round < ROUNDS; round++) figures.push(window());
    const best = Math.min(...figures);
    const series = settleFigures.length > 0 ? `settle ${roundedList(settleFigures)}; ` : '';
    console.log(`fog think allocation, ${s.name}: ${series}${roundedList(figures)} B per think`);
    // The scene is live: every think read walks west, to the spawn, as the hold does.
    expect(read, 'thinks read').toBeGreaterThan(0);
    expect(held, 'thinks read that walk to the spawn').toBe(read);
    expect(best, `the lowest round, ${roundedList(figures)} B per think`).toBeLessThan(thinkLimit);
    expect(checksum(s.state)).toBe(checksumBefore);
  });
});
