// Loads one champion's optional realistic export. It never rejects: a failed asset releases what it had loaded and the
// caller keeps the classic model.
import { Mesh, SkinnedMesh, Texture, type AnimationClip, type MeshStandardMaterial, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { Animator } from './animator';
import { RealisticMotion } from './motion';
import type { ActionKey, RealisticProfile } from './profile';
import { Rig, type Manifest } from './rig';

export interface RealisticRig {
  id: string;
  root: Object3D;
  mesh: SkinnedMesh;
  motion: RealisticMotion;
  /** The profile's own place for the health bar, if it names one. */
  bar?: RealisticProfile['bar'];
}

export interface RealisticAsset {
  id: string;
  clone(): RealisticRig;
  dispose(): void;
}

/** The clips every export carries, whatever its kit. */
const COMMON_CLIPS = ['Guard', 'Run', 'Backpedal', 'StrafeLeft', 'StrafeRight', 'Hit', 'Death'];

/**
 * How long one champion's two files may take, bodies included. The match waits for them, so a stalled download is ended
 * here and the champion keeps its classic model.
 */
const DOWNLOAD_LIMIT_MS = 20_000;

async function download(url: string, signal: AbortSignal): Promise<ArrayBuffer> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`asset unavailable: ${url}`);
  return response.arrayBuffer();
}

// Check the fingerprint before decoding, so malformed GLBs (including external resource references) never reach the
// loader.
async function pinned(
  read: typeof download,
  signal: AbortSignal,
  id: string,
  extension: string,
  expected: number,
): Promise<ArrayBuffer> {
  const bytes = await read(`realistic/${id}/${id}.${extension}`, signal);
  let hash = 2166136261;
  for (const byte of new Uint8Array(bytes)) hash = Math.imul(hash ^ byte, 16777619);
  if (hash >>> 0 !== expected) throw new Error(`unknown ${id} export`);
  return bytes;
}

function skin(root: Object3D): SkinnedMesh {
  const mesh = root.getObjectByProperty('isSkinnedMesh', true);
  if (!(mesh instanceof SkinnedMesh)) throw new Error('missing skin');
  return mesh;
}

/** Everything a parsed scene holds: its GPU resources, and the images behind the textures. */
function holdings(scene: Object3D) {
  const parts = new Set<{ dispose(): void }>();
  const images = new Set<Partial<ImageBitmap> | null>();
  scene.traverse((node) => {
    if (node instanceof SkinnedMesh) parts.add(node.skeleton);
    if (!(node instanceof Mesh)) return;
    parts.add(node.geometry);
    for (const material of [node.material].flat()) {
      parts.add(material);
      for (const value of Object.values(material)) {
        if (!(value instanceof Texture)) continue;
        parts.add(value);
        images.add(value.image as ImageBitmap | null);
      }
    }
  });
  let released = false;
  return {
    parts,
    release(): void {
      if (released) return;
      released = true;
      for (const part of parts) part.dispose();
      parts.clear();
      for (const image of images) image?.close?.();
    },
  };
}

export async function loadRealistic(
  profile: RealisticProfile,
  read = download,
  parse: (bytes: ArrayBuffer) => Promise<{ scene: Object3D; animations: AnimationClip[] }> =
    (bytes) => new GLTFLoader().parseAsync(bytes, ''),
): Promise<RealisticAsset | undefined> {
  let held: ReturnType<typeof holdings> | undefined;
  try {
    const { id } = profile;
    const signal = AbortSignal.timeout(DOWNLOAD_LIMIT_MS);
    const [bytes, manifestBytes] = await Promise.all([
      pinned(read, signal, id, 'glb', profile.glb),
      pinned(read, signal, id, 'json', profile.json),
    ]);
    const { scene, animations } = await parse(bytes);
    const { parts, release } = (held = holdings(scene));
    const manifest = JSON.parse(new TextDecoder().decode(manifestBytes)) as Manifest;
    const actions = { ...manifest.actions, ...profile.actions };

    const material = skin(scene).material;
    const maps = material as Partial<MeshStandardMaterial>;
    if (!maps.map || !maps.normalMap || !maps.roughnessMap) {
      throw new Error(`${id}: missing map`);
    }
    for (const name of [...COMMON_CLIPS, ...Object.values(actions)]) {
      if (!manifest.clips[name] || !animations.some((clip) => clip.name === name)) {
        throw new Error(`${id}: missing clip ${name}`);
      }
    }

    function build() {
      const root = cloneSkinned(scene);
      const mesh = skin(root);
      mesh.frustumCulled = false;
      parts.add(mesh.skeleton);
      const rig = new Rig({ scene: root, animations }, manifest);
      const missing = manifest.upper_body_mask.find((joint) => rig.index[joint] === undefined);
      if (missing !== undefined) throw new Error(`${id}: missing joint ${missing}`);
      const flashes: Partial<Record<ActionKey, readonly number[]>> = {};
      for (const key of profile.flashes ?? []) {
        const launch = manifest.clips[actions[key] ?? '']?.launch;
        // Every joint the manifest names has to exist, the anchor beside a midpoint too.
        const joint = (name: string) => {
          const index = rig.index[name];
          if (index === undefined) throw new Error(`${id}: no launch joint for ${key}`);
          return index;
        };
        const anchor = joint(launch?.anchor ?? '');
        flashes[key] = launch!.midpoint_of?.map(joint) ?? [anchor];
      }
      return { root, mesh, animator: new Animator(rig, profile), flashes };
    }
    // One rig now, so a manifest that does not fit the skeleton falls back here instead of throwing in the match.
    build().animator.update(0);

    return {
      id,
      clone() {
        const { root, mesh, animator, flashes } = build();
        const { bar } = profile;
        return { id, root, mesh, motion: new RealisticMotion(animator, actions, flashes), ...(bar ? { bar } : {}) };
      },
      dispose: release,
    };
  } catch {
    held?.release();
    return undefined;
  }
}
