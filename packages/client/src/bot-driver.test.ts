import { createBot } from '@claudeline/bots';
import {
  cloneState,
  createTeamSight,
  lineOfSight,
  parseArenaDef,
  step,
  teamSight,
  type GameState,
  type PlayerInput,
  type TeamId,
  type TeamSight,
} from '@claudeline/sim';
import { describe, expect, it } from 'vitest';
import arena01Json from '../../../data/test-arenas/arena01.json';
import { createBotDriver, createBotSights, updateBotSights, type BotSights } from './bot-driver';
import { LOCAL_SEED, createLocalMatch } from './match-setup';
import { TEST_KITS } from './test-kits';

const arena = parseArenaDef(arena01Json);

function setup(teamSize: 2 | 3 = 2) {
  const { state, botIds } = createLocalMatch({ scene: 'match', champion: 'hargrim', opponent: 'hargrim', difficulty: 'normal', allyDifficulty: 'normal', arena: 'arena01', teamSize }, arena, TEST_KITS);
  const inputs: (PlayerInput | undefined)[] = state.champions.map(() => undefined);
  return { state, botIds, inputs };
}

/** True when `root` reaches `target` through any chain of properties, arrays included. */
function holdsReference(root: object, target: object): boolean {
  const seen = new Set<object>();
  const walk = (value: unknown): boolean => {
    if (typeof value !== 'object' || value === null) return false;
    if (value === target) return true;
    if (seen.has(value)) return false;
    seen.add(value);
    return Object.values(value).some(walk);
  };
  return walk(root);
}

describe('bot driver', () => {
  it('writes the input of every driven id and leaves the others alone', () => {
    const { state, botIds, inputs } = setup();
    const human: PlayerInput = { moveX: 1, moveY: 0, aimX: 5, aimY: 6, buttons: 0 };
    inputs[0] = human;
    createBotDriver(botIds, 'normal', LOCAL_SEED).think(state, inputs);
    expect(inputs[0]).toBe(human);
    for (const id of botIds) expect(inputs[id], `bot ${id}`).toBeDefined();
  });

  it('drives the five bots of a 3v3 and leaves the human alone', () => {
    const { state, botIds, inputs } = setup(3);
    const human: PlayerInput = { moveX: 1, moveY: 0, aimX: 5, aimY: 6, buttons: 0 };
    inputs[0] = human;
    createBotDriver(botIds, 'normal', LOCAL_SEED).think(state, inputs);
    expect(state.champions).toHaveLength(6);
    expect(inputs[0]).toBe(human);
    expect(botIds).toEqual([1, 2, 3, 4, 5]);
    for (let id = 1; id <= 5; id++) expect(inputs[id], `bot ${id}`).toBeDefined();
    expect(inputs).toHaveLength(6);
  });

  it('writes only the ids it was given', () => {
    const { state, inputs } = setup();
    createBotDriver([2], 'easy', LOCAL_SEED).think(state, inputs);
    expect(inputs.map((input) => input !== undefined)).toEqual([false, false, true, false]);
  });

  it("writes the bot's own record on every call, which step copies", () => {
    const { state, botIds, inputs } = setup();
    const driver = createBotDriver(botIds, 'normal', LOCAL_SEED);
    driver.think(state, inputs);
    const first = inputs[1];
    expect(first).toBeDefined();
    // The bots reuse one record each and overwrite it on their next think.
    driver.think(state, inputs);
    expect(inputs[1]).toBe(first);
    // step copies what it reads: the state keeps no reference to the record the driver wrote, so
    // the bot may overwrite it. A walk over the whole state finds none, and the same walk finds one
    // when a field is made to hold the record, so it is not vacuous.
    if (first === undefined) throw new Error('no input');
    step(state, inputs);
    expect(holdsReference(state, first), 'state after step').toBe(false);
    const probe = { ...state, kept: first };
    expect(holdsReference(probe, first), 'control: a state that keeps it').toBe(true);
  });

  // The reference bots are made the way the driver says it makes them: one
  // per id, with the seed of the local match times 100 plus the id. A driver
  // that thought twice per call, thought in another order or seeded otherwise
  // would drift from them within a few ticks.
  it('thinks once per bot per call, with the seed times 100 plus the id', () => {
    const driven = setup();
    const reference = setup();
    const driver = createBotDriver(driven.botIds, 'hard', LOCAL_SEED);
    const bots = reference.botIds.map((id) => ({ id, bot: createBot(id, 'hard', LOCAL_SEED * 100 + id) }));
    for (let tick = 0; tick < 600; tick++) {
      driver.think(driven.state, driven.inputs);
      for (const { id, bot } of bots) reference.inputs[id] = bot.think(reference.state);
      expect(driven.inputs, `tick ${tick}`).toEqual(reference.inputs);
      step(driven.state, driven.inputs);
      step(reference.state, reference.inputs);
    }
  });

  it('gives two drivers of the same seed the same inputs over 600 stepped ticks', () => {
    const a = setup();
    const b = setup();
    const driverA = createBotDriver(a.botIds, 'normal', LOCAL_SEED);
    const driverB = createBotDriver(b.botIds, 'normal', LOCAL_SEED);
    for (let tick = 0; tick < 600; tick++) {
      driverA.think(a.state, a.inputs);
      driverB.think(b.state, b.inputs);
      expect(a.inputs, `tick ${tick}`).toEqual(b.inputs);
      step(a.state, a.inputs);
      step(b.state, b.inputs);
    }
  });

  it('gives different seeds different inputs somewhere in 600 ticks', () => {
    const a = setup();
    const b = setup();
    const driverA = createBotDriver(a.botIds, 'normal', 1);
    const driverB = createBotDriver(b.botIds, 'normal', 2);
    let differed = false;
    for (let tick = 0; tick < 600 && !differed; tick++) {
      driverA.think(a.state, a.inputs);
      driverB.think(b.state, b.inputs);
      differed = JSON.stringify(a.inputs) !== JSON.stringify(b.inputs);
      step(a.state, a.inputs);
      step(b.state, b.inputs);
    }
    expect(differed).toBe(true);
  });

  describe('with the sight of the team (fog of war F9)', () => {
    /** A record of `team` in the fog that marks its own things, and every thing of the other team as `others`. */
    function record(state: GameState, team: TeamId, others: 0 | 1): TeamSight {
      const marks = (list: readonly { team: TeamId }[]): Uint8Array => Uint8Array.from(list, (e) => (e.team === team ? 1 : others));
      return { fog: true, champions: marks(state.champions), projectiles: marks(state.projectiles), areas: marks(state.areas) };
    }

    /** Both teams in the fog, each seeing the other as `others`. */
    function sightsOf(state: GameState, others: 0 | 1): BotSights {
      return { A: record(state, 'A', others), B: record(state, 'B', others) };
    }

    // Thinks on one state, not stepped: more than the reaction delay of the normal bots (15), so what a bot reads shows.
    const THINKS = 20;

    function blankInputs(state: GameState): (PlayerInput | undefined)[] {
      return state.champions.map(() => undefined);
    }

    /** A 2v2 match thought to its round phase by bots with full vision. */
    function inRound() {
      const m = setup();
      const driver = createBotDriver(m.botIds, 'normal', LOCAL_SEED);
      while (m.state.match?.phase !== 'round') {
        driver.think(m.state, m.inputs);
        step(m.state, m.inputs);
      }
      return m;
    }

    /** Moves every champion of `team`, so that a read of one shows. */
    function moveTeam(state: GameState, team: TeamId): void {
      for (const c of state.champions) {
        if (c.team !== team) continue;
        c.x = -c.x * 0.5;
        c.y += 5;
      }
    }

    it("gives each bot the record of its champion's team, over 300 ticks", () => {
      const driven = inRound();
      const reference = inRound();
      const driver = createBotDriver(driven.botIds, 'hard', LOCAL_SEED);
      const swapped = createBotDriver(driven.botIds, 'hard', LOCAL_SEED);
      const swappedInputs = blankInputs(driven.state);
      const bots = reference.botIds.map((id) => ({ id, bot: createBot(id, 'hard', LOCAL_SEED * 100 + id) }));
      // Team A sees all, team B sees nothing of A: a bot that read the other team's record would differ.
      const sights: BotSights = { A: record(driven.state, 'A', 1), B: record(driven.state, 'B', 0) };
      let swappedDiffered = false;
      for (let tick = 0; tick < 300; tick++) {
        driver.think(driven.state, driven.inputs, sights);
        for (const { id, bot } of bots) {
          const team = reference.state.champions[id]?.team;
          reference.inputs[id] = bot.think(reference.state, team === 'A' ? sights.A : sights.B);
        }
        expect(driven.inputs, `tick ${tick}`).toEqual(reference.inputs);
        swapped.think(driven.state, swappedInputs, { A: sights.B, B: sights.A });
        swappedDiffered ||= JSON.stringify(swappedInputs) !== JSON.stringify(driven.inputs);
        step(driven.state, driven.inputs);
        step(reference.state, reference.inputs);
      }
      expect(swappedDiffered, 'control: the records of the two teams are not interchangeable').toBe(true);
    });

    for (const team of ['A', 'B'] as const) {
      const other: TeamId = team === 'A' ? 'B' : 'A';
      it(`ignores an unseen enemy: a bot of team ${team} thinks the same wherever team ${other} stands`, () => {
        const a = inRound();
        const b = inRound();
        moveTeam(b.state, other);
        const own = a.botIds.filter((id) => a.state.champions[id]?.team === team);
        expect(own.length, 'the team has a bot').toBeGreaterThan(0);

        // Control: with full vision the same move changes what the bots do, so the check below can fail.
        const seeingA = createBotDriver(a.botIds, 'normal', LOCAL_SEED);
        const seeingB = createBotDriver(b.botIds, 'normal', LOCAL_SEED);
        const seenA = blankInputs(a.state);
        const seenB = blankInputs(b.state);
        for (let i = 0; i < THINKS; i++) {
          seeingA.think(a.state, seenA);
          seeingB.think(b.state, seenB);
        }
        expect(own.some((id) => JSON.stringify(seenA[id]) !== JSON.stringify(seenB[id])), 'control').toBe(true);

        const blindA = createBotDriver(a.botIds, 'normal', LOCAL_SEED);
        const blindB = createBotDriver(b.botIds, 'normal', LOCAL_SEED);
        const inputsA = blankInputs(a.state);
        const inputsB = blankInputs(b.state);
        for (let i = 0; i < THINKS; i++) {
          blindA.think(a.state, inputsA, sightsOf(a.state, 0));
          blindB.think(b.state, inputsB, sightsOf(b.state, 0));
        }
        for (const id of own) expect(inputsB[id], `bot ${id}`).toEqual(inputsA[id]);
      });
    }

    it('searches the place it last saw an enemy: the memory outlives the sight, and the enemy it left is not read', () => {
      const matches = [inRound(), inRound(), inRound()];
      const [a, b, c] = matches as [ReturnType<typeof inRound>, ReturnType<typeof inRound>, ReturnType<typeof inRound>];
      // Team A stands behind the wall at (8, 0), where no living champion of it has a line to the spawns of team B
      // (12, 2), (12, 0) and (12, -2): a bot drops a place its team sees empty (#439), so the places it
      // remembers here must be ones the team cannot see.
      for (const m of matches) {
        for (const c of m.state.champions) {
          if (c.team === 'A') {
            c.x = 6;
            c.y = c.id === 0 ? 0.25 : -0.25;
          }
        }
        for (const mate of m.state.champions) {
          if (mate.team !== 'A') continue;
          for (const enemy of m.state.champions) {
            if (enemy.team === 'B') expect(lineOfSight(m.state, mate, enemy), 'the wall hides the enemy').toBe(false);
          }
        }
      }
      // c saw the enemies at another place, so that its memory differs from the other two.
      moveTeam(c.state, 'B');
      const drivers = matches.map((m) => createBotDriver(m.botIds, 'normal', LOCAL_SEED));
      const think = (others: 0 | 1): void => {
        matches.forEach((m, k) => (drivers[k] as ReturnType<typeof createBotDriver>).think(m.state, m.inputs, sightsOf(m.state, others)));
      };
      // 10 thinks seeing everything, not stepped: each bot remembers the enemies where they stood.
      for (let i = 0; i < 10; i++) think(1);
      // Then the enemy leaves in b and is not seen in any: the bots go to the last seen place all the same.
      moveTeam(b.state, 'B');
      for (let i = 0; i < THINKS; i++) think(0);
      expect(b.inputs[1], 'a bot of team A that remembers the last seen place, whatever the enemy did since').toEqual(a.inputs[1]);
      expect(c.inputs[1], 'control: a bot that remembers another place does something else').not.toEqual(a.inputs[1]);
    });

    it('keeps full vision with a record whose fog is off, as with none', () => {
      const a = setup();
      const b = setup();
      const driverA = createBotDriver(a.botIds, 'normal', LOCAL_SEED);
      const driverB = createBotDriver(b.botIds, 'normal', LOCAL_SEED);
      const sights: BotSights = { A: createTeamSight(), B: createTeamSight() };
      for (let tick = 0; tick < 300; tick++) {
        driverA.think(a.state, a.inputs);
        driverB.think(b.state, b.inputs, sights);
        expect(b.inputs, `tick ${tick}`).toEqual(a.inputs);
        step(a.state, a.inputs);
        step(b.state, b.inputs);
      }
    });

    it('fills the record of the team that is not the human, and keeps the human record as it is', () => {
      const { state } = setup();
      const humanSight = createTeamSight();
      const sights = createBotSights('A', humanSight);
      expect(sights.A, 'the human record is the one given').toBe(humanSight);
      expect(sights.B).not.toBe(humanSight);
      // Step to the round, where the fog applies, and fill after each step like stepSim does.
      const inputs = blankInputs(state);
      const driver = createBotDriver([1, 2, 3], 'normal', LOCAL_SEED);
      for (let tick = 0; tick < 240; tick++) {
        driver.think(state, inputs);
        step(state, inputs);
        updateBotSights(state, sights, 'A');
      }
      expect(state.match?.phase).toBe('round');
      expect(humanSight.fog, 'the human record is the fog the client writes, not this one').toBe(false);
      const expected = createTeamSight();
      teamSight(cloneState(state), 'B', expected);
      expect(sights.B.fog).toBe(true);
      expect(Array.from(sights.B.champions.subarray(0, 4))).toEqual(Array.from(expected.champions.subarray(0, 4)));
      // Its own team is always seen.
      expect(Array.from(sights.B.champions.subarray(2, 4))).toEqual([1, 1]);
    });
  });
});
