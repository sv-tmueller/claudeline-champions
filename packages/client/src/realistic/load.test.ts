import { readFile } from 'node:fs/promises';
import { MeshStandardMaterial, SkinnedMesh, Texture } from 'three';
import { expect, it, vi } from 'vitest';
import { loadRealistic } from './load';
import { HARGRIM } from './profile-hargrim';
import { handOnShaft } from './hand-constraint';
import { parseWithoutImages } from './test-asset';

const read = vi.fn(async (url: string) =>
  Uint8Array.from(await readFile(new URL('../../../../assets/' + url, import.meta.url))).buffer,
);

/** The reviewed export with stand-in maps, since Node decodes no images, and a spy on everything it holds. */
async function parsed(change?: (material: MeshStandardMaterial) => void, without?: string) {
  const gltf = await parseWithoutImages(new Uint8Array(await read('realistic/hargrim/hargrim.glb')));
  read.mockClear();
  const mesh = gltf.scene.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh;
  const close = vi.fn();
  const image = { close } as unknown as ImageBitmap;
  const texture = () => new Texture(image);
  const material = new MeshStandardMaterial({ map: texture(), normalMap: texture(), roughnessMap: texture() });
  const textures = [material.map!, material.normalMap!, material.roughnessMap!];
  mesh.material = material;
  change?.(material);
  const kept = [material.map, material.normalMap, material.roughnessMap].filter((t) => t !== null);
  const spies = {
    geometry: vi.spyOn(mesh.geometry, 'dispose'),
    material: vi.spyOn(material, 'dispose'),
    textures: textures.filter((t) => kept.includes(t)).map((t) => vi.spyOn(t, 'dispose')),
    images: close,
  };
  const scene = { scene: gltf.scene, animations: gltf.animations.filter((clip) => clip.name !== without) };
  const released = (times: number) => {
    expect(spies.geometry).toHaveBeenCalledTimes(times);
    expect(spies.material).toHaveBeenCalledTimes(times);
    for (const texture of spies.textures) expect(texture).toHaveBeenCalledTimes(times);
    // The three textures share one stand-in image here.
    expect(spies.images).toHaveBeenCalledTimes(times);
  };
  return { parse: async () => scene, released };
}

it('loads the pinned pair once and gives duplicates their own skeletons over shared resources', async () => {
  const { parse, released } = await parsed();
  const asset = await loadRealistic(HARGRIM, read, parse);
  expect(asset!.id).toBe('hargrim');
  const first = asset!.clone();
  const next = asset!.clone();
  expect(first.id).toBe('hargrim');
  expect(first.mesh.skeleton.bones[0]).not.toBe(next.mesh.skeleton.bones[0]);
  expect(first.mesh.geometry).toBe(next.mesh.geometry);
  expect(first.mesh.material).toBe(next.mesh.material);
  expect(first.mesh.frustumCulled).toBe(false);
  expect(read.mock.calls.map(([url]) => url).sort()).toEqual([
    'realistic/hargrim/hargrim.glb',
    'realistic/hargrim/hargrim.json',
  ]);
  released(0);
  asset!.dispose();
  asset!.dispose();
  released(1);
});

it('gives two clones of one champion their own poses at the same time', async () => {
  const { parse } = await parsed();
  const asset = await loadRealistic(HARGRIM, read, parse);
  const [striking, standing] = [asset!.clone(), asset!.clone()];
  const bones = (rig: typeof striking) => rig.mesh.skeleton.bones.flatMap((bone) => bone.quaternion.toArray() as number[]);
  const draw = (tick: number) => {
    for (const rig of [striking, standing]) {
      rig.motion.advance(tick);
    }
    return [striking, standing].map((rig) => {
      (rig.motion as unknown as { animator: { write(): void } }).animator.write();
      return bones(rig);
    });
  };
  const [guardA, guardB] = draw(1);
  expect(guardA).toEqual(guardB);
  striking.motion.cast(2, 'M1', false);
  const [strike, idle] = draw(11);
  expect(strike).not.toEqual(idle);
  // The idle one is where a champion that nobody struck beside stands.
  const alone = asset!.clone();
  alone.motion.advance(1);
  alone.motion.advance(11);
  (alone.motion as unknown as { animator: { write(): void } }).animator.write();
  expect(bones(alone)).toEqual(idle);
  asset!.dispose();
});

it("releases each shared resource once and every clone's skeleton, however often it is called", async () => {
  const { parse, released } = await parsed();
  const asset = await loadRealistic(HARGRIM, read, parse);
  const skeletons = [asset!.clone(), asset!.clone(), asset!.clone()].map((rig) => vi.spyOn(rig.mesh.skeleton, 'dispose'));
  asset!.dispose();
  asset!.dispose();
  released(1);
  for (const skeleton of skeletons) expect(skeleton).toHaveBeenCalledTimes(1);
});

it.each([
  ['a map', () => parsed((material) => (material.normalMap = null)), HARGRIM],
  ['a common clip', () => parsed(undefined, 'Death'), HARGRIM],
  ['an action clip', () => parsed(undefined, 'Rally'), HARGRIM],
  ['a split joint', () => parsed(), { ...HARGRIM, split: 'nothing' }],
  // Hargrim's manifest names no launch joint.
  ['a launch joint', () => parsed(), { ...HARGRIM, flashes: ['M1'] as const }],
  [
    'a constraint joint',
    () => parsed(),
    {
      ...HARGRIM,
      constrain: handOnShaft({ upper: 'upperL', fore: 'foreL', hand: 'handL', palm: 'palm_L', grip: 'nothing', target: 'handL_target', shaft: 'weapon' }),
    },
  ],
] as const)('releases an asset that parses but lacks %s', async (_what, make, profile) => {
  const { parse, released } = await make();
  expect(await loadRealistic(profile, read, parse)).toBeUndefined();
  released(1);
});

it('falls back before parsing unrecognized bytes, and never rejects', async () => {
  const parse = vi.fn();
  expect(await loadRealistic(HARGRIM, async () => new ArrayBuffer(16), parse)).toBeUndefined();
  expect(parse).not.toHaveBeenCalled();
  expect(await loadRealistic(HARGRIM, async () => Promise.reject(new Error('404')), parse)).toBeUndefined();
  expect(await loadRealistic(HARGRIM, read, async () => Promise.reject(new Error('bad glb')))).toBeUndefined();
});
