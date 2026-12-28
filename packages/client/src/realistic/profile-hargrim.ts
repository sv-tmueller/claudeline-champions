import { FADE, TPS, type ActionRule, type Animator } from './animator';
import { handOnShaft } from './hand-constraint';
import type { RealisticProfile } from './profile';

/** SPACE: a plain dash holds its carry pose and stops on landing. EX plays the slam at double speed if it lands early. */
function dash(animator: Animator): ActionRule {
  let slam = false;
  const sections = () => animator.rig.manifest.clips.Dash!.sections;
  return {
    start(_name, ex) {
      slam = ex;
    },
    step() {
      const a = animator;
      if (a.warp > 1) {
        const sec = a.rig.manifest.clips[a.action!]!.sections;
        if (a.t * TPS >= sec.swing![1]!) {
          a.t = sec.swing![1]! / TPS + (a.t - sec.swing![1]! / TPS) / a.warp;
          a.warp = 1;
        }
      }
      if (a.action === 'Dash' && !slam && a.t * TPS > sections().carry![1]!) {
        a.t = sections().carry![1]! / TPS;
      }
    },
    /** Plain dash: back to locomotion. EX dash before its swing: play the baked swing at double speed, so both hands stay on the haft. Otherwise jump to the landing. */
    land() {
      const a = animator;
      if (a.action !== 'Dash') return false;
      const sec = sections();
      if (!slam) {
        a.stop();
        return true;
      }
      const k = a.t * TPS,
        s = sec.landing![0]!;
      if (k >= s) return true;
      a.freeze(FADE.land, true);
      if (sec.swing && k < sec.swing[0]!) {
        a.t = sec.swing[0]! / TPS;
        a.warp = 2;
      } else a.t = s / TPS;
      return true;
    },
    reset() {
      slam = false;
    },
  };
}

export const HARGRIM: RealisticProfile = {
  id: 'hargrim',
  glb: 3113750696,
  json: 648433913,
  hips: 'pelvis',
  split: 'spine',
  fullBody: ['Hook', 'Dash', 'Ultimate', 'Death'],
  actions: {
    M1: 'BasicAttack',
    M2: 'HeavyAttack',
    Q: 'Rally',
    E: 'Hook',
    R: 'Shield',
    SPACE: 'Dash',
    F: 'Ultimate',
  },
  constrain: handOnShaft({
    upper: 'upperL',
    fore: 'foreL',
    hand: 'handL',
    palm: 'palm_L',
    grip: 'grip_L',
    target: 'handL_target',
    shaft: 'weapon',
  }),
  rule: dash,
};
