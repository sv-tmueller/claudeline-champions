import { EX_ENERGY_COST } from '@claudeline/sim';
import type { KitDef, Slot } from '@claudeline/sim';
import { abilityStats, type AbilityStatRow } from './ability-stats';
import { kitPanelLines } from './kit-panel';

/** The EX line of a tooltip: the key that casts it, what it costs and what it changes. */
export interface TooltipEx {
  /** `Shift + <key label>`. */
  key: string;
  /** `<EX_ENERGY_COST> energy`. */
  cost: string;
  text: string;
}

/** What the tooltip of one HUD box shows. */
export interface TooltipModel {
  slot: Slot;
  /** The key label the tooltip starts with (`M1`, `SPACE`); `Hud.writeKeys` rewrites it on a rebind. */
  key: string;
  name: string;
  text: string;
  /** The rows of `abilityStats` for the base ability. */
  rows: AbilityStatRow[];
  /** Null for a slot the kit has no EX variant on. */
  ex: TooltipEx | null;
}

/** The part of a box the tooltips read: its rectangle in CSS pixels. `HTMLElement` satisfies it. */
export interface BoxSource {
  getBoundingClientRect(): { left: number; top: number; right: number; bottom: number };
}

/** The part of a tooltip element the hover writes. `HTMLElement` satisfies it, and so does a fake. */
export interface TooltipElement {
  setAttribute(name: string, value: string): void;
}

const TRUE = 'true';
const FALSE = 'false';

/**
 * The hover of the HUD boxes. The HUD takes no pointer events, so a click over a box still reaches the
 * canvas; the hover is a hit test of the pointer the input core tracks against the rectangles of the
 * boxes instead. `measure` reads the rectangles, at build and on a resize; `update` reads none, it
 * compares numbers and, only when the hovered box changes, writes `data-visible` on two tooltips. A
 * resting pointer is the same object as at the last update, so a steady frame stops at one compare.
 * Nothing in `update` or `hide` allocates.
 */
export class HudTooltips {
  private readonly lefts: number[];
  private readonly tops: number[];
  private readonly rights: number[];
  private readonly bottoms: number[];
  private current = -1;
  // The pointer object of the last update. A move makes a new object, a rest keeps it.
  private last: object | null = null;

  constructor(
    private readonly boxes: readonly BoxSource[],
    private readonly tips: readonly TooltipElement[],
  ) {
    this.lefts = boxes.map(() => 0);
    this.tops = boxes.map(() => 0);
    this.rights = boxes.map(() => 0);
    this.bottoms = boxes.map(() => 0);
  }

  /** The index of the tooltip shown, or -1. */
  get shown(): number {
    return this.current;
  }

  /** Reads the rectangle of every box. Call it at build and on a resize, never in a frame. */
  measure(): void {
    for (let i = 0; i < this.boxes.length; i++) {
      const rect = (this.boxes[i] as BoxSource).getBoundingClientRect();
      this.lefts[i] = rect.left;
      this.tops[i] = rect.top;
      this.rights[i] = rect.right;
      this.bottoms[i] = rect.bottom;
    }
    // The boxes moved under a pointer that did not.
    this.last = null;
  }

  /** Shows the tooltip of the box under `pointer`, and hides the one shown before if it is another. */
  update(pointer: { clientX: number; clientY: number } | null): void {
    if (pointer === this.last) return;
    this.last = pointer;
    let hit = -1;
    if (pointer !== null) {
      const x = pointer.clientX;
      const y = pointer.clientY;
      for (let i = 0; i < this.lefts.length; i++) {
        if (
          x >= (this.lefts[i] as number) &&
          x < (this.rights[i] as number) &&
          y >= (this.tops[i] as number) &&
          y < (this.bottoms[i] as number)
        ) {
          hit = i;
          break;
        }
      }
    }
    this.show(hit);
  }

  /**
   * Hides the tooltip shown, for the time the menu over the match is open: the frame does not run then, so
   * nothing would hide it. The next `update` shows it again for a pointer still over a box.
   */
  hide(): void {
    this.show(-1);
    this.last = null;
  }

  private show(index: number): void {
    if (index === this.current) return;
    if (this.current >= 0) (this.tips[this.current] as TooltipElement).setAttribute('data-visible', FALSE);
    if (index >= 0) (this.tips[index] as TooltipElement).setAttribute('data-visible', TRUE);
    this.current = index;
  }
}

/**
 * The seven tooltips of a champion, in the order of the HUD boxes, built once when the match starts:
 * the name, key and description of `kitPanelLines`, the rows of `abilityStats` and the EX line of
 * the two slots of the kit's `ex`. A champion with no kit in `kits`, or with no ability text, has
 * none, and its HUD shows no names. It allocates, so it never runs in a frame.
 */
export function tooltipModels(kits: readonly KitDef[], championId: string): TooltipModel[] {
  const kit = kits.find((candidate) => candidate.id === championId);
  if (kit === undefined) return [];
  const models: TooltipModel[] = [];
  for (const line of kitPanelLines(championId, kits)) {
    if (!line.ex) {
      models.push({
        slot: line.slot,
        key: line.key,
        name: line.name,
        text: line.text,
        rows: abilityStats(kit, line.slot, false),
        ex: null,
      });
      continue;
    }
    const model = models[models.length - 1];
    if (model === undefined || model.slot !== line.slot) continue;
    model.ex = { key: line.key, cost: `${EX_ENERGY_COST} energy`, text: line.text };
  }
  return models;
}
