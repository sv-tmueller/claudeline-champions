import { readFile } from 'node:fs/promises';
import { AnimationClip, Bone, Group, MeshStandardMaterial, Skeleton, SkinnedMesh, Texture } from 'three';
import { expect, it, vi } from 'vitest';
import { loadHargrim, wantsHargrim } from './hargrim-view';

it('requires an offline opt-in and a Hargrim slot', () => {
  expect(wantsHargrim('?hargrim=realistic', false, ['hargrim', 'hargrim'])).toBe(true);
  expect(wantsHargrim('?hargrim=realistic', true, ['hargrim'])).toBe(false);
  expect(wantsHargrim('', false, ['hargrim'])).toBe(false);
  expect(wantsHargrim('?hargrim=realistic', false, ['ysmeer'])).toBe(false);
});

it('loads the pinned pair once and gives duplicate slots independent bones', async () => {
  const read = vi.fn(async (url: string) => {
    const bytes = await readFile(new URL('../../../assets/' + url, import.meta.url));
    return Uint8Array.from(bytes).buffer;
  });
  const scene = new Group();
  const bone = new Bone();
  const material = new MeshStandardMaterial({ map: new Texture(), normalMap: new Texture(), roughnessMap: new Texture() });
  const mesh = new SkinnedMesh(undefined, material);
  mesh.add(bone);
  mesh.bind(new Skeleton([bone]));
  scene.add(mesh);
  const dispose = vi.spyOn(material, 'dispose');
  const parsed = { scene, animations: [new AnimationClip('Guard', 2.4, [])] };
  const asset = await loadHargrim(read, async () => parsed);
  const first = asset!.clone();
  const next = asset!.clone();
  expect(first.mesh.skeleton.bones[0]).not.toBe(next.mesh.skeleton.bones[0]);
  expect(first.mesh.geometry).toBe(next.mesh.geometry);
  expect(read).toHaveBeenCalledTimes(2);
  asset!.dispose();
  asset!.dispose();
  expect(dispose).toHaveBeenCalledTimes(1);
  material.normalMap = null;
  expect(await loadHargrim(read, async () => parsed)).toBeUndefined();
});

it('falls back before parsing unrecognized assets', async () => {
  const parse = vi.fn();
  expect(await loadHargrim(async () => new ArrayBuffer(16), parse)).toBeUndefined();
  expect(parse).not.toHaveBeenCalled();
});
