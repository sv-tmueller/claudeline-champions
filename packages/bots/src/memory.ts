import { CHAMPION_RADIUS, TICK_RATE } from '@claudeline/sim';
import type { ChampionState, GameState, TeamSight } from '@claudeline/sim';
import { segmentClear } from './geometry';
import type { NavGrid, Vec2 } from './grid';
import { lineOfSight } from './sight';
import type { SightScratch } from './sight';
import { seesChampion } from './view';

// The memory of a bot under fog of war (F5b, bots.md, Fog of war: the memory and the search). For each
// enemy champion it keeps where the bot last saw it, how it was moving and the tick, so that a bot
// that has lost sight of every enemy can walk to the place it last saw one instead of standing. It
// is private state of the bot (`think` stays a pure function of the state, the record and that
// state) and it holds only what the bot read of a champion the record marked, or the spawn points,
// which are the arena's and not an enemy's: nothing in it comes from an unseen enemy.
//
// Every array is made once, in `createMemory`, and rewritten in place: a think allocates nothing.

/** How long a sighting is kept, in ticks (5 s). A starting value of the design, not a measured one. */
export const MEMORY_TICKS = 300;

/**
 * How far along its last seen velocity the search puts an enemy that has been out of sight, at most,
 * in ticks (0.5 s): a bot that rounded a corner is likely a few metres on, and not 5 s of running on.
 */
export const PROJECT_TICKS = 30;

/** The champions of a match: two teams of at most three. A champion with a higher id is never kept. */
const SLOTS_KEPT = 6;

/**
 * The place a candidate of the search is tried at: a segment of no length, which `segmentClear` calls
 * clear only for a place a champion's centre may stand at. Its fields are doubles from the first.
 */
const probe: Vec2 = { x: 0.5, y: 0.5 };

export interface Memory {
  /** The `match.round` of the last think that wrote, or -1 before the first. */
  round: number;
  /** The `state.tick` of the last think that wrote. */
  tick: number;
  /** By champion id: the tick it was last seen (or its spawn written), or -1 for none. */
  seenTick: Int32Array;
  x: Float64Array;
  y: Float64Array;
  vx: Float64Array;
  vy: Float64Array;
}

export function createMemory(): Memory {
  return {
    round: -1,
    tick: -1,
    seenTick: new Int32Array(SLOTS_KEPT).fill(-1),
    x: new Float64Array(SLOTS_KEPT),
    y: new Float64Array(SLOTS_KEPT),
    vx: new Float64Array(SLOTS_KEPT),
    vy: new Float64Array(SLOTS_KEPT),
  };
}

/**
 * Forgets everything and writes the enemies of `team` back at their spawn points, standing, as of
 * this tick: the spawn of a champion is its rank among its team by id, as `createMatch` places them.
 * The arena's spawns are public, so a bot that starts a round on an arena that hides the other side
 * walks toward it instead of standing for good.
 */
function reset(memory: Memory, state: GameState, team: ChampionState['team']): void {
  memory.seenTick.fill(-1);
  for (let i = 0; i < state.champions.length; i++) {
    const c = state.champions[i] as ChampionState;
    if (c.team === team || c.id >= SLOTS_KEPT) continue;
    let slot = 0;
    for (let k = 0; k < state.champions.length; k++) {
      const other = state.champions[k] as ChampionState;
      if (other.team === c.team && other.id < c.id) slot++;
    }
    const spawn = (c.team === 'A' ? state.arena.spawns.teamA : state.arena.spawns.teamB)[slot];
    if (spawn === undefined) continue;
    memory.x[c.id] = spawn[0];
    memory.y[c.id] = spawn[1];
    memory.vx[c.id] = 0;
    memory.vy[c.id] = 0;
    memory.seenTick[c.id] = state.tick;
  }
}

/**
 * Called on every think of a bot that has a sight record with the fog on (and on no other: with no
 * record, or `fog` off, the bot sees everything and has nothing to remember). Every enemy the record
 * marks and that is alive is written as it stands: position, velocity and this tick. An enemy the
 * record marks and that is dead is forgotten. An enemy it does not mark is left as it was, and its
 * own fields are never read.
 *
 * A round reset (another `match.round`, or a tick of the state that is earlier than the last think's:
 * another match) first drops every sighting and writes the spawns (see `reset`).
 */
export function observe(memory: Memory, state: GameState, me: ChampionState, view: TeamSight | undefined): void {
  if (view === undefined || !view.fog) return;
  const match = state.match;
  const round = match === undefined ? 0 : match.round;
  if (round !== memory.round || state.tick < memory.tick) {
    reset(memory, state, me.team);
    memory.round = round;
  }
  memory.tick = state.tick;
  for (let i = 0; i < state.champions.length; i++) {
    const c = state.champions[i] as ChampionState;
    if (c.team === me.team || c.id >= SLOTS_KEPT || !seesChampion(view, c)) continue;
    if (!c.alive) {
      memory.seenTick[c.id] = -1;
      continue;
    }
    memory.x[c.id] = c.x;
    memory.y[c.id] = c.y;
    memory.vx[c.id] = c.vx;
    memory.vy[c.id] = c.vy;
    memory.seenTick[c.id] = state.tick;
  }
}

/**
 * Whether the memory holds the champion `id`: it was seen (or written at its spawn) at most
 * `MEMORY_TICKS` ticks before this state, and not after it.
 */
export function isRemembered(memory: Memory, state: GameState, id: number): boolean {
  const seen = memory.seenTick[id];
  if (seen === undefined || seen < 0) return false;
  const age = state.tick - seen;
  return age >= 0 && age <= MEMORY_TICKS;
}

/**
 * Whether a living champion of `team` has a clear line to `place`, the sight of the team's record: the
 * test of `teamSight` (vision.ts), a centre to centre segment through the obstacles that block
 * projectiles, with no range limit, from any living champion of the team. A champion standing on the
 * place sees it. The champions are read for their team, their life and their position, which are the
 * bot's own side's and never hidden.
 */
function seenByTeam(state: GameState, team: ChampionState['team'], place: Vec2, sight: SightScratch): boolean {
  for (let i = 0; i < state.champions.length; i++) {
    const ally = state.champions[i] as ChampionState;
    if (ally.team === team && ally.alive && lineOfSight(state, ally, place, sight)) return true;
  }
  return false;
}

/**
 * The place a bot with no enemy in sight walks to, written into `out`: of the remembered enemies of
 * the other team, the one whose place is nearest to the bot (a tie goes to the lower id), where the
 * place is the last seen position moved along the last seen velocity for the ticks since, at most
 * `PROJECT_TICKS` of them, and kept inside the arena (a champion radius from its edge). When that
 * place is one the bot's champion could not stand at, because the velocity is the walking one before
 * the sim's collision and it can run into an obstacle, the place is the last seen position, which the
 * sim has resolved clear of obstacles. False, with `out` untouched, when no enemy is remembered.
 * `grid` is the bot's own navigation grid of the arena.
 *
 * A place that the team sees empty is dropped from the memory (#439, search v2) and is not a
 * candidate: the bot sees no enemy on this think (it is a search), and from where a living champion
 * of its team has a clear line to the place, an enemy standing there would be marked. A bot that
 * stands on the place sees it, so that is the case of arriving. The place tested is the one the bot
 * would walk to, as above. Every remembered place is tested, not the nearest alone, so the next
 * place is the nearest of those not seen empty. `sight` is the bot's own scratch of the line-of-sight
 * test. The entry is written on every candidate, with its own value when it is kept, so that the
 * store has type feedback from the first think and the first drop is not the first run of it (see
 * `dodgeInto`, #346).
 */
export function searchPointInto(
  out: Vec2,
  memory: Memory,
  state: GameState,
  me: ChampionState,
  grid: NavGrid,
  sight: SightScratch,
): boolean {
  const halfWidth = state.arena.size.width / 2 - CHAMPION_RADIUS;
  const halfHeight = state.arena.size.height / 2 - CHAMPION_RADIUS;
  let found = false;
  let bestX = 0;
  let bestY = 0;
  let bestDistance = Infinity;
  for (let i = 0; i < state.champions.length; i++) {
    const c = state.champions[i] as ChampionState;
    if (c.team === me.team || !isRemembered(memory, state, c.id)) continue;
    const since = state.tick - (memory.seenTick[c.id] as number);
    const age = since > PROJECT_TICKS ? PROJECT_TICKS : since;
    let x = (memory.x[c.id] as number) + ((memory.vx[c.id] as number) * age) / TICK_RATE;
    let y = (memory.y[c.id] as number) + ((memory.vy[c.id] as number) * age) / TICK_RATE;
    if (x > halfWidth) x = halfWidth;
    else if (x < -halfWidth) x = -halfWidth;
    if (y > halfHeight) y = halfHeight;
    else if (y < -halfHeight) y = -halfHeight;
    probe.x = x;
    probe.y = y;
    if (!segmentClear(grid, probe, probe)) {
      x = memory.x[c.id] as number;
      y = memory.y[c.id] as number;
      probe.x = x;
      probe.y = y;
    }
    const empty = seenByTeam(state, me.team, probe, sight);
    memory.seenTick[c.id] = empty ? -1 : (memory.seenTick[c.id] as number);
    if (empty) continue;
    const dx = x - me.x;
    const dy = y - me.y;
    const distance = dx * dx + dy * dy;
    // Strict, and the scan runs in id order, so a tie keeps the lower id.
    if (distance >= bestDistance) continue;
    found = true;
    bestX = x;
    bestY = y;
    bestDistance = distance;
  }
  if (!found) return false;
  out.x = bestX;
  out.y = bestY;
  return true;
}
