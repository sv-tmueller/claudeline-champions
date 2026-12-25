import type { RoomMessage } from '@claudeline/protocol';
import { openSession, type Entry, type Session, type SessionEnd } from './net/session';
import type { Transport } from './net/transport';
import { tidyCode } from './online-address';
import { BAD_SERVER, codeProblem, endSentence, nameProblem } from './online-words';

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
}

export interface OnlineFlow {
  create(name: string): void;
  join(name: string, code: string): void;
  leave(): void;
  tick(): void;
}

export function createOnlineFlow(options: OnlineFlowOptions): OnlineFlow {
  const { server } = options;
  let session: Session | null = null;
  let view: OnlineView = {
    step: 'start',
    message: server === null ? BAD_SERVER : '',
    code: options.code,
    room: null,
    seat: -1,
  };

  function change(next: Partial<OnlineView>): void {
    view = { ...view, ...next };
    options.show(view);
  }
  const outside = (message: string): void => change({ step: 'start', message, room: null, seat: -1 });

  function enter(url: string, entry: Entry): void {
    // Once the code is known the entry names it: a lost connection says which room to join again.
    let known = entry;
    change({ step: 'busy', message: 'Connecting' });
    session = openSession(
      options.connect(url),
      entry,
      {
        room(room, welcome) {
          if (view.step !== 'room') {
            known = { kind: 'join', name: entry.name, roomCode: welcome.roomCode };
            options.rename(welcome.roomCode);
          }
          change({ step: 'room', message: '', code: welcome.roomCode, room, seat: welcome.seat });
        },
        refused(code) {
          change({ message: endSentence({ why: 'refused', code }, known) });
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
      if (view.step !== 'room') return;
      session?.leave();
      session = null;
      options.rename('');
      outside('');
    },
    tick() {
      session?.tick(options.now());
    },
  };
}
