import type { GlyphBadge, GlyphPieces, GlyphPrimary } from './ability-glyphs';

// The drawing of an ability's icon (spec 2026-12-07-aim-preview-and-icons-design.md, section 10,
// option A). `ability-glyphs.ts` names the pieces; this module turns the names into SVG in two parts.
// The pure part, `glyphSvg`, is the attribute text of every element: no DOM, so the unit tests run in
// the node environment. The DOM part, `buildGlyphSvg`, makes the elements from that text.
//
// The drawings hold geometry only. Colour and stroke come from the CSS of the surface the svg sits in:
// the `#hud svg[data-glyph]` rules of hud.css (the HUD text colour), and the glyph rules of menus/base.css
// and lobby.css (the colour of the kit panel line). No element here carries a colour, a style or a size
// in pixels.
// An element with `data-fill="solid"` is filled in that colour, every other element is an outline.

/** The view box: a 24 by 24 grid. The primary glyph sits left of centre, the badges in the right column. */
const VIEW_BOX = '0 0 24 24';
/** The centre of the primary glyph. It spans x 2 to 18 and y 4 to 20. */
const CX = 10;
const CY = 12;
/** The centres of the two badges, which are drawn within 3 of the centre; the right column is x 17 to 23. */
const BADGE_X = 20;
const BADGE_Y: readonly [number, number] = [5, 19];

/** The elements the drawings use. */
export type GlyphTag = 'circle' | 'line' | 'path' | 'polygon';

/** One SVG element: its name and its attributes as text. Every value is a number list, a path or a keyword. */
export interface GlyphElement {
  tag: GlyphTag;
  attributes: Record<string, string>;
}

/** The elements of one glyph piece: `name` is the piece's name in `ability-glyphs.ts`. */
export interface GlyphPart {
  name: string;
  elements: GlyphElement[];
}

/** An icon as attribute text: the view box, the primary glyph and the badges in their places. */
export interface GlyphSvg {
  viewBox: string;
  primary: GlyphPart;
  badges: GlyphPart[];
}

/** A number as attribute text: two decimals at most, never `NaN` or `Infinity`. */
function n(value: number): string {
  if (!Number.isFinite(value)) throw new Error(`a glyph coordinate is not finite: ${String(value)}`);
  return String(Math.round(value * 100) / 100);
}

function circle(cx: number, cy: number, r: number, solid = false): GlyphElement {
  const attributes: Record<string, string> = { cx: n(cx), cy: n(cy), r: n(r) };
  if (solid) attributes['data-fill'] = 'solid';
  return { tag: 'circle', attributes };
}

function line(x1: number, y1: number, x2: number, y2: number): GlyphElement {
  return { tag: 'line', attributes: { x1: n(x1), y1: n(y1), x2: n(x2), y2: n(y2) } };
}

/** A path from commands and numbers: `'M', 3, 12, 'L', 9, 5` is `M 3 12 L 9 5`. */
function path(...tokens: (string | number)[]): GlyphElement {
  return { tag: 'path', attributes: { d: tokens.map((token) => (typeof token === 'number' ? n(token) : token)).join(' ') } };
}

function polygon(points: readonly number[], solid = false): GlyphElement {
  const attributes: Record<string, string> = { points: points.map(n).join(' ') };
  if (solid) attributes['data-fill'] = 'solid';
  return { tag: 'polygon', attributes };
}

/** The elements of each primary glyph, in a `Record` so a name added to `GlyphPrimary` fails the compile. */
const PRIMARY: Readonly<Record<GlyphPrimary, () => GlyphElement[]>> = {
  // A projectile: its trail and its head.
  bolt: () => [line(2, CY, 12, CY), circle(15, CY, 3, true)],
  // An area centred on the caster.
  ring: () => [circle(CX, CY, 8), circle(CX, CY, 1.5, true)],
  // An area ahead of the caster: her mark, then the circle.
  circleAhead: () => [circle(3.5, CY, 1.5, true), circle(12, CY, 6)],
  // An area at the aim: a circle with a cross.
  circleAim: () => [circle(CX, CY, 7), line(CX, 8, CX, 16), line(6, CY, 14, CY)],
  // A melee arc: 30 degrees either side of straight ahead, from the apex at x 3.
  wedge: () => [path('M', 3, CY, 'L', 15.12, 5, 'A', 14, 14, 0, 0, 1, 15.12, 19, 'Z')],
  // A dash: the line and the arrow head.
  dash: () => [line(2, CY, 17, CY), path('M', 11, 6, 'L', 17, CY, 'L', 11, 18)],
  // A teleport: the mark left behind and the mark arrived at.
  teleport: () => [circle(5, CY, 3), circle(15, CY, 3, true), line(8.5, CY, 11.5, CY)],
  // A shield on the caster.
  shield: () => [polygon([CX, 4, 17, 7, 17, 13, CX, 20, 3, 13, 3, 7])],
  // A status on the caster: a diamond with her mark in it.
  status: () => [polygon([CX, 4, 17, CY, CX, 20, 3, CY]), circle(CX, CY, 1.5, true)],
  // A heal on the caster: a cross.
  heal: () => [line(CX, 5, CX, 19), line(3, CY, 17, CY)],
  // The spend of the on-hit counter: pips, the last one spent.
  counter: () => [circle(4, CY, 2.2), circle(CX, CY, 2.2), circle(16, CY, 2.2, true)],
};

/** The elements of each badge around the centre `(x, y)`, in a `Record` so a new name fails the compile. */
const BADGE: Readonly<Record<GlyphBadge, (x: number, y: number) => GlyphElement[]>> = {
  // The projectile passes through: a line through a small circle.
  pierce: (x, y) => [circle(x, y, 1.5), line(x - 3, y, x + 3, y)],
  // An area is left where it ends: a circle with a dot.
  endArea: (x, y) => [circle(x, y, 3), circle(x, y, 0.8, true)],
  // It lands on the caster's team too: two figures.
  allies: (x, y) => [circle(x - 1.6, y, 1.4, true), circle(x + 1.6, y, 1.4, true)],
  // Stun, root or silence: a cross.
  control: (x, y) => [line(x - 2.5, y - 2.5, x + 2.5, y + 2.5), line(x - 2.5, y + 2.5, x + 2.5, y - 2.5)],
  // A slow: a chevron down.
  slow: (x, y) => [path('M', x - 3, y - 1.5, 'L', x, y + 1.5, 'L', x + 3, y - 1.5)],
  // A haste: a chevron up.
  haste: (x, y) => [path('M', x - 3, y + 1.5, 'L', x, y - 1.5, 'L', x + 3, y + 1.5)],
  // Invulnerable: a filled disc.
  invulnerable: (x, y) => [circle(x, y, 3, true)],
  // Damage over time: a triangle pointing down.
  dot: (x, y) => [polygon([x - 2.5, y - 2, x + 2.5, y - 2, x, y + 3], true)],
  // Healing over time: a triangle pointing up.
  hot: (x, y) => [polygon([x - 2.5, y + 2, x + 2.5, y + 2, x, y - 3], true)],
  // A wound: one slash.
  wound: (x, y) => [line(x - 3, y + 3, x + 3, y - 3)],
};

/** Every primary glyph, in the order of the table above. */
export const GLYPH_PRIMARIES = Object.keys(PRIMARY) as readonly GlyphPrimary[];
/** Every badge, in the order of the table above. */
export const GLYPH_BADGES = Object.keys(BADGE) as readonly GlyphBadge[];

/**
 * The SVG of an icon as attribute text, read from the pieces `abilityGlyph` returns: the view box, the
 * primary glyph and each badge, the first at the top of the right column and the second under it.
 * More than two badges are an error of the caller: it throws, and draws none of them (`abilityGlyph`
 * returns at most two).
 *
 * Returns new objects on every call and holds no state. Call it when an icon is built, never in a frame.
 */
export function glyphSvg(pieces: GlyphPieces): GlyphSvg {
  if (pieces.badges.length > BADGE_Y.length) {
    throw new Error(`a glyph has at most ${BADGE_Y.length} badges, got ${pieces.badges.length}`);
  }
  return {
    viewBox: VIEW_BOX,
    primary: { name: pieces.primary, elements: PRIMARY[pieces.primary]() },
    badges: pieces.badges.map((badge, i) => ({
      name: badge,
      elements: BADGE[badge](BADGE_X, BADGE_Y[i] as number),
    })),
  };
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function makeSvg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attributes: Readonly<Record<string, string>>,
): SVGElementTagNameMap[K] {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
}

/**
 * Builds the `<svg>` of an icon under `parent` and returns it. The svg carries `data-glyph` (the primary
 * glyph's name) and no size: the CSS of the surface it sits in (hud.css, menus/base.css or lobby.css) gives it a
 * size and the text colour for stroke and fill. Each piece is a `<g>` with `data-primary` or `data-badge`.
 *
 * For startup code (`buildHud` and `buildKitPanel`), once per icon and never in a frame: it allocates
 * every element. It makes the elements with `document.createElementNS` and sets attributes, never
 * `innerHTML`.
 */
export function buildGlyphSvg(parent: Element, pieces: GlyphPieces): SVGSVGElement {
  const spec = glyphSvg(pieces);
  const svg = makeSvg('svg', {
    viewBox: spec.viewBox,
    'data-glyph': spec.primary.name,
    'aria-hidden': 'true',
    focusable: 'false',
  });
  const parts: [string, GlyphPart][] = [['data-primary', spec.primary], ...spec.badges.map((badge): [string, GlyphPart] => ['data-badge', badge])];
  for (const [attribute, part] of parts) {
    const group = makeSvg('g', { [attribute]: part.name });
    for (const element of part.elements) group.appendChild(makeSvg(element.tag, element.attributes));
    svg.appendChild(group);
  }
  parent.appendChild(svg);
  return svg;
}
