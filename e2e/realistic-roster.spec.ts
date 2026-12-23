import { expect, test } from '@playwright/test';
import {
  STEPPED_TIMEOUT_MS,
  aimAt,
  drawn,
  exportOf,
  frames,
  framesUntil,
  fromClip,
  hooks,
  open,
  poseOf,
  releasesEveryCast,
  toRound,
  type CastingChampion,
} from './realistic-support';
import { FOG_OFF, watchProblems } from './support';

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

const BRIMWICK: CastingChampion = {
  id: 'brimwick',
  casts: [['M1', 'SparkFlick'], ['M2', 'Firecracker'], ['Q', 'FlashPowder'], ['E', 'Starshell'], ['R', 'SmokePot'], ['SPACE', 'FlareStep']],
  ex: [['M2', 'FirecrackerEX'], ['E', 'StarshellEX']],
  ultimate: 'GrandFinale',
  flashless: ['Firecracker', 'SmokePot', 'FlareStep', 'FirecrackerEX'],
  westward: ['SparkFlick', 'Firecracker', 'FlashPowder', 'Starshell', 'SmokePot', 'FlareStep', 'FirecrackerEX', 'StarshellEX', 'GrandFinale'],
};

test('every cast of a realistic Brimwick plays its clip and flashes on its release tick, EX and F included', async ({ page }) => {
  test.setTimeout(STEPPED_TIMEOUT_MS);
  await releasesEveryCast(page, BRIMWICK);
});

test('a realistic Brimwick is at the destination, in the first tick of her clip, on the frame of the Flare Step', async ({ page }) => {
  test.setTimeout(STEPPED_TIMEOUT_MS);
  const { problems } = watchProblems(page);
  await open(page, `/?scene=sandbox&champion=brimwick&graphics=realistic&zoom=1${FOG_OFF}`);
  const rig = await exportOf('brimwick');
  await toRound(page);
  const place = async () => {
    const h = await hooks(page);
    return { x: Number(h['p0x']) / 100, y: Number(h['p0y']) / 100 };
  };
  const from = await place();
  await aimAt(page, from.x + 2, from.y + 6);
  await frames(page);
  await page.keyboard.down('Space');
  await framesUntil(page, 'the step', 10, async () => (await page.locator('[data-slot="SPACE"]').getAttribute('data-ready')) === 'false');
  await page.keyboard.up('Space');
  const to = await place();
  expect(Math.hypot(to.x - from.x, to.y - from.y), 'she stepped').toBeGreaterThan(3);
  const view = await drawn(page, 0);
  expect(Math.hypot(view.x - to.x, view.y - to.y), 'metres from the destination').toBeLessThan(0.01);
  // Every joint of the upper body, somewhere within the first tick of the clip.
  expect(fromClip(rig, poseOf(rig, view.joints), 'FlareStep', 0)).toBeLessThan(0.5);
  expect(problems).toEqual([]);
});

const ONDREL: CastingChampion = {
  id: 'ondrel',
  casts: [['M1', 'ClodToss'], ['M2', 'Mire'], ['Q', 'ReedFence'], ['E', 'Undertow'], ['R', 'ReedScreen'], ['SPACE', 'ReedStep']],
  ex: [['M2', 'MireEX'], ['E', 'UndertowEX']],
  ultimate: 'DrownedGround',
  flashless: ['Mire', 'ReedFence', 'ReedScreen', 'ReedStep', 'MireEX', 'DrownedGround'],
  westward: ['ClodToss', 'Mire', 'ReedFence', 'Undertow', 'ReedScreen', 'ReedStep', 'MireEX', 'UndertowEX', 'DrownedGround'],
};

test('every cast of a realistic Ondrel plays its clip and flashes on its release tick, EX and F included', async ({ page }) => {
  test.setTimeout(STEPPED_TIMEOUT_MS);
  await releasesEveryCast(page, ONDREL);
});

const YSMEER: CastingChampion = {
  id: 'ysmeer',
  casts: [['M1', 'Starbolt'], ['M2', 'FallingStar'], ['Q', 'GravityWell'], ['E', 'Comet'], ['R', 'Eclipse'], ['SPACE', 'Drift']],
  ex: [['M2', 'FallingStarEX'], ['E', 'CometEX']],
  ultimate: 'Supernova',
  flashless: ['FallingStar', 'Eclipse', 'Drift', 'FallingStarEX', 'Supernova'],
  westward: ['Starbolt', 'FallingStar', 'GravityWell', 'Comet', 'Eclipse', 'Drift', 'FallingStarEX', 'CometEX', 'Supernova'],
};

test('every cast of a realistic Ysmeer plays its clip and flashes on its release tick, EX and F included', async ({ page }) => {
  test.setTimeout(STEPPED_TIMEOUT_MS);
  await releasesEveryCast(page, YSMEER);
});

test('every cast of a realistic Lumeth plays its clip and flashes on its release tick, EX and F included', async ({ page }) => {
  test.setTimeout(STEPPED_TIMEOUT_MS);
  await releasesEveryCast(page, LUMETH);
});
