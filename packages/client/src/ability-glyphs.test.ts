import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SLOTS } from '@claudeline/sim';
import type { AbilityEffect, Effect, KitDef, StatusSpec } from '@claudeline/sim';
import brimwickJson from '../../../data/kits/brimwick.json';
import durnhalJson from '../../../data/kits/durnhal.json';
import hargrimJson from '../../../data/kits/hargrim.json';
import lumethJson from '../../../data/kits/lumeth.json';
import ondrelJson from '../../../data/kits/ondrel.json';
import quillonJson from '../../../data/kits/quillon.json';
import skerrowJson from '../../../data/kits/skerrow.json';
import wrennaJson from '../../../data/kits/wrenna.json';
import ysmeerJson from '../../../data/kits/ysmeer.json';
import { abilityGlyph } from './ability-glyphs';
import type { GlyphPieces } from './ability-glyphs';

const kitOf = (json: unknown): KitDef => json as KitDef;
const KITS: readonly KitDef[] = [
  kitOf(brimwickJson),
  kitOf(durnhalJson),
  kitOf(hargrimJson),
  kitOf(lumethJson),
  kitOf(ondrelJson),
  kitOf(quillonJson),
  kitOf(skerrowJson),
  kitOf(wrennaJson),
  kitOf(ysmeerJson),
];

// Effects with the numbers that do not matter for a glyph; the tests change one field at a time.
const DAMAGE: Effect = { type: 'damage', amount: 10 };
const HEAL_HIT: Effect = { type: 'heal', amount: 5 };
const status = (spec: StatusSpec): Effect => ({ type: 'applyStatus', status: spec });
const STUN: StatusSpec = { type: 'stun', ticks: 30 };

const PROJECTILE: Extract<AbilityEffect, { type: 'projectile' }> = {
  type: 'projectile',
  speed: 20,
  radius: 0.3,
  lifetimeTicks: 30,
  pierce: false,
  effects: [DAMAGE],
};
const AREA: Extract<AbilityEffect, { type: 'area' }> = {
  type: 'area',
  placement: { type: 'self' },
  radius: 2,
  durationTicks: 1,
  intervalTicks: 1,
  targets: 'enemies',
  effects: [DAMAGE],
};
const ARC: Extract<AbilityEffect, { type: 'meleeArc' }> = {
  type: 'meleeArc',
  radius: 2,
  cosHalfAngle: 0.5,
  effects: [DAMAGE],
};
const DASH: Extract<AbilityEffect, { type: 'dash' }> = { type: 'dash', distance: 5, ticks: 6, then: [] };
const TELEPORT: AbilityEffect = { type: 'teleport', range: 8, fixed: false };
const SHIELD: AbilityEffect = { type: 'shield', absorb: 20, ticks: 60 };
const SELF_STATUS = (spec: StatusSpec): AbilityEffect => ({ type: 'applyStatus', status: spec });
const SELF_HEAL: AbilityEffect = { type: 'heal', amount: 10 };
const SPEND_BONUS: AbilityEffect = { type: 'consumeCounter', bonusDamagePerStack: 4 };
const SPEND_CUT: AbilityEffect = { type: 'consumeCounter', cooldownTicksPerStack: 30, slot: 'Q' };

const glyph = (...effects: AbilityEffect[]): GlyphPieces => abilityGlyph({ effects });

describe('abilityGlyph, the primary glyph of each of the ten members of AbilityEffect', () => {
  it('draws a projectile as a bolt', () => {
    expect(glyph(PROJECTILE).primary).toBe('bolt');
  });

  it('draws an area around the caster as a ring', () => {
    expect(glyph(AREA).primary).toBe('ring');
  });

  it('draws an area ahead of the caster as a circle ahead', () => {
    expect(glyph({ ...AREA, placement: { type: 'ahead', distance: 2 } }).primary).toBe('circleAhead');
  });

  it('draws an area at the aim as a circle with a cross', () => {
    expect(glyph({ ...AREA, placement: { type: 'aim', range: 8 } }).primary).toBe('circleAim');
  });

  it('draws a melee arc as a wedge', () => {
    expect(glyph(ARC).primary).toBe('wedge');
  });

  it('draws a dash as an arrow', () => {
    expect(glyph(DASH).primary).toBe('dash');
  });

  it('draws a teleport as a pair', () => {
    expect(glyph(TELEPORT).primary).toBe('teleport');
  });

  it('draws a shield as a shield', () => {
    expect(glyph(SHIELD).primary).toBe('shield');
  });

  it('draws a status on the caster as a status mark', () => {
    expect(glyph(SELF_STATUS(STUN)).primary).toBe('status');
  });

  it('draws a heal on the caster as a heal mark', () => {
    expect(glyph(SELF_HEAL).primary).toBe('heal');
  });

  it('draws both variants of the counter spend as a counter mark', () => {
    expect(glyph(SPEND_BONUS).primary).toBe('counter');
    expect(glyph(SPEND_CUT).primary).toBe('counter');
  });

  it('throws for an effect type the walk does not know, rather than drawing nothing', () => {
    const unknown = { type: 'summon' } as unknown as AbilityEffect;
    expect(() => glyph(unknown)).toThrow(/summon/);
  });

  it('throws for an ability with no effect', () => {
    expect(() => glyph()).toThrow(/no effect/);
  });
});

describe('abilityGlyph, which effect gives the primary glyph', () => {
  it('takes the first effect that has a place over one that has none', () => {
    expect(glyph(SHIELD, SELF_STATUS(STUN), PROJECTILE, AREA).primary).toBe('bolt');
  });

  it('takes the first effect of the list when none has a place', () => {
    expect(glyph(SPEND_BONUS, SHIELD).primary).toBe('counter');
    expect(glyph(SHIELD, SPEND_BONUS).primary).toBe('shield');
  });

  it('takes a dash for a dash with an effect at its end', () => {
    expect(glyph({ ...DASH, then: [AREA] }).primary).toBe('dash');
  });

  it('takes the teleport of a teleport followed by an arc', () => {
    expect(glyph(TELEPORT, ARC).primary).toBe('teleport');
  });
});

describe('abilityGlyph, the badges', () => {
  it('has none for a plain bolt', () => {
    expect(glyph(PROJECTILE).badges).toEqual([]);
  });

  it('marks a piercing projectile', () => {
    expect(glyph({ ...PROJECTILE, pierce: true }).badges).toEqual(['pierce']);
  });

  it('marks a projectile that carries effects for allies', () => {
    expect(glyph({ ...PROJECTILE, effects: [], allyEffects: [HEAL_HIT] }).badges).toEqual(['allies']);
  });

  it('marks an area that lands on allies, and one that lands on everyone', () => {
    expect(glyph({ ...AREA, targets: 'allies' }).badges).toEqual(['allies']);
    expect(glyph({ ...AREA, targets: 'all' }).badges).toEqual(['allies']);
    expect(glyph({ ...AREA, targets: 'enemies' }).badges).toEqual([]);
  });

  it('marks an area left where a projectile ends', () => {
    const endArea = { radius: 2, durationTicks: 30, intervalTicks: 10, targets: 'enemies' as const, effects: [DAMAGE] };
    expect(glyph({ ...PROJECTILE, endArea }).badges).toEqual(['endArea']);
  });

  it('marks an end area that lands on allies as both', () => {
    const endArea = { radius: 2, durationTicks: 30, intervalTicks: 10, targets: 'allies' as const, effects: [HEAL_HIT] };
    expect(glyph({ ...PROJECTILE, endArea }).badges).toEqual(['endArea', 'allies']);
  });

  it('marks an area left where a dash ends', () => {
    expect(glyph({ ...DASH, then: [AREA] }).badges).toEqual(['endArea']);
    expect(glyph({ ...DASH, then: [ARC] }).badges).toEqual([]);
  });

  it('names the family of the first status in the ability, in each of the nine status types', () => {
    const families: [StatusSpec, string][] = [
      [{ type: 'stun', ticks: 30 }, 'control'],
      [{ type: 'root', ticks: 30 }, 'control'],
      [{ type: 'silence', ticks: 30 }, 'control'],
      [{ type: 'slow', percent: 30, ticks: 30 }, 'slow'],
      [{ type: 'haste', percent: 30, ticks: 30 }, 'haste'],
      [{ type: 'invulnerable', ticks: 30 }, 'invulnerable'],
      [{ type: 'dot', perPulse: 3, ticks: 30 }, 'dot'],
      [{ type: 'hot', perPulse: 3, ticks: 30 }, 'hot'],
      [{ type: 'wound', ticks: 30 }, 'wound'],
    ];
    for (const [spec, family] of families) {
      expect(glyph({ ...PROJECTILE, effects: [DAMAGE, status(spec)] }).badges).toEqual([family]);
    }
  });

  it('finds a status in the ally effects, the end area, the end of a dash and the top level', () => {
    const slow: StatusSpec = { type: 'slow', percent: 30, ticks: 30 };
    const endArea = { radius: 2, durationTicks: 30, intervalTicks: 10, targets: 'enemies' as const, effects: [status(slow)] };
    expect(glyph({ ...PROJECTILE, allyEffects: [status(slow)] }).badges).toEqual(['allies', 'slow']);
    expect(glyph({ ...PROJECTILE, endArea }).badges).toEqual(['endArea', 'slow']);
    expect(glyph({ ...DASH, then: [{ ...AREA, effects: [status(slow)] }] }).badges).toEqual(['endArea', 'slow']);
    expect(glyph({ ...DASH, then: [{ ...ARC, effects: [status(slow)] }] }).badges).toEqual(['slow']);
    expect(glyph(SHIELD, SELF_STATUS(slow)).badges).toEqual(['slow']);
  });

  it('takes the family of the first status when an ability has two', () => {
    const slow: StatusSpec = { type: 'slow', percent: 30, ticks: 30 };
    expect(glyph({ ...PROJECTILE, effects: [status(slow), status(STUN)] }).badges).toEqual(['slow']);
    expect(glyph(AREA, SELF_STATUS(STUN), SELF_STATUS(slow)).badges).toEqual(['control']);
  });

  it('keeps two badges at most, in the order pierce, end area, allies, status', () => {
    const endArea = { radius: 2, durationTicks: 30, intervalTicks: 10, targets: 'allies' as const, effects: [status(STUN)] };
    const all = { ...PROJECTILE, effects: [status(STUN)], allyEffects: [HEAL_HIT], endArea };
    expect(glyph(all).badges).toEqual(['endArea', 'allies']);
    expect(glyph({ ...all, pierce: true, endArea: undefined }).badges).toEqual(['pierce', 'allies']);
  });
});

describe('abilityGlyph, no shared state', () => {
  it('returns new objects on every call, so a caller can change one without touching the next', () => {
    const first = glyph({ ...PROJECTILE, pierce: true });
    const second = glyph({ ...PROJECTILE, pierce: true });
    expect(second).toEqual(first);
    expect(second).not.toBe(first);
    expect(second.badges).not.toBe(first.badges);
    first.badges.push('slow');
    first.primary = 'ring';
    expect(glyph({ ...PROJECTILE, pierce: true })).toEqual({ primary: 'bolt', badges: ['pierce'] });
  });

  it('does not change the ability it reads', () => {
    const ability = { effects: [{ ...PROJECTILE, pierce: true, effects: [DAMAGE, status(STUN)] }] };
    const before = structuredClone(ability);
    abilityGlyph(ability);
    expect(ability).toEqual(before);
  });

  it('holds no DOM and no SVG in its source', () => {
    const source = readFileSync(fileURLToPath(new URL('./ability-glyphs.ts', import.meta.url)), 'utf8');
    expect(source).not.toMatch(/\b(document|window|createElement|createElementNS|innerHTML|SVGElement)\b|<svg/);
  });
});

const SLOT_COUNT = KITS.length * SLOTS.length;

describe('abilityGlyph, the nine kits', () => {
  it('has 63 slots and 18 EX variants', () => {
    expect(SLOT_COUNT).toBe(63);
    expect(KITS.flatMap((kit) => SLOTS.filter((slot) => kit.slots[slot].ex !== undefined))).toHaveLength(18);
  });

  it('makes a primary glyph for every slot and every EX variant, and no badge list above two', () => {
    for (const kit of KITS) {
      for (const slot of SLOTS) {
        const spec = kit.slots[slot];
        for (const [name, ability] of [[`${kit.id}.${slot}`, spec], [`${kit.id}.${slot}.ex`, spec.ex]] as const) {
          if (ability === undefined) continue;
          const pieces = abilityGlyph(ability);
          expect(pieces.primary, name).toMatch(/^[a-zA-Z]+$/);
          expect(pieces.badges.length, name).toBeLessThanOrEqual(2);
          expect(new Set(pieces.badges).size, name).toBe(pieces.badges.length);
        }
      }
    }
  });

  it('gives each EX variant the primary glyph of its slot', () => {
    for (const kit of KITS) {
      for (const slot of SLOTS) {
        const spec = kit.slots[slot];
        if (spec.ex === undefined) continue;
        expect(abilityGlyph(spec.ex).primary, `${kit.id}.${slot}`).toBe(abilityGlyph(spec).primary);
      }
    }
  });

  it('reads a few slots as the roster documents describe them', () => {
    const of = (id: string, slot: (typeof SLOTS)[number]): GlyphPieces => {
      const kit = KITS.find((k) => k.id === id);
      if (kit === undefined) throw new Error(`no kit ${id}`);
      return abilityGlyph(kit.slots[slot]);
    };
    expect(of('quillon', 'F')).toEqual({ primary: 'bolt', badges: ['pierce', 'slow'] });
    expect(of('quillon', 'SPACE')).toEqual({ primary: 'teleport', badges: [] });
    expect(of('lumeth', 'M1')).toEqual({ primary: 'bolt', badges: ['allies'] });
    expect(of('ysmeer', 'Q')).toEqual({ primary: 'bolt', badges: ['endArea', 'slow'] });
    expect(of('lumeth', 'M2')).toEqual({ primary: 'bolt', badges: ['allies', 'hot'] });
    expect(of('durnhal', 'SPACE')).toEqual({ primary: 'dash', badges: ['endArea'] });
    expect(of('hargrim', 'R')).toEqual({ primary: 'shield', badges: ['haste'] });
    expect(of('wrenna', 'R')).toEqual({ primary: 'counter', badges: [] });
    expect(of('skerrow', 'F')).toEqual({ primary: 'teleport', badges: ['control'] });
  });

  // The spec (2026-12-07-aim-preview-and-icons-design.md, section 10) counted 3 (Quillon) to 7
  // (Hargrim) different glyphs per kit by type and placement, 44 of 63 in all, 48 with the marks of
  // pierce, ally effects, end area and area targets. These pieces add the status family and a
  // dash's end area, and read the first effect with a place as the primary glyph, so the counts
  // differ: 5 (Brimwick) to 7 (Durnhal, Hargrim, Lumeth, Skerrow), 57 of 63 in all.
  it('pins the number of different glyphs in the seven slots of each kit', () => {
    const counts = Object.fromEntries(
      KITS.map((kit) => [
        kit.id,
        new Set(SLOTS.map((slot) => JSON.stringify(abilityGlyph(kit.slots[slot])))).size,
      ]),
    );
    expect(counts).toEqual({
      brimwick: 5,
      durnhal: 7,
      hargrim: 7,
      lumeth: 7,
      ondrel: 6,
      quillon: 6,
      skerrow: 7,
      wrenna: 6,
      ysmeer: 6,
    });
    expect(Object.values(counts).reduce((sum, n) => sum + n, 0)).toBe(57);
  });

  it('pins the primary glyphs alone: the count of different ones in each kit and in all', () => {
    const counts = KITS.map((kit) => new Set(SLOTS.map((slot) => abilityGlyph(kit.slots[slot]).primary)).size);
    expect(counts).toEqual([4, 5, 6, 4, 4, 3, 4, 4, 4]);
    const all = new Set(KITS.flatMap((kit) => SLOTS.map((slot) => abilityGlyph(kit.slots[slot]).primary)));
    expect(all.size).toBe(9);
  });
});
