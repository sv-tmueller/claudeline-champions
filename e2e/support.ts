import { readFileSync } from 'node:fs';
import type { KitDef } from '@claudeline/sim';
import { expect, type Page } from '@playwright/test';
import { abilityStats } from '../packages/client/src/ability-stats';
import { readPort, serverPort } from './port';

/**
 * The address the champion screen's "Start match" writes for its defaults (Hargrim, normal, Quarry
 * Court, 2v2). A bare `/` opens the menus, so a spec that wants the default match enters here: the
 * launch is the same one, so the match, the bots, the seeds and the ticks are too.
 */
export const DEFAULT_MATCH = '/?champion=hargrim&difficulty=normal&arena=quarry&teamsize=2';

/**
 * The match on the small test arena arena01, which only the dev build opens, with the camera at zoom 1
 * (`&zoom=1`), where the view is the whole arena. A spec that maps pixels to ground points, stands on
 * coordinates of arena01 or measures on it enters here.
 */
export const WHOLE_ARENA_MATCH = '/?champion=hargrim&difficulty=normal&arena=arena01&teamsize=2&zoom=1';

/**
 * An address with the fog of war off (`&fog=off`, dev only): everything is drawn, as before the fog. A spec that
 * reads an enemy's hook (its bar, its clip, the projectiles and areas drawn), and the two heap-probe specs, enter
 * here or add it to their address (fog of war design, section 8).
 */
export const FOG_OFF = '&fog=off';

/** The game server beside the dev server: a whole match, in real time. */
export const SERVER = `ws://127.0.0.1:${serverPort(readPort())}`;
/** The built page and its server on one address (short-match-server.ts): two rounds win a match. */
export const HOSTED = `127.0.0.1:${serverPort(readPort()) + 1}`;
/** For what waits on a match drawn without a graphics card. */
export const SLOW = { timeout: 90_000 };
/** The one of the two screens of "Play with friends" that shows. */
export const SHOWN = ':is([data-screen="friends"], [data-screen="room"])[data-visible="true"]';

/** `start`: the form of "Play with friends". `room`: the room. */
export const step = (page: Page, name: 'start' | 'room') =>
  page.locator(`#menus [data-screen="${name === 'room' ? 'room' : 'friends'}"][data-visible="true"]`);
export const field = (page: Page, name: string) => page.locator(`${SHOWN} [data-field="${name}"]`);
export const action = (page: Page, name: string) => page.locator(`${SHOWN} [data-action="${name}"]`);

/** Creates a room on the hosted page, which is told these addresses of the computer once the room shows and `before` is through. */
export async function hostWithNetworks(page: Page, addresses: string[], failed: Promise<never>, before = async () => {}): Promise<string> {
  let answer = () => {};
  const asked = new Promise<void>((resolve) => (answer = resolve));
  await page.route(`http://${HOSTED}/addresses.json`, async (route) => {
    await asked;
    await route.fulfill({ json: addresses });
  });
  await page.goto(`http://${HOSTED}/?online=1`);
  await field(page, 'name').fill('Ada');
  await action(page, 'create').click();
  await orFail(step(page, 'room').waitFor(SLOW), failed);
  await expect(action(page, 'copy')).toBeFocused();
  await before();
  answer();
  return new URL(page.url()).searchParams.get('room') ?? '';
}

/** Opens a bare address and takes "Play against bots", which leads to the champion screen. */
export async function openChampions(page: Page, address = '/'): Promise<void> {
  await page.goto(address);
  await page.locator('[data-screen="start"] [data-action="bots"]').click();
}

/**
 * On the topmost open screen of the menus no button, heading, paragraph or label is wider than its box, nothing with
 * text in it hides a part of it, nothing lies outside the window, and the parts of the drawing do not overlap. A list
 * that scrolls may hold more than it shows. `state` names the case in a failure.
 */
export async function expectUncut(page: Page, state = ''): Promise<void> {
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
    const scrolls = (e: Element) => /auto|scroll/.test(getComputedStyle(e).overflowY);
    for (const e of screen.querySelectorAll<HTMLElement>('*')) {
      if (!(e instanceof HTMLElement) || !e.offsetParent || !e.textContent?.trim() || getComputedStyle(e).overflow === 'visible') continue;
      if (e.scrollWidth > e.clientWidth + 1 || (!scrolls(e) && e.scrollHeight > e.clientHeight + 1)) out.push(`hidden in part: ${name(e)}`);
    }
    /** What of a part is in sight: an entry scrolled out of its list is not. */
    const box = (e: Element) => {
      let { left, top, right, bottom } = e.getBoundingClientRect();
      for (let list = e.parentElement; list && list !== screen; list = list.parentElement) {
        if (!scrolls(list)) continue;
        const r = list.getBoundingClientRect();
        [left, top, right, bottom] = [Math.max(left, r.left), Math.max(top, r.top), Math.min(right, r.right), Math.min(bottom, r.bottom)];
      }
      return { left, top, right, bottom };
    };
    // Blocks that must not touch each other.
    const blocks = '.who, .abil, .foot, .foot > *, .gallery button, .head, .room, .txt, .plate, .says, .name, .table section, .sound, .sound > *, .keys, .keys .cap > *, .bindings button, .lock, .team h2, .mine button, .pick, .links button, .wait, .note, .aside, .mychamp, .stop, .stop h1, .stop p, .stop nav button, .after, .after button, .score, .score h1, .score p, .hint, .choices button, .game-name';
    const parts = [...screen.querySelectorAll<HTMLElement>(blocks)].filter((e) => e.offsetParent && (e.textContent ?? '').trim());
    for (const [i, p] of parts.entries()) {
      for (const q of parts.slice(i + 1)) {
        if (p.contains(q) || q.contains(p)) continue;
        const a = box(p);
        const b = box(q);
        const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (width > 1 && height > 1) out.push(`overlap ${width.toFixed(0)}x${height.toFixed(0)}: ${name(p)} / ${name(q)}`);
      }
    }
    return out;
  });
  expect(found, state).toEqual([]);
}

/** What is wrong with the focused control: no sign of the focus, something over it, or a part outside the window. */
interface Focus {
  /** Its number among the controls of the walk. */
  at: number;
  /** The buttons the arrow keys lead through from here, or 0. */
  group: number;
  noFocus: boolean;
  covered: boolean;
  outside: boolean;
}

async function readFocus(page: Page): Promise<Focus | null> {
  return page.evaluate(() => {
    const e = document.activeElement as HTMLElement | null;
    if (e?.dataset['walk'] === undefined) return null;
    const outlined = (part: Element | null) => {
      if (!part) return false;
      const style = getComputedStyle(part);
      return style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2;
    };
    // The medallion of a champion, the line under the name and the window of the code show it in their own way.
    const next = e.closest('.lock')?.querySelector('.next');
    const shown =
      outlined(e) ||
      outlined(e.querySelector('.medal')) ||
      (e.closest('.name') !== null && parseFloat(getComputedStyle(e).borderBottomWidth) >= 3) ||
      (!!next && getComputedStyle(next).boxShadow !== 'none');
    const { left, top, right, bottom, width, height } = e.getBoundingClientRect();
    // The middle, and a quarter in from each corner.
    const points = [[0.5, 0.5], [0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]];
    const covered = points.some(([x, y]) => {
      const hit = document.elementFromPoint(left + width * x!, top + height * y!);
      return hit !== null && !e.contains(hit);
    });
    // The browser shifts a screen to show a focused control that reaches past it, so a shift counts as outside.
    let shifted = false;
    for (let part = e.parentElement; part; part = part.parentElement) {
      if (getComputedStyle(part).overflow !== 'hidden' || (!part.scrollTop && !part.scrollLeft)) continue;
      shifted = true;
      part.scrollTop = part.scrollLeft = 0;
    }
    return {
      at: Number(e.dataset['walk']),
      group: e.matches('button') ? (e.closest('[data-group]')?.querySelectorAll('button:enabled').length ?? 0) : 0,
      noFocus: !shown,
      covered,
      outside: shifted || left < -1 || top < -1 || right > innerWidth + 1 || bottom > innerHeight + 1,
    };
  });
}

/** Marks the controls of the topmost open screen for `readFocus`, and says what each is called: its label, else its text. */
async function markControls(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    for (const e of document.querySelectorAll('[data-walk]')) e.removeAttribute('data-walk');
    const screen = [...document.querySelectorAll('#menus [data-screen][data-visible="true"]')].at(-1);
    const controls = [...(screen?.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea') ?? [])].filter(
      // The field of the link is out of sight until copying is blocked.
      (e) => !e.matches(':disabled, input.byhand:not(.shown)') && e.checkVisibility({ visibilityProperty: true }),
    );
    return controls.map((e, i) => {
      e.dataset['walk'] = String(i);
      const mark = e.getAttributeNames().find((name) => /^data-(?!walk)/.test(name));
      const label = e.getAttribute('aria-label') ?? [...((e as HTMLInputElement).labels ?? [])].map((part) => part.textContent).join(' ');
      return `${e.tagName.toLowerCase()}${mark ? `[${mark}="${e.getAttribute(mark)}"]` : ''} "${(label || (e.textContent ?? '')).trim().slice(0, 34)}"`;
    });
  });
}

/** The focus is on a control, can be seen there, and nothing covers it: for a screen where the keys do not move it. */
export async function expectFocusShown(page: Page, state = ''): Promise<void> {
  await markControls(page);
  expect(await readFocus(page), state).toMatchObject({ noFocus: false, covered: false, outside: false });
}

/**
 * The screen has the focus before any key is pressed, and each control has a name. Then presses Tab and the arrow keys
 * only, and fails with the names of the controls it never reached or that showed no focus.
 */
export async function expectWalkable(page: Page, state = ''): Promise<void> {
  const names = await markControls(page);
  expect(names.length, `${state}: controls`).toBeGreaterThan(0);
  expect(await readFocus(page), `${state}: focus before any key`).not.toBeNull();
  const seen = new Set<number>();
  const faults = { noFocus: new Set<number>(), covered: new Set<number>(), outside: new Set<number>() };
  const note = async () => {
    const focus = await readFocus(page);
    if (!focus) return null;
    seen.add(focus.at);
    for (const fault of ['noFocus', 'covered', 'outside'] as const) if (focus[fault]) faults[fault].add(focus.at);
    return focus;
  };
  for (let i = 0; i < 2 * names.length + 5 && seen.size < names.length; i++) {
    await page.keyboard.press('Tab');
    const focus = await note();
    // Once round the group, back to where Tab led.
    for (let j = 0; focus && focus.group > 1 && j < focus.group; j++) {
      await page.keyboard.press('ArrowRight');
      await note();
    }
  }
  const named = (found: Set<number>) => [...found].map((i) => names[i]);
  expect(
    {
      nameless: names.filter((name) => name.endsWith('""')),
      notReached: names.filter((_, i) => !seen.has(i)),
      noFocus: named(faults.noFocus),
      covered: named(faults.covered),
      outside: named(faults.outside),
    },
    state,
  ).toEqual({ nameless: [], notReached: [], noFocus: [], covered: [], outside: [] });
}

/** The picks of the champion screen, and the address of its "Start match". */
export interface Setup {
  champions: string[];
  champion: string | null;
  arenas: string[];
  arena: string | null;
  teamSize: string | null;
  allyDifficulty: string | null;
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
      allyDifficulty: checked('data-ally-difficulty'),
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

/** What the page showed at one change while the countdown number was on screen. */
export interface CountdownNote {
  round: string | null;
  number: string;
  timer: string;
  zoom: string | null;
  anims: (string | null)[];
  bars: (string | null)[];
}

/**
 * Notes, in the page, the canvas hooks and the countdown number at every change while the number shows: a
 * countdown is 3 s of the match, which a spec that waits from outside can miss on a fast clock. Call it
 * before the page loads; `countdownNotes` reads them.
 */
export async function noteCountdowns(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const notes: unknown[] = [];
    (window as unknown as { __countdownNotes: unknown[] }).__countdownNotes = notes;
    // The callback runs after the whole frame's writes, so a note never holds half of one.
    new MutationObserver(() => {
      const countdown = document.querySelector('[data-hud="countdown"]');
      const canvas = document.querySelector('canvas');
      if (!canvas || countdown?.getAttribute('data-visible') !== 'true') return;
      const hooks = (name: string): (string | null)[] => [0, 1, 2, 3].map((id) => canvas.getAttribute(`data-${name}${id}`));
      notes.push({
        round: canvas.getAttribute('data-round'),
        number: countdown.textContent ?? '',
        timer: document.querySelector('[data-hud="round-timer"]')?.textContent ?? '',
        zoom: canvas.getAttribute('data-zoom'),
        anims: hooks('anim'),
        bars: hooks('bar'),
      });
    }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  });
}

/** The notes of the countdown after round `round`, 0 for the one before round 1, oldest first. */
export async function countdownNotes(page: Page, round: number): Promise<CountdownNote[]> {
  const notes = await page.evaluate(() => (window as unknown as { __countdownNotes: CountdownNote[] }).__countdownNotes);
  return notes.filter((note) => note.round === String(round));
}

/** The numbers of the notes, each once: 3, 2, 1 for a countdown seen whole. */
export function numbersOf(notes: readonly CountdownNote[]): string[] {
  return notes.map((note) => note.number).filter((number, i, all) => number !== all[i - 1]);
}
