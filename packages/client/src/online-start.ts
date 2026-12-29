import {
  decodeServerMessage,
  encodeClientMessage,
  type EventBatch,
  type MatchStartMessage,
  type SnapshotMessage,
  type SnapshotState,
} from '@claudeline/protocol';
import { createMatch, type ChampionState, type GameState, type PlayerInput, type SimEvent } from '@claudeline/sim';
import { Fog } from './fog';
import { capturePoses, spawnCount } from './interpolate';
import { createLinkWatch } from './net/link-watch';
import type { SelfPosition } from './input';
import { createFixedStepClock } from './loop';
import { createMatchScene, type MatchScene } from './match-scene';
import { createEventRelease } from './net/event-release';
import { createInputSender } from './net/input-sender';
import { createRenderClock } from './net/render-clock';
import { createSnapshotBuffer, type BufferView } from './net/snapshot-buffer';
import type { Transport } from './net/transport';
import type { Page } from './page';

// The online start (online design section 9, package P4b): the match as the server plays it. There is no sim
// here: the loop samples the input at 60 Hz and sends it, and draws the snapshots the net core holds (P4a:
// the buffer, the render clock, the event release, the input sender) through the same match scene the local
// start uses. The state shown is snapshot B of the pair the render tick lies in, the poses before it are
// snapshot A's, and the events of a batch are routed when the render tick reaches its tick. The fog is the
// server's: its snapshots and batches hold what the team may know, and `hidden` names who is not there.
//
// The transport and the `matchStart` are the online screen's: `main.ts` hands them over once the server has
// started the match, and a unit test hands this start a fake transport.

export interface OnlineStartOptions {
  /**
   * What Leave does after it has told the server and closed the transport: the page returns to the online
   * start screen (`main.ts` loads it). The match path itself stays quiet.
   */
  onLeave(): void;
  /** The connection is gone, or the seat went to another tab. Once. */
  onLost(why: 'lost' | 'elsewhere'): void;
}

/** How often the connection is looked at: by a timer, since the frame loop stops in a hidden tab. */
const LINK_CHECK_MS = 1000;

export interface OnlineSession {
  /** The scene the snapshots are drawn into. */
  readonly scene: MatchScene;
  /** Sends `leave`, closes the transport, stops the input and the frame loop and calls `onLeave`. Once. */
  leave(): void;
}

const NO_EVENTS: SimEvent[] = [];

/** The champions a snapshot hides, bit `i` for champion `i`. */
function hiddenMask(state: SnapshotState): number {
  const hidden = state.hidden;
  let mask = 0;
  if (hidden !== undefined) for (let i = 0; i < hidden.length; i++) mask |= 1 << (hidden[i] as number);
  return mask;
}

export async function startOnline(
  page: Page,
  transport: Transport,
  start: MatchStartMessage,
  options: OnlineStartOptions,
): Promise<OnlineSession> {
  const { renderer, input } = page;

  const buffer = createSnapshotBuffer();
  const renderClock = createRenderClock(start.renderDelay);
  const release = createEventRelease();
  const sender = createInputSender(transport);
  // False after Leave, after `matchEnd` and when the transport closes: no more inputs go out.
  let sending = true;

  const link = createLinkWatch(page.now());
  // The match is watched until it ends, and the connection is given up once: lost, taken over, or left.
  let watching = true;
  let gone = false;
  let checking: ReturnType<typeof setInterval> | undefined;

  function stopWatching(): void {
    watching = false;
    clearInterval(checking);
  }

  function lose(why: 'lost' | 'elsewhere'): void {
    if (gone) return;
    gone = true;
    sending = false;
    stopWatching();
    transport.close();
    options.onLost(why);
  }

  function checkLink(): void {
    if (watching && link.lost(page.now())) lose('lost');
  }

  // The handlers first: a snapshot can arrive while the models load, and the net core keeps it. The first
  // draw waits for the loop, which starts when the models are in.
  transport.setHandlers({
    open() {},
    message(text) {
      const result = decodeServerMessage(text);
      if (!result.ok) return;
      const message = result.message;
      link.heard(page.now());
      if (message.t === 'snapshot') onSnapshot(message);
      else if (message.t === 'matchEnd') {
        sending = false;
        // The server sends no snapshots in the lobby.
        stopWatching();
      } else if (message.t === 'error' && message.code === 'badToken' && message.fatal) lose('elsewhere');
    },
    closed() {
      sending = false;
      link.closed();
      checkLink();
    },
  });

  // The state the views are built from: the server's own match at tick 0, rebuilt from `matchStart`. The seed
  // does not matter, since every snapshot replaces what it makes. Its arena and kits are the ones the server's
  // state has (`createMatch` keeps a copy of the arena and the kits the players use).
  const initial = createMatch(start.config, start.arena, 0, start.kits);
  const roundsToWin = initial.match?.roundsToWin;
  if (roundsToWin === undefined) throw new Error('the online match has no match flow');

  // What the frame reads between the pair of snapshots: the buffer's own record (alpha) replaces this once
  // the first snapshot is drawn; the tick and the drawn time are fields written every frame.
  const tickClock = { alpha: 0 };
  const drawnTime = { ticks: 0 };
  const scene = createMatchScene(page, {
    state: initial,
    localId: start.you,
    arena: initial.arena,
    roundsToWin,
    fog: new Fog(initial.champions[start.you]?.team ?? 'A', true),
    online: true,
    alpha: tickClock,
  });
  const frameRecord = scene.frame;

  // The local champion of the newest snapshot, whose position the self-cast aim takes (no prediction: it is
  // where the server last said she was).
  let self: SelfPosition = initial.champions[start.you] ?? { x: 0, y: 0 };

  function onSnapshot(message: SnapshotMessage): void {
    renderClock.onSnapshot(message.tick, page.now());
    buffer.add(message);
    release.add(message.events);
    self = message.state.champions[start.you] ?? self;
  }

  // The two records of the state, each made once and refilled in place, so a pair or a batch copies no state:
  // `shownState` is what the views read (a snapshot's, with the arena and kits of the match and no events),
  // `routedState` what the event routing reads (the same, with the tick and the events of one batch).
  const shownState: GameState = { ...initial, events: NO_EVENTS };
  const routedState: GameState = { ...initial, events: NO_EVENTS };

  /** Refills `target` with the fields of a snapshot's state. The arena and the kits are the match's, fixed. */
  function fillState(target: GameState, source: SnapshotState): void {
    target.tick = source.tick;
    target.rng = source.rng;
    target.champions = source.champions;
    target.nextEntityId = source.nextEntityId;
    target.projectiles = source.projectiles;
    target.areas = source.areas;
    target.casts = source.casts;
    // `match` and `hidden` are assigned even when undefined, so the record keeps its shape (a `delete` would
    // make it a dictionary object). No client reader tells a missing key from an undefined one; the match flow
    // the start needs is checked above, on the state `matchStart` builds.
    target.match = source.match;
    target.hidden = source.hidden;
  }

  // A player who returns starts in the middle of the match: what came before is taken from the first pair.
  let resumed = false;

  // The pair of snapshots drawn last, so the entity views are told once a pair, not once a frame.
  let shownA: SnapshotMessage | null = null;
  let shownB: SnapshotMessage | null = null;
  /** The champions the pair drawn last hid in its B (`hiddenMask`). */
  let shownHidden = 0;
  /**
   * The poses before: A's record of each champion, or B's for one that A hides, and B's for everyone when a countdown
   * began between A and B. Refilled per pair.
   */
  const before: ChampionState[] = initial.champions.slice();

  /**
   * Puts the pair the render tick lies in into the frame, and the views of the entities between its snapshots.
   * Says whether the pair is a new one.
   */
  function showPair(view: BufferView): boolean {
    const a = view.a as SnapshotMessage;
    const b = view.b as SnapshotMessage;
    frameRecord.alpha = view;
    if (a === shownA && b === shownB) return false;
    // The rings of a round go in the pause after it, which a page in the background never drew.
    if (b.state.match?.round !== shownB?.state.match?.round) scene.ghosts.update(b.state, undefined);
    shownA = a;
    shownB = b;
    // The state shown is B's, the newer of the pair.
    fillState(shownState, b.state);
    frameRecord.state = shownState;
    frameRecord.numbers = b.numbers;
    // A hidden champion's record is zeroed: nothing may slide from it, so it starts where B has it.
    const hiddenA = hiddenMask(a.state);
    const champions = b.state.champions;
    // Put back at the spawns since A, even when a stall skipped the countdown itself: nothing is left to blend from.
    const spawned = spawnCount(a.state.match) !== spawnCount(b.state.match);
    for (let i = 0; i < champions.length; i++) {
      before[i] = (spawned || (hiddenA & (1 << i)) !== 0 ? champions[i] : a.state.champions[i]) as ChampionState;
    }
    frameRecord.previous = before;
    scene.fog.fromServer(shownState);
    scene.floorOverlay.update(shownState, scene.fog);
    scene.ghosts.update(shownState, scene.fog.championMarks());
    const hiddenB = hiddenMask(b.state);
    if (!resumed) {
      resumed = true;
      scene.feedback.resume(shownState, start.kills, start.deaths);
    } else {
      resumeClips((shownHidden | hiddenA) & ~hiddenB);
    }
    shownHidden = hiddenB;
    // The views take where each entity was (A) and where it is (B), by id: one only in B stands where B has it,
    // and one only in A is never drawn.
    scene.projectileViews.capture(a.state.projectiles);
    scene.areaViews.capture(a.state.areas);
    scene.projectileViews.sync(b.state.projectiles, scene.fog.projectileMarks());
    scene.areaViews.sync(b.state.areas, scene.fog.areaMarks());
    return true;
  }

  /**
   * The server does not send what an unseen enemy starts, so the clips of one who has come into view (`appeared`)
   * take it from the state shown. A corpse is left alone: `death` is public, so its clip has run already.
   */
  function resumeClips(appeared: number): void {
    const champions = shownState.champions;
    const inRound = shownState.match?.phase === 'round';
    for (let i = 0; i < champions.length; i++) {
      const champion = champions[i] as ChampionState;
      if ((appeared & (1 << i)) !== 0 && champion.alive) scene.feedback.resumeChampion(shownState.tick, champion, inRound);
    }
  }

  /**
   * A dash can start or end out of sight between two snapshots that both show the enemy, and after a stall its
   * start is told when it is long over. So once the batches of a new pair are routed, the clips take a dash from
   * the pair where its two snapshots agree. Not in the pause: the end of a round leaves a dash in the state.
   */
  function settleDashes(): void {
    if (shownState.match?.phase !== 'round') return;
    const from = (shownA as SnapshotMessage).state.champions;
    const champions = shownState.champions;
    for (let i = 0; i < champions.length; i++) {
      const on = (champions[i] as ChampionState).dash !== null;
      if (on === ((from[i] as ChampionState).dash !== null)) scene.feedback.settleDash(shownState.tick, i, on ? 1 : 0);
    }
  }

  /** Routes the events of one released batch, with the tick of the batch: `state.events` is what is routed. */
  function routeBatch(batch: EventBatch): void {
    fillState(routedState, frameRecord.state);
    routedState.tick = batch.tick;
    routedState.events = batch.events;
    scene.routeEvents(routedState);
  }

  const stepClock = createFixedStepClock(1);

  // What goes out while a screen is over the match: no buttons and no step, the aim where it was when the screen
  // opened. The menu does not pause online, so the loop keeps sending.
  const idleInput: PlayerInput = { moveX: 0, moveY: 0, aimX: 0, aimY: 0, buttons: 0 };

  function frame(nowMs: number): void {
    // The input at 60 Hz, as the local start steps: one message a sampled tick, counted from 0.
    const steps = stepClock.advance(nowMs);
    if (steps > 0 && sending) {
      if (page.top() !== undefined) {
        for (let i = 0; i < steps; i++) sender.send(idleInput);
      } else {
        scene.sampleAim();
        for (let i = 0; i < steps; i++) {
          const next = input.toPlayerInput(scene.aim.x, scene.aim.y, self);
          idleInput.aimX = next.aimX;
          idleInput.aimY = next.aimY;
          sender.send(next);
        }
      }
    }
    renderClock.update(nowMs);
    if (renderClock.started) {
      const renderTick = renderClock.renderTick;
      const view = buffer.select(renderTick);
      const paired = view !== null && showPair(view);
      const tick = Math.floor(renderTick);
      frameRecord.tick = tick;
      frameRecord.drawn = drawnTime;
      frameRecord.tickAlpha = tickClock;
      tickClock.alpha = renderTick - tick;
      drawnTime.ticks = renderTick;
      const batches = release.release(renderTick);
      for (let i = 0; i < batches.length; i++) routeBatch(batches[i] as EventBatch);
      if (paired) settleDashes();
      // After the batches: a death of the round before is told before the champions are stood up.
      scene.standReady(frameRecord.state, tick);
      scene.orbView.sync(frameRecord.state);
      scene.writeHooks();
      scene.writeCombatHooks();
      scene.updateUi();
    }
    scene.draw();
    // Not under a screen: the menu's `setPaused` hid the tooltip, and a pointer resting on an ability box would
    // show it again on the next frame.
    if (page.top() === undefined) scene.abilityTooltips.update(input.pointer);
  }

  let left = false;
  function leave(): void {
    if (left) return;
    left = true;
    sending = false;
    gone = true;
    stopWatching();
    renderer.setAnimationLoop(null);
    transport.send(encodeClientMessage({ t: 'leave' }));
    transport.close();
    options.onLeave();
  }

  await scene.loadModels();
  capturePoses(initial.champions, scene.previousPoses);
  scene.writeHooks();
  scene.writeCombatHooks();
  scene.updateUi();
  scene.draw();
  scene.markReady();

  // The menu does not pause online: the match runs under it, so its pause is only a hidden tooltip, and its
  // Restart button is "Leave the room" (menus/pause.ts).
  scene.bindControls({
    setPaused(on) {
      if (on) scene.abilityTooltips.hide();
    },
    restart: leave,
  });
  renderer.setAnimationLoop(frame);
  // Only now: a load that held the page up must not count as silence.
  if (watching) checking = setInterval(checkLink, LINK_CHECK_MS);
  return { scene, leave };
}
