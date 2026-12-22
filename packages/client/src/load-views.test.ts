import { readFile } from 'node:fs/promises';
import { Group, SkinnedMesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it, vi } from 'vitest';
import { loadViews } from './load-views';
import { opensSelect } from './launch';
import type { RealisticAsset } from './realistic/load';
import type { RealisticMotion } from './realistic/motion';
import type { RealisticProfile } from './realistic/profile';
import { HARGRIM } from './realistic/profile-hargrim';

const OTHER: RealisticProfile = { ...HARGRIM, id: 'quillon' };

const classic = () =>
  vi.fn(async (url: string) => {
    const bytes = await readFile(new URL('../../../assets/' + url, import.meta.url));
    return new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  });

const fake = (id: string): RealisticAsset => ({
  id,
  clone: () => ({ id, root: new Group(), mesh: new SkinnedMesh(), motion: {} as RealisticMotion }),
  dispose: vi.fn(),
});

it('starts the match from the opt-in address', () => {
  expect(opensSelect('?hargrim=realistic', [])).toBe(false);
});

it.each(['classic', 'failed', 'realistic'])('binds duplicate %s slots with one asset request', async (mode) => {
  const load = classic();
  const optional = vi.fn(async (profile: RealisticProfile) => (mode === 'failed' ? undefined : fake(profile.id)));
  const views = await loadViews('arena01', ['hargrim', 'hargrim'], mode === 'classic' ? [] : [HARGRIM], load, optional);
  expect(optional.mock.calls.length).toBe(mode === 'classic' ? 0 : 1);
  expect(load.mock.calls.length).toBe(mode === 'realistic' ? 1 : 2);
  expect(views.champions[0]).not.toBe(views.champions[1]);
  expect(views.rigs[0] === null).toBe(mode === 'realistic');
  expect(views.realistic?.size ?? 0).toBe(mode === 'realistic' ? 2 : 0);
  expect(views.dispose === undefined).toBe(mode !== 'realistic');
});

it('keeps one champion realistic when the other fails, and gives the failed one its classic model', async () => {
  const load = classic();
  const views = await loadViews('arena01', ['quillon', 'hargrim'], [HARGRIM, OTHER], load, async (profile) =>
    profile.id === 'quillon' ? undefined : fake(profile.id),
  );
  expect([...views.realistic!].map(([id, rig]) => [id, rig.id])).toEqual([[1, 'hargrim']]);
  expect(views.rigs[0]).not.toBeNull();
  expect(views.rigs[1]).toBeNull();
  expect(load.mock.calls.map(([url]) => url).filter((url) => url.includes('champions'))).toEqual([
    'models/champions/quillon.glb',
  ]);
});

it('releases every realistic asset once when a classic model fails to load', async () => {
  const assets = [fake('hargrim'), fake('quillon')];
  const load = classic();
  const failing = vi.fn(async (url: string) => {
    if (url.includes('champions')) throw new Error('no classic model');
    return load(url);
  });
  await expect(
    loadViews('arena01', ['hargrim', 'quillon', 'lumeth'], [HARGRIM, OTHER], failing, async (profile) =>
      assets.find((asset) => asset.id === profile.id),
    ),
  ).rejects.toThrow('no classic model');
  for (const asset of assets) expect(asset.dispose).toHaveBeenCalledTimes(1);
});

it('requests the realistic assets together', async () => {
  const started: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const done = loadViews('arena01', ['hargrim', 'quillon'], [HARGRIM, OTHER], classic(), async (profile) => {
    started.push(profile.id);
    await gate;
    return fake(profile.id);
  });
  await Promise.resolve();
  expect(started).toEqual(['hargrim', 'quillon']);
  release();
  await done;
});
