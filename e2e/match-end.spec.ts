import { expect, test, type Page } from '@playwright/test';
import { countPixels, expectRing, expectUncut, orFail, watchProblems, type ColourRange } from './support';

// Two tests on a dev-only time scale (`?timescale=100`, packages/client/src/dev-launch.ts):
// the default match played to its result screen, and the ring warning in the sandbox.
// Both pause the fake clock like match.spec.ts and run it in frames of 16 ms. At scale
// 100 one frame is 96 ticks, so a match of about 3000 ticks is some 30 frames, where
// the same match at scale 1 would be thousands of frames and fail the timeout. Reads
// come every 5 frames at the probe viewport, and every wait is a tick budget.
const SCALE = 100;
const FRAME_MS = 16;
const PAUSE_AT_MS = 60_000;
const STEP_FRAMES = 5;
const PROBE_VIEWPORT = { width: 320, height: 180 };
const SCREENSHOT_VIEWPORT = { width: 1280, height: 720 };
const LARGE_VIEWPORT = { width: 1920, height: 1080 };
// The buttons of the result rest this long (menus/result.ts).
const REST_MS = 500;
// The sim's clock, in ticks (spec section 4, rules.md section 1): the warmup, the round, and the 10 s countdown.
const WARMUP_TICKS = 180;
const ROUND_TICKS = 5400;
const TICK_RATE = 60;
const COUNTDOWN_TICKS = 600;
const SUDDEN_DEATH_TICKS = 1800;
const RING_START_M = 18;
const RING_END_M = 3;
// The match: this test's own run ended at tick 5184 on the bots of #137 (read in frames of
// 96 ticks, with an idle human; 4936 in the headless run of match-setup.test.ts; on 57dd52f
// it read 5184 too, with 5053 headless; 5476 headless on the bots of #213 and of #225 with the energy
// orb on since #224, and 5664 in this test on the bots of #225, which contest the orb: the
// first round that reaches tick 1200 is the one in which somebody could take it, and nobody does on
// this arena). Bot output moves with
// the bots package, so re-measure it when the bots change. The budget is 15 000 ticks. Its base is
// the headless 5476, the convention of every other row: 5476 plus two more rounds of about 1000
// each and one round to sudden death of about 7000 is 14 476 (13 936 on the 4936 of #137). Passing
// it fails the test.
const MATCH_BUDGET_TICKS = 15_000;
// The same budget in frames: at scale 100 a 16 ms frame runs 96 ticks, so 15 000 ticks
// are at most 157 frames, and the budget is that plus 25. Without the scale the match
// takes thousands of frames, and this fails the test at once, where the 60 s timeout
// alone would only fail it on a slow machine (a frame costs 2 ms here and 17 to 24 ms
// at this viewport on the CI runner).
const MATCH_BUDGET_FRAMES = Math.ceil(MATCH_BUDGET_TICKS / 96) + 25;
// The ring test needs 5581 ticks to the ring and 700 more to reach the human, 6300 in all.
const RING_BUDGET_TICKS = 8000;
const RING_BUDGET_FRAMES = 100;
// The human stands at (-12, 2): the ring passes it when its radius falls below sqrt(148) m.
const HUMAN_DISTANCE_M = Math.sqrt(12 * 12 + 2 * 2);
// Red pixels: the red edge is #ff4d4f at about 70 % over the dark background at its
// rim and fainter inwards. The box keeps green and blue under 100, which an orange
// edge (the energy colour) at that strength would pass. Anything else red in the
// picture (the enemy bars, the HUD text) is in the picture without the edge too.
const RED: ColourRange = { min: [140, 30, 30], max: [255, 100, 100] };
const TEST_TIMEOUT_MS = 60_000;
// The match test runs once per arena and team size. `query` leads the address and ends in `&` when it
// is not empty. The budgets of arena01 are the two constants above. arena02 has its own headless run
// (match-setup.test.ts, ARENA02_END_TICK) and its budget is built the same way: that tick plus
// two more rounds of about 1000 each and one round to sudden death of about 7000, rounded up to
// 1000: 5 794 + 2000 + 7000 = 14 794, so 15 000 ticks, and frames = ceil(15 000 / 96) + 25 = 182
// (the same 15 000 and 182 with the 5 381 of #213; 22 000 and 255 with the 12 191 of #137, 14 000
// and 171 with the 4198 of #98, 13 000 and 161 with the 3474 of #86; a first round of 6453 ticks
// went to sudden death since the dodge). The page reads 6144 at the end on the bots of #225.
// The 3v3 rows have their own headless runs (match-setup.test.ts, ARENA01_3V3_END_TICK and
// ARENA02_3V3_END_TICK) and the same formula with a longer round, since the longest non-sudden 3v3
// round measured is 4376 ticks on the bots of #225 (a healer on each team keeps a round going, and
// the dodge lengthens it; 2801 before the bots contested the orb), rounded up to 4400: end tick +
// 2 * 4400 + 7000, rounded up to 1000.
//   arena01: 7 557 + 8800 + 7000 = 23 357, so 24 000 ticks; frames = ceil(24 000 / 96) + 25 = 275.
//   arena02: 8 780 + 8800 + 7000 = 24 580, so 25 000 ticks; frames = ceil(25 000 / 96) + 25 = 286.
// (The same budgets and frames with the 10 470 and 11 903 of #213 and a term of 2900; the page ends
// at 7584 and 9024 on the bots of #225.)
// (On the bots of #137 they were 5 774 with 19 000 and 223, and 15 773 with 29 000 and 328; on the bots of #112 the figures were 5 349 with 17 000 and 203 on arena01, and 11 095 with 23 000
// and 265 on arena02; with two Quillons a side 12 431 with 23 000 and 265 on arena01, and 7 125 with
// 18 000 and 213 on arena02, and 10 631 with 21 000 and 244 and 7 119 in #86 and #96.)
// The headless runs end in a Defeat 0 : 3 on both arenas (round 3). The rows read the result off the page and log it next to those
// figures. The exact outcome is not pinned: the 2v2 rows derive it from the score the same way, and
// every bots change moves it. The headless match-setup tests log the end tick and fail once a match
// passes its budget. Each row logs its wall time, and a row over 40 s gets its own
// test.setTimeout. None does: the 3v3 rows ran in 0.7 s here (the runner's frame costs
// about ten times more, so about 7 s), under the 60 s default.
// The 1v1 row (#535) is a mirror match on an offered arena. The same setup ended headless at tick 3 817, its longest
// round 1244 ticks, so with the same formula: 3 817 + 2 * 1300 + 7000 = 13 417, so 14 000 ticks; frames =
// ceil(14 000 / 96) + 25 = 171. The page ended at tick 4224.
const ROWS = [
  { id: 'quarry', size: 1, query: 'champion=quillon&arena=quarry&teamsize=1&opponent=quillon&', budgetTicks: 14_000, budgetFrames: 171 },
  { id: 'arena01', size: 2, query: 'arena=arena01&', budgetTicks: MATCH_BUDGET_TICKS, budgetFrames: MATCH_BUDGET_FRAMES },
  { id: 'arena02', size: 2, query: 'arena=arena02&', budgetTicks: 15_000, budgetFrames: 182 },
  { id: 'arena01', size: 3, query: 'arena=arena01&teamsize=3&', budgetTicks: 24_000, budgetFrames: 275, expected: 'Defeat 0 : 3 at about tick 7 557' },
  { id: 'arena02', size: 3, query: 'arena=arena02&teamsize=3&', budgetTicks: 25_000, budgetFrames: 286, expected: 'Defeat 0 : 3 at about tick 8 780' },
] as const;

interface Hooks {
  tick: number;
  phase: string;
  round: number;
  /** "a : b" and "first to N" of the round score element. */
  score: string;
  firstTo: number;
  resultVisible: string | null;
  title: string;
  resultScore: string;
  /** `data-bar0` to `data-bar6` that exist on the canvas, as the ids. */
  barIds: number[];
  ring: {
    visible: string | null;
    counting: string | null;
    outside: string | null;
    countdown: string;
    radius: string;
    distance: string;
  };
}

async function readHooks(page: Page): Promise<Hooks> {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) throw new Error('no canvas');
    const d = canvas.dataset;
    const text = (selector: string): string => document.querySelector(selector)?.textContent ?? '';
    const scoreElement = document.querySelector('[data-hud="round-score"]');
    const ring = document.querySelector('[data-hud="ring-warning"]');
    return {
      tick: Number(d['tick']),
      phase: d['phase'] ?? '',
      round: Number(d['round']),
      score: scoreElement?.querySelector('[data-part="score"]')?.textContent ?? '',
      firstTo: Number(/first to (\d+)/.exec(scoreElement?.textContent ?? '')?.[1]),
      resultVisible: document.querySelector('[data-screen="result"]')?.getAttribute('data-visible') ?? null,
      title: text('[data-screen="result"] [data-part="title"]'),
      resultScore: text('[data-screen="result"] [data-part="score"]'),
      barIds: [0, 1, 2, 3, 4, 5, 6].filter((id) => d[`bar${id}`] !== undefined),
      ring: {
        visible: ring?.getAttribute('data-visible') ?? null,
        counting: ring?.getAttribute('data-counting') ?? null,
        outside: ring?.getAttribute('data-outside') ?? null,
        countdown: text('[data-part="ring-countdown"]'),
        radius: text('[data-part="ring-radius"]'),
        distance: text('[data-part="ring-distance"]'),
      },
    };
  });
}

/** The scoreboard's visibility and its two columns, and the canvas's own count of deaths. */
async function readTotals(page: Page): Promise<{ visible: string | null; kills: number[]; deaths: number[]; hook: number }> {
  return page.evaluate(() => {
    const board = document.querySelector('[data-hud="scoreboard"]');
    const column = (part: string): number[] =>
      [...(board?.querySelectorAll(`[data-row]:not([data-row="header"]) [data-part="${part}"]`) ?? [])].map((cell) =>
        Number(cell.textContent),
      );
    return {
      visible: board?.getAttribute('data-visible') ?? null,
      kills: column('kills'),
      deaths: column('deaths'),
      hook: Number(document.querySelector('canvas')?.dataset['deaths']),
    };
  });
}

/**
 * The scoreboard of a match that is over, with Tab held: the numbers of all six champions, and it fits at both
 * sizes with no cut text, also with the widest texts a long match could bring. Leaves the smaller viewport.
 */
async function expectBoardFits(page: Page, shot: string, largeShot: string): Promise<void> {
  const cells = (part: string) => page.locator(`[data-hud="scoreboard"] [data-row]:not([data-row="header"]) [data-part="${part}"]`);
  expect((await cells('damage').allTextContents()).every((text) => /^\d+$/.test(text)), 'every damage is told').toBe(true);
  expect((await cells('healing').allTextContents()).every((text) => /^\d+$/.test(text)), 'every healing is told').toBe(true);
  expect((await cells('hit-rate').allTextContents()).join(' ')).toMatch(/\d+%/);
  /** The cells that are cut, wrapped or off the screen. */
  const misfits = () =>
    page.evaluate(() => {
      const board = document.querySelector('[data-hud="scoreboard"]') as HTMLElement;
      const outer = board.getBoundingClientRect();
      const out: string[] = [];
      if (outer.left < 0 || outer.top < 0 || outer.right > innerWidth || outer.bottom > innerHeight) out.push('the board');
      for (const cell of board.querySelectorAll('[data-row] > *')) {
        const range = document.createRange();
        range.selectNodeContents(cell);
        const box = cell.getBoundingClientRect();
        const lines = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
        const text = range.getBoundingClientRect();
        if (lines > 1 || text.width > box.width + 0.5) out.push(`${cell.parentElement?.getAttribute('data-row')} ${cell.getAttribute('data-part')}`);
      }
      return out;
    });
  for (const [viewport, path] of [[LARGE_VIEWPORT, largeShot], [SCREENSHOT_VIEWPORT, shot]] as const) {
    await page.setViewportSize(viewport);
    expect(await misfits(), `at ${viewport.width}`).toEqual([]);
    await page.screenshot({ path });
  }
  await page.evaluate(() => {
    const widest = { name: 'Brimwick', state: 'Alive', kills: '88', deaths: '88', damage: '88888', healing: '88888', 'hit-rate': '100%' };
    for (const row of document.querySelectorAll('[data-hud="scoreboard"] [data-row]:not([data-row="header"])')) {
      for (const [part, text] of Object.entries(widest)) (row.querySelector(`[data-part="${part}"]`) as Element).textContent = text;
    }
  });
  for (const viewport of [LARGE_VIEWPORT, SCREENSHOT_VIEWPORT]) {
    await page.setViewportSize(viewport);
    expect(await misfits(), `the widest texts at ${viewport.width}`).toEqual([]);
  }
}

async function runFrames(page: Page, frames: number): Promise<void> {
  await page.clock.runFor(frames * FRAME_MS);
}

/**
 * Opens the page on a paused clock at the probe viewport. The clock is paused
 * before the page loads, unlike match.spec.ts, since at a time scale every frame the
 * page runs on its own is 96 ticks of the match, and a slow load would play some of it
 * before the first read.
 */
async function open(page: Page, address: string, failed: Promise<never>): Promise<void> {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(PAUSE_AT_MS);
  await page.setViewportSize(PROBE_VIEWPORT);
  await page.goto(address);
  await orFail(page.waitForSelector('canvas[data-arena][data-tick]'), failed);
}

/**
 * Runs 5-frame steps and reads after each, calling `onRead` with every read
 * (including the first) until `done` holds, and fails past the tick or frame budget. Returns
 * the last read and the frames run.
 */
async function runUntil(
  page: Page,
  label: string,
  budgetTicks: number,
  budgetFrames: number,
  done: (hooks: Hooks) => boolean,
  onRead: (hooks: Hooks) => void,
): Promise<{ hooks: Hooks; frames: number }> {
  let hooks = await readHooks(page);
  const start = hooks.tick;
  let frames = 0;
  for (;;) {
    onRead(hooks);
    if (done(hooks)) return { hooks, frames };
    expect(hooks.tick - start, `${label}: not reached within ${budgetTicks} ticks`).toBeLessThanOrEqual(budgetTicks);
    expect(frames, `${label}: not reached within ${budgetFrames} frames, is the time scale on?`).toBeLessThanOrEqual(
      budgetFrames,
    );
    await runFrames(page, STEP_FRAMES);
    frames += STEP_FRAMES;
    hooks = await readHooks(page);
  }
}

for (const arena of ROWS) {
  const title =
    arena.size !== 3
      ? `plays the ${arena.size === 1 ? '1v1 mirror' : 'default'} match on ${arena.id} to the result screen and plays it again`
      : `plays the 3v3 match on ${arena.id} to the result screen and changes the champion there`;
  test(title, async ({ page }, testInfo) => {
    test.setTimeout(TEST_TIMEOUT_MS);
    const { problems, failed } = watchProblems(page);

    try {
      const startedAt = Date.now();
      await open(page, `/?${arena.query}timescale=${SCALE}`, failed);

      // The human sends no input. Until the phase is matchEnd the result stays hidden.
      const { hooks, frames } = await runUntil(
        page,
        'the match end',
        arena.budgetTicks,
        arena.budgetFrames,
        (h) => h.phase === 'matchEnd',
        (h) => {
          if (h.phase !== 'matchEnd') expect(h.resultVisible, `the result at tick ${h.tick}, phase ${h.phase}`).toBe('false');
        },
      );

      // The result is up, with Victory exactly when the local score reached "first to N".
      const [local, other] = hooks.score.split(' : ').map(Number) as [number, number];
      expect(hooks.resultVisible).toBe('true');
      expect(await page.locator('[data-screen="result"]').isVisible()).toBe(true);
      expect(hooks.firstTo).toBe(3);
      expect(hooks.title).toBe(local === hooks.firstTo ? 'Victory' : 'Defeat');
      expect(hooks.resultScore, 'the result score is the HUD score').toBe(hooks.score);
      expect(Math.max(local, other)).toBe(hooks.firstTo);
      expect(hooks.round, 'every won round was played').toBeGreaterThanOrEqual(local + other);
      console.log(
        `match end on ${arena.id} ${arena.size}v${arena.size}: tick ${hooks.tick}, score ${hooks.score}, ${hooks.title}, ${frames} frames, ${Date.now() - startedAt} ms${'expected' in arena ? `, headless ${arena.expected}` : ''}`,
      );
      // One bar hook per champion, and no more.
      expect(hooks.barIds, 'the bar hooks').toEqual(Array.from({ length: 2 * arena.size }, (_, id) => id));

      // The scoreboard works in every phase, so over the result too: held at the match end
      // it shows the final tally. Every death counts for its victim, so the deaths column is the
      // canvas's own count of deaths, and a ring death credits no kill, so the kills column is at
      // most that. (The scoreboard's rows are hud.spec.ts's.) Tab up hides it again.
      if (arena.id === 'quarry' || (arena.id === 'arena01' && arena.size === 2)) {
        await page.keyboard.down('Tab');
        const held = await readTotals(page);
        if (arena.size === 1) {
          const row = (team: string) => page.locator(`[data-hud="scoreboard"] [data-team="${team}"]`);
          for (const team of ['ally', 'enemy']) await expect(row(team).locator('[data-part="name"]')).toHaveText(['Quillon']);
          expect(held.deaths, 'each death decided a round for the other one').toEqual([other, local]);
        }
        expect(held.visible, 'the scoreboard at the match end').toBe('true');
        expect(held.deaths).toHaveLength(2 * arena.size);
        expect(held.deaths.reduce((sum, count) => sum + count, 0), 'the deaths column sums to data-deaths').toBe(held.hook);
        expect(held.hook, 'a match has deaths').toBeGreaterThan(0);
        expect(held.kills.reduce((sum, count) => sum + count, 0), 'no more kills than deaths').toBeLessThanOrEqual(held.hook);
        await page.keyboard.up('Tab');
        expect((await readTotals(page)).visible).toBe('false');
      }

      await page.setViewportSize(SCREENSHOT_VIEWPORT);
      await runFrames(page, 2);
      const result = page.locator('[data-screen="result"]');
      const button = (action: string) => result.locator(`[data-action="${action}"]`);
      await expect(result.locator('button')).toHaveText(['Play again', 'Change champion or arena', 'Back to start']);
      await expectRing(page);
      const search = new URL(page.url()).search;
      await page.evaluate(() => {
        (window as unknown as { __old: true }).__old = true;
      });
      const old = () => page.evaluate(() => (window as unknown as { __old?: true }).__old === true);
      /** A mouse click where the button is: `locator.click` would wait until it takes clicks. */
      const clickAt = async (action: string) => {
        const box = (await button(action).boundingBox())!;
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      };

      // A click at once does nothing: it may still be on its way from the match.
      await clickAt('again');
      expect(await old()).toBe(true);
      await runFrames(page, Math.ceil(REST_MS / FRAME_MS));
      await expect(button('again')).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(result).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      for (const [viewport, shot] of [[LARGE_VIEWPORT, 'result-1080.png'], [SCREENSHOT_VIEWPORT, 'result.png']] as const) {
        await page.setViewportSize(viewport);
        await expectUncut(page);
        if (arena.id === 'arena01' && arena.size === 2) await page.screenshot({ path: testInfo.outputPath(shot) });
      }

      const bars = async (id: string = arena.id) => {
        await orFail(page.waitForSelector(`canvas[data-arena="${id}"][data-bar${2 * arena.size - 1}]`), failed);
        const fresh = await readHooks(page);
        expect(fresh.barIds, 'the bars of the new match').toEqual(Array.from({ length: 2 * arena.size }, (_, id) => id));
        expect(fresh.resultVisible).toBe('false');
        expect(fresh.phase).not.toBe('matchEnd');
      };
      if (arena.size !== 3) {
        // "Play again" is one click to the same setup.
        await clickAt('again');
        await orFail(page.waitForFunction(() => (window as unknown as { __old?: true }).__old !== true), failed);
        await bars();
        expect(new URL(page.url()).search).toBe(search);
      } else {
        const champions = page.locator('[data-screen="champions"]');
        // Back returns to the result.
        await button('change').click();
        await expect(champions).toBeVisible();
        await champions.locator('[data-action="back"]').click();
        await expect(button('change')).toBeFocused();
        // Tab moves the focus on the champion screen, and shows the scoreboard on the result.
        await page.keyboard.down('Tab');
        expect((await readTotals(page)).visible).toBe('true');
        await expect(button('change')).toBeFocused();
        await expectBoardFits(page, testInfo.outputPath('scoreboard-3v3.png'), testInfo.outputPath('scoreboard-3v3-1080.png'));
        await page.keyboard.up('Tab');
        await button('change').click();
        const focused = await champions.locator(':focus').getAttribute('data-champion');
        await page.keyboard.press('Tab');
        await expect(champions.locator(`[data-champion="${focused}"]`)).not.toBeFocused();
        expect((await readTotals(page)).visible).toBe('false');
        // Quillon with the same teams and bots. He has 120 health. The screen lists the offered arenas only, so
        // from a test arena it has the first of them chosen.
        await champions.locator('[data-champion="quillon"]').click();
        await champions.locator('[data-action="start"]').click();
        await orFail(page.waitForFunction(() => (window as unknown as { __old?: true }).__old !== true), failed);
        await bars('quarry');
        expect(new URL(page.url()).search).toBe('?champion=quillon&difficulty=normal&arena=quarry&teamsize=3');
        expect(await page.locator('[data-hud="health-bar"] [data-part="health-text"]').textContent()).toBe('120 / 120');
      }
    } finally {
      expect(problems).toEqual([]);
    }
  });
}

/** The sim's ring radius in metres at a tick, from the rules (the ring is made at 180 + 5400 ticks, and shrinks over 1800). */
function simRadius(tick: number): number {
  const e = tick - (WARMUP_TICKS + ROUND_TICKS + 1);
  if (e <= 0) return RING_START_M;
  if (e >= SUDDEN_DEATH_TICKS) return RING_END_M;
  return RING_START_M + ((RING_END_M - RING_START_M) * e) / SUDDEN_DEATH_TICKS;
}

test('warns of the ring in the sandbox: a countdown, the falling radius, and the red edge outside', async ({ page }, testInfo) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);

  try {
    const startedAt = Date.now();
    // The sandbox: champion 3 has no kit, so nobody can die before the ring.
    await open(page, `/?scene=sandbox&timescale=${SCALE}`, failed);

    const radii: number[] = [];
    const outsideReads: boolean[] = [];
    let counted = 0;
    const { hooks, frames } = await runUntil(
      page,
      'the red edge',
      RING_BUDGET_TICKS,
      RING_BUDGET_FRAMES,
      (h) => h.ring.outside === 'true',
      (h) => {
        if (h.phase !== 'round') return;
        const roundTick = h.tick - WARMUP_TICKS;
        if (roundTick < ROUND_TICKS - COUNTDOWN_TICKS) {
          // Hidden until the countdown starts, 600 ticks before the ring.
          expect(h.ring.visible, `the warning at tick ${h.tick}`).toBe('false');
          return;
        }
        expect(h.ring.visible, `the warning at tick ${h.tick}`).toBe('true');
        if (h.ring.counting === 'true') {
          // 10 down to 1, from the ticks left in the round.
          expect(Number(h.ring.countdown), `the countdown at tick ${h.tick}`).toBe(
            Math.max(1, Math.ceil((ROUND_TICKS - roundTick) / TICK_RATE)),
          );
          expect(h.ring.outside).toBe('false');
          counted++;
          return;
        }
        // The ring exists: the radius text is the sim radius at this tick, within 0.1 m.
        const radius = Number.parseFloat(h.ring.radius);
        expect(h.ring.radius).toMatch(/^\d+\.\d m$/);
        expect(Math.abs(radius - simRadius(h.tick)), `the radius at tick ${h.tick}`).toBeLessThanOrEqual(0.1);
        if (radii.length > 0) expect(radius, 'the radius falls from read to read').toBeLessThan(radii[radii.length - 1] as number);
        radii.push(radius);
        // The human is outside once the radius passes its distance from the centre.
        if (h.ring.outside === 'false') {
          expect(radius, `inside at ${radius} m`).toBeGreaterThanOrEqual(HUMAN_DISTANCE_M - 0.1);
        } else {
          expect(radius, `outside at ${radius} m`).toBeLessThanOrEqual(HUMAN_DISTANCE_M + 0.1);
        }
        outsideReads.push(h.ring.outside === 'true');
      },
    );
    expect(counted, 'a read landed in the countdown').toBeGreaterThanOrEqual(1);
    expect(radii.length, 'a read landed between the ring and the edge').toBeGreaterThanOrEqual(1);
    // The flag flipped once, from false to true, and the distance is the distance past the edge.
    expect(outsideReads.filter((outside) => !outside).length).toBeGreaterThanOrEqual(1);
    expect(outsideReads.at(-1)).toBe(true);
    expect(outsideReads.indexOf(true)).toBe(outsideReads.length - 1);
    const past = Number.parseFloat(hooks.ring.distance);
    expect(hooks.ring.distance).toMatch(/^\d+\.\d m$/);
    expect(Math.abs(past - (HUMAN_DISTANCE_M - Number.parseFloat(hooks.ring.radius)))).toBeLessThanOrEqual(0.15);

    // The picture: the red edge adds red pixels to the screen (the enemy bar is the other red).
    await page.setViewportSize(SCREENSHOT_VIEWPORT);
    await runFrames(page, 2);
    const outsidePicture = await page.screenshot({ path: testInfo.outputPath('ring.png') });
    const now = await readHooks(page);
    expect(now.ring.outside, 'still outside when the picture was taken').toBe('true');
    const withoutEdge = (await countPixels(page, await pictureWithoutEdge(page), [RED])).matches[0] ?? NaN;
    const withEdge = (await countPixels(page, outsidePicture, [RED])).matches[0] ?? NaN;
    // The floor is far under the edge: the 1.5u spread band alone is about
    // 2 x (1280 + 720) x 19 = 76 000 px at 1280x720 (u is 12.8 px), and the picture
    // measured about 96 000 red pixels more than the one without it.
    expect(withEdge - withoutEdge, 'the red edge shows').toBeGreaterThan(5000);
    console.log(
      `ring: outside at tick ${hooks.tick}, radius ${hooks.ring.radius}, ${withEdge - withoutEdge} red edge pixels, ${frames} frames, ${Date.now() - startedAt} ms`,
    );
  } finally {
    expect(problems).toEqual([]);
  }
});

/** A picture of the same moment with the red edge switched off, for the baseline of red pixels. */
async function pictureWithoutEdge(page: Page): Promise<Buffer> {
  await page.addStyleTag({ content: '[data-hud="ring-warning"][data-outside="true"] { box-shadow: none !important; }' });
  return page.screenshot();
}
