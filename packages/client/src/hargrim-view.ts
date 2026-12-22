import { Rig, Animator, type Manifest } from './hargrim-sampler';
import { HargrimMotion } from './hargrim-motion';
import { MeshStandardMaterial, SkinnedMesh, Texture, type AnimationClip, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

export function wantsHargrim(search: string, online: boolean, ids: readonly string[]): boolean {
  return !online && new URLSearchParams(search).get('hargrim') === 'realistic' && ids.includes('hargrim');
}

export interface HargrimRig {
  root: Object3D;
  mesh: SkinnedMesh;
  motion: HargrimMotion;
}

interface Asset {
  clone(): HargrimRig;
  dispose(): void;
}

async function download(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Hargrim asset unavailable');
  return response.arrayBuffer();
}

// FNV-1a fingerprints of the reviewed finish-1 pair. Check before decoding so
// malformed GLBs (including external resource references) never reach the loader.
async function pinned(read: typeof download, extension: string, expected: number): Promise<ArrayBuffer> {
  const bytes = await read('realistic/hargrim/hargrim.' + extension);
  let hash = 2166136261;
  for (const byte of new Uint8Array(bytes)) hash = Math.imul(hash ^ byte, 16777619);
  if ((hash >>> 0) !== expected) throw new Error('Unknown Hargrim export');
  return bytes;
}

function skin(root: Object3D): SkinnedMesh {
  const mesh = root.getObjectByProperty('isSkinnedMesh', true);
  if (!(mesh instanceof SkinnedMesh)) throw new Error('Missing Hargrim skin');
  return mesh;
}

export async function loadHargrim(
  read = download,
  parse: (bytes: ArrayBuffer) => Promise<{ scene: Object3D; animations: AnimationClip[] }> =
    (bytes) => new GLTFLoader().parseAsync(bytes, ''),
): Promise<Asset | undefined> {
  try {
    const [bytes, manifestBytes] = await Promise.all([pinned(read, 'glb', 3113750696), pinned(read, 'json', 648433913)]);
    const { scene, animations } = await parse(bytes);
    const manifest = JSON.parse(new TextDecoder().decode(manifestBytes)) as Manifest;
    const source = skin(scene);
    const material = source.material as MeshStandardMaterial;
    const textures = new Set(Object.values(material).filter((value): value is Texture => value instanceof Texture));
    const images = new Set(Array.from(textures, (texture) => texture.image as ImageBitmap | null));
    const skeletons = new Set([source.skeleton]);
    let disposed = false;
    function dispose(): void {
      if (disposed) return;
      disposed = true;
      for (const skeleton of skeletons) skeleton.dispose();
      skeletons.clear();
      source.geometry.dispose();
      material.dispose();
      for (const texture of textures) texture.dispose();
      for (const image of images) image?.close?.();
    }
    const guard = animations.find((clip) => clip.name === 'Guard');
    if (!guard || !material.map || !material.normalMap || !material.roughnessMap) {
      dispose();
      return undefined;
    }
    return {
      clone() {
        const root = cloneSkinned(scene);
        const mesh = skin(root);
        mesh.frustumCulled = false;
        skeletons.add(mesh.skeleton);
        const animator = new Animator(new Rig({ scene: root, animations }, manifest));
        return { root, mesh, motion: new HargrimMotion(animator) };
      },
      dispose,
    };
  } catch {
    return undefined;
  }
}
