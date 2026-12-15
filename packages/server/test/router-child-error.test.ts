import { EventEmitter } from 'node:events';
import type { ChildProcess } from 'node:child_process';
import { PROTOCOL_VERSION } from '@claudeline/protocol';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { startRouter } from '../src/router';
import type { RoomEvent, Router } from '../src/router';
import { SocketClient } from './socket-client';

// The router says `closed` after the room child has exited (`RoomEvent`, online design section 4),
// and an `error` event of the child is not an exit: Node reports a failed write to the channel
// (EPIPE) as an `error` while the process still lives, and "may or may not" follow it with `exit`.
// `fork` is wrapped here so a test can reach the real child and emit that error on it.

const state = vi.hoisted(() => ({
  forked: [] as ChildProcess[],
  fake: null as ChildProcess | null,
}));

vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  return {
    ...actual,
    fork: (...args: Parameters<typeof actual.fork>): ChildProcess => {
      if (state.fake !== null) return state.fake;
      const child = actual.fork(...args);
      state.forked.push(child);
      return child;
    },
  };
});

/** A room child that stays alive until a connection closes (it answers a text with a pong). */
const LIVE_CHILD = { entry: new URL('./room-child-rogue.ts', import.meta.url), args: ['999'] };
const EXIT_WAIT_MS = 30_000;

let router: Router | undefined;
let client: SocketClient | undefined;
let events: RoomEvent[] = [];

afterEach(async () => {
  client?.close();
  client = undefined;
  await router?.close();
  router = undefined;
  events = [];
  for (const child of state.forked) child.kill('SIGKILL');
  state.forked.length = 0;
  state.fake = null;
});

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

/** Starts the router, connects a client and makes a room in the given child. Resolves with the room's code and child. */
async function openRoom(child = LIVE_CHILD): Promise<{ code: string; pid: number }> {
  router = await startRouter({ port: 0, child, onRoom: (event) => events.push(event) });
  client = await SocketClient.open(router.port);
  client.send({ t: 'createRoom', v: PROTOCOL_VERSION, name: 'Ada' });
  const opened = await until(() => events.find((e) => e.type === 'opened'));
  return { code: opened.code, pid: opened.pid };
}

async function until<T>(read: () => T | undefined): Promise<T> {
  const deadline = Date.now() + EXIT_WAIT_MS;
  for (;;) {
    const value = read();
    if (value !== undefined) return value;
    if (Date.now() > deadline) throw new Error('timed out');
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

/** Lets pending events and IPC deliveries run, so an event that would come right away has come. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 100));

describe('the router when a room child reports an error', () => {
  it('drops the room code but not the room: no closed event, and the child lives on', async () => {
    const { code, pid } = await openRoom();
    const child = state.forked[0];
    expect(child?.pid).toBe(pid);

    child?.emit('error', new Error('write EPIPE'));
    await settle();

    expect(router?.rooms.has(code)).toBe(false);
    expect(events.filter((e) => e.type === 'closed')).toEqual([]);
    expect(alive(pid)).toBe(true);
  }, 30_000);

  it('says closed once the child has exited, and not before', async () => {
    const { code, pid } = await openRoom();
    const child = state.forked[0];
    child?.emit('error', new Error('write EPIPE'));

    child?.kill('SIGKILL');
    const closed = await until(() => events.find((e) => e.type === 'closed'));

    expect(closed).toEqual({ type: 'closed', code, pid });
    expect(alive(pid)).toBe(false);
  }, 30_000);

  it('makes close() wait for the child it was told of by an error', async () => {
    const { pid } = await openRoom();
    state.forked[0]?.emit('error', new Error('write EPIPE'));

    await router?.close();

    expect(alive(pid)).toBe(false);
    expect(events.filter((e) => e.type === 'closed')).toHaveLength(1);
  }, 30_000);

  // `exit` may not follow an error: a child with no process left must still end its room, once.
  it.each([
    ['has an exit code', { exitCode: 1, signalCode: null }],
    ['was ended by a signal', { exitCode: null, signalCode: 'SIGKILL' }],
  ])('ends the room at the error of a child that %s and sends no exit', async (_name, status) => {
    const fake = Object.assign(new EventEmitter(), {
      pid: 424242,
      connected: false,
      ...status,
      send: () => false,
      kill: () => true,
    }) as unknown as ChildProcess;
    state.fake = fake;
    router = await startRouter({ port: 0, onRoom: (event) => events.push(event) });
    client = await SocketClient.open(router.port);
    client.send({ t: 'createRoom', v: PROTOCOL_VERSION, name: 'Ada' });
    await until(() => events.find((e) => e.type === 'opened'));

    fake.emit('error', new Error('write EPIPE'));

    expect(events.filter((e) => e.type === 'closed')).toEqual([
      { type: 'closed', code: events[0]?.code, pid: 424242 },
    ]);
    expect(router.rooms.size).toBe(0);
    expect(await client.closed()).toBe(1011);
    fake.emit('exit', 1, null);
    expect(events.filter((e) => e.type === 'closed')).toHaveLength(1);
  }, 30_000);
});
