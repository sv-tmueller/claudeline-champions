import { expect, test, type Page } from '@playwright/test';
import { SLOTS } from '@claudeline/sim';
import { abilityGlyph } from '../packages/client/src/ability-glyphs';
import { ABILITY_TEXT } from '../packages/client/src/ability-text';
import { GLYPH_BADGES, GLYPH_PRIMARIES } from '../packages/client/src/glyph-svg';
import { DEFAULT_MATCH, FOG_OFF, HOSTED, orFail, readKit, waitForPhase, WHOLE_ARENA_MATCH, watchProblems, readSetup } from './support';

// The slots in the order of SLOTS in the sim, which is the order on screen.
const SLOT_NAMES = ['M1', 'M2', 'SPACE', 'Q', 'E', 'R', 'F'];
const HUD_ELEMENTS = [
  'health-bar',
  'energy-bar',
  'cooldown-icons',
  'round-score',
  'round-timer',
  'countdown',
  'ring-warning',
  'kill-feed',
  'scoreboard',
];
// A round is 5400 ticks (90 s at 60 Hz) and the warmup before round 1 is 180 ticks.
const ROUND_TICKS = 5400;
const TICK_RATE = 60;
const WARMUP_TICKS = 180;
// The test of the scene and the HUD has a timeout of its own (the others keep the 30 s default). Alone it takes 5.9 s,
// and 11.2 s on the runner (job 152065770376). Beside two other `npm run e2e` loops (three workers each) on a six-core
// Linux host (load average 33 to 62) it read 16.4 to 29.0 s in 12 runs of the full suite and one was cut at the 30 s
// default; the case alone in one worker beside them read 21.8 to 24.4 s, and 15.2 to 30.1 s with the new timeout
// (#451). The timeout is 90 s: more than twice 30.1 s, and no reading is past half of it.
const SCENE_TEST_TIMEOUT_MS = 90_000;

interface HudRead {
  slots: {
    name: string | null;
    ready: string | null;
    windup: string | null;
    blocked: string | null;
    silenced: string | null;
    seconds: string;
  }[];
  healthText: string;
  marks: { name: string | null; ready: string | null }[];
  score: string;
  timer: string;
  tick: number;
  phase: string | undefined;
  round: string | undefined;
  visibleLines: number;
  hudElements: (string | null)[];
}

// One evaluate reads everything, so the tick and the timer come from the same frame.
async function readHud(page: Page): Promise<HudRead> {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) throw new Error('no canvas');
    const text = (selector: string): string => document.querySelector(selector)?.textContent ?? '';
    return {
      slots: [...document.querySelectorAll<HTMLElement>('[data-slot]')].map((icon) => ({
        name: icon.getAttribute('data-slot'),
        ready: icon.getAttribute('data-ready'),
        windup: icon.getAttribute('data-windup'),
        blocked: icon.getAttribute('data-blocked'),
        silenced: icon.getAttribute('data-silenced'),
        seconds: icon.querySelector('[data-part="seconds"]')?.textContent ?? '?',
      })),
      healthText: text('[data-hud="health-bar"] [data-part="health-text"]'),
      marks: [...document.querySelectorAll<HTMLElement>('[data-mark]')].map((mark) => ({
        name: mark.getAttribute('data-mark'),
        ready: mark.getAttribute('data-ready'),
      })),
      score: text('[data-hud="round-score"]'),
      timer: text('[data-hud="round-timer"]'),
      tick: Number(canvas.dataset['tick']),
      phase: canvas.dataset['phase'],
      round: canvas.dataset['round'],
      visibleLines: document.querySelectorAll('[data-line][data-visible="true"]').length,
      hudElements: [...document.querySelectorAll('[data-hud]')].map((el) => el.getAttribute('data-hud')),
    };
  });
}

/** The timer of the first round at a tick: the full round in the warmup, then the ticks since round 1 began. */
function timerText(tick: number): string {
  const seconds = Math.max(0, Math.ceil((ROUND_TICKS - Math.max(0, tick - WARMUP_TICKS)) / TICK_RATE));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

async function slotWidth(page: Page): Promise<number> {
  const box = await page.locator('[data-slot="M1"]').boundingBox();
  if (!box) throw new Error('the M1 icon has no box');
  return box.width;
}

/** One HUD unit in CSS pixels: `--hud-u` is `min(1vw, 1.78vh)`. */
function hudUnit(viewport: { width: number; height: number }): number {
  return Math.min(viewport.width / 100, (viewport.height * 1.78) / 100);
}

interface RowRead {
  box: { width: number; height: number }[];
  row: number;
  svg: { width: number; height: number }[];
}

/** The sizes of the HUD box row, in CSS pixels, read from the page. */
async function readRow(page: Page): Promise<RowRead> {
  return page.evaluate(() => {
    const size = (rect: DOMRect) => ({ width: rect.width, height: rect.height });
    return {
      box: [...document.querySelectorAll('[data-slot]')].map((box) => size(box.getBoundingClientRect())),
      row: document.querySelector('[data-hud="cooldown-icons"]')?.getBoundingClientRect().width ?? 0,
      svg: [...document.querySelectorAll('[data-slot] > svg[data-glyph]')].map((svg) => size(svg.getBoundingClientRect())),
    };
  });
}

interface BoxRead {
  slot: string | null;
  key: string;
  name: string;
  glyph: string | null;
  primary: string | null;
  badges: (string | null)[];
  ex: number;
  /** The glyph's rectangle is inside the box's. */
  glyphInside: boolean;
}

/** What each of the seven HUD boxes shows, in one evaluate. */
async function readBoxes(page: Page): Promise<BoxRead[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[data-hud="cooldown-icons"] [data-part="cell"]')].map((cell) => {
      const box = cell.querySelector<HTMLElement>('[data-slot]');
      const svg = box?.querySelector('svg[data-glyph]');
      const boxRect = box?.getBoundingClientRect();
      const svgRect = svg?.getBoundingClientRect();
      return {
        slot: box?.getAttribute('data-slot') ?? null,
        key: box?.querySelector('[data-part="key"]')?.textContent ?? '?',
        name: cell.querySelector('[data-part="ability-name"]')?.textContent ?? '?',
        glyph: svg?.getAttribute('data-glyph') ?? null,
        primary: svg?.querySelector('[data-primary]')?.getAttribute('data-primary') ?? null,
        badges: [...(svg?.querySelectorAll('[data-badge]') ?? [])].map((badge) => badge.getAttribute('data-badge')),
        ex: box?.querySelectorAll('[data-part="ex"]').length ?? 0,
        glyphInside:
          boxRect !== undefined &&
          svgRect !== undefined &&
          svgRect.left >= boxRect.left - 0.5 &&
          svgRect.right <= boxRect.right + 0.5 &&
          svgRect.top >= boxRect.top - 0.5 &&
          svgRect.bottom <= boxRect.bottom + 0.5,
      };
    }),
  );
}

// The box of each slot: the glyph of the ability, its name, the key bound to the slot and, on the two slots
// of the kit's `ex`, the EX pip. Hargrim is the default pick; the glyphs are read from his kit file by the
// same walk the HUD uses, and the names from the ability text table, so a balance change fails nothing here.
test('shows the glyph, the name, the key and the EX pip in each box', async ({ page }) => {
  const { problems, failed } = watchProblems(page);
  try {
    await page.goto(WHOLE_ARENA_MATCH);
    await orFail(page.waitForSelector('canvas[data-arena="arena01"]'), failed);

    const kit = readKit('hargrim');
    const text = ABILITY_TEXT['hargrim'];
    if (!text) throw new Error('no ability text for hargrim');
    const boxes = await readBoxes(page);
    expect(boxes.map((box) => box.slot)).toEqual(SLOT_NAMES);
    for (const [i, slot] of SLOTS.entries()) {
      const box = boxes[i] as BoxRead;
      const pieces = abilityGlyph(kit.slots[slot]);
      expect(box.glyph, `${slot} glyph`).toBe(pieces.primary);
      expect(box.primary, `${slot} primary piece`).toBe(pieces.primary);
      expect(box.badges, `${slot} badges`).toEqual(pieces.badges);
      expect(box.name, `${slot} name`).toBe(text.slots[slot].name);
      expect(box.glyphInside, `${slot} glyph inside its box`).toBe(true);
      expect(box.ex, `${slot} EX pip`).toBe(kit.ex.includes(slot) ? 1 : 0);
    }
    // The default keys: the two mouse buttons keep their names, the rest show the bound key.
    expect(boxes.map((box) => box.key)).toEqual(['M1', 'M2', 'Space', 'Q', 'E', 'R', 'F']);
  } finally {
    expect(problems).toEqual([]);
  }
});

// The cell of a name is 6.5 units wide and the font 0.75 units, which holds the longest names (14
// characters) with room (spec section 11). The names of all nine champions are written into the cells
// one after another, so the real font measures each of the 63 and a name that does not fit fails here.
test('fits every ability name of the nine kits in its cell, uncut', async ({ page }) => {
  const { problems, failed } = watchProblems(page);
  try {
    await page.goto(WHOLE_ARENA_MATCH);
    await orFail(page.waitForSelector('canvas[data-arena="arena01"]'), failed);
    const names = Object.entries(ABILITY_TEXT).map(([id, entry]) => [id, SLOTS.map((slot) => entry.slots[slot].name)] as const);
    const read = await page.evaluate((table) => {
      const spans = [...document.querySelectorAll<HTMLElement>('[data-part="ability-name"]')];
      const bad: string[] = [];
      let measured = 0;
      for (const [id, list] of table) {
        for (const [i, name] of list.entries()) {
          const span = spans[i] as HTMLElement;
          span.textContent = name;
          measured++;
          // scrollWidth is the width the text wants, clientWidth the width it has: an ellipsis means more.
          if (span.scrollWidth > span.clientWidth) bad.push(`${id} ${name}: ${span.scrollWidth} > ${span.clientWidth}`);
        }
      }
      return { bad, measured };
    }, names);
    expect(read.measured).toBe(names.length * SLOTS.length);
    expect(read.bad).toEqual([]);
  } finally {
    expect(problems).toEqual([]);
  }
});

test('renders the scene and the HUD', async ({ page }, testInfo) => {
  test.setTimeout(SCENE_TEST_TIMEOUT_MS);
  // The assertion sits in finally so the collected errors are reported even
  // when the canvas never renders and the wait fails.
  const { problems, failed } = watchProblems(page);

  try {
    await page.goto(`${DEFAULT_MATCH}&zoom=1`);
    // data-arena is set after the first HUD write.
    await orFail(page.waitForSelector('canvas[data-arena="quarry"]'), failed);

    const hud = await readHud(page);
    expect(hud.hudElements).toEqual(HUD_ELEMENTS);
    expect(hud.slots.map((slot) => slot.name)).toEqual(SLOT_NAMES);
    for (const slot of hud.slots) {
      expect(slot.ready, `${slot.name} is ready`).toBe('true');
      expect(slot.windup, `${slot.name} is not winding up`).toBe('false');
      expect(slot.seconds, `${slot.name} shows no cooldown`).toBe('');
      // Only the ultimate is blocked: the energy starts at 0.
      expect(slot.blocked, `${slot.name} blocked`).toBe(slot.name === 'F' ? 'true' : 'false');
      // Nobody silences the human at the start, and the silence flag is its own: F is not silenced.
      expect(slot.silenced, `${slot.name} silenced`).toBe('false');
    }
    // The pick is Hargrim, with 160 health.
    expect(hud.healthText).toBe('160 / 160');
    expect(hud.marks).toEqual([
      { name: 'ex', ready: 'false' },
      { name: 'ultimate', ready: 'false' },
    ]);
    expect(hud.score).toContain('0 : 0');
    expect(hud.score).toContain('first to 3');
    expect(hud.timer).toBe(timerText(hud.tick));
    expect(hud.visibleLines).toBe(0);
    // The ring warning exists and stays hidden until the countdown before sudden death.
    expect(await page.locator('[data-hud="ring-warning"]').getAttribute('data-visible')).toBe('false');
    expect(await page.locator('[data-hud="ring-warning"]').isVisible()).toBe(false);
    // The scoreboard exists and stays hidden until Tab is held (hud.spec.ts).
    expect(await page.locator('[data-hud="scoreboard"]').getAttribute('data-visible')).toBe('false');
    expect(await page.locator('[data-hud="scoreboard"]').isVisible()).toBe(false);
    // The result screen exists and stays hidden until the match ends.
    await expect(page.locator('[data-screen="result"]')).toHaveAttribute('data-visible', 'false');
    await expect(page.locator('[data-screen="result"]')).toBeHidden();
    // The champion screen of this match, from the pause, holds its setup: all nine champions in roster order,
    // the offered arenas in their order, and "Start match" writes the whole setup into the address.
    expect(await readSetup(page)).toEqual({
      champions: ['hargrim', 'quillon', 'lumeth', 'skerrow', 'ondrel', 'brimwick', 'durnhal', 'wrenna', 'ysmeer'],
      champion: 'hargrim',
      arenas: ['quarry', 'lockworks', 'meridian'],
      arena: 'quarry',
      teamSize: '2',
      allyDifficulty: 'normal',
      difficulty: 'normal',
      graphics: 'classic',
      start: '?champion=hargrim&difficulty=normal&arena=quarry&teamsize=2',
    });

    // The timer follows the phase: the full round in the warmup, then the round clock.
    await waitForPhase(page, 'round', failed);
    const round = await readHud(page);
    expect(round.round).toBe('1');
    expect(round.timer).toBe(timerText(round.tick));

    // A right click must reach the canvas, so no HUD element takes the pointer: not a box, and not a
    // glyph in it. The point is the middle of a line or of a solid piece of every glyph and badge, which
    // an svg that took the pointer would be painted at, so the hit would be the svg's own and not the
    // canvas. (The computed `pointer-events` of the svg cannot show this: `#hud *` already sets none.)
    const icon = await page.locator('[data-slot="Q"]').boundingBox();
    if (!icon) throw new Error('the Q icon has no box');
    const topmost = await page.evaluate(
      ({ x, y }) => document.elementFromPoint(x, y)?.tagName ?? null,
      { x: icon.x + icon.width / 2, y: icon.y + icon.height / 2 },
    );
    expect(topmost).toBe('CANVAS');
    const hits = await page.evaluate(() => {
      const found: { slot: string | null; hit: string; tag: string }[] = [];
      for (const svg of document.querySelectorAll('[data-slot] > svg[data-glyph]')) {
        const slot = svg.parentElement?.getAttribute('data-slot') ?? null;
        for (const element of svg.querySelectorAll('line, [data-fill="solid"]')) {
          const rect = element.getBoundingClientRect();
          const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
          found.push({ slot, hit: hit?.tagName ?? 'none', tag: element.tagName });
        }
      }
      return found;
    });
    expect(hits.length, 'the glyphs have lines and solid pieces to hit').toBeGreaterThanOrEqual(SLOT_NAMES.length);
    for (const entry of hits) expect(entry.hit, `the ${entry.slot} glyph's <${entry.tag}> takes no pointer`).toBe('CANVAS');

    // The HUD scales with the window: a box is 6.5 units wide, 4 of them the glyph, and the row of seven
    // is 49.5 units (seven boxes, six gaps of half a unit, half a unit of padding at each end), at two
    // viewports of different size. At half the size a box is half as wide.
    for (const viewport of [{ width: 1280, height: 720 }, { width: 1920, height: 1080 }]) {
      await page.setViewportSize(viewport);
      const unit = hudUnit(viewport);
      const read = await readRow(page);
      expect(read.box.length).toBe(SLOT_NAMES.length);
      for (const [i, box] of read.box.entries()) {
        expect(box.width, `${SLOT_NAMES[i]} width at ${viewport.width}`).toBeCloseTo(6.5 * unit, 0);
        expect(read.svg[i]?.width, `${SLOT_NAMES[i]} glyph at ${viewport.width}`).toBeCloseTo(4 * unit, 0);
      }
      expect(read.row, `the row at ${viewport.width}`).toBeCloseTo(49.5 * unit, 0);
      expect(read.row, 'the row fits the window').toBeLessThan(viewport.width);
    }
    await page.setViewportSize({ width: 1280, height: 720 });
    const full = await slotWidth(page);
    await page.setViewportSize({ width: 640, height: 360 });
    const half = await slotWidth(page);
    expect(Math.abs(full - 2 * half)).toBeLessThanOrEqual(1);
    await page.setViewportSize({ width: 1280, height: 720 });

    await page.screenshot({ path: testInfo.outputPath('scene.png') });
  } finally {
    expect(problems).toEqual([]);
  }
});

test('starts as Quillon from the launch address', async ({ page }) => {
  const { problems, failed } = watchProblems(page);
  try {
    await page.goto('/?champion=quillon&zoom=1');
    await orFail(page.waitForSelector('canvas[data-arena="quarry"]'), failed);
    expect((await readHud(page)).healthText).toBe('120 / 120');
  } finally {
    expect(problems).toEqual([]);
  }
});

// A launch with Ondrel, Brimwick, Durnhal, Wrenna or Ysmeer plays the champion's own model (the placeholder was the
// fallback for an id the client did not register), its health and its name on the scoreboard, which
// is built hidden at startup and readable without Tab. A missing clip on any model is a page error at
// load, which watchProblems reports. The glbs the page asks for are the human's, the ally's and the
// enemy champion's of the default roster: the model of each id is loaded once. Durnhal's row also
// writes scene-durnhal.png, the one in-game look at his model, and Wrenna's writes scene-wrenna.png
// and is the first launch with a kit that has an on-hit counter: the HUD shows the pips, three
// slots for her cap (`PIPS_OF`), where no e2e had read pips on a real kit before. Ysmeer's row writes
// scene-ysmeer.png, the one in-game look at her model.
const PIPS_OF: Readonly<Record<string, number>> = { wrenna: 3 };
const LAUNCHES: readonly (readonly [id: string, health: string, name: string, shot?: string])[] = [
  ['ondrel', '130 / 130', 'Ondrel'],
  ['brimwick', '120 / 120', 'Brimwick'],
  ['durnhal', '160 / 160', 'Durnhal', 'scene-durnhal.png'],
  ['wrenna', '120 / 120', 'Wrenna', 'scene-wrenna.png'],
  ['ysmeer', '120 / 120', 'Ysmeer', 'scene-ysmeer.png'],
];
for (const [id, health, name, shot] of LAUNCHES) {
  test(`starts as ${name} from the launch address, on its own model`, async ({ page }, testInfo) => {
    const { problems, failed } = watchProblems(page);
    const models = new Set<string>();
    page.on('request', (request) => {
      const match = /models\/champions\/([a-z]+)\.glb/.exec(request.url());
      if (match) models.add(match[1] as string);
    });
    try {
      await page.goto(`/?champion=${id}&zoom=1`);
      await orFail(page.waitForSelector('canvas[data-arena="quarry"]'), failed);
      expect((await readHud(page)).healthText).toBe(health);
      expect(await page.locator('[data-hud="scoreboard"] [data-row="0"] [data-part="name"]').textContent()).toBe(name);
      expect([...models].sort()).toEqual([id, 'quillon', 'hargrim'].sort());
      const pips = PIPS_OF[id];
      if (pips !== undefined) {
        const bar = page.locator('[data-hud="energy-bar"] [data-part="pips"]');
        expect(await bar.count()).toBe(1);
        expect(await bar.getAttribute('data-visible')).toBe('true');
        expect(await bar.locator('[data-pip]').count()).toBe(pips);
        expect(await bar.isVisible()).toBe(true);
      }
      if (shot) await page.screenshot({ path: testInfo.outputPath(shot) });
    } finally {
      expect(problems).toEqual([]);
    }
  });
}

test('opens the small arena02 from its address and lists it nowhere', async ({ page }, testInfo) => {
  const { problems, failed } = watchProblems(page);
  try {
    await page.goto('/?arena=arena02&zoom=1');
    await orFail(page.waitForSelector('canvas[data-arena="arena02"]'), failed);
    // The sim got arena02, not only the hook: the human stands on its first team A spawn, (-11, 2).
    const canvas = page.locator('canvas');
    expect(Number(await canvas.getAttribute('data-p0x'))).toBe(-1100);
    expect(Number(await canvas.getAttribute('data-p0y'))).toBe(200);
    // The champion screen of this match lists the offered arenas only, so it opens with the first of them.
    expect(await readSetup(page)).toMatchObject({ arenas: ['quarry', 'lockworks', 'meridian'], arena: 'quarry', start: '?champion=hargrim&difficulty=normal&arena=quarry&teamsize=2' });
    await page.screenshot({ path: testInfo.outputPath('scene-arena02.png') });
  } finally {
    expect(problems).toEqual([]);
  }
});

test('opens the small arena03 from its address and lists it nowhere', async ({ page }, testInfo) => {
  const { problems, failed } = watchProblems(page);
  try {
    await page.goto('/?arena=arena03&zoom=1');
    await orFail(page.waitForSelector('canvas[data-arena="arena03"]'), failed);
    // The sim got arena03, not only the hook: the human stands on its first team A spawn, (-11, 2).
    const canvas = page.locator('canvas');
    expect(Number(await canvas.getAttribute('data-p0x'))).toBe(-1100);
    expect(Number(await canvas.getAttribute('data-p0y'))).toBe(200);
    // The champion screen of this match lists the offered arenas only, so it opens with the first of them.
    expect(await readSetup(page)).toMatchObject({ arenas: ['quarry', 'lockworks', 'meridian'], arena: 'quarry', start: '?champion=hargrim&difficulty=normal&arena=quarry&teamsize=2' });
    await page.screenshot({ path: testInfo.outputPath('scene-arena03.png') });
  } finally {
    expect(problems).toEqual([]);
  }
});

// High Court (#550): the whole arena in a 2v2, and in a 3v3 the view a match starts with.
for (const { teamSize, address, last, zoom, picture } of [
  { teamSize: '2', address: `/?arena=highcourt&teamsize=2&zoom=1${FOG_OFF}`, last: 3, zoom: '1', picture: 'scene-highcourt.png' },
  { teamSize: '3', address: `/?arena=highcourt&teamsize=3${FOG_OFF}`, last: 5, zoom: '0.12', picture: 'scene-highcourt-start.png' },
]) {
  test(`opens the test arena High Court in a ${teamSize}v${teamSize} from its address and lists it nowhere`, async ({ page }, testInfo) => {
    const { problems, failed } = watchProblems(page);
    try {
      await page.goto(address);
      await orFail(page.waitForSelector(`canvas[data-arena="highcourt"][data-bar${last}]`), failed);
      const canvas = page.locator('canvas');
      await expect(canvas).toHaveAttribute('data-zoom', zoom);
      expect([await canvas.getAttribute('data-p0x'), await canvas.getAttribute('data-p0y')]).toEqual(['-1700', '200']);
      await page.screenshot({ path: testInfo.outputPath(picture) });
      expect(await readSetup(page)).toMatchObject({ arenas: ['quarry', 'lockworks', 'meridian'], arena: 'quarry', teamSize });
    } finally {
      expect(problems).toEqual([]);
    }
  });
}

test('leaves High Court out of the production build', async ({ page }) => {
  const { problems, failed } = watchProblems(page);
  try {
    await page.goto(`http://${HOSTED}/?arena=highcourt`);
    await orFail(page.waitForSelector('canvas[data-arena="quarry"]'), failed);
    const script = await page.locator('script[type="module"]').getAttribute('src');
    const built = await page.request.get(new URL(script ?? '', page.url()).href);
    expect(built.ok()).toBe(true);
    expect(await built.text()).not.toContain('highcourt');
    const model = (id: string) => page.request.get(`http://${HOSTED}/models/arenas/${id}.glb`);
    expect([(await model('quarry')).status(), (await model('highcourt')).status()]).toEqual([200, 404]);
  } finally {
    expect(problems).toEqual([]);
  }
});

test('starts a 3v3 from the launch address', async ({ page }) => {
  const { problems, failed } = watchProblems(page);
  try {
    await page.goto('/?teamsize=3&zoom=1');
    // Every bar is written once, so data-bar5 is there after the first frame.
    await orFail(page.waitForSelector('canvas[data-arena="quarry"][data-bar5]'), failed);
    const canvas = page.locator('canvas');
    // Six champions, so six bars at full health and no seventh. Bars are written when
    // their percent changes, and nobody has been hurt in the warmup.
    for (let id = 0; id < 6; id++) expect(await canvas.getAttribute(`data-bar${id}`), `bar ${id}`).toBe('100');
    expect(await canvas.getAttribute('data-bar6')).toBeNull();
    // The human stands on the first team A spawn, (-17, 2).
    expect(Number(await canvas.getAttribute('data-p0x'))).toBe(-1700);
    expect(Number(await canvas.getAttribute('data-p0y'))).toBe(200);
    // The setup keeps the size.
    expect(await readSetup(page)).toMatchObject({ teamSize: '3', start: '?champion=hargrim&difficulty=normal&arena=quarry&teamsize=3' });
  } finally {
    expect(problems).toEqual([]);
  }
});

test('starts on the hard tier from the launch address, and reads an unknown tier as normal', async ({ page }) => {
  const { problems, failed } = watchProblems(page);
  try {
    await page.goto('/?champion=quillon&difficulty=hard&arena=lockworks&teamsize=3&zoom=1');
    await orFail(page.waitForSelector('canvas[data-arena="lockworks"][data-bar5]'), failed);
    // Hard is the current tier, and the setup carries it with the rest.
    expect(await readSetup(page)).toMatchObject({
      champion: 'quillon',
      arena: 'lockworks',
      teamSize: '3',
      allyDifficulty: 'hard',
      difficulty: 'hard',
      start: '?champion=quillon&difficulty=hard&arena=lockworks&teamsize=3',
    });

    await page.goto('/?difficulty=brutal&zoom=1');
    await orFail(page.waitForSelector('canvas[data-arena="quarry"]'), failed);
    expect(await readSetup(page)).toMatchObject({ allyDifficulty: 'normal', difficulty: 'normal' });
  } finally {
    expect(problems).toEqual([]);
  }
});

// The three arenas the game offers, each from its address: the sim has its size, the champions stand on their
// spawn discs, and the pictures show the whole arena (the fog off, so every champion is drawn).
const OFFERED: readonly (readonly [id: string, spawnX: number])[] = [
  ['quarry', -1700],
  ['lockworks', -1600],
  ['meridian', -1600],
];
for (const [id, spawnX] of OFFERED) {
  test(`starts a match on ${id} from its address`, async ({ page }, testInfo) => {
    const { problems, failed } = watchProblems(page);
    try {
      await page.goto(`/?arena=${id}&zoom=1${FOG_OFF}`);
      await orFail(page.waitForSelector(`canvas[data-arena="${id}"][data-bar3]`), failed);
      const canvas = page.locator('canvas');
      expect([await canvas.getAttribute('data-p0x'), await canvas.getAttribute('data-p0y')]).toEqual([String(spawnX), '200']);
      await page.screenshot({ path: testInfo.outputPath(`scene-${id}.png`) });
    } finally {
      expect(problems).toEqual([]);
    }
  });
}

test('starts Quarry Court on the start view: zoom 0.12, the camera on the champion', async ({ page }, testInfo) => {
  const { problems, failed } = watchProblems(page);
  try {
    await page.goto(`${DEFAULT_MATCH}${FOG_OFF}`);
    await orFail(page.waitForSelector('canvas[data-arena="quarry"][data-bar3]'), failed);
    await expect(page.locator('canvas')).toHaveAttribute('data-zoom', '0.12');
    await page.screenshot({ path: testInfo.outputPath('scene-quarry-start.png') });
  } finally {
    expect(problems).toEqual([]);
  }
});

// The case builds every glyph and badge, not only the seven of the kit, so it loads the module from
// the dev server, which serves the client's `src` at `/src` (`packages/client` is the Vite root). The
// specifier sits in a variable so that neither TypeScript nor Playwright's transform resolves it: it is
// a plain dynamic `import()` in the page. The HUD's own seven glyphs are in the page already and stay.
// It does not read `pointer-events` of the svg: `#hud *` sets it to none, so that read passed with or
// without the glyph rule and could not fail. The hit test of the scene case can (the mutation that turns
// it red: `pointer-events: auto` on `#hud svg[data-glyph]` in hud.css).
test('builds every glyph and badge in the page, each with a box, drawn in the HUD text colour', async ({ page }) => {
  const { problems, failed } = watchProblems(page);
  try {
    await page.goto(WHOLE_ARENA_MATCH);
    await orFail(page.waitForSelector('canvas[data-arena="arena01"]'), failed);

    const read = await page.evaluate(
      async ({ primaries, badges }) => {
        const url = '/src/glyph-svg.ts';
        const { buildGlyphSvg } = (await import(url)) as typeof import('../packages/client/src/glyph-svg');
        const hud = document.getElementById('hud');
        if (!hud) throw new Error('no #hud');
        const before = document.querySelectorAll('#hud svg').length;
        const container = document.createElement('div');
        hud.appendChild(container);
        const rows: {
          label: string;
          width: number;
          height: number;
          elements: { tag: string; stroke: string; fill: string; solid: boolean }[];
        }[] = [];
        const measure = (svg: SVGSVGElement, selector: string, label: string): void => {
          const part = svg.querySelector(selector);
          if (!part) throw new Error(`${label} has no piece`);
          const box = part.getBoundingClientRect();
          rows.push({
            label,
            width: box.width,
            height: box.height,
            elements: [...part.children].map((element) => {
              const style = getComputedStyle(element);
              return {
                tag: element.tagName,
                stroke: style.stroke,
                fill: style.fill,
                solid: element.getAttribute('data-fill') === 'solid',
              };
            }),
          });
        };
        for (const primary of primaries) {
          measure(buildGlyphSvg(container, { primary, badges: [] }), `[data-primary="${primary}"]`, `primary ${primary}`);
        }
        for (const badge of badges) {
          measure(buildGlyphSvg(container, { primary: 'bolt', badges: [badge] }), `[data-badge="${badge}"]`, `badge ${badge}`);
        }
        const built = container.querySelectorAll('svg[data-glyph]').length;
        container.remove();
        return {
          text: getComputedStyle(hud).color,
          built,
          before,
          left: document.querySelectorAll('#hud svg').length,
          rows,
        };
      },
      { primaries: [...GLYPH_PRIMARIES], badges: [...GLYPH_BADGES] },
    );

    expect(read.built).toBe(GLYPH_PRIMARIES.length + GLYPH_BADGES.length);
    expect(read.rows.map((row) => row.label)).toEqual([
      ...GLYPH_PRIMARIES.map((primary) => `primary ${primary}`),
      ...GLYPH_BADGES.map((badge) => `badge ${badge}`),
    ]);
    for (const row of read.rows) {
      expect(row.width, `${row.label} width`).toBeGreaterThan(0);
      expect(row.height, `${row.label} height`).toBeGreaterThan(0);
      expect(row.elements.length, `${row.label} has elements`).toBeGreaterThan(0);
      for (const element of row.elements) {
        // Every outline is stroked in the HUD text colour, and a solid element is filled in it too.
        expect(element.stroke, `${row.label} <${element.tag}> stroke`).toBe(read.text);
        expect(element.fill, `${row.label} <${element.tag}> fill`).toBe(element.solid ? read.text : 'none');
      }
    }
    // The container is gone: only the HUD's own seven glyphs stay. The count is of `#hud`, since the menus
    // hold glyphs of their own in the page (menus/).
    expect(read.before).toBe(SLOT_NAMES.length);
    expect(read.left).toBe(read.before);
    expect(await page.locator('#hud svg').count()).toBe(read.before);
  } finally {
    expect(problems).toEqual([]);
  }
});
