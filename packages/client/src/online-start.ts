import {
  decodeServerMessage,
  encodeClientMessage,
  type EventBatch,
  type MatchStartMessage,
  type SnapshotMessage,
  type SnapshotState,
} from '@claudeline/protocol';
import { createMatch, type GameState, type PlayerInput, type SimEvent } from '@claudeline/sim';
import { Fog } from './fog';
import { capturePoses } from './interpolate';
import { createLinkWatch } from './net/link-watch';
import type { SelfPosition } from './input';
import { createFixedStepClock } from './loop';
import { createMatchScene, type MatchScene } from './match-scene';
import { createEventRelease } from './net/event-release';
import { createInputSender } from './net/input-sender';
import { createRenderClock } from './net/render-clock';
import { createSnapshotBuffer, type BufferView } from './net/snapshot-buffer';
import type { Transport } from './net/transport';
import type { Menu } from './menu';
import type { Page } from './page';

// The online start (online design section 9, package P4b): the match as the server plays it. There is no sim
// here: the loop samples the input at 60 Hz and sends it, and draws the snapshots the net core holds (P4a:
// the buffer, the render clock, the event release, the input sender) through the same match scene the local
// start uses. The state shown is snapshot B of the pair the render tick lies in, the poses before it are
// snapshot A's, and the events of a batch are routed when the render tick reaches its tick.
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
    // The fog of the local team is F7 and F8: online it is off, and every champion the snapshot has is drawn.
    fog: new Fog(initial.champions[start.you]?.team ?? 'A', false),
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

  /** Puts the pair the render tick lies in into the frame, and the views of the entities between its snapshots. */
  function showPair(view: BufferView): void {
    const a = view.a as SnapshotMessage;
    const b = view.b as SnapshotMessage;
    frameRecord.alpha = view;
    if (a === shownA && b === shownB) return;
    shownA = a;
    shownB = b;
    // The state shown is B's, the newer of the pair.
    fillState(shownState, b.state);
    frameRecord.state = shownState;
    frameRecord.previous = a.state.champions;
    if (!resumed) {
      resumed = true;
      scene.feedback.resume(shownState, start.kills, start.deaths);
    }
    // The views take where each entity was (A) and where it is (B), by id: one only in B stands where B has it,
    // and one only in A is never drawn.
    scene.projectileViews.capture(a.state.projectiles);
    scene.areaViews.capture(a.state.areas);
    scene.projectileViews.sync(b.state.projectiles, scene.fog.projectileMarks());
    scene.areaViews.sync(b.state.areas, scene.fog.areaMarks());
  }

  /** Routes the events of one released batch, with the tick of the batch: `state.events` is what is routed. */
  function routeBatch(batch: EventBatch): void {
    fillState(routedState, frameRecord.state);
    routedState.tick = batch.tick;
    routedState.events = batch.events;
    scene.routeEvents(routedState);
  }

  const stepClock = createFixedStepClock(1);

  // The Escape menu, bound once the models are in. Online it does not pause, so the loop keeps sending.
  const bound: { menu: Menu | undefined } = { menu: undefined };
  // What goes out while the menu is open: no buttons and no step, the aim where it was when the menu opened.
  // A click on a menu button or a key pressed to rebind still reaches the input core (the window hears
  // both), and must not reach the server as M1 or a step.
  const idleInput: PlayerInput = { moveX: 0, moveY: 0, aimX: 0, aimY: 0, buttons: 0 };

  function frame(nowMs: number): void {
    // The input at 60 Hz, as the local start steps: one message a sampled tick, counted from 0.
    const steps = stepClock.advance(nowMs);
    if (steps > 0 && sending) {
      if (bound.menu?.isOpen === true) {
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
      if (view !== null) showPair(view);
      const tick = Math.floor(renderTick);
      frameRecord.tick = tick;
      frameRecord.drawn = drawnTime;
      frameRecord.tickAlpha = tickClock;
      tickClock.alpha = renderTick - tick;
      drawnTime.ticks = renderTick;
      const batches = release.release(renderTick);
      for (let i = 0; i < batches.length; i++) routeBatch(batches[i] as EventBatch);
      scene.orbView.sync(frameRecord.state);
      scene.writeHooks();
      scene.writeCombatHooks();
      scene.updateUi();
    }
    scene.draw();
    // Not while the menu is open: its `setPaused` hid the tooltip, and a pointer resting on an ability box
    // would show it again on the next frame.
    if (bound.menu?.isOpen !== true) scene.abilityTooltips.update(input.pointer);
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
  // Restart button is Leave (menu-dom.ts).
  bound.menu = scene.bindControls({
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
