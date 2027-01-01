import {
  decodeClientMessage,
  encodeServerMessage,
  encodeSnapshot,
  snapshotStateJson,
  type EventBatch,
  type InputMessage,
  type MatchStartMessage,
} from '@claudeline/protocol';
import {
  Button,
  WARMUP_TICKS,
  createMatch,
  createMatchNumbers,
  createTeamSight,
  parseArenaDef,
  redactFor,
  step,
  type GameState,
  type MatchConfig,
  type PlayerInput,
  type SimEvent,
} from '@claudeline/sim';
import { Group } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import arena01Json from '../../../data/test-arenas/arena01.json';
import { interpolatePoses, createPoses } from './interpolate';
import { createFakeTransport, type FakeTransport } from './net/fake-transport';
import { cmText, facingKey, facingText } from './hook-text';
import { startOnline, type OnlineSession } from './online-start';
import type { Fake } from './test-fake';
import { fakePage, type FakePage } from './test-page';
import type { RealisticMotion } from './realistic/motion';
import { HARGRIM_KIT, QUILLON_KIT, SKERROW_KIT } from './test-kits';

// The online start driven through a fake transport and a fake page (online design section 12, the check of
// package P4b): a scripted server runs the real sim for its snapshots, the client start gets them as texts
// and draws from them. The client side runs no sim: `step` is imported here for the script and nowhere in
// online-start.ts (the lint rule of the package boundary is for the net core, so a test below also holds the
// champions still while no snapshot arrives).

const arena = parseArenaDef(arena01Json);
const CONFIG: MatchConfig = {
  teamSize: 2,
  players: [
    { championId: 'hargrim', team: 'A' },
    { championId: 'quillon', team: 'A' },
    { championId: 'skerrow', team: 'B' },
    { championId: 'hargrim', team: 'B' },
  ],
  roundsToWin: 3,
};
const KITS = [HARGRIM_KIT, QUILLON_KIT, SKERROW_KIT];
/** What a match has at its start, for a script that counts nothing. */
const NUMBERS = createMatchNumbers(CONFIG.players, 'A');
const STEP_MS = 1000 / 60;
const LATENCY_MS = 40;
/** The tick of the scripted death that only the batch carries: a real match would not have one this early. */
const DEATH_TICK = 200;

function matchStart(you: number): MatchStartMessage {
  return {
    t: 'matchStart',
    you,
    config: CONFIG,
    arena,
    kits: KITS,
    kills: CONFIG.players.map(() => 0),
    deaths: CONFIG.players.map(() => 0),
    snapshotEvery: 3,
    renderDelay: 6,
  };
}

interface ScriptedSnapshot {
  tick: number;
  text: string;
  /** The x of every champion in the state of this snapshot. */
  xs: number[];
  /** The y and the facing of every champion in the state of this snapshot. */
  ys: number[];
  facings: number[];
}

/**
 * The server: the real sim from `createMatch`, champion `walker` walking toward the middle once the round runs, a
 * snapshot every third tick with the batches since the last one, and one batch of a scripted `death` at
 * DEATH_TICK, which no champion of this script causes. The score A 2, B 1 is written into the state from
 * tick `scoreFrom` on, since no round is won in a short script. `buttons` is what the walker holds, aimed
 * at the other side.
 */
function serverStream(
  walker: number,
  ticks: number,
  scoreFrom = Infinity,
  buttons = 0,
  // What the snapshot says differently from the script's sim, on a copy of its state.
  edit?: (state: GameState) => void,
  config: MatchConfig = CONFIG,
): ScriptedSnapshot[] {
  const state = createMatch(config, arena, 7, KITS);
  // Toward the middle of the arena: right for team A, left for team B.
  const toward = CONFIG.players[walker]?.team === 'A' ? 1 : -1;
  const inputs: (PlayerInput | undefined)[] = [undefined, undefined, undefined, undefined];
  const out: ScriptedSnapshot[] = [];
  let pending: EventBatch[] = [];
  for (let i = 0; i < ticks; i++) {
    inputs[walker] = { moveX: toward, moveY: 0, aimX: toward * 1200, aimY: 200, buttons };
    step(state, inputs);
    const events: SimEvent[] = [...state.events];
    if (state.tick === DEATH_TICK) events.push({ type: 'death', targetId: 3, sourceId: 0 });
    if (events.length > 0) pending.push({ tick: state.tick, events });
    if (state.tick % 3 !== 0) continue;
    if (state.tick >= scoreFrom && state.match) state.match.score = { A: 2, B: 1 };
    let sent = state;
    if (edit) {
      sent = structuredClone(state);
      edit(sent);
    }
    out.push({
      tick: state.tick,
      text: encodeSnapshot(state.tick, -1, snapshotStateJson(sent), NUMBERS, pending),
      xs: state.champions.map((champion) => champion.x),
      ys: state.champions.map((champion) => champion.y),
      facings: state.champions.map((champion) => champion.facing),
    });
    pending = [];
  }
  return out;
}

interface Run {
  fake: FakePage;
  transport: FakeTransport;
  session: OnlineSession;
  left: number[];
  lost: ('lost' | 'elsewhere')[];
  /**
   * Runs the loop at 60 Hz up to `toMs` since the start. A snapshot of the script is delivered once, at its
   * arrival time (its tick's time plus the latency).
   */
  play(snapshots: readonly ScriptedSnapshot[], toMs: number): void;
}

/** Starts the online path for the champion `you` and returns once the models have loaded. */
async function begin(
  you: number,
  prepare?: (fake: FakePage) => void,
  start: MatchStartMessage = matchStart(you),
): Promise<Run> {
  const fake = fakePage();
  prepare?.(fake);
  const transport = createFakeTransport();
  const left: number[] = [];
  const lost: ('lost' | 'elsewhere')[] = [];
  const session = await startOnline(fake.page, transport, start, {
    onLeave: () => left.push(1),
    onLost: (why) => lost.push(why),
  });
  let frameNo = 0;
  let lastDelivered = 0;
  const run: Run = {
    fake,
    transport,
    session,
    left,
    lost,
    play(snapshots, toMs) {
      for (; frameNo * STEP_MS <= toMs; frameNo++) {
        const now = frameNo * STEP_MS;
        fake.nowMs = now;
        for (const entry of snapshots) {
          if (entry.tick > lastDelivered && entry.tick * STEP_MS + LATENCY_MS <= now) {
            lastDelivered = entry.tick;
            transport.deliver(entry.text);
          }
        }
        const loop = fake.loop();
        if (loop === null) throw new Error('the start installed no frame loop');
        loop(now);
      }
    },
  };
  return run;
}

function inputsSent(transport: FakeTransport): InputMessage[] {
  const out: InputMessage[] = [];
  for (const text of transport.sent) {
    const result = decodeClientMessage(text);
    if (result.ok && result.message.t === 'input') out.push(result.message);
  }
  return out;
}

/** A tooltip element that keeps the last value written to each attribute. */
function fakeTip(): { attributes: Record<string, string>; setAttribute(name: string, value: string): void } {
  const attributes: Record<string, string> = {};
  return {
    attributes,
    setAttribute(name, value) {
      attributes[name] = value;
    },
  };
}

function press(fake: FakePage, code: string, type: 'keydown' | 'keyup' = 'keydown'): void {
  const event = Object.assign(new Event(type, { cancelable: true }), { code, repeat: false, ctrlKey: false, metaKey: false, altKey: false });
  fake.page.window.dispatchEvent(event);
}

describe('the online start', () => {
  it.each([
    { you: 0, team: 'A' },
    { you: 2, team: 'B' },
    { you: 3, team: 'B' },
  ])('draws the match of champion $you ($team) from snapshots, with the hooks of that champion', async ({ you }) => {
    const run = await begin(you);
    const stream = serverStream(you, 300);
    run.play(stream, 5500);
    const shown = run.session.scene.frame.state;
    // The state drawn is a snapshot's: its tick is one the server sent, on the cadence of 3.
    expect(shown.tick % 3).toBe(0);
    expect(shown.tick).toBeGreaterThan(200);
    const newest = stream.find((entry) => entry.tick === shown.tick) as ScriptedSnapshot;
    // The hooks read the local champion `you`, and `p0x` holds her position in centimetres.
    expect(run.fake.canvas.attributes['data-p0x']).toBe(cmText(Math.round((newest.xs[you] as number) * 100)));
    expect(run.fake.canvas.attributes['data-p0y']).toBe(cmText(Math.round((newest.ys[you] as number) * 100)));
    expect(run.fake.canvas.attributes['data-f0']).toBe(facingText(facingKey(newest.facings[you] as number)));
    expect(run.fake.canvas.attributes['data-tick']).toBe(String(shown.tick));
    expect(run.fake.canvas.attributes['data-phase']).toBe('round');
    // She walked on the server, so she is off her spawn in what the draw gets.
    const spawn = serverStream(you, 3)[0] as ScriptedSnapshot;
    expect(newest.xs[you]).not.toBe(spawn.xs[you]);
  });

  it('interpolates between the snapshot before the render tick and the one after it', async () => {
    const run = await begin(2);
    const stream = serverStream(2, 300);
    run.play(stream, 4000);
    const frame = run.session.scene.frame;
    const before = stream.find((entry) => entry.tick === frame.state.tick - 3) as ScriptedSnapshot;
    // `previous` holds the poses of snapshot A and `state` is snapshot B, three ticks apart.
    expect(frame.previous[2]?.x).toBe(before.xs[2]);
    expect(frame.state.champions[2]?.x).toBeLessThan(before.xs[2] as number);
    expect(frame.alpha.alpha).toBeGreaterThanOrEqual(0);
    expect(frame.alpha.alpha).toBeLessThanOrEqual(1);
  });

  it('runs no sim: with no new snapshot the champions and the tick stay where the last one put them', async () => {
    const run = await begin(2);
    const stream = serverStream(2, 240);
    run.play(stream, 4200);
    const tick = run.session.scene.frame.state.tick;
    const x = run.fake.canvas.attributes['data-p0x'];
    run.play([], 8200);
    expect(run.session.scene.frame.state.tick).toBe(tick);
    expect(run.fake.canvas.attributes['data-p0x']).toBe(x);
  });

  it('sends one input per sampled tick, counted from 0, with the keys held', async () => {
    const run = await begin(2);
    press(run.fake, 'KeyD');
    run.play(serverStream(2, 60), 1000);
    const sent = inputsSent(run.transport);
    expect(sent.length).toBeGreaterThanOrEqual(58);
    expect(sent.map((message) => message.tick)).toEqual(sent.map((_, index) => index));
    expect(sent.at(-1)?.input.moveX).toBe(1);
  });

  // The preview key (#436) is the input mapper's, so the online start honours it as the local one does: no slot bit goes
  // to the server while it is held, and the other fields (movement) go as they were. No preview is drawn online.
  it('sends no slot bit while the preview key is held, and sends them again once it is released', async () => {
    const run = await begin(2);
    press(run.fake, 'KeyD');
    press(run.fake, 'KeyQ');
    run.fake.page.window.dispatchEvent(Object.assign(new Event('mousedown'), { button: 0 }));
    run.play(serverStream(2, 60), 600);
    const slots = Button.M1 | Button.M2 | Button.SPACE | Button.Q | Button.E | Button.R | Button.F;
    expect(inputsSent(run.transport).at(-1)?.input.buttons).toBe(Button.M1 | Button.Q);
    press(run.fake, 'KeyV');
    const heldFrom = inputsSent(run.transport).length;
    run.play([], 1000);
    const whileHeld = inputsSent(run.transport).slice(heldFrom);
    expect(whileHeld.length).toBeGreaterThan(10);
    for (const message of whileHeld) {
      expect(message.input.buttons & slots).toBe(0);
      expect(message.input.moveX).toBe(1);
    }
    press(run.fake, 'KeyV', 'keyup');
    run.play([], 1400);
    expect(inputsSent(run.transport).at(-1)?.input.buttons).toBe(Button.M1 | Button.Q);
  });

  it('draws the projectiles of the snapshots through the views, and none once they are gone', async () => {
    // Champion 1 holds M1 (Quillon's bolt, 38 ticks of life) from the start of the round: projectiles exist
    // in some snapshots.
    const run = await begin(1);
    const stream = serverStream(1, 420, Infinity, Button.M1);
    expect(stream.some((entry) => entry.text.includes('"projectiles":[{'))).toBe(true);
    run.play(stream, 7200);
    const counts = run.fake.canvas.log.filter((entry) => entry.startsWith('data-projectiles=')).map((entry) => entry.slice(17));
    expect(counts).toContain('1');
    expect(counts[0]).toBe('0');
  });

  it('writes the score with the local team first', async () => {
    const run = await begin(2);
    // Champion 2 is on team B, and the script gives the score A 2, B 1: the HUD reads 1 : 2.
    const stream = serverStream(2, 300, 240);
    run.play(stream, 5500);
    const texts = run.fake.dom.hud.score.log.filter((entry) => entry.startsWith('text='));
    expect(texts.at(-1)).toBe('text=1 : 2');
  });

  it('refills one state record for the frame and one for the batches, and copies no state per pair or per batch', async () => {
    const run = await begin(2);
    const scene = run.session.scene;
    const routed = new Set<unknown>();
    let routes = 0;
    const route = scene.routeEvents;
    scene.routeEvents = (state) => {
      routes += 1;
      routed.add(state);
      route(state);
    };
    const stream = serverStream(2, 300);
    run.play(stream, 3000);
    const shown = scene.frame.state;
    const tick = shown.tick;
    run.play(stream, 5500);
    // The snapshots of 2.5 s later are a dozen pairs on: the same record, refilled.
    expect(scene.frame.state).toBe(shown);
    expect(scene.frame.state.tick).toBeGreaterThan(tick);
    // The batches of the whole script went through one record of their own, which is not the one shown.
    expect(routes).toBeGreaterThan(1);
    expect(routed.size).toBe(1);
    expect(routed.has(shown)).toBe(false);
    // The record shown carries no events (the batches do) and the arena and kits of the match.
    expect(shown.events).toEqual([]);
    expect(shown.arena.id).toBe(arena.id);
    expect(shown.kits).toHaveLength(KITS.length);
  });

  it('releases the events of a batch when the render tick reaches it, and not before', async () => {
    const run = await begin(2);
    const stream = serverStream(2, 300);
    const deaths = (): string | undefined => run.fake.canvas.attributes['data-deaths'];
    // The snapshot of tick 201 holds the death batch of tick 200 and arrives 40 ms after its tick. The render
    // tick trails the estimate by 6 ticks, so the death is not routed on arrival: 3 frames after it (50 ms)
    // the render tick is under 200, and 20 frames after (330 ms) it is past.
    const arrival = 201 * STEP_MS + LATENCY_MS;
    run.play(stream, arrival + 3 * STEP_MS);
    expect(deaths()).toBe('0');
    run.play(stream, arrival + 20 * STEP_MS);
    expect(deaths()).toBe('1');
  });

  it('keeps the snapshots that arrive while the models load', async () => {
    const fake = fakePage();
    const release = fake.holdModels();
    const transport = createFakeTransport();
    const started = startOnline(fake.page, transport, matchStart(2), { onLeave: () => undefined, onLost: () => undefined });
    const stream = serverStream(2, 240);
    fake.nowMs = 0;
    for (const entry of stream.slice(0, 40)) transport.deliver(entry.text);
    release();
    const session = await started;
    fake.nowMs = 1000;
    fake.loop()?.(1000);
    expect(session.scene.frame.state.tick).toBeGreaterThan(0);
  });

  it('opens the menu without pausing, with Leave in place of Restart, and Leave tells the server', async () => {
    const run = await begin(2);
    run.play(serverStream(2, 120), 1000);
    const loopBefore = run.fake.loop();
    press(run.fake, 'Escape');
    expect(run.fake.dom.menu.isOpen).toBe(true);
    // The loop is the same function and still installed: no pause.
    expect(run.fake.loop()).toBe(loopBefore);
    expect(run.fake.dom.built).toEqual(['result:true', 'menu:true']);
    const sentBefore = run.transport.sent.length;
    run.play([], 1200);
    expect(run.transport.sent.length).toBeGreaterThan(sentBefore);
    // "Leave the room" is the menu's restart handle online.
    run.fake.dom.buttons.restart.dispatchEvent(new Event('click'));
    expect(run.transport.sent.at(-1)).toBe('{"t":"leave"}');
    expect(run.transport.closes).toBe(1);
    expect(run.left).toEqual([1]);
  });

  it('sends inputs with no buttons and no movement while the menu is open, whatever the window hears', async () => {
    const run = await begin(2);
    run.fake.page.input.pointerMove(300, 200);
    run.play(serverStream(2, 120), 500);
    press(run.fake, 'Escape');
    const openFrom = inputsSent(run.transport).length;
    const { aimX, aimY } = inputsSent(run.transport).at(-1)!.input;
    // A click on Resume, a slider or Leave reaches the window as a mousedown, and a key pressed to rebind as a
    // keydown: neither may reach the server as M1 or a step.
    run.fake.page.window.dispatchEvent(Object.assign(new Event('mousedown'), { button: 0 }));
    press(run.fake, 'KeyD');
    // The pointer is on its way to a button, and the champion does not turn after it.
    run.fake.page.input.pointerMove(900, 500);
    run.play([], 1000);
    const whileOpen = inputsSent(run.transport).slice(openFrom);
    expect(whileOpen.length).toBeGreaterThan(10);
    for (const message of whileOpen) expect(message.input).toEqual({ moveX: 0, moveY: 0, aimX, aimY, buttons: 0 });
    // The tick counter runs on through the menu, and Escape again puts the keys back in the player's hands.
    press(run.fake, 'Escape');
    press(run.fake, 'KeyD');
    run.play([], 1200);
    expect(inputsSent(run.transport).at(-1)?.input.moveX).toBe(1);
    expect(inputsSent(run.transport).at(-1)?.input.aimX).toBeGreaterThan(aimX);
  });

  it('keeps the ability tooltip hidden over the frames while the menu is open, and shows it again once it closes', async () => {
    // One box with its tooltip in the fake HUD, which has none of its own: the box is at 100..110 x 500..510.
    const box = { getBoundingClientRect: () => ({ left: 100, top: 500, right: 110, bottom: 510 }) };
    const tip = fakeTip();
    const run = await begin(2, (fake) => {
      Object.assign(fake.dom.hud, { boxes: [box], tooltips: [tip] });
    });
    run.fake.page.input.pointerMove(105, 505);
    run.play(serverStream(2, 120), 500);
    expect(tip.attributes['data-visible']).toBe('true');
    press(run.fake, 'Escape');
    expect(tip.attributes['data-visible']).toBe('false');
    // The pointer still rests on the box, and the frames run on under the menu.
    run.play([], 1000);
    expect(tip.attributes['data-visible']).toBe('false');
    press(run.fake, 'Escape');
    run.play([], 1200);
    expect(tip.attributes['data-visible']).toBe('true');
  });

  it('stops the frame loop on Leave, and a second Leave does nothing more', async () => {
    const run = await begin(2);
    run.play(serverStream(2, 60), 500);
    expect(run.fake.loop()).not.toBeNull();
    run.session.leave();
    expect(run.fake.loop()).toBeNull();
    run.session.leave();
    expect(run.transport.closes).toBe(1);
    expect(run.left).toEqual([1]);
  });

  it('sends no more inputs after Leave, and none after the match ends', async () => {
    const run = await begin(2);
    run.play(serverStream(2, 60), 500);
    // A frame that was already queued when Leave ran still runs once, and sends nothing.
    const queued = run.fake.loop() as (time: number) => void;
    run.session.leave();
    const count = run.transport.sent.length;
    queued(1000);
    expect(run.transport.sent.length).toBe(count);

    const second = await begin(2);
    second.play(serverStream(2, 60), 500);
    second.transport.deliver(encodeServerMessage({ t: 'matchEnd', winner: 'A', scoreA: 3, scoreB: 0 }));
    const sentAtEnd = second.transport.sent.length;
    second.play([], 1000);
    expect(second.transport.sent.length).toBe(sentAtEnd);
  });
});

describe('a page that starts in the middle of a round', () => {
  const ORB_CONFIG: MatchConfig = { ...CONFIG, energyOrb: { x: 0, y: 2.5 } };
  const START: MatchStartMessage = { ...matchStart(2), config: ORB_CONFIG, kills: [2, 0, 1, 0], deaths: [0, 1, 0, 2] };

  /** The snapshots from tick 600 on, as the server says them to a player who returns. */
  function from600(edit: (state: GameState) => void, ticks = 660): ScriptedSnapshot[] {
    return serverStream(2, ticks, Infinity, 0, edit, ORB_CONFIG).filter((entry) => entry.tick >= 600);
  }
  async function join(stream: ScriptedSnapshot[]): Promise<Run> {
    // Champions with no model, so the clip hooks are written.
    const bare = (fake: FakePage): void => {
      fake.page.loadViews = (_arena, ids) =>
        Promise.resolve({ champions: ids.map(() => new Group()), rigs: ids.map(() => null) });
    };
    const run = await begin(2, bare, START);
    run.fake.nowMs = 600 * STEP_MS;
    run.play(stream, 660 * STEP_MS + 500);
    return run;
  }
  const round = (state: GameState, phaseTicks: number): void => {
    const match = state.match as NonNullable<GameState['match']>;
    match.phase = 'round';
    match.phaseTicks = phaseTicks;
  };

  it('writes the kills and deaths of the match into the scoreboard', async () => {
    const run = await join(from600(() => undefined));
    expect(run.fake.dom.rows.map((row) => row.kills.log.at(-1))).toEqual(['text=2', undefined, 'text=1', undefined]);
    expect(run.fake.dom.rows.map((row) => row.deaths.log.at(-1))).toEqual([undefined, 'text=1', undefined, 'text=2']);
    expect(run.fake.canvas.attributes['data-deaths']).toBe('0');
  });

  it.each([
    ['warning', 1100, false],
    ['up', 1300, false],
    ['hidden', 1300, true],
    ['hidden', 500, false],
  ])('shows the orb %s at %i ticks of the round (taken: %s)', async (mode, phaseTicks, taken) => {
    const run = await join(
      from600((state) => {
        round(state, phaseTicks);
        const orb = (state.match as NonNullable<GameState['match']>).orb as { taken: boolean };
        orb.taken = taken;
      }),
    );
    expect(run.fake.canvas.attributes['data-orb']).toBe(mode);
  });

  it('shows the damage, healing and hit rate of the first snapshot, and then of each one shown', async () => {
    const told = (tick: number, damage: number): string =>
      encodeSnapshot(
        tick,
        -1,
        snapshotStateJson(createMatch(ORB_CONFIG, arena, 7, KITS)),
        { damage: [90, 0, damage, 0], healing: [0, 0, 12, 0], hits: [2, 0, 5, 0], attempts: [4, 0, 8, 0] },
        [],
      );
    const run = await begin(2, undefined, START);
    run.play([], 100);
    run.transport.deliver(told(600, 140));
    run.play([], 400);
    const cells = () => run.fake.dom.rows.map((row) => [row.damage, row.healing, row.hitRate].map((cell) => cell.log.at(-1)));
    expect(cells()[2]).toEqual(['text=140', 'text=12', 'text=63%']);
    expect(cells()[0]).toEqual(['text=90', 'text=0', 'text=50%']);
    run.transport.deliver(told(603, 151));
    run.play([], 1400);
    expect(cells()[2]?.[0]).toBe('text=151');
  });

  it('shows a fallen champion fallen, one in a dash running and one in a wind-up casting, without a word', async () => {
    const run = await join(
      from600((state) => {
        const [first, second, , fourth] = state.champions;
        if (!first || !second || !fourth) throw new Error('four champions');
        fourth.alive = false;
        fourth.health = 0;
        second.dash = { dirX: 1, dirY: 0, stepLength: 0, ticksLeft: 60, castId: null, then: [] };
        first.cast = { castId: 1, slot: 'Q', ex: false, windupTicks: 60, windupLeft: 30 };
      }),
    );
    const attributes = run.fake.canvas.attributes;
    expect(attributes['data-anim3']).toBe('Death');
    expect(attributes['data-anim1']).toBe('Run');
    expect(run.fake.canvas.log).toContain('data-anim0=Idle+Cast');
    expect(attributes['data-deaths']).toBe('0');
    expect(run.fake.dom.hud.lines.flatMap((line) => (line.line as unknown as Fake).log)).not.toContain('data-visible=true');
    expect(run.fake.sounds).toEqual([]);
    expect(run.fake.dom.rows.map((row) => row.state.log.at(-1))).toEqual([undefined, undefined, undefined, 'text=Dead']);
  });

  it('takes over the counts once, and counts the deaths after it on top', async () => {
    const run = await join(from600(() => undefined));
    run.transport.deliver(
      encodeSnapshot(663, -1, snapshotStateJson(createMatch(ORB_CONFIG, arena, 7, KITS)), NUMBERS, [
        { tick: 662, events: [{ type: 'death', targetId: 3, sourceId: 0 }] },
      ]),
    );
    run.play([], 660 * STEP_MS + 1000);
    expect(run.fake.dom.rows[0]?.kills.log.at(-1)).toBe('text=3');
    expect(run.fake.dom.rows[3]?.deaths.log.at(-1)).toBe('text=3');
  });
});

describe('the end of the connection in a match', () => {
  afterEach(() => void vi.useRealTimers());
  const badToken = encodeServerMessage({ t: 'error', code: 'badToken', fatal: true });
  const matchEnd = encodeServerMessage({ t: 'matchEnd', winner: 'A', scoreA: 3, scoreB: 0 });

  async function playing(): Promise<Run> {
    vi.useFakeTimers();
    const run = await begin(2);
    run.play(serverStream(2, 120), 1000);
    return run;
  }
  /** Time passes with no message: the page's clock and its timers. */
  function silence(run: Run, ms: number): void {
    for (let done = 0; done < ms; done += 1000) {
      run.fake.nowMs += 1000;
      vi.advanceTimersByTime(1000);
    }
  }

  it('is lost when the socket closes: once, and no more inputs go out', async () => {
    const run = await playing();
    run.transport.close();
    expect(run.lost).toEqual(['lost']);
    const sent = run.transport.sent.length;
    run.play([], 2000);
    silence(run, 10_000);
    expect(run.transport.sent).toHaveLength(sent);
    expect(run.lost).toEqual(['lost']);
  });

  it('is lost when no message came for 4 s, checked once a second, and closes the socket', async () => {
    const run = await playing();
    silence(run, 3000);
    run.transport.deliver(encodeServerMessage({ t: 'pong', id: 1, tick: 0 }));
    silence(run, 3000);
    expect(run.lost).toEqual([]);
    silence(run, 1000);
    expect(run.lost).toEqual(['lost']);
    expect(run.transport.closes).toBe(1);
    silence(run, 5000);
    expect(run.lost).toEqual(['lost']);
  });

  it('is lost when the socket closes while the models load', async () => {
    vi.useFakeTimers();
    const fake = fakePage();
    const release = fake.holdModels();
    const transport = createFakeTransport();
    const lost: string[] = [];
    const started = startOnline(fake.page, transport, matchStart(2), {
      onLeave: () => undefined,
      onLost: (why) => lost.push(why),
    });
    transport.close();
    expect(lost).toEqual(['lost']);
    release();
    await started;
    vi.advanceTimersByTime(10_000);
    expect(lost).toEqual(['lost']);
  });

  it('is not watched after the match ended: the server sends no snapshots in the lobby', async () => {
    const run = await playing();
    run.transport.deliver(matchEnd);
    silence(run, 60_000);
    run.transport.close();
    expect(run.lost).toEqual([]);
  });

  it.each([
    ['in the match', false],
    ['on the result', true],
  ])('says that another tab took the seat %s, and nothing else', async (_name, ended) => {
    const run = await playing();
    if (ended) run.transport.deliver(matchEnd);
    run.transport.deliver(badToken);
    run.transport.close();
    silence(run, 10_000);
    expect(run.lost).toEqual(['elsewhere']);
    const sent = run.transport.sent.length;
    run.play([], 2000);
    expect(run.transport.sent).toHaveLength(sent);
  });

  it('is nothing to report after Leave', async () => {
    const run = await playing();
    run.session.leave();
    silence(run, 10_000);
    expect(run.lost).toEqual([]);
    expect(run.left).toEqual([1]);
  });
});

describe('the fog of an online match', () => {
  // Champion 0 is the page's own, team A, and champions 2 and 3 are the enemies. The script says which of
  // them a snapshot hides, and the redaction is the server's own `redactFor`, so a hidden champion is the
  // zeroed record the page really gets.
  const BASE = (() => {
    const state = createMatch(CONFIG, arena, 7, KITS);
    for (let i = 0; i < WARMUP_TICKS; i++) step(state, []);
    state.events = [];
    return state;
  })();

  interface Scripted {
    unseen?: readonly number[];
    phase?: NonNullable<GameState['match']>['phase'];
    edit?: (state: GameState) => void;
    events?: SimEvent[];
  }

  /** A snapshot every third tick up to `last`, each as `of` says. */
  function script(last: number, of: (tick: number) => Scripted): ScriptedSnapshot[] {
    const out: ScriptedSnapshot[] = [];
    for (let tick = 3; tick <= last; tick += 3) {
      const { unseen = [], phase = 'round', edit, events = [] } = of(tick);
      const state = structuredClone(BASE);
      state.tick = tick;
      (state.match as NonNullable<GameState['match']>).phase = phase;
      edit?.(state);
      const sight = createTeamSight();
      sight.fog = phase === 'round';
      sight.champions = Uint8Array.from(state.champions, (c) => (unseen.includes(c.id) ? 0 : 1));
      sight.projectiles = new Uint8Array(state.projectiles.length).fill(1);
      sight.areas = new Uint8Array(state.areas.length).fill(1);
      const text = encodeSnapshot(
        tick,
        -1,
        snapshotStateJson(redactFor(state, 'A', sight)),
        NUMBERS,
        events.length > 0 ? [{ tick, events }] : [],
      );
      out.push({ tick, text, xs: [], ys: [], facings: [] });
    }
    return out;
  }

  const moveTo = (state: GameState, id: number, x: number, y: number): void => {
    const champion = state.champions[id]!;
    champion.x = x;
    champion.y = y;
  };

  interface Fogged extends Run {
    stream: ScriptedSnapshot[];
    /** Runs frame by frame until snapshot `tick` is the one shown (B of the pair). */
    show(tick: number): void;
    /** Runs `frames` more frames. */
    on(frames: number): void;
    /** Lets `frames` frames pass in which nothing is drawn, as in a tab in the background: messages still arrive. */
    sleep(frames: number): void;
  }

  /** A page over `stream`, with champions that have no model, so the clip hooks are written. */
  async function fogged(stream: ScriptedSnapshot[]): Promise<Fogged> {
    const run = await begin(0, (fake) => {
      fake.page.loadViews = (_arena, ids) =>
        Promise.resolve({ champions: ids.map(() => new Group()), rigs: ids.map(() => null) });
    });
    let ms = 0;
    const on = (frames: number): void => {
      for (let i = 0; i < frames; i++) run.play(stream, (ms += STEP_MS));
    };
    return Object.assign(run, {
      stream,
      on,
      sleep(frames: number) {
        const { loop } = run.fake;
        Object.assign(run.fake, { loop: () => () => undefined });
        on(frames);
        Object.assign(run.fake, { loop });
      },
      show(tick: number) {
        while (run.session.scene.frame.state.tick < tick) {
          on(1);
          if (ms > 20_000) throw new Error(`snapshot ${tick} was never shown`);
        }
        expect(run.session.scene.frame.state.tick).toBe(tick);
      },
    });
  }

  /** The view of champion `id` in the scene. */
  const view = (run: Run, id: number) => run.fake.page.scene.getObjectByName('Champions')!.children[id]!;
  const hook = (run: Run, name: string) => run.fake.canvas.attributes[name];

  /** The drawn pose of champion `id` in the pair shown, at `alpha` between its two snapshots. */
  function poseAt(run: Run, id: number, alpha: number): { x: number; y: number } {
    const frame = run.session.scene.frame;
    const out = createPoses(frame.state.champions.length);
    interpolatePoses(frame.previous, frame.state.champions, { alpha }, out);
    return { x: out[id]!.x, y: out[id]!.y };
  }

  /** The spawn of champion `id`, where BASE has them. */
  const spawnOf = (id: number) => ({ x: BASE.champions[id]!.x, y: BASE.champions[id]!.y });
  /** Puts the four champions away from their spawns, as a round leaves them. */
  const scatter = (state: GameState): void => {
    for (let id = 0; id < 4; id++) moveTo(state, id, spawnOf(id).x + (id < 2 ? 4 : -4), spawnOf(id).y + 1);
  };
  const roundTwo = (state: GameState): void => {
    state.match!.round = 2;
  };
  const expectAtSpawns = (run: Run): void => {
    for (let id = 0; id < 4; id++) {
      for (const alpha of [0, 0.5]) expect(poseAt(run, id, alpha), `champion ${id}, alpha ${alpha}`).toEqual(spawnOf(id));
    }
  };

  it('draws everyone and the camera at the spawns from the first pair of the countdown', async () => {
    const run = await fogged(
      script(300, (tick) => (tick < 213 ? { phase: 'roundEnd', edit: scatter } : { phase: 'warmup' })),
    );
    run.show(210);
    for (let id = 0; id < 4; id++) {
      expect([view(run, id).position.x, view(run, id).position.z]).toEqual([
        spawnOf(id).x + (id < 2 ? 4 : -4),
        -(spawnOf(id).y + 1),
      ]);
    }
    run.show(213);
    expectAtSpawns(run);
    const first = run.fake.page.camera.position.toArray();
    run.show(270);
    const late = run.fake.page.camera.position.toArray();
    for (let axis = 0; axis < 3; axis++) expect(first[axis], `camera ${axis}`).toBeCloseTo(late[axis]!, 6);
  });

  it('does so when a stall skips the whole countdown', async () => {
    const stream = script(660, (tick) => (tick <= 150 ? { phase: 'roundEnd', edit: scatter } : { edit: roundTwo }));
    const run = await fogged(stream.filter((entry) => entry.tick <= 150 || entry.tick >= 600));
    run.show(150);
    while (run.session.scene.frame.state.match!.round !== 2) {
      run.on(1);
      if (run.session.scene.frame.state.tick > 660) throw new Error('round 2 was never shown');
    }
    expectAtSpawns(run);
  });

  it('still blends within the countdown', async () => {
    const run = await fogged(
      script(60, (tick) => ({
        phase: 'warmup',
        edit: (s) => void (s.champions[1]!.facing = tick < 30 ? 0 : 1),
      })),
    );
    run.show(30);
    const frame = run.session.scene.frame;
    const out = createPoses(frame.state.champions.length);
    interpolatePoses(frame.previous, frame.state.champions, { alpha: 0.5 }, out);
    expect(out[1]!.facing).toBeCloseTo(0.5, 9);
  });

  it('an enemy who comes into view does not slide', async () => {
    const run = await fogged(
      script(60, (tick) => (tick < 30 ? { unseen: [2] } : { edit: (s) => moveTo(s, 2, 8, 3) })),
    );
    run.show(27);
    expect(hook(run, 'data-seen')).toBe('0,1,3');
    expect(view(run, 2).visible).toBe(false);
    expect(hook(run, 'data-bar2')).toBe('x');
    expect(hook(run, 'data-anim2')).toBe('x');
    expect(hook(run, 'data-floor')).toBe('on');
    expect(run.fake.canvas.dataset['fog']).toBe('on');
    run.show(30);
    for (const alpha of [0, 0.5, 1]) expect(poseAt(run, 2, alpha), `alpha ${alpha}`).toEqual({ x: 8, y: 3 });
    expect(view(run, 2).visible).toBe(true);
    expect([view(run, 2).position.x, view(run, 2).position.z]).toEqual([8, -3]);
    expect(hook(run, 'data-seen')).toBe('0,1,2,3');
  });

  it('an enemy who leaves view is not drawn from the snapshot without them on, and the ring lies where they were seen', async () => {
    const run = await fogged(
      script(60, (tick) => (tick < 30 ? { edit: (s) => moveTo(s, 2, 8, 3) } : { unseen: [2] })),
    );
    run.show(27);
    expect(view(run, 2).visible).toBe(true);
    run.show(30);
    expect(view(run, 2).visible).toBe(false);
    expect(hook(run, 'data-bar2')).toBe('x');
    expect(hook(run, 'data-ghosts')).toBe('2');
    const ring = run.session.scene.ghosts.group.children[2]!;
    expect([ring.position.x, ring.position.z]).toEqual([8, -3]);
  });

  it('the ring follows a champion object that every snapshot replaces', async () => {
    const run = await fogged(
      script(60, (tick) =>
        tick < 36 ? { edit: (s) => moveTo(s, 2, tick < 33 ? 8 : 9, 3) } : { unseen: [2] },
      ),
    );
    run.show(36);
    const ring = run.session.scene.ghosts.group.children[2]!;
    expect([ring.position.x, ring.position.z]).toEqual([9, -3]);
  });

  const dashStarted: SimEvent = { type: 'dashStarted', championId: 2, x: 8, y: 3, dirX: 1, dirY: 0, distance: 3, ticks: 12 };
  const dashing = (state: GameState, id: number): void => {
    state.champions[id]!.dash = { dirX: 1, dirY: 0, stepLength: 0, ticksLeft: 60, castId: null, then: [] };
  };

  it('an enemy who dashed out of sight does not run on the spot', async () => {
    const run = await fogged(
      script(75, (tick) =>
        tick < 45 ? { unseen: [2], events: tick === 30 ? [dashStarted] : [] } : { edit: (s) => moveTo(s, 2, 8, 3) },
      ),
    );
    run.show(45);
    run.on(2);
    expect(hook(run, 'data-anim2')).toBe('Idle');
  });

  it.each([
    ['M1', 'Idle+Attack'],
    ['Q', 'Idle+Cast'],
  ] as const)('an enemy who comes into view during a wind-up of %s plays its clip', async (slot, clip) => {
    const run = await fogged(
      script(60, (tick) =>
        tick < 30
          ? { unseen: [2] }
          : {
              edit: (s) => {
                s.champions[2]!.cast = { castId: 1, slot, ex: false, windupTicks: 60, windupLeft: 30 };
              },
            },
      ),
    );
    run.show(30);
    run.on(2);
    expect(hook(run, 'data-anim2')).toBe(clip);
  });

  // The end is told only to a team that sees it. Here it happens between two snapshots that both show the enemy.
  it('a dash whose end nobody saw does not stick, though every snapshot shows the enemy', async () => {
    const run = await fogged(
      script(75, (tick) => ({
        edit: (s) => void (tick >= 30 && tick < 39 && dashing(s, 2)),
        events: tick === 30 ? [dashStarted] : [],
      })),
    );
    run.show(36);
    expect(hook(run, 'data-anim2')).toBe('Run');
    run.show(45);
    run.on(2);
    expect(hook(run, 'data-anim2')).toBe('Idle');
  });

  it('a dash whose start nobody saw runs once two snapshots show it', async () => {
    const run = await fogged(script(75, (tick) => ({ edit: (s) => void (tick >= 30 && tick < 60 && dashing(s, 2)) })));
    run.show(36);
    run.on(2);
    expect(hook(run, 'data-anim2')).toBe('Run');
    run.show(66);
    run.on(2);
    expect(hook(run, 'data-anim2')).toBe('Idle');
  });

  it('a dash that is over when the page wakes up does not start with its late event', async () => {
    const run = await fogged(
      script(120, (tick) => ({
        edit: (s) => void (tick >= 33 && tick < 42 && dashing(s, 2)),
        events: tick === 33 ? [dashStarted] : [],
      })),
    );
    run.show(30);
    run.sleep(60);
    run.on(1);
    const pair = run.session.scene.frame.state.tick;
    expect(pair).toBeGreaterThan(60);
    run.on(1);
    expect(run.session.scene.frame.state.tick).toBe(pair);
    expect(hook(run, 'data-anim2')).toBe('Idle');
  });

  it('an enemy who came into view while the page slept plays the wind-up they are in', async () => {
    const run = await fogged(
      script(120, (tick) =>
        tick <= 30
          ? { unseen: [2] }
          : {
              edit: (s) => {
                s.champions[2]!.cast = { castId: 1, slot: 'M1', ex: false, windupTicks: 120, windupLeft: 60 };
              },
            },
      ),
    );
    run.show(30);
    run.sleep(60);
    run.on(3);
    expect(hook(run, 'data-anim2')).toBe('Idle+Attack');
  });

  it('a page that slept through the end of a round shows no ring of that round', async () => {
    const run = await fogged(
      script(120, (tick) => {
        if (tick <= 30) return { edit: (s) => moveTo(s, 2, 8, 3) };
        if (tick <= 45) return { phase: 'roundEnd' };
        return { unseen: [2], edit: (s) => void ((s.match as NonNullable<GameState['match']>).round = 2) };
      }),
    );
    run.show(30);
    run.sleep(60);
    run.on(2);
    expect(hook(run, 'data-seen')).toBe('0,1,3');
    expect(hook(run, 'data-ghosts')).toBe('');
  });

  it('a page that starts in the pause after a round shows nobody running on the spot', async () => {
    const run = await fogged(script(60, () => ({ phase: 'roundEnd', edit: (s) => dashing(s, 1) })));
    run.show(30);
    run.on(2);
    expect(hook(run, 'data-anim1')).toBe('Idle');
  });

  it('an enemy whom the end of the round shows in a frozen dash does not run on the spot', async () => {
    const run = await fogged(
      script(60, (tick) => (tick < 30 ? { unseen: [2] } : { phase: 'roundEnd', edit: (s) => dashing(s, 2) })),
    );
    run.show(30);
    run.on(2);
    expect(hook(run, 'data-anim2')).toBe('Idle');
  });

  it('a corpse that comes into view does not fall again', async () => {
    const dead = (state: GameState): void => {
      state.champions[2]!.alive = false;
      state.champions[2]!.health = 0;
    };
    const run = await fogged(
      script(75, (tick) => {
        if (tick < 30) return { unseen: [2] };
        const events: SimEvent[] = tick === 30 ? [{ type: 'death', targetId: 2, sourceId: 0 }] : [];
        return tick < 45 ? { unseen: [2], edit: dead, events } : { edit: dead };
      }),
    );
    let falls = 0;
    const none = (): void => undefined;
    run.session.scene.feedback.realistic[2] = {
      death: () => void (falls += 1),
      land: none,
      hit: none,
      cast: none,
      interrupt: none,
      reset: none,
      draw: none,
      flashJoint: () => -1,
    } as unknown as RealisticMotion;
    run.show(45);
    run.on(2);
    expect(falls).toBe(1);
    expect(hook(run, 'data-anim2')).toBe('Death');
    expect(run.session.scene.feedback.deaths).toBe(1);
  });

  // A round decided in the step that makes tick 33, so its countdown begins at tick 212 and round 2 at 392.
  const nextRound = (tick: number): Scripted => {
    if (tick < 33) return {};
    if (tick < 213) {
      return {
        phase: 'roundEnd',
        edit: (s) => {
          s.champions[2]!.alive = false;
          s.champions[2]!.health = 0;
        },
        events: tick === 33 ? [{ type: 'death', targetId: 2, sourceId: 0 }] : [],
      };
    }
    const match = (s: GameState): NonNullable<GameState['match']> => s.match as NonNullable<GameState['match']>;
    if (tick < 393) {
      return {
        phase: 'warmup',
        edit: (s) => {
          match(s).round = 1;
          match(s).phaseTicks = tick - 212;
        },
      };
    }
    return { edit: (s) => void (match(s).round = 2), events: tick === 393 ? [{ type: 'roundStarted', round: 2 }] : [] };
  };
  const anims = (run: Run): unknown[] => [0, 1, 2, 3].map((id) => hook(run, `data-anim${id}`));
  const IDLE = ['Idle', 'Idle', 'Idle', 'Idle'];

  it('has everyone up and the start zoom from the first frame of the countdown, and keeps a zoom chosen in it', async () => {
    const run = await fogged(script(420, nextRound));
    run.show(210);
    expect(hook(run, 'data-anim2')).toBe('Death');
    run.fake.page.cameraRig.zoom = 1;
    run.show(213);
    expect(anims(run)).toEqual(IDLE);
    expect([run.fake.page.cameraRig.zoom, hook(run, 'data-zoom')]).toEqual([0.2, '0.2']);
    run.fake.page.cameraRig.zoom = 0.7;
    run.show(399);
    expect(run.fake.page.cameraRig.zoom).toBe(0.7);
  });

  it('a page that slept from before the last death until the countdown has everyone up too', async () => {
    const run = await fogged(script(420, nextRound));
    run.show(30);
    run.fake.page.cameraRig.zoom = 1;
    run.sleep(270);
    run.on(3);
    expect(run.session.scene.frame.state.match?.phase).toBe('warmup');
    expect(run.session.scene.feedback.deaths).toBe(1);
    expect(anims(run)).toEqual(IDLE);
    expect(run.fake.page.cameraRig.zoom).toBe(0.2);
  });

  it('a page loaded in the middle of a later countdown shows everyone standing', async () => {
    const run = await fogged(
      script(60, (tick) => ({
        phase: 'warmup',
        edit: (s) => {
          const match = s.match as NonNullable<GameState['match']>;
          match.round = 2;
          match.phaseTicks = 60 + tick;
        },
      })),
    );
    run.show(30);
    run.on(2);
    expect(anims(run)).toEqual(IDLE);
  });

  it('outside the round phase every mark is undefined', async () => {
    const run = await fogged(
      script(75, (tick) => {
        if (tick < 30) return { phase: 'warmup' };
        if (tick < 45) return { edit: (s) => moveTo(s, 2, 8, 3) };
        return tick < 60 ? { unseen: [2] } : { phase: 'roundEnd' };
      }),
    );
    const fog = run.session.scene.fog;
    const marks = () => [fog.championMarks(), fog.projectileMarks(), fog.areaMarks()];
    run.show(27);
    expect(marks()).toEqual([undefined, undefined, undefined]);
    expect(hook(run, 'data-floor')).toBe('off');
    run.show(45);
    expect(fog.championMarks()?.[2]).toBe(0);
    expect(hook(run, 'data-ghosts')).toBe('2');
    run.show(60);
    expect(marks()).toEqual([undefined, undefined, undefined]);
    expect(hook(run, 'data-floor')).toBe('off');
    expect(hook(run, 'data-ghosts')).toBe('');
    expect(hook(run, 'data-seen')).toBe('0,1,2,3');
  });

  // The server has already left out what the team may not hear. The page has no sight of its own to ask: a
  // second gate would drop what it cannot work out, as the end of an allied bolt at a place nobody sees.
  // (12, 0) is a place neither ally has a line to, as the page would work it out.
  it.each([
    ['a bolt of an ally that hits an unseen enemy', { type: 'projectileHit', projectileId: 90, ownerId: 0, targetId: -1, x: 12, y: 0 }, 1],
    ['the end of a bolt whose spawn is long gone', { type: 'projectileExpired', projectileId: 91, reason: 'lifetime', x: 12, y: 0 }, 0],
  ] as const)('an event the server sent is told: %s', async (_name, event, sounds) => {
    const run = await fogged(
      script(60, (tick) => ({ unseen: [2, 3], events: tick === 30 ? [event] : [] })),
    );
    run.show(30);
    run.on(4);
    expect(hook(run, 'data-rings')).toBe('1');
    expect(run.fake.sounds).toHaveLength(sounds);
  });
});
