import { describe, expect, it } from 'vitest';
import { createSeatStore } from './online-seat';

const SERVER = 'ws://a:1';
const TOKEN = 'KQ7RM.AAAAAAAAAAAAAAAAAAAAAA';
const KEY = 'claudeline-champions.seat';

function fakeStorage() {
  const entries = new Map<string, string>();
  return {
    entries,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
    removeItem: (key: string) => void entries.delete(key),
  };
}

describe('the seat the tab remembers', () => {
  it('is one entry with the server and the token', () => {
    const storage = fakeStorage();
    createSeatStore(storage).save(SERVER, TOKEN);
    expect([...storage.entries.keys()]).toEqual([KEY]);
    expect(JSON.parse(storage.entries.get(KEY) ?? '')).toEqual({ server: SERVER, token: TOKEN });
  });

  it('gives the token for its server and its room, and for an address that names no room', () => {
    const store = createSeatStore(fakeStorage());
    expect(store.load(SERVER, '')).toBeNull();
    store.save(SERVER, TOKEN);
    expect(store.load(SERVER, 'KQ7RM')).toBe(TOKEN);
    expect(store.load(SERVER, '')).toBe(TOKEN);
    expect(store.load(SERVER, 'ABCDE')).toBeNull();
    expect(store.load('ws://b:2', 'KQ7RM')).toBeNull();
  });

  it('forgets', () => {
    const store = createSeatStore(fakeStorage());
    store.save(SERVER, TOKEN);
    store.forget();
    expect(store.load(SERVER, '')).toBeNull();
  });

  it.each(['', 'nonsense', 'null', '5', '{}', '{"server":"ws://a:1"}', '{"server":"ws://a:1","token":5}', '{"server":"ws://a:1","token":"KQ7RM.x"}'])(
    'reads %j as no seat',
    (text) => {
      const storage = fakeStorage();
      storage.entries.set(KEY, text);
      expect(createSeatStore(storage).load(SERVER, '')).toBeNull();
    },
  );

  it('behaves like an empty one when the storage is missing or throws', () => {
    const fail = (): never => {
      throw new Error('denied');
    };
    for (const storage of [undefined, { getItem: fail, setItem: fail, removeItem: fail }]) {
      const store = createSeatStore(storage);
      store.save(SERVER, TOKEN);
      store.forget();
      expect(store.load(SERVER, '')).toBeNull();
    }
  });
});
