import { describe, expect, it } from 'vitest';
import type { SimEvent } from '@claudeline/sim';
import { EMPTY_MATCH_MS, HOLD_MS } from '../src/room';
import { Harness, ROOM_CODE, roomData } from './loopback';
import type { TestClient } from './loopback';

// A seat is held for a while after its socket is gone, and `reconnect` puts a new socket on it
// (online design section 10 and the play with friends design). The hold and the empty match are
// measured on the injected clock, so a test lets time pass with `sleep`.

const data = roomData();
const roster = data.roster;
const WALK = { moveX: 1, moveY: 0, aimX: 0, aimY: 0, buttons: 0 } as const;

function create(harness: Harness, name = 'Ada'): TestClient {
  const client = harness.client();
  client.create(name);
  harness.flush();
  return client;
}

function join(harness: Harness, name: string): TestClient {
  const client = harness.client();
  client.join(name);
  harness.flush();
  return client;
}

function ready(harness: Harness, ...clients: TestClient[]): void {
  for (const c of clients) c.send({ t: 'ready', ready: true });
  harness.flush();
}

function drop(harness: Harness, ...clients: TestClient[]): void {
  for (const c of clients) c.disconnect();
  harness.flush();
}

/** A new socket with the token of an earlier one. */
function back(harness: Harness, old: TestClient): TestClient {
  const client = harness.client();
  client.reconnect(old.welcome?.token ?? '');
  harness.flush();
  return client;
}

/** A host and a guest in a running match. */
function match(options: ConstructorParameters<typeof Harness>[0] = {}) {
  const harness = new Harness({ roundsToWin: 1, ...options });
  const host = create(harness);
  const guest = join(harness, 'Bo');
  ready(harness, host, guest);
  return { harness, host, guest, id: guest.start?.you ?? -1 };
}

describe('a seat in the lobby whose socket is gone', () => {
  it('is held, not ready and away, and the others hear it', () => {
    const harness = new Harness();
    const host = create(harness);
    const guest = join(harness, 'Bo');
    ready(harness, guest);
    drop(harness, guest);
    expect(host.room().seats[1]).toMatchObject({ kind: 'human', name: 'Bo', ready: false, connected: false });
    expect(harness.room.waiting).toBe(true);
    expect(harness.emptied).toBe(0);
  });

  it(`is freed after ${HOLD_MS} ms and not before`, () => {
    const harness = new Harness();
    const host = create(harness);
    const guest = join(harness, 'Bo');
    drop(harness, guest);
    harness.sleep(HOLD_MS - 1);
    expect(host.room().seats[1]?.kind).toBe('human');
    harness.sleep(1);
    expect(host.room().seats[1]?.kind).toBe('open');
    expect(harness.room.waiting).toBe(false);
    const late = back(harness, guest);
    expect(late.of('error')).toEqual([{ t: 'error', code: 'badToken', fatal: true }]);
    expect(late.closed).toBe(true);
  });

  it('takes the hold the options give', () => {
    const harness = new Harness({ holdMs: 100 });
    const host = create(harness);
    drop(harness, join(harness, 'Bo'));
    harness.sleep(100);
    expect(host.room().seats[1]?.kind).toBe('open');
  });

  it('moves the host when the hold of the host ends', () => {
    const harness = new Harness();
    const host = create(harness);
    const guest = join(harness, 'Bo');
    drop(harness, host);
    expect(guest.room().hostSeat).toBe(0);
    harness.sleep(HOLD_MS);
    expect(guest.room().hostSeat).toBe(1);
  });

  it('keeps the room of the only player for the hold, then empties it once', () => {
    const harness = new Harness();
    drop(harness, create(harness));
    expect(harness.emptied).toBe(0);
    harness.sleep(HOLD_MS);
    harness.sleep(HOLD_MS);
    expect(harness.emptied).toBe(1);
    expect(harness.room.waiting).toBe(false);
  });

  it('cannot be taken by a joiner while it is held', () => {
    const harness = new Harness();
    create(harness);
    const others = ['b', 'c', 'd'].map((name) => join(harness, name));
    drop(harness, ...others);
    expect(join(harness, 'e').of('error')).toEqual([{ t: 'error', code: 'roomFull', fatal: true }]);
  });

  it('keeps the others from starting until the hold ends, then the match starts without the absent one', () => {
    const harness = new Harness({ roundsToWin: 1 });
    const host = create(harness);
    const guest = join(harness, 'Bo');
    drop(harness, guest);
    ready(harness, host);
    expect(harness.room.phase).toBe('lobby');
    harness.sleep(HOLD_MS);
    expect(harness.room.phase).toBe('match');
    expect(host.of('matchStart')).toHaveLength(1);
    expect(host.room().seats.map((s) => s.kind)).toEqual(['human', 'bot', 'bot', 'bot']);
    expect(harness.observed.steps).toBe(0);
  });

  it('frees the seat at once on leave while another is held, and ends the room when that hold does', () => {
    const harness = new Harness();
    const host = create(harness);
    drop(harness, join(harness, 'Bo'));
    host.send({ t: 'leave' });
    harness.flush();
    expect(harness.emptied).toBe(0);
    harness.sleep(HOLD_MS);
    expect(harness.emptied).toBe(1);
  });
});

describe('reconnect in the lobby', () => {
  it('gives the same seat and token, with team and champion kept and not ready', () => {
    const harness = new Harness();
    const host = create(harness);
    const guest = join(harness, 'Bo');
    guest.send({ t: 'select', team: 'A', championId: roster[2] ?? '' });
    harness.flush();
    ready(harness, guest);
    drop(harness, guest);
    const again = back(harness, guest);
    expect(again.inbox.map((m) => m.t)).toEqual(['welcome', 'room']);
    expect(again.welcome).toEqual(guest.welcome);
    const seat = { seat: 1, team: 'A', name: 'Bo', championId: roster[2], ready: false, connected: true };
    expect(host.room().seats[1]).toMatchObject(seat);
    expect(harness.room.waiting).toBe(false);
    harness.sleep(HOLD_MS);
    expect(host.room().seats[1]).toMatchObject(seat);
  });

  it('takes the seat over from a socket that is still open, and that one is told and closed', () => {
    const harness = new Harness();
    const host = create(harness);
    const guest = join(harness, 'Bo');
    ready(harness, guest);
    const again = back(harness, guest);
    expect(guest.of('error')).toEqual([{ t: 'error', code: 'badToken', fatal: true }]);
    expect(guest.closed).toBe(true);
    expect(again.welcome?.seat).toBe(1);
    // The router reports the old socket closed only now: the seat belongs to the new one.
    harness.room.closed(guest.conn);
    harness.flush();
    expect(host.room().seats[1]).toMatchObject({ connected: true, ready: false });
    expect(harness.room.waiting).toBe(false);
  });

  it('refuses a token no seat has', () => {
    const harness = new Harness();
    create(harness);
    const stranger = harness.client();
    stranger.reconnect(`${ROOM_CODE}.AAAAAAAAAAAAAAAAAAAAAA`);
    harness.flush();
    expect(stranger.of('error')).toEqual([{ t: 'error', code: 'badToken', fatal: true }]);
    expect(stranger.closed).toBe(true);
  });

  it('brings everyone back who reloads at once, with the same host', () => {
    const harness = new Harness();
    const host = create(harness);
    const guest = join(harness, 'Bo');
    drop(harness, host, guest);
    const again = [back(harness, host), back(harness, guest)];
    const room = again[1]?.room();
    expect(room?.hostSeat).toBe(0);
    expect(room?.seats.slice(0, 2).map((s) => [s.name, s.connected])).toEqual([['Ada', true], ['Bo', true]]);
    expect(harness.emptied).toBe(0);
  });
});

describe('a champion whose player is gone from the match', () => {
  it('stands still for the hold, then a bot plays it, and the seat stays the player\'s', () => {
    const { harness, host, guest, id } = match();
    drop(harness, guest);
    harness.sleep(HOLD_MS - 1);
    expect(harness.observed.inputs.get(harness.observed.steps)?.[id]).toBeUndefined();
    harness.sleep(1);
    harness.frame();
    expect(harness.observed.inputs.get(harness.observed.steps)?.[id]).toBeDefined();
    host.send({ t: 'ping', id: 1 });
    harness.flush();
    expect(host.room().seats[1]).toMatchObject({ kind: 'human', name: 'Bo', connected: false });
  });

  it('comes back with welcome, room, matchStart and at once a snapshot without events', () => {
    const { harness, host, guest, id } = match();
    for (let i = 0; i < 200; i++) harness.frame();
    drop(harness, guest);
    harness.frame();
    const again = back(harness, guest);
    expect(again.inbox.map((m) => m.t)).toEqual(['welcome', 'room', 'matchStart', 'snapshot']);
    expect(again.welcome).toEqual(guest.welcome);
    expect(again.room().phase).toBe('match');
    expect(again.start?.you).toBe(id);
    expect(again.start?.config).toEqual(guest.start?.config);
    const snapshot = again.of('snapshot')[0];
    expect(snapshot?.tick).toBe(harness.observed.steps);
    expect(snapshot?.ack).toBe(-1);
    expect(snapshot?.events).toEqual([]);
    expect(again.rebuilt[0]?.checksum).toBeDefined();
    expect(host.room().seats[1]?.connected).toBe(true);
    for (let i = 0; i < 6; i++) harness.frame();
    const last = again.rebuilt.at(-1);
    expect(last?.checksum).toBe(harness.observed.shown[again.team].get(last?.tick ?? -1));
  });

  it('plays from input 0 on for a player who returns after the bot', () => {
    const { harness, guest, id } = match();
    // The warmup is over, so a champion can move.
    for (let i = 0; i < 200; i++) harness.frame();
    guest.send({ t: 'input', tick: 0, input: WALK });
    guest.send({ t: 'input', tick: 1, input: WALK });
    harness.flush();
    harness.frame();
    drop(harness, guest);
    harness.sleep(HOLD_MS);
    const botWas: string[] = [];
    for (let i = 0; i < 90; i++) {
      harness.frame();
      botWas.push(JSON.stringify(harness.observed.inputs.get(harness.observed.steps)?.[id]));
    }
    expect(new Set(botWas).size).toBeGreaterThan(1);
    const again = back(harness, guest);
    const where = () => {
      const me = again.state?.champions[id];
      return { x: me?.x, y: me?.y };
    };
    const before = where();
    expect(again.of('snapshot')[0]?.ack).toBe(-1);
    const input = { moveX: -1, moveY: 0, aimX: 0, aimY: 0, buttons: 0 } as const;
    again.send({ t: 'input', tick: 0, input });
    harness.flush();
    harness.frame();
    expect(harness.observed.inputs.get(harness.observed.steps)?.[id]).toEqual(input);
    harness.frame();
    harness.frame();
    expect(again.of('snapshot').at(-1)?.ack).toBe(0);
    expect(where()).not.toEqual(before);
  });

  it('plays on untouched when the player returns within the hold', () => {
    const { harness, guest, id } = match();
    drop(harness, guest);
    harness.sleep(HOLD_MS / 2);
    back(harness, guest);
    harness.sleep(HOLD_MS);
    harness.frame();
    expect(harness.observed.inputs.get(harness.observed.steps)?.[id]).toBeUndefined();
  });

  it('is taken over by a second socket while the first is still open', () => {
    const { harness, guest, id } = match();
    guest.send({ t: 'input', tick: 7, input: WALK });
    harness.flush();
    harness.frame();
    const again = back(harness, guest);
    expect(guest.of('error')).toEqual([{ t: 'error', code: 'badToken', fatal: true }]);
    expect(guest.closed).toBe(true);
    harness.room.closed(guest.conn);
    again.send({ t: 'input', tick: 0, input: WALK });
    harness.flush();
    harness.frame();
    expect(harness.observed.inputs.get(harness.observed.steps)?.[id]).toEqual(WALK);
  });

  it('brings everyone back who reloads at once, and nobody lost a seat', () => {
    const { harness, host, guest } = match();
    harness.frame();
    drop(harness, host, guest);
    const again = [back(harness, host), back(harness, guest)];
    for (let i = 0; i < 6; i++) harness.frame();
    const room = again[1]?.room();
    expect(room?.hostSeat).toBe(0);
    expect(room?.seats.map((s) => s.kind)).toEqual(['human', 'human', 'bot', 'bot']);
    expect(room?.seats.slice(0, 2).every((s) => s.connected)).toBe(true);
    expect(again.map((c) => c.start?.you)).toEqual([host.start?.you, guest.start?.you]);
    expect(harness.emptied).toBe(0);
  });

  // The match is played out twice, frame by frame, with bots.
  it('counts kills and deaths for a player who returns as one who watched did', { timeout: 20_000 }, () => {
    const harness = new Harness();
    const host = create(harness);
    const guest = join(harness, 'Bo');
    ready(harness, host, guest);
    expect(guest.start?.kills).toEqual([0, 0, 0, 0]);
    expect(guest.start?.deaths).toEqual([0, 0, 0, 0]);
    drop(harness, guest);
    const died = () => harness.observed.events.get(harness.observed.steps)?.some((e) => e.type === 'death') === true;
    let deaths = 0;
    for (let i = 0; i < 60_000 && deaths < 3; i++) {
      harness.frame();
      if (died()) deaths++;
    }
    expect(deaths).toBe(3);
    // The last death is in the very tick before the return.
    const again = back(harness, guest);
    const count = (events: Iterable<SimEvent>) => {
      const kills = [0, 0, 0, 0];
      const fallen = [0, 0, 0, 0];
      for (const e of events) {
        if (e.type !== 'death') continue;
        fallen[e.targetId] = (fallen[e.targetId] ?? 0) + 1;
        if (e.sourceId >= 0 && e.sourceId !== e.targetId) kills[e.sourceId] = (kills[e.sourceId] ?? 0) + 1;
      }
      return { kills, deaths: fallen };
    };
    const seen = count([...harness.observed.events.values()].flat());
    expect({ kills: again.start?.kills, deaths: again.start?.deaths }).toEqual(seen);
    for (let i = 0; i < 3; i++) harness.frame();
    expect(again.batches.some((b) => b.tick <= (again.of('snapshot')[0]?.tick ?? 0))).toBe(false);
  });
});

describe('a match with no human connected', () => {
  it(`is dropped after ${EMPTY_MATCH_MS} ms, its seats freed and the room empty`, () => {
    const { harness, host, guest } = match();
    drop(harness, host);
    harness.sleep(20_000);
    drop(harness, guest);
    harness.sleep(EMPTY_MATCH_MS - 1);
    expect(harness.room.phase).toBe('match');
    expect(harness.emptied).toBe(0);
    harness.sleep(1);
    expect(harness.room.phase).toBe('lobby');
    expect(harness.room.waiting).toBe(false);
    expect(harness.emptied).toBe(1);
    expect(back(harness, host).of('error')[0]?.code).toBe('badToken');
  });

  it('counts the time from the last connection, also when that one pressed Leave', () => {
    const { harness, host, guest } = match();
    drop(harness, guest);
    harness.sleep(30_000);
    host.send({ t: 'leave' });
    harness.flush();
    expect(harness.emptied).toBe(0);
    harness.sleep(EMPTY_MATCH_MS - 1);
    expect(harness.emptied).toBe(0);
    harness.sleep(1);
    expect(harness.emptied).toBe(1);
  });

  it('starts that time anew after a return', () => {
    const { harness, host, guest } = match();
    drop(harness, host, guest);
    harness.sleep(EMPTY_MATCH_MS - 1);
    const again = back(harness, host);
    harness.sleep(EMPTY_MATCH_MS);
    expect(harness.emptied).toBe(0);
    drop(harness, again);
    harness.sleep(EMPTY_MATCH_MS);
    expect(harness.emptied).toBe(1);
  });

  it('takes the time the options give', () => {
    const { harness, host, guest } = match({ emptyMatchMs: 500 });
    drop(harness, host, guest);
    harness.sleep(500);
    expect(harness.emptied).toBe(1);
  });

  it('is dropped at once when the last player leaves for good', () => {
    const { harness, host, guest } = match();
    host.send({ t: 'leave' });
    harness.flush();
    expect(harness.emptied).toBe(0);
    guest.send({ t: 'leave' });
    harness.flush();
    expect(harness.emptied).toBe(1);
    expect(harness.room.phase).toBe('lobby');
    expect(join(harness, 'Cy').of('error')).toEqual([{ t: 'error', code: 'roomNotFound', fatal: true }]);
  });

  it('counts the twentieth bad message as leave', () => {
    const { harness, host, guest, id } = match();
    for (let i = 0; i < 20; i++) guest.sendText('nope');
    harness.flush();
    expect(host.room().seats[1]).toMatchObject({ kind: 'bot' });
    harness.frame();
    expect(harness.observed.inputs.get(1)?.[id]).toBeDefined();
    expect(back(harness, guest).of('error')[0]?.code).toBe('badToken');
    for (let i = 0; i < 20; i++) host.sendText('nope');
    harness.flush();
    expect(harness.emptied).toBe(1);
  });
});

describe('a match that ends while someone is away', () => {
  function playOut(harness: Harness, players: TestClient[]): void {
    for (let i = 0; i < 60_000 && harness.room.phase === 'match'; i++) harness.playFrame(players);
    expect(harness.room.phase).toBe('lobby');
  }

  it('keeps the seat, and the hold starts anew', { timeout: 20_000 }, () => {
    const { harness, host, guest } = match();
    drop(harness, guest);
    harness.sleep(HOLD_MS);
    playOut(harness, [host]);
    expect(host.room().seats[1]).toMatchObject({ kind: 'human', name: 'Bo', ready: false, connected: false });
    expect(harness.room.waiting).toBe(true);
    harness.sleep(9_000);
    const again = back(harness, guest);
    expect(again.inbox.map((m) => m.t)).toEqual(['welcome', 'room']);
    expect(again.room().phase).toBe('lobby');
    expect(again.welcome?.seat).toBe(1);

    drop(harness, again);
    harness.sleep(11_000);
    expect(host.room().seats[1]?.kind).toBe('open');
  });

  it('keeps the seat when the hold ends in the wake in which the match ends', { timeout: 20_000 }, () => {
    // An idle human: the sim gets no input for the seat, connected or not.
    const first = new Harness({ roundsToWin: 1 });
    ready(first, create(first), join(first, 'Bo'));
    playOut(first, []);
    const end = first.observed.matchEndedAt ?? 0;

    const harness = new Harness({ roundsToWin: 1, holdMs: 1 });
    const host = create(harness);
    const guest = join(harness, 'Bo');
    ready(harness, host, guest);
    while (harness.observed.steps < end - 1) harness.frame();
    drop(harness, guest);
    harness.frame();
    expect(harness.room.phase).toBe('lobby');
    expect(host.room().seats[1]).toMatchObject({ kind: 'human', connected: false });
  });

  it('keeps an empty room for the hold when everyone is away at the end, then empties it once', { timeout: 20_000 }, () => {
    const { harness, host, guest } = match({ emptyMatchMs: 10 * 60_000 });
    drop(harness, host, guest);
    playOut(harness, []);
    expect(harness.emptied).toBe(0);
    harness.sleep(HOLD_MS);
    expect(harness.emptied).toBe(1);
  });
});
