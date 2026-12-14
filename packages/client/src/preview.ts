import { SLOTS, type ChampionState, type MatchPhase } from '@claudeline/sim';
import type { Group } from 'three';
import { createPoses, type Pose } from './interpolate';
import { SELF_RING, createPlacement, isReady, placePlanFrom } from './preview-plan';
import type { BlockTest, PlacedShape, Placement, PreviewPlan, PreviewPlans } from './preview-plan';
import { createPreviewViews, type PreviewViews } from './preview-views';

// The aim and range preview, part three (docs/superpowers/specs/2026-12-07-aim-preview-and-icons-design.md,
// sections 6 to 8, rows V3 and V4): option 1 of decision 2, the preview of the cast that is in its windup, and
// option 2, the preview of the slot of the held preview key. The plan (`preview-plan.ts`, V1) says what a cast
// makes, the views (`preview-views.ts`, V2) draw it, and this joins them for the local champion. It reads the
// champion's cast and, for the key's slot, its cooldowns, energy and statuses (`isReady`), and nothing else of
// the sim, steps nothing and sends nothing, and a frame allocates nothing: the placement and the views are made once.

/**
 * Rounds of `prime` over every plan: enough calls for V8 to leave its lower tiers (client.md, the frame path). One
 * round in five is the self-cast one, so the direction shapes (a wedge, a lane, a dash) get four fifths of them:
 * 400 calls, the number that warmed them before the self-cast round existed.
 */
const PRIME_ROUNDS = 500;

/**
 * The aims `prime` places every plan at, in whole centimetres, with the self-cast flag: four directions and the key
 * held at her own spot (the self ring), as `InputCore.selfCast` and `toPlayerInput` give them.
 */
const PRIME_AIMS: readonly (readonly [number, number, number])[] = [
  [900, 150, 0],
  [-700, 600, 0],
  [150, -800, 0],
  [150, 150, 1],
  [-1200, -400, 0],
];

/** The preview of the local champion's cast in its windup, or of the slot of the held preview key. */
export class AimPreview {
  private readonly views: PreviewViews;
  private readonly placement: Placement;
  /** Whether the views show a preview now, so that a frame with none writes nothing. */
  private shown = false;

  constructor(
    private readonly plans: PreviewPlans,
    private readonly caster: ChampionState,
    private readonly block: BlockTest,
  ) {
    this.views = createPreviewViews(plans);
    this.placement = createPlacement(plans.maxShapes);
  }

  /** The meshes, for `scene.add`. */
  get group(): Group {
    return this.views.group;
  }

  /**
   * Draws the preview, from the drawn pose and the aim the sim was given (in whole centimetres), or hides it when
   * there is none. With the preview key held and a slot previewed (`previewSlot`, `previewEx`: what `InputCore` reports,
   * V4) it is that slot's plan, in the ready look when a held button would start its cast in the next step and dimmed
   * when it would not (`isReady`, against the match `phase`, which is undefined in free play); the cast in its windup, if
   * any, is not drawn meanwhile. Otherwise it is the cast the caster has in its windup: it will fire, so it is in the
   * ready look whatever the slot's state is now. `selfCast` is 1 while the self-cast key is held (`InputCore.
   * selfCast`), when the aim is her own position and gives no direction, else 0: a pointer that lies on her without
   * the key is a direction, and the cast fires along it. A dead champion draws nothing. Returns the number of shapes drawn.
   */
  update(pose: Pose, aimX: number, aimY: number, selfCast: number, previewSlot = -1, previewEx = 0, phase?: MatchPhase): number {
    const caster = this.caster;
    if (!caster.alive) {
      this.hide();
      return 0;
    }
    if (previewSlot >= 0) {
      const slot = SLOTS[previewSlot] as (typeof SLOTS)[number];
      // The sim passes Shift to a slot with an EX variant only (`startCast`): the plain ability otherwise.
      const plan = (previewEx !== 0 ? this.plans.ex[slot] : undefined) ?? this.plans.base[slot];
      return this.show(plan, pose, aimX, aimY, selfCast, isReady(plan, caster, phase));
    }
    const cast = caster.cast;
    const plan: PreviewPlan | undefined = cast === null ? undefined : cast.ex ? this.plans.ex[cast.slot] : this.plans.base[cast.slot];
    if (plan === undefined) {
      this.hide();
      return 0;
    }
    return this.show(plan, pose, aimX, aimY, selfCast, true);
  }

  /**
   * Places and draws every plan of the kit many times over, at a few aims, then hides the preview: the code
   * of a frame runs only in the windups of a cast, so it would stay in V8's interpreter, where every double
   * allocates, for the first minutes of a match. Called once at startup, never in a frame; it touches no sim
   * state, and the match does not start until the models have loaded.
   */
  prime(): void {
    // Made as main.ts makes its poses, so the code sees the same object shape.
    const pose = createPoses(1)[0] as Pose;
    pose.x = 1.5;
    pose.y = 1.5;
    for (let round = 0; round < PRIME_ROUNDS; round++) {
      const aim = PRIME_AIMS[round % PRIME_AIMS.length] as readonly [number, number, number];
      for (const plan of this.plans.all) this.show(plan, pose, aim[0], aim[1], aim[2], round % 2 === 0);
    }
    this.hide();
  }

  private show(plan: PreviewPlan, pose: Pose, aimX: number, aimY: number, selfCast: number, ready: boolean): number {
    const placement = this.placement;
    placePlanFrom(plan, placement, pose, this.caster.team, aimX, aimY, this.block);
    // The self-cast key: the aim is her own position (rounded, and a tick behind her when she walks), so it is no
    // direction. Only the key says so: the sim's `aimsAtSelf` covers just a projectile with ally effects, and every
    // other effect fires along `aim - position`, so a pointer near her without the key keeps its shapes.
    if (selfCast !== 0) this.dropByDirection(pose);
    this.views.draw(placement, ready);
    this.shown = true;
    return placement.count;
  }

  /**
   * While the self-cast key is held, keeps of the placed shapes only those that do not depend on the direction
   * (`byDirection`: the circle on her, the circle at an `aim`, the ring of a teleport that goes as far as the
   * aim), and the self ring in place of the ones it drops, unless a kept shape already has a ring at her feet
   * (design section 7, "Where it runs"). Swaps the records and writes their fields: nothing is made.
   */
  private dropByDirection(pose: Pose): void {
    const placement = this.placement;
    const shapes = placement.shapes;
    let kept = 0;
    let dropped = false;
    let ring = false;
    for (let i = 0; i < placement.count; i++) {
      const placed = shapes[i] as PlacedShape;
      const kind = placed.shape.kind;
      if (placed.shape.byDirection) {
        dropped = true;
        continue;
      }
      if (kind === 'self' || kind === 'teleport') ring = true;
      shapes[i] = shapes[kept] as PlacedShape;
      shapes[kept] = placed;
      kept++;
    }
    // A dropped shape left its record at `kept` or later, so there is room for the ring.
    if (dropped && !ring) {
      const placed = shapes[kept] as PlacedShape;
      placed.shape = SELF_RING;
      placed.x = pose.x;
      placed.y = pose.y;
      placed.endX = pose.x;
      placed.endY = pose.y;
      placed.dirX = 1;
      placed.dirY = 0;
      placed.length = 0;
      placed.blocked = false;
      kept++;
    }
    placement.count = kept;
  }

  /** Hides every mesh, once: a frame with no cast in its windup writes nothing after the first. */
  private hide(): void {
    if (!this.shown) return;
    this.shown = false;
    this.placement.count = 0;
    this.views.draw(this.placement, true);
  }
}

/** Builds the preview for the local champion's kit (`planKit`), once when the match starts. */
export function createAimPreview(plans: PreviewPlans, caster: ChampionState, block: BlockTest): AimPreview {
  return new AimPreview(plans, caster, block);
}
