import { TPS, type ActionRule, type Animator } from './animator';
import type { RealisticProfile } from './profile';

/** Last Bastion's hit, and the tick he has risen. */
const HIT = 30;
const RISEN = 58;

/**
 * Last Bastion keeps the whole body while he is planted. The simulation lets him walk from the hit on, so a walk before
 * he has risen ends the clip, or he would glide. The velocity is the walking the simulation orders: a knockback or a
 * dash moves him without one. The gait's own threshold says whether it is a walk.
 */
function bastion(animator: Animator): ActionRule {
  return {
    start() {},
    step() {
      if (animator.action !== 'LastBastion') return;
      const tick = animator.t * TPS;
      if (tick > HIT + 1e-6 && tick < RISEN - 1e-6 && Math.hypot(animator.vx, animator.vy) > 0.3) animator.stop();
    },
    land: () => false,
    reset() {},
  };
}

export const DURNHAL: RealisticProfile = {
  id: 'durnhal',
  glb: 3684641411,
  json: 3432109158,
  hips: 'pelvis',
  split: 'spine',
  fullBody: ['BulwarkCharge', 'LastBastion', 'Death'],
  // The throws. The rest is struck, charged or an area.
  flashes: ['E', 'EX_E'],
  // The charge holds the legs until it lands, Last Bastion until he rises.
  legsFree: { BulwarkCharge: 15, LastBastion: RISEN },
  // The shield is up almost at once: R takes effect in the tick of the cast.
  fadeIn: { AegisLine: 1 },
  // At the usual 1.4 m north the bar covers the hammer head of a throw to the north near the north edge.
  bar: { up: 1.6, north: 1.6 },
  holdGait: true,
  rule: bastion,
};
