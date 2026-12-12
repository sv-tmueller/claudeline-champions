import { describe, expect, it } from 'vitest';
import { EX_ENERGY_COST, SLOTS, TICK_RATE, ULTIMATE_ENERGY_COST } from '@claudeline/sim';
import type { KitDef, Slot } from '@claudeline/sim';
import brimwickJson from '../../../data/kits/brimwick.json';
import durnhalJson from '../../../data/kits/durnhal.json';
import hargrimJson from '../../../data/kits/hargrim.json';
import lumethJson from '../../../data/kits/lumeth.json';
import ondrelJson from '../../../data/kits/ondrel.json';
import quillonJson from '../../../data/kits/quillon.json';
import skerrowJson from '../../../data/kits/skerrow.json';
import wrennaJson from '../../../data/kits/wrenna.json';
import ysmeerJson from '../../../data/kits/ysmeer.json';
import { abilityStats } from './ability-stats';

// The numbers below are the ones of docs/design/roster-v1.md, roster-v2.md and roster-v3.md, typed
// out by hand on purpose: the module reads the kit data, and these tests hold it to the documents.

const kitOf = (json: unknown): KitDef => json as KitDef;
const HARGRIM = kitOf(hargrimJson);
const QUILLON = kitOf(quillonJson);
const LUMETH = kitOf(lumethJson);
const SKERROW = kitOf(skerrowJson);
const ONDREL = kitOf(ondrelJson);
const BRIMWICK = kitOf(brimwickJson);
const DURNHAL = kitOf(durnhalJson);
const WRENNA = kitOf(wrennaJson);
const YSMEER = kitOf(ysmeerJson);
const KITS: readonly KitDef[] = [HARGRIM, QUILLON, LUMETH, SKERROW, ONDREL, BRIMWICK, DURNHAL, WRENNA, YSMEER];

/** The rows as `label: value` lines, one per row, so a mismatch reads as a diff. */
function lines(kit: KitDef, slot: Slot, ex = false): string[] {
  return abilityStats(kit, slot, ex).map((row) => `${row.label}: ${row.value}`);
}

/** The value of the one row with this label; fails when there is none or more than one. */
function value(kit: KitDef, slot: Slot, label: string, ex = false): string {
  const found = abilityStats(kit, slot, ex).filter((row) => row.label === label);
  expect(found).toHaveLength(1);
  return (found[0] as { value: string }).value;
}

function copyOf(kit: KitDef): KitDef {
  return structuredClone(kit);
}

describe('abilityStats, a melee arc', () => {
  it("gives Hargrim's M1 as 12 damage, 2.5 m, a 0.6 s cooldown and a 0.15 s windup, slowed", () => {
    expect(abilityStats(HARGRIM, 'M1', false)).toEqual([
      { label: 'Cooldown', value: '0.6 s' },
      { label: 'Windup', value: '0.15 s, slowed' },
      { label: 'Range', value: '2.5 m' },
      { label: 'Arc', value: '100 degrees' },
      { label: 'Damage', value: '12' },
    ]);
  });

  it('shows a full circle for a cosine of -1', () => {
    const kit = copyOf(HARGRIM);
    const arc = kit.slots.M1.effects[0];
    if (arc?.type !== 'meleeArc') throw new Error('Hargrim M1 is an arc');
    arc.cosHalfAngle = -1;
    expect(value(kit, 'M1', 'Arc')).toBe('360 degrees');
  });
});

describe('abilityStats, an area', () => {
  it("gives Hargrim's Ground Slam as 18 damage, slow 30 percent for 1.5 s, radius 2 m, 2.5 m ahead", () => {
    expect(lines(HARGRIM, 'M2')).toEqual([
      'Cooldown: 6 s',
      'Windup: 0.4 s, slowed',
      'Centre: 2.5 m ahead',
      'Radius: 2 m',
      'Targets: enemies',
      'Damage: 18',
      'Slow: 30% for 1.5 s',
    ]);
  });

  it('gives an EX variant its own numbers, the base cooldown and the EX energy cost', () => {
    expect(lines(HARGRIM, 'M2', true)).toEqual([
      'Cooldown: 6 s',
      'Windup: 0.4 s, slowed',
      `Energy cost: ${EX_ENERGY_COST}`,
      'Centre: 2.5 m ahead',
      'Radius: 2.75 m',
      'Targets: enemies',
      'Damage: 26',
      'Slow: 50% for 2 s',
    ]);
    expect(EX_ENERGY_COST).toBe(25);
  });

  it('gives a self-centred area of allies as a Targets row (Rally Cry, radius 4 m, haste 30 percent for 2 s)', () => {
    expect(lines(HARGRIM, 'Q')).toEqual([
      'Cooldown: 14 s',
      'Windup: 0.2 s, slowed',
      'Centre: around caster',
      'Radius: 4 m',
      'Targets: allies',
      'Haste: 30% for 2 s',
    ]);
  });

  it('names who each area of an ability hits, the second area of Dawnbloom included', () => {
    const rows = abilityStats(LUMETH, 'F', false);
    const targets = rows.filter((row) => row.label === 'Targets').map((row) => row.value);
    expect(targets).toEqual(['allies', 'enemies']);
  });

  it('gives every area, end area and dash-end area of the nine kits a Targets row', () => {
    let areas = 0;
    for (const kit of KITS) {
      for (const slot of SLOTS) {
        const variants = kit.slots[slot].ex === undefined ? [false] : [false, true];
        for (const ex of variants) {
          const rows = abilityStats(kit, slot, ex);
          for (const row of rows) {
            const match = /^(.*)radius$/i.exec(row.label);
            if (match === null) continue;
            // A projectile's own Radius is not an area: its prefix is empty and it has a Range row.
            const prefix = match[1] as string;
            const isArea = prefix !== '' || rows.some((r) => r.label === 'Centre');
            if (!isArea) continue;
            areas += 1;
            expect(
              rows.some((r) => r.label === `${prefix}${prefix === '' ? 'Targets' : 'targets'}`),
              `${kit.id} ${slot} ${String(ex)} ${row.label}`,
            ).toBe(true);
          }
        }
      }
    }
    expect(areas).toBeGreaterThan(10);
  });

  it('names the aim point and its range for an area placed at the aim (Falling Star, 11 m)', () => {
    expect(value(YSMEER, 'M2', 'Centre')).toBe('at the aim, up to 11 m');
  });

  it('gives a fuse in seconds (Falling Star 0.75 s, Supernova 1.5 s)', () => {
    expect(lines(YSMEER, 'M2')).toEqual([
      'Cooldown: 5 s',
      'Windup: 0.4 s, slowed',
      'Centre: at the aim, up to 11 m',
      'Radius: 2 m',
      'Targets: enemies',
      'Fuse: 0.75 s',
      'Damage: 20',
    ]);
    expect(value(YSMEER, 'F', 'Fuse')).toBe('1.5 s');
  });

  it('gives the stun of an EX area (Falling Star EX, radius 2.5 m, stun 0.75 s)', () => {
    expect(value(YSMEER, 'M2', 'Radius', true)).toBe('2.5 m');
    expect(value(YSMEER, 'M2', 'Stun', true)).toBe('0.75 s');
  });

  it('gives a lingering area its amount per pulse, the pulses and the interval (Mire: 8 per pulse, 3 pulses of 1 s)', () => {
    expect(lines(ONDREL, 'M2')).toEqual([
      'Cooldown: 6 s',
      'Windup: 0.4 s, slowed',
      'Centre: at the aim, up to 8 m',
      'Radius: 2 m',
      'Targets: enemies',
      'Duration: 3 s',
      'Pulses: 3 every 1 s',
      'Damage per pulse: 8',
      'Slow: 30% for 1.5 s',
    ]);
  });

  it('gives Arrow Storm as 4 pulses of 12 every 0.5 s', () => {
    expect(value(WRENNA, 'F', 'Pulses')).toBe('4 every 0.5 s');
    expect(value(WRENNA, 'F', 'Damage per pulse')).toBe('12');
    expect(value(WRENNA, 'F', 'Duration')).toBe('2 s');
    expect(value(WRENNA, 'F', 'Slow')).toBe('30% for 1 s');
  });

  it('counts the pulses of an interval that does not divide the duration as the sim does, rounding up', () => {
    const kit = copyOf(ONDREL);
    const area = kit.slots.M2.effects[0];
    if (area?.type !== 'area') throw new Error('Mire is an area');
    area.durationTicks = 100;
    area.intervalTicks = 30;
    expect(value(kit, 'M2', 'Pulses')).toBe('4 every 0.5 s');
  });

  it('gives Dawnbloom as a heal and a heal over time on allies, then a slow on enemies', () => {
    expect(lines(LUMETH, 'F')).toEqual([
      'Cooldown: 10 s',
      'Windup: 0.6 s, slowed',
      `Energy cost: ${ULTIMATE_ENERGY_COST}`,
      'Centre: around caster',
      'Radius: 5 m',
      'Targets: allies',
      'Heal: 30',
      'Heal over time: 5 per 0.5 s for 3 s (30 total)',
      'Centre: around caster',
      'Radius: 5 m',
      'Targets: enemies',
      'Slow: 30% for 2 s',
    ]);
  });

  it('gives the shield an area puts on allies (Aegis Veil, 30 absorb for 4 s, EX 45 for 5 s and haste)', () => {
    expect(value(LUMETH, 'R', 'Shield')).toBe('30 absorb for 4 s');
    expect(value(LUMETH, 'R', 'Shield', true)).toBe('45 absorb for 5 s');
    expect(value(LUMETH, 'R', 'Haste', true)).toBe('20% for 2 s');
  });
});

describe('abilityStats, a projectile', () => {
  it("gives Rod Bolt a 13.93 m range: its speed times its lifetime", () => {
    expect(lines(QUILLON, 'M1')).toEqual([
      'Cooldown: 0.5 s',
      'Windup: 0.1 s, free',
      'Range: 13.93 m',
      'Speed: 22 m/s',
      'Radius: 0.25 m',
      'Damage: 11',
    ]);
  });

  it('gives the range as speed times lifetime for Lance (17.92 m) and Bind Shot (11.9 m)', () => {
    expect(value(QUILLON, 'E', 'Range')).toBe('17.92 m');
    expect(value(QUILLON, 'M2', 'Range')).toBe('11.9 m');
  });

  it('follows the kit when the speed or the lifetime changes', () => {
    const kit = copyOf(QUILLON);
    const bolt = kit.slots.M1.effects[0];
    if (bolt?.type !== 'projectile') throw new Error('Rod Bolt is a projectile');
    bolt.speed = 10;
    bolt.lifetimeTicks = 90;
    expect(value(kit, 'M1', 'Range')).toBe('15 m');
    expect(value(kit, 'M1', 'Speed')).toBe('10 m/s');
  });

  it('says a piercing projectile pierces (Sunspear, 45 damage, slow 40 percent for 2 s, 20 m)', () => {
    expect(lines(QUILLON, 'F')).toEqual([
      'Cooldown: 10 s',
      'Windup: 0.8 s, locked',
      `Energy cost: ${ULTIMATE_ENERGY_COST}`,
      'Range: 20 m',
      'Speed: 25 m/s',
      'Radius: 0.6 m',
      'Pierces: every champion in its path',
      'Damage: 45',
      'Slow: 40% for 2 s',
    ]);
  });

  it('gives the pull of Chain Hook: 4 m toward the caster over 0.2 s, 14 damage, slow 30 percent for 1 s', () => {
    expect(lines(HARGRIM, 'E')).toEqual([
      'Cooldown: 9 s',
      'Windup: 0.3 s, locked',
      'Range: 9 m',
      'Speed: 20 m/s',
      'Radius: 0.4 m',
      'Damage: 14',
      'Knockback: 4 m toward the caster over 0.2 s',
      'Slow: 30% for 1 s',
    ]);
  });

  it('gives a push away from the hit (Comet: 2 m over 0.13 s)', () => {
    expect(value(YSMEER, 'E', 'Knockback')).toBe('2 m away over 0.13 s');
  });

  it('gives a silence (Quiet Dart, 1.5 s)', () => {
    expect(value(SKERROW, 'Q', 'Silence')).toBe('1.5 s');
  });

  it('gives a damage over time as its pulse, its length and its total (Barbed Arrow: 12 over 3 s)', () => {
    expect(value(WRENNA, 'M2', 'Damage over time')).toBe('2 per 0.5 s for 3 s (12 total)');
    expect(value(WRENNA, 'M2', 'Slow', true)).toBe('30% for 2 s');
  });

  it('gives a wound as stacks and a length (Warhammer, 1 stack for 4 s; Last Bastion, 3 stacks for 5 s)', () => {
    expect(value(DURNHAL, 'M1', 'Wound')).toBe('1 stack for 4 s');
    expect(value(DURNHAL, 'F', 'Wound')).toBe('3 stacks for 5 s');
  });

  it('gives what lands on allies as ally rows (Mend Bolt damages 10, heals an ally 10)', () => {
    expect(lines(LUMETH, 'M1')).toEqual([
      'Cooldown: 0.6 s',
      'Windup: 0.1 s, free',
      'Range: 12 m',
      'Speed: 20 m/s',
      'Radius: 0.35 m',
      'Damage: 10',
      'Ally heal: 10',
    ]);
  });

  it('gives the area a projectile leaves where it ends (Gravity Well: 3 pulses of 8 every 0.5 s, slow 30 percent)', () => {
    expect(lines(YSMEER, 'Q')).toEqual([
      'Cooldown: 10 s',
      'Windup: 0.4 s, slowed',
      'Range: 10 m',
      'Speed: 12 m/s',
      'Radius: 0.5 m',
      'Damage: 9',
      'End area radius: 2 m',
      'End area targets: enemies',
      'End area duration: 1.5 s',
      'End area pulses: 3 every 0.5 s',
      'End area damage per pulse: 8',
      'End area slow: 30% for 1 s',
    ]);
  });

  it('gives the one-hit end area of Comet EX as 14 damage in a 2 m radius', () => {
    expect(value(YSMEER, 'E', 'End area damage', true)).toBe('14');
    expect(value(YSMEER, 'E', 'End area radius', true)).toBe('2 m');
    expect(abilityStats(YSMEER, 'E', false).some((row) => row.label.startsWith('End area'))).toBe(false);
  });

  it('gives the fuse of an end area', () => {
    const kit = copyOf(YSMEER);
    const comet = kit.slots.E.effects[0];
    if (comet?.type !== 'projectile') throw new Error('Comet is a projectile');
    comet.endArea = {
      radius: 2,
      durationTicks: 1,
      intervalTicks: 1,
      targets: 'enemies',
      effects: [{ type: 'damage', amount: 14 }],
      fuseTicks: 45,
    };
    expect(value(kit, 'E', 'End area fuse')).toBe('0.75 s');
  });
});

describe('abilityStats, a dash and a teleport', () => {
  it("gives Rush as a 5 m dash in 0.25 s and haste 20 percent for 1.5 s on self, an instant windup", () => {
    expect(lines(HARGRIM, 'SPACE')).toEqual([
      'Cooldown: 7 s',
      'Windup: instant',
      'Dash: 5 m in 0.25 s',
      'Self haste: 20% for 1.5 s',
    ]);
  });

  it('gives what a dash fires where it ends (Rush EX: 12 damage and stun 0.5 s in 1.5 m)', () => {
    expect(lines(HARGRIM, 'SPACE', true)).toEqual([
      'Cooldown: 7 s',
      'Windup: instant',
      `Energy cost: ${EX_ENERGY_COST}`,
      'Dash: 7 m in 0.25 s',
      'Dash end centre: around caster',
      'Dash end radius: 1.5 m',
      'Dash end targets: enemies',
      'Dash end damage: 12',
      'Dash end stun: 0.5 s',
      'Self haste: 30% for 2 s',
    ]);
  });

  it('gives Quarry Break: a 6 m dash in 0.3 s, then 40 damage, stun 1 s and a 3 m push in a 3.5 m radius', () => {
    expect(lines(HARGRIM, 'F')).toEqual([
      'Cooldown: 10 s',
      'Windup: 0.5 s, locked',
      `Energy cost: ${ULTIMATE_ENERGY_COST}`,
      'Dash: 6 m in 0.3 s',
      'Dash end centre: around caster',
      'Dash end radius: 3.5 m',
      'Dash end targets: enemies',
      'Dash end damage: 40',
      'Dash end stun: 1 s',
      'Dash end knockback: 3 m away over 0.17 s',
    ]);
  });

  it('gives an arc at the dash end (Lunge EX: 8 m, then 14 damage within 2 m)', () => {
    expect(value(SKERROW, 'SPACE', 'Dash', true)).toBe('8 m in 0.2 s');
    expect(value(SKERROW, 'SPACE', 'Dash end range', true)).toBe('2 m');
    expect(value(SKERROW, 'SPACE', 'Dash end arc', true)).toBe('90 degrees');
    expect(value(SKERROW, 'SPACE', 'Dash end damage', true)).toBe('14');
  });

  it('gives a fixed teleport as exactly its range (Skip, 4 m)', () => {
    expect(lines(QUILLON, 'SPACE')).toEqual(['Cooldown: 9 s', 'Windup: instant', 'Teleport: 4 m toward the aim']);
  });

  it('gives a teleport that is not fixed as up to its range, with the invulnerability (Vanish Step, 5 m, 0.5 s)', () => {
    expect(lines(SKERROW, 'R')).toEqual([
      'Cooldown: 16 s',
      'Windup: instant',
      'Teleport: up to 5 m toward the aim',
      'Self invulnerable: 0.5 s',
    ]);
  });
});

describe('abilityStats, effects on the caster', () => {
  it('gives a shield and a haste on self (Iron Hide: 40 absorb for 4 s, haste 20 percent for 1.5 s)', () => {
    expect(lines(HARGRIM, 'R')).toEqual([
      'Cooldown: 12 s',
      'Windup: instant',
      'Self shield: 40 absorb for 4 s',
      'Self haste: 20% for 1.5 s',
    ]);
  });

  it('gives a heal on the caster', () => {
    const kit = copyOf(HARGRIM);
    kit.slots.R.effects = [{ type: 'heal', amount: 20 }];
    expect(value(kit, 'R', 'Self heal')).toBe('20');
  });

  it('gives a heal over time on allies as its pulse, its length and its total', () => {
    const kit = copyOf(LUMETH);
    expect(value(kit, 'F', 'Heal over time')).toBe('5 per 0.5 s for 3 s (30 total)');
  });

  it('gives the teams an area hits when it hits everyone', () => {
    const kit = copyOf(HARGRIM);
    const area = kit.slots.Q.effects[0];
    if (area?.type !== 'area') throw new Error('Rally Cry is an area');
    area.targets = 'all';
    expect(value(kit, 'Q', 'Targets')).toBe('everyone');
  });

  it('gives an energy bonus', () => {
    const kit = copyOf(HARGRIM);
    const arc = kit.slots.M1.effects[0];
    if (arc?.type !== 'meleeArc') throw new Error('Hargrim M1 is an arc');
    arc.effects.push({ type: 'energyGain', amount: 5 });
    expect(value(kit, 'M1', 'Bonus energy')).toBe('+5');
  });
});

describe('abilityStats, the counter verbs', () => {
  it('gives the damage verb (Heartseeker: +4 damage per stack spent)', () => {
    expect(lines(WRENNA, 'E')).toEqual([
      'Cooldown: 8 s',
      'Windup: 0.5 s, slowed',
      'Range: 15.83 m',
      'Speed: 25 m/s',
      'Radius: 0.25 m',
      'Damage: 16',
      'Spends counter: +4 damage per stack',
    ]);
  });

  it('gives no counter row for the EX that does not spend (Heartseeker EX pierces, 20 damage)', () => {
    const rows = abilityStats(WRENNA, 'E', true);
    expect(rows.some((row) => row.label === 'Spends counter')).toBe(false);
    expect(value(WRENNA, 'E', 'Pierces', true)).toBe('every champion in its path');
    expect(value(WRENNA, 'E', 'Damage', true)).toBe('20');
  });

  it("gives the cooldown verb (Fade Step: cuts Tumble's cooldown by 2 s per stack, shield 25 for 3 s)", () => {
    expect(lines(WRENNA, 'R')).toEqual([
      'Cooldown: 13 s',
      'Windup: instant',
      'Spends counter: cuts SPACE cooldown by 2 s per stack',
      'Self shield: 25 absorb for 3 s',
    ]);
  });
});

describe('abilityStats, every ability of the nine kits', () => {
  it.each(KITS.map((kit) => [kit.id, kit] as const))('gives %s rows for every slot and EX variant, with no NaN', (_id, kit) => {
    for (const slot of SLOTS) {
      const variants = kit.slots[slot].ex === undefined ? [false] : [false, true];
      for (const ex of variants) {
        const rows = abilityStats(kit, slot, ex);
        expect(rows.length, `${kit.id} ${slot} ${String(ex)}`).toBeGreaterThan(0);
        for (const row of rows) {
          expect(row.label.length).toBeGreaterThan(0);
          expect(row.value.length).toBeGreaterThan(0);
          expect(`${row.label} ${row.value}`).not.toMatch(/NaN|undefined|Infinity/);
        }
      }
    }
  });

  it('gives every EX variant the EX energy cost and no base ability that cost', () => {
    for (const kit of KITS) {
      for (const slot of SLOTS) {
        const base = abilityStats(kit, slot, false).find((row) => row.label === 'Energy cost');
        expect(base?.value, `${kit.id} ${slot}`).toBe(slot === 'F' ? String(ULTIMATE_ENERGY_COST) : undefined);
        if (kit.slots[slot].ex === undefined) continue;
        const ex = abilityStats(kit, slot, true).find((row) => row.label === 'Energy cost');
        expect(ex?.value, `${kit.id} ${slot} EX`).toBe(String(EX_ENERGY_COST));
      }
    }
  });

  it('gives every cooldown as ticks over the tick rate', () => {
    for (const kit of KITS) {
      for (const slot of SLOTS) {
        const expected = `${String(Math.round((kit.slots[slot].cooldownTicks / TICK_RATE) * 100) / 100)} s`;
        expect(value(kit, slot, 'Cooldown')).toBe(expected);
      }
    }
  });

  it('gives a duration of 100 ticks as 1.67 s, two decimals', () => {
    const kit = copyOf(HARGRIM);
    kit.slots.M2.cooldownTicks = 100;
    expect(value(kit, 'M2', 'Cooldown')).toBe('1.67 s');
  });

  it('throws for an EX variant a slot does not have', () => {
    expect(() => abilityStats(HARGRIM, 'M1', true)).toThrow('hargrim has no EX variant on M1');
  });
});
