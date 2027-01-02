import { fork } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import type { IncomingMessage, Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  decodeFirstMessage,
  encodeServerMessage,
  MAX_CLIENT_MESSAGE_BYTES,
  ROOM_CODE_LENGTH,
} from '@claudeline/protocol';
import type { ErrorCode } from '@claudeline/protocol';
import { WebSocketServer } from 'ws';
import type { RawData, WebSocket } from 'ws';
import { parseToRouter } from './ipc';
import type { ToChild } from './ipc';
import { drawRoomCode } from './room-code';
import { TokenBucket } from './token-bucket';
import type { Rate } from './token-bucket';

// The router of online design section 4: it owns the one public WebSocket port and the table of
// room codes, forks one child process per room, and relays each connection's text between its
// socket and its room's IPC channel without parsing it, after the first message.

/** Defaults the deployment may override (online design section 4, "Defaults a package may tune"). */
export const DEFAULT_PORT = 8787;
export const DEFAULT_HOST = '127.0.0.1';
/** Rooms at once: each is a Node process, so the cap bounds processes and memory. */
export const MAX_ROOMS = 16;
/** A socket that sends no first message within this many milliseconds is closed. */
export const FIRST_MESSAGE_MS = 5000;
/** A socket silent for this many milliseconds is cut off. A client that is there answers the ping. */
export const IDLE_MS = 6000;
/** How often every socket gets a WebSocket ping. A browser answers it for a page in the background too. */
export const PING_MS = 2000;
/** A socket whose `bufferedAmount` is over this many bytes is congested (online design section 8). */
export const CONGESTION_BYTES = 65_536;
/** How often every socket's `bufferedAmount` is read, in milliseconds. */
export const CONGESTION_POLL_MS = 100;

/** The frame a binary message becomes for the room: no text parses as JSON, so it is a bad message. */
const NOT_TEXT = '';

/** The close code for a socket that sends no first message in time: policy violation. */
const CLOSE_POLICY = 1008;
/** The close code for a room that went away under its sockets: internal error. */
const CLOSE_ROOM_GONE = 1011;

/** The room child process the router forks: its entry file and the arguments after the room code. */
export interface ChildSpec {
  entry: URL;
  args?: string[];
}

/** A room child opened or ended, for a test or a log. `closed` comes after the process has exited. */
export interface RoomEvent {
  type: 'opened' | 'closed';
  code: string;
  pid: number;
}

export interface RouterOptions {
  /** 8787 by default; 0 takes a free port, which `Router.port` then reports. */
  port?: number;
  host?: string;
  maxRooms?: number;
  firstMessageMs?: number;
  idleMs?: number;
  pingMs?: number;
  /** How many messages a socket may send, its pings included. One that sends more is cut off. No limit without it. */
  messageRate?: Rate;
  /** `CONGESTION_BYTES` unless a test lowers it (-1 marks every socket congested). */
  congestionBytes?: number;
  /** The production entry, `room-child-main.ts`, unless a test starts its own. */
  child?: ChildSpec;
  onRoom?: (event: RoomEvent) => void;
  /** An HTTP server to share the address with: it listens on `port` and `host`, and is closed with the router. */
  server?: HttpServer;
  /** Whether a request may become a WebSocket. Without it every one may. */
  accept?(request: IncomingMessage): boolean;
}

export interface Router {
  /** The port the router listens on. */
  readonly port: number;
  /** The rooms in the code table, by code. A room leaves it when it is empty, its child's channel errors or its child exits. */
  readonly rooms: ReadonlyMap<string, { readonly pid: number }>;
  /** Stops listening, closes every socket and ends every room child, and resolves once they have exited. */
  close(): Promise<void>;
}

interface RoomEntry {
  code: string;
  child: ChildProcess;
  pid: number;
  /** The sockets attached to this room, by connection id: the only ones its child may address. */
  clients: Map<number, Client>;
}

interface Client {
  id: number;
  ws: WebSocket;
  room: RoomEntry | null;
  /** The first-message timer, then the idle timer. */
  timer: NodeJS.Timeout;
  congested: boolean;
}

const DEFAULT_CHILD: ChildSpec = { entry: new URL('./room-child-main.ts', import.meta.url) };

/**
 * The room children run the TypeScript source through Node's type stripping, with the resolve hook
 * that completes the extensionless imports of the source trees (`tools/balance/register.ts`, which
 * also covers the protocol and server trees since P3). The flag is needed before Node 22.18.
 */
const CHILD_EXEC_ARGV = [
  '--experimental-strip-types',
  '--import',
  new URL('../../../tools/balance/register.ts', import.meta.url).href,
];

function textOf(data: RawData): string {
  if (Buffer.isBuffer(data)) return data.toString('utf8');
  if (Array.isArray(data)) return Buffer.concat(data).toString('utf8');
  return Buffer.from(data).toString('utf8');
}

/** Starts the router and resolves once it listens. */
export async function startRouter(options: RouterOptions = {}): Promise<Router> {
  const maxRooms = options.maxRooms ?? MAX_ROOMS;
  const firstMessageMs = options.firstMessageMs ?? FIRST_MESSAGE_MS;
  const idleMs = options.idleMs ?? IDLE_MS;
  const pingMs = options.pingMs ?? PING_MS;
  const spec = options.child ?? DEFAULT_CHILD;
  const congestionBytes = options.congestionBytes ?? CONGESTION_BYTES;

  const rooms = new Map<string, RoomEntry>();
  /** Every child still running, listed or not: `close` ends all of them. */
  const running = new Set<RoomEntry>();
  const clients = new Map<number, Client>();
  let nextClient = 1;

  const { server, accept } = options;
  const address = { port: options.port ?? DEFAULT_PORT, host: options.host ?? DEFAULT_HOST };
  const wss = new WebSocketServer({
    ...(server === undefined ? address : { server }),
    ...(accept === undefined
      ? {}
      : {
          verifyClient: ({ req }: { req: IncomingMessage }, done: (ok: boolean, status?: number) => void) =>
            done(accept(req), 403),
        }),
    // The size limit of online design section 6 is enforced here: ws closes an oversize frame with 1009.
    maxPayload: MAX_CLIENT_MESSAGE_BYTES,
    // Compression costs CPU on the 60 Hz loop and the stream is small (online design section 4).
    perMessageDeflate: false,
  });
  let listening = false;
  await new Promise<void>((resolve, reject) => {
    // Kept after the start: the HTTP server can fail again while it runs (`accept EMFILE`), and an
    // 'error' with no listener would end the router and every room with it.
    wss.on('error', (error) => {
      if (!listening) reject(error);
      else console.error('router: the listening socket failed, the router keeps running:', error);
    });
    wss.once('listening', resolve);
    // `ws` passes on both events of a server it is given, which does not listen by itself.
    server?.listen(address);
  });
  listening = true;

  const toChild = (room: RoomEntry, message: ToChild): void => {
    if (room.child.connected) room.child.send(message);
  };

  /** An error before the connection has a room: send it, then close. */
  const refuse = (client: Client, code: ErrorCode): void => {
    if (client.ws.readyState === client.ws.OPEN) {
      client.ws.send(encodeServerMessage({ t: 'error', code, fatal: true }));
    }
    client.ws.close();
  };

  const attach = (client: Client, room: RoomEntry, firstText: string): void => {
    client.room = room;
    room.clients.set(client.id, client);
    toChild(room, { t: 'open', conn: client.id });
    toChild(room, { t: 'text', conn: client.id, text: firstText });
  };

  /** The child ended, whatever the reason: drop the room, close what was attached to it. */
  const ended = (room: RoomEntry): void => {
    if (!running.delete(room)) return;
    if (rooms.get(room.code) === room) rooms.delete(room.code);
    for (const client of room.clients.values()) client.ws.close(CLOSE_ROOM_GONE, 'the room ended');
    room.clients.clear();
    options.onRoom?.({ type: 'closed', code: room.code, pid: room.pid });
  };

  const create = (client: Client, text: string): void => {
    // Every child still running counts: one whose code is dropped (its room is empty) has not exited yet.
    if (running.size >= maxRooms) {
      refuse(client, 'roomFull');
      return;
    }
    const code = drawRoomCode(randomBytes, (c) => rooms.has(c));
    const child = fork(spec.entry, [code, ...(spec.args ?? [])], { execArgv: CHILD_EXEC_ARGV });
    if (child.pid === undefined) {
      // The process did not start (fork failed): the nearest answer is that no room can be made.
      child.on('error', () => undefined);
      refuse(client, 'roomFull');
      return;
    }
    const room: RoomEntry = { code, child, pid: child.pid, clients: new Map() };
    rooms.set(code, room);
    running.add(room);
    options.onRoom?.({ type: 'opened', code, pid: room.pid });

    child.on('message', (raw: unknown) => {
      const message = parseToRouter(raw);
      if (message === null) return;
      switch (message.t) {
        case 'text': {
          const target = room.clients.get(message.conn);
          if (target !== undefined && target.ws.readyState === target.ws.OPEN) {
            target.ws.send(message.text);
            measure(target);
          }
          break;
        }
        case 'close':
          room.clients.get(message.conn)?.ws.close();
          break;
        case 'empty':
          // No human is left: the code is free to go. The child exits on its own.
          if (rooms.get(code) === room) rooms.delete(code);
          break;
        default:
          message satisfies never;
      }
    });
    child.on('error', () => {
      // An error is not an exit: a write that finds the channel shut (EPIPE) leaves the process alive
      // for a moment, and `closed` and `close()` promise that it has exited. Drop the code (nobody can
      // join a room whose channel failed) and leave the end to `exit`.
      if (rooms.get(code) === room) rooms.delete(code);
      // Node says `exit` "may or may not" follow an error. A child with no process left reports no
      // more, so it ends here, or the room (and `close()`) would wait for an event that never comes.
      if (child.pid === undefined || child.exitCode !== null || child.signalCode !== null) ended(room);
    });
    child.on('exit', () => ended(room));
    attach(client, room, text);
  };

  /** The first message of a connection: decode it, find or make its room, then relay. */
  const first = (client: Client, text: string, isBinary: boolean): void => {
    clearTimeout(client.timer);
    // Cut off, not closed: a dead network never answers a closing handshake, `ws` waits 30 s for it, and
    // the room frees the seat only then.
    client.timer = setTimeout(() => client.ws.terminate(), idleMs);
    const decoded = isBinary ? null : decodeFirstMessage(text);
    if (decoded === null) {
      refuse(client, 'badMessage');
      return;
    }
    if (!decoded.ok) {
      refuse(client, decoded.code);
      return;
    }
    const message = decoded.message;
    if (message.t === 'createRoom') {
      create(client, text);
      return;
    }
    // A reconnect token starts with its room code, and routes like a join.
    const code = message.t === 'joinRoom' ? message.roomCode : message.token.slice(0, ROOM_CODE_LENGTH);
    const room = rooms.get(code);
    if (room === undefined || !room.child.connected) refuse(client, 'roomNotFound');
    else attach(client, room, text);
  };

  /** Reads a socket's `bufferedAmount` and tells the child when it crosses the limit, either way. */
  function measure(client: Client): void {
    const room = client.room;
    if (room === null) return;
    const congested = client.ws.bufferedAmount > congestionBytes;
    if (congested === client.congested) return;
    client.congested = congested;
    toChild(room, { t: 'congested', conn: client.id, on: congested });
  }

  const poll = setInterval(() => {
    for (const client of clients.values()) measure(client);
  }, CONGESTION_POLL_MS);

  const ping = setInterval(() => {
    for (const client of clients.values()) {
      if (client.ws.readyState === client.ws.OPEN) client.ws.ping();
    }
  }, pingMs);

  wss.on('connection', (ws) => {
    const client: Client = {
      id: nextClient++,
      ws,
      room: null,
      timer: setTimeout(() => ws.close(CLOSE_POLICY, 'no first message'), firstMessageMs),
      congested: false,
    };
    clients.set(client.id, client);
    const { messageRate } = options;
    const budget = messageRate && new TokenBucket(messageRate, performance.now());
    /** Whether the socket may send this one. */
    const allowed = (): boolean => {
      if (budget === undefined || budget.take(performance.now())) return true;
      ws.terminate();
      return false;
    };

    ws.on('ping', allowed);
    ws.on('message', (data: RawData, isBinary: boolean) => {
      if (!allowed()) return;
      const text = isBinary ? NOT_TEXT : textOf(data);
      const room = client.room;
      if (room === null) {
        first(client, text, isBinary);
        return;
      }
      client.timer.refresh();
      toChild(room, { t: 'text', conn: client.id, text });
      measure(client);
    });
    ws.on('pong', () => {
      // Only in a room: a pong must not extend the time for the first message.
      if (client.room !== null) client.timer.refresh();
    });
    ws.on('close', () => {
      clearTimeout(client.timer);
      clients.delete(client.id);
      const room = client.room;
      if (room !== null) {
        room.clients.delete(client.id);
        toChild(room, { t: 'close', conn: client.id });
      }
    });
    // A socket error is followed by `close`: nothing else to do with it.
    ws.on('error', () => undefined);
  });

  let closed: Promise<void> | null = null;
  const close = (): Promise<void> => {
    if (closed !== null) return closed;
    clearInterval(poll);
    clearInterval(ping);
    closed = (async () => {
      // A server of our own first stops listening, so nothing new comes in while the rest goes.
      const serverClosed = server && new Promise<void>((resolve) => server.close(() => resolve()));
      for (const client of clients.values()) client.ws.terminate();
      // Open and half-sent requests too: `ws` leaves a server it was given alone.
      server?.closeAllConnections();
      await new Promise<void>((resolve) => wss.close(() => resolve()));
      await serverClosed;
      await Promise.all(
        [...running].map(
          (room) =>
            new Promise<void>((resolve) => {
              // `ended` runs on the child's exit event, which is registered before this one.
              room.child.once('exit', () => resolve());
              room.child.kill('SIGTERM');
            }),
        ),
      );
    })();
    return closed;
  };

  return {
    port: ((server ?? wss).address() as AddressInfo).port,
    rooms,
    close,
  };
}
