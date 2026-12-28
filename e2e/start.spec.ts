import { expect, test, type Locator, type Page } from '@playwright/test';
import { orFail, watchProblems } from './support';

// The start screen at a bare address: the game's own fonts and pictures, the two ways on, and the two figures that keep
// to the edges of windows of other shapes.

const START = '[data-screen="start"]';
const CHAMPIONS = '[data-screen="champions"]';
const LOBBY = '[data-screen="friends"]';

const button = (page: Page, action: string) => page.locator(`${START} [data-action="${action}"]`);
const picture = (page: Page, name: string) => page.locator(`${START} img[src="menus/${name}.webp"]`);

async function box(locator: Locator) {
  const found = await locator.boundingBox();
  expect(found).not.toBeNull();
  return found!;
}

/** The families of the fonts the page has loaded. */
const loadedFonts = (page: Page) =>
  page.evaluate(() => [...new Set([...document.fonts].filter((font) => font.status === 'loaded').map((font) => font.family.replace(/["']/g, '')))].sort());

test('opens at the bare address, in the game\'s own fonts and pictures', async ({ page, baseURL }, testInfo) => {
  const { problems } = watchProblems(page);
  const elsewhere: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol !== 'data:' && url.origin !== new URL(baseURL!).origin) elsewhere.push(url.href);
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Claudeline\s*Champions/ })).toBeVisible();
  await expect(page.locator(`${START} button`)).toHaveText(['Play against bots', 'Play with friends', 'Settings']);
  await expect(button(page, 'bots')).toBeFocused();
  expect(await page.locator('canvas').count()).toBe(0);
  for (const name of ['hargrim-action', 'quillon-action']) {
    await expect.poll(() => picture(page, name).evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), { message: name }).toBe(true);
    await picture(page, name).evaluate((img: HTMLImageElement) => img.decode());
  }
  await expect.poll(() => loadedFonts(page)).toEqual(['Alegreya Sans', 'Federo']);
  await page.screenshot({ path: testInfo.outputPath('start.png') });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await expect.poll(async () => (await box(button(page, 'bots'))).width).toBeCloseTo(360, 0);
  await page.screenshot({ path: testInfo.outputPath('start-1080.png') });
  expect(elsewhere).toEqual([]);
  expect(problems).toEqual([]);
});

test('Enter plays against bots, and the arrow keys reach the friends', async ({ page }) => {
  const { problems } = watchProblems(page);
  await page.goto('/');
  await expect(button(page, 'bots')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator(CHAMPIONS)).toBeVisible();

  await page.goto('/');
  await expect(button(page, 'bots')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(button(page, 'online')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator(`${LOBBY}[data-visible="true"]`)).toBeVisible();
  await expect(page.locator(START)).toHaveCount(0);
  await page.locator(`${LOBBY} [data-action="back"]`).click();
  await expect(page.locator(START)).toBeVisible();
  expect(problems).toEqual([]);
});

test('an address without a setup opens it, any part of a setup skips it', async ({ page }) => {
  const { problems, failed } = watchProblems(page);
  await page.goto('/?foo=1');
  await expect(button(page, 'bots')).toBeFocused();
  expect(await page.locator('canvas').count()).toBe(0);
  await page.goto('/?difficulty=brutal');
  await orFail(page.waitForSelector('canvas[data-arena][data-tick]'), failed);
  await expect(page.locator('#menus [data-screen][data-visible="true"]')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('the figures keep to the edges of the window', async ({ page }) => {
  const { problems } = watchProblems(page);
  await page.goto('/');
  const left = picture(page, 'hargrim-action');
  const right = picture(page, 'quillon-action');
  const first = { left: await box(left), right: await box(right) };
  const past = { right: first.right.x + first.right.width - 1280, leftBelow: first.left.y + first.left.height - 720, rightBelow: first.right.y + first.right.height - 720 };

  const centred = async (width: number) => {
    for (const locator of [page.locator(`${START} h1`), button(page, 'bots'), button(page, 'online')]) {
      const found = await box(locator);
      expect(found.x + found.width / 2).toBeCloseTo(width / 2, 0);
    }
  };
  await centred(1280);

  await page.setViewportSize({ width: 2560, height: 1080 });
  await expect.poll(async () => (await box(left)).x).toBeCloseTo(1.5 * first.left.x, 0);
  const wide = await box(right);
  expect(wide.x + wide.width - 2560).toBeCloseTo(1.5 * past.right, 0);
  await centred(2560);

  await page.setViewportSize({ width: 1000, height: 1000 });
  await expect.poll(async () => { const found = await box(left); return found.y + found.height - 1000; }).toBeCloseTo(0.78125 * past.leftBelow, 0);
  const tall = await box(right);
  expect(tall.y + tall.height - 1000).toBeCloseTo(0.78125 * past.rightBelow, 0);
  await centred(1000);
  expect(problems).toEqual([]);
});

test('works before a picture arrives', async ({ page }) => {
  const { problems } = watchProblems(page);
  // Never answered: neither a picture nor a font. The page's load event waits for them, so the test does not.
  await page.route('**/menus/*.webp', () => {});
  await page.route('**/menus/fonts/*', () => {});
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await button(page, 'bots').click();
  await expect(page.locator(CHAMPIONS)).toBeVisible();
  expect(problems).toEqual([]);
});

test('a click beside the buttons keeps the keys', async ({ page }) => {
  const { problems } = watchProblems(page);
  await page.goto('/');
  await expect(button(page, 'bots')).toBeFocused();
  await page.mouse.click(60, 660);
  await expect(button(page, 'bots')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.locator(`${LOBBY}[data-visible="true"]`)).toBeVisible();
  expect(problems).toEqual([]);
});

test('a double click presses nothing on the next screen', async ({ page }) => {
  const { problems } = watchProblems(page);
  await page.goto('/');
  const found = await box(button(page, 'online'));
  await page.mouse.dblclick(found.x + found.width / 2, found.y + found.height - 6);
  await expect(page.locator(`${LOBBY}[data-visible="true"]`)).toBeVisible();
  await expect(page.locator(`${LOBBY} [data-part="message"]`)).toHaveText('');
  expect(problems).toEqual([]);
});

test('leaves no box of a picture that cannot be loaded', async ({ page }) => {
  await page.route('**/menus/*.webp', (route) => route.abort());
  await page.goto('/');
  for (const name of ['hargrim-action', 'quillon-action']) await expect(picture(page, name)).toBeHidden();
  await expect(button(page, 'bots')).toBeFocused();
});
