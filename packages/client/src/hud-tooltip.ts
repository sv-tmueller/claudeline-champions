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
  /** The key label of the box (`M1`, `SPACE`). */
  key: string;
  name: string;
  text: string;
  /** The rows of `abilityStats` for the base ability. */
  rows: AbilityStatRow[];
  /** Null for a slot the kit has no EX variant on. */
  ex: TooltipEx | null;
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
  for (const line of kitPanelLines(championId)) {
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
    if (model === undefined || model.slot !== line.slot || line.cost === null) continue;
    model.ex = { key: line.key, cost: line.cost, text: line.text };
  }
  return models;
}
