import { CHAMPION_RADIUS, DEFAULT_ROUNDS_TO_WIN, createMatch, step } from '@claudeline/sim';
import type { ArenaDef, ChampionState, GameState, KitDef, OrbPoint, PlayerInput, Slot } from '@claudeline/sim';
import { createBot } from '@claudeline/bots';
import { MATCH_BUDGET_TICKS, botSeed, matchConfig } from './harness.ts';
import type { Config } from './harness.ts';

// The fused-area measurement of #335: how Ysmeer's Falling Star and Supernova land on a target that
// moves. Pure, like the harness: it watches a match the shipped bots play, reads the events of each
// step and returns plain data. `fuse-run.ts` plays the matches and prints the tables. It changes
// no bot and no sim file. The bots play with full vision: `playFuseMatch` calls `think(state)` with no sight, so
// a measurement under the sight of F6 (#454) needs it to pass each team's `teamSight` to `think`.

/** A target slower than this over the lookback stands (m/s). */
export const STATIONARY_BELOW = 0.5;
/** A target at least this fast over the lookback moves: half the walking speed of 5.5 m/s (m/s). */
export const MOVING_FROM = 2.75;
/** The ticks before a cast the target's speed is read over. */
export const LOOKBACK_TICKS = 10;
const TICKS_PER_SECOND = 60;

export type SpeedClass = 'stationary' | 'slow' | 'moving';

/** The class of a target that covered `speed` m/s over the lookback. */
export function speedClass(speed: number): SpeedClass {
  if (speed < STATIONARY_BELOW) return 'stationary';
  return speed < MOVING_FROM ? 'slow' : 'moving';
}

/** One fused area, from the tick its cast fired to the tick of its pulse. */
export interface FuseCast {
  championId: number;
  slot: Slot;
  ex: boolean;
  fireTick: number;
  landTick: number;
  /** The fuse of the area in ticks. */
  fuse: number;
  /** The enemy nearest to the centre of the area when it spawned: the one it was aimed at. */
  targetId: number;
  /** The target's speed in m/s over the `LOOKBACK_TICKS` before the cast fired. */
  speed: number;
  /** The target was in the area when it pulsed. */
  hit: boolean;
  /** Any enemy was. */
  hitAny: boolean;
  /** The target's centre from the area's centre at the pulse, in metres. */
  distance: number;
  /** How far the target walked between the cast firing and the pulse, in metres. */
  moved: number;
  /**
   * A straight lead would have hit: the centre placed where the target would be at the pulse if it
   * kept the velocity it had over the lookback (kept inside the aim range of the slot), no aim
   * error, within the radius of the area and the champion.
   */
  leadHit: boolean;
  /** The distance from that centre to the target at the pulse, in metres. */
  leadError: number;
  /**
   * The target was alive when the area pulsed, so a pulse that kills it counts as alive; a cast on a
   * target that died in the fuse, before the pulse, is left out of the rates.
   */
  targetAlive: boolean;
  /** The damage of one hit: the sum of the area's damage effects. */
  damage: number;
}

interface Pending {
  cast: Omit<FuseCast, 'landTick' | 'hit' | 'hitAny' | 'distance' | 'moved' | 'leadHit' | 'leadError' | 'targetAlive'>;
  x: number;
  y: number;
  radius: number;
  targetX: number;
  targetY: number;
  leadX: number;
  leadY: number;
}

export interface FuseWatch {
  /** Reads the events of the step that just ran; call it once after each `step`. */
  observe(state: GameState): void;
  /** The fused areas that pulsed, in the order they did. */
  readonly casts: FuseCast[];
  /** The damage each champion dealt to the other team, by champion id. */
  readonly damageDealt: Map<number, number>;
  /** The fused areas that spawned and never pulsed: armed when the match ended or the round ended on them. */
  unresolved(): number;
}

/** The aim range of the area of a slot's ability, or Infinity when the kit has none. */
function aimRange(kit: KitDef | undefined, slot: Slot, ex: boolean): number {
  const spec = kit?.slots[slot];
  const ability = ex ? spec?.ex : spec;
  for (const effect of ability?.effects ?? []) {
    if (effect.type === 'area' && effect.placement.type === 'aim') return effect.placement.range;
  }
  return Infinity;
}

export function createFuseWatch(): FuseWatch {
  const casts: FuseCast[] = [];
  const damageDealt = new Map<number, number>();
  const pending = new Map<number, Pending>();
  /** The last positions of each champion, after each step, oldest first. */
  const history = new Map<number, { x: number; y: number }[]>();

  function observe(state: GameState): void {
    for (const c of state.champions) {
      const trail = history.get(c.id) ?? [];
      trail.push({ x: c.x, y: c.y });
      if (trail.length > LOOKBACK_TICKS + 1) trail.shift();
      history.set(c.id, trail);
    }
    const velocity = (id: number): { vx: number; vy: number; speed: number } => {
      const trail = history.get(id) ?? [];
      const last = trail[trail.length - 1];
      const first = trail[0];
      if (last === undefined || first === undefined || trail.length < 2) return { vx: 0, vy: 0, speed: 0 };
      const seconds = (trail.length - 1) / TICKS_PER_SECOND;
      const vx = (last.x - first.x) / seconds;
      const vy = (last.y - first.y) / seconds;
      return { vx, vy, speed: Math.hypot(vx, vy) };
    };
    for (const e of state.events) {
      if (e.type === 'damage') {
        const source = state.champions[e.sourceId];
        const target = state.champions[e.targetId];
        if (source !== undefined && target !== undefined && source.team !== target.team) {
          damageDealt.set(source.id, (damageDealt.get(source.id) ?? 0) + e.amount);
        }
      } else if (e.type === 'areaSpawned') {
        const area = state.areas.find((a) => a.id === e.areaId);
        const fired = state.events.find((f) => f.type === 'castFired' && f.championId === e.ownerId);
        if (area === undefined || area.fuseTicks === undefined || area.fuseTicks <= 0) continue;
        if (fired === undefined || fired.type !== 'castFired') continue;
        const owner = state.champions[e.ownerId] as ChampionState;
        let target: ChampionState | undefined;
        for (const c of state.champions) {
          if (!c.alive || c.team === area.team) continue;
          if (target === undefined || Math.hypot(c.x - area.x, c.y - area.y) < Math.hypot(target.x - area.x, target.y - area.y)) {
            target = c;
          }
        }
        if (target === undefined) continue;
        const v = velocity(target.id);
        // The straight lead: where the target would stand at the pulse, and the centre the aim
        // rule of the slot would put toward it.
        const predX = target.x + v.vx * (area.fuseTicks / TICKS_PER_SECOND);
        const predY = target.y + v.vy * (area.fuseTicks / TICKS_PER_SECOND);
        const away = Math.hypot(predX - owner.x, predY - owner.y);
        const reach = Math.min(aimRange(state.kits.find((k) => k.id === owner.championId), fired.slot, fired.ex), away);
        const leadX = away === 0 ? owner.x : owner.x + ((predX - owner.x) / away) * reach;
        const leadY = away === 0 ? owner.y : owner.y + ((predY - owner.y) / away) * reach;
        let damage = 0;
        for (const effect of area.effects) {
          if (effect.type === 'damage') damage += effect.amount + (area.bonusDamage ?? 0);
        }
        pending.set(area.id, {
          cast: {
            championId: e.ownerId,
            slot: fired.slot,
            ex: fired.ex,
            fireTick: state.tick,
            fuse: area.fuseTicks,
            targetId: target.id,
            speed: v.speed,
            damage,
          },
          x: area.x,
          y: area.y,
          radius: area.radius,
          targetX: target.x,
          targetY: target.y,
          leadX,
          leadY,
        });
      }
    }
    for (const e of state.events) {
      if (e.type !== 'areaTick') continue;
      const p = pending.get(e.areaId);
      if (p === undefined) continue;
      pending.delete(e.areaId);
      const target = state.champions[p.cast.targetId] as ChampionState;
      const reach = p.radius + CHAMPION_RADIUS;
      const leadError = Math.hypot(target.x - p.leadX, target.y - p.leadY);
      const hit = e.targetIds.includes(target.id);
      casts.push({
        ...p.cast,
        landTick: state.tick,
        hit,
        hitAny: e.targetIds.length > 0,
        distance: Math.hypot(target.x - p.x, target.y - p.y),
        moved: Math.hypot(target.x - p.targetX, target.y - p.targetY),
        leadHit: leadError <= reach,
        leadError,
        // The pulse fixes its target list, then lands the hits, so a hit that kills its target has
        // already set `alive` to false when this step ends: a target that was hit was alive.
        targetAlive: target.alive || hit,
      });
    }
  }

  return { observe, casts, damageDealt, unresolved: () => pending.size };
}

/** The fused casts of one match and the damage the Ysmeer champions dealt to the other team in it. */
export interface FuseMatch {
  casts: FuseCast[];
  /** The fused areas that never pulsed. */
  unresolved: number;
  /** The damage dealt to the other team by the champions that cast a fused area, summed. */
  damage: number;
}

/**
 * Plays one match as the harness does (`playMatch`: the same config, seeds and bots, the normal tier,
 * the orb when given) and watches it. The damage counts the champions of `championId` only.
 */
export function playFuseMatch(
  config: Config,
  arena: ArenaDef,
  kits: readonly KitDef[],
  seed: number,
  orb?: OrbPoint,
  championId = 'ysmeer',
): FuseMatch {
  const match = matchConfig(config, seed, orb);
  const state = createMatch({ ...match, roundsToWin: DEFAULT_ROUNDS_TO_WIN }, arena, seed, kits);
  const bots = state.champions.map((c) => createBot(c.id, 'normal', botSeed(seed, c.id)));
  const watch = createFuseWatch();
  const inputs: PlayerInput[] = [];
  let ended = false;
  while (!ended && state.tick < MATCH_BUDGET_TICKS) {
    bots.forEach((bot, i) => {
      inputs[i] = bot.think(state);
    });
    step(state, inputs);
    watch.observe(state);
    ended = state.events.some((e) => e.type === 'matchEnded');
  }
  let damage = 0;
  for (const c of state.champions) {
    if (c.championId === championId) damage += watch.damageDealt.get(c.id) ?? 0;
  }
  return { casts: watch.casts, unresolved: watch.unresolved(), damage };
}

export type FuseLabel = 'Falling Star' | 'Falling Star EX' | 'Supernova';

function labelOf(cast: FuseCast): FuseLabel {
  if (cast.slot === 'F') return 'Supernova';
  return cast.ex ? 'Falling Star EX' : 'Falling Star';
}

const LABELS: readonly FuseLabel[] = ['Falling Star', 'Falling Star EX', 'Supernova'];
const CLASSES: readonly (SpeedClass | 'all')[] = ['moving', 'slow', 'stationary', 'all'];

export interface FuseRow {
  label: FuseLabel;
  speed: SpeedClass | 'all';
  n: number;
  hits: number;
  /** Casts a straight lead would have hit. */
  leadHits: number;
  /** The damage of the misses of the target, nominal. */
  lost: number;
  /** The summed distance of the target from the centre at the pulse, in metres. */
  distance: number;
}

export interface FuseSummary {
  rows: FuseRow[];
  /** The casts left out because the target was dead at the pulse. */
  dead: number;
  /** The damage dealt, as given, and the nominal damage the misses of the target on moving targets and on every target would have done. */
  damage: number;
  lostMoving: number;
  lostAll: number;
  /** `lostMoving` over the damage dealt plus `lostMoving`, and the same for `lostAll`. */
  lostShare: number;
  lostAllShare: number;
  /** The damage the moving casts would add at the stationary hit rate of the same ability. */
  leadGain: number;
  /** The damage the moving casts a straight lead would have hit and the cast missed. */
  leadGainModel: number;
  /** The damage of the moving casts that hit and that a straight lead would have missed. */
  leadLossModel: number;
}

/** Counts the casts by ability and speed class; `damage` is what the champions dealt in the sample. */
export function summarizeFuse(casts: readonly FuseCast[], damage: number): FuseSummary {
  const rows: FuseRow[] = [];
  for (const label of LABELS) {
    for (const speed of CLASSES) {
      rows.push({ label, speed, n: 0, hits: 0, leadHits: 0, lost: 0, distance: 0 });
    }
  }
  let dead = 0;
  let lostMoving = 0;
  let lostAll = 0;
  let leadGainModel = 0;
  let leadLossModel = 0;
  for (const cast of casts) {
    if (!cast.targetAlive) {
      dead++;
      continue;
    }
    const label = labelOf(cast);
    const speed = speedClass(cast.speed);
    for (const row of rows) {
      if (row.label !== label || (row.speed !== speed && row.speed !== 'all')) continue;
      row.n++;
      if (cast.hit) row.hits++;
      if (cast.leadHit) row.leadHits++;
      if (!cast.hit) row.lost += cast.damage;
      row.distance += cast.distance;
    }
    if (!cast.hit) {
      lostAll += cast.damage;
      if (speed === 'moving') lostMoving += cast.damage;
    }
    if (speed === 'moving' && cast.leadHit && !cast.hit) leadGainModel += cast.damage;
    if (speed === 'moving' && !cast.leadHit && cast.hit) leadLossModel += cast.damage;
  }
  let leadGain = 0;
  for (const label of LABELS) {
    const moving = rows.find((r) => r.label === label && r.speed === 'moving');
    const still = rows.find((r) => r.label === label && r.speed === 'stationary');
    if (moving === undefined || still === undefined || moving.n === 0 || still.n === 0) continue;
    const extra = moving.n * (still.hits / still.n - moving.hits / moving.n);
    // The damage of a hit of the ability: that of its first cast in the sample.
    const each = casts.find((c) => labelOf(c) === label)?.damage ?? 0;
    leadGain += Math.max(0, extra) * each;
  }
  return {
    rows: rows.filter((r) => r.n > 0),
    dead,
    damage,
    lostMoving,
    lostAll,
    lostShare: lostMoving / (damage + lostMoving),
    lostAllShare: lostAll / (damage + lostAll),
    leadGain,
    leadGainModel,
    leadLossModel,
  };
}

/** `part` of `whole` in percent with one decimal, in integers; `n/a` for none. */
function percent(part: number, whole: number): string {
  if (whole === 0) return 'n/a';
  const tenths = Math.round((part * 1000) / whole);
  return `${Math.floor(tenths / 10)}.${tenths % 10}`;
}

export const FUSE_HEADER = [
  'Ability',
  'Target',
  'Casts',
  'Hits',
  'Hit %',
  'Lead hits',
  'Lead hit %',
  'Lost damage',
  'Mean distance m',
];

/** The summary as a markdown table, one row per ability and speed class that has a cast. */
export function renderFuse(summary: FuseSummary): string {
  const row = (cells: readonly string[]) => `| ${cells.join(' | ')} |`;
  return [
    row(FUSE_HEADER),
    row(FUSE_HEADER.map(() => '---')),
    ...summary.rows.map((r) =>
      row([
        r.label,
        r.speed,
        String(r.n),
        String(r.hits),
        percent(r.hits, r.n),
        String(r.leadHits),
        percent(r.leadHits, r.n),
        String(r.lost),
        (r.distance / r.n).toFixed(1),
      ]),
    ),
  ].join('\n');
}
