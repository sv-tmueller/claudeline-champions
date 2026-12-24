import { describe, expect, it } from 'vitest';
import {
  SETUPS,
  expectedRealistic,
  framesReason,
  inTurn,
  isSoftware,
  loadReason,
  median,
  p95,
  parseArgs,
  range,
  summary,
  table,
} from './realistic-benchmark.mjs';

const [classic, line, brimwick] = SETUPS as [(typeof SETUPS)[number], (typeof SETUPS)[number], (typeof SETUPS)[number]];

/** `count` frames that move `step` ticks each from tick 362. */
const run = (count: number, step = 1, first = 362) => Array.from({ length: count }, (_, i) => [16.7, 2, first + i * step, 40, 5000]);

describe('the percentiles', () => {
  it('take the middle and the nearest rank, whatever the order', () => {
    expect(median([9, 1, 5])).toBe(5);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(p95(Array.from({ length: 100 }, (_, i) => 100 - i))).toBe(95);
    expect(p95([3, 1, 2])).toBe(3);
  });

  it('summarise each column of the frames', () => {
    const frames = [
      [10, 1, 360, 40, 100],
      [30, 3, 365, 50, 300],
      [20, 2, 367, 45, 200],
    ];
    expect(summary(frames)).toEqual({
      firstTick: 360,
      lastTick: 367,
      frames: 3,
      interval: 20,
      intervalP95: 30,
      callback: 2,
      callbackP95: 3,
      drawCalls: 45,
      triangles: 200,
    });
  });
});

describe('the table', () => {
  it('gives each setup a column with the range of its runs', () => {
    const results = [
      { setup: 'classic', ms: 1200, champions: 'none' },
      { setup: 'classic', ms: 1000, champions: 'none' },
      { setup: 'default', ms: 7, champions: 'hargrim' },
    ];
    expect(table(results, [classic, line], [['Time, ms', (r: (typeof results)[number]) => r.ms], ['Loaded', (r: (typeof results)[number]) => r.champions]])).toBe(
      [
        '| | Classic | Realistic, default line-up |',
        '| --- | --- | --- |',
        '| Time, ms | 1,000 to 1,200 | 7 |',
        '| Loaded | none | hargrim |',
      ].join('\n'),
    );
    expect(range([1.04, 1], 1)).toBe('1.0');
  });

  it('starts every run at another setup', () => {
    expect([0, 1, 2].map((r) => inTurn(['a', 'b', 'c', 'd'], r).join(''))).toEqual(['abcd', 'bcda', 'cdab']);
  });
});

describe('what stops it', () => {
  it('knows the champions each setup makes realistic', () => {
    expect(expectedRealistic(classic)).toBe('');
    expect(expectedRealistic(line)).toBe('0:hargrim 1:quillon 2:lumeth 3:hargrim 4:quillon 5:lumeth');
    expect(expectedRealistic(brimwick)).toBe('0:brimwick 1:quillon 2:lumeth 3:hargrim 4:quillon 5:lumeth');
  });

  it('a champion that fell back, or one that should be classic and is not', () => {
    const good = { realistic: expectedRealistic(line), problems: [] };
    expect(loadReason(good, line)).toBeNull();
    expect(loadReason({ ...good, realistic: '1:quillon 2:lumeth 4:quillon 5:lumeth' }, line)).toMatch(/wrong champions are realistic/);
    expect(loadReason(good, classic)).toMatch(/wrong champions/);
  });

  it('a failed response or an error on the page', () => {
    const load = { realistic: '', problems: ['failed response: 404 /realistic/hargrim/hargrim.glb'] };
    expect(loadReason(load, classic)).toMatch(/404 \/realistic/);
  });

  it('a wrong tick window or a lost frame', () => {
    expect(framesReason(run(4), 4)).toBeNull();
    expect(framesReason(run(4, 5, 364), 4)).toBeNull();
    expect(framesReason(run(3), 4)).toMatch(/3 of 4 frames/);
    expect(framesReason(run(4, 1, 359), 4)).toMatch(/starts at 359/);
    expect(framesReason(run(4, 1, 365), 4)).toMatch(/starts at 365/);
    expect(framesReason(run(4, 6), 4)).toMatch(/jumps from 362 to 368/);
    expect(framesReason(run(4, -1, 364), 4)).toMatch(/jumps/);
    expect(framesReason(run(4, 0), 4)).toMatch(/does not advance/);
    // The match stops stepping while frames go on, as behind the menu.
    const paused = run(20).map((frame) => [frame[0]!, frame[1]!, Math.min(frame[2]!, 370), frame[3]!, frame[4]!]);
    expect(framesReason(paused, 20)).toMatch(/fell behind: 8 ticks in 19 frames/);
    expect(framesReason(run(4).map((frame) => [0, ...frame.slice(1)]), 4)).toMatch(/no time between/);
    // Slow frames step 5 ticks at most, whatever their interval.
    expect(framesReason(run(20, 5).map((frame) => [200, ...frame.slice(1)]), 20)).toBeNull();
    expect(framesReason([...run(3), [16.7, 2, 365, 0, 0]], 4)).toMatch(/drew nothing/);
  });

  it('knows a software renderer by its name', () => {
    expect(isSoftware('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)')).toBe(true);
    expect(isSoftware('Mesa llvmpipe (LLVM 15.0.7, 256 bits)')).toBe(true);
    expect(isSoftware('ANGLE (Apple, ANGLE Metal Renderer: Apple M5 Pro, Unspecified Version)')).toBe(false);
  });

  it('an option it does not know', () => {
    expect(parseArgs(['--headed', '--frames', '30', '--only', 'wrenna'])).toMatchObject({ headed: true, frames: 30, only: 'wrenna' });
    expect(() => parseArgs(['--only', 'nine'])).toThrow(/unknown setup/);
    expect(() => parseArgs(['--frames', '1'])).toThrow(/--frames/);
    expect(() => parseArgs(['--frames'])).toThrow(/needs a value/);
    expect(() => parseArgs(['--fast', 'yes'])).toThrow(/unknown argument/);
  });
});
