// What the specs of the realistic champions share: watching the scene, stepping the match tick by tick and reading the
// drawn skeletons.
import { readFile } from 'node:fs/promises';
import type { Slot } from '@claudeline/sim';
import { expect, type Page } from '@playwright/test';
import { Quaternion, type MeshStandardMaterial, type Object3D, type PerspectiveCamera, type Scene, type SkinnedMesh, type Sprite } from 'three';
import { Rig, type Manifest, type Pose } from '../packages/client/src/realistic/rig';
import { parseWithoutImages } from '../packages/client/src/realistic/test-asset';
import { FOG_OFF, orFail, readKit, watchProblems } from './support';

/** Records the scenes three builds, and every model and manifest asked for. */
export async function observe(page: Page): Promise<string[]> {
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

export const STEPPED_TIMEOUT_MS = 420_000;
export const PAUSE_AT_MS = 60_000;

/** `observe`, and the camera of the match, which the aim needs, with the GPU left out of every frame. */
export async function open(page: Page, address: string): Promise<{ failed: Promise<never> }> {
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
export const frames = (page: Page, count = 1) =>
  page.evaluate((n) => (window as unknown as { __runProbeFrames: (frames: number) => void }).__runProbeFrames(n), count);

export const hooks = (page: Page) => page.locator('canvas').evaluate((c) => ({ ...(c as HTMLElement).dataset }) as Record<string, string | undefined>);
export const tickOf = async (page: Page) => Number((await hooks(page))['tick']);

export async function framesUntil(page: Page, label: string, budget: number, done: () => Promise<boolean>, step = 1): Promise<void> {
  for (let run = 0; !(await done()); run += step) {
    expect(run, label).toBeLessThan(budget);
    await frames(page, step);
  }
}

export const toRound = (page: Page) => framesUntil(page, 'the round', 400, async () => (await hooks(page))['phase'] === 'round', 10);

export interface Drawn {
  visible: boolean;
  /** The view's place, in sim metres. */
  x: number;
  y: number;
  /** The local pose of every joint of the realistic skin, by name; empty for a classic champion. */
  joints: Record<string, number[]>;
}

/** What the last draw left in champion `id`'s view. */
export const drawn = (page: Page, id: number): Promise<Drawn> =>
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

/** The realistic skins in the match, and their root bones: a clone with a skeleton of its own adds one to each. */
export const skins = (page: Page) =>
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

/**
 * A realistic champion's bar is 1.6 m up and 1.4 m north of it (Durnhal's 1.6 m north); a classic one's stays 2.1 m up
 * over it.
 */
export async function expectBars(page: Page, realistic: string | null): Promise<void> {
  const ids = new Map((realistic ?? '').split(' ').filter(Boolean).map((entry) => [Number(entry.split(':')[0]), entry.split(':')[1]!] as const));
  const expected = Array.from({ length: 6 }, (_, id) => (ids.has(id) ? [1.6, ids.get(id) === 'durnhal' ? 1.6 : 1.4, 0] : [2.1, 0, 0]));
  expect(await bars(page)).toEqual(expected);
}

/**
 * How often each geometry, material, texture and skeleton of the realistic skins was released: by a `pagehide` that
 * keeps the page, then by two that leave it.
 */
export const leaving = (page: Page) =>
  page.evaluate(() => {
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

/** What `leaving` reads when each of `champions` exports has a geometry, a material and three maps, each of `clones` a skeleton. */
export const releaseCounts = (champions: number, clones: number, times: number): string[] =>
  [...Array<string>(champions).fill('geometry'), ...Array<string>(champions).fill('material'), ...Array<string>(3 * champions).fill('texture'), ...Array<string>(clones).fill('skeleton')]
    .map((kind) => `${kind} ${times}`)
    .sort();

export async function exportOf(id: string): Promise<Rig> {
  const base = new URL(`../assets/realistic/${id}/`, import.meta.url);
  const manifest = JSON.parse(await readFile(new URL(`${id}.json`, base), 'utf8')) as Manifest;
  return new Rig(await parseWithoutImages(await readFile(new URL(`${id}.glb`, base))), manifest);
}

export function poseOf(rig: Rig, joints: Drawn['joints']): Pose {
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
export const upperRight = (rig: Rig) => rig.manifest.upper_body_mask.filter((name) => !/L$|_L|handL/.test(name));

/** The largest model-space angle, in degrees, between two poses over the named joints. */
export function off(rig: Rig, a: Pose, b: Pose, joints: readonly string[]): number {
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
export function fromClip(rig: Rig, pose: Pose, clip: string, tick: number, joints = upperRight(rig)): number {
  const sample = rig.pose();
  let best = Infinity;
  for (let step = 0; step <= 100; step++) best = Math.min(best, off(rig, pose, rig.sample(clip, (tick + step / 100) / 60, sample), joints));
  return best;
}

export const energy = (page: Page) =>
  page.locator('[data-hud="energy-bar"] [data-part="fill"]').evaluate((fill) => Math.round(100 * Number(/scaleX\(([\d.]+)\)/.exec((fill as HTMLElement).style.transform)?.[1] ?? 0)));

/** Points the mouse at a ground point. */
export async function aimAt(page: Page, x: number, y: number): Promise<void> {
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
export async function walkTo(page: Page, key: string, hook: 'p0x' | 'p0y', done: (cm: number) => boolean): Promise<void> {
  await page.keyboard.down(key);
  await framesUntil(page, `walking ${key}`, 600, async () => done(Number((await hooks(page))[hook])), 2);
  await page.keyboard.up(key);
  await frames(page);
}

/**
 * Fires everything at the nearest living enemy until the energy reaches `wanted`. It walks towards an enemy that is
 * out of the bolts' range, along the row alone, or towards one that is farther than `reach`, for a champion who strikes.
 */
export async function gainEnergy(page: Page, wanted: number, reach?: number): Promise<void> {
  const held = ['KeyQ', 'KeyE'];
  let walking: string[] = [];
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
    const next: string[] = [];
    if (target) {
      await aimAt(page, target.x, target.y);
      if (Math.hypot(target.x - me.x, target.y - me.y) > (reach ?? 9)) {
        if (reach === undefined) next.push(target.x > me.x ? 'KeyD' : 'KeyA');
        else {
          if (Math.abs(target.x - me.x) > 0.5) next.push(target.x > me.x ? 'KeyD' : 'KeyA');
          if (Math.abs(target.y - me.y) > 0.5) next.push(target.y > me.y ? 'KeyW' : 'KeyS');
        }
      }
    }
    for (const key of walking) if (!next.includes(key)) await page.keyboard.up(key);
    for (const key of next) if (!walking.includes(key)) await page.keyboard.down(key);
    walking = next;
    await frames(page, 6);
  }
  for (const key of walking) await page.keyboard.up(key);
  for (const key of held) await page.keyboard.up(key);
  await page.mouse.up({ button: 'right' });
  await page.mouse.up();
}

/** A champion's casts, in the order the sandbox plays them, and the clip of each. */
export interface CastingChampion {
  id: string;
  casts: readonly (readonly [Slot, string])[];
  ex: readonly (readonly [Slot, string])[];
  ultimate: string;
  /** The clips that fire no projectile: they show no flash. */
  flashless: readonly string[];
  /**
   * Cast aiming west, where the row is clear: a dash aimed at the enemy is stopped short, and its clip then jumps to the
   * landing, off the tick this reads.
   */
  westward?: readonly string[];
  /** How near an enemy she has to stand to gain energy, when her bolts do not carry it. */
  reach?: number;
}

/**
 * Plays every cast of a champion in the sandbox, standing, and reads the skeleton on its release tick: it follows the
 * cast's own clip and no other, and the flash shows on that tick for a cast that fires a projectile. One that fires none
 * shows no flash from its start to 8 ticks after its release.
 */
export async function releasesEveryCast(page: Page, champion: CastingChampion): Promise<void> {
  const { problems } = watchProblems(page);
  await open(page, `/?scene=sandbox&champion=${champion.id}&graphics=realistic&zoom=1${FOG_OFF}`);
  const rig = await exportOf(champion.id);
  const kit = readKit(champion.id);
  const clips = [...champion.casts.map(([, clip]) => clip), ...champion.ex.map(([, clip]) => clip), champion.ultimate];
  await toRound(page);
  const seen: string[] = [];

  /** Presses one cast, standing, and reads the skeleton on its release tick. */
  async function release(slot: Slot, ex: boolean, clip: string): Promise<void> {
    const icon = page.locator(`[data-slot="${slot}"]`);
    await aimAt(page, champion.westward?.includes(clip) ? -8 : 12, 2);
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
    const fires = !champion.flashless.includes(clip);
    const dark = async () => expect((await hooks(page))['flashes'] ?? '0', `${clip} flashes`).toBe('0');
    /** `count` frames; a cast that fires nothing is read after every one. */
    const play = async (count: number) => {
      if (fires) return frames(page, count);
      for (let i = 0; i < count; i++) {
        await frames(page);
        await dark();
      }
    };
    let flashed = (await hooks(page))['flashes'] === '1';
    if (!fires) await dark();
    if (windup > 0) {
      expect(flashed, `${clip} flashes before its release`).toBe(false);
      await play(at - 1);
      expect((await hooks(page))['flashes'] ?? '0', `${clip} flashes before its release`).toBe('0');
      await play(1);
      flashed = (await hooks(page))['flashes'] === '1';
    } else await play(at);
    expect((await tickOf(page)) - start).toBe(at);
    expect(flashed, `${clip} flash`).toBe(fires);
    const pose = poseOf(rig, (await drawn(page, 0)).joints);
    const distances = clips.map((name) => [name, fromClip(rig, pose, name, at)] as const);
    const own = distances.find(([name]) => name === clip)![1];
    const other = Math.min(...distances.filter(([name]) => name !== clip).map(([, value]) => value));
    seen.push(`${clip} tick ${at}: ${own.toFixed(2)} deg, next clip ${other.toFixed(1)} deg`);
    expect(own, `${clip} at tick ${at}`).toBeLessThan(0.5);
    expect(other, `${clip} against the next nearest clip`).toBeGreaterThan(2);
    if (!fires) await play(windup + 8 - at);
  }

  // Within range of the enemy who stands at (12, 2), on the open row.
  await walkTo(page, 'KeyD', 'p0x', (cm) => cm >= -200);
  for (const [slot, clip] of champion.casts) await release(slot, false, clip);
  await gainEnergy(page, 50, champion.reach);
  for (const [slot, clip] of champion.ex) await release(slot, true, clip);
  // The fire that fills the meter may win the round, then or once its lingering areas have run, and a new round
  // empties the meter: then once more, against full enemies.
  for (let attempt = 0; attempt < 2; attempt++) {
    await gainEnergy(page, 100, champion.reach);
    await frames(page, 180);
    if ((await hooks(page))['phase'] === 'round') break;
    await toRound(page);
  }
  await expect(page.locator('[data-mark="ultimate"]')).toHaveAttribute('data-ready', 'true');
  await release('F', false, champion.ultimate);
  console.log(seen.join('; '));
  expect(seen).toHaveLength(clips.length);
  expect(problems).toEqual([]);
}
