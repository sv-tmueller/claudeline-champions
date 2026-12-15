import { expect, test, type Page } from '@playwright/test';
import { PROBE_VIEWPORT } from './heap-probe';
import { orFail, watchProblems } from './support';

// The aim and range preview (docs/superpowers/specs/2026-12-07-aim-preview-and-icons-design.md, row V3,
// option 1 of section 6), in a browser: holding a cast key starts the cast, and the preview of that ability
// is drawn on the floor for the ticks of its windup. The hook is `data-preview`, the number of shapes drawn
// (0 when none). The sandbox scene of combat.spec.ts is the arena: champion 0 is Hargrim, whose M1 is an arc
// with a windup of 9 ticks (one wedge) and whose E is a bolt with a windup of 18 (one lane), and nobody is
// hurt, so the casts repeat. The units behind it are preview.test.ts (the plan of a cast, the red and the
// clear teleport marker on the real sim), preview-views.test.ts and preview-plan.test.ts.
//
// Every wait is a tick budget read from the canvas hooks, as in fuse.spec.ts.

// Playwright's clock fires a frame every 16 ms of fake time and the sim ticks every 16.67 ms, so a frame of
// 17 ms runs about one tick (combat.spec.ts).
const FRAME_MS = 17;
const PAUSE_AT_MS = 60_000;
const WARMUP_BUDGET_TICKS = 200;
const SCREENSHOT_VIEWPORT = { width: 1280, height: 720 };
// The windups of Hargrim's M1 and E, in ticks (data/kits/hargrim.json), and the slack a frame needs.
const M1_WINDUP_TICKS = 9;
const E_WINDUP_TICKS = 18;
const SLACK_TICKS = 4;
// A pixel east of the centre of the 1280x720 picture: the aim, so a lane or a wedge has a direction.
const AIM_PIXEL = { x: 900, y: 300 };
// Ten frames at 1280x720 plus about 200 at 320x180 and the page load: 5.2 and 5.9 s alone and 10.7 s on the runner (the
// first case, job 152065770376). The 60 s timeout was more than twice that, but not on a loaded host: beside two other
// `npm run e2e` loops (three workers each) on a six-core Linux host (load average 33 to 62) the first case read 19.0 to
// 30.6 s in 10 runs of the full suite and the second 20.0 to 47.8 s in 11; alone in one worker beside them they read
// 22.4 to 31.6 s, 25.5 to 37.9 s with the new timeout, and 66 s in a run beside more test processes (load average 38 to
// 48, #451). The timeout is 180 s: more than twice 66 s (132 s), and no reading is past half of it (90 s).
const TEST_TIMEOUT_MS = 180_000;

interface Hooks {
  tick: number;
  phase: string;
  /** `data-preview`: the shapes the aim preview draws. */
  preview: number;
  /** The text of the hook, so a missing one is not read as 0. */
  previewText: string | null;
}

async function readHooks(page: Page): Promise<Hooks> {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) throw new Error('no canvas');
    const d = canvas.dataset;
    return {
      tick: Number(d['tick']),
      phase: d['phase'] ?? '',
      preview: Number(d['preview']),
      previewText: d['preview'] ?? null,
    };
  });
}

/** Runs one frame at a time until `done` holds, and fails if the sim passes the tick budget. */
async function runUntil(page: Page, label: string, budgetTicks: number, done: (hooks: Hooks) => boolean): Promise<Hooks> {
  let hooks = await readHooks(page);
  const start = hooks.tick;
  for (;;) {
    if (done(hooks)) return hooks;
    expect(hooks.tick - start, `${label}: not reached within ${budgetTicks} ticks`).toBeLessThanOrEqual(budgetTicks);
    await page.clock.runFor(FRAME_MS);
    hooks = await readHooks(page);
  }
}

test('holding a cast key draws the preview of that ability for the ticks of its windup', async ({ page }, testInfo) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);

  try {
    // 1. A paused clock and the sandbox, as in fuse.spec.ts; the warmup runs at the small viewport.
    await page.clock.install({ time: 0 });
    await page.goto('/?scene=sandbox&zoom=1');
    await orFail(page.waitForSelector('canvas[data-arena][data-tick]'), failed);
    await page.clock.pauseAt(PAUSE_AT_MS);
    await page.setViewportSize(PROBE_VIEWPORT);
    await page.clock.runFor(200 * FRAME_MS);
    await runUntil(page, 'the round phase', WARMUP_BUDGET_TICKS, (h) => h.phase === 'round');
    await page.setViewportSize(SCREENSHOT_VIEWPORT);
    await page.mouse.move(AIM_PIXEL.x, AIM_PIXEL.y);
    await page.clock.runFor(FRAME_MS);

    // 2. No cast, no preview: the hook exists and reads 0.
    let hooks = await readHooks(page);
    expect(hooks.previewText, 'the hook is written from the first frame').toBe('0');

    // 3. M1 held: the cast starts, and its arc is one wedge for the nine ticks of the windup.
    await page.mouse.down();
    hooks = await runUntil(page, 'the M1 preview', SLACK_TICKS, (h) => h.preview > 0);
    expect(hooks.preview, 'the arc of M1 is one wedge').toBe(1);
    await page.screenshot({ path: testInfo.outputPath('preview.png') });
    await page.mouse.up();
    hooks = await runUntil(page, 'the end of the M1 windup', M1_WINDUP_TICKS + SLACK_TICKS, (h) => h.preview === 0);
    expect(hooks.preview, 'the preview goes with the windup').toBe(0);

    // 4. E held: the bolt is one lane, for the eighteen ticks of its longer windup.
    await page.keyboard.down('KeyE');
    hooks = await runUntil(page, 'the E preview', SLACK_TICKS, (h) => h.preview > 0);
    expect(hooks.preview, 'the bolt of E is one lane').toBe(1);
    const drawnAt = hooks.tick;
    await page.keyboard.up('KeyE');
    hooks = await runUntil(page, 'the end of the E windup', E_WINDUP_TICKS + SLACK_TICKS, (h) => h.preview === 0);
    expect(hooks.tick - drawnAt, 'E winds up longer than M1').toBeGreaterThan(M1_WINDUP_TICKS);
  } finally {
    expect(problems).toEqual([]);
  }
});

/** `data-ready` and `data-windup` of the HUD box of a slot: whether the slot can be cast, and whether its cast is winding up. */
async function readSlot(page: Page, slot: string): Promise<{ ready: string | null; windup: string | null }> {
  return page.evaluate((name) => {
    const box = document.querySelector(`[data-slot="${name}"]`);
    return { ready: box?.getAttribute('data-ready') ?? null, windup: box?.getAttribute('data-windup') ?? null };
  }, slot);
}

// The preview key (#436, V4): while V is held the slot keys and the mouse buttons cast nothing, and the slot the sim would
// try first is previewed in a ready slot's own look; letting go of V with the slot held casts it.
test('holding V previews the slot held and casts nothing, and letting go of V casts it', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);

  try {
    await page.clock.install({ time: 0 });
    await page.goto('/?scene=sandbox&zoom=1');
    await orFail(page.waitForSelector('canvas[data-arena][data-tick]'), failed);
    await page.clock.pauseAt(PAUSE_AT_MS);
    await page.setViewportSize(PROBE_VIEWPORT);
    await page.clock.runFor(200 * FRAME_MS);
    await runUntil(page, 'the round phase', WARMUP_BUDGET_TICKS, (h) => h.phase === 'round');
    await page.setViewportSize(SCREENSHOT_VIEWPORT);
    await page.mouse.move(AIM_PIXEL.x, AIM_PIXEL.y);
    await page.clock.runFor(FRAME_MS);
    expect((await readHooks(page)).preview, 'no preview before any key').toBe(0);

    // V alone previews nothing; V with E previews the bolt, one lane, at once and for as long as both are held.
    await page.keyboard.down('KeyV');
    await page.clock.runFor(2 * FRAME_MS);
    expect((await readHooks(page)).preview, 'V alone previews no slot').toBe(0);
    await page.keyboard.down('KeyE');
    let hooks = await runUntil(page, 'the E preview under V', SLACK_TICKS, (h) => h.preview > 0);
    expect(hooks.preview, 'the bolt of E is one lane').toBe(1);
    // Longer than the windup of E and its recast: had E cast, the preview would end with the windup.
    await page.clock.runFor((E_WINDUP_TICKS + SLACK_TICKS) * FRAME_MS);
    hooks = await readHooks(page);
    expect(hooks.preview, 'the preview stays while the keys are held').toBe(1);
    expect(await readSlot(page, 'E'), 'E never cast: it is ready and not winding up').toEqual({ ready: 'true', windup: 'false' });

    // The mouse buttons do not cast either: M1 (the arc, a wedge) is tried after E, so E stays the previewed slot.
    await page.mouse.down();
    await page.clock.runFor(2 * FRAME_MS);
    expect(await readSlot(page, 'M1'), 'M1 never cast under V').toEqual({ ready: 'true', windup: 'false' });
    expect((await readHooks(page)).preview).toBe(1);
    await page.mouse.up();

    // E let go: V still held, no slot, no preview. E again, then V let go: E casts, and its windup is the preview.
    await page.keyboard.up('KeyE');
    hooks = await runUntil(page, 'no slot previewed', SLACK_TICKS, (h) => h.preview === 0);
    expect(hooks.preview).toBe(0);
    await page.keyboard.down('KeyE');
    await runUntil(page, 'the E preview again', SLACK_TICKS, (h) => h.preview > 0);
    await page.keyboard.up('KeyV');
    await page.clock.runFor(2 * FRAME_MS);
    expect((await readSlot(page, 'E')).ready, 'E cast once V was let go').toBe('false');
    await page.keyboard.up('KeyE');
  } finally {
    expect(problems).toEqual([]);
  }
});
