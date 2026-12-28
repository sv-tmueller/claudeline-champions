import { orbPointFor, type KitDef } from '@claudeline/sim';
import { Color, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import orbTable from '../../../data/orbs.json';
import { arenaById, pageArenas, testArenas } from './arenas';
import { CAMERA_VERTICAL_FOV_DEG, createCameraRig, parseZoom } from './camera';
import { DEV_LAUNCH_KEYS, readDevLaunch } from './dev-launch';
import { buildHud } from './hud-dom';
import { createInputCore } from './input';
import { opensSelect, parseLaunch, relaunch, selectLaunch, type Launch } from './launch';
import { isLocal, readAddresses } from './lobby-link';
import { startLocal } from './local-start';
import { addPause } from './menus/pause';
import { addResult } from './menus/result';
import { loadViews } from './load-views';
import { showLost } from './menus/lost';
import { openChampions } from './menus/champions';
import { runOnline } from './menus/online';
import { createScreens, type Screen } from './menus/screens';
import { addSettings } from './menus/settings';
import { openStart } from './menus/start';
import { profilesFor } from './realistic/roster';
import { opensOnline, roomOf, roomSearch, serverAddress } from './online-address';
import type { OnlineMatch } from './online-flow';
import { waitForServer } from './online-lost';
import { createSeatStore } from './online-seat';
import { ELSEWHERE, MATCH_NOT_LOADED } from './online-words';
import { startOnline } from './online-start';
import type { Page } from './page';
import { createBrowserPlatform, type SettingsStorage } from './platform';
import { PlayerSettings } from './player-settings';
import { buildScoreboard } from './scoreboard-dom';
import { createSocketTransport } from './socket-transport';
import './style.css';
import './hud.css';
import './menus/base.css';
import './menus/start.css';
import './menus/champions.css';
import './menus/settings.css';
import './menus/pause.css';
import './menus/result.css';
import './menus/friends.css';
import './menus/room.css';
import './menus/lost.css';

// The page: what both starts share (the renderer, the scene with its lights, the settings, the input core and the
// DOM builders), built once. Then the start: `startLocal` (local-start.ts), the match against bots, or
// `startOnline` (online-start.ts), the match the server plays. The menus (menus/) run before any of that is built.
// "Play with friends" and the room (menus/online.ts) hand over the connection and the server's `matchStart`.

// The arenas data/arena-order.json lists, in its order (arenas.ts).
const arenas = pageArenas(Object.values(import.meta.glob('../../../data/arenas/*.json', { eager: true, import: 'default' })));
const arenaIds = arenas.map((candidate) => candidate.id);
// The small arenas for tests: a dev build opens them by address and lists them nowhere. Vite replaces the flag
// with false in a build, and the files go with it.
const playable = import.meta.env.DEV
  ? [...arenas, ...testArenas(Object.values(import.meta.glob('../../../data/test-arenas/*.json', { eager: true, import: 'default' })))]
  : arenas;
const playableIds = playable.map((candidate) => candidate.id);

// Every kit file under data/kits joins the match and the champion screen without a client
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

// A page opened as this computer asks for the addresses a friend can open. The dev server has no such list.
const addresses =
  !import.meta.env.DEV && isLocal(location.hostname)
    ? () => readAddresses((path) => fetch(path, { signal: AbortSignal.timeout(5000) }))
    : undefined;

/** Takes "Play with friends" and the room down, once the match they led to shows. */
let leaveOnline: (() => void) | undefined;

/** "Play with friends" and the room, `champion` beside the form. It returns once the server has started a match. */
async function goOnline(champion: string): Promise<OnlineMatch> {
  const { match, remove } = await runOnline(screens, {
    kits,
    settings,
    champion,
    addresses,
    back: () => location.assign(location.pathname),
    server,
    code: roomOf(location.search),
    connect: createSocketTransport,
    now: () => performance.now(),
    seats,
    // The bare path when nothing is left to name: an empty URL would keep the old query.
    rename: (code) => history.replaceState(null, '', roomSearch(location.search, code) || location.pathname),
  });
  leaveOnline = remove;
  return match;
}

/** The browser's storage, or undefined where the browser denies it (reading it can throw). */
function browserStorage(): SettingsStorage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

const platform = createBrowserPlatform(browserStorage());
// The settings load before the first menu, which shows the player's keys, and before the camera, since the stored
// default zoom is where the match starts. The saved keys, the mute and the volume apply before the first key is
// read; the first gesture unlocks the sound.
const settings = new PlayerSettings(await platform.loadSettings(), platform);
// A page that goes, by a reload or a closed tab, takes a slider that is still held with it unless it is saved now.
window.addEventListener('pagehide', () => settings.leave());

function menusContainer(): HTMLElement {
  const root = document.getElementById('menus');
  if (!root) throw new Error('missing #menus container');
  return root;
}

// The screens of the menus belong to the page, since the match asks which one is open.
const menusRoot = menusContainer();
// Under any screen but the menu with friends, of the match only the scoreboard can show (hud.css).
const screens = createScreens(menusRoot, window, (top) =>
  document.getElementById('hud')?.setAttribute('data-behind', String(top !== undefined && top !== 'menu')),
);
const settingsScreen = addSettings(screens, settings);

/** The menus before a match, from the start screen on. `picks` is the setup the champion screen opens with. */
function openMenus(picks: Launch) {
  let champions: Screen | undefined;
  /** True once a match could not load. What is left of it goes with the next one, which loads the page anew. */
  let broken = false;
  let picked: (choice: 'bots' | 'online') => void;
  const choice = new Promise<'bots' | 'online'>((resolve) => (picked = resolve));
  const start = openStart(screens, {
    bots: showChampions,
    settings() {
      settingsScreen.root.removeAttribute('data-over');
      settingsScreen.open();
    },
    online() {
      if (broken) return location.assign('?online=1');
      start.remove();
      picked('online');
    },
  });

  function showChampions(): void {
    champions = openChampions(screens, {
      kits,
      arenas,
      bindings: settings.bindings,
      launch: picks,
      start: broken
        ? undefined
        : (launch) => {
            picks = launch;
            const { champion, difficulty, arena, teamSize, graphics } = launch;
            history.replaceState(null, '', relaunch(champion, difficulty, arena, teamSize, graphics));
            picked('bots');
          },
      back(launch) {
        picks = launch;
        champions?.remove();
      },
    });
  }

  return {
    /** Resolves with the way taken. For the match against bots the address holds its setup. */
    choice,
    /** The champion of the setup, as it stands. */
    get champion() {
      return picks.champion;
    },
    /** The match shows its first picture: the menus go. */
    shown(): void {
      start.remove();
      champions?.remove();
    },
    /** The match cannot load: a champion screen that works, whose "Start match" is a plain link. */
    failed(): void {
      broken = true;
      champions?.remove();
      showChampions();
    },
  };
}

// An address that names a server or a room opens the online screen. A bare address opens the start screen,
// which leads to the champion screen or to the online screen, before any renderer or match exists. "Start match"
// writes the chosen setup into the address, so everything below reads it like any parameter launch (launch.ts).
// The dev keys are passed only in a dev build, so their names never ship (dev-launch.ts).
// Set when the server plays the match. From its `matchStart` to the handlers of `startOnline` everything here
// runs without a timer, a network request or a frame, so no snapshot can arrive before its handler. Keep it so.
let online: OnlineMatch | undefined;
/** The menus that stay over a match against bots until it shows. */
let menus: ReturnType<typeof openMenus> | undefined;
if (opensOnline(location.search)) {
  online = await goOnline(selectLaunch(location.search, kitIds, arenaIds).champion);
} else if (opensSelect(location.search, import.meta.env.DEV ? DEV_LAUNCH_KEYS : [])) {
  menus = openMenus(selectLaunch(location.search, kitIds, arenaIds));
  if ((await menus.choice) === 'online') {
    const { champion } = menus;
    menus = undefined;
    online = await goOnline(champion);
  }
}

/** Builds the match the address or the server names, and returns once it shows. */
async function play(): Promise<void> {
  const launch = parseLaunch(location.search, kitIds, playableIds, import.meta.env.DEV);
  const arena = arenaById(playable, launch.arena);

  const container = document.getElementById('app');
  if (!container) throw new Error('missing #app container');
  const hudRoot = document.getElementById('hud');
  if (!hudRoot) throw new Error('missing #hud container');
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
  // The session zoom (the address's `zoom`, else the stored default zoom) and the whole-arena distance of the
  // viewport, which the resize fills. The wheel and the zoom keys change the zoom; only the settings' slider stores one.
  const cameraRig = createCameraRig(parseZoom(location.search, settings.zoom));
  // The address's `zoom`, parsed once, NaN when it has none: a round start reads it again, with the stored zoom.
  const addressZoom = parseZoom(location.search, Number.NaN);

  // The champion screen with the setup of this match. Back returns; "Start match" is a plain link to the next one.
  // It lists the offered arenas only, so from a test arena (a dev build) it opens with the first of them.
  function changeSetup(): void {
    const picks = arenaIds.includes(launch.arena) ? launch : { ...launch, arena: arenaIds[0]! };
    const champions: Screen = openChampions(screens, { kits, arenas, bindings: settings.bindings, launch: picks, back: () => champions.remove() });
  }
  // The bare path: the start screen.
  const leaveMatch = () => location.assign(location.pathname);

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
    top: () => screens.top,
    loadViews: (arena, ids, online) => loadViews(arena.id, ids, profilesFor(location.search, online, ids)),
    dom: {
      hud: (roundsToWin, counterCap, models, kit) => buildHud(hudRoot, roundsToWin, counterCap, models, kit),
      scoreboard: (champions, localTeam) => buildScoreboard(hudRoot, champions, localTeam),
      result: (_setup, online) =>
        addResult(screens, {
          // The address is the setup, or the room: loading it again plays it again.
          again: () => location.reload(),
          change: online ? undefined : changeSetup,
          leave: leaveMatch,
        }),
      menu: (setup, online) =>
        addPause(screens, {
          champion: setup.champion,
          kits,
          settings,
          openSettings() {
            settingsScreen.root.setAttribute('data-over', 'match');
            settingsScreen.open();
          },
          change: online ? undefined : changeSetup,
          leave: leaveMatch,
        }),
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
        const say = showLost(menusRoot);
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
}

try {
  await play();
} catch (error) {
  // An address that starts a match against bots comes here without menus. It needs a way on just as well, or a
  // match that fails twice would end on an empty page.
  if (!online) (menus ?? openMenus(parseLaunch(location.search, kitIds, arenaIds, false))).failed();
  // The room stays, resting, so the plate says the way on.
  else showLost(menusRoot)(MATCH_NOT_LOADED);
  throw error;
}
menus?.shown();
leaveOnline?.();
