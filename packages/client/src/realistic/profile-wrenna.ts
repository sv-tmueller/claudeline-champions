import type { RealisticProfile } from './profile';
import { handOnString } from './string-hand';

export const WRENNA: RealisticProfile = {
  id: 'wrenna',
  glb: 166967498,
  json: 2600869505,
  hips: 'pelvis',
  split: 'spine',
  fullBody: ['Tumble', 'Death'],
  // The shots. Arrow Storm is an area.
  flashes: ['M1', 'M2', 'EX_M2', 'Q', 'E', 'EX_E'],
  // Tumble holds the legs until it lands.
  legsFree: { Tumble: 15 },
  holdGait: true,
  // The package asks for 6 ticks into Longbow from a hand off the string and 3 otherwise. Longbow fires at tick 6 and a
  // hidden arrow stays hidden through a fade, so after another shot it would show no arrow and no draw.
  fadeIn: { Tumble: 2, FadeStep: 2, Longbow: 2 },
  fadeLand: 3,
  // A hand that is off the string takes longer to get back to it.
  release: { ticks: 'string_free_ticks', in: 6, stop: 10 },
  constrain: handOnString({
    upper: 'upperR',
    elbow: 'elbowR',
    fore: 'foreR',
    hand: 'handR',
    pinch: 'pinch_R',
    nock: 'nock',
    arrow: 'arrow',
    rest: 'rest',
  }),
};
