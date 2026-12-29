import { createMatch, createMatchNumbers, step, type MatchNumbers, type TeamId } from '@claudeline/sim';
import { describe, expect, it } from 'vitest';
import { createLocalNumbers } from '../packages/client/src/local-numbers';
import { Harness, smallArenaData } from '../packages/server/test/loopback';

// The scoreboard's damage, healing and hit rate are counted in two places: in the page for a bot match
// (local-numbers.ts), and in the room of the server for an online one. This plays one match through both.

const ARENA_ID = 'arena02';

describe("the count of the bot match and the server's", () => {
  it('give the same totals for the same seed and inputs, at every snapshot, for both teams', { timeout: 60_000 }, () => {
    const data = smallArenaData();
    const harness = new Harness({ entropy: 3, roundsToWin: 2, data });
    const host = harness.client();
    host.create('Ada');
    harness.flush();
    host.send({ t: 'settings', settings: { teamSize: 3, arenaId: ARENA_ID, difficulty: 'normal' } });
    const guest = harness.client();
    guest.join('Bo');
    harness.flush();
    // A healer, so that both columns move.
    host.send({ t: 'select', team: 'A', championId: 'lumeth' });
    guest.send({ t: 'select', team: 'B', championId: 'lumeth' });
    harness.flush();
    for (const p of [host, guest]) p.send({ t: 'ready', ready: true });
    harness.flush();
    for (let i = 0; harness.room.phase === 'match'; i++) {
      if (i > 60_000) throw new Error('the match did not end');
      harness.playFrame([host, guest]);
    }

    const { config, seed, inputs, matchEndedAt } = harness.observed;
    const arena = data.arenas.find((a) => a.id === ARENA_ID);
    if (config === null || seed === null || matchEndedAt === null || arena === undefined) throw new Error('no match was observed');
    const state = createMatch(config, arena, seed, data.kits);
    const sides = [host, guest].map((client) => {
      const shown: MatchNumbers = createMatchNumbers(state.champions, client.team as TeamId);
      const sent = new Map(client.of('snapshot').map((s) => [s.tick, s.numbers]));
      return { shown, sent, local: createLocalNumbers(state, client.team, shown), compared: 0 };
    });
    while (state.tick < matchEndedAt) {
      step(state, inputs.get(state.tick + 1) ?? []);
      for (const side of sides) {
        side.local.count(state);
        const numbers = side.sent.get(state.tick);
        if (numbers === undefined) continue;
        expect(side.shown, `the numbers at tick ${state.tick}`).toEqual(numbers);
        side.compared++;
      }
    }
    for (const side of sides) expect(side.compared).toBe(side.sent.size);
    const totals = sides[0]?.shown;
    expect(sides[1]?.shown).toEqual(totals);
    for (const column of ['damage', 'healing', 'hits', 'attempts'] as const) {
      expect(Math.max(...(totals?.[column] ?? [])), column).toBeGreaterThan(0);
    }
  });
});
