import { describe, expect, it } from 'vitest';
import { createMatch, createTeamSight, parseArenaDef, step, teamSight } from '@claudeline/sim';
import type { ArenaDef, ChampionState, GameState, PlayerInput, TeamId, TeamSight } from '@claudeline/sim';
import arena03Json from '../../../data/arenas/arena03.json';
import { createBot } from '../src/bot';
import type { Bot } from '../src/bot';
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

function duel(arena: ArenaDef, a: readonly [number, number], b: readonly [number, number]): Duel {
  const state = createMatch(
    {
      teamSize: 2,
      roundsToWin: 3,
      players: [
        { championId: 'hargrim', team: 'A' },
        { championId: 'quillon', team: 'A' },
        { championId: 'hargrim', team: 'B' },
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
  for (const id of [1, 3]) (state.champions[id] as ChampionState).alive = false;
  // The round is in its sudden death: the ring holds at its end circle.
  (state.match as NonNullable<GameState['match']>).ring = { x: 0, y: 0, radius: END_RADIUS, damagePerTick: 10 / 60 };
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

  it('meet on arena02, where the end circle is open, with no change', () => {
    const d = duel(arena02, [-2.5, 0], [2.5, 0]);
    expect(ticksToMeet(d, 1)).toBe(0);
  });
});
