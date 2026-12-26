import type { RealisticMotion } from './realistic/motion';
import {
  ORB_COLLECTIBLE_TICKS,
  ORB_WARNING_TICKS,
  ROUND_END_TICKS,
  type ChampionState,
  type GameState,
  type SimEvent,
  type TeamId,
} from '@claudeline/sim';
import {
  CAST_ATTACK,
  CAST_OTHER,
  triggerCast,
  triggerDash,
  triggerDeath,
  triggerHit,
  triggerInterrupt,
  triggerSnap,
  type ChampionAnim,
} from './champion-anim';
import { delivered, type FogView } from './fog';
import { RING_TINT_ALLY, RING_TINT_ENEMY, RING_TINT_YELLOW, type ImpactRings, type RingTint } from './impact-rings';
import { snapTeleport, type Pose } from './interpolate';
import type { KillFeed } from './kill-feed';
import type { LaunchFlashes } from './launch-flash';
import { ORB_HIDDEN, ORB_UP, ORB_WARNING, type OrbView } from './orb-view';

/** A hit flash lasts this many sim ticks. */
export const FLASH_TICKS = 8;

export type ProjectileHitEvent = Extract<SimEvent, { type: 'projectileHit' }>;
export type ProjectileExpiredEvent = Extract<SimEvent, { type: 'projectileExpired' }>;
export type CastStartedEvent = Extract<SimEvent, { type: 'castStarted' }>;
export type CastFiredEvent = Extract<SimEvent, { type: 'castFired' }>;
export type CastInterruptedEvent = Extract<SimEvent, { type: 'castInterrupted' }>;

/**
 * Every handler gets the sim tick the events belong to, as `state.tick` after the step.
 * `hit`, `expire`, `cast` and `interrupt` get the sim's event record and read its fields: a
 * raw double passed to a call is boxed where V8 does not inline it (issue #89). The handlers
 * run cold, a few times per window, so they load no double field: `cast` and `interrupt`
 * read the champion id and the slot, and store integers.
 */
export interface FeedbackHandlers {
  damage(tick: number, targetId: number, sourceId: number): void;
  /** A cast began its windup. */
  cast(tick: number, event: CastStartedEvent): void;
  /** A cast's windup is over: it takes effect now. */
  fired(tick: number, event: CastFiredEvent): void;
  /** A cast in its windup was cut off. */
  interrupt(tick: number, event: CastInterruptedEvent): void;
  /** A champion's dash began (`active` 1) or ended (0). */
  dash(tick: number, championId: number, active: number): void;
  /** Round `round` began, at the end of its countdown. */
  roundStarted(tick: number, round: number): void;
  /** A round ended: the sim freezes a running dash and emits no dashEnded for it. */
  roundEnded(tick: number): void;
  /** A projectile touched a champion. */
  hit(tick: number, event: ProjectileHitEvent): void;
  /** A projectile ended on an obstacle, the boundary or its lifetime. */
  expire(tick: number, event: ProjectileExpiredEvent): void;
  death(tick: number, targetId: number, sourceId: number): void;
  /** The orb's warning: it becomes collectible in 3 s. The point is the view's, from the match. */
  orbSpawn(tick: number): void;
  /** A champion took the orb. Only the id is read: the rest of the event is doubles. */
  orbTaken(tick: number, championId: number): void;
}

/**
 * Call after every `step`: the sim clears `state.events` at the start of the
 * next one. Indexed loop and no allocation, since it runs in the frame loop.
 *
 * `fog` is the local team's sight (fog.ts), written for the state after the step: what the team is not told
 * of (design 5.1, `delivered`) makes no flash and no ring, and does not count as a hit. That is the damage
 * of an unseen enemy, a bolt that hits or ends where nobody of the team sees. The clips are not gated, except
 * that the Hit clip follows the gated `damage` event: an unseen champion's cast, dash and death still move its
 * clip, whose view is hidden, so a view that comes into sight shows what it is doing and no clip is left running
 * when a dash ends out of sight. Without `fog`, or with the fog off, every event is routed.
 *
 * `previous` is the offline start's: the poses the next draw comes from, which a teleport moves to its destination,
 * seen or not. That is done here, and not in a pass of its own beside `step`, for V8: it inlined the small pass into
 * the tick loop, whose optimized code then died with the event objects at every collection (#304).
 */
export function routeEvents(state: GameState, handlers: FeedbackHandlers, fog?: FogView, previous?: Pose[]): void {
  const events = state.events;
  const tick = state.tick;
  for (let i = 0; i < events.length; i++) {
    const event = events[i];
    if (!event) continue;
    switch (event.type) {
      case 'damage':
        if (fog === undefined || delivered(state, fog, event)) handlers.damage(tick, event.targetId, event.sourceId);
        break;
      case 'castStarted':
        handlers.cast(tick, event);
        break;
      case 'castFired':
        if (fog === undefined || delivered(state, fog, event)) handlers.fired(tick, event);
        break;
      case 'castInterrupted':
        handlers.interrupt(tick, event);
        break;
      case 'dashStarted':
        handlers.dash(tick, event.championId, 1);
        break;
      case 'dashEnded':
        handlers.dash(tick, event.championId, 0);
        break;
      case 'roundStarted':
        handlers.roundStarted(tick, event.round);
        break;
      case 'roundEnded':
        handlers.roundEnded(tick);
        break;
      case 'projectileHit':
        if (fog === undefined || delivered(state, fog, event)) handlers.hit(tick, event);
        break;
      case 'projectileExpired':
        // The 'hit' expiry repeats the position of the projectileHit before it. A 'roundEnd'
        // expiry is a shot cut off by the round's end or start, where nothing was hit.
        if (event.reason !== 'hit' && event.reason !== 'roundEnd' && (fog === undefined || delivered(state, fog, event))) {
          handlers.expire(tick, event);
        }
        break;
      case 'death':
        handlers.death(tick, event.targetId, event.sourceId);
        break;
      case 'orbSpawn':
        handlers.orbSpawn(tick);
        break;
      case 'orbTaken':
        handlers.orbTaken(tick, event.championId);
        break;
      case 'teleport':
        if (previous !== undefined) snapTeleport(event, previous);
        break;
      default:
        // Heal, area and the other spawn events have no feedback yet.
        break;
    }
  }
}

/** Ids from a flash mask, comma separated. Allocates, so call it only when the mask changed. */
export function flashText(mask: number): string {
  const ids: number[] = [];
  for (let id = 0; mask >>> id !== 0; id++) if ((mask >>> id) & 1) ids.push(id);
  return ids.join(',');
}

/**
 * The flash text of every mask of `championCount` champions, indexed by mask.
 * Made once at startup, so writing the flash hook builds no string.
 */
export function flashTexts(championCount: number): string[] {
  const texts: string[] = [];
  for (let mask = 0; mask < 2 ** championCount; mask++) texts.push(flashText(mask));
  return texts;
}

/**
 * Flash windows, hit and death counters, the impact rings, the kill feed, the triggers
 * of the champions' animations and the mode of the orb view.
 */
export class CombatFeedback implements FeedbackHandlers {
  /** Running total of projectile hits. */
  hits = 0;
  /** Running total of deaths. */
  deaths = 0;
  /**
   * Match totals per champion id, for the scoreboard: the deaths of the champion and the kills it
   * got. A death counts for its victim always. A kill counts for the source only when the source
   * is another champion of the match, so the ring (`RING_SOURCE_ID`, -1) credits nobody. Never
   * reset: a page is one match, and Restart reloads it.
   */
  readonly killCounts: Int32Array;
  readonly deathCounts: Int32Array;
  /** Deaths that changed a count so far, so the scoreboard can skip its cells while it stands still. */
  tallyChanges = 0;
  private readonly flashEndTick: number[];
  /** The round the page stands ready for (`getReady`). A new page stands ready for round 1. */
  private readyRound = 1;

  /**
   * `champions` is the match's champion array (read for teams, so a hit's ring can tell a
   * heal bolt from a damage shot), `localTeam` the team whose projectiles are ally-coloured
   * and `anims` the animation record of each champion, which the handlers write the pending
   * triggers of (champion-anim.ts takes them in `draw`). `orb` is the view the orb events and the
   * countdown and end set the mode of; a feedback built without one (most tests) only writes the feed.
   * `onRoundStart` is called once a round, from `getReady`, where the camera takes its start zoom back. `launches` is the
   * flash of each realistic champion's shot (launch-flash.ts).
   */
  constructor(
    private readonly champions: readonly { readonly team: TeamId }[],
    private readonly localTeam: TeamId,
    private readonly rings: ImpactRings,
    private readonly killFeed: KillFeed,
    private readonly anims: readonly ChampionAnim[],
    private readonly orb?: OrbView,
    private readonly onRoundStart?: () => void,
    private readonly launches?: LaunchFlashes,
  ) {
    this.flashEndTick = Array.from({ length: champions.length }, () => 0);
    this.killCounts = new Int32Array(champions.length);
    this.deathCounts = new Int32Array(champions.length);
  }

  readonly realistic: (RealisticMotion | undefined)[] = [];

  damage(tick: number, targetId: number, sourceId: number): void {
    if (targetId >= 0 && targetId < this.flashEndTick.length) {
      this.flashEndTick[targetId] = tick + FLASH_TICKS;
    }
    // The round's ring (`RING_SOURCE_ID`, -1) hurts but does not stagger.
    if (sourceId >= 0) {
      const anim = this.anims[targetId];
      this.realistic[targetId]?.hit(tick);
      if (anim !== undefined) triggerHit(anim);
    }
  }

  cast(tick: number, event: Pick<CastStartedEvent, 'championId' | 'slot' | 'ex'>): void {
    const id = event.championId;
    const anim = this.anims[id];
    this.realistic[id]?.cast(tick, event.slot, event.ex);
    if (anim !== undefined) triggerCast(anim, event.slot === 'M1' ? CAST_ATTACK : CAST_OTHER);
  }

  fired(tick: number, event: CastFiredEvent): void {
    const id = event.championId;
    const joints = this.realistic[id]?.launchJoints(event.slot, event.ex);
    if (joints !== undefined) this.launches?.fire(id, tick, joints);
  }

  interrupt(tick: number, event: CastInterruptedEvent): void {
    const id = event.championId;
    const anim = this.anims[id];
    this.realistic[id]?.interrupt(tick);
    if (anim !== undefined) triggerInterrupt(anim);
  }

  dash(tick: number, championId: number, active: number): void {
    const anim = this.anims[championId];
    if (!active) this.realistic[championId]?.land(tick);
    if (anim !== undefined) triggerDash(anim, active);
  }

  /** Online: a dash read from a state, for one whose event did not come. What the clips know already is left alone. */
  settleDash(tick: number, championId: number, active: number): void {
    if (this.anims[championId]?.dashing !== active) this.dash(tick, championId, active);
  }

  roundEnded(): void {
    this.orb?.setMode(ORB_HIDDEN);
    for (let i = 0; i < this.anims.length; i++) triggerDash(this.anims[i] as ChampionAnim, 0);
  }

  /** Only a page that did not see the countdown (it slept through it) gets ready here. */
  roundStarted(tick: number, round: number): void {
    if (round > this.readyRound) this.getReady(tick, round);
  }

  /**
   * Gets the page ready for the next round at its first sight of the countdown, when the sim has put
   * everyone back. `state` is the one shown and `tick` the tick shown. Online the state can be ahead of
   * the events still to come, and a death told afterwards would lay a champion down again: so this waits
   * until `tick` is past the deciding step of the round before, the last one with events. Called every
   * step or frame, it reads integers and allocates nothing.
   */
  standReady(state: GameState, tick: number): void {
    const match = state.match;
    if (match === undefined || match.phase !== 'warmup' || match.round < this.readyRound) return;
    // The countdown began ROUND_END_TICKS - 1 steps after the deciding one.
    if (tick <= state.tick - match.phaseTicks - ROUND_END_TICKS + 1) return;
    this.getReady(tick, match.round + 1);
  }

  /** Clears what the last round left behind, for round `round`. */
  private getReady(tick: number, round: number): void {
    this.readyRound = round;
    this.launches?.clear();
    for (let i = 0; i < this.realistic.length; i++) this.realistic[i]?.reset(tick);
    this.orb?.setMode(ORB_HIDDEN);
    for (let i = 0; i < this.anims.length; i++) triggerSnap(this.anims[i] as ChampionAnim);
    this.onRoundStart?.();
  }

  hit(tick: number, event: ProjectileHitEvent): void {
    this.hits += 1;
    // A hit on the owner's own team is a heal bolt: its ring has the colour of the owner
    // team's projectiles. Any other hit is yellow, and so is one that names an unknown champion.
    const owner = this.champions[event.ownerId];
    const target = this.champions[event.targetId];
    let tint: RingTint = RING_TINT_YELLOW;
    if (owner !== undefined && target !== undefined && owner.team === target.team) {
      tint = owner.team === this.localTeam ? RING_TINT_ALLY : RING_TINT_ENEMY;
    }
    this.rings.spawn(event, tick, tint);
  }

  expire(tick: number, event: ProjectileExpiredEvent): void {
    this.rings.spawn(event, tick);
  }

  death(tick: number, targetId: number, sourceId: number): void {
    this.deaths += 1;
    this.launches?.clear(targetId);
    this.tally(targetId, sourceId);
    this.killFeed.push(tick, sourceId, targetId);
    const anim = this.anims[targetId];
    this.realistic[targetId]?.death(tick);
    if (anim !== undefined) triggerDeath(anim);
  }

  /**
   * What a page that starts in the middle of a match has missed, from its first state and the server's
   * totals: the counts, the orb and each champion's clips. At the start of a match it changes nothing.
   */
  resume(state: GameState, kills: readonly number[], deaths: readonly number[]): void {
    this.killCounts.set(kills);
    this.deathCounts.set(deaths);
    this.tallyChanges += 1;
    const match = state.match;
    if (match?.phase === 'round' && match.orb !== undefined && !match.orb.taken) {
      if (match.phaseTicks >= ORB_WARNING_TICKS) this.orb?.setMode(ORB_WARNING);
      if (match.phaseTicks >= ORB_COLLECTIBLE_TICKS) this.orb?.setMode(ORB_UP);
    }
    const inRound = match?.phase === 'round';
    for (const champion of state.champions) this.resumeChampion(state.tick, champion, inRound);
  }

  /**
   * The clips of one champion as it is now: no line, no count, no sound. `inRound` is whether the state is of
   * a running round: the end of a round freezes a dash and leaves it in the state.
   */
  resumeChampion(tick: number, champion: ChampionState, inRound: boolean): void {
    const id = champion.id;
    const anim = this.anims[id];
    // The clips' last position may be the zeroed one of an unseen champion: no displacement is read from it.
    if (anim !== undefined) anim.fresh = 1;
    this.dash(tick, id, inRound && champion.dash !== null ? 1 : 0);
    if (champion.cast !== null) this.cast(tick, { championId: id, slot: champion.cast.slot, ex: champion.cast.ex });
    if (champion.alive) return;
    this.realistic[id]?.death(tick);
    if (anim !== undefined) triggerDeath(anim);
  }

  orbSpawn(): void {
    this.orb?.setMode(ORB_WARNING);
  }

  orbTaken(tick: number, championId: number): void {
    this.killFeed.pushOrb(tick, championId);
    this.orb?.setMode(ORB_HIDDEN);
  }

  /** Integers only, like the handlers: a death is cold, and the counts are typed arrays. */
  private tally(targetId: number, sourceId: number): void {
    const count = this.deathCounts.length;
    if (targetId < 0 || targetId >= count) return;
    this.deathCounts[targetId] = (this.deathCounts[targetId] ?? 0) + 1;
    if (sourceId >= 0 && sourceId < count && sourceId !== targetId) {
      this.killCounts[sourceId] = (this.killCounts[sourceId] ?? 0) + 1;
    }
    this.tallyChanges += 1;
  }

  isFlashing(id: number, tick: number): boolean {
    return tick < (this.flashEndTick[id] ?? 0);
  }

  /** Bit i is set while champion i flashes. Three or four champions per team fit easily. */
  flashMask(tick: number): number {
    let mask = 0;
    for (let id = 0; id < this.flashEndTick.length; id++) {
      if (this.isFlashing(id, tick)) mask |= 1 << id;
    }
    return mask;
  }
}
