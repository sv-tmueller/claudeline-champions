import { abilityOf, findKit } from './cast';
import { SLOTS } from './input';
import type { Slot } from './input';
import type { AbilityEffect, AbilitySpec, EndAreaSpec } from './kit';
import type { ChampionState, Effect, GameState, SimEvent, TeamId } from './state';

// The numbers of the scoreboard (rules.md section 6): damage, healing, hits and attempts of each
// champion, as totals of the match. A tally reads the events of each step and never writes the state,
// so it changes nothing of the play. The bot match and the server count with this one file. It needs
// the whole events of a step: the events a team is sent are not enough (fog of war), so an online
// page counts nothing itself and shows what the server sends.

/**
 * What a team may know of the numbers, by champion id. Every entry is a whole number, and -1 where the
 * team may not know it: an enemy before the first round has ended.
 */
export interface MatchNumbers {
  damage: number[];
  healing: number[];
  hits: number[];
  attempts: number[];
}

/** A cast that counts as an attempt, for as long as something of it can still hit. */
interface Attempt {
  ownerId: number;
  /** Whether reaching an ally is a hit: only a healing shot. */
  heals: boolean;
  /** Whether it is in `attempts` already. */
  counted: boolean;
  /** Whether it is in `hits` already: one cast is one hit at most. */
  hit: boolean;
}

interface Totals {
  damage: Float64Array;
  healing: Float64Array;
  hits: Int32Array;
  attempts: Int32Array;
}

export interface MatchTally {
  /** Goes up when a total changes, or when a round end lets a team know more. */
  changes: number;
  /** The totals up to now. */
  readonly live: Totals;
  /** The totals at the end of the last round, a draw included. */
  readonly settled: Totals;
  /** Whether a round has ended. */
  roundOver: boolean;
  /** By champion id: `STRIKES`, `SHOT` and `HEALS` of each ability, at `abilityIndex`. */
  readonly abilities: readonly Uint8Array[];
  /** By champion id: the cast whose effects run in its turn, null for a cast that is no attempt. */
  readonly casting: (Attempt | null)[];
  /** By champion id: the cast of the dash it is in. */
  readonly dashing: (Attempt | null)[];
  /** The attempts of the projectiles and areas that exist, by entity id. */
  readonly entities: Map<number, Attempt>;
}

/** The ability deals damage, and aiming it at the caster changes nothing about that. */
const STRIKES = 1;
/** The ability fires a shot with ally effects, which damages or heals. Self-cast it fires nothing. */
const SHOT = 2;
/** That shot heals. */
const HEALS = 4;

function damages(effects: readonly Effect[]): boolean {
  return effects.some((e) => e.type === 'damage' || (e.type === 'applyStatus' && e.status.type === 'dot'));
}

function heals(effects: readonly Effect[]): boolean {
  return effects.some((e) => e.type === 'heal' || (e.type === 'applyStatus' && e.status.type === 'hot'));
}

function areaDamages(area: Pick<EndAreaSpec, 'targets' | 'effects'>): boolean {
  return area.targets !== 'allies' && damages(area.effects);
}

function effectFlags(effect: AbilityEffect): number {
  switch (effect.type) {
    case 'projectile': {
      const strikes = damages(effect.effects) || (effect.endArea !== undefined && areaDamages(effect.endArea));
      if (effect.allyEffects === undefined) return strikes ? STRIKES : 0;
      if (heals(effect.allyEffects)) return SHOT | HEALS;
      return strikes ? SHOT : 0;
    }
    case 'area':
      return areaDamages(effect) ? STRIKES : 0;
    case 'meleeArc':
      return damages(effect.effects) ? STRIKES : 0;
    case 'dash':
      return flagsOf(effect.then);
    default:
      return 0;
  }
}

function flagsOf(effects: AbilitySpec['effects']): number {
  let flags = 0;
  for (const effect of effects) flags |= effectFlags(effect);
  return flags;
}

function abilityIndex(slot: Slot, ex: boolean): number {
  return 2 * SLOTS.indexOf(slot) + (ex ? 1 : 0);
}

function abilityFlags(state: GameState, champion: ChampionState): Uint8Array {
  const flags = new Uint8Array(2 * SLOTS.length);
  const kit = findKit(state, champion);
  if (kit === undefined) return flags;
  for (const slot of SLOTS) {
    for (const ex of [false, true]) flags[abilityIndex(slot, ex)] = flagsOf(abilityOf(kit, slot, ex).effects);
  }
  return flags;
}

function createTotals(count: number): Totals {
  return {
    damage: new Float64Array(count),
    healing: new Float64Array(count),
    hits: new Int32Array(count),
    attempts: new Int32Array(count),
  };
}

/** The tally of a match from its first step on. Make it right after `createMatch`. */
export function createMatchTally(state: GameState): MatchTally {
  const { champions } = state;
  return {
    changes: 0,
    live: createTotals(champions.length),
    settled: createTotals(champions.length),
    roundOver: false,
    abilities: champions.map((champion) => abilityFlags(state, champion)),
    casting: champions.map(() => null),
    dashing: champions.map(() => null),
    entities: new Map(),
  };
}

function countAttempt(tally: MatchTally, attempt: Attempt): void {
  if (attempt.counted) return;
  attempt.counted = true;
  const { attempts } = tally.live;
  attempts[attempt.ownerId] = (attempts[attempt.ownerId] as number) + 1;
  tally.changes += 1;
}

/** The attempt reached the champion: a hit when that is an enemy, or an ally of a healing shot. */
function reach(tally: MatchTally, state: GameState, attempt: Attempt, targetId: number): void {
  if (attempt.hit) return;
  const enemy = state.champions[targetId]?.team !== state.champions[attempt.ownerId]?.team;
  if (!enemy && !attempt.heals) return;
  attempt.hit = true;
  const { hits } = tally.live;
  hits[attempt.ownerId] = (hits[attempt.ownerId] as number) + 1;
  tally.changes += 1;
}

function fired(tally: MatchTally, event: Extract<SimEvent, { type: 'castFired' }>): void {
  const id = event.championId;
  const flags = tally.abilities[id]?.[abilityIndex(event.slot, event.ex)] ?? 0;
  if (flags === 0) {
    tally.casting[id] = null;
    return;
  }
  const attempt: Attempt = { ownerId: id, heals: (flags & HEALS) !== 0, counted: false, hit: false };
  tally.casting[id] = attempt;
  // An ability that is only a shot with ally effects waits for the shot: a self-cast fires none.
  if ((flags & STRIKES) !== 0) countAttempt(tally, attempt);
}

/** Ties a new projectile or area to its attempt, if it has one. */
function claim(tally: MatchTally, entityId: number, attempt: Attempt | null | undefined): void {
  if (!attempt) return;
  tally.entities.set(entityId, attempt);
  countAttempt(tally, attempt);
}

function settle(tally: MatchTally): void {
  const { live, settled } = tally;
  settled.damage.set(live.damage);
  settled.healing.set(live.healing);
  settled.hits.set(live.hits);
  settled.attempts.set(live.attempts);
  tally.roundOver = true;
  // The round took every projectile and area with it, and the next one starts with no dash.
  tally.entities.clear();
  tally.casting.fill(null);
  tally.dashing.fill(null);
  tally.changes += 1;
}

function addHealth(
  tally: MatchTally,
  state: GameState,
  event: Extract<SimEvent, { type: 'damage' | 'heal' }>,
): void {
  // The ring (`RING_SOURCE_ID`) is no champion, so its damage is nobody's.
  const source = state.champions[event.sourceId];
  const target = state.champions[event.targetId];
  if (source === undefined || target === undefined) return;
  const damage = event.type === 'damage';
  if (damage === (source.team === target.team)) return;
  const total = damage ? tally.live.damage : tally.live.healing;
  total[source.id] = (total[source.id] as number) + event.amount;
  tally.changes += 1;
}

/**
 * Counts the events of one step. Call it once after every `step`, before the next one.
 *
 * No event of a hit names its cast, so the tally follows the order in which `step` writes them. In
 * the turn of a champion, what a cast makes comes after its `castFired`, and what the end of a dash
 * makes comes after that `dashEnded`. The area a projectile leaves comes right after its
 * `projectileExpired`. Entities that a dev tool spawned between two steps have no attempt.
 */
export function countStep(tally: MatchTally, state: GameState): void {
  const { events } = state;
  const { casting, dashing, entities } = tally;
  /** The attempt of the projectile that ended in the event before this one. */
  let ended: Attempt | undefined;
  for (let i = 0; i < events.length; i++) {
    const event = events[i] as SimEvent;
    const before = ended;
    ended = undefined;
    switch (event.type) {
      case 'damage':
      case 'heal':
        addHealth(tally, state, event);
        break;
      case 'castFired':
        fired(tally, event);
        break;
      case 'dashStarted':
        dashing[event.championId] = casting[event.championId] ?? null;
        break;
      case 'dashEnded':
        // Only these three ends fire the `then` effects (`fireDashThen`).
        if (event.reason === 'complete' || event.reason === 'blocked' || event.reason === 'rooted') {
          casting[event.championId] = dashing[event.championId] ?? null;
        }
        dashing[event.championId] = null;
        break;
      case 'projectileSpawned':
        claim(tally, event.projectileId, casting[event.ownerId]);
        break;
      case 'areaSpawned':
        claim(tally, event.areaId, events[i - 1]?.type === 'projectileExpired' ? before : casting[event.ownerId]);
        break;
      case 'projectileHit': {
        const attempt = entities.get(event.projectileId);
        if (attempt !== undefined) reach(tally, state, attempt, event.targetId);
        break;
      }
      case 'areaTick': {
        const attempt = entities.get(event.areaId);
        if (attempt === undefined) break;
        // An area is no healing shot: only an enemy in it is a hit.
        for (let k = 0; k < event.targetIds.length && !attempt.hit; k++) {
          const targetId = event.targetIds[k] as number;
          if (state.champions[targetId]?.team !== state.champions[attempt.ownerId]?.team) {
            reach(tally, state, attempt, targetId);
          }
        }
        break;
      }
      case 'meleeArc': {
        // An arc finds enemies only.
        const attempt = casting[event.ownerId];
        if (attempt && event.targetIds.length > 0) reach(tally, state, attempt, event.targetIds[0] as number);
        break;
      }
      case 'projectileExpired':
        ended = entities.get(event.projectileId);
        entities.delete(event.projectileId);
        break;
      case 'areaExpired':
        entities.delete(event.areaId);
        break;
      case 'roundEnded':
        settle(tally);
        break;
      default:
        break;
    }
  }
}

/** The numbers of a match before its first step: 0 for the team's own, -1 for the enemies'. */
export function createMatchNumbers(champions: readonly { readonly team: TeamId }[], team: TeamId): MatchNumbers {
  const start = () => champions.map((champion) => (champion.team === team ? 0 : -1));
  return { damage: start(), healing: start(), hits: start(), attempts: start() };
}

/**
 * Writes what `team` may know into `out`: its own champions up to now, and the enemies up to the end of
 * the last round, or -1 before a round has ended. So no number tells what the fog hides.
 */
export function writeNumbersFor(tally: MatchTally, state: GameState, team: TeamId, out: MatchNumbers): void {
  const { champions } = state;
  for (let id = 0; id < champions.length; id++) {
    const own = (champions[id] as ChampionState).team === team;
    if (!own && !tally.roundOver) continue;
    const from = own ? tally.live : tally.settled;
    out.damage[id] = Math.round(from.damage[id] as number);
    out.healing[id] = Math.round(from.healing[id] as number);
    out.hits[id] = from.hits[id] as number;
    out.attempts[id] = from.attempts[id] as number;
  }
}
