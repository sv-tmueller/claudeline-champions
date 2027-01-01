import { expect, test, type Page, type TestInfo } from '@playwright/test';
import {
  DEFAULT_MATCH,
  HOSTED,
  SERVER,
  SLOW,
  action,
  expectFocusShown,
  expectRing,
  expectUncut,
  expectWalkable,
  field,
  hostWithNetworks,
  orFail,
  step,
  waitForPhase,
  watchProblems,
} from './support';

// Every state of every screen of the menus, in the real game, each asked the same: is every control reached with Tab
// and the arrow keys alone, with a focus that can be seen, and is the screen whole in windows of every shape. A state
// that does not open fails the test. The states share as few page loads and matches as they can.

const SIZES = [[1280, 720], [1920, 1080], [1024, 768], [1366, 768], [2560, 1080], [900, 1200]] as const;
/** The sizes of the drawing, of which a picture of each state is kept. */
const PICTURED = [1280, 1920];

const screen = (page: Page, name: string) => page.locator(`#menus [data-screen="${name}"][data-visible="true"]`);

const topScreen = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll('#menus [data-screen][data-visible="true"]')].at(-1)?.getAttribute('data-screen'));

/** The state is open as `name`, on top. */
async function expectOpen(page: Page, name: string, state: string): Promise<void> {
  await expect(screen(page, name), state).toBeVisible(SLOW);
  expect(await topScreen(page), state).toBe(name);
  await page.evaluate(() => document.fonts.ready);
}

/** The screen is whole in every window, and leaves the window as it was. */
async function expectFits(page: Page, state: string, testInfo: TestInfo): Promise<void> {
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await expectUncut(page, `${state} at ${width} x ${height}`);
    if (PICTURED.includes(width)) await page.screenshot({ path: testInfo.outputPath(`${state.replaceAll(' ', '-')}-${width}.png`) });
  }
  await page.setViewportSize({ width: 1280, height: 720 });
}

/** The menu with friends lets the match show, so each of its words stands on its solid disc. */
async function expectWordsOnDisc(page: Page): Promise<void> {
  const found = await screen(page, 'menu').evaluate((menu) => {
    const disc = menu.querySelector('.disc')!.getBoundingClientRect();
    const middle = { x: disc.x + disc.width / 2, y: disc.y + disc.height / 2 };
    const off: string[] = [];
    let words = 0;
    const texts = document.createTreeWalker(menu, NodeFilter.SHOW_TEXT);
    for (let text = texts.nextNode(); text; text = texts.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(text);
      for (const box of range.getClientRects()) {
        words++;
        const corners = [box.left, box.right].flatMap((x) => [box.top, box.bottom].map((y) => Math.hypot(x - middle.x, y - middle.y)));
        if (Math.max(...corners) > disc.width / 2) off.push(text.textContent ?? '');
      }
    }
    return { off, words };
  });
  expect(found.words, 'words of the menu').toBeGreaterThan(0);
  expect(found.off, 'words beside the disc').toEqual([]);
}

async function check(page: Page, name: string, state: string, testInfo: TestInfo): Promise<void> {
  await expectOpen(page, name, state);
  await expectWalkable(page, state);
  await expectFits(page, state, testInfo);
}

test('against bots, every control is reached by keys and every screen fits every window', async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  const { problems, failed } = watchProblems(page);
  const click = (name: string, mark: string) => screen(page, name).locator(`[data-action="${mark}"]`).click();

  await page.goto('/');
  await check(page, 'start', 'start', testInfo);

  await click('start', 'settings');
  await check(page, 'settings', 'settings', testInfo);
  // While a key is asked for, every key answers it, so the focus stays on its row.
  const row = screen(page, 'settings').locator('[data-binding="E"]');
  const says = screen(page, 'settings').locator('[role="status"]');
  await row.focus();
  await page.keyboard.press('Enter');
  await expect(says).toHaveText('Press the new key for the second ability, or Escape to keep E.');
  await expectFocusShown(page, 'a key asked for');
  await expectFits(page, 'a key asked for', testInfo);
  await page.keyboard.press('Tab');
  await expect(says).toHaveText('This key is reserved. Press a different key, or Escape to keep E.');
  await expect(row).toBeFocused();
  await expectFocusShown(page, 'a key refused');
  await expectFits(page, 'a key refused', testInfo);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');

  await click('start', 'bots');
  await check(page, 'champions', 'champions', testInfo);
  await click('champions', 'numbers');
  await check(page, 'numbers', 'numbers', testInfo);
  await page.keyboard.press('Escape');
  await screen(page, 'champions').locator('[data-team-size="1"]').click();
  await screen(page, 'champions').locator('[data-side="opponent"]').click();
  await check(page, 'champions', 'champions of a 1v1', testInfo);
  await screen(page, 'champions').locator('[data-team-size="2"]').click();

  await screen(page, 'champions').locator('[data-action="start"]').click();
  await orFail(page.waitForSelector('canvas[data-bar3]', SLOW), failed);
  await expect(page.locator('#menus [data-screen][data-visible="true"]')).toHaveCount(0, SLOW);
  await page.keyboard.press('Escape');
  await check(page, 'pause', 'pause', testInfo);
  await click('pause', 'settings');
  await check(page, 'settings', 'settings in a match', testInfo);
  await page.keyboard.press('Escape');
  await click('pause', 'change');
  await check(page, 'champions', 'champions over the pause', testInfo);

  // A small window while the match runs, a hundred times as fast. The bots decide who wins.
  await page.setViewportSize({ width: 320, height: 180 });
  await page.goto(`${DEFAULT_MATCH}&timescale=100`);
  await orFail(expect(screen(page, 'result')).toBeVisible(SLOW), failed);
  await page.setViewportSize({ width: 1280, height: 720 });
  // Its buttons rest a moment.
  await expect(screen(page, 'result').locator('[data-action="again"]')).toBeFocused();
  await expect(screen(page, 'result').locator('[data-part="title"]')).toHaveText(/^(Victory|Defeat)$/);
  await expectRing(page);
  await check(page, 'result', 'result against bots', testInfo);
  expect(problems).toEqual([]);
});

test('with friends, every control is reached by keys and every screen fits every window', async ({ page, browser }, testInfo) => {
  test.setTimeout(400_000);
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const guest = await context.newPage();
  const host = watchProblems(page);
  const joined = watchProblems(guest);
  // The host's browser blocks copying.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined });
    document.execCommand = () => false;
  });
  const room = (player: Page, selector: string) => player.locator(`[data-screen="room"] ${selector}`);
  const networks = ['192.168.178.23', '10.8.0.2', '172.20.10.4', '192.168.56.1'];
  try {
    const code = await hostWithNetworks(page, networks.map((address) => `http://${address}:8787`), host.failed, async () => {
      await check(page, 'room', 'room of the host', testInfo);
      await action(page, 'copy').click();
      await expect(field(page, 'link')).toHaveCSS('opacity', '1');
      await check(page, 'room', 'room with the link to copy by hand', testInfo);
    });
    await expect(room(page, '[data-action="copy"]')).toHaveText(networks);
    // The field had the focus, and is gone.
    await expect(room(page, '[data-action="copy"]').first()).toBeFocused();
    await check(page, 'room', 'room with several networks', testInfo);
    await room(page, '[data-action="copy"]').nth(1).click();
    await expect(field(page, 'link')).toHaveCSS('opacity', '1');
    await check(page, 'room', 'room with several networks and the link by hand', testInfo);

    await guest.goto(`http://${HOSTED}/?online=1`);
    await check(guest, 'friends', 'form', testInfo);
    await field(guest, 'name').fill('Bo');
    await field(guest, 'code').fill('ZZZZZ');
    await check(guest, 'friends', 'form with a code', testInfo);
    await action(guest, 'join').click();
    await expect(screen(guest, 'friends').locator('[data-part="message"]')).toHaveText('There is no room ZZZZZ. Check the code, or ask for a new link.');
    await check(guest, 'friends', 'form with a sentence', testInfo);
    await field(guest, 'code').fill(code);
    await action(guest, 'join').click();
    await orFail(step(guest, 'room').waitFor(SLOW), joined.failed);
    await check(guest, 'room', 'room of the guest', testInfo);

    await room(page, '[data-team-size="3"]').click();
    await expect(room(guest, '[data-team-size="3"]')).toHaveAttribute('aria-checked', 'true');
    await check(page, 'room', 'room of the host in 3v3', testInfo);
    await check(guest, 'room', 'room of the guest in 3v3', testInfo);

    await action(guest, 'change').click();
    await check(guest, 'champions', 'champions from the room', testInfo);
    await screen(guest, 'champions').locator('[data-action="back"]').click();
    await expect(screen(guest, 'room')).toBeVisible();

    // A round of 2v2 is the shortest, and a small picture draws fast.
    await room(page, '[data-team-size="2"]').click();
    await expect(room(guest, '[data-team-size="2"]')).toHaveAttribute('aria-checked', 'true');
    for (const player of [page, guest]) {
      await player.setViewportSize({ width: 320, height: 180 });
      await action(player, 'ready').click();
    }
    const results: [Page, string][] = [];
    for (const [player, problems] of [[page, host], [guest, joined]] as const) {
      await orFail(expect(screen(player, 'result')).toBeVisible({ timeout: 240_000 }), problems.failed);
      await expect(screen(player, 'result').locator('[data-action="lobby"]')).toBeFocused();
      results.push([player, (await screen(player, 'result').locator('[data-part="title"]').textContent()) ?? '']);
    }
    expect(results.map(([, title]) => title).sort()).toEqual(['Defeat', 'Victory']);
    for (const [player, title] of results) {
      await player.setViewportSize({ width: 1280, height: 720 });
      await check(player, 'result', `${title.toLowerCase()} with friends`, testInfo);
    }
  } finally {
    expect(host.problems).toEqual([]);
    expect(joined.problems).toEqual([]);
    await context.close();
  }
});

test('over a match with friends, the menu is reached by keys and fits every window', async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  const { problems, failed } = watchProblems(page);
  await page.clock.install();
  await page.goto(`/?server=${SERVER}`);
  await field(page, 'name').fill('Ada');
  await action(page, 'create').click();
  await orFail(step(page, 'room').waitFor(SLOW), failed);
  // Alone with bots: the menu is the same, and one page is drawn.
  await action(page, 'ready').click();
  await waitForPhase(page, 'round', failed);
  await page.keyboard.press('Escape');
  await expect(screen(page, 'menu')).toBeVisible(SLOW);
  // The match does not wait for a slow computer. Its end closes the menu, so the page's clock stands from here on.
  // It runs on while the test asks for the time. A pause that comes too late fails but stops it, so the next try holds.
  await expect(async () => page.clock.pauseAt(await page.evaluate(() => Date.now() + 200))).toPass(SLOW);
  await expectWordsOnDisc(page);
  await check(page, 'menu', 'menu with friends', testInfo);
  expect(problems).toEqual([]);
});
