import { EX_ENERGY_COST, SLOTS } from '@claudeline/sim';
import type { Slot } from '@claudeline/sim';
import { abilityText } from './ability-text';
import { make } from './hud-dom';

/** One line of the kit panel: an ability, or the EX variant of one. */
export interface KitPanelLine {
  slot: Slot;
  /** True for the EX variant of `slot`. */
  ex: boolean;
  /** The key label as the HUD boxes show it (`M1`, `SPACE`), or `Shift + <label>` for an EX variant. */
  key: string;
  /** The name of the ability, and `<name> EX` for its EX variant. */
  name: string;
  text: string;
  /** What an EX variant costs, `<EX_ENERGY_COST> energy`; null for a base ability. */
  cost: string | null;
}

/**
 * The lines of a champion's kit panel, in the order of the HUD boxes, each EX variant right under its
 * base ability. The text is `ability-text.ts` and the cost is the sim's `EX_ENERGY_COST`, so the
 * panel holds no number of its own. An id the table does not know has no lines.
 */
export function kitPanelLines(championId: string): KitPanelLine[] {
  const entry = abilityText(championId);
  if (!entry) return [];
  const lines: KitPanelLine[] = [];
  for (const slot of SLOTS) {
    const ability = entry.slots[slot];
    lines.push({ slot, ex: false, key: slot, name: ability.name, text: ability.text, cost: null });
    const exText = entry.ex[slot];
    if (exText !== undefined) {
      lines.push({
        slot,
        ex: true,
        key: `Shift + ${slot}`,
        name: `${ability.name} EX`,
        text: exText,
        cost: `${EX_ENERGY_COST} energy`,
      });
    }
  }
  return lines;
}

/**
 * Builds the kit panel of a champion under `root`, once per call: the caller empties `root` first to
 * rewrite it. It is `data-part="kit-panel"` with `data-kit` the champion id (not `data-champion`,
 * which the entries of the champion row own), and one `data-part="ability"` per line with
 * `data-slot` and `data-ex`, holding the `key` and a `body` with the `name`, for an EX variant the
 * `cost`, and the `text`. There is no title: the caller shows whose kit it is. A DOM builder with no
 * state, so the Escape menu and a hover tooltip can build the same panel later. It never runs in a
 * frame.
 */
export function buildKitPanel(root: HTMLElement, championId: string): void {
  const panel = make(root, 'div', { 'data-part': 'kit-panel', 'data-kit': championId });
  for (const line of kitPanelLines(championId)) {
    const row = make(panel, 'div', {
      'data-part': 'ability',
      'data-slot': line.slot,
      'data-ex': line.ex ? 'true' : 'false',
    });
    make(row, 'span', { 'data-part': 'key' }, line.key);
    const body = make(row, 'span', { 'data-part': 'body' });
    make(body, 'span', { 'data-part': 'name' }, line.name);
    if (line.cost !== null) make(body, 'span', { 'data-part': 'cost' }, line.cost);
    make(body, 'span', { 'data-part': 'text' }, line.text);
  }
}
