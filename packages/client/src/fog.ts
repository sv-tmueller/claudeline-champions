import {
  createTeamSight,
  lineOfSight,
  teamSight,
  type GameState,
  type Point,
  type SimEvent,
  type TeamId,
  type TeamSight,
} from '@claudeline/sim';

/*
 * Fog of war on the local path (docs/superpowers/specs/2026-12-07-fog-of-war-design.md, F3): what the
 * local team sees of a state, and which events the team is told of. The sim owns the rule (`teamSight`,
 * `lineOfSight`); this file keeps the record the client asks it to write every tick, and the sound and
 * ring gate that follows the event classes of design section 5.1. Online the page computes no sight:
 * `fromServer` writes the record from what the server marked as hidden. Nothing here allocates once the
 * record has grown to the state: it runs in every tick of the frame path (the heap probe counts it).
 */

/** What the event gate reads: the team that looks, and what it sees. `Fog` is one; a test can pass a literal. */
export interface FogView {
  readonly team: TeamId;
  readonly sight: TeamSight;
}

/**
 * The local team's sight, written once a tick by `update` into a record allocated once. With the fog off
 * (`enabled` false: the dev address `fog=off`) the sight is never computed and every `*Marks()` is
 * undefined, which the views read as "draw everything"; the sim's own rule does the same outside the
 * `round` phase and in free play (`TeamSight.fog` false), so a reader never needs the phase.
 */
export class Fog implements FogView {
  readonly sight: TeamSight = createTeamSight();

  constructor(
    readonly team: TeamId,
    readonly enabled: boolean,
  ) {}

  /** Call after every step: the sight of the state, for the team. A dead local champion adds none. */
  update(state: GameState): void {
    if (this.enabled) teamSight(state, this.team, this.sight);
  }

  /** Online: the marks of a state the server has redacted. `hidden` names the unseen enemies, and every projectile and area in it is seen. */
  fromServer(state: GameState): void {
    if (!this.enabled) return;
    const sight = this.sight;
    // The phase rule is the sim's (`teamSight`): the fog applies in the round only.
    sight.fog = state.match?.phase === 'round';
    sight.champions = allSeen(sight.champions, state.champions.length);
    sight.projectiles = allSeen(sight.projectiles, state.projectiles.length);
    sight.areas = allSeen(sight.areas, state.areas.length);
    const hidden = state.hidden;
    if (hidden === undefined) return;
    for (let i = 0; i < hidden.length; i++) sight.champions[hidden[i] as number] = 0;
  }

  /** The mark of each champion by id (1 seen, 0 not), or undefined when every champion is drawn. */
  championMarks(): Uint8Array | undefined {
    return this.sight.fog ? this.sight.champions : undefined;
  }

  /** The mark of each projectile by its index in `state.projectiles`, or undefined when all are drawn. */
  projectileMarks(): Uint8Array | undefined {
    return this.sight.fog ? this.sight.projectiles : undefined;
  }

  /** The mark of each area by its index in `state.areas`, or undefined when all are drawn. */
  areaMarks(): Uint8Array | undefined {
    return this.sight.fog ? this.sight.areas : undefined;
  }
}

/** `marks`, or a longer array when it is too short (it grows by doubling, so it settles), with every mark 1. */
function allSeen(marks: Uint8Array, count: number): Uint8Array {
  const out = marks.length >= count ? marks : new Uint8Array(Math.max(count, marks.length * 2, 8));
  return out.fill(1);
}

/**
 * Shows or hides each champion view by its mark (`Fog.championMarks`, one per champion by id, the same order
 * as `views`), and returns the mask of the drawn champions, bit `i` for champion `i`. A view's `visible` is
 * written only when it changes, so a steady frame writes none; a hard cut, no fade. Without marks the fog is
 * off and every view is drawn. Allocates nothing.
 */
export function showChampions(views: readonly { visible: boolean }[], marks: Uint8Array | undefined): number {
  let mask = 0;
  for (let i = 0; i < views.length; i++) {
    const view = views[i] as { visible: boolean };
    const drawn = marks === undefined || marks[i] === 1;
    if (view.visible !== drawn) view.visible = drawn;
    if (drawn) mask |= 1 << i;
  }
  return mask;
}

/**
 * The mask of the champions the marks draw, bit `i` for champion `i` of the first `count`: what `showChampions`
 * returns, without touching a view. With no marks the fog is off and every champion is drawn. Allocates nothing.
 */
export function drawnMask(marks: Uint8Array | undefined, count: number): number {
  let mask = 0;
  for (let i = 0; i < count; i++) if (marks === undefined || marks[i] === 1) mask |= 1 << i;
  return mask;
}

// A teleport names two points, and the sight test takes one point object: these hold each in turn.
const tail: Point = { x: 0, y: 0 };
const head: Point = { x: 0, y: 0 };

function isAlly(state: GameState, team: TeamId, championId: number): boolean {
  return state.champions[championId]?.team === team;
}

function seenChampion(state: GameState, fog: FogView, championId: number): boolean {
  return isAlly(state, fog.team, championId) || fog.sight.champions[championId] === 1;
}

/** Whether a living champion of the team has a clear segment to the point (the sim's rule, F1). */
function seenPoint(state: GameState, team: TeamId, point: Point): boolean {
  const champions = state.champions;
  for (let i = 0; i < champions.length; i++) {
    const ally = champions[i] as GameState['champions'][number];
    if (ally.team === team && ally.alive && lineOfSight(state, ally, point)) return true;
  }
  return false;
}

function anyAlly(state: GameState, team: TeamId, ids: readonly number[]): boolean {
  for (let i = 0; i < ids.length; i++) if (isAlly(state, team, ids[i] as number)) return true;
  return false;
}

/**
 * Whether an entity that is gone from the state, so its events name no owner, was an ally's: the spawn event
 * of the same batch says. `state.events` is the batch the client routes.
 */
function spawnedByAlly(state: GameState, team: TeamId, spawn: 'projectileSpawned' | 'areaSpawned', id: number): boolean {
  const events = state.events;
  for (let i = 0; i < events.length; i++) {
    const event = events[i] as SimEvent;
    if (event.type === 'projectileSpawned' && spawn === 'projectileSpawned' && event.projectileId === id) {
      return isAlly(state, team, event.ownerId);
    }
    if (event.type === 'areaSpawned' && spawn === 'areaSpawned' && event.areaId === id) {
      return isAlly(state, team, event.ownerId);
    }
  }
  return false;
}

/** The team's own projectile, or one the batch shows an ally spawning; false when it cannot tell. */
function allyProjectile(state: GameState, team: TeamId, id: number): boolean {
  const projectiles = state.projectiles;
  for (let i = 0; i < projectiles.length; i++) {
    const p = projectiles[i] as GameState['projectiles'][number];
    if (p.id === id) return p.team === team;
  }
  return spawnedByAlly(state, team, 'projectileSpawned', id);
}

/** Whether the team sees the area or owns it, by the mark while it lives and by the spawn once it is gone. */
function seenArea(state: GameState, fog: FogView, id: number): boolean {
  const areas = state.areas;
  for (let i = 0; i < areas.length; i++) {
    const a = areas[i] as GameState['areas'][number];
    if (a.id === id) return a.team === fog.team || fog.sight.areas[i] === 1;
  }
  const events = state.events;
  for (let i = 0; i < events.length; i++) {
    const event = events[i] as SimEvent;
    if (event.type === 'areaSpawned' && event.areaId === id) {
      return isAlly(state, fog.team, event.ownerId) || seenPoint(state, fog.team, event);
    }
  }
  return false;
}

/**
 * Whether the local team is told of `event`, by the classes of design section 5.1 and the answer of the sim's
 * `filterEventsFor` for the same state, sight and batch (a test compares the two on every event type). A step's
 * events are `state.events`, and `fog.sight` must be written for the state after the step, so "seen" is seen at
 * the end of the step. It reads the state and writes nothing, and allocates nothing: the client calls it for
 * each event it routes. With the fog off, or outside the round phase, everything is told.
 *
 * What the sim's filter does to the fields of a delivered event (zeroing a point, setting an id to -1) is
 * not done here: the client has the whole state and only decides whether an event plays a sound or starts a ring.
 */
export function delivered(state: GameState, fog: FogView, event: SimEvent): boolean {
  if (!fog.sight.fog) return true;
  const team = fog.team;
  switch (event.type) {
    case 'roundStarted':
    case 'suddenDeathStarted':
    case 'roundEnded':
    case 'matchEnded':
    case 'orbSpawn':
    case 'death':
    case 'orbTaken':
      return true;
    case 'damage':
    case 'heal':
    case 'statusApplied':
    case 'statusExpired':
    case 'shieldAbsorbed':
      return seenChampion(state, fog, event.targetId);
    case 'castStarted':
    case 'castFired':
    case 'castInterrupted':
      return seenChampion(state, fog, event.championId);
    case 'energyGained':
      return isAlly(state, team, event.championId);
    case 'projectileSpawned':
    case 'areaSpawned':
      return isAlly(state, team, event.ownerId) || seenPoint(state, team, event);
    case 'projectileHit':
      return isAlly(state, team, event.ownerId) || isAlly(state, team, event.targetId) || seenPoint(state, team, event);
    case 'projectileExpired':
      return allyProjectile(state, team, event.projectileId) || seenPoint(state, team, event);
    case 'areaTick':
      return seenArea(state, fog, event.areaId) || anyAlly(state, team, event.targetIds);
    case 'areaExpired':
      return seenArea(state, fog, event.areaId);
    case 'meleeArc':
      return (
        isAlly(state, team, event.ownerId) || anyAlly(state, team, event.targetIds) || seenPoint(state, team, event)
      );
    case 'teleport':
      // Both ends: a blink from a seen point to an unseen one would show the unseen point.
      if (isAlly(state, team, event.championId)) return true;
      tail.x = event.fromX;
      tail.y = event.fromY;
      head.x = event.toX;
      head.y = event.toY;
      return seenPoint(state, team, tail) && seenPoint(state, team, head);
    case 'dashStarted':
    case 'dashEnded':
      return isAlly(state, team, event.championId) || seenPoint(state, team, event);
  }
}
