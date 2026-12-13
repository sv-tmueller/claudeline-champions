// The scene of the redaction tests (redact.test.ts, redact-events.test.ts): a 2v2 with match flow in
// its round phase on an open arena with one pillar at the origin, so who sees whom is easy to read.
// Champions 0 and 1 are team A, 2 and 3 are team B.
import { expect } from 'vitest';
import { WARMUP_TICKS, createMatch, createTeamSight, step, teamSight } from '../src/index';
import type { ArenaDef, GameState, MatchConfig, TeamId } from '../src/index';
import { config2v2, openArena, place } from './helpers';

/** One blocking pillar of radius 1.5 at the origin. */
export const pillar: ArenaDef = openArena([
  { type: 'circle', x: 0, y: 0, r: 1.5, height: 2, blocksProjectiles: true },
]);

/**
 * A 2v2 in its round phase. Team A stands at (-8, 0) and (-8, 0.5): champion 2 of team B at
 * (8, 0) is behind the pillar and unseen, champion 3 at (8, 6) is seen.
 */
export function scene(): GameState {
  const config: MatchConfig = { ...config2v2(), roundsToWin: 3 };
  const state = createMatch(config, pillar, 1);
  for (let i = 0; i < WARMUP_TICKS; i++) step(state, []);
  expect(state.match?.phase).toBe('round');
  place(state, 0, -8, 0);
  place(state, 1, -8, 0.5);
  place(state, 2, 8, 0);
  place(state, 3, 8, 6);
  state.events = [];
  return state;
}

export function sightOf(state: GameState, team: TeamId) {
  const out = createTeamSight();
  teamSight(state, team, out);
  return out;
}
