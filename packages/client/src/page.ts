import type { ArenaDef, ChampionState, KitDef } from '@claudeline/sim';
import type { Camera, Object3D, PerspectiveCamera, Scene } from 'three';
import type { CameraRig, CanvasRect } from './camera';
import type { ClipRig } from './clip-sampler';
import type { HudDom } from './hud-dom';
import type { TooltipModel } from './hud-tooltip';
import type { InputCore, InputTarget } from './input';
import type { Screen } from './menus/screens';
import type { Platform } from './platform';
import type { PlayerSettings } from './player-settings';
import type { RealisticRig } from './realistic/load';
import type { ResultHandles } from './result-screen';
import type { ScoreboardHandles } from './scoreboard';

// The seam between the two starts (local-start.ts, online-start.ts) and the browser. `main.ts` builds the
// real page once, before it knows which start runs; the starts and the match scene take it as a parameter,
// so the online start runs in a unit test (node, no DOM) over a fake page, as the net core runs over a fake
// transport. Nothing here is a new behaviour: each member is something `main.ts` already did.

/** The canvas of the renderer: what a hook write, a pointer and a resize read. `HTMLCanvasElement` is one. */
export interface PageCanvas extends EventTarget {
  setAttribute(name: string, value: string): void;
  dataset: Record<string, string | undefined>;
  getBoundingClientRect(): CanvasRect;
}

/** The part of `WebGLRenderer` the page uses. `WebGLRenderer` is one. */
export interface PageRenderer {
  readonly domElement: PageCanvas;
  render(scene: Object3D, camera: Camera): void;
  /** The frame loop, with the animation timestamp in ms; null stops it. */
  setAnimationLoop(callback: ((time: number) => void) | null): void;
  setPixelRatio(ratio: number): void;
  setSize(width: number, height: number): void;
}

/** The part of `window` the page uses. `window` is one. */
export interface PageWindow extends InputTarget {
  readonly innerWidth: number;
  readonly innerHeight: number;
  readonly devicePixelRatio: number;
}

/** What the model load gives the scene: the arena's scene, one view per champion in id order and its clip rig. */
export interface LoadedViews {
  /** The arena glb's scene, already in the (x, 0, -y) mapping. Absent: no arena model. */
  arena?: Object3D;
  /** One view per champion, in id order. */
  champions: Object3D[];
  /** One rig per champion view, in id order: empty for a view with no clips. */
  rigs: (ClipRig | null)[];
  /** The champions drawn with a realistic export, by champion id. */
  realistic?: Map<number, RealisticRig>;
  dispose?(): void;
}

/** What the match DOM is built from: the local champion and the arena of the match. */
export interface MatchDomSetup {
  /** The champion the local player plays (the menu over the match and the select links read it). */
  champion: string;
  arena: string;
}

/**
 * The DOM builders of a match, one call each. They run once per match, after the match is known (the local
 * start knows it at once, the online start at `matchStart`), and are the only DOM the starts need besides the
 * canvas: a test fakes them with the elements of `test-fake.ts`.
 */
export interface MatchDom {
  hud(roundsToWin: number, counterCap: number, models: readonly TooltipModel[], kit: KitDef | undefined): HudDom;
  scoreboard(champions: readonly ChampionState[], localTeam: ChampionState['team']): ScoreboardHandles;
  /**
   * The result panel. Local it holds the select links of the launch. Online it has none, since a link would
   * start a local match.
   */
  result(setup: MatchDomSetup, online: boolean): ResultHandles;
  /** The menu over the match, built hidden. Online it is the menu with friends, and `restart` leaves the room. */
  menu(setup: MatchDomSetup, online: boolean): { screen: Pick<Screen, 'isOpen' | 'open' | 'close'>; buttons: { resume: EventTarget; restart: EventTarget } };
}

/** Everything a start needs from the browser, built once by `main.ts`. */
export interface Page {
  readonly renderer: PageRenderer;
  readonly window: PageWindow;
  /** The three scene with its lights; a match adds its views. */
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly input: InputCore;
  readonly platform: Platform;
  /** The player's settings, loaded before the first frame. */
  readonly settings: PlayerSettings;
  readonly cameraRig: CameraRig;
  /** The address's `zoom`, NaN when it has none: a round start reads it again, with the stored zoom. */
  readonly addressZoom: number;
  /** The clock of the animation loop and of the net core's arrival times: `performance.now()`, in ms. */
  now(): number;
  /** The topmost screen over the match, or undefined: the match's keys, clicks and tooltips rest while there is one. */
  top(): string | undefined;
  /** Loads the arena model and one model per champion (a rejected load is a page error, as before). */
  loadViews(arena: ArenaDef, championIds: readonly string[], online: boolean): Promise<LoadedViews>;
  readonly dom: MatchDom;
}
