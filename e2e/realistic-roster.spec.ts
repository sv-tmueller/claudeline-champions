import { test } from '@playwright/test';
import { STEPPED_TIMEOUT_MS, releasesEveryCast, type CastingChampion } from './realistic-support';

// The champions that came to the shared player after Quillon, each played through all its casts in the sandbox.

const LUMETH: CastingChampion = {
  id: 'lumeth',
  casts: [['M1', 'MendBolt'], ['M2', 'SoothingSurge'], ['Q', 'BindingSigil'], ['E', 'LanternBurst'], ['R', 'AegisVeil'], ['SPACE', 'Glide']],
  ex: [['M2', 'SoothingSurgeEX'], ['R', 'AegisVeilEX']],
  ultimate: 'Dawnbloom',
  flashless: ['BindingSigil', 'LanternBurst', 'AegisVeil', 'Glide', 'AegisVeilEX', 'Dawnbloom'],
  westward: ['Glide'],
};

test('every cast of a realistic Lumeth plays its clip and flashes on its release tick, EX and F included', async ({ page }) => {
  test.setTimeout(STEPPED_TIMEOUT_MS);
  await releasesEveryCast(page, LUMETH);
});
