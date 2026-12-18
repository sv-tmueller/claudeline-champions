import { describe, expect, test } from 'vitest';
import { botsNames, formatReport, parseTrace } from './parse.ts';

// Trace lines in, rows out. Nothing here starts a browser. The builders below make lines in the
// format of Chromium 153.0.8010.12, which the first run of `npm run trace` on the default match
// printed; the test of the verbatim lines copies five of them as they were printed.

const NAMES = {
  bots: new Set(['segmentHitsBox', 'needsPlan', 'dodgeInto', 'hasStatus', 'think', 'orbUpInto']),
  ambiguous: new Set(['hasStatus', 'think']),
};

function bailout(name: string, offset: number, reason = 'wrong map', kind = 'deopt-eager', sfi = '0x1a2b'): string {
  return `[bailout (kind: ${kind}, reason: ${reason}): begin. deoptimizing 0x319301ac71a5 <JSFunction ${name} (sfi = ${sfi})>, 0x23b5010e40b9 <Code MAGLEV>, opt id 315, bytecode offset ${offset}, deopt exit 22, FP to SP delta 24, caller SP 0x7ffdc44c3ff0, pc 0x5d8a650904e7]`;
}
function marking(name: string, reason: string): string {
  return `[marking dependent code 0x23b501163f19 <Code MAGLEV> (0x3193011e9f1d <SharedFunctionInfo ${name}>) (opt id 208) for deoptimization, reason: ${reason}]`;
}
function compiled(name: string, target = 'MAGLEV', osr = false, sfi = '0x1a2b'): string {
  return `[completed compiling 0x319301ac71a5 <JSFunction ${name} (sfi = ${sfi})> (target ${target})${osr ? ' OSR' : ''} - took 0.003, 6.767, 0.019 ms]`;
}
function window(tick: number, phase = 'round', round = '1'): string {
  return `#window ${JSON.stringify({ tick, phase, round })}`;
}

describe('parseTrace', () => {
  test('a function that never recompiles stays open to the match end', () => {
    const report = parseTrace(
      [bailout('needsPlan', 94, 'out of bounds'), window(1289), window(1319), window(4289, 'matchEnd', '3')],
      NAMES,
    );
    expect(report.stints).toHaveLength(1);
    expect(report.stints[0]).toMatchObject({
      name: 'needsPlan',
      how: 'deopt',
      kind: 'deopt-eager',
      offset: 94,
      reason: 'out of bounds',
      dropTick: 1289,
      backTick: null,
      ticks: null,
    });
    expect(report.matchEnd).toBe(4289);
  });

  test('a compile after the drop line in the same window closes the stint with no ticks lost', () => {
    const report = parseTrace(
      [bailout('segmentHitsBox', 228), compiled('segmentHitsBox', 'TURBOFAN_JS'), window(239)],
      NAMES,
    );
    expect(report.stints[0]).toMatchObject({ dropTick: 239, backTick: 239, ticks: 0, backTarget: 'TURBOFAN_JS' });
  });

  test('a compile before the drop line in the same window is not its recompile', () => {
    const report = parseTrace([compiled('segmentHitsBox'), bailout('segmentHitsBox', 228), window(239)], NAMES);
    expect(report.stints[0]).toMatchObject({ dropTick: 239, backTick: null, ticks: null });
  });

  test('an OSR compile is not a recompile', () => {
    const report = parseTrace(
      [bailout('dodgeInto', 806), window(2519), compiled('dodgeInto', 'TURBOFAN_JS', true), window(2549)],
      NAMES,
    );
    expect(report.stints[0]).toMatchObject({ backTick: null });
  });

  test('a mark followed by a lazy bailout is one stint, dated at the mark with its reason', () => {
    const report = parseTrace(
      [
        marking('dodgeInto', 'dependent prototype chain changed'),
        window(9749),
        bailout('dodgeInto', 12, 'dependent code', 'deopt-lazy'),
        window(9779),
        compiled('dodgeInto'),
        window(9809),
      ],
      NAMES,
    );
    expect(report.stints).toHaveLength(1);
    expect(report.stints[0]).toMatchObject({
      how: 'marked',
      reason: 'dependent prototype chain changed',
      dropTick: 9749,
      backTick: 9809,
      ticks: 60,
      backTarget: 'MAGLEV',
    });
  });

  test('an eager bailout of a marked function does not join the stint: kind and offset come only from a lazy one', () => {
    // Chromium 153.0.8010.12 lines of one C3 run: the mark of hasStatus, then, windows later, an
    // eager wrong-map bailout of hasStatus at offset 2 (a drop of its own, not the mark's lazy deopt).
    const mark =
      '[marking dependent code 0x20f4011ce8f5 <Code MAGLEV> (0x1a28013c6e81 <SharedFunctionInfo hasStatus>) (opt id 464) for deoptimization, reason: dependent prototype chain changed]';
    const eager =
      '[bailout (kind: deopt-eager, reason: wrong map): begin. deoptimizing 0x1a280181cd05 <JSFunction hasStatus (sfi = 0x1a28013d9bd1)>, 0x20f40127db65 <Code TURBOFAN_JS>, opt id 848, bytecode offset 2, deopt exit 20, FP to SP delta 56, caller SP 0x7ffda592a5a8, pc 0x5bee6d9f3241]';
    const report = parseTrace([mark, window(9749), eager, window(9779)], NAMES);
    expect(report.stints).toHaveLength(1);
    expect(report.stints[0]?.how).toBe('marked');
    expect(report.stints[0]?.kind).toBeUndefined();
    expect(report.stints[0]?.offset).toBeUndefined();
  });

  test('a line takes the tick of the next marker, and lines after the last marker are kept apart', () => {
    const late = bailout('needsPlan', 94);
    const report = parseTrace(
      [bailout('dodgeInto', 806), window(29), bailout('hasStatus', 7), window(59), late],
      NAMES,
    );
    expect(report.stints.map((s) => [s.name, s.dropTick])).toEqual([
      ['dodgeInto', 29],
      ['hasStatus', 59],
    ]);
    expect(report.afterLastWindow).toEqual([late]);
  });

  test('names outside the bots set are ignored, and two sfi addresses with one name are one function', () => {
    const report = parseTrace(
      [
        bailout('stepSim', 5),
        marking('Vector3', 'x'),
        bailout('needsPlan', 94, 'out of bounds', 'deopt-eager', '0xaaaa'),
        bailout('needsPlan', 94, 'out of bounds', 'deopt-eager', '0xbbbb'),
        window(29),
        compiled('needsPlan', 'MAGLEV', false, '0xbbbb'),
        window(59),
      ],
      NAMES,
    );
    expect(report.stints).toHaveLength(1);
    expect(report.stints[0]).toMatchObject({ name: 'needsPlan', dropTick: 29, backTick: 59, ticks: 30 });
  });

  test('a name found outside the bots source is flagged ambiguous', () => {
    const report = parseTrace([bailout('hasStatus', 7), bailout('think', 3), bailout('dodgeInto', 806), window(29)], NAMES);
    expect(report.stints.map((s) => [s.name, s.ambiguous])).toEqual([
      ['hasStatus', true],
      ['think', true],
      ['dodgeInto', false],
    ]);
  });

  test('the warm-up end is the first round that begins after the warm-up ticks, and the match end the first matchEnd', () => {
    const report = parseTrace(
      [
        window(2069, 'round', '2'),
        window(2099, 'round', '2'),
        window(2129, 'round', '2'),
        window(2999, 'roundEnd', '2'),
        window(3029, 'round', '3'),
        window(3059, 'round', '3'),
        window(4289, 'matchEnd', '3'),
        window(4319, 'matchEnd', '3'),
      ],
      NAMES,
    );
    expect(report.warmUpEnd).toBe(3029);
    expect(report.matchEnd).toBe(4289);
    expect(report.roundStarts).toEqual([
      { round: '2', tick: 2069 },
      { round: '3', tick: 3029 },
    ]);
  });

  test('drops after the warm-up end are flagged, and the ends are null when no read gives them', () => {
    const report = parseTrace(
      [
        window(2069, 'round', '2'),
        bailout('dodgeInto', 806),
        window(2999, 'round', '2'),
        window(3029, 'round', '3'),
        bailout('needsPlan', 94),
        window(3059, 'round', '3'),
      ],
      NAMES,
    );
    expect(report.stints.map((s) => [s.name, s.afterWarmUp])).toEqual([
      ['dodgeInto', false],
      ['needsPlan', true],
    ]);
    const none = parseTrace([window(2069, 'round', '2')], NAMES);
    expect(none.warmUpEnd).toBeNull();
    expect(none.matchEnd).toBeNull();
  });
});

describe('parseTrace on lines as Chromium 153.0.8010.12 printed them', () => {
  test('reads a bailout, a mark, a lazy bailout with a reason in parentheses, a TurboFan compile and an OSR compile', () => {
    const lines = [
      '[bailout (kind: deopt-eager, reason: wrong map): begin. deoptimizing 0x319301ac71a5 <JSFunction segmentHitsBox (sfi = 0x3193011e9f1d)>, 0x23b5010e40b9 <Code MAGLEV>, opt id 315, bytecode offset 228, deopt exit 22, FP to SP delta 24, caller SP 0x7ffdc44c3ff0, pc 0x5d8a650904e7]',
      '[marking dependent code 0x23b501125df5 <Code TURBOFAN_JS> (0x3193011e9e5d <SharedFunctionInfo segmentClear>) (opt id 211) for deoptimization, reason: dependent field type constness changed]',
      '[bailout (kind: deopt-lazy, reason: (unknown)): begin. deoptimizing 0x319301d2401d <JSFunction projectObject (sfi = 0x319301aea861)>, 0x23b50117f679 <Code TURBOFAN_JS>, opt id 297, bytecode offset 673, deopt exit 162, FP to SP delta 128, caller SP 0x7ffdc44c4240, pc 0x5d8a650512f5]',
      '[completed compiling 0x31930180bf35 <JSFunction buildNavGrid (sfi = 0x31930139d551)> (target MAGLEV) OSR - took 0.000, 0.270, 0.010 ms]',
      '[completed compiling 0x31930180bea9 <JSFunction segmentClear (sfi = 0x3193011e9e5d)> (target TURBOFAN_JS) - took 0.003, 6.767, 0.019 ms]',
      window(239),
    ];
    const names = {
      bots: new Set(['segmentHitsBox', 'segmentClear', 'projectObject', 'buildNavGrid']),
      ambiguous: new Set<string>(),
    };
    const report = parseTrace(lines, names);
    expect(report.stints.map((s) => [s.name, s.how, s.kind, s.offset, s.reason, s.backTarget])).toEqual([
      ['segmentHitsBox', 'deopt', 'deopt-eager', 228, 'wrong map', undefined],
      ['segmentClear', 'marked', undefined, undefined, 'dependent field type constness changed', 'TURBOFAN_JS'],
      ['projectObject', 'deopt', 'deopt-lazy', 673, '(unknown)', undefined],
    ]);
    expect(report.stints[0]?.backTick).toBeNull();
    expect(report.stints[2]?.backTick).toBeNull();
  });
});

test('a numeric bots local cannot admit a sim drop', () => {
  const names = botsNames(['const sweep = Math.ceil(t * 60);'], ['function sweep() {}']);
  expect(names.bots.has('sweep')).toBe(false);
  expect(parseTrace([bailout('sweep', 882), window(29)], names).stints).toEqual([]);
});

describe('botsNames', () => {
  test('takes the function names of the bots sources, and marks the ones the others share', () => {
    const names = botsNames(
      [
        'export function decide(): void {}\nfunction needsPlan() {}\nexport const chooseCast = (a: number) => a;',
        'const hasStatus = function () {}; const BIG = 2; const bot = { think() {}, inspect() {} };',
      ],
      ['export function hasStatus() {}\nfunction stepSim() {}', 'class X { think() {} }'],
    );
    expect([...names.bots].sort()).toEqual(['chooseCast', 'decide', 'hasStatus', 'inspect', 'needsPlan', 'think']);
    expect([...names.ambiguous].sort()).toEqual(['hasStatus', 'think']);
  });
});

describe('formatReport', () => {
  test('prints one stint as one line under its function', () => {
    const report = parseTrace(
      [bailout('segmentHitsBox', 228), window(209), compiled('segmentHitsBox', 'TURBOFAN_JS'), window(239), window(4289, 'matchEnd', '3')],
      NAMES,
    );
    const text = formatReport(report);
    expect(text).toContain('segmentHitsBox\n  deopt-eager @228 wrong map: drop 209, back 239 in TURBOFAN_JS (30 ticks)\n');
  });

  test('prints an open stint to the match end, the legend, and the summary of drops after the warm-up', () => {
    const report = parseTrace(
      [
        window(2069, 'round', '2'),
        window(2999, 'round', '2'),
        window(3029, 'round', '3'),
        bailout('hasStatus', 7),
        window(3059, 'round', '3'),
        window(4289, 'matchEnd', '3'),
      ],
      NAMES,
    );
    const text = formatReport(report);
    expect(text).toContain('hasStatus*\n  deopt-eager @7 wrong map: drop 3059, open to the match end at 4289 (1230 ticks)\n');
    expect(text).toContain('"open" means no compile line');
    expect(text).toContain('Drops after the warm-up end 3029: hasStatus* @7 at 3059');
  });

  test('says none when no drop begins after the warm-up end', () => {
    const report = parseTrace([window(2069, 'round', '2'), bailout('dodgeInto', 806), window(2999, 'round', '2'), window(3029, 'round', '3')], NAMES);
    expect(formatReport(report)).toContain('Drops after the warm-up end 3029: none');
  });
});

test('shared drops stay separate and unknown owners stay visible', () => {
  const src = ['function hasStatus() {}'];
  const names = botsNames(src, src);
  const drop = (id: string) => bailout('hasStatus', 7, 'wrong map', 'deopt-eager', id);
  const report = parseTrace([
    window(2100), drop('0xaa') + ' http://localhost/packages/sim/src/status.ts',
    drop('0xbb') + ' http://localhost/packages/bots/src/casting.ts',
    drop('0xcc'), window(2129), compiled('hasStatus', 'MAGLEV', false, '0xbb'), window(2159),
  ], names);
  expect(report.stints.map(s => s.backTick)).toEqual([null, 2159, null]);
  const text = formatReport(report);
  for (const label of ['hasStatus [sim]', 'hasStatus [bots]', 'hasStatus*']) {
    expect(text).toContain(label + '\n');
    expect(text).toContain(label + ' @7 at 2129');
  }
  expect(text).toContain('hasStatus* = bots or sim');
});

test('a marked function with its script URL closes on a different SFI of the same package', () => {
  const sources = ['function hasStatus() {}'];
  const url = ' http://localhost/packages/sim/src/status.ts';
  const report = parseTrace([
    marking('hasStatus', 'dependent field type changed') + url, window(29),
    compiled('hasStatus') + url, window(59),
  ], botsNames(sources, sources));
  expect(report.stints).toMatchObject([{ owner: 'sim', backTick: 59 }]);
});

test('a shared bytecode size needs a unique package in this log', () => {
  const source = ['function hasStatus() {}'];
  const names = botsNames(source, source);
  const drop = bailout('hasStatus', 7) + ' bytecode size: 52';
  const sample = compiled('hasStatus', 'MAGLEV', false, '0xaa') + ' bytecode size: 52 http://localhost/packages/bots/src/casting.ts';
  const other = sample.replace('0xaa', '0xbb').replace('bots/src/casting', 'sim/src/status');
  expect(parseTrace([sample, drop, window(29)], names).stints[0]?.owner).toBe('bots');
  expect(parseTrace([sample, other, drop, window(29)], names).stints[0]?.ambiguous).toBe(true);
  expect(parseTrace([drop, window(29)], names).stints[0]?.ambiguous).toBe(true);
});

test('a script URL in the function descriptor identifies its SFI elsewhere in the log', () => {
  const sources = ['function hasStatus() {}'];
  const compile = compiled('hasStatus').replace(' (sfi', ' <http://localhost/packages/sim/src/status.ts> (sfi');
  const report = parseTrace([bailout('hasStatus', 7), window(29), compile, window(59)], botsNames(sources, sources));
  expect(report.stints).toMatchObject([{ owner: 'sim', backTick: 59 }]);
});

test('a marked drop with bytecode size survives missing or unique size evidence', () => {
  const source = ['function hasStatus() {}'];
  const names = botsNames(source, source);
  const mark = marking('hasStatus', 'dependent field type changed') + ' bytecode size: 52';
  const sample = compiled('hasStatus') + ' bytecode size: 52 http://localhost/packages/sim/src/status.ts';
  expect(parseTrace([mark, window(29)], names).stints).toMatchObject([{ ambiguous: true }]);
  expect(parseTrace([mark, window(29), sample, window(59)], names).stints)
    .toMatchObject([{ owner: 'sim', backTick: 59 }]);
});
