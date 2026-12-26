import { SLOTS } from '@claudeline/sim';
import type { KitDef, Slot } from '@claudeline/sim';
import { abilityGlyph, type GlyphPieces } from './ability-glyphs';
import { abilityStats, type AbilityStatRow } from './ability-stats';
import { abilityText } from './ability-text';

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
