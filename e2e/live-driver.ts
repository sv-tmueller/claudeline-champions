import type { Page } from '@playwright/test';
import { runMarkedWindow, runWindow } from './heap-probe';

// The driving of the live heap-probe scene, shared by the two specs that play it: live-probe.spec.ts (the fog
// off) and fog.spec.ts (the fog on). Both play the same match to the same ticks, so the fog-on figures are read
// on the match whose limits were set with the fog off. Not a spec, so Playwright does not collect it, like
// support.ts and heap-probe.ts.

/** What the driver reads of a read of the hooks: the phase and the round, both the sim's own text. */
export interface PhaseRead {
  phase: string;
  round: string;
}

// The keys of the windows of a round, in turn: the first walks north and east off
// the spawn line, the rest alternate A and D at y of about 3.9 m, west of the
// block of the arena (x = -8). Hargrim's M1 windup is `slowed`, so the walk goes on
// under the cast.
const WALK = [['KeyW', 'KeyD'], ['KeyA'], ['KeyD']] as const;

// The pointer, in CSS pixels of the 320x180 probe viewport. One of these two pixels
// is set before every window, alternating, so the human's aim changes between windows
// and `main.ts:sampleAim` samples a pointer that moved. They are derived like the
// ground points of walk.spec.ts, 'faces the mouse cursor' (the client's own raycast,
// fitted camera of arena01 at 320x180: project the ground point, round the pixel,
// cast it back):
//   (63, 39) -> ground (-14.05, 9.02) m, north-west, sin facing > 0
//   (45, 97) -> ground (-13.98, -1.04) m, south-west, sin facing < 0
// Both lie west of the walk (x from -11 to -8, y of about 3.9 m), 4 to 6 m to the
// side of the human, so |sin f0| stays over 0.5 and Hargrim's M1 arc points away from
// the enemies, which come from the east. `side` is the sign of sin f0 that a window
// started with the point must end with.
export const POINTERS = [
  { x: 63, y: 39, side: 1 },
  { x: 45, y: 97, side: -1 },
] as const;
export type PointerPoint = (typeof POINTERS)[number];

/**
 * Drives the windows. A window that starts in the warmup, the round end or the
 * match end walks nowhere, since the human is locked or dead. A release and the
 * next press are dispatched in the page before the call returns, so the window
 * that follows samples them. The walk starts again with every round.
 */
export function createDriver(page: Page) {
  let held: readonly string[] = [];
  let round = '';
  let roundWindows = 0;
  let windows = 0;
  let pointer: PointerPoint = POINTERS[0];
  async function press(hooks: PhaseRead): Promise<void> {
    // The pointer moves first, in the page, as the keys do: the dispatch runs the
    // client's window listener before the call returns, so the window that follows
    // samples it. The real mouse is walk.spec.ts's.
    pointer = POINTERS[windows++ % POINTERS.length] as PointerPoint;
    await page.evaluate(({ x, y }) => {
      window.dispatchEvent(new MouseEvent('mousemove', { clientX: x, clientY: y }));
    }, pointer);
    if (hooks.round !== round) {
      round = hooks.round;
      roundWindows = 0;
    }
    let keys: readonly string[] = [];
    if (hooks.phase === 'round') {
      const index = roundWindows++;
      keys = index === 0 ? (WALK[0] as readonly string[]) : (WALK[1 + ((index - 1) % 2)] as readonly string[]);
    }
    for (const key of held) if (!keys.includes(key)) await page.keyboard.up(key);
    for (const key of keys) if (!held.includes(key)) await page.keyboard.down(key);
    held = keys;
  }
  return {
    /** The pointer point set before the latest window. */
    get pointer(): PointerPoint {
      return pointer;
    },
    /** One window with no profiler, from a read. */
    async run(hooks: PhaseRead): Promise<void> {
      await press(hooks);
      await runWindow(page);
    },
    /** One window between its two markers, inside the profiler session that the caller started, from a read. */
    async measure(hooks: PhaseRead): Promise<void> {
      await press(hooks);
      await runMarkedWindow(page);
    },
  };
}
