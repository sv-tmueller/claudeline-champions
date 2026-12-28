import type { RealisticProfile } from './profile';

export const BRIMWICK: RealisticProfile = {
  id: 'brimwick',
  glb: 3572648654,
  json: 2528411012,
  hips: 'pelvis',
  split: 'spine',
  fullBody: ['FlareStep', 'Starshell', 'StarshellEX', 'GrandFinale', 'Death'],
  // The casts that shoot. Firecracker and the smoke pot are areas.
  flashes: ['M1', 'Q', 'E', 'EX_E', 'F'],
  // The step lands at once; the locked casts hold the legs until they release.
  legsFree: { FlareStep: 6, Starshell: 42, StarshellEX: 24, GrandFinale: 60 },
  // She comes out of the step folded: a fade would show her half way from the pose she left.
  fadeIn: { FlareStep: 0 },
  holdGait: true,
};
