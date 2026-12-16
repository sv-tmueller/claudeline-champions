import { describe, expect, it } from 'vitest';
import { cloneState, createMatch, createTeamSight, lineOfSight, step } from '@claudeline/sim';
import type { ArenaDef, ChampionState, GameState, MatchConfig, Obstacle, PlayerInput, TeamSight } from '@claudeline/sim';
import { createBot } from '../src/bot';
import type { Bot } from '../src/bot';
import { buildNavGrid } from '../src/grid';
import type { Vec2 } from '../src/grid';
import { MEMORY_TICKS, PROJECT_TICKS, createMemory, isRemembered, observe, searchPointInto } from '../src/memory';
import type { Memory } from '../src/memory';
import { nearerThanEnemies } from '../src/orb';
import { createSightScratch } from '../src/sight';
import { nineKits } from './helpers';
import { OPEN, spawnBolt } from './scenes';

const OPEN_GRID = buildNavGrid(OPEN);
/** A pillar on the middle of the arena: a champion centre keeps 2 m from its centre. */
const PILLAR: Obstacle = { type: 'circle', x: 0, y: 0, r: 1.5, height: 2, blocksProjectiles: true };

/** A wall that blocks a segment, as a shot or a sight line, and a champion's walk (every obstacle does). */
function wall(x: number, y: number, w: number, h: number): Obstacle {
  return { type: 'rect', x, y, w, h, height: 2, blocksProjectiles: true };
}

/** A wall from y -6 to 6 across the middle: a bot level with its middle cannot see across it, one past its ends can. */
const SCREEN: ArenaDef = { ...OPEN, id: 'screen', obstacles: [wall(0, 0, 1, 12)] };

// The memory of 5 s and the search (fog of war F5b, docs/architecture/bots.md, Fog of war: the memory
// and the search). Four champions on an open arena, champion 0 the bot under test (team A, with
// champion 1), champions 2 and 3 the enemies. The records are written by hand: a bot sees what the
// record marks, whatever the arena hides, so a scene says what is seen and what is not.

/** 5 s at 60 Hz, the memory of the design: written out here, so that the tests pin the constant too. */
const KEPT_TICKS = 300;

function duel(arena: ArenaDef = OPEN): GameState {
  const config: MatchConfig = {
    teamSize: 2,
    roundsToWin: 3,
    players: [
      { championId: 'hargrim', team: 'A' },
      { championId: 'quillon', team: 'A' },
      { championId: 'hargrim', team: 'B' },
      { championId: 'quillon', team: 'B' },
    ],
  };
  const state = createMatch(config, arena, 1, nineKits());
  while (state.match?.phase !== 'round') step(state, []);
  state.tick = 1000;
  // A ring of no size leaves the exploration (#460, explore.test.ts) no cell to walk to, so the scenes of this file
  // pin the memory and the search alone: a bot that has nothing to search stands, as it did before the exploration.
  (state.match as NonNullable<GameState['match']>).ring = { x: 0, y: 0, radius: 0, damagePerTick: 0 };
  return state;
}

function ch(state: GameState, id: number): ChampionState {
  const c = state.champions[id];
  if (c === undefined) throw new Error(`no champion ${id}`);
  return c;
}

function put(state: GameState, id: number, x: number, y: number, vx = 0, vy = 0): void {
  const c = ch(state, id);
  c.x = x;
  c.y = y;
  c.vx = vx;
  c.vy = vy;
}

/** Team A's record with the fog on: its own champions are marked, and of the enemies those listed. */
function recordOf(state: GameState, seen: readonly number[]): TeamSight {
  const record = createTeamSight();
  record.fog = true;
  record.champions = new Uint8Array(state.champions.length);
  record.projectiles = new Uint8Array(state.projectiles.length);
  record.areas = new Uint8Array(state.areas.length);
  for (const c of state.champions) record.champions[c.id] = c.team === 'A' || seen.includes(c.id) ? 1 : 0;
  return record;
}

const POINT = (): Vec2 => ({ x: 0.5, y: 0.5 });

const SIGHT = createSightScratch();

/**
 * `searchPointInto` of a bot of team A on the grid of `state`'s arena, with the sight scratch a bot
 * owns (it tests whether a place is seen, and forgets one that is seen empty).
 */
function searchFor(out: Vec2, memory: Memory, state: GameState, me: ChampionState, grid = OPEN_GRID): boolean {
  return searchPointInto(out, memory, state, me, grid, SIGHT);
}

/**
 * Nobody of team A is alive to see any place, so what is under test is the choice of a place and not
 * which of them the bot sees (a dead champion gives no sight, `teamSight`, vision.ts).
 */
function blind(state: GameState): void {
  for (const id of [0, 1]) ch(state, id).alive = false;
}

describe('the memory of the enemies a bot has seen', () => {
  it('is 300 ticks, 5 s, and the projection is at most 30 ticks, half a second', () => {
    expect(MEMORY_TICKS).toBe(KEPT_TICKS);
    expect(PROJECT_TICKS).toBe(30);
  });

  it('remembers an enemy it saw for 300 ticks and forgets it after', () => {
    const state = duel();
    const memory = createMemory();
    put(state, 2, 5, 3, 2, -1);
    observe(memory, state, ch(state, 0), recordOf(state, [2, 3]));
    expect(isRemembered(memory, state, 2)).toBe(true);
    // Out of sight from the next tick on, and far from where it was seen.
    put(state, 2, -9, -9);
    const hidden = recordOf(state, [3]);
    const seenAt = state.tick;
    for (const age of [1, 150, KEPT_TICKS]) {
      state.tick = seenAt + age;
      observe(memory, state, ch(state, 0), hidden);
      expect(isRemembered(memory, state, 2), `age ${age}`).toBe(true);
    }
    // What it remembers is where it was seen, and how it moved.
    expect([memory.x[2], memory.y[2], memory.vx[2], memory.vy[2]]).toEqual([5, 3, 2, -1]);
    state.tick = seenAt + KEPT_TICKS + 1;
    observe(memory, state, ch(state, 0), hidden);
    expect(isRemembered(memory, state, 2), `age ${KEPT_TICKS + 1}`).toBe(false);
  });

  it('refreshes the memory of an enemy on every sighting', () => {
    const state = duel();
    const memory = createMemory();
    const me = ch(state, 0);
    put(state, 2, 5, 3);
    observe(memory, state, me, recordOf(state, [2, 3]));
    state.tick += 200;
    put(state, 2, 1, -4, 0, 3);
    observe(memory, state, me, recordOf(state, [2, 3]));
    const second = state.tick;
    put(state, 2, -9, 9);
    // 300 ticks after the first sighting is long past; the second keeps it for its own 300.
    state.tick = second + KEPT_TICKS;
    observe(memory, state, me, recordOf(state, [3]));
    expect(isRemembered(memory, state, 2)).toBe(true);
    expect([memory.x[2], memory.y[2], memory.vx[2], memory.vy[2]]).toEqual([1, -4, 0, 3]);
    state.tick = second + KEPT_TICKS + 1;
    observe(memory, state, me, recordOf(state, [3]));
    expect(isRemembered(memory, state, 2)).toBe(false);
  });

  it('forgets an enemy that it sees dead', () => {
    const state = duel();
    const memory = createMemory();
    const me = ch(state, 0);
    put(state, 2, 5, 3);
    observe(memory, state, me, recordOf(state, [2, 3]));
    expect(isRemembered(memory, state, 2)).toBe(true);
    ch(state, 2).alive = false;
    state.tick += 10;
    observe(memory, state, me, recordOf(state, [2, 3]));
    expect(isRemembered(memory, state, 2)).toBe(false);
  });

  it('never remembers an ally', () => {
    const state = duel();
    const memory = createMemory();
    observe(memory, state, ch(state, 0), recordOf(state, [2, 3]));
    expect(isRemembered(memory, state, 0)).toBe(false);
    expect(isRemembered(memory, state, 1)).toBe(false);
  });

  it('is per bot: two memories on one state keep what each was shown', () => {
    const state = duel();
    const first = createMemory();
    const second = createMemory();
    put(state, 2, 5, 3);
    put(state, 3, 6, -3);
    observe(first, state, ch(state, 0), recordOf(state, [2, 3]));
    observe(second, state, ch(state, 1), recordOf(state, [3]));
    expect([first.x[2], first.y[2]]).toEqual([5, 3]);
    // The second never saw champion 2: it knows where it spawns, as every bot does at a round start.
    expect([second.x[2], second.y[2]]).toEqual([12, 2]);
    expect([second.x[3], second.y[3]]).toEqual([6, -3]);
  });

  it('starts a round with the enemies at their spawns, and drops what it saw in the round before', () => {
    const state = duel();
    const memory = createMemory();
    const me = ch(state, 0);
    // The first think of a bot in a round: nothing seen, so the enemies are where they spawn. The spawn
    // of a champion is its rank among its team by id, as createMatch places them (arena01: (12, 2) and
    // (12, -2) for team B).
    observe(memory, state, me, recordOf(state, []));
    expect([memory.x[2], memory.y[2], memory.vx[2], memory.vy[2]]).toEqual([12, 2, 0, 0]);
    expect([memory.x[3], memory.y[3]]).toEqual([12, -2]);
    expect(isRemembered(memory, state, 2)).toBe(true);
    // Seen elsewhere in round 1.
    put(state, 2, 3, 3, 4, 0);
    state.tick += 50;
    observe(memory, state, me, recordOf(state, [2]));
    expect([memory.x[2], memory.y[2]]).toEqual([3, 3]);
    // Round 2 begins: what was seen is gone, the spawns are back, with the tick of the reset.
    if (state.match === undefined) throw new Error('no match flow');
    state.match.round = 2;
    state.tick += 400;
    put(state, 2, -9, -9);
    observe(memory, state, me, recordOf(state, []));
    expect([memory.x[2], memory.y[2], memory.vx[2], memory.vy[2]]).toEqual([12, 2, 0, 0]);
    expect(isRemembered(memory, state, 2)).toBe(true);
    state.tick += KEPT_TICKS;
    expect(isRemembered(memory, state, 2)).toBe(true);
    state.tick += 1;
    expect(isRemembered(memory, state, 2)).toBe(false);
  });

  it('drops what it holds when the tick of the state goes back', () => {
    const state = duel();
    const memory = createMemory();
    const me = ch(state, 0);
    put(state, 2, 3, 3);
    observe(memory, state, me, recordOf(state, [2, 3]));
    state.tick = 10;
    observe(memory, state, me, recordOf(state, []));
    expect([memory.x[2], memory.y[2]]).toEqual([12, 2]);
  });

  it('writes nothing with no record or a record whose fog is off', () => {
    const state = duel();
    const memory = createMemory();
    const me = ch(state, 0);
    observe(memory, state, me, undefined);
    const off = recordOf(state, [2, 3]);
    off.fog = false;
    observe(memory, state, me, off);
    expect(isRemembered(memory, state, 2)).toBe(false);
    expect(isRemembered(memory, state, 3)).toBe(false);
  });
});

describe('the place a bot searches', () => {
  it('is the nearest remembered enemy, and none once the memory has expired', () => {
    const state = duel();
    blind(state);
    const memory = createMemory();
    const me = ch(state, 0);
    put(state, 0, -4, 0);
    put(state, 2, 8, 0);
    put(state, 3, -4, 6);
    observe(memory, state, me, recordOf(state, [2, 3]));
    put(state, 2, 13, 8);
    put(state, 3, 13, -8);
    const point = POINT();
    expect(searchFor(point, memory, state, me)).toBe(true);
    expect([point.x, point.y]).toEqual([-4, 6]);
    state.tick += KEPT_TICKS + 1;
    expect(searchFor(point, memory, state, me)).toBe(false);
  });

  it('goes to the lower id of two remembered enemies at one distance', () => {
    const state = duel();
    blind(state);
    const memory = createMemory();
    const me = ch(state, 0);
    put(state, 0, 0, 0);
    put(state, 2, 5, 0);
    put(state, 3, -5, 0);
    observe(memory, state, me, recordOf(state, [2, 3]));
    const point = POINT();
    expect(searchFor(point, memory, state, me)).toBe(true);
    expect([point.x, point.y]).toEqual([5, 0]);
  });

  it('is ahead of the last seen place along its velocity for as long as it was out of sight, up to PROJECT_TICKS', () => {
    const state = duel();
    blind(state);
    const memory = createMemory();
    const me = ch(state, 0);
    put(state, 0, -12, 5);
    put(state, 2, 0, 0, 6, -3);
    observe(memory, state, me, recordOf(state, [2, 3]));
    const point = POINT();
    // Out of sight for 12 ticks: 12/60 s at (6, -3) m/s.
    state.tick += 12;
    expect(searchFor(point, memory, state, me)).toBe(true);
    expect(point.x).toBeCloseTo(1.2, 9);
    expect(point.y).toBeCloseTo(-0.6, 9);
    // From PROJECT_TICKS on it stays: the enemy is not assumed to run on for 5 s.
    state.tick += 200;
    expect(searchFor(point, memory, state, me)).toBe(true);
    expect(point.x).toBeCloseTo((6 * PROJECT_TICKS) / 60, 9);
    expect(point.y).toBeCloseTo((-3 * PROJECT_TICKS) / 60, 9);
  });

  it('stays inside the arena, whatever the enemy was doing', () => {
    const state = duel();
    blind(state);
    const memory = createMemory();
    const me = ch(state, 0);
    // An enemy seen at the east wall, running east: the projected place is past the wall.
    put(state, 2, 14.8, 9.8, 12, 12);
    observe(memory, state, me, recordOf(state, [2, 3]));
    state.tick += PROJECT_TICKS;
    const point = POINT();
    expect(searchFor(point, memory, state, me)).toBe(true);
    expect(Math.abs(point.x)).toBeLessThanOrEqual(OPEN.size.width / 2 - 0.5);
    expect(Math.abs(point.y)).toBeLessThanOrEqual(OPEN.size.height / 2 - 0.5);
  });

  it('is the last seen place when the projected one is inside an obstacle', () => {
    const arena: ArenaDef = { ...OPEN, obstacles: [PILLAR] };
    const grid = buildNavGrid(arena);
    const state = duel();
    blind(state);
    const memory = createMemory();
    const me = ch(state, 0);
    put(state, 0, -12, 5);
    // Last seen pushing east along the pillar's row at 6 m/s: the sim's vx is the walking velocity before
    // collision, so 30 ticks on the projection is 3 m east, at (-0.25, 0.25), inside the pillar.
    put(state, 2, -3.25, 0.25, 6, 0);
    observe(memory, state, me, recordOf(state, [2, 3]));
    state.tick += PROJECT_TICKS;
    const point = POINT();
    expect(searchFor(point, memory, state, me, grid)).toBe(true);
    expect([point.x, point.y]).toEqual([-3.25, 0.25]);
    // Without the pillar the same enemy is searched for 3 m on.
    expect(searchFor(point, memory, state, me)).toBe(true);
    expect([point.x, point.y]).toEqual([-0.25, 0.25]);
  });
});

describe('a place the bot sees empty', () => {
  // The wall hides the south from the north: a bot at (-4, 0) sees (8, 0) and does not see (-4, -8).
  const SHADOW: ArenaDef = { ...OPEN, id: 'shadow', obstacles: [wall(-4, -4, 6, 1)] };
  const SHADOW_GRID = buildNavGrid(SHADOW);

  /**
   * Champion 0 at (-4, 0) has seen champion 2 at (8, 0) and champion 3 at (-4, -8), and has lost both. With
   * `swapped`, champion 2 was at (-4, -8) and champion 3 at (8, 0): the place that is kept has the lower id.
   */
  function twoPlaces(swapped = false): { state: GameState; memory: Memory; me: ChampionState } {
    const state = duel(SHADOW);
    const memory = createMemory();
    const me = ch(state, 0);
    put(state, 0, -4, 0);
    put(state, 1, -12, 8);
    put(state, swapped ? 3 : 2, 8, 0);
    put(state, swapped ? 2 : 3, -4, -8);
    observe(memory, state, me, recordOf(state, [2, 3]));
    // Both have moved off, out of the record.
    put(state, 2, 13, 8);
    put(state, 3, 13, -8);
    state.tick += 1;
    return { state, memory, me };
  }

  it('is forgotten, and the search turns to the next remembered place', () => {
    const { state, memory, me } = twoPlaces();
    const point = POINT();
    // From (2, 0) the nearest place is (8, 0), 6 m off, in plain view with nobody there: it goes. The
    // place the bot turns to is (-4, -8), 10 m off, behind the wall.
    put(state, 0, 2, 0);
    expect(searchFor(point, memory, state, me, SHADOW_GRID)).toBe(true);
    expect(isRemembered(memory, state, 2), 'the place seen empty').toBe(false);
    expect(isRemembered(memory, state, 3), 'the place it does not see').toBe(true);
    expect([point.x, point.y]).toEqual([-4, -8]);
  });

  it('is forgotten whether or not it is the nearest: a place seen empty farther than a hidden one goes too', () => {
    const { state, memory, me } = twoPlaces(true);
    const point = POINT();
    // (-4, -8), champion 2's, is hidden and 8 m off; (8, 0), champion 3's, is in view, 12 m off and empty.
    expect(searchFor(point, memory, state, me, SHADOW_GRID)).toBe(true);
    expect([point.x, point.y]).toEqual([-4, -8]);
    expect(isRemembered(memory, state, 2), 'the hidden place, the nearer').toBe(true);
    expect(isRemembered(memory, state, 3), 'the place seen empty, the farther').toBe(false);
  });

  it('is kept while no champion of the team sees it, and the search goes to it', () => {
    const { state, memory, me } = twoPlaces();
    memory.seenTick[2] = -1;
    const point = POINT();
    expect(searchFor(point, memory, state, me, SHADOW_GRID)).toBe(true);
    expect(isRemembered(memory, state, 3)).toBe(true);
    expect([point.x, point.y]).toEqual([-4, -8]);
  });

  it('is forgotten when an ally sees it empty and the bot does not', () => {
    const { state, memory, me } = twoPlaces();
    memory.seenTick[2] = -1;
    // Champion 1 stands south of the wall, with a clear line to (-4, -8).
    put(state, 1, -4, -6);
    const point = POINT();
    expect(searchFor(point, memory, state, me, SHADOW_GRID)).toBe(false);
    expect(isRemembered(memory, state, 3)).toBe(false);
  });

  it('is not forgotten for an ally that is dead: a dead champion gives no sight', () => {
    const { state, memory, me } = twoPlaces();
    memory.seenTick[2] = -1;
    put(state, 1, -4, -6);
    ch(state, 1).alive = false;
    const point = POINT();
    expect(searchFor(point, memory, state, me, SHADOW_GRID)).toBe(true);
    expect(isRemembered(memory, state, 3)).toBe(true);
  });

  it('is forgotten when the bot stands on it', () => {
    const { state, memory, me } = twoPlaces();
    memory.seenTick[2] = -1;
    put(state, 0, -4, -8);
    const point = POINT();
    expect(searchFor(point, memory, state, me, SHADOW_GRID)).toBe(false);
    expect(isRemembered(memory, state, 3)).toBe(false);
  });

  it('is the place the bot would walk to, the projected one, and not the last seen one', () => {
    const state = duel(SHADOW);
    const memory = createMemory();
    const me = ch(state, 0);
    put(state, 0, -4, 0);
    ch(state, 1).alive = false;
    // Seen south of the wall at (-7.5, -6), running east at 20 m/s: out of view for 30 ticks it is 10 m
    // on, at (2.5, -6), which the bot sees past the wall's east end; the last seen place it does not.
    put(state, 2, -7.5, -6, 20, 0);
    ch(state, 3).alive = false;
    observe(memory, state, me, recordOf(state, [2, 3]));
    put(state, 2, 13, 8);
    const point = POINT();
    expect(searchFor(point, memory, state, me, SHADOW_GRID), 'not yet projected: hidden').toBe(true);
    expect([point.x, point.y]).toEqual([-7.5, -6]);
    state.tick += PROJECT_TICKS;
    expect(searchFor(point, memory, state, me, SHADOW_GRID), 'projected into view: seen empty').toBe(false);
    expect(isRemembered(memory, state, 2)).toBe(false);
  });

  it('is forgotten for good: a place seen empty does not come back when the bot moves off', () => {
    const { state, memory, me } = twoPlaces();
    put(state, 0, 2, 0);
    searchFor(POINT(), memory, state, me, SHADOW_GRID);
    // The bot goes where it no longer sees (8, 0), behind the wall: the entry is gone, not hidden.
    put(state, 0, -4, -9);
    state.tick += 10;
    expect(isRemembered(memory, state, 2)).toBe(false);
  });
});

const FIELDS = (input: PlayerInput): string => `${input.moveX},${input.moveY},${input.aimX},${input.aimY},${input.buttons}`;

/** Thinks `count` times, a tick apart, moving the bot's champion `stride` metres along its move each time. */
function walk(bot: Bot, state: GameState, record: TeamSight, count: number, stride: number): PlayerInput[] {
  const me = ch(state, 0);
  const inputs: PlayerInput[] = [];
  for (let i = 0; i < count; i++) {
    state.tick++;
    const input = bot.think(state, record);
    inputs.push({ ...input });
    me.x += input.moveX * stride;
    me.y += input.moveY * stride;
  }
  return inputs;
}

describe('a bot that sees no enemy and remembers one', () => {
  // A place the bot sees with no enemy at it is forgotten (see `a place the bot sees empty`), so each scene
  // below keeps the place it searches out of the bot's sight, behind a wall, or the bot would drop it on its
  // first think. The coordinates are centres of the 0.5 m cells of the bots' grid (a multiple of 0.5 and
  // 0.25).
  /**
   * Champion 0 at (-10.25, 0.25) has just seen champion 2 at (8.25, 0.25), on the other side of the screen
   * (a wall from y -6 to 6 across the middle, so the line between them is blocked at y 0.25), and champion 3 is dead and seen. Its ally is dead, so what
   * the bot sees is what it sees itself.
   */
  function lostSight(): { state: GameState; bot: Bot } {
    const state = duel(SCREEN);
    ch(state, 3).alive = false;
    ch(state, 1).alive = false;
    put(state, 0, -10.25, 0.25);
    put(state, 2, 8.25, 0.25);
    const bot = createBot(0, 'hard', 7);
    const seen = recordOf(state, [2, 3]);
    for (let i = 0; i < 20; i++) {
      state.tick++;
      bot.think(state, seen);
    }
    expect(bot.inspect().intent, 'the bot engages what it sees').not.toBe('idle');
    // It steps out of sight, to the north.
    put(state, 2, 8.25, 12.25);
    return { state, bot };
  }

  it('walks to a place it cannot see, and stops where it sees it empty', () => {
    const { state, bot } = lostSight();
    const me = ch(state, 0);
    const hidden = recordOf(state, [3]);
    const place: Vec2 = { x: 8.25, y: 0.25 };
    let walked = 0;
    // The enemy was last seen at tick 1020 and the memory runs out at 1320: 300 thinks.
    for (let i = 0; i < 300; i++) {
      state.tick++;
      const sees = lineOfSight(state, me, place);
      const input = bot.think(state, hidden);
      const walking = input.moveX !== 0 || input.moveY !== 0;
      // It walks for as long as the place is hidden from it, with no reaction delay, and stands once it sees
      // nobody there: it does not go on to the place.
      expect(walking, `think ${i}, at (${me.x.toFixed(2)}, ${me.y.toFixed(2)})`).toBe(!sees);
      if (walking) walked++;
      me.x += input.moveX * 0.1;
      me.y += input.moveY * 0.1;
    }
    expect(walked, 'it walked a good way round the wall').toBeGreaterThan(50);
    expect(Math.hypot(place.x - me.x, place.y - me.y), 'it did not walk on to the place').toBeGreaterThan(5);
    expect(bot.inspect()).toEqual({ intent: 'idle', targetId: -1 });
  });

  it('keeps its aim and presses nothing while it searches', () => {
    const { state, bot } = lostSight();
    const me = ch(state, 0);
    for (const input of walk(bot, state, recordOf(state, [3]), 20, 0.1)) {
      expect([input.aimX, input.aimY, input.buttons]).toEqual([me.aimX, me.aimY, 0]);
    }
  });

  it('stands as it does with every enemy dead once the memory has expired', () => {
    const { state, bot } = lostSight();
    const dead = cloneState(state);
    ch(dead, 2).alive = false;
    const idle = createBot(0, 'hard', 7);
    // The memory runs out 300 ticks after the last sighting; a bot that is left alone for longer stands.
    state.tick += KEPT_TICKS + 1;
    dead.tick = state.tick;
    const hidden = recordOf(state, [3]);
    for (let i = 0; i < 40; i++) {
      state.tick++;
      dead.tick++;
      expect(FIELDS(bot.think(state, hidden)), `think ${i}`).toBe(FIELDS(idle.think(dead)));
    }
    expect(bot.inspect()).toEqual({ intent: 'idle', targetId: -1 });
    expect(ch(state, 0).x).toBe(-10.25);
  });

  it('walks to the last seen place of an enemy that was pushing along a pillar, and does not stand', () => {
    const state = duel({ ...OPEN, obstacles: [PILLAR] });
    ch(state, 3).alive = false;
    ch(state, 1).alive = false;
    // The enemy was west of the pillar, pushing east into it, and the bot is east of the pillar, so it does
    // not see the place.
    put(state, 0, 10.25, 0.25);
    put(state, 2, -3.25, 0.25, 6, 0);
    const bot = createBot(0, 'hard', 7);
    const seen = recordOf(state, [2, 3]);
    for (let i = 0; i < 20; i++) {
      state.tick++;
      bot.think(state, seen);
    }
    put(state, 2, -3.25, 12.25);
    // 30 ticks on, the projected place is inside the pillar: the bot goes to where it saw the enemy.
    const inputs = walk(bot, state, recordOf(state, [3]), 40, 0.1);
    // West, round the pillar: it may bear north or south to clear it, but it does not stand.
    for (const [i, input] of inputs.entries()) expect(input.moveX, `think ${i}`).toBe(-1);
  });

  it('goes for an enemy it sees again, and fights it', () => {
    const { state, bot } = lostSight();
    walk(bot, state, recordOf(state, [3]), 20, 0.1);
    put(state, 2, -4, 0);
    walk(bot, state, recordOf(state, [2, 3]), 30, 0);
    expect(bot.inspect()).toEqual({ intent: expect.not.stringMatching(/^idle$/), targetId: 2 });
  });

  it('heads for the nearer of two remembered enemies', () => {
    // A wall to the south and one to the east hide both places from the bot at (0.25, 0.25).
    const state = duel({ ...OPEN, obstacles: [wall(0.25, -2, 4, 0.5), wall(4, 0, 0.5, 4)] });
    ch(state, 1).alive = false;
    put(state, 0, 0.25, 0.25);
    put(state, 2, 10.25, 0.25);
    put(state, 3, 0.25, -3.75);
    const bot = createBot(0, 'hard', 7);
    const seen = recordOf(state, [2, 3]);
    for (let i = 0; i < 20; i++) {
      state.tick++;
      bot.think(state, seen);
    }
    put(state, 2, 13, 8);
    put(state, 3, 13, -8);
    const input = walk(bot, state, recordOf(state, []), 1, 0)[0] as PlayerInput;
    // South, round the wall to (0.25, -3.75), not east to (10.25, 0.25).
    expect(input.moveY).toBe(-1);
  });

  it('does not search with a record whose fog is off, or with none: it stands, as it does with every enemy dead', () => {
    for (const fogOff of [true, false]) {
      const state = duel();
      for (const id of [2, 3]) ch(state, id).alive = false;
      const bot = createBot(0, 'hard', 7);
      const record = fogOff ? recordOf(state, []) : undefined;
      if (record !== undefined) record.fog = false;
      const me = ch(state, 0);
      for (let i = 0; i < 20; i++) {
        state.tick++;
        const input = bot.think(state, record);
        expect(FIELDS(input), `think ${i}, ${fogOff ? 'fog off' : 'no record'}`).toBe(`0,0,${me.aimX},${me.aimY},0`);
      }
    }
  });
});

describe('a bot that has dropped a place it saw empty', () => {
  // The bot at (0.25, 0.25) has seen champion 2 at (6.25, 0.25), in the open, and champion 3 at (0.25, -8.25),
  // behind the wall to the south; then it lost both. Champion 2's place is the nearer (6 m, against 8.5 m).
  function twoPlaces(): { state: GameState; bot: Bot } {
    const state = duel({ ...OPEN, obstacles: [wall(0.75, -2, 4, 0.5)] });
    ch(state, 1).alive = false;
    put(state, 0, 0.25, 0.25);
    put(state, 2, 6.25, 0.25);
    put(state, 3, 0.25, -8.25);
    const bot = createBot(0, 'hard', 7);
    const seen = recordOf(state, [2, 3]);
    for (let i = 0; i < 20; i++) {
      state.tick++;
      bot.think(state, seen);
    }
    put(state, 2, 13, 8);
    put(state, 3, 13, -8);
    return { state, bot };
  }

  it('turns to the next remembered place: it does not walk to the nearer one it sees empty', () => {
    const { state, bot } = twoPlaces();
    const me = ch(state, 0);
    const inputs = walk(bot, state, recordOf(state, []), 30, 0.1);
    // Not east to (6.25, 0.25), which it sees from where it stands: round the wall's west end, which is
    // nearer, to the place it does not see.
    for (const [i, input] of inputs.entries()) {
      expect(input.moveX, `think ${i}`).toBeLessThanOrEqual(0);
      expect(input.buttons, `think ${i}`).toBe(0);
    }
    expect(me.x).toBeLessThan(0.25 - 0.5);
    expect(me.y).toBeLessThan(0.25 - 0.5);
    expect(bot.inspect()).toEqual({ intent: 'idle', targetId: -1 });
  });

  it('stands when it has dropped every place it remembers', () => {
    const { state, bot } = twoPlaces();
    const me = ch(state, 0);
    // Both places are in plain view from (6.25, -7.25), with nobody at either.
    put(state, 0, 6.25, -7.25);
    const inputs = walk(bot, state, recordOf(state, []), 10, 0);
    for (const [i, input] of inputs.entries()) {
      expect([input.moveX, input.moveY], `think ${i}`).toEqual([0, 0]);
    }
    expect([me.x, me.y]).toEqual([6.25, -7.25]);
  });
});

describe('a bot that searches dodges the bolts it sees', () => {
  // The bot at (-10.25, 0.25) searches for an enemy last seen at (8.25, 0.25), behind the screen. A bolt of
  // the other team flies at it from 8 m east, along its row, west of the screen. Frozen: nothing steps, the
  // bolt stays a threat on every think. `mode` says whether the bolt is there, and whether the record marks it.
  function searching(seed: number, mode: 'none' | 'marked' | 'unmarked'): string[] {
    const state = duel(SCREEN);
    ch(state, 1).alive = false;
    ch(state, 3).alive = false;
    put(state, 0, -10.25, 0.25);
    put(state, 2, 8.25, 0.25);
    const bot = createBot(0, 'hard', seed);
    const seen = recordOf(state, [2, 3]);
    for (let i = 0; i < 20; i++) {
      state.tick++;
      bot.think(state, seen);
    }
    put(state, 2, 8.25, 12.25);
    if (mode !== 'none') spawnBolt(state, { from: [-2.25, 0.25], dir: [-1, 0], lifetime: 120 });
    const record = recordOf(state, [3]);
    if (mode === 'marked') record.projectiles[0] = 1;
    const outputs: string[] = [];
    for (let i = 0; i < 60; i++) {
      state.tick++;
      outputs.push(FIELDS(bot.think(state, record)));
      expect(bot.inspect(), `${mode} think ${i}`).toEqual({ intent: 'idle', targetId: -1 });
    }
    return outputs;
  }

  it('steps aside from a bolt the record marks, and does not from one it does not mark', () => {
    // One coin a bolt decides whether the bot dodges it: eight seeds, so that some draw a yes.
    let differing = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const without = searching(seed, 'none');
      expect(searching(seed, 'unmarked'), `seed ${seed}: the bolt it does not see`).toEqual(without);
      searching(seed, 'marked').forEach((output, i) => {
        if (output === without[i]) return;
        differing++;
        // The sidestep is along the bolt's perpendicular: the bolt flies west, so a step north or south.
        expect(output, `seed ${seed} think ${i}`).toMatch(/^0,-?1,/);
      });
    }
    expect(differing, 'thinks on which reading the bolt changed the output').toBeGreaterThan(0);
  });
});

describe('a bot that has nothing to search for does not dodge', () => {
  // The dodge of a searching bot is the only change to the idle path: a bot with no record, or with a fog record
  // and nothing remembered, stands as it did with a bolt flying at it.
  function standingUnderFire(mode: 'no record' | 'nothing remembered', seed: number): string[] {
    const state = duel();
    ch(state, 1).alive = false;
    ch(state, 3).alive = false;
    put(state, 0, -10.25, 0.25);
    put(state, 2, 8.25, 0.25);
    if (mode === 'no record') ch(state, 2).alive = false;
    const bot = createBot(0, 'hard', seed);
    spawnBolt(state, { from: [-2.25, 0.25], dir: [-1, 0], lifetime: 120 });
    const record = recordOf(state, [3]);
    record.projectiles[0] = 1;
    const out: string[] = [];
    if (mode === 'nothing remembered') {
      // The memory of the spawns runs out 300 ticks on, and the enemy is not seen.
      bot.think(state, record);
      state.tick += KEPT_TICKS + 1;
    }
    for (let i = 0; i < 40; i++) {
      state.tick++;
      out.push(FIELDS(bot.think(state, mode === 'no record' ? undefined : record)));
    }
    return out;
  }

  for (const mode of ['no record', 'nothing remembered'] as const) {
    it(`stands with a bolt at it: ${mode}`, () => {
      for (let seed = 1; seed <= 8; seed++) {
        for (const output of standingUnderFire(mode, seed)) expect(output, `seed ${seed}`).toMatch(/^0,0,.*,0$/);
      }
    });
  }
});


describe('the orb contest counts a remembered enemy as near', () => {
  function upOrb(state: GameState, x: number, y: number): void {
    const match = state.match;
    if (match === undefined) throw new Error('no match flow');
    match.phaseTicks = 1300;
    match.orb = { x, y, taken: false };
  }

  it('does not count an enemy the bot neither sees nor remembers, and does count a remembered one', () => {
    const state = duel();
    const memory = createMemory();
    const me = ch(state, 0);
    put(state, 0, -4, 0);
    ch(state, 3).alive = false;
    put(state, 2, -4, -6);
    observe(memory, state, me, recordOf(state, [2, 3]));
    const orb: Vec2 = { x: 0, y: -6 };
    // Seen: it is 4 m from the orb and the bot 7.2 m, so the bot is not nearer.
    expect(nearerThanEnemies(state, me, orb, recordOf(state, [2, 3]), memory)).toBe(false);
    // Out of sight and moved off, but remembered where it was: still near.
    put(state, 2, 13, 8);
    expect(nearerThanEnemies(state, me, orb, recordOf(state, [3]), memory)).toBe(false);
    // Once the memory has run out, it does not exist for the bot.
    state.tick += KEPT_TICKS + 1;
    expect(nearerThanEnemies(state, me, orb, recordOf(state, [3]), memory)).toBe(true);
    // And with no memory handed in, an unseen enemy is not near, as before F5b.
    state.tick -= KEPT_TICKS + 1;
    expect(nearerThanEnemies(state, me, orb, recordOf(state, [3]))).toBe(true);
  });

  /**
   * The bot at (-3.75, 0.25) saw champion 2 at `seenAt`, which is 4 m from the orb at (0.25, -5.75) when
   * it is at (-3.75, -5.75) and 14 m when at (-3.75, 8.25); then it lost sight of it, and champion 2 went
   * to `wentTo`. The bot is 7.2 m from the orb. Returns the think it makes 20 thinks later, the bot at
   * rest.
   */
  function contest(seenAt: readonly [number, number], wentTo: readonly [number, number]): PlayerInput {
    // A wall between the bot and the place south of it keeps the bot from seeing that place empty, which
    // it would drop, and with it the enemy that makes the orb not its own. Its ally is dead for the same
    // reason: it would see what the bot does not.
    const state = duel({ ...OPEN, obstacles: [wall(-3, -3, 4, 0.5)] });
    ch(state, 1).alive = false;
    ch(state, 3).alive = false;
    put(state, 0, -3.75, 0.25);
    put(state, 2, seenAt[0], seenAt[1]);
    upOrb(state, 0.25, -5.75);
    const bot = createBot(0, 'hard', 7);
    walk(bot, state, recordOf(state, [2, 3]), 20, 0);
    put(state, 2, wentTo[0], wentTo[1]);
    const inputs = walk(bot, state, recordOf(state, [3]), 20, 0);
    return inputs[inputs.length - 1] as PlayerInput;
  }

  it('leaves the orb to a remembered enemy that was nearer to it, searching for it instead', () => {
    // Remembered 4 m from the orb, though it is now 14 m away: the bot is not nearer, and searches for
    // the place it saw it, south of it, behind the wall: round the wall's near end, to the west, where the
    // orb contest would take it east.
    const input = contest([-3.75, -5.75], [-3.75, 8.25]);
    expect([input.moveX, input.moveY]).toEqual([-1, -1]);
  });

  it('contests the orb when the remembered enemy was far from it, whatever stands near it now', () => {
    // Remembered 14 m from the orb, though it is now 4 m from it, unseen: the bot is nearer and walks to
    // the orb at (0.25, -5.75), to the south east of it, and not to the place it last saw the enemy
    // (to the north).
    const input = contest([-3.75, 8.25], [-3.75, -5.75]);
    expect([input.moveX, input.moveY]).toEqual([1, -1]);
  });
});
