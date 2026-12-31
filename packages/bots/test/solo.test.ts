import { describe, expect, it } from 'vitest';
import { arena01, createRun, nineKits } from './helpers';
import { NINE_SET, expectNoStall, play } from './press-oracle';

// The 1v1 (#535): a bot with no ally. Each of the nine plays the next one of the list, so each plays on both teams,
// to one round win. `play` puts every press of every tick through the press oracle, the rows for allies included.
const IDS = nineKits().map((kit) => kit.id);
const PAIRS = IDS.map((id, i) => [id, IDS[(i + 1) % IDS.length] as string] as const);
// The first rounds took 503 to 1127 ticks. A round to sudden death ends by about 7400, and a drawn round plays again.
const BUDGET_TICKS = 10_000;

describe('a bot without an ally', () => {
  it.each(PAIRS)('%s against %s: both fight, and the round has a winner', { timeout: 30_000 }, (mine, other) => {
    const run = createRun([101, 102], ['normal', 'normal'], 7, {
      config: {
        teamSize: 1,
        roundsToWin: 1,
        players: [{ championId: mine, team: 'A' }, { championId: other, team: 'B' }],
      },
      kits: NINE_SET.kits(),
      arena: arena01,
    });
    const played = play(NINE_SET, run, BUDGET_TICKS);
    expect(played.state.match?.phase, played.summary).toBe('matchEnd');
    expect(Math.min(...played.started), `both cast: ${played.summary}`).toBeGreaterThan(0);
    // Binding Sigil needs a target beside an ally (roster-v1), and Dawnbloom an ally to heal.
    expect([played.slots['lumeth:Q'], played.slots['lumeth:F']], played.summary).toEqual([undefined, undefined]);
    expect(played.tally.blockedEscapes, played.summary).toBe(0);
    expectNoStall(played);
  });
});
