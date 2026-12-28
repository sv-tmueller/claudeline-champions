import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeTransport, type FakeTransport } from './net/fake-transport';
import { ANSWER_LATE_MS } from './net/session';
import { waitForServer } from './online-lost';

const GIVEN_UP = 'The game server does not answer. Reload the page to try again.';

describe('the wait for the server after a match connection was lost', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  function setup() {
    const transports: FakeTransport[] = [];
    const reloads: number[] = [];
    const said: string[] = [];
    let now = 1000;
    waitForServer({
      connect: () => {
        const transport = createFakeTransport();
        transports.push(transport);
        return transport;
      },
      now: () => now,
      reload: () => reloads.push(now),
      say: (sentence) => said.push(sentence),
    });
    const advance = (ms: number) => {
      for (let done = 0; done < ms; done += 250) {
        now += 250;
        vi.advanceTimersByTime(250);
      }
    };
    const last = () => transports.at(-1) as FakeTransport;
    return { transports, reloads, said, advance, last };
  }

  it('says that the connection is lost, and tries after 0.5, 1, 2, 4 and then 4 s', () => {
    const s = setup();
    expect(s.said).toEqual(['The connection is lost. Trying again.']);
    for (const wait of [500, 1000, 2000, 4000, 4000]) {
      const tries = s.transports.length;
      s.advance(wait - 250);
      expect(s.transports).toHaveLength(tries);
      s.advance(250);
      expect(s.transports).toHaveLength(tries + 1);
      s.last().close();
    }
  });

  it('loads the page again as soon as a socket opens, once, and tries no more', () => {
    const s = setup();
    s.advance(500);
    s.last().open();
    expect(s.reloads).toHaveLength(1);
    s.advance(10_000);
    expect(s.transports).toHaveLength(1);
    expect(s.reloads).toHaveLength(1);
    expect(s.last().sent).toEqual([]);
  });

  it('gives a try that never opens up and goes on', () => {
    const s = setup();
    s.advance(500 + ANSWER_LATE_MS);
    expect(s.last().closes).toBe(1);
    s.advance(1000);
    expect(s.transports).toHaveLength(2);
  });

  it('gives up after 60 s', () => {
    const s = setup();
    for (let ms = 0; ms < 60_000; ms += 250) {
      s.advance(250);
      if (ms < 56_000) s.last()?.close();
    }
    expect(s.said.at(-1)).toBe(GIVEN_UP);
    expect(s.last().closes).toBeGreaterThan(0);
    const tries = s.transports.length;
    s.advance(10_000);
    expect(s.transports).toHaveLength(tries);
    expect(s.reloads).toEqual([]);
  });
});
