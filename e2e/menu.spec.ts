import { expect, test, type Page } from '@playwright/test';
import type { KitDef } from '@claudeline/sim';
import { abilityGlyph } from '../packages/client/src/ability-glyphs';
import { DEFAULT_MATCH, expectChampionRowFits, expectKitRows, orFail, readKit, readKitPanel, watchProblems } from './support';

// The Escape menu: the pause, restart, the champion, arena, team and difficulty select (the
// team row, the 3v3 relaunch and a Restart that keeps it, the hard-tier relaunch likewise),
// a rebinding that survives a reload, and the sound: the six sounds on their events against
// a counting fake AudioContext, the mute toggle with its round trip through the saved
// settings, and the volume slider with its gain and its round trip, and the migration of a
// stored version 2 text. Like match.spec.ts the clock is paused and the test runs it in 16 ms frames,
// reading the hooks between steps, so a slow machine changes the time a test takes and never
// what it sees. A frame is one tick, about: the sim ticks every 16.67 ms and the fake
// clock fires a frame every 16 ms; the sound test runs on the dev-only time scale of
// match-end.spec.ts instead, 96 ticks a frame.
const FRAME_MS = 16;
const PAUSE_AT_MS = 60_000;
// The menu is clicked at the viewport of the screenshots, where its keys view fits. The
// frames run at the small probe viewport, where a frame costs 17 to 24 ms on the CI
// runner instead of 105 to 210 ms.
const PROBE_VIEWPORT = { width: 320, height: 180 };
const SCREENSHOT_VIEWPORT = { width: 1280, height: 720 };
const TEST_TIMEOUT_MS = 120_000;
// The pause test: frames run while the menu is open, which must not advance the sim, and
// frames after Resume. With the clock reset of the resume the first frame only stores its
// timestamp, so 10 frames run 9 steps at most (8 or 9 in practice at 60/62.5 ticks per
// frame); without the reset the first frame would catch up the 960 ms of the pause, capped
// at 5 steps, and the 10 frames would run 13 or 14.
const PAUSED_FRAMES = 60;
const RESUMED_FRAMES = 10;
// 5.5 m/s is 9 cm a tick; the first frame only samples the key, so at least 8 ticks of 10
// move the champion, and half of that is a safe floor (as in match.spec.ts).
const WALK_FRAMES = 10;
const WALK_FLOOR_CM = 40;
const ROUND_BUDGET_TICKS = 200;
// The sound test's time scale (`?timescale=100`, as in match-end.spec.ts): a 16 ms frame is
// 96 ticks, which is under the 180 ticks of the round end, so a read after every frame sees
// the round-end phase once. A round lasts at most 5400 ticks, so 5400 / 96 frames, and the
// budget is that plus the 180 ticks of the warmup and the round end and some slack.
const SOUND_SCALE = 100;
const SOUND_FRAME_BUDGET = Math.ceil(5400 / 96) + 12;
// The saved settings, as the platform writes them (packages/client/src/platform.ts).
const SETTINGS_KEY = 'claudeline-champions.settings';
const ROSTER = ['hargrim', 'quillon', 'lumeth', 'skerrow', 'ondrel', 'brimwick', 'durnhal', 'wrenna', 'ysmeer'];

interface Hooks {
  tick: number;
  phase: string;
  arena: string;
  x: number;
  y: number;
  healthText: string;
  /** How many `data-bar` hooks the canvas has: one per champion. */
  bars: number;
  menuVisible: string | null;
  menuView: string | null;
}

async function readHooks(page: Page): Promise<Hooks> {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) throw new Error('no canvas');
    const d = canvas.dataset;
    const panel = document.querySelector('[data-menu="panel"]');
    return {
      tick: Number(d['tick']),
      phase: d['phase'] ?? '',
      arena: d['arena'] ?? '',
      x: Number(d['p0x']),
      y: Number(d['p0y']),
      healthText: document.querySelector('[data-hud="health-bar"] [data-part="health-text"]')?.textContent ?? '',
      bars: [0, 1, 2, 3, 4, 5, 6, 7].filter((id) => d[`bar${id}`] !== undefined).length,
      menuVisible: panel?.getAttribute('data-visible') ?? null,
      menuView: panel?.getAttribute('data-view') ?? null,
    };
  });
}

async function runFrames(page: Page, frames: number): Promise<void> {
  await page.clock.runFor(frames * FRAME_MS);
}

/** Opens the page on a paused clock at the probe viewport, as match-end.spec.ts does. */
async function open(page: Page, address: string, failed: Promise<never>): Promise<void> {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(PAUSE_AT_MS);
  await page.setViewportSize(PROBE_VIEWPORT);
  await page.goto(address);
  await orFail(page.waitForSelector('canvas[data-arena][data-tick]'), failed);
}

/** Marks the page, so a test can tell a reloaded page from the old one. */
async function mark(page: Page): Promise<void> {
  await page.evaluate(() => {
    (window as unknown as { __menuSpecMark: number }).__menuSpecMark = 1;
  });
}

async function isMarked(page: Page): Promise<boolean> {
  return page.evaluate(() => (window as unknown as { __menuSpecMark?: number }).__menuSpecMark === 1);
}

/** Waits for the page that replaces the marked one, ready to read. */
async function waitForReload(page: Page, failed: Promise<never>): Promise<void> {
  await orFail(page.waitForFunction(() => (window as unknown as { __menuSpecMark?: number }).__menuSpecMark !== 1), failed);
  await orFail(page.waitForSelector('canvas[data-arena][data-tick]'), failed);
}

const panel = (page: Page) => page.locator('[data-menu="panel"]');

async function expectMenu(page: Page, visible: boolean, view = 'main'): Promise<void> {
  const hooks = await readHooks(page);
  expect(hooks.menuVisible, 'the menu panel').toBe(visible ? 'true' : 'false');
  if (visible) expect(hooks.menuView, 'the menu view').toBe(view);
  expect(await panel(page).isVisible()).toBe(visible);
}

/** Opens the menu with Escape at the large viewport, where it is clicked. */
async function openMenu(page: Page): Promise<void> {
  await page.setViewportSize(SCREENSHOT_VIEWPORT);
  await page.keyboard.press('Escape');
  await expectMenu(page, true);
}

async function useProbeViewport(page: Page): Promise<void> {
  await page.setViewportSize(PROBE_VIEWPORT);
}

/** Expects the menu panel, in the view it shows now, to lie inside the 1280 x 720 viewport of the screenshots. */
async function expectPanelInsideViewport(page: Page, label: string): Promise<void> {
  const box = await panel(page).boundingBox();
  expect(box?.y ?? -1, `${label}: the menu panel top`).toBeGreaterThanOrEqual(0);
  expect((box?.y ?? -1) + (box?.height ?? 0), `${label}: the menu panel bottom`).toBeLessThanOrEqual(SCREENSHOT_VIEWPORT.height);
  expect(box?.x ?? -1, `${label}: the menu panel left`).toBeGreaterThanOrEqual(0);
  expect((box?.x ?? -1) + (box?.width ?? 0), `${label}: the menu panel right`).toBeLessThanOrEqual(SCREENSHOT_VIEWPORT.width);
}

test('pauses the match while the menu is open, and a resume does not catch the pause up', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);
  try {
    await open(page, DEFAULT_MATCH, failed);
    await runFrames(page, 30);
    const before = await readHooks(page);
    expect(before.tick, 'the match was running').toBeGreaterThan(0);
    await expectMenu(page, false);

    await openMenu(page);
    await useProbeViewport(page);
    await runFrames(page, PAUSED_FRAMES);
    const paused = await readHooks(page);
    expect(paused.tick, `${PAUSED_FRAMES} frames ran under the open menu`).toBe(before.tick);
    expect(paused.menuVisible).toBe('true');

    // Resume with its button.
    await page.setViewportSize(SCREENSHOT_VIEWPORT);
    await page.locator('[data-action="resume"]').click();
    await expectMenu(page, false);
    await useProbeViewport(page);
    await runFrames(page, RESUMED_FRAMES);
    const resumed = await readHooks(page);
    const ran = resumed.tick - paused.tick;
    expect(ran, 'the match runs on after Resume').toBeGreaterThan(0);
    expect(ran, 'the 960 ms of the pause were not caught up').toBeLessThanOrEqual(RESUMED_FRAMES);
    console.log(`menu pause: tick ${before.tick} paused for ${PAUSED_FRAMES} frames, ${ran} ticks in ${RESUMED_FRAMES} frames after Resume`);

    // Escape closes it too, and a second Escape opens it again.
    await page.keyboard.press('Escape');
    await expectMenu(page, true);
    await page.keyboard.press('Escape');
    await expectMenu(page, false);
  } finally {
    expect(problems).toEqual([]);
  }
});

test('restarts the match from the menu: a new page on the same arena and champion', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);
  try {
    await open(page, '/?champion=quillon&arena=lockworks', failed);
    await runFrames(page, 110);
    await mark(page);
    const before = await readHooks(page);
    expect(before.tick).toBeGreaterThan(100);

    await openMenu(page);
    await page.locator('[data-action="restart"]').click();
    await waitForReload(page, failed);

    expect(await isMarked(page), 'a new page').toBe(false);
    const after = await readHooks(page);
    expect(after.tick, 'the tick went back').toBeLessThan(before.tick);
    expect(after.phase).toBe('warmup');
    expect(after.healthText, 'still Quillon').toBe('120 / 120');
    expect(after.arena, 'still lockworks').toBe('lockworks');
    expect(after.x, 'on the lockworks spawn').toBe(-1600);
    expect(after.menuVisible, 'the menu is closed again').toBe('false');
  } finally {
    expect(problems).toEqual([]);
  }
});

test('goes back to the select from the menu and relaunches on another arena', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);
  try {
    await open(page, DEFAULT_MATCH, failed);
    await mark(page);
    await openMenu(page);
    await page.locator('[data-menu="panel"] [data-action="select"]').click();
    await expectMenu(page, true, 'select');
    // The champion row of the menu's select is one line of nine, and the panel lies inside the viewport.
    await expectChampionRowFits(page, '[data-menu="panel"]', ROSTER);

    // The select of the menu: the champion links stay on this arena, and every arena is offered.
    const links = await page.evaluate(() => ({
      champions: [...document.querySelectorAll<HTMLElement>('[data-menu="panel"] [data-champion]')].map((entry) => [
        entry.getAttribute('data-champion'),
        entry.getAttribute('href'),
      ]),
      arenas: [...document.querySelectorAll<HTMLElement>('[data-menu="panel"] [data-arena-id]')].map((entry) => [
        entry.getAttribute('data-arena-id'),
        entry.getAttribute('data-current'),
        entry.getAttribute('href'),
      ]),
      teams: [...document.querySelectorAll<HTMLElement>('[data-menu="panel"] [data-team-size]')].map((entry) => [
        entry.getAttribute('data-team-size'),
        entry.getAttribute('data-current'),
        entry.getAttribute('href'),
        entry.textContent,
      ]),
    }));
    expect(links.champions.map(([id]) => id)).toEqual(ROSTER);
    expect(links.champions.find(([id]) => id === 'quillon')?.[1]).toBe('?champion=quillon&difficulty=normal&arena=quarry&teamsize=2');
    expect(links.arenas).toEqual([
      ['quarry', 'true', '?champion=hargrim&difficulty=normal&arena=quarry&teamsize=2'],
      ['lockworks', 'false', '?champion=hargrim&difficulty=normal&arena=lockworks&teamsize=2'],
      ['meridian', 'false', '?champion=hargrim&difficulty=normal&arena=meridian&teamsize=2'],
    ]);
    // The team row: 2v2 is being played, and each link writes the whole setup with its own size.
    expect(links.teams).toEqual([
      ['2', 'true', '?champion=hargrim&difficulty=normal&arena=quarry&teamsize=2', '2v2'],
      ['3', 'false', '?champion=hargrim&difficulty=normal&arena=quarry&teamsize=3', '3v3'],
    ]);
    // The match is still paused behind it.
    const paused = await readHooks(page);
    await page.setViewportSize(PROBE_VIEWPORT);
    await runFrames(page, 20);
    expect((await readHooks(page)).tick).toBe(paused.tick);
    await page.setViewportSize(SCREENSHOT_VIEWPORT);

    await page.locator('[data-menu="panel"] [data-arena-id="lockworks"]').click();
    await waitForReload(page, failed);
    expect(await isMarked(page)).toBe(false);
    await orFail(page.waitForSelector('canvas[data-arena="lockworks"]'), failed);
    expect((await readHooks(page)).menuVisible).toBe('false');
  } finally {
    expect(problems).toEqual([]);
  }
});

test('shows the kit of the local champion in the menu, and Escape goes back to the main view', async ({ page }, testInfo) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);
  const menuPanel = '[data-menu="panel"]';
  try {
    // Quillon, not the default Hargrim: the view shows the local champion's kit.
    await open(page, '/?champion=quillon&difficulty=normal&arena=quarry&teamsize=2', failed);
    await openMenu(page);
    await page.locator(`${menuPanel} [data-action="kit"]`).click();
    await expectMenu(page, true, 'kit');
    // The match is still paused behind it.
    const paused = await readHooks(page);
    await useProbeViewport(page);
    await runFrames(page, 20);
    expect((await readHooks(page)).tick).toBe(paused.tick);
    await page.setViewportSize(SCREENSHOT_VIEWPORT);

    // Every line shows the rows of `abilityStats` for her kit file, and the panel lies inside the viewport.
    const read = await readKitPanel(page, menuPanel);
    expectKitRows(read, 'quillon');
    expect(read.lines.filter((line) => line.ex === 'false')).toHaveLength(7);
    expect(read.lines.filter((line) => line.ex === 'true')).toHaveLength(2);

    // One glyph on each of the nine lines, the one of its slot (an EX line has its base ability's), drawn at a
    // size and inside the panel; and no other svg in the panel.
    const kit = readKit('quillon');
    const glyphs = await page.evaluate((selector) => {
      const root = document.querySelector(selector);
      const rect = root?.getBoundingClientRect();
      return {
        svgs: root?.querySelectorAll('svg').length ?? 0,
        lines: [...(root?.querySelectorAll('[data-part="kit-panel"] [data-part="ability"]') ?? [])].map((line) => {
          const found = [...line.querySelectorAll('svg[data-glyph]')];
          const box = found[0]?.getBoundingClientRect();
          return {
            slot: line.getAttribute('data-kit-slot'),
            count: found.length,
            name: found[0]?.getAttribute('data-glyph') ?? null,
            badges: [...(found[0]?.querySelectorAll('[data-badge]') ?? [])].map((badge) => badge.getAttribute('data-badge')),
            direct: found[0]?.parentElement === line,
            size: Math.min(box?.width ?? 0, box?.height ?? 0),
            inside:
              box !== undefined &&
              rect !== undefined &&
              box.left >= rect.left &&
              box.top >= rect.top &&
              box.right <= rect.right &&
              box.bottom <= rect.bottom,
            pointerEvents: found[0] ? getComputedStyle(found[0]).pointerEvents : null,
          };
        }),
      };
    }, menuPanel);
    expect(glyphs.lines, 'the menu panel has its nine lines').toHaveLength(9);
    expect(glyphs.svgs, 'the menu panel has one svg for each line').toBe(9);
    for (const line of glyphs.lines) {
      const glyph = abilityGlyph(kit.slots[line.slot as keyof KitDef['slots']]);
      expect(line.count, `${line.slot} has one glyph`).toBe(1);
      expect(line.direct, `${line.slot} glyph is a child of the line`).toBe(true);
      expect(line.name, `${line.slot} glyph`).toBe(glyph.primary);
      expect(line.badges, `${line.slot} badges`).toEqual(glyph.badges);
      expect(line.size, `${line.slot} glyph size`).toBeGreaterThan(8);
      expect(line.inside, `${line.slot} glyph is inside the panel`).toBe(true);
      expect(line.pointerEvents, `${line.slot} glyph takes no pointer`).toBe('none');
    }
    const box = await panel(page).boundingBox();
    expect(box?.y ?? -1, 'the menu panel top').toBeGreaterThanOrEqual(0);
    expect((box?.y ?? -1) + (box?.height ?? 0), 'the menu panel bottom').toBeLessThanOrEqual(720);
    expect(box?.x ?? -1, 'the menu panel left').toBeGreaterThanOrEqual(0);
    expect((box?.x ?? -1) + (box?.width ?? 0), 'the menu panel right').toBeLessThanOrEqual(1280);
    await page.screenshot({ path: testInfo.outputPath('menu-kit.png') });

    // Escape goes back to the main view and keeps the menu open; the next one closes it.
    await page.keyboard.press('Escape');
    await expectMenu(page, true, 'main');
    await page.keyboard.press('Escape');
    await expectMenu(page, false);

    // The Back button goes back the same way.
    await openMenu(page);
    await page.locator(`${menuPanel} [data-action="kit"]`).click();
    await expectMenu(page, true, 'kit');
    await page.locator(`${menuPanel} [data-section="kit"] [data-action="back"]`).click();
    await expectMenu(page, true, 'main');
  } finally {
    expect(problems).toEqual([]);
  }
});

test('relaunches as a 3v3 from the menu select, and a restart keeps the team size', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);
  try {
    await open(page, DEFAULT_MATCH, failed);
    expect((await readHooks(page)).bars, 'a 2v2 has four bars').toBe(4);
    await mark(page);
    await openMenu(page);
    await expect(page.locator('[data-menu="panel"] [data-action="select"]')).toHaveText('Champion, arena, teams and difficulty');
    await page.locator('[data-menu="panel"] [data-action="select"]').click();
    await expectMenu(page, true, 'select');
    await page.locator('[data-menu="panel"] [data-team-size="3"]').click();
    await waitForReload(page, failed);
    expect(await isMarked(page), 'a new page').toBe(false);
    await orFail(page.waitForSelector('canvas[data-bar5]'), failed);
    let after = await readHooks(page);
    expect(after.bars, 'a 3v3 has six bars').toBe(6);
    expect(after.menuVisible, 'the menu is closed again').toBe('false');
    expect(new URL(page.url()).search).toBe('?champion=hargrim&difficulty=normal&arena=quarry&teamsize=3');

    // The menu of the 3v3 offers it as the current size, and Restart keeps it.
    await mark(page);
    await openMenu(page);
    await page.locator('[data-menu="panel"] [data-action="select"]').click();
    await expectMenu(page, true, 'select');
    expect(
      await page.locator('[data-menu="panel"] [data-team-size="3"]').getAttribute('data-current'),
      '3v3 is current',
    ).toBe('true');
    await page.locator('[data-menu="panel"] [data-action="back"]').first().click();
    await page.locator('[data-action="restart"]').click();
    await waitForReload(page, failed);
    expect(await isMarked(page), 'a new page').toBe(false);
    await orFail(page.waitForSelector('canvas[data-bar5]'), failed);
    after = await readHooks(page);
    expect(after.bars, 'still a 3v3 after Restart').toBe(6);
    expect(after.phase).toBe('warmup');
  } finally {
    expect(problems).toEqual([]);
  }
});

test('rebinds a key from the menu, refuses a duplicate, and keeps the binding across a reload', async ({ page }, testInfo) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);
  const keyOf = (action: string) => page.locator(`[data-menu="panel"] [data-binding="${action}"] [data-part="key"]`);
  const rebind = (action: string) => page.locator(`[data-menu="panel"] [data-rebind="${action}"]`);
  const keysSection = page.locator('[data-menu="panel"] [data-section="keys"]');
  const walk = async (code: string): Promise<number> => {
    const before = await readHooks(page);
    await page.keyboard.down(code);
    await runFrames(page, WALK_FRAMES);
    await page.keyboard.up(code);
    await runFrames(page, 2);
    return (await readHooks(page)).x - before.x;
  };
  const runToRound = async (): Promise<void> => {
    for (let ran = 0; ran <= ROUND_BUDGET_TICKS; ran += 10) {
      if ((await readHooks(page)).phase === 'round') return;
      await runFrames(page, 10);
    }
    expect((await readHooks(page)).phase, 'the round phase').toBe('round');
  };
  try {
    // The sandbox: its one bot never comes near, so the positions below depend on no bot.
    await open(page, '/?scene=sandbox', failed);
    await openMenu(page);
    await page.locator('[data-menu="panel"] [data-action="keys"]').click();
    await expectMenu(page, true, 'keys');
    await expect(keyOf('right')).toHaveText('D');
    // Thirteen rows with the two zoom keys and the preview key, and the panel still lies inside the viewport.
    await expect(keyOf('zoomIn')).toHaveText('=');
    await expect(keyOf('zoomOut')).toHaveText('-');
    await expect(keyOf('preview')).toHaveText('V');
    await expectPanelInsideViewport(page, 'the keys view');

    await rebind('right').click();
    expect(await keysSection.getAttribute('data-capturing')).toBe('right');
    await page.keyboard.press('KeyL');
    await expect(keyOf('right')).toHaveText('L');
    expect(await keysSection.getAttribute('data-capturing')).toBe('none');

    // KeyL is taken now: up on KeyL is refused, nothing changes, and Escape cancels the capture
    // without closing the menu.
    await rebind('up').click();
    await page.keyboard.press('KeyL');
    expect(await keysSection.getAttribute('data-error')).toBe('duplicate');
    await expect(keyOf('up')).toHaveText('W');
    await page.keyboard.press('Escape');
    expect(await keysSection.getAttribute('data-capturing')).toBe('none');
    await expectMenu(page, true, 'keys');
    await page.screenshot({ path: testInfo.outputPath('menu.png') });

    // The binding is saved: a new page reads it back.
    await page.reload();
    await orFail(page.waitForSelector('canvas[data-arena][data-tick]'), failed);
    await openMenu(page);
    await page.locator('[data-menu="panel"] [data-action="keys"]').click();
    await expect(keyOf('right')).toHaveText('L');
    await page.keyboard.press('Escape');
    await expectMenu(page, false);

    // In the round, KeyL moves the champion east and the old KeyD does not.
    await page.setViewportSize(PROBE_VIEWPORT);
    await runToRound();
    expect(await walk('KeyL'), 'holding KeyL moved champion 0 east').toBeGreaterThanOrEqual(WALK_FLOOR_CM);
    expect(await walk('KeyD'), 'holding KeyD no longer moves it').toBe(0);

    // Reset puts the defaults back: KeyD moves it again.
    await openMenu(page);
    await page.locator('[data-menu="panel"] [data-action="keys"]').click();
    await page.locator('[data-menu="panel"] [data-action="reset"]').click();
    await expect(keyOf('right')).toHaveText('D');
    await page.keyboard.press('Escape');
    await expectMenu(page, false);
    await page.setViewportSize(PROBE_VIEWPORT);
    expect(await walk('KeyD'), 'holding KeyD moved champion 0 east after the reset').toBeGreaterThanOrEqual(WALK_FLOOR_CM);
  } finally {
    expect(problems).toEqual([]);
  }
});

// The HUD boxes show the key bound to the slot, not the slot's name: a rebinding shows in its box at once
// (`MenuActions.bindingsChanged`), the saved key shows after a reload (main.ts writes the labels once after
// it applies the saved bindings), and a reset puts the defaults back. The mouse buttons are not rebindable.
test('shows a rebound key in its HUD box, keeps it across a reload and resets it', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);
  const boxKeys = async (): Promise<string[]> =>
    page.evaluate(() =>
      [...document.querySelectorAll('[data-slot]')].map((box) => box.querySelector('[data-part="key"]')?.textContent ?? '?'),
    );
  // The key in each tooltip's head, and in its EX line where it has one (Hargrim: M2 and SPACE).
  const tipKeys = async (): Promise<string[]> =>
    page.evaluate(() =>
      [...document.querySelectorAll('[data-tooltip]')].map((tip) => {
        const key = tip.querySelector('[data-part="tip-key"]')?.textContent ?? '?';
        const ex = tip.querySelector('[data-part="tip-ex-key"]')?.textContent;
        return ex === undefined ? key : `${key} | ${ex}`;
      }),
    );
  const keyOf = (action: string) => page.locator(`[data-menu="panel"] [data-binding="${action}"] [data-part="key"]`);
  const rebind = (action: string) => page.locator(`[data-menu="panel"] [data-rebind="${action}"]`);
  const keysView = async (): Promise<void> => {
    await openMenu(page);
    await page.locator('[data-menu="panel"] [data-action="keys"]').click();
    await expectMenu(page, true, 'keys');
  };
  try {
    await open(page, DEFAULT_MATCH, failed);
    expect(await boxKeys(), 'the default keys').toEqual(['M1', 'M2', 'Space', 'Q', 'E', 'R', 'F']);
    const defaultTips = ['M1', 'M2 | Shift + M2', 'Space | Shift + Space', 'Q', 'E', 'R', 'F'];
    expect(await tipKeys(), 'the default tooltip keys').toEqual(defaultTips);

    // Q to KeyZ and SPACE to Digit1: each box shows its new key while the menu is still open, the others stay.
    await keysView();
    await rebind('Q').click();
    await page.keyboard.press('KeyZ');
    await expect(keyOf('Q')).toHaveText('Z');
    expect(await boxKeys()).toEqual(['M1', 'M2', 'Space', 'Z', 'E', 'R', 'F']);
    await rebind('SPACE').click();
    await page.keyboard.press('Digit1');
    expect(await boxKeys()).toEqual(['M1', 'M2', '1', 'Z', 'E', 'R', 'F']);
    const reboundTips = ['M1', 'M2 | Shift + M2', '1 | Shift + 1', 'Z', 'E', 'R', 'F'];
    expect(await tipKeys(), 'the tooltips name the rebound keys').toEqual(reboundTips);

    // A refused key changes nothing in the boxes: KeyE is E's.
    await rebind('Q').click();
    await page.keyboard.press('KeyE');
    expect(await page.locator('[data-menu="panel"] [data-section="keys"]').getAttribute('data-error')).toBe('duplicate');
    expect(await boxKeys()).toEqual(['M1', 'M2', '1', 'Z', 'E', 'R', 'F']);
    await page.keyboard.press('Escape');

    // The saved keys show in the boxes of a new page.
    await page.reload();
    await orFail(page.waitForSelector('canvas[data-arena][data-tick]'), failed);
    expect(await boxKeys(), 'the saved keys after a reload').toEqual(['M1', 'M2', '1', 'Z', 'E', 'R', 'F']);
    expect(await tipKeys(), 'the saved keys in the tooltips after a reload').toEqual(reboundTips);

    // Reset puts the defaults back in the boxes.
    await keysView();
    await page.locator('[data-menu="panel"] [data-action="reset"]').click();
    expect(await boxKeys(), 'the defaults after a reset').toEqual(['M1', 'M2', 'Space', 'Q', 'E', 'R', 'F']);
    expect(await tipKeys(), 'the default tooltip keys after a reset').toEqual(defaultTips);
  } finally {
    expect(problems).toEqual([]);
  }
});

test('relaunches on the hard tier from the menu select, and a restart keeps the tier', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);
  const hard = () => page.locator('[data-menu="panel"] [data-difficulty="hard"]');
  try {
    await open(page, DEFAULT_MATCH, failed);
    await mark(page);
    await openMenu(page);
    await page.locator('[data-menu="panel"] [data-action="select"]').click();
    await expectMenu(page, true, 'select');
    // The difficulty row: normal is current, and each link writes the whole setup with its tier.
    const row = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('[data-menu="panel"] [data-difficulty]')].map((entry) => [
        entry.getAttribute('data-difficulty'),
        entry.getAttribute('data-current'),
        entry.getAttribute('href'),
        entry.textContent,
      ]),
    );
    expect(row).toEqual([
      ['easy', 'false', '?champion=hargrim&difficulty=easy&arena=quarry&teamsize=2', 'Easy'],
      ['normal', 'true', '?champion=hargrim&difficulty=normal&arena=quarry&teamsize=2', 'Normal'],
      ['hard', 'false', '?champion=hargrim&difficulty=hard&arena=quarry&teamsize=2', 'Hard'],
    ]);
    await hard().click();
    await waitForReload(page, failed);
    expect(await isMarked(page), 'a new page').toBe(false);
    expect(new URL(page.url()).search).toBe('?champion=hargrim&difficulty=hard&arena=quarry&teamsize=2');
    expect((await readHooks(page)).menuVisible, 'the menu is closed again').toBe('false');

    // The menu of the hard match offers hard as the current tier, and Restart keeps it.
    await mark(page);
    await openMenu(page);
    await page.locator('[data-menu="panel"] [data-action="select"]').click();
    await expectMenu(page, true, 'select');
    expect(await hard().getAttribute('data-current'), 'hard is current').toBe('true');
    expect(await page.locator('[data-menu="panel"] [data-difficulty="normal"]').getAttribute('data-current')).toBe('false');
    await page.locator('[data-menu="panel"] [data-action="back"]').first().click();
    await page.locator('[data-action="restart"]').click();
    await waitForReload(page, failed);
    expect(await isMarked(page), 'a new page').toBe(false);
    expect(new URL(page.url()).search, 'still hard after Restart').toBe('?champion=hargrim&difficulty=hard&arena=quarry&teamsize=2');
    expect((await readHooks(page)).phase).toBe('warmup');
  } finally {
    expect(problems).toEqual([]);
  }
});

interface FakeAudio {
  /** The master gain's value now: the gain constant times the volume, or -1 before the master is made. */
  master: number;
  contexts: number;
  resumes: number;
  /** One count per voice, in SOUNDS order: hit, cast, death, round start, round end, orb warning. */
  plays: number[];
}

/**
 * Replaces `AudioContext` with a counting fake before any page script runs, so the platform's
 * factory builds it. The voices are the gains made after the master, in creation order, which is
 * the order of SOUNDS; a play is one `cancelScheduledValues` on its voice's gain (the client's
 * unit test pins that a play makes exactly one). The fake's `currentTime` throws, so the page
 * fails if a play ever reads it.
 */
async function installFakeAudio(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const fake: FakeAudio = { master: -1, contexts: 0, resumes: 0, plays: [0, 0, 0, 0, 0, 0] };
    (window as unknown as { __fakeAudio: FakeAudio }).__fakeAudio = fake;
    class FakeParam {
      private current = 0;
      constructor(private readonly voice: number) {}
      get value(): number {
        return this.current;
      }
      set value(next: number) {
        this.current = next;
        if (this.voice < 0) fake.master = next;
      }
      cancelScheduledValues(): void {
        if (this.voice >= 0) fake.plays[this.voice] = (fake.plays[this.voice] ?? 0) + 1;
      }
      setValueAtTime(): void {}
      setTargetAtTime(): void {}
    }
    class FakeContext {
      state = 'suspended';
      destination = {};
      private gains = 0;
      constructor() {
        fake.contexts += 1;
      }
      get currentTime(): number {
        throw new Error('a play read currentTime');
      }
      createGain(): { gain: FakeParam; connect(): void } {
        // The first gain is the master, the next six the voices.
        return { gain: new FakeParam(this.gains++ - 1), connect() {} };
      }
      createOscillator(): { type: string; frequency: { value: number }; connect(): void; start(): void } {
        return { type: 'sine', frequency: { value: 0 }, connect() {}, start() {} };
      }
      resume(): Promise<void> {
        fake.resumes += 1;
        this.state = 'running';
        return Promise.resolve();
      }
    }
    (window as unknown as { AudioContext: typeof FakeContext }).AudioContext = FakeContext;
  });
}

async function readAudio(page: Page): Promise<FakeAudio> {
  return page.evaluate(() => {
    const fake = (window as unknown as { __fakeAudio: FakeAudio }).__fakeAudio;
    return { master: fake.master, contexts: fake.contexts, resumes: fake.resumes, plays: [...fake.plays] };
  });
}

interface MatchRead {
  phase: string;
  round: number;
  hits: number;
  deaths: number;
}

async function readMatch(page: Page): Promise<MatchRead> {
  return page.evaluate(() => {
    const d = document.querySelector('canvas')?.dataset;
    if (!d) throw new Error('no canvas');
    return { phase: d['phase'] ?? '', round: Number(d['round']), hits: Number(d['hits'] ?? 0), deaths: Number(d['deaths'] ?? 0) };
  });
}

/** Runs 96-tick frames, reading after each, until `done` holds. Fails past the frame budget. */
async function runFramesUntil(page: Page, label: string, done: (read: MatchRead) => boolean): Promise<MatchRead> {
  for (let frames = 0; frames <= SOUND_FRAME_BUDGET; frames++) {
    const read = await readMatch(page);
    if (done(read)) return read;
    await runFrames(page, 1);
  }
  throw new Error(`${label}: not reached within ${SOUND_FRAME_BUDGET} frames, is the time scale on?`);
}

test('plays the sounds on their events, and the mute survives a reload', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);
  const mute = page.locator('[data-menu="panel"] [data-action="mute"]');
  try {
    await installFakeAudio(page);
    await open(page, `/?arena=arena01&timescale=${SOUND_SCALE}`, failed);
    // Nothing is built before a gesture. A key press in the warmup is one, and the warmup runs
    // on to round 1.
    expect(await readAudio(page), 'no context before a gesture').toEqual({ master: -1, contexts: 0, resumes: 0, plays: [0, 0, 0, 0, 0, 0] });
    await page.keyboard.press('KeyW');
    let audio = await readAudio(page);
    expect(audio.contexts, 'the gesture made the context').toBe(1);
    expect(audio.resumes, 'and resumed it').toBe(1);
    await runFramesUntil(page, 'round 1 to begin', (read) => read.phase === 'round');

    // Hold the mouse for one frame (96 ticks of the round): the human casts. Then run to the end
    // of round 1.
    await page.mouse.down();
    await runFrames(page, 1);
    await page.mouse.up();
    const ended = await runFramesUntil(page, 'round 1 to end', (read) => read.phase === 'roundEnd');
    audio = await readAudio(page);
    const [hit, cast, death, roundStart, roundEnd, orbWarning] = audio.plays as [number, number, number, number, number, number];
    expect(roundStart, 'a round start per round begun').toBe(ended.round);
    expect(roundEnd, 'one round end').toBe(1);
    expect(death, 'a death sound per death').toBe(ended.deaths);
    expect(ended.deaths, 'round 1 ended in deaths').toBeGreaterThan(0);
    expect(hit, 'a hit sound for every projectile hit').toBeGreaterThanOrEqual(ended.hits);
    expect(hit, 'and some hits').toBeGreaterThan(0);
    expect(cast, 'the local champion cast').toBeGreaterThanOrEqual(1);
    // The warning of the orb plays once for each round that reached 17 s: at most one, here, since the
    // 96-tick frames of this scale may end a round before the warning.
    expect(orbWarning, 'at most one orb warning in round 1').toBeLessThanOrEqual(1);
    expect(audio.contexts, 'one context').toBe(1);

    // Mute from the menu: the button reads it, and nothing plays through the next round start.
    await openMenu(page);
    await expect(mute).toHaveText('Sound: on');
    await mute.click();
    await expect(mute).toHaveText('Sound: off');
    expect(await mute.getAttribute('data-muted')).toBe('true');
    await page.locator('[data-action="resume"]').click();
    await expectMenu(page, false);
    await useProbeViewport(page);
    const before = (await readAudio(page)).plays;
    await runFramesUntil(page, 'round 2 to begin', (read) => read.round === 2 && read.phase === 'round');
    await runFrames(page, 5);
    expect((await readAudio(page)).plays, 'a muted sound plays nothing').toEqual(before);

    // The mute is saved, and a new page reads it: the button says so and the sound stays silent.
    await page.reload();
    await orFail(page.waitForSelector('canvas[data-arena][data-tick]'), failed);
    const saved = JSON.parse((await page.evaluate((key) => localStorage.getItem(key), SETTINGS_KEY)) ?? 'null') as unknown;
    expect(saved, 'the settings were saved at version 5 with the mute').toMatchObject({ version: 5, muted: true, volume: 1, zoom: 0.24 });
    await page.keyboard.press('KeyW');
    expect((await readAudio(page)).contexts, 'the gesture made the context of the new page').toBe(1);
    await runFramesUntil(page, 'round 1 to begin after the reload', (read) => read.phase === 'round');
    expect((await readAudio(page)).plays, 'the stored mute silences the round start').toEqual([0, 0, 0, 0, 0, 0]);

    // Unmute: the round that ends and the round that begins next both play.
    await openMenu(page);
    await expect(mute).toHaveText('Sound: off');
    expect(await mute.getAttribute('data-muted')).toBe('true');
    await mute.click();
    await expect(mute).toHaveText('Sound: on');
    await page.locator('[data-action="resume"]').click();
    await expectMenu(page, false);
    await useProbeViewport(page);
    await runFramesUntil(page, 'round 2 to begin after the unmute', (read) => read.round === 2 && read.phase === 'round');
    const after = (await readAudio(page)).plays;
    expect(after[3], 'the next round start plays once').toBe(1);
    expect(after[4], 'and so did the round end before it').toBe(1);
    const saved2 = JSON.parse((await page.evaluate((key) => localStorage.getItem(key), SETTINGS_KEY)) ?? 'null') as unknown;
    expect(saved2, 'the unmute is saved').toMatchObject({ version: 5, muted: false, volume: 1, zoom: 0.24 });
  } finally {
    expect(problems).toEqual([]);
  }
});

/** The stored settings text, parsed, or null. */
async function readSaved(page: Page): Promise<unknown> {
  return JSON.parse((await page.evaluate((key) => localStorage.getItem(key), SETTINGS_KEY)) ?? 'null') as unknown;
}

/** Moves a slider ('volume' or 'zoom') the way a drag does: an `input` event per step, and no `change` until the release. */
async function dragSlider(page: Page, value: string, action = 'volume'): Promise<void> {
  await page.evaluate(([next, name]) => {
    const slider = document.querySelector<HTMLInputElement>(`[data-menu="panel"] [data-action="${name}"]`);
    if (!slider) throw new Error(`no ${name} slider`);
    slider.value = next as string;
    slider.dispatchEvent(new Event('input', { bubbles: true }));
  }, [value, action]);
}

async function releaseSlider(page: Page, action = 'volume'): Promise<void> {
  await page.evaluate((name) => {
    document.querySelector(`[data-menu="panel"] [data-action="${name}"]`)?.dispatchEvent(new Event('change', { bubbles: true }));
  }, action);
}

test('sets the volume from the menu slider at once, saves it on release, and keeps it across a reload', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);
  const slider = page.locator('[data-menu="panel"] [data-action="volume"]');
  const mute = page.locator('[data-menu="panel"] [data-action="mute"]');
  // The master gain is 0.2 at the volume 1 (audio.ts).
  const MASTER_AT_1 = 0.2;
  try {
    await installFakeAudio(page);
    await open(page, DEFAULT_MATCH, failed);
    await page.keyboard.press('KeyW');
    expect((await readAudio(page)).master, 'the master gain at the default volume').toBeCloseTo(MASTER_AT_1, 6);
    await openMenu(page);
    await expect(slider).toHaveValue('1');

    // The gain follows the slider while it moves, and the store is not written until the release.
    await dragSlider(page, '0.5');
    expect((await readAudio(page)).master, 'the gain follows the slider').toBeCloseTo(MASTER_AT_1 * 0.5, 6);
    await dragSlider(page, '0.25');
    expect((await readAudio(page)).master, 'and follows it again').toBeCloseTo(MASTER_AT_1 * 0.25, 6);
    expect(await readSaved(page), 'nothing saved while the slider moves').toBeNull();
    await releaseSlider(page);
    expect(await readSaved(page), 'saved on the release').toMatchObject({ version: 5, muted: false, volume: 0.25, zoom: 0.24 });

    // The mute is a separate switch: it keeps the volume in the store and in the slider, and the
    // unmute returns to it.
    await mute.click();
    expect(await readSaved(page), 'the mute save carries the volume').toMatchObject({ version: 5, muted: true, volume: 0.25 });
    await expect(slider).toHaveValue('0.25');
    await mute.click();
    expect(await readSaved(page)).toMatchObject({ version: 5, muted: false, volume: 0.25 });
    expect((await readAudio(page)).master, 'the unmute returns to the slider volume').toBeCloseTo(MASTER_AT_1 * 0.25, 6);

    // A rebind does not reset the volume.
    await page.locator('[data-menu="panel"] [data-action="keys"]').click();
    await page.locator('[data-menu="panel"] [data-rebind="right"]').click();
    await page.keyboard.press('KeyL');
    expect(await readSaved(page), 'the rebind save carries the volume').toMatchObject({ version: 5, volume: 0.25 });

    // A new page reads the volume back: the slider shows it, and the first gesture builds the sound at it.
    await page.reload();
    await orFail(page.waitForSelector('canvas[data-arena][data-tick]'), failed);
    await page.keyboard.press('KeyW');
    expect((await readAudio(page)).master, 'the new page builds the master at the stored volume').toBeCloseTo(MASTER_AT_1 * 0.25, 6);
    await openMenu(page);
    await expect(slider).toHaveValue('0.25');
  } finally {
    expect(problems).toEqual([]);
  }
});

test('migrates a stored version 2 text: the rebind and the mute survive, the volume is 1', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);
  const slider = page.locator('[data-menu="panel"] [data-action="volume"]');
  try {
    await installFakeAudio(page);
    // The settings a player of the version before this one has: a rebind and the mute. Seeded before the
    // page's scripts run, and only once, so the reload below reads what the page wrote.
    await page.addInitScript(
      ([key, text]) => {
        if (window.localStorage.getItem(key as string) === null) window.localStorage.setItem(key as string, text as string);
      },
      [
        SETTINGS_KEY,
        JSON.stringify({
          version: 2,
          bindings: {
            up: 'KeyW', left: 'KeyA', down: 'KeyS', right: 'KeyL', SPACE: 'Space',
            Q: 'KeyQ', E: 'KeyE', R: 'KeyR', F: 'KeyF', selfCast: 'KeyC',
          },
          muted: true,
        }),
      ],
    );
    await open(page, '/?scene=sandbox', failed);
    await openMenu(page);
    await expect(page.locator('[data-menu="panel"] [data-action="mute"]')).toHaveText('Sound: off');
    await expect(slider).toHaveValue('1');
    await page.locator('[data-menu="panel"] [data-action="keys"]').click();
    await expect(page.locator('[data-menu="panel"] [data-binding="right"] [data-part="key"]')).toHaveText('L');
    await page.locator('[data-menu="panel"] [data-action="back"]').last().click();

    // The first save writes version 5 with what was stored, the new volume and the default zoom.
    await dragSlider(page, '0.6');
    await releaseSlider(page);
    expect(await readSaved(page)).toMatchObject({ version: 5, muted: true, volume: 0.6, zoom: 0.24, bindings: { right: 'KeyL' } });
  } finally {
    expect(problems).toEqual([]);
  }
});

/** The session zoom hook of the canvas. */
async function sessionZoom(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('canvas')?.getAttribute('data-zoom') ?? null);
}

test('sets the default zoom from the menu, saves it on release, and a new match starts on it unless the address says otherwise', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);
  const slider = page.locator('[data-menu="panel"] [data-action="zoom"]');
  try {
    await open(page, DEFAULT_MATCH, failed);
    expect(await sessionZoom(page), 'the match starts on the default zoom of the settings').toBe('0.24');
    await openMenu(page);
    await expect(slider).toHaveValue('0.24');
    await expect(page.locator('[data-menu="panel"] [data-part="zoom"] label')).toHaveText('Default zoom');
    await expectPanelInsideViewport(page, 'the main view');

    // The store is written on the release, and the zoom of this session stays where it is.
    await dragSlider(page, '0.75', 'zoom');
    await dragSlider(page, '0.7', 'zoom');
    expect(await readSaved(page), 'nothing saved while the slider moves').toBeNull();
    await releaseSlider(page, 'zoom');
    expect(await readSaved(page), 'saved on the release, with the volume and the mute').toMatchObject({
      version: 5,
      muted: false,
      volume: 1,
      zoom: 0.7,
    });
    expect(await sessionZoom(page), 'the session keeps its zoom').toBe('0.24');

    // The wheel changes the session only: closing the menu and wheeling does not touch the store.
    await page.keyboard.press('Escape');
    await expectMenu(page, false);
    await page.mouse.wheel(0, 100);
    await orFail(page.waitForSelector('canvas[data-zoom="0.34"]'), failed);
    expect(await readSaved(page)).toMatchObject({ zoom: 0.7 });

    // A new match starts on the stored zoom, and the slider shows it.
    await page.reload();
    await orFail(page.waitForSelector('canvas[data-arena][data-tick]'), failed);
    expect(await sessionZoom(page), 'the new match starts on the stored zoom').toBe('0.7');
    await openMenu(page);
    await expect(slider).toHaveValue('0.7');

    // The address parameter overrides it, and the store stays as it was.
    await page.goto(`${DEFAULT_MATCH}&zoom=1`);
    await orFail(page.waitForSelector('canvas[data-arena][data-tick]'), failed);
    expect(await sessionZoom(page), 'the zoom parameter overrides the stored zoom').toBe('1');
    await openMenu(page);
    await expect(slider).toHaveValue('0.7');
    expect(await readSaved(page)).toMatchObject({ zoom: 0.7 });
  } finally {
    expect(problems).toEqual([]);
  }
});

test('saves the default zoom when the menu closes before the slider is released', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);
  try {
    await open(page, DEFAULT_MATCH, failed);
    await openMenu(page);
    await dragSlider(page, '0.2', 'zoom');
    expect(await readSaved(page)).toBeNull();
    await page.keyboard.press('Escape');
    await expectMenu(page, false);
    expect(await readSaved(page), 'the close commits the move').toMatchObject({ version: 5, zoom: 0.2 });
  } finally {
    expect(problems).toEqual([]);
  }
});

/** Seeds a stored settings text before the page's scripts run, and only once, so a reload reads what the page wrote. */
async function seedSettings(page: Page, text: unknown): Promise<void> {
  await page.addInitScript(
    ([key, stored]) => {
      if (window.localStorage.getItem(key as string) === null) window.localStorage.setItem(key as string, stored as string);
    },
    [SETTINGS_KEY, JSON.stringify(text)],
  );
}

const TEN_ACTIONS = {
  up: 'KeyW', left: 'KeyA', down: 'KeyS', right: 'KeyL', SPACE: 'Space',
  Q: 'KeyQ', E: 'KeyE', R: 'KeyR', F: 'KeyF', selfCast: 'KeyC',
};

test('migrates a stored version 3 text: the rebind, the mute and the volume survive, the zoom is the default', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);
  try {
    await installFakeAudio(page);
    // The settings of a player of version 3: ten actions, no zoom keys and no zoom.
    await seedSettings(page, { version: 3, bindings: TEN_ACTIONS, muted: true, volume: 0.3 });
    await open(page, DEFAULT_MATCH, failed);
    expect(await sessionZoom(page), 'the match starts on the default zoom').toBe('0.24');
    await openMenu(page);
    await expect(page.locator('[data-menu="panel"] [data-action="mute"]')).toHaveText('Sound: off');
    await expect(page.locator('[data-menu="panel"] [data-action="volume"]')).toHaveValue('0.3');
    await expect(page.locator('[data-menu="panel"] [data-action="zoom"]')).toHaveValue('0.24');
    await page.locator('[data-menu="panel"] [data-action="keys"]').click();
    await expect(page.locator('[data-menu="panel"] [data-binding="right"] [data-part="key"]')).toHaveText('L');
    await expect(page.locator('[data-menu="panel"] [data-binding="zoomIn"] [data-part="key"]')).toHaveText('=');
    await expect(page.locator('[data-menu="panel"] [data-binding="zoomOut"] [data-part="key"]')).toHaveText('-');
    // V is free in this set, so the preview key gains it.
    await expect(page.locator('[data-menu="panel"] [data-binding="preview"] [data-part="key"]')).toHaveText('V');
    await page.locator('[data-menu="panel"] [data-action="back"]').last().click();

    // The first save writes version 5 with all of it.
    await dragSlider(page, '0.55', 'zoom');
    await releaseSlider(page, 'zoom');
    expect(await readSaved(page)).toMatchObject({
      version: 5,
      muted: true,
      volume: 0.3,
      zoom: 0.55,
      bindings: { right: 'KeyL', zoomIn: 'Equal', zoomOut: 'Minus', preview: 'KeyV' },
    });
  } finally {
    expect(problems).toEqual([]);
  }
});

test('reads a stored set that binds = to another action as the defaults, whole', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);
  try {
    await seedSettings(page, { version: 3, bindings: { ...TEN_ACTIONS, right: 'Equal' }, muted: true, volume: 0.3 });
    await open(page, DEFAULT_MATCH, failed);
    await openMenu(page);
    await expect(page.locator('[data-menu="panel"] [data-action="mute"]')).toHaveText('Sound: on');
    await expect(page.locator('[data-menu="panel"] [data-action="volume"]')).toHaveValue('1');
    await page.locator('[data-menu="panel"] [data-action="keys"]').click();
    await expect(page.locator('[data-menu="panel"] [data-binding="right"] [data-part="key"]')).toHaveText('D');
    await expect(page.locator('[data-menu="panel"] [data-binding="zoomIn"] [data-part="key"]')).toHaveText('=');
  } finally {
    expect(problems).toEqual([]);
  }
});

// The preview key (#436) and the fill rule of the owner's sign-off: a saved set that lacks the action keeps every binding and
// gains V for it, unless it binds V to another action, and then the preview key starts unbound. Nobody loses a binding.
test('starts the preview key unbound when a saved set binds V to another action, and rebinds it from the menu', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);
  const keyOf = (action: string) => page.locator(`[data-menu="panel"] [data-binding="${action}"] [data-part="key"]`);
  const keysSection = page.locator('[data-menu="panel"] [data-section="keys"]');
  try {
    await seedSettings(page, { version: 3, bindings: { ...TEN_ACTIONS, up: 'KeyV' }, muted: true, volume: 0.3 });
    await open(page, DEFAULT_MATCH, failed);
    await openMenu(page);
    await page.locator('[data-menu="panel"] [data-action="keys"]').click();
    // Every stored binding is kept, the mute and the volume too, and the preview key has no key.
    await expect(keyOf('up')).toHaveText('V');
    await expect(keyOf('right')).toHaveText('L');
    await expect(keyOf('preview')).toHaveText('unbound');
    await expectPanelInsideViewport(page, 'the keys view');
    await expect(page.locator('[data-menu="panel"] [data-action="volume"]')).toHaveValue('0.3');

    // V is another action's, so the preview key refuses it; a free key applies and is saved.
    await page.locator('[data-menu="panel"] [data-rebind="preview"]').click();
    expect(await keysSection.getAttribute('data-capturing')).toBe('preview');
    await page.keyboard.press('KeyV');
    expect(await keysSection.getAttribute('data-error')).toBe('duplicate');
    await page.keyboard.press('KeyB');
    await expect(keyOf('preview')).toHaveText('B');
    expect(await readSaved(page)).toMatchObject({ version: 5, bindings: { up: 'KeyV', right: 'KeyL', preview: 'KeyB' } });

    // The saved key is read back.
    await page.reload();
    await orFail(page.waitForSelector('canvas[data-arena][data-tick]'), failed);
    await openMenu(page);
    await page.locator('[data-menu="panel"] [data-action="keys"]').click();
    await expect(keyOf('preview')).toHaveText('B');
  } finally {
    expect(problems).toEqual([]);
  }
});
