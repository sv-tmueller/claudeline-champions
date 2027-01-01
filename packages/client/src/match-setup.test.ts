import {
  DEFAULT_ROUNDS_TO_WIN,
  createTeamSight,
  orbPointFor,
  parseArenaDef,
  step,
  teamSight,
  type ArenaDef,
  type GameState,
  type KitDef,
  type MatchConfig,
  type PlayerInput,
} from '@claudeline/sim';
import { describe, expect, it } from 'vitest';
import lockworksJson from '../../../data/arenas/lockworks.json';
import meridianJson from '../../../data/arenas/meridian.json';
import quarryJson from '../../../data/arenas/quarry.json';
import arena01Json from '../../../data/test-arenas/arena01.json';
import arena02Json from '../../../data/test-arenas/arena02.json';
import arena03Json from '../../../data/test-arenas/arena03.json';
import orbsJson from '../../../data/orbs.json';
import { createBotDriver, createBotSights, updateBotSights } from './bot-driver';
import type { Launch } from './launch';
import { LOCAL_SEED, createLocalMatch, playableTeamSize } from './match-setup';
import {
  BRIMWICK_KIT,
  DURNHAL_KIT,
  HARGRIM_KIT,
  LUMETH_KIT,
  ONDREL_KIT,
  QUILLON_KIT,
  SKERROW_KIT,
  TEST_KITS,
  WRENNA_KIT,
  YSMEER_KIT,
} from './test-kits';

const arena = parseArenaDef(arena01Json);
const arena02 = parseArenaDef(arena02Json);
// The tick budget of e2e/match-end.spec.ts for the default match to its result screen: the headless end
// tick, 5476 (also with the energy orb on and the bots of #225 that contest it: its rounds end at 989, 1395, 1144 and 1052, one of them past tick 1200 and nobody takes the orb), plus two rounds of about 1000 and one of about 7000, rounded up to 1000 (as every other row's).
const MATCH_END_BUDGET_TICKS = 15_000;

function launch(champion: string, scene: Launch['scene'] = 'match'): Launch {
  return { scene, champion, opponent: 'hargrim', difficulty: 'normal', allyDifficulty: 'normal', arena: 'arena01', teamSize: 2 };
}

function launch3(champion: string, arenaId = 'arena01'): Launch {
  return { scene: 'match', champion, opponent: 'hargrim', difficulty: 'normal', allyDifficulty: 'normal', arena: arenaId, teamSize: 3 };
}

// The kits of the 3v3 roster: Lumeth is in it, and `createMatch` accepts a champion with no kit, so a
// test that leaves hers out would quietly play a Lumeth with no abilities and wrong figures.
const KITS_3V3: readonly KitDef[] = [...TEST_KITS, LUMETH_KIT];

// The 3v3 of the bots package, copied from packages/bots/test/helpers.ts, function configLumeth3v3
// (the `lumeth3v3` row of the identity harness; docs/architecture/bots.md names it too). The client
// cannot import a bots test, so the Hargrim pick must equal this literal by an assertion, not by
// import.
const BOTS_CONFIG_3V3: MatchConfig = {
  teamSize: 3,
  players: [
    { championId: 'hargrim', team: 'A' },
    { championId: 'quillon', team: 'A' },
    { championId: 'lumeth', team: 'A' },
    { championId: 'hargrim', team: 'B' },
    { championId: 'quillon', team: 'B' },
    { championId: 'lumeth', team: 'B' },
  ],
};

describe('createLocalMatch', () => {
  it('puts the pick on team A with an ally bot of the other kit and two enemy bots', () => {
    const { state, botIds } = createLocalMatch(launch('hargrim'), arena, TEST_KITS);
    expect(state.champions.map((c) => [c.championId, c.team])).toEqual([
      ['hargrim', 'A'],
      ['quillon', 'A'],
      ['hargrim', 'B'],
      ['quillon', 'B'],
    ]);
    expect(botIds).toEqual([1, 2, 3]);
  });

  it('gives the ally bot the hargrim kit when the pick is quillon', () => {
    const { state } = createLocalMatch(launch('quillon'), arena, TEST_KITS);
    expect(state.champions.map((c) => c.championId)).toEqual(['quillon', 'hargrim', 'hargrim', 'quillon']);
    expect(state.champions.map((c) => c.team)).toEqual(['A', 'A', 'B', 'B']);
  });

  it('keeps the human at champion 0 on the first team A spawn', () => {
    const { state } = createLocalMatch(launch('quillon'), arena, TEST_KITS);
    expect([state.champions[0]?.x, state.champions[0]?.y]).toEqual([-12, 2]);
  });

  it('stands the human on the first team A spawn of the arena it is given: arena02 is (-11, 2)', () => {
    const { state } = createLocalMatch({ ...launch('hargrim'), arena: 'arena02' }, arena02, TEST_KITS);
    expect([state.champions[0]?.x, state.champions[0]?.y]).toEqual([-11, 2]);
    expect(state.arena.id).toBe('arena02');
  });

  it('starts in the warmup of a match to 3 round wins', () => {
    const { state } = createLocalMatch(launch('hargrim'), arena, TEST_KITS);
    expect(state.match).toMatchObject({ phase: 'warmup', roundsToWin: 3, round: 0, score: { A: 0, B: 0 } });
    expect(DEFAULT_ROUNDS_TO_WIN).toBe(3);
  });

  it('takes the rounds to win from the argument', () => {
    const { state } = createLocalMatch(launch('hargrim'), arena, TEST_KITS, 1);
    expect(state.match?.roundsToWin).toBe(1);
  });

  it('turns the orb on with the point it is given: match.orb is the point, not taken', () => {
    const { state } = createLocalMatch(launch('hargrim'), arena, TEST_KITS, 3, { x: 0, y: 2.5 });
    expect(state.match?.orb).toEqual({ x: 0, y: 2.5, taken: false });
  });

  it('has no orb key without a point, and never an undefined one', () => {
    const { state } = createLocalMatch(launch('hargrim'), arena, TEST_KITS);
    expect(Object.hasOwn(state.match ?? {}, 'orb')).toBe(false);
    const explicit = createLocalMatch(launch('hargrim'), arena, TEST_KITS, 3, undefined).state;
    expect(Object.hasOwn(explicit.match ?? {}, 'orb')).toBe(false);
  });

  it('gives the 3v3 the orb too', () => {
    const { state } = createLocalMatch(launch3('hargrim', 'arena02'), arena02, KITS_3V3, 3, { x: 0, y: 0 });
    expect(state.match?.orb).toEqual({ x: 0, y: 0, taken: false });
  });

  it('takes the health from the kits', () => {
    const { state } = createLocalMatch(launch('hargrim'), arena, TEST_KITS);
    expect(state.champions.map((c) => c.maxHealth)).toEqual([160, 120, 160, 120]);
    expect(HARGRIM_KIT.maxHealth).toBe(160);
    expect(QUILLON_KIT.maxHealth).toBe(120);
  });

  it('seeds the match with the local seed', () => {
    const a = createLocalMatch(launch('hargrim'), arena, TEST_KITS).state;
    const b = createLocalMatch(launch('hargrim'), arena, TEST_KITS).state;
    expect(LOCAL_SEED).toBe(1);
    expect(a.rng).toBe(b.rng);
  });

  describe('3v3', () => {
    it('plays the 3v3 of the bots package for the hargrim pick', () => {
      const { state } = createLocalMatch(launch3('hargrim'), arena, KITS_3V3);
      expect(state.champions.map((c) => ({ championId: c.championId, team: c.team }))).toEqual(BOTS_CONFIG_3V3.players);
    });

    it('gives every champion of the 3v3 its kit, Lumeth included', () => {
      const { state } = createLocalMatch(launch3('hargrim'), arena, KITS_3V3);
      expect(state.kits.map((kit) => kit.id).sort()).toEqual(['hargrim', 'lumeth', 'quillon']);
      expect(state.champions.map((c) => c.maxHealth)).toEqual([160, 120, 120, 160, 120, 120]);
    });

    it('gives the quillon pick the hargrim and the lumeth as allies against the same enemy row', () => {
      const { state } = createLocalMatch(launch3('quillon'), arena, KITS_3V3);
      expect(state.champions.map((c) => [c.championId, c.team])).toEqual([
        ['quillon', 'A'],
        ['hargrim', 'A'],
        ['lumeth', 'A'],
        ['hargrim', 'B'],
        ['quillon', 'B'],
        ['lumeth', 'B'],
      ]);
    });

    it('gives the lumeth pick the hargrim and the quillon as allies', () => {
      const { state } = createLocalMatch(launch3('lumeth'), arena, KITS_3V3);
      expect(state.champions.map((c) => [c.championId, c.team])).toEqual([
        ['lumeth', 'A'],
        ['hargrim', 'A'],
        ['quillon', 'A'],
        ['hargrim', 'B'],
        ['quillon', 'B'],
        ['lumeth', 'B'],
      ]);
    });

    it('gives a pick outside the enemy row the quillon and the lumeth as allies, in place of the hargrim', () => {
      const { state } = createLocalMatch(launch3('skerrow'), arena, [...KITS_3V3, SKERROW_KIT]);
      expect(state.champions.filter((c) => c.team === 'A').map((c) => c.championId)).toEqual(['skerrow', 'quillon', 'lumeth']);
      expect(state.champions.filter((c) => c.team === 'B').map((c) => c.championId)).toEqual(['hargrim', 'quillon', 'lumeth']);
    });

    it('makes champions 1 to 5 bots and leaves champion 0 to the human', () => {
      expect(createLocalMatch(launch3('hargrim'), arena, KITS_3V3).botIds).toEqual([1, 2, 3, 4, 5]);
    });

    it('stands the three of each team on the three spawns of arena01, team B mirrored', () => {
      const { state } = createLocalMatch(launch3('hargrim'), arena, KITS_3V3);
      expect(state.champions.map((c) => [c.x, c.y])).toEqual([
        [-12, 2],
        [-12, -2],
        [-12, 0],
        [12, 2],
        [12, -2],
        [12, 0],
      ]);
    });

    it('stands the three of each team on the three spawns of arena02, team B mirrored', () => {
      const { state } = createLocalMatch(launch3('hargrim', 'arena02'), arena02, KITS_3V3);
      expect(state.champions.map((c) => [c.x, c.y])).toEqual([
        [-11, 2],
        [-11, -2],
        [-12.5, 0],
        [11, 2],
        [11, -2],
        [12.5, 0],
      ]);
      expect(state.arena.id).toBe('arena02');
    });

    it('plays 2v2 on an arena with two spawns on one team, where the sim would throw', () => {
      const twoSpawns: ArenaDef = { ...arena, spawns: { teamA: arena.spawns.teamA, teamB: arena.spawns.teamB.slice(0, 2) } };
      const { state, botIds } = createLocalMatch(launch3('hargrim'), twoSpawns, KITS_3V3);
      expect(state.champions.map((c) => [c.championId, c.team])).toEqual([
        ['hargrim', 'A'],
        ['quillon', 'A'],
        ['hargrim', 'B'],
        ['quillon', 'B'],
      ]);
      expect(botIds).toEqual([1, 2, 3]);
    });
  });

  describe('the sandbox', () => {
    it('keeps the roster of the e2e specs: hargrim and quillon against lumeth and skerrow', () => {
      const { state, botIds } = createLocalMatch(launch('hargrim', 'sandbox'), arena, TEST_KITS);
      expect(state.champions.map((c) => [c.championId, c.team])).toEqual([
        ['hargrim', 'A'],
        ['quillon', 'A'],
        ['lumeth', 'B'],
        ['skerrow', 'B'],
      ]);
      expect(botIds).toEqual([3]);
      expect(state.match?.roundsToWin).toBe(3);
    });

    it('has exactly the two kits, so Lumeth and Skerrow stay without one', () => {
      const lumeth: KitDef = { ...HARGRIM_KIT, id: 'lumeth', maxHealth: 77 };
      const skerrow: KitDef = { ...QUILLON_KIT, id: 'skerrow', maxHealth: 66 };
      const { state } = createLocalMatch(launch('hargrim', 'sandbox'), arena, [...TEST_KITS, lumeth, skerrow]);
      expect(state.kits.map((kit) => kit.id)).toEqual(['hargrim', 'quillon']);
      expect(state.champions.map((c) => c.maxHealth)).toEqual([160, 120, 120, 120]);
    });

    it.each([1, 3] as const)('stays 2v2 when the launch asks for a team size of %i', (teamSize) => {
      const asked: Launch = { ...launch('hargrim', 'sandbox'), teamSize };
      const { state, botIds } = createLocalMatch(asked, arena, TEST_KITS);
      expect(state.champions).toHaveLength(4);
      expect(botIds).toEqual([3]);
    });

    it('ignores the orb point: the sandbox plays with no orb', () => {
      const { state } = createLocalMatch(launch('hargrim', 'sandbox'), arena, TEST_KITS, 3, { x: 0, y: 2.5 });
      expect(Object.hasOwn(state.match ?? {}, 'orb')).toBe(false);
    });

    it('puts a pick it has a kit for first, with the other kit beside it, and keeps the kits and the rest', () => {
      const { state, botIds } = createLocalMatch(launch('quillon', 'sandbox'), arena, TEST_KITS);
      expect(state.champions.map((c) => [c.championId, c.team])).toEqual([
        ['quillon', 'A'],
        ['hargrim', 'A'],
        ['lumeth', 'B'],
        ['skerrow', 'B'],
      ]);
      expect(state.kits.map((kit) => kit.id)).toEqual(['hargrim', 'quillon']);
      expect(botIds).toEqual([3]);
    });

    const ROSTER = [...TEST_KITS, LUMETH_KIT, SKERROW_KIT, WRENNA_KIT, YSMEER_KIT];
    const line = (champion: string) => createLocalMatch(launch(champion, 'sandbox'), arena, ROSTER);

    // Every other pick takes champion 0 with Hargrim beside it. When the pick stands in the enemy row, Ysmeer takes its
    // place there, so no enemy has a kit and none deals damage.
    it.each([
      ['wrenna', ['lumeth', 'skerrow']],
      ['ysmeer', ['lumeth', 'skerrow']],
      ['lumeth', ['ysmeer', 'skerrow']],
      ['skerrow', ['lumeth', 'ysmeer']],
    ])('plays %s as champion 0 with her kit, against two champions without one', (pick, enemies) => {
      const { state, botIds } = line(pick);
      expect(state.champions.map((c) => [c.championId, c.team])).toEqual([
        [pick, 'A'],
        ['hargrim', 'A'],
        [enemies[0], 'B'],
        [enemies[1], 'B'],
      ]);
      // Quillon's kit is named too, and the sim keeps only the kits its players use.
      expect(state.kits.map((kit) => kit.id)).toEqual(['hargrim', pick]);
      expect(state.champions[0]!.maxHealth).toBe(ROSTER.find((kit) => kit.id === pick)!.maxHealth);
      for (const enemy of enemies) expect(state.kits.map((kit) => kit.id)).not.toContain(enemy);
      expect(botIds).toEqual([3]);
    });

    it('plays the default for a pick that is no loaded kit', () => {
      const { state } = line('nobody');
      expect(state.champions.map((c) => c.championId)).toEqual(['hargrim', 'quillon', 'lumeth', 'skerrow']);
      expect(state.kits.map((kit) => kit.id)).toEqual(['hargrim', 'quillon']);
    });

    it('fails when a kit it needs is not loaded', () => {
      expect(() => createLocalMatch(launch('hargrim', 'sandbox'), arena, [HARGRIM_KIT])).toThrow(/quillon/);
    });
  });
});

// The match through the client's own setup and driver. No browser: the human sends
// no input, as in the e2e specs that play a match to the end.
function playToTheEnd(
  roundsToWin: number,
  limit: number,
  played: ArenaDef = arena,
  teamSize: 2 | 3 = 2,
): { state: GameState; winner: string | undefined; matchEnded: number; orbSpawns: number; orbTaken: number } {
  const orb = orbPointFor(orbsJson, played);
  const { state, botIds } = createLocalMatch({ ...launch('hargrim'), arena: played.id, teamSize }, played, KITS_3V3, roundsToWin, orb);
  const driver = createBotDriver(botIds, 'normal', LOCAL_SEED);
  const inputs: (PlayerInput | undefined)[] = state.champions.map(() => undefined);
  let matchEnded = 0;
  let orbSpawns = 0;
  let orbTaken = 0;
  let winner: string | undefined;
  const started = Date.now();
  while (state.match?.phase !== 'matchEnd' && state.tick < limit) {
    driver.think(state, inputs);
    step(state, inputs);
    for (const event of state.events) {
      if (event.type === 'matchEnded') {
        matchEnded++;
        winner = event.winner;
      }
      if (event.type === 'orbSpawn') orbSpawns++;
      if (event.type === 'orbTaken') orbTaken++;
    }
  }
  // The run time and tick count are reported in the pull request.
  const score = state.match?.score;
  console.log(
    `integration ${teamSize}v${teamSize} match on ${played.id} (${roundsToWin} to win): matchEnd at tick ${state.tick}, round ${state.match?.round}, score ${score?.A} : ${score?.B}, orb ${orbSpawns} warnings ${orbTaken} taken, in ${Date.now() - started} ms`,
  );
  return { state, winner, matchEnded, orbSpawns, orbTaken };
}

describe('a match of bots from setup to the result', () => {
  it('ends in matchEnd with one winner whose score is the rounds to win', { timeout: 60_000 }, () => {
    const { state, winner, matchEnded } = playToTheEnd(1, 30_000);
    expect(state.match?.phase).toBe('matchEnd');
    expect(matchEnded).toBe(1);
    const score = state.match?.score;
    expect(winner === 'A' || winner === 'B').toBe(true);
    expect(score?.[winner as 'A' | 'B']).toBe(1);
    for (const champion of state.champions) {
      expect(Number.isFinite(champion.x) && Number.isFinite(champion.y), `champion ${champion.id}`).toBe(true);
    }
  });

  // The source of the tick budget of e2e/match-end.spec.ts, which plays this match in
  // a browser at a time scale. The budget is a margin over this deterministic match
  // (the console line above reports its end tick, and every bots change moves it):
  // two more rounds and one sudden-death round. A bots change past it fails here first.
  it('ends the match to 3 rounds with a winner on 3 within the budget of the e2e', { timeout: 60_000 }, () => {
    const { state, winner, matchEnded, orbSpawns } = playToTheEnd(DEFAULT_ROUNDS_TO_WIN, MATCH_END_BUDGET_TICKS);
    // The standard match plays with the orb on (spec section 6): the rounds that reach 17 s warn of it.
    expect(state.match?.orb).toBeDefined();
    expect(orbSpawns).toBeGreaterThan(0);
    expect(state.match?.phase).toBe('matchEnd');
    expect(matchEnded).toBe(1);
    const score = state.match?.score;
    expect(score?.[winner as 'A' | 'B']).toBe(DEFAULT_ROUNDS_TO_WIN);
    expect(Math.max(score?.A ?? 0, score?.B ?? 0)).toBe(DEFAULT_ROUNDS_TO_WIN);
    expect(state.tick).toBeLessThanOrEqual(MATCH_END_BUDGET_TICKS);
  });
});

// The tick budget of the arena02 row of e2e/match-end.spec.ts: the end tick of this match
// when the budget was set, plus two rounds of about 1000 ticks and one sudden-death round
// of about 7000, rounded up to 1000. The end tick was 3474 on the bots of #86, 4198 on those of
// #98 (the dash hold shortened the first two rounds of the live match, and lengthened this one)
// 12191 on those of #137 (the dodge: a first round of 6453 ticks goes to sudden death) and is 5381
// on those of #213 (a melee champion stands inside its reach), and 5794 on those of #225, which contest the energy orb (it is taken once, in a round of 1624 ticks); every bots change moves it, the console line above reports the current one, and a match that
// ends past the budget fails here before the e2e does.
const ARENA02_END_TICK = 5_794;
const ARENA02_BUDGET_TICKS = 15_000;

describe('a match of bots on arena02', () => {
  it('ends the match to 3 rounds with a winner on 3 within the budget of the e2e', { timeout: 60_000 }, () => {
    const { state, winner, matchEnded } = playToTheEnd(DEFAULT_ROUNDS_TO_WIN, ARENA02_BUDGET_TICKS, arena02);
    expect(state.match?.phase).toBe('matchEnd');
    expect(matchEnded).toBe(1);
    expect(state.match?.score[winner as 'A' | 'B']).toBe(DEFAULT_ROUNDS_TO_WIN);
    expect(state.tick).toBeLessThanOrEqual(ARENA02_BUDGET_TICKS);
    expect(ARENA02_BUDGET_TICKS).toBe(Math.ceil((ARENA02_END_TICK + 2 * 1000 + 7000) / 1000) * 1000);
  });
});

// Wrenna (roadmap 3.4, #281) on the shipped kit files: the first pick with an on-hit counter. The
// match is the one the page starts, so on every arena and at both sizes she is champion 0 with 120
// health and no stacks, the size is the one `playableTeamSize` allows, and 600 ticks of the bot
// driver (the human sends no input, as in the e2e specs) step without a throw.
describe('a Wrenna pick on the shipped kits', () => {
  const ARENAS = [
    ['arena01', arena],
    ['arena02', arena02],
    ['arena03', parseArenaDef(arena03Json)],
  ] as const;
  const KITS_WRENNA: readonly KitDef[] = [...KITS_3V3, WRENNA_KIT];

  describe.each(ARENAS)('on %s', (arenaId, played) => {
    it.each([2, 3] as const)('builds the match of a team size of %i asked, with her at champion 0, and steps 600 ticks', (asked) => {
      const orb = orbPointFor(orbsJson, played);
      const { state, botIds } = createLocalMatch(
        { ...launch('wrenna'), arena: arenaId, teamSize: asked },
        played,
        KITS_WRENNA,
        DEFAULT_ROUNDS_TO_WIN,
        orb,
      );
      const size = playableTeamSize(asked, played);
      expect(state.champions).toHaveLength(2 * size);
      expect(botIds).toEqual(Array.from({ length: 2 * size - 1 }, (_, index) => index + 1));
      const wrenna = state.champions[0];
      expect([wrenna?.championId, wrenna?.team, wrenna?.maxHealth, wrenna?.health]).toEqual(['wrenna', 'A', 120, 120]);
      expect(wrenna?.counter).toEqual({ count: 0, lastHitTick: 0 });
      expect(state.kits.map((kit) => kit.id)).toContain('wrenna');
      expect(state.arena.id).toBe(arenaId);

      const driver = createBotDriver(botIds, 'normal', LOCAL_SEED);
      const inputs: (PlayerInput | undefined)[] = state.champions.map(() => undefined);
      for (let tick = 0; tick < 600; tick++) {
        driver.think(state, inputs);
        step(state, inputs);
      }
      expect(state.tick).toBe(600);
    });
  });

  it('puts the quillon and the lumeth beside her in the 3v3, against the usual enemy row', () => {
    const { state } = createLocalMatch(launch3('wrenna'), arena, KITS_WRENNA);
    expect(state.champions.map((c) => [c.championId, c.team])).toEqual([
      ['wrenna', 'A'],
      ['quillon', 'A'],
      ['lumeth', 'A'],
      ['hargrim', 'B'],
      ['quillon', 'B'],
      ['lumeth', 'B'],
    ]);
  });
});

// Ysmeer (roadmap 4.3, #307) on the shipped kit files: the first pick with a fused area and an end area. The
// match is the one the page starts, so on every arena and at both sizes she is champion 0 with 120
// health and no counter key, the size is the one `playableTeamSize` allows, and 600 ticks of the bot
// driver (the human sends no input, as in the e2e specs) step without a throw.
describe('a Ysmeer pick on the shipped kits', () => {
  const ARENAS = [
    ['arena01', arena],
    ['arena02', arena02],
    ['arena03', parseArenaDef(arena03Json)],
  ] as const;
  const KITS_YSMEER: readonly KitDef[] = [...KITS_3V3, YSMEER_KIT];

  describe.each(ARENAS)('on %s', (arenaId, played) => {
    it.each([2, 3] as const)('builds the match of a team size of %i asked, with her at champion 0, and steps 600 ticks', (asked) => {
      const orb = orbPointFor(orbsJson, played);
      const { state, botIds } = createLocalMatch(
        { ...launch('ysmeer'), arena: arenaId, teamSize: asked },
        played,
        KITS_YSMEER,
        DEFAULT_ROUNDS_TO_WIN,
        orb,
      );
      const size = playableTeamSize(asked, played);
      expect(state.champions).toHaveLength(2 * size);
      expect(botIds).toEqual(Array.from({ length: 2 * size - 1 }, (_, index) => index + 1));
      const ysmeer = state.champions[0];
      expect([ysmeer?.championId, ysmeer?.team, ysmeer?.maxHealth, ysmeer?.health]).toEqual(['ysmeer', 'A', 120, 120]);
      expect(ysmeer !== undefined && 'counter' in ysmeer).toBe(false);
      expect(state.kits.map((kit) => kit.id)).toContain('ysmeer');
      expect(state.arena.id).toBe(arenaId);

      const driver = createBotDriver(botIds, 'normal', LOCAL_SEED);
      const inputs: (PlayerInput | undefined)[] = state.champions.map(() => undefined);
      for (let tick = 0; tick < 600; tick++) {
        driver.think(state, inputs);
        step(state, inputs);
      }
      expect(state.tick).toBe(600);
    });
  });

  it('puts the quillon and the lumeth beside her in the 3v3, against the usual enemy row', () => {
    const { state } = createLocalMatch(launch3('ysmeer'), arena, KITS_YSMEER);
    expect(state.champions.map((c) => [c.championId, c.team])).toEqual([
      ['ysmeer', 'A'],
      ['quillon', 'A'],
      ['lumeth', 'A'],
      ['hargrim', 'B'],
      ['quillon', 'B'],
      ['lumeth', 'B'],
    ]);
  });
});

// The 1v1 (#535) as the page starts it, on the offered arenas and with all nine shipped kits.
describe('a 1v1', () => {
  const ARENAS = [quarryJson, lockworksJson, meridianJson].map((json) => parseArenaDef(json));
  const KITS_NINE = [HARGRIM_KIT, QUILLON_KIT, LUMETH_KIT, SKERROW_KIT, ONDREL_KIT, BRIMWICK_KIT, DURNHAL_KIT, WRENNA_KIT, YSMEER_KIT];
  const IDS = KITS_NINE.map((kit) => kit.id);
  const start = (champion: string, opponent: string, played: ArenaDef) =>
    createLocalMatch(
      { ...launch(champion), opponent, arena: played.id, teamSize: 1 },
      played,
      KITS_NINE,
      DEFAULT_ROUNDS_TO_WIN,
      orbPointFor(orbsJson, played),
    );

  it('puts any pick against any opponent, a mirror match included, with the opponent as the only bot', () => {
    for (const champion of IDS) {
      for (const opponent of IDS) {
        const { state, botIds } = start(champion, opponent, ARENAS[0]!);
        expect(state.champions.map((c) => [c.championId, c.team])).toEqual([[champion, 'A'], [opponent, 'B']]);
        expect(state.champions.map((c) => c.maxHealth)).toEqual([champion, opponent].map((id) => KITS_NINE.find((kit) => kit.id === id)!.maxHealth));
        expect(botIds).toEqual([1]);
      }
    }
  });

  // The human sends no input, so the bot has to find and kill her alone, with only what its team sees, as on the page.
  describe.each(ARENAS)('on $id', (played) => {
    it.each(IDS)('starts at the first spawns, and the bot takes three rounds as %s', { timeout: 30_000 }, (opponent) => {
      const { state, botIds } = start('hargrim', opponent, played);
      const spawns = [played.spawns.teamA[0], played.spawns.teamB[0]];
      expect(state.match).toMatchObject({ phase: 'warmup', roundsToWin: 3, orb: { taken: false } });
      const driver = createBotDriver(botIds, 'normal', LOCAL_SEED);
      const sights = createBotSights('A', createTeamSight());
      const inputs: (PlayerInput | undefined)[] = [undefined, undefined];
      const rounds: number[] = [];
      let winner: string | undefined;
      while (state.match!.phase !== 'matchEnd' && state.tick < 20_000) {
        if (state.match!.phase === 'warmup') expect(state.champions.map((c) => [c.x, c.y])).toEqual(spawns);
        teamSight(state, 'A', sights.A);
        updateBotSights(state, sights, 'A');
        driver.think(state, inputs, sights);
        step(state, inputs);
        for (const event of state.events) {
          if (event.type === 'roundStarted') rounds.push(event.round);
          if (event.type === 'matchEnded') winner = event.winner;
        }
      }
      expect(rounds).toEqual([1, 2, 3]);
      expect([winner, state.match!.score]).toEqual(['B', { A: 0, B: 3 }]);
    });
  });
});

describe('playableTeamSize', () => {
  const spawns3 = { teamA: [[0, 0], [0, 1], [0, 2]], teamB: [[1, 0], [1, 1], [1, 2]] } as ArenaDef['spawns'];

  it('plays 3v3 when asked on an arena with three spawns per team', () => {
    expect(playableTeamSize(3, { spawns: spawns3 })).toBe(3);
    expect(playableTeamSize(3, arena)).toBe(3);
    expect(playableTeamSize(3, arena02)).toBe(3);
  });

  it('plays 2v2 when asked, whatever the arena has', () => {
    expect(playableTeamSize(2, { spawns: spawns3 })).toBe(2);
  });

  it('plays 1v1 when asked, whatever the arena has', () => {
    expect(playableTeamSize(1, { spawns: spawns3 })).toBe(1);
    expect(playableTeamSize(1, { spawns: { teamA: [[0, 0]], teamB: [[1, 0]] } })).toBe(1);
  });

  it('plays 2v2 when either team has two spawns', () => {
    expect(playableTeamSize(3, { spawns: { teamA: spawns3.teamA.slice(0, 2), teamB: spawns3.teamB } })).toBe(2);
    expect(playableTeamSize(3, { spawns: { teamA: spawns3.teamA, teamB: spawns3.teamB.slice(0, 2) } })).toBe(2);
  });
});

// The tick budgets of the 3v3 rows of e2e/match-end.spec.ts: the end tick of the match when the
// budget was set (measured through this setup, with the energy orb on since #224, and the client's bot driver on the bots of #225, which
// contest the orb: 7557 and 8780; 10470 and 11903 on those of #213, the stand of the melee champions; 5774 and
// 15773 on those of #137, the dodge, 5349 and 11095 on those of #112, and 12431 and 7125 with two
// Quillons a side on 57dd52f), plus two rounds and one sudden-death round of about 7000, rounded up
// to 1000. The round term is 4400, the longest non-sudden 3v3 round measured (4376 ticks, arena02,
// round 3, with the orb contested; 2432 and 2366 are the next, on arena01, and 2801 was the longest
// before the orb bots), rounded up to 100: a healer keeps a round going and the dodge lengthens it,
// where the longest was 1557 with two Quillons and the 2v2 rows assume 1000. arena01: ceil((7557 + 2 * 4400 + 7000) / 1000) * 1000 =
// 24000. arena02: ceil((8780 + 2 * 4400 + 7000) / 1000) * 1000 = 25000 (24000 and 25000 with the
// 10470, 11903 and 2900 of #213: the budgets did not move). Every kit or bots change moves the end
// tick, the console line reports the current one, and a match that ends past the budget fails
// here before the e2e does.
const THREE_V_THREE_ROUND_TICKS = 4400;
const ARENA01_3V3_END_TICK = 7_557;
const ARENA01_3V3_BUDGET_TICKS = 24_000;
const ARENA02_3V3_END_TICK = 8_780;
const ARENA02_3V3_BUDGET_TICKS = 25_000;

describe('a 3v3 match of bots from setup to the result', () => {
  it('ends on arena01 with a winner on 3 within the budget of the e2e', { timeout: 120_000 }, () => {
    const { state, winner, matchEnded } = playToTheEnd(DEFAULT_ROUNDS_TO_WIN, ARENA01_3V3_BUDGET_TICKS, arena, 3);
    expect(state.champions).toHaveLength(6);
    expect(state.match?.phase).toBe('matchEnd');
    expect(matchEnded).toBe(1);
    expect(state.match?.score[winner as 'A' | 'B']).toBe(DEFAULT_ROUNDS_TO_WIN);
    expect(state.tick).toBeLessThanOrEqual(ARENA01_3V3_BUDGET_TICKS);
    expect(ARENA01_3V3_BUDGET_TICKS).toBe(
      Math.ceil((ARENA01_3V3_END_TICK + 2 * THREE_V_THREE_ROUND_TICKS + 7000) / 1000) * 1000,
    );
  });

  it('ends on arena02, whose third spawns have not hosted a match before, within the budget of the e2e', { timeout: 120_000 }, () => {
    const { state, winner, matchEnded } = playToTheEnd(DEFAULT_ROUNDS_TO_WIN, ARENA02_3V3_BUDGET_TICKS, arena02, 3);
    expect(state.champions).toHaveLength(6);
    expect(state.match?.phase).toBe('matchEnd');
    expect(matchEnded).toBe(1);
    expect(state.match?.score[winner as 'A' | 'B']).toBe(DEFAULT_ROUNDS_TO_WIN);
    expect(state.tick).toBeLessThanOrEqual(ARENA02_3V3_BUDGET_TICKS);
    expect(ARENA02_3V3_BUDGET_TICKS).toBe(
      Math.ceil((ARENA02_3V3_END_TICK + 2 * THREE_V_THREE_ROUND_TICKS + 7000) / 1000) * 1000,
    );
  });
});
