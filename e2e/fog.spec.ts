import { expect, test, type Page } from '@playwright/test';
import {
  FOG_ALLOCATION_LIMIT_BYTES,
  FOG_HIDE_ALLOCATION_LIMIT_BYTES,
  LIVE_BOTS_LIMIT_BYTES,
  PROBE_VIEWPORT,
  PROFILER_SANITY_BYTES,
  conclude,
  openProbe,
  runMarkedWindow,
  runWindow,
  startSampling,
  stopSampling,
} from './heap-probe';
import { createDriver } from './live-driver';
import { FOG_OFF, WHOLE_ARENA_MATCH, orFail, watchProblems } from './support';

// The fog of war on the local path (fog of war F3 and F4, docs/superpowers/specs/2026-12-07-fog-of-war-design.md).
// Every test has the fog on, which is the default of every address:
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
//    views that are drawn, `data-ghosts` is the ids of the ghost markers that show and `data-floor` whether
//    the unseen floor is drawn (F4). No kit of the sandbox can cast an enemy bolt or area, so the dev-only
//    hook `__fireDebugFrom` spawns them with Lumeth as the owner, and `__floorBytes` reads the bytes of the
//    unseen floor.
// 2. The ghost marker's life on the same scene: it shows where Lumeth was seen last while she is out of sight,
//    and ends 120 ticks after she left it, with her still hidden.
// 3. One screenshot of the floor for each arena, in the default match at the start of the round, with the
//    fog off beside it: the floor the allies do not see is darker.
// 4. The fog-on heap-probe scene: the live scene of live-probe.spec.ts (the same match, the same keys and
//    pointer, the same windows) with the fog on, so every tick computes the team's sight and the floor's
//    refresh (every third tick), and every frame reads the marks of the views and draws the ghost markers.
//    The live scene was chosen because its limits were set on this match. The measured windows end with
//    all four champions drawn, so the hide and show path (a view's visibility, a bar, a clip hook and a
//    ghost marker that change) is not measured there: the windows hold the steady path of the fog, the sight,
//    the floor, the marks and the markers' draw, with no such write. The median of the five windows is held to
//    FOG_ALLOCATION_LIMIT_BYTES and the bots' median to LIVE_BOTS_LIMIT_BYTES. It asserts nothing about an
//    enemy's hook: the fog decides what those read.
// 5. The fog-on hide and show probe, on the sandbox: five windows of the heap probe that each hold one change
//    of what the team sees. The human walks south for the window of 30 ticks (Lumeth is hidden by about its
//    seventh tick: her view, her bar, her clip hook and the floor change and a ghost marker starts) and north
//    for the next (she is seen again by about its twenty-fourth tick, and the marker ends): south, north,
//    south, north, south. The median of the five is held to FOG_HIDE_ALLOCATION_LIMIT_BYTES.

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
  /** `data-ghosts`: the ids of the champions whose ghost markers show, as `data-seen` lists its ids. */
  ghosts: number[];
  /** `data-floor`: `on` while the unseen floor is drawn. */
  floor: string;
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
// The hide and show case: 36.8 s to 2.1 min beside two other `npm run e2e` loops and three `npm run check`
// runs (#426), 360 s as before, since twice the slowest, 2.1 min, is 252 s.
const PROBE_TEST_TIMEOUT_MS = 360_000;
// The fog-on live match plays the same frames as live-probe.spec.ts (see its timeout) and the 360 s was not
// enough beside other work (#426): 5.0 min at load average 27 (#411); beside the loops 5.3, 5.2, 5.6, 4.8,
// 4.2, 7.2, 5.2, 4.8, 4.3 and 7.2 min, and in the three `npm run check` runs 8.5, 4.8 and 4.7 min. On a
// development host the timeout is 1200 s: more than twice the slowest reading (8.5 min is 510 s; twice it is
// 1020 s). On the Actions runner it is 240 s: the 1200 s is the whole `timeout-minutes: 20` of the e2e job (ci.yml), so
// a hang there would end as a cancelled job with no test name. The runner read 49.7 s to 1.6 min in 8 runs
// on main (1.6 min in runs 49339114472 and 49291781145), and 240 s is 2.5 times the slowest, 96 s. The
// runner is told apart by `GITHUB_ACTIONS`, which only Actions sets: `CI=1` is set by hand on a development host
// too (testing.md tells local sessions to run `CI=1 npm run check`), and there the 1200 s stays.
const FOG_ON_PROBE_TEST_TIMEOUT_MS = process.env['GITHUB_ACTIONS'] ? 240_000 : 1_200_000;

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
      ghosts: list(d['ghosts']),
      floor: d['floor'] ?? '',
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

/** The bytes of the unseen floor from the dev-only hook of the page: 60 columns by 40 rows, 0.5 m cells, row 0 south. */
async function floorBytes(page: Page): Promise<number[]> {
  return page.evaluate(() => {
    const hook = (window as unknown as { __floorBytes?: () => number[] }).__floorBytes;
    if (!hook) throw new Error('the dev-only floor hook is missing');
    return hook();
  });
}

const FLOOR_COLS = 60;
const FLOOR_ROWS = 40;
/** The byte of the cell that holds the ground point (x, y) of a 30 by 20 arena. */
function cellAt(bytes: readonly number[], x: number, y: number): number {
  const col = Math.floor((x + 15) / 0.5);
  const row = Math.floor((y + 10) / 0.5);
  return bytes[row * FLOOR_COLS + col] as number;
}
// A cell next to the one Lumeth's centre is in, on the far side of her from the human: it has the same segments
// to the allies, for the block at x = -8 and the pillar are where they are, and it is the floor under her.
const LUMETH_CELL = { x: 11.75, y: 2.25 };
// The floor and the ghost marker are on 20 Hz and 60 Hz paths: let a refresh and a draw pass before reading.
const SETTLE_TICKS = 6;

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

/** Loads the sandbox with the clock paused and runs it to the round phase, at the probe viewport. */
async function enterSandboxRound(page: Page, failed: Promise<never>): Promise<Hooks> {
  await page.clock.install({ time: 0 });
  await page.goto('/?scene=sandbox&zoom=1');
  await orFail(page.waitForSelector('canvas[data-arena][data-tick]'), failed);
  await page.clock.pauseAt(PAUSE_AT_MS);
  // The warmup runs at a small viewport, where a frame costs a sixteenth of the pixels.
  await page.setViewportSize(PROBE_VIEWPORT);
  return runUntil(page, 'the round phase', WARMUP_BUDGET_TICKS, (h) => h.phase === 'round');
}

test('hides an enemy behind a blocker and shows it again when it is seen', async ({ page }, testInfo) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);
  try {
    let hooks = await enterSandboxRound(page, failed);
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
    // The floor she stands on is dark and the human's is lit, and a ghost marker shows where Lumeth was last seen.
    hooks = await runTicks(page, SETTLE_TICKS);
    expect(hooks.floor, 'the unseen floor is drawn').toBe('on');
    const hiddenFloor = await floorBytes(page);
    expect(hiddenFloor).toHaveLength(FLOOR_COLS * FLOOR_ROWS);
    expect(cellAt(hiddenFloor, LUMETH_CELL.x, LUMETH_CELL.y), 'the floor under Lumeth is dark').toBe(255);
    expect(cellAt(hiddenFloor, -11.75, -1.25), 'the floor under the human is lit').toBe(0);
    expect(hooks.ghosts, 'a ghost marker shows where Lumeth was last seen').toContain(LUMETH);
    expect(hooks.ghosts, 'and none for her allies').not.toContain(0);
    expect(hooks.ghosts).not.toContain(1);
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
    // The floor under her is lit again at the next refresh, and her ghost marker is gone the moment she is seen.
    expect(hooks.ghosts, 'her ghost marker is gone').not.toContain(LUMETH);
    hooks = await runTicks(page, SETTLE_TICKS);
    const seenFloor = await floorBytes(page);
    expect(cellAt(seenFloor, LUMETH_CELL.x, LUMETH_CELL.y), 'the floor under Lumeth is lit again').toBe(0);
    expect(hooks.ghosts, 'and no marker comes back while she is seen').not.toContain(LUMETH);
  } finally {
    expect(problems).toEqual([]);
  }
});

// The ghost marker lasts GHOST_TICKS (packages/client/src/ghost-markers.ts), 120 ticks or 2 s, from the update
// that lost the enemy. The reads are a frame apart, a tick, so the margins below are whole ticks.
const GHOST_TICKS = 120;
const GHOST_MARGIN_TICKS = 10;

test('the ghost marker stays 120 ticks where the enemy was last seen, and ends with her still hidden', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);
  try {
    await enterSandboxRound(page, failed);
    await page.keyboard.down('KeyS');
    let hooks = await runUntil(page, 'Lumeth to be hidden', SOUTH_TICKS, (h) => !h.seen.includes(LUMETH));
    const leftAt = hooks.tick;
    await page.keyboard.up('KeyS');
    hooks = await runTicks(page, 2);
    expect(hooks.ghosts, 'a marker shows as she leaves sight').toContain(LUMETH);
    // Just before it ends it still shows, with her out of sight.
    hooks = await runTicks(page, GHOST_TICKS - GHOST_MARGIN_TICKS - (hooks.tick - leftAt));
    // A frame may run a tick or more than asked on a loaded host, so the margin is about ten ticks, not exactly ten.
    expect(hooks.tick - leftAt, 'ticks since she left sight').toBeLessThan(GHOST_TICKS);
    expect(hooks.ghosts, 'still showing 10 ticks before the end').toContain(LUMETH);
    expect(hooks.seen).not.toContain(LUMETH);
    // Just after it ended, she is still out of sight and the marker is gone.
    hooks = await runTicks(page, 2 * GHOST_MARGIN_TICKS);
    expect(hooks.ghosts, 'gone 10 ticks after the end').not.toContain(LUMETH);
    expect(hooks.seen, 'she is still hidden').not.toContain(LUMETH);
    expect(hooks.bars[LUMETH]).toBe('x');
    expect(cellAt(await floorBytes(page), LUMETH_CELL.x, LUMETH_CELL.y), 'and the floor under her still dark').toBe(255);
  } finally {
    expect(problems).toEqual([]);
  }
});

// The floor, once for each arena: the default match at the start of its round, at the screenshot viewport and the
// whole-arena view, and the same tick (to a frame) with the fog off beside it.
const ARENAS = ['arena01', 'arena02', 'arena03'] as const;
/** The human's spawn on each arena (`spawns.teamA[0]` of data/arenas/*.json), in metres. */
const HUMAN_SPAWN = { arena01: { x: -12, y: 2 }, arena02: { x: -11, y: 2 }, arena03: { x: -11, y: 2 } } as const;
/** The least share of the viewport's pixels that the dark floor must take from the picture of the fog off. */
const DARKER_SHARE_MIN = 0.03;
/**
 * The most it may take: a floor darkened whole, which is a texture that does not sample (an unsupported format
 * leaves it all dark), takes about half of the viewport. Read on the three arenas: 0.106 to 0.151.
 */
const DARKER_SHARE_MAX = 0.3;
/** How much darker, in 0 to 255 of the channels' sum over 3, a pixel must be to count as darkened. */
const DARKER_LEVELS = 20;

/** Loads the match at `address` with the clock paused, runs it to two ticks into the round, and screenshots it. */
async function roundPicture(page: Page, failed: Promise<never>, address: string, path?: string): Promise<Buffer> {
  await page.clock.install({ time: 0 });
  await page.goto(address);
  await orFail(page.waitForSelector('canvas[data-arena][data-tick]'), failed);
  await page.clock.pauseAt(PAUSE_AT_MS);
  await page.setViewportSize(PROBE_VIEWPORT);
  await runUntil(page, 'the round phase', WARMUP_BUDGET_TICKS, (h) => h.phase === 'round');
  await page.setViewportSize(SCREENSHOT_VIEWPORT);
  await runTicks(page, 2);
  return page.screenshot(path === undefined ? {} : { path });
}

/** How many pixels of `fogOn` are darker than the same pixel of `fogOff` by DARKER_LEVELS, and how many pixels there are. */
async function darkerPixels(page: Page, fogOn: Buffer, fogOff: Buffer): Promise<{ darker: number; pixels: number }> {
  return page.evaluate(
    async ({ on, off, levels }) => {
      const decode = async (base64: string): Promise<ImageData> => {
        const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('no 2d context');
        context.drawImage(bitmap, 0, 0);
        return context.getImageData(0, 0, canvas.width, canvas.height);
      };
      const [a, b] = [await decode(on), await decode(off)];
      if (a.width !== b.width || a.height !== b.height) throw new Error('the two pictures differ in size');
      let darker = 0;
      for (let i = 0; i < a.data.length; i += 4) {
        const sumOn = (a.data[i] ?? 0) + (a.data[i + 1] ?? 0) + (a.data[i + 2] ?? 0);
        const sumOff = (b.data[i] ?? 0) + (b.data[i + 1] ?? 0) + (b.data[i + 2] ?? 0);
        if (sumOff - sumOn >= 3 * levels) darker++;
      }
      return { darker, pixels: a.width * a.height };
    },
    { on: fogOn.toString('base64'), off: fogOff.toString('base64'), levels: DARKER_LEVELS },
  );
}

for (const id of ARENAS) {
  test(`darkens the floor the team does not see on ${id}`, async ({ page }, testInfo) => {
    test.setTimeout(TEST_TIMEOUT_MS);
    const { problems, failed } = watchProblems(page);
    const other = await page.context().newPage();
    const second = watchProblems(other);
    try {
      const address = `/?arena=${id}&zoom=1`;
      const picture = await roundPicture(page, failed, address, testInfo.outputPath(`fog-floor-${id}.png`));
      const hooks = await readHooks(page);
      expect(hooks.phase).toBe('round');
      expect(hooks.floor, 'the floor is drawn while the fog is on').toBe('on');
      const bytes = await floorBytes(page);
      expect(bytes).toHaveLength(FLOOR_COLS * FLOOR_ROWS);
      expect(bytes.every((byte) => byte === 0 || byte === 255), 'every cell is lit or dark').toBe(true);
      const dark = bytes.filter((byte) => byte === 255).length;
      expect(dark, `dark cells of ${id}: the blockers hide a part of the floor`).toBeGreaterThan(FLOOR_COLS * FLOOR_ROWS * 0.03);
      expect(dark, `dark cells of ${id}: and the allies see most of it`).toBeLessThan(FLOOR_COLS * FLOOR_ROWS * 0.7);
      // The human stands on her spawn at the start of the round (teamA[0] of data/arenas: (-12, 2) on arena01, (-11, 2)
      // on the other two): the hooks say where she is, and the cell that holds that point is lit.
      const spawn = HUMAN_SPAWN[id];
      expect(Number(hooks.p0x) / 100, `the human's x on ${id}`).toBeCloseTo(spawn.x, 2);
      expect(hooks.p0y / 100, `the human's y on ${id}`).toBeCloseTo(spawn.y, 2);
      expect(cellAt(bytes, spawn.x, spawn.y), 'the floor under the human is lit').toBe(0);

      // The same tick with the fog off: no floor, and the dark cells are darker pixels of the picture.
      const reference = await roundPicture(other, second.failed, `${address}${FOG_OFF}`);
      const off = await readHooks(other);
      expect(Math.abs(off.tick - hooks.tick), 'the two pictures are of the same tick, to a frame').toBeLessThanOrEqual(1);
      expect(off.floor, 'no floor with the fog off').toBe('off');
      const { darker, pixels } = await darkerPixels(page, picture, reference);
      console.log(`fog floor ${id}: ${dark} of ${bytes.length} cells dark, ${darker} of ${pixels} pixels darker (${(darker / pixels).toFixed(3)})`);
      expect(darker / pixels, `the share of ${pixels} pixels the floor darkens on ${id}`).toBeGreaterThan(DARKER_SHARE_MIN);
      expect(darker / pixels, `and the lit floor stays lit on ${id}`).toBeLessThan(DARKER_SHARE_MAX);
    } finally {
      expect(problems).toEqual([]);
      expect(second.problems).toEqual([]);
    }
  });
}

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

test('the fog-on live match: the sight, the floor refresh and the marks allocate under the limit', async ({ page }) => {
  test.setTimeout(FOG_ON_PROBE_TEST_TIMEOUT_MS);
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
      expect(read.floor, 'the unseen floor stayed drawn, so every window held its refreshes').toBe('on');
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

// The hide and show windows of the heap probe (the fifth test of the header). The sandbox is the scene, since the
// human can be walked across the line where the block at x = -8 hides Lumeth, and a window of 30 ticks is a walk of
// 2.75 m: from y = 2, south, Lumeth is hidden once y is under 1.4 m (by about the seventh tick, the block is on
// her segment from y = 1.4 down to y = -2.2), and north again from y = -0.75 she is seen by about the twenty-fourth.
// So every measured window holds one change of what the team sees: the view of Lumeth, her bar, her clip hook, the
// mask of the drawn champions, the floor's next refresh and the start (or the end) of her ghost marker. The engine
// is warmed up on the same walk first, since a path that has never run is in the interpreter and allocates there
// (a path that runs once in a window reads that, not the shipped code's figure).
const HIDE_WARM_UP_CYCLES = 12;
// South, north, south, north, south: the three even windows end with Lumeth hidden, the two odd ones with her seen.
const HIDE_WINDOW_KEYS = ['KeyS', 'KeyW', 'KeyS', 'KeyW', 'KeyS'] as const;
const HIDE_WINDOW_TICKS_MIN = 29;
const HIDE_WINDOW_TICKS_MAX = 31;

test('the fog-on hide and show windows: a view, a bar, a clip hook and a marker that change allocate under the limit', async ({ page }) => {
  test.setTimeout(PROBE_TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);
  try {
    let hooks = await enterSandboxRound(page, failed);
    expect(hooks.fog, 'the fog is on').toBe('on');
    const cdp = await openProbe(page);
    // Lumeth is in sight at the start of the round, so the first window is the one that hides her.
    expect(hooks.seen).toContain(LUMETH);
    const walk = async (key: string, run: () => Promise<void>): Promise<void> => {
      await page.keyboard.down(key);
      await run();
      await page.keyboard.up(key);
    };
    for (let cycle = 0; cycle < HIDE_WARM_UP_CYCLES; cycle++) {
      await walk('KeyS', () => runWindow(page));
      await walk('KeyW', () => runWindow(page));
    }
    hooks = await readHooks(page);
    expect(hooks.seen, 'the warm-up ends with her seen').toContain(LUMETH);

    const reads: Hooks[] = [hooks];
    const floors: number[] = [];
    await startSampling(cdp);
    for (const key of HIDE_WINDOW_KEYS) {
      await walk(key, () => runMarkedWindow(page));
      hooks = await readHooks(page);
      reads.push(hooks);
      floors.push(cellAt(await floorBytes(page), LUMETH_CELL.x, LUMETH_CELL.y));
      console.log(
        `heap probe fog hide window ${reads.length - 2} (${key}): tick ${hooks.tick}, drawn views ${hooks.seen.join(',')}, ghosts ${hooks.ghosts.join(',')}, bar2 ${hooks.bars[LUMETH]}`,
      );
    }
    const windows = await stopSampling(cdp, HIDE_WINDOW_KEYS.length);
    const measured = conclude('fog-hide', test.info().repeatEachIndex, windows);
    console.log(
      `heap probe fog hide counted bytes of the five windows: ${windows.map((w) => w.combat).join(' ')}; limit ${FOG_HIDE_ALLOCATION_LIMIT_BYTES}`,
    );

    // Each window ended where it should, so each held the change: hidden after a south walk, seen after a north one.
    HIDE_WINDOW_KEYS.forEach((key, index) => {
      const before = reads[index] as Hooks;
      const after = reads[index + 1] as Hooks;
      expect(after.tick - before.tick, `ticks of window ${index}`).toBeGreaterThanOrEqual(HIDE_WINDOW_TICKS_MIN);
      expect(after.tick - before.tick, `ticks of window ${index}`).toBeLessThanOrEqual(HIDE_WINDOW_TICKS_MAX);
      expect(after.phase, `the phase after window ${index}`).toBe('round');
      expect(after.floor, `the floor after window ${index}`).toBe('on');
      if (key === 'KeyS') {
        expect(after.seen, `window ${index} ends with Lumeth hidden`).not.toContain(LUMETH);
        expect(after.bars[LUMETH], `her bar after window ${index}`).toBe('x');
        expect(after.anims[LUMETH], `her clip hook after window ${index}`).toBe('x');
        expect(after.ghosts, `her ghost marker after window ${index}`).toContain(LUMETH);
        expect(floors[index], `the floor under her after window ${index}`).toBe(255);
      } else {
        expect(after.seen, `window ${index} ends with Lumeth seen`).toContain(LUMETH);
        expect(after.bars[LUMETH], `her bar after window ${index}`).toBe('100');
        expect(after.ghosts, `her ghost marker after window ${index}`).not.toContain(LUMETH);
        expect(floors[index], `the floor under her after window ${index}`).toBe(0);
      }
    });
    expect(measured.lowestOutsideSweep, 'the profiler saw too few allocations outside the sweep files').toBeGreaterThan(
      PROFILER_SANITY_BYTES,
    );
    expect(
      measured.asserted.combat,
      `combat code allocated ${JSON.stringify(measured.asserted.combatByFunction)}`,
    ).toBeLessThan(FOG_HIDE_ALLOCATION_LIMIT_BYTES);
  } finally {
    expect(problems).toEqual([]);
  }
});
