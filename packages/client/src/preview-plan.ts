import { CHAMPION_RADIUS, EX_ENERGY_COST, SLOTS, TICK_RATE, ULTIMATE_ENERGY_COST } from '@claudeline/sim';
import type { AbilityEffect, AbilitySpec, Slot } from '@claudeline/sim';

// The aim and range preview, part one (docs/superpowers/specs/2026-12-07-aim-preview-and-icons-design.md,
// sections 5 and 8, row V1): what an ability will make on the floor, as plain records built once from
// the kit data, and whether the slot is ready. Nothing here draws or reads a frame; the meshes (V2) and
// the wiring (V3) read these records. Every length and radius comes from the kit data through the same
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
  return {
    kind,
    steps,
    reach: 'none',
    reachMeters: 0,
    radius: 0,
    width: 0,
    cosHalfAngle: 1,
    halfAngle: 0,
    show: 'always',
    ...fields,
  };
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
        // A dash inside a `then` is skipped by the sim, so it is left unwalked here by its type.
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
