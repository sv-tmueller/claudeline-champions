import { randomBytes } from 'node:crypto';
import { parseToChild } from './ipc';
import type { ToRouter } from './ipc';
import { loadRoomData } from './data';
import { Room } from './room';

/**
 * How often the loop wakes the Room while it waits, in milliseconds. A step is 16.7 ms, so the
 * wake is a few times finer: the Room's fixed-step accumulator turns the wakes into steps and a
 * late wake runs more of them (at most 5, then it drops the backlog).
 */
export const WAKE_MS = 4;

export interface RoomChildOptions {
  roomCode: string;
  /** Milliseconds on a monotonic clock, `performance.now()` unless a test scales it. */
  now?: () => number;
  /** `node:crypto` unless a test seeds it. */
  randomBytes?: (n: number) => Uint8Array;
  /** `DEFAULT_ROUNDS_TO_WIN` unless a test shortens the match. */
  roundsToWin?: number;
  /** `HOLD_MS` and `EMPTY_MATCH_MS` of the room unless a test shortens them. */
  holdMs?: number;
  emptyMatchMs?: number;
}

/**
 * The body of a room child process (online design section 4): one `Room`, driven by the router's
 * IPC messages, with the timer that calls `wake()` while the room is waiting (a match runs or a seat
 * is held) and no timer otherwise.
 * When the room reports that it is empty the child tells the router and closes its channel, which
 * ends the process.
 */
export function runRoomChild(options: RoomChildOptions): void {
  const channel = process.send?.bind(process);
  if (channel === undefined) throw new Error('a room child is started by the router, with an IPC channel');
  const toRouter = (message: ToRouter, done?: () => void): void => {
    // A closed channel means the router is gone: there is nobody to tell.
    if (!process.connected) return;
    if (done === undefined) channel(message);
    else channel(message, () => done());
  };

  let timer: NodeJS.Timeout | null = null;
  let finished = false;

  const finish = (): void => {
    finished = true;
    if (timer !== null) clearInterval(timer);
    timer = null;
    if (process.connected) process.disconnect();
  };

  const room = new Room({
    roomCode: options.roomCode,
    data: loadRoomData(),
    send: (conn, text) => toRouter({ t: 'text', conn, text }),
    close: (conn) => toRouter({ t: 'close', conn }),
    now: options.now ?? (() => performance.now()),
    randomBytes: options.randomBytes ?? ((n) => randomBytes(n)),
    // The messages before it are delivered in order, so the callback is the last of them.
    empty: () => {
      finished = true;
      toRouter({ t: 'empty' }, finish);
    },
    ...(options.roundsToWin === undefined ? {} : { roundsToWin: options.roundsToWin }),
    ...(options.holdMs === undefined ? {} : { holdMs: options.holdMs }),
    ...(options.emptyMatchMs === undefined ? {} : { emptyMatchMs: options.emptyMatchMs }),
  });

  /** The timer runs while the room waits for time to pass, and only then. */
  const sync = (): void => {
    if (finished) return;
    if (room.waiting && timer === null) {
      timer = setInterval(() => {
        room.wake();
        sync();
      }, WAKE_MS);
    } else if (!room.waiting && timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };

  process.on('message', (raw: unknown) => {
    const message = parseToChild(raw);
    if (message === null || finished) return;
    switch (message.t) {
      case 'open':
        room.open(message.conn);
        break;
      case 'text':
        room.message(message.conn, message.text);
        break;
      case 'close':
        room.closed(message.conn);
        break;
      case 'congested':
        room.congested(message.conn, message.on);
        break;
      default:
        message satisfies never;
    }
    sync();
  });
  // The router is gone: nobody can reach this room, so the process ends too.
  process.on('disconnect', finish);
}
