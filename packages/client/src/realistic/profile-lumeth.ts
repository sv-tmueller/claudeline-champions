import type { RealisticProfile } from './profile';

export const LUMETH: RealisticProfile = {
  id: 'lumeth',
  glb: 4081592186,
  json: 191888779,
  hips: 'pelvis',
  split: 'spine',
  fullBody: ['Glide', 'Death'],
  // The casts that shoot. Binding Sigil, Lantern Burst, the veil and Dawnbloom are areas.
  flashes: ['M1', 'M2', 'EX_M2'],
  // Glide holds the legs for the dash alone.
  legsFree: { Glide: 12 },
  // Past this a fading gait spins the skirt round in a reversal.
  gaitTurn: 53,
};
