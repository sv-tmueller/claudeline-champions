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

const SKERROW: CastingChampion = {
  id: 'skerrow',
  casts: [['M1', 'TwinCut'], ['M2', 'ThrowingKnife'], ['Q', 'QuietDart'], ['E', 'Rend'], ['SPACE', 'Lunge'], ['R', 'VanishStep']],
  ex: [['SPACE', 'LungeEX'], ['E', 'RendEX']],
  ultimate: 'ReapersDance',
  flashless: ['TwinCut', 'Rend', 'Lunge', 'VanishStep', 'LungeEX', 'RendEX', 'ReapersDance'],
  // Clear of the enemies, so that only the energy's own fire wears them down.
  westward: ['TwinCut', 'ThrowingKnife', 'QuietDart', 'Rend', 'Lunge', 'VanishStep', 'LungeEX', 'RendEX', 'ReapersDance'],
  // Her cut reaches 2 m.
  reach: 1.8,
};

test('every cast of a realistic Skerrow plays its clip, and her throws flash on their release tick', async ({ page }) => {
  test.setTimeout(STEPPED_TIMEOUT_MS);
  await releasesEveryCast(page, SKERROW);
});

test('every cast of a realistic Lumeth plays its clip and flashes on its release tick, EX and F included', async ({ page }) => {
  test.setTimeout(STEPPED_TIMEOUT_MS);
  await releasesEveryCast(page, LUMETH);
});
