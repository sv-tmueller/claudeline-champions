import { describe, expect, it } from 'vitest';
import { SNAPSHOT_LATE_MS, createLinkWatch } from './link-watch';

describe('the watch over the match connection', () => {
  it('counts the match as lost once nothing was heard for 4 s', () => {
    expect(SNAPSHOT_LATE_MS).toBe(4000);
    const watch = createLinkWatch(1000);
    expect(watch.lost(1000 + SNAPSHOT_LATE_MS - 1)).toBe(false);
    expect(watch.lost(1000 + SNAPSHOT_LATE_MS)).toBe(true);
    watch.heard(3000);
    expect(watch.lost(3000 + SNAPSHOT_LATE_MS - 1)).toBe(false);
    expect(watch.lost(3000 + SNAPSHOT_LATE_MS)).toBe(true);
  });

  it('counts it as lost at once when the socket closes, whatever was heard', () => {
    const watch = createLinkWatch(1000);
    watch.closed();
    watch.heard(1001);
    expect(watch.lost(1001)).toBe(true);
  });
});
