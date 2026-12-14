import { SLOTS } from '@claudeline/sim';
import type { KitDef, Slot } from '@claudeline/sim';
import { abilityGlyph, type GlyphPieces } from './ability-glyphs';
import { abilityStats, type AbilityStatRow } from './ability-stats';
import { abilityText } from './ability-text';
import { buildGlyphSvg } from './glyph-svg';
import { make } from './hud-dom';

/** One line of the kit panel: an ability, or the EX variant of one. */
export interface KitPanelLine {
  slot: Slot;
  /** True for the EX variant of `slot`. */
  ex: boolean;
  /**
   * The slot's own name (`M1`, `SPACE`), or `Shift + <name>` for an EX variant. The HUD boxes and their
   * tooltips show the key bound to the slot instead (`Hud.writeKeys`), so after a rebinding this is the slot
   * and not the key.
   */
  key: string;
  /** The name of the ability, and `<name> EX` for its EX variant. */
  name: string;
  text: string;
  /**
   * The stat rows of `abilityStats` for this slot and variant, as it returns them (the energy cost of an
   * EX variant and of the ultimate is one of them). Empty when the kit file of the champion is not in
   * the list the panel was given.
   */
  rows: AbilityStatRow[];
  /**
   * The glyph pieces of the slot's ability (`abilityGlyph`, the same walk as the HUD box); an EX variant
   * is drawn as its slot, so its line has the glyph of the base line. Undefined when the kit file of
   * the champion is not in the list the panel was given.
   */
  glyph: GlyphPieces | undefined;
}

/**
 * The lines of a champion's kit panel, in the order of the HUD boxes, each EX variant right under its
 * base ability. The text is `ability-text.ts`, the rows are `abilityStats` and the glyph is `abilityGlyph`
 * over the champion's kit file in `kits`, so the panel holds no number and no picture of its own. An id the table does not know has no lines;
 * a champion with no kit file in `kits` has its lines with no rows and no glyph.
 */
export function kitPanelLines(championId: string, kits: readonly KitDef[]): KitPanelLine[] {
  const entry = abilityText(championId);
  if (!entry) return [];
  const kit = kits.find((candidate) => candidate.id === championId);
  const lines: KitPanelLine[] = [];
  for (const slot of SLOTS) {
    const glyph = kit ? abilityGlyph(kit.slots[slot]) : undefined;
    const ability = entry.slots[slot];
    lines.push({
      slot,
      ex: false,
      key: slot,
      name: ability.name,
      text: ability.text,
      rows: kit ? abilityStats(kit, slot, false) : [],
      glyph,
    });
    const exText = entry.ex[slot];
    if (exText !== undefined) {
      lines.push({
        slot,
        ex: true,
        key: `Shift + ${slot}`,
        name: `${ability.name} EX`,
        text: exText,
        rows: kit ? abilityStats(kit, slot, true) : [],
        glyph,
      });
    }
  }
  return lines;
}

/**
 * Builds the kit panel of a champion under `root`, once per call: the caller empties `root` first to
 * rewrite it. It is `data-part="kit-panel"` with `data-kit` the champion id (not `data-champion`,
 * which the entries of the champion row own), and one `data-part="ability"` per line with
 * `data-kit-slot` and `data-ex`, holding the glyph of the ability (a `<svg data-glyph>`, the first child
 * of the line, built once here by `buildGlyphSvg` from the pieces of the line; none when the kit file is
 * missing), the `key` and a `body` with the `name`, the `text` and the
 * `stats`, one `stat` (a `label` and a `value`) per row of `abilityStats`. The slot is not
 * `data-slot`, which the HUD's ability boxes own and the e2e specs read over the whole page, so a panel
 * that stays in the page (the menu's) cannot add boxes to their reads. There is no title: the caller shows
 * whose kit it is. A DOM builder with no state, so the Escape menu and a hover tooltip can build the same
 * panel. It allocates the glyphs, so it never runs in a frame.
 */
export function buildKitPanel(root: HTMLElement, championId: string, kits: readonly KitDef[]): void {
  const panel = make(root, 'div', { 'data-part': 'kit-panel', 'data-kit': championId });
  for (const line of kitPanelLines(championId, kits)) {
    const row = make(panel, 'div', {
      'data-part': 'ability',
      'data-kit-slot': line.slot,
      'data-ex': line.ex ? 'true' : 'false',
    });
    if (line.glyph) buildGlyphSvg(row, line.glyph);
    make(row, 'span', { 'data-part': 'key' }, line.key);
    const body = make(row, 'span', { 'data-part': 'body' });
    make(body, 'span', { 'data-part': 'name' }, line.name);
    make(body, 'span', { 'data-part': 'text' }, line.text);
    if (line.rows.length === 0) continue;
    const stats = make(body, 'span', { 'data-part': 'stats' });
    for (const stat of line.rows) {
      const entry = make(stats, 'span', { 'data-part': 'stat' });
      make(entry, 'span', { 'data-part': 'label' }, stat.label);
      make(entry, 'span', { 'data-part': 'value' }, stat.value);
    }
  }
}
