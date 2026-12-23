import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { createClipRig } from './clip-sampler';
import { arenaModelUrl, championModelUrl } from './models';
import type { LoadedViews } from './page';
import { loadRealistic } from './realistic/load';
import type { RealisticProfile } from './realistic/profile';

export async function loadViews(
  arena: string,
  ids: readonly string[],
  profiles: readonly RealisticProfile[],
  load = (url: string) => new GLTFLoader().loadAsync(url),
  optional = loadRealistic,
): Promise<LoadedViews> {
  const loaded = await Promise.all(profiles.map((profile) => optional(profile)));
  const realistic = new Map(loaded.flatMap((asset) => (asset ? [[asset.id, asset] as const] : [])));
  const dispose = () => {
    for (const asset of realistic.values()) asset.dispose();
  };
  try {
    const urls = [...new Set(ids.filter(id => !realistic.has(id)).map(championModelUrl))];
    const [arenaGltf, ...models] = await Promise.all([load(arenaModelUrl(arena)), ...urls.map(url => load(url))]);
    const views: LoadedViews = { arena: arenaGltf.scene, champions: [], rigs: [] };
    if (realistic.size) {
      views.realistic = new Map();
      views.dispose = dispose;
    }
    for (const id of ids) {
      const asset = realistic.get(id);
      if (asset) {
        const rig = asset.clone();
        views.realistic?.set(views.champions.length, rig);
        views.champions.push(rig.root);
        views.rigs.push(null);
      } else {
        const model = models[urls.indexOf(championModelUrl(id))];
        if (!model) throw new Error(`no model loaded for ${id}`);
        const root = cloneSkinned(model.scene);
        views.rigs.push(createClipRig(root, model.animations));
        views.champions.push(root);
      }
    }
    return views;
  } catch (error) {
    dispose();
    throw error;
  }
}
