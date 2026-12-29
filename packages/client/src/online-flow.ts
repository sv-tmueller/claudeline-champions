import type { ArenaListing, MatchStartMessage, RoomMessage, RoomSettings, SessionMessage } from '@claudeline/protocol';
import type { TeamId } from '@claudeline/sim';
import { openSession, type Entry, type Session, type SessionEnd } from './net/session';
import type { Transport } from './net/transport';
import { tidyCode } from './online-address';
import type { SeatStore } from './online-seat';
import {
  BAD_SERVER,
  LOST_TRYING,
  NOT_ALL_FIT,
  REFUSED,
  TEAM_FULL,
  backToRoom,
  codeProblem,
  endSentence,
  isHosted,
  nameProblem,
  tokenRoom,
} from './online-words';

// What the online screen shows and what its buttons do. No DOM: menus/online.ts draws the view.

export interface OnlineView {
  step: 'start' | 'busy' | 'room';
  /** The sentence under the form, '' for none. */
  message: string;
  /** What the code field holds. */
  code: string;
  room: RoomMessage | null;
  /** This player's seat in `room`, -1 outside. */
  seat: number;
  /** The champion ids and the arenas of the server, empty outside a room. */
  roster: readonly string[];
  arenas: readonly ArenaListing[];
}

/** A started match: the open connection and what the server said it plays. */
export interface OnlineMatch {
  transport: Transport;
  start: MatchStartMessage;
}

export interface OnlineFlowOptions {
  /** `serverAddress` of the page. */
  server: string | null;
  /** `roomOf` the page. */
  code: string;
  connect(url: string): Transport;
  now(): number;
  /** The seat the tab remembers. */
  seats: SeatStore;
  /** At the start and after every change. */
  show(view: OnlineView): void;
  /** The room the address should name, '' for none. */
  rename(roomCode: string): void;
  /** Once: the flow and its session leave the connection alone from here. */
  started(match: OnlineMatch): void;
}

export interface OnlineFlow {
  create(name: string): void;
  join(name: string, code: string): void;
  leave(): void;
  tick(): void;
  pick(team: TeamId, championId: string): void;
  /** The host's change to the match. */
  set(change: Partial<RoomSettings>): void;
  ready(on: boolean): void;
}

/** The waits between the tries to get back: 0.5 s, then double, at most 4 s, for 60 s from the loss. */
export const FIRST_WAIT_MS = 500;
export const LONGEST_WAIT_MS = 4000;
export const GIVE_UP_MS = 60_000;

export function createOnlineFlow(options: OnlineFlowOptions): OnlineFlow {
  const { server } = options;
  let session: Session | null = null;
  // The server's `teamFull` answers both, and each needs its own sentence.
  let asked: 'pick' | 'set' = 'pick';
  // Set while the page tries to get back to a seat it lost the connection to.
  let retry: { token: string; lostMs: number; waitMs: number; dueMs: number } | null = null;
  let view: OnlineView = {
    step: 'start',
    message: server === null ? BAD_SERVER : '',
    code: options.code,
    room: null,
    seat: -1,
    roster: [],
    arenas: [],
  };

  function change(next: Partial<OnlineView>): void {
    view = { ...view, ...next };
    options.show(view);
  }
  const outside = (message: string): void =>
    change({ step: 'start', message, room: null, seat: -1, roster: [], arenas: [] });
  /** A request of the room. Without a session in a room there is nobody to ask. */
  const request = (message: SessionMessage): void => {
    if (view.step === 'room') session?.send(message);
  };

  function enter(url: string, entry: Entry, sentence = 'Connecting'): void {
    // Once the code is known the entry names it: a lost connection says which room to join again.
    let known = entry;
    let token: string | null = null;
    change({ step: 'busy', message: sentence });
    const transport = options.connect(url);
    session = openSession(
      transport,
      entry,
      {
        welcome(welcome) {
          token = welcome.token;
          options.seats.save(url, welcome.token);
        },
        room(room, welcome) {
          if (view.step !== 'room') {
            retry = null;
            if (known.kind === 'create') known = { kind: 'join', name: known.name, roomCode: welcome.roomCode };
            options.rename(welcome.roomCode);
          }
          const { roomCode, seat, roster, arenas } = welcome;
          change({ step: 'room', message: '', code: roomCode, room, seat, roster, arenas });
        },
        refused(code) {
          const full = asked === 'set' ? NOT_ALL_FIT : TEAM_FULL;
          change({ message: code === 'teamFull' ? full : REFUSED });
        },
        matchStart(start) {
          session = null;
          retry = null;
          options.started({ transport, start });
        },
        ended(end: SessionEnd) {
          session = null;
          if (end.why === 'lost' && token !== null) {
            const now = options.now();
            retry = { token, lostMs: now, waitMs: FIRST_WAIT_MS, dueMs: now + FIRST_WAIT_MS };
            const gone = { room: null, seat: -1, roster: [], arenas: [] };
            change({ step: 'busy', message: LOST_TRYING, code: tokenRoom(token), ...gone });
            return;
          }
          // A try that found no server is one more failed try.
          if (end.why === 'unreachable' && retry !== null) {
            retry.waitMs = Math.min(retry.waitMs * 2, LONGEST_WAIT_MS);
            retry.dueMs = options.now() + retry.waitMs;
            return;
          }
          retry = null;
          if (end.why === 'refused' && (end.code === 'badToken' || end.code === 'roomNotFound')) {
            options.seats.forget();
          }
          outside(endSentence(end, known, token !== null, isHosted(url)));
        },
      },
      options.now(),
    );
  }

  /** The next try to get back is due, or it is time to give up. */
  function retryNow(url: string): void {
    if (retry === null) return;
    const now = options.now();
    if (now - retry.lostMs >= GIVE_UP_MS) {
      session?.drop();
      session = null;
      const roomCode = tokenRoom(retry.token);
      retry = null;
      outside(endSentence({ why: 'lost' }, { kind: 'join', name: '', roomCode }));
    } else if (session === null && now >= retry.dueMs) {
      enter(url, { kind: 'return', token: retry.token }, LOST_TRYING);
    }
  }

  /** The server to connect to, or null when the form must stay as it is. */
  function ready(problem: string | null): string | null {
    const message = server === null ? BAD_SERVER : problem;
    if (message === null) return server;
    change({ message });
    return null;
  }

  options.show(view);
  const token = server === null ? null : options.seats.load(server, options.code);
  if (server !== null && token !== null) {
    // The first of the tries, not the only one: a page that has just loaded itself can meet the next outage.
    const now = options.now();
    retry = { token, lostMs: now, waitMs: FIRST_WAIT_MS, dueMs: now };
    change({ code: tokenRoom(token) });
    enter(server, { kind: 'return', token }, backToRoom(tokenRoom(token)));
  }
  return {
    create(name) {
      if (view.step !== 'start') return;
      const url = ready(nameProblem(name));
      if (url !== null) enter(url, { kind: 'create', name });
    },
    join(name, code) {
      if (view.step !== 'start') return;
      const roomCode = tidyCode(code);
      change({ code: roomCode });
      const url = ready(nameProblem(name) ?? codeProblem(roomCode));
      if (url !== null) enter(url, { kind: 'join', name, roomCode });
    },
    leave() {
      if (view.step !== 'room' || session === null) return;
      session.leave();
      session = null;
      options.seats.forget();
      options.rename('');
      outside('');
    },
    tick() {
      session?.tick(options.now());
      if (server !== null) retryNow(server);
    },
    pick(team, championId) {
      asked = 'pick';
      request({ t: 'select', team, championId });
    },
    set(change) {
      const { room, seat, arenas } = view;
      if (room === null || seat !== room.hostSeat) return;
      const settings = { ...room.settings, ...change };
      // An arena with two places a team takes the team size down with it: the server refuses the pair.
      if (arenas.find((arena) => arena.id === settings.arenaId)?.maxTeamSize === 2) settings.teamSize = 2;
      // The server clears every ready flag on any settings, so the same ones are not sent again.
      const now = room.settings;
      const same = now.arenaId === settings.arenaId && now.teamSize === settings.teamSize;
      if (same && now.difficulty === settings.difficulty) return;
      asked = 'set';
      request({ t: 'settings', settings });
    },
    ready(on) {
      request({ t: 'ready', ready: on });
    },
  };
}
