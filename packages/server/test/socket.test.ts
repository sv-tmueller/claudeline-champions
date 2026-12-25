import { ROOM_CODE_ALPHABET, PROTOCOL_VERSION } from '@claudeline/protocol';
import type { ServerMessage, SnapshotMessage } from '@claudeline/protocol';
import { checksum } from '@claudeline/sim';
import type { GameState } from '@claudeline/sim';
import { afterEach, describe, expect, it } from 'vitest';
import { startRouter } from '../src/router';
import type { RoomEvent, Router, RouterOptions } from '../src/router';
import { Harness } from './loopback';
import { SocketClient } from './socket-client';

// The socket test of online design section 12: a real `ws` server on a free port, real `ws`
// clients, and a forked room child for every room. The children are the production entry for the
// plain checks and `room-child-fast.ts` where a match must play in seconds.

const FAST_CHILD = new URL('./room-child-fast.ts', import.meta.url);
const ROGUE_CHILD = new URL('./room-child-rogue.ts', import.meta.url);
const EMPTY_CHILD = new URL('./room-child-empty.ts', import.meta.url);
const CODE_PATTERN = new RegExp(`^[${ROOM_CODE_ALPHABET}]{5}$`);
const TOKEN_PATTERN = new RegExp(`^[${ROOM_CODE_ALPHABET}]{5}\\.[A-Za-z0-9_-]{22}$`);

function fastChild(config: {
  scale?: number;
  roundsToWin?: number;
  entropy?: number;
  holdMs?: number;
  emptyMatchMs?: number;
}): RouterOptions['child'] {
  return { entry: FAST_CHILD, args: [JSON.stringify(config)] };
}

let router: Router | undefined;
let clients: SocketClient[] = [];
let events: RoomEvent[] = [];
const closedWaiters = new Map<string, (event: RoomEvent) => void>();

async function start(options: Partial<RouterOptions> = {}): Promise<Router> {
  router = await startRouter({
    port: 0,
    onRoom: (event) => {
      events.push(event);
      if (event.type === 'closed') closedWaiters.get(event.code)?.(event);
    },
    ...options,
  });
  return router;
}

async function connect(options?: { autoPong?: boolean }): Promise<SocketClient> {
  if (router === undefined) throw new Error('start the router first');
  const client = await SocketClient.open(router.port, options);
  clients.push(client);
  return client;
}

/** Resolves when the child of this room has exited and the router has dropped the room. */
function roomClosed(code: string): Promise<RoomEvent> {
  const done = events.find((e) => e.type === 'closed' && e.code === code);
  if (done !== undefined) return Promise.resolve(done);
  return new Promise((resolve) => closedWaiters.set(code, resolve));
}

/** Whether a process with this pid still exists (signal 0 only checks). */
function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ESRCH') return false;
    throw error;
  }
}

/**
 * How long a room child may take, after its clients are gone, to end its room and exit. It ends at
 * once when they sent `leave`, else after the hold the test gave it, so the bound is well above both.
 */
const ROOM_END_MS = 30_000;

/** True when `promise` settled within `ms`, false when the time ran out first. */
async function settledWithin(promise: Promise<unknown>, ms: number): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), ms);
  });
  try {
    return await Promise.race([promise.then(() => true), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

afterEach(async () => {
  // `leave` first: a seat whose socket only closes is held, and the room would wait for its player.
  for (const c of clients) c.leave();
  clients = [];
  // With every client gone each room must end on its own and its child exit: wait for that, bounded,
  // before `router.close()` (which kills what is left) so a room that never ends fails the test.
  const opened = events.filter((e) => e.type === 'opened');
  const ended = await Promise.all(opened.map((e) => settledWithin(roomClosed(e.code), ROOM_END_MS)));
  const stuck = opened.filter((_, i) => !ended[i]);
  await router?.close();
  router = undefined;
  events = [];
  closedWaiters.clear();
  expect(
    stuck.map((e) => `${e.code} (child ${e.pid})`),
    `rooms that did not end after their clients left, within ${ROOM_END_MS} ms`,
  ).toEqual([]);
  // However a test ended, no room child may outlive it.
  for (const e of opened) expect(alive(e.pid), `room child ${e.pid} is still running`).toBe(false);
}, ROOM_END_MS * 2);

/** The state a client rebuilds from a snapshot (online design section 8). */
function rebuild(start: { arena: GameState['arena']; kits: GameState['kits'] }, s: SnapshotMessage): GameState {
  const last = s.events[s.events.length - 1];
  const events = last !== undefined && last.tick === s.tick ? last.events : [];
  return { ...s.state, arena: start.arena, kits: start.kits, events };
}

describe('the router, over real sockets', () => {
  it('creates a room in a forked child with the production entry and answers with welcome and room', async () => {
    const r = await start();
    const host = await connect();
    host.send({ t: 'createRoom', v: PROTOCOL_VERSION, name: 'Ada' });
    const welcome = await host.next('welcome');
    const room = await host.next('room');

    expect(welcome.roomCode).toMatch(CODE_PATTERN);
    expect(welcome.token).toMatch(TOKEN_PATTERN);
    expect(welcome.token.startsWith(`${welcome.roomCode}.`)).toBe(true);
    expect(welcome.seat).toBe(0);
    expect(room.roomCode).toBe(welcome.roomCode);
    expect(room.hostSeat).toBe(0);
    const child = r.rooms.get(welcome.roomCode);
    expect(child?.pid).toBeGreaterThan(0);
    expect(child?.pid).not.toBe(process.pid);
  }, 30_000);

  it('plays a match to matchEnd against bot fill for a host and a guest who joined by code, then the child exits', async () => {
    const r = await start({ child: fastChild({ scale: 10, roundsToWin: 1 }) });
    const host = await connect();
    host.send({ t: 'createRoom', v: PROTOCOL_VERSION, name: 'Ada' });
    const hostWelcome = await host.next('welcome');
    const code = hostWelcome.roomCode;
    const pid = r.rooms.get(code)?.pid ?? 0;

    const guest = await connect();
    guest.send({ t: 'joinRoom', v: PROTOCOL_VERSION, roomCode: code, name: 'Bo' });
    const guestWelcome = await guest.next('welcome');
    expect(guestWelcome.roomCode).toBe(code);
    expect(guestWelcome.seat).toBe(1);
    expect(guestWelcome.token).toMatch(TOKEN_PATTERN);
    expect(guestWelcome.token).not.toBe(hostWelcome.token);

    // Each human sends an input for every snapshot: the relay carries inputs up and snapshots down.
    const answered = new Set<SocketClient>();
    for (const c of [host, guest]) {
      let n = 0;
      c.onMessage = (m: ServerMessage) => {
        if (m.t !== 'snapshot') return;
        answered.add(c);
        c.send({ t: 'input', tick: n++, input: { moveX: 1, moveY: 0, aimX: 0, aimY: 0, buttons: 0 } });
      };
    }
    host.send({ t: 'ready', ready: true });
    guest.send({ t: 'ready', ready: true });

    const hostStart = await host.next('matchStart');
    const guestStart = await guest.next('matchStart');
    expect(hostStart.config.players).toHaveLength(4);
    expect(new Set([hostStart.you, guestStart.you]).size).toBe(2);
    const [hostEnd, guestEnd] = await Promise.all([host.next('matchEnd'), guest.next('matchEnd')]);
    expect(guestEnd).toEqual(hostEnd);
    expect(['A', 'B']).toContain(hostEnd.winner);
    expect(answered.size).toBe(2);
    const snapshots = host.inbox.filter((m): m is SnapshotMessage => m.t === 'snapshot');
    expect(snapshots.length).toBeGreaterThan(10);
    expect(snapshots.some((s) => s.ack >= 0)).toBe(true);

    // The room said the match was on, with the two bots in their seats.
    const playing = host.inbox.find((m) => m.t === 'room' && m.phase === 'match');
    expect(playing?.t === 'room' && playing.seats.filter((s) => s.kind === 'bot')).toHaveLength(2);

    // Back in the lobby; when the last human leaves, the room ends and its child exits.
    host.send({ t: 'leave' });
    guest.send({ t: 'leave' });
    const closed = await roomClosed(code);
    expect(closed.pid).toBe(pid);
    expect(alive(pid)).toBe(false);
    expect(r.rooms.size).toBe(0);

    const late = await connect();
    late.send({ t: 'joinRoom', v: PROTOCOL_VERSION, roomCode: code, name: 'Cy' });
    expect((await late.next('error')).code).toBe('roomNotFound');
  }, 90_000);

  it('plays the same match in the forked child as the Room does in process (same checksum at every snapshot)', async () => {
    const ENTROPY = 7;
    const ROUNDS = 1;
    // In process, on the loopback and a manual clock: one idle human and bot fill.
    const local = new Harness({ entropy: ENTROPY, roundsToWin: ROUNDS });
    const localHost = local.client();
    localHost.create('Ada');
    local.flush();
    localHost.send({ t: 'ready', ready: true });
    local.flush();
    let frames = 0;
    while (local.room.phase === 'match') {
      local.frame();
      if (++frames > 120_000) throw new Error('the in-process match did not end');
    }
    expect(local.observed.matchEndedAt).not.toBeNull();

    // The same room in a forked child, over a real socket: same entropy, same rounds, no inputs.
    await start({ child: fastChild({ scale: 10, roundsToWin: ROUNDS, entropy: ENTROPY }) });
    const host = await connect();
    const rebuilt = new Map<number, number>();
    let matchStart: { arena: GameState['arena']; kits: GameState['kits'] } | null = null;
    host.onMessage = (m) => {
      if (m.t === 'matchStart') matchStart = m;
      if (m.t === 'snapshot' && matchStart !== null) rebuilt.set(m.tick, checksum(rebuild(matchStart, m)));
    };
    host.send({ t: 'createRoom', v: PROTOCOL_VERSION, name: 'Ada' });
    await host.next('welcome');
    host.send({ t: 'ready', ready: true });
    const end = await host.next('matchEnd');

    expect(rebuilt.size).toBeGreaterThan(100);
    for (const [tick, sum] of rebuilt) expect(sum, `checksum at tick ${tick}`).toBe(local.observed.checksums.get(tick));
    expect(Math.max(...rebuilt.keys())).toBe(local.observed.matchEndedAt);
    expect(end).toEqual(localHost.of('matchEnd')[0]);
  }, 90_000);

  it('answers a first message that is not a first message with a fatal badMessage and closes', async () => {
    await start();
    const client = await connect();
    client.sendRaw('{"t":"ready","ready":true}');
    expect(await client.next('error')).toEqual({ t: 'error', code: 'badMessage', fatal: true });
    await client.closed();
  });

  it('answers a binary first frame with a fatal badMessage', async () => {
    await start();
    const client = await connect();
    client.sendRaw(new Uint8Array([1, 2, 3]), true);
    expect(await client.next('error')).toEqual({ t: 'error', code: 'badMessage', fatal: true });
    await client.closed();
  });

  it('refuses another protocol version with a fatal version error', async () => {
    const r = await start();
    const client = await connect();
    client.sendRaw(JSON.stringify({ t: 'createRoom', v: PROTOCOL_VERSION + 1, name: 'Ada' }));
    expect(await client.next('error')).toEqual({ t: 'error', code: 'version', fatal: true });
    await client.closed();
    expect(r.rooms.size).toBe(0);
  });

  it('answers a code no room has with roomNotFound, for joinRoom and for a reconnect token', async () => {
    await start();
    const join = await connect();
    join.send({ t: 'joinRoom', v: PROTOCOL_VERSION, roomCode: 'ABCDE', name: 'Ada' });
    expect(await join.next('error')).toEqual({ t: 'error', code: 'roomNotFound', fatal: true });
    await join.closed();

    const reconnect = await connect();
    reconnect.send({ t: 'reconnect', v: PROTOCOL_VERSION, token: 'ABCDE.AAAAAAAAAAAAAAAAAAAAAA' });
    expect(await reconnect.next('error')).toEqual({ t: 'error', code: 'roomNotFound', fatal: true });
  });

  it('routes a reconnect token by the room code at its front, to that room, which hands the seat over', async () => {
    await start();
    const host = await connect();
    host.send({ t: 'createRoom', v: PROTOCOL_VERSION, name: 'Ada' });
    const { token } = await host.next('welcome');
    const back = await connect();
    back.send({ t: 'reconnect', v: PROTOCOL_VERSION, token });
    expect((await back.next('welcome')).token).toBe(token);
    expect(await host.next('error')).toEqual({ t: 'error', code: 'badToken', fatal: true });
    await host.closed();
  }, 30_000);

  it('answers roomFull at the room cap and keeps the room it has', async () => {
    const r = await start({ maxRooms: 1 });
    const first = await connect();
    first.send({ t: 'createRoom', v: PROTOCOL_VERSION, name: 'Ada' });
    await first.next('welcome');
    const second = await connect();
    second.send({ t: 'createRoom', v: PROTOCOL_VERSION, name: 'Bo' });
    expect(await second.next('error')).toEqual({ t: 'error', code: 'roomFull', fatal: true });
    expect(r.rooms.size).toBe(1);
  }, 30_000);

  it('counts a room whose code is dropped but whose child still runs toward the room cap', async () => {
    // The child says `empty` and stays alive: the code leaves the table, the child has not exited.
    const r = await start({ maxRooms: 1, child: { entry: EMPTY_CHILD } });
    const first = await connect();
    first.send({ t: 'createRoom', v: PROTOCOL_VERSION, name: 'Ada' });
    // The pong comes after the child's `empty`, on the same channel, so the router has read it.
    await first.next('pong');
    expect(r.rooms.size).toBe(0);
    const second = await connect();
    // The first thing the second client hears: a refusal. Were the room made, the child would answer
    // with a pong, so a wrong cap fails here as a wrong answer and not as a wait that runs out.
    const firstAnswer = new Promise<ServerMessage>((resolve) => {
      second.onMessage = resolve;
    });
    second.send({ t: 'createRoom', v: PROTOCOL_VERSION, name: 'Bo' });
    expect(await firstAnswer).toEqual({ t: 'error', code: 'roomFull', fatal: true });
  }, 30_000);

  it('closes a socket that sends no first message in time', async () => {
    await start({ firstMessageMs: 100 });
    const client = await connect();
    expect(await client.closed()).toBe(1008);
  });

  it('keeps a quiet socket that answers pings', async () => {
    await start({ idleMs: 600, pingMs: 150 });
    const host = await connect();
    host.send({ t: 'createRoom', v: PROTOCOL_VERSION, name: 'Ada' });
    await host.next('welcome');
    await new Promise((resolve) => setTimeout(resolve, 2000));
    expect(host.closeCode).toBeNull();
    host.send({ t: 'ping', id: 1 });
    expect((await host.next('pong')).id).toBe(1);
  }, 30_000);

  it('a ping answer does not extend the time for the first message', async () => {
    await start({ firstMessageMs: 400, pingMs: 50 });
    const client = await connect();
    expect(await client.closed()).toBe(1008);
  });

  it('ends the forked child when the hold of the only lobby seat is over', async () => {
    const r = await start({ child: fastChild({ holdMs: 500 }) });
    const host = await connect();
    host.send({ t: 'createRoom', v: PROTOCOL_VERSION, name: 'Ada' });
    const { roomCode } = await host.next('welcome');
    host.close();
    expect(await settledWithin(roomClosed(roomCode), 10_000)).toBe(true);
    expect(r.rooms.size).toBe(0);
  }, 30_000);

  it('closes a socket that goes silent after welcome, and the empty room ends its child', async () => {
    // A window of seconds: the child's cold start (fork, type stripping, loading the data) must not
    // use it up before `welcome`, so the row tests the idle close and not the start time.
    const r = await start({ idleMs: 3000, child: fastChild({ holdMs: 200 }) });
    // No pong: this client is gone as far as the server can tell.
    const host = await connect({ autoPong: false });
    host.send({ t: 'createRoom', v: PROTOCOL_VERSION, name: 'Ada' });
    const { roomCode } = await host.next('welcome');
    await host.closed();
    await roomClosed(roomCode);
    expect(r.rooms.size).toBe(0);
  }, 30_000);

  it('frees the seat of a player whose network died when the idle time is over', async () => {
    await start({ idleMs: 1000, pingMs: 200, child: fastChild({ holdMs: 500 }) });
    const host = await connect();
    host.send({ t: 'createRoom', v: PROTOCOL_VERSION, name: 'Ada' });
    const { roomCode } = await host.next('welcome');
    const guest = await connect();
    guest.send({ t: 'joinRoom', v: PROTOCOL_VERSION, roomCode, name: 'Bo' });
    await guest.next('welcome');
    const alone = async (): Promise<void> => {
      for (;;) {
        const names = (await guest.next('room')).seats.flatMap((s) => (s.kind === 'human' ? [s.name] : []));
        if (names.join() === 'Bo') return;
      }
    };
    host.freeze();
    // A closing handshake would wait 30 s for an answer that never comes.
    expect(await settledWithin(alone(), 5000)).toBe(true);
  }, 30_000);

  it('closes a client message over 1024 bytes at the socket with code 1009', async () => {
    await start();
    const client = await connect();
    client.sendRaw('x'.repeat(1025));
    expect(await client.closed()).toBe(1009);
  });

  it('fails to start on a port that is taken, with the listen error', async () => {
    const first = await start();
    await expect(startRouter({ port: first.port })).rejects.toMatchObject({ code: 'EADDRINUSE' });
  });

  it('closes a client the router measures congested, after 120 ticks with matchStart and no snapshot', async () => {
    // A limit of -1 bytes: every relay is congested, so the child is told before the match starts.
    await start({ congestionBytes: -1, child: fastChild({ scale: 10, roundsToWin: 1, emptyMatchMs: 500 }) });
    const host = await connect();
    host.send({ t: 'createRoom', v: PROTOCOL_VERSION, name: 'Ada' });
    await host.next('welcome');
    host.send({ t: 'ready', ready: true });
    await host.next('matchStart');
    await host.closed();
    expect(host.inbox.filter((m) => m.t === 'snapshot')).toHaveLength(0);
  }, 30_000);

  it('drops what a room child says about a connection that is not in its room', async () => {
    // The child of the second room addresses connection 1, the first room's client.
    await start({ child: { entry: ROGUE_CHILD, args: ['1'] } });
    const bystander = await connect();
    bystander.send({ t: 'createRoom', v: PROTOCOL_VERSION, name: 'Ada' });
    expect((await bystander.next('pong')).id).toBe(1);
    const other = await connect();
    other.send({ t: 'createRoom', v: PROTOCOL_VERSION, name: 'Bo' });
    expect((await other.next('pong')).id).toBe(1);

    // The bystander's socket carries its messages in order: its next answer comes after anything the
    // second room's child sent it by mistake, and the socket must still be open to get it.
    bystander.send({ t: 'ready', ready: true });
    expect((await bystander.next('pong')).id).toBe(2);
    expect(bystander.closeCode).toBeNull();
  }, 30_000);
});
