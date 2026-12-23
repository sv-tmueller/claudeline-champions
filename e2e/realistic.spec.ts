import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test, type Page } from '@playwright/test';
import type { MeshStandardMaterial, Object3D, Scene, SkinnedMesh, Sprite } from 'three';
import type { Rig, Pose } from '../packages/client/src/realistic/rig';
import {
  STEPPED_TIMEOUT_MS,
  aimAt,
  drawn,
  exportOf,
  frames,
  framesUntil,
  fromClip,
  hooks,
  observe,
  off,
  open,
  poseOf,
  releasesEveryCast,
  toRound,
  walkTo,
  type CastingChampion,
} from './realistic-support';
import { FOG_OFF, watchProblems } from './support';

// `?graphics=realistic`: every finished realistic champion of the match, kept through the select, and a fallback per
// champion. The 3v3 of the Quillon pick holds two Quillons (0 and 4), two Hargrims (1 and 3) and two Lumeths (2 and 5).
// The tests about a mixed match answer Lumeth's files with a 404, so that she stays classic in them.

const TEST_TIMEOUT_MS = 180_000;
/** The match as players get it. */
const ALL = '0:quillon 1:hargrim 2:lumeth 3:hargrim 4:quillon 5:lumeth';
const ASSETS = ['hargrim', 'lumeth', 'quillon'].flatMap((id) => [`/realistic/${id}/${id}.glb`, `/realistic/${id}/${id}.json`]);
const MATCH = '/?graphics=realistic&champion=quillon&teamsize=3';

const withoutLumeth = (page: Page) => page.route('**/realistic/lumeth/*', (route) => route.fulfill({ status: 404 }));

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

test('the select keeps the setting into a 3v3 with every realistic champion', async ({ page }) => {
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
  expect(await canvas.getAttribute('data-realistic')).toBe(ALL);
  expect(await canvas.getAttribute('data-hargrim-views')).toBe('2');
  expect(await skins(page)).toEqual([6, 6]);
  // Once each, and no classic model for any of the three.
  expect(files.filter((file) => /(hargrim|lumeth|quillon)\.(glb|json)$/.test(file)).sort()).toEqual(ASSETS);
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
    await withoutLumeth(page);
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

for (const stalled of ['answer', 'body'] as const) {
  test(`a Quillon GLB whose ${stalled} stalls costs only her realistic look, and the round starts`, async ({ page }) => {
    test.setTimeout(TEST_TIMEOUT_MS);
    const { problems } = watchProblems(page);
    const files = await observe(page);
    // Her GLB comes from a server that never answers, or that stops after the first bytes of the body.
    const open = new Set<ServerResponse>();
    const server = createServer((_request, response) => {
      open.add(response);
      response.on('close', () => open.delete(response));
      if (stalled === 'body') response.writeHead(200, { 'content-length': 4045456 }).write('glTF');
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const { port } = server.address() as AddressInfo;
      await withoutLumeth(page);
      await page.route('**/realistic/quillon/quillon.glb', (route) => route.continue({ url: `http://127.0.0.1:${port}/` }));
      await page.goto(MATCH + FOG_OFF);
      await expect.poll(() => open.size).toBe(1);
      const canvas = page.locator('canvas[data-phase="round"]');
      // The limit is 20 s; the rest is for a busy machine.
      await canvas.waitFor({ timeout: 60_000 });
      expect(open.size, 'the stalled request is closed').toBe(0);
      expect(await canvas.getAttribute('data-realistic')).toBe('1:hargrim 3:hargrim');
      await expectBars(page, '1:hargrim 3:hargrim');
      expect(files).toContain('/models/champions/quillon.glb');
      expect(files).not.toContain('/models/champions/hargrim.glb');
      const tick = Number(await canvas.getAttribute('data-tick'));
      await expect.poll(async () => Number(await page.locator('canvas').getAttribute('data-tick')), { timeout: 60_000 }).toBeGreaterThan(tick);
      expect(problems.filter((problem) => !problem.includes('status of 404'))).toEqual([]);
    } finally {
      server.closeAllConnections();
      server.close();
    }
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

// The tests below play tick by tick: the clock is paused before the page loads, so the sim moves only when the dev
// hook runs a frame, and the same input gives the same match. Nothing is drawn while they step, except when a test
// reads what a draw writes to the GPU, which none does.

const QUILLON: CastingChampion = {
  id: 'quillon',
  casts: [['M1', 'RodBolt'], ['M2', 'BindShot'], ['Q', 'SnareOrb'], ['E', 'Lance'], ['R', 'HushWard'], ['SPACE', 'Skip']],
  ex: [['M2', 'BindShotHeavy'], ['E', 'LanceFast']],
  ultimate: 'Sunspear',
  flashless: ['Skip', 'HushWard'],
};

test('every cast of a realistic Quillon plays its clip and flashes on its release tick, EX and Sunspear included', async ({ page }) => {
  test.setTimeout(STEPPED_TIMEOUT_MS);
  await releasesEveryCast(page, QUILLON);
});

test('Skip puts the view where the simulation is from the next tick on, with no root motion', async ({ page }) => {
  test.setTimeout(STEPPED_TIMEOUT_MS);
  const { problems } = watchProblems(page);
  await open(page, `/?scene=sandbox&champion=quillon&graphics=realistic&zoom=1${FOG_OFF}`);
  const rig = await exportOf('quillon');
  await toRound(page);
  // South of the low wall at y = 5, which reaches from -7.5 to -4.5 and from y = 4.5 to 5.5. A skip crosses only what
  // does not block sight, so this is a wall it can cross.
  await walkTo(page, 'KeyW', 'p0y', (cm) => cm >= 320);
  await walkTo(page, 'KeyD', 'p0x', (cm) => cm >= -600);
  const place = async () => {
    const h = await hooks(page);
    return { x: Number(h['p0x']) / 100, y: Number(h['p0y']) / 100 };
  };
  const from = await place();
  await aimAt(page, from.x, from.y + 8);
  await frames(page);
  await page.keyboard.down('Space');
  const icon = page.locator('[data-slot="SPACE"]');
  await framesUntil(page, 'the skip', 10, async () => (await icon.getAttribute('data-ready')) === 'false');
  await page.keyboard.up('Space');
  const to = await place();
  expect(to.y - from.y, 'she skipped the wall').toBeGreaterThan(3);
  expect(from.y).toBeLessThan(4.5);
  expect(to.y).toBeGreaterThan(5.5);
  const root = rig.index.root!;
  const rest = [...rig.restQ.slice(4 * root, 4 * root + 4), ...rig.restP.slice(3 * root, 3 * root + 3)];
  // Whole ticks only. Between two ticks the shared interpolation still draws her on the way, as it does a classic
  // champion: docs/realistic-roster-playtest.md.
  for (let tick = 1; tick <= 30; tick++) {
    await frames(page);
    const view = await drawn(page, 0);
    expect(Math.hypot(view.x - to.x, view.y - to.y), `tick ${tick}`).toBeLessThan(0.01);
    const moved = view.joints['root']!.map((value, i) => Math.abs(value - rest[i]!));
    expect(Math.max(...moved), `the root at tick ${tick}`).toBeLessThan(1e-9);
  }
  expect(problems).toEqual([]);
});

test('in 3v3 two Quillons pose apart, the dead hold their last pose and the next round starts in guard', async ({ page }) => {
  test.setTimeout(STEPPED_TIMEOUT_MS);
  const { problems } = watchProblems(page);
  await open(page, `/?champion=quillon&teamsize=3&graphics=realistic&zoom=1${FOG_OFF}`);
  const rigs = { quillon: await exportOf('quillon'), hargrim: await exportOf('hargrim') };
  const champions = [
    [0, 'quillon'],
    [1, 'hargrim'],
    [3, 'hargrim'],
    [4, 'quillon'],
  ] as const;
  await toRound(page);
  expect((await hooks(page))['realistic']).toBe(ALL);

  // Two clones of one champion at the same time: the human casts Lance, the other Quillon is far away.
  await page.keyboard.down('KeyE');
  const icon = page.locator('[data-slot="E"]');
  await framesUntil(page, 'Lance', 10, async () => (await icon.getAttribute('data-ready')) === 'false');
  await page.keyboard.up('KeyE');
  await frames(page, 30);
  const [mine, hers] = [await drawn(page, 0), await drawn(page, 4)].map((view) => poseOf(rigs.quillon, view.joints));
  expect(fromClip(rigs.quillon, mine!, 'Lance', 30)).toBeLessThan(0.5);
  expect(fromClip(rigs.quillon, hers!, 'Lance', 30)).toBeGreaterThan(20);

  // The human then stands still and the bots play the round out.
  const dead = new Map<number, number>();
  const last = new Map<number, Pose>();
  const full = (rig: Rig) => rig.bones.map((bone) => bone.name).filter((name) => !/L$|_L|handL/.test(name));
  for (;;) {
    const h = await hooks(page);
    if (h['round'] !== '1') break;
    const tick = Number(h['tick']);
    for (const [id, champion] of champions) {
      if (h[`bar${id}`] !== 'x') continue;
      if (!dead.has(id)) dead.set(id, tick);
      // Once the death clip has played out, the pose is its last frame, and stays.
      if (tick - dead.get(id)! < 90) continue;
      const rig = rigs[champion];
      const pose = poseOf(rig, (await drawn(page, id)).joints);
      const before = last.get(id);
      if (before) expect(off(rig, pose, before, full(rig)), `${id} holds`).toBeLessThan(0.001);
      else {
        const clip = rig.clips.Death!.duration;
        expect(off(rig, pose, rig.sample('Death', clip, rig.pose()), full(rig)), `${id} lies as Death ends`).toBeLessThan(0.5);
        last.set(id, pose);
      }
    }
    expect(tick, 'the round ends').toBeLessThan(20_000);
    await frames(page, h['phase'] === 'round' ? 10 : 1);
  }
  const lay = [...last.keys()].map((id) => champions.find(([other]) => other === id)![1]);
  expect(new Set(lay), 'a Quillon and a Hargrim died').toEqual(new Set(['quillon', 'hargrim']));
  console.log(`held the last death pose: ${[...last.keys()].join(' ')}`);

  // The first frame of round 2: everyone stands in guard again.
  for (const [id, champion] of champions) {
    const rig = rigs[champion];
    const pose = poseOf(rig, (await drawn(page, id)).joints);
    expect(fromClip(rig, pose, 'Guard', 0, full(rig)), `${id} in guard`).toBeLessThan(0.5);
    expect((await hooks(page))[`bar${id}`]).toBe('100');
  }
  expect(problems).toEqual([]);
});

test('an unseen realistic enemy has no view or bar, and its pose keeps moving until it is seen again', async ({ page }) => {
  test.setTimeout(STEPPED_TIMEOUT_MS);
  const { problems } = watchProblems(page);
  await open(page, '/?champion=quillon&teamsize=3&graphics=realistic&zoom=1');
  await toRound(page);
  const enemies = [3, 4] as const;
  const state = enemies.map((id) => ({ id, seen: true, hidden: 0, returned: 0, moved: 0, joints: '' }));
  const done = () => state.every((enemy) => enemy.hidden > 0 && enemy.returned > 0 && enemy.moved > 0);
  for (let run = 0; run < 12_000 && !done(); run += 5) {
    await frames(page, 5);
    const h = await hooks(page);
    const drawnIds = (h['seen'] ?? '').split(',').map(Number);
    for (const enemy of state) {
      const view = await drawn(page, enemy.id);
      const seen = drawnIds.includes(enemy.id);
      const joints = JSON.stringify(view.joints);
      expect(view.visible, `view ${enemy.id}`).toBe(seen);
      if (!seen) {
        expect(h[`bar${enemy.id}`], `bar ${enemy.id}`).toBe('x');
        enemy.hidden++;
        if (!enemy.seen && joints !== enemy.joints) enemy.moved++;
      } else if (h[`bar${enemy.id}`] !== 'x') {
        if (!enemy.seen) {
          enemy.returned++;
          // Back in sight with the pose of now, not the one it left with.
          expect(joints, `pose ${enemy.id}`).not.toBe(enemy.joints);
        }
      }
      enemy.seen = seen;
      enemy.joints = joints;
    }
  }
  console.log(`unseen enemies: ${state.map((e) => `${e.id} hidden ${e.hidden}, came back ${e.returned}, moved while hidden ${e.moved}`).join('; ')}`);
  expect(done()).toBe(true);
  expect(problems).toEqual([]);
});

test('leaving the page releases every realistic geometry, material, texture and skeleton once', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems } = watchProblems(page);
  await observe(page);
  await page.goto(MATCH);
  await page.locator('canvas[data-phase="round"]').waitFor({ timeout: 120_000 });
  const released = await page.evaluate(() => {
    const counts = new Map<{ dispose(): void }, [string, number]>();
    const watch = (kind: string, part: { dispose(): void }) => {
      if (counts.has(part)) return;
      const entry: [string, number] = [kind, 0];
      counts.set(part, entry);
      const dispose = part.dispose.bind(part);
      part.dispose = () => {
        entry[1]++;
        dispose();
      };
    };
    for (const scene of (window as unknown as { observedScenes: Scene[] }).observedScenes) {
      scene.traverse((object) => {
        const mesh = object as SkinnedMesh;
        const material = mesh.material as MeshStandardMaterial | undefined;
        if (!mesh.isSkinnedMesh || !material?.normalMap) return;
        watch('geometry', mesh.geometry);
        watch('material', material);
        for (const value of Object.values(material)) if (value && (value as { isTexture?: boolean }).isTexture) watch('texture', value);
        watch('skeleton', mesh.skeleton);
      });
    }
    const hide = (persisted: boolean) => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted }));
    const read = () => [...counts.values()].map(([kind, times]) => `${kind} ${times}`).sort();
    // A page kept in the back/forward cache keeps its assets.
    hide(true);
    const kept = read();
    hide(false);
    hide(false);
    return { kept, gone: read() };
  });
  // Three champions: a geometry, a material and three maps each. Six clones: a skeleton each.
  const all = (times: number) =>
    [...Array<string>(3).fill('geometry'), ...Array<string>(3).fill('material'), ...Array<string>(9).fill('texture'), ...Array<string>(6).fill('skeleton')]
      .map((kind) => `${kind} ${times}`)
      .sort();
  expect(released.kept).toEqual(all(0));
  expect(released.gone).toEqual(all(1));
  expect(problems).toEqual([]);
});
