import { TICK_RATE } from '@claudeline/sim';
import type { AbilityEffect, Effect, KitDef, Slot } from '@claudeline/sim';

/** One line of an ability's stats: a label and its text, as a panel or a tooltip shows it. */
export interface AbilityStatRow {
  label: string;
  value: string;
}

/** A number with at most two decimals and no trailing zeros: 0.6, 2.5, 13.93. */
function num(n: number): string {
  return String(Math.round(n * 100) / 100);
}

function seconds(ticks: number): string {
  return `${num(ticks / TICK_RATE)} s`;
}

function effectRows(effect: Effect): AbilityStatRow[] {
  if (effect.type === 'damage') return [{ label: 'Damage', value: num(effect.amount) }];
  throw new Error(`no row for ${effect.type}`);
}

function abilityEffectRows(effect: AbilityEffect): AbilityStatRow[] {
  if (effect.type === 'meleeArc') {
    const degrees = (2 * Math.acos(effect.cosHalfAngle) * 180) / Math.PI;
    return [
      { label: 'Range', value: `${num(effect.radius)} m` },
      { label: 'Arc', value: `${num(degrees)} degrees` },
      ...effect.effects.flatMap(effectRows),
    ];
  }
  throw new Error(`no row for ${effect.type}`);
}

/**
 * The stat rows of one slot of a kit, or of its EX variant, read from the kit data: nothing here is a
 * typed number, so the rows follow every balance change. Called when a panel or a tooltip is built,
 * never in a frame.
 */
export function abilityStats(kit: KitDef, slot: Slot, ex: boolean): AbilityStatRow[] {
  const spec = kit.slots[slot];
  const ability = ex ? spec.ex : spec;
  if (ability === undefined) throw new Error(`${kit.id} has no EX variant on ${slot}`);
  return [
    { label: 'Cooldown', value: seconds(spec.cooldownTicks) },
    { label: 'Windup', value: `${seconds(ability.windupTicks)}, ${ability.movement}` },
    ...ability.effects.flatMap(abilityEffectRows),
  ];
}
