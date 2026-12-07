import { describe, expect, it } from 'vitest';
import { EX_ENERGY_COST, SLOTS } from '@claudeline/sim';
import { ABILITY_TEXT } from './ability-text';
import { kitPanelLines } from './kit-panel';
import { ROSTER_IDS } from './roster';

describe('kitPanelLines', () => {
  it("lists Hargrim's seven slots in HUD order, each EX line right under its base ability", () => {
    expect(kitPanelLines('hargrim').map((line) => line.key)).toEqual([
      'M1',
      'M2',
      'Shift + M2',
      'SPACE',
      'Shift + SPACE',
      'Q',
      'E',
      'R',
      'F',
    ]);
  });

  it('gives a base line the key label, the name and the description of the table, and no cost', () => {
    const line = kitPanelLines('quillon')[0];
    expect(line).toEqual({
      slot: 'M1',
      ex: false,
      key: 'M1',
      name: 'Rod Bolt',
      text: ABILITY_TEXT['quillon']?.slots.M1.text,
      cost: null,
    });
  });

  it('marks an EX line with Shift and reads its cost from the sim, not from a typed number', () => {
    const ex = kitPanelLines('quillon').filter((line) => line.ex);
    expect(ex.map((line) => [line.slot, line.key, line.name])).toEqual([
      ['M2', 'Shift + M2', 'Bind Shot EX'],
      ['E', 'Shift + E', 'Lance EX'],
    ]);
    for (const line of ex) expect(line.cost).toBe(`${EX_ENERGY_COST} energy`);
    expect(ex[0]?.text).toBe(ABILITY_TEXT['quillon']?.ex.M2);
  });

  it('gives every champion seven base lines and two EX lines', () => {
    for (const id of ROSTER_IDS) {
      const lines = kitPanelLines(id);
      expect(lines.filter((line) => !line.ex).map((line) => line.slot), id).toEqual([...SLOTS]);
      expect(lines.filter((line) => line.ex), id).toHaveLength(2);
    }
  });

  it('gives an unknown champion no lines', () => {
    expect(kitPanelLines('placeholder')).toEqual([]);
  });
});
