import { createMatchNumbers, createTeamSight, type ArenaDef, type ChampionState, type GameState, type MatchNumbers } from '@claudeline/sim';
import { Group } from 'three';
import { bindSoundUnlock, routeSounds } from './audio';
import {
  createCanvasRect,
  fitCameraRig,
  followCamera,
  groundAimFromPointer,
  refreshCanvasRect,
  startZoom,
  zoomAfterWheel,
  type GroundAim,
} from './camera';
import { ANIM_TEXTS, createAnims, updateAnims, updateAnimsAt, type DrawnTime } from './champion-anim';
import { createChampionLooks, lookMode, type ChampionLooks } from './champion-look';
import { poseChampion, type ClipRig } from './clip-sampler';
import { buildDebugOverlay, updateChampionCircles } from './debug-overlay';
import { createAreaViews, createProjectileViews } from './entity-views';
import { createFloorOverlay } from './floor-overlay';
import { CombatFeedback, flashText, flashTexts, routeEvents } from './feedback';
import { Fog, drawnMask, showChampions, type FogView } from './fog';
import { createGhostMarkers } from './ghost-markers';
import { REALISTIC_BAR_NORTH, REALISTIC_BAR_UP, createHealthBars } from './health-bars';
import { cmText, facingKey, facingText, intText, percentText } from './hook-text';
import { Hud } from './hud';
import { HudTooltips, tooltipModels } from './hud-tooltip';
import { counterCap, primeStatusReads } from './hud-views';
import { createImpactRings } from './impact-rings';
import { bindWheel, bindZoomKeys, bindInput } from './input';
import {
  createPoses,
  interpolatePoses,
  placeChampion,
  type AlphaClock,
  type Pose,
} from './interpolate';
import { createKillFeed } from './kill-feed';
import { createLaunchFlashes } from './launch-flash';
import { Menu, bindMenu, type MenuActions } from './menu';
import { ORB_TEXTS, createOrbView } from './orb-view';
import type { MatchDomSetup, Page } from './page';
import { createAimPreview } from './preview';
import { arenaBlockTest, planKit } from './preview-plan';
import { ResultScreen } from './result-screen';
import { Scoreboard } from './scoreboard';
import { bindScoreboard } from './scoreboard-dom';

// The scene of one match, shared by the local start (local-start.ts) and the online start (online-start.ts):
// the views, the HUD, the hooks, the camera, the controls and the draw. It owns no loop, no sim and no
// network. A start feeds it a `DrawFrame` (the state to show, the poses before it and the clock between them)
// and calls `draw`; the local start fills the frame from the sim it steps, the online start from the snapshot
// buffer. This is the body of what `main.ts` held before the split, moved with its comments and its order, so
// the frame path (and its allocation figures) is the one the heap probes measure.

/**
 * What a draw reads, in fields of one record the start updates, since a number passed to a call is boxed where
 * V8 does not inline it (client.md, the frame path). `state` is the tick shown: local the sim's state, online
 * the newest snapshot of the pair the render tick lies in.
 */
export interface DrawFrame {
  /** The state of the tick shown: hooks, HUD, flashes, bars and the camera's `alive` read it. */
  state: GameState;
  /** The poses of the tick before (local) or of snapshot A (online); the draw interpolates up to `state`. */
  previous: readonly Pose[];
  /** The fraction between `previous` and `state`: the poses and the projectile and area views read it. */
  alpha: AlphaClock;
  /** The tick the rings, the ghost markers and the flashes age by, with `tickAlpha` the fraction past it. */
  tick: number;
  tickAlpha: AlphaClock;
  /**
   * Online: the render tick as the drawn time of the clips (`updateAnimsAt`). Local: undefined, and the clips
   * read `(state.tick + alpha) / 60` as they always did (`updateAnims`).
   */
  drawn: DrawnTime | undefined;
  /** The scoreboard's numbers as the local team may know them: counted (local-numbers.ts), or the server's. */
  numbers: MatchNumbers;
}

export interface SceneInit {
  /** The state the views are built from: the champions, the kits, the arena and the match flow. */
  state: GameState;
  /** The champion the local player plays: any id, on either team. */
  localId: number;
  arena: ArenaDef;
  roundsToWin: number;
  /** The fog of the local team: a dev address may turn it off locally. Online it is filled from the snapshots. */
  fog: Fog;
  /** Online matches show no aim preview. */
  online: boolean;
  /** The first alpha clock of the frame: local the loop's clock, online a record the start updates. */
  alpha: AlphaClock;
}

export interface MatchScene {
  readonly frame: DrawFrame;
  /** The poses before the latest tick, which the local start captures into. */
  readonly previousPoses: Pose[];
  /** The ground point of the pointer, in whole centimetres: what the next input aims at. */
  readonly aim: GroundAim;
  readonly fog: Fog;
  readonly projectileViews: ReturnType<typeof createProjectileViews>;
  readonly areaViews: ReturnType<typeof createAreaViews>;
  readonly feedback: CombatFeedback;
  readonly orbView: ReturnType<typeof createOrbView>;
  readonly floorOverlay: ReturnType<typeof createFloorOverlay>;
  readonly ghosts: ReturnType<typeof createGhostMarkers>;
  readonly abilityTooltips: HudTooltips;
  readonly hud: Hud;
  readonly scoreboard: Scoreboard;
  readonly result: ResultScreen;
  /** Loads the models and adds the views. A rejected load is a page error. */
  loadModels(): Promise<void>;
  /** Reads the pointer into `aim`. No pointer or no ground hit keeps the last aim. */
  sampleAim(): void;
  /** The tick, phase, round and the local champion's position, facing and view hooks. */
  writeHooks(): void;
  /** The combat hooks: counts, flashes, the orb and the floor. */
  writeCombatHooks(): void;
  /** The HUD, the scoreboard and the result screen, from `frame.state`. */
  updateUi(): void;
  /**
   * The event pass of one tick: the feedback, the sounds and the orb. `state.events` is what it routes. `previous`:
   * the poses a teleport moves to its destination, given by the offline start only.
   */
  routeEvents(state: GameState, previous?: Pose[]): void;
  /** After the events of a step or a frame: the feedback gets ready once a countdown shows (`standReady`, feedback.ts). */
  standReady(state: GameState, tick: number): void;
  /** Draws the poses between `frame.previous` and `frame.state`, the views and the camera. Never steps anything. */
  draw(): void;
  render(): void;
  /** The attributes that say the first draw is done: the arena and the fog. */
  markReady(): void;
  /**
   * Builds the menu over the match from the controls the match shares and binds it, with the wheel, the zoom keys and
   * Tab. `actions` is what differs: the pause and the restart (local), or no pause and Leave (online).
   */
  bindControls(actions: Pick<MenuActions, 'setPaused' | 'restart'>): Menu;
}

export function createMatchScene(page: Page, init: SceneInit): MatchScene {
  const { state, localId, arena, roundsToWin, fog, online } = init;
  const { renderer, camera, cameraRig, input, platform, settings } = page;
  const canvas = renderer.domElement;
  const win = page.window;

  const champions = new Group();
  champions.name = 'Champions';
  page.scene.add(champions);
  const overlay = buildDebugOverlay(arena, state.champions.length);
  page.scene.add(overlay.group);

  const human = state.champions[localId];
  if (!human) throw new Error('match has no human champion');
  // `human` narrows only where the guard runs, not inside the functions below. She is the champion of the
  // state the scene was built from; `localChampion()` is the one of the state shown.
  const first: ChampionState = human;
  const setup: MatchDomSetup = { champion: human.championId, arena: arena.id };
  // The per-champion pip slots of the on-hit counter (rules.md section 2.6). The cap is kit
  // data, fixed for the match, so it is read once here and passed into the two views; the
  // frame path only reads the count out of the state.
  const counterCaps = state.champions.map((champion) => counterCap(state.kits, champion.championId));
  const localCounterCap = counterCaps[localId] ?? 0;
  // What gates an event's flash, ring and sound. Online the server has already left out what the team may not
  // hear, and the page has no sight of its own to ask, so a record with the fog off tells everything.
  const told: FogView = online ? { team: human.team, sight: createTeamSight() } : fog;
  const projectileViews = createProjectileViews(human.team);
  const areaViews = createAreaViews(human.team);
  const impactRings = createImpactRings();
  const healthBars = createHealthBars(state.champions, human.team, counterCaps);
  const killFeed = createKillFeed();
  // The flash at a realistic champion's launch point; a champion is bound to it once its export has loaded.
  const launchFlashes = createLaunchFlashes(state.champions, human.team);
  // The state of each champion's clips: the event pass writes its triggers, draw plays it.
  const anims = createAnims(state.champions.length);
  // The orb's warning ring and the orb, hidden until the sim's events show them.
  const orbView = createOrbView(state);
  // Getting ready for a round gives the camera its start zoom back (startRoundZoom below).
  const feedback = new CombatFeedback(state.champions, human.team, impactRings, killFeed, anims, orbView, () => {
    startRoundZoom();
  }, launchFlashes);
  // The unseen floor and the ghost markers of the fog (floor-overlay.ts, ghost-markers.ts): both hidden until the fog
  // shows what they draw. Both are built in every match, `fog=off` included, and neither is ever shown by a match without it.
  const floorOverlay = createFloorOverlay(arena);
  const ghosts = createGhostMarkers(state.champions, human.team);
  page.scene.add(floorOverlay.mesh, areaViews.group, projectileViews.group, impactRings.group, ghosts.group, healthBars.group, launchFlashes.group, orbView.group);
  // The aim and range preview of the local champion's kit (preview.ts): its plans are built here, once, and the
  // teleport marker asks the sim's own line of sight, bound to this match's arena. A champion with no kit has
  // none. The frame path only writes the pooled meshes. Online there is none (client.md, Online): the preview
  // reads the champion's cast of the state it was built for, and the online state is replaced by every snapshot.
  const localKit = state.kits.find((kit) => kit.id === human.championId);
  const aimPreview = localKit === undefined || online ? undefined : createAimPreview(planKit(localKit), human, arenaBlockTest(state));
  if (aimPreview !== undefined) {
    page.scene.add(aimPreview.group);
    aimPreview.prime();
  }

  // Built before the models load, so the HUD shows while they do. `localKit` is the one lookup of the kit, above.
  const hudDom = page.dom.hud(roundsToWin, localCounterCap, tooltipModels(state.kits, human.championId), localKit);
  const hud = new Hud(hudDom, state.champions, localId, killFeed, roundsToWin, localCounterCap);
  // The hover of the ability boxes: a hit test of the pointer against the box rectangles, which resize() reads.
  const abilityTooltips = new HudTooltips(hudDom.boxes, hudDom.tooltips);
  // The scoreboard shows while Tab is held (bindScoreboard, below). It reads the tallies of the feedback.
  // The status readers see every shape of a status before the first frame (hud-views.ts).
  primeStatusReads();
  const numbers = createMatchNumbers(state.champions, human.team);
  const scoreboard = new Scoreboard(page.dom.scoreboard(state.champions, human.team), feedback, numbers);
  const resultDom = page.dom.result(setup, online);
  const result = new ResultScreen(resultDom, human.team, roundsToWin);

  // Built hidden, like the result screen. The Menu itself is made in bindControls, once the loop exists.
  const menuDom = page.dom.menu(setup, online);

  // The canvas rect and the ground point of the last pointer sample. The rect is
  // copied once per resize, since a frame must not ask for a new DOMRect, and the
  // hit is written in place, never returned. Both are declared before resize(),
  // which already runs below. The hit starts as integers (Smis) and stays integer.
  const canvasRect = createCanvasRect();
  const aimHit: GroundAim = { x: 0, y: 0 };
  const aim: GroundAim = { x: human.aimX, y: human.aimY };

  const previousPoses = createPoses(state.champions.length);
  const drawnPoses = createPoses(state.champions.length);
  const frame: DrawFrame = {
    state,
    previous: previousPoses,
    alpha: init.alpha,
    tick: state.tick,
    tickAlpha: init.alpha,
    drawn: undefined,
    numbers,
  };
  // The local champion's drawn pose, which the camera follows.
  const drawnHuman = drawnPoses[localId];
  if (!drawnHuman) throw new Error('no drawn pose for the human champion');
  const humanPose: Pose = drawnHuman;

  function render(): void {
    renderer.render(page.scene, camera);
  }

  /** The local champion of the state shown. */
  function localChampion(): ChampionState {
    return frame.state.champions[localId] ?? first;
  }

  function resize(): void {
    renderer.setPixelRatio(Math.min(win.devicePixelRatio, 2));
    renderer.setSize(win.innerWidth, win.innerHeight);
    // The canvas fills #app, so only a resize moves its rect.
    refreshCanvasRect(canvasRect, canvas);
    // The HUD scales with the window, so only a resize moves the boxes under the hover.
    abilityTooltips.measure();
    fitCameraRig(cameraRig, camera, win.innerWidth, win.innerHeight, arena);
    // The frame path moves the camera to the champion; a resize only refits it, so put it back on her.
    const champion = localChampion();
    followCamera(camera, cameraRig, champion, champion.alive);
    render();
  }

  resize();
  win.addEventListener('resize', resize);

  // The scene test waits for this attribute.
  canvas.dataset['rendered'] = 'true';

  canvas.dataset['overlay'] = 'off';
  win.addEventListener('keydown', (event) => {
    const key = event as KeyboardEvent;
    if (key.code !== 'F3' || key.repeat) return;
    event.preventDefault();
    overlay.group.visible = !overlay.group.visible;
    render();
    canvas.dataset['overlay'] = overlay.group.visible ? 'on' : 'off';
  });

  input.setBindings(settings.bindings);
  // The HUD boxes show the keys that are bound, now and after a key is changed in the settings.
  hud.writeKeys(input.bindings);
  settings.onChange(() => {
    if (input.bindings === settings.bindings) return;
    input.setBindings(settings.bindings);
    hud.writeKeys(input.bindings);
  });
  platform.sound.setMuted(settings.muted);
  platform.sound.setVolume(settings.volume);
  bindSoundUnlock(win, platform.sound);
  // While a screen is over the match, no key or button of it reaches the match.
  bindInput(win, input, () => page.top() !== undefined);

  /** Reads the pointer into the aim point. No pointer or no ground hit keeps the last aim. */
  function sampleAim(): void {
    // The camera first, so the pointer's ground point is the one under the camera of this frame: the zoom
    // may have changed since the last draw, and the pose is the one drawn last (draw moves it again).
    followCamera(camera, cameraRig, humanPose, localChampion().alive);
    const pointer = input.pointer;
    if (!pointer) return;
    if (!groundAimFromPointer(camera, pointer, canvasRect, aimHit)) return;
    aim.x = aimHit.x;
    aim.y = aimHit.y;
  }

  // The hooks are written with setAttribute and text from tables made at startup
  // (hook-text.ts, flashTexts), and only when the value changed, so a steady frame
  // builds no string. A dataset write allocated about 100 B per window in the heap
  // probe, and a String(), a template or a toFixed() leaves garbage on every
  // change. The position is two hooks, p0x and p0y, since one "x,y" text cannot
  // come from a table, and so is every bar (data-bar0 to data-barN) and every
  // champion's clip state (data-anim0 to data-animN, one of the nine ANIM_TEXTS, or `x` while the champion's view is not drawn).
  // The p0 hooks are the local champion's, whichever id and team she has.
  const BAR_ATTRIBUTES = state.champions.map((_, id) => `data-bar${id}`);
  const FLASH_TEXTS = flashTexts(state.champions.length);
  // The champions whose views are drawn, as the mask of their ids (`data-seen`): the same table of texts as the flashes.
  const SEEN_TEXTS = FLASH_TEXTS;
  // The champions whose ghost markers show (`data-ghosts`), as the mask of their ids: the same table of texts again.
  const GHOST_TEXTS = FLASH_TEXTS;
  // Whether the unseen floor is drawn (`data-floor`), by its visibility: the index is the hook's code.
  const FLOOR_TEXTS = ['off', 'on'];
  const ANIM_ATTRIBUTES = state.champions.map((_, id) => `data-anim${id}`);
  // What the clip hook reads, by code: the nine clip texts, then `x` at HIDDEN_ANIM_CODE while the champion's view is
  // not drawn (the fog hides its clip as it hides its bar, which reads `x`).
  const HIDDEN_ANIM_CODE = ANIM_TEXTS.length;
  const ANIM_HOOK_TEXTS = [...ANIM_TEXTS, 'x'];
  // The last anim code written to each champion's hook, -1 before the first write.
  const wroteAnim = new Int8Array(state.champions.length).fill(-1);

  // The last value written to each of these hooks, so a steady frame builds no
  // strings. Fields of an object, not `let`s: a number in a closure slot is a new
  // heap number on every store. `facing` is the key in milliradians.
  const wrote = { tick: -1, x: NaN, y: NaN, facing: NaN, round: -1, phase: '', view: -1, seen: -1 };
  // The two views the camera has, the index into this table is the hook's code: `data-view` reads
  // `follow` while the camera follows the local champion and `arena` while it shows the whole arena
  // (zoom 1, or she is dead).
  const VIEW_TEXTS = ['follow', 'arena'];

  function writeHooks(): void {
    const state = frame.state;
    if (state.tick !== wrote.tick) {
      wrote.tick = state.tick;
      canvas.setAttribute('data-tick', intText(state.tick));
    }
    // The match phase and the round, for the e2e specs: a phase is the sim's own string.
    const match = state.match;
    if (match !== undefined) {
      if (match.phase !== wrote.phase) {
        wrote.phase = match.phase;
        canvas.setAttribute('data-phase', match.phase);
      }
      if (match.round !== wrote.round) {
        wrote.round = match.round;
        canvas.setAttribute('data-round', intText(match.round));
      }
    }
    const champion = state.champions[localId];
    if (!champion) return;
    const view = champion.alive && cameraRig.zoom < 1 ? 0 : 1;
    if (view !== wrote.view) {
      wrote.view = view;
      canvas.setAttribute('data-view', VIEW_TEXTS[view] as string);
    }
    const x = Math.round(champion.x * 100);
    if (x !== wrote.x) {
      wrote.x = x;
      canvas.setAttribute('data-p0x', cmText(x));
    }
    const y = Math.round(champion.y * 100);
    if (y !== wrote.y) {
      wrote.y = y;
      canvas.setAttribute('data-p0y', cmText(y));
    }
    const facing = facingKey(champion.facing);
    if (facing !== wrote.facing) {
      wrote.facing = facing;
      canvas.setAttribute('data-f0', facingText(facing));
    }
  }

  // The last value written to each combat hook, so the DOM is only touched on a change.
  const written = { projectiles: -1, areas: -1, hits: -1, deaths: -1, flashMask: -1, rings: -1, orb: -1, preview: -1, ghosts: -1, floor: -1, launches: -1 };

  function writeCombatHooks(): void {
    const state = frame.state;
    if (projectileViews.count !== written.projectiles) {
      written.projectiles = projectileViews.count;
      canvas.setAttribute('data-projectiles', intText(written.projectiles));
    }
    if (areaViews.count !== written.areas) {
      written.areas = areaViews.count;
      canvas.setAttribute('data-areas', intText(written.areas));
    }
    if (feedback.hits !== written.hits) {
      written.hits = feedback.hits;
      canvas.setAttribute('data-hits', intText(written.hits));
    }
    if (feedback.deaths !== written.deaths) {
      written.deaths = feedback.deaths;
      canvas.setAttribute('data-deaths', intText(written.deaths));
    }
    // The orb view's mode, one of the three ORB_TEXTS: hidden, warning (marker only) or up (collectible).
    if (orbView.mode !== written.orb) {
      written.orb = orbView.mode;
      canvas.setAttribute('data-orb', ORB_TEXTS[written.orb] as string);
    }
    // A flash is a mask of the champions that flash, and the fog hides a champion's hook with its view: an enemy hit
    // while it was seen keeps its bit for 8 ticks after it leaves sight, so the bit follows the marks.
    const mask = feedback.flashMask(frame.tick) & drawnMask(fog.championMarks(), state.champions.length);
    if (mask !== written.flashMask) {
      written.flashMask = mask;
      canvas.setAttribute('data-flashing', FLASH_TEXTS[mask] ?? flashText(mask));
    }
    const floor = floorOverlay.mesh.visible ? 1 : 0;
    if (floor !== written.floor) {
      written.floor = floor;
      canvas.setAttribute('data-floor', FLOOR_TEXTS[floor] as string);
    }
  }

  // Created after the champion views exist, in loadModels. draw never runs before then.
  let looks: ChampionLooks | undefined;
  // One per champion view, in id order: the sampler that poses the view's bones.
  const rigs: (ClipRig | null)[] = [];

  /**
   * Draws interpolated poses. Never steps anything. The fraction of the tick is the
   * clock's `alpha`, read by field in each callee: no raw double crosses a call here.
   */
  function draw(): void {
    const state = frame.state;
    interpolatePoses(frame.previous, state.champions, frame.alpha, drawnPoses);
    const local = state.champions[localId] ?? first;
    followCamera(camera, cameraRig, humanPose, local.alive);
    // The aim preview, from the drawn pose and the aim the sim was last given: `step` writes the input's aim to the
    // champion every step, so `first.aimX`/`aimY` is the self-cast key's own position (rounded, a tick behind a
    // walking champion) while it is held, and `input.selfCast` says so (the last mapping's flag, an integer): the
    // preview then draws the self ring for the shapes that depend on the direction. Only a draw changes the count, so
    // the hook is written here. With the preview key held the input's last mapping names the slot to preview
    // (`previewSlot` and `previewEx`, integers, -1 for none): its plan is drawn before it is cast, and is dimmed
    // when a held button would not start the cast, which `isReady` reads against the match's phase.
    const previewShapes =
      aimPreview === undefined
        ? 0
        : aimPreview.update(humanPose, first.aimX, first.aimY, input.selfCast, input.previewSlot, input.previewEx, state.match?.phase);
    if (previewShapes !== written.preview) {
      written.preview = previewShapes;
      canvas.setAttribute('data-preview', intText(previewShapes));
    }
    // The views of what the team does not see are not drawn (a hard cut), and `data-seen` reads the ones that are.
    const marks = fog.championMarks();
    const seen = showChampions(champions.children, marks);
    if (seen !== wrote.seen) {
      wrote.seen = seen;
      canvas.setAttribute('data-seen', SEEN_TEXTS[seen] as string);
    }
    const tick = frame.tick;
    for (let i = 0; i < drawnPoses.length; i++) {
      const pose = drawnPoses[i];
      const view = champions.children[i];
      if (!pose || !view) continue;
      placeChampion(view, pose);
      const champion = state.champions[i];
      if (champion) looks?.set(i, lookMode(feedback.isFlashing(i, tick), champion.alive));
    }
    // The clips: the state machine takes the triggers and moves on to the drawn time, then the sampler poses
    // each view's bones. Local the time is read from state.tick and the clock record inside; online it is the
    // render tick (`updateAnimsAt`, net core).
    const drawn = frame.drawn;
    if (drawn === undefined) updateAnims(anims, state, frame.alpha);
    else updateAnimsAt(anims, state.champions, drawn);
    for (let i = 0; i < rigs.length; i++) {
      const rig = rigs[i];
      const anim = anims[i];
      if (!anim) continue;
      if (rig) poseChampion(rig, anim);
      else feedback.realistic[i]?.draw(frame, drawnPoses[i]!, i);
      // A champion the team does not see reads `x`, not its clip; the clip itself is still maintained.
      const code = marks !== undefined && marks[i] !== 1 ? HIDDEN_ANIM_CODE : anim.code;
      if (code !== wroteAnim[i]) {
        wroteAnim[i] = code;
        canvas.setAttribute(ANIM_ATTRIBUTES[i] as string, ANIM_HOOK_TEXTS[code] as string);
      }
    }
    // After the views are placed and posed above: a flash sits on a joint of the pose drawn this frame.
    launchFlashes.draw(tick, frame.tickAlpha, marks);
    if (launchFlashes.visibleCount !== written.launches) {
      written.launches = launchFlashes.visibleCount;
      canvas.setAttribute('data-flashes', intText(written.launches));
    }
    projectileViews.draw(frame.alpha);
    areaViews.draw(frame.alpha);
    impactRings.draw(tick, frame.tickAlpha);
    // Only draw retires a ghost marker, as it retires a ring, so the mask is written here.
    ghosts.draw(tick, frame.tickAlpha);
    if (ghosts.mask !== written.ghosts) {
      written.ghosts = ghosts.mask;
      canvas.setAttribute('data-ghosts', GHOST_TEXTS[written.ghosts] as string);
    }
    // Only draw retires a ring, so the count is written here.
    if (impactRings.visibleCount !== written.rings) {
      written.rings = impactRings.visibleCount;
      canvas.setAttribute('data-rings', intText(written.rings));
    }
    if (healthBars.update(state.champions, drawnPoses, fog.championMarks())) {
      for (let id = 0; id < BAR_ATTRIBUTES.length; id++) {
        if (healthBars.changed(id)) canvas.setAttribute(BAR_ATTRIBUTES[id] as string, percentText(healthBars.percent(id)));
      }
    }
    updateChampionCircles(overlay, drawnPoses, fog.championMarks());
    render();
  }

  // A rejected load is not caught on purpose: it surfaces as a page error.
  async function loadModels(): Promise<void> {
    const loaded = await page.loadViews(arena, state.champions.map((champion) => champion.championId), online);
    if (loaded.dispose) {
      const dispose = loaded.dispose;
      const onHide = (event: Event): void => {
        if ((event as PageTransitionEvent).persisted) return;
        win.removeEventListener('pagehide', onHide);
        dispose();
      };
      win.addEventListener('pagehide', onHide);
    }
    if (loaded.realistic?.size) {
      const rigs = [...loaded.realistic];
      canvas.setAttribute('data-realistic', rigs.map(([id, rig]) => `${id}:${rig.id}`).join(' '));
      const hargrims = rigs.filter(([, rig]) => rig.id === 'hargrim').length;
      if (hargrims) canvas.setAttribute('data-hargrim-views', String(hargrims));
    }
    if (loaded.arena) page.scene.add(loaded.arena);
    // One view per champion in id order, so champions.children[i] is champion i.
    for (const view of loaded.champions) champions.add(view);
    loaded.realistic?.forEach((rig, id) => {
      feedback.realistic[id] = rig.motion;
      launchFlashes.bind(id, rig.root, rig.motion);
      // Only a champion whose realistic export loaded: one that fell back keeps the classic place.
      healthBars.anchor(id, rig.bar?.up ?? REALISTIC_BAR_UP, rig.bar?.north ?? REALISTIC_BAR_NORTH);
    });
    rigs.push(...loaded.rigs);
    looks = createChampionLooks(champions.children);
  }

  /**
   * Every round starts on the start zoom: the address's `zoom` when it has one, else the default zoom of the
   * settings (the stored one, or where the slider was left), as this arena needs it (`startZoom`). Called when
   * the scene is built, with the arena the match really has, and from the feedback's `getReady`, at the start of
   * a countdown, so it runs once per round; the wheel and the zoom keys then change the zoom until the next one.
   */
  function startRoundZoom(): void {
    cameraRig.zoom = page.addressZoom >= 0 ? page.addressZoom : startZoom(settings.zoom, arena.size.width);
    // The session zoom is on the canvas for the e2e specs, written here and not per frame: only a wheel, a
    // zoom key or a round start changes it.
    canvas.setAttribute('data-zoom', String(cameraRig.zoom));
  }
  startRoundZoom();
  /** One wheel step, from the wheel or a key: a negative delta zooms in, a positive one out. Returns whether it was taken. */
  function stepZoom(deltaY: number): boolean {
    if (page.top() !== undefined) return false;
    cameraRig.zoom = zoomAfterWheel(cameraRig.zoom, deltaY);
    canvas.setAttribute('data-zoom', String(cameraRig.zoom));
    return true;
  }

  const scene: MatchScene = {
    frame,
    previousPoses,
    aim,
    fog,
    projectileViews,
    areaViews,
    feedback,
    orbView,
    floorOverlay,
    ghosts,
    abilityTooltips,
    hud,
    scoreboard,
    result,
    loadModels,
    sampleAim,
    writeHooks,
    writeCombatHooks,
    updateUi() {
      hud.update(frame.state);
      scoreboard.update(frame.state, frame.numbers);
      result.update(frame.state);
    },
    standReady(state, tick) {
      feedback.standReady(state, tick);
    },
    routeEvents(state, previous) {
      routeEvents(state, feedback, told, previous);
      routeSounds(state, platform.sound, localId, told);
      // After the events: the warning becomes the orb when the state reads 1200 ticks of the round.
      orbView.sync(state);
    },
    draw,
    render,
    markReady() {
      canvas.dataset['arena'] = arena.id;
      // Whether the fog of war is on, for the e2e specs: a spec that reads an enemy's hook runs with `fog=off`.
      canvas.dataset['fog'] = fog.enabled ? 'on' : 'off';
    },
    bindControls(actions) {
      const built = new Menu(menuDom.screen, {
        ...actions,
        // Opening the menu hides the scoreboard along with the held keys.
        releaseInput() {
          input.releaseAll();
          scoreboard.hide();
        },
      });
      // Escape opens the menu only when nothing else is over the match.
      bindMenu(win, built, menuDom.buttons, () => page.top() === undefined);
      // The wheel and the zoom keys zoom, while no screen is over the match.
      bindWheel(win, stepZoom);
      bindZoomKeys(win, input, stepZoom);
      // Tab, while nothing else uses it.
      bindScoreboard(win, scoreboard, () => {
        const top = page.top();
        return top !== undefined && top !== 'result';
      });
      return built;
    },
  };
  return scene;
}
