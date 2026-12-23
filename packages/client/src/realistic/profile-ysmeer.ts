import type { RealisticProfile } from './profile';

export const YSMEER: RealisticProfile = {
  id: 'ysmeer',
  glb: 1809752426,
  json: 3539349231,
  hips: 'pelvis',
  split: 'spine',
  fullBody: ['Drift', 'Death'],
  // The casts that shoot. The falling stars and Supernova are areas, Eclipse a shield.
  flashes: ['M1', 'Q', 'E', 'EX_E'],
  // Drift holds the legs until it lands.
  legsFree: { Drift: 12 },
  holdGait: true,
};
