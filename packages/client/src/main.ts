import { orbPointFor, parseArenaDef, type KitDef } from '@claudeline/sim';
import { Color, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import orbTable from '../../../data/orbs.json';
import { arenaById } from './arenas';
import { CAMERA_VERTICAL_FOV_DEG, createCameraRig, parseZoom } from './camera';
import { createClipRig } from './clip-sampler';
import { DEV_LAUNCH_KEYS, readDevLaunch } from './dev-launch';
import { buildHud } from './hud-dom';
import { createInputCore } from './input';
import { opensSelect, parseLaunch } from './launch';
import { startLocal } from './local-start';
import { buildMenu } from './menu-dom';
import { arenaModelUrl, championModelUrl } from './models';
import type { LoadedViews, Page } from './page';
import { createBrowserPlatform, type SettingsStorage } from './platform';
import { buildResult } from './result-dom';
import { runSelect } from './select-dom';
import { buildScoreboard } from './scoreboard-dom';
import './style.css';
import './hud.css';
import './result.css';
import './menu.css';
import './select.css';

// The page: what both starts share (the renderer, the scene with its lights, the settings, the input core and the
// DOM builders), built once. Then the start: `startLocal` (local-start.ts), the match against bots. The online
// start (online-start.ts, P4b) takes the same page; the address that selects it and the lobby that hands it a
// `matchStart` are package P4c, so nothing here reaches it yet.

// Every arena file under data/arenas joins the match and the select the same
// way. parseArenaDef validates each one, so a bad file is a page error. Sorted
// by id, so the order does not depend on the file system.
const arenas = Object.values(import.meta.glob('../../../data/arenas/*.json', { eager: true, import: 'default' }))
  .map((json) => parseArenaDef(json))
  .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
const arenaIds = arenas.map((candidate) => candidate.id);

// Every kit file under data/kits joins the match and the select without a client
// change. A bad kit file shows up as a page error from createMatch, which
// validates it. Sorted by id, so the order does not depend on the file system.
const kits = (Object.values(
  import.meta.glob('../../../data/kits/*.json', { eager: true, import: 'default' }),
) as KitDef[]).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
const kitIds = kits.map((kit) => kit.id);

// A bare address opens the pre-match select, before any renderer or match exists. Start writes the
// chosen setup into the address, so everything below reads it like any parameter launch (launch.ts).
// The dev keys are passed only in a dev build, so their names never ship (dev-launch.ts).
if (opensSelect(location.search, import.meta.env.DEV ? DEV_LAUNCH_KEYS : [])) {
  const selectRoot = document.getElementById('select');
  if (!selectRoot) throw new Error('missing #select container');
  await runSelect(selectRoot, kitIds, arenas, parseLaunch('', kitIds, arenaIds, false), kits);
}
const launch = parseLaunch(location.search, kitIds, arenaIds, import.meta.env.DEV);
const arena = arenaById(arenas, launch.arena);

const container = document.getElementById('app');
if (!container) throw new Error('missing #app container');
const hudRoot = document.getElementById('hud');
if (!hudRoot) throw new Error('missing #hud container');
const resultRoot = document.getElementById('result');
if (!resultRoot) throw new Error('missing #result container');

const menuRoot = document.getElementById('menu');
if (!menuRoot) throw new Error('missing #menu container');

const renderer = new WebGLRenderer({ antialias: true });
renderer.setClearColor(new Color('#1b2230'));
container.appendChild(renderer.domElement);

const scene = new Scene();
// Starting values, tuned against the e2e screenshot: about pi of light on top
// faces shows the authored base colour, side faces stay readable.
scene.add(new HemisphereLight(0xffffff, 0x808080, 2.0));
const sun = new DirectionalLight(0xffffff, 1.5);
sun.position.set(5, 20, 10);
scene.add(sun);

const camera = new PerspectiveCamera(CAMERA_VERTICAL_FOV_DEG, 1, 0.1, 500);
/** The browser's storage, or undefined where the browser denies it (reading it can throw). */
function browserStorage(): SettingsStorage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

const platform = createBrowserPlatform(browserStorage());
// The settings load before the camera, since the stored default zoom is where the match starts. The saved keys,
// the mute and the volume apply before the first key is read; the first gesture unlocks the sound.
const settings = await platform.loadSettings();
// The session zoom (the address's `zoom`, else the stored default zoom) and the whole-arena distance of the
// viewport, which the resize fills. The wheel and the zoom keys change the zoom; only the menu's row stores one.
const cameraRig = createCameraRig(parseZoom(location.search, settings.zoom));
// The address's `zoom`, parsed once, NaN when it has none: a round start reads it again, with the stored zoom.
const addressZoom = parseZoom(location.search, Number.NaN);

// A rejected load is not caught on purpose: it surfaces as a page error.
async function loadViews(matchArena: { id: string }, championIds: readonly string[]): Promise<LoadedViews> {
  const loader = new GLTFLoader();
  // Each distinct champion model loads once, however many champions use it.
  const urls = [...new Set(championIds.map((id) => championModelUrl(id)))];
  const [arenaGltf, ...championGltfs] = await Promise.all([
    loader.loadAsync(arenaModelUrl(matchArena.id)),
    ...urls.map((url) => loader.loadAsync(url)),
  ]);
  // One view per champion in id order, so the scene's children[i] is champion i.
  const views: LoadedViews = { champions: [], rigs: [] };
  // The arena glb already uses the (x, 0, -y) mapping.
  if (arenaGltf) views.arena = arenaGltf.scene;
  for (const id of championIds) {
    const gltf = championGltfs[urls.indexOf(championModelUrl(id))];
    if (!gltf) throw new Error(`no model loaded for ${id}`);
    // SkeletonUtils.clone gives each view its own skeleton; Object3D.clone shares one.
    const view = cloneSkinned(gltf.scene);
    // The rig binds the six clips of the model to this view's bones, by name, and turns culling
    // off on its skinned meshes. A model without one of the clips is a page error here.
    views.rigs.push(createClipRig(view, gltf.animations));
    views.champions.push(view);
  }
  return views;
}

const page: Page = {
  renderer,
  window,
  scene,
  camera,
  input: createInputCore(),
  platform,
  settings,
  cameraRig,
  addressZoom,
  now: () => performance.now(),
  loadViews,
  dom: {
    hud: (roundsToWin, counterCap, models, kit) => buildHud(hudRoot, roundsToWin, counterCap, models, kit),
    scoreboard: (champions, localTeam) => buildScoreboard(hudRoot, champions, localTeam),
    // Local: the address's own launch. Online (P4c): the match's champion and arena, in place of the address's.
    result: (setup, online) => buildResult(resultRoot, kitIds, arenas, online ? { ...launch, ...setup } : launch, online),
    menu: (setup, online) => buildMenu(menuRoot, kitIds, arenas, online ? { ...launch, ...setup } : launch, kits, online),
  },
};

await startLocal(page, {
  launch,
  arena,
  kits,
  orb: orbPointFor(orbTable, arena),
  // Dev builds only: Vite replaces the flag with false in a build, and the module goes with it.
  devLaunch: import.meta.env.DEV ? readDevLaunch(location.search) : undefined,
});
