import { SLOTS, type KitDef } from '@claudeline/sim';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { abilityStats } from '../ability-stats';
import { DEFAULT_BINDINGS } from '../bindings';
import { ROSTER_IDS } from '../roster';
import { needs, reading, slotKey } from './abilities';

const kitOf = (id: string) => JSON.parse(readFileSync(new URL(`../../../../data/kits/${id}.json`, import.meta.url), 'utf8')) as KitDef;

describe('slotKey', () => {
  it('names the mouse buttons and the bound keys', () => {
    expect(slotKey('M1', DEFAULT_BINDINGS)).toBe('Left click');
    expect(slotKey('M2', DEFAULT_BINDINGS)).toBe('Right click');
    expect(slotKey('SPACE', DEFAULT_BINDINGS)).toBe('Space');
    expect(slotKey('E', { ...DEFAULT_BINDINGS, E: 'KeyT' })).toBe('T');
  });
});

describe('needs', () => {
  it('says the energy of the ultimate and the cooldown of every ability, each in one piece', () => {
    for (const id of ROSTER_IDS) {
      const kit = kitOf(id);
      for (const slot of SLOTS) {
        const text = needs(abilityStats(kit, slot, false));
        const plain = text.replaceAll('\u00a0', ' ');
        expect(plain, `${id} ${slot}`).toMatch(/^(\d+ energy, )?[\d.]+ s cooldown\.$/);
        expect(plain.includes('energy'), `${id} ${slot}`).toBe(slot === 'F');
        // The only place to break is between the two parts.
        expect(text.split(' ').length, `${id} ${slot}`).toBe(slot === 'F' ? 2 : 1);
      }
    }
  });
});

describe('reading', () => {
  it('points the ring at the height of the row', () => {
    const first = reading(0);
    expect(first.degrees).toBeCloseTo(76.8, 1);
    expect(first.x).toBeCloseTo(865.7, 1);
    expect(first.y).toBe(263.5);
    const last = reading(6);
    expect(last.degrees).toBeCloseTo(116.9, 1);
    expect(last.y).toBe(425.5);
  });
});
