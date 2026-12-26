import { readFileSync } from 'node:fs';
import type { KitDef } from '@claudeline/sim';
import { expect, type Page } from '@playwright/test';
import { abilityStats } from '../packages/client/src/ability-stats';

/**
 * The address the champion screen's "Start match" writes for its defaults (Hargrim, normal, arena01,
 * 2v2). A bare `/` opens the menus, so a spec that wants the default match enters here: the
 * launch is the same one, so the match, the bots, the seeds and the ticks are too.
 */
export const DEFAULT_MATCH = '/?champion=hargrim&difficulty=normal&arena=arena01&teamsize=2';

/**
 * `DEFAULT_MATCH` with the camera at zoom 1 (`&zoom=1`), where the view is the whole arena, as it was
 * before the camera followed the champion. A spec that maps pixels to ground points, or whose picture
 * is the whole arena, enters here: the match is the same, the framing is the old fixed one.
 */
export const WHOLE_ARENA_MATCH = `${DEFAULT_MATCH}&zoom=1`;

/**
 * An address with the fog of war off (`&fog=off`, dev only): everything is drawn, as before the fog. A spec that
 * reads an enemy's hook (its bar, its clip, the projectiles and areas drawn), and the two heap-probe specs, enter
 * here or add it to their address (fog of war design, section 8).
 */
export const FOG_OFF = '&fog=off';

/** Opens a bare address and takes "Play against bots", which leads to the champion screen. */
export async function openChampions(page: Page, address = '/'): Promise<void> {
  await page.goto(address);
  await page.locator('[data-screen="start"] [data-action="bots"]').click();
}

/**
 * On the topmost open screen of the menus no button, heading, paragraph or label is wider than its box, nothing with
 * text in it hides a part of it, nothing lies outside the window, and the parts of the drawing do not overlap.
 */
export async function expectUncut(page: Page): Promise<void> {
  // The board follows a new window size with its `resize` event, which may come after the call that set the size.
  const behind = () =>
    page.evaluate(() => Math.abs(Number(document.getElementById('menus')!.style.getPropertyValue('--s')) - Math.min(innerWidth / 1280, innerHeight / 720)));
  await expect.poll(behind).toBeLessThan(0.001);
  const found = await page.evaluate(() => {
    const screen = [...document.querySelectorAll<HTMLElement>('#menus [data-screen][data-visible="true"]')].at(-1);
    if (!screen) return ['no open screen'];
    const out: string[] = [];
    const name = (e: Element) => `${e.tagName.toLowerCase()}.${e.getAttribute('class') ?? ''} "${(e.textContent ?? '').trim().slice(0, 34)}"`;
    for (const e of screen.querySelectorAll<HTMLElement>('a, button, h1, h2, h3, p, label, input, nav, section, footer')) {
      if (!e.offsetParent) continue;
      const r = e.getBoundingClientRect();
      if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(`outside: ${name(e)}`);
      if (/^(a|button|h1|h2|h3|p|label)$/i.test(e.tagName) && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') {
        out.push(`cut: ${name(e)} ${e.scrollWidth} > ${e.clientWidth}`);
      }
    }
    for (const e of screen.querySelectorAll<HTMLElement>('*')) {
      if (!(e instanceof HTMLElement) || !e.offsetParent || !e.textContent?.trim() || getComputedStyle(e).overflow === 'visible') continue;
      if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) out.push(`hidden in part: ${name(e)}`);
    }
    // Blocks that must not touch each other.
    const blocks = '.who, .abil, .foot, .foot > *, .gallery button, .head, .room, .txt, .plate, .says, .name, .table section, .sound, .sound > *, .keys, .keys .cap > *, .bindings button, .lock, .team h2, .mine button, .pick, .links button, .wait, .note, .aside, .mychamp, .stop, .stop h1, .stop p, .stop nav button, .after, .after button, .score, .score h1, .score p, .hint, .choices button, .game-name';
    const parts = [...screen.querySelectorAll<HTMLElement>(blocks)].filter((e) => e.offsetParent && (e.textContent ?? '').trim());
    for (const [i, p] of parts.entries()) {
      for (const q of parts.slice(i + 1)) {
        if (p.contains(q) || q.contains(p)) continue;
        const a = p.getBoundingClientRect();
        const b = q.getBoundingClientRect();
        const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (width > 1 && height > 1) out.push(`overlap ${width.toFixed(0)}x${height.toFixed(0)}: ${name(p)} / ${name(q)}`);
      }
    }
    return out;
  });
  expect(found).toEqual([]);
}

/** The picks of the champion screen, and the address of its "Start match". */
export interface Setup {
  champions: string[];
  champion: string | null;
  arenas: string[];
  arena: string | null;
  teamSize: string | null;
  difficulty: string | null;
  graphics: string | null;
  start: string | null;
}

/** Reads the setup of a running match: the pause, "Change champion or arena", and back to the match. */
export async function readSetup(page: Page): Promise<Setup> {
  await page.keyboard.press('Escape');
  await page.locator('[data-screen="pause"] [data-action="change"]').click();
  const setup = await page.evaluate(() => {
    const screen = document.querySelector('[data-screen="champions"]')!;
    const all = (mark: string) => [...screen.querySelectorAll(`[${mark}]`)].map((entry) => entry.getAttribute(mark)!);
    const checked = (mark: string) => screen.querySelector(`[${mark}][aria-checked="true"]`)?.getAttribute(mark) ?? null;
    return {
      champions: all('data-champion'),
      champion: checked('data-champion'),
      arenas: all('data-arena-id'),
      arena: checked('data-arena-id'),
      teamSize: checked('data-team-size'),
      difficulty: checked('data-difficulty'),
      graphics: checked('data-graphics'),
      start: screen.querySelector('[data-action="start"]')?.getAttribute('href') ?? null,
    };
  });
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.locator('#menus [data-screen][data-visible="true"]')).toHaveCount(0);
  return setup;
}

/** The result shows the closed ring with the orb after a victory, and the broken one after a defeat. */
export async function expectRing(page: Page): Promise<void> {
  const result = page.locator('[data-screen="result"]');
  const won = (await result.locator('[data-part="title"]').textContent()) === 'Victory';
  await expect(result.locator('.orb')).toBeVisible({ visible: won });
  await expect(result.locator('.ring:not(.dim)')).toBeVisible({ visible: won });
  await expect(result.locator('.ring.dim')).toBeVisible({ visible: !won });
}

export interface FakeAudio {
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
export async function installFakeAudio(page: Page): Promise<void> {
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

export async function readAudio(page: Page): Promise<FakeAudio> {
  return page.evaluate(() => {
    const fake = (window as unknown as { __fakeAudio: FakeAudio }).__fakeAudio;
    return { master: fake.master, contexts: fake.contexts, resumes: fake.resumes, plays: [...fake.plays] };
  });
}

export interface Problems {
  /** Every page error and console error seen so far, for the final assertion. */
  problems: string[];
  /** Rejects on the first problem, so a waiting test reports it at once. */
  failed: Promise<never>;
}

/**
 * Collects page errors and console errors. A missing WebGL context or a failed
 * model load shows up here, so the test fails with that message instead of a
 * timeout on a wait that can never finish.
 */
export function watchProblems(page: Page): Problems {
  const problems: string[] = [];
  const failed = new Promise<never>((_resolve, reject) => {
    const report = (problem: string): void => {
      problems.push(problem);
      reject(new Error(problem));
    };
    page.on('pageerror', (error) => report(`pageerror: ${error.message}`));
    page.on('console', (message) => {
      if (message.type() === 'error') report(`console: ${message.text()}`);
    });
  });
  // Nobody may be awaiting `failed` when it rejects, which would be an unhandled rejection.
  failed.catch(() => {});
  return { problems, failed };
}

/** Resolves with `wait`, or rejects as soon as a page problem is reported. */
export function orFail<T>(wait: Promise<T>, failed: Promise<never>): Promise<T> {
  // If `failed` wins the race, `wait` may still reject later, when the page closes.
  wait.catch(() => {});
  return Promise.race([wait, failed]);
}

/** An inclusive RGB box. A pixel matches when each channel is inside it. */
export interface ColourRange {
  min: readonly [number, number, number];
  max: readonly [number, number, number];
}

export interface PixelCounts {
  distinctColours: number;
  /** Pixels of the magenta debug overlay: red and blue both more than 50 above green. */
  overlayPixels: number;
  /** One count per range, in the order given. */
  matches: number[];
}

/** A box of `tolerance` around a colour, clamped to the byte range. */
export function colourNear(rgb: readonly [number, number, number], tolerance: number): ColourRange {
  const clamp = (v: number): number => Math.min(255, Math.max(0, v));
  return {
    min: [clamp(rgb[0] - tolerance), clamp(rgb[1] - tolerance), clamp(rgb[2] - tolerance)],
    max: [clamp(rgb[0] + tolerance), clamp(rgb[1] + tolerance), clamp(rgb[2] + tolerance)],
  };
}

/**
 * Decodes a PNG in the page, so the test needs no image library, and counts
 * the distinct colours, the magenta overlay pixels and the pixels inside each
 * colour range.
 */
export async function countPixels(
  page: Page,
  png: Buffer,
  ranges: readonly ColourRange[],
): Promise<PixelCounts> {
  return page.evaluate(
    async ({ base64, boxes }) => {
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('no 2d context');
      context.drawImage(bitmap, 0, 0);
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      const colours = new Set<number>();
      const matches = boxes.map(() => 0);
      let overlayPixels = 0;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i] ?? 0;
        const g = data[i + 1] ?? 0;
        const b = data[i + 2] ?? 0;
        colours.add((r << 16) | (g << 8) | b);
        if (r - g > 50 && b - g > 50) overlayPixels++;
        for (let k = 0; k < boxes.length; k++) {
          const box = boxes[k];
          if (!box) continue;
          if (
            r >= box.min[0] && r <= box.max[0] &&
            g >= box.min[1] && g <= box.max[1] &&
            b >= box.min[2] && b <= box.max[2]
          ) {
            matches[k] = (matches[k] ?? 0) + 1;
          }
        }
      }
      return { distinctColours: colours.size, overlayPixels, matches };
    },
    { base64: png.toString('base64'), boxes: ranges },
  );
}

/**
 * Waits for the match phase hook, `data-phase` on the canvas. The sim's phase
 * strings: warmup, round, roundEnd and matchEnd. Rejects as soon as a page
 * problem is reported.
 */
export async function waitForPhase(page: Page, phase: string, failed: Problems['failed']): Promise<void> {
  await orFail(page.waitForSelector(`canvas[data-phase="${phase}"]`), failed);
}

/** One ability line of a kit panel, by its hooks: the stat rows as `[label, value]` pairs in page order. */
export interface KitLineRead {
  slot: string | null;
  ex: string | null;
  key: string | null;
  name: string | null;
  text: string | null;
  stats: [string, string][];
}

/** The kit panel under `scope` (a selector): the champion it shows (`data-kit`) and its lines, by their hooks. */
export async function readKitPanel(page: Page, scope: string): Promise<{ kit: string | null; lines: KitLineRead[] }> {
  return page.evaluate((selector) => {
    const part = (entry: Element, name: string): string | null =>
      entry.querySelector(`[data-part="${name}"]`)?.textContent ?? null;
    return {
      kit: document.querySelector(`${selector} [data-part="kit-panel"]`)?.getAttribute('data-kit') ?? null,
      lines: [...document.querySelectorAll(`${selector} [data-part="kit-panel"] [data-part="ability"]`)].map((entry) => ({
        slot: entry.getAttribute('data-kit-slot'),
        ex: entry.getAttribute('data-ex'),
        key: part(entry, 'key'),
        name: part(entry, 'name'),
        text: part(entry, 'text'),
        stats: [...entry.querySelectorAll('[data-part="stat"]')].map(
          (stat): [string, string] => [part(stat, 'label') ?? '', part(stat, 'value') ?? ''],
        ),
      })),
    };
  }, scope);
}

/** The kit file of a champion, `data/kits/<id>.json`. */
export function readKit(id: string): KitDef {
  return JSON.parse(readFileSync(new URL(`../data/kits/${id}.json`, import.meta.url), 'utf8')) as KitDef;
}

/**
 * Checks that every line of a kit panel shows exactly the rows `abilityStats` gives for the same slot of
 * the kit file `data/kits/<id>.json`, so a spec holds no number of its own and follows every balance change.
 */
export function expectKitRows(read: { kit: string | null; lines: KitLineRead[] }, id: string): void {
  expect(read.kit, 'the kit panel shows this champion').toBe(id);
  const kit = readKit(id);
  expect(read.lines.length, `${id} has lines`).toBeGreaterThan(0);
  for (const line of read.lines) {
    const slot = line.slot as Parameters<typeof abilityStats>[1];
    const rows = abilityStats(kit, slot, line.ex === 'true').map((row): [string, string] => [row.label, row.value]);
    expect(rows.length, `${id} ${line.key} has rows`).toBeGreaterThan(0);
    expect(line.stats, `${id} ${line.key} rows`).toEqual(rows);
  }
}
