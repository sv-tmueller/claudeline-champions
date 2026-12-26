import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The menus' colours are the custom properties of #menus in base.css. The frames of the buttons are pictures and cannot
// read them, so they may only repeat them.

const folder = fileURLToPath(new URL('.', import.meta.url));
const read = (name: string) => readFileSync(`${folder}${name}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** Every declaration of every rule, with the selector it stands in. */
function declarations(css: string) {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, selector, body]) =>
    body!
      .split(';')
      .map((text) => text.trim())
      .filter((text) => text.includes(':'))
      .map((text) => ({
        selector: selector!.trim(),
        property: text.slice(0, text.indexOf(':')).trim(),
        value: text.slice(text.indexOf(':') + 1).trim(),
      })),
  );
}

const colours = new Map(
  declarations(read('base.css'))
    .filter(({ selector, property, value }) => selector === '#menus' && property.startsWith('--') && value.startsWith('#'))
    .map(({ property, value }) => [property, value.toUpperCase()]),
);

/** The three channels of a colour of `#menus`, or of `white` or `black`, 0 to 255. A see-through one shows `under`. */
function channels(name: string, under?: 'white' | 'black'): number[] {
  if (name === 'white' || name === 'black') return Array<number>(3).fill(name === 'white' ? 255 : 0);
  const hex = colours.get(name);
  if (!hex || !(under ? /^#[0-9A-F]{8}$/ : /^#[0-9A-F]{6}$/).test(hex)) throw new Error(`no colour ${name}`);
  const byte = (at: number) => Number.parseInt(hex.slice(at, at + 2), 16);
  const alpha = under ? byte(7) / 255 : 1;
  const below = under ? channels(under) : [0, 0, 0];
  return [1, 3, 5].map((at, i) => alpha * byte(at) + (1 - alpha) * below[i]!);
}

/** WCAG relative luminance. */
function luminance(colour: number[]): number {
  const [r, g, b] = colour.map((value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string, under?: 'white' | 'black'): number {
  const [light, dark] = [luminance(channels(a)), luminance(channels(b, under))].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}

describe('the colours of the menus', () => {
  it.each([
    ['--pale', '--ink'],
    ['--quiet', '--ink'],
    ['--lit', '--ink'],
    ['--pale', '--plate'],
    ['--ink', '--copper'],
    ['--ink', '--lit'],
    ['--pale', '--ex-plate'],
    ['--lit', '--ex-plate'],
    ['--warn', '--ink'],
    ['--pale', '--window'],
    ['--pale', '--window-edge'],
  ])('makes text in %s on %s readable', (text, behind) => {
    expect(contrast(text, behind)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ['--copper', '--ink'],
    ['--orb', '--ink'],
    ['--copper', '--plate'],
    ['--copper', '--disc-top'],
    ['--ally', '--ink'],
    ['--enemy', '--ink'],
  ])('keeps a line or mark in %s visible on %s', (mark, behind) => {
    expect(contrast(mark, behind)).toBeGreaterThanOrEqual(3);
  });

  // The pause, the result and the settings over a match are seen through, and the match behind them can be anything.
  const overMatch = (names: string[]) => names.flatMap((name) => (['white', 'black'] as const).map((match) => [name, match] as const));

  it('see the match through --behind on the pause, the result and the settings', () => {
    const through = readdirSync(folder)
      .filter((name) => name.endsWith('.css'))
      .flatMap((sheet) => declarations(read(sheet)).filter(({ value }) => value.includes('var(--behind)')))
      .map(({ selector }) => /data-screen='(\w+)'/.exec(selector)?.[1]);
    expect(through.sort()).toEqual(['pause', 'result', 'settings']);
  });

  it.each(overMatch(['--pale', '--quiet', '--lit', '--warn', '--lost']))('makes text in %s readable over a %s match', (text, match) => {
    expect(contrast(text, '--behind', match)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(overMatch(['--copper', '--lit', '--orb']))('keeps a mark in %s visible over a %s match', (mark, match) => {
    expect(contrast(mark, '--behind', match)).toBeGreaterThanOrEqual(3);
  });

  it('are written nowhere else in the style sheets', () => {
    const literal = /#[0-9a-fA-F]{3,8}\b|\b(rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color|color-mix)\(/i;
    const named = /(?<![-\w])(black|white|red|green|blue|yellow|orange|purple|magenta|cyan|pink|gray|grey|silver|gold|lime|teal|navy|maroon|olive|aqua|fuchsia)(?![-\w])/i;
    const sheets = readdirSync(folder).filter((name) => name.endsWith('.css'));
    expect(sheets).toContain('base.css');
    for (const sheet of sheets) {
      for (const { selector, property, value } of declarations(read(sheet))) {
        if (selector === '#menus' && property.startsWith('--')) continue;
        expect(value, `${sheet}: ${selector} { ${property} }`).not.toMatch(literal);
        expect(value, `${sheet}: ${selector} { ${property} }`).not.toMatch(named);
      }
    }
  });

  it('are the only ones the frames of the buttons use', () => {
    const frames = readdirSync(`${folder}frames`).sort();
    expect(frames).toEqual(['go-over.svg', 'go.svg', 'line-over.svg', 'line.svg', 'plate.svg']);
    const known = [...colours.values()];
    for (const frame of frames) {
      const used = read(`frames/${frame}`).match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
      expect(used.length, frame).toBeGreaterThan(0);
      for (const colour of used) expect(known, frame).toContain(colour.toUpperCase());
    }
  });
});
