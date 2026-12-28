import { createMatchNumbers, type MatchNumbers } from '@claudeline/sim';
import { describe, expect, it } from 'vitest';
import { createAnims } from './champion-anim';
import { CombatFeedback } from './feedback';
import { createImpactRings } from './impact-rings';
import { createKillFeed } from './kill-feed';
import { Scoreboard, type ScoreboardHandles } from './scoreboard';
import { fake, fakeRow, type Fake, type FakeRow } from './test-fake';

interface Rig {
  board: Scoreboard;
  feedback: CombatFeedback;
  state: { champions: { alive: boolean }[] };
  numbers: MatchNumbers;
  root: Fake;
  rows: FakeRow[];
}

const TEAMS_2V2 = [{ team: 'A' }, { team: 'A' }, { team: 'B' }, { team: 'B' }] as const;
const TEAMS_3V3 = [{ team: 'A' }, { team: 'A' }, { team: 'A' }, { team: 'B' }, { team: 'B' }, { team: 'B' }] as const;

function rig(teams: readonly { readonly team: 'A' | 'B' }[] = TEAMS_2V2): Rig {
  const feedback = new CombatFeedback(teams, 'A', createImpactRings(), createKillFeed(), createAnims(teams.length));
  const rows: FakeRow[] = teams.map(() => fakeRow());
  const root = fake();
  const numbers = createMatchNumbers(teams, 'A');
  const handles: ScoreboardHandles = { root, rows };
  return {
    board: new Scoreboard(handles, feedback, numbers),
    feedback,
    state: { champions: teams.map(() => ({ alive: true })) },
    numbers,
    root,
    rows,
  };
}

function writeCount(rigged: Rig): number {
  const cells = rigged.rows.flatMap((row) => Object.values(row));
  return [rigged.root, ...cells].reduce((sum, element) => sum + element.log.length, 0);
}

function clear(rigged: Rig): void {
  for (const element of [rigged.root, ...rigged.rows.flatMap((row) => Object.values(row))]) element.log.length = 0;
}

describe('Scoreboard', () => {
  it('writes nothing on the first update: it is built with the start values', () => {
    const rigged = rig();
    rigged.board.update(rigged.state, rigged.numbers);
    expect(writeCount(rigged)).toBe(0);
  });

  it('writes nothing on a steady update', () => {
    const rigged = rig();
    rigged.board.update(rigged.state, rigged.numbers);
    rigged.board.update(rigged.state, rigged.numbers);
    rigged.board.update(rigged.state, rigged.numbers);
    expect(writeCount(rigged)).toBe(0);
  });

  it('writes the two count cells of a death, and the row that died', () => {
    const rigged = rig();
    rigged.board.update(rigged.state, rigged.numbers);
    rigged.feedback.death(1, 2, 0);
    (rigged.state.champions[2] as { alive: boolean }).alive = false;
    rigged.board.update(rigged.state, rigged.numbers);
    expect(rigged.rows[0]?.kills.log).toEqual(['text=1']);
    expect(rigged.rows[2]?.deaths.log).toEqual(['text=1']);
    expect(rigged.rows[2]?.row.log).toEqual(['data-alive=false']);
    expect(rigged.rows[2]?.state.log).toEqual(['text=Dead']);
    expect(writeCount(rigged)).toBe(4);
    // Nothing else of any row: the kills of the dead and the deaths of the killer are still 0.
    expect(rigged.rows[0]?.deaths.log).toEqual([]);
    expect(rigged.rows[2]?.kills.log).toEqual([]);
    clear(rigged);
    rigged.board.update(rigged.state, rigged.numbers);
    expect(writeCount(rigged)).toBe(0);
  });

  it('writes a death of the ring as a death cell only', () => {
    const rigged = rig();
    rigged.feedback.death(1, 3, -1);
    (rigged.state.champions[3] as { alive: boolean }).alive = false;
    rigged.board.update(rigged.state, rigged.numbers);
    expect(rigged.rows[3]?.deaths.log).toEqual(['text=1']);
    expect(rigged.rows.flatMap((r) => r.kills.log)).toEqual([]);
  });

  it('writes the alive flag and its text once per flip, both ways', () => {
    const rigged = rig();
    rigged.board.update(rigged.state, rigged.numbers);
    const champion = rigged.state.champions[1] as { alive: boolean };
    champion.alive = false;
    rigged.board.update(rigged.state, rigged.numbers);
    rigged.board.update(rigged.state, rigged.numbers);
    expect(rigged.rows[1]?.row.log).toEqual(['data-alive=false']);
    expect(rigged.rows[1]?.state.log).toEqual(['text=Dead']);
    champion.alive = true;
    rigged.board.update(rigged.state, rigged.numbers);
    expect(rigged.rows[1]?.row.log).toEqual(['data-alive=false', 'data-alive=true']);
    expect(rigged.rows[1]?.state.log).toEqual(['text=Dead', 'text=Alive']);
  });

  it('does not read the counts while the tally has not changed', () => {
    const feedback = new CombatFeedback(TEAMS_2V2, 'A', createImpactRings(), createKillFeed(), createAnims(4));
    let reads = 0;
    const source = {
      get killCounts(): Int32Array {
        reads++;
        return feedback.killCounts;
      },
      get deathCounts(): Int32Array {
        reads++;
        return feedback.deathCounts;
      },
      get tallyChanges(): number {
        return feedback.tallyChanges;
      },
    };
    const numbers = createMatchNumbers(TEAMS_2V2, 'A');
    const rows: FakeRow[] = TEAMS_2V2.map(() => fakeRow());
    const board = new Scoreboard({ root: fake(), rows }, source, numbers);
    const state = { champions: TEAMS_2V2.map(() => ({ alive: true })) };
    board.update(state, numbers);
    board.update(state, numbers);
    expect(reads).toBe(0);
    feedback.death(1, 2, 0);
    board.update(state, numbers);
    expect(reads).toBeGreaterThan(0);
    reads = 0;
    board.update(state, numbers);
    expect(reads).toBe(0);
  });

  it('shows and hides once per change', () => {
    const rigged = rig();
    rigged.board.hide();
    expect(rigged.root.log).toEqual([]);
    rigged.board.show();
    rigged.board.show();
    expect(rigged.root.log).toEqual(['data-visible=true']);
    rigged.board.hide();
    rigged.board.hide();
    expect(rigged.root.log).toEqual(['data-visible=true', 'data-visible=false']);
  });

  it('keeps writing while hidden, so showing it needs no catch-up', () => {
    const rigged = rig();
    rigged.feedback.death(1, 2, 0);
    (rigged.state.champions[2] as { alive: boolean }).alive = false;
    rigged.board.update(rigged.state, rigged.numbers);
    clear(rigged);
    rigged.board.show();
    expect(writeCount(rigged)).toBe(1);
    expect(rigged.root.log).toEqual(['data-visible=true']);
    rigged.board.update(rigged.state, rigged.numbers);
    expect(writeCount(rigged)).toBe(1);
  });

  it('tallies a match of six champions, one row each (the built rows are scoreboard-dom.test.ts)', () => {
    const rigged = rig(TEAMS_3V3);
    rigged.board.update(rigged.state, rigged.numbers);
    rigged.feedback.death(1, 5, 0);
    rigged.feedback.death(2, 4, 0);
    rigged.feedback.death(3, 0, 4);
    (rigged.state.champions[5] as { alive: boolean }).alive = false;
    rigged.board.update(rigged.state, rigged.numbers);
    expect(rigged.rows.map((r) => r.kills.log.at(-1) ?? 'text=0')).toEqual([
      'text=2',
      'text=0',
      'text=0',
      'text=0',
      'text=1',
      'text=0',
    ]);
    expect(rigged.rows.map((r) => r.deaths.log.at(-1) ?? 'text=0')).toEqual([
      'text=1',
      'text=0',
      'text=0',
      'text=0',
      'text=1',
      'text=1',
    ]);
  });

  it('writes every changed count of one change, each cell once', () => {
    const rigged = rig();
    rigged.board.update(rigged.state, rigged.numbers);
    rigged.feedback.death(1, 2, 0);
    rigged.feedback.death(1, 3, 0);
    rigged.board.update(rigged.state, rigged.numbers);
    expect(rigged.rows[0]?.kills.log).toEqual(['text=2']);
    expect(rigged.rows[2]?.deaths.log).toEqual(['text=1']);
    expect(rigged.rows[3]?.deaths.log).toEqual(['text=1']);
  });

  it('writes the damage, the healing and the hit rate of a champion when they change, and only then', () => {
    const rigged = rig();
    rigged.board.update(rigged.state, rigged.numbers);
    rigged.numbers.attempts[0] = 1;
    rigged.board.update(rigged.state, rigged.numbers);
    expect(rigged.rows[0]?.hitRate.log).toEqual(['text=0%']);
    expect(writeCount(rigged)).toBe(1);
    Object.assign(rigged.numbers, { damage: [37, 0, -1, -1], healing: [0, 1204, -1, -1], hits: [1, 0, -1, -1] });
    rigged.numbers.attempts[0] = 3;
    rigged.board.update(rigged.state, rigged.numbers);
    expect(rigged.rows[0]?.damage.log).toEqual(['text=37']);
    expect(rigged.rows[1]?.healing.log).toEqual(['text=1204']);
    expect(rigged.rows[0]?.hitRate.log).toEqual(['text=0%', 'text=33%']);
    expect(writeCount(rigged)).toBe(4);
    // The same numbers in new lists, as every snapshot brings them, and a hit more at the same rate.
    rigged.board.update(rigged.state, structuredClone(rigged.numbers));
    rigged.numbers.hits[0] = 2;
    rigged.numbers.attempts[0] = 6;
    rigged.board.update(rigged.state, rigged.numbers);
    expect(writeCount(rigged)).toBe(4);
  });

  it('writes the numbers of an enemy once they are told, a dash for no attempt', () => {
    const rigged = rig();
    Object.assign(rigged.numbers, { damage: [0, 0, 0, 55], healing: [0, 0, 8, 0], hits: [0, 0, 0, 3], attempts: [0, 0, 0, 4] });
    rigged.board.update(rigged.state, rigged.numbers);
    expect(rigged.rows[2]?.damage.log).toEqual(['text=0']);
    expect(rigged.rows[2]?.healing.log).toEqual(['text=8']);
    expect(rigged.rows[2]?.hitRate.log).toEqual([]);
    expect(rigged.rows[3]?.damage.log).toEqual(['text=55']);
    expect(rigged.rows[3]?.hitRate.log).toEqual(['text=75%']);
  });
});
