import { describe, expect, it } from 'vitest';
import { ringPaths } from './parts';

/** How many marks a path holds: one move for each. */
const marks = (path: string) => path.split('M').length - 1;

describe('ringPaths', () => {
  it('closes a whole ring, without ends and with every mark once', () => {
    const ring = ringPaths(290, 0, 360);
    expect(ring.ends).toBe('');
    expect(marks(ring.long)).toBe(36);
    expect(marks(ring.mid)).toBe(36);
  });

  it('closes an open piece with two ends', () => {
    const ring = ringPaths(290, 9, 351);
    expect(marks(ring.ends)).toBe(2);
    expect(marks(ring.long)).toBe(35);
    expect(marks(ring.mid)).toBe(34);
  });

  it('runs a piece over the top', () => {
    const ring = ringPaths(290, -30, 30);
    expect(marks(ring.long)).toBe(7);
    expect(Object.values(ring).join('')).not.toContain('NaN');
  });
});
