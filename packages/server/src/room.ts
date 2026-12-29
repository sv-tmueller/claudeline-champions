import { createBot } from '@claudeline/bots';
import type { Bot } from '@claudeline/bots';
import {
  decodeClientMessage,
  decodeFirstMessage,
  encodeServerMessage,
  encodeSnapshot,
  PROTOCOL_VERSION,
  RENDER_DELAY_TICKS,
  SNAPSHOT_EVERY,
  snapshotStateJson,
} from '@claudeline/protocol';
import type {
  ErrorCode,
  EventBatch,
  FirstMessage,
  ServerMessage,
  SessionMessage,
} from '@claudeline/protocol';
import {
  countStep,
  createMatch,
  createMatchNumbers,
  createMatchTally,
  createTeamSight,
  DEFAULT_ROUNDS_TO_WIN,
  filterEventsFor,
  redactFor,
  step,
  teamSight,
  writeNumbersFor,
} from '@claudeline/sim';
import type { GameState, MatchConfig, MatchNumbers, MatchTally, PlayerInput, TeamId, TeamSight } from '@claudeline/sim';
import type { RoomData } from './data';
import { InputQueue } from './input-queue';
import {
  BOT_NAME,
  clearBots,
  configure,
  createLobby,
  describeSeats,
  everyoneReady,
  fillBots,
  humanSeats,
  join,
  leave,
  moveHost,
  select,
  setReady,
} from './lobby';
import type { Lobby } from './lobby';
import { StepClock } from './step-clock';

/** The twentieth bad message in a row closes the connection (online design section 4, a default). */
export const BAD_MESSAGE_LIMIT = 20;

/**
 * A congested client with more than this many ticks (2 s) since its last snapshot is closed and
 * treated as a disconnect (online design sections 4 and 8, a default).
 */
export const CONGESTION_CLOSE_TICKS = 120;

/**
 * How long a human's seat waits for them after the socket is gone: in the lobby it is then freed, in
 * a match a bot plays the champion until they are back.
 */
export const HOLD_MS = 10_000;

/** A match with no human connected for this long is dropped, and the room is empty. */
export const EMPTY_MATCH_MS = 60_000;

/**
 * Hooks for a test that watches the Room. The loopback test records what the Room did with them;
 * production passes none, so nothing is recorded.
 */
export interface RoomObserver {
  /** A match was created with this seed and this config. */
  matchStarted?(seed: number, config: MatchConfig): void;
  /**
   * After each step, with the inputs it was given. The records of a bot are overwritten by its
   * next think, so a recorder copies what it keeps.
   */
  stepped?(state: GameState, inputs: readonly (PlayerInput | undefined)[]): void;
}

export interface RoomOptions {
  /** The room's code. The router draws it (P3); the Room only carries it. */
  roomCode: string;
  data: RoomData;
  /** Sends one text to a connection. */
  send(conn: number, text: string): void;
  /** Closes a connection from the server's side. */
  close(conn: number): void;
  /** The wall clock in milliseconds, injected: the Room reads no other time. */
  now(): number;
  /** Entropy, injected: the Room draws no other. */
  randomBytes(n: number): Uint8Array;
  /** Called once when the lobby holds no human. */
  empty(): void;
  /** `DEFAULT_ROUNDS_TO_WIN` unless a test shortens the match. */
  roundsToWin?: number;
  /** `HOLD_MS` unless a test shortens it. */
  holdMs?: number;
  /** `EMPTY_MATCH_MS` unless a test shortens it. */
  emptyMatchMs?: number;
  observer?: RoomObserver;
}

interface ConnState {
  /** -1 before welcome. */
  seat: number;
  /** Bad messages in a row since welcome. */
  bad: number;
  /** The router says this socket's send buffer is over its limit: no snapshots until it is not. */
  congested: boolean;
}

interface MatchRun {
  state: GameState;
  /** What each team sees of `state`, written after every step: its bots and its players get no more. */
  sights: Record<TeamId, TeamSight>;
  config: MatchConfig;
  difficulty: Lobby['settings']['difficulty'];
  seed: number;
  /** Champion id to seat, and seat to champion id (-1 for a seat the room does not have). */
  seatOfId: number[];
  idOfSeat: number[];
  /** By champion id: the bot driving it, if any. */
  bots: (Bot | undefined)[];
  /** By seat: the input queue of a human seat. */
  queues: InputQueue[];
  /** By seat: the batches since that client's last snapshot. */
  pending: EventBatch[][];
  /** By seat: the tick of the last snapshot sent to that client (the match's first tick at the start). */
  sentTick: number[];
  inputs: (PlayerInput | undefined)[];
  /** By champion id: the totals of the `death` events so far, for a player who returns. */
  kills: number[];
  deaths: number[];
  /** The scoreboard's numbers of everyone. It leaves the room through `numbersFor` only. */
  tally: MatchTally;
  /** Since when no human is connected, on the room's clock; null while one is. */
  aloneSince: number | null;
}

/** An outcome of a lobby message: `bad` counts toward the twenty, anything else resets the count. */
type Outcome = 'ok' | 'bad' | ErrorCode;

function see(run: MatchRun): void {
  teamSight(run.state, 'A', run.sights.A);
  teamSight(run.state, 'B', run.sights.B);
}

/** The team of a champion id. The seats of a match do not change team while it runs. */
function teamOf(run: MatchRun, id: number): TeamId {
  return run.state.champions[id]?.team ?? 'A';
}

/** The one way a state leaves the room: as a team may have it (fog design section 6.1). */
function stateJsonFor(run: MatchRun, team: TeamId): string {
  return snapshotStateJson(redactFor(run.state, team, run.sights[team]));
}

/** The scoreboard's numbers as a team may have them: the enemies' stop at the end of the last round. */
function numbersFor(run: MatchRun, team: TeamId): MatchNumbers {
  const numbers = createMatchNumbers(run.state.champions, team);
  writeNumbersFor(run.tally, run.state, team, numbers);
  return numbers;
}

function seedOf(bytes: Uint8Array): number {
  return ((bytes[0] ?? 0) | ((bytes[1] ?? 0) << 8) | ((bytes[2] ?? 0) << 16) | ((bytes[3] ?? 0) << 24)) >>> 0;
}

/**
 * One room: the lobby and, one at a time, its matches (online design sections 4 and 5). It holds no
 * process and no transport. Messages arrive through `open`, `message` and `closed`, texts leave
 * through `send`, and the loop is `wake`, which the owner calls on a timer (package P3). Every
 * branch is total over decoded messages: it answers an invalid one with `error` and never throws.
 */
export class Room {
  private readonly o: RoomOptions;
  private readonly lobby: Lobby;
  private readonly conns = new Map<number, ConnState>();
  private readonly clock = new StepClock();
  private run: MatchRun | null = null;

  constructor(options: RoomOptions) {
    this.o = options;
    this.lobby = createLobby(options.data);
  }

  get phase(): 'lobby' | 'match' {
    return this.run === null ? 'lobby' : 'match';
  }

  /** A match runs or a seat is held: the owner keeps calling `wake`. */
  get waiting(): boolean {
    return this.run !== null || humanSeats(this.lobby).some((i) => this.lobby.seats[i]?.conn === null);
  }

  /** A connection arrived. Its first message must create, join or reconnect. */
  open(conn: number): void {
    this.conns.set(conn, { seat: -1, bad: 0, congested: false });
  }

  /** The text of one message from a connection. A connection the Room does not know is ignored. */
  message(conn: number, text: string): void {
    const st = this.conns.get(conn);
    if (st === undefined) return;
    if (st.seat === -1) {
      this.first(conn, st, text);
      return;
    }
    const decoded = decodeClientMessage(text);
    const outcome: Outcome = decoded.ok ? this.session(conn, st, decoded.message) : 'bad';
    if (outcome === 'bad') {
      this.badMessage(conn, st);
      return;
    }
    st.bad = 0;
    if (outcome !== 'ok') this.error(conn, outcome, false);
  }

  /**
   * The router reports that a connection's send buffer crossed its limit (`on`) or fell back under
   * it. While it is on, `snapshots` skips the client and its batches wait for the next one it gets.
   */
  congested(conn: number, on: boolean): void {
    const st = this.conns.get(conn);
    if (st !== undefined) st.congested = on;
  }

  /**
   * A connection's socket is gone. The seat stays the player's, not ready, for `reconnect`; `wake`
   * settles what becomes of it. In a match the champion gets the sim's missing input meanwhile.
   */
  closed(conn: number): void {
    const st = this.conns.get(conn);
    if (st === undefined) return;
    this.conns.delete(conn);
    if (st.seat === -1) return;
    const seat = this.lobby.seats[st.seat];
    if (seat === undefined) return;
    seat.conn = null;
    seat.ready = false;
    seat.awaySince = this.o.now();
    if (this.run !== null) {
      this.drop(this.run, st.seat);
      this.noteAlone(this.run);
    }
    this.broadcastRoom();
  }

  /**
   * The loop: settles the absent, then runs the steps the injected clock owes, at most 5 for a wake
   * and none while no match runs. A longer stall drops the backlog.
   */
  wake(): void {
    this.settleAbsent();
    if (this.run === null) return;
    const steps = this.clock.advance(this.o.now());
    for (let i = 0; i < steps && this.run !== null; i++) this.tick(this.run);
  }

  /** What time does to the players who are gone. */
  private settleAbsent(): void {
    const now = this.o.now();
    const holdMs = this.o.holdMs ?? HOLD_MS;
    const run = this.run;
    if (run !== null && run.aloneSince !== null && now - run.aloneSince >= (this.o.emptyMatchMs ?? EMPTY_MATCH_MS)) {
      this.dropMatch();
      return;
    }
    for (const i of humanSeats(this.lobby)) {
      const seat = this.lobby.seats[i];
      if (seat === undefined || seat.awaySince === null || now - seat.awaySince < holdMs) continue;
      // An absent seat is never ready, so no match starts before the last of these is freed.
      if (run === null) this.freeLobbySeat(i);
      else {
        const id = run.idOfSeat[i] ?? -1;
        if (id !== -1) run.bots[id] ??= createBot(id, run.difficulty, run.seed * 100 + id);
      }
    }
  }

  /** What is queued for a seat or from it goes with its socket. */
  private drop(run: MatchRun, seat: number): void {
    run.queues[seat]?.reset();
    run.pending[seat] = [];
  }

  private noteAlone(run: MatchRun): void {
    if (humanSeats(this.lobby).some((i) => this.lobby.seats[i]?.conn !== null)) run.aloneSince = null;
    else run.aloneSince ??= this.o.now();
  }

  /** Nobody is coming back to this match: it is not played out. */
  private dropMatch(): void {
    this.run = null;
    clearBots(this.lobby);
    for (const seat of humanSeats(this.lobby)) leave(this.lobby, seat);
    this.o.empty();
  }

  // The first message of a connection.

  private first(conn: number, st: ConnState, text: string): void {
    const decoded = decodeFirstMessage(text);
    if (!decoded.ok) {
      this.fatal(conn, decoded.code);
      return;
    }
    const m: FirstMessage = decoded.message;
    switch (m.t) {
      case 'createRoom':
        // The router sends one createRoom to a new room. A second one has nothing to create.
        if (this.lobby.hostSeat !== -1 || this.run !== null) this.fatal(conn, 'badMessage');
        else this.seat(conn, st, m.name);
        return;
      case 'joinRoom':
        if (m.roomCode !== this.o.roomCode) this.fatal(conn, 'roomNotFound');
        else if (this.run !== null) this.fatal(conn, 'matchRunning');
        else if (this.lobby.hostSeat === -1) this.fatal(conn, 'roomNotFound');
        else this.seat(conn, st, m.name);
        return;
      case 'reconnect': {
        const seat = this.lobby.seats.findIndex((s) => s.kind === 'human' && s.token === m.token);
        if (seat === -1) this.fatal(conn, 'badToken');
        else this.back(conn, st, seat, m.token);
        return;
      }
      default:
        return m satisfies never;
    }
  }

  private seat(conn: number, st: ConnState, name: string): void {
    const token = `${this.o.roomCode}.${Buffer.from(this.o.randomBytes(16)).toString('base64url')}`;
    const seat = join(this.lobby, this.o.data, { name, conn, token });
    if (seat === null) {
      this.fatal(conn, 'roomFull');
      return;
    }
    st.seat = seat;
    this.welcome(conn, seat, token);
    this.broadcastRoom();
  }

  private welcome(conn: number, seat: number, token: string): void {
    this.send(conn, {
      t: 'welcome',
      v: PROTOCOL_VERSION,
      roomCode: this.o.roomCode,
      seat,
      token,
      roster: this.o.data.roster,
      arenas: this.o.data.listings,
    });
  }

  /**
   * A player returns to their seat on a new socket. A socket still on the seat is another tab, or one
   * the network lost before the server noticed: it is told and closed, and reports nothing after that.
   */
  private back(conn: number, st: ConnState, index: number, token: string): void {
    const seat = this.lobby.seats[index];
    if (seat === undefined) return;
    if (seat.conn !== null) {
      this.fatal(seat.conn, 'badToken');
    }
    seat.conn = conn;
    seat.awaySince = null;
    // Not ready, whether or not the old socket was reported closed before this one arrived.
    seat.ready = false;
    st.seat = index;
    this.welcome(conn, index, token);
    this.broadcastRoom();
    const run = this.run;
    if (run === null) return;
    const id = run.idOfSeat[index] ?? -1;
    if (id === -1) return;
    run.bots[id] = undefined;
    run.aloneSince = null;
    // The new page counts its inputs from 0 again, and what happened before it is in the state.
    this.drop(run, index);
    this.matchStart(run, conn, id);
    const team = teamOf(run, id);
    this.o.send(conn, encodeSnapshot(run.state.tick, -1, stateJsonFor(run, team), numbersFor(run, team), []));
    run.sentTick[index] = run.state.tick;
  }

  // A message after welcome.

  private session(conn: number, st: ConnState, m: SessionMessage): Outcome {
    const seat = st.seat;
    switch (m.t) {
      case 'ping':
        this.send(conn, { t: 'pong', id: m.id, tick: this.run?.state.tick ?? 0 });
        return 'ok';
      case 'input': {
        // After matchEnd the race of a late input is dropped silently and counts as valid.
        this.run?.queues[seat]?.push(m.tick, m.input);
        return 'ok';
      }
      case 'leave':
        this.leaveSeat(conn, st);
        return 'ok';
      case 'ready':
        if (this.run !== null) return 'notInLobby';
        setReady(this.lobby, seat, m.ready);
        this.broadcastRoom();
        this.startIfReady();
        return 'ok';
      case 'select': {
        if (this.run !== null) return 'notInLobby';
        const refusal = select(this.lobby, this.o.data, seat, m.team, m.championId);
        if (refusal !== null) return refusal === 'badMessage' ? 'bad' : refusal;
        this.broadcastRoom();
        return 'ok';
      }
      case 'settings': {
        if (this.run !== null) return 'notInLobby';
        if (this.lobby.hostSeat !== seat) return 'notHost';
        const refusal = configure(this.lobby, this.o.data, m.settings);
        if (refusal !== null) return refusal === 'badMessage' ? 'bad' : refusal;
        this.broadcastRoom();
        return 'ok';
      }
      default:
        return m satisfies never;
    }
  }

  /** An answer of `badMessage` after welcome: not fatal until the twentieth in a row. */
  private badMessage(conn: number, st: ConnState): void {
    st.bad++;
    if (st.bad < BAD_MESSAGE_LIMIT) {
      this.error(conn, 'badMessage', false);
      return;
    }
    this.error(conn, 'badMessage', true);
    this.leaveSeat(conn, st);
  }

  /** A player is gone for good: the seat is free at once and its token dies with it. */
  private leaveSeat(conn: number, st: ConnState): void {
    this.o.close(conn);
    this.conns.delete(conn);
    if (this.run === null) this.freeLobbySeat(st.seat);
    else this.botTakesSeat(this.run, st.seat);
  }

  // The lobby.

  private freeLobbySeat(seat: number): void {
    leave(this.lobby, seat);
    if (humanSeats(this.lobby).length === 0) {
      this.o.empty();
      return;
    }
    this.broadcastRoom();
    this.startIfReady();
  }

  private startIfReady(): void {
    if (this.run === null && everyoneReady(this.lobby)) this.startMatch();
  }

  private startMatch(): void {
    const { lobby } = this;
    const { data } = this.o;
    const order = fillBots(lobby, data);
    const config: MatchConfig = {
      teamSize: lobby.settings.teamSize,
      players: order.map((seat) => {
        const s = lobby.seats[seat];
        return { championId: s?.championId ?? '', team: s?.team ?? 'A' };
      }),
      roundsToWin: this.o.roundsToWin ?? DEFAULT_ROUNDS_TO_WIN,
    };
    const arena = data.arenas.find((a) => a.id === lobby.settings.arenaId);
    if (arena === undefined) throw new Error(`the room's arena ${lobby.settings.arenaId} is not in its data`);
    // The orb is on in every match the room plays when its data has a point for the arena; the key
    // stays out of the config otherwise, never undefined (the codec and the checksum read the key).
    const orb = data.orbs.get(arena.id);
    if (orb !== undefined) config.energyOrb = { x: orb.x, y: orb.y };
    const seed = seedOf(this.o.randomBytes(4));
    const state = createMatch(config, arena, seed, data.kits);

    const idOfSeat: number[] = lobby.seats.map(() => -1);
    order.forEach((seat, id) => {
      idOfSeat[seat] = id;
    });
    const run: MatchRun = {
      state,
      sights: { A: createTeamSight(), B: createTeamSight() },
      config,
      difficulty: lobby.settings.difficulty,
      seed,
      seatOfId: order,
      idOfSeat,
      bots: order.map(() => undefined),
      queues: lobby.seats.map(() => new InputQueue()),
      pending: lobby.seats.map(() => []),
      sentTick: lobby.seats.map(() => state.tick),
      inputs: [],
      kills: order.map(() => 0),
      deaths: order.map(() => 0),
      tally: createMatchTally(state),
      aloneSince: null,
    };
    order.forEach((seat, id) => {
      if (lobby.seats[seat]?.kind === 'bot') run.bots[id] = createBot(id, run.difficulty, seed * 100 + id);
    });
    see(run);
    this.run = run;
    this.o.observer?.matchStarted?.(seed, config);

    this.broadcastRoom();
    for (const seat of humanSeats(lobby)) {
      const conn = lobby.seats[seat]?.conn;
      if (conn === null || conn === undefined) continue;
      this.matchStart(run, conn, idOfSeat[seat] ?? 0);
    }
    this.clock.reset();
    this.clock.advance(this.o.now());
  }

  private matchStart(run: MatchRun, conn: number, you: number): void {
    this.send(conn, {
      t: 'matchStart',
      you,
      config: run.config,
      arena: run.state.arena,
      kits: run.state.kits,
      kills: run.kills,
      deaths: run.deaths,
      snapshotEvery: SNAPSHOT_EVERY,
      renderDelay: RENDER_DELAY_TICKS,
    });
  }

  /** A human leaves a running match: a bot takes the seat for good (online design section 5). */
  private botTakesSeat(run: MatchRun, index: number): void {
    const seat = this.lobby.seats[index];
    const id = run.idOfSeat[index] ?? -1;
    if (seat === undefined || id === -1) return;
    seat.kind = 'bot';
    seat.name = BOT_NAME;
    seat.ready = false;
    seat.conn = null;
    seat.token = null;
    moveHost(this.lobby, index);
    run.bots[id] = createBot(id, run.difficulty, run.seed * 100 + id);
    this.drop(run, index);
    if (humanSeats(this.lobby).length === 0) {
      this.dropMatch();
      return;
    }
    this.noteAlone(run);
    this.broadcastRoom();
  }

  // One tick of a match (online design section 4, order within a tick).

  private tick(run: MatchRun): void {
    const { state, inputs } = run;
    inputs.length = 0;
    for (let id = 0; id < run.seatOfId.length; id++) {
      const seat = run.seatOfId[id] ?? 0;
      const bot = run.bots[id];
      if (bot !== undefined) inputs[id] = bot.think(state, run.sights[teamOf(run, id)]);
      // A human with no socket and no stand-in yet gets the sim's missing input, not a repeat.
      else inputs[id] = this.lobby.seats[seat]?.conn === null ? undefined : run.queues[seat]?.take();
    }
    step(state, inputs);
    see(run);
    countStep(run.tally, state);
    this.o.observer?.stepped?.(state, inputs);
    // By the rule of the client's scoreboard: a death counts for its victim, a kill only for another.
    for (const e of state.events) {
      if (e.type !== 'death') continue;
      run.deaths[e.targetId] = (run.deaths[e.targetId] ?? 0) + 1;
      if (e.sourceId >= 0 && e.sourceId !== e.targetId) run.kills[e.sourceId] = (run.kills[e.sourceId] ?? 0) + 1;
    }

    if (state.events.length > 0) this.batchEvents(run);
    const ended = state.events.find((e) => e.type === 'matchEnded');
    if (state.tick % SNAPSHOT_EVERY === 0 || ended !== undefined) this.snapshots(run);
    if (ended !== undefined && ended.type === 'matchEnded') {
      for (const seat of humanSeats(this.lobby)) {
        const conn = this.lobby.seats[seat]?.conn;
        if (conn !== null && conn !== undefined) {
          this.send(conn, { t: 'matchEnd', winner: ended.winner, scoreA: ended.scoreA, scoreB: ended.scoreB });
        }
      }
      this.endMatch();
    }
  }

  /** The tick's events, filtered once for each team that has someone to send them to. */
  private batchEvents(run: MatchRun): void {
    const { state } = run;
    const batches: Partial<Record<TeamId, EventBatch>> = {};
    for (const seat of humanSeats(this.lobby)) {
      if (this.lobby.seats[seat]?.conn === null) continue;
      const team = teamOf(run, run.idOfSeat[seat] ?? -1);
      // step clears state.events in place on the next call, so a batch holds a copy.
      const batch = (batches[team] ??= {
        tick: state.tick,
        events: structuredClone(filterEventsFor(state, team, run.sights[team], state.events)),
      });
      if (batch.events.length > 0) run.pending[seat]?.push(batch);
    }
  }

  private snapshots(run: MatchRun): void {
    const stateJson: Partial<Record<TeamId, string>> = {};
    for (const seat of humanSeats(this.lobby)) {
      const conn = this.lobby.seats[seat]?.conn;
      if (conn === null || conn === undefined) continue;
      if (this.conns.get(conn)?.congested === true) {
        // The batches stay pending for the next snapshot this client gets, unless it has fallen too far behind.
        if (run.state.tick - (run.sentTick[seat] ?? 0) > CONGESTION_CLOSE_TICKS) {
          this.o.close(conn);
          this.closed(conn);
        }
        continue;
      }
      const ack = run.queues[seat]?.ack ?? -1;
      const team = teamOf(run, run.idOfSeat[seat] ?? -1);
      const json = (stateJson[team] ??= stateJsonFor(run, team));
      this.o.send(conn, encodeSnapshot(run.state.tick, ack, json, numbersFor(run, team), run.pending[seat] ?? []));
      run.pending[seat] = [];
      run.sentTick[seat] = run.state.tick;
    }
  }

  /** Back to the lobby: ready reset, bots cleared, and the hold of an absent human starts anew. */
  private endMatch(): void {
    this.run = null;
    clearBots(this.lobby);
    for (const seat of humanSeats(this.lobby)) {
      const s = this.lobby.seats[seat];
      if (s === undefined) continue;
      s.ready = false;
      if (s.conn === null) s.awaySince = this.o.now();
    }
    this.broadcastRoom();
  }

  // Sending.

  private send(conn: number, message: ServerMessage): void {
    this.o.send(conn, encodeServerMessage(message));
  }

  private error(conn: number, code: ErrorCode, fatal: boolean): void {
    this.send(conn, { t: 'error', code, fatal });
  }

  /** An error that closes the connection, before welcome. */
  private fatal(conn: number, code: ErrorCode): void {
    this.error(conn, code, true);
    this.o.close(conn);
    this.conns.delete(conn);
  }

  private broadcastRoom(): void {
    const message: ServerMessage = {
      t: 'room',
      roomCode: this.o.roomCode,
      phase: this.phase,
      hostSeat: this.lobby.hostSeat,
      settings: this.lobby.settings,
      seats: describeSeats(this.lobby),
    };
    const text = encodeServerMessage(message);
    for (const seat of humanSeats(this.lobby)) {
      const conn = this.lobby.seats[seat]?.conn;
      if (conn !== null && conn !== undefined) this.o.send(conn, text);
    }
  }
}
