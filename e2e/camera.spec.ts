import { expect, test, type Page } from '@playwright/test';
import { countPixels, orFail, waitForPhase, watchProblems, type Problems } from './support';

// The camera that follows the local champion (client.md, Camera; spec section 5, amended 2026-12-07).
// The launch has no `zoom`, so the match starts at the start zoom, 0.2. The hooks are `data-zoom`, the
// session zoom, and `data-view`: `follow` while the camera is on the champion, `arena` while it shows the
// whole arena (zoom 1, or the champion is dead). The pictures are `camera.png`, the zoomed-in match, and
// the facing of the champion, which turns toward the ground under the pointer: a pixel 160 px from the
// screen centre is ground about 2 m from her on the close view, whichever way she has walked, and about
// 5 m from the arena centre on the whole-arena view, so the facing tells the cameras apart through the aim.
//
// The units behind it are camera.test.ts (the camera at every zoom, the oracle of the aim, the wheel
// steps) and input.test.ts (bindWheel, bindZoomKeys and the zoom keys of the core).
const CHAMPION_ADDRESS = '/?champion=hargrim&difficulty=normal&arena=arena01&teamsize=2';
const SCREEN_CENTRE = { x: 640, y: 360 };
// A pixel 160 px from the centre on the middle row. At zoom 0 (12 m from her, about 15 m across 1280 px)
// that is about 2 m from her, east or west. On the whole arena (about 40 m across at the centre) it is
// about 5 m from the arena centre.
const LEFT_OF_CENTRE = { x: SCREEN_CENTRE.x - 160, y: SCREEN_CENTRE.y };
const RIGHT_OF_CENTRE = { x: SCREEN_CENTRE.x + 160, y: SCREEN_CENTRE.y };
// Every case here shares the timeout. Alone the case that the view moves with the champion reads 11.0 s and the others
// 7 to 12 s; on the runner it read 16.6 s (job 152065770376). Beside two other `npm run e2e` loops (three workers each)
// on a six-core Linux host (load average 33 to 62) the slowest cases read 24.9 to 44.8 s (the view moves, 14 runs of
// the full suite), 29.6 to 49.9 s (the first case, 14 runs, one cut at the 60 s it had) and 25.1 to 42.8 s (the zoom
// keys, 13 runs); alone in one worker beside them the view moves read 20.2 to 27.1 s, and 24.6 to 34.4 s with the new
// timeout (#451). The timeout is 150 s: more than twice the 60 s of the cut run, which has no reading of its own, and
// no reading is past half of it (75 s).
const TEST_TIMEOUT_MS = 150_000;

async function canvasHook(page: Page, name: string): Promise<string | null> {
  return page.evaluate((hook) => document.querySelector('canvas')?.getAttribute(hook) ?? null, name);
}

async function facing(page: Page): Promise<number> {
  return Number(await canvasHook(page, 'data-f0'));
}

/** Waits for the hook to read `value`, and fails at once on a page problem. */
async function waitForHook(page: Page, name: string, value: string, failed: Problems['failed']): Promise<void> {
  await orFail(page.waitForSelector(`canvas[${name}="${value}"]`), failed);
}

async function openMatch(page: Page, failed: Problems['failed']): Promise<void> {
  await page.goto(CHAMPION_ADDRESS);
  await orFail(page.waitForSelector('canvas[data-arena="arena01"][data-tick]'), failed);
}

test('starts zoomed in on the champion, and the wheel steps the zoom between 0 and 1', async ({ page }, testInfo) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);

  try {
    await openMatch(page, failed);
    expect(await canvasHook(page, 'data-zoom'), 'the match starts at the start zoom').toBe('0.2');
    expect(await canvasHook(page, 'data-view'), 'and follows the champion').toBe('follow');
    await waitForPhase(page, 'round', failed);

    // The picture of the zoomed-in match.
    const zoomed = await page.screenshot({ path: testInfo.outputPath('camera.png') });
    expect((await countPixels(page, zoomed, [])).distinctColours).toBeGreaterThan(16);

    // Wheel down zooms out, wheel up zooms in, one step of 0.1 per event.
    await page.mouse.wheel(0, 100);
    await waitForHook(page, 'data-zoom', '0.3', failed);
    await page.mouse.wheel(0, -100);
    await page.mouse.wheel(0, -100);
    await waitForHook(page, 'data-zoom', '0.1', failed);

    // Clamped at the close view.
    for (let i = 0; i < 5; i++) await page.mouse.wheel(0, -100);
    await waitForHook(page, 'data-zoom', '0', failed);
    expect(await canvasHook(page, 'data-view')).toBe('follow');

    // And at the whole arena, which is not following any more.
    for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 100);
    await waitForHook(page, 'data-zoom', '1', failed);
    await waitForHook(page, 'data-view', 'arena', failed);

    // The size of the delta does not count, one event is one step.
    await page.mouse.wheel(0, -4000);
    await waitForHook(page, 'data-zoom', '0.9', failed);
    await waitForHook(page, 'data-view', 'follow', failed);
  } finally {
    expect(problems).toEqual([]);
  }
});

test('the wheel does nothing while the menu is open', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);

  try {
    await openMatch(page, failed);
    await page.keyboard.press('Escape');
    await orFail(page.waitForSelector('[data-screen="pause"][data-visible="true"]'), failed);
    await page.mouse.wheel(0, 100);
    await page.mouse.wheel(0, -100);
    await page.mouse.wheel(0, -100);
    expect(await canvasHook(page, 'data-zoom')).toBe('0.2');

    await page.keyboard.press('Escape');
    await orFail(page.waitForSelector('[data-screen="pause"][data-visible="false"]', { state: 'attached' }), failed);
    await page.mouse.wheel(0, 100);
    await waitForHook(page, 'data-zoom', '0.3', failed);
  } finally {
    expect(problems).toEqual([]);
  }
});

test('the view moves with the champion, and a resting pointer aims at the ground of that frame', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);

  try {
    await openMatch(page, failed);
    await waitForPhase(page, 'round', failed);
    // The close view, so the pointer pixel is a few metres from her.
    for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -100);
    await waitForHook(page, 'data-zoom', '0', failed);

    // At zoom 0 the pixel right of the centre is ground about 2 m east of her: she faces east.
    await page.mouse.move(RIGHT_OF_CENTRE.x, RIGHT_OF_CENTRE.y);
    await page.waitForFunction(() => Math.cos(Number(document.querySelector('canvas')?.getAttribute('data-f0'))) > 0.9);

    // She walks 3 m east, at 5.5 m/s. The pointer rests and the view moves with her, so the pixel is still
    // 2 m east of her and she keeps facing east. A camera that stood still would have the pixel on a fixed
    // ground point, which she passes after 2 m, and she would turn west.
    const startX = Number(await canvasHook(page, 'data-p0x'));
    await page.keyboard.down('KeyD');
    await page.waitForFunction((from) => Number(document.querySelector('canvas')?.getAttribute('data-p0x')) > from + 300, startX);
    expect(Math.cos(await facing(page)), 'still facing east after walking 3 m east').toBeGreaterThan(0.9);
    await page.keyboard.up('KeyD');

    // The pixel left of the centre is 2 m west of her on the close view...
    await page.mouse.move(LEFT_OF_CENTRE.x, LEFT_OF_CENTRE.y);
    await page.waitForFunction(() => Math.cos(Number(document.querySelector('canvas')?.getAttribute('data-f0'))) < -0.9);

    // ...and ground about 5 m west of the arena centre on the whole arena, at x = -5 against her x = -9: east
    // of her, so she turns east (a facing within 37 degrees of east).
    for (let i = 0; i < 10; i++) await page.mouse.wheel(0, 100);
    await waitForHook(page, 'data-zoom', '1', failed);
    await page.waitForFunction(() => Math.cos(Number(document.querySelector('canvas')?.getAttribute('data-f0'))) > 0.8);
  } finally {
    expect(problems).toEqual([]);
  }
});

test('shows the whole arena while the champion is dead, and the zoom is back in the next round', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);

  try {
    // An idle human on the hard tier dies in a round (the second one, measured on main at 3cbe09c: she
    // lives through the first, with deaths on both sides, and a third round follows). The dev time scale
    // runs the sim 10 times as fast, so the rounds and the pauses take seconds. The bots decide when she
    // dies, so the wait is for any death followed by a next round, and a match that ends first fails
    // by name.
    await page.goto('/?champion=hargrim&difficulty=hard&arena=arena01&teamsize=2&timescale=10');
    await orFail(page.waitForSelector('canvas[data-arena="arena01"][data-tick]'), failed);
    expect(await canvasHook(page, 'data-view')).toBe('follow');

    // Dead: her bar is hidden ("x") and the view is the whole arena, with the session zoom kept. A match that
    // ends first stops the wait too, so it fails with a reason and not in a timeout.
    await orFail(
      page.waitForFunction(() => {
        const canvas = document.querySelector('canvas');
        if (canvas?.getAttribute('data-phase') === 'matchEnd') return true;
        return canvas?.getAttribute('data-bar0') === 'x' && canvas.getAttribute('data-view') === 'arena';
      }),
      failed,
    );
    expect(await canvasHook(page, 'data-phase'), 'the match ended before she died: the bots changed, pick another death').not.toBe('matchEnd');
    expect(await canvasHook(page, 'data-zoom')).toBe('0.2');
    const deadRound = Number(await canvasHook(page, 'data-round'));

    // The next round revives her, and the camera is on her again, at the start zoom.
    await orFail(
      page.waitForFunction((round) => {
        const canvas = document.querySelector('canvas');
        return canvas?.getAttribute('data-phase') === 'matchEnd' || Number(canvas?.getAttribute('data-round')) > round;
      }, deadRound),
      failed,
    );
    expect(await canvasHook(page, 'data-phase'), 'the match ended with her dead: the bots changed, pick another death').not.toBe('matchEnd');
    await waitForHook(page, 'data-view', 'follow', failed);
    expect(await canvasHook(page, 'data-zoom')).toBe('0.2');
  } finally {
    expect(problems).toEqual([]);
  }
});

test('the zoom keys step the zoom like the wheel, do nothing while the menu is open, and can be rebound', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);

  try {
    await openMatch(page, failed);
    // The first round starts on the start zoom again (client.md, Camera), so the keys are pressed in it.
    await waitForPhase(page, 'round', failed);
    expect(await canvasHook(page, 'data-zoom')).toBe('0.2');

    // The default keys: = zooms in and - zooms out, one step of 0.1 per press, as a wheel event does.
    await page.keyboard.press('Equal');
    await waitForHook(page, 'data-zoom', '0.1', failed);
    await page.keyboard.press('Minus');
    await page.keyboard.press('Minus');
    await waitForHook(page, 'data-zoom', '0.3', failed);

    // Clamped to 0 and 1, and the view is the whole arena at 1.
    for (let i = 0; i < 6; i++) await page.keyboard.press('Equal');
    await waitForHook(page, 'data-zoom', '0', failed);
    for (let i = 0; i < 11; i++) await page.keyboard.press('Minus');
    await waitForHook(page, 'data-zoom', '1', failed);
    await waitForHook(page, 'data-view', 'arena', failed);
    await page.keyboard.press('Equal');
    await waitForHook(page, 'data-zoom', '0.9', failed);

    // While the menu is open the keys do nothing.
    await page.keyboard.press('Escape');
    await orFail(page.waitForSelector('[data-screen="pause"][data-visible="true"]'), failed);
    await page.keyboard.press('Equal');
    await page.keyboard.press('Minus');
    expect(await canvasHook(page, 'data-zoom')).toBe('0.9');

    // Rebind zoom in to Z in the settings, which name both zoom actions.
    await page.locator('[data-screen="pause"] [data-action="settings"]').click();
    const settings = '[data-screen="settings"]';
    await expect(page.locator(`${settings} [data-binding="zoomIn"] [data-part="action"]`)).toHaveText('Zoom in');
    await expect(page.locator(`${settings} [data-binding="zoomOut"] [data-part="action"]`)).toHaveText('Zoom out');
    await page.locator(`${settings} [data-rebind="zoomIn"]`).click();
    await page.keyboard.press('KeyZ');
    await expect(page.locator(`${settings} [data-binding="zoomIn"] [data-part="key"]`)).toHaveText('Z');
    // The question swallowed the key: the zoom is as it was.
    expect(await canvasHook(page, 'data-zoom')).toBe('0.9');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await orFail(page.waitForSelector('[data-screen="pause"][data-visible="false"]', { state: 'attached' }), failed);

    await page.keyboard.press('KeyZ');
    await waitForHook(page, 'data-zoom', '0.8', failed);
    // The old key zooms no more, and the other action keeps its key.
    await page.keyboard.press('Equal');
    await page.keyboard.press('Minus');
    await waitForHook(page, 'data-zoom', '0.9', failed);
  } finally {
    expect(problems).toEqual([]);
  }
});

// A round starts on the start zoom: the address's `zoom` when it has one, else the stored default zoom (client.md,
// Camera). The dev time scale runs the sim 10 times as fast, so the rounds take seconds. An idle human on the
// hard tier dies and the bots decide the rest, so a match that ends before the next round fails by name.
const ROUNDS_ADDRESS = '/?champion=hargrim&difficulty=hard&arena=arena01&teamsize=2&timescale=10';

/**
 * Waits until the match is in a round after the one that is running now. Call it after the change of zoom
 * was seen, so a round that began before the change cannot be taken for the next one. `data-zoom` is
 * written in the same step as `data-round`, after the reset.
 */
async function waitForNextRound(page: Page, failed: Problems['failed']): Promise<void> {
  const running = Number(await canvasHook(page, 'data-round'));
  await orFail(
    page.waitForFunction((round) => {
      const canvas = document.querySelector('canvas');
      return canvas?.getAttribute('data-phase') === 'matchEnd' || Number(canvas?.getAttribute('data-round')) > round;
    }, running),
    failed,
  );
  expect(await canvasHook(page, 'data-phase'), 'the match ended before the next round: the bots changed, pick another one').not.toBe('matchEnd');
}

// The case below runs on a paused page clock, as self-cast.spec.ts does. A match is three rounds (the bots win
// each one against the idle human), and on a real clock a host under load can be slow enough between the two
// changes that round 3 has started before the second wait reads the round it waits past: it then waits for a
// round 4 the match does not have, and the match ends. On the paused clock the sim moves only in `runFor`, so
// load changes how long the case takes and not which round a wait is for. A frame of 16 ms is about 10 ticks at
// the dev time scale, and a round start is at least 360 ticks after the one before (the 180 of the round end
// and the 180 of the next warmup), so a step of 30 frames (about 290 ticks) never passes a round start unseen.
const FRAME_MS = 16;
const PAUSE_AT_MS = 60_000;
const STEP_FRAMES = 30;
// Frames cost a render each, and the case reads no pixel: the probe size keeps them cheap on a loaded host.
const PROBE_VIEWPORT = { width: 320, height: 180 };
// The warmup of a round, in ticks (rules.md section 1), and the budget from one round start to the next: the
// round clock (5400), the sudden death after it (1800), the round end and the warmup, with a margin.
const WARMUP_TICKS = 180;
const NEXT_ROUND_BUDGET_TICKS = 8000;

async function tickOf(page: Page): Promise<number> {
  return Number(await canvasHook(page, 'data-tick'));
}

/** Runs the paused clock in steps until `done` holds, and fails if the sim passes the tick budget. */
async function stepUntil(page: Page, label: string, budgetTicks: number, done: () => Promise<boolean>): Promise<void> {
  const start = await tickOf(page);
  while (!(await done())) {
    expect((await tickOf(page)) - start, `${label}: not reached within ${budgetTicks} ticks`).toBeLessThanOrEqual(budgetTicks);
    await page.clock.runFor(STEP_FRAMES * FRAME_MS);
  }
}

/** Steps the paused clock until the match is in a round after the one that is running now. */
async function runToNextRound(page: Page): Promise<void> {
  const running = Number(await canvasHook(page, 'data-round'));
  await stepUntil(page, 'the next round', NEXT_ROUND_BUDGET_TICKS, async () => Number(await canvasHook(page, 'data-round')) > running);
  expect(await canvasHook(page, 'data-phase'), 'the match ended before the next round: the bots changed, pick another one').not.toBe('matchEnd');
}

/** From the start zoom 0.2: the wheel zooms out to 0.4, and a key zooms in to 0.3. An event writes `data-zoom` itself. */
async function changeZoomOnTheWay(page: Page): Promise<void> {
  await page.mouse.wheel(0, 100);
  await page.mouse.wheel(0, 100);
  await page.clock.runFor(FRAME_MS);
  expect(await canvasHook(page, 'data-zoom'), 'two wheel steps out').toBe('0.4');
  await page.keyboard.press('Equal');
  await page.clock.runFor(FRAME_MS);
  expect(await canvasHook(page, 'data-zoom'), 'one key step in').toBe('0.3');
}

test('every round starts on the start zoom again, after the wheel or a zoom key changed it', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);

  try {
    await page.clock.install({ time: 0 });
    await page.goto(ROUNDS_ADDRESS);
    await orFail(page.waitForSelector('canvas[data-arena="arena01"][data-tick]'), failed);
    await page.clock.pauseAt(PAUSE_AT_MS);
    await page.setViewportSize(PROBE_VIEWPORT);
    await stepUntil(page, 'the round phase', 2 * WARMUP_TICKS, async () => (await canvasHook(page, 'data-phase')) === 'round');
    expect(await canvasHook(page, 'data-zoom'), 'the first round starts on the stored default').toBe('0.2');

    await changeZoomOnTheWay(page);
    await runToNextRound(page);
    expect(await canvasHook(page, 'data-zoom'), 'the next round starts on the stored default, not on the session zoom').toBe('0.2');

    // The same again: the reset is every round, and the zoom of a round is the session's until the next.
    await changeZoomOnTheWay(page);
    await runToNextRound(page);
    expect(await canvasHook(page, 'data-zoom'), 'and the round after that').toBe('0.2');
  } finally {
    expect(problems).toEqual([]);
  }
});

test('the next round starts on the zoom parameter when the address has one, whatever the session zoom', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);

  try {
    await page.goto(`${ROUNDS_ADDRESS}&zoom=0.3`);
    await orFail(page.waitForSelector('canvas[data-arena="arena01"][data-tick]'), failed);
    await waitForPhase(page, 'round', failed);
    expect(await canvasHook(page, 'data-zoom')).toBe('0.3');

    // The session zoom is 0.6, and the stored default (0.2) is a third value: the next round reads the parameter.
    for (let i = 0; i < 3; i++) await page.keyboard.press('Minus');
    await waitForHook(page, 'data-zoom', '0.6', failed);
    await waitForNextRound(page, failed);
    expect(await canvasHook(page, 'data-zoom'), 'the parameter, not the session zoom or the stored default').toBe('0.3');
  } finally {
    expect(problems).toEqual([]);
  }
});

test('the next round starts on a default zoom saved from the menu during the match', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);

  try {
    await page.goto(ROUNDS_ADDRESS);
    await orFail(page.waitForSelector('canvas[data-arena="arena01"][data-tick]'), failed);
    await waitForPhase(page, 'round', failed);

    // The slider of the settings, moved and released: the store is 0.42, which arena01 starts at 0.7 (`startZoom`), and
    // the running zoom stays 0.2.
    await page.keyboard.press('Escape');
    await orFail(page.waitForSelector('[data-screen="pause"][data-visible="true"]'), failed);
    await page.locator('[data-screen="pause"] [data-action="settings"]').click();
    await page.evaluate(() => {
      const slider = document.querySelector<HTMLInputElement>('[data-screen="settings"] [data-action="zoom"]');
      if (!slider) throw new Error('no zoom slider');
      slider.value = '0.42';
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      slider.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await orFail(page.waitForSelector('[data-screen="pause"][data-visible="false"]', { state: 'attached' }), failed);
    expect(await canvasHook(page, 'data-zoom'), 'the running zoom is not moved by the slider').toBe('0.2');

    await waitForNextRound(page, failed);
    expect(await canvasHook(page, 'data-zoom'), 'the next round starts on the saved default').toBe('0.7');
  } finally {
    expect(problems).toEqual([]);
  }
});
