import { readFile } from 'node:fs/promises';
import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test, type Page } from '@playwright/test';
import { Quaternion, type MeshStandardMaterial, type Object3D, type PerspectiveCamera, type Scene, type SkinnedMesh, type Sprite } from 'three';
import { Rig, type Manifest, type Pose } from '../packages/client/src/realistic/rig';
import { parseWithoutImages } from '../packages/client/src/realistic/test-asset';
import { FOG_OFF, orFail, readKit, watchProblems } from './support';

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
      expect(problems).toEqual([]);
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

const STEPPED_TIMEOUT_MS = 420_000;
const PAUSE_AT_MS = 60_000;

/** `observe`, and the camera of the match, which the aim needs, with the GPU left out of every frame. */
async function open(page: Page, address: string): Promise<{ failed: Promise<never> }> {
  const { failed } = watchProblems(page);
  await observe(page);
  await page.addInitScript(() => {
    const w = window as unknown as { __THREE_DEVTOOLS__: EventTarget; observedCamera?: unknown };
    w.__THREE_DEVTOOLS__.addEventListener('observe', (event) => {
      const renderer = (event as CustomEvent<{ isWebGLRenderer?: boolean; render(s: unknown, c: unknown): void }>).detail;
      if (!renderer.isWebGLRenderer) return;
      renderer.render = (scene, camera) => {
        w.observedCamera = camera;
        (scene as { updateMatrixWorld(): void }).updateMatrixWorld();
        (camera as { updateMatrixWorld(): void }).updateMatrixWorld();
      };
    });
  });
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(PAUSE_AT_MS);
  await page.goto(address);
  await orFail(page.waitForSelector('canvas[data-arena][data-tick]', { timeout: 120_000 }), failed);
  return { failed };
}

/** Runs `count` frames, one sim tick apart. */
const frames = (page: Page, count = 1) =>
  page.evaluate((n) => (window as unknown as { __runProbeFrames: (frames: number) => void }).__runProbeFrames(n), count);

const hooks = (page: Page) => page.locator('canvas').evaluate((c) => ({ ...(c as HTMLElement).dataset }) as Record<string, string | undefined>);
const tickOf = async (page: Page) => Number((await hooks(page))['tick']);

async function framesUntil(page: Page, label: string, budget: number, done: () => Promise<boolean>, step = 1): Promise<void> {
  for (let run = 0; !(await done()); run += step) {
    expect(run, label).toBeLessThan(budget);
    await frames(page, step);
  }
}

const toRound = (page: Page) => framesUntil(page, 'the round', 400, async () => (await hooks(page))['phase'] === 'round', 10);

interface Drawn {
  visible: boolean;
  /** The view's place, in sim metres. */
  x: number;
  y: number;
  /** The local pose of every joint of the realistic skin, by name; empty for a classic champion. */
  joints: Record<string, number[]>;
}

/** What the last draw left in champion `id`'s view. */
const drawn = (page: Page, id: number): Promise<Drawn> =>
  page.evaluate((index) => {
    for (const scene of (window as unknown as { observedScenes: Scene[] }).observedScenes) {
      const view = scene.children.find((child) => child.name === 'Champions')?.children[index];
      if (!view) continue;
      // By the canvas hook, since a hit flash swaps the material of the skin.
      const realistic = (document.querySelector('canvas')!.dataset['realistic'] ?? '').split(' ').some((entry) => Number(entry.split(':')[0]) === index && entry !== '');
      const joints: Record<string, number[]> = {};
      if (realistic) {
        view.traverse((object) => {
          if ((object as { isBone?: boolean }).isBone) joints[object.name] = [...object.quaternion.toArray(), ...object.position.toArray()];
        });
      }
      return { visible: view.visible, x: view.position.x, y: -view.position.z, joints };
    }
    throw new Error('no champions');
  }, id);

async function exportOf(id: string): Promise<Rig> {
  const base = new URL(`../assets/realistic/${id}/`, import.meta.url);
  const manifest = JSON.parse(await readFile(new URL(`${id}.json`, base), 'utf8')) as Manifest;
  return new Rig(await parseWithoutImages(await readFile(new URL(`${id}.glb`, base))), manifest);
}

function poseOf(rig: Rig, joints: Drawn['joints']): Pose {
  const pose = rig.pose();
  rig.bones.forEach((bone, j) => {
    const value = joints[bone.name];
    if (!value) throw new Error(`the drawn skin has no ${bone.name}`);
    pose.q.set(value.slice(0, 4), 4 * j);
    pose.p.set(value.slice(4), 3 * j);
  });
  return pose;
}

/** The joints a test compares: the upper body without the left arm, which the constraint moves off the clip. */
const upperRight = (rig: Rig) => rig.manifest.upper_body_mask.filter((name) => !/L$|_L|handL/.test(name));

/** The largest model-space angle, in degrees, between two poses over the named joints. */
function off(rig: Rig, a: Pose, b: Pose, joints: readonly string[]): number {
  const first = new Quaternion(),
    second = new Quaternion();
  let worst = 0;
  for (const name of joints) {
    const j = rig.index[name]!;
    worst = Math.max(worst, rig.modelQ(a, j, first).angleTo(rig.modelQ(b, j, second)));
  }
  return (worst * 180) / Math.PI;
}

/** How far a pose is from a clip somewhere within a tick of `tick`, over the named joints. */
function fromClip(rig: Rig, pose: Pose, clip: string, tick: number, joints = upperRight(rig)): number {
  const sample = rig.pose();
  let best = Infinity;
  for (let step = 0; step <= 100; step++) best = Math.min(best, off(rig, pose, rig.sample(clip, (tick + step / 100) / 60, sample), joints));
  return best;
}

const QUILLON_CLIPS = ['RodBolt', 'BindShot', 'BindShotHeavy', 'Skip', 'SnareOrb', 'Lance', 'LanceFast', 'HushWard', 'Sunspear'];

const energy = (page: Page) =>
  page.locator('[data-hud="energy-bar"] [data-part="fill"]').evaluate((fill) => Math.round(100 * Number(/scaleX\(([\d.]+)\)/.exec((fill as HTMLElement).style.transform)?.[1] ?? 0)));

/** Points the mouse at a ground point. */
async function aimAt(page: Page, x: number, y: number): Promise<void> {
  const [px, py] = await page.evaluate(
    ([gx, gy]) => {
      const camera = (window as unknown as { observedCamera: PerspectiveCamera }).observedCamera;
      const point = camera.position.clone().set(gx!, 0, -gy!).project(camera);
      return [((point.x + 1) * innerWidth) / 2, ((1 - point.y) * innerHeight) / 2];
    },
    [x, y],
  );
  await page.mouse.move(px!, py!);
}

/** Walks with one key until the local champion passes a coordinate, in centimetres. */
async function walkTo(page: Page, key: string, hook: 'p0x' | 'p0y', done: (cm: number) => boolean): Promise<void> {
  await page.keyboard.down(key);
  await framesUntil(page, `walking ${key}`, 600, async () => done(Number((await hooks(page))[hook])), 2);
  await page.keyboard.up(key);
  await frames(page);
}

/**
 * Fires everything at the nearest living enemy until the energy reaches `wanted`. It walks towards an enemy that is
 * out of the bolts' range.
 */
async function gainEnergy(page: Page, wanted: number): Promise<void> {
  const held = ['KeyQ', 'KeyE'];
  let walking: string | null = null;
  await page.mouse.down();
  await page.mouse.down({ button: 'right' });
  for (const key of held) await page.keyboard.down(key);
  for (let run = 0; (await energy(page)) < wanted; run += 6) {
    expect(run, `energy ${wanted}, at ${await energy(page)}`).toBeLessThan(6000);
    const h = await hooks(page);
    const me = { x: Number(h['p0x']) / 100, y: Number(h['p0y']) / 100 };
    const enemies = [];
    for (const id of [2, 3]) if (h[`bar${id}`] !== 'x') enemies.push(await drawn(page, id));
    const target = enemies.sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
    let next: string | null = null;
    if (target) {
      await aimAt(page, target.x, target.y);
      if (Math.hypot(target.x - me.x, target.y - me.y) > 9) next = target.x > me.x ? 'KeyD' : 'KeyA';
    }
    if (next !== walking) {
      if (walking) await page.keyboard.up(walking);
      if (next) await page.keyboard.down(next);
      walking = next;
    }
    await frames(page, 6);
  }
  if (walking) await page.keyboard.up(walking);
  for (const key of held) await page.keyboard.up(key);
  await page.mouse.up({ button: 'right' });
  await page.mouse.up();
}

test('every cast of a realistic Quillon plays its clip and flashes on its release tick, EX and Sunspear included', async ({ page }) => {
  test.setTimeout(STEPPED_TIMEOUT_MS);
  const { problems } = watchProblems(page);
  await open(page, `/?scene=sandbox&champion=quillon&graphics=realistic&zoom=1${FOG_OFF}`);
  const rig = await exportOf('quillon');
  const kit = readKit('quillon');
  await toRound(page);
  const seen: string[] = [];

  /** Presses one cast, standing, and reads the skeleton on its release tick. */
  async function release(slot: 'M1' | 'M2' | 'SPACE' | 'Q' | 'E' | 'R' | 'F', ex: boolean, clip: string): Promise<void> {
    const icon = page.locator(`[data-slot="${slot}"]`);
    // Past the clip before, and past the cooldown.
    await frames(page, 90);
    await framesUntil(page, `${clip} ready`, 900, async () => (await icon.getAttribute('data-ready')) === 'true', 10);
    const key = { SPACE: 'Space', Q: 'KeyQ', E: 'KeyE', R: 'KeyR', F: 'KeyF' }[slot as 'Q'];
    const button = slot === 'M2' ? ('right' as const) : ('left' as const);
    if (ex) await page.keyboard.down('ShiftLeft');
    await (key ? page.keyboard.down(key) : page.mouse.down({ button }));
    await framesUntil(page, `${clip} starts`, 10, async () => (await icon.getAttribute('data-ready')) === 'false');
    const start = await tickOf(page);
    await (key ? page.keyboard.up(key) : page.mouse.up({ button }));
    if (ex) await page.keyboard.up('ShiftLeft');
    const windup = ex ? kit.slots[slot].ex!.windupTicks : kit.slots[slot].windupTicks;
    // A cast without a windup fires at once and its clip fades in from the guard: read it once it is in.
    const at = windup || 8;
    let flashed = (await hooks(page))['flashes'] === '1';
    if (windup > 0) {
      expect(flashed, `${clip} flashes before its release`).toBe(false);
      await frames(page, at - 1);
      expect((await hooks(page))['flashes'] ?? '0', `${clip} flashes before its release`).toBe('0');
      await frames(page);
      flashed = (await hooks(page))['flashes'] === '1';
    } else await frames(page, at);
    expect((await tickOf(page)) - start).toBe(at);
    expect(flashed, `${clip} flash`).toBe(clip !== 'Skip' && clip !== 'HushWard');
    const pose = poseOf(rig, (await drawn(page, 0)).joints);
    const distances = QUILLON_CLIPS.map((name) => [name, fromClip(rig, pose, name, at)] as const);
    const own = distances.find(([name]) => name === clip)![1];
    const other = Math.min(...distances.filter(([name]) => name !== clip).map(([, value]) => value));
    seen.push(`${clip} tick ${at}: ${own.toFixed(2)} deg, next clip ${other.toFixed(1)} deg`);
    expect(own, `${clip} at tick ${at}`).toBeLessThan(0.5);
    expect(other, `${clip} against the next nearest clip`).toBeGreaterThan(2);
  }

  // Within range of Lumeth, who stands at (12, 2), on the open row.
  await walkTo(page, 'KeyD', 'p0x', (cm) => cm >= -200);
  await aimAt(page, 12, 2);
  await release('M1', false, 'RodBolt');
  await release('M2', false, 'BindShot');
  await release('Q', false, 'SnareOrb');
  await release('E', false, 'Lance');
  await release('R', false, 'HushWard');
  await release('SPACE', false, 'Skip');
  await gainEnergy(page, 50);
  await aimAt(page, 12, 2);
  await release('M2', true, 'BindShotHeavy');
  await release('E', true, 'LanceFast');
  await gainEnergy(page, 100);
  await expect(page.locator('[data-mark="ultimate"]')).toHaveAttribute('data-ready', 'true');
  await aimAt(page, 12, 2);
  await release('F', false, 'Sunspear');
  console.log(seen.join('; '));
  expect(seen).toHaveLength(QUILLON_CLIPS.length);
  expect(problems).toEqual([]);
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
  expect((await hooks(page))['realistic']).toBe(BOTH);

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
  // Two champions: a geometry, a material and three maps each. Four clones: a skeleton each.
  const all = (times: number) =>
    ['geometry', 'geometry', 'material', 'material', ...Array<string>(6).fill('texture'), ...Array<string>(4).fill('skeleton')]
      .map((kind) => `${kind} ${times}`)
      .sort();
  expect(released.kept).toEqual(all(0));
  expect(released.gone).toEqual(all(1));
  expect(problems).toEqual([]);
});
