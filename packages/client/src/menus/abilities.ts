// All seven abilities of a champion in a fixed list, the open one explained below it. No row ever moves.
// `slotKey`, `needs` and `reading` are pure, so the unit tests run without a DOM.
import { SLOTS, type KitDef, type Slot } from '@claudeline/sim';
import type { AbilityStatRow } from '../ability-stats';
import { keyLabel, type Bindings } from '../bindings';
import { buildGlyphSvg } from '../glyph-svg';
import { make } from '../hud-dom';
import { kitPanelLines, type KitPanelLine } from '../kit-panel';
import { addButton, addCross } from './parts';

/** What a slot's key is called: `Left click`, `Right click`, or the key the player bound (`keyLabel`). */
export function slotKey(slot: Slot, bindings: Bindings): string {
  if (slot === 'M1') return 'Left click';
  if (slot === 'M2') return 'Right click';
  return keyLabel(bindings[slot]);
}

const valueOf = (rows: readonly AbilityStatRow[], label: string) => rows.find((row) => row.label === label)?.value;

/** `100 energy, 10 s cooldown.` from the rows of `abilityStats`, with no-break spaces inside each part. */
export function needs(rows: readonly AbilityStatRow[]): string {
  const energy = valueOf(rows, 'Energy cost');
  const whole = (part: string) => part.replaceAll(' ', '\u00a0');
  return `${energy ? `${whole(`${energy} energy`)}, ` : ''}${whole(`${valueOf(rows, 'Cooldown')} cooldown`)}.`;
}

/** The ring the champion stands in, which points at the open row of the list. */
export const RING = { x: 634, y: 318, radius: 238 } as const;
/** Where the list beside the ring starts. */
export const LIST_TOP = 218;
const CAPTION = 32;
const ROW = 27;

/** Where the ring points for a row of the list: the needle's angle, and the point of the ring where the line to the row starts. */
export function reading(index: number): { degrees: number; x: number; y: number } {
  const y = LIST_TOP + CAPTION + ROW * (index + 0.5);
  const down = y - RING.y;
  return { degrees: 90 + (Math.asin(down / RING.radius) * 180) / Math.PI, x: RING.x + Math.sqrt(RING.radius ** 2 - down ** 2), y };
}

export interface AbilityList {
  /** Shows this champion with these keys. The open row stays the open one. */
  update(champion: string, bindings: Bindings): void;
}

export function addAbilities(
  stage: HTMLElement,
  options: {
    kits: readonly KitDef[];
    top: number;
    wide?: boolean;
    /** Runs with the row that opens. */
    opened?(index: number): void;
    numbers(): void;
  },
): AbilityList {
  const root = make(stage, 'div', { class: `abs abil${options.wide ? ' wide' : ''}` });
  root.style.top = `${options.top}px`;
  const caption = make(root, 'p', { class: 'cap' });
  make(caption, 'span', {}, 'Abilities');
  addButton(caption, 'numbers', 'All numbers', 'link').addEventListener('click', () => options.numbers());
  const list = make(root, 'div', { class: 'rows', role: 'group', 'aria-label': 'Abilities', 'data-group': '' });
  const open = make(root, 'div', { class: 'open', 'aria-live': 'polite' });
  const about = make(open, 'p', {});
  const text = make(about, 'span', {});
  about.append(' ');
  const cost = make(about, 'b', {});
  const ex = make(open, 'div', { class: 'ex' });
  addCross(ex);
  const meta = make(ex, 'p', { class: 'meta' });
  const exKey = make(meta, 'b', {});
  const exEnergy = make(meta, 'span', {});
  const exText = make(ex, 'p', {});

  let lines: KitPanelLine[] = [];
  let key: (slot: Slot) => string = (slot) => slot;
  let current = 0;

  const rows = SLOTS.map((slot, index) => {
    const button = make(list, 'button', { type: 'button', 'data-ab': String(index) }) as HTMLButtonElement;
    const row = { button, glyph: make(button, 'i', {}), name: make(button, 'span', {}), key: make(button, 'b', {}) };
    const choose = () => {
      if (index === current) return;
      current = index;
      show();
      options.opened?.(index);
    };
    for (const event of ['pointerenter', 'focus', 'click']) button.addEventListener(event, choose);
    return row;
  });

  function show(): void {
    for (const [index, { button }] of rows.entries()) {
      button.setAttribute('aria-pressed', String(index === current));
      button.tabIndex = index === current ? 0 : -1;
    }
    const slot = SLOTS[current]!;
    const base = lines.find((line) => line.slot === slot && !line.ex);
    const strong = lines.find((line) => line.slot === slot && line.ex);
    text.textContent = base?.text ?? '';
    cost.textContent = base ? needs(base.rows) : '';
    ex.hidden = !strong;
    if (!strong) return;
    exKey.textContent = `Shift + ${key(slot)}`;
    exEnergy.textContent = `${valueOf(strong.rows, 'Energy cost') ?? ''} energy`;
    exText.textContent = strong.text;
  }

  show();
  options.opened?.(current);

  return {
    update(champion, bindings) {
      lines = kitPanelLines(champion, options.kits);
      key = (slot) => slotKey(slot, bindings);
      for (const [index, row] of rows.entries()) {
        const slot = SLOTS[index]!;
        const line = lines.find((candidate) => candidate.slot === slot && !candidate.ex);
        row.glyph.replaceChildren();
        if (line?.glyph) buildGlyphSvg(row.glyph, line.glyph);
        row.name.textContent = line?.name ?? '';
        row.key.textContent = key(slot);
      }
      show();
    },
  };
}
