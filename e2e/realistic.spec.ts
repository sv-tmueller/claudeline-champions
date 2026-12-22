import { expect, test, type Page } from '@playwright/test';
import type { MeshStandardMaterial, Scene, SkinnedMesh } from 'three';
import { watchProblems } from './support';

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
    await page.goto(MATCH);
    const canvas = page.locator('canvas[data-phase="round"]');
    await canvas.waitFor();
    expect(await canvas.getAttribute('data-realistic')).toBe(broken.realistic);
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
