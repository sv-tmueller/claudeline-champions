import { orbPointFor, type KitDef } from '@claudeline/sim';
import { Color, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import orbTable from '../../../data/orbs.json';
import { arenaById, pageArenas, testArenas } from './arenas';
import { CAMERA_VERTICAL_FOV_DEG, createCameraRig, parseZoom } from './camera';
import { DEV_LAUNCH_KEYS, readDevLaunch } from './dev-launch';
import { buildHud } from './hud-dom';
import { createInputCore } from './input';
import { opensSelect, parseLaunch, selectLaunch } from './launch';
import { runOnline, showLost } from './lobby-dom';
import { isLocal, readAddresses } from './lobby-link';
import { startLocal } from './local-start';
import { buildMenu } from './menu-dom';
import { loadViews } from './load-views';
import { profilesFor } from './realistic/roster';
import { opensOnline, roomOf, roomSearch, serverAddress } from './online-address';
import type { OnlineMatch } from './online-flow';
import { waitForServer } from './online-lost';
import { createSeatStore } from './online-seat';
import { ELSEWHERE } from './online-words';
import { startOnline } from './online-start';
import type { Page } from './page';
import { createBrowserPlatform, type SettingsStorage } from './platform';
import { buildResult } from './result-dom';
import { runSelect } from './select-dom';
import { buildScoreboard } from './scoreboard-dom';
import { createSocketTransport } from './socket-transport';
import './style.css';
import './hud.css';
import './result.css';
import './menu.css';
import './select.css';
import './lobby.css';

// The page: what both starts share (the renderer, the scene with its lights, the settings, the input core and the
// DOM builders), built once. Then the start: `startLocal` (local-start.ts), the match against bots, or
// `startOnline` (online-start.ts), the match the server plays. The online screen (lobby-dom.ts) runs before
// any of that is built and hands over the connection and the server's `matchStart`.

// The arenas data/arena-order.json lists, in its order (arenas.ts).
const arenas = pageArenas(Object.values(import.meta.glob('../../../data/arenas/*.json', { eager: true, import: 'default' })));
const arenaIds = arenas.map((candidate) => candidate.id);
// The small arenas for tests: a dev build opens them by address and lists them nowhere. Vite replaces the flag
// with false in a build, and the files go with it.
const playable = import.meta.env.DEV
  ? [...arenas, ...testArenas(Object.values(import.meta.glob('../../../data/test-arenas/*.json', { eager: true, import: 'default' })))]
  : arenas;
const playableIds = playable.map((candidate) => candidate.id);

// Every kit file under data/kits joins the match and the select without a client
// change. A bad kit file shows up as a page error from createMatch, which
// validates it. Sorted by id, so the order does not depend on the file system.
const kits = (Object.values(
  import.meta.glob('../../../data/kits/*.json', { eager: true, import: 'default' }),
) as KitDef[]).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
const kitIds = kits.map((kit) => kit.id);

/** The storage of this tab alone, or undefined where the browser denies it (reading it can throw). */
function tabStorage(): Storage | undefined {
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

const server = serverAddress(location, import.meta.env.DEV);
const seats = createSeatStore(tabStorage());

function lobbyContainer(): HTMLElement {
  const lobbyRoot = document.getElementById('lobby');
  if (!lobbyRoot) throw new Error('missing #lobby container');
  return lobbyRoot;
}

// A page opened as this computer asks for the addresses a friend can open. The dev server has no such list.
const addresses =
  !import.meta.env.DEV && isLocal(location.hostname)
    ? () => readAddresses((path) => fetch(path, { signal: AbortSignal.timeout(5000) }))
    : undefined;

/** The online screen. It returns once the server has started a match. */
function goOnline(): Promise<OnlineMatch> {
  return runOnline(lobbyContainer(), kits, {
    server,
    code: roomOf(location.search),
    connect: createSocketTransport,
    now: () => performance.now(),
    seats,
    // The bare path when nothing is left to name: an empty URL would keep the old query.
    rename: (code) => history.replaceState(null, '', roomSearch(location.search, code) || location.pathname),
  }, addresses);
}

// An address that names a server or a room opens the online screen. A bare address opens the pre-match
// select, before any renderer or match exists. Start writes the chosen setup into the address, so everything
// below reads it like any parameter launch (launch.ts). The dev keys are passed only in a dev build, so their
// names never ship (dev-launch.ts).
// Set when the server plays the match. From its `matchStart` to the handlers of `startOnline` everything here
// runs without a timer, a network request or a frame (`loadSettings` is a promise over `localStorage`), so no
// snapshot can arrive before its handler. Keep it so.
let online: OnlineMatch | undefined;
if (opensOnline(location.search)) {
  online = await goOnline();
} else if (opensSelect(location.search, import.meta.env.DEV ? DEV_LAUNCH_KEYS : [])) {
  const selectRoot = document.getElementById('select');
  if (!selectRoot) throw new Error('missing #select container');
  const picked = await runSelect(selectRoot, kitIds, arenas, selectLaunch(location.search, kitIds, arenaIds), kits);
  if (picked === 'online') online = await goOnline();
}
const launch = parseLaunch(location.search, kitIds, playableIds, import.meta.env.DEV);
const arena = arenaById(playable, launch.arena);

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
// The session zoom and the whole-arena distance of the viewport, which the resize fills. The match's scene sets
// the zoom for its arena (`startRoundZoom`, match-scene.ts); the wheel and the zoom keys change it, and only the
// menu's row stores one.
const cameraRig = createCameraRig(parseZoom(location.search, settings.zoom));
// The address's `zoom`, parsed once, NaN when it has none: a round start reads it again, with the stored zoom.
const addressZoom = parseZoom(location.search, Number.NaN);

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
  loadViews: (arena, ids, online) => loadViews(arena.id, ids, profilesFor(location.search, online, ids)),
  dom: {
    hud: (roundsToWin, counterCap, models, kit) => buildHud(hudRoot, roundsToWin, counterCap, models, kit),
    scoreboard: (champions, localTeam) => buildScoreboard(hudRoot, champions, localTeam),
    // The result panel builds no select online, so it needs only the address's launch, local or online.
    result: (_setup, online) => buildResult(resultRoot, kitIds, arenas, launch, online),
    menu: (setup, online) => buildMenu(menuRoot, kitIds, arenas, online ? { ...launch, ...setup } : launch, kits, online),
  },
};

if (online) {
  await startOnline(page, online.transport, online.start, {
    // Loading the page takes the finished match down: it is the start of "Play with friends" again.
    onLeave: () => {
      seats.forget();
      location.assign(roomSearch(location.search, '') || '?online=1');
    },
    onLost(why) {
      const say = showLost(lobbyContainer());
      if (why === 'elsewhere') {
        seats.forget();
        say(ELSEWHERE);
      } else if (server !== null) {
        // The address names the room, so the page that loads finds its seat.
        waitForServer({
          connect: () => createSocketTransport(server),
          now: () => performance.now(),
          reload: () => location.reload(),
          say,
        });
      }
    },
  });
} else {
  await startLocal(page, {
    launch,
    arena,
    kits,
    orb: orbPointFor(orbTable, arena),
    // Dev builds only: Vite replaces the flag with false in a build, and the module goes with it.
    devLaunch: import.meta.env.DEV ? readDevLaunch(location.search) : undefined,
  });
}
