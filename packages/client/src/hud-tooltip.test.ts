import { describe, expect, it } from 'vitest';
import { EX_ENERGY_COST, SLOTS } from '@claudeline/sim';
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
import { ABILITY_TEXT } from './ability-text';
import { abilityStats } from './ability-stats';
import { tooltipModels } from './hud-tooltip';

const KITS: readonly KitDef[] = [
  hargrimJson,
  quillonJson,
  lumethJson,
  skerrowJson,
  ondrelJson,
  brimwickJson,
  durnhalJson,
  wrennaJson,
  ysmeerJson,
] as unknown as KitDef[];

describe('tooltipModels', () => {
  it('has one model per slot, in HUD order, for every kit', () => {
    for (const kit of KITS) {
      expect(tooltipModels(KITS, kit.id).map((model) => model.slot), kit.id).toEqual([...SLOTS]);
    }
  });

  it('takes the key label, the name and the description from the ability text', () => {
    const models = tooltipModels(KITS, 'quillon');
    expect(models[0]).toMatchObject({
      key: 'M1',
      name: 'Rod Bolt',
      text: ABILITY_TEXT['quillon']?.slots.M1.text,
    });
    expect(models[2]).toMatchObject({ key: 'SPACE', name: 'Skip' });
  });

  it('takes the stat rows from abilityStats, never from a copy', () => {
    for (const kit of KITS) {
      for (const model of tooltipModels(KITS, kit.id)) {
        expect(model.rows, `${kit.id} ${model.slot}`).toEqual(abilityStats(kit, model.slot, false));
      }
    }
  });

  it('has an EX line on exactly the slots of the kit ex, with the key, the sim cost and the text', () => {
    for (const kit of KITS) {
      const withEx = tooltipModels(KITS, kit.id).filter((model) => model.ex !== null);
      expect(withEx.map((model) => model.slot), kit.id).toEqual(SLOTS.filter((slot) => kit.slots[slot].ex !== undefined));
      for (const model of withEx) {
        expect(model.ex, `${kit.id} ${model.slot}`).toEqual({
          key: `Shift + ${model.slot}`,
          cost: `${EX_ENERGY_COST} energy`,
          text: ABILITY_TEXT[kit.id]?.ex[model.slot],
        });
      }
    }
  });

  it('has no model for a champion without a kit or without text', () => {
    expect(tooltipModels(KITS, 'placeholder')).toEqual([]);
    expect(tooltipModels([], 'hargrim')).toEqual([]);
  });
});
