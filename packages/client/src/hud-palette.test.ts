import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ALLY_BAND_COLOUR, ALLY_BAR_COLOUR, ENEMY_BAND_COLOUR, ENEMY_BAR_COLOUR } from './health-bars';

// The HUD and the result panel are drawn over the same screenshots that the e2e specs count pixels
// in: arena.spec counts magenta overlay pixels, combat.spec counts white flash
// pixels and yellow ring pixels. Their palette must stay out of those boxes,
// and away from the champion body colours.

type Rgb = readonly [number, number, number];

// The body colours of tools/blender/README.md (placeholder, hargrim, quillon,
// lumeth, skerrow, ondrel, brimwick, durnhal, wrenna, ysmeer), copied the way
// test_champion_models.py copies the client's.
const BODY_COLOURS: Record<string, string> = {
  placeholder: '#7ca0cb',
  hargrim: '#a63027',
  quillon: '#009589',
  lumeth: '#95c827',
  skerrow: '#303030',
  ondrel: '#309530',
  brimwick: '#df6100',
  durnhal: '#797600',
  wrenna: '#b25674',
  ysmeer: '#004571',
};
const MIN_BODY_DISTANCE = 80;
// combat.spec: WHITE is 255 within 5 per channel, RING is #ffd23f within 8.
const WHITE_MIN = 250;
const RING_BOX = { min: [0xff - 8, 0xd2 - 8, 0x3f - 8], max: [255, 0xd2 + 8, 0x3f + 8] } as const;

interface Rule {
  selector: string;
  declarations: { property: string; value: string }[];
}

function parseRules(source: string): Rule[] {
  const withoutComments = source.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules: Rule[] = [];
  for (const match of withoutComments.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const declarations = (match[2] ?? '')
      .split(';')
      .map((text) => text.trim())
      .filter((text) => text.length > 0)
      .map((text) => {
        const colon = text.indexOf(':');
        return { property: text.slice(0, colon).trim(), value: text.slice(colon + 1).trim() };
      });
    rules.push({ selector: (match[1] ?? '').trim(), declarations });
  }
  return rules;
}


/** A stylesheet whose rules are checked: its root element and the custom property names it owns. */
interface Sheet {
  file: string;
  root: string;
  prefix: string;
  unit: string;
}

const SHEETS: readonly Sheet[] = [
  { file: 'hud.css', root: '#hud', prefix: '--hud-', unit: '--hud-u' },
  { file: 'result.css', root: '#result', prefix: '--result-', unit: '--result-u' },
  { file: 'menu.css', root: '#menu', prefix: '--menu-', unit: '--menu-u' },
  { file: 'select.css', root: '#select', prefix: '--select-', unit: '--select-u' },
  { file: 'lobby.css', root: '#lobby', prefix: '--lobby-', unit: '--lobby-u' },
];

function load(sheet: Sheet) {
  const css = readFileSync(fileURLToPath(new URL(`./${sheet.file}`, import.meta.url)), 'utf8');
  const rules = parseRules(css);
  const rootRule = rules.find(
    (rule) => rule.selector === sheet.root && rule.declarations.some((d) => d.property.startsWith(sheet.prefix)),
  );
  /** The colours: every custom property of the root rule that is a hex literal. */
  const colours = (rootRule?.declarations ?? []).filter((d) => d.property.startsWith(sheet.prefix) && d.value.startsWith('#'));
  return { rules, rootRule, colours };
}

function rgbOf(hex: string): Rgb {
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ];
}

function alphaOf(hex: string): number {
  return hex.length === 9 ? Number.parseInt(hex.slice(7, 9), 16) : 255;
}

function distance(a: Rgb, b: Rgb): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

describe.each(SHEETS)('palette of $file', (sheet) => {
  const { rules, rootRule, colours } = load(sheet);

  function colour(name: string): string {
    const found = colours.find((d) => d.property === name);
    if (!found) throw new Error(`no colour ${name}`);
    return found.value.toLowerCase();
  }

  it('defines its colours as custom properties on its root', () => {
    expect(rootRule).toBeDefined();
    expect(colours.length).toBeGreaterThanOrEqual(2);
  });

  it('writes every colour as a 6 or 8 digit hex literal', () => {
    for (const { property, value } of colours) {
      expect(value, property).toMatch(/^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/);
    }
    const colourCustomProperties = (rootRule?.declarations ?? []).filter(
      (d) => d.property.startsWith(sheet.prefix) && d.property !== sheet.unit,
    );
    expect(colourCustomProperties.map((d) => d.property)).toEqual(colours.map((d) => d.property));
  });

  it('uses no colour literal, colour function or colour name outside those custom properties', () => {
    const named = /\b(black|white|red|green|blue|yellow|orange|purple|magenta|cyan|pink|gray|grey|silver|gold|lime|teal|navy|maroon|olive|aqua|fuchsia)\b/i;
    for (const rule of rules) {
      for (const { property, value } of rule.declarations) {
        if (property.startsWith(sheet.prefix) && rule.selector === sheet.root) continue;
        expect(value, `${rule.selector} { ${property} }`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
        expect(value, `${rule.selector} { ${property} }`).not.toMatch(/\b(rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color|color-mix)\(/i);
        expect(value, `${rule.selector} { ${property} }`).not.toMatch(named);
      }
    }
  });

  it('makes translucent colours neutral grey or black', () => {
    const translucent = colours.filter((d) => alphaOf(d.value) < 255);
    expect(translucent.length).toBeGreaterThanOrEqual(1);
    for (const { property, value } of translucent) {
      const [r, g, b] = rgbOf(value);
      expect(r === g && g === b, property).toBe(true);
    }
  });

  it('keeps the text off-white, below 250 in every channel', () => {
    const [r, g, b] = rgbOf(colour(`${sheet.prefix}text`));
    expect(Math.max(r, g, b)).toBeLessThan(WHITE_MIN);
    expect(Math.min(r, g, b)).toBeGreaterThanOrEqual(200);
  });

  it('has no blue, purple or magenta: blue at most 50 above green, and never the arena magenta relation', () => {
    for (const { property, value } of colours) {
      const [r, g, b] = rgbOf(value);
      expect(b - g, property).toBeLessThanOrEqual(50);
      // arena.spec counts a pixel as overlay when red and blue are both more than 50 above green.
      expect(r - g > 50 && b - g > 50, property).toBe(false);
    }
  });

  it('keeps every colour and its blends with black out of the white and ring boxes', () => {
    for (const { property, value } of colours) {
      const [r, g, b] = rgbOf(value);
      for (let step = 0; step <= 64; step++) {
        const scaled = [r, g, b].map((channel) => (channel * step) / 64);
        const white = scaled.every((channel) => channel >= WHITE_MIN);
        const ring = scaled.every((channel, i) => channel >= RING_BOX.min[i]! && channel <= RING_BOX.max[i]!);
        expect(white, `${property} at ${step}/64 is in the white box`).toBe(false);
        expect(ring, `${property} at ${step}/64 is in the ring box`).toBe(false);
      }
    }
  });

  it('keeps every colour at least 80 away from every champion body colour', () => {
    for (const { property, value } of colours) {
      for (const [name, body] of Object.entries(BODY_COLOURS)) {
        expect(distance(rgbOf(value), rgbOf(body)), `${property} against ${name}`).toBeGreaterThanOrEqual(
          MIN_BODY_DISTANCE,
        );
      }
    }
  });

  it('sizes everything from one viewport unit, so it scales with the window', () => {
    expect(rootRule?.declarations.find((d) => d.property === sheet.unit)?.value).toBe('min(1vw, 1.78vh)');
    for (const rule of rules) {
      for (const { property, value } of rule.declarations) {
        if (property.startsWith(sheet.prefix)) continue;
        expect(value, `${rule.selector} { ${property} }`).not.toMatch(/\d(px|rem|em)\b/);
      }
    }
  });
});

describe('HUD colours (hud.css)', () => {
  const { rules, colours } = load(SHEETS[0] as Sheet);

  function colour(name: string): string {
    const found = colours.find((d) => d.property === name);
    if (!found) throw new Error(`no colour ${name}`);
    return found.value.toLowerCase();
  }

  it('uses the health bar colours for allies and enemies', () => {
    expect(colour('--hud-ally')).toBe(ALLY_BAR_COLOUR);
    expect(colour('--hud-enemy')).toBe(ENEMY_BAR_COLOUR);
    const team = (side: string): string =>
      rules.find((rule) => rule.selector.includes(`data-team='${side}'`) || rule.selector.includes(`data-team="${side}"`))
        ?.declarations.find((d) => d.property === 'color')?.value ?? '';
    expect(team('ally')).toBe('var(--hud-ally)');
    expect(team('enemy')).toBe('var(--hud-enemy)');
  });

  it('adds one colour for the recoverable band, the light ally green of the world bars, lighter than the health fill', () => {
    expect(colour('--hud-band')).toBe(ALLY_BAND_COLOUR);
    const lightness = (hex: string): number => {
      const [r, g, b] = rgbOf(hex);
      return 0.3 * r + 0.59 * g + 0.11 * b;
    };
    expect(lightness(colour('--hud-band'))).toBeGreaterThan(lightness(colour('--hud-ally')) + 25);
    expect(lightness(ENEMY_BAND_COLOUR)).toBeGreaterThan(lightness(ENEMY_BAR_COLOUR) + 25);
    expect(colour('--hud-band')).not.toBe(colour('--hud-text'));
  });

  it('draws the band segment in that colour, under the shield, and hides it at an empty band', () => {
    const find = (selector: string, property: string): string | undefined =>
      rules.find((rule) => rule.selector === selector)?.declarations.find((d) => d.property === property)?.value;
    expect(find("#hud [data-part='band-fill']", 'background')).toBe('var(--hud-band)');
    expect(find("#hud [data-part='band'][data-visible='false']", 'display')).toBe('none');
    // The band root is a layer over the track like the shield's, and the two roots are told apart by name only.
    expect(find("#hud [data-part='band']", 'position')).toBe('absolute');
  });

  it('draws the sudden death timer in the enemy colour', () => {
    const sudden = rules.find((rule) => rule.selector.includes("data-sudden='true'"));
    expect(sudden?.declarations.find((d) => d.property === 'color')?.value).toBe('var(--hud-enemy)');
  });
});

describe('ring warning (hud.css)', () => {
  const { rules } = load(SHEETS[0] as Sheet);

  function value(selectorPart: string, property: string): string | undefined {
    return rules
      .find((rule) => rule.selector.includes(selectorPart))
      ?.declarations.find((d) => d.property === property)?.value;
  }

  it('draws the red edge as a shadow in the enemy colour while outside', () => {
    const shadow = value("[data-hud='ring-warning'][data-outside='true']", 'box-shadow');
    expect(shadow).toContain('var(--hud-enemy)');
    expect(shadow).toMatch(/^inset /);
  });

  it('draws the outside text in the enemy colour', () => {
    expect(value("[data-hud='ring-warning'][data-outside='true'] [data-part='ring-size']", 'color')).toBe(
      'var(--hud-enemy)',
    );
  });

  it('puts the text on a panel and leaves the edge on none', () => {
    expect(value("[data-part='ring-panel']", 'background')).toBe('var(--hud-panel)');
    expect(value("[data-hud='ring-warning']", 'background')).toBe('none');
  });

  it('hides the warning while it is not visible', () => {
    expect(value("[data-hud='ring-warning'][data-visible='false']", 'display')).toBe('none');
  });
});

describe('shield and silence (hud.css)', () => {
  const { rules } = load(SHEETS[0] as Sheet);

  function value(selectorPart: string, property: string): string | undefined {
    return rules
      .find((rule) => rule.selector.includes(selectorPart))
      ?.declarations.find((d) => d.property === property)?.value;
  }

  it('draws the shield segment in the HUD text colour, so it adds no colour', () => {
    expect(value("[data-part='shield-fill']", 'background')).toBe('var(--hud-text)');
  });

  it('draws the counter pips in the HUD text colour, so they add no colour', () => {
    expect(value("[data-part='pips'] [data-pip]", 'background')).toBe('var(--hud-text)');
    // An empty slot is the same colour, dimmed; a filled one is the text colour at full.
    expect(value("[data-part='pips'] [data-pip]", 'opacity')).toBe('0.3');
    expect(value("[data-part='pips'] [data-pip][data-filled='true']", 'opacity')).toBe('1');
    expect(value("[data-part='pips'][data-visible='false']", 'display')).toBe('none');
  });

  it('draws the silenced slots dim with the enemy colour border', () => {
    expect(value("[data-slot][data-silenced='true']", 'border-color')).toBe('var(--hud-enemy)');
    expect(value("[data-slot][data-silenced='true']", 'opacity')).toBe('0.35');
  });

  it('places the silenced rule after every other slot rule, so it wins by source order', () => {
    const slotRules = rules.filter((rule) => rule.selector.includes('[data-slot'));
    const silenced = slotRules.findIndex((rule) => rule.selector.includes("[data-silenced='true']"));
    expect(silenced).toBeGreaterThanOrEqual(0);
    expect(silenced).toBe(slotRules.length - 1);
  });

  it('hides the segment while it shows no absorb', () => {
    expect(value("[data-part='shield'][data-visible='false']", 'display')).toBe('none');
  });
});

describe('ability names and tooltips (hud.css)', () => {
  const { rules } = load(SHEETS[0] as Sheet);

  function value(selector: string, property: string): string | undefined {
    return rules.find((rule) => rule.selector === selector)?.declarations.find((d) => d.property === property)?.value;
  }

  it('cuts a long name with an ellipsis on one line, so the row of boxes keeps its width', () => {
    const name = "#hud [data-part='ability-name']";
    expect(value(name, 'white-space')).toBe('nowrap');
    expect(value(name, 'overflow')).toBe('hidden');
    expect(value(name, 'text-overflow')).toBe('ellipsis');
  });

  it('draws a tooltip on a panel and hides it until it is visible', () => {
    expect(value("#hud [data-tooltip]", 'background')).toBe('var(--hud-panel)');
    expect(value("#hud [data-tooltip][data-visible='false']", 'display')).toBe('none');
  });

  it('draws the EX line in the energy colour, so the tooltip adds no colour', () => {
    expect(value("#hud [data-tooltip] [data-part='tip-ex']", 'color')).toBe('var(--hud-energy)');
  });
});

describe('ability glyphs (hud.css)', () => {
  const { rules } = load(SHEETS[0] as Sheet);

  function value(selector: string, property: string): string | undefined {
    return rules.find((rule) => rule.selector === selector)?.declarations.find((d) => d.property === property)?.value;
  }
  const svg = '#hud svg[data-glyph]';

  it('strokes every glyph in the HUD text colour and fills only the solid elements, so they add no colour', () => {
    expect(value(svg, 'stroke')).toBe('var(--hud-text)');
    expect(value(svg, 'fill')).toBe('none');
    expect(value(`${svg} [data-fill='solid']`, 'fill')).toBe('var(--hud-text)');
  });

  it('sizes the svg from --hud-u and takes no pointer', () => {
    expect(value(svg, 'width')).toMatch(/^calc\(var\(--hud-u\) \* [\d.]+\)$/);
    expect(value(svg, 'height')).toBe(value(svg, 'width'));
    expect(value(svg, 'pointer-events')).toBe('none');
  });
});

describe('the ability box (hud.css)', () => {
  const { rules } = load(SHEETS[0] as Sheet);

  function value(selector: string, property: string): string | undefined {
    return rules.find((rule) => rule.selector === selector)?.declarations.find((d) => d.property === property)?.value;
  }
  const box = '#hud [data-slot]';
  const units = (text: string | undefined): number => Number(/^calc\(var\(--hud-u\) \* ([\d.]+)\)$/.exec(text ?? '')?.[1]);

  it('makes the box and its cell 6.5 units wide, the glyph 4 units, so a name has room', () => {
    expect(units(value(box, 'width'))).toBe(6.5);
    expect(units(value("#hud [data-part='cell']", 'width'))).toBe(6.5);
    expect(units(value('#hud svg[data-glyph]', 'width'))).toBe(4);
  });

  it('draws the names small enough for the longest of them, 14 characters, in 6.5 units', () => {
    // 14 characters at an average 0.52 of the font size (the design's estimate, measured by the e2e).
    expect(units(value("#hud [data-part='ability-name']", 'font-size')) * 14 * 0.52).toBeLessThan(6.5 - 2 * 0.15);
  });

  it('draws the EX pip in the HUD text colour on a border of its own, so it adds no colour', () => {
    const pip = "#hud [data-part='ex']";
    expect(value(pip, 'color')).toBe('var(--hud-text)');
    expect(value(pip, 'border')).toMatch(/solid var\(--hud-text\)$/);
  });

  it('keeps the key label inside the box, cut by an ellipsis rather than over the glyph', () => {
    const key = "#hud [data-part='key']";
    expect(value(key, 'overflow')).toBe('hidden');
    expect(value(key, 'text-overflow')).toBe('ellipsis');
    expect(units(value(key, 'max-width'))).toBeGreaterThan(0);
  });
});

describe('scoreboard (hud.css)', () => {
  const { rules } = load(SHEETS[0] as Sheet);

  function value(selector: string, property: string): string | undefined {
    return rules.find((rule) => rule.selector === selector)?.declarations.find((d) => d.property === property)?.value;
  }

  it('is not displayed while hidden', () => {
    expect(value("#hud [data-hud='scoreboard'][data-visible='false']", 'display')).toBe('none');
  });

  it('draws above the result panel, which comes later in the page', () => {
    expect(value("#hud [data-hud='scoreboard']", 'z-index')).toBe('1');
  });
});

describe('pointer events', () => {
  it('reach the menu panel only while it is visible', () => {
    const { rules } = load(SHEETS[2] as Sheet);
    const root = rules.find((rule) => rule.selector === '#menu');
    expect(root?.declarations.find((d) => d.property === 'pointer-events')?.value).toBe('none');
    const taking = rules.filter((rule) => rule.declarations.some((d) => d.property === 'pointer-events' && d.value !== 'none'));
    expect(taking.map((rule) => rule.selector)).toEqual(["#menu [data-menu='panel'][data-visible='true']"]);
    expect(taking[0]?.declarations.find((d) => d.property === 'pointer-events')?.value).toBe('auto');
  });

  it('never reach the HUD, so a right click still reaches the canvas', () => {
    const { rules } = load(SHEETS[0] as Sheet);
    const hud = rules.find((rule) => rule.selector === '#hud');
    expect(hud?.declarations.find((d) => d.property === 'pointer-events')?.value).toBe('none');
    for (const rule of rules) {
      for (const { property, value } of rule.declarations) {
        if (property === 'pointer-events') expect(value, rule.selector).toBe('none');
      }
    }
  });

  it('reach the result panel only while it is visible', () => {
    const { rules } = load(SHEETS[1] as Sheet);
    const root = rules.find((rule) => rule.selector === '#result');
    expect(root?.declarations.find((d) => d.property === 'pointer-events')?.value).toBe('none');
    const taking = rules.filter((rule) => rule.declarations.some((d) => d.property === 'pointer-events' && d.value !== 'none'));
    expect(taking.map((rule) => rule.selector)).toEqual(["#result [data-result='panel'][data-visible='true']"]);
    expect(taking[0]?.declarations.find((d) => d.property === 'pointer-events')?.value).toBe('auto');
  });

  it('reach the lobby panel only', () => {
    const { rules } = load(SHEETS[4] as Sheet);
    const root = rules.find((rule) => rule.selector === '#lobby');
    expect(root?.declarations.find((d) => d.property === 'pointer-events')?.value).toBe('none');
    const taking = rules.filter((rule) => rule.declarations.some((d) => d.property === 'pointer-events' && d.value !== 'none'));
    expect(taking.map((rule) => rule.selector)).toEqual(["#lobby [data-lobby='panel']"]);
  });

  it('reach the select panel only while it is visible', () => {
    const { rules } = load(SHEETS[3] as Sheet);
    const root = rules.find((rule) => rule.selector === '#select');
    expect(root?.declarations.find((d) => d.property === 'pointer-events')?.value).toBe('none');
    const taking = rules.filter((rule) => rule.declarations.some((d) => d.property === 'pointer-events' && d.value !== 'none'));
    expect(taking.map((rule) => rule.selector)).toEqual(["#select [data-select='panel'][data-visible='true']"]);
    expect(taking[0]?.declarations.find((d) => d.property === 'pointer-events')?.value).toBe('auto');
  });
});
