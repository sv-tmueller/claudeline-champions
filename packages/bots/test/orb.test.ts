import { describe, expect, it } from 'vitest';
import { ORB_COLLECTIBLE_TICKS, ORB_WARNING_TICKS, cloneState, createTeamSight, step } from '@claudeline/sim';
import type { ChampionState, GameState, PlayerInput, TeamSight } from '@claudeline/sim';
import { createBot } from '../src/bot';
import type { Bot } from '../src/bot';
import { TIERS } from '../src/difficulty';
import type { Difficulty } from '../src/difficulty';
import { profileFor } from '../src/profile';
import { arena01, jsonKits } from './helpers';
import { OPEN, sceneOf } from './scenes';

// The orb rule of spec section 6 and bots.md (The energy orb), on frozen scenes with the orb on. A
// bot contests the orb when it is up (warned or collectible, #437: round phase, not taken, phaseTicks
// at least 1020, the tick of the warning; the sim lets a champion take it from 1200, which the bot
// never reads), no enemy is within the bot's own reach (alive, within rangeMax inclusive, clear shot of
// 0.5 m: `enemyInReach`), it is strictly nearer the orb than every alive enemy, and no living ally is nearer
// (a tie to the lower champion index, #476). The contest is
// observed with a twin: the same state but for `orb.taken = true`, thought on by a bot of the same
// seed. The contest is the first think on which the two streams differ; the rule changes the move
// only, so the aim and the buttons never differ.

const FIELDS = ['moveX', 'moveY', 'aimX', 'aimY', 'buttons'] as const;
type Row = readonly [number, number, number, number, number];

function rowOf(input: PlayerInput): Row {
  return [input.moveX, input.moveY, input.aimX, input.aimY, input.buttons];
}

function twinOf(state: GameState): GameState {
  const twin = cloneState(state);
  if (twin.match?.orb !== undefined) twin.match.orb.taken = true;
  return twin;
}

function thinkRows(bot: Bot, state: GameState, thinks: number): Row[] {
  const rows: Row[] = [];
  for (let i = 0; i < thinks; i++) rows.push(rowOf(bot.think(state)));
  return rows;
}

interface Diff {
  /** The first think on which the two streams differ, or -1. */
  first: number;
  /** The fields that differ over the whole window. */
  fields: Set<string>;
}

function diffOf(a: readonly Row[], b: readonly Row[]): Diff {
  let first = -1;
  const fields = new Set<string>();
  for (let i = 0; i < a.length; i++) {
    const x = a[i] as Row;
    const y = b[i] as Row;
    for (let f = 0; f < FIELDS.length; f++) {
      if (x[f] !== y[f]) {
        fields.add(FIELDS[f] as string);
        if (first < 0) first = i;
      }
    }
  }
  return { first, fields };
}

/** Thinks past the delay on which a contest has shown. */
const WINDOW = 25;

/** A fresh bot of champion `id` (default 0) on the state against its twin, over the delay of the tier and a window. */
function contest(state: GameState, tier: Difficulty = 'hard', seed = 1, id = 0): Diff {
  const thinks = TIERS[tier].delay + WINDOW;
  const a = thinkRows(createBot(id, tier, seed), state, thinks);
  const b = thinkRows(createBot(id, tier, seed), twinOf(state), thinks);
  return diffOf(a, b);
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

const hargrim = (options: Parameters<typeof sceneOf>[2]) => sceneOf('hargrim', 4, options);

/**
 * The base contest: Hargrim 3 m west of the orb at (0, 2.5), its enemy 8 m south of it and 8.5 m
 * from the orb. 8 m is past every opener band of Hargrim, so the bot presses nothing and walks.
 */
const ME: readonly [number, number] = [-3, 2.5];
const FAR_ENEMY: readonly [number, number] = [-3, -5.5];

describe('a bot contests the energy orb when it is up, nothing is in reach and it is nearer', () => {
  it.each(['easy', 'normal', 'hard'] as const)(
    'walks to the orb exactly `delay` thinks after the warning (%s)',
    (tier) => {
      const delay = TIERS[tier].delay;
      const a = hargrim({ me: ME, enemy: FAR_ENEMY, orb: { phaseTicks: ORB_WARNING_TICKS - 1 } });
      const b = twinOf(a);
      const botA = createBot(0, tier, 1);
      const botB = createBot(0, tier, 1);
      // Settled with the warning not yet given: the streams are the same.
      expect(diffOf(thinkRows(botA, a, 60), thinkRows(botB, b, 60)).first).toBe(-1);
      (a.match as NonNullable<GameState['match']>).phaseTicks = ORB_WARNING_TICKS;
      (b.match as NonNullable<GameState['match']>).phaseTicks = ORB_WARNING_TICKS;
      const diff = diffOf(thinkRows(botA, a, delay + WINDOW), thinkRows(botB, b, delay + WINDOW));
      // The decision of the first think reaches the legs `delay` thinks later, and only the move.
      expect(diff.first).toBe(delay);
      expect([...diff.fields].every((f) => f === 'moveX' || f === 'moveY')).toBe(true);
    },
  );

  it('takes the orb: the stepped match emits orbTaken for the bot, the enemy idle', () => {
    const state = hargrim({ me: ME, enemy: FAR_ENEMY, orb: {} });
    const bot = createBot(0, 'normal', 1);
    const idle: PlayerInput = { moveX: 0, moveY: 0, aimX: 0, aimY: 0, buttons: 0 };
    let taker = -1;
    for (let t = 0; t < 300 && taker < 0; t++) {
      const input = bot.think(state);
      step(state, [{ ...input }, idle, idle, idle]);
      const event = state.events.find((e) => e.type === 'orbTaken');
      if (event?.type === 'orbTaken') taker = event.championId;
    }
    expect(taker).toBe(0);
  });

  it('contests as a bot with no kit and no profile entry', () => {
    // The default profile reaches 8 m: the enemy is 9 m away.
    const state = sceneOf('dummy', 4, { me: ME, enemy: [ME[0], ME[1] - 9], orb: {} });
    expect(contest(state).first).toBe(TIERS.hard.delay);
  });
});

describe("the threat: an enemy within the bot's own reach, inclusive, with a clear shot", () => {
  // The reach of the bot is the profile of the shipped kit, not the table entry.
  const reach = profileFor('hargrim', jsonKits().find((k) => k.id === 'hargrim')).rangeMax;
  const at = (distance: number) =>
    hargrim({ me: ME, enemy: [ME[0], ME[1] - distance], orb: {} });

  it('has a reach that leaves room for the scenes below', () => {
    expect(reach).toBeGreaterThan(1);
    expect(reach).toBeLessThan(3.5);
  });

  it('does not contest with an enemy at exactly rangeMax', () => {
    expect(contest(at(reach)).first).toBe(-1);
  });

  it('contests with the enemy 0.05 m beyond rangeMax', () => {
    expect(contest(at(reach + 0.05)).first).toBe(TIERS.hard.delay);
  });

  it('contests with an enemy within rangeMax but behind a wall: no clear shot', () => {
    // Arena 01's rect at (-8, 0), 1 m by 3 m, blocks projectiles: Hargrim touches it on the east, the
    // enemy on the west, 2 m from Hargrim (within the reach of the shipped kit, inclusive), and
    // farther from the orb.
    const state = hargrim({ arena: arena01, me: [-7, 0], enemy: [-9, 0], orb: {} });
    expect(contest(state).first).toBe(TIERS.hard.delay);
  });

  it('does not contest with the same enemy in the open', () => {
    const state = hargrim({ arena: OPEN, me: [-7, 0], enemy: [-9, 0], orb: {} });
    expect(contest(state).first).toBe(-1);
  });
});

describe('the bot must be strictly nearer the orb than every alive enemy', () => {
  // The bot is 3 m from the orb; the enemy stands `r` m north of it, 4.2 m or more from the bot and
  // in a direction from the bot that is not the direction of the orb.
  const state = (r: number) => hargrim({ me: ME, enemy: [0, 2.5 + r], orb: {} });
  it('does not contest with an enemy 0.05 m nearer', () => {
    expect(contest(state(2.95)).first).toBe(-1);
  });

  it('does not contest on a mirror tie', () => {
    expect(contest(state(3)).first).toBe(-1);
  });

  it('contests with an enemy 0.05 m farther', () => {
    expect(contest(state(3.05)).first).toBe(TIERS.hard.delay);
  });

  it('does not contest when a second enemy, not the target, is nearer', () => {
    const s = state(3.05);
    const second = s.champions[3] as ChampionState;
    second.alive = true;
    second.x = 2;
    second.y = 2.5;
    expect(contest(s).first).toBe(-1);
  });

  it('contests when the nearer enemy is dead', () => {
    const s = state(3.05);
    const dead = s.champions[3] as ChampionState;
    dead.alive = false;
    dead.x = 2;
    dead.y = 2.5;
    expect(contest(s).first).toBe(TIERS.hard.delay);
  });

});

// The ally rule (#476, decision 13 (a) of #432): of the allies that are alive, only the one nearest the
// orb contests it, and on a tie the lower champion index. The others keep their normal think. Champion 0
// is Hargrim, champion 1 its dummy ally, which contests as a bot with no kit does (the default profile
// reaches 8 m, and the enemy is 8.25 m or more from either).
describe('only the ally nearest the orb contests it, a tie to the lower champion index', () => {
  const NEARER: readonly [number, number] = [-1, 2.5];
  const MIRROR: readonly [number, number] = [3, 2.5];
  const delay = TIERS.hard.delay;

  it('leaves the orb to an ally that is nearer, and the nearer ally contests it', () => {
    const s = hargrim({ me: ME, enemy: FAR_ENEMY, ally: NEARER, orb: {} });
    // Both are nearer than the enemy; champion 0 is 3 m from the orb, champion 1 is 1 m.
    expect(contest(s, 'hard', 1, 0).first).toBe(-1);
    expect(contest(s, 'hard', 1, 1).first).toBe(delay);
  });

  it('contests as the nearer of the two when the ally is the farther one', () => {
    const s = hargrim({ me: [-1, 2.5], enemy: [-3, -6.5], ally: [-3, 2.5], orb: {} });
    expect(contest(s, 'hard', 1, 0).first).toBe(delay);
    expect(contest(s, 'hard', 1, 1).first).toBe(-1);
  });

  it('gives a tie to the lower champion index: champion 0 contests, champion 1 does not', () => {
    const s = hargrim({ me: ME, enemy: FAR_ENEMY, ally: MIRROR, orb: {} });
    expect(contest(s, 'hard', 1, 0).first).toBe(delay);
    expect(contest(s, 'hard', 1, 1).first).toBe(-1);
  });

  it('counts only a living ally: a dead one that is nearer leaves the orb to the bot', () => {
    const s = hargrim({ me: ME, enemy: FAR_ENEMY, ally: NEARER, orb: {} });
    (s.champions[1] as ChampionState).alive = false;
    expect(contest(s, 'hard', 1, 0).first).toBe(delay);
  });

  it('applies from the warning, at tick 1100, as it does to the collectible orb', () => {
    const s = hargrim({ me: ME, enemy: FAR_ENEMY, ally: NEARER, orb: { phaseTicks: 1100 } });
    expect(contest(s, 'hard', 1, 0).first).toBe(-1);
    expect(contest(s, 'hard', 1, 1).first).toBe(delay);
  });

  it('is the same with the fog on: an ally is always in the record of its team', () => {
    const s = hargrim({ me: ME, enemy: FAR_ENEMY, ally: NEARER, orb: {} });
    const thinks = delay + WINDOW;
    const under = (id: number, state: GameState): Row[] => {
      const bot = createBot(id, 'hard', 1);
      const rows: Row[] = [];
      for (let i = 0; i < thinks; i++) rows.push(rowOf(bot.think(state, recordOf(state, []))));
      return rows;
    };
    expect(diffOf(under(0, s), under(0, twinOf(s))).first).toBe(-1);
    expect(diffOf(under(1, s), under(1, twinOf(s))).first).toBe(delay);
  });
});

describe('the orb is walked to from the warning, and the take is the sim\'s from tick 1200', () => {
  const at = (orb: NonNullable<Parameters<typeof sceneOf>[2]>['orb']) =>
    hargrim({ me: ME, enemy: FAR_ENEMY, orb });

  it('does not walk before the warning, up to tick 1019, and walks from tick 1020 (#437)', () => {
    expect(ORB_WARNING_TICKS).toBe(1020);
    for (const phaseTicks of [0, 500, 1019]) {
      expect(contest(at({ phaseTicks })).first, `tick ${phaseTicks}`).toBe(-1);
    }
    for (const phaseTicks of [1020, 1021, 1100, 1199]) {
      expect(contest(at({ phaseTicks })).first, `tick ${phaseTicks}`).toBe(TIERS.hard.delay);
    }
  });

  it('walks at tick 1200 and later as it did before: the same moves as from the warning', () => {
    for (const phaseTicks of [1200, 1201, 4000]) {
      expect(contest(at({ phaseTicks })).first, `tick ${phaseTicks}`).toBe(TIERS.hard.delay);
    }
    const thinks = TIERS.hard.delay + WINDOW;
    const warned = thinkRows(createBot(0, 'hard', 1), at({ phaseTicks: 1100 }), thinks);
    const up = thinkRows(createBot(0, 'hard', 1), at({ phaseTicks: ORB_COLLECTIBLE_TICKS }), thinks);
    expect(warned).toEqual(up);
  });

  it('walks toward the orb point: east along y 2.5 from 3 m west of it', () => {
    const rows = thinkRows(createBot(0, 'hard', 1), at({ phaseTicks: 1100 }), TIERS.hard.delay + WINDOW);
    const last = rows[rows.length - 1] as Row;
    expect([last[0], last[1]]).toEqual([1, 0]);
  });

  it('does not contest an orb that is taken', () => {
    const s = at({ taken: true });
    const thinks = TIERS.hard.delay + WINDOW;
    // The stream with the orb taken differs from the one with it up from the first think of the contest:
    // the bot does not walk to a taken orb (this fails if a taken orb is contested).
    expect(diffOf(thinkRows(createBot(0, 'hard', 1), at({}), thinks), thinkRows(createBot(0, 'hard', 1), s, thinks)).first).toBe(TIERS.hard.delay);
    // And it must not walk to (0, 2.5).
    const walkers = thinkRows(createBot(0, 'hard', 1), s, 40).filter((r) => r[0] > 0 && r[1] === 0);
    expect(walkers).toEqual([]);
  });

  it('does not contest in any phase but the round', () => {
    for (const phase of ['warmup', 'roundEnd', 'matchEnd'] as const) {
      expect(contest(at({ phase, phaseTicks: 5000 })).first, phase).toBe(-1);
    }
  });

  it('plays free play, with no match flow, as it does with the orb off', () => {
    const free = hargrim({ me: ME, enemy: FAR_ENEMY });
    expect(free.match).toBeUndefined();
    const taken = at({ taken: true });
    const a = thinkRows(createBot(0, 'hard', 1), free, 40);
    const b = thinkRows(createBot(0, 'hard', 1), taken, 40);
    expect(diffOf(a, b).first).toBe(-1);
  });

  it('plays a match flow with no orb as it does with the orb off', () => {
    const noOrb = at({});
    delete (noOrb.match as NonNullable<GameState['match']>).orb;
    const a = thinkRows(createBot(0, 'hard', 1), noOrb, 40);
    const b = thinkRows(createBot(0, 'hard', 1), twinOf(at({})), 40);
    expect(diffOf(a, b).first).toBe(-1);
  });
});

describe('the reaction delay carries the contest, and the act time checks it again', () => {
  it('never walks to an orb taken inside the delay', () => {
    const tier = 'hard';
    const a = hargrim({ me: ME, enemy: FAR_ENEMY, orb: { phaseTicks: ORB_WARNING_TICKS - 1 } });
    const b = twinOf(a);
    const botA = createBot(0, tier, 1);
    const botB = createBot(0, tier, 1);
    expect(diffOf(thinkRows(botA, a, 60), thinkRows(botB, b, 60)).first).toBe(-1);
    // The orb is warned for one think, then gone: the decision to walk is in the ring, and the
    // bot must not act on it.
    (a.match as NonNullable<GameState['match']>).phaseTicks = ORB_WARNING_TICKS;
    (b.match as NonNullable<GameState['match']>).phaseTicks = ORB_WARNING_TICKS;
    (b.match as NonNullable<GameState['match']>).orb!.taken = true;
    const rowsA = thinkRows(botA, a, 1);
    (a.match as NonNullable<GameState['match']>).orb!.taken = true;
    rowsA.push(...thinkRows(botA, a, TIERS[tier].delay + WINDOW - 1));
    const rowsB = thinkRows(botB, b, TIERS[tier].delay + WINDOW);
    expect(diffOf(rowsA, rowsB).first).toBe(-1);
  });
});

describe('only the move is replaced', () => {
  it('a retreating Hargrim nearer the orb walks to it and still presses Iron Hide as its twin does', () => {
    const state = sceneOf('hargrim', 4, {
      me: [-3, 2.5],
      enemy: [-3, -2.5],
      ready: ['R'],
      health: 0.2,
      orb: {},
    });
    const a = thinkRows(createBot(0, 'hard', 1), state, TIERS.hard.delay + WINDOW);
    const b = thinkRows(createBot(0, 'hard', 1), twinOf(state), TIERS.hard.delay + WINDOW);
    const diff = diffOf(a, b);
    expect(diff.first).toBe(TIERS.hard.delay);
    expect([...diff.fields].every((f) => f === 'moveX' || f === 'moveY')).toBe(true);
    // Iron Hide is pressed (R is the button of the row) by both, on the same thinks.
    expect(a.filter((r) => r[4] !== 0).length).toBeGreaterThan(0);
    expect(a.map((r) => r[4])).toEqual(b.map((r) => r[4]));
  });
});

describe('the pre-walk is the contest rule of #225 from tick 1020: the same threat and nearer tests', () => {
  const WARNED = 1100;

  it('does not walk with an enemy within its reach, inclusive, at tick 1100', () => {
    const reach = profileFor('hargrim', jsonKits().find((k) => k.id === 'hargrim')).rangeMax;
    const at = (distance: number) =>
      hargrim({ me: ME, enemy: [ME[0], ME[1] - distance], orb: { phaseTicks: WARNED } });
    expect(contest(at(reach)).first).toBe(-1);
    expect(contest(at(reach + 0.05)).first).toBe(TIERS.hard.delay);
  });

  it('does not walk when an enemy is nearer the orb, or as near, at tick 1100', () => {
    const at = (r: number) => hargrim({ me: ME, enemy: [0, 2.5 + r], orb: { phaseTicks: WARNED } });
    expect(contest(at(2.95)).first).toBe(-1);
    expect(contest(at(3)).first).toBe(-1);
    expect(contest(at(3.05)).first).toBe(TIERS.hard.delay);
  });

  it('does not walk when a second enemy, not the target, is nearer the orb, at tick 1100', () => {
    const s = hargrim({ me: ME, enemy: [0, 5.55], orb: { phaseTicks: WARNED } });
    const second = s.champions[3] as ChampionState;
    second.alive = true;
    second.x = 2;
    second.y = 2.5;
    expect(contest(s).first).toBe(-1);
  });

  it('does not walk in any phase but the round, or to an orb that is taken, at tick 1100', () => {
    for (const phase of ['warmup', 'roundEnd', 'matchEnd'] as const) {
      expect(contest(hargrim({ me: ME, enemy: FAR_ENEMY, orb: { phase, phaseTicks: WARNED } })).first, phase).toBe(-1);
    }
    const taken = hargrim({ me: ME, enemy: FAR_ENEMY, orb: { phaseTicks: WARNED, taken: true } });
    const walkers = thinkRows(createBot(0, 'hard', 1), taken, 40).filter((r) => r[0] > 0 && r[1] === 0);
    expect(walkers).toEqual([]);
  });

  it('does not walk in free play, or in a match with no orb, at any tick', () => {
    const free = hargrim({ me: ME, enemy: FAR_ENEMY });
    const noOrb = hargrim({ me: ME, enemy: FAR_ENEMY, orb: { phaseTicks: WARNED } });
    delete (noOrb.match as NonNullable<GameState['match']>).orb;
    const taken = hargrim({ me: ME, enemy: FAR_ENEMY, orb: { phaseTicks: WARNED, taken: true } });
    const reference = thinkRows(createBot(0, 'hard', 1), taken, 40);
    expect(thinkRows(createBot(0, 'hard', 1), free, 40)).toEqual(reference);
    expect(thinkRows(createBot(0, 'hard', 1), noOrb, 40)).toEqual(reference);
  });
});

describe('a bot that starts at the warning is on the orb when the sim lets it take it', () => {
  /** Steps a match from `phaseTicks` with bot 0 against idle champions; the phase tick after the step that takes the orb, or -1. */
  function takenAt(phaseTicks: number): number {
    const state = hargrim({ me: ME, enemy: FAR_ENEMY, orb: { phaseTicks } });
    const bot = createBot(0, 'hard', 1);
    const idle: PlayerInput = { moveX: 0, moveY: 0, aimX: 0, aimY: 0, buttons: 0 };
    for (let t = 0; t < 400; t++) {
      const input = bot.think(state);
      step(state, [{ ...input }, idle, idle, idle]);
      if (state.events.some((e) => e.type === 'orbTaken' && e.championId === 0)) {
        return (state.match as NonNullable<GameState['match']>).phaseTicks;
      }
    }
    return -1;
  }

  it('takes it on the first step that can take it when it starts 3 m away at tick 1020', () => {
    // The step that starts at phaseTicks 1200 is the first the sim lets take it, and it ends at 1201.
    expect(takenAt(ORB_WARNING_TICKS)).toBe(ORB_COLLECTIBLE_TICKS + 1);
  });

  it('takes it later when it starts at tick 1200 from the same place: the walk is what the warning saves', () => {
    expect(takenAt(ORB_COLLECTIBLE_TICKS)).toBeGreaterThan(ORB_COLLECTIBLE_TICKS + 10);
  });
});

describe('the pre-walk reads a remembered enemy under fog (#409)', () => {
  /**
   * The bot at (-3.75, 0.25) saw champion 2 at `seenAt` for 20 thinks at tick 1100, then lost sight of
   * it, and champion 2 went to `wentTo`. The orb is at (0, -5.75), 7.1 m from the bot; `seenAt` is 3.75
   * m from the orb when it is at (-3.75, -5.75) and 14 m when at (-3.75, 8.25). Returns the move of the
   * think 20 thinks later.
   */
  function moveAfterLosingSight(seenAt: readonly [number, number], wentTo: readonly [number, number]): readonly [number, number] {
    // A wall between the bot and the place south of it keeps the bot from seeing that place empty, which
    // it would drop (#439), and with it the enemy that makes the orb not its own.
    const arena = { ...OPEN, obstacles: [{ type: 'rect' as const, x: -3, y: -3, w: 4, h: 0.5, height: 2, blocksProjectiles: true }] };
    const state = hargrim({ me: [-3.75, 0.25], enemy: seenAt, arena, orb: { phaseTicks: 1100 } });
    // The ring's end circle keeps the orb of a scene off y -5.75: put it there by hand.
    (state.match as NonNullable<GameState['match']>).orb = { x: 0, y: -5.75, taken: false };
    const bot = createBot(0, 'hard', 7);
    const think = (record: TeamSight) => {
      state.tick++;
      return bot.think(state, record);
    };
    for (let i = 0; i < 20; i++) think(recordOf(state, [2]));
    const enemy = state.champions[2] as ChampionState;
    enemy.x = wentTo[0];
    enemy.y = wentTo[1];
    let input = think(recordOf(state, []));
    for (let i = 0; i < 19; i++) input = think(recordOf(state, []));
    return [input.moveX, input.moveY];
  }

  it('leaves the orb to an enemy it remembers nearer to it, and searches for the place it saw it', () => {
    // Round the wall's near end, to the west, where the walk to the orb would go east.
    expect(moveAfterLosingSight([-3.75, -5.75], [-3.75, 8.25])).toEqual([-1, -1]);
  });

  it('walks to the orb when the enemy it remembers was far from it, whatever stands near it now', () => {
    expect(moveAfterLosingSight([-3.75, 8.25], [-3.75, -5.75])).toEqual([1, -1]);
  });
});
