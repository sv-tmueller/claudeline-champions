// The scene of the fog tests (fog.test.ts, fog-routing.test.ts): a 2v2 in its round phase on the size and
// spawns of arena01 with one pillar of radius 1.5 at the origin, the scene of the sim's redaction tests.
// A test-only module, like test-kits.ts: main.ts never imports it, so it is not in the bundle.
import { WARMUP_TICKS, createMatch, parseArenaDef, step, type ArenaDef, type GameState } from '@claudeline/sim';
import arena01Json from '../../../data/test-arenas/arena01.json';

export const arena: ArenaDef = {
  ...parseArenaDef(arena01Json),
  obstacles: [{ type: 'circle', x: 0, y: 0, r: 1.5, height: 2, blocksProjectiles: true }],
};

/** A point team A sees from its champions in `scene()`, and one the pillar hides from them. */
export const SEEN = { x: 0, y: 5 };
export const HIDDEN = { x: 8.5, y: 0.2 };

export function place(state: GameState, id: number, x: number, y: number): void {
  const champion = state.champions[id];
  if (!champion) throw new Error(`no champion ${id}`);
  champion.x = x;
  champion.y = y;
}

export const PLAYERS = [
  { championId: 'hargrim', team: 'A' },
  { championId: 'quillon', team: 'A' },
  { championId: 'lumeth', team: 'B' },
  { championId: 'skerrow', team: 'B' },
] as const;

/**
 * The 2v2 past its warmup: team A stands at (-8, 0) and (-8, 0.5) (champions 0 and 1), champion 2 of team B at
 * (8, 0) is behind the pillar and unseen, champion 3 at (8, 6) is seen.
 */
export function scene(): GameState {
  const state = createMatch({ teamSize: 2, roundsToWin: 3, players: [...PLAYERS] }, arena, 1);
  for (let i = 0; i < WARMUP_TICKS; i++) step(state, []);
  if (state.match?.phase !== 'round') throw new Error('the scene is not in its round phase');
  place(state, 0, -8, 0);
  place(state, 1, -8, 0.5);
  place(state, 2, 8, 0);
  place(state, 3, 8, 6);
  state.events = [];
  return state;
}
