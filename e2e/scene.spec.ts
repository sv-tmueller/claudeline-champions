import { expect, test, type Page } from '@playwright/test';
import { GLYPH_BADGES, GLYPH_PRIMARIES } from '../packages/client/src/glyph-svg';
import { orFail, waitForPhase, WHOLE_ARENA_MATCH, watchProblems } from './support';

// The slots in the order of SLOTS in the sim, which is the order on screen.
const SLOT_NAMES = ['M1', 'M2', 'SPACE', 'Q', 'E', 'R', 'F'];
const HUD_ELEMENTS = [
  'health-bar',
  'energy-bar',
  'cooldown-icons',
  'round-score',
  'round-timer',
  'ring-warning',
  'kill-feed',
  'scoreboard',
];
// A round is 5400 ticks (90 s at 60 Hz) and the warmup before round 1 is 180 ticks.
const ROUND_TICKS = 5400;
const TICK_RATE = 60;
const WARMUP_TICKS = 180;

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
  result: {
    visible: string | null;
    entries: { champion: string | null; available: string | null; href: string | null; text: string }[];
    arenas: { id: string | null; current: string | null; href: string | null; text: string }[];
    teams: { size: string | null; current: string | null; available: string | null; href: string | null; text: string }[];
    difficulties: { tier: string | null; current: string | null; href: string | null; text: string }[];
  };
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
      result: {
        visible: document.querySelector('[data-result="panel"]')?.getAttribute('data-visible') ?? null,
        entries: [...document.querySelectorAll<HTMLElement>('[data-result="panel"] [data-champion]')].map((entry) => ({
          champion: entry.getAttribute('data-champion'),
          available: entry.getAttribute('data-available'),
          href: entry.getAttribute('href'),
          text: entry.textContent ?? '',
        })),
        arenas: [...document.querySelectorAll<HTMLElement>('[data-result="panel"] [data-arena-id]')].map((entry) => ({
          id: entry.getAttribute('data-arena-id'),
          current: entry.getAttribute('data-current'),
          href: entry.getAttribute('href'),
          text: entry.textContent ?? '',
        })),
        teams: [...document.querySelectorAll<HTMLElement>('[data-result="panel"] [data-team-size]')].map((entry) => ({
          size: entry.getAttribute('data-team-size'),
          current: entry.getAttribute('data-current'),
          available: entry.getAttribute('data-available'),
          href: entry.getAttribute('href'),
          text: entry.textContent ?? '',
        })),
        difficulties: [...document.querySelectorAll<HTMLElement>('[data-result="panel"] [data-difficulty]')].map((entry) => ({
          tier: entry.getAttribute('data-difficulty'),
          current: entry.getAttribute('data-current'),
          href: entry.getAttribute('href'),
          text: entry.textContent ?? '',
        })),
      },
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

test('renders the scene and the HUD', async ({ page }, testInfo) => {
  // The assertion sits in finally so the collected errors are reported even
  // when the canvas never renders and the wait fails.
  const { problems, failed } = watchProblems(page);

  try {
    await page.goto(WHOLE_ARENA_MATCH);
    // data-arena is set after the first HUD write.
    await orFail(page.waitForSelector('canvas[data-arena="arena01"]'), failed);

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
    // The result panel exists and stays hidden until the match ends. Its select
    // lists the roster in order: the champions with a kit link to a relaunch on the
    // arena being played, the others are greyed and have no link. The arena row
    // lists every arena in id order, each linking with the current champion. Every
    // link writes the team size, 2 included, and the team row has 2v2 as the current. The
    // difficulty row lists the three tiers with normal as the current, each link writing
    // the whole setup with its own tier.
    expect(hud.result.visible).toBe('false');
    expect(hud.result.entries).toEqual([
      { champion: 'hargrim', available: 'true', href: '?champion=hargrim&difficulty=normal&arena=arena01&teamsize=2', text: 'Hargrim' },
      { champion: 'quillon', available: 'true', href: '?champion=quillon&difficulty=normal&arena=arena01&teamsize=2', text: 'Quillon' },
      { champion: 'lumeth', available: 'true', href: '?champion=lumeth&difficulty=normal&arena=arena01&teamsize=2', text: 'Lumeth' },
      { champion: 'skerrow', available: 'true', href: '?champion=skerrow&difficulty=normal&arena=arena01&teamsize=2', text: 'Skerrow' },
      { champion: 'ondrel', available: 'true', href: '?champion=ondrel&difficulty=normal&arena=arena01&teamsize=2', text: 'Ondrel' },
      { champion: 'brimwick', available: 'true', href: '?champion=brimwick&difficulty=normal&arena=arena01&teamsize=2', text: 'Brimwick' },
      { champion: 'durnhal', available: 'true', href: '?champion=durnhal&difficulty=normal&arena=arena01&teamsize=2', text: 'Durnhal' },
      { champion: 'wrenna', available: 'true', href: '?champion=wrenna&difficulty=normal&arena=arena01&teamsize=2', text: 'Wrenna' },
      { champion: 'ysmeer', available: 'true', href: '?champion=ysmeer&difficulty=normal&arena=arena01&teamsize=2', text: 'Ysmeer' },
    ]);
    expect(hud.result.arenas).toEqual([
      { id: 'arena01', current: 'true', href: '?champion=hargrim&difficulty=normal&arena=arena01&teamsize=2', text: 'Arena 1' },
      { id: 'arena02', current: 'false', href: '?champion=hargrim&difficulty=normal&arena=arena02&teamsize=2', text: 'Arena 2' },
      { id: 'arena03', current: 'false', href: '?champion=hargrim&difficulty=normal&arena=arena03&teamsize=2', text: 'Arena 3' },
    ]);
    expect(hud.result.teams).toEqual([
      { size: '2', current: 'true', available: 'true', href: '?champion=hargrim&difficulty=normal&arena=arena01&teamsize=2', text: '2v2' },
      { size: '3', current: 'false', available: 'true', href: '?champion=hargrim&difficulty=normal&arena=arena01&teamsize=3', text: '3v3' },
    ]);
    expect(hud.result.difficulties).toEqual([
      { tier: 'easy', current: 'false', href: '?champion=hargrim&difficulty=easy&arena=arena01&teamsize=2', text: 'Easy' },
      { tier: 'normal', current: 'true', href: '?champion=hargrim&difficulty=normal&arena=arena01&teamsize=2', text: 'Normal' },
      { tier: 'hard', current: 'false', href: '?champion=hargrim&difficulty=hard&arena=arena01&teamsize=2', text: 'Hard' },
    ]);
    expect(await page.locator('[data-result="panel"]').isVisible()).toBe(false);

    // The timer follows the phase: the full round in the warmup, then the round clock.
    await waitForPhase(page, 'round', failed);
    const round = await readHud(page);
    expect(round.round).toBe('1');
    expect(round.timer).toBe(timerText(round.tick));

    // A right click must reach the canvas, so no HUD element takes the pointer.
    const icon = await page.locator('[data-slot="Q"]').boundingBox();
    if (!icon) throw new Error('the Q icon has no box');
    const topmost = await page.evaluate(
      ({ x, y }) => document.elementFromPoint(x, y)?.tagName ?? null,
      { x: icon.x + icon.width / 2, y: icon.y + icon.height / 2 },
    );
    expect(topmost).toBe('CANVAS');

    // The HUD scales with the window: at half the size an icon is half as wide.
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
    await orFail(page.waitForSelector('canvas[data-arena="arena01"]'), failed);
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
      await orFail(page.waitForSelector('canvas[data-arena="arena01"]'), failed);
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

test('starts on arena02 from the launch address', async ({ page }, testInfo) => {
  const { problems, failed } = watchProblems(page);
  try {
    await page.goto('/?arena=arena02&zoom=1');
    await orFail(page.waitForSelector('canvas[data-arena="arena02"]'), failed);
    // The sim got arena02, not only the hook: the human stands on its first team A spawn, (-11, 2).
    const canvas = page.locator('canvas');
    expect(Number(await canvas.getAttribute('data-p0x'))).toBe(-1100);
    expect(Number(await canvas.getAttribute('data-p0y'))).toBe(200);
    // The select carries the arena: the champion links stay on it, and arena02 is the current one.
    const hud = await readHud(page);
    expect(hud.result.entries.map((entry) => entry.href)).toEqual([
      '?champion=hargrim&difficulty=normal&arena=arena02&teamsize=2',
      '?champion=quillon&difficulty=normal&arena=arena02&teamsize=2',
      '?champion=lumeth&difficulty=normal&arena=arena02&teamsize=2',
      '?champion=skerrow&difficulty=normal&arena=arena02&teamsize=2',
      '?champion=ondrel&difficulty=normal&arena=arena02&teamsize=2',
      '?champion=brimwick&difficulty=normal&arena=arena02&teamsize=2',
      '?champion=durnhal&difficulty=normal&arena=arena02&teamsize=2',
      '?champion=wrenna&difficulty=normal&arena=arena02&teamsize=2',
      '?champion=ysmeer&difficulty=normal&arena=arena02&teamsize=2',
    ]);
    expect(hud.result.arenas.map((entry) => [entry.id, entry.current])).toEqual([
      ['arena01', 'false'],
      ['arena02', 'true'],
      ['arena03', 'false'],
    ]);
    await page.screenshot({ path: testInfo.outputPath('scene-arena02.png') });
  } finally {
    expect(problems).toEqual([]);
  }
});

test('starts on arena03 from the launch address', async ({ page }, testInfo) => {
  const { problems, failed } = watchProblems(page);
  try {
    await page.goto('/?arena=arena03&zoom=1');
    await orFail(page.waitForSelector('canvas[data-arena="arena03"]'), failed);
    // The sim got arena03, not only the hook: the human stands on its first team A spawn, (-11, 2).
    const canvas = page.locator('canvas');
    expect(Number(await canvas.getAttribute('data-p0x'))).toBe(-1100);
    expect(Number(await canvas.getAttribute('data-p0y'))).toBe(200);
    // The select carries the arena: the champion links stay on it, and arena03 is the current one.
    const hud = await readHud(page);
    expect(hud.result.entries.map((entry) => entry.href)).toEqual([
      '?champion=hargrim&difficulty=normal&arena=arena03&teamsize=2',
      '?champion=quillon&difficulty=normal&arena=arena03&teamsize=2',
      '?champion=lumeth&difficulty=normal&arena=arena03&teamsize=2',
      '?champion=skerrow&difficulty=normal&arena=arena03&teamsize=2',
      '?champion=ondrel&difficulty=normal&arena=arena03&teamsize=2',
      '?champion=brimwick&difficulty=normal&arena=arena03&teamsize=2',
      '?champion=durnhal&difficulty=normal&arena=arena03&teamsize=2',
      '?champion=wrenna&difficulty=normal&arena=arena03&teamsize=2',
      '?champion=ysmeer&difficulty=normal&arena=arena03&teamsize=2',
    ]);
    expect(hud.result.arenas.map((entry) => [entry.id, entry.current])).toEqual([
      ['arena01', 'false'],
      ['arena02', 'false'],
      ['arena03', 'true'],
    ]);
    await page.screenshot({ path: testInfo.outputPath('scene-arena03.png') });
  } finally {
    expect(problems).toEqual([]);
  }
});

test('starts a 3v3 from the launch address', async ({ page }) => {
  const { problems, failed } = watchProblems(page);
  try {
    await page.goto('/?teamsize=3&zoom=1');
    // Every bar is written once, so data-bar5 is there after the first frame.
    await orFail(page.waitForSelector('canvas[data-arena="arena01"][data-bar5]'), failed);
    const canvas = page.locator('canvas');
    // Six champions, so six bars at full health and no seventh. Bars are written when
    // their percent changes, and nobody has been hurt in the warmup.
    for (let id = 0; id < 6; id++) expect(await canvas.getAttribute(`data-bar${id}`), `bar ${id}`).toBe('100');
    expect(await canvas.getAttribute('data-bar6')).toBeNull();
    // The human stands on the first team A spawn, (-12, 2).
    expect(Number(await canvas.getAttribute('data-p0x'))).toBe(-1200);
    expect(Number(await canvas.getAttribute('data-p0y'))).toBe(200);
    // The select keeps the size: 3v3 is the current one, and every link carries it.
    const hud = await readHud(page);
    expect(hud.result.teams.map((entry) => [entry.size, entry.current])).toEqual([
      ['2', 'false'],
      ['3', 'true'],
    ]);
    expect(hud.result.entries.map((entry) => entry.href)).toEqual([
      '?champion=hargrim&difficulty=normal&arena=arena01&teamsize=3',
      '?champion=quillon&difficulty=normal&arena=arena01&teamsize=3',
      '?champion=lumeth&difficulty=normal&arena=arena01&teamsize=3',
      '?champion=skerrow&difficulty=normal&arena=arena01&teamsize=3',
      '?champion=ondrel&difficulty=normal&arena=arena01&teamsize=3',
      '?champion=brimwick&difficulty=normal&arena=arena01&teamsize=3',
      '?champion=durnhal&difficulty=normal&arena=arena01&teamsize=3',
      '?champion=wrenna&difficulty=normal&arena=arena01&teamsize=3',
      '?champion=ysmeer&difficulty=normal&arena=arena01&teamsize=3',
    ]);
    expect(hud.result.arenas.map((entry) => entry.href)).toEqual([
      '?champion=hargrim&difficulty=normal&arena=arena01&teamsize=3',
      '?champion=hargrim&difficulty=normal&arena=arena02&teamsize=3',
      '?champion=hargrim&difficulty=normal&arena=arena03&teamsize=3',
    ]);
    expect(hud.result.teams.map((entry) => entry.href)).toEqual([
      '?champion=hargrim&difficulty=normal&arena=arena01&teamsize=2',
      '?champion=hargrim&difficulty=normal&arena=arena01&teamsize=3',
    ]);
  } finally {
    expect(problems).toEqual([]);
  }
});

test('starts on the hard tier from the launch address, and reads an unknown tier as normal', async ({ page }) => {
  const { problems, failed } = watchProblems(page);
  try {
    await page.goto('/?champion=quillon&difficulty=hard&arena=arena02&teamsize=3&zoom=1');
    await orFail(page.waitForSelector('canvas[data-arena="arena02"][data-bar5]'), failed);
    // Hard is the current tier, and every link outside the difficulty row carries it, with the
    // rest of the setup.
    const hud = await readHud(page);
    expect(hud.result.difficulties.map((entry) => [entry.tier, entry.current])).toEqual([
      ['easy', 'false'],
      ['normal', 'false'],
      ['hard', 'true'],
    ]);
    const outside = [...hud.result.entries, ...hud.result.arenas, ...hud.result.teams].map((entry) => entry.href);
    expect(outside).toHaveLength(14);
    for (const href of outside) expect(href, 'a link keeps the tier').toContain('difficulty=hard');
    // The difficulty row's own links write each tier, with the champion, the arena and the size kept.
    expect(hud.result.difficulties.map((entry) => entry.href)).toEqual([
      '?champion=quillon&difficulty=easy&arena=arena02&teamsize=3',
      '?champion=quillon&difficulty=normal&arena=arena02&teamsize=3',
      '?champion=quillon&difficulty=hard&arena=arena02&teamsize=3',
    ]);

    await page.goto('/?difficulty=brutal&zoom=1');
    await orFail(page.waitForSelector('canvas[data-arena="arena01"]'), failed);
    const unknown = await readHud(page);
    expect(unknown.result.difficulties.map((entry) => [entry.tier, entry.current])).toEqual([
      ['easy', 'false'],
      ['normal', 'true'],
      ['hard', 'false'],
    ]);
  } finally {
    expect(problems).toEqual([]);
  }
});

// The SVG builder is not in the page's bundle (nothing calls it yet), so the case loads the module from
// the dev server, which serves the client's `src` at `/src` (`packages/client` is the Vite root). The
// specifier sits in a variable so that neither TypeScript nor Playwright's transform resolves it: it is
// a plain dynamic `import()` in the page.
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
        const container = document.createElement('div');
        hud.appendChild(container);
        const rows: {
          label: string;
          width: number;
          height: number;
          pointerEvents: string;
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
            pointerEvents: getComputedStyle(svg).pointerEvents,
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
          left: document.querySelectorAll('svg').length,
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
      expect(row.pointerEvents, `${row.label} takes no pointer`).toBe('none');
      expect(row.elements.length, `${row.label} has elements`).toBeGreaterThan(0);
      for (const element of row.elements) {
        // Every outline is stroked in the HUD text colour, and a solid element is filled in it too.
        expect(element.stroke, `${row.label} <${element.tag}> stroke`).toBe(read.text);
        expect(element.fill, `${row.label} <${element.tag}> fill`).toBe(element.solid ? read.text : 'none');
      }
    }
    // The container is gone, so no glyph stays in the HUD for the screenshots.
    expect(read.left).toBe(0);
    expect(await page.locator('svg').count()).toBe(0);
  } finally {
    expect(problems).toEqual([]);
  }
});
