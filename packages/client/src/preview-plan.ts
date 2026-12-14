import { CHAMPION_RADIUS, EX_ENERGY_COST, SLOTS, TICK_RATE, ULTIMATE_ENERGY_COST, lineOfSight } from '@claudeline/sim';
import type {
  AbilityEffect,
  AbilitySpec,
  ChampionState,
  GameState,
  KitDef,
  MatchPhase,
  Point,
  Slot,
  StatusInstance,
  TeamId,
} from '@claudeline/sim';

// The aim and range preview, part one (docs/superpowers/specs/2026-12-07-aim-preview-and-icons-design.md,
// sections 5 and 8, row V1): what an ability will make on the floor, as plain records built once from
// the kit data, and whether the slot is ready. Nothing here draws or touches the scene; the meshes (V2)
// and the wiring (V3) read these records. Every length and radius comes from the kit data through the same
// fields as `ability-stats.ts`, so a number on the floor is the number in the panel.

/** What a record is. `lane` is a projectile's flight, `endArea` the area it leaves where it ends. */
export type ShapeKind = 'lane' | 'area' | 'endArea' | 'wedge' | 'dash' | 'teleport' | 'self';

/** A move of the caster that happens before the effects a shape belongs to fire. */
export type OriginStep =
  /** A dash's end: `distance` along the direction the dash took. Effects after it keep that direction. */
  | { type: 'dash'; distance: number }
  /** A teleport's landing: `range` along the direction, or as far as the aim when not `fixed`. */
  | { type: 'teleport'; range: number; fixed: boolean };

/** How far along the direction from its origin a shape reaches: not at all, a fixed length, or to the aim up to a range. */
export type ReachMode = 'none' | 'fixed' | 'aim';

/**
 * When a shape is drawn. A projectile with `allyEffects` aimed within the caster's own circle spawns
 * nothing (rules 2.5): its shapes then give way to the self ring.
 */
export type ShowMode = 'always' | 'unlessSelfAim' | 'onSelfAim';

/**
 * One shape on the floor. A record is a plan and not a place: the caster's position and the aim are
 * known only in a frame, so `placePlan` turns a record into a position and a direction.
 *
 * - `lane`: from the origin along the direction, `reachMeters` long and `width` wide.
 * - `area`, `endArea`: a circle of `radius`, centred `reach` along the direction from the origin.
 * - `wedge`: from the origin along the direction, `radius` long, with a half-angle of `halfAngle`.
 * - `dash`: a lane of `width` and `reachMeters`, with a ring of `radius` at its end.
 * - `teleport`: a ring of `radius` at the landing and a line of `width` from the origin to it.
 * - `self`: a ring of `radius` on the origin.
 */
export interface PreviewShape {
  kind: ShapeKind;
  /** The moves that carry the origin from where the caster stands, in order; empty for most shapes. */
  steps: readonly OriginStep[];
  reach: ReachMode;
  /** The length for `fixed`, the range for `aim`, 0 for `none`. */
  reachMeters: number;
  radius: number;
  width: number;
  /** The half-angle of a wedge, as the cosine the kit holds and as radians; 1 and 0 otherwise. */
  cosHalfAngle: number;
  halfAngle: number;
  show: ShowMode;
  /**
   * Whether the shape's place depends on the direction of the cast: a lane, a wedge, a dash, an end area, an
   * area `ahead` and a `fixed` teleport, and any shape after a dash or a `fixed` teleport. It is false for the
   * self ring, for an `area` placed on the caster or at the aim, and for a teleport that goes as far as the aim:
   * under the self-cast key those stay where they are, at her feet, whatever direction the sim takes.
   */
  byDirection: boolean;
}

/** The records of one slot or EX variant, and what the ready test reads. */
export interface PreviewPlan {
  slot: Slot;
  ex: boolean;
  /** The index of the slot in `SLOTS`, which indexes a champion's cooldowns. */
  slotIndex: number;
  /** Energy the cast pays: 25 for an EX variant, 100 for the ultimate, else 0. */
  cost: number;
  /** Whether a dash is among the top-level effects: a rooted champion cannot start such a cast. */
  holdsDash: boolean;
  shapes: readonly PreviewShape[];
}

function unreachable(value: never): never {
  throw new Error(`no preview shape for ${JSON.stringify(value)}`);
}

function shape(kind: ShapeKind, steps: readonly OriginStep[], fields: Partial<PreviewShape>): PreviewShape {
  const made: PreviewShape = {
    kind,
    steps,
    reach: 'none',
    reachMeters: 0,
    radius: 0,
    width: 0,
    cosHalfAngle: 1,
    halfAngle: 0,
    show: 'always',
    byDirection: false,
    ...fields,
  };
  made.byDirection = dependsOnDirection(made);
  return made;
}

function dependsOnDirection(record: PreviewShape): boolean {
  for (const step of record.steps) {
    if (step.type === 'dash' || step.fixed) return true;
  }
  switch (record.kind) {
    case 'lane':
    case 'endArea':
    case 'wedge':
    case 'dash':
      return true;
    case 'area':
    case 'teleport':
      return record.reach === 'fixed';
    case 'self':
      return false;
    default:
      return unreachable(record.kind);
  }
}

/** The ring a dash, a teleport and the self ring share: a champion's own circle, 0.5 m. */
const RING_RADIUS = CHAMPION_RADIUS;

/** A dash lane is two champion radii wide: the body that travels it. */
const DASH_LANE_WIDTH = 2 * CHAMPION_RADIUS;

/** The thin line from a teleport's start to its landing, in meters. */
export const TELEPORT_LINE_WIDTH = 0.1;

/**
 * The shapes of an effect list, in order, appended to `out`. `steps` is where the list's origin is: a
 * teleport adds a step for the effects after it, since it moves her at once, and the `then` of a dash
 * is walked with the dash's step added, while a top-level dash adds none (it moves her only in step 3f,
 * so what is listed after it fires from the start point).
 */
function walk(effects: readonly AbilityEffect[], steps: readonly OriginStep[], out: PreviewShape[]): void {
  let origin = steps;
  for (const effect of effects) {
    switch (effect.type) {
      case 'projectile': {
        // The Range row of `ability-stats.ts`: speed times lifetime over the tick rate.
        const length = (effect.speed * effect.lifetimeTicks) / TICK_RATE;
        const show = effect.allyEffects === undefined ? 'always' : 'unlessSelfAim';
        out.push(shape('lane', origin, { reach: 'fixed', reachMeters: length, width: 2 * effect.radius, show }));
        if (effect.endArea !== undefined) {
          out.push(
            shape('endArea', origin, { reach: 'fixed', reachMeters: length, radius: effect.endArea.radius, show }),
          );
        }
        // Spawns nothing when aimed at herself, so the ring stands in for the lane.
        if (effect.allyEffects !== undefined) {
          out.push(shape('self', origin, { radius: RING_RADIUS, show: 'onSelfAim' }));
        }
        break;
      }
      case 'area': {
        const { placement } = effect;
        switch (placement.type) {
          case 'self':
            out.push(shape('area', origin, { radius: effect.radius }));
            break;
          case 'ahead':
            out.push(shape('area', origin, { reach: 'fixed', reachMeters: placement.distance, radius: effect.radius }));
            break;
          case 'aim':
            out.push(shape('area', origin, { reach: 'aim', reachMeters: placement.range, radius: effect.radius }));
            break;
          default:
            return unreachable(placement);
        }
        break;
      }
      case 'meleeArc':
        out.push(
          shape('wedge', origin, {
            radius: effect.radius,
            cosHalfAngle: effect.cosHalfAngle,
            halfAngle: Math.acos(effect.cosHalfAngle),
          }),
        );
        break;
      case 'dash':
        out.push(
          shape('dash', origin, {
            reach: 'fixed',
            reachMeters: effect.distance,
            radius: RING_RADIUS,
            width: DASH_LANE_WIDTH,
          }),
        );
        // A dash cannot be inside a `then`: the type of `then` excludes it and `validateKit` refuses it.
        walk(effect.then, [...origin, { type: 'dash', distance: effect.distance }], out);
        break;
      case 'teleport':
        out.push(
          shape('teleport', origin, {
            reach: effect.fixed ? 'fixed' : 'aim',
            reachMeters: effect.range,
            radius: RING_RADIUS,
            width: TELEPORT_LINE_WIDTH,
          }),
        );
        origin = [...origin, { type: 'teleport', range: effect.range, fixed: effect.fixed }];
        break;
      case 'applyStatus':
      case 'shield':
      case 'heal':
      case 'consumeCounter':
        // They land on the caster or are markers the sim spends: no place, nothing drawn.
        break;
      default:
        return unreachable(effect);
    }
  }
}

function costOf(slot: Slot, ex: boolean): number {
  if (ex) return EX_ENERGY_COST;
  return slot === 'F' ? ULTIMATE_ENERGY_COST : 0;
}

/** The plan of one ability: the slot's own, or its EX variant's (`ex`), read from `spec`. */
export function planAbility(slot: Slot, ex: boolean, spec: AbilitySpec): PreviewPlan {
  const shapes: PreviewShape[] = [];
  walk(spec.effects, [], shapes);
  // Nothing to show for the effects: the ring on her own circle makes the preview visibly answer.
  if (shapes.length === 0) shapes.push(shape('self', [], { radius: RING_RADIUS }));
  return {
    slot,
    ex,
    slotIndex: SLOTS.indexOf(slot),
    cost: costOf(slot, ex),
    holdsDash: spec.effects.some((effect) => effect.type === 'dash'),
    shapes,
  };
}

/**
 * Whether a straight segment is blocked: the sim's `hasLineOfSight` says no, so a caller binds
 * `(from, to) => !hasLineOfSight(state, from, to)`, or the allocation-free port of the sim's vision
 * module. It is asked for each teleport shape of a placement and again for each shape after a teleport,
 * which starts from where the sim leaves her, with two points the placement owns and reuses, so a port that
 * allocates nothing keeps the frame that calls it free of allocation.
 */
export type BlockTest = (from: Point, to: Point) => boolean;

/**
 * The block test of the game: the sim's allocation-free `lineOfSight` (`vision.ts`), bound to the arena of
 * `state`. The polarity is the trap: `lineOfSight` is true when the segment is clear and a `BlockTest` is true
 * when it is blocked, so the answer is negated here, once, and nowhere else. The arena is read through
 * `state` on every call, and `lineOfSight` keeps its table of the arena; build this once and reuse it.
 */
export function arenaBlockTest(state: GameState): BlockTest {
  return (from, to) => !lineOfSight(state, from, to);
}

/**
 * One shape put on the floor for one frame. `x`, `y` is where it is anchored: the origin of a lane,
 * wedge, dash, teleport or self ring, and the centre of an `area` or `endArea`. `endX`, `endY` is the
 * origin moved `length` along the direction: the far end of a lane, the landing of a dash or teleport
 * (also the centre of an area). `blocked` is set for a teleport the block test refuses.
 */
export interface PlacedShape {
  shape: PreviewShape;
  x: number;
  y: number;
  endX: number;
  endY: number;
  dirX: number;
  dirY: number;
  length: number;
  blocked: boolean;
}

/**
 * Where a shape's origin is while its steps are walked, and the aim as seen from there. Every number is a
 * double from creation (0.5, never an integer), so V8 never has to widen the field in a frame, and a frame
 * passes the record and reads the fields: a raw double crossing a call that V8 does not inline is boxed
 * (client.md, the frame path).
 */
interface Cursor {
  x: number;
  y: number;
  /** True once a dash step has run: later steps and the shape keep the dash direction. */
  fixed: boolean;
  dirX: number;
  dirY: number;
  /** The aim in meters. */
  aimX: number;
  aimY: number;
  aimDistance: number;
  aimDistanceSquared: number;
  /** How far the shape or step in hand reaches along the direction. */
  reach: number;
}

/** The records of one frame, preallocated: `placePlan` writes the first `count` of `shapes`. */
export interface Placement {
  count: number;
  readonly shapes: PlacedShape[];
  /** Where `placePlan` puts the position it is given as two numbers. */
  readonly origin: Point;
  readonly from: Point;
  readonly to: Point;
  readonly cursor: Cursor;
}

const NO_SHAPE = shape('self', [], {});

/** The ring on the caster's own circle, for a frame that draws it where a plan holds none (`AimPreview`, the self-cast key). */
export const SELF_RING = shape('self', [], { radius: RING_RADIUS });

/** A placement with room for `capacity` shapes, the most a plan holds; a plan with more draws the first ones. */
export function createPlacement(capacity: number): Placement {
  const shapes: PlacedShape[] = [];
  for (let i = 0; i < capacity; i++) {
    shapes.push({ shape: NO_SHAPE, x: 0.5, y: 0.5, endX: 0.5, endY: 0.5, dirX: 0.5, dirY: 0.5, length: 0.5, blocked: false });
  }
  return {
    count: 0,
    shapes,
    origin: { x: 0.5, y: 0.5 },
    from: { x: 0.5, y: 0.5 },
    to: { x: 0.5, y: 0.5 },
    cursor: {
      x: 0.5,
      y: 0.5,
      fixed: false,
      dirX: 0.5,
      dirY: 0.5,
      aimX: 0.5,
      aimY: 0.5,
      aimDistance: 0.5,
      aimDistanceSquared: 0.5,
      reach: 0.5,
    },
  };
}

/**
 * Reads the aim from where the cursor stands: its distance, and the direction `fireFrom` in `cast.ts`
 * takes: toward the aim, else the team's forward direction (+x for A, -x for B) when the aim is on the
 * cursor. After a dash the direction stays the dash's.
 */
function lookAtAim(cursor: Cursor, team: TeamId): void {
  const dx = cursor.aimX - cursor.x;
  const dy = cursor.aimY - cursor.y;
  cursor.aimDistanceSquared = dx * dx + dy * dy;
  cursor.aimDistance = Math.sqrt(cursor.aimDistanceSquared);
  if (cursor.fixed) return;
  if (dx === 0 && dy === 0) {
    cursor.dirX = team === 'A' ? 1 : -1;
    cursor.dirY = 0;
  } else {
    cursor.dirX = dx / cursor.aimDistance;
    cursor.dirY = dy / cursor.aimDistance;
  }
}

/** How far a shape reaches from the cursor along its direction, written to `cursor.reach`. */
function reachOf(record: PreviewShape, cursor: Cursor): void {
  if (record.reach === 'none') cursor.reach = 0;
  else if (record.reach === 'fixed') cursor.reach = record.reachMeters;
  else cursor.reach = Math.min(record.reachMeters, cursor.aimDistance);
}

const SELF_SQUARED = CHAMPION_RADIUS * CHAMPION_RADIUS;

/**
 * Places each record of `plan` for one frame, into `out` and without allocating: the caster stands at
 * `from` (meters; a `ChampionState` or a drawn `Pose` works as it is), the aim is (`aimX`, `aimY`) in whole
 * centimeters as `main.ts` reads it. Each shape's origin is the caster moved by its steps (a teleport's
 * landing, a dash's end), and its direction is taken from there to the aim; an `aim` reach is clamped as
 * `placeArea` and the teleport clamp do; a shape that gives way to the self ring when she aims at herself
 * is left out, and the ring is left out when she does not. Only a teleport asks `blocked`, with the segment
 * from its origin to its landing, and so does each shape after one, since a teleport the block test refuses
 * leaves the cursor where it stood, as the sim leaves her.
 */
export function placePlanFrom(
  plan: PreviewPlan,
  out: Placement,
  from: Point,
  team: TeamId,
  aimX: number,
  aimY: number,
  blocked: BlockTest,
): void {
  const { cursor } = out;
  cursor.aimX = aimX / 100;
  cursor.aimY = aimY / 100;
  let count = 0;
  for (let i = 0; i < plan.shapes.length && count < out.shapes.length; i++) {
    const record = plan.shapes[i] as PreviewShape;
    cursor.x = from.x;
    cursor.y = from.y;
    cursor.fixed = false;
    for (let s = 0; s < record.steps.length; s++) {
      const step = record.steps[s] as OriginStep;
      lookAtAim(cursor, team);
      if (step.type === 'dash') {
        cursor.fixed = true;
        cursor.reach = step.distance;
      } else if (step.fixed) {
        cursor.reach = step.range;
      } else {
        cursor.reach = Math.min(step.range, cursor.aimDistance);
      }
      if (step.type === 'teleport') {
        // The sim's teleport leaves her where she stands when the block test refuses the segment, and
        // the effects after it fire from there.
        out.from.x = cursor.x;
        out.from.y = cursor.y;
        out.to.x = cursor.x + cursor.dirX * cursor.reach;
        out.to.y = cursor.y + cursor.dirY * cursor.reach;
        if (blocked(out.from, out.to)) continue;
      }
      cursor.x += cursor.dirX * cursor.reach;
      cursor.y += cursor.dirY * cursor.reach;
    }
    lookAtAim(cursor, team);
    // The sim's `aimsAtSelf`: the aim within her own circle, the boundary included.
    const selfAim = cursor.aimDistanceSquared <= SELF_SQUARED;
    if (record.show === 'unlessSelfAim' && selfAim) continue;
    if (record.show === 'onSelfAim' && !selfAim) continue;

    const placed = out.shapes[count] as PlacedShape;
    reachOf(record, cursor);
    placed.shape = record;
    placed.endX = cursor.x + cursor.dirX * cursor.reach;
    placed.endY = cursor.y + cursor.dirY * cursor.reach;
    const centred = record.kind === 'area' || record.kind === 'endArea';
    placed.x = centred ? placed.endX : cursor.x;
    placed.y = centred ? placed.endY : cursor.y;
    placed.dirX = cursor.dirX;
    placed.dirY = cursor.dirY;
    placed.length = cursor.reach;
    placed.blocked = false;
    if (record.kind === 'teleport') {
      out.from.x = cursor.x;
      out.from.y = cursor.y;
      out.to.x = placed.endX;
      out.to.y = placed.endY;
      placed.blocked = blocked(out.from, out.to);
    }
    count++;
  }
  out.count = count;
}

/** `placePlanFrom` for a caller that has the position as two numbers; a frame passes a record instead. */
export function placePlan(
  plan: PreviewPlan,
  out: Placement,
  x: number,
  y: number,
  team: TeamId,
  aimX: number,
  aimY: number,
  blocked: BlockTest,
): void {
  out.origin.x = x;
  out.origin.y = y;
  placePlanFrom(plan, out, out.origin, team, aimX, aimY, blocked);
}

/** The plans of a kit: one for each slot and one for each of its two EX variants. */
export interface PreviewPlans {
  base: Record<Slot, PreviewPlan>;
  /** Only the kit's two EX slots have an entry. */
  ex: Partial<Record<Slot, PreviewPlan>>;
  /** The nine plans, in the order of `SLOTS` with each EX variant after its slot. */
  all: readonly PreviewPlan[];
  /** The most shapes any plan holds: the capacity a `Placement` needs. */
  maxShapes: number;
}

/**
 * Builds the plans of a kit, once when the match starts, for the local champion's kit only. A frame
 * picks a plan and places it; it reads no kit and builds no record.
 */
export function planKit(kit: KitDef): PreviewPlans {
  const base = {} as Record<Slot, PreviewPlan>;
  const ex: Partial<Record<Slot, PreviewPlan>> = {};
  const all: PreviewPlan[] = [];
  let maxShapes = 0;
  for (const slot of SLOTS) {
    const spec = kit.slots[slot];
    base[slot] = planAbility(slot, false, spec);
    all.push(base[slot]);
    if (spec.ex !== undefined) {
      const variant = planAbility(slot, true, spec.ex);
      ex[slot] = variant;
      all.push(variant);
    }
  }
  for (const plan of all) maxShapes = Math.max(maxShapes, plan.shapes.length);
  return { base, ex, all, maxShapes };
}

/** What the ready test reads of a champion: a subset of `ChampionState`, so the sim's own state is a source. */
export type ReadySource = Pick<ChampionState, 'alive' | 'energy' | 'cooldowns' | 'cast' | 'statuses'>;

/**
 * Whether a held button for the plan's slot would start a cast in the next step. A frame reads the state
 * after a step, and the next step runs (`step.ts`) `tickCooldowns`, then `advanceWindup`, then
 * `startCast`, so:
 *
 * - the match is in its `round` phase, or is free play (`phase` is undefined), and she is alive;
 * - the slot's cooldown is at most 1, since `tickCooldowns` takes 1 off first;
 * - no windup is in progress, or its `windupLeft` is at most 1, since `advanceWindup` ends it first;
 * - the energy is at least the cost (25 for an EX variant, 100 for F);
 * - she is not stunned or silenced, and not rooted when the ability holds a dash.
 *
 * A windup that ends in that step fires first and can change two of those reads (a counter spend cuts a
 * cooldown, a hit its arc lands adds energy), and a stun another champion lands earlier in the same step
 * is not known: the test does not model them, so it can be wrong for one step in those cases.
 */
export function isReady(plan: PreviewPlan, source: ReadySource, phase: MatchPhase | undefined): boolean {
  if (!source.alive || (phase !== undefined && phase !== 'round')) return false;
  if ((source.cooldowns[plan.slotIndex] as number) > 1) return false;
  if (source.cast !== null && source.cast.windupLeft > 1) return false;
  if (source.energy < plan.cost) return false;
  const { statuses } = source;
  for (let i = 0; i < statuses.length; i++) {
    const type = (statuses[i] as StatusInstance).type;
    if (type === 'stun' || type === 'silence') return false;
    if (type === 'root' && plan.holdsDash) return false;
  }
  return true;
}
