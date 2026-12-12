import { EX_ENERGY_COST, STATUS_PULSE_TICKS, TICK_RATE, ULTIMATE_ENERGY_COST } from '@claudeline/sim';
import type {
  AbilityEffect,
  AbilitySpec,
  AreaPlacement,
  AreaTargets,
  Effect,
  EndAreaSpec,
  KitDef,
  Slot,
  StatusSpec,
  ThenEffect,
} from '@claudeline/sim';

/** One line of an ability's stats: a label and its text, as a panel or a tooltip shows it. */
export interface AbilityStatRow {
  label: string;
  value: string;
}

// Every number in a row comes from the kit data or from a sim constant: nothing here is a balance
// value typed by hand, so the rows follow every balance change. The module is built for a kit panel
// and a hover tooltip that read it when they are built, never in a frame, so it allocates freely.

/** What a row set is about: the words before every label, and whether an amount lands per pulse. */
interface Scope {
  /** `''` at the top; `Dash end`, `End area`, `Ally` or `Self` (joined) inside what they name. */
  prefix: string;
  /** True inside an area that pulses more than once: its damage and heal amounts are per pulse. */
  perPulse: boolean;
}

/** The label of a row: the prefix, then the name in lower case (`Dash end damage`, `Self haste`). */
function label(prefix: string, name: string): string {
  return prefix === '' ? name : `${prefix} ${name.toLowerCase()}`;
}

function row(prefix: string, name: string, value: string): AbilityStatRow {
  return { label: label(prefix, name), value };
}

/** A number with at most two decimals and no trailing zeros: 0.6, 2.5, 13.93. */
function num(n: number): string {
  return String(Math.round(n * 100) / 100);
}

/** Ticks as seconds at the sim's tick rate. */
function seconds(ticks: number): string {
  return `${num(ticks / TICK_RATE)} s`;
}

function meters(n: number): string {
  return `${num(n)} m`;
}

function unreachable(value: never): never {
  throw new Error(`no stat row for ${JSON.stringify(value)}`);
}

const STATUS_NAMES: Readonly<Record<StatusSpec['type'], string>> = {
  stun: 'Stun',
  root: 'Root',
  silence: 'Silence',
  invulnerable: 'Invulnerable',
  slow: 'Slow',
  haste: 'Haste',
  dot: 'Damage over time',
  hot: 'Heal over time',
  wound: 'Wound',
};

function statusRow(status: StatusSpec, scope: Scope): AbilityStatRow {
  const name = STATUS_NAMES[status.type];
  switch (status.type) {
    case 'stun':
    case 'root':
    case 'silence':
    case 'invulnerable':
      return row(scope.prefix, name, seconds(status.ticks));
    case 'slow':
    case 'haste':
      return row(scope.prefix, name, `${num(status.percent)}% for ${seconds(status.ticks)}`);
    case 'dot':
    case 'hot': {
      // A pulse lands every STATUS_PULSE_TICKS, the first one that long after the application.
      const total = status.perPulse * Math.floor(status.ticks / STATUS_PULSE_TICKS);
      return row(
        scope.prefix,
        name,
        `${num(status.perPulse)} per ${seconds(STATUS_PULSE_TICKS)} for ${seconds(status.ticks)} (${num(total)} total)`,
      );
    }
    case 'wound': {
      const stacks = status.stacks ?? 1;
      return row(
        scope.prefix,
        name,
        `${String(stacks)} ${stacks === 1 ? 'stack' : 'stacks'} for ${seconds(status.ticks)}`,
      );
    }
    default:
      return unreachable(status);
  }
}

/** The rows of one hit effect (`Effect`): what lands on a champion the entity touches. */
function hitRows(effect: Effect, scope: Scope): AbilityStatRow[] {
  const suffix = scope.perPulse ? ' per pulse' : '';
  switch (effect.type) {
    case 'damage':
      return [row(scope.prefix, `Damage${suffix}`, num(effect.amount))];
    case 'heal':
      return [row(scope.prefix, `Heal${suffix}`, num(effect.amount))];
    case 'applyStatus':
      return [statusRow(effect.status, scope)];
    case 'shield':
      return [row(scope.prefix, 'Shield', `${num(effect.absorb)} absorb for ${seconds(effect.ticks)}`)];
    case 'knockback': {
      const where = effect.direction === 'away' ? 'away' : 'toward the caster';
      return [
        row(scope.prefix, 'Knockback', `${meters(effect.distance)} ${where} over ${seconds(effect.ticks)}`),
      ];
    }
    case 'energyGain':
      return [row(scope.prefix, 'Bonus energy', `+${num(effect.amount)}`)];
    default:
      return unreachable(effect);
  }
}

function hitListRows(effects: readonly Effect[], scope: Scope): AbilityStatRow[] {
  return effects.flatMap((effect) => hitRows(effect, scope));
}

/** Where an area is centred, in the words of the roster docs. */
function placementText(placement: AreaPlacement): string {
  switch (placement.type) {
    case 'self':
      return 'around caster';
    case 'ahead':
      return `${meters(placement.distance)} ahead`;
    case 'aim':
      return `at the aim, up to ${meters(placement.range)}`;
    default:
      return unreachable(placement);
  }
}

function targetsText(targets: AreaTargets): string {
  switch (targets) {
    case 'enemies':
      return 'enemies';
    case 'allies':
      return 'allies';
    case 'all':
      return 'everyone';
    default:
      return unreachable(targets);
  }
}

/** The fields an `area` and an `endArea` share: the rows after the centre. */
function areaBodyRows(
  area: Pick<EndAreaSpec, 'radius' | 'durationTicks' | 'intervalTicks' | 'targets' | 'effects' | 'fuseTicks'>,
  prefix: string,
): AbilityStatRow[] {
  // The pulses of rules 2.7: one at the first pulse tick, then one every interval within the duration.
  const pulses = Math.ceil(area.durationTicks / area.intervalTicks);
  const rows: AbilityStatRow[] = [row(prefix, 'Radius', meters(area.radius))];
  rows.push(row(prefix, 'Targets', targetsText(area.targets)));
  if (area.fuseTicks !== undefined) rows.push(row(prefix, 'Fuse', seconds(area.fuseTicks)));
  if (area.durationTicks > 1) rows.push(row(prefix, 'Duration', seconds(area.durationTicks)));
  if (pulses > 1) rows.push(row(prefix, 'Pulses', `${String(pulses)} every ${seconds(area.intervalTicks)}`));
  rows.push(...hitListRows(area.effects, { prefix, perPulse: pulses > 1 }));
  return rows;
}

/** The rows of one ability effect. `prefix` is what names the place the effect fires from. */
function abilityEffectRows(effect: AbilityEffect | ThenEffect, prefix: string): AbilityStatRow[] {
  // What an effect puts on the caster at this level of an ability reads as `Self ...`.
  const self = label(prefix, 'Self');
  switch (effect.type) {
    case 'projectile': {
      const rows: AbilityStatRow[] = [
        row(prefix, 'Range', meters((effect.speed * effect.lifetimeTicks) / TICK_RATE)),
        row(prefix, 'Speed', `${num(effect.speed)} m/s`),
        row(prefix, 'Radius', meters(effect.radius)),
      ];
      if (effect.pierce) rows.push(row(prefix, 'Pierces', 'every champion in its path'));
      rows.push(...hitListRows(effect.effects, { prefix, perPulse: false }));
      if (effect.allyEffects !== undefined) {
        rows.push(...hitListRows(effect.allyEffects, { prefix: label(prefix, 'Ally'), perPulse: false }));
      }
      if (effect.endArea !== undefined) {
        const end = label(prefix, 'End area');
        rows.push(...areaBodyRows(effect.endArea, end));
      }
      return rows;
    }
    case 'area':
      return [row(prefix, 'Centre', placementText(effect.placement)), ...areaBodyRows(effect, prefix)];
    case 'meleeArc': {
      // The cosine of the half-angle back to the full angle; -1 is a full circle.
      const degrees = (2 * Math.acos(effect.cosHalfAngle) * 180) / Math.PI;
      return [
        row(prefix, 'Range', meters(effect.radius)),
        row(prefix, 'Arc', `${num(degrees)} degrees`),
        ...hitListRows(effect.effects, { prefix, perPulse: false }),
      ];
    }
    case 'dash':
      return [
        row(prefix, 'Dash', `${meters(effect.distance)} in ${seconds(effect.ticks)}`),
        ...effect.then.flatMap((then) => abilityEffectRows(then, label(prefix, 'Dash end'))),
      ];
    case 'teleport':
      return [
        row(
          prefix,
          'Teleport',
          `${effect.fixed ? '' : 'up to '}${meters(effect.range)} toward the aim`,
        ),
      ];
    case 'applyStatus':
      return [statusRow(effect.status, { prefix: self, perPulse: false })];
    case 'shield':
      return [row(self, 'Shield', `${num(effect.absorb)} absorb for ${seconds(effect.ticks)}`)];
    case 'heal':
      return [row(self, 'Heal', num(effect.amount))];
    case 'consumeCounter':
      if ('bonusDamagePerStack' in effect) {
        return [row(prefix, 'Spends counter', `+${num(effect.bonusDamagePerStack)} damage per stack`)];
      }
      return [
        row(
          prefix,
          'Spends counter',
          `cuts ${effect.slot} cooldown by ${seconds(effect.cooldownTicksPerStack)} per stack`,
        ),
      ];
    default:
      return unreachable(effect);
  }
}

function costOf(slot: Slot, ex: boolean): number | null {
  if (ex) return EX_ENERGY_COST;
  return slot === 'F' ? ULTIMATE_ENERGY_COST : null;
}

/**
 * The stat rows of one slot of a kit, or of its EX variant, read from the kit data: cooldown,
 * windup with its movement rule, the energy cost of an EX variant and of the ultimate, then what the
 * ability does, in the order of the data. An EX variant carries the base cooldown, which it shares.
 * Throws for an EX variant the slot does not have.
 *
 * The kit panel (`kit-panel.ts`) and the hover tooltip of the HUD boxes (`tooltipModels`, hud-tooltip.ts)
 * read it. Call it when a panel or a tooltip is built, never in a frame.
 */
export function abilityStats(kit: KitDef, slot: Slot, ex: boolean): AbilityStatRow[] {
  const spec = kit.slots[slot];
  const ability: AbilitySpec | undefined = ex ? spec.ex : spec;
  if (ability === undefined) throw new Error(`${kit.id} has no EX variant on ${slot}`);
  const rows: AbilityStatRow[] = [
    row('', 'Cooldown', seconds(spec.cooldownTicks)),
    row(
      '',
      'Windup',
      ability.windupTicks === 0 ? 'instant' : `${seconds(ability.windupTicks)}, ${ability.movement}`,
    ),
  ];
  const cost = costOf(slot, ex);
  if (cost !== null) rows.push(row('', 'Energy cost', String(cost)));
  for (const effect of ability.effects) rows.push(...abilityEffectRows(effect, ''));
  return rows;
}
