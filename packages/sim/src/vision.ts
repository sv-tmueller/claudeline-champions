import type { ArenaDef } from './arena';
import { CHAMPION_RADIUS } from './constants';
import type { Point } from './geometry';
import type { GameState, TeamId } from './state';

/*
 * Fog of war, the sim's half (docs/superpowers/specs/2026-12-07-fog-of-war-design.md, sections 4,
 * 6.1 and 10): which champions, projectiles and areas a team sees. Nothing here is read by `step`,
 * and no state field is added: a caller asks for the sight of a state it already has.
 *
 * The line-of-sight test is the answer of `hasLineOfSight`, from a port that allocates nothing.
 * `hasLineOfSight` allocates about 128 B a call on arena01 (each sweep it calls returns a double
 * that V8 boxes), and the client asks for nine champion pairs a tick, and for thousands of floor
 * cells a refresh. The port is the circle sweep of `sweepCircleAt` and the slab test of
 * `sweepRectAt` with a radius of 0, written inline over the arena's blockers as numbers in a
 * typed array (an obstacle object's x can hold 1 in one circle and 1.5 in the next, two
 * representations, and V8 boxes the double it loads from one of them; a typed array loads every
 * value as a double), with the same operations in the same order, and only `+ - * /` and
 * `Math.sqrt`, as the sim's lint requires. A test compares it with `hasLineOfSight`.
 */

// One blocker is TABLE_STRIDE numbers: kind (CIRCLE or RECT), x, y, then r for a circle, w and h
// for a rect. An obstacle that does not block projectiles is not in the table.
const TABLE_STRIDE = 5;
const CIRCLE = 0;
const RECT = 1;

/**
 * The blockers of each arena, as numbers. The key is the arena object of a state: a clone of a
 * state holds another arena object and builds its own table once. The cache holds nothing that a
 * result depends on, only a copy of values that never change after `parseArenaDef`. Changing an
 * arena in place after the first call is not supported: the table is not rebuilt, so `lineOfSight`
 * would stop agreeing with `hasLineOfSight`, which reads the live obstacles.
 */
const tables = new WeakMap<ArenaDef, Float64Array>();

/**
 * The arena of the last call and its table, read before the map. A call on the arena of the call
 * before it, which is every call but the first of a client or of a room, does not touch the map:
 * `WeakMap.get` in the hot path read 40 B a call in the allocation test (in the run after the
 * `teamSight` test, with the same code called with other shapes of point), and the single slot
 * reads 0. Callers that alternate
 * between arena objects fall back to the map, which still builds each table once.
 */
let lastArena: ArenaDef | undefined;
let lastTable: Float64Array = new Float64Array(0);

function tableOf(arena: ArenaDef): Float64Array {
  if (arena === lastArena) return lastTable;
  let table = tables.get(arena);
  if (table === undefined) {
    table = buildTable(arena);
    tables.set(arena, table);
  }
  lastArena = arena;
  lastTable = table;
  return table;
}

function buildTable(arena: ArenaDef): Float64Array {
  const blockers = arena.obstacles.filter((o) => o.blocksProjectiles);
  const table = new Float64Array(blockers.length * TABLE_STRIDE);
  blockers.forEach((o, i) => {
    const at = i * TABLE_STRIDE;
    table[at + 1] = o.x;
    table[at + 2] = o.y;
    if (o.type === 'circle') {
      table[at] = CIRCLE;
      table[at + 3] = o.r;
    } else {
      table[at] = RECT;
      table[at + 3] = o.w;
      table[at + 4] = o.h;
    }
  });
  return table;
}

/**
 * Whether the segment from `from` to `to` clears every blocker of `table`; touching counts as
 * blocked. The points are objects and not four numbers because V8 boxes a double that it passes
 * to a call it does not inline.
 */
function clear(table: Float64Array, from: Point, to: Point): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  for (let at = 0; at < table.length; at += TABLE_STRIDE) {
    const ox = table[at + 1] as number;
    const oy = table[at + 2] as number;
    if (table[at] === CIRCLE) {
      const r = table[at + 3] as number;
      const fx = from.x - ox;
      const fy = from.y - oy;
      const q = fx * fx + fy * fy - r * r;
      // A start inside the circle, or touching it, is blocked.
      if (q <= 0) return false;
      const a = dx * dx + dy * dy;
      // A zero-length segment never leaves its start, which is outside.
      if (a === 0) continue;
      const b = 2 * (fx * dx + fy * dy);
      // Outside and moving away or sideways: no root at t >= 0.
      if (b >= 0) continue;
      const disc = b * b - 4 * a * q;
      if (disc < 0) continue;
      const t = (-b - Math.sqrt(disc)) / (2 * a);
      if (t <= 1) return false;
    } else {
      const w = table[at + 3] as number;
      const h = table[at + 4] as number;
      const minX = ox - w / 2 - 0;
      const maxX = ox + w / 2 + 0;
      const minY = oy - h / 2;
      const maxY = oy + h / 2;
      let tMin = 0;
      let tMax = 1;
      if (dx === 0) {
        if (from.x < minX || from.x > maxX) continue;
      } else {
        let t1 = (minX - from.x) / dx;
        let t2 = (maxX - from.x) / dx;
        if (t1 > t2) {
          const swap = t1;
          t1 = t2;
          t2 = swap;
        }
        if (t1 > tMin) tMin = t1;
        if (t2 < tMax) tMax = t2;
        if (tMin > tMax) continue;
      }
      if (dy === 0) {
        if (from.y < minY || from.y > maxY) continue;
      } else {
        let t1 = (minY - from.y) / dy;
        let t2 = (maxY - from.y) / dy;
        if (t1 > t2) {
          const swap = t1;
          t1 = t2;
          t2 = swap;
        }
        if (t1 > tMin) tMin = t1;
        if (t2 < tMax) tMax = t2;
        if (tMin > tMax) continue;
      }
      // Both slabs overlap inside [0, 1]: the segment touches the rectangle.
      return false;
    }
  }
  return true;
}

/**
 * Whether the segment from `from` to `to` clears every obstacle that blocks projectiles; touching
 * counts as blocked. It gives the answer of `hasLineOfSight` on every segment (a test compares
 * the two on random segments and on a grid of every arena), is symmetric, and allocates nothing
 * once the arena's table exists: the first call on an arena object builds it. A client calls it
 * for one segment, without a `TeamSight` record: the floor refresh of the fog and the aim
 * preview's teleport marker. A point that is a `ChampionState`, a projectile or an area works as
 * it is; pass the same point objects again and again, and not a fresh one a call.
 */
export function lineOfSight(state: GameState, from: Point, to: Point): boolean {
  return clear(tableOf(state.arena), from, to);
}

/**
 * What a team sees of a state, in a record the caller owns and `teamSight` writes. A mark is 1 for
 * seen and 0 for not seen, so a reader tests `=== 1`.
 *
 * - `fog`: whether the fog applies to the state (rules 1.4). When it is false every mark is 1.
 * - `champions`: by champion id. A champion of the team is always 1, a dead one included.
 * - `projectiles` and `areas`: by index in `state.projectiles` and `state.areas`, the state the
 *   record was written from. A projectile or an area of the team is always 1.
 *
 * Only the first `champions.length`, `projectiles.length` and `areas.length` marks of the state
 * are written; a mark past them, left from a state with more entities, is stale and not read.
 */
export interface TeamSight {
  fog: boolean;
  champions: Uint8Array;
  projectiles: Uint8Array;
  areas: Uint8Array;
}

export function createTeamSight(): TeamSight {
  return {
    fog: false,
    champions: new Uint8Array(0),
    projectiles: new Uint8Array(0),
    areas: new Uint8Array(0),
  };
}

/** `marks` or a longer array, never shorter than `n`; it grows by doubling, so a record settles. */
function fit(marks: Uint8Array, n: number): Uint8Array {
  if (marks.length >= n) return marks;
  return new Uint8Array(Math.max(n, marks.length * 2, 8));
}

/**
 * Writes into `out` which champions, projectiles and areas of the state `team` sees. A thing of
 * `team` is always seen. A thing of the other team is seen when any living champion of `team` has
 * a clear centre to centre segment to its position, through the obstacles that block projectiles,
 * with no range limit; a dead champion gives no sight. An enemy area is also seen when a living
 * champion of `team` is in reach of it (the area's radius plus the champion radius, the reach at
 * which it applies its effects), whatever hides its centre. A dead enemy champion is tested by its
 * position like a living one.
 *
 * The fog applies only in the `round` phase of a match with match flow (`state.match`); in free
 * play and in every other phase everything is seen (rules 1.4).
 *
 * It reads the state and never writes it, `step` does not call it, and it allocates nothing once
 * `out` is as long as the state's lists and the arena's table exists; a record of `createTeamSight`
 * grows on its first calls.
 */
export function teamSight(state: GameState, team: TeamId, out: TeamSight): void {
  const champions = state.champions;
  const projectiles = state.projectiles;
  const areas = state.areas;
  out.champions = fit(out.champions, champions.length);
  out.projectiles = fit(out.projectiles, projectiles.length);
  out.areas = fit(out.areas, areas.length);
  const match = state.match;
  const fog = match !== undefined && match.phase === 'round';
  out.fog = fog;
  if (!fog) {
    out.champions.fill(1, 0, champions.length);
    out.projectiles.fill(1, 0, projectiles.length);
    out.areas.fill(1, 0, areas.length);
    return;
  }

  const table = tableOf(state.arena);
  for (let i = 0; i < champions.length; i++) {
    const c = champions[i]!;
    out.champions[i] = c.team === team || seenFrom(table, champions, team, c) ? 1 : 0;
  }
  for (let i = 0; i < projectiles.length; i++) {
    const p = projectiles[i]!;
    out.projectiles[i] = p.team === team || seenFrom(table, champions, team, p) ? 1 : 0;
  }
  for (let i = 0; i < areas.length; i++) {
    const a = areas[i]!;
    out.areas[i] =
      a.team === team || seenFrom(table, champions, team, a) || reachedBy(champions, team, a)
        ? 1
        : 0;
  }
}

/** Whether a living champion of `team` has a clear segment to `point`. */
function seenFrom(
  table: Float64Array,
  champions: GameState['champions'],
  team: TeamId,
  point: Point,
): boolean {
  for (let i = 0; i < champions.length; i++) {
    const ally = champions[i]!;
    if (ally.team === team && ally.alive && clear(table, ally, point)) return true;
  }
  return false;
}

/** Whether a living champion of `team` is within reach of `area`, as `stepAreas` measures it. */
function reachedBy(
  champions: GameState['champions'],
  team: TeamId,
  area: { x: number; y: number; radius: number },
): boolean {
  const reach = area.radius + CHAMPION_RADIUS;
  for (let i = 0; i < champions.length; i++) {
    const ally = champions[i]!;
    if (!ally.alive || ally.team !== team) continue;
    const dx = ally.x - area.x;
    const dy = ally.y - area.y;
    // The length of `geometry.length`, without the call.
    if (Math.sqrt(dx * dx + dy * dy) <= reach) return true;
  }
  return false;
}
