import type { RealisticProfile } from './profile';

export const ONDREL: RealisticProfile = {
  id: 'ondrel',
  glb: 2136895862,
  json: 1660640247,
  hips: 'pelvis',
  split: 'spine',
  fullBody: ['ReedStep', 'DrownedGround', 'Death'],
  // The casts that shoot. The mire, the reeds, the screen and Drowned Ground are areas.
  flashes: ['M1', 'E', 'EX_E'],
  // The step holds the legs until it lands, Drowned Ground until it releases.
  legsFree: { ReedStep: 15, DrownedGround: 42 },
  holdGait: true,
};
