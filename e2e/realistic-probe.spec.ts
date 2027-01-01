import { expect, test, type Page } from '@playwright/test';
import {
  PROBE_VIEWPORT,
  PROFILER_SANITY_BYTES,
  REALISTIC_ALLOCATION_LIMIT_BYTES,
  REALISTIC_PAIR_ALLOCATION_LIMIT_BYTES,
  WINDOW_FRAMES,
  conclude,
  openProbe,
  pickSteadyLow,
  runMarkedWindow,
  runWindow,
  startSampling,
  stopSampling,
} from './heap-probe';
import { FOG_OFF, watchProblems } from './support';

// The realistic player in the sandbox: the champion drawn with its realistic export, M1 held and walking diagonally, so
// every measured frame samples, blends, turns the hips and solves the left hand. The pointer stands east of the
// champion, so each walking direction is 45 degrees from a gait's own. The second scene plays Quillon, with Hargrim,
// her ally in the sandbox, drawn realistic beside her: `graphics=realistic` has no narrower form for her. The third
// plays her alone, with Hargrim's manifest answered by a 404, so that her own profile holds the one-champion limit.
// The fourth plays Wrenna alone, whose constraint solves her drawing arm, with every other champion's files answered by
// a 404. The fifth plays Ysmeer alone in the same way: her manifest holds records whose first keys are those of a pose
// (`PoseRecord` in interpolate.ts). In the other scenes Lumeth's and Skerrow's manifests are answered by a 404: the
// limits were set with them drawn classic.

// Far ahead of the page's own clock, which starts at 0 (see combat.spec.ts).
const PAUSE_AT_MS = 60_000;
const FRAME_MS = 17;
// The warmup is 180 ticks, WARMUP_TICKS in the sim.
const WARMUP_BUDGET_FRAMES = 240;
// Wheel steps of 0.1 from zoom 1 to the start zoom 0.2 of a small arena (packages/client/src/camera.ts, START_ZOOM).
const ZOOM_STEPS = 8;
const AIM_PIXEL = { x: 70, y: 90 };
// As many windows as the sandbox warms up on (combat.spec.ts), so V8 is past its lower tiers.
const WARM_UP_WINDOWS = 24;
const MEASURED_WINDOWS = 5;
// The same software-rendered runner as the sandbox probe (see TEST_TIMEOUT_MS in combat.spec.ts).
const TEST_TIMEOUT_MS = 600_000;

/** Walks south-east for an even window and north-west for an odd one, so the champion stays near its spawn. */
async function walk(page: Page, window: number): Promise<void> {
  const [press, lift] = window % 2 === 0 ? [['KeyS', 'KeyD'], ['KeyW', 'KeyA']] : [['KeyW', 'KeyA'], ['KeyS', 'KeyD']];
  for (const key of lift) await page.keyboard.up(key);
  for (const key of press) await page.keyboard.down(key);
}

const position = (page: Page) =>
  page.evaluate(() => {
    const d = document.querySelector('canvas')!.dataset;
    return `${d['p0x']},${d['p0y']}`;
  });

const SCENES = [
  { name: 'sandbox-realistic', who: 'Hargrim', address: 'hargrim=realistic', realistic: '0:hargrim', limit: REALISTIC_ALLOCATION_LIMIT_BYTES },
  { name: 'sandbox-realistic-quillon', who: 'Quillon', address: 'champion=quillon&graphics=realistic', realistic: '0:quillon 1:hargrim', limit: REALISTIC_PAIR_ALLOCATION_LIMIT_BYTES },
  { name: 'sandbox-realistic-quillon-alone', who: 'Quillon alone', address: 'champion=quillon&graphics=realistic', realistic: '0:quillon', limit: REALISTIC_ALLOCATION_LIMIT_BYTES, missing: '**/realistic/hargrim/hargrim.json' },
  { name: 'sandbox-realistic-wrenna-alone', who: 'Wrenna alone', address: 'champion=wrenna&graphics=realistic', realistic: '0:wrenna', limit: REALISTIC_ALLOCATION_LIMIT_BYTES, missing: /\/realistic\/(?!wrenna\/)\w+\/\w+\.(glb|json)$/ },
  { name: 'sandbox-realistic-ysmeer-alone', who: 'Ysmeer alone', address: 'champion=ysmeer&graphics=realistic', realistic: '0:ysmeer', limit: REALISTIC_ALLOCATION_LIMIT_BYTES, missing: /\/realistic\/(?!ysmeer\/)\w+\/\w+\.(glb|json)$/ },
] as const;

for (const scene of SCENES) test(`the realistic player walks and strikes under its allocation limit as ${scene.who}`, async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems } = watchProblems(page);

  const missing = ['**/realistic/lumeth/lumeth.json', '**/realistic/skerrow/skerrow.json', ...('missing' in scene ? [scene.missing] : [])];
  let answered = 0;
  for (const file of missing) {
    await page.route(file, (route) => {
      answered++;
      return route.fulfill({ status: 404 });
    });
  }
  await page.clock.install({ time: 0 });
  await page.goto(`/?scene=sandbox&${scene.address}&zoom=1${FOG_OFF}`);
  const ready = page.waitForSelector('canvas[data-arena][data-tick]');
  // Not against `failed`: a 404 is a console error, which would end such a wait.
  await ready;
  const canvas = page.locator('canvas');
  expect(await canvas.getAttribute('data-realistic'), 'the realistic export loaded').toBe(scene.realistic);
  await page.clock.pauseAt(PAUSE_AT_MS);
  const cdp = await openProbe(page);
  await page.setViewportSize(PROBE_VIEWPORT);
  for (let frame = 0; (await canvas.getAttribute('data-phase')) !== 'round'; frame++) {
    expect(frame, 'the round phase').toBeLessThan(WARMUP_BUDGET_FRAMES);
    await page.clock.runFor(FRAME_MS);
  }
  for (let step = 0; step < ZOOM_STEPS; step++) await page.mouse.wheel(0, -100);
  expect(await canvas.getAttribute('data-zoom')).toBe('0.2');
  await page.mouse.move(AIM_PIXEL.x, AIM_PIXEL.y);
  await page.mouse.down();

  for (let window = 0; window < WARM_UP_WINDOWS; window++) {
    await walk(page, window);
    await runWindow(page);
  }
  await startSampling(cdp);
  const places = [await position(page)];
  for (let window = 0; window < MEASURED_WINDOWS; window++) {
    await walk(page, window);
    await runMarkedWindow(page);
    places.push(await position(page));
  }
  const measured = conclude(scene.name, test.info().repeatEachIndex, await stopSampling(cdp, MEASURED_WINDOWS));

  // It walked in every window (half a second each way) and M1 kept being cast.
  for (let window = 0; window < MEASURED_WINDOWS; window++) {
    expect(places[window + 1], `window ${window} of ${WINDOW_FRAMES} frames walked`).not.toBe(places[window]);
  }
  expect(await page.locator('[data-slot="M1"]').getAttribute('data-ready'), 'M1 is being cast').toBe('false');
  const hooks = await canvas.evaluate((c) => {
    const d = (c as HTMLElement).dataset;
    return { bars: [d['bar0'], d['bar1'], d['bar2'], d['bar3']], deaths: d['deaths'], phase: d['phase'] };
  });
  console.log(`${scene.name} probe ${JSON.stringify(hooks)} ${places.join(' ')}`);
  expect(hooks, 'the arc hurt nobody').toEqual({ bars: ['100', '100', '100', '100'], deaths: '0', phase: 'round' });
  expect(measured.lowestOutsideSweep).toBeGreaterThan(PROFILER_SANITY_BYTES);
  const asserted = pickSteadyLow(measured.windows);
  expect(asserted.combat, `combat code allocated ${JSON.stringify(asserted.combatByFunction)}`).toBeLessThan(
    scene.limit,
  );
  // Chromium reports each 404 of the scene itself; nothing else may.
  const reported = problems.filter((problem) => problem.includes('status of 404'));
  expect(problems).toEqual(reported);
  expect(reported).toHaveLength(answered);
});
