import type { RealisticProfile } from './profile';

export const SKERROW: RealisticProfile = {
  id: 'skerrow',
  glb: 4243702036,
  json: 1354375757,
  hips: 'pelvis',
  split: 'spine',
  fullBody: ['Lunge', 'LungeEX', 'ReapersDance', 'Death'],
  // The throws. The cuts, the dashes and the two teleports shoot nothing.
  flashes: ['M2', 'Q'],
  // The dashes hold the legs until they land, the ultimate until its turn ends.
  legsFree: { Lunge: 12, LungeEX: 12, ReapersDance: 30 },
  // She is gone in the tick she casts it, so the fold starts almost at once.
  fadeIn: { VanishStep: 1 },
  holdGait: true,
};
