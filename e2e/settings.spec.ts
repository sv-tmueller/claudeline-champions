import { expect, test, type Locator, type Page } from '@playwright/test';
import { DEFAULT_BINDINGS, UNBOUND } from '../packages/client/src/bindings';
import { SETTINGS_KEY } from '../packages/client/src/platform';
import { expectUncut, installFakeAudio, openChampions, orFail, readAudio, watchProblems } from './support';

// The settings screen before a match: keys, sound and the zoom a round starts with. What is set there holds in the
// match and after a reload.

const START = '[data-screen="start"]';
const SETTINGS = '[data-screen="settings"]';
const CHAMPIONS = '[data-screen="champions"]';
const SMALL = { width: 1280, height: 720 };
const LARGE = { width: 1920, height: 1080 };
/** For what waits on a match drawn without a graphics card. */
const SLOW = { timeout: 90_000 };
/** The master gain is 0.2 at the volume 1 (audio.ts). */
const MASTER_AT_1 = 0.2;

const on = (page: Page, selector: string): Locator => page.locator(`${SETTINGS} ${selector}`);
const binding = (page: Page, action: string) => on(page, `[data-binding="${action}"]`);
const key = (page: Page, action: string) => binding(page, action).locator('[data-part="key"]');
const slider = (page: Page, action: 'volume' | 'zoom') => on(page, `[data-action="${action}"]`);
const says = (page: Page) => on(page, '[role="status"]');
const saved = (page: Page) => page.evaluate((name) => JSON.parse(localStorage.getItem(name) ?? 'null') as unknown, SETTINGS_KEY);

async function openSettings(page: Page): Promise<void> {
  await page.goto('/');
  await page.locator(`${START} [data-action="settings"]`).click();
  await expect(page.locator(SETTINGS)).toBeVisible();
}

test('changes a key, the volume and the zoom before a match', async ({ page }) => {
  test.setTimeout(240_000);
  const { problems, failed } = watchProblems(page);
  const press = async (name: string, focused: Locator) => {
    await page.keyboard.press(name);
    await expect(focused).toBeFocused();
  };
  const settingsButton = page.locator(`${START} [data-action="settings"]`);
  await installFakeAudio(page);
  await page.goto('/');
  await expect(page.locator(`${START} button`)).toHaveText(['Play against bots', 'Play with friends', 'Settings']);
  await expect(page.locator(`${START} [data-action="bots"]`)).toBeFocused();
  await press('ArrowDown', page.locator(`${START} [data-action="online"]`));
  await press('ArrowDown', settingsButton);
  await press('Enter', on(page, '[data-action="back"]'));

  await press('Tab', on(page, '[data-sound="on"]'));
  await press('Tab', slider(page, 'volume'));
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowLeft');
  await expect(slider(page, 'volume')).toHaveValue('0.9');
  await press('Tab', slider(page, 'zoom'));
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowRight');
  await expect(slider(page, 'zoom')).toHaveValue('0.34');
  await press('Tab', on(page, '[data-action="reset"]'));
  await press('Tab', binding(page, 'up'));
  for (let i = 0; i < 9; i++) await page.keyboard.press('ArrowDown');
  await expect(binding(page, 'E')).toBeFocused();
  await expect(key(page, 'E')).toHaveText('E');
  await page.keyboard.press('Enter');
  await expect(key(page, 'E')).toHaveText('Press a key');
  await page.keyboard.press('t');
  await expect(key(page, 'E')).toHaveText('T');
  await expect(says(page)).toHaveText('');

  // Sound off and on again.
  for (let i = 0; i < 9; i++) await page.keyboard.press('ArrowUp');
  await press('Shift+Tab', on(page, '[data-action="reset"]'));
  await press('Shift+Tab', slider(page, 'zoom'));
  await press('Shift+Tab', slider(page, 'volume'));
  await press('Shift+Tab', on(page, '[data-sound="on"]'));
  await press('ArrowRight', on(page, '[data-sound="off"]'));
  await page.keyboard.press('Enter');
  await expect(on(page, '[data-sound="off"]')).toHaveAttribute('aria-checked', 'true');
  expect(await saved(page)).toMatchObject({ muted: true });
  await press('ArrowLeft', on(page, '[data-sound="on"]'));
  await page.keyboard.press('Enter');
  await expect(on(page, '[data-sound="on"]')).toHaveAttribute('aria-checked', 'true');
  expect(await saved(page)).toMatchObject({ muted: false, volume: 0.9, zoom: 0.34, bindings: { E: 'KeyT' } });

  await page.keyboard.press('Escape');
  await expect(page.locator(SETTINGS)).toBeHidden();
  await expect(settingsButton).toBeFocused();

  await press('ArrowUp', page.locator(`${START} [data-action="online"]`));
  await press('ArrowUp', page.locator(`${START} [data-action="bots"]`));
  await page.keyboard.press('Enter');
  await expect(page.locator(`${CHAMPIONS} [data-ab] b`).nth(4)).toHaveText('T');
  await page.locator(`${CHAMPIONS} [data-action="start"]`).focus();
  await page.keyboard.press('Enter');

  const played = async () => {
    await orFail(page.waitForSelector('canvas[data-arena][data-tick]', SLOW), failed);
    await expect(page.locator('#menus [data-screen][data-visible="true"]')).toHaveCount(0, SLOW);
    await expect(page.locator('[data-slot="E"] [data-part="key"]')).toHaveText('T');
    await expect(page.locator('canvas')).toHaveAttribute('data-zoom', '0.34');
    await orFail(expect(page.locator('canvas')).toHaveAttribute('data-phase', 'round', SLOW), failed);
    await page.keyboard.press('t');
    expect((await readAudio(page)).master).toBeCloseTo(MASTER_AT_1 * 0.9, 6);
  };
  await played();
  await page.keyboard.down('t');
  await orFail(expect(page.locator('[data-slot="E"] [data-part="seconds"]')).toHaveText(/^\d+$/, SLOW), failed);
  await page.keyboard.up('t');

  await page.reload();
  await played();
  await openSettings(page);
  await expect(key(page, 'E')).toHaveText('T');
  await expect(slider(page, 'volume')).toHaveValue('0.9');
  await expect(slider(page, 'zoom')).toHaveValue('0.34');
  await expect(on(page, '[data-sound="on"]')).toHaveAttribute('aria-checked', 'true');
  expect(problems).toEqual([]);
});

test('a held key presses once', async ({ page }) => {
  const { problems } = watchProblems(page);
  await openChampions(page);
  await page.locator(`${CHAMPIONS} [data-action="numbers"]`).focus();
  // A second `down` of a key is its repeat.
  for (let i = 0; i < 4; i++) await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(page.locator('[data-screen="numbers"]')).toBeVisible();
  expect(problems).toEqual([]);
});

test('says who has a key', async ({ page }) => {
  const { problems } = watchProblems(page);
  await openSettings(page);
  await binding(page, 'E').focus();
  // Enter asks, and is still held: its repeats are not the new key. A second `down` of a key is its repeat.
  for (let i = 0; i < 3; i++) await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(says(page)).toHaveText('Press the new key for the second ability, or Escape to keep E.');
  await page.keyboard.press('r');
  await expect(says(page)).toHaveText('R belongs to the third ability. Press a different key, or Escape to keep E.');
  await page.keyboard.press('Tab');
  await expect(says(page)).toHaveText('This key is reserved. Press a different key, or Escape to keep E.');
  await expect(key(page, 'E')).toHaveText('Press a key');
  await page.keyboard.press('Escape');
  await expect(says(page)).toHaveText('');
  await expect(key(page, 'E')).toHaveText('E');
  await expect(page.locator(SETTINGS)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator(SETTINGS)).toBeHidden();
  await expect(page.locator(`${START} [data-action="settings"]`)).toBeFocused();
  expect(await saved(page)).toBeNull();
  expect(problems).toEqual([]);
});

test('keeps a slider that is still held when the page goes', async ({ page }) => {
  const { problems } = watchProblems(page);
  await openSettings(page);
  const box = (await slider(page, 'volume').boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2);
  await page.mouse.down();
  await expect(slider(page, 'volume')).not.toHaveValue('1');
  const value = Number(await slider(page, 'volume').inputValue());
  expect(await saved(page), 'not saved while it is held').toBeNull();
  await page.reload();
  expect(await saved(page)).toMatchObject({ volume: value });
  expect(problems).toEqual([]);
});

test('lists the keys as drawn, resets them, and nothing is cut', async ({ page }, testInfo) => {
  const { problems } = watchProblems(page);
  await openSettings(page);
  await expect(on(page, '[data-binding] [data-part="action"]')).toHaveText([
    'Move up', 'Move left', 'Move down', 'Move right', 'Zoom in', 'Zoom out', 'Preview (hold)',
    'Mobility', 'First ability', 'Second ability', 'Third ability', 'Ultimate', 'Cast on yourself (hold)',
  ]);
  // Two columns, the first of seven up to the preview.
  const left = (action: string) => binding(page, action).boundingBox().then((found) => found!.x);
  expect(await left('preview')).toBe(await left('up'));
  expect(await left('SPACE')).toBeGreaterThan(await left('up'));
  const shots = async (name: string) => {
    await page.evaluate(() => document.fonts.ready);
    await expectUncut(page);
    await page.screenshot({ path: testInfo.outputPath(name) });
  };
  await shots('settings.png');
  await page.setViewportSize(LARGE);
  await shots('settings-1080.png');
  await page.setViewportSize(SMALL);

  // The longest sentence: an action without a key asks, and gets the key of the longest name.
  const bindings = JSON.stringify({ version: 4, bindings: { ...DEFAULT_BINDINGS, selfCast: 'KeyV', preview: UNBOUND }, muted: false, volume: 1, zoom: 0.4 });
  await page.evaluate(([name, value]) => localStorage.setItem(name!, value!), [SETTINGS_KEY, bindings]);
  await openSettings(page);
  await binding(page, 'preview').click();
  await expect(says(page)).toHaveText('Press the new key for the preview, or Escape to leave it without one.');
  await page.keyboard.press('v');
  await expect(says(page)).toHaveText('V belongs to casting on yourself. Press a different key, or Escape to leave it without one.');
  await shots('settings-says.png');
  await page.setViewportSize(LARGE);
  await expectUncut(page);
  await page.setViewportSize(SMALL);

  await page.keyboard.press('Escape');
  await binding(page, 'up').click();
  await page.keyboard.press('i');
  await expect(key(page, 'up')).toHaveText('I');
  await on(page, '[data-action="reset"]').click();
  await expect(key(page, 'up')).toHaveText('W');
  await expect(key(page, 'preview')).toHaveText('V');
  await on(page, '[data-action="back"]').click();
  await expect(page.locator(SETTINGS)).toBeHidden();
  expect(problems).toEqual([]);
});
