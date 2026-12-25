// The champions that have a realistic export.
import type { RealisticProfile } from './profile';
import { BRIMWICK } from './profile-brimwick';
import { DURNHAL } from './profile-durnhal';
import { HARGRIM } from './profile-hargrim';
import { LUMETH } from './profile-lumeth';
import { ONDREL } from './profile-ondrel';
import { QUILLON } from './profile-quillon';
import { SKERROW } from './profile-skerrow';
import { WRENNA } from './profile-wrenna';
import { YSMEER } from './profile-ysmeer';

export const REALISTIC_PROFILES: readonly RealisticProfile[] = [HARGRIM, QUILLON, LUMETH, SKERROW, BRIMWICK, ONDREL, YSMEER, DURNHAL, WRENNA];

/** The profiles a match loads: offline, those in the line-up, asked for by `?graphics=realistic` (all of them) or by
 *  `?hargrim=realistic` (Hargrim's alone, the first champion's own key). */
export function profilesFor(search: string, online: boolean, ids: readonly string[]): readonly RealisticProfile[] {
  if (online) return [];
  const params = new URLSearchParams(search);
  const all = params.get('graphics') === 'realistic';
  const hargrim = params.get('hargrim') === 'realistic';
  return REALISTIC_PROFILES.filter(
    (profile) => (all || (hargrim && profile === HARGRIM)) && ids.includes(profile.id),
  );
}
