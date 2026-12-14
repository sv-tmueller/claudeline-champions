import {
  decodeServerMessage,
  encodeClientMessage,
  type EventBatch,
  type MatchStartMessage,
  type SnapshotMessage,
} from '@claudeline/protocol';
import { createMatch, type GameState, type SimEvent } from '@claudeline/sim';
import { Fog } from './fog';
import { capturePoses } from './interpolate';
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
// snapshot A's, and the events of a batch are routed when the render tick reaches its tick.
//
// What takes a transport and a `matchStart` as input is the lobby's job (P4c): this start is handed the
// transport after the lobby read `matchStart`, and a unit test hands it a fake one.

export interface OnlineStartOptions {
  /**
   * What Leave does after it has told the server and closed the transport: the page returns to the online
   * start screen (P4c's lobby, or a reload until it exists). The match path itself stays quiet.
   */
  onLeave(): void;
}

export interface OnlineSession {
  /** The scene the snapshots are drawn into. */
  readonly scene: MatchScene;
  /** Sends `leave`, closes the transport, stops the input and calls `onLeave`. Once. */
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

  // The handlers first: a snapshot can arrive while the models load, and the net core keeps it. The first
  // draw waits for the loop, which starts when the models are in.
  transport.setHandlers({
    open() {},
    message(text) {
      const result = decodeServerMessage(text);
      if (!result.ok) return;
      const message = result.message;
      if (message.t === 'snapshot') onSnapshot(message);
      else if (message.t === 'matchEnd') sending = false;
    },
    closed() {
      sending = false;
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

  /** The state of a snapshot as the views read it: the snapshot's own, with the arena and kits of the match. */
  function displayState(message: SnapshotMessage): GameState {
    return { ...message.state, arena: initial.arena, kits: initial.kits, events: NO_EVENTS };
  }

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
    frameRecord.state = displayState(b);
    frameRecord.previous = a.state.champions;
    // The views take where each entity was (A) and where it is (B), by id: one only in B stands where B has it,
    // and one only in A is never drawn.
    scene.projectileViews.capture(a.state.projectiles);
    scene.areaViews.capture(a.state.areas);
    scene.projectileViews.sync(b.state.projectiles, scene.fog.projectileMarks());
    scene.areaViews.sync(b.state.areas, scene.fog.areaMarks());
  }

  /** Routes the events of one released batch, with the tick of the batch: `state.events` is what is routed. */
  function routeBatch(batch: EventBatch): void {
    scene.routeEvents({ ...frameRecord.state, tick: batch.tick, events: batch.events });
  }

  const stepClock = createFixedStepClock(1);

  function frame(nowMs: number): void {
    // The input at 60 Hz, as the local start steps: one message a sampled tick, counted from 0.
    const steps = stepClock.advance(nowMs);
    if (steps > 0 && sending) {
      scene.sampleAim();
      for (let i = 0; i < steps; i++) sender.send(input.toPlayerInput(scene.aim.x, scene.aim.y, self));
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
    scene.abilityTooltips.update(input.pointer);
  }

  let left = false;
  function leave(): void {
    if (left) return;
    left = true;
    sending = false;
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
  // Restart button is Leave (menu-dom.ts). The result panel has its own Leave button.
  scene.bindControls({
    setPaused(on) {
      if (on) scene.abilityTooltips.hide();
    },
    restart: leave,
  });
  scene.resultLeave?.addEventListener('click', leave);
  renderer.setAnimationLoop(frame);
  return { scene, leave };
}
