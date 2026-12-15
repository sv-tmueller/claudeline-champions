import type { ChampionState, GameState, SimEvent, TeamId } from './state';
import { lineOfSight } from './vision';
import type { TeamSight } from './vision';

/*
 * Fog of war, what a team may be sent (docs/superpowers/specs/2026-12-07-fog-of-war-design.md,
 * sections 5, 5.1, 6.1 and 6.2). `vision.ts` says what a team sees; this file writes the state for
 * that team. Nothing here is read by `step` and nothing here writes the state it is given.
 */

/** The three classes of design section 5.1, a team's rule for delivering an event. */
export type EventClass = 'public' | 'champion' | 'place';

type EventOf<K extends SimEvent['type']> = Extract<SimEvent, { type: K }>;

/** What a rule reads of one team's view of a step: the state and the sight after it, and the batch. */
interface View {
  /** Whether the champion is an ally of the team. An id that is no champion (-1) is not. */
  isAlly(championId: number): boolean;
  /** Whether the champion is an ally or an enemy that the team sees at the end of the step. */
  seen(championId: number): boolean;
  /** Whether a living champion of the team has a clear segment to the point (F1's rule). */
  pointSeen(x: number, y: number): boolean;
  /** Whether the projectile was fired by an ally; false when the filter cannot tell. */
  projectileIsAlly(projectileId: number): boolean;
  /** Whether the team sees the area, or has an ally owner; false when the filter cannot tell. */
  areaSeen(areaId: number): boolean;
}

interface Rule<K extends SimEvent['type']> {
  class: EventClass;
  /** The event as the team may have it, or null when it may not have it. Never changes `event`. */
  deliver(event: EventOf<K>, view: View): SimEvent | null;
}

/** Public: always delivered, whole. */
function whole<K extends SimEvent['type']>(): Rule<K> {
  return { class: 'public', deliver: (event) => event };
}

/** By champion: delivered when the champion the event is about is an ally or is seen. */
function byChampion<K extends SimEvent['type']>(
  about: (event: EventOf<K>) => number,
): Rule<K> {
  return { class: 'champion', deliver: (event, view) => (view.seen(about(event)) ? event : null) };
}

/** By place: delivered when `deliver` returns an event; the rule may alter the event it delivers. */
function byPlace<K extends SimEvent['type']>(
  deliver: (event: EventOf<K>, view: View) => SimEvent | null,
): Rule<K> {
  return { class: 'place', deliver };
}

/**
 * The class and the rule of every event type (design 5.1). A `Record` over `SimEvent['type']` is
 * the compile-time fact: a new event type is a type error here until it has a class.
 */
const RULES: { [K in SimEvent['type']]: Rule<K> } = {
  // Public.
  roundStarted: whole(),
  suddenDeathStarted: whole(),
  roundEnded: whole(),
  matchEnded: whole(),
  orbSpawn: whole(),
  death: whole(),
  orbTaken: {
    class: 'public',
    // An enemy taker's energy is not sent; the pickup, the line and the orb vanishing stay.
    deliver: (event, view) =>
      view.isAlly(event.championId) ? event : { ...event, amount: 0, energy: 0 },
  },

  // By champion: the champion the event is about is the target, or the champion.
  damage: byChampion((e) => e.targetId),
  heal: byChampion((e) => e.targetId),
  statusApplied: byChampion((e) => e.targetId),
  statusExpired: byChampion((e) => e.targetId),
  shieldAbsorbed: byChampion((e) => e.targetId),
  castStarted: byChampion((e) => e.championId),
  castFired: byChampion((e) => e.championId),
  castInterrupted: byChampion((e) => e.championId),
  energyGained: {
    class: 'champion',
    // Only an allied caster's, and the target is named only when the team knows it.
    deliver: (event, view) => {
      if (!view.isAlly(event.championId)) return null;
      return view.seen(event.targetId) ? event : { ...event, targetId: -1 };
    },
  },

  // By place: the point is seen, or the owner or a target is an ally.
  projectileSpawned: byPlace((e, view) =>
    view.isAlly(e.ownerId) || view.pointSeen(e.x, e.y) ? e : null,
  ),
  projectileHit: byPlace((e, view) => {
    const shown = view.isAlly(e.ownerId) || view.isAlly(e.targetId) || view.pointSeen(e.x, e.y);
    if (!shown) return null;
    return view.seen(e.targetId) ? e : { ...e, targetId: -1 };
  }),
  projectileExpired: byPlace((e, view) =>
    view.projectileIsAlly(e.projectileId) || view.pointSeen(e.x, e.y) ? e : null,
  ),
  areaSpawned: byPlace((e, view) =>
    view.isAlly(e.ownerId) || view.pointSeen(e.x, e.y) ? e : null,
  ),
  areaTick: byPlace((e, view) => {
    if (!view.areaSeen(e.areaId) && !e.targetIds.some((id) => view.isAlly(id))) return null;
    return { ...e, targetIds: e.targetIds.filter((id) => view.seen(id)) };
  }),
  areaExpired: byPlace((e, view) => (view.areaSeen(e.areaId) ? e : null)),
  meleeArc: byPlace((e, view) => {
    const shown =
      view.isAlly(e.ownerId) ||
      e.targetIds.some((id) => view.isAlly(id)) ||
      view.pointSeen(e.x, e.y);
    if (!shown) return null;
    const out = { ...e, targetIds: e.targetIds.filter((id) => view.seen(id)) };
    // An arc ignores obstacles, and the event carries the caster's exact point.
    if (!view.seen(e.ownerId)) {
      out.x = 0;
      out.y = 0;
    }
    return out;
  }),
  // Both ends: a blink from a seen point to an unseen one would send the unseen point.
  teleport: byPlace((e, view) =>
    view.isAlly(e.championId) ||
    (view.pointSeen(e.fromX, e.fromY) && view.pointSeen(e.toX, e.toY))
      ? e
      : null,
  ),
  dashStarted: byPlace((e, view) =>
    view.isAlly(e.championId) || view.pointSeen(e.x, e.y) ? e : null,
  ),
  dashEnded: byPlace((e, view) =>
    view.isAlly(e.championId) || view.pointSeen(e.x, e.y) ? e : null,
  ),
};

/** The class of an event type under design section 5.1. */
export function eventClass(type: SimEvent['type']): EventClass {
  return RULES[type].class;
}

function viewOf(state: GameState, team: TeamId, sight: TeamSight, events: readonly SimEvent[]): View {
  const champions = state.champions;
  // A projectile or an area that the step removed is no longer in the state, and its events carry
  // no owner. Its spawn, when it is in the batch, says who owns it and where it began.
  const spawnedProjectiles = new Map<number, number>();
  const spawnedAreas = new Map<number, { ownerId: number; x: number; y: number }>();
  for (const e of events) {
    if (e.type === 'projectileSpawned') spawnedProjectiles.set(e.projectileId, e.ownerId);
    else if (e.type === 'areaSpawned') spawnedAreas.set(e.areaId, e);
  }
  const view: View = {
    isAlly: (id) => champions[id]?.team === team,
    seen: (id) => champions[id]?.team === team || sight.champions[id] === 1,
    pointSeen: (x, y) => {
      const point = { x, y };
      for (const ally of champions) {
        if (ally.team === team && ally.alive && lineOfSight(state, ally, point)) return true;
      }
      return false;
    },
    projectileIsAlly: (id) => {
      const live = state.projectiles.find((p) => p.id === id);
      if (live !== undefined) return live.team === team;
      const ownerId = spawnedProjectiles.get(id);
      return ownerId !== undefined && view.isAlly(ownerId);
    },
    areaSeen: (id) => {
      const at = state.areas.findIndex((a) => a.id === id);
      if (at >= 0) return (state.areas[at] as { team: TeamId }).team === team || sight.areas[at] === 1;
      const spawn = spawnedAreas.get(id);
      return spawn !== undefined && (view.isAlly(spawn.ownerId) || view.pointSeen(spawn.x, spawn.y));
    },
  };
  return view;
}

/**
 * The events of one step, or of a batch, as `team` may have them: the three classes of design
 * section 5.1 (`eventClass`). `state` is the state after the step and `sight` the record of
 * `teamSight(state, team, sight)` for it, so "seen" means seen at the end of the step. The result
 * is a new array in the input's order. An event it delivers unchanged is the input's own object,
 * and an event it alters is a copy; it never changes `events` or `state`. It allocates, like
 * `redactFor`. With `sight.fog` off every event is delivered whole.
 *
 * `projectileExpired`, `areaTick` and `areaExpired` name no owner. `step` removes a projectile or an
 * area in the same pass that emits its expiry, so an expiry reaches the filter with the entity
 * already gone from the state, and the filter knows the owner only from the spawn event of the same
 * batch.
 *
 * - A `projectileExpired` is delivered when its spawn in the same batch names an allied owner, or
 *   when its own point is seen.
 * - An `areaExpired` is delivered when its spawn in the same batch names an allied owner or a seen
 *   point. That happens only for an area whose spawn is in the same batch; in a one-step batch, one
 *   that spawns and expires in that step. It never happens for an area whose spawn is in an earlier
 *   batch, and so, in a one-step batch, for an area that outlives its spawn step: a fused area (it
 *   lives its fuse plus its duration), an end area spawned at a projectile's lifetime end (it gets
 *   one more tick), and every area of a longer duration.
 * - An `areaTick` is delivered when an ally is a target; otherwise by the area's mark while it
 *   lives, or by the `areaExpired` rule once the step has removed it.
 * - Reading a live entity for the owner of an expiry (the state path of `projectileIsAlly`, and of
 *   `areaSeen` as `areaExpired` uses it) is taken by no batch of a real `step`; the tests build
 *   such batches and say so. That is the safe side: nothing hidden leaks.
 * - The client reads one lost event today: an allied bolt's obstacle, edge or lifetime expiry at a
 *   point no living ally sees, whose impact ring is then not drawn (`feedback.ts:93`). It skips the
 *   `hit` expiry and has no area case. F7 needs a source for the owner (an owner on these events,
 *   or the entities of the step before) if a team is to have them.
 */
export function filterEventsFor(
  state: GameState,
  team: TeamId,
  sight: TeamSight,
  events: readonly SimEvent[],
): SimEvent[] {
  if (!sight.fog) return events.slice();
  const view = viewOf(state, team, sight, events);
  const out: SimEvent[] = [];
  for (const event of events) {
    const rule = RULES[event.type] as Rule<SimEvent['type']>;
    const delivered = rule.deliver(event, view);
    if (delivered !== null) out.push(delivered);
  }
  return out;
}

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
    recoverable: 0,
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
 * objects as the input and a table that `vision.ts` cached for the arena still serves it. `rng` and
 * `nextEntityId` are copied as they are, and are accepted (design 5.1): the first is drawn only at a
 * tied orb pickup (`orb.ts`), so it lets a client predict the next tie-break there, and the second
 * counts the projectiles and casts of both teams.
 *
 * - The champions array keeps its length and order. An unseen enemy keeps `id`, `team`,
 *   `championId`, `alive` and `maxHealth`; its position, velocity, aim, facing, health, recoverable band, energy,
 *   statuses, cooldowns, dash, cast and counter are zeroed or empty. A seen enemy, and every ally,
 *   is whole (design 6.2).
 * - `hidden` holds the ids of the redacted champions, in id order.
 * - An unseen enemy projectile or area is removed from its array, which stays in id order, and
 *   `casts` loses the records of hidden casters.
 * - A kept projectile's `hitIds` and a kept cast's `credited` lose the ids of `hidden`: they are
 *   lists of champions that a cast hit, in hit order, and the filter already gives an unseen enemy
 *   target as -1 on the events.
 *
 * A mark that is not 1, including one past the end of the record, is not seen. With `sight.fog`
 * off (outside the `round` phase, and in free play) nothing is redacted and `hidden` is empty.
 */
export function redactFor(state: GameState, team: TeamId, sight: TeamSight): GameState {
  const fog = sight.fog;
  const hidden: number[] = [];
  const champions = state.champions.map((c) => {
    if (!fog || c.team === team || sight.champions[c.id] === 1) return c;
    hidden.push(c.id);
    return redactedChampion(c);
  });
  // A list of champion ids that names no champion of `hidden`: the id of an unseen enemy that a cast
  // hit is what the filter replaces with -1 on the events, and it is no more sent in a list.
  const delivered = (ids: number[]) => (hidden.length === 0 ? ids : ids.filter((id) => !hidden.includes(id)));
  const projectiles = fog
    ? state.projectiles
        .filter((p, i) => p.team === team || sight.projectiles[i] === 1)
        .map((p) => ({ ...p, hitIds: delivered(p.hitIds) }))
    : state.projectiles;
  const areas = fog
    ? state.areas.filter((a, i) => a.team === team || sight.areas[i] === 1)
    : state.areas;
  const casts = fog
    ? state.casts
        .filter((c) => !hidden.includes(c.casterId))
        .map((c) => ({ ...c, credited: delivered(c.credited) }))
    : state.casts;
  const events = filterEventsFor(state, team, sight, state.events);
  // Every key of the state is named here, and the assignment below is a compile-time check that none
  // is missing: a new `GameState` field fails to compile until it has a line in this object (and a
  // rule for what a team may see of it), instead of reaching both teams by a spread.
  const shell = {
    tick: state.tick,
    rng: state.rng,
    champions,
    nextEntityId: state.nextEntityId,
    projectiles,
    areas,
    casts,
    match: state.match,
    hidden,
    events,
  };
  const named: Record<Exclude<keyof GameState, 'arena' | 'kits'>, unknown> = shell;
  void named;
  // The sim's lib has no deep clone, and a state is plain JSON by contract (`cloneState`); a `match`
  // that is undefined is left out by it, as the state's own key is.
  const copy = JSON.parse(JSON.stringify(shell)) as Omit<GameState, 'arena' | 'kits'>;
  return { ...copy, arena: state.arena, kits: state.kits };
}
