import type { ArenaListing, MatchStartMessage, RoomMessage, RoomSettings, SessionMessage } from '@claudeline/protocol';
import type { TeamId } from '@claudeline/sim';
import { openSession, type Entry, type Session, type SessionEnd } from './net/session';
import type { Transport } from './net/transport';
import { tidyCode } from './online-address';
import { BAD_SERVER, NOT_ALL_FIT, REFUSED, TEAM_FULL, codeProblem, endSentence, nameProblem } from './online-words';

// What the online screen shows and what its buttons do. No DOM: lobby-dom.ts draws the view.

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

export function createOnlineFlow(options: OnlineFlowOptions): OnlineFlow {
  const { server } = options;
  let session: Session | null = null;
  // The server's `teamFull` answers both, and each needs its own sentence.
  let asked: 'pick' | 'set' = 'pick';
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

  function enter(url: string, entry: Entry): void {
    // Once the code is known the entry names it: a lost connection says which room to join again.
    let known = entry;
    change({ step: 'busy', message: 'Connecting' });
    const transport = options.connect(url);
    session = openSession(
      transport,
      entry,
      {
        room(room, welcome) {
          if (view.step !== 'room') {
            known = { kind: 'join', name: entry.name, roomCode: welcome.roomCode };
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
          options.started({ transport, start });
        },
        ended(end: SessionEnd) {
          session = null;
          outside(endSentence(end, known));
        },
      },
      options.now(),
    );
  }

  /** The server to connect to, or null when the form must stay as it is. */
  function ready(problem: string | null): string | null {
    if (server === null) return null;
    if (problem !== null) change({ message: problem });
    return problem === null ? server : null;
  }

  options.show(view);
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
      options.rename('');
      outside('');
    },
    tick() {
      session?.tick(options.now());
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
      asked = 'set';
      request({ t: 'settings', settings });
    },
    ready(on) {
      request({ t: 'ready', ready: on });
    },
  };
}
