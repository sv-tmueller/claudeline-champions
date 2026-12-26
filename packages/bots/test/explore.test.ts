import { describe, expect, it } from 'vitest';
import {
  ROUND_TICKS,
  SUDDEN_DEATH_TICKS,
  checksum,
  cloneState,
  createMatch,
  createTeamSight,
  parseArenaDef,
  step,
  teamSight,
} from '@claudeline/sim';
import type { ArenaDef, ChampionState, GameState, PlayerInput, TeamId, TeamSight } from '@claudeline/sim';
import arena03Json from '../../../data/test-arenas/arena03.json';
import { RETREAT_HOLD_TICKS, createBot } from '../src/bot';
import type { Bot } from '../src/bot';
import { buildNavGrid, cellIndexAt } from '../src/grid';
import type { Vec2 } from '../src/grid';
import { EXPLORE_MARGIN, explorePointInto } from '../src/memory';
import { createSightScratch } from '../src/sight';
import { spawnBolt } from './scenes';
import { arena01, arena02, nineKits } from './helpers';

const arena03: ArenaDef = parseArenaDef(arena03Json);

// The stall of #460 (found by F6, #454): under fog, after the orb is taken and the ring is at its 3 m end
// circle, an obstacle inside the circle blocks the sight between the two sides. The memory of 5 s runs out,
// nothing is left to search, and every living bot idled for good. A bot with no seen enemy, no remembered
// place and no search target now explores (docs/architecture/bots.md, Fog of war: the exploration).
//
// The scenes are real: the sim steps, `teamSight` is written for both teams on every tick, and each bot
// thinks on the record of its own team. Champion 0 (team A) and champion 2 (team B) are the two bots left
// alive; their allies are dead.

/** The ring's end circle, rules.md 1.1. */
const END_RADIUS = 3;

/** Two bots on the sides of the end circle, the memory out, no orb. */
interface Duel {
  state: GameState;
  bots: Bot[];
  records: Record<TeamId, TeamSight>;
}

function duel(
  arena: ArenaDef,
  a: readonly [number, number],
  b: readonly [number, number],
  health?: readonly [number, number],
  kits: readonly [string, string] = ['hargrim', 'hargrim'],
): Duel {
  const state = createMatch(
    {
      teamSize: 2,
      roundsToWin: 3,
      players: [
        { championId: kits[0], team: 'A' },
        { championId: 'quillon', team: 'A' },
        { championId: kits[1], team: 'B' },
        { championId: 'quillon', team: 'B' },
      ],
    },
    arena,
    1,
    nineKits(),
  );
  while (state.match?.phase !== 'round') step(state, []);
  const place = (id: number, at: readonly [number, number]): void => {
    const c = state.champions[id] as ChampionState;
    c.x = at[0];
    c.y = at[1];
  };
  place(0, a);
  place(2, b);
  if (health !== undefined) {
    (state.champions[0] as ChampionState).health = health[0];
    (state.champions[2] as ChampionState).health = health[1];
  }
  for (const id of [1, 3]) (state.champions[id] as ChampionState).alive = false;
  // The round is in its sudden death, past the shrink: the sim holds the ring at its end circle and takes 10 health
  // a second from a champion outside it (rules.md 1.1).
  const match = state.match as NonNullable<GameState['match']>;
  match.phaseTicks = ROUND_TICKS + SUDDEN_DEATH_TICKS;
  match.ring = { x: 0, y: 0, radius: END_RADIUS, damagePerTick: 10 / 60 };
  const records = { A: createTeamSight(), B: createTeamSight() };
  const bots = state.champions.map((c) => createBot(c.id, 'normal', 100 + c.id));
  // The first think of a round writes the spawns into the memory; the state is then 400 ticks on, so the
  // memory of 300 has run out and the bots have nothing to search.
  teamSight(state, 'A', records.A);
  teamSight(state, 'B', records.B);
  state.champions.forEach((c, i) => (bots[i] as Bot).think(state, records[c.team]));
  state.tick += 400;
  return { state, bots, records };
}

/** Steps the duel and returns the first tick (counted from 0) at which a team's record marks the other's champion, or -1. */
function ticksToMeet(d: Duel, limit: number): number {
  const { state, bots, records } = d;
  const inputs: PlayerInput[] = [];
  for (let t = 0; t < limit; t++) {
    teamSight(state, 'A', records.A);
    teamSight(state, 'B', records.B);
    if (records.A.champions[2] === 1 || records.B.champions[0] === 1) return t;
    state.champions.forEach((c, i) => {
      inputs[i] = { ...(bots[i] as Bot).think(state, records[c.team]) };
    });
    step(state, inputs);
  }
  return -1;
}

/** Steps the duel until one of the two bots is dead or the round has ended, and returns the tick (from 0), or -1 at the limit. */
function ticksToEnd(d: Duel, limit: number): number {
  const { state, bots, records } = d;
  const inputs: PlayerInput[] = [];
  for (let t = 0; t < limit; t++) {
    if (state.match?.phase !== 'round' || !(state.champions[0] as ChampionState).alive || !(state.champions[2] as ChampionState).alive) {
      return t;
    }
    teamSight(state, 'A', records.A);
    teamSight(state, 'B', records.B);
    state.champions.forEach((c, i) => {
      inputs[i] = { ...(bots[i] as Bot).think(state, records[c.team]) };
    });
    step(state, inputs);
  }
  return -1;
}

describe('a round in the end circle with an obstacle between the bots (#460)', () => {
  it('starts with the two bots unable to see each other and with nothing to search', () => {
    const d = duel(arena01, [-2.5, 0], [2.5, 0]);
    teamSight(d.state, 'A', d.records.A);
    teamSight(d.state, 'B', d.records.B);
    expect(d.records.A.fog).toBe(true);
    expect(d.records.A.champions[2]).toBe(0);
    expect(d.records.B.champions[0]).toBe(0);
  });

  it.each([
    { name: 'the pillar of arena01', arena: arena01, a: [-2.5, 0], b: [2.5, 0] },
    { name: 'the pillar of arena01, the bots on the other axis', arena: arena01, a: [0, -2.5], b: [0, 2.5] },
    { name: 'the wall of arena03', arena: arena03, a: [-2.5, 0], b: [2.5, 0] },
    { name: 'the wall of arena03, the bots at its ends', arena: arena03, a: [-1.5, 1.8], b: [1.5, -1.8] },
  ] as const)('meet within 600 ticks (10 s) behind $name', ({ arena, a, b }) => {
    const d = duel(arena, a, b);
    const met = ticksToMeet(d, 600);
    expect(met, 'the tick at which one team sees the other').toBeGreaterThanOrEqual(0);
  });

  // The two replays of the 253 that the exploration alone left at the budget: two bots at low health meet at the
  // pillar's tangent, each sees the other for one tick, retreats a step and loses it, and walks a step back. The
  // 3v3 and 2v2 matches end in these two positions, the bots at (1.5, -1.7) and (1.45, 2.4).
  it('end within 3000 ticks when both are at low health at the pillar\'s tangent', () => {
    const d = duel(arena01, [1.56, -1.63], [1.45, 2.33], [18, 7], ['ondrel', 'brimwick']);
    expect(ticksToEnd(d, 3000), 'the tick at which the round is decided').toBeGreaterThanOrEqual(0);
  });

  it('meet on arena02, where the end circle is open, with no change', () => {
    const d = duel(arena02, [-2.5, 0], [2.5, 0]);
    expect(ticksToMeet(d, 1)).toBe(0);
  });
});

/** The place the exploration of the bot `id` walks to in the state of `d`, or undefined when there is none. */
function goalOf(d: Duel, id: number, grid = buildNavGrid(d.state.arena)): Vec2 | undefined {
  const out: Vec2 = { x: 0.5, y: 0.5 };
  const me = d.state.champions[id] as ChampionState;
  return explorePointInto(out, d.state, me, grid, createSightScratch()) ? out : undefined;
}

/** The z of the cross product of two radii about the origin: positive when `to` is counter-clockwise of `from`. */
const cross = (from: Vec2, to: Vec2): number => from.x * to.y - from.y * to.x;

describe('the place a bot with nothing to search walks to (explorePointInto)', () => {
  it('turns team A counter-clockwise and team B clockwise about the centre of the end circle', () => {
    const d = duel(arena01, [-2.5, 0], [2.5, 0]);
    const a = goalOf(d, 0) as Vec2;
    const b = goalOf(d, 2) as Vec2;
    expect(cross({ x: -2.5, y: 0 }, a), 'team A').toBeGreaterThan(0);
    expect(cross({ x: 2.5, y: 0 }, b), 'team B').toBeLessThan(0);
  });

  it('is a free cell of the grid inside the ring, from every side of the pillar', () => {
    const grid = buildNavGrid(arena01);
    for (const at of [[-2.5, 0], [2.5, 0], [0, 2.5], [0, -2.5], [1.8, 1.8], [-1.8, -1.8], [2.4, -0.6]] as const) {
      const d = duel(arena01, at, [-at[0], -at[1]]);
      for (const id of [0, 2]) {
        const goal = goalOf(d, id, grid) as Vec2;
        expect(goal, `bot ${id} from ${at.join(',')}`).toBeDefined();
        expect(grid.blocked[cellIndexAt(grid, goal)], `the cell of ${goal.x},${goal.y}`).toBe(false);
        expect(Math.hypot(goal.x, goal.y), `the radius of ${goal.x},${goal.y}`).toBeLessThanOrEqual(END_RADIUS - EXPLORE_MARGIN);
      }
    }
  });

  it('is the same wherever the enemy stands: it reads nothing of an enemy', () => {
    const d = duel(arena01, [-2.5, 0], [2.5, 0]);
    const before = goalOf(d, 0);
    const enemy = d.state.champions[2] as ChampionState;
    enemy.x = -2.4;
    enemy.y = 0.7;
    enemy.health = 1;
    expect(goalOf(d, 0)).toEqual(before);
  });

  it('goes round the centre of the arena when there is no ring, from where the bot is', () => {
    const d = duel(arena01, [-12, 0], [12, 0]);
    (d.state.match as NonNullable<GameState['match']>).ring = null;
    const grid = buildNavGrid(arena01);
    const a = goalOf(d, 0, grid) as Vec2;
    const b = goalOf(d, 2, grid) as Vec2;
    // A quarter of the way round, 45 degrees, at the radius of the bot (12 m): not a step of a cell.
    expect(cross({ x: -12, y: 0 }, a)).toBeGreaterThan(0);
    expect(cross({ x: 12, y: 0 }, b)).toBeLessThan(0);
    expect(Math.hypot(a.x, a.y)).toBeGreaterThan(10);
    expect(Math.hypot(a.x + 12, a.y)).toBeGreaterThan(8);
  });

  it('has no place when the ring is too small for a champion to stand in', () => {
    const d = duel(arena01, [-2.5, 0], [2.5, 0]);
    (d.state.match as NonNullable<GameState['match']>).ring = { x: 0, y: 0, radius: EXPLORE_MARGIN, damagePerTick: 0 };
    expect(goalOf(d, 0)).toBeUndefined();
  });

  it('walks where a bot with every enemy dead stands, once the memory has run out', () => {
    const d = duel(arena01, [-8, 4], [8, -4]);
    const bot = d.bots[0] as Bot;
    const dead = createBot(0, 'normal', 100);
    const clone = cloneState(d.state);
    (clone.champions[2] as ChampionState).alive = false;
    teamSight(d.state, 'A', d.records.A);
    // The first think of a bot in a round writes the enemy spawns into its memory, and the state is 400 ticks on.
    dead.think({ ...clone, tick: clone.tick - 400 });
    for (let i = 0; i < 30; i++) {
      const walks = bot.think(d.state, d.records.A);
      const stands = dead.think(clone);
      expect([walks.moveX, walks.moveY], `think ${i}`).not.toEqual([0, 0]);
      expect([stands.moveX, stands.moveY], `think ${i}`).toEqual([0, 0]);
      expect(bot.inspect()).toEqual({ intent: 'idle', targetId: -1 });
    }
  });

  it('keeps its aim and presses nothing while it explores', () => {
    const d = duel(arena01, [-8, 4], [8, -4]);
    const bot = d.bots[0] as Bot;
    const me = d.state.champions[0] as ChampionState;
    teamSight(d.state, 'A', d.records.A);
    for (let i = 0; i < 20; i++) {
      const input = bot.think(d.state, d.records.A);
      expect([input.aimX, input.aimY, input.buttons], `think ${i}`).toEqual([me.aimX, me.aimY, 0]);
    }
  });

  it('dodges a bolt the record marks while it explores, and not one it does not', () => {
    const moves = (mode: 'none' | 'marked' | 'unmarked'): string[] => {
      const d = duel(arena01, [-8, 4], [8, -4]);
      const bot = createBot(0, 'hard', 5);
      const record = d.records.A;
      teamSight(d.state, 'A', record);
      bot.think(d.state, record);
      if (mode !== 'none') spawnBolt(d.state, { from: [0, 4], dir: [-1, 0], lifetime: 120 });
      teamSight(d.state, 'A', record);
      if (mode === 'marked') record.projectiles[0] = 1;
      if (mode === 'unmarked') record.projectiles[0] = 0;
      const out: string[] = [];
      for (let i = 0; i < 40; i++) {
        const input = bot.think(d.state, record);
        out.push(`${input.moveX},${input.moveY}`);
      }
      return out;
    };
    const plain = moves('none');
    expect(moves('unmarked'), 'a bolt the record does not mark is not read').toEqual(plain);
    expect(moves('marked'), 'a bolt it marks is dodged on some think').not.toEqual(plain);
  });

  it('leaves the memory and the state as they were', () => {
    const d = duel(arena01, [-2.5, 0], [2.5, 0]);
    const before = checksum(d.state);
    goalOf(d, 0);
    expect(checksum(d.state)).toBe(before);
  });
});

describe('the retreat hold (#460)', () => {
  // Champion 0 at 20 percent health with the enemy 5 m east in plain view retreats to its spawn (west); the
  // record then marks nothing and the enemy is a remembered place to the east, which a search would walk to.
  // The state is frozen: every think is the same one.
  function retreating(): { d: Duel; think: () => PlayerInput } {
    const d = duel(arena01, [-6, -3], [-1, -3], [24, 120]);
    d.state.tick = 1000;
    const bot = d.bots[0] as Bot;
    const seen = (marks: 0 | 1): PlayerInput => {
      teamSight(d.state, 'A', d.records.A);
      d.records.A.champions[2] = marks;
      return { ...bot.think(d.state, d.records.A) };
    };
    for (let i = 0; i < 40; i++) seen(1);
    expect(bot.inspect().intent, 'the bot retreats').toBe('retreat');
    return { d, think: () => seen(0) };
  }

  it('walks to the own spawn for the hold, where a search would walk to the place the enemy was seen', () => {
    const { think } = retreating();
    for (let i = 0; i < RETREAT_HOLD_TICKS; i++) {
      const input = think();
      expect(input.moveX, `think ${i + 1} of the hold`).toBeLessThan(0);
    }
    // The hold is over: the memory still holds the enemy, 5 m east, and the bot searches it.
    expect(think().moveX).toBeGreaterThan(0);
  });

  it('is cleared by a think that sees an enemy and does not retreat', () => {
    const { d, think } = retreating();
    const bot = d.bots[0] as Bot;
    // Healthy again and the enemy marked: the bot engages, and the hold is gone when it loses sight.
    (d.state.champions[0] as ChampionState).health = 120;
    for (let i = 0; i < 40; i++) {
      teamSight(d.state, 'A', d.records.A);
      d.records.A.champions[2] = 1;
      bot.think(d.state, d.records.A);
    }
    expect(bot.inspect().intent).not.toBe('retreat');
    expect(think().moveX).toBeGreaterThan(0);
  });

  it('ends when the enemy it retreated from is seen dead: the bot stops walking to its spawn', () => {
    const { d, think } = retreating();
    const bot = d.bots[0] as Bot;
    for (let i = 0; i < 5; i++) expect(think().moveX, `think ${i + 1} of the hold`).toBeLessThan(0);
    // Champion 2 dies and the bot sees it: the memory holds no enemy (champion 3 is dead too), and a hold
    // that went on would walk the bot west to its spawn for 55 thinks more, with nothing to retreat from.
    // The bot explores instead (an enemy of the record is unseen, dead or not), toward the end circle, east.
    (d.state.champions[2] as ChampionState).alive = false;
    teamSight(d.state, 'A', d.records.A);
    d.records.A.champions[2] = 1;
    bot.think(d.state, d.records.A);
    for (let i = 0; i < 10; i++) {
      expect(think().moveX, `think ${i + 1} after the death`).toBeGreaterThanOrEqual(0);
    }
  });

  it('is not resumed by a short sighting of another enemy after the target was seen dead', () => {
    const { d, think } = retreating();
    const bot = d.bots[0] as Bot;
    for (let i = 0; i < 5; i++) think();
    const first = d.state.champions[2] as ChampionState;
    const second = d.state.champions[3] as ChampionState;
    first.alive = false;
    teamSight(d.state, 'A', d.records.A);
    d.records.A.champions[2] = 1;
    bot.think(d.state, d.records.A);
    // Champion 3 is there, east of the pillar, marked for fewer thinks than the reaction delay of 15, so the
    // bot never acts on it, and hidden again (the pillar is between them); the hold of the old retreat has
    // 54 thinks left, and the bot must search the place of the new enemy (east), not walk to its spawn (west).
    second.alive = true;
    second.health = 120;
    second.x = 3;
    second.y = 0;
    for (let i = 0; i < 5; i++) {
      teamSight(d.state, 'A', d.records.A);
      d.records.A.champions[3] = 1;
      bot.think(d.state, d.records.A);
    }
    expect(think().moveX, 'the first think after the short sighting').toBeGreaterThan(0);
    expect(think().moveX, 'the second').toBeGreaterThan(0);
  });
});
