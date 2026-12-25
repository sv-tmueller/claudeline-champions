import { PROTOCOL_VERSION, RENDER_DELAY_TICKS, SNAPSHOT_EVERY, encodeClientMessage, encodeServerMessage } from '@claudeline/protocol';
import type { MatchStartMessage, RoomMessage, ServerMessage, WelcomeMessage } from '@claudeline/protocol';
import { describe, expect, it } from 'vitest';
import { createFakeTransport, type FakeTransport } from './net/fake-transport';
import { ANSWER_LATE_MS, PING_EVERY_MS } from './net/session';
import { createOnlineFlow, type OnlineMatch, type OnlineView } from './online-flow';
import { createSeatStore, type SeatStore } from './online-seat';
import { BAD_SERVER, NOT_ALL_FIT, TEAM_FULL } from './online-words';

const WELCOME: WelcomeMessage = {
  t: 'welcome',
  v: PROTOCOL_VERSION,
  roomCode: 'KQ7RM',
  seat: 1,
  token: 'KQ7RM.AAAAAAAAAAAAAAAAAAAAAA',
  roster: ['hargrim'],
  arenas: [
    { id: 'arena01', name: 'Arena', maxTeamSize: 3 },
    { id: 'small', name: 'Small', maxTeamSize: 2 },
  ],
};
const ROOM: RoomMessage = {
  t: 'room',
  roomCode: 'KQ7RM',
  phase: 'lobby',
  hostSeat: 0,
  settings: { teamSize: 2, arenaId: 'arena01', difficulty: 'normal' },
  seats: [{ seat: 1, team: 'A', kind: 'human', name: 'Ada', championId: 'hargrim', ready: false, connected: true }],
};

const MATCH: MatchStartMessage = {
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

function fakeSeats(): SeatStore {
  const entries = new Map<string, string>();
  return createSeatStore({
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => void entries.set(key, value),
    removeItem: (key) => void entries.delete(key),
  });
}

function setup(options: { server?: string | null; code?: string; seats?: SeatStore } = {}) {
  const seats = options.seats ?? fakeSeats();
  const transports: FakeTransport[] = [];
  const urls: string[] = [];
  const views: OnlineView[] = [];
  const renames: string[] = [];
  const starts: OnlineMatch[] = [];
  let now = 1000;
  const flow = createOnlineFlow({
    server: options.server === undefined ? 'ws://a:1' : options.server,
    code: options.code ?? '',
    seats,
    connect: (url) => {
      urls.push(url);
      const transport = createFakeTransport();
      transports.push(transport);
      return transport;
    },
    now: () => now,
    show: (view) => views.push({ ...view }),
    rename: (code) => renames.push(code),
    started: (match) => starts.push(match),
  });
  const view = () => views.at(-1) as OnlineView;
  const transport = () => transports.at(-1) as FakeTransport;
  const server = (message: ServerMessage) => transport().deliver(encodeServerMessage(message));
  const enter = () => {
    transport().open();
    server(WELCOME);
    server(ROOM);
  };
  const advance = (ms: number) => {
    now += ms;
    flow.tick();
  };
  return { flow, seats, transports, urls, views, renames, starts, view, transport, server, enter, advance };
}

const START = { step: 'start', message: '', code: '', room: null, seat: -1, roster: [], arenas: [] };

describe('the flow of the online screen', () => {
  it('shows the empty form at the start, with the code of the link', () => {
    expect(setup().views).toEqual([START]);
    expect(setup({ code: 'KQ7RM' }).views).toEqual([{ ...START, code: 'KQ7RM' }]);
  });

  it('says at once that the server address is not valid, and never connects', () => {
    const s = setup({ server: null });
    expect(s.view().message).toBe(BAD_SERVER);
    s.flow.create('Ada');
    s.flow.join('Ada', 'KQ7RM');
    expect(s.view()).toMatchObject({ step: 'start', message: BAD_SERVER });
    expect(s.transports).toEqual([]);
  });

  it('checks name and code before it connects', () => {
    const s = setup();
    s.flow.create('');
    expect(s.view().message).toBe('Enter a name first.');
    s.flow.create('a'.repeat(17));
    expect(s.view().message).toBe('A name has at most 16 characters.');
    s.flow.join('', 'KQ7RM');
    expect(s.view().message).toBe('Enter a name first.');
    s.flow.join('Ada', 'kq7');
    expect(s.view()).toMatchObject({ step: 'start', code: 'KQ7', message: 'A room code has 5 letters and digits, like KQ7RM.' });
    expect(s.transports).toEqual([]);
  });

  it('is busy while it connects, and creates a room that renames the address', () => {
    const s = setup();
    s.flow.create('Ada');
    expect(s.view()).toEqual({ ...START, step: 'busy', message: 'Connecting' });
    expect(s.urls).toEqual(['ws://a:1']);
    s.enter();
    expect(s.view()).toEqual({
      step: 'room',
      message: '',
      code: 'KQ7RM',
      room: ROOM,
      seat: 1,
      roster: WELCOME.roster,
      arenas: WELCOME.arenas,
    });
    expect(s.renames).toEqual(['KQ7RM']);
    s.server({ ...ROOM, hostSeat: 1 });
    expect(s.view().room?.hostSeat).toBe(1);
  });

  it('tidies the code it joins with', () => {
    const s = setup();
    s.flow.join('Ada', ' kq7-rm ');
    expect(s.view().code).toBe('KQ7RM');
    s.transport().open();
    expect(s.transport().sent).toEqual([
      encodeClientMessage({ t: 'joinRoom', v: PROTOCOL_VERSION, roomCode: 'KQ7RM', name: 'Ada' }),
    ]);
  });

  it('ignores create and join while busy and in a room', () => {
    const s = setup();
    s.flow.create('Ada');
    s.flow.create('Ada');
    s.flow.join('Ada', 'KQ7RM');
    expect(s.transports).toHaveLength(1);
    s.enter();
    const shown = s.views.length;
    s.flow.create('Bo');
    s.flow.join('Bo', 'AAAAA');
    expect(s.transports).toHaveLength(1);
    expect(s.views).toHaveLength(shown);
  });

  it('returns to the form with the sentence and the code when a join is refused', () => {
    const s = setup();
    s.flow.join('Ada', 'KQ7RM');
    s.transport().open();
    s.server({ t: 'error', code: 'roomNotFound', fatal: true });
    expect(s.view()).toEqual({
      ...START,
      code: 'KQ7RM',
      message: 'There is no room KQ7RM. Check the code, or ask for a new link.',
    });
    expect(s.renames).toEqual([]);
    s.flow.join('Ada', 'KQ7RM');
    expect(s.transports).toHaveLength(2);
  });

  it('returns to a usable form when the server never answers', () => {
    const s = setup();
    s.flow.create('Ada');
    s.advance(ANSWER_LATE_MS);
    expect(s.view().step).toBe('start');
    expect(s.view().message).toMatch(/^The game server does not answer\./);
    s.flow.create('Ada');
    expect(s.transports).toHaveLength(2);
  });

  it('returns to the form when the socket closes while busy', () => {
    const s = setup();
    s.flow.create('Ada');
    s.transport().close();
    expect(s.view().step).toBe('start');
    expect(s.view().message).toMatch(/^The game server does not answer\./);
  });

  it('leaves without a sentence, keeps the code and takes it out of the address', () => {
    const s = setup();
    s.flow.create('Ada');
    s.enter();
    s.flow.leave();
    expect(s.view()).toEqual({ ...START, code: 'KQ7RM' });
    expect(s.renames).toEqual(['KQ7RM', '']);
    expect(s.transport().sent.at(-1)).toBe(encodeClientMessage({ t: 'leave' }));
    const shown = s.views.length;
    s.server(ROOM);
    s.transport().close();
    s.advance(PING_EVERY_MS);
    expect(s.views).toHaveLength(shown);
  });

  it('ticks its session, which pings in a room', () => {
    const s = setup();
    s.flow.create('Ada');
    s.enter();
    s.advance(PING_EVERY_MS);
    expect(s.transport().sent.at(-1)).toBe(encodeClientMessage({ t: 'ping', id: 1 }));
  });

  it('says so when the server refuses a request in the room, and stays', () => {
    const s = setup();
    s.flow.create('Ada');
    s.enter();
    s.server({ t: 'error', code: 'notHost', fatal: false });
    expect(s.view()).toMatchObject({ step: 'room', message: 'The game server refused that. Reload the page and try again.' });
  });

  /** A room the player of seat 1 is in: the host's when `hostSeat` is 1. */
  function inRoom(hostSeat = 1) {
    const s = setup();
    s.flow.create('Ada');
    s.enter();
    if (hostSeat !== 0) s.server({ ...ROOM, hostSeat });
    const sent = () => s.transport().sent.slice(1);
    return { ...s, sent };
  }

  it('sends the pick of a team and champion, and the ready flag', () => {
    const s = inRoom(0);
    s.flow.pick('B', 'hargrim');
    s.flow.ready(true);
    s.flow.ready(false);
    expect(s.sent()).toEqual([
      encodeClientMessage({ t: 'select', team: 'B', championId: 'hargrim' }),
      encodeClientMessage({ t: 'ready', ready: true }),
      encodeClientMessage({ t: 'ready', ready: false }),
    ]);
  });

  it("sends the room's settings with the host's change", () => {
    const s = inRoom();
    s.flow.set({ difficulty: 'hard' });
    s.flow.set({ teamSize: 3 });
    expect(s.sent()).toEqual([
      encodeClientMessage({ t: 'settings', settings: { ...ROOM.settings, difficulty: 'hard' } }),
      encodeClientMessage({ t: 'settings', settings: { ...ROOM.settings, teamSize: 3 } }),
    ]);
  });

  it('takes the team size down to 2 with an arena of two places a team', () => {
    const s = inRoom();
    s.server({ ...ROOM, hostSeat: 1, settings: { ...ROOM.settings, teamSize: 3 } });
    s.flow.set({ arenaId: 'small' });
    expect(s.sent()).toEqual([
      encodeClientMessage({ t: 'settings', settings: { ...ROOM.settings, arenaId: 'small', teamSize: 2 } }),
    ]);
  });

  it('sends no settings for a player who is not the host, until a room message makes them one', () => {
    const s = inRoom(0);
    s.flow.set({ difficulty: 'hard' });
    expect(s.sent()).toEqual([]);
    s.server({ ...ROOM, hostSeat: 1 });
    s.flow.set({ difficulty: 'hard' });
    expect(s.sent()).toEqual([
      encodeClientMessage({ t: 'settings', settings: { ...ROOM.settings, difficulty: 'hard' } }),
    ]);
  });

  it('does nothing outside a room', () => {
    const s = setup();
    const ask = () => {
      s.flow.pick('A', 'hargrim');
      s.flow.set({ difficulty: 'hard' });
      s.flow.ready(true);
    };
    ask();
    s.flow.create('Ada');
    ask();
    s.transport().open();
    ask();
    expect(s.transport().sent).toHaveLength(1);
  });

  it('shows the sentence of a refusal until the next room message', () => {
    const s = inRoom();
    s.flow.pick('B', 'hargrim');
    s.server({ t: 'error', code: 'teamFull', fatal: false });
    expect(s.view()).toMatchObject({ step: 'room', message: TEAM_FULL });
    s.server(ROOM);
    expect(s.view().message).toBe('');
    // A code that means something else at the start of a session gets the general sentence here.
    s.server({ t: 'error', code: 'roomFull', fatal: false });
    expect(s.view().message).toBe('The game server refused that. Reload the page and try again.');
  });

  it('says that the team is full when the refused request was a pick', () => {
    const s = inRoom();
    s.flow.set({ teamSize: 3 });
    s.flow.pick('B', 'hargrim');
    s.server({ t: 'error', code: 'teamFull', fatal: false });
    expect(s.view().message).toBe(TEAM_FULL);
  });

  it('says that not everyone fits when the refused request was a change of the match', () => {
    const s = inRoom();
    s.server({ ...ROOM, hostSeat: 1, settings: { ...ROOM.settings, teamSize: 3 } });
    s.flow.pick('B', 'hargrim');
    s.flow.set({ teamSize: 2 });
    s.server({ t: 'error', code: 'teamFull', fatal: false });
    expect(s.view().message).toBe(NOT_ALL_FIT);
  });

  it('hands the open connection over with matchStart, in the task the message arrives in', () => {
    const s = inRoom();
    s.server(MATCH);
    expect(s.starts).toHaveLength(1);
    expect(s.starts[0]?.start).toEqual(MATCH);
    expect(s.starts[0]?.transport).toBe(s.transport());
    expect(s.transport().closes).toBe(0);
  });

  it('leaves the connection alone after the start: no ping, no request, no view, no leave', () => {
    const s = inRoom();
    s.server(MATCH);
    const sent = s.transport().sent.length;
    const shown = s.views.length;
    s.advance(60_000);
    s.advance(60_000);
    s.flow.pick('B', 'hargrim');
    s.flow.set({ difficulty: 'hard' });
    s.flow.ready(true);
    s.flow.leave();
    s.transport().close();
    expect(s.transport().sent).toHaveLength(sent);
    expect(s.views).toHaveLength(shown);
    expect(s.renames).toEqual(['KQ7RM']);
  });
});

const LOST = 'The connection is lost. Trying again.';
const RECONNECT = encodeClientMessage({ t: 'reconnect', v: PROTOCOL_VERSION, token: WELCOME.token });

/** A tab that remembers its seat in the room of `WELCOME`. */
function remembered(server = 'ws://a:1'): SeatStore {
  const seats = fakeSeats();
  seats.save(server, WELCOME.token);
  return seats;
}

describe('the seat the tab remembers', () => {
  it('is saved with the welcome, of a new room and of a joined one', () => {
    const s = setup();
    s.flow.create('Ada');
    s.transport().open();
    s.server(WELCOME);
    expect(s.seats.load('ws://a:1', 'KQ7RM')).toBe(WELCOME.token);
  });

  it('is forgotten on Leave', () => {
    const s = setup();
    s.flow.create('Ada');
    s.enter();
    s.flow.leave();
    expect(s.seats.load('ws://a:1', '')).toBeNull();
  });

  it.each([['KQ7RM'], ['']])('brings a page at code %j back to the room', (code) => {
    const s = setup({ code, seats: remembered() });
    expect(s.view()).toEqual({ ...START, step: 'busy', message: 'Back to room KQ7RM', code: 'KQ7RM' });
    s.transport().open();
    expect(s.transport().sent).toEqual([RECONNECT]);
    s.server(WELCOME);
    s.server(ROOM);
    expect(s.view()).toMatchObject({ step: 'room', message: '', code: 'KQ7RM', seat: 1 });
    expect(s.renames).toEqual(['KQ7RM']);
  });

  it('gives way to a link to another room', () => {
    const s = setup({ code: 'ABCDE', seats: remembered() });
    expect(s.transports).toEqual([]);
    expect(s.view().step).toBe('start');
  });

  it('is not used on another server', () => {
    const s = setup({ seats: remembered('ws://b:2') });
    expect(s.transports).toEqual([]);
  });

  it('goes into a running match with matchStart', () => {
    const s = setup({ code: 'KQ7RM', seats: remembered() });
    s.enter();
    s.server(MATCH);
    expect(s.starts).toHaveLength(1);
    expect(s.seats.load('ws://a:1', 'KQ7RM')).toBe(WELCOME.token);
  });

  it.each([
    ['badToken', 'Your place in room KQ7RM is gone. Join again.'],
    ['roomNotFound', 'Room KQ7RM is closed. Create a new one.'],
  ] as const)('is forgotten when the return is refused with %s', (code, sentence) => {
    const s = setup({ code: 'KQ7RM', seats: remembered() });
    s.transport().open();
    s.server({ t: 'error', code, fatal: true });
    expect(s.view()).toEqual({ ...START, code: 'KQ7RM', message: sentence });
    expect(s.seats.load('ws://a:1', '')).toBeNull();
  });

  it('is tried for again when the first return meets the next outage', () => {
    const s = setup({ code: 'KQ7RM', seats: remembered() });
    s.transport().close();
    s.advance(999);
    expect(s.transports).toHaveLength(1);
    s.advance(1);
    expect(s.transports).toHaveLength(2);
    expect(s.view()).toEqual({ ...START, step: 'busy', message: LOST, code: 'KQ7RM' });
    s.transport().open();
    expect(s.transport().sent).toEqual([RECONNECT]);
    s.server(WELCOME);
    s.server(MATCH);
    expect(s.starts).toHaveLength(1);
  });

  it('is kept when no server answers the return for 60 s', () => {
    const s = setup({ code: 'KQ7RM', seats: remembered() });
    s.advance(ANSWER_LATE_MS);
    expect(s.view().step).toBe('busy');
    s.advance(60_000 - ANSWER_LATE_MS);
    expect(s.view()).toEqual({
      ...START,
      code: 'KQ7RM',
      message: 'The connection to the room is lost. Join again with the code KQ7RM.',
    });
    expect(s.seats.load('ws://a:1', '')).toBe(WELCOME.token);
    const tries = s.transports.length;
    s.advance(10_000);
    expect(s.transports).toHaveLength(tries);
  });

  it('is forgotten when another tab takes it, and the page stays out', () => {
    const s = setup();
    s.flow.create('Ada');
    s.enter();
    s.server({ t: 'error', code: 'badToken', fatal: true });
    expect(s.view()).toEqual({ ...START, code: 'KQ7RM', message: 'You opened this room in another tab. Go on there.' });
    expect(s.seats.load('ws://a:1', '')).toBeNull();
    s.advance(60_000);
    expect(s.transports).toHaveLength(1);
  });
});

describe('a connection lost in the lobby', () => {
  function lost() {
    const s = setup();
    s.flow.create('Ada');
    s.enter();
    s.transport().close();
    return s;
  }
  /** The newest try finds no server. */
  const refuse = (s: ReturnType<typeof lost>) => s.transport().close();

  it('says so, keeps the code and the seat, and returns after half a second', () => {
    const s = lost();
    expect(s.view()).toEqual({ ...START, step: 'busy', message: LOST, code: 'KQ7RM' });
    s.advance(499);
    expect(s.transports).toHaveLength(1);
    s.advance(1);
    expect(s.transports).toHaveLength(2);
    expect(s.view().message).toBe(LOST);
    s.transport().open();
    expect(s.transport().sent).toEqual([RECONNECT]);
    s.server(WELCOME);
    s.server(ROOM);
    expect(s.view()).toMatchObject({ step: 'room', message: '', seat: 1 });
    expect(s.renames).toEqual(['KQ7RM', 'KQ7RM']);
  });

  it('waits 0.5, 1, 2, 4 and then 4 s between the tries', () => {
    const s = lost();
    for (const wait of [500, 1000, 2000, 4000, 4000]) {
      const tries = s.transports.length;
      s.advance(wait - 1);
      expect(s.transports).toHaveLength(tries);
      s.advance(1);
      expect(s.transports).toHaveLength(tries + 1);
      refuse(s);
      expect(s.view()).toMatchObject({ step: 'busy', message: LOST });
    }
  });

  it('gives up 60 s after the loss, also in the middle of a try, and shows the form', () => {
    const s = lost();
    for (let ms = 0; ms < 59_500; ms += 500) {
      s.advance(500);
      // Every try but the last finds no server; that one is never answered.
      if (ms + 500 < 56_000) refuse(s);
    }
    expect(s.view()).toMatchObject({ step: 'busy', message: LOST });
    s.advance(500);
    expect(s.view()).toEqual({
      ...START,
      code: 'KQ7RM',
      message: 'The connection to the room is lost. Join again with the code KQ7RM.',
    });
    expect(s.transport().sent).toEqual([]);
    const tries = s.transports.length;
    s.advance(10_000);
    expect(s.transports).toHaveLength(tries);
  });

  it('stops trying when the server says the place is gone', () => {
    const s = lost();
    s.advance(500);
    s.transport().open();
    s.server({ t: 'error', code: 'badToken', fatal: true });
    expect(s.view()).toEqual({ ...START, code: 'KQ7RM', message: 'Your place in room KQ7RM is gone. Join again.' });
    const tries = s.transports.length;
    s.advance(10_000);
    expect(s.transports).toHaveLength(tries);
  });

  it('starts its 60 s anew after a return', () => {
    const s = lost();
    s.advance(500);
    s.enter();
    s.advance(100_000 - 500);
    s.server(ROOM);
    s.transport().close();
    s.advance(500);
    expect(s.view()).toMatchObject({ step: 'busy', message: LOST });
    expect(s.transports).toHaveLength(3);
  });
});

describe('the small rules of the room', () => {
  it('sends no settings when the arena, the team size and the difficulty stay the same', () => {
    const s = setup();
    s.flow.create('Ada');
    s.enter();
    s.server({ ...ROOM, hostSeat: 1 });
    const sent = s.transport().sent.length;
    s.flow.set({ difficulty: 'normal' });
    s.flow.set({ teamSize: 2 });
    s.flow.set({ arenaId: 'arena01' });
    expect(s.transport().sent).toHaveLength(sent);
  });
});
