import { handOnShaft } from './hand-constraint';
import type { RealisticProfile } from './profile';

export const QUILLON: RealisticProfile = {
  id: 'quillon',
  glb: 1956979071,
  json: 3851520348,
  hips: 'pelvis',
  split: 'spine',
  // Lance and Sunspear turn the hand about half a turn on the rod. Blended joint by joint, the rod would twirl.
  held: 'weapon',
  fullBody: ['SnareOrb', 'Lance', 'LanceFast', 'Sunspear', 'Death'],
  // The simulation frees movement on the release tick, while the clip runs on.
  legsFree: { SnareOrb: 24, Lance: 36, LanceFast: 18, Sunspear: 48 },
  constrain: handOnShaft({
    upper: 'upperL',
    fore: 'foreL',
    hand: 'handL',
    palm: 'palm_L',
    grip: 'grip_L',
    target: 'handL_target',
    shaft: 'weapon',
  }),
};
