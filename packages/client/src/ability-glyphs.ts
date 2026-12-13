import type { AbilityEffect, AbilitySpec, Effect, StatusSpec, ThenEffect } from '@claudeline/sim';

// The pieces of an ability's icon (spec 2026-12-07-aim-preview-and-icons-design.md, section 10,
// option A): a primary glyph for what the ability does and up to two badges for what sets it apart
// from the abilities of the same kind. Plain data only: the SVG builder (package I2) turns the names
// into elements, so nothing here knows a DOM, a colour or a size. A kit added later needs no picture;
// an effect type added to the sim fails the compile of the walks below until a glyph exists for it.

/** What an ability is, as one drawing. The names are the SVG builder's keys. */
export type GlyphPrimary =
  /** A projectile. */
  | 'bolt'
  /** An area centred on the caster. */
  | 'ring'
  /** An area centred ahead of the caster. */
  | 'circleAhead'
  /** An area centred at the aim: a circle with a cross. */
  | 'circleAim'
  /** A melee arc. */
  | 'wedge'
  /** A dash. */
  | 'dash'
  /** A teleport: a pair of marks. */
  | 'teleport'
  /** A shield on the caster. */
  | 'shield'
  /** A status on the caster, when it is all the ability does. */
  | 'status'
  /** A heal on the caster. No shipped kit has one at the top level of an ability. */
  | 'heal'
  /** The spend of the on-hit counter, either verb. */
  | 'counter';

/** The kinds of status a badge tells apart: one for each way a player answers it. */
export type StatusFamily = 'control' | 'slow' | 'haste' | 'invulnerable' | 'dot' | 'hot' | 'wound';

/**
 * A small mark on a glyph. `pierce`: the projectile passes through champions. `endArea`: an area is
 * left where it ends (a projectile's end area, or an area at the end of a dash). `allies`: it lands
 * on the caster's team too (ally effects, or an area that targets allies or everyone). A status
 * family: the first status the ability applies, whoever it lands on.
 */
export type GlyphBadge = 'pierce' | 'endArea' | 'allies' | StatusFamily;

/** The pieces of one ability's icon. */
export interface GlyphPieces {
  primary: GlyphPrimary;
  /** At most two, in the order of `GlyphBadge`'s declaration; none repeats. */
  badges: GlyphBadge[];
}

const MAX_BADGES = 2;

function unreachable(value: never): never {
  throw new Error(`no glyph for ${JSON.stringify(value)}`);
}

/** The primary glyph of one ability effect. Both variants of `consumeCounter` share one. */
function primaryOf(effect: AbilityEffect): GlyphPrimary {
  switch (effect.type) {
    case 'projectile':
      return 'bolt';
    case 'area':
      switch (effect.placement.type) {
        case 'self':
          return 'ring';
        case 'ahead':
          return 'circleAhead';
        case 'aim':
          return 'circleAim';
        default:
          return unreachable(effect.placement);
      }
    case 'meleeArc':
      return 'wedge';
    case 'dash':
      return 'dash';
    case 'teleport':
      return 'teleport';
    case 'applyStatus':
      return 'status';
    case 'shield':
      return 'shield';
    case 'heal':
      return 'heal';
    case 'consumeCounter':
      return 'counter';
    default:
      return unreachable(effect);
  }
}

/** Whether a glyph is for an effect that has a place on the floor (spec section 5), as opposed to one on the caster. */
const HAS_PLACE: Readonly<Record<GlyphPrimary, boolean>> = {
  bolt: true,
  ring: true,
  circleAhead: true,
  circleAim: true,
  wedge: true,
  dash: true,
  teleport: true,
  shield: false,
  status: false,
  heal: false,
  counter: false,
};

const STATUS_FAMILIES: Readonly<Record<StatusSpec['type'], StatusFamily>> = {
  stun: 'control',
  root: 'control',
  silence: 'control',
  slow: 'slow',
  haste: 'haste',
  invulnerable: 'invulnerable',
  dot: 'dot',
  hot: 'hot',
  wound: 'wound',
};

/** What the badge walk has found so far in one ability. */
interface Found {
  pierce: boolean;
  endArea: boolean;
  allies: boolean;
  /** The family of the first status met, in the order of the data. */
  status: StatusFamily | undefined;
}

function noteHits(effects: readonly Effect[], found: Found): void {
  for (const effect of effects) {
    if (effect.type === 'applyStatus' && found.status === undefined) {
      found.status = STATUS_FAMILIES[effect.status.type];
    }
  }
}

/** Records what one ability effect adds to the badges; a dash walks its `then` list too. */
function noteEffect(effect: AbilityEffect | ThenEffect, found: Found): void {
  switch (effect.type) {
    case 'projectile':
      if (effect.pierce) found.pierce = true;
      noteHits(effect.effects, found);
      if (effect.allyEffects !== undefined) {
        found.allies = true;
        noteHits(effect.allyEffects, found);
      }
      if (effect.endArea !== undefined) {
        found.endArea = true;
        if (effect.endArea.targets !== 'enemies') found.allies = true;
        noteHits(effect.endArea.effects, found);
      }
      return;
    case 'area':
      if (effect.targets !== 'enemies') found.allies = true;
      noteHits(effect.effects, found);
      return;
    case 'meleeArc':
      noteHits(effect.effects, found);
      return;
    case 'dash':
      for (const then of effect.then) {
        if (then.type === 'area') found.endArea = true;
        noteEffect(then, found);
      }
      return;
    case 'applyStatus':
      if (found.status === undefined) found.status = STATUS_FAMILIES[effect.status.type];
      return;
    case 'teleport':
    case 'shield':
    case 'heal':
    case 'consumeCounter':
      return;
    default:
      return unreachable(effect);
  }
}

/**
 * The glyph pieces of one ability, read from its effects. The primary glyph is the first effect that
 * has a place on the floor (a projectile, area, arc, dash or teleport), and when none has, the first
 * effect of the list. The badges are read over the whole ability. An EX variant is drawn as its slot,
 * so a caller passes the slot's own spec for both. Throws for an ability with no effect.
 *
 * Returns new objects on every call and holds no state. Call it when an icon is built, never in a frame.
 */
export function abilityGlyph(ability: Pick<AbilitySpec, 'effects'>): GlyphPieces {
  const { effects } = ability;
  // Every effect is mapped, so an effect the walk does not know throws even when it comes second.
  const primaries = effects.map(primaryOf);
  const first = primaries.find((primary) => HAS_PLACE[primary]) ?? primaries[0];
  if (first === undefined) throw new Error('an ability with no effect has no glyph');

  const found: Found = { pierce: false, endArea: false, allies: false, status: undefined };
  for (const effect of effects) noteEffect(effect, found);

  const badges: GlyphBadge[] = [];
  if (found.pierce) badges.push('pierce');
  if (found.endArea) badges.push('endArea');
  if (found.allies) badges.push('allies');
  if (found.status !== undefined) badges.push(found.status);
  return { primary: first, badges: badges.slice(0, MAX_BADGES) };
}
