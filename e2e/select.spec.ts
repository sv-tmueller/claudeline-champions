import { EX_ENERGY_COST } from '@claudeline/sim';
import type { KitDef } from '@claudeline/sim';
import { expect, test, type Page } from '@playwright/test';
import { abilityGlyph } from '../packages/client/src/ability-glyphs';
import { DEFAULT_MATCH, expectChampionRowFits, expectKitRows, orFail, readKit as readKitFile, readKitPanel, watchProblems } from './support';

// The pre-match select: the page opens on it at a bare address, the picks update the rows and
// the Start link without leaving the page, Start plays the setup, and an address that names a
// key skips it. The match itself is covered by the other specs, which enter with a key.
const ROSTER = ['hargrim', 'quillon', 'lumeth', 'skerrow', 'ondrel', 'brimwick', 'durnhal', 'wrenna', 'ysmeer'];
const PICKED = '?champion=quillon&difficulty=hard&arena=arena02&teamsize=3';
const PANEL = '[data-select="panel"]';
// The bare address, the one that opens the select; every spec that wants the default match
// enters with DEFAULT_MATCH.
const BARE = '/';

interface Row {
  key: string | null;
  current: string | null;
  available: string | null;
  href: string | null;
}

interface SelectRead {
  champions: Row[];
  arenas: Row[];
  teams: Row[];
  difficulties: Row[];
  start: string | null;
  visible: string | null;
}

/** Reads the four rows of the panel under `root`, each entry by its hooks. */
async function readRows(page: Page, root: string): Promise<SelectRead> {
  return page.evaluate((selector) => {
    const rows = (part: string, attribute: string): Row[] =>
      [...document.querySelectorAll<HTMLElement>(`${selector} [data-part="${part}"] > *`)].map((entry) => ({
        key: entry.getAttribute(attribute),
        current: entry.getAttribute('data-current'),
        available: entry.getAttribute('data-available'),
        href: entry.getAttribute('href'),
      }));
    return {
      champions: rows('select', 'data-champion'),
      arenas: rows('arena-select', 'data-arena-id'),
      teams: rows('team-select', 'data-team-size'),
      difficulties: rows('difficulty-select', 'data-difficulty'),
      start: document.querySelector(`${selector} [data-action="start"]`)?.getAttribute('href') ?? null,
      visible: document.querySelector(selector)?.getAttribute('data-visible') ?? null,
    };
  }, root);
}

/** The keys of the entries marked current: one per row. */
function current(rows: Row[]): (string | null)[] {
  return rows.filter((row) => row.current === 'true').map((row) => row.key);
}

test('opens on the select at a bare address, with the defaults current and no canvas', async ({ page }, testInfo) => {
  const { problems, failed } = watchProblems(page);
  try {
    await page.goto(BARE);
    await orFail(page.waitForSelector(`${PANEL}[data-visible="true"]`), failed);
    expect(await page.locator('canvas').count()).toBe(0);
    expect(await page.locator('#select').count()).toBe(1);

    const read = await readRows(page, PANEL);
    // The roster ids in roster order, each available once its kit file exists.
    expect(read.champions.map((row) => row.key)).toEqual(ROSTER);
    for (const row of read.champions) expect(row.available, `${row.key} is available`).toBe('true');
    expect(current(read.champions)).toEqual(['hargrim']);
    // The champion row does not wrap (no rule of select.css lets it), so the nine entries are on one
    // line and the panel, whole, inside the 1280 x 720 viewport (the entries are tighter than they
    // were with eight, see select.css).
    await expectChampionRowFits(page, PANEL, ROSTER);
    expect(current(read.arenas)).toEqual(['arena01']);
    expect(read.arenas.map((row) => row.key)).toEqual(['arena01', 'arena02', 'arena03']);
    expect(current(read.teams)).toEqual(['2']);
    expect(current(read.difficulties)).toEqual(['normal']);
    expect(read.start).toBe(DEFAULT_MATCH.slice(1));
    expect(read.start).toBe('?champion=hargrim&difficulty=normal&arena=arena01&teamsize=2');
    await page.screenshot({ path: testInfo.outputPath('select.png') });
  } finally {
    expect(problems).toEqual([]);
  }
});

test('picks update the rows and the Start link on the page, and Start plays the setup', async ({ page }) => {
  const { problems, failed } = watchProblems(page);
  try {
    await page.goto(BARE);
    await orFail(page.waitForSelector(`${PANEL}[data-visible="true"]`), failed);

    await page.click(`${PANEL} [data-champion="quillon"]`);
    await page.click(`${PANEL} [data-arena-id="arena02"]`);
    await page.click(`${PANEL} [data-team-size="3"]`);
    await page.click(`${PANEL} [data-difficulty="hard"]`);

    const picked = await readRows(page, PANEL);
    expect(current(picked.champions)).toEqual(['quillon']);
    expect(current(picked.arenas)).toEqual(['arena02']);
    expect(current(picked.teams)).toEqual(['3']);
    expect(current(picked.difficulties)).toEqual(['hard']);
    expect(picked.start).toBe(PICKED);
    // The picks never leave the page: the address is still the bare one.
    expect(new URL(page.url()).search).toBe('');
    expect(await page.locator('canvas').count()).toBe(0);

    await page.click(`${PANEL} [data-action="start"]`);
    await orFail(page.waitForSelector('canvas[data-arena="arena02"][data-tick]'), failed);
    await orFail(page.waitForSelector('canvas[data-bar5]'), failed);
    expect(new URL(page.url()).search).toBe(PICKED);
    expect(await page.locator('[data-hud="health-bar"] [data-part="health-text"]').textContent()).toBe('120 / 120');
    // The select is emptied, so the page is the page of a parameter launch.
    expect(await page.locator('#select').innerHTML()).toBe('');

    // The choices reached the relaunch links of the result panel and of the menu.
    for (const root of ['[data-result="panel"]', '[data-menu="panel"]']) {
      const read = await readRows(page, root);
      expect(current(read.champions), root).toEqual(['quillon']);
      expect(read.champions.find((row) => row.key === 'quillon')?.href, root).toBe(PICKED);
      expect(current(read.arenas), root).toEqual(['arena02']);
      expect(current(read.teams), root).toEqual(['3']);
      expect(current(read.difficulties), root).toEqual(['hard']);
      for (const row of [...read.arenas, ...read.difficulties]) expect(row.href, root).toContain('champion=quillon');
      expect(read.difficulties.find((row) => row.key === 'hard')?.href, root).toBe(PICKED);
    }

    // A reload goes straight into the same match: the address is the setup.
    await page.reload();
    await orFail(page.waitForSelector('canvas[data-arena="arena02"][data-bar5]'), failed);
    expect(await page.locator(PANEL).count()).toBe(0);
    expect(new URL(page.url()).search).toBe(PICKED);
  } finally {
    expect(problems).toEqual([]);
  }
});

test('skips the select when the address names a key, and opens it for an unrelated one', async ({ page }) => {
  const { problems, failed } = watchProblems(page);
  try {
    for (const address of ['/?champion=quillon', '/?difficulty=brutal']) {
      await page.goto(address);
      await orFail(page.waitForSelector('canvas[data-arena][data-tick]'), failed);
      expect(await page.locator(PANEL).count(), address).toBe(0);
    }
    await page.goto('/?foo=1');
    await orFail(page.waitForSelector(`${PANEL}[data-visible="true"]`), failed);
    expect(await page.locator('canvas').count()).toBe(0);
  } finally {
    expect(problems).toEqual([]);
  }
});

test('keeps the keyboard focus on the picked entry after the rows are rebuilt', async ({ page }) => {
  const { problems, failed } = watchProblems(page);
  try {
    await page.goto(BARE);
    await orFail(page.waitForSelector(`${PANEL}[data-visible="true"]`), failed);

    // A pick rebuilds the rows, so the entry that held the focus is a new element: the focus
    // must land on its successor in the same place of the same row, now the current one.
    await page.focus(`${PANEL} [data-champion="quillon"]`);
    await page.keyboard.press('Enter');
    const read = await page.evaluate(() => {
      const active = document.activeElement;
      return {
        champion: active?.getAttribute('data-champion') ?? null,
        current: active?.getAttribute('data-current') ?? null,
        inPanel: active?.closest('[data-select="panel"]') !== null,
      };
    });
    expect(read).toEqual({ champion: 'quillon', current: 'true', inPanel: true });

    // The same on another row, reached by the keyboard alone.
    await page.focus(`${PANEL} [data-difficulty="hard"]`);
    await page.keyboard.press('Enter');
    const hard = await page.evaluate(() => ({
      tier: document.activeElement?.getAttribute('data-difficulty') ?? null,
      current: document.activeElement?.getAttribute('data-current') ?? null,
    }));
    expect(hard).toEqual({ tier: 'hard', current: 'true' });
    expect(new URL(page.url()).search).toBe('');
  } finally {
    expect(problems).toEqual([]);
  }
});

// The kit panel: the ability names and sentences of the champion being picked, beside the rows.
const KIT = `${PANEL} [data-part="kit-panel"]`;

/** The kit panel under the select panel. */
const readKit = (page: Page) => readKitPanel(page, PANEL);

test('shows the kit panel of the picked champion, and rewrites it on a pick', async ({ page }) => {
  const { problems, failed } = watchProblems(page);
  try {
    await page.goto(BARE);
    await orFail(page.waitForSelector(`${PANEL}[data-visible="true"]`), failed);

    const hargrim = await readKit(page);
    expect(hargrim.kit).toBe('hargrim');
    // Seven slots in HUD order, and an EX line under each of the two EX slots of Hargrim's kit.
    expect(hargrim.lines.map((line) => line.key)).toEqual([
      'M1',
      'M2',
      'Shift + M2',
      'SPACE',
      'Shift + SPACE',
      'Q',
      'E',
      'R',
      'F',
    ]);
    expect(hargrim.lines.filter((line) => line.ex === 'false').map((line) => line.name)).toEqual([
      'Maul Swing',
      'Ground Slam',
      'Rush',
      'Rally Cry',
      'Chain Hook',
      'Iron Hide',
      'Quarry Break',
    ]);
    for (const line of hargrim.lines) {
      expect(line.text?.trim(), `${line.key} has a sentence`).toBeTruthy();
      // No number in a sentence: the numbers are the stat rows.
      expect(line.text, `${line.key} sentence`).not.toMatch(/\d/);
      const cost = line.stats.filter(([label]) => label === 'Energy cost');
      if (line.ex === 'true') {
        expect(line.name, `${line.key} name`).toMatch(/ EX$/);
        // The cost is the sim's EX cost, the one the cast takes and the HUD's EX mark waits for.
        expect(cost, `${line.key} cost`).toEqual([['Energy cost', String(EX_ENERGY_COST)]]);
      }
    }
    // Every line shows the stat rows of its slot, as `abilityStats` gives them for the kit file.
    expectKitRows(hargrim, 'hargrim');

    // A pick rewrites the panel: Quillon's kit, with her EX slots, not Hargrim's.
    await page.click(`${PANEL} [data-champion="quillon"]`);
    const quillon = await readKit(page);
    expect(quillon.kit).toBe('quillon');
    expect(quillon.lines.map((line) => line.key)).toEqual([
      'M1',
      'M2',
      'Shift + M2',
      'SPACE',
      'Q',
      'E',
      'Shift + E',
      'R',
      'F',
    ]);
    expect(quillon.lines[0]?.name).toBe('Rod Bolt');
    // The panel is built again, not added to: there is one.
    expect(await page.locator(KIT).count()).toBe(1);

    // Every champion's kit panel has its seven slots and two EX lines, and the select panel stays
    // whole inside the viewport with the longest of them, since the kit panel sets its height.
    const heights: string[] = [];
    for (const id of ROSTER) {
      await page.click(`${PANEL} [data-champion="${id}"]`);
      const read = await readKit(page);
      expectKitRows(read, id);
      expect(read.lines.filter((line) => line.ex === 'false'), id).toHaveLength(7);
      expect(read.lines.filter((line) => line.ex === 'true'), id).toHaveLength(2);
      const box = await page.locator(PANEL).boundingBox();
      expect(box, id).not.toBeNull();
      expect(box?.y ?? -1, `${id} panel top`).toBeGreaterThanOrEqual(0);
      expect((box?.y ?? -1) + (box?.height ?? 0), `${id} panel bottom`).toBeLessThanOrEqual(720);
      expect(box?.x ?? -1, `${id} panel left`).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? -1) + (box?.width ?? 0), `${id} panel right`).toBeLessThanOrEqual(1280);
      heights.push(`${id} ${Math.round(box?.height ?? 0)}`);
    }
    console.log(`select panel height by kit, px: ${heights.join(', ')}`);
  } finally {
    expect(problems).toEqual([]);
  }
});

test('draws one glyph on each line of the kit panel, the HUD box glyph of its slot, at both viewports', async ({ page }) => {
  const { problems, failed } = watchProblems(page);
  try {
    await page.goto(BARE);
    await orFail(page.waitForSelector(`${PANEL}[data-visible="true"]`), failed);

    let solidCount = 0;
    for (const viewport of [
      { width: 1280, height: 720 },
      { width: 1920, height: 1080 },
    ]) {
      await page.setViewportSize(viewport);
      // The whole select panel lies inside the viewport, so the glyphs cannot have pushed it out of it. It is
      // read before each pick as well as after: a panel pushed out of the viewport cannot be clicked.
      const expectPanelInViewport = async (label: string): Promise<void> => {
        const box = await page.evaluate((selector) => {
          const rect = document.querySelector(selector)?.getBoundingClientRect();
          return rect ? { top: rect.top, left: rect.left, bottom: rect.bottom, right: rect.right } : null;
        }, PANEL);
        expect(box?.top ?? -1, `${label} panel top`).toBeGreaterThanOrEqual(0);
        expect(box?.left ?? -1, `${label} panel left`).toBeGreaterThanOrEqual(0);
        expect(box?.bottom ?? Infinity, `${label} panel bottom`).toBeLessThanOrEqual(viewport.height);
        expect(box?.right ?? Infinity, `${label} panel right`).toBeLessThanOrEqual(viewport.width);
      };
      for (const id of ROSTER) {
        await expectPanelInViewport(`before the pick of ${id} at ${viewport.width}`);
        await page.click(`${PANEL} [data-champion="${id}"]`);
        const kit = readKitFile(id);
        const lines = await page.evaluate((selector) => {
          const panel = document.querySelector(selector)?.getBoundingClientRect();
          const lines = [...document.querySelectorAll(`${selector} [data-part="kit-panel"] [data-part="ability"]`)].map((line) => {
            const glyphs = [...line.querySelectorAll('svg[data-glyph]')];
            const box = glyphs[0]?.getBoundingClientRect();
            const style = glyphs[0] ? getComputedStyle(glyphs[0]) : undefined;
            const text = getComputedStyle(line).color;
            return {
              slot: line.getAttribute('data-kit-slot'),
              count: glyphs.length,
              name: glyphs[0]?.getAttribute('data-glyph') ?? null,
              badges: [...(glyphs[0]?.querySelectorAll('[data-badge]') ?? [])].map((badge) => badge.getAttribute('data-badge')),
              direct: glyphs[0]?.parentElement === line,
              width: box?.width ?? 0,
              height: box?.height ?? 0,
              inside:
                box !== undefined &&
                panel !== undefined &&
                box.left >= panel.left &&
                box.top >= panel.top &&
                box.right <= panel.right &&
                box.bottom <= panel.bottom,
              stroke: style?.stroke ?? null,
              text,
              pointerEvents: style?.pointerEvents ?? null,
              // The fill of each drawn element: filled in the line's text colour with `data-fill="solid"`, an outline otherwise.
              solid: [...(glyphs[0]?.querySelectorAll('[data-fill="solid"]') ?? [])].map((element) => getComputedStyle(element).fill),
              outline: [...(glyphs[0]?.querySelectorAll('[data-primary] *, [data-badge] *') ?? [])]
                .filter((element) => element.getAttribute('data-fill') !== 'solid')
                .map((element) => getComputedStyle(element).fill),
            };
          });
          return lines;
        }, PANEL);
        const label = `${id} at ${viewport.width}`;
        await expectPanelInViewport(label);
        expect(lines, `${label} has its nine lines`).toHaveLength(9);
        for (const line of lines) {
          const glyph = abilityGlyph(kit.slots[line.slot as keyof KitDef['slots']]);
          expect(line.count, `${label} ${line.slot} has one glyph`).toBe(1);
          expect(line.direct, `${label} ${line.slot} glyph is a child of the line`).toBe(true);
          expect(line.name, `${label} ${line.slot} glyph`).toBe(glyph.primary);
          expect(line.badges, `${label} ${line.slot} badges`).toEqual(glyph.badges);
          expect(line.width, `${label} ${line.slot} glyph width`).toBeGreaterThan(8);
          expect(line.height, `${label} ${line.slot} glyph height`).toBeGreaterThan(8);
          expect(line.inside, `${label} ${line.slot} glyph is inside the panel`).toBe(true);
          // Drawn in the line's own text colour: the glyph adds no colour of its own.
          expect(line.stroke, `${label} ${line.slot} glyph colour`).toBe(line.text);
          expect(line.pointerEvents, `${label} ${line.slot} glyph takes no pointer`).toBe('none');
          // A solid piece is filled in the text colour; every other piece is an outline.
          solidCount += line.solid.length;
          for (const fill of line.solid) expect(fill, `${label} ${line.slot} solid piece fill`).toBe(line.text);
          for (const fill of line.outline) expect(fill, `${label} ${line.slot} outline piece fill`).toBe('none');
        }
      }
    }
    expect(solidCount, 'some glyph of the roster has a solid piece').toBeGreaterThan(0);
  } finally {
    expect(problems).toEqual([]);
  }
});
