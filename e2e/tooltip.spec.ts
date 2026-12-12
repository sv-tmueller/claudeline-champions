import { EX_ENERGY_COST } from '@claudeline/sim';
import { expect, test, type Page } from '@playwright/test';
import { PROBE_VIEWPORT } from './heap-probe';
import { DEFAULT_MATCH, orFail, watchProblems } from './support';

// The ability names under the HUD boxes and the hover tooltip, on the default match (Hargrim) with
// a paused clock like self-cast.spec.ts. The HUD takes no pointer events, so the tooltip is a hit
// test of the pointer against the box rectangles (hud-tooltip.ts): the spec moves the real mouse
// over a box, runs a frame and reads the tooltips' `data-visible`. The rows are read as labels
// and values, not as numbers: their content is the unit tests' (ability-stats.test.ts, and
// hud-tooltip.test.ts, which compares them with `abilityStats`), so a balance change or a new row
// cannot fail this spec. The click test holds M1 with the pointer over the M1 box, and M2 over the
// M2 box: the HUD must not take the click, so the cast starts as it does anywhere else.

// Playwright's clock fires a frame every 16 ms of fake time and the sim ticks every 16.67 ms, so a
// frame of 17 ms runs about one tick (combat.spec.ts).
const FRAME_MS = 17;
const PAUSE_AT_MS = 60_000;
// The warmup is 180 ticks, WARMUP_TICKS in the sim.
const WARMUP_TICKS = 180;
const WARMUP_BUDGET_TICKS = 40;
const SCREENSHOT_VIEWPORT = { width: 1280, height: 720 };
const CAST_BUDGET_TICKS = 12;
// The slots in HUD order, and Hargrim's names (docs/design/roster-v1.md, the ability text table).
const SLOTS = ['M1', 'M2', 'SPACE', 'Q', 'E', 'R', 'F'];
const HARGRIM_NAMES = ['Maul Swing', 'Ground Slam', 'Rush', 'Rally Cry', 'Chain Hook', 'Iron Hide', 'Quarry Break'];
// The two slots of his `ex`.
const EX_SLOTS = ['M2', 'SPACE'];
// The frames run at the probe viewport, where a frame costs 17 to 24 ms on the runner instead of
// 105 to 210 ms at 1280x720, which hosts about 20 frames. The 60 s timeout is more than twice the
// estimate (the rule of testing.md); a run past half of it applies the rule again.
const TEST_TIMEOUT_MS = 60_000;

interface Hooks {
  tick: number;
  phase: string;
  m1Ready: string | null;
  m2Ready: string | null;
  menuVisible: string | null;
}

async function readHooks(page: Page): Promise<Hooks> {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) throw new Error('no canvas');
    return {
      tick: Number(canvas.dataset['tick']),
      phase: canvas.dataset['phase'] ?? '',
      m1Ready: document.querySelector('[data-slot="M1"]')?.getAttribute('data-ready') ?? null,
      m2Ready: document.querySelector('[data-slot="M2"]')?.getAttribute('data-ready') ?? null,
      menuVisible: document.querySelector('[data-menu="panel"]')?.getAttribute('data-visible') ?? null,
    };
  });
}

interface Tip {
  slot: string | null;
  visible: string | null;
  displayed: boolean;
  name: string;
  key: string;
  text: string;
  /** The label and value of every row. */
  rows: [string, string][];
  ex: string | null;
}

/** Every tooltip of the page, in page order. */
async function readTips(page: Page): Promise<Tip[]> {
  return page.evaluate(() => {
    const text = (tip: Element, part: string): string => tip.querySelector(`[data-part="${part}"]`)?.textContent ?? '';
    return [...document.querySelectorAll('[data-tooltip]')].map((tip) => {
      const labels = [...tip.querySelectorAll('[data-part="tip-label"]')];
      const values = [...tip.querySelectorAll('[data-part="tip-value"]')];
      return {
        slot: tip.getAttribute('data-tooltip'),
        visible: tip.getAttribute('data-visible'),
        displayed: getComputedStyle(tip).display !== 'none',
        name: text(tip, 'tip-name'),
        key: text(tip, 'tip-key'),
        text: text(tip, 'tip-text'),
        rows: labels.map((label, i): [string, string] => [label.textContent ?? '', values[i]?.textContent ?? '']),
        ex: tip.querySelector('[data-part="tip-ex"]')?.textContent ?? null,
      };
    });
  });
}

/** The tooltips that show, by slot. */
async function shown(page: Page): Promise<string[]> {
  return (await readTips(page)).filter((tip) => tip.visible === 'true' && tip.displayed).map((tip) => tip.slot ?? '');
}

async function center(page: Page, slot: string): Promise<{ x: number; y: number }> {
  const found = await page.locator(`[data-slot="${slot}"]`).boundingBox();
  if (!found) throw new Error(`${slot} has no box`);
  return { x: found.x + found.width / 2, y: found.y + found.height / 2 };
}

/** Moves the mouse over a box and runs a frame, which is when the hover is tested. */
async function hover(page: Page, slot: string): Promise<void> {
  const point = await center(page, slot);
  await page.mouse.move(point.x, point.y);
  await page.clock.runFor(FRAME_MS);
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

test('names the abilities under the boxes and shows a tooltip while the pointer rests over a box', async ({ page }, testInfo) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);

  try {
    await page.clock.install({ time: 0 });
    await page.goto(DEFAULT_MATCH);
    await orFail(page.waitForSelector('canvas[data-arena][data-tick]'), failed);
    await page.clock.pauseAt(PAUSE_AT_MS);
    await page.setViewportSize(PROBE_VIEWPORT);
    await page.clock.runFor(WARMUP_TICKS * FRAME_MS);
    await runUntil(page, 'the round phase', WARMUP_BUDGET_TICKS, (h) => h.phase === 'round');

    // 1. The names, one under each box, and the row of boxes keeps its width at the smallest viewport:
    // every cell is as wide as the first, the name is inside its cell, and the row is inside the window.
    const names = await page.evaluate(() =>
      [...document.querySelectorAll('[data-hud="cooldown-icons"] [data-part="cell"]')].map((cell) => {
        const name = cell.querySelector('[data-part="ability-name"]');
        const box = cell.querySelector('[data-slot]')?.getBoundingClientRect();
        const cellRect = cell.getBoundingClientRect();
        const nameRect = name?.getBoundingClientRect();
        return {
          slot: cell.querySelector('[data-slot]')?.getAttribute('data-slot'),
          name: name?.textContent,
          cellWidth: cellRect.width,
          nameInside: nameRect ? nameRect.left >= cellRect.left - 0.5 && nameRect.right <= cellRect.right + 0.5 : false,
          nameUnderBox: nameRect && box ? nameRect.top >= box.bottom - 0.5 : false,
          right: cellRect.right,
          left: cellRect.left,
        };
      }),
    );
    expect(names.map((entry) => [entry.slot, entry.name])).toEqual(SLOTS.map((slot, i) => [slot, HARGRIM_NAMES[i]]));
    for (const entry of names) {
      expect(entry.cellWidth, `${entry.slot} cell`).toBeCloseTo(names[0]?.cellWidth ?? 0, 1);
      expect(entry.nameInside, `${entry.slot} name inside its cell`).toBe(true);
      expect(entry.nameUnderBox, `${entry.slot} name under its box`).toBe(true);
    }
    expect(names[0]?.left).toBeGreaterThanOrEqual(0);
    expect(names[SLOTS.length - 1]?.right).toBeLessThanOrEqual(PROBE_VIEWPORT.width);

    // 2. One tooltip per slot, built hidden, and none shows before the pointer moves.
    const tips = await readTips(page);
    expect(tips.map((tip) => tip.slot)).toEqual(SLOTS);
    expect(tips.map((tip) => tip.name)).toEqual(HARGRIM_NAMES);
    expect(await shown(page)).toEqual([]);

    // 3. A resize moves the boxes, and the hover follows them: the rectangles are read again.
    await page.setViewportSize(SCREENSHOT_VIEWPORT);
    await hover(page, 'M1');
    expect(await shown(page), 'M1 hovered').toEqual(['M1']);
    const m1 = (await readTips(page))[0] as Tip;
    expect([m1.name, m1.key]).toEqual(['Maul Swing', 'M1']);
    expect(m1.text).toContain('Swings the maul');
    // The rows are what abilityStats returns (hud-tooltip.test.ts): here only that they are there,
    // as a label and a value each, and that the first is the cooldown.
    expect(m1.rows.length).toBeGreaterThanOrEqual(3);
    expect(m1.rows[0]?.[0]).toBe('Cooldown');
    for (const [label, value] of m1.rows) {
      expect(label).not.toBe('');
      expect(value).not.toBe('');
    }
    expect(m1.ex, 'M1 has no EX line').toBeNull();

    // 4. Moving to another box hides the first tooltip, and a box with an EX variant shows the EX line.
    await hover(page, 'M2');
    expect(await shown(page), 'M2 hovered').toEqual(['M2']);
    const m2 = (await readTips(page))[1] as Tip;
    expect(m2.ex).toContain('Shift + M2');
    expect(m2.ex).toContain(`${EX_ENERGY_COST} energy`);
    expect(m2.ex).toContain('A wider slam');
    await page.screenshot({ path: testInfo.outputPath('tooltip.png') });

    // 5. The EX line is on the two slots of the kit's ex and on no other.
    const withEx: string[] = [];
    for (const slot of SLOTS) {
      await hover(page, slot);
      expect(await shown(page), `${slot} hovered`).toEqual([slot]);
      if ((await readTips(page)).find((tip) => tip.slot === slot)?.ex !== null) withEx.push(slot);
    }
    expect(withEx).toEqual(EX_SLOTS);

    // 6. Off the boxes it hides.
    await page.mouse.move(SCREENSHOT_VIEWPORT.width / 2, SCREENSHOT_VIEWPORT.height / 3);
    await page.clock.runFor(FRAME_MS);
    expect(await shown(page), 'pointer off the boxes').toEqual([]);

    // 7. The Escape menu hides a tooltip that shows, and the tooltip comes back with the game.
    await hover(page, 'Q');
    expect(await shown(page)).toEqual(['Q']);
    await page.keyboard.press('Escape');
    expect((await readHooks(page)).menuVisible).toBe('true');
    expect(await shown(page), 'menu open').toEqual([]);
    await page.keyboard.press('Escape');
    await page.clock.runFor(FRAME_MS);
    expect((await readHooks(page)).menuVisible).toBe('false');
    expect(await shown(page), 'menu closed, pointer still over Q').toEqual(['Q']);
  } finally {
    expect(problems).toEqual([]);
  }
});

test('casts M1 and M2 with the pointer over their boxes, as anywhere else on the screen', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const { problems, failed } = watchProblems(page);

  try {
    await page.clock.install({ time: 0 });
    await page.goto(DEFAULT_MATCH);
    await orFail(page.waitForSelector('canvas[data-arena][data-tick]'), failed);
    await page.clock.pauseAt(PAUSE_AT_MS);
    await page.setViewportSize(PROBE_VIEWPORT);
    await page.clock.runFor(WARMUP_TICKS * FRAME_MS);
    let hooks = await runUntil(page, 'the round phase', WARMUP_BUDGET_TICKS, (h) => h.phase === 'round');
    expect(hooks.m1Ready, 'M1 is ready before the cast').toBe('true');

    // The box under the pointer takes no event: the mousedown reaches the canvas and the window, M1
    // is held and the sim casts it, which starts its cooldown. The tooltip shows meanwhile.
    await hover(page, 'M1');
    expect(await shown(page)).toEqual(['M1']);
    await page.mouse.down({ button: 'left' });
    hooks = await runUntil(page, "Maul Swing's cooldown", CAST_BUDGET_TICKS, (h) => h.m1Ready === 'false');
    await page.mouse.up({ button: 'left' });
    expect(hooks.m1Ready).toBe('false');

    // The right button over the M2 box: M2 casts, and the browser's menu is kept off, which is the
    // canvas's contextmenu listener (input.ts) and so only runs if the canvas is the target. A box
    // that took the pointer would be the target instead, and the page listener below would see an
    // event nobody had prevented.
    await page.evaluate(() => {
      const seen: boolean[] = [];
      (window as unknown as { __contextmenu: boolean[] }).__contextmenu = seen;
      window.addEventListener('contextmenu', (event) => seen.push(event.defaultPrevented));
    });
    await hover(page, 'M2');
    await page.mouse.down({ button: 'right' });
    hooks = await runUntil(page, "Ground Slam's cooldown", CAST_BUDGET_TICKS, (h) => h.m2Ready === 'false');
    await page.mouse.up({ button: 'right' });
    expect(hooks.m2Ready).toBe('false');
    const seen = await page.evaluate(() => (window as unknown as { __contextmenu: boolean[] }).__contextmenu);
    expect(seen.length, 'the right click made a contextmenu event').toBeGreaterThanOrEqual(1);
    expect(seen.every((prevented) => prevented), 'the canvas kept the browser menu off').toBe(true);
  } finally {
    expect(problems).toEqual([]);
  }
});
