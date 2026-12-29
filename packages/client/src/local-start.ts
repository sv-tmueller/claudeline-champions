import { step, type ArenaDef, type KitDef, type OrbPoint, type PlayerInput } from '@claudeline/sim';
import { createBotDriver, createBotSights, updateBotSights } from './bot-driver';
import type { DevLaunch } from './dev-launch';
import { Fog } from './fog';
import { capturePoses, spawnCount } from './interpolate';
import type { Launch } from './launch';
import { createLocalNumbers } from './local-numbers';
import { createFixedStepClock, STEP_MS } from './loop';
import { LOCAL_SEED, createLocalMatch } from './match-setup';
import { createMatchScene } from './match-scene';
import type { Page } from './page';

// The local start: the match against bots that the page played before the online path existed. It owns the
// sim, the bots, the fixed-step loop and the dev hooks, and feeds the shared match scene (match-scene.ts)
// from the state it steps. It is the body of what `main.ts` held, moved and not rewritten: the order of the
// work, the comments and the frame path are the ones the e2e specs and the heap probes measure.

/** The local human is champion 0, on team A. The online start takes any id (`matchStart.you`). */
const HUMAN_ID = 0;

export interface LocalStartOptions {
  launch: Launch;
  arena: ArenaDef;
  kits: readonly KitDef[];
  /** The energy orb point of the arena's row of data/orbs.json, if it has one. */
  orb: OrbPoint | undefined;
  /** The dev-only parameters of the address, in a dev build. */
  devLaunch: DevLaunch | undefined;
}

export async function startLocal(page: Page, options: LocalStartOptions): Promise<void> {
  const { launch, arena, devLaunch } = options;
  const { renderer, input } = page;

  // The standard match plays with the energy orb at the arena's row of data/orbs.json (rules.md 3.3), read
  // through the sim's own check, so a bad row is a page error; an arena without a row plays without the orb.
  // The sandbox scene ignores the point.
  const { state, botIds } = createLocalMatch(launch, arena, options.kits, undefined, options.orb);
  const roundsToWin = state.match?.roundsToWin;
  if (roundsToWin === undefined) throw new Error('the local match has no match flow');

  const human = state.champions[HUMAN_ID];
  if (!human) throw new Error('match has no human champion');
  // `human` narrows only where the guard runs, not inside the functions below.
  const localChampion = human;

  // The bots think here, in the main thread, once per tick before `step`. Each team has its own difficulty.
  const bots = createBotDriver(
    botIds,
    (id) => (state.champions[id]?.team === human.team ? launch.allyDifficulty : launch.difficulty),
    LOCAL_SEED,
  );

  // The dev time scale, in a dev build only (`devLaunch` is undefined in a build): a production page runs at 1.
  const clock = createFixedStepClock(devLaunch?.timeScale ?? 1);
  // The fog of war (fog.ts): the local team's sight, written once a tick in stepSim, and what the views, the
  // bars, the rings and the sounds read of it. A production page always has it; a dev page may say `fog=off`.
  const fog = new Fog(human.team, devLaunch?.fog ?? true);
  // What each team's bots see (F9): the human team's record is the fog's own and the other team's is one more,
  // written after every step. With `fog=off` there is none, so the bots keep full vision, as the probe specs play.
  const botSights = fog.enabled ? createBotSights(human.team, fog.sight) : undefined;

  const scene = createMatchScene(page, { state, localId: HUMAN_ID, arena, roundsToWin, fog, online: false, alpha: clock });
  const canvas = renderer.domElement;
  const frameRecord = scene.frame;
  // Of the whole state, whatever the fog hides: what the team may know of it is what the count writes.
  const numbers = createLocalNumbers(state, human.team, frameRecord.numbers);

  // The inputs array the sim reads. Champion 0 is the human, the bots write their own entries
  // before every step, and an entry nobody writes is a missing input.
  const inputs: (PlayerInput | undefined)[] = state.champions.map(() => undefined);

  /**
   * Runs the sim. Never draws. The cursor is sampled once per frame, but the human's input is
   * mapped before every step: while the self-cast key is held the aim is the champion's own
   * position, and a cast reads it before she moves in that step, so a once-per-frame mapping
   * would drift by every step of a long frame (client.md, Input).
   */
  function stepSim(steps: number): void {
    scene.sampleAim();
    for (let i = 0; i < steps; i++) {
      inputs[HUMAN_ID] = input.toPlayerInput(scene.aim.x, scene.aim.y, human);
      capturePoses(state.champions, scene.previousPoses);
      scene.projectileViews.capture(state.projectiles);
      scene.areaViews.capture(state.areas);
      // The bots read the sights written after the last step, which are the sights of this state.
      bots.think(state, inputs, botSights);
      const spawned = spawnCount(state.match);
      step(state, inputs);
      numbers.count(state);
      // A countdown that began put everyone back at the spawns in this step: nothing is left to blend from.
      if (spawnCount(state.match) !== spawned) capturePoses(state.champions, scene.previousPoses);
      // Every step: what the local team sees of the state after it (a dead local champion adds none, her living
      // allies do), then the events, which are routed by it: an unseen enemy makes no ring, flash or sound.
      fog.update(state);
      // The unseen floor, from the same sight (a refresh every third tick), and the ghost marker of an enemy that left it.
      scene.floorOverlay.update(state, fog);
      scene.ghosts.update(state, fog.championMarks());
      // And what the other team sees, for its bots at the next think.
      if (botSights) updateBotSights(state, botSights, localChampion.team);
      // Every step: the sim clears its events at the start of the next one. The feedback, the sounds and the orb
      // (after the events: the warning becomes the orb when the state reads 1200 ticks of the round).
      scene.routeEvents(state, scene.previousPoses);
      scene.standReady(state, state.tick);
    }
    // `step` replaces the projectile and area arrays, so read them fresh here.
    scene.projectileViews.sync(state.projectiles, fog.projectileMarks());
    scene.areaViews.sync(state.areas, fog.areaMarks());
    frameRecord.tick = state.tick;
    scene.writeHooks();
    scene.writeCombatHooks();
    scene.updateUi();
  }

  function frame(now: number): void {
    const steps = clock.advance(now);
    if (steps > 0) stepSim(steps);
    scene.draw();
    // Every frame, since the pointer can move while the sim does not step. A resting pointer is one compare.
    // Not under a screen: the pointer rests on the screen, not on the box under it.
    if (page.top() === undefined) scene.abilityTooltips.update(input.pointer);
  }

  // The timestamp of the dev-only probe hook below, in the same closure as frame.
  // Set once from performance.now() on the first call (the paused fake clock in
  // combat.spec, in a warm-up window), so the first probe frame moves the loop
  // clock forward; later frames read no clock.
  let probeNow = -1;

  /**
   * Runs `count` frames with synthetic timestamps one sim tick apart, without the
   * animation loop. Only the dev-only hook calls it, and a build drops it. The
   * heap probe counts this function like the rest of this file: V8 inlines the frame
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

  await scene.loadModels();
  capturePoses(state.champions, scene.previousPoses);
  scene.writeHooks();
  scene.writeCombatHooks();
  scene.updateUi();
  if (import.meta.env.DEV) {
    // Dev builds only: Vite replaces the flag with false in a build and drops the
    // branch and the chunk, so F4, Shift+F4 and the probe hook never ship.
    const { bindDebugShot, fireDebugArea, fireDebugShot } = await import('./debug-shot');
    bindDebugShot(
      page.window,
      canvas,
      () => fireDebugShot(state, HUMAN_ID, scene.aim.x, scene.aim.y),
      // Shift+F4: a fused one-hit area at the aim, for the armed look of e2e/fuse.spec.ts.
      () => fireDebugArea(state, HUMAN_ID, scene.aim.x, scene.aim.y),
    );
    // The heap probe of e2e/combat.spec.ts runs frames through this hook instead of
    // the animation loop, see frameMany. The hook only forwards a frame count.
    (page.window as unknown as { __runProbeFrames: (frames: number) => void }).__runProbeFrames = (frames) => {
      frameMany(frames);
    };
    // The fog spec (e2e/fog.spec.ts) needs a bolt or an area of an enemy, which no kit of its sandbox can cast:
    // F4's shot and Shift+F4's area, owned by any champion, aimed at a point in centimetres. Returns the entity id.
    (
      page.window as unknown as { __fireDebugFrom: (ownerId: number, area: boolean, xcm: number, ycm: number) => number | null }
    ).__fireDebugFrom = (ownerId, area, xcm, ycm) =>
      area ? fireDebugArea(state, ownerId, xcm, ycm) : fireDebugShot(state, ownerId, xcm, ycm);
    // The unseen floor's bytes, one a cell (255 where no living ally sees it), for e2e/fog.spec.ts: the texture is the
    // GPU's, and the spec reads what the refresh wrote. A copy, so the spec never holds the live array.
    (page.window as unknown as { __floorBytes: () => number[] }).__floorBytes = () => Array.from(scene.floorOverlay.bytes);
  }
  // Draw once so the arena and champions are on the canvas before the hook.
  scene.draw();
  scene.markReady();

  // The menu pauses by stopping the animation loop: no frame runs, so the sim,
  // the bots and the views stop with it, and the canvas keeps its last picture. On
  // resume the clock forgets its last timestamp, so the pause is never caught up.
  // Nothing here runs per frame. Restart reloads the page: the address is the setup.
  scene.bindControls({
    setPaused(on) {
      if (on) {
        // No frame runs while the menu is open, so nothing else would hide a tooltip that shows.
        scene.abilityTooltips.hide();
        renderer.setAnimationLoop(null);
      } else {
        clock.reset();
        renderer.setAnimationLoop(frame);
      }
    },
    restart: () => location.reload(),
  });
  renderer.setAnimationLoop(frame);
}
