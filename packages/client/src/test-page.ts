import { SLOTS, type ChampionState } from '@claudeline/sim';
import { Group, PerspectiveCamera, Scene } from 'three';
import { ACTIONS, type Action } from './bindings';
import { createCameraRig } from './camera';
import type { HudDom } from './hud-dom';
import type { MenuButtons } from './menu-dom';
import { KILL_FEED_LINES } from './kill-feed';
import { createInputCore } from './input';
import type { Page, PageCanvas } from './page';
import { PlayerSettings } from './player-settings';
import { readSettings, type Platform } from './platform';
import { fake, type Fake } from './test-fake';

// A page for the unit tests (page.ts): the real three scene and camera and the real input core, with a
// counting canvas, a renderer that only remembers its loop, a manual clock and fake DOM handles. The online
// start runs over it in node, as the net core runs over a fake transport. A test-only module, which no client
// code imports.

export interface FakeCanvas extends PageCanvas {
  /** Every attribute write, in order: `name=value`. */
  readonly log: string[];
  /** The last value written to each attribute. */
  readonly attributes: Record<string, string>;
}

function fakeCanvas(): FakeCanvas {
  const target = new EventTarget();
  const log: string[] = [];
  const attributes: Record<string, string> = {};
  return Object.assign(target, {
    log,
    attributes,
    dataset: {} as Record<string, string | undefined>,
    setAttribute(name: string, value: string) {
      log.push(`${name}=${value}`);
      attributes[name] = value;
    },
    getBoundingClientRect() {
      return { left: 0, top: 0, width: 1280, height: 720 };
    },
  });
}

export interface FakeMatchDom {
  hud: HudDom & { score: Fake };
  rows: { row: Fake; state: Fake; kills: Fake; deaths: Fake }[];
  result: { panel: Fake; title: Fake; score: Fake };
  menuPanel: Fake;
  buttons: MenuButtons;
  /** What each builder was asked: `online` of the result and the menu. */
  built: string[];
}

export interface FakePage {
  readonly page: Page;
  readonly canvas: FakeCanvas;
  readonly dom: FakeMatchDom;
  /** The clock `page.now()` reads, in ms. */
  nowMs: number;
  /** The frame loop the start installed, or null while none runs. */
  readonly loop: () => ((time: number) => void) | null;
  /** How many times the renderer drew. */
  readonly renders: () => number;
  /** From now on `loadViews` waits for the returned function. */
  holdModels(): () => void;
  /** What the sound was asked to play. */
  readonly sounds: unknown[][];
}

function fakeHudDom(): FakeMatchDom['hud'] {
  const slots = SLOTS.map(() => ({ icon: fake(), seconds: fake(), key: fake(), tipKey: null, exKey: null }));
  const score = fake();
  return {
    healthText: fake(),
    healthFill: fake(),
    energyFill: fake(),
    exMark: fake(),
    ultimateMark: fake(),
    shield: { root: fake(), fill: fake() },
    band: { root: fake(), fill: fake() },
    pips: { root: fake(), slots: [] },
    slots,
    score,
    timer: fake(),
    ring: { root: fake(), countdown: fake(), radius: fake(), distance: fake() },
    lines: Array.from({ length: KILL_FEED_LINES }, () => ({ line: fake(), killer: fake(), victim: fake() })),
    boxes: [],
    tooltips: [],
  };
}

function fakeButtons(): MenuButtons {
  return {
    resume: new EventTarget(),
    restart: new EventTarget(),
    select: new EventTarget(),
    keys: new EventTarget(),
    kit: new EventTarget(),
    mute: new EventTarget(),
    volume: Object.assign(new EventTarget(), { value: '1' }),
    zoom: Object.assign(new EventTarget(), { value: '0.4' }),
    backFromSelect: new EventTarget(),
    backFromKeys: new EventTarget(),
    backFromKit: new EventTarget(),
    reset: new EventTarget(),
    rebind: Object.fromEntries(ACTIONS.map((action) => [action, new EventTarget()])) as Record<Action, EventTarget>,
  };
}

export function fakePage(): FakePage {
  const canvas = fakeCanvas();
  let loop: ((time: number) => void) | null = null;
  let renders = 0;
  let gate: Promise<void> = Promise.resolve();
  const sounds: unknown[][] = [];
  const window = Object.assign(new EventTarget(), {
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
    document: { hidden: false },
  });
  const dom: FakeMatchDom = {
    hud: fakeHudDom(),
    rows: [],
    result: { panel: fake(), title: fake(), score: fake() },
    menuPanel: fake(),
    buttons: fakeButtons(),
    built: [],
  };
  const platform: Platform = {
    loadSettings: () => Promise.resolve(readSettings(null)),
    saveSettings: () => Promise.resolve(),
    sound: {
      unlock: () => true,
      setMuted() {},
      setVolume() {},
      play: (...args: unknown[]) => {
        sounds.push(args);
      },
    },
  };
  const result: FakePage = {
    canvas,
    dom,
    nowMs: 0,
    loop: () => loop,
    renders: () => renders,
    holdModels() {
      let release: () => void = () => undefined;
      gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      return release;
    },
    sounds,
    page: {
      renderer: {
        domElement: canvas,
        render() {
          renders += 1;
        },
        setAnimationLoop(callback) {
          loop = callback;
        },
        setPixelRatio() {},
        setSize() {},
      },
      window,
      scene: new Scene(),
      camera: new PerspectiveCamera(40, 1, 0.1, 500),
      input: createInputCore(),
      platform,
      settings: new PlayerSettings(readSettings(null), platform),
      cameraRig: createCameraRig(0.4),
      addressZoom: Number.NaN,
      now: () => result.nowMs,
      async loadViews(_arena, championIds) {
        await gate;
        return { champions: championIds.map(() => new Group()), rigs: [] };
      },
      dom: {
        hud: () => dom.hud,
        scoreboard(champions: readonly ChampionState[]) {
          dom.rows = champions.map(() => ({ row: fake(), state: fake(), kills: fake(), deaths: fake() }));
          return { root: fake(), rows: dom.rows };
        },
        result(_setup, online) {
          dom.built.push(`result:${online}`);
          return { ...dom.result };
        },
        menu(_setup, online) {
          dom.built.push(`menu:${online}`);
          const handles = {
            panel: dom.menuPanel,
            keys: fake(),
            rows: Object.fromEntries(ACTIONS.map((action) => [action, { row: fake(), key: fake() }])) as never,
            mute: fake(),
            volume: Object.assign(fake(), { value: '' }),
            zoom: Object.assign(fake(), { value: '' }),
          };
          return { handles, buttons: dom.buttons };
        },
      },
    },
  };
  return result;
}
