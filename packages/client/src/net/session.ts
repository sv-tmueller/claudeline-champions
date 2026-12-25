import { PROTOCOL_VERSION, decodeServerMessage, encodeClientMessage } from '@claudeline/protocol';
import type { ErrorCode, FirstMessage, MatchStartMessage, RoomMessage, ServerMessage, SessionMessage, WelcomeMessage } from '@claudeline/protocol';
import type { Transport } from './transport';

// One connection to a room (online design sections 4 and 9): the first message, the room as the
// server tells it, the ping, and one end. No DOM and no timer: the caller calls `tick`.

export type Entry =
  | { kind: 'create'; name: string }
  | { kind: 'join'; name: string; roomCode: string }
  /** Back to the seat of this token, after a reload or a lost connection. */
  | { kind: 'return'; token: string };

export type SessionEnd = { why: 'refused'; code: ErrorCode } | { why: 'unreachable' } | { why: 'lost' };

export interface SessionHandlers {
  /** The seat is this player's: the token in it leads back to it. */
  welcome(welcome: WelcomeMessage): void;
  /** The room as it is now, with every `room` message. */
  room(room: RoomMessage, welcome: WelcomeMessage): void;
  /** The server refused one request and the session goes on (`fatal: false`). */
  refused(code: ErrorCode): void;
  /** At most once, and no handler runs after it. Never after `leave` or `drop`. */
  ended(end: SessionEnd): void;
  /** The match starts: the session is over with the transport still open, and no handler runs after it. */
  matchStart(message: MatchStartMessage): void;
}

export interface Session {
  send(message: SessionMessage): void;
  /** Call about once a second. */
  tick(nowMs: number): void;
  leave(): void;
  /** Gives the connection up without giving up the seat. */
  drop(): void;
}

/** No `welcome` this long after the start: the server is not there. */
export const ANSWER_LATE_MS = 8000;
/** How often a session in a room pings. */
export const PING_EVERY_MS = 5000;
/** A ping this long without its pong: the connection is dead. */
export const PONG_LATE_MS = 6000;

function firstMessage(entry: Entry): FirstMessage {
  switch (entry.kind) {
    case 'create':
      return { t: 'createRoom', v: PROTOCOL_VERSION, name: entry.name };
    case 'join':
      return { t: 'joinRoom', v: PROTOCOL_VERSION, roomCode: entry.roomCode, name: entry.name };
    case 'return':
      return { t: 'reconnect', v: PROTOCOL_VERSION, token: entry.token };
  }
}

export function openSession(
  transport: Transport,
  entry: Entry,
  handlers: SessionHandlers,
  nowMs: number,
): Session {
  let welcome: WelcomeMessage | null = null;
  let over = false;
  let pingId = 0;
  let pingedMs = nowMs;
  let answered = true;

  // It does not wait for the transport's `closed`, which can take a browser a minute on a dead network.
  const end = (why: SessionEnd): void => {
    if (over) return;
    over = true;
    transport.close();
    handlers.ended(why);
  };
  const cut = (): void => end({ why: welcome === null ? 'unreachable' : 'lost' });

  const receive = (message: ServerMessage): void => {
    switch (message.t) {
      case 'welcome':
        welcome = message;
        handlers.welcome(message);
        break;
      case 'room':
        if (welcome !== null) handlers.room(message, welcome);
        break;
      case 'error':
        if (message.fatal) end({ why: 'refused', code: message.code });
        else handlers.refused(message.code);
        break;
      case 'matchStart':
        if (welcome === null) break;
        // No close: the connection goes on to the match.
        over = true;
        handlers.matchStart(message);
        break;
      case 'pong':
        if (message.id === pingId) answered = true;
        break;
    }
  };

  transport.setHandlers({
    open() {
      if (over) return;
      transport.send(encodeClientMessage(firstMessage(entry)));
    },
    message(text) {
      if (over) return;
      const decoded = decodeServerMessage(text);
      if (decoded.ok) receive(decoded.message);
      else if (decoded.code === 'version') end({ why: 'refused', code: 'version' });
      else cut();
    },
    closed: cut,
  });

  return {
    send(message) {
      if (!over) transport.send(encodeClientMessage(message));
    },
    tick(now) {
      if (over) return;
      if (welcome === null) {
        if (now - nowMs >= ANSWER_LATE_MS) end({ why: 'unreachable' });
        return;
      }
      // Measured from the ping, not from the last tick: a background tab's timer runs once a minute.
      if (!answered) {
        if (now - pingedMs >= PONG_LATE_MS) end({ why: 'lost' });
        return;
      }
      if (now - pingedMs < PING_EVERY_MS) return;
      pingId += 1;
      pingedMs = now;
      answered = false;
      transport.send(encodeClientMessage({ t: 'ping', id: pingId }));
    },
    leave() {
      if (over) return;
      over = true;
      transport.send(encodeClientMessage({ t: 'leave' }));
      transport.close();
    },
    drop() {
      if (over) return;
      over = true;
      transport.close();
    },
  };
}
