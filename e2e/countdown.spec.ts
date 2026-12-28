import { expect, test, type Page } from '@playwright/test';
import { countdownNotes, DEFAULT_MATCH, noteCountdowns, numbersOf, orFail, watchProblems } from './support';

// Every round starts with 3, 2, 1, the champions standing at their spawns and the view on the start view.
// Against the bots; the two players of an online match are in online.spec.ts. The clock is paused, so the
// match moves only in `runFor`: a frame of 16 ms is about 10 ticks at this time scale, and a second of the
// countdown about six frames. The bots win round 1 against the idle human.

const ADDRESS = `${DEFAULT_MATCH}&timescale=10`;
const FRAME_MS = 16;
const PAUSE_AT_MS = 60_000;
// Stepping frames cost a render each and read no pixel; the picture is taken at the config's viewport.
const PROBE_VIEWPORT = { width: 320, height: 180 };
const PICTURE_VIEWPORT = { width: 1280, height: 720 };
const TEST_TIMEOUT_MS = 120_000;
// Round 1 with its sudden death is at most 7200 ticks, the pause 180: in frames of 10 ticks.
const ROUND_FRAMES = 800;

interface Hooks {
  phase: string | null;
  round: string | null;
  number: string;
  visible: string | null;
  timer: string;
  zoom: string | null;
  position: (string | null)[];
  projectiles: string | null;
  anims: (string | null)[];
  bars: (string | null)[];
}

async function readHooks(page: Page): Promise<Hooks> {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    const countdown = document.querySelector('[data-hud="countdown"]');
    if (!canvas || !countdown) throw new Error('no canvas or no countdown');
    const hook = (name: string): string | null => canvas.getAttribute(`data-${name}`);
    return {
      phase: hook('phase'),
      round: hook('round'),
      number: countdown.textContent ?? '',
      visible: countdown.getAttribute('data-visible'),
      timer: document.querySelector('[data-hud="round-timer"]')?.textContent ?? '',
      zoom: hook('zoom'),
      position: [hook('p0x'), hook('p0y')],
      projectiles: hook('projectiles'),
      anims: [0, 1, 2, 3].map((id) => hook(`anim${id}`)),
      bars: [0, 1, 2, 3].map((id) => hook(`bar${id}`)),
    };
  });
}

/** Runs one frame at a time until `done` holds, and fails after `frames` frames. */
async function stepUntil(page: Page, label: string, frames: number, done: (hooks: Hooks) => boolean): Promise<Hooks> {
  let hooks = await readHooks(page);
  for (let i = 0; !done(hooks); i++) {
    expect(i, `${label}: not reached within ${frames} frames`).toBeLessThan(frames);
    await page.clock.runFor(FRAME_MS);
    hooks = await readHooks(page);
  }
  return hooks;
}

const all = <T>(value: T): T[] => [value, value, value, value];

test('every round starts with 3, 2, 1', async ({ page }, testInfo) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);

  try {
    await noteCountdowns(page);
    await page.clock.install({ time: 0 });
    await page.goto(ADDRESS);
    await orFail(page.waitForSelector('canvas[data-arena="quarry"][data-tick]'), failed);
    await page.clock.pauseAt(PAUSE_AT_MS);
    await page.setViewportSize(PROBE_VIEWPORT);
    const start = await readHooks(page);

    await stepUntil(page, 'round 1', 100, (h) => h.phase === 'round');
    expect(numbersOf(await countdownNotes(page, 0)), 'before round 1').toEqual(['3', '2', '1']);
    const first = await readHooks(page);
    expect([first.round, first.visible]).toEqual(['1', 'false']);

    await page.mouse.wheel(0, 100);
    await page.mouse.wheel(0, 100);
    await page.clock.runFor(FRAME_MS);
    expect((await readHooks(page)).zoom, 'two wheel steps out').toBe('0.44');

    // The first frame of the countdown after round 1.
    const countdown = await stepUntil(page, 'the countdown after round 1', ROUND_FRAMES, (h) => h.phase === 'warmup');
    expect([countdown.round, countdown.visible, countdown.number, countdown.timer]).toEqual(['1', 'true', '3', '1:30']);
    expect(countdown.zoom, 'the start zoom').toBe('0.24');
    expect(countdown.bars).toEqual(all('100'));
    expect(countdown.anims).toEqual(all('Idle'));
    expect(countdown.position, 'at her spawn').toEqual(start.position);

    await page.setViewportSize(PICTURE_VIEWPORT);
    await page.clock.runFor(FRAME_MS);
    await expect(page.locator('[data-hud="countdown"]'), 'the number is on the screen').toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('countdown.png') });
    await page.setViewportSize(PROBE_VIEWPORT);

    // A movement key and the left button held through the countdown do nothing, and a wheel step stays.
    await page.mouse.move(250, 90);
    await page.keyboard.down('KeyD');
    await page.mouse.down();
    await page.mouse.wheel(0, -100);
    let held = await readHooks(page);
    for (let i = 0; held.phase === 'warmup'; i++) {
      expect(i, 'the countdown did not end').toBeLessThan(30);
      expect([held.position, held.projectiles]).toEqual([start.position, '0']);
      await page.clock.runFor(FRAME_MS);
      held = await readHooks(page);
    }
    expect([held.phase, held.round, held.visible]).toEqual(['round', '2', 'false']);
    expect(held.zoom, 'the wheel step of the countdown').toBe('0.14');
    await stepUntil(page, 'the champion moving in round 2', 10, (h) => h.position[0] !== start.position[0]);
    await page.mouse.up();
    await page.keyboard.up('KeyD');

    const notes = await countdownNotes(page, 1);
    expect(numbersOf(notes), 'after round 1').toEqual(['3', '2', '1']);
  } finally {
    expect(problems).toEqual([]);
  }
});
