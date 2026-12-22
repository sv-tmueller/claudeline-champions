// The champions that have a realistic export.
import type { RealisticProfile } from './profile';
import { HARGRIM } from './profile-hargrim';
import { QUILLON } from './profile-quillon';

export const REALISTIC_PROFILES: readonly RealisticProfile[] = [HARGRIM, QUILLON];

/** The profiles a match loads: offline, asked for by `?<id>=realistic`, and in the line-up. */
export function profilesFor(search: string, online: boolean, ids: readonly string[]): readonly RealisticProfile[] {
  if (online) return [];
  const params = new URLSearchParams(search);
  return REALISTIC_PROFILES.filter((profile) => params.get(profile.id) === 'realistic' && ids.includes(profile.id));
}
