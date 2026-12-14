import { describe, expect, it } from 'vitest';
import { DEV_LAUNCH_KEYS, MAX_TIME_SCALE, readDevLaunch } from './dev-launch';

describe('readDevLaunch', () => {
  it('reads no time scale as 1', () => {
    expect(readDevLaunch('')).toEqual({ timeScale: 1, fog: true });
    expect(readDevLaunch('?champion=quillon')).toEqual({ timeScale: 1, fog: true });
  });

  it('reads an integer from 1 to the maximum', () => {
    expect(readDevLaunch('?timescale=1').timeScale).toBe(1);
    expect(readDevLaunch('?timescale=100').timeScale).toBe(100);
    expect(readDevLaunch('timescale=7').timeScale).toBe(7);
    expect(readDevLaunch(`?timescale=${MAX_TIME_SCALE}`).timeScale).toBe(MAX_TIME_SCALE);
    expect(MAX_TIME_SCALE).toBe(200);
  });

  it('reads anything else as 1', () => {
    for (const bad of ['0', '-3', '1.5', '100.0', 'abc', '', '1e2', '0x10', ' 5', '201', '99999']) {
      expect(readDevLaunch(`?timescale=${bad}`).timeScale, bad).toBe(1);
    }
  });

  it('reads the scale next to the other launch parameters', () => {
    expect(readDevLaunch('?scene=sandbox&timescale=100&champion=quillon').timeScale).toBe(100);
  });
});

describe('readDevLaunch, the fog', () => {
  it('plays with the fog unless the address says fog=off', () => {
    expect(readDevLaunch('').fog).toBe(true);
    expect(readDevLaunch('?fog=off').fog).toBe(false);
    expect(readDevLaunch('?scene=sandbox&fog=off&zoom=1').fog).toBe(false);
  });

  it('reads any other value of fog as the fog on, like a missing one', () => {
    for (const other of ['on', 'OFF', 'Off', '0', 'false', '', 'off ']) {
      expect(readDevLaunch(`?fog=${other}`).fog, other).toBe(true);
    }
  });
});

describe('DEV_LAUNCH_KEYS', () => {
  it('lists the two dev-only keys that start a match without the select', () => {
    expect(DEV_LAUNCH_KEYS).toEqual(['scene', 'timescale']);
  });
});
