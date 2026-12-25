import { type KitDef } from '@claudeline/sim';
import { Color, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { arenaById } from './arenas';
import { CAMERA_VERTICAL_FOV_DEG, createCameraRig } from './camera';
import { readDevLaunch } from './dev-launch';
import { buildHud } from './hud-dom';
import { createInputCore } from './input';
import { parseLaunch } from './launch';
import { startLocal } from './local-start';
import { buildMenu } from './menu-dom';
import { loadViews } from './load-views';
import { profilesFor } from './realistic/roster';
import type { Page } from './page';
import { createBrowserPlatform, type SettingsStorage } from './platform';
import { buildResult } from './result-dom';
import { buildScoreboard } from './scoreboard-dom';
import { chooseTrial, showVersion, trialLoad, trialZoom } from './trial';
import { applyVersion, trialArena, trialOrb } from './trial-versions';
import './style.css';
import './hud.css';
import './result.css';
import './menu.css';
import './select.css';

// The page: what both starts share (the renderer, the scene with its lights, the settings, the input core and the
// DOM builders), built once. Then the start: `startLocal` (local-start.ts), the match against bots. The online
// start (online-start.ts, P4b) takes the same page; the address that selects it and the lobby that hands it a
// `matchStart` are package P4c, so nothing here reaches it yet.

// Throwaway (spike/balance-test): one arena instead of data/arenas.
const arenas = [trialArena];
const arenaIds = arenas.map((candidate) => candidate.id);

// Every kit file under data/kits joins the match and the select without a client
// change. A bad kit file shows up as a page error from createMatch, which
// validates it. Sorted by id, so the order does not depend on the file system.
const shippedKits = (Object.values(
  import.meta.glob('../../../data/kits/*.json', { eager: true, import: 'default' }),
) as KitDef[]).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
const kitIds = shippedKits.map((kit) => kit.id);

const selectRoot = document.getElementById('select');
if (!selectRoot) throw new Error('missing #select container');
const { search, version, lineup } = await chooseTrial(selectRoot);
// The version's switches and kits, before the match, the bots, the HUD and the tooltips read them.
const kits = applyVersion(version, shippedKits);
const launch = parseLaunch(search, kitIds, arenaIds, import.meta.env.DEV);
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
const cameraRig = createCameraRig(trialZoom(arena, innerWidth / innerHeight));
// The address's `zoom`, parsed once, NaN when it has none: a round start reads it again, with the stored zoom.
const addressZoom = cameraRig.zoom;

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
  loadViews: (arena, ids, online) => loadViews(arena.id, ids, profilesFor(search, online, ids), trialLoad),
  dom: {
    hud: (roundsToWin, counterCap, models, kit) => buildHud(hudRoot, roundsToWin, counterCap, models, kit),
    scoreboard: (champions, localTeam) => buildScoreboard(hudRoot, champions, localTeam),
    // The result panel builds no select online, so it needs only the address's launch, local or online.
    result: (_setup, online) => buildResult(resultRoot, kitIds, arenas, launch, online),
    menu: (setup, online) => buildMenu(menuRoot, kitIds, arenas, online ? { ...launch, ...setup } : launch, kits, online),
  },
};

showVersion(hudRoot, version);

await startLocal(page, {
  launch,
  arena,
  kits,
  orb: trialOrb(),
  lineup,
  // Dev builds only: Vite replaces the flag with false in a build, and the module goes with it.
  devLaunch: import.meta.env.DEV ? readDevLaunch(search) : undefined,
});
