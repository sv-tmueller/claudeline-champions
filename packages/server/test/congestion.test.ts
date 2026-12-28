import { describe, expect, it } from 'vitest';
import { CONGESTION_CLOSE_TICKS } from '../src/room';
import { Harness } from './loopback';
import type { TestClient } from './loopback';

// Backpressure (online design section 8): the router tells the Room when a socket's send buffer
// is over the limit (`Room.congested`). While a client is congested the Room skips its snapshots
// and keeps its event batches for the next snapshot it gets, and a client with more than 120
// ticks pending is closed like a disconnect.

/** A 2v2 on the default settings with one human, whose match is running. */
function playing(): { harness: Harness; human: TestClient } {
  const harness = new Harness({ entropy: 3, roundsToWin: 1 });
  const human = harness.client();
  human.create('Ada');
  harness.flush();
  human.send({ t: 'ready', ready: true });
  harness.flush();
  expect(harness.room.phase).toBe('match');
  return { harness, human };
}

function frames(harness: Harness, n: number): void {
  for (let i = 0; i < n; i++) harness.frame();
}

describe('Room.congested', () => {
  it('skips the snapshots of a congested client and sends the batches it missed with the next one', () => {
    const { harness, human } = playing();
    frames(harness, 200);
    const before = human.of('snapshot').length;

    harness.room.congested(human.conn, true);
    frames(harness, 90);
    expect(human.of('snapshot')).toHaveLength(before);
    expect(human.closed).toBe(false);

    harness.room.congested(human.conn, false);
    frames(harness, 12);
    expect(human.of('snapshot').length).toBeGreaterThan(before);

    // Every tick that had events is in the batches once and in order, the skipped ones included,
    // and the state rebuilt from the snapshot after the gap has the checksum of what the team may have.
    const last = human.of('snapshot').at(-1)?.tick ?? 0;
    const ticks = [...harness.observed.shownEvents.A.keys()].filter((t) => t <= last).sort((a, b) => a - b);
    expect(human.batches.map((b) => b.tick)).toEqual(ticks);
    for (const { tick, checksum } of human.rebuilt) expect(checksum).toBe(harness.observed.shown.A.get(tick));
  });

  it('closes a client that stays congested for more than 120 ticks, and the match plays on', () => {
    const { harness, human } = playing();
    frames(harness, 30);
    harness.room.congested(human.conn, true);
    frames(harness, CONGESTION_CLOSE_TICKS - 12);
    expect(human.closed).toBe(false);

    frames(harness, 24);
    expect(human.closed).toBe(true);
    expect(harness.room.phase).toBe('match');
    expect(harness.emptied).toBe(0);
  });

  it('does nothing for a client that was never congested, or a connection it does not know', () => {
    const { harness, human } = playing();
    harness.room.congested(999, true);
    frames(harness, 300);
    expect(human.closed).toBe(false);
    expect(human.of('snapshot').length).toBeGreaterThan(90);
  });
});
