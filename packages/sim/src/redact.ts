import type { ChampionState, GameState, TeamId } from './state';
import type { TeamSight } from './vision';

/*
 * Fog of war, what a team may be sent (docs/superpowers/specs/2026-12-07-fog-of-war-design.md,
 * sections 5, 5.1, 6.1 and 6.2). `vision.ts` says what a team sees; this file writes the state for
 * that team. Nothing here is read by `step` and nothing here writes the state it is given.
 */

/** An unseen enemy: the five fields that stay public, and every other field zeroed or emptied. */
function redactedChampion(c: ChampionState): ChampionState {
  const out: ChampionState = {
    id: c.id,
    team: c.team,
    championId: c.championId,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facing: 0,
    aimX: 0,
    aimY: 0,
    health: 0,
    maxHealth: c.maxHealth,
    energy: 0,
    alive: c.alive,
    statuses: [],
    dash: null,
    // The array keeps its length, one slot for each ability slot, as a reader indexes it.
    cooldowns: c.cooldowns.map(() => 0),
    cast: null,
  };
  // The key is there when the kit declares a counter, and then so is the key of the copy.
  if (c.counter !== undefined) out.counter = { count: 0, lastHitTick: 0 };
  return out;
}

/**
 * The state for `team`, a copy of `state` without what the team does not see, written from the
 * `sight` that `teamSight(state, team, sight)` wrote for the same state. It never changes `state`
 * (the server calls it twice a snapshot on the one authoritative state), and it allocates: it
 * copies the state and runs every third tick on the server, not in the client's frame. `arena`
 * and `kits` are data that never changes after the match starts, so the copy holds the same
 * objects as the input and a table that `vision.ts` cached for the arena still serves it.
 *
 * - The champions array keeps its length and order. An unseen enemy keeps `id`, `team`,
 *   `championId`, `alive` and `maxHealth`; its position, velocity, aim, facing, health, energy,
 *   statuses, cooldowns, dash, cast and counter are zeroed or empty. A seen enemy, and every ally,
 *   is whole (design 6.2).
 * - `hidden` holds the ids of the redacted champions, in id order.
 * - An unseen enemy projectile or area is removed from its array, which stays in id order, and
 *   `casts` loses the records of hidden casters.
 *
 * A mark that is not 1, including one past the end of the record, is not seen. With `sight.fog`
 * off (outside the `round` phase, and in free play) nothing is redacted and `hidden` is empty.
 */
export function redactFor(state: GameState, team: TeamId, sight: TeamSight): GameState {
  const { arena, kits, ...rest } = state;
  const fog = sight.fog;
  const hidden: number[] = [];
  const champions = state.champions.map((c) => {
    if (!fog || c.team === team || sight.champions[c.id] === 1) return c;
    hidden.push(c.id);
    return redactedChampion(c);
  });
  const projectiles = fog
    ? state.projectiles.filter((p, i) => p.team === team || sight.projectiles[i] === 1)
    : state.projectiles;
  const areas = fog
    ? state.areas.filter((a, i) => a.team === team || sight.areas[i] === 1)
    : state.areas;
  const casts = fog ? state.casts.filter((c) => !hidden.includes(c.casterId)) : state.casts;
  const shell = { ...rest, champions, projectiles, areas, casts, events: [], hidden };
  // The sim's lib has no deep clone, and a state is plain JSON by contract (`cloneState`).
  const copy = JSON.parse(JSON.stringify(shell)) as Omit<GameState, 'arena' | 'kits'>;
  return { ...copy, arena, kits };
}
