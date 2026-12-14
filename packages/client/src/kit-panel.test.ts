import { describe, expect, it } from 'vitest';
import { SLOTS } from '@claudeline/sim';
import type { KitDef } from '@claudeline/sim';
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
import { abilityStats } from './ability-stats';
import { ABILITY_TEXT } from './ability-text';
import { kitPanelLines } from './kit-panel';
import { ROSTER_IDS } from './roster';

// The nine kit files, as main.ts reads them with import.meta.glob.
const KITS = [
  brimwickJson,
  durnhalJson,
  hargrimJson,
  lumethJson,
  ondrelJson,
  quillonJson,
  skerrowJson,
  wrennaJson,
  ysmeerJson,
] as unknown as KitDef[];

describe('kitPanelLines', () => {
  it("lists Hargrim's seven slots in HUD order, each EX line right under its base ability", () => {
    expect(kitPanelLines('hargrim', KITS).map((line) => line.key)).toEqual([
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

  it('gives a base line the key label, the name and the description of the table', () => {
    const line = kitPanelLines('quillon', KITS)[0];
    expect(line).toMatchObject({
      slot: 'M1',
      ex: false,
      key: 'M1',
      name: 'Rod Bolt',
      text: ABILITY_TEXT['quillon']?.slots.M1.text,
    });
  });

  it('marks an EX line with Shift and gives it the description of the EX table', () => {
    const ex = kitPanelLines('quillon', KITS).filter((line) => line.ex);
    expect(ex.map((line) => [line.slot, line.key, line.name])).toEqual([
      ['M2', 'Shift + M2', 'Bind Shot EX'],
      ['E', 'Shift + E', 'Lance EX'],
    ]);
    expect(ex[0]?.text).toBe(ABILITY_TEXT['quillon']?.ex.M2);
  });

  it('gives every line of every champion exactly the rows of abilityStats for the same kit, so the panel adds no number of its own', () => {
    for (const kit of KITS) {
      for (const line of kitPanelLines(kit.id, KITS)) {
        expect(line.rows, `${kit.id} ${line.key}`).toEqual(abilityStats(kit, line.slot, line.ex));
        expect(line.rows.length, `${kit.id} ${line.key} has rows`).toBeGreaterThan(0);
      }
    }
  });

  it('gives every line of every champion the glyph of its slot, an EX line the one of its base ability', () => {
    for (const kit of KITS) {
      const lines = kitPanelLines(kit.id, KITS);
      expect(lines, kit.id).toHaveLength(9);
      for (const line of lines) {
        expect(line.glyph, `${kit.id} ${line.key} has a glyph`).toEqual(abilityGlyph(kit.slots[line.slot]));
      }
    }
  });

  it('gives a champion whose kit file is missing its lines with no glyph, as with no rows', () => {
    const lines = kitPanelLines('hargrim', KITS.filter((kit) => kit.id !== 'hargrim'));
    for (const line of lines) expect(line.glyph).toBeUndefined();
  });

  it('gives a champion whose kit file is missing its lines with no rows', () => {
    const lines = kitPanelLines('hargrim', KITS.filter((kit) => kit.id !== 'hargrim'));
    expect(lines).toHaveLength(9);
    for (const line of lines) expect(line.rows).toEqual([]);
  });

  it('gives every champion seven base lines and two EX lines', () => {
    for (const id of ROSTER_IDS) {
      const lines = kitPanelLines(id, KITS);
      expect(lines.filter((line) => !line.ex).map((line) => line.slot), id).toEqual([...SLOTS]);
      expect(lines.filter((line) => line.ex), id).toHaveLength(2);
    }
  });

  it('gives an unknown champion no lines', () => {
    expect(kitPanelLines('placeholder', KITS)).toEqual([]);
  });
});
