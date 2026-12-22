import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { createClipRig } from './clip-sampler';
import { loadHargrim } from './hargrim-view';
import { arenaModelUrl, championModelUrl } from './models';
import type { LoadedViews } from './page';

export async function loadViews(
  arena: string,
  ids: readonly string[],
  realistic: boolean,
  load = (url: string) => new GLTFLoader().loadAsync(url),
  optional = loadHargrim,
): Promise<LoadedViews> {
  const hargrim = realistic ? await optional() : undefined;
  try {
    const urls = [...new Set(ids.filter(id => !hargrim || id !== 'hargrim').map(championModelUrl))];
    const [arenaGltf, ...models] = await Promise.all([load(arenaModelUrl(arena)), ...urls.map(url => load(url))]);
    const views: LoadedViews = { arena: arenaGltf.scene, champions: [], rigs: [] };
    if (hargrim) {
      views.hargrimRigs = new Map();
      views.dispose = hargrim.dispose;
    }
    for (const id of ids) {
      if (hargrim && id === 'hargrim') {
        const rig = hargrim.clone();
        views.hargrimRigs?.set(views.champions.length, rig);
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
    hargrim?.dispose();
    throw error;
  }
}
