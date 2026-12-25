import { PROTOCOL_VERSION, RENDER_DELAY_TICKS, SNAPSHOT_EVERY, encodeClientMessage, encodeServerMessage } from '@claudeline/protocol';
import type { MatchStartMessage, RoomMessage, ServerMessage, WelcomeMessage } from '@claudeline/protocol';
import { describe, expect, it } from 'vitest';
import { createFakeTransport } from './fake-transport';
import { ANSWER_LATE_MS, PING_EVERY_MS, PONG_LATE_MS, openSession } from './session';
import type { Entry, SessionEnd } from './session';

const WELCOME: WelcomeMessage = {
  t: 'welcome',
  v: PROTOCOL_VERSION,
  roomCode: 'KQ7RM',
  seat: 0,
  token: 'KQ7RM.AAAAAAAAAAAAAAAAAAAAAA',
  roster: ['bruiser'],
  arenas: [{ id: 'arena-01', name: 'Arena', maxTeamSize: 3 }],
};
const ROOM: RoomMessage = {
  t: 'room',
  roomCode: 'KQ7RM',
  phase: 'lobby',
  hostSeat: 0,
  settings: { teamSize: 2, arenaId: 'arena-01', difficulty: 'normal' },
  seats: [
    { seat: 0, team: 'A', kind: 'human', name: 'Ada', championId: 'bruiser', ready: false, connected: true },
  ],
};
const START: MatchStartMessage = {
  t: 'matchStart',
  you: 1,
  config: { teamSize: 2, players: [], roundsToWin: 3 },
  arena: {} as MatchStartMessage['arena'],
  kits: [],
  kills: [],
  deaths: [],
  snapshotEvery: SNAPSHOT_EVERY,
  renderDelay: RENDER_DELAY_TICKS,
};
const CREATE: Entry = { kind: 'create', name: 'Ada' };

function setup(entry: Entry = CREATE, startMs = 1000) {
  const transport = createFakeTransport();
  const rooms: { room: RoomMessage; welcome: WelcomeMessage }[] = [];
  const refusals: string[] = [];
  const welcomes: WelcomeMessage[] = [];
  const ends: SessionEnd[] = [];
  const starts: MatchStartMessage[] = [];
  const session = openSession(
    transport,
    entry,
    {
      welcome: (welcome) => welcomes.push(welcome),
      room: (room, welcome) => rooms.push({ room, welcome }),
      refused: (code) => refusals.push(code),
      ended: (end) => ends.push(end),
      matchStart: (message) => starts.push(message),
    },
    startMs,
  );
  const server = (message: ServerMessage) => transport.deliver(encodeServerMessage(message));
  const enter = () => {
    transport.open();
    server(WELCOME);
    server(ROOM);
  };
  const pings = () => transport.sent.filter((text) => text.startsWith('{"t":"ping"'));
  return { transport, session, welcomes, rooms, refusals, ends, starts, server, enter, pings };
}

describe('a session with a room', () => {
  it('sends createRoom with the version once the socket is open', () => {
    const { transport } = setup();
    expect(transport.sent).toEqual([]);
    transport.open();
    expect(transport.sent).toEqual([encodeClientMessage({ t: 'createRoom', v: PROTOCOL_VERSION, name: 'Ada' })]);
  });

  it('sends joinRoom with the code', () => {
    const { transport } = setup({ kind: 'join', name: 'Bo', roomCode: 'KQ7RM' });
    transport.open();
    expect(transport.sent).toEqual([
      encodeClientMessage({ t: 'joinRoom', v: PROTOCOL_VERSION, roomCode: 'KQ7RM', name: 'Bo' }),
    ]);
  });

  it('sends reconnect with the token to return to a seat', () => {
    const { transport } = setup({ kind: 'return', token: WELCOME.token });
    transport.open();
    expect(transport.sent).toEqual([
      encodeClientMessage({ t: 'reconnect', v: PROTOCOL_VERSION, token: WELCOME.token }),
    ]);
  });

  it('hands on the welcome as it arrives', () => {
    const s = setup();
    s.transport.open();
    s.server(WELCOME);
    expect(s.welcomes).toEqual([WELCOME]);
    expect(s.rooms).toEqual([]);
  });

  it('drops its connection without a leave, and ends without a word', () => {
    const s = setup();
    s.transport.open();
    s.session.drop();
    expect(s.transport.closes).toBe(1);
    expect(s.transport.sent).toHaveLength(1);
    expect(s.ends).toEqual([]);
    s.server(WELCOME);
    expect(s.welcomes).toEqual([]);
  });

  it('hands on every room message with the welcome', () => {
    const s = setup();
    s.enter();
    s.server({ ...ROOM, hostSeat: 1 });
    expect(s.rooms.map((r) => r.room.hostSeat)).toEqual([0, 1]);
    expect(s.rooms[0]?.welcome).toEqual(WELCOME);
    expect(s.ends).toEqual([]);
  });

  it('ends as unreachable when the socket closes before the welcome', () => {
    const s = setup();
    s.transport.close();
    expect(s.ends).toEqual([{ why: 'unreachable' }]);
  });

  it('ends as lost when the socket closes after the welcome', () => {
    const s = setup();
    s.enter();
    s.transport.close();
    expect(s.ends).toEqual([{ why: 'lost' }]);
  });

  it('ends as refused on a fatal error, and closes', () => {
    const s = setup();
    s.transport.open();
    s.server({ t: 'error', code: 'roomNotFound', fatal: true });
    expect(s.ends).toEqual([{ why: 'refused', code: 'roomNotFound' }]);
    expect(s.transport.closes).toBe(1);
  });

  it('reports an error that is not fatal and goes on', () => {
    const s = setup();
    s.enter();
    s.server({ t: 'error', code: 'teamFull', fatal: false });
    s.server(ROOM);
    expect(s.refusals).toEqual(['teamFull']);
    expect(s.rooms).toHaveLength(2);
    expect(s.ends).toEqual([]);
  });

  it('ends as refused with version when the welcome is of another version', () => {
    const s = setup();
    s.transport.open();
    s.transport.deliver(JSON.stringify({ ...WELCOME, v: PROTOCOL_VERSION + 1 }));
    expect(s.ends).toEqual([{ why: 'refused', code: 'version' }]);
    expect(s.transport.closes).toBe(1);
  });

  it('takes a text that does not decode like a closed connection', () => {
    const before = setup();
    before.transport.open();
    before.transport.deliver('not json');
    expect(before.ends).toEqual([{ why: 'unreachable' }]);
    expect(before.transport.closes).toBe(1);

    const after = setup();
    after.enter();
    after.transport.deliver('{"t":"nonsense"}');
    expect(after.ends).toEqual([{ why: 'lost' }]);
    expect(after.transport.closes).toBe(1);
  });

  it('ends as unreachable when no welcome comes in time', () => {
    const s = setup();
    s.transport.open();
    s.session.tick(1000 + ANSWER_LATE_MS - 1);
    expect(s.ends).toEqual([]);
    s.session.tick(1000 + ANSWER_LATE_MS);
    expect(s.ends).toEqual([{ why: 'unreachable' }]);
    expect(s.transport.closes).toBe(1);
  });

  it('pings every interval in the room, with ids from 1', () => {
    const s = setup();
    s.enter();
    s.session.tick(1000 + PING_EVERY_MS - 1);
    expect(s.pings()).toEqual([]);
    s.session.tick(1000 + PING_EVERY_MS);
    s.server({ t: 'pong', id: 1, tick: 0 });
    s.session.tick(1000 + 2 * PING_EVERY_MS);
    expect(s.pings()).toEqual([encodeClientMessage({ t: 'ping', id: 1 }), encodeClientMessage({ t: 'ping', id: 2 })]);
  });

  it('sends no other ping while one is unanswered, and ends as lost when its pong is late', () => {
    const s = setup();
    s.enter();
    const sent = 1000 + PING_EVERY_MS;
    s.session.tick(sent);
    s.server({ t: 'pong', id: 9, tick: 0 });
    s.session.tick(sent + PONG_LATE_MS - 1);
    expect(s.pings()).toHaveLength(1);
    expect(s.ends).toEqual([]);
    s.session.tick(sent + PONG_LATE_MS);
    expect(s.ends).toEqual([{ why: 'lost' }]);
    expect(s.transport.closes).toBe(1);
  });

  it('a tick a minute apart keeps the session when each ping was answered', () => {
    const s = setup();
    s.enter();
    for (let id = 1; id <= 5; id++) {
      s.session.tick(1000 + id * 60_000);
      s.server({ t: 'pong', id, tick: 0 });
    }
    expect(s.pings()).toHaveLength(5);
    expect(s.ends).toEqual([]);
  });

  it('passes a message on while it lasts', () => {
    const s = setup();
    s.enter();
    s.session.send({ t: 'ready', ready: true });
    expect(s.transport.sent.at(-1)).toBe(encodeClientMessage({ t: 'ready', ready: true }));
  });

  it('hands on matchStart and lets the transport go: not closed, no end', () => {
    const s = setup();
    s.enter();
    s.server(START);
    expect(s.starts).toEqual([START]);
    expect(s.transport.closes).toBe(0);
    expect(s.ends).toEqual([]);
  });

  it('sends no ping a minute after matchStart', () => {
    const s = setup();
    s.enter();
    s.server(START);
    const sent = s.transport.sent.length;
    s.session.tick(1000 + 60_000);
    s.session.tick(1000 + 120_000);
    s.session.send({ t: 'ready', ready: true });
    s.session.leave();
    expect(s.transport.sent).toHaveLength(sent);
    expect(s.transport.closes).toBe(0);
    expect(s.ends).toEqual([]);
  });

  it('sends leave and closes on leave, without an end', () => {
    const s = setup();
    s.enter();
    s.session.leave();
    expect(s.transport.sent.at(-1)).toBe(encodeClientMessage({ t: 'leave' }));
    expect(s.transport.closes).toBe(1);
    expect(s.ends).toEqual([]);
  });

  const endings: [string, (s: ReturnType<typeof setup>) => void, number][] = [
    ['lost', (s) => s.transport.close(), 1],
    ['refused', (s) => s.server({ t: 'error', code: 'badToken', fatal: true }), 1],
    ['leave', (s) => s.session.leave(), 0],
    ['matchStart', (s) => s.server(START), 0],
  ];
  it.each(endings)('nothing reaches the handlers after the end: %s', (_name, end, ends) => {
    const s = setup();
    s.enter();
    end(s);
    const sent = s.transport.sent.length;
    const rooms = s.rooms.length;
    const starts = s.starts.length;
    s.server(ROOM);
    s.server(START);
    s.server({ t: 'error', code: 'teamFull', fatal: false });
    s.server({ t: 'error', code: 'badToken', fatal: true });
    s.transport.close();
    s.transport.open();
    for (let t = 1; t <= 60; t++) s.session.tick(1000 + t * 1000);
    s.session.send({ t: 'ready', ready: true });
    s.session.leave();
    expect(s.rooms).toHaveLength(rooms);
    expect(s.refusals).toEqual([]);
    expect(s.ends).toHaveLength(ends);
    expect(s.starts).toHaveLength(starts);
    expect(s.transport.sent).toHaveLength(sent);
  });
});
