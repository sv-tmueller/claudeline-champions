import {
  WARMUP_TICKS,
  createMatch,
  createTeamSight,
  hasLineOfSight,
  parseArenaDef,
  step,
  type ArenaDef,
  type GameState,
  type Point,
} from '@claudeline/sim';
import { describe, expect, it } from 'vitest';
import meridianJson from '../../../data/arenas/meridian.json';
import arena01Json from '../../../data/test-arenas/arena01.json';
import arena03Json from '../../../data/test-arenas/arena03.json';
import { FLOOR_DARK, FLOOR_LIT, createFloorOverlay } from './floor-overlay';
import { PLAYERS, place } from './fog-scene';

/*
 * The refresh of the unseen floor allocates nothing (fog of war F4, design section 8): it writes its bytes, 2400 on
 * the small arenas and 4704 on the large ones, in place, calling the sim's allocation-free `lineOfSight` up to three
 * times each, and the frame path of a fog-on match is
 * held to a few hundred bytes a window by the heap probe. The measure is the block of vision-allocation.test.ts in
 * the sim: the heap a block of refreshes grows by, above the heap an empty block grows by, the median of many
 * blocks, settled until one round reads under the limit. One boxed double a cell is 16 B times 2400 cells, so a
 * refresh that boxed one would read 38 400 B a refresh. It runs on arena01 and arena03, the arenas of the sim's
 * test, and on The Meridian, which has the most blocks. The first two have the rectangles and the circles whose sweeps box a double in `hasLineOfSight`; the control, the
 * same fill with `hasLineOfSight` (about 128 B a call on arena01), reads far above the limit, so the measure is
 * not vacuous.
 *
 * Like the other allocation tests it gates on a native runner (a GitHub-hosted x86 job or an Apple silicon
 * host): under emulation V8 does not optimise the code within the measured window.
 */

/** A quarter of a byte a refresh over the block, and the harness reads up to 80 B a block by itself. */
const BLOCK_LIMIT_BYTES = 250;
const REFRESHES = 20;
/** A fill with `hasLineOfSight` is about 600 KB, so one a block stays under a scavenge, which would pull the median below 0. */
const CONTROL_FILLS = 1;
const WINDOW = 100;
const WARM_UP = 400;
const ROUNDS = 3;
const SETTLE_ROUNDS = 12;

const deltas = new Float64Array(WINDOW);
const bases = new Float64Array(WINDOW);
const sorted = new Float64Array(WINDOW);

function median(values: Float64Array): number {
  sorted.set(values);
  sorted.sort();
  return ((sorted[Math.floor((WINDOW - 1) / 2)] ?? 0) + (sorted[Math.floor(WINDOW / 2)] ?? 0)) / 2;
}

function heap(): number {
  return process.memoryUsage().heapUsed;
}

/** The signed bytes a block of `calls` calls of `body` reads above an empty block; see vision-allocation.test.ts in the sim. */
function measure(body: () => void, settle: boolean, calls: number): number {
  for (let i = 0; i < WARM_UP; i++) body();
  let best = Infinity;
  const rounds = settle ? SETTLE_ROUNDS : ROUNDS;
  for (let round = 0; round < rounds; round++) {
    for (let i = 0; i < WINDOW; i++) {
      const emptyBefore = heap();
      bases[i] = heap() - emptyBefore;
      const before = heap();
      for (let c = 0; c < calls; c++) body();
      deltas[i] = heap() - before;
    }
    const bytes = median(deltas) - median(bases);
    if (Math.abs(bytes) < Math.abs(best)) best = bytes;
    if (settle && Math.abs(best) < BLOCK_LIMIT_BYTES) break;
  }
  return best;
}

/** A 2v2 in its round phase on `arena`, team A on the west side with a view of the middle and an enemy on the east. */
function roundState(arena: ArenaDef): GameState {
  const state = createMatch({ teamSize: 2, roundsToWin: 3, players: [...PLAYERS] }, arena, 1);
  for (let i = 0; i < WARMUP_TICKS; i++) step(state, []);
  if (state.match?.phase !== 'round') throw new Error('the scene is not in its round phase');
  place(state, 0, -11, 2);
  place(state, 1, -6.5, -3);
  place(state, 2, 11, -2);
  place(state, 3, 6.5, 3);
  return state;
}

describe('floor overlay allocation', () => {
  for (const [name, json] of [
    ['arena01', arena01Json],
    ['arena03', arena03Json],
    ['meridian', meridianJson],
  ] as const) {
    it(`reads under the limit for a refresh of every cell on ${name}`, () => {
      const state = roundState(parseArenaDef(json));
      const overlay = createFloorOverlay(state.arena);
      const fog = { team: 'A' as const, sight: createTeamSight() };
      fog.sight.fog = true;
      // Every call is a refresh: the tick is a multiple of the cadence.
      const body = (): void => {
        state.tick += 3 - (state.tick % 3);
        overlay.update(state, fog);
      };
      const bytes = measure(body, true, REFRESHES);
      let lit = 0;
      let dark = 0;
      // Half-metre cells over the whole floor, so the large arena is measured at its own size.
      expect(overlay.bytes.length, `${name}: cells`).toBe(4 * state.arena.size.width * state.arena.size.height);
      for (const byte of overlay.bytes) {
        if (byte === FLOOR_LIT) lit++;
        else if (byte === FLOOR_DARK) dark++;
      }
      expect(lit, `${name}: the scene has lit cells`).toBeGreaterThan(0);
      expect(dark, `${name}: and dark ones`).toBeGreaterThan(0);
      expect(overlay.refreshes, `${name}: every call refreshed`).toBeGreaterThan(WARM_UP);
      expect(
        Math.abs(bytes),
        `${name}: bytes a block of ${REFRESHES} refreshes reads above an empty block (${bytes} read)`,
      ).toBeLessThan(BLOCK_LIMIT_BYTES);
    });
  }

  it('measures an allocation: the same fill with the sim hasLineOfSight reads far over the limit on arena01', () => {
    const state = roundState(parseArenaDef(arena01Json));
    const out = new Uint8Array(2400);
    const cell: Point = { x: 0, y: 0 };
    const body = (): void => {
      let at = 0;
      for (let row = 0; row < 40; row++) {
        cell.y = -10 + (row + 0.5) * 0.5;
        for (let col = 0; col < 60; col++) {
          cell.x = -15 + (col + 0.5) * 0.5;
          let lit = false;
          for (const ally of state.champions) {
            if (ally.team === 'A' && ally.alive && hasLineOfSight(state, ally, cell)) {
              lit = true;
              break;
            }
          }
          out[at++] = lit ? FLOOR_LIT : FLOOR_DARK;
        }
      }
    };
    const bytes = measure(body, false, CONTROL_FILLS);
    expect(out.some((byte) => byte === FLOOR_LIT)).toBe(true);
    expect(bytes, `bytes a block of ${CONTROL_FILLS} fill with hasLineOfSight reads`).toBeGreaterThan(BLOCK_LIMIT_BYTES);
  });
});
