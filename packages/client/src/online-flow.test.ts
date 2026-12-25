import { PROTOCOL_VERSION, encodeClientMessage, encodeServerMessage } from '@claudeline/protocol';
import type { RoomMessage, ServerMessage, WelcomeMessage } from '@claudeline/protocol';
import { describe, expect, it } from 'vitest';
import { createFakeTransport, type FakeTransport } from './net/fake-transport';
import { ANSWER_LATE_MS, PING_EVERY_MS } from './net/session';
import { createOnlineFlow, type OnlineView } from './online-flow';
import { BAD_SERVER } from './online-words';

const WELCOME: WelcomeMessage = {
  t: 'welcome',
  v: PROTOCOL_VERSION,
  roomCode: 'KQ7RM',
  seat: 1,
  token: 'KQ7RM.AAAAAAAAAAAAAAAAAAAAAA',
  roster: ['hargrim'],
  arenas: [{ id: 'arena01', name: 'Arena', maxTeamSize: 3 }],
};
const ROOM: RoomMessage = {
  t: 'room',
  roomCode: 'KQ7RM',
  phase: 'lobby',
  hostSeat: 0,
  settings: { teamSize: 2, arenaId: 'arena01', difficulty: 'normal' },
  seats: [{ seat: 1, team: 'A', kind: 'human', name: 'Ada', championId: 'hargrim', ready: false, connected: true }],
};

function setup(options: { server?: string | null; code?: string } = {}) {
  const transports: FakeTransport[] = [];
  const urls: string[] = [];
  const views: OnlineView[] = [];
  const renames: string[] = [];
  let now = 1000;
  const flow = createOnlineFlow({
    server: options.server === undefined ? 'ws://a:1' : options.server,
    code: options.code ?? '',
    connect: (url) => {
      urls.push(url);
      const transport = createFakeTransport();
      transports.push(transport);
      return transport;
    },
    now: () => now,
    show: (view) => views.push({ ...view }),
    rename: (code) => renames.push(code),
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
  return { flow, transports, urls, views, renames, view, transport, server, enter, advance };
}

const START = { step: 'start', message: '', code: '', room: null, seat: -1 };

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
    expect(s.view()).toEqual({ step: 'room', message: '', code: 'KQ7RM', room: ROOM, seat: 1 });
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

  it('names the code of a room it created when the connection is lost, and leaves the address alone', () => {
    const s = setup();
    s.flow.create('Ada');
    s.enter();
    s.transport().close();
    expect(s.view()).toEqual({
      ...START,
      code: 'KQ7RM',
      message: 'The connection to the room is lost. Join again with the code KQ7RM.',
    });
    expect(s.renames).toEqual(['KQ7RM']);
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
});
