import { ORB_WARNING_TICKS } from '@claudeline/sim';
import type { ChampionState, GameState, TeamSight } from '@claudeline/sim';
import type { Vec2 } from './grid';
import { isRemembered } from './memory';
import type { Memory } from './memory';
import { seesChampion } from './view';

// The energy orb (rules.md 3.3, spec section 6, bots.md The energy orb). Pure and allocation-free:
// each function reads the state and writes into a record the caller owns.

/**
 * Whether the orb is up for the walk, meaning warned or collectible: a match in its round phase whose
 * orb is not taken and whose phaseTicks have reached `ORB_WARNING_TICKS` (1020, the tick of the sim's
 * `orbSpawn`), so that a bot the contest rule sends walks from the warning and arrives near
 * `ORB_COLLECTIBLE_TICKS` (1200), when the sim lets a champion take it (#437). The take is the
 * sim's, not the bot's: no bot reads 1200. Writes the orb's point into `out` when it is up, and leaves
 * `out` alone when it is not.
 */
export function orbUpInto(out: Vec2, state: GameState): boolean {
  const match = state.match;
  if (match === undefined || match.phase !== 'round') return false;
  const orb = match.orb;
  if (orb === undefined || orb.taken || match.phaseTicks < ORB_WARNING_TICKS) return false;
  out.x = orb.x;
  out.y = orb.y;
  return true;
}

/**
 * Whether the bot is strictly nearer the point than every alive enemy, the centres compared by
 * squared distance. A tie is not nearer; allies and the dead are not counted. With a sight record
 * (`view`, see view.ts) an enemy the record does not mark is not read: it counts as near only when
 * the bot's `memory` (see memory.ts) holds it, and then at the place it last saw it; with no memory,
 * or once the memory has run out, an enemy that is not seen is not near.
 */
export function nearerThanEnemies(
  state: GameState,
  me: ChampionState,
  point: Vec2,
  view?: TeamSight,
  memory?: Memory,
): boolean {
  const dx = me.x - point.x;
  const dy = me.y - point.y;
  const own = dx * dx + dy * dy;
  for (let i = 0; i < state.champions.length; i++) {
    const c = state.champions[i] as ChampionState;
    if (c.team === me.team) continue;
    let ex: number;
    let ey: number;
    if (seesChampion(view, c)) {
      if (!c.alive) continue;
      ex = c.x - point.x;
      ey = c.y - point.y;
    } else if (memory !== undefined && isRemembered(memory, state, c.id)) {
      ex = (memory.x[c.id] as number) - point.x;
      ey = (memory.y[c.id] as number) - point.y;
    } else {
      continue;
    }
    if (!(own < ex * ex + ey * ey)) return false;
  }
  return true;
}

/**
 * Whether no living ally of the bot is nearer the point than it is, or as near with a lower champion
 * index: of the allies the one nearest the orb contests it, and a tie goes to the lower index (#476).
 * The centres are compared by squared distance, as `nearerThanEnemies` does. An ally is always seen by
 * its own team, so the test reads the state the same way with the fog on and off; the dead are not
 * counted, and the bot itself is not its own ally. With no ally (a 1v1) it is true.
 */
export function nearestOfAllies(state: GameState, me: ChampionState, point: Vec2): boolean {
  const dx = me.x - point.x;
  const dy = me.y - point.y;
  const own = dx * dx + dy * dy;
  for (let i = 0; i < state.champions.length; i++) {
    const c = state.champions[i] as ChampionState;
    if (c.team !== me.team || c.id === me.id || !c.alive) continue;
    const ax = c.x - point.x;
    const ay = c.y - point.y;
    const theirs = ax * ax + ay * ay;
    if (theirs < own || (theirs === own && c.id < me.id)) return false;
  }
  return true;
}
