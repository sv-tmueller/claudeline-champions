import type { ChampionState } from '@claudeline/sim';
import type { Group } from 'three';
import type { Pose } from './interpolate';
import { createPlacement, placePlan } from './preview-plan';
import type { BlockTest, Placement, PreviewPlan, PreviewPlans } from './preview-plan';
import { createPreviewViews, type PreviewViews } from './preview-views';

// The aim and range preview, part three (docs/superpowers/specs/2026-12-07-aim-preview-and-icons-design.md,
// sections 6 to 8, row V3): option 1 of decision 2, the preview of the cast that is in its windup. The plan
// (`preview-plan.ts`, V1) says what a cast makes, the views (`preview-views.ts`, V2) draw it, and this joins
// them for the local champion. It reads the champion's cast and nothing else of the sim, steps nothing and
// sends nothing, and a frame allocates nothing: the placement and the views are made once.

/** The preview of the local champion's cast in its windup. */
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
   * Draws the preview of the cast the caster has in its windup, from the drawn pose and the aim the sim was
   * given (in whole centimetres), or hides it when there is none. A cast in its windup will fire, so the
   * preview is in the ready look whatever the slot's state is now (`isReady` is for a preview of a slot that
   * has not started, which is the preview key's, V4). Returns the number of shapes drawn.
   */
  update(pose: Pose, aimX: number, aimY: number): number {
    const caster = this.caster;
    const cast = caster.cast;
    const plan: PreviewPlan | undefined =
      cast === null || !caster.alive ? undefined : cast.ex ? this.plans.ex[cast.slot] : this.plans.base[cast.slot];
    const placement = this.placement;
    if (plan === undefined) {
      if (this.shown) {
        this.shown = false;
        placement.count = 0;
        this.views.draw(placement, true);
      }
      return 0;
    }
    placePlan(plan, placement, pose.x, pose.y, caster.team, aimX, aimY, this.block);
    this.views.draw(placement, true);
    this.shown = true;
    return placement.count;
  }
}

/** Builds the preview for the local champion's kit (`planKit`), once when the match starts. */
export function createAimPreview(plans: PreviewPlans, caster: ChampionState, block: BlockTest): AimPreview {
  return new AimPreview(plans, caster, block);
}
