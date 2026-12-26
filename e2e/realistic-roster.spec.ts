import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test, type Page } from '@playwright/test';
import type { DataTexture, Scene, Sprite } from 'three';
import {
  STEPPED_TIMEOUT_MS,
  aimAt,
  drawn,
  expectBars,
  exportOf,
  frames,
  framesUntil,
  fromClip,
  hooks,
  leaving,
  observe,
  open,
  poseOf,
  releaseCounts,
  releasesEveryCast,
  skins,
  tickOf,
  toRound,
  type CastingChampion,
} from './realistic-support';
import { FOG_OFF, openChampions, watchProblems } from './support';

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

const DURNHAL: CastingChampion = {
  id: 'durnhal',
  casts: [['M1', 'Warhammer'], ['M2', 'SunderingBlow'], ['Q', 'GroundingSlam'], ['E', 'BreakerThrow'], ['R', 'AegisLine'], ['SPACE', 'BulwarkCharge']],
  ex: [['M2', 'SunderingBlowEX'], ['E', 'BreakerThrowEX']],
  ultimate: 'LastBastion',
  flashless: ['Warhammer', 'SunderingBlow', 'GroundingSlam', 'AegisLine', 'BulwarkCharge', 'SunderingBlowEX', 'LastBastion'],
  westward: ['Warhammer', 'SunderingBlow', 'GroundingSlam', 'BreakerThrow', 'AegisLine', 'BulwarkCharge', 'SunderingBlowEX', 'BreakerThrowEX', 'LastBastion'],
  // His hammer reaches 2 m.
  reach: 1.8,
};

test('every cast of a realistic Durnhal plays its clip, and his throws flash on their release tick', async ({ page }) => {
  test.setTimeout(STEPPED_TIMEOUT_MS);
  await releasesEveryCast(page, DURNHAL);
});

test("a realistic Durnhal's thrown hammer is gone from his skin, and the next one is in it", async ({ page }) => {
  test.setTimeout(STEPPED_TIMEOUT_MS);
  const { problems } = watchProblems(page);
  await open(page, `/?scene=sandbox&champion=durnhal&graphics=realistic&zoom=1${FOG_OFF}`);
  await toRound(page);
  /** The scale the drawn skin of champion 0 has its hammer at. */
  const hammer = () =>
    page.evaluate(() => {
      for (const scene of (window as unknown as { observedScenes: Scene[] }).observedScenes) {
        const view = scene.children.find((child) => child.name === 'Champions')?.children[0];
        const bone = view?.getObjectByName('hammer');
        if (bone) return bone.scale.x;
      }
      throw new Error('no hammer');
    });
  expect(await hammer()).toBeCloseTo(1, 5);
  await aimAt(page, -8, 2);
  await page.keyboard.down('KeyE');
  await framesUntil(page, 'the throw', 10, async () => (await page.locator('[data-slot="E"]').getAttribute('data-ready')) === 'false');
  const start = await tickOf(page);
  await page.keyboard.up('KeyE');
  for (const [tick, scale] of [[18, 1], [20, 0.001], [39, 1]] as const) {
    await frames(page, start + tick - (await tickOf(page)));
    expect(await hammer(), `tick ${tick}`).toBeCloseTo(scale, 5);
  }
  expect(problems).toEqual([]);
});

const WRENNA: CastingChampion = {
  id: 'wrenna',
  casts: [['M1', 'Longbow'], ['M2', 'BarbedArrow'], ['Q', 'PinningShot'], ['E', 'Heartseeker'], ['R', 'FadeStep'], ['SPACE', 'Tumble']],
  ex: [['M2', 'BarbedArrowEX'], ['E', 'HeartseekerEX']],
  ultimate: 'ArrowStorm',
  flashless: ['FadeStep', 'Tumble', 'ArrowStorm'],
  westward: ['Tumble'],
};

test('every cast of a realistic Wrenna plays its clip, and her shots flash on their release tick', async ({ page }) => {
  test.setTimeout(STEPPED_TIMEOUT_MS);
  await releasesEveryCast(page, WRENNA);
});

test("a realistic Wrenna's arrow is gone as Heartseeker flashes at its tip, and is back on its tick", async ({ page }) => {
  test.setTimeout(STEPPED_TIMEOUT_MS);
  const { problems } = watchProblems(page);
  await open(page, `/?scene=sandbox&champion=wrenna&graphics=realistic&zoom=1${FOG_OFF}`);
  const [from, to] = (await exportOf('wrenna')).manifest.clips['Heartseeker']!.arrow_hidden_ticks!;
  await toRound(page);
  /** The scale the drawn skin of champion 0 has its arrow at, and how far the flash stands from the arrow's tip. */
  const read = () =>
    page.evaluate(() => {
      const scenes = (window as unknown as { observedScenes: Scene[] }).observedScenes;
      const view = scenes.flatMap((scene) => scene.children.filter((child) => child.name === 'Champions'))[0]?.children[0];
      const arrow = view?.getObjectByName('arrow');
      const tip = view?.getObjectByName('arrow_tip');
      if (!arrow || !tip) throw new Error('no arrow');
      const scale = arrow.scale.x;
      // Where the tip is with the arrow at full size: hidden, the skin's own bone is pulled to the arrow's joint.
      arrow.scale.setScalar(1);
      arrow.updateWorldMatrix(true, true);
      const at = tip.getWorldPosition(tip.position.clone());
      arrow.scale.setScalar(scale);
      arrow.updateWorldMatrix(true, true);
      let off = null as number | null;
      for (const scene of scenes) {
        scene.traverse((object) => {
          const sprite = object as Sprite;
          // The flash is the one sprite with a map of its own that is drawn over everything.
          if (sprite.isSprite && sprite.visible && !sprite.material.depthTest && (sprite.material.map as DataTexture | null)?.isDataTexture) {
            off = sprite.position.distanceTo(at);
          }
        });
      }
      return { scale, off };
    });
  expect((await read()).scale).toBeCloseTo(1, 5);
  await aimAt(page, -8, 2);
  await page.keyboard.down('KeyE');
  await framesUntil(page, 'the shot', 10, async () => (await page.locator('[data-slot="E"]').getAttribute('data-ready')) === 'false');
  const start = await tickOf(page);
  await page.keyboard.up('KeyE');
  const at = async (tick: number) => {
    await frames(page, start + tick - (await tickOf(page)));
    return read();
  };
  expect((await at(from! - 1)).scale, `tick ${from! - 1}`).toBeCloseTo(1, 5);
  const released = await at(from!);
  expect(released.scale, `tick ${from}`).toBeCloseTo(0.001, 5);
  expect(released.off, 'metres from the flash to the tip').not.toBeNull();
  expect(released.off!).toBeLessThan(0.01);
  expect((await at(to! - 1)).scale, `tick ${to! - 1}`).toBeCloseTo(0.001, 5);
  expect((await at(to!)).scale, `tick ${to}`).toBeCloseTo(1, 5);
  expect(problems).toEqual([]);
});

test('every cast of a realistic Lumeth plays its clip and flashes on its release tick, EX and F included', async ({ page }) => {
  test.setTimeout(STEPPED_TIMEOUT_MS);
  await releasesEveryCast(page, LUMETH);
});

// Below, every champion as the pick of a 3v3. Team B is Hargrim, Quillon and Lumeth, team A the pick with the two of
// them that are not it, or with the last two, so a pick from outside the three puts four exports in the match.
const NINE = ['hargrim', 'quillon', 'lumeth', 'skerrow', 'ondrel', 'brimwick', 'durnhal', 'wrenna', 'ysmeer'];
const BASE = ['hargrim', 'quillon', 'lumeth'];
const LOAD_TIMEOUT_MS = 180_000;

const lineUp = (pick: string) => [pick, ...BASE.filter((_, index) => index !== Math.max(0, BASE.indexOf(pick))), ...BASE];
/** The canvas's `data-realistic` of that match when `classic` fell back. */
const realisticOf = (pick: string, ...classic: string[]) =>
  lineUp(pick).flatMap((id, index) => (classic.includes(id) ? [] : [`${index}:${id}`])).join(' ');
const match = (pick: string) => `/?graphics=realistic&champion=${pick}&teamsize=3${FOG_OFF}`;
/** Chromium reports a 404 itself; nothing else may. */
const unexpected = (problems: string[]) => problems.filter((problem) => !problem.includes('status of 404'));

async function goesOn(page: Page): Promise<void> {
  const tick = Number(await page.locator('canvas').getAttribute('data-tick'));
  // A busy machine renders this in software at a few frames a second.
  await expect.poll(async () => Number(await page.locator('canvas').getAttribute('data-tick')), { timeout: 60_000 }).toBeGreaterThan(tick + 60);
}

for (const [index, pick] of NINE.entries()) {
  const file = index % 2 === 0 ? `${pick}.glb` : `${pick}.json`;
  test(`${file} ${file.endsWith('.glb') ? 'malformed' : 'missing'}: only ${pick} of the 3v3 is classic`, async ({ page }) => {
    test.setTimeout(LOAD_TIMEOUT_MS);
    const { problems } = watchProblems(page);
    const files = await observe(page);
    await page.route(`**/realistic/${pick}/${file}`, (route) => route.fulfill(file.endsWith('.json') ? { status: 404 } : { body: 'invalid' }));
    await page.goto(match(pick));
    const canvas = page.locator('canvas[data-phase="round"]');
    await canvas.waitFor({ timeout: 120_000 });
    const realistic = realisticOf(pick, pick);
    expect(await canvas.getAttribute('data-realistic')).toBe(realistic);
    await expectBars(page, realistic);
    const count = realistic.split(' ').length;
    expect(await skins(page)).toEqual([count, count]);
    expect([...new Set(files.filter((name) => name.startsWith('/models/champions/')))]).toEqual([`/models/champions/${pick}.glb`]);
    await goesOn(page);
    expect(unexpected(problems)).toEqual([]);
  });
}

for (const stalled of [['skerrow'], ['skerrow', 'quillon']]) {
  test(`with four exports, a stalled GLB of ${stalled.join(' and of ')} costs only that look, and the others load`, async ({ page }) => {
    test.setTimeout(LOAD_TIMEOUT_MS);
    const { problems } = watchProblems(page);
    const files = await observe(page);
    // The stalled files come from a server that never answers.
    const open = new Set<ServerResponse>();
    const closed: number[] = [];
    const server = createServer((_request, response) => {
      open.add(response);
      response.on('close', () => {
        open.delete(response);
        closed.push(Date.now());
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const { port } = server.address() as AddressInfo;
      for (const id of stalled) {
        await page.route(`**/realistic/${id}/${id}.glb`, (route) => route.continue({ url: `http://127.0.0.1:${port}/${id}` }));
      }
      await page.goto(match('skerrow'));
      // All of them at once: one asked after another would not be open with it.
      await expect.poll(() => open.size).toBe(stalled.length);
      const canvas = page.locator('canvas[data-phase="round"]');
      await canvas.waitFor({ timeout: 60_000 });
      expect(open.size, 'the stalled requests are closed').toBe(0);
      expect(closed).toHaveLength(stalled.length);
      // One limit for all: two limits one after the other would end 20 s apart.
      expect(Math.max(...closed) - Math.min(...closed)).toBeLessThan(5_000);
      const realistic = realisticOf('skerrow', ...stalled);
      expect(await canvas.getAttribute('data-realistic')).toBe(realistic);
      await expectBars(page, realistic);
      expect([...new Set(files.filter((name) => name.startsWith('/models/champions/')))].sort()).toEqual(
        stalled.map((id) => `/models/champions/${id}.glb`).sort(),
      );
      await goesOn(page);
      expect(problems).toEqual([]);
    } finally {
      server.closeAllConnections();
      server.close();
    }
  });
}

test('each of the nine, picked on the champion screen, loads its own export and starts its round', async ({ page }) => {
  test.setTimeout(NINE.length * LOAD_TIMEOUT_MS);
  const { problems } = watchProblems(page);
  const files = await observe(page);
  for (const pick of NINE) {
    files.length = 0;
    await openChampions(page, '/?graphics=realistic');
    await page.locator(`[data-screen="champions"] [data-champion="${pick}"]`).click();
    await page.locator('[data-screen="champions"] [data-team-size="3"]').click();
    await page.locator('[data-action="start"]').click();
    const canvas = page.locator('canvas[data-phase="round"]');
    await canvas.waitFor({ timeout: 120_000 });
    expect(await canvas.getAttribute('data-realistic'), pick).toBe(realisticOf(pick));
    expect(files, pick).toContain(`/realistic/${pick}/${pick}.glb`);
    expect(files, pick).toContain(`/realistic/${pick}/${pick}.json`);
    expect(files.filter((name) => name.startsWith('/models/champions/')), pick).toEqual([]);
    await goesOn(page);
    expect(problems, pick).toEqual([]);
  }
});

test('leaving a match with four exports releases every shared resource and every skeleton once', async ({ page }) => {
  test.setTimeout(LOAD_TIMEOUT_MS);
  const { problems } = watchProblems(page);
  await observe(page);
  await page.goto(match('wrenna'));
  await page.locator('canvas[data-phase="round"]').waitFor({ timeout: 120_000 });
  expect(await page.locator('canvas').getAttribute('data-realistic')).toBe(realisticOf('wrenna'));
  const released = await leaving(page);
  expect(released.kept).toEqual(releaseCounts(4, 6, 0));
  expect(released.gone).toEqual(releaseCounts(4, 6, 1));
  expect(problems).toEqual([]);
});
