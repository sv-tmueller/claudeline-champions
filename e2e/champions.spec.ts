import { SLOTS, type Slot } from '@claudeline/sim';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { abilityGlyph } from '../packages/client/src/ability-glyphs';
import { abilityText } from '../packages/client/src/ability-text';
import { DEFAULT_BINDINGS } from '../packages/client/src/bindings';
import { SETTINGS_KEY } from '../packages/client/src/platform';
import { DEFAULT_MATCH, expectKitRows, expectUncut, openChampions, orFail, readKit, readKitPanel, watchProblems } from './support';

// The champion screen: "Play against bots" on the start screen leads to it. A pick changes the screen in place,
// "Start match" plays the setup, and the screen stays until the match shows its first picture.

const ROSTER = ['hargrim', 'quillon', 'lumeth', 'skerrow', 'ondrel', 'brimwick', 'durnhal', 'wrenna', 'ysmeer'];
const PICKED = '?champion=quillon&difficulty=hard&allydifficulty=easy&arena=lockworks&teamsize=3';
const CHAMPIONS = '[data-screen="champions"]';
const NUMBERS = '[data-screen="numbers"]';
const START = '[data-screen="start"]';
const ARENA_MODEL = '**/models/arenas/*.glb';
const SMALL = { width: 1280, height: 720 };
const LARGE = { width: 1920, height: 1080 };

const on = (page: Page, selector: string): Locator => page.locator(`${CHAMPIONS} ${selector}`);
const champion = (page: Page, id: string) => on(page, `[data-champion="${id}"]`);
const rows = (page: Page) => on(page, '[data-ab]');
const start = (page: Page) => on(page, '[data-action="start"]');

/** The values of the chosen entry of each group. */
async function chosen(page: Page): Promise<(string | null)[]> {
  const marks = ['data-champion', 'data-arena-id', 'data-team-size', 'data-ally-difficulty', 'data-difficulty', 'data-graphics'];
  return Promise.all(marks.map((mark) => on(page, `[${mark}][aria-checked="true"]`).getAttribute(mark)));
}

const rowBoxes = (page: Page) => rows(page).evaluateAll((found) => found.map((row) => JSON.stringify(row.getBoundingClientRect())));

/** How far the needle has turned, in degrees clockwise from the top. */
const needle = (page: Page) =>
  on(page, '.needle').evaluate((found) => {
    const [a, b] = new DOMMatrix(getComputedStyle(found).transform).toFloat64Array() as unknown as number[];
    return (Math.atan2(b!, a!) * 180) / Math.PI;
  });

/** Where the needle points at a row: the ring's centre is (634, 318) of the board and its radius 238. */
async function angleTo(row: Locator): Promise<number> {
  const found = (await row.boundingBox())!;
  return 90 + (Math.asin((found.y + found.height / 2 - 318) / 238) * 180) / Math.PI;
}

/** The drawing in each line: the names of its parts, and whether it shows in the colour of its line, solid parts filled. */
const glyphs = (lines: Locator) =>
  lines.evaluateAll((found) =>
    found.map((line) => {
      const [glyph, ...more] = line.querySelectorAll('svg[data-glyph]');
      if (!glyph || more.length > 0) return `${line.querySelectorAll('svg[data-glyph]').length} drawings`;
      const colour = getComputedStyle(glyph.parentElement!).color;
      const parts = [...glyph.querySelectorAll('[data-primary] *, [data-badge] *')];
      return {
        primary: glyph.getAttribute('data-glyph'),
        badges: [...glyph.querySelectorAll('[data-badge]')].map((badge) => badge.getAttribute('data-badge')),
        shows:
          glyph.getBoundingClientRect().width > 8 &&
          getComputedStyle(glyph).stroke === colour &&
          parts.every((part) => getComputedStyle(part).fill === (part.getAttribute('data-fill') === 'solid' ? colour : 'none')),
      };
    }),
  );

/** The drawings the HUD has for these slots of a champion. */
const glyphsOf = (id: string, slots: readonly Slot[]) =>
  slots.map((slot) => {
    const { primary, badges } = abilityGlyph(readKit(id).slots[slot]);
    return { primary, badges, shows: true };
  });

test('opens with the defaults, and nothing is cut or moves', async ({ page }, testInfo) => {
  const { problems, failed } = watchProblems(page);
  await openChampions(page);
  await orFail(expect(page.locator(CHAMPIONS)).toBeVisible(), failed);
  expect(await page.locator('canvas').count()).toBe(0);
  expect(await on(page, '[data-champion]').evaluateAll((found) => found.map((entry) => entry.getAttribute('data-champion')))).toEqual(ROSTER);
  for (const id of ROSTER) await expect(champion(page, id)).toHaveAttribute('data-available', 'true');
  await expect(champion(page, 'hargrim')).toBeFocused();
  expect(await chosen(page)).toEqual(['hargrim', 'quarry', '2', 'normal', 'normal', 'classic']);
  await expect(on(page, '[data-arena-id="quarry"]')).toHaveText('Quarry Court');
  await expect(on(page, '[data-graphics]')).toHaveText(['Classic', 'Realistic']);
  await expect(start(page)).toHaveAttribute('href', DEFAULT_MATCH.slice(1));
  await expect(start(page)).toHaveText('Start match');

  const first = await rowBoxes(page);
  expect(first).toHaveLength(7);
  for (const id of ROSTER) {
    await champion(page, id).click();
    const figure = on(page, '.figure').filter({ visible: true });
    await expect(figure).toHaveCount(1);
    await expect(figure.locator('img')).toHaveAttribute('src', `menus/${id}-stand.webp`);
    expect(await glyphs(rows(page)), id).toEqual(glyphsOf(id, SLOTS));
    for (let row = 0; row < 7; row++) {
      await rows(page).nth(row).hover();
      await expect(rows(page).nth(row)).toHaveAttribute('aria-pressed', 'true');
      await expectUncut(page);
      expect(await rowBoxes(page), `${id}, row ${row}`).toEqual(first);
    }
  }

  await champion(page, 'hargrim').click();
  await rows(page).nth(0).hover();
  await expect.poll(() => page.evaluate(() => [...document.images].every((img) => img.complete && img.naturalWidth > 0))).toBe(true);
  await page.evaluate(() => document.fonts.ready);
  await expect.poll(() => needle(page)).toBeCloseTo(await angleTo(rows(page).nth(0)), 0);
  await page.screenshot({ path: testInfo.outputPath('champions.png') });
  await page.setViewportSize(LARGE);
  await expectUncut(page);
  await page.screenshot({ path: testInfo.outputPath('champions-1080.png') });
  await page.setViewportSize(SMALL);
  await on(page, '[data-action="numbers"]').click();
  await expect(page.locator(NUMBERS)).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('numbers.png') });
  expect(problems).toEqual([]);
});

test('the keyboard alone sets up a match and starts it', async ({ page }) => {
  test.setTimeout(120_000);
  const { problems, failed } = watchProblems(page);
  const press = async (key: string, focused: Locator) => {
    await page.keyboard.press(key);
    await expect(focused).toBeFocused();
  };
  await page.goto('/');
  await expect(page.locator(`${START} [data-action="bots"]`)).toBeFocused();
  await press('Enter', champion(page, 'hargrim'));
  await press('ArrowRight', champion(page, 'quillon'));
  await press('Enter', champion(page, 'quillon'));
  await press('Tab', on(page, '[data-action="numbers"]'));
  await press('Tab', rows(page).nth(0));
  await press('Tab', on(page, '[data-arena-id="quarry"]'));
  await press('ArrowRight', on(page, '[data-arena-id="lockworks"]'));
  await press('Enter', on(page, '[data-arena-id="lockworks"]'));
  await press('Tab', on(page, '[data-team-size="2"]'));
  await press('ArrowRight', on(page, '[data-team-size="3"]'));
  await press('Enter', on(page, '[data-team-size="3"]'));
  await press('Tab', on(page, '[data-ally-difficulty="normal"]'));
  await press('ArrowLeft', on(page, '[data-ally-difficulty="easy"]'));
  await press('Enter', on(page, '[data-ally-difficulty="easy"]'));
  expect(await chosen(page)).toEqual(['quillon', 'lockworks', '3', 'easy', 'normal', 'classic']);
  await press('Tab', on(page, '[data-difficulty="normal"]'));
  await press('ArrowRight', on(page, '[data-difficulty="hard"]'));
  await press('Enter', on(page, '[data-difficulty="hard"]'));
  await press('Tab', on(page, '[data-graphics="classic"]'));
  await press('Tab', start(page));
  expect(await chosen(page)).toEqual(['quillon', 'lockworks', '3', 'easy', 'hard', 'classic']);
  // The picks never leave the page.
  expect(new URL(page.url()).search).toBe('');
  await page.keyboard.press('Enter');
  await orFail(page.waitForSelector('canvas[data-arena="lockworks"][data-bar5]', { timeout: 60_000 }), failed);
  await expect(page.locator('#menus [data-screen][data-visible="true"]')).toHaveCount(0);
  expect(new URL(page.url()).search).toBe(PICKED);
  await expect(page.locator('[data-hud="health-bar"] [data-part="health-text"]')).toHaveText('120 / 120');
  await page.reload();
  await orFail(page.waitForSelector('canvas[data-arena="lockworks"][data-bar5]', { timeout: 60_000 }), failed);
  expect(new URL(page.url()).search).toBe(PICKED);
  expect(problems).toEqual([]);
});

test('shows the player\'s own keys, and the needle follows', async ({ page }) => {
  const { problems } = watchProblems(page);
  const settings = JSON.stringify({ version: 1, bindings: { ...DEFAULT_BINDINGS, E: 'KeyT' } });
  await page.addInitScript(([key, value]) => localStorage.setItem(key!, value!), [SETTINGS_KEY, settings]);
  await openChampions(page);
  await champion(page, 'quillon').click();
  await expect(rows(page).locator('b')).toHaveText(['Left click', 'Right click', 'Space', 'Q', 'T', 'R', 'F']);
  await rows(page).nth(4).hover();
  await expect(on(page, '.ex b')).toHaveText('Shift + T');
  await expect.poll(() => needle(page)).toBeCloseTo(await angleTo(rows(page).nth(4)), 0);
  await rows(page).nth(1).hover();
  await expect.poll(() => needle(page)).toBeCloseTo(await angleTo(rows(page).nth(1)), 0);
  // The focus takes it from a pointer that rests on another row.
  await on(page, '[data-action="numbers"]').focus();
  await page.keyboard.press('Tab');
  await expect(rows(page).nth(1)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(rows(page).nth(6)).toBeFocused();
  await expect(rows(page).nth(6)).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => needle(page)).toBeCloseTo(await angleTo(rows(page).nth(6)), 0);
  await expect(on(page, '.open')).toContainText('energy');
  expect(problems).toEqual([]);
});

test('all numbers', async ({ page }) => {
  test.setTimeout(120_000);
  const { problems } = watchProblems(page);
  await openChampions(page);
  for (const id of ROSTER) {
    await champion(page, id).click();
    await on(page, '[data-action="numbers"]').click();
    await expect(page.locator(`${NUMBERS} [data-action="back"]`)).toBeFocused();
    const read = await readKitPanel(page, NUMBERS);
    expectKitRows(read, id);
    expect(read.lines.filter((line) => line.ex === 'false'), id).toHaveLength(7);
    expect(read.lines.filter((line) => line.ex === 'true'), id).toHaveLength(2);
    const text = abilityText(id)!;
    for (const line of read.lines) {
      const slot = line.slot as keyof typeof text.slots;
      expect(line.name, `${id} ${slot}`).toBe(text.slots[slot].name);
      expect(line.text, `${id} ${slot}`).toBe(line.ex === 'true' ? text.ex[slot] : text.slots[slot].text);
      expect(line.key, `${id} ${slot}`).toMatch(line.ex === 'true' ? /^Shift \+ / : /^(?!Shift)/);
    }
    expect(await glyphs(page.locator(`${NUMBERS} [data-part="ability"]`)), id).toEqual(glyphsOf(id, read.lines.map((line) => line.slot as Slot)));
    await expectUncut(page);
    await page.setViewportSize(LARGE);
    await expectUncut(page);
    await page.setViewportSize(SMALL);
    for (const key of ['Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
      await page.keyboard.press(key);
      expect(await page.evaluate(() => document.activeElement?.closest('[data-screen]')?.getAttribute('data-screen') ?? null)).not.toBe('champions');
    }
    await page.keyboard.press('Escape');
    await expect(page.locator(NUMBERS)).toBeHidden();
    await expect(on(page, '[data-action="numbers"]')).toBeFocused();
  }
  expect(problems).toEqual([]);
});

test('Back and Escape keep the picks', async ({ page }) => {
  const { problems } = watchProblems(page);
  await openChampions(page);
  await champion(page, 'quillon').click();
  await on(page, '[data-arena-id="lockworks"]').click();
  await on(page, '[data-team-size="3"]').click();
  await on(page, '[data-ally-difficulty="easy"]').click();
  await on(page, '[data-difficulty="hard"]').click();
  await on(page, '[data-graphics="realistic"]').click();
  const picked = ['quillon', 'lockworks', '3', 'easy', 'hard', 'realistic'];
  expect(await chosen(page)).toEqual(picked);
  for (const leave of [() => on(page, '[data-action="back"]').click(), () => page.keyboard.press('Escape')]) {
    await leave();
    await expect(page.locator(CHAMPIONS)).toHaveCount(0);
    await expect(page.locator(NUMBERS)).toHaveCount(0);
    await expect(page.locator(`${START} [data-action="bots"]`)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(champion(page, 'quillon')).toBeFocused();
    expect(await chosen(page)).toEqual(picked);
  }
  expect(new URL(page.url()).search).toBe('');
  expect(problems).toEqual([]);
});

test('a 1v1 picks both champions, and the link, Restart and the setup keep them', async ({ page }) => {
  test.setTimeout(120_000);
  const { problems, failed } = watchProblems(page);
  const side = (value: string) => on(page, `[data-side="${value}"]`);
  const allies = on(page, '[data-ally-difficulty]');
  const search = '?champion=wrenna&difficulty=hard&allydifficulty=normal&arena=meridian&teamsize=1&opponent=brimwick';
  await openChampions(page);
  await expect(on(page, '[data-team-size]')).toHaveText(['1v1', '2v2', '3v3']);
  await expect(side('you')).toBeHidden();
  await on(page, '[data-team-size="1"]').click();
  await expect(side('you')).toHaveAttribute('aria-checked', 'true');
  for (const tier of await allies.all()) await expect(tier).toBeDisabled();

  // Each side takes any of the nine, and leaves the other side's pick alone.
  await champion(page, 'wrenna').click();
  await side('opponent').click();
  await expect(on(page, 'h1')).toHaveText('Choose your opponent');
  await expect(champion(page, 'hargrim')).toHaveAttribute('aria-checked', 'true');
  for (const id of ROSTER) {
    await champion(page, id).click();
    await expect(on(page, '.figure').filter({ visible: true }).locator('img')).toHaveAttribute('src', `menus/${id}-stand.webp`);
    await expect(start(page)).toHaveAttribute('href', `?champion=wrenna&difficulty=normal&arena=quarry&teamsize=1&opponent=${id}`);
  }
  await champion(page, 'brimwick').click();
  await expect(side('you')).toHaveText('You: Wrenna');
  await expect(side('opponent')).toHaveText('Opponent: Brimwick');
  await expectUncut(page);

  // A larger team has no such choice: the gallery is the player's again, and the opponent comes back with the 1v1.
  await on(page, '[data-team-size="2"]').click();
  await expect(side('you')).toBeHidden();
  await expect(on(page, 'h1')).toHaveText('Choose your champion');
  await expect(champion(page, 'wrenna')).toHaveAttribute('aria-checked', 'true');
  await expect(allies.first()).toBeEnabled();
  await expect(start(page)).toHaveAttribute('href', '?champion=wrenna&difficulty=normal&arena=quarry&teamsize=2');
  await on(page, '[data-team-size="1"]').click();
  await on(page, '[data-arena-id="meridian"]').click();
  await on(page, '[data-difficulty="hard"]').click();
  await expect(start(page)).toHaveAttribute('href', search);

  const expectMatch = async () => {
    await orFail(page.waitForSelector('canvas[data-arena="meridian"][data-bar1]', { timeout: 60_000 }), failed);
    await expect(page.locator('#menus [data-screen][data-visible="true"]')).toHaveCount(0);
    expect(new URL(page.url()).search).toBe(search);
    await expect(page.locator('canvas[data-bar2]')).toHaveCount(0);
    const board = page.locator('[data-hud="scoreboard"]');
    await expect(board.locator('[data-team="ally"] [data-part="name"]')).toHaveText(['Wrenna']);
    await expect(board.locator('[data-team="enemy"] [data-part="name"]')).toHaveText(['Brimwick']);
  };
  await start(page).click();
  await expectMatch();
  await page.evaluate(() => {
    (window as unknown as { __old: true }).__old = true;
  });
  await page.keyboard.press('Escape');
  await page.locator('[data-screen="pause"] [data-action="change"]').click();
  await expect(side('you')).toHaveText('You: Wrenna');
  await expect(side('opponent')).toHaveText('Opponent: Brimwick');
  expect(await chosen(page)).toEqual(['wrenna', 'meridian', '1', 'normal', 'hard', 'classic']);
  await on(page, '[data-action="back"]').click();
  await page.locator('[data-screen="pause"] [data-action="restart"]').click();
  await orFail(page.waitForFunction(() => (window as unknown as { __old?: true }).__old !== true), failed);
  await expectMatch();
  expect(problems).toEqual([]);
});

test('Start match is a link', async ({ page, context }) => {
  // The new tab loads a whole match, beside whatever else the computer is doing.
  test.setTimeout(120_000);
  const { problems } = watchProblems(page);
  await openChampions(page);
  await champion(page, 'quillon').click();
  // Playwright loses some of the tabs a click with Ctrl opens, though the match runs in them. The request always comes.
  const setup = /\/\?champion=quillon&difficulty=normal&arena=quarry&teamsize=2$/;
  await Promise.all([
    context.waitForEvent('request', (request) => request.isNavigationRequest() && setup.test(request.url())),
    start(page).click({ modifiers: ['ControlOrMeta'] }),
  ]);
  await expect(champion(page, 'quillon')).toBeVisible();
  expect(new URL(page.url()).search).toBe('');
  expect(await page.locator('canvas').count()).toBe(0);
  await on(page, '[data-graphics="realistic"]').click();
  await expect(start(page)).toHaveAttribute('href', /&graphics=realistic$/);

  await openChampions(page, '/?graphics=realistic');
  await expect(on(page, '[data-graphics="realistic"]')).toHaveAttribute('aria-checked', 'true');
  expect(problems).toEqual([]);
});

test('stays until the first picture', async ({ page }) => {
  test.setTimeout(120_000);
  const { problems, failed } = watchProblems(page);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(ARENA_MODEL, async (route) => {
    await held;
    await route.continue();
  });
  await openChampions(page);
  const other = (await champion(page, 'quillon').boundingBox())!;
  const middle = { x: other.x + other.width / 2, y: other.y + other.height / 2 };
  const again = (await start(page).boundingBox())!;
  await start(page).click();
  await orFail(page.waitForSelector('canvas', { state: 'attached', timeout: 60_000 }), failed);
  await expect(page.locator(CHAMPIONS)).toBeVisible();
  const address = page.url();
  await page.mouse.click(middle.x, middle.y);
  await page.mouse.click(again.x + again.width / 2, again.y + again.height / 2);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(page.locator(CHAMPIONS)).toBeVisible();
  await expect(champion(page, 'hargrim')).toHaveAttribute('aria-checked', 'true');
  expect(page.url()).toBe(address);
  expect(await page.locator('canvas').count()).toBe(1);
  release();
  await orFail(page.waitForSelector('canvas[data-arena="quarry"][data-bar3]', { timeout: 60_000 }), failed);
  await expect(page.locator('#menus [data-screen][data-visible="true"]')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('works again when the match cannot load', async ({ page }) => {
  test.setTimeout(120_000);
  const { problems } = watchProblems(page);
  let asked = 0;
  await page.route(ARENA_MODEL, (route) => (asked++ === 0 ? route.fulfill({ status: 404 }) : route.continue()));
  await openChampions(page);
  await champion(page, 'quillon').click();
  await start(page).click();
  // The error reaches the console.
  await expect.poll(() => problems.length, { timeout: 60_000 }).toBeGreaterThan(0);
  await expect(champion(page, 'quillon')).toBeFocused();
  // The screen works: a pick with the Space bar, back to the start, and in again.
  await champion(page, 'lumeth').focus();
  await page.keyboard.press('Space');
  await expect(champion(page, 'lumeth')).toHaveAttribute('aria-checked', 'true');
  await on(page, '[data-action="back"]').click();
  await page.locator(`${START} [data-action="bots"]`).click();
  await expect(champion(page, 'lumeth')).toHaveAttribute('aria-checked', 'true');
  const before = problems.length;
  await start(page).click();
  await page.waitForSelector('canvas[data-arena="quarry"][data-bar3]', { timeout: 60_000 });
  expect(new URL(page.url()).searchParams.get('champion')).toBe('lumeth');
  await expect(page.locator('#menus [data-screen][data-visible="true"]')).toHaveCount(0);
  expect(problems).toHaveLength(before);
});

test('works again every time the match cannot load', async ({ page }) => {
  test.setTimeout(120_000);
  const { problems } = watchProblems(page);
  await page.route(ARENA_MODEL, (route) => route.fulfill({ status: 404 }));
  await openChampions(page);
  await champion(page, 'quillon').click();
  await on(page, '[data-arena-id="lockworks"]').click();
  await on(page, '[data-team-size="3"]').click();
  await on(page, '[data-ally-difficulty="easy"]').click();
  await on(page, '[data-difficulty="hard"]').click();
  // The first start leaves the page where it is. The others load the address of the setup, the last one once more.
  for (let i = 0; i < 3; i++) {
    const before = problems.length;
    await start(page).click();
    await expect.poll(() => problems.length, { timeout: 60_000 }).toBeGreaterThan(before);
    await expect(champion(page, 'quillon')).toBeFocused({ timeout: 60_000 });
    expect(await chosen(page)).toEqual(['quillon', 'lockworks', '3', 'easy', 'hard', 'classic']);
    expect(new URL(page.url()).search).toBe(PICKED);
  }
  await page.unroute(ARENA_MODEL);
  await start(page).click();
  await page.waitForSelector('canvas[data-arena="lockworks"][data-bar5]', { timeout: 60_000 });
  await expect(page.locator('#menus [data-screen][data-visible="true"]')).toHaveCount(0);
});

test('still reaches the friends after a match that cannot load', async ({ page }) => {
  await page.route(ARENA_MODEL, (route) => route.fulfill({ status: 404 }));
  const { problems } = watchProblems(page);
  await openChampions(page);
  await start(page).click();
  await expect.poll(() => problems.length, { timeout: 60_000 }).toBeGreaterThan(0);
  await on(page, '[data-action="back"]').click();
  await page.locator(`${START} [data-action="online"]`).click();
  await expect(page.locator('[data-screen="friends"][data-visible="true"]')).toBeVisible();
});

test('turns the needle at once with less motion', async ({ page }) => {
  const durations = () =>
    on(page, '.needle, .reading').evaluateAll((found) => found.map((part) => getComputedStyle(part).transitionDuration));
  await openChampions(page);
  expect(await durations()).toEqual([expect.stringMatching(/^0\.25s/), expect.stringMatching(/^0\.25s/)]);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await durations()).toEqual(['0s', '0s']);
});

test('works without its pictures', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/menus/*.webp', (route) => route.abort());
  /** The pictures of a screen that are still in sight. */
  const inSight = (screen: string) => page.locator(`${screen} img`).filter({ visible: true }).count();
  await page.goto('/');
  await expect.poll(() => inSight(START)).toBe(0);
  await page.locator(`${START} [data-action="bots"]`).click();
  await expect(champion(page, 'hargrim')).toBeFocused();
  await expect.poll(() => inSight(CHAMPIONS)).toBe(0);
  await start(page).focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('canvas[data-arena="quarry"][data-bar3]', { timeout: 60_000 });
  expect(errors).toEqual([]);
});
