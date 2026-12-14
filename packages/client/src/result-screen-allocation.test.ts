import type { MatchPhase } from '@claudeline/sim';
import { describe, expect, it } from 'vitest';
import { ResultScreen, type ResultState } from './result-screen';
import { fake } from './test-fake';

/*
 * The gate of `ResultScreen.update` (#391). The sandbox probe of e2e/combat.spec.ts gated a
 * template string built on every `update` call until #378 moved its statistic, and then no probe
 * did: the mutation adds 128 to 448 B a window there, which the browser's windows cannot tell
 * from the 192 to 552 B a window of the hook's own `frameMany` (see docs/architecture/testing.md).
 * `update` needs nothing of a browser, only three handles that take writes, so Node measures it
 * directly: the figure is the median over WINDOWS of the `heapUsed` delta around CALLS steady
 * calls, per call. The median is not moved by the one window a scavenge shrinks or a compile
 * inflates.
 *
 * The limit is bytes per call. A clean `update` reads 0: the empty pair (`process.memoryUsage()`
 * allocates by itself) is 144 to 256 B over 1000 calls, 0.3 B a call. The template string of the
 * mutation reads 24 B a call (Node 22.24 and 24.22). The control builds that string in the test
 * itself, in the same loop, and must read over the limit: it is the proof that the measurement
 * sees a string made per call and that V8 does not fold it away.
 */
const LIMIT_BYTES_PER_CALL = 4;

const CALLS = 1000;
const WINDOWS = 15;
const WARM_UP_CALLS = 30000;

type Update = (state: ResultState) => void;

const deltas = new Float64Array(WINDOWS);
const sorted = new Float64Array(WINDOWS);

function heap(): number {
  return process.memoryUsage().heapUsed;
}

/** The median bytes per call over the windows, after a warm-up through the same loop. */
function bytesPerCall(update: Update, state: ResultState): number {
  for (let i = 0; i < WARM_UP_CALLS; i++) update(state);
  for (let w = 0; w < WINDOWS; w++) {
    const before = heap();
    for (let i = 0; i < CALLS; i++) update(state);
    deltas[w] = heap() - before;
  }
  sorted.set(deltas);
  sorted.sort();
  return (sorted[Math.floor(WINDOWS / 2)] ?? 0) / CALLS;
}

function stateAt(phase: MatchPhase): ResultState {
  return { match: { phase, phaseTicks: 0, round: 3, roundsToWin: 3, score: { A: 3, B: 1 }, ring: null } };
}

describe('the result screen allocation', () => {
  it.each(['matchEnd', 'round'] as const)('allocates nothing per steady update in the %s phase', (phase) => {
    const elements = { panel: fake(), title: fake(), score: fake() };
    const screen = new ResultScreen(elements, 'A', 3);
    const state = stateAt(phase);
    screen.update(state);
    const writes = elements.panel.log.length + elements.title.log.length + elements.score.log.length;

    const figure = bytesPerCall((s) => screen.update(s), state);

    expect(figure, `bytes per ${phase} update (limit ${LIMIT_BYTES_PER_CALL})`).toBeLessThan(LIMIT_BYTES_PER_CALL);
    // The measured calls were steady ones: they wrote nothing, and `matchEnd` showed the panel.
    expect(elements.panel.log.length + elements.title.log.length + elements.score.log.length).toBe(writes);
    expect(elements.panel.log).toEqual(phase === 'matchEnd' ? ['data-visible=true'] : []);
  });

  it('reads a template string made on every call over the limit (the control)', () => {
    const elements = { panel: fake(), title: fake(), score: fake() };
    const screen = new ResultScreen(elements, 'A', 3);
    const state = stateAt('matchEnd');
    // The mutation of #378, in the control: a string per call, kept reachable so that the compiler
    // cannot drop it, from a value it cannot know.
    const sink = globalThis as unknown as { __r?: unknown };
    const figure = bytesPerCall((s) => {
      sink.__r = `r${s.match?.round}`;
      screen.update(s);
    }, state);
    delete sink.__r;

    expect(figure, 'bytes per call of the control').toBeGreaterThan(LIMIT_BYTES_PER_CALL);
  });
});
