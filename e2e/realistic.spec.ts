import { expect, test, type Page } from '@playwright/test';
import type { MeshStandardMaterial, Object3D, Scene, SkinnedMesh, Sprite } from 'three';
import { FOG_OFF, watchProblems } from './support';

// `?graphics=realistic`: every finished realistic champion of the match, kept through the select, and a fallback per
// champion. The 3v3 of the Quillon pick holds two Quillons (0 and 4) and two Hargrims (1 and 3).

const TEST_TIMEOUT_MS = 180_000;
const BOTH = '0:quillon 1:hargrim 3:hargrim 4:quillon';
const ASSETS = ['/realistic/hargrim/hargrim.glb', '/realistic/hargrim/hargrim.json', '/realistic/quillon/quillon.glb', '/realistic/quillon/quillon.json'];
const MATCH = '/?graphics=realistic&champion=quillon&teamsize=3';

/** Records the scenes three builds, and every model and manifest asked for. */
async function observe(page: Page): Promise<string[]> {
  const files: string[] = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith('/realistic/') || pathname.startsWith('/models/champions/')) files.push(pathname);
  });
  await page.addInitScript(() => {
    const events = new EventTarget();
    const scenes: Scene[] = [];
    Object.assign(window, { __THREE_DEVTOOLS__: events, observedScenes: scenes });
    events.addEventListener('observe', (event) => {
      const object = (event as CustomEvent<Scene>).detail;
      if (object.isScene) scenes.push(object);
    });
  });
  await page.setViewportSize({ width: 640, height: 360 });
  return files;
}

/** The realistic skins in the match, and their root bones: a clone with a skeleton of its own adds one to each. */
const skins = (page: Page) =>
  page.evaluate(() => {
    const skeletons = new Set<unknown>();
    const bones = new Set<unknown>();
    for (const scene of (window as unknown as { observedScenes: Scene[] }).observedScenes) {
      if (!scene.children.some((child) => child.name === 'Champions')) continue;
      scene.traverse((object) => {
        const mesh = object as SkinnedMesh;
        if (mesh.isSkinnedMesh && (mesh.material as MeshStandardMaterial).normalMap) {
          skeletons.add(mesh.skeleton);
          bones.add(mesh.skeleton.bones[0]);
        }
      });
    }
    return [skeletons.size, bones.size];
  });

/** Where each champion's health bar sits over its champion, in id order, as metres up, north and east. */
const bars = (page: Page) =>
  page.evaluate(() => {
    for (const scene of (window as unknown as { observedScenes: Scene[] }).observedScenes) {
      const champions = scene.children.find((child) => child.name === 'Champions');
      // The bar group holds the backs and fills first, in champion id order; a back draws at order 3.
      const group = scene.children.find((child) => (child.children[0] as Sprite | undefined)?.isSprite && child.children[0]!.renderOrder === 3);
      if (!champions || !group) continue;
      const round = (value: number) => Math.round(value * 1000) / 1000 + 0;
      return champions.children.map((champion: Object3D, id) => {
        const back = group.children[2 * id]!.position;
        return [round(back.y), round(champion.position.z - back.z), round(back.x - champion.position.x)];
      });
    }
    return [];
  });

/** A realistic champion's bar is 1.6 m up and 1.4 m north of it; a classic one's stays 2.1 m up over it. */
async function expectBars(page: Page, realistic: string | null): Promise<void> {
  const ids = new Set((realistic ?? '').split(' ').filter(Boolean).map((entry) => Number(entry.split(':')[0])));
  const expected = Array.from({ length: 6 }, (_, id) => (ids.has(id) ? [1.6, 1.4, 0] : [2.1, 0, 0]));
  expect(await bars(page)).toEqual(expected);
}

/** Holds a key or a mouse button until the slot goes on cooldown, so that a slow frame cannot miss the press. */
async function cast(page: Page, slot: string, down: () => Promise<void>, up: () => Promise<void>): Promise<void> {
  await down();
  await expect(page.locator(`[data-slot="${slot}"]`), slot).toHaveAttribute('data-ready', 'false');
  await up();
}

test('the select keeps the setting into a 3v3 with both realistic champions', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems } = watchProblems(page);
  const files = await observe(page);
  await page.goto('/?graphics=realistic');
  await page.locator('[data-select] [data-champion="quillon"]').click();
  await page.locator('[data-select] [data-team-size="3"]').click();
  await page.locator('[data-action="start"]').click();
  const canvas = page.locator('canvas[data-phase="round"]');
  await canvas.waitFor();

  expect(new URL(page.url()).searchParams.get('graphics')).toBe('realistic');
  expect(await canvas.getAttribute('data-realistic')).toBe(BOTH);
  expect(await canvas.getAttribute('data-hargrim-views')).toBe('2');
  expect(await skins(page)).toEqual([4, 4]);
  // Once each, and no classic model for either of the two.
  expect(files.filter((file) => /(hargrim|quillon)\.(glb|json)$/.test(file)).sort()).toEqual(ASSETS);
  // The menu's and the result panel's links are built at the start and keep the setting.
  const links = await page.locator('[data-menu] a[href], [data-result] a[href]').evaluateAll((all) => all.map((a) => a.getAttribute('href')!));
  expect(links.length).toBeGreaterThan(10);
  for (const link of links) expect(new URLSearchParams(link).get('graphics'), link).toBe('realistic');

  const start = await canvas.getAttribute('data-p0x');
  await page.keyboard.down('KeyD');
  await expect(canvas).not.toHaveAttribute('data-p0x', start!);
  await page.keyboard.up('KeyD');
  await page.mouse.move(450, 180);
  await cast(page, 'M1', () => page.mouse.down(), () => page.mouse.up());
  await cast(page, 'M2', () => page.mouse.down({ button: 'right' }), () => page.mouse.up({ button: 'right' }));
  for (const [slot, key] of [['SPACE', 'Space'], ['Q', 'KeyQ'], ['E', 'KeyE'], ['R', 'KeyR']] as const) {
    await cast(page, slot, () => page.keyboard.down(key), () => page.keyboard.up(key));
  }
  // F needs a full ultimate meter, which the first seconds of a round do not give: the press alone.
  await page.keyboard.press('KeyF');
  const tick = Number(await canvas.getAttribute('data-tick'));
  // The match goes on. A busy machine renders this 3v3 in software at 12 ticks a second, so the default 5 s are too short.
  await expect
    .poll(async () => Number(await page.locator('canvas').getAttribute('data-tick')), { timeout: 60_000 })
    .toBeGreaterThan(tick + 60);
  expect(problems).toEqual([]);
});

const BROKEN = [
  { name: "Quillon's GLB malformed", files: ['quillon.glb'], realistic: '1:hargrim 3:hargrim' },
  { name: "Hargrim's manifest missing", files: ['hargrim.json'], realistic: '0:quillon 4:quillon' },
  { name: 'both broken', files: ['quillon.glb', 'hargrim.json'], realistic: null },
] as const;

for (const broken of BROKEN) {
  test(`${broken.name} costs only that champion its realistic look`, async ({ page }) => {
    test.setTimeout(TEST_TIMEOUT_MS);
    const { problems } = watchProblems(page);
    const files = await observe(page);
    for (const file of broken.files) {
      await page.route(`**/realistic/*/${file}`, (route) =>
        route.fulfill(file.endsWith('.json') ? { status: 404 } : { body: 'invalid' }),
      );
    }
    // Without the fog, so that every champion's bar is drawn and placed.
    await page.goto(MATCH + FOG_OFF);
    const canvas = page.locator('canvas[data-phase="round"]');
    await canvas.waitFor();
    expect(await canvas.getAttribute('data-realistic')).toBe(broken.realistic);
    // A champion whose asset fell back keeps the classic bar.
    await expectBars(page, broken.realistic);
    const count = broken.realistic?.split(' ').length ?? 0;
    expect(await skins(page)).toEqual([count, count]);
    // The broken champion, and only it, is drawn from its classic model.
    for (const id of ['hargrim', 'quillon']) {
      const classic = files.includes(`/models/champions/${id}.glb`);
      expect(classic, id).toBe(broken.files.some((file) => file.startsWith(id)));
    }
    // Chromium reports the 404 itself; nothing else may.
    expect(problems.filter((problem) => !problem.includes('status of 404'))).toEqual([]);
  });
}

test('a mixed match shows the realistic and the classic bar at their own places', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems } = watchProblems(page);
  await observe(page);
  await page.goto(`/?hargrim=realistic&champion=quillon&teamsize=3${FOG_OFF}`);
  const canvas = page.locator('canvas[data-phase="round"]');
  await canvas.waitFor();
  expect(await canvas.getAttribute('data-realistic')).toBe('1:hargrim 3:hargrim');
  await expectBars(page, '1:hargrim 3:hargrim');
  expect(problems).toEqual([]);
});

test("a realistic Quillon's M1 flashes at the release and the flash ends", async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems } = watchProblems(page);
  await observe(page);
  // A flash lasts 8 ticks, which a poll can miss: every value the hook takes is recorded in the page.
  await page.addInitScript(() => {
    const seen: string[] = [];
    Object.assign(window, { flashesSeen: seen });
    new MutationObserver((records) => {
      for (const record of records) seen.push((record.target as HTMLElement).getAttribute('data-flashes')!);
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-flashes'] });
  });
  const seen = () => page.evaluate(() => (window as unknown as { flashesSeen: string[] }).flashesSeen.join(''));
  await page.goto('/?scene=sandbox&champion=quillon&graphics=realistic');
  await page.locator('canvas[data-phase="round"]').waitFor();
  await page.mouse.move(450, 180);
  await page.mouse.down();
  await expect.poll(seen, { timeout: 60_000 }).toContain('1');
  await page.mouse.up();
  await expect.poll(seen, { timeout: 60_000 }).toMatch(/1.*0$/);
  expect(problems).toEqual([]);
});

test('the default address downloads nothing realistic', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems } = watchProblems(page);
  const files = await observe(page);
  await page.goto('/');
  await page.locator('[data-action="start"]').click();
  const canvas = page.locator('canvas[data-phase="round"]');
  await canvas.waitFor();
  expect(await canvas.getAttribute('data-realistic')).toBeNull();
  expect(files.filter((file) => file.startsWith('/realistic/'))).toEqual([]);
  expect(files).toContain('/models/champions/hargrim.glb');
  expect(problems).toEqual([]);
});
