import { expect, test, type Page } from '@playwright/test';
import {
  COMBAT_ALLOCATION_LIMIT_BYTES,
  PROBE_VIEWPORT,
  PROFILER_SANITY_BYTES,
  framesUntilPreview,
  measureWindows,
  openProbe,
  pickSteadyLow,
  runWindow,
} from './heap-probe';
import { FOG_OFF, colourNear, countPixels, orFail, watchProblems } from './support';

// The canvas hooks the client writes. All ticks come from data-tick, so no
// assertion depends on how fast the machine is.
interface Hooks {
  tick: number;
  projectiles: number;
  areas: number;
  hits: number;
  deaths: number;
  rings: number;
  flashing: string[];
  bars: string[];
  debugShots: number;
  /** The match phase, the sim's own string. */
  phase: string;
  /** `data-ready` of the M1 icon. */
  m1Ready: string | null;
  /** The visible kill-feed lines, "killer > victim", oldest first. */
  killFeed: string[];
  /** `data-anim0` to `data-anim3`: what each champion's clips play, one of the nine texts. */
  anims: string[];
}

// Playwright's clock fires a frame every 16 ms of fake time and the sim ticks
// every 16.67 ms, so a frame of 17 ms runs about one tick.
const FRAME_MS = 17;
// Far ahead of the page's own clock, which starts at 0, so the pause happens
// as soon as the page is ready, however slow the load was.
const PAUSE_AT_MS = 60_000;
const WHITE = colourNear([255, 255, 255], 5);
// The impact ring colour #ffd23f.
const RING = colourNear([0xff, 0xd2, 0x3f], 8);
// The recoverable band of an enemy's world bar, ENEMY_BAND_COLOUR #ff7d7d (health-bars.ts), the lighter shade of the
// enemy bar beside the damage taken (#355).
const ENEMY_BAND = colourNear([0xff, 0x7d, 0x7d], 10);
// The least pixels of that band in the picture of the first hit: a quarter of a bar of 1.3 m on the whole arena at
// 1280x720 is a segment of about 11 by 6 pixels, 50 of them in the box (measured), and 0 before the hit.
const BAND_PIXELS_MIN = 20;
// Champion 2 is the first enemy and the target of the F4 shots.
const TARGET = 2;
const SHOTS = 8;
// RING_TICKS in the client's impact-rings.ts: how long a ring lives, in sim ticks.
const RING_TICKS = 18;
// The Attack clip is 24 ticks long (0.4 s), and Idle returns within 6 more; the Death clip is 60
// ticks (1 s).
const ATTACK_TICKS = 24;
const DEATH_TICKS = 60;
// Ticks of slack after a ring's life, for the frame that retires it.
const RING_SLACK_TICKS = 4;

async function readHooks(page: Page): Promise<Hooks> {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) throw new Error('no canvas');
    const d = canvas.dataset;
    const list = (value: string | undefined): string[] => (value ? value.split(',') : []);
    // One hook per champion, data-bar0 to data-bar3: the fill percent, x for a hidden bar.
    const bars = [0, 1, 2, 3].map((id) => d[`bar${id}`] ?? '');
    return {
      tick: Number(d['tick']),
      projectiles: Number(d['projectiles']),
      areas: Number(d['areas']),
      hits: Number(d['hits']),
      deaths: Number(d['deaths']),
      rings: Number(d['rings']),
      flashing: list(d['flashing']),
      bars,
      debugShots: Number(d['debugShots']),
      phase: d['phase'] ?? '',
      m1Ready: document.querySelector('[data-slot="M1"]')?.getAttribute('data-ready') ?? null,
      anims: [0, 1, 2, 3].map((id) => d[`anim${id}`] ?? ''),
      killFeed: [...document.querySelectorAll('[data-line][data-visible="true"]')].map(
        (line) =>
          `${line.querySelector('[data-part="killer"]')?.textContent} > ${line.querySelector('[data-part="victim"]')?.textContent}`,
      ),
    };
  });
}

/** Runs one frame at a time until `done` holds, and fails if the sim passes the tick budget. */
async function runUntil(
  page: Page,
  label: string,
  budgetTicks: number,
  done: (hooks: Hooks) => boolean,
): Promise<Hooks> {
  let hooks = await readHooks(page);
  const start = hooks.tick;
  for (;;) {
    if (done(hooks)) return hooks;
    expect(hooks.tick - start, `${label}: not reached within ${budgetTicks} ticks`).toBeLessThanOrEqual(
      budgetTicks,
    );
    await page.clock.runFor(FRAME_MS);
    hooks = await readHooks(page);
  }
}

/** Runs the frames for `ticks` ticks in one call, then finishes frame by frame if the sim is behind. */
async function runTicks(page: Page, ticks: number): Promise<Hooks> {
  const target = (await readHooks(page)).tick + ticks;
  await page.clock.runFor(ticks * FRAME_MS);
  return runUntil(page, `${ticks} ticks`, ticks + 5, (hooks) => hooks.tick >= target);
}

// A shot flies 27 m at 10 m/s, 162 ticks or 5.4 windows, from the spawn to the
// east boundary.
const WINDOWS_PER_FLIGHT = 6;
// Volleys the engine warms up on before the measured one. The depth does not
// change the bad mode of the heap probe (decision 9 of batch #32: 4 and 8
// volleys read alike), so the warm-up is the short one, 12 s less on the runner.
const WARM_UP_VOLLEYS = 4;
// Hargrim's M1 recasts every 36 ticks, its cooldown (data/kits/hargrim.json), so a held M1 draws a preview
// within this many frames.
const M1_PERIOD_TICKS = 40;
// Wheel steps of 0.1 from zoom 1 to the start zoom 0.2 of a small arena (packages/client/src/camera.ts, START_ZOOM).
const PROBE_ZOOM_STEPS = 8;
// Five windows measured right after the volley, with no settle window: 150 ticks, all
// of them before the first shot ends (162). The asserted figure is the second-lowest of
// windows 1 to 4 (#378, see testing.md; it was the median of five before): window 0 holds
// the first frame's acquire of the volley's eight views and reads 636 to 1176 B counted
// (see COMBAT_ALLOCATION_LIMIT_BYTES), and a one-off spike in another function can land in
// any window, so the worst window is not a stable figure. The second-lowest of the other
// four is: one or two spiked windows do not move it, and a regression raises all of them.
const MEASURED_WINDOWS = 5;
// The viewport of the screenshots, which is also the default of playwright.config.ts.
const SCREENSHOT_VIEWPORT = { width: 1280, height: 720 };
// The warmup is 180 ticks, WARMUP_TICKS in the sim.
const WARMUP_BUDGET_TICKS = 200;
// The CI job timed out at the default 30 s on 2026-10-02 (run 36967340392). On the runner (2 cores, SwiftShader) steps
// 1 to 7 take about 45 s, because a frame renders in 105 to 210 ms at 1280x720 and each tick-exact frame also pays a
// hook read of 32 to 75 ms. Step 8 took about 30 s at 320x180 with 8 warm-up volleys, where a frame is 17 to 24 ms, and
// about 18 s with 4. That is about 63 s in all, plus the warmup wait of step 1 (180 ticks at 320x180, about 5 s), so
// 240 s is a margin of more than 3x. The runner read 1.1 min for it (job 152065770376). The case plays its frames on
// the paused clock, so on a loaded host the wall time is the cost of its frames: 21 s alone on the Linux host of #451,
// and beside two other `npm run e2e` loops (three workers each) on a six-core Linux host (load average 33 to 62) 2.5 to
// 3.4 min in 12 runs of the full suite (2 were cut at 240 s) and 2.6 to 3.5 min alone in one worker beside them; 4.1
// min in the loops of #426 at load 50 to 75. With the new timeout it read 1.7 to 2.9 min. The timeout is 600 s: more
// than twice 4.1 min (492 s), and no reading is past half of it (300 s). The hold-V case below shares it and read 59 to
// 138 s in the same runs.
const TEST_TIMEOUT_MS = 600_000;

/**
 * Eight shots in the same frame. A key press is dispatched in the page before
 * its call returns, and the shot count is read back, so every shot is in the
 * state before the next window runs.
 */
async function fireVolley(page: Page): Promise<void> {
  const before = (await readHooks(page)).debugShots;
  for (let shot = 0; shot < SHOTS; shot++) await page.keyboard.press('F4');
  expect((await readHooks(page)).debugShots, 'every F4 press of the volley fired').toBe(before + SHOTS);
}

// No retries: the asserted figure is the second-lowest of windows 1 to 4, which a one-off JIT
// spike in one or two windows does not move (the spikes of the isolation, 5 attempts of 24 on
// the runner, were each in one window), and a regression of the sizes measured (992 B
// and up, see COMBAT_ALLOCATION_LIMIT_BYTES) raises every window. The global retries
// stay 0 in playwright.config.ts.

/**
 * The picture above is the whole arena, so the page opens at zoom 1. The probe then zooms in, by
 * wheel steps, to the start zoom of a match there (0.2): the windows run the follow update on a zoomed camera,
 * which is the one a player has, and the camera module must still read 0 B (client.md, Camera).
 */
async function zoomInForTheProbe(page: Page): Promise<void> {
  for (let step = 0; step < PROBE_ZOOM_STEPS; step++) await page.mouse.wheel(0, -100);
  const zoom = await page.evaluate(() => document.querySelector('canvas')?.getAttribute('data-zoom'));
  expect(zoom, 'the wheel zoomed in to the start zoom').toBe('0.2');
}

test('the F4 debug shot hits, flashes, rings, kills and leaves no views behind', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);

  try {
    // 1. A paused clock, so every frame below is one the test ran. The dev-only
    // sandbox is the probe scene: the roster of this test with match flow and the
    // two kits, where only champion 3 is a bot and has no kit, so nothing hurts the
    // others. The warmup locks the champions for 180 ticks, which run at the small
    // viewport, since a frame there costs a sixteenth of the pixels.
    await page.clock.install({ time: 0 });
    // The fog is off: the spec reads every champion's hooks and its limit was set on a frame that draws them all.
    await page.goto(`/?scene=sandbox&zoom=1${FOG_OFF}`);
    await orFail(page.waitForSelector('canvas[data-arena][data-tick]'), failed);
    expect(await page.locator('canvas').getAttribute('data-fog'), 'the probe runs with the fog off').toBe('off');
    await page.clock.pauseAt(PAUSE_AT_MS);
    const cdp = await openProbe(page);
    await page.setViewportSize(PROBE_VIEWPORT);
    await runUntil(page, 'the round phase', WARMUP_BUDGET_TICKS, (h) => h.phase === 'round');
    await page.setViewportSize(SCREENSHOT_VIEWPORT);

    // 2. The baseline picture has no flash and no ring.
    const baseline = await countPixels(page, await page.screenshot(), [WHITE, RING, ENEMY_BAND]);
    const [baselineWhite = NaN, baselineRing = NaN, baselineBand = NaN] = baseline.matches;
    let hooks = await readHooks(page);
    expect(hooks.projectiles).toBe(0);
    expect(hooks.hits).toBe(0);
    expect(hooks.bars).toEqual(['100', '100', '100', '100']);
    // Nobody has moved or cast yet. The bot (champion 3) may already be walking.
    expect(hooks.anims.slice(0, 3)).toEqual(['Idle', 'Idle', 'Idle']);

    // 2b. M1 once, before the probe hook runs: Hargrim's arc is an Attack, which the clips play
    // from the tick of the cast (within 3 ticks of the press) and which is over within 30. The
    // button goes up right after, so the 36-tick cooldown allows no second cast.
    await page.mouse.down();
    hooks = await runUntil(page, 'the Attack', 3, (h) => h.anims[0] === 'Idle+Attack');
    await page.mouse.up();
    expect(hooks.anims[0]).toBe('Idle+Attack');
    hooks = await runUntil(page, 'the end of the Attack', ATTACK_TICKS + 6, (h) => h.anims[0] === 'Idle');
    expect(hooks.anims[0]).toBe('Idle');
    // The two champions without a kit or a bot stood in Idle all along (champion 3 is a bot, which walks).
    expect(hooks.anims.slice(1, 3)).toEqual(['Idle', 'Idle']);

    // 3. F4 spawns between steps, so only the array diff can show the shot.
    await page.keyboard.press('F4');
    await runTicks(page, 1);
    hooks = await readHooks(page);
    expect(hooks.projectiles).toBe(1);
    expect(hooks.debugShots).toBe(1);
    for (let shot = 1; shot < SHOTS; shot++) {
      await page.keyboard.press('F4');
      await runTicks(page, 1);
    }
    hooks = await readHooks(page);
    expect(hooks.projectiles).toBe(SHOTS);
    expect(hooks.debugShots).toBe(SHOTS);

    // 4. The first hit: the picture shows a white champion and a yellow ring.
    hooks = await runUntil(page, 'the first hit', 200, (h) => h.hits >= 1);
    const combat = await page.screenshot({ path: test.info().outputPath('combat.png') });
    const picture = await countPixels(page, combat, [WHITE, RING, ENEMY_BAND]);
    const [white = NaN, ring = NaN, band = NaN] = picture.matches;
    expect(picture.distinctColours).toBeGreaterThan(16);
    expect(white - baselineWhite).toBeGreaterThanOrEqual(150);
    expect(ring - baselineRing).toBeGreaterThanOrEqual(50);
    // The hit took 25 percent of the target's health, so its band shows as a lighter segment after the fill. No bar
    // has one in the baseline, and the three other champions lose nothing in this scene.
    expect(baselineBand, 'no band before the first hit').toBe(0);
    expect(band - baselineBand, 'the band of the hit shows on the enemy bar').toBeGreaterThanOrEqual(BAND_PIXELS_MIN);
    expect(hooks.flashing).toContain(String(TARGET));
    expect(hooks.bars[TARGET]).toBe(String(100 - 25 * hooks.hits));
    expect(hooks.rings, 'a ring shows right after the hit').toBeGreaterThanOrEqual(1);
    // The shot of champion 0 staggers the target, which stands in Idle: Hit.
    expect(hooks.anims[TARGET], 'the first hit plays Hit').toBe('Idle+Hit');
    expect(hooks.anims[1]).toBe('Idle');

    // 5. The fourth hit kills it, and its bar goes away.
    hooks = await runUntil(page, 'the death', 60, (h) => h.deaths >= 1);
    expect(hooks.deaths).toBe(1);
    expect(hooks.bars[TARGET]).toBe('x');
    // The kill feed names the killer (champion 0, Hargrim) and the victim (champion 2, Lumeth).
    expect(hooks.killFeed).toEqual(['Hargrim > Lumeth']);
    expect(hooks.anims[TARGET], 'the death plays Death').toBe('Death');
    expect(hooks.anims[1]).toBe('Idle');
    const deathTick = hooks.tick;

    // 6. The other shots pass through the dead champion and end at the east
    // boundary, and their views end with them.
    hooks = await runUntil(page, 'the last projectile', 60, (h) => h.projectiles === 0);
    expect(hooks.hits).toBe(4);
    expect(hooks.areas).toBe(0);

    // 7. Every ring ends. Only the draw call retires a ring, so a ring that
    // never grows and fades stays on screen and this fails. The last shot just
    // ended at the boundary, so no ring can start after this.
    expect(hooks.rings, 'a ring shows for the last shot').toBeGreaterThanOrEqual(1);
    hooks = await runUntil(page, 'the rings to end', RING_TICKS + RING_SLACK_TICKS, (h) => h.rings === 0);
    expect(hooks.rings).toBe(0);

    // 7b. The corpse lies on its last frame, drawn although it is outside the bind pose's
    // bounding sphere (culling is off), and never gets up.
    if (hooks.tick - deathTick < DEATH_TICKS) hooks = await runTicks(page, DEATH_TICKS - (hooks.tick - deathTick));
    expect(hooks.anims[TARGET]).toBe('Death');
    await page.screenshot({ path: test.info().outputPath('death.png') });

    // 8. Steady state: eight shots in flight and nothing to hit, the loop at
    // its busiest. The shots pass through the dead champion 2. Code warmed up
    // on an empty arena is thrown away when the first projectile arrives, so
    // the engine warms up on volleys. The measured windows hold no new spawn and
    // no end of a shot, only frames with eight shots in flight, and in them the
    // combat code allocates nothing but the hook's boxed numbers (window 0 also
    // acquires the views of the volley). On the CI runner every frame costs 105 to
    // 210 ms of software rendering at 1280x720 whether or not hooks are read
    // between frames, and the heap probe counts JavaScript allocations and
    // never looks at pixels, so the canvas shrinks first. The resize is
    // outside every measured window.
    await page.setViewportSize(PROBE_VIEWPORT);
    // M1 is held from the first volley to the end of the measured windows. It is
    // Hargrim's arc: a 36-tick cooldown, a reach of 3 m and nothing in reach, so it
    // casts again and again and the windows cover startCast, the windup, castFired,
    // the arc and the HUD's windup and cooldown reads. No projectile or area spawns
    // in them.
    await zoomInForTheProbe(page);
    await page.mouse.down();
    for (let volley = 0; volley < WARM_UP_VOLLEYS; volley++) {
      await fireVolley(page);
      for (let window = 0; window < WINDOWS_PER_FLIGHT; window++) await runWindow(page);
    }
    // The held M1 draws a preview in the frames of each windup (preview.ts, the aim preview): the volleys' shots
    // have ended by now (the loop above runs 180 ticks after each), so single frames run until one is drawn.
    // That is the proof that the counted preview code runs in this scene. The measured windows hold M1 for 150
    // ticks of its 36-tick cadence, so at least four windups of 9 frames are drawn in them.
    expect(await framesUntilPreview(page, M1_PERIOD_TICKS), 'the held M1 draws a preview').toBeGreaterThanOrEqual(0);
    await fireVolley(page);
    // The second-lowest of windows 1 to 4 is the asserted figure, and the line of the attempt
    // and the functions of every window with counted bytes are in the log.
    const measured = await measureWindows(page, cdp, 'sandbox', test.info().repeatEachIndex, MEASURED_WINDOWS);
    await page.mouse.up();
    hooks = await readHooks(page);
    // The death line is long gone: the kill feed expires after 300 ticks.
    expect(hooks.tick - deathTick).toBeGreaterThanOrEqual(300);
    expect(hooks.killFeed).toEqual([]);
    expect(hooks.anims[TARGET], 'still Death 300 ticks on').toBe('Death');
    expect(hooks.anims[1]).toBe('Idle');
    expect(hooks.hits).toBe(4);
    expect(hooks.projectiles, 'every shot of the volley is still in flight').toBe(SHOTS);
    // Nothing else happened to the match: still the same round, one death, the
    // bot untouched and no flash, so the arc and the shots hurt nobody, and M1
    // was cast (its icon is on cooldown), so the windows covered the casting.
    expect(hooks.phase).toBe('round');
    expect(hooks.deaths).toBe(1);
    expect(hooks.bars[3], 'the bot was hit').toBe('100');
    expect(hooks.flashing).toEqual([]);
    expect(hooks.m1Ready, 'M1 never went on cooldown, so no cast ran').toBe('false');
    expect(measured.lowestOutsideSweep, 'the profiler saw too few allocations outside the sweep files').toBeGreaterThan(
      PROFILER_SANITY_BYTES,
    );
    const asserted = pickSteadyLow(measured.windows);
    expect(asserted.combat, `combat code allocated ${JSON.stringify(asserted.combatByFunction)}`).toBeLessThan(
      COMBAT_ALLOCATION_LIMIT_BYTES,
    );
  } finally {
    expect(problems).toEqual([]);
  }
});

// A pixel east of the centre of the probe viewport: the pointer, so the teleport has a direction and a distance.
const PROBE_AIM_PIXEL = { x: 250, y: 90 };
// Windows with the preview key held before the measured ones: as many as the first scene's four volleys of six windows, since
// the code of every frame (the camera, the hooks, the aim sampling) must leave V8's lower tiers before it reads 0 B, and a
// first attempt with 4 windows read 28 KB counted in the camera and the hooks, none of it in the preview modules, which
// `AimPreview.prime()` warms at startup and which read 0 B in every window.
const KEY_WARM_UP_WINDOWS = WARM_UP_VOLLEYS * WINDOWS_PER_FLIGHT;

// The preview key (#436, V4) held on a teleport slot, the case the two scenes above never draw: they hold M1, whose windup
// draws a wedge, and never a teleport marker. The sandbox with Quillon as the human (`champion=quillon`, which the sandbox
// plays for that pick) has a SPACE that is a teleport with no windup, so the marker is drawn only because the key is held:
// V and SPACE down for every frame of the windows, the preview a ring and a thin line, the cast never starts, and the
// counted code (the input mapper, the preview and its views, the scene) stays under the sandbox's limit. The sim's own line
// of sight, which the marker's colour asks, is not counted by the probe (its bytes are filed under `sim/`) and is measured
// by the sim's allocation test (testing.md).
test('holding V on a teleport slot draws its marker in every frame and allocates under the sandbox limit', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);

  try {
    await page.clock.install({ time: 0 });
    await page.goto(`/?scene=sandbox&champion=quillon&zoom=1${FOG_OFF}`);
    await orFail(page.waitForSelector('canvas[data-arena][data-tick]'), failed);
    expect(await page.locator('canvas').getAttribute('data-fog'), 'the probe runs with the fog off').toBe('off');
    await page.clock.pauseAt(PAUSE_AT_MS);
    const cdp = await openProbe(page);
    await page.setViewportSize(PROBE_VIEWPORT);
    await runUntil(page, 'the round phase', WARMUP_BUDGET_TICKS, (h) => h.phase === 'round');
    await zoomInForTheProbe(page);
    await page.mouse.move(PROBE_AIM_PIXEL.x, PROBE_AIM_PIXEL.y);

    // V and SPACE held to the end: nothing is cast, so the scene is as still as a scene can be, and every frame draws.
    await page.keyboard.down('KeyV');
    await page.keyboard.down('Space');
    for (let window = 0; window < KEY_WARM_UP_WINDOWS; window++) await runWindow(page);
    expect(await framesUntilPreview(page, 5), 'the held key draws a preview').toBeGreaterThanOrEqual(0);
    const measured = await measureWindows(page, cdp, 'sandbox-preview-key', test.info().repeatEachIndex, MEASURED_WINDOWS);
    const hooks = await readHooks(page);
    expect(hooks.phase).toBe('round');
    expect(await page.locator('canvas').getAttribute('data-preview'), 'one shape: the teleport marker').toBe('1');
    // SPACE is the teleport of Quillon: it never cast under V (no cooldown, the box ready), and nothing else happened.
    expect(await page.locator('[data-slot="SPACE"]').getAttribute('data-ready'), 'SPACE never cast').toBe('true');
    expect(hooks.deaths).toBe(0);
    expect(hooks.projectiles).toBe(0);
    await page.keyboard.up('Space');
    await page.keyboard.up('KeyV');
    expect(measured.lowestOutsideSweep, 'the profiler saw too few allocations outside the sweep files').toBeGreaterThan(
      PROFILER_SANITY_BYTES,
    );
    const asserted = pickSteadyLow(measured.windows);
    expect(asserted.combat, `combat code allocated ${JSON.stringify(asserted.combatByFunction)}`).toBeLessThan(
      COMBAT_ALLOCATION_LIMIT_BYTES,
    );
  } finally {
    expect(problems).toEqual([]);
  }
});
