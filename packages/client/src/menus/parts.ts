// The parts of the drawing that more than one screen uses: the graduated ring with its orb, the disc, the plinth, the
// buttons and the pictures of the champions.
// `ringPaths` is pure, so the unit tests run without a DOM; the rest builds elements.
import { make } from '../hud-dom';
import { CHAMPION_TEXTS } from './champion-texts';
import { championPicture, figureShape, place } from './pictures';

const SVG = 'http://www.w3.org/2000/svg';

/** The point at `degrees` clockwise from the top. */
function at(radius: number, degrees: number): string {
  const angle = ((degrees - 90) * Math.PI) / 180;
  return `${(radius * Math.cos(angle)).toFixed(2)} ${(radius * Math.sin(angle)).toFixed(2)}`;
}

function arc(radius: number, from: number, to: number): string {
  // An arc cannot end where it starts, so a whole circle is two halves.
  if (to - from >= 360) return arc(radius, from, from + 180) + arc(radius, from + 180, from + 360);
  return `M${at(radius, from)}A${radius} ${radius} 0 ${to - from > 180 ? 1 : 0} 1 ${at(radius, to)}`;
}

const spoke = (inner: number, outer: number, degrees: number) => `M${at(outer, degrees)}L${at(inner, degrees)}`;

/** The paths of one piece of the graduated ring, from..to in degrees clockwise from the top. 360 degrees or more close it. */
export function ringPaths(radius: number, from: number, to: number): { rim: string; edges: string; fine: string; mid: string; long: string; ends: string } {
  const whole = to - from >= 360;
  const marks = { fine: '', mid: '', long: '' };
  // On a closed ring the last degree is the first one again.
  for (let d = Math.ceil(from); whole ? d < from + 360 : d <= to; d++) {
    const [kind, length] = d % 10 === 0 ? (['long', 17] as const) : d % 5 === 0 ? (['mid', 12] as const) : (['fine', 7] as const);
    marks[kind] += spoke(radius - 4 - length, radius - 4, d);
  }
  return {
    rim: arc(radius, from, to),
    edges: arc(radius - 24, from, to) + arc(radius + 5, from, to),
    ...marks,
    ends: whole ? '' : spoke(radius - 24, radius + 5, from) + spoke(radius - 24, radius + 5, to),
  };
}

export function svg<K extends keyof SVGElementTagNameMap>(parent: Element, tag: K, attributes: Record<string, string>): SVGElementTagNameMap[K] {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  parent.appendChild(element);
  return element;
}

/** How far each figure stands from the middle of the plinth, so that it looks centred. */
export const NUDGE: Readonly<Record<string, number>> = { hargrim: 18, lumeth: -10, durnhal: -26, wrenna: 6 };

/** An svg square centred on (x, y) that reaches `reach` to every side. */
export function addLayer(stage: HTMLElement, x: number, y: number, reach: number): SVGSVGElement {
  const size = String(2 * reach);
  const layer = svg(stage, 'svg', { class: 'abs', width: size, height: size, viewBox: `${-reach} ${-reach} ${size} ${size}`, 'aria-hidden': 'true' });
  layer.style.left = `${x - reach}px`;
  layer.style.top = `${y - reach}px`;
  return layer;
}

export function addRing(layer: SVGSVGElement, radius: number, from: number, to: number): SVGGElement {
  const ring = svg(layer, 'g', { class: 'ring' });
  for (const [name, d] of Object.entries(ringPaths(radius, from, to))) svg(ring, 'path', { class: name, d });
  return ring;
}

export function addOrb(layer: SVGSVGElement, radius: number): void {
  const orb = svg(layer, 'g', { class: 'orb' });
  svg(orb, 'circle', { cx: '0', cy: String(-radius), r: '19' });
  svg(orb, 'path', { d: `M-10 ${-radius - 6}A12 12 0 0 1 -2 ${-radius - 12}` });
}

/** The needle of a ring, which a transform turns: at 0 degrees it points to the top. */
export function addNeedle(layer: SVGSVGElement, radius: number): SVGGElement {
  const needle = svg(layer, 'g', { class: 'needle' });
  svg(needle, 'path', { d: `M0 ${-(radius - 26)}L-3.4 -146L0 -134L3.4 -146Z` });
  svg(needle, 'path', { class: 'shaft', d: 'M0 -134L0 -92' });
  svg(needle, 'path', { d: `M0 ${-(radius + 9)}L-6 ${-(radius - 3)}L6 ${-(radius - 3)}Z` });
  return needle;
}

export function addDisc(stage: HTMLElement, x: number, y: number, radius: number): HTMLElement {
  const disc = make(stage, 'div', { class: 'disc' });
  disc.style.left = `${x - radius}px`;
  disc.style.top = `${y - radius}px`;
  disc.style.width = disc.style.height = `${2 * radius}px`;
  return disc;
}

/** `go`: the one filled button for the next step. `line`: the others. `quiet` and `link`: plain words. */
export function addButton(parent: HTMLElement, action: string, text: string, look: 'go' | 'line' | 'quiet' | 'link'): HTMLButtonElement {
  return make(parent, 'button', { type: 'button', class: look, 'data-action': action }, text) as HTMLButtonElement;
}

/** The stand a champion's feet are on: a flat drum with marks round its edge, its top centred on (x, y). */
export function addPlinth(stage: HTMLElement, x: number, y: number, radius = 150): void {
  const width = radius + 10;
  const plinth = svg(stage, 'svg', { class: 'abs plinth', width: String(2 * width), height: '72', viewBox: `${-width} -36 ${2 * width} 72`, 'aria-hidden': 'true' });
  plinth.style.left = `${x - width}px`;
  plinth.style.top = `${y - 36}px`;
  const ellipse = (name: string, cx: number, cy: number, rx: number, ry: number) =>
    svg(plinth, 'ellipse', { class: name, cx: String(cx), cy: String(cy), rx: String(rx), ry: String(ry) });
  ellipse('side', 0, 5, radius, 27);
  ellipse('top', 0, 0, radius, 27);
  ellipse('inner', 0, 0, radius - 14, 22.5);
  let marks = '';
  for (let i = 0; i < 72; i++) {
    const angle = (i * Math.PI) / 36;
    const inner = i % 6 ? 0.955 : 0.93;
    const point = (share: number) => `${(radius * share * Math.cos(angle)).toFixed(1)} ${(27 * share * Math.sin(angle)).toFixed(1)}`;
    marks += `M${point(1)}L${point(inner)}`;
  }
  svg(plinth, 'path', { class: 'marks', d: marks });
  ellipse('shadow', 4, 1, radius * 0.62, 13);
}

/** The two strokes in the corner of an EX form. */
export function addCross(parent: Element): void {
  const cross = svg(parent, 'svg', { width: '24', height: '24', viewBox: '0 0 24 24', 'aria-hidden': 'true' });
  svg(cross, 'path', { d: 'M6 4L14 12M12 2L20 10' });
}

/** A picture of the menus. One that cannot be loaded goes out of sight, or the browser would outline its box. */
export function addPicture(parent: HTMLElement, src: string): HTMLImageElement {
  const picture = make(parent, 'img', { alt: '', draggable: 'false' }) as HTMLImageElement;
  picture.addEventListener('error', () => {
    picture.style.visibility = 'hidden';
  });
  picture.src = src;
  return picture;
}

/** A champion's bust in a round frame of its own colour, `size` pixels across. */
export function addMedal(parent: HTMLElement, champion: string, size: number): HTMLElement {
  const medal = make(parent, 'span', { class: 'medal' });
  medal.style.setProperty('--d', `${size}px`);
  medal.style.setProperty('--own', CHAMPION_TEXTS[champion]?.colour ?? '');
  make(medal, 'i', {});
  addPicture(make(medal, 'span', {}), championPicture(champion, 'bust'));
  return medal;
}

/**
 * A champion, its feet at (x, y). `side` is the edge of the window it keeps to; the one on the right looks the other
 * way. Nothing waits for its picture.
 */
export function addFigure(
  stage: HTMLElement,
  champion: string,
  kind: 'stand' | 'action',
  x: number,
  y: number,
  scale: number,
  side?: 'left' | 'right',
): HTMLElement {
  const flipped = side === 'right';
  const figure = make(stage, 'div', { class: `abs figure${side ? ` ${side}` : ''}${flipped ? ' flip' : ''}` });
  const box = place(figureShape(champion, kind), x, y, scale, flipped);
  for (const [name, value] of Object.entries(box)) figure.style.setProperty(name, `${value}px`);
  addPicture(figure, championPicture(champion, kind));
  return figure;
}
