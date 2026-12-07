import { describe, expect, it } from 'vitest';
import type { KitDef } from '@claudeline/sim';
import { abilityStats } from './ability-stats';
import { HARGRIM_KIT } from './test-kits';

// The numbers below are the ones of docs/design/roster-v1.md, roster-v2.md and roster-v3.md, typed
// out by hand on purpose: the module reads the kit data, and these tests hold it to the documents.

describe('abilityStats, the rows of one slot', () => {
  it("gives Hargrim's M1 as 12 damage, 2.5 m, a 0.6 s cooldown and a 0.15 s windup, slowed", () => {
    expect(abilityStats(HARGRIM_KIT as KitDef, 'M1', false)).toEqual([
      { label: 'Cooldown', value: '0.6 s' },
      { label: 'Windup', value: '0.15 s, slowed' },
      { label: 'Range', value: '2.5 m' },
      { label: 'Arc', value: '100 degrees' },
      { label: 'Damage', value: '12' },
    ]);
  });
});
