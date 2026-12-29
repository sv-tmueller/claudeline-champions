import { countStep, createMatchTally, writeNumbersFor, type GameState, type MatchNumbers, type TeamId } from '@claudeline/sim';

/** The count of a bot match, which the page plays itself: what the scoreboard shows of it. */
export interface LocalNumbers {
  /** Call after every `step`, before the next one clears its events. */
  count(state: GameState): void;
}

/** Counts `state`'s match from its first step on, into `out`, as `team` may know it. */
export function createLocalNumbers(state: GameState, team: TeamId, out: MatchNumbers): LocalNumbers {
  const tally = createMatchTally(state);
  let written = tally.changes;
  return {
    count(state) {
      countStep(tally, state);
      if (tally.changes === written) return;
      written = tally.changes;
      writeNumbersFor(tally, state, team, out);
    },
  };
}
