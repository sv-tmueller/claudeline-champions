import { describe, expect, it } from 'vitest';
import { SLOTS } from '@claudeline/sim';
import type { KitDef } from '@claudeline/sim';
import brimwickJson from '../../../data/kits/brimwick.json';
import durnhalJson from '../../../data/kits/durnhal.json';
import hargrimJson from '../../../data/kits/hargrim.json';
import lumethJson from '../../../data/kits/lumeth.json';
import ondrelJson from '../../../data/kits/ondrel.json';
import quillonJson from '../../../data/kits/quillon.json';
import skerrowJson from '../../../data/kits/skerrow.json';
import wrennaJson from '../../../data/kits/wrenna.json';
import ysmeerJson from '../../../data/kits/ysmeer.json';
import { abilityGlyph } from './ability-glyphs';
import type { GlyphBadge, GlyphPieces, GlyphPrimary } from './ability-glyphs';
import { GLYPH_BADGES, GLYPH_PRIMARIES, glyphSvg } from './glyph-svg';
import type { GlyphPart, GlyphSvg } from './glyph-svg';

const kitOf = (json: unknown): KitDef => json as KitDef;
const KITS: readonly KitDef[] = [
  kitOf(brimwickJson),
  kitOf(durnhalJson),
  kitOf(hargrimJson),
  kitOf(lumethJson),
  kitOf(ondrelJson),
  kitOf(quillonJson),
  kitOf(skerrowJson),
  kitOf(wrennaJson),
  kitOf(ysmeerJson),
];

// A Record keyed by the union, so a name added to `GlyphPrimary` or `GlyphBadge` fails the compile here
// until the table has a row, and the lists the builder exports must be exactly these names.
const PRIMARY_NAMES: Record<GlyphPrimary, true> = {
  bolt: true,
  ring: true,
  circleAhead: true,
  circleAim: true,
  wedge: true,
  dash: true,
  teleport: true,
  shield: true,
  status: true,
  heal: true,
  counter: true,
};
const BADGE_NAMES: Record<GlyphBadge, true> = {
  pierce: true,
  endArea: true,
  allies: true,
  control: true,
  slow: true,
  haste: true,
  invulnerable: true,
  dot: true,
  hot: true,
  wound: true,
};
const PRIMARIES = Object.keys(PRIMARY_NAMES) as GlyphPrimary[];
const BADGES = Object.keys(BADGE_NAMES) as GlyphBadge[];

const TAGS = new Set(['circle', 'line', 'path', 'polygon']);
// Geometry only: a colour or a style would bypass the HUD palette rule of hud-palette.test.ts.
const ATTRIBUTES = new Set(['cx', 'cy', 'r', 'x1', 'y1', 'x2', 'y2', 'd', 'points', 'data-fill']);
const KEYWORDS = new Set(['solid']);
const PATH_COMMANDS = new Set(['M', 'L', 'A', 'Z']);

/** The tokens of an attribute value that are neither a finite number nor a known keyword or path command. */
function badTokens(value: string): string[] {
  return value
    .split(/[\s,]+/)
    .filter((token) => token !== '')
    .filter((token) => !(Number.isFinite(Number(token)) || KEYWORDS.has(token) || PATH_COMMANDS.has(token)));
}

function partsOf(svg: GlyphSvg): GlyphPart[] {
  return [svg.primary, ...svg.badges];
}

function expectClean(svg: GlyphSvg, label: string): void {
  expect(svg.viewBox, label).toBe('0 0 24 24');
  for (const part of partsOf(svg)) {
    expect(part.elements.length, `${label} ${part.name} has an element`).toBeGreaterThanOrEqual(1);
    for (const element of part.elements) {
      expect(TAGS.has(element.tag), `${label} ${part.name} <${element.tag}>`).toBe(true);
      expect(Object.keys(element.attributes).length, `${label} ${part.name} <${element.tag}> has attributes`).toBeGreaterThanOrEqual(1);
      for (const [name, value] of Object.entries(element.attributes)) {
        const at = `${label} ${part.name} <${element.tag} ${name}="${value}">`;
        expect(ATTRIBUTES.has(name), at).toBe(true);
        expect(typeof value, at).toBe('string');
        expect(value, at).not.toMatch(/NaN|undefined|Infinity|null/);
        expect(value.trim(), at).not.toBe('');
        expect(badTokens(value), at).toEqual([]);
      }
    }
  }
}

describe('glyphSvg', () => {
  it('lists exactly the primary glyphs and badges of ability-glyphs.ts', () => {
    expect([...GLYPH_PRIMARIES].sort()).toEqual([...PRIMARIES].sort());
    expect([...GLYPH_BADGES].sort()).toEqual([...BADGES].sort());
    expect(PRIMARIES).toHaveLength(11);
    expect(BADGES).toHaveLength(10);
  });

  it.each(PRIMARIES)('draws the primary glyph %s with finite numbers and known keywords only', (primary) => {
    const svg = glyphSvg({ primary, badges: [] });
    expect(svg.primary.name).toBe(primary);
    expect(svg.badges).toEqual([]);
    expectClean(svg, primary);
  });

  it.each(BADGES)('draws the badge %s with finite numbers and known keywords only, in both places', (badge) => {
    const first = glyphSvg({ primary: 'bolt', badges: [badge] });
    expect(first.badges.map((part) => part.name)).toEqual([badge]);
    expectClean(first, badge);
    const second = glyphSvg({ primary: 'bolt', badges: ['pierce', badge] });
    expect(second.badges.map((part) => part.name)).toEqual(['pierce', badge]);
    expectClean(second, `${badge} second`);
  });

  it('puts the second badge somewhere other than the first, so the two never overlap', () => {
    for (const badge of BADGES) {
      const first = glyphSvg({ primary: 'bolt', badges: [badge] }).badges[0];
      const second = glyphSvg({ primary: 'bolt', badges: ['pierce', badge] }).badges[1];
      expect(second?.elements, badge).not.toEqual(first?.elements);
    }
  });

  it('throws for a third badge, as its doc comment says, and draws two without error', () => {
    expect(() => glyphSvg({ primary: 'bolt', badges: ['pierce', 'endArea', 'allies'] })).toThrow(/at most 2 badges/);
    expect(glyphSvg({ primary: 'bolt', badges: ['pierce', 'endArea'] }).badges.map((badge) => badge.name)).toEqual([
      'pierce',
      'endArea',
    ]);
  });

  it('draws every primary glyph differently from every other', () => {
    const drawn = PRIMARIES.map((primary) => JSON.stringify(glyphSvg({ primary, badges: [] }).primary.elements));
    expect(new Set(drawn).size).toBe(PRIMARIES.length);
  });

  it('draws every badge differently from every other', () => {
    const drawn = BADGES.map((badge) => JSON.stringify(glyphSvg({ primary: 'bolt', badges: [badge] }).badges[0]?.elements));
    expect(new Set(drawn).size).toBe(BADGES.length);
  });

  it('draws the same pieces as the same text, in fresh objects each time', () => {
    const pieces: GlyphPieces = { primary: 'wedge', badges: ['endArea', 'slow'] };
    const a = glyphSvg(pieces);
    const b = glyphSvg(pieces);
    expect(a).toEqual(b);
    expect(a).not.toBe(b);
    const first = a.primary.elements[0];
    if (first === undefined) throw new Error('no element');
    first.attributes['cx'] = 'changed';
    expect(glyphSvg(pieces)).toEqual(b);
  });

  it('draws the 63 slots and the 18 EX variants of the nine kits', () => {
    let slots = 0;
    let exVariants = 0;
    for (const kit of KITS) {
      for (const slot of SLOTS) {
        const spec = kit.slots[slot];
        slots++;
        const label = `${kit.id}.${slot}`;
        const pieces = abilityGlyph(spec);
        const svg = glyphSvg(pieces);
        expect(svg.primary.name, label).toBe(pieces.primary);
        expect(svg.badges.map((part) => part.name), label).toEqual(pieces.badges);
        expectClean(svg, label);
        if (spec.ex === undefined) continue;
        exVariants++;
        expectClean(glyphSvg(abilityGlyph(spec.ex)), `${label}.ex`);
      }
    }
    expect(slots).toBe(63);
    expect(exVariants).toBe(18);
  });
});
