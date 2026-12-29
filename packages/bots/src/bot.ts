import { SLOTS } from '@claudeline/sim';
import type { ChampionState, GameState, PlayerInput, TeamSight } from '@claudeline/sim';
import { NOMINAL_PROJECTILE_SPEED } from './aim';
import {
  buttonsOf,
  chooseCast,
  computeCues,
  createCastCues,
  createKitCache,
  findKit,
  refreshKitCache,
  updateRuns,
  waitsFor,
} from './casting';
import type { CastChoice } from './casting';
import { TIERS } from './difficulty';
import type { Difficulty } from './difficulty';
import { clearDodgeMemo, createDodgeScratch, dodgeInto } from './dodge';
import { chooseEscape, createEscapeScratch } from './escape';
import { createFollower, followPathInto } from './follow';
import type { PathFollower } from './follow';
import { buildNavGrid, cellCenterInto } from './grid';
import type { NavGrid, Vec2 } from './grid';
import { createMeasure, distanceInto } from './hypot';
import type { Measure } from './hypot';
import { chooseIntent, scoreIntentsInto } from './intent';
import type { Intent, ScoredIntent, Scores } from './intent';
import { KITE_STEP, createKiteScratch, kiteStepInto } from './kite';
import { createMemory, explorePointInto, observe, remembersEnemy, searchPointInto } from './memory';
import { nearerThanEnemies, nearestOfAllies, orbUpInto } from './orb';
import type { BotProfile } from './profile';
import {
  SIGHT_CLEARANCE,
  SIGHT_RADIUS,
  clearShot,
  clearShotWith,
  createSightScratch,
  nearestSightCellIn,
} from './sight';
import type { SightScratch } from './sight';
import type { MoveCommand } from './steer';
import { seesChampion } from './view';

export { KITE_STEP };

export interface Bot {
  /**
   * Call once per tick, before `step`. Never mutates the state. Returns the bot's own record,
   * which its next `think` overwrites: a caller that keeps the input longer copies it.
   *
   * `sight` is the sight record of the bot's own team (`teamSight` of the sim, written for this
   * state). With none, or with a record whose `fog` is off, the bot reads the whole state. With a
   * record it reads an enemy champion, a projectile or an area of the other team only when the
   * record marks it, and an enemy it does not see does not exist for it. It reads the record and
   * never writes or keeps it.
   */
  think(state: GameState, sight?: TeamSight): PlayerInput;
  /** The intent and target the bot is acting on now, as a fresh copy. For tests and tools. */
  inspect(): { intent: Intent; targetId: number };
}

/** A target stays the target unless another enemy is more than this much nearer, in metres. */
export const TARGET_SWITCH_MARGIN = 1;
/**
 * Thinks a retreating bot that has lost sight of its target goes on to its spawn under fog, before it
 * searches or explores again (1 s). See `think`.
 */
export const RETREAT_HOLD_TICKS = 60;
/** Thinks for which one aim error draw is kept. */
export const AIM_ERROR_HOLD = 15;

/**
 * What the path follower is walking to: the target, the bot's own spawn, a cell that sees the
 * target, the energy orb, the place the bot last saw an enemy it no longer sees, or, when it remembers none,
 * the place the exploration walks round the arena's centre to (`explore`, #460).
 */
type FollowGoal = 'target' | 'spawn' | 'sight' | 'orb' | 'search' | 'explore';

/** The path a bot walks, and the kind of goal it led to on the previous think and leads to on this one. */
interface Walk {
  follower: PathFollower;
  /**
   * Null after a think that did not call `follow`, so a follower never carries a plan across a gap.
   */
  previousGoal: FollowGoal | null;
  currentGoal: FollowGoal | null;
}

/**
 * What a bot with a target does with its think: `stand`, `walkTowards` or `seekShot` (see `move`). `toSpawn` is of
 * a walk: it leads to the bot's own spawn and not to the target.
 */
type Step = (
  state: GameState,
  g: NavGrid,
  me: ChampionState,
  target: ChampionState,
  profile: BotProfile,
  toSpawn: boolean,
) => void;

/**
 * Where the move of a think comes from: `move` for a bot with a target, `contest` the orb, `hold`, `search` and
 * `explore` for one that sees no enemy, or `rest`. It writes the move into the bot's command and returns null, or
 * returns the one that takes over because it has none. See `think`.
 */
interface Mover {
  (
    state: GameState,
    g: NavGrid,
    me: ChampionState,
    target: ChampionState | undefined,
    profile: BotProfile,
    view: TeamSight | undefined,
    hasSpawn: boolean,
  ): Mover | null;
}

interface Decision {
  intent: Intent;
  targetId: number;
  /** The bot contests the energy orb: it is up, no enemy is in reach and the bot is nearer than every enemy and every living ally. */
  orb: boolean;
}

function fail(problem: string): never {
  throw new Error(`Invalid bot: ${problem}`);
}

function enemyAlive(
  state: GameState,
  me: ChampionState,
  id: number,
  view: TeamSight | undefined,
): ChampionState | undefined {
  const c = id >= 0 ? state.champions[id] : undefined;
  return c !== undefined && c.team !== me.team && seesChampion(view, c) && c.alive ? c : undefined;
}

/** Keep the current target unless another enemy is more than the margin nearer. */
function chooseTarget(
  state: GameState,
  me: ChampionState,
  currentId: number,
  dist: Measure,
  view: TeamSight | undefined,
): number {
  let nearest: ChampionState | undefined;
  let nearestDistance = Infinity;
  for (let i = 0; i < state.champions.length; i++) {
    const c = state.champions[i] as ChampionState;
    if (c.team === me.team || !seesChampion(view, c) || !c.alive) continue;
    distanceInto(dist, me, c);
    const d = dist.metres;
    if (d < nearestDistance) {
      nearest = c;
      nearestDistance = d;
    }
  }
  if (nearest === undefined) return -1;
  const current = enemyAlive(state, me, currentId, view);
  if (current !== undefined) {
    distanceInto(dist, me, current);
    if (dist.metres - nearestDistance <= TARGET_SWITCH_MARGIN) return current.id;
  }
  return nearest.id;
}

/**
 * The nearest alive enemy within `rangeMax` with a clear shot whose health fraction is at most
 * `health`, the bot's own; a tie in distance goes to the lower id. Undefined when there is none.
 *
 * Every enemy the bot may read is measured and tested for a shot, and the results are combined after
 * the tests. Behind the health and the reach the later tests had no type feedback until the first weak
 * enemy came into reach, which dropped the function to baseline code (#471, bots.md).
 */
function finisher(
  state: GameState,
  me: ChampionState,
  profile: BotProfile,
  sight: SightScratch,
  dist: Measure,
  view: TeamSight | undefined,
): ChampionState | undefined {
  const health = me.health / me.maxHealth;
  let best: ChampionState | undefined;
  let bestDistance = Infinity;
  for (let i = 0; i < state.champions.length; i++) {
    const c = state.champions[i] as ChampionState;
    if (c.team === me.team || !seesChampion(view, c) || !c.alive) continue;
    const weak = c.health / c.maxHealth <= health;
    distanceInto(dist, me, c);
    const d = dist.metres;
    const inReach = d <= profile.rangeMax;
    const nearer = d < bestDistance;
    const shot = clearShot(state, me, c, SIGHT_CLEARANCE, sight);
    if (!(weak && inReach && nearer && shot)) continue;
    best = c;
    bestDistance = d;
  }
  return best;
}

/**
 * Whether the record leaves an enemy champion unmarked: there is a place to explore. A record that marks every
 * enemy (the whole state seen, as a bot with no record sees it) leaves nothing to look for, and the bot explores
 * no more than a bot with no record does. Reads the `team` and the mark of each champion and nothing else.
 */
function enemyUnseen(state: GameState, me: ChampionState, view: TeamSight | undefined): boolean {
  for (let i = 0; i < state.champions.length; i++) {
    const c = state.champions[i] as ChampionState;
    if (c.team !== me.team && !seesChampion(view, c)) return true;
  }
  return false;
}

/**
 * Whether the bot's team is ahead: the sum of health over maximum health of its alive champions,
 * the bot included, is more than the same sum of the enemy's alive champions. Summed in id order,
 * so the result is the same on every platform; equal sums are not ahead. With a record, the
 * enemy's sum is of the alive champions it marks: an enemy the bot does not see is not in it.
 */
function teamAhead(state: GameState, me: ChampionState, view: TeamSight | undefined): boolean {
  let own = 0;
  let enemy = 0;
  for (let i = 0; i < state.champions.length; i++) {
    const c = state.champions[i] as ChampionState;
    if (c.team === me.team) {
      if (c.alive) own += c.health / c.maxHealth;
    } else if (seesChampion(view, c) && c.alive) {
      enemy += c.health / c.maxHealth;
    }
  }
  return own > enemy;
}

/**
 * Whether an alive enemy is within `rangeMax` of the bot with a clear shot of 0.5 m. The reach test
 * is written out here rather than shared with the deadlock entry as a helper that takes the reach:
 * a call with a double argument that V8 does not inline boxes it, 16 B a think in Maglev (the same
 * box the aim writes out; see `aim` and bots.md, Allocation). The deadlock entry writes the same
 * loop out over `latchReach` in `move`, so neither call site passes a double.
 */
function enemyInReach(
  state: GameState,
  me: ChampionState,
  profile: BotProfile,
  sight: SightScratch,
  dist: Measure,
  view: TeamSight | undefined,
): boolean {
  for (let i = 0; i < state.champions.length; i++) {
    const c = state.champions[i] as ChampionState;
    if (c.team === me.team || !seesChampion(view, c) || !c.alive) continue;
    distanceInto(dist, me, c);
    if (dist.metres > profile.rangeMax) continue;
    if (clearShot(state, me, c, SIGHT_CLEARANCE, sight)) return true;
  }
  return false;
}

/**
 * The spawn point of the bot's slot, written into `out`: its rank among its teammates by id, as
 * createMatch places them. False, with `out` untouched, when the arena has no such spawn.
 *
 * Every operation runs on every call: the count adds 0 or 1 on each turn (`slot++` behind an `if`
 * never ran for a champion of slot 0), and both teams' spawn lists are loaded before one is chosen
 * (the load of the other team's list never ran for the first bot to call, whichever team it is on).
 * V8 compiles the function in Maglev after calls of one kind, and an operation that has not run has
 * no type feedback: the first bot of the other kind to reach it deoptimized the function, and it
 * stayed in baseline code for 1100 to 1600 ticks of a match (#351, bots.md).
 */
function ownSpawnInto(out: Vec2, state: GameState, me: ChampionState): boolean {
  let slot = 0;
  for (let i = 0; i < state.champions.length; i++) {
    const c = state.champions[i] as ChampionState;
    slot += c.team === me.team && c.id < me.id ? 1 : 0;
  }
  const spawns = state.arena.spawns;
  const teamA = spawns.teamA;
  const teamB = spawns.teamB;
  const spawn = (me.team === 'A' ? teamA : teamB)[slot];
  if (spawn === undefined) return false;
  out.x = spawn[0];
  out.y = spawn[1];
  return true;
}

/**
 * Whether a stand has a clear shot: of `sight.standClearance`, a champion's 0.5 m unless the bot
 * could press a wider ultimate on this think (see computeCues in casting.ts).
 *
 * This and `follow` are functions of the module and not of a bot. A function made inside `createBot` is
 * another one for each bot, and a call that one bot alone had reached was compiled for that bot's: the
 * second bot to reach it dropped the caller to baseline code (`seekShot`, #471, bots.md).
 */
function standShot(state: GameState, me: ChampionState, target: ChampionState, sight: SightScratch): boolean {
  sight.clearance = sight.standClearance;
  return clearShotWith(state, me, target, sight);
}

/** Path following with a fresh follower when the goal kind differs from the previous think's. */
function follow(
  walk: Walk,
  command: MoveCommand,
  kind: FollowGoal,
  g: NavGrid,
  me: ChampionState,
  goal: Vec2,
): void {
  if (kind !== walk.previousGoal) walk.follower = createFollower();
  walk.currentGoal = kind;
  followPathInto(command, g, walk.follower, me, goal);
}

export function createBot(playerId: number, difficulty: Difficulty, seed: number): Bot {
  if (!Number.isInteger(playerId) || playerId < 0) fail('playerId must be a non-negative integer');
  if (typeof difficulty !== 'string' || !Object.hasOwn(TIERS, difficulty)) {
    fail('difficulty must be easy, normal or hard');
  }
  if (!Number.isInteger(seed)) fail('seed must be an integer');

  const tier = TIERS[difficulty];
  // The state of the bot's own generator, mulberry32 (rng.ts is the reference): one 32-bit word in
  // a typed array, which `aim` advances. A closure variable or an object field would box it.
  const rngState = new Uint32Array(1);
  rngState[0] = seed >>> 0;
  // Every record a think reads or writes is made here, once, and rewritten field by field: the
  // steady state allocates nothing (packages/bots/test/allocation.test.ts). A plan (its path
  // only), a fresh follower after a goal or intent change, and `inspect()` allocate by design.
  // Fields that hold doubles start as doubles (0.5), as the sim's geometry does, so no field
  // changes representation and boxes a number.
  //
  // The delay line: what was decided `delay` thinks ago is what the bot acts on now.
  const ring: Decision[] = [];
  for (let i = 0; i < tier.delay; i++) ring.push({ intent: 'idle', targetId: -1, orb: false });
  let ringIndex = 0;
  const decided: Decision = { intent: 'engage', targetId: -1, orb: false };
  const acted: Decision = { intent: 'idle', targetId: -1, orb: false };
  const lastActed: Decision = { intent: 'idle', targetId: -1, orb: false };
  const scores: Scores = { engage: 0.5, kite: 0.5, retreat: 0.5 };
  const command: MoveCommand = { moveX: 0, moveY: 0 };
  const choice: CastChoice = { slot: 'M1', ex: false };
  const input: PlayerInput = { moveX: 0, moveY: 0, aimX: 0.5, aimY: 0.5, buttons: 0 };
  const sight: SightScratch = createSightScratch();
  const spawnPoint: Vec2 = { x: 0.5, y: 0.5 };
  const goalPoint: Vec2 = { x: 0.5, y: 0.5 };
  const orbPoint: Vec2 = { x: 0.5, y: 0.5 };
  const searchPoint: Vec2 = { x: 0.5, y: 0.5 };
  // Where each enemy was last seen, kept 300 ticks (memory.ts). Private state, written only from what
  // the sight record marks; it is empty for a bot that has no record.
  const memory = createMemory();
  const kiteScratch = createKiteScratch();
  const dodgeScratch = createDodgeScratch(tier.dodgeChance, tier.castDelay);
  const kitCache = createKitCache();
  const cues = createCastCues(kiteScratch);
  const escapeScratch = createEscapeScratch(kiteScratch);
  const dist = createMeasure();
  const walk: Walk = { follower: createFollower(), previousGoal: null, currentGoal: null };
  // True when the previous think was a cornered kiter's escape, and on this one. The escape
  // goes on while the bot is closer than rangeMin: without it, one step along the wall frees a
  // kite candidate, the step back into the corner blocks all five again, and the bot dithers.
  let wasEscaping = false;
  let escaping = false;
  // True while a retreating bot advances on its target instead of walking to its spawn (see the
  // retreat case of `move`), and the target it advances on. Cleared when the acted intent is not
  // retreat, when the acted target is another one, when the team gets ahead and when the bot dies.
  let advancing = false;
  let advanceTargetId = -1;
  // The thinks left of the retreat hold (see `think`), an integer.
  let retreatHold = 0;
  let grid: NavGrid | undefined;
  let gridArena: GameState['arena'] | undefined;
  // The aim error of the last draw, in a field: V8's Maglev tier boxed (16 B) every number
  // written to a variable of this closure, in the engines measured (see aim below).
  const aimError = { aimU: 0.5 };
  let aimAge = 0;
  // The id of the ally a bolt is aimed at through its windup, or -1 (see `think`). An integer in a
  // field: no double is held.
  const aimHold = { allyAim: -1 };
  // Per slot (in SLOTS order), the consecutive thinks the acted target was in sight and in reach
  // of the ability the slot would cast. Allocated once; see casting.ts.
  const runs: number[] = SLOTS.map(() => 0);

  function navGrid(state: GameState): NavGrid {
    if (grid === undefined || gridArena !== state.arena) {
      grid = buildNavGrid(state.arena);
      gridArena = state.arena;
      walk.follower = createFollower();
    }
    return grid;
  }

  function decide(
    state: GameState,
    me: ChampionState,
    profile: BotProfile,
    view: TeamSight | undefined,
  ): void {
    // The orb contest: it is up, no enemy is in the bot's reach, the bot is nearer than every enemy
    // and no living ally is nearer (a tie to the lower index: only one ally walks, #476). Decided
    // here, so it goes through the reaction delay with the intent.
    decided.orb =
      orbUpInto(orbPoint, state) &&
      nearerThanEnemies(state, me, orbPoint, view, memory) &&
      nearestOfAllies(state, me, orbPoint) &&
      !enemyInReach(state, me, profile, sight, dist, view);
    const targetId = chooseTarget(state, me, decided.targetId, dist, view);
    const target = state.champions[targetId];
    if (targetId < 0 || target === undefined) {
      decided.intent = 'idle';
      decided.targetId = -1;
      return;
    }
    const current: ScoredIntent = decided.intent === 'idle' ? 'engage' : decided.intent;
    distanceInto(dist, me, target);
    scoreIntentsInto(scores, dist, me, profile);
    const intent = chooseIntent(current, scores);
    if (intent === 'retreat') {
      // A finisher: an enemy in reach with a clear shot and no more health than the bot has. The
      // bot does not retreat from it: it engages or kites it instead, and it is the target.
      const weak = finisher(state, me, profile, sight, dist, view);
      if (weak !== undefined) {
        distanceInto(dist, me, weak);
        scoreIntentsInto(scores, dist, me, profile);
        scores.retreat = 0;
        decided.intent = chooseIntent(current === 'retreat' ? 'engage' : current, scores);
        decided.targetId = weak.id;
        return;
      }
    }
    decided.intent = intent;
    decided.targetId = targetId;
  }

  function stand(): void {
    command.moveX = 0;
    command.moveY = 0;
  }

  /**
   * The walk of a bot that wants a shot at its target and has none (`move` tests the shot): to the
   * nearest cell that has one at a distance in [rangeMin, rangeMax], else along the path to the target,
   * which ends in line of sight. The latched deadlock advance walks it from outside the deadlock reach
   * too (#222); the cell search keeps the kit's `rangeMax` (#213).
   *
   * Every call runs on every think that gets here. With a call of `follow` for each of the two goals,
   * the first search that found no cell dropped the function to baseline code (#471, bots.md). The
   * centre of cell 0 stands in for a cell that was not found, and nothing reads it.
   */
  function seekShot(
    state: GameState,
    g: NavGrid,
    me: ChampionState,
    target: ChampionState,
    profile: BotProfile,
  ): void {
    sight.rangeMin = profile.rangeMin;
    sight.rangeMax = profile.rangeMax;
    const cell = nearestSightCellIn(g, state, me, target, SIGHT_RADIUS, sight);
    const found = cell >= 0;
    cellCenterInto(goalPoint, g, found ? cell : 0);
    follow(walk, command, found ? 'sight' : 'target', g, me, found ? goalPoint : target);
  }

  /**
   * The walk to the target, or to the own spawn with `toSpawn`. One call of `follow` for both, so that the
   * walk of a cornered kite, a rare one, is no call of its own.
   */
  function walkTowards(
    _state: GameState,
    g: NavGrid,
    me: ChampionState,
    target: ChampionState,
    _profile: BotProfile,
    toSpawn: boolean,
  ): void {
    follow(walk, command, toSpawn ? 'spawn' : 'target', g, me, toSpawn ? spawnPoint : target);
  }

  /**
   * The move of the acted intent, written into `command`.
   *
   * Each intent picks its step, and one call at the end takes it (#472, bots.md; the retreat since #471).
   * With a call for each, V8 compiled `move` before the rare ones had run (the walk of a cornered kite, the
   * shot a kite seeks), and the first to run dropped it to baseline code. The steps are closures, one of
   * each a bot, so a call that one bot alone had reached was no better: it expected that bot's closure, and
   * the second bot dropped it too. The one call has seen a stand and a walk from the first engage, which are
   * two functions, and from then on it expects none. For the same reason the shot of a stand is tested, and
   * the move read for `escaping`, on every think that gets there and not behind the intent or the corner.
   */
  function move(
    state: GameState,
    g: NavGrid,
    me: ChampionState,
    target: ChampionState | undefined,
    profile: BotProfile,
    view: TeamSight | undefined,
    hasSpawn: boolean,
  ): Mover | null {
    if (target === undefined) return rest;
    if (acted.intent !== 'retreat') advancing = false;
    distanceInto(dist, me, target);
    const d = dist.metres;
    const shot = standShot(state, me, target, sight);
    let take: Step = stand;
    let cornered = false;
    let toSpawn = false;
    switch (acted.intent) {
      case 'engage':
        if (d <= profile.standReach && shot) break;
        // The wait of a champion for its opener to come off cooldown (Skerrow's Lunge).
        if (waitsFor(kitCache, me, dist) && shot) break;
        take = walkTowards;
        break;
      case 'kite':
        if (d < profile.rangeMin) {
          if (!wasEscaping && kiteStepInto(command, kiteScratch, g, me, target, dist)) return null;
          // Cornered: leave along the path to the own spawn. The escape counts only while the
          // path gives a move: at the spawn, or with no path, the bot stands for this think and
          // tries the kite steps again on the next.
          cornered = true;
          toSpawn = true;
          if (hasSpawn) take = walkTowards;
        } else if (!shot) {
          // Beyond rangeMin a kiting bot stands while it has a shot.
          take = seekShot;
        }
        break;
      case 'retreat': {
        // The deadlock rule: a retreating bot advances on its target when no enemy is in its reach
        // and its team is not ahead. Without it every champion of a match at low health walks to
        // its spawn and stands there for good. The advance is latched: once begun it goes on, and
        // it stands in reach to cast, until the intent leaves retreat, the target changes or the
        // team gets ahead. Without the latch a bot at the edge of its reach steps back out of it,
        // so its cast run starts over on every other think and nothing lands.
        const ahead = teamAhead(state, me, view);
        if (advancing && (acted.targetId !== advanceTargetId || ahead)) advancing = false;
        // The entry's reach test, enemyInReach's loop with the deadlock reach: written out here
        // because a call passing `latchReach` as a double boxes it under Maglev (see enemyInReach).
        // `inReach` is true when an alive enemy is within `latchReach` with a clear shot of 0.5 m.
        let inReach = false;
        if (!advancing && !ahead) {
          for (let i = 0; i < state.champions.length; i++) {
            const c = state.champions[i] as ChampionState;
            if (c.team === me.team || !seesChampion(view, c) || !c.alive) continue;
            distanceInto(dist, me, c);
            if (dist.metres > profile.latchReach) continue;
            if (clearShot(state, me, c, SIGHT_CLEARANCE, sight)) {
              inReach = true;
              break;
            }
          }
        }
        if (!advancing && !ahead && !inReach) {
          advancing = true;
          advanceTargetId = acted.targetId;
        }
        if (advancing) {
          // The stand of a latched advance is within the deadlock reach (#222).
          if (!(d <= profile.latchReach && shot)) take = seekShot;
        } else if (hasSpawn) {
          take = walkTowards;
          toSpawn = true;
        }
        break;
      }
    }
    take(state, g, me, target, profile, toSpawn);
    const moves = command.moveX !== 0 || command.moveY !== 0;
    escaping = cornered && moves;
    return null;
  }

  /** A bot with nothing to walk to stands. */
  function rest(): Mover | null {
    advancing = false;
    command.moveX = 0;
    command.moveY = 0;
    return null;
  }

  /** The walk to the energy orb. The intent stands, and so does a latched advance. */
  function contest(_state: GameState, g: NavGrid, me: ChampionState): Mover | null {
    follow(walk, command, 'orb', g, me, orbPoint);
    return null;
  }

  // The three walks of a bot that sees no enemy. Each dodges the bolts the bot sees, as an acting bot does
  // (see `think`); one that rests does not. The coin is a draw of the bot's own generator, which an idle
  // think has not drawn from, and the follower stands as it was.

  /** The retreat hold (see `think`): on to the own spawn. */
  function hold(
    state: GameState,
    g: NavGrid,
    me: ChampionState,
    _target: ChampionState | undefined,
    _profile: BotProfile,
    view: TeamSight | undefined,
  ): Mover | null {
    retreatHold--;
    advancing = false;
    follow(walk, command, 'spawn', g, me, spawnPoint);
    dodgeInto(command, dodgeScratch, rngState, state, me, g, sight, view);
    return null;
  }

  /** The search: to the place the bot last saw an enemy. */
  function search(
    state: GameState,
    g: NavGrid,
    me: ChampionState,
    _target: ChampionState | undefined,
    _profile: BotProfile,
    view: TeamSight | undefined,
  ): Mover | null {
    // The last place it remembers is seen empty. An enemy it remembered is one it does not see: it explores.
    if (!searchPointInto(searchPoint, memory, state, me, g, sight)) return explore;
    advancing = false;
    follow(walk, command, 'search', g, me, searchPoint);
    dodgeInto(command, dodgeScratch, rngState, state, me, g, sight, view);
    return null;
  }

  /**
   * The exploration (#460): the memory holds no place that is not seen empty, an enemy is unseen, and the
   * bot walks round the centre of the arena, team A one way and team B the other (memory.ts,
   * explorePointInto). Two bots that an obstacle of the end circle hides from each other come head on.
   */
  function explore(
    state: GameState,
    g: NavGrid,
    me: ChampionState,
    _target: ChampionState | undefined,
    _profile: BotProfile,
    view: TeamSight | undefined,
  ): Mover | null {
    if (!explorePointInto(searchPoint, state, me, g, sight)) return rest;
    advancing = false;
    follow(walk, command, 'explore', g, me, searchPoint);
    dodgeInto(command, dodgeScratch, rngState, state, me, g, sight, view);
    return null;
  }

  /**
   * Writes the aim into `input`, at `subject`: the acted target, or the ally a bolt is pressed at
   * or winds up for. The aim draw of a think is here (a dodge coin, dodge.ts, follows it). The
   * lead, the cap and the error turn are `leadPoint`, `clampLead` and `rotateByHalfTangent` of
   * aim.ts written out over locals, with the same operations in the same order (the tests compare
   * the two bit for bit): a call with a double argument that V8 does not inline boxes it, and the
   * aim made a dozen of them. A one-hit aim-placed area caps the lead offset at
   * `AREA_LEAD_CAP_FRACTION` of its radius, from the subject's position; a lingering area, or one
   * placed `self` or `ahead`, is uncapped (`Infinity`), so the nominal lead stands for it (`leadOf`
   * of aim.ts, kept per slot in the kit cache). The finite tests are `x - x === 0`, true for a finite x only: in the Chromium of
   * Playwright 1.63 and in V8 14.6 (Node 26) the Maglev tier calls `Number.isFinite` with its
   * argument boxed, one allocation a think; Node 22's V8 12.4 does not reproduce that. The
   * `bots-heap-maglev` project of vitest.heap.config.ts checks it (allocation.test.ts; see
   * bots.md, Allocation, In the browser).
   */
  function aim(me: ChampionState, subject: ChampionState, pressed: boolean): void {
    if (aimAge === 0) {
      // The draw of createRng(seed).next() of rng.ts, operation for operation (a test compares
      // the two over thousands of thinks): `next` runs once in 15 thinks, so V8 never optimised
      // it, and in the interpreter its double result and every int32 above the Smi range boxed
      // (about 30 B a draw). Written out here it runs in the compiled code of `aim`.
      const state = ((rngState[0] as number) + 0x6d2b79f5) >>> 0;
      rngState[0] = state;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      aimError.aimU = (2 * (((t ^ (t >>> 14)) >>> 0) / 4294967296) - 1) * tier.maxU;
    }
    const u = aimError.aimU;
    aimAge = (aimAge + 1) % AIM_ERROR_HOLD;

    // The speed the aim leads with and the cap on its lead: those of the ability winding up, or else of
    // the one pressed on this think, or else the nominal speed and no cap. They are numbers of the kit
    // cache, read on every think, and not the effects of the ability: see `KitCache.baseLeadSpeed`.
    const cast = me.cast;
    const index = SLOTS.indexOf(cast !== null ? cast.slot : choice.slot);
    const ex = cast !== null ? cast.ex : choice.ex;
    const casts = cast !== null || pressed;
    const baseSpeed = kitCache.baseLeadSpeed[index] as number;
    const exSpeed = kitCache.exLeadSpeed[index] as number;
    const baseCap = kitCache.baseLeadCap[index] as number;
    const exCap = kitCache.exLeadCap[index] as number;
    const speed = !casts ? NOMINAL_PROJECTILE_SPEED : ex ? exSpeed : baseSpeed;
    const leadCap = !casts ? Number.POSITIVE_INFINITY : ex ? exCap : baseCap;

    // leadPoint: the time a projectile of this speed needs to meet the target.
    const dx = subject.x - me.x;
    const dy = subject.y - me.y;
    const vx = subject.vx;
    const vy = subject.vy;
    const a = vx * vx + vy * vy - speed * speed;
    const b = 2 * (dx * vx + dy * vy);
    const c = dx * dx + dy * dy;
    let leadX = subject.x;
    let leadY = subject.y;
    if (!(c === 0 || !(a < 0))) {
      const root = Math.sqrt(b * b - 4 * a * c);
      const t = b >= 0 ? (b + root) / (-2 * a) : (2 * c) / (root - b);
      if (t - t === 0 && t > 0) {
        leadX = subject.x + vx * t;
        leadY = subject.y + vy * t;
      }
    }

    // clampLead: the offset of the lead point from the subject, pulled to the cap when it is
    // farther (the `clampLead` of aim.ts, operation for operation: `sqrt` only on the capped path,
    // and no `Math.hypot`, which allocates in V8 by design).
    const odx = leadX - subject.x;
    const ody = leadY - subject.y;
    const dd = odx * odx + ody * ody;
    if (dd > leadCap * leadCap) {
      const scale = leadCap / Math.sqrt(dd);
      leadX = subject.x + odx * scale;
      leadY = subject.y + ody * scale;
    }

    // rotateByHalfTangent: the vector to the lead point turns by 2 atan(u).
    const k = 1 + u * u;
    const cos = (1 - u * u) / k;
    const sin = (2 * u) / k;
    const lx = leadX - me.x;
    const ly = leadY - me.y;
    // roundAim: whole centimetres, with -0 turned into 0 by `+ 0.5 - 0.5` where roundAim has `+ 0`:
    // the same value for every aim in the arena (a whole number below 2^52 survives the two
    // additions, and -0 + 0.5 is 0.5). A `+ 0` after Math.round has int32 feedback (every earlier
    // value was a whole number in a Smi), and the first aim point in [-0.5, 0) cm made Maglev
    // deoptimize `aim` there ("not int32"); it then ran in the interpreter, 65 KB a window in the
    // live scene, until it was optimized again. A double constant gives the sum number feedback
    // from its first run, so -0 is no new case.
    const aimX = Math.round((me.x + (lx * cos - ly * sin)) * 100) + 0.5 - 0.5;
    const aimY = Math.round((me.y + (lx * sin + ly * cos)) * 100) + 0.5 - 0.5;
    if (aimX - aimX === 0 && aimY - aimY === 0) {
      input.aimX = aimX;
      input.aimY = aimY;
    } else {
      input.aimX = me.aimX;
      input.aimY = me.aimY;
    }
  }

  return {
    think(state: GameState, view?: TeamSight): PlayerInput {
      walk.previousGoal = walk.currentGoal;
      walk.currentGoal = null;
      wasEscaping = escaping;
      escaping = false;
      const me = state.champions[playerId];
      if (me === undefined) return fail(`no champion ${playerId} in the state`);
      if (!me.alive) {
        advancing = false;
        retreatHold = 0;
        runs.fill(0);
        // Zeroed with the runs. The sim revives a champion only at a round start, where the champions
        // stand over 20 m apart, so no match depends on this line (the first think after the revive
        // is no escape think and zeroes the streak below); escapes.test.ts pins it with a hand-built
        // revive, as casting.test.ts pins `runs.fill(0)`.
        escapeScratch.streak = 0;
        input.moveX = 0;
        input.moveY = 0;
        input.aimX = me.aimX;
        input.aimY = me.aimY;
        input.buttons = 0;
        return input;
      }

      observe(memory, state, me, view);
      const kit = findKit(state, me.championId);
      // A rebuild means another kit or champion id: the ally held for the windup of the old one is
      // an id in another match, and must not be aimed at.
      if (refreshKitCache(kitCache, kit, me.championId)) {
        aimHold.allyAim = -1;
        clearDodgeMemo(dodgeScratch);
      }
      const profile = kitCache.profile;
      decide(state, me, profile, view);

      const slot = ring[ringIndex] as Decision;
      acted.intent = slot.intent;
      acted.targetId = slot.targetId;
      acted.orb = slot.orb;
      slot.intent = decided.intent;
      slot.targetId = decided.targetId;
      slot.orb = decided.orb;
      ringIndex = (ringIndex + 1) % tier.delay;

      const target = enemyAlive(state, me, acted.targetId, view);
      if (target === undefined) {
        acted.intent = 'idle';
        acted.targetId = -1;
      }
      if (acted.intent !== lastActed.intent || acted.targetId !== lastActed.targetId) {
        walk.follower = createFollower();
      }
      if (acted.targetId !== lastActed.targetId) {
        runs.fill(0);
        escapeScratch.streak = 0;
      }
      lastActed.intent = acted.intent;
      lastActed.targetId = acted.targetId;

      const g = navGrid(state);
      if (kit !== undefined && target !== undefined && acted.intent !== 'idle') {
        computeCues(cues, kitCache, profile, acted.intent, state, me, target, sight, dist, g);
      } else {
        cues.reserve = false;
        cues.escapeThink = false;
        cues.escapeReady = false;
        cues.nearAlly = false;
        cues.allyFor.fill(-1);
        sight.standClearance = SIGHT_CLEARANCE;
      }
      escapeScratch.streak = cues.escapeThink ? escapeScratch.streak + 1 : 0;
      // The orb contest replaces the move alone, and only while the orb is still up: the decision is
      // `delay` thinks old. The intent, the target, the casts and the aim stand as decided.
      //
      // The search, with a record whose fog is on: no enemy is seen on this think and the memory holds
      // one, so the bot walks to the place it last saw it (the move of an idle bot is to stand). The
      // acted decision is idle then (its target, if it has one, is out of sight), and it does not wait
      // for the reaction delay: it acts on its own memory, which needs no reaction to a change.
      //
      // The retreat hold (#460): a bot that was acting a retreat from an enemy it saw and has just lost sight of
      // it goes on to its spawn for `RETREAT_HOLD_TICKS`, and neither searches nor explores in them. Without it
      // a low-health pair that meets at the edge of an obstacle's shadow, each seeing the other for one think,
      // retreated a step, lost the other, searched or explored a step back and saw it again, for the budget.
      // A think that remembers no enemy (each one seen dead) clears the hold: a sighting of another enemy,
      // shorter than the reaction delay, would otherwise resume it and send the bot to its spawn.
      //
      // One call takes the mover, whichever it is, as in `move` (#472). With a call for each, V8 compiled
      // `think` before the rare ones had run, and the first hold, search or exploration of a match dropped it
      // to baseline code (#471, bots.md). The call has seen `rest` and `move` from the first thinks of every
      // bot, which wait for the reaction delay, so it expects no function. What picks the mover is worked out
      // on every think, for the same reason. The loop turns again only when a mover hands over.
      const fog = view !== undefined && view.fog;
      const remembers = fog && remembersEnemy(memory, state, me.team);
      const unseen = fog && enemyUnseen(state, me, view);
      const hasSpawn = ownSpawnInto(spawnPoint, state, me);
      if (target !== undefined) retreatHold = acted.intent === 'retreat' ? RETREAT_HOLD_TICKS : 0;
      else if (!remembers) retreatHold = 0;
      const holds = retreatHold > 0 && hasSpawn;
      let mover: Mover | null = target === undefined ? rest : move;
      if (acted.orb && orbUpInto(orbPoint, state)) mover = contest;
      else if (decided.intent === 'idle' && fog) mover = holds ? hold : remembers ? search : unseen ? explore : rest;
      do mover = mover(state, g, me, target, profile, view, hasSpawn);
      while (mover !== null);
      input.moveX = command.moveX;
      input.moveY = command.moveY;
      if (acted.intent === 'idle' || target === undefined) {
        runs.fill(0);
        input.aimX = me.aimX;
        input.aimY = me.aimY;
        input.buttons = 0;
        return input;
      }
      let pressed = false;
      escapeScratch.tried = 0;
      escapeScratch.landed = false;
      if (kit !== undefined) {
        // On an escape think (see computeCues) the escape slots are chosen before the others, gated
        // on the escape streak: one run for the whole order, not the run of each slot (updateRuns
        // still counts the trigger into those runs).
        updateRuns(runs, state, kitCache, me, target, sight, dist, cues);
        if (cues.escapeThink && kitCache.escapeOrder[0] !== -1) {
          pressed = chooseEscape(
            choice,
            escapeScratch,
            tier.castDelay,
            kit,
            kitCache,
            cues,
            me,
            target,
            state,
            g,
            sight,
            dist,
          );
        }
        if (!pressed) {
          pressed = chooseCast(
            choice,
            runs,
            tier.castDelay,
            kit,
            kitCache,
            me,
            cues,
            escapeScratch.tried,
          );
        }
      } else {
        runs.fill(0);
      }
      // The subject of the aim. A bolt (kind 1 of the ally slots, never herself) is aimed at the ally
      // it is pressed at, and `aimHold` keeps that ally for every think of its windup: the sim fires
      // at the aim of the firing tick. A cast in progress holds its own ally, or the target when the
      // ally has died; with none in progress the hold is cleared. The areas (R, F) keep the target,
      // since an aim at her own centre is a zero-length vector.
      if (me.cast === null) aimHold.allyAim = -1;
      let subject = target;
      if (aimHold.allyAim >= 0) {
        const held = state.champions[aimHold.allyAim];
        if (held !== undefined && held.alive) subject = held;
        else aimHold.allyAim = -1;
      }
      let allyId = -1;
      if (pressed && !choice.ex) {
        const index = SLOTS.indexOf(choice.slot);
        if (kitCache.allyKind[index] === 1) allyId = cues.allyFor[index] as number;
      }
      // A press at an ally while no cast is in progress starts the hold on this think; a press
      // that fires a cast on this very tick (windupLeft 1) aims for the cast it fires.
      if (allyId >= 0 && me.cast === null) subject = state.champions[allyId] as ChampionState;
      // aim() runs on every think, an escape press included, so the draw cadence of the aim error
      // does not change; a teleport or dash press (an escape with a landing) then overwrites the aim
      // with its landing, with no error, whatever ally the aim was held on.
      aim(me, subject, pressed);
      // The dodge, after the aim draw: a coin is one more draw of the same generator (dodge.ts). It
      // rewrites the move alone, so the intent, the target, the follower, the casts and the aim
      // stand as decided; a step the bot cannot take leaves the move of the intent.
      if (dodgeInto(command, dodgeScratch, rngState, state, me, g, sight, view)) {
        input.moveX = command.moveX;
        input.moveY = command.moveY;
      }
      // The press starts the next cast: it holds its ally, or none.
      if (pressed) aimHold.allyAim = allyId;
      if (pressed && escapeScratch.landed) {
        input.aimX = escapeScratch.land.aimX;
        input.aimY = escapeScratch.land.aimY;
      }
      input.buttons = pressed ? buttonsOf(choice) : 0;
      return input;
    },

    inspect(): { intent: Intent; targetId: number } {
      return { intent: lastActed.intent, targetId: lastActed.targetId };
    },
  };
}
