import { expect, test, type Page } from '@playwright/test';
import {
  FOG_ALLOCATION_LIMIT_BYTES,
  LIVE_BOTS_LIMIT_BYTES,
  PROBE_VIEWPORT,
  PROFILER_SANITY_BYTES,
  conclude,
  openProbe,
  startSampling,
  stopSampling,
} from './heap-probe';
import { createDriver } from './live-driver';
import { WHOLE_ARENA_MATCH, orFail, watchProblems } from './support';

// The fog of war on the local path (fog of war F3, docs/superpowers/specs/2026-12-07-fog-of-war-design.md).
// Two tests, both with the fog on, which is the default of every address:
//
// 1. A visibility test on the sandbox. Team A is Hargrim (the human, champion 0, at (-12, 2)) and Quillon
//    (champion 1, idle at (-12, -2)); team B is Lumeth (champion 2, idle at (12, 2)) and a bot Skerrow
//    (champion 3). On arena01 the pillar at the origin and the blocks at x = -8 and x = 8 stand between
//    them: from (-12, 2) Lumeth is in sight along the row y = 2, and the human who walks south to about
//    y = -1.3 puts the block at x = -8 on the segment, while Quillon's segment to her runs through the
//    pillar's centre. So Lumeth is hidden while the human stands south and seen again when she walks
//    back north, whatever Skerrow does (the team sees one set of things, and Lumeth's visibility depends
//    on the two allies only). The hooks: `data-seen` is the ids of the champion views that are drawn,
//    `data-bar2` reads `x` while Lumeth's bar is not drawn, `data-projectiles` and `data-areas` count the
//    views that are drawn. No kit of the sandbox can cast an enemy bolt or area, so the dev-only hook
//    `__fireDebugFrom` spawns them with Lumeth as the owner.
// 2. The fog-on heap-probe scene: the live scene of live-probe.spec.ts (the same match, the same keys and
//    pointer, the same windows) with the fog on, so every tick computes the team's sight and every frame
//    reads the marks of the views. The live scene was chosen because its limits were set on this match. The
//    measured windows end with all four champions drawn, so the hide and show path (a view's visibility, a
//    bar and a clip hook that change) is not measured there: the windows hold the steady path of the fog, the
//    sight and the marks, with no write. The median of the five windows is held to FOG_ALLOCATION_LIMIT_BYTES
//    and the bots' median to LIVE_BOTS_LIMIT_BYTES. It asserts nothing about an enemy's hook: the fog
//    decides what those read.

interface Hooks {
  tick: number;
  phase: string;
  round: string;
  /** `data-fog`: on while the fog hides what the team does not see. */
  fog: string;
  /** `data-seen`: the ids of the champion views that are drawn. */
  seen: number[];
  bars: string[];
  /** `data-anim0` to `data-anim3`: the clip of each champion, `x` while its view is not drawn. */
  anims: string[];
  projectiles: number;
  areas: number;
  deaths: number;
  p0y: number;
  /** `data-p0x` and `data-f0`, the text of the human's position and facing. */
  p0x: string;
  f0: string;
  /** `data-ready` of the M1 icon. */
  m1Ready: string | null;
}

// The clock is paused far ahead of the page's own clock before the page loads, as the other specs do.
const PAUSE_AT_MS = 60_000;
// Playwright's clock fires a frame every 16 ms of fake time and the sim ticks every 16.67 ms, so a frame of 17
// ms runs about one tick.
const FRAME_MS = 17;
const SCREENSHOT_VIEWPORT = { width: 1280, height: 720 };
// The warmup is 180 ticks, WARMUP_TICKS in the sim.
const WARMUP_BUDGET_TICKS = 200;
// Lumeth, the enemy that stands still at her spawn.
const LUMETH = 2;
// Hold S this many ticks: from y = 2 at 5.5 m/s that is y of about -1.3, where the block at x = -8 is on the
// segment to Lumeth (it is on it from y = 1.4 down to y = -2.2) and the pillar's centre is on Quillon's.
const SOUTH_TICKS = 36;
// Walking back north takes about 36 ticks to y = 2; the budget is twice that. The enemy bolt flies 10 m/s from
// x = 12 along y = 2 and reaches the human's row (x = -12) after 144 ticks, and the armed area lives 90.
const NORTH_BUDGET_TICKS = 70;
// The tick budgets of a read-until loop that finds nothing.
const SLACK_TICKS = 5;
const TEST_TIMEOUT_MS = 240_000;
const PROBE_TEST_TIMEOUT_MS = 360_000;

async function readHooks(page: Page): Promise<Hooks> {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) throw new Error('no canvas');
    const d = canvas.dataset;
    const list = (value: string | undefined): number[] => (value ? value.split(',').map(Number) : []);
    return {
      tick: Number(d['tick']),
      phase: d['phase'] ?? '',
      round: d['round'] ?? '',
      fog: d['fog'] ?? '',
      seen: list(d['seen']),
      bars: [0, 1, 2, 3].map((id) => d[`bar${id}`] ?? ''),
      anims: [0, 1, 2, 3].map((id) => d[`anim${id}`] ?? ''),
      projectiles: Number(d['projectiles']),
      areas: Number(d['areas']),
      deaths: Number(d['deaths']),
      p0y: Number(d['p0y']),
      p0x: d['p0x'] ?? '',
      f0: d['f0'] ?? '',
      m1Ready: document.querySelector('[data-slot="M1"]')?.getAttribute('data-ready') ?? null,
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

/** Runs the frames for `ticks` ticks in one call, then finishes frame by frame if the sim is behind. */
async function runTicks(page: Page, ticks: number): Promise<Hooks> {
  const target = (await readHooks(page)).tick + ticks;
  await page.clock.runFor(ticks * FRAME_MS);
  return runUntil(page, `${ticks} ticks`, ticks + SLACK_TICKS, (hooks) => hooks.tick >= target);
}

type FireFrom = (ownerId: number, area: boolean, xcm: number, ycm: number) => number | null;

/** An enemy's bolt (or area) from the dev-only hook of the page, owned by champion `ownerId`. */
async function fireFrom(page: Page, ownerId: number, area: boolean, xcm: number, ycm: number): Promise<void> {
  const id = await page.evaluate(
    ({ owner, isArea, x, y }) => {
      const hook = (window as unknown as { __fireDebugFrom?: FireFrom }).__fireDebugFrom;
      if (!hook) throw new Error('the dev-only fire hook is missing');
      return hook(owner, isArea, x, y);
    },
    { owner: ownerId, isArea: area, x: xcm, y: ycm },
  );
  expect(id, `the ${area ? 'area' : 'bolt'} of champion ${ownerId} spawned`).not.toBeNull();
}

test('hides an enemy behind a blocker and shows it again when it is seen', async ({ page }, testInfo) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);
  try {
    await page.clock.install({ time: 0 });
    await page.goto('/?scene=sandbox&zoom=1');
    await orFail(page.waitForSelector('canvas[data-arena][data-tick]'), failed);
    await page.clock.pauseAt(PAUSE_AT_MS);
    // The warmup runs at a small viewport, where a frame costs a sixteenth of the pixels.
    await page.setViewportSize(PROBE_VIEWPORT);
    let hooks = await runUntil(page, 'the round phase', WARMUP_BUDGET_TICKS, (h) => h.phase === 'round');
    await page.setViewportSize(SCREENSHOT_VIEWPORT);

    // 1. The fog is on, and at the start of the round the team sees Lumeth along the row y = 2.
    expect(hooks.fog).toBe('on');
    hooks = await runTicks(page, 2);
    expect(hooks.seen, 'the views drawn at the start of the round').toEqual(expect.arrayContaining([0, 1, LUMETH]));
    expect(hooks.bars[LUMETH], 'her bar is drawn').toBe('100');
    expect(hooks.anims[LUMETH], 'her clip is read while she is seen').toBe('Idle');

    // 2. The human walks south: the block at x = -8 is on the segment, and Lumeth is hidden whole, her bar with her.
    await page.keyboard.down('KeyS');
    await runTicks(page, SOUTH_TICKS);
    await page.keyboard.up('KeyS');
    hooks = await runTicks(page, 2);
    expect(hooks.p0y, 'the human walked south of the block').toBeLessThan(0);
    expect(hooks.seen, 'her view is not drawn, the allies are').toEqual(expect.arrayContaining([0, 1]));
    expect(hooks.seen).not.toContain(LUMETH);
    expect(hooks.bars[LUMETH], 'her bar is not drawn').toBe('x');
    expect(hooks.anims[LUMETH], 'her clip is not read, as her bar is not').toBe('x');
    expect(hooks.anims[0], 'the human is drawn, so her clip is read').not.toBe('x');
    expect(hooks.bars[0], 'the human is alive').toBe('100');
    await page.screenshot({ path: testInfo.outputPath('fog.png') });

    // 3. An enemy bolt and an enemy area, owned by the hidden Lumeth, are not drawn either; an ally's bolt is.
    const before = hooks;
    await fireFrom(page, LUMETH, false, -1200, 200);
    hooks = await runTicks(page, 2);
    expect(hooks.projectiles, 'a bolt that starts at her unseen point is not drawn').toBe(before.projectiles);
    await fireFrom(page, LUMETH, true, 1200, 200);
    hooks = await runTicks(page, 2);
    expect(hooks.areas, 'an area at her unseen point is not drawn').toBe(before.areas);
    expect(hooks.seen).not.toContain(LUMETH);
    await fireFrom(page, 0, false, -1100, -130);
    hooks = await runTicks(page, 2);
    expect(hooks.projectiles, 'an ally bolt is drawn, the enemy bolt still is not').toBe(before.projectiles + 1);
    const fired = hooks.tick;

    // 4. The human walks back north to where she sees the row y = 2: Lumeth, her bar, her bolt and her armed
    // area are drawn the moment she is seen.
    await page.keyboard.down('KeyW');
    hooks = await runUntil(page, 'Lumeth to be seen again', NORTH_BUDGET_TICKS, (h) => h.seen.includes(LUMETH));
    await page.keyboard.up('KeyW');
    expect(hooks.tick - fired, 'the area is still armed (it lives 90 ticks)').toBeLessThan(90 - 2);
    expect(hooks.bars[LUMETH], 'her bar is drawn again').toBe('100');
    expect(hooks.anims[LUMETH], 'her clip is read again').toBe('Idle');
    expect(hooks.areas, 'her armed area is drawn').toBe(1);
    expect(hooks.projectiles, 'her bolt is drawn, in flight on the row y = 2').toBeGreaterThanOrEqual(1);
  } finally {
    expect(problems).toEqual([]);
  }
});

// The windows of the fog-on live probe: the warm-up, the lead and the measured windows of live-probe.spec.ts, on
// the same address and driving, with the fog on. See that spec for how they were derived. Since F9 (#413) the
// local bots of this scene think on their team's sight, so it is not the live scene's match: round 3 began at
// tick 2639 with 5 deaths in the run of F9 (2100 is the warm-up floor, and the windows follow the round). The
// sight path of the bot driver runs only here, since both older probe specs run with `fog=off`.
const WARM_UP_TICKS = 2100;
const WARM_UP_BUDGET_TICKS = 9_100;
const EVENT_LEAD_WINDOWS = 11;
const MEASURED_WINDOWS = 5;
const WINDOW_TICKS_MIN = 29;
const WINDOW_TICKS_MAX = 31;

test('the fog-on live match: the sight and the visibility writes allocate under the limit', async ({ page }) => {
  test.setTimeout(PROBE_TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);
  try {
    await page.clock.install({ time: 0 });
    await page.clock.pauseAt(PAUSE_AT_MS);
    await page.setViewportSize(PROBE_VIEWPORT);
    // The default match at zoom 1, as live-probe.spec.ts enters it, with the fog on: no `fog` key.
    await page.goto(WHOLE_ARENA_MATCH);
    await orFail(page.waitForSelector('canvas[data-arena][data-tick]'), failed);
    expect(await page.locator('canvas').getAttribute('data-fog'), 'the fog is on').toBe('on');
    const cdp = await openProbe(page);
    await page.mouse.down();
    const driver = createDriver(page);

    // How many reads, over the whole attempt, found a champion view hidden: logged at the end, not asserted. The
    // measured windows may fall where every champion is in sight, and then the hidden branch ran only before them.
    const sight = { reads: 0, hidden: 0 };
    const note = (read: Hooks): void => {
      sight.reads += 1;
      if (read.seen.length < read.bars.length) sight.hidden += 1;
    };
    let hooks = await readHooks(page);
    expect(hooks.tick, 'the page has run no tick of its own').toBe(0);
    for (;;) {
      const before = hooks;
      await driver.run(before);
      hooks = await readHooks(page);
      note(hooks);
      if (hooks.tick >= WARM_UP_TICKS && hooks.phase === 'round' && (before.phase !== 'round' || before.round !== hooks.round)) break;
      expect(hooks.phase, `the match ended at tick ${hooks.tick} before a round began after the warm-up`).not.toBe('matchEnd');
      expect(hooks.tick, 'a round began after the warm-up').toBeLessThanOrEqual(WARM_UP_BUDGET_TICKS);
    }
    const roundStart = hooks;
    console.log(`heap probe fog warm-up: round ${hooks.round} began by tick ${hooks.tick}, deaths ${hooks.deaths}`);

    for (let window = 0; window < EVENT_LEAD_WINDOWS; window++) {
      await driver.run(hooks);
      hooks = await readHooks(page);
      note(hooks);
    }

    const reads: Hooks[] = [hooks];
    const sides: number[] = [];
    await startSampling(cdp);
    for (let window = 0; window < MEASURED_WINDOWS; window++) {
      await driver.measure(hooks);
      sides.push(driver.pointer.side);
      hooks = await readHooks(page);
      // Logged, not asserted: which champion views were drawn is the fog's, and the figures do not depend on it.
      console.log(`heap probe fog window ${window}: tick ${hooks.tick}, drawn views ${hooks.seen.join(',')}, deaths ${hooks.deaths}`);
      reads.push(hooks);
      note(hooks);
    }
    const windows = await stopSampling(cdp, MEASURED_WINDOWS);
    console.log(`heap probe fog sight: ${sight.hidden} of ${sight.reads} reads found a champion view hidden`);
    const measured = conclude('fog', test.info().repeatEachIndex, windows);
    console.log(`heap probe fog counted bytes of the five windows: ${windows.map((w) => w.combat).join(' ')}; limit ${FOG_ALLOCATION_LIMIT_BYTES}`);

    // The same round, still in its round phase, with nobody dead since it began, so the windows covered a
    // live fight. Nothing here reads an enemy's hook.
    for (const read of reads) {
      expect(read.phase, `the phase at tick ${read.tick}`).toBe('round');
      expect(read.round, `the round at tick ${read.tick}`).toBe(roundStart.round);
      expect(read.deaths, `deaths at tick ${read.tick}`).toBe(roundStart.deaths);
      expect(read.fog, 'the fog stayed on').toBe('on');
    }
    expect(hooks.bars[0], 'the human is alive').not.toBe('x');
    for (let i = 1; i < reads.length; i++) {
      const before = reads[i - 1] as Hooks;
      const after = reads[i] as Hooks;
      expect(after.tick - before.tick, `ticks of measured window ${i - 1}`).toBeGreaterThanOrEqual(WINDOW_TICKS_MIN);
      expect(after.tick - before.tick, `ticks of measured window ${i - 1}`).toBeLessThanOrEqual(WINDOW_TICKS_MAX);
      expect(after.p0x, `p0x across measured window ${i - 1}`).not.toBe(before.p0x);
      expect(after.f0, `f0 across measured window ${i - 1}`).not.toBe(before.f0);
    }
    reads.slice(1).forEach((read, index) => {
      const sin = Math.sin(Number(read.f0));
      expect(Math.abs(sin), `the facing ${read.f0} at tick ${read.tick}`).toBeGreaterThan(0.5);
      expect(Math.sign(sin), `the side of the facing ${read.f0} at tick ${read.tick}`).toBe(sides[index]);
    });
    expect(reads.some((read) => read.m1Ready === 'false'), 'M1 never went on cooldown, so no cast ran').toBe(true);
    expect(measured.lowestOutsideSweep, 'the profiler saw too few allocations outside the sweep files').toBeGreaterThan(
      PROFILER_SANITY_BYTES,
    );
    expect(
      measured.asserted.combat,
      `combat code allocated ${JSON.stringify(measured.asserted.combatByFunction)}`,
    ).toBeLessThan(FOG_ALLOCATION_LIMIT_BYTES);
    const botsMedian = windows.map((w) => w.bots).sort((a, b) => a - b)[(MEASURED_WINDOWS - 1) / 2] as number;
    expect(
      botsMedian,
      `bots allocated ${JSON.stringify(windows.find((w) => w.bots === botsMedian)?.botsByFunction)}`,
    ).toBeLessThanOrEqual(LIVE_BOTS_LIMIT_BYTES);
  } finally {
    expect(problems).toEqual([]);
  }
});
