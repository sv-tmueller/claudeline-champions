import { orbPointFor, parseArenaDef, step, type KitDef, type PlayerInput } from '@claudeline/sim';
import {
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import orbTable from '../../../data/orbs.json';
import { arenaById } from './arenas';
import { bindSoundUnlock, routeSounds } from './audio';
import { createBotDriver, createBotSights, updateBotSights } from './bot-driver';
import {
  CAMERA_VERTICAL_FOV_DEG,
  createCameraRig,
  createCanvasRect,
  fitCameraRig,
  followCamera,
  groundAimFromPointer,
  parseZoom,
  refreshCanvasRect,
  zoomAfterWheel,
  type GroundAim,
} from './camera';
import { ANIM_TEXTS, createAnims, updateAnims } from './champion-anim';
import { createChampionLooks, lookMode, type ChampionLooks } from './champion-look';
import { createClipRig, poseChampion, type ClipRig } from './clip-sampler';
import { buildDebugOverlay, updateChampionCircles } from './debug-overlay';
import { DEV_LAUNCH_KEYS, readDevLaunch } from './dev-launch';
import { createAreaViews, createProjectileViews } from './entity-views';
import { createFloorOverlay } from './floor-overlay';
import { Fog, drawnMask, showChampions } from './fog';
import { CombatFeedback, flashText, flashTexts, routeEvents } from './feedback';
import { createGhostMarkers } from './ghost-markers';
import { createHealthBars } from './health-bars';
import { cmText, facingKey, facingText, intText, percentText } from './hook-text';
import { Hud } from './hud';
import { buildHud } from './hud-dom';
import { HudTooltips, tooltipModels } from './hud-tooltip';
import { counterCap, primeStatusReads } from './hud-views';
import { createImpactRings } from './impact-rings';
import { createKillFeed } from './kill-feed';
import { createAimPreview } from './preview';
import { arenaBlockTest, planKit } from './preview-plan';
import { ORB_TEXTS, createOrbView } from './orb-view';
import { opensSelect, parseLaunch } from './launch';
import { LOCAL_SEED, createLocalMatch } from './match-setup';
import { bindInput, bindWheel, bindZoomKeys, createInputCore } from './input';
import { capturePoses, createPoses, interpolatePoses, placeChampion, type Pose } from './interpolate';
import { createFixedStepClock, STEP_MS } from './loop';
import { Menu } from './menu';
import { bindMenu, buildMenu } from './menu-dom';
import { arenaModelUrl, championModelUrl } from './models';
import { createBrowserPlatform, type SettingsStorage } from './platform';
import { buildResult } from './result-dom';
import { ResultScreen } from './result-screen';
import { runSelect } from './select-dom';
import { Scoreboard } from './scoreboard';
import { bindScoreboard, buildScoreboard } from './scoreboard-dom';
import './style.css';
import './hud.css';
import './result.css';
import './menu.css';
import './select.css';

const HUMAN_ID = 0;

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

// The standard match plays with the energy orb at the arena's row of data/orbs.json (rules.md 3.3), read
// through the sim's own check, so a bad row is a page error; an arena without a row plays without the orb.
// The sandbox scene ignores the point.
const { state, botIds } = createLocalMatch(launch, arena, kits, undefined, orbPointFor(orbTable, arena));
// The bots think here, in the main thread, once per tick before `step`.
const bots = createBotDriver(botIds, launch.difficulty, LOCAL_SEED);
const roundsToWin = state.match?.roundsToWin;
if (roundsToWin === undefined) throw new Error('the local match has no match flow');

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

const champions = new Group();
champions.name = 'Champions';
scene.add(champions);
const overlay = buildDebugOverlay(arena, state.champions.length);
scene.add(overlay.group);

const human = state.champions[HUMAN_ID];
if (!human) throw new Error('match has no human champion');
// `human` narrows only where the guard runs, not inside the functions below.
const localChampion = human;
// The per-champion pip slots of the on-hit counter (rules.md section 2.6). The cap is kit
// data, fixed for the match, so it is read once here and passed into the two views; the
// frame path only reads the count out of the state. Champion 0 is the local one.
const counterCaps = state.champions.map((champion) => counterCap(state.kits, champion.championId));
const localCounterCap = counterCaps[HUMAN_ID] ?? 0;
const projectileViews = createProjectileViews(human.team);
const areaViews = createAreaViews(human.team);
const impactRings = createImpactRings();
const healthBars = createHealthBars(state.champions, human.team, counterCaps);
const killFeed = createKillFeed();
// The state of each champion's clips: the event pass writes its triggers, draw plays it.
const anims = createAnims(state.champions.length);
// The orb's warning ring and the orb, hidden until the sim's events show them.
const orbView = createOrbView(state);
// A round start gives the camera its start zoom back (startZoom below); the sim's roundStarted event calls it.
const feedback = new CombatFeedback(state.champions, human.team, impactRings, killFeed, anims, orbView, () => {
  startRoundZoom();
});
// The unseen floor and the ghost markers of the fog (floor-overlay.ts, ghost-markers.ts): both hidden until the fog
// shows what they draw. Both are built in every match, `fog=off` included, and neither is ever shown by a match without it.
const floorOverlay = createFloorOverlay(arena);
const ghosts = createGhostMarkers(state.champions, human.team);
scene.add(floorOverlay.mesh, areaViews.group, projectileViews.group, impactRings.group, ghosts.group, healthBars.group, orbView.group);
// The aim and range preview of the local champion's kit (preview.ts): its plans are built here, once, and the
// teleport marker asks the sim's own line of sight, bound to this match's arena. A champion with no kit has
// none. The frame path only writes the pooled meshes.
const localKit = state.kits.find((kit) => kit.id === human.championId);
const aimPreview = localKit === undefined ? undefined : createAimPreview(planKit(localKit), human, arenaBlockTest(state));
if (aimPreview !== undefined) {
  scene.add(aimPreview.group);
  aimPreview.prime();
}

// Built before the models load, so the HUD shows while they do. `localKit` is the one lookup of the kit, above.
const hudDom = buildHud(
  hudRoot,
  roundsToWin,
  localCounterCap,
  tooltipModels(state.kits, human.championId),
  localKit,
);
const hud = new Hud(hudDom, state.champions, HUMAN_ID, killFeed, roundsToWin, localCounterCap);
// The hover of the ability boxes: a hit test of the pointer against the box rectangles, which resize() reads.
const abilityTooltips = new HudTooltips(hudDom.boxes, hudDom.tooltips);
// The scoreboard shows while Tab is held (bindScoreboard, below). It reads the tallies of the feedback.
// The status readers see every shape of a status before the first frame (hud-views.ts).
primeStatusReads();
const scoreboard = new Scoreboard(buildScoreboard(hudRoot, state.champions, human.team), feedback);
const result = new ResultScreen(buildResult(resultRoot, kitIds, arenas, launch), human.team, roundsToWin);

// Built hidden, like the result panel. The Menu itself is made at the end, once the loop exists.
const menuDom = buildMenu(menuRoot, kitIds, arenas, launch, kits);

const camera = new PerspectiveCamera(CAMERA_VERTICAL_FOV_DEG, 1, 0.1, 500);
// The canvas rect and the ground point of the last pointer sample. The rect is
// copied once per resize, since a frame must not ask for a new DOMRect, and the
// hit is written in place, never returned. Both are declared before resize(),
// which already runs below. The hit starts as integers (Smis) and stays integer.
const canvasRect = createCanvasRect();
const aimHit: GroundAim = { x: 0, y: 0 };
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

function render(): void {
  renderer.render(scene, camera);
}

function resize(): void {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  // The canvas fills #app, so only a resize moves its rect.
  refreshCanvasRect(canvasRect, renderer.domElement);
  // The HUD scales with the window, so only a resize moves the boxes under the hover.
  abilityTooltips.measure();
  fitCameraRig(cameraRig, camera, window.innerWidth, window.innerHeight, arena);
  // The frame path moves the camera to the champion; a resize only refits it, so put it back on her.
  followCamera(camera, cameraRig, localChampion, localChampion.alive);
  render();
}

resize();
window.addEventListener('resize', resize);

// The scene test waits for this attribute.
renderer.domElement.dataset['rendered'] = 'true';

renderer.domElement.dataset['overlay'] = 'off';
window.addEventListener('keydown', (event) => {
  if (event.code !== 'F3' || event.repeat) return;
  event.preventDefault();
  overlay.group.visible = !overlay.group.visible;
  render();
  renderer.domElement.dataset['overlay'] = overlay.group.visible ? 'on' : 'off';
});

const input = createInputCore();
input.setBindings(settings.bindings);
// The HUD boxes show the keys that are bound; the menu calls the same writer when a key is rebound or reset.
hud.writeKeys(input.bindings);
platform.sound.setMuted(settings.muted);
platform.sound.setVolume(settings.volume);
bindSoundUnlock(window, platform.sound);
bindInput(window, renderer.domElement, input);
// Dev builds only: Vite replaces the flag with false in a build, and the module
// goes with it, so a production page has no time scale.
const devLaunch = import.meta.env.DEV ? readDevLaunch(location.search) : undefined;
const clock = createFixedStepClock(devLaunch?.timeScale ?? 1);
// The fog of war (fog.ts): the local team's sight, written once a tick in stepSim, and what the views, the
// bars, the rings and the sounds read of it. A production page always has it; a dev page may say `fog=off`.
const fog = new Fog(human.team, devLaunch?.fog ?? true);
// What each team's bots see (F9): the human team's record is the fog's own and the other team's is one more,
// written after every step. With `fog=off` there is none, so the bots keep full vision, as the probe specs play.
const botSights = fog.enabled ? createBotSights(human.team, fog.sight) : undefined;

// The pose before the latest tick, the one being drawn, and the inputs array
// the sim reads. Champion 0 is the human, the bots write their own entries
// before every step, and an entry nobody writes is a missing input.
const previousPoses = createPoses(state.champions.length);
const drawnPoses = createPoses(state.champions.length);
const inputs: (PlayerInput | undefined)[] = state.champions.map(() => undefined);
// The local champion's drawn pose, which the camera follows.
const drawnHuman = drawnPoses[HUMAN_ID];
if (!drawnHuman) throw new Error('no drawn pose for the human champion');
const humanPose: Pose = drawnHuman;
let aimX = human.aimX;
let aimY = human.aimY;

/** Reads the pointer into the aim point. No pointer or no ground hit keeps the last aim. */
function sampleAim(): void {
  // The camera first, so the pointer's ground point is the one under the camera of this frame: the zoom
  // may have changed since the last draw, and the pose is the one drawn last (draw moves it again).
  followCamera(camera, cameraRig, humanPose, localChampion.alive);
  const pointer = input.pointer;
  if (!pointer) return;
  if (!groundAimFromPointer(camera, pointer, canvasRect, aimHit)) return;
  aimX = aimHit.x;
  aimY = aimHit.y;
}

// The hooks are written with setAttribute and text from tables made at startup
// (hook-text.ts, flashTexts), and only when the value changed, so a steady frame
// builds no string. A dataset write allocated about 100 B per window in the heap
// probe, and a String(), a template or a toFixed() leaves garbage on every
// change. The position is two hooks, p0x and p0y, since one "x,y" text cannot
// come from a table, and so is every bar (data-bar0 to data-barN) and every
// champion's clip state (data-anim0 to data-animN, one of the nine ANIM_TEXTS, or `x` while the champion's view is not drawn).
const canvas = renderer.domElement;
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
  const champion = state.champions[HUMAN_ID];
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
const written = { projectiles: -1, areas: -1, hits: -1, deaths: -1, flashMask: -1, rings: -1, orb: -1, preview: -1, ghosts: -1, floor: -1 };

function writeCombatHooks(): void {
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
  const mask = feedback.flashMask(state.tick) & drawnMask(fog.championMarks(), state.champions.length);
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

/**
 * Runs the sim. Never draws. The cursor is sampled once per frame, but the human's input is
 * mapped before every step: while the self-cast key is held the aim is the champion's own
 * position, and a cast reads it before she moves in that step, so a once-per-frame mapping
 * would drift by every step of a long frame (client.md, Input).
 */
function stepSim(steps: number): void {
  sampleAim();
  for (let i = 0; i < steps; i++) {
    inputs[HUMAN_ID] = input.toPlayerInput(aimX, aimY, human);
    capturePoses(state.champions, previousPoses);
    projectileViews.capture(state.projectiles);
    areaViews.capture(state.areas);
    // The bots read the sights written after the last step, which are the sights of this state.
    bots.think(state, inputs, botSights);
    step(state, inputs);
    // Every step: what the local team sees of the state after it (a dead local champion adds none, her living
    // allies do), then the events, which are routed by it: an unseen enemy makes no ring, flash or sound.
    fog.update(state);
    // The unseen floor, from the same sight (a refresh every third tick), and the ghost marker of an enemy that left it.
    floorOverlay.update(state, fog);
    ghosts.update(state, fog.championMarks());
    // And what the other team sees, for its bots at the next think.
    if (botSights) updateBotSights(state, botSights, localChampion.team);
    // Every step: the sim clears its events at the start of the next one.
    routeEvents(state, feedback, fog);
    routeSounds(state, platform.sound, HUMAN_ID, fog);
    // After the events: the warning becomes the orb when the state reads 1200 ticks of the round.
    orbView.sync(state);
  }
  // `step` replaces the projectile and area arrays, so read them fresh here.
  projectileViews.sync(state.projectiles, fog.projectileMarks());
  areaViews.sync(state.areas, fog.areaMarks());
  writeHooks();
  writeCombatHooks();
  hud.update(state);
  scoreboard.update(state);
  result.update(state);
}

// Created after the champion views exist, in loadModels. draw never runs before then.
let looks: ChampionLooks | undefined;
// One per champion view, in id order: the sampler that poses the view's bones.
const rigs: ClipRig[] = [];

/**
 * Draws interpolated poses. Never steps the sim. The fraction of the tick is the
 * clock's `alpha`, read by field in each callee: no raw double crosses a call here.
 */
function draw(): void {
  interpolatePoses(previousPoses, state.champions, clock, drawnPoses);
  followCamera(camera, cameraRig, humanPose, localChampion.alive);
  // The aim preview, from the drawn pose and the aim the sim was last given: `step` writes the input's aim to the
  // champion every step, so `localChampion.aimX`/`aimY` is the self-cast key's own position (rounded, a tick behind a
  // walking champion) while it is held, and `input.selfCast` says so (the last mapping's flag, an integer): the
  // preview then draws the self ring for the shapes that depend on the direction. Only a draw changes the count, so
  // the hook is written here.
  const previewShapes = aimPreview === undefined ? 0 : aimPreview.update(humanPose, localChampion.aimX, localChampion.aimY, input.selfCast);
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
  for (let i = 0; i < drawnPoses.length; i++) {
    const pose = drawnPoses[i];
    const view = champions.children[i];
    if (!pose || !view) continue;
    placeChampion(view, pose);
    const champion = state.champions[i];
    if (champion) looks?.set(i, lookMode(feedback.isFlashing(i, state.tick), champion.alive));
  }
  // The clips: the state machine takes the triggers and moves on to the drawn time, read from
  // state.tick and the clock record inside, then the sampler poses each view's bones.
  updateAnims(anims, state, clock);
  for (let i = 0; i < rigs.length; i++) {
    const rig = rigs[i];
    const anim = anims[i];
    if (!rig || !anim) continue;
    poseChampion(rig, anim);
    // A champion the team does not see reads `x`, not its clip; the clip itself is still maintained.
    const code = marks !== undefined && marks[i] !== 1 ? HIDDEN_ANIM_CODE : anim.code;
    if (code !== wroteAnim[i]) {
      wroteAnim[i] = code;
      canvas.setAttribute(ANIM_ATTRIBUTES[i] as string, ANIM_HOOK_TEXTS[code] as string);
    }
  }
  projectileViews.draw(clock);
  areaViews.draw(clock);
  impactRings.draw(state.tick, clock);
  // Only draw retires a ghost marker, as it retires a ring, so the mask is written here.
  ghosts.draw(state.tick, clock);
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

function frame(now: number): void {
  const steps = clock.advance(now);
  if (steps > 0) stepSim(steps);
  draw();
  // Every frame, since the pointer can move while the sim does not step. A resting pointer is one compare.
  abilityTooltips.update(input.pointer);
}

// The timestamp of the dev-only probe hook below, in the same closure as frame.
// Set once from performance.now() on the first call (the paused fake clock in
// combat.spec, in a warm-up window), so the first probe frame moves the loop
// clock forward; later frames read no clock.
let probeNow = -1;

/**
 * Runs `count` frames with synthetic timestamps one sim tick apart, without the
 * animation loop. Only the dev-only hook calls it, and a build drops it. The
 * heap probe counts this function like the rest of main.ts: V8 inlines the frame
 * into it, so the frame's bytes land here, and the hook's own cost is 9 to
 * 18 B per frame (see testing.md).
 */
function frameMany(count: number): void {
  if (probeNow < 0) probeNow = performance.now();
  for (let i = 0; i < count; i++) {
    probeNow += STEP_MS;
    frame(probeNow);
  }
}

// A rejected load is not caught on purpose: it surfaces as a page error.
async function loadModels(): Promise<void> {
  const loader = new GLTFLoader();
  // Each distinct champion model loads once, however many champions use it.
  const urls = [...new Set(state.champions.map((champion) => championModelUrl(champion.championId)))];
  const [arenaGltf, ...championGltfs] = await Promise.all([
    loader.loadAsync(arenaModelUrl(arena.id)),
    ...urls.map((url) => loader.loadAsync(url)),
  ]);
  // The arena glb already uses the (x, 0, -y) mapping.
  if (arenaGltf) scene.add(arenaGltf.scene);
  // One view per champion in id order, so champions.children[i] is champion i.
  for (const champion of state.champions) {
    const gltf = championGltfs[urls.indexOf(championModelUrl(champion.championId))];
    if (!gltf) throw new Error(`no model loaded for ${champion.championId}`);
    // SkeletonUtils.clone gives each view its own skeleton; Object3D.clone shares one.
    const view = cloneSkinned(gltf.scene);
    // The rig binds the six clips of the model to this view's bones, by name, and turns culling
    // off on its skinned meshes. A model without one of the clips is a page error here.
    rigs.push(createClipRig(view, gltf.animations));
    champions.add(view);
  }
  looks = createChampionLooks(champions.children);
}

await loadModels();
capturePoses(state.champions, previousPoses);
writeHooks();
writeCombatHooks();
hud.update(state);
scoreboard.update(state);
result.update(state);
if (import.meta.env.DEV) {
  // Dev builds only: Vite replaces the flag with false in a build and drops the
  // branch and the chunk, so F4, Shift+F4 and the probe hook never ship.
  const { bindDebugShot, fireDebugArea, fireDebugShot } = await import('./debug-shot');
  bindDebugShot(
    window,
    renderer.domElement,
    () => fireDebugShot(state, HUMAN_ID, aimX, aimY),
    // Shift+F4: a fused one-hit area at the aim, for the armed look of e2e/fuse.spec.ts.
    () => fireDebugArea(state, HUMAN_ID, aimX, aimY),
  );
  // The heap probe of e2e/combat.spec.ts runs frames through this hook instead of
  // the animation loop, see frameMany. The hook only forwards a frame count.
  (window as unknown as { __runProbeFrames: (frames: number) => void }).__runProbeFrames = (frames) => {
    frameMany(frames);
  };
  // The fog spec (e2e/fog.spec.ts) needs a bolt or an area of an enemy, which no kit of its sandbox can cast:
  // F4's shot and Shift+F4's area, owned by any champion, aimed at a point in centimetres. Returns the entity id.
  (
    window as unknown as { __fireDebugFrom: (ownerId: number, area: boolean, xcm: number, ycm: number) => number | null }
  ).__fireDebugFrom = (ownerId, area, xcm, ycm) =>
    area ? fireDebugArea(state, ownerId, xcm, ycm) : fireDebugShot(state, ownerId, xcm, ycm);
  // The unseen floor's bytes, one a cell (255 where no living ally sees it), for e2e/fog.spec.ts: the texture is the
  // GPU's, and the spec reads what the refresh wrote. A copy, so the spec never holds the live array.
  (window as unknown as { __floorBytes: () => number[] }).__floorBytes = () => Array.from(floorOverlay.bytes);
}
// Draw once so the arena and champions are on the canvas before the hook.
draw();
renderer.domElement.dataset['arena'] = arena.id;
// Whether the fog of war is on, for the e2e specs: a spec that reads an enemy's hook runs with `fog=off`.
renderer.domElement.dataset['fog'] = fog.enabled ? 'on' : 'off';

// The Escape menu pauses by stopping the animation loop: no frame runs, so the sim,
// the bots and the views stop with it, and the canvas keeps its last picture. On
// resume the clock forgets its last timestamp, so the pause is never caught up.
// Nothing here runs per frame. Restart reloads the page: the address is the setup.
const menu = new Menu(menuDom.handles, input, platform, {
  setPaused(on) {
    if (on) {
      // No frame runs while the menu is open, so nothing else would hide a tooltip that shows.
      abilityTooltips.hide();
      renderer.setAnimationLoop(null);
    } else {
      clock.reset();
      renderer.setAnimationLoop(frame);
    }
  },
  restart: () => location.reload(),
  // Opening the menu hides the scoreboard along with the held keys.
  releaseInput() {
    input.releaseAll();
    scoreboard.hide();
  },
  bindingsChanged: (bindings) => hud.writeKeys(bindings),
}, settings.muted, settings.volume, settings.zoom);
bindMenu(window, menu, menuDom.buttons);
// The wheel and the zoom keys zoom, while the menu is closed. The session zoom is on the canvas for the e2e
// specs, written here and not per frame: only a wheel or a zoom key changes it.
canvas.setAttribute('data-zoom', String(cameraRig.zoom));
/**
 * Every round starts on the start zoom: the address's `zoom` when it has one, else the default zoom the menu
 * holds (the stored one, or the slider's last save). Called from the sim's roundStarted event, so it runs once
 * per round and never in a frame; the wheel and the zoom keys then change the zoom until the next round.
 */
function startRoundZoom(): void {
  cameraRig.zoom = addressZoom >= 0 ? addressZoom : menu.defaultZoom;
  canvas.setAttribute('data-zoom', String(cameraRig.zoom));
}
/** One wheel step, from the wheel or a key: a negative delta zooms in, a positive one out. Returns whether it was taken. */
function stepZoom(deltaY: number): boolean {
  if (menu.isOpen) return false;
  cameraRig.zoom = zoomAfterWheel(cameraRig.zoom, deltaY);
  canvas.setAttribute('data-zoom', String(cameraRig.zoom));
  return true;
}
bindWheel(window, stepZoom);
bindZoomKeys(window, input, stepZoom);
// Tab, while the menu is closed.
bindScoreboard(window, scoreboard, () => menu.isOpen);
renderer.setAnimationLoop(frame);
