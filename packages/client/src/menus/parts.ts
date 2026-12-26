// The parts of the drawing that more than one screen uses: the graduated ring with its orb, the disc and the buttons.
// `ringPaths` is pure, so the unit tests run without a DOM; the rest builds elements.
import { make } from '../hud-dom';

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

function svg<K extends keyof SVGElementTagNameMap>(parent: Element, tag: K, attributes: Record<string, string>): SVGElementTagNameMap[K] {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  parent.appendChild(element);
  return element;
}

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

export function addDisc(stage: HTMLElement, x: number, y: number, radius: number): HTMLElement {
  const disc = make(stage, 'div', { class: 'disc' });
  disc.style.left = `${x - radius}px`;
  disc.style.top = `${y - radius}px`;
  disc.style.width = disc.style.height = `${2 * radius}px`;
  return disc;
}

/** `go`: the one filled button for the next step. `line`: the others. */
export function addButton(parent: HTMLElement, action: string, text: string, look: 'go' | 'line'): HTMLButtonElement {
  return make(parent, 'button', { type: 'button', class: look, 'data-action': action }, text) as HTMLButtonElement;
}
