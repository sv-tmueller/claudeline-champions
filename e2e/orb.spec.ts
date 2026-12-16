import { expect, test, type Page } from '@playwright/test';
import { FOG_OFF, colourNear, countPixels, orFail, watchProblems } from './support';

// The energy orb in the standard match (rules.md 3.3, client.md Scene): the warning ring from the
// `orbSpawn` event 17 s into the round, the orb itself from 20 s, and a kill-feed line of kind orb
// when somebody takes it. The match is Hargrim on arena01 with the bots on easy, the orb on: the
// easy bots leave an idle human alive long enough, where the normal ones kill it before the orb.
// The human stands at its spawn in both tests: since #437 the bots walk to the orb from the warning,
// and a human that walked to it met them there and the round ended before the pickup (tick 1324).
// The clock is paused and every wait is a tick budget; nothing names a tick, because the bots
// change, and the line of kind orb names whoever took it.
//
// The bots contest the orb since #225 and walk to it from the warning since #437 (a bot walks from
// tick 1020 when no enemy is in its reach, it is nearer than every enemy and no living ally is nearer
// (a tie to the lower index, #476), after its reaction delay: 30 ticks on easy), so a bot stands on the
// orb at tick 1200 and takes it on the first step that can:
// the orb is up for the one state that reads tick 1200. The first test therefore runs at the time scale 1
// (`?timescale=1`, packages/client/src/dev-launch.ts), where a frame of 16 ms is a tick and a read after
// every frame sees that state, and takes `orb.png` in it with no frame after it; the time scale 10 of
// the second test (a frame is about 10 ticks) skips that state, which it does not need: it waits for
// the pickup and reads the line.
//
// The units behind it are orb-view.test.ts (the modes against the real sim's events and the first
// collectible step), kill-feed.test.ts and hud.test.ts (the line) and the loopback orb spec of the
// server (the events over the codec).
const SCALE = 10;
/** The first test's time scale: a frame is a tick, so a read sees every state (the orb is up for one). */
const TICK_SCALE = 1;
const FRAME_MS = 16;
const PAUSE_AT_MS = 60_000;
const PROBE_VIEWPORT = { width: 320, height: 180 };
const SCREENSHOT_VIEWPORT = { width: 1280, height: 720 };
// The sim's clock (rules.md section 1, 3.3): the warmup, then the round, the warning at 1020 ticks
// into it and the orb from 1200.
const WARMUP_TICKS = 180;
const ORB_WARNING_TICKS = 1020;
const ORB_COLLECTIBLE_TICKS = 1200;
// The budget to the first warning: the warmup and the warning of the first round, with a margin
// for a round that ends before 17 s, where the next round's warning is 1200 ticks later.
const WARNING_BUDGET_TICKS = WARMUP_TICKS + 3 * ORB_WARNING_TICKS;
// The orb is gone by the end of the round it warned in: 5400 ticks of round and the sudden death.
const MATCH_BUDGET_TICKS = 10_000;
// The first test runs about 1440 frames at the time scale 1 (the second about 140 at 10). Locally it took
// 15 to 31 s alone (18.4 s in #451), 52 s beside live-probe at a load of 20 and 1.0 to 1.8 min inside the full suite
// at a load of 35 to 49 (the second test 2.3 to 13 s); before #437 it took 5.5 s on the runner at 10, and since
// then 34.5 s (job 152065770376, the ready CI run 49403246817 of #446; the second test 4.6 s). The 120 s timeout was more than
// three times that, but not on a loaded host: beside two other `npm run e2e` loops (three workers each) on a six-core
// Linux host (load average 33 to 62) 6 of 10 runs of the full suite and 3 of 3 runs of the case alone in one worker
// beside them were cut at 120 s (the other 4 read 96 to 108 s), and PR #448 (load 36 to 44) and PR #449 (load about
// 50) hit it too. With a long timeout the case alone read 108 to 138 s, and 132 to 138 s with the new one (#451). The
// timeout is 360 s: more than twice 138 s (276 s), and no reading is past half of it (180 s).
const TEST_TIMEOUT_MS = 360_000;
// The orb colour (orb-view.ts, ORB_COLOUR #2f4bff): the box has a tolerance of 24 a channel. No
// other colour of the client is in it (the blue of the ally projectile is #5cd6ff).
const ORB_BOX = colourNear([0x2f, 0x4b, 0xff], 24);
// The sphere of 0.5 m radius is about 30 px wide at 1280x720, so the orb and its ring are
// several hundred pixels.
const MIN_ORB_PIXELS = 100;

interface Line {
  kind: string | null;
  killer: string;
  killerTeam: string | null;
  victim: string;
}

interface Hooks {
  tick: number;
  phase: string;
  round: number;
  /** `data-orb`: hidden, warning or up. */
  orb: string;
  lines: Line[];
}

async function readHooks(page: Page): Promise<Hooks> {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) throw new Error('no canvas');
    const d = canvas.dataset;
    const lines = [...document.querySelectorAll('[data-hud="kill-feed"] [data-line][data-visible="true"]')].map((line) => ({
      kind: line.getAttribute('data-kind'),
      killer: line.querySelector('[data-part="killer"]')?.textContent ?? '',
      killerTeam: line.querySelector('[data-part="killer"]')?.getAttribute('data-team') ?? null,
      victim: line.querySelector('[data-part="victim"]')?.textContent ?? '',
    }));
    return {
      tick: Number(d['tick']),
      phase: d['phase'] ?? '',
      round: Number(d['round']),
      orb: d['orb'] ?? '',
      lines,
    };
  });
}

/** The paused clock, the probe viewport and the page at the match on the time scale. */
async function open(page: Page, failed: Promise<never>, scale: number = SCALE): Promise<void> {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(PAUSE_AT_MS);
  await page.setViewportSize(PROBE_VIEWPORT);
  // The fog is off, so the bots keep full vision and play the match this spec was written on (with the fog on
  // the bots think on their team's sight, F9, #413, and the match is another one). The fog does not change
  // what the spec reads.
  await page.goto(`/?champion=hargrim&difficulty=easy&arena=arena01&teamsize=2&zoom=1&timescale=${scale}${FOG_OFF}`);
  await orFail(page.waitForSelector('canvas[data-arena][data-tick]'), failed);
}

/** Runs one frame at a time until `done` holds and fails past the tick budget. `onRead` sees every read. */
async function runUntil(
  page: Page,
  label: string,
  budgetTicks: number,
  done: (hooks: Hooks) => boolean,
  onRead: (hooks: Hooks) => void = () => {},
): Promise<Hooks> {
  let hooks = await readHooks(page);
  const start = hooks.tick;
  for (;;) {
    onRead(hooks);
    if (done(hooks)) return hooks;
    expect(hooks.tick - start, `${label}: not reached within ${budgetTicks} ticks`).toBeLessThanOrEqual(budgetTicks);
    await page.clock.runFor(FRAME_MS);
    hooks = await readHooks(page);
  }
}

async function orbPixels(page: Page, png: Buffer): Promise<number> {
  const counts = await countPixels(page, png, [ORB_BOX]);
  return counts.matches[0] ?? NaN;
}

test('shows the warning ring, then the orb, and draws it on the field', async ({ page }, testInfo) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);

  try {
    await open(page, failed, TICK_SCALE);
    const modes: string[] = [];
    const record = (hooks: Hooks): void => {
      if (modes.at(-1) !== hooks.orb) modes.push(hooks.orb);
    };

    // 1. Hidden through the warmup and the first 17 s of the round, and no orb-coloured pixel in the
    // picture of a hidden orb.
    let hooks = await runUntil(page, 'the round phase', WARMUP_TICKS + 40, (h) => h.phase === 'round', record);
    expect(hooks.orb).toBe('hidden');
    await page.setViewportSize(SCREENSHOT_VIEWPORT);
    await page.clock.runFor(FRAME_MS);
    expect(await orbPixels(page, await page.screenshot()), 'orb-coloured pixels before the warning').toBe(0);
    await page.setViewportSize(PROBE_VIEWPORT);

    // 2. The warning: the first read of `warning` is inside the first ten ticks past tick 1020 of a round.
    hooks = await runUntil(page, 'the warning', WARNING_BUDGET_TICKS, (h) => h.orb === 'warning', record);
    expect(modes, 'hidden before the warning').toEqual(['hidden', 'warning']);

    // 3. The orb itself, from tick 1200 of the round, unless somebody took it or the round ended first.
    // The bots walk to it from the warning (#437), so one stands on it by then and takes it on the first
    // step: the orb is up for the one state that reads tick 1200, and at the time scale 1 a read after
    // every frame sees it. The picture is 1280x720, and a resize clears the canvas until the next frame,
    // so the viewport is set 30 ticks ahead of the orb and the picture is taken in the state that is up.
    const warnedAt = hooks.tick;
    const AHEAD = ORB_COLLECTIBLE_TICKS - ORB_WARNING_TICKS - 30;
    hooks = await runUntil(page, 'the last 30 ticks of the warning', AHEAD + 60, (h) => h.tick >= warnedAt + AHEAD || h.orb !== 'warning', record);
    expect(hooks.orb, 'the orb is not up before tick 1200').toBe('warning');
    await page.setViewportSize(SCREENSHOT_VIEWPORT);
    await page.clock.runFor(FRAME_MS);
    hooks = await runUntil(page, 'the orb', ORB_COLLECTIBLE_TICKS - ORB_WARNING_TICKS + 60, (h) => h.orb !== 'warning', record);
    expect(hooks.orb, 'the warning became the orb').toBe('up');
    expect(modes).toEqual(['hidden', 'warning', 'up']);

    // 4. The picture of the orb on the field, taken in the state that reads up, with no frame after it.
    const picture = await page.screenshot({ path: testInfo.outputPath('orb.png') });
    const pixels = await orbPixels(page, picture);
    expect(pixels, 'orb-coloured pixels with the orb up').toBeGreaterThan(MIN_ORB_PIXELS);
    console.log(`orb: up at tick ${hooks.tick}, ${pixels} orb-coloured pixels`);
    await page.setViewportSize(PROBE_VIEWPORT);

    // 5. It goes: taken by somebody, with a feed line of kind orb that names the taker, or hidden by
    // the end of the round.
    hooks = await runUntil(page, 'the end of the orb', MATCH_BUDGET_TICKS, (h) => h.orb === 'hidden', record);
    expect(modes).toEqual(['hidden', 'warning', 'up', 'hidden']);
    const orbLines = hooks.lines.filter((line) => line.kind === 'orb');
    console.log(`orb: hidden again at tick ${hooks.tick}, phase ${hooks.phase}, ${orbLines.length} orb lines`);
    if (hooks.phase === 'round') {
      // Taken: one line of kind orb, a champion's name and a side, with the orb as the other part.
      expect(orbLines).toHaveLength(1);
      expect(orbLines[0]?.killerTeam).toMatch(/^(ally|enemy)$/);
      expect(orbLines[0]?.killer).toMatch(/^(Hargrim|Quillon)$/);
      expect(orbLines[0]?.victim).toBe('Energy orb');
    } else {
      expect(orbLines, 'no line for a round that ended with the orb up').toHaveLength(0);
    }
  } finally {
    expect(problems).toEqual([]);
  }
});

test('puts a kill-feed line of kind orb on the screen when the orb is taken', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);

  try {
    await open(page, failed);
    // The human stands at its spawn, (-12, 2), and does nothing. Since #437 the bots walk to the orb from
    // the warning, so a human that walked to it would meet them there and the round would end before the
    // pickup (the first run of this test did, at tick 1324); a bot takes the orb on the first step that
    // can, and the line names it.
    const warned = await runUntil(page, 'the warning', WARNING_BUDGET_TICKS, (h) => h.orb === 'warning');
    console.log(`orb: warning at tick ${warned.tick}`);

    // Whoever stands in reach takes the orb on the first step it can: the pickup hides it and adds the
    // line. The round ending first leaves no line and fails here.
    let sawOrb = warned.orb !== 'hidden';
    const taken = await runUntil(
      page,
      'the pickup',
      ORB_COLLECTIBLE_TICKS + 120,
      (h) => sawOrb && h.orb === 'hidden',
      (h) => {
        if (h.orb !== 'hidden') sawOrb = true;
      },
    );
    const orbLines = taken.lines.filter((line) => line.kind === 'orb');
    console.log(`orb: hidden at tick ${taken.tick}, phase ${taken.phase}, lines ${JSON.stringify(taken.lines)}`);
    expect(taken.phase, 'the orb was taken in the round, not hidden by its end').toBe('round');
    expect(orbLines).toHaveLength(1);
    expect(orbLines[0]?.killer).toMatch(/^(Hargrim|Quillon)$/);
    expect(orbLines[0]?.killerTeam).toMatch(/^(ally|enemy)$/);
    expect(orbLines[0]?.victim).toBe('Energy orb');
  } finally {
    expect(problems).toEqual([]);
  }
});
