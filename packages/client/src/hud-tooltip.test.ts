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
import { HudTooltips, tooltipModels } from './hud-tooltip';
import { fake, type Fake } from './test-fake';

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

/** A box whose rectangle a test moves, counting every read of it. */
function box(left: number, top: number, right: number, bottom: number) {
  return {
    reads: 0,
    rect: { left, top, right, bottom },
    getBoundingClientRect() {
      this.reads++;
      return this.rect;
    },
  };
}

/** Seven boxes in a row, 10 wide and 10 high, 2 apart, from x = 100 and y = 500. */
function rig() {
  const boxes = SLOTS.map((_, i) => box(100 + i * 12, 500, 110 + i * 12, 510));
  const tips = SLOTS.map(() => fake());
  const tooltips = new HudTooltips(boxes, tips);
  tooltips.measure();
  return { boxes, tips, tooltips };
}

const at = (clientX: number, clientY: number) => ({ clientX, clientY });
const writes = (tips: Fake[]) => tips.map((tip) => tip.log);

describe('HudTooltips', () => {
  it('shows the tooltip of the box under the pointer, and no other', () => {
    const { tips, tooltips } = rig();
    tooltips.update(at(105 + 12 * 3, 505));
    expect(writes(tips)).toEqual([[], [], [], ['data-visible=true'], [], [], []]);
  });

  it('hides the tooltip when the pointer leaves the box', () => {
    const { tips, tooltips } = rig();
    tooltips.update(at(105, 505));
    tooltips.update(at(105, 400));
    expect(tips[0]?.log).toEqual(['data-visible=true', 'data-visible=false']);
  });

  it('hides the old tooltip and shows the new one when the pointer moves to another box', () => {
    const { tips, tooltips } = rig();
    tooltips.update(at(105, 505));
    tooltips.update(at(117, 505));
    expect(tips[0]?.log).toEqual(['data-visible=true', 'data-visible=false']);
    expect(tips[1]?.log).toEqual(['data-visible=true']);
  });

  it('shows nothing in the gap between two boxes, nor before the first pointer move', () => {
    const { tips, tooltips } = rig();
    tooltips.update(null);
    tooltips.update(at(111, 505));
    expect(writes(tips)).toEqual(SLOTS.map(() => []));
  });

  it('counts the left and top edge of a box in and the right and bottom edge out', () => {
    const { tips, tooltips } = rig();
    tooltips.update(at(100, 500));
    expect(tips[0]?.log).toEqual(['data-visible=true']);
    tooltips.update(at(110, 505));
    expect(tips[0]?.log).toEqual(['data-visible=true', 'data-visible=false']);
  });

  it('writes nothing while the pointer rests, nor while it moves inside the same box', () => {
    const { tips, tooltips } = rig();
    const pointer = at(105, 505);
    tooltips.update(pointer);
    tooltips.update(pointer);
    tooltips.update(at(106, 507));
    expect(tips[0]?.log).toEqual(['data-visible=true']);
  });

  it('reads no rectangle in an update, only in measure', () => {
    const { boxes, tooltips } = rig();
    expect(boxes.map((entry) => entry.reads)).toEqual(SLOTS.map(() => 1));
    tooltips.update(at(105, 505));
    tooltips.update(at(117, 505));
    tooltips.update(at(0, 0));
    expect(boxes.map((entry) => entry.reads)).toEqual(SLOTS.map(() => 1));
  });

  it('follows the boxes after a measure, also for a pointer that did not move', () => {
    const { boxes, tips, tooltips } = rig();
    const pointer = at(105, 505);
    tooltips.update(pointer);
    // A resize moves the first box away from the resting pointer, and the second under it.
    (boxes[0] as { rect: object }).rect = { left: 300, top: 500, right: 310, bottom: 510 };
    (boxes[1] as { rect: object }).rect = { left: 100, top: 500, right: 110, bottom: 510 };
    tooltips.measure();
    tooltips.update(pointer);
    expect(tips[0]?.log).toEqual(['data-visible=true', 'data-visible=false']);
    expect(tips[1]?.log).toEqual(['data-visible=true']);
  });

  it('hides on hide, and shows again at the next update of a pointer that still rests there', () => {
    const { tips, tooltips } = rig();
    const pointer = at(105, 505);
    tooltips.update(pointer);
    tooltips.hide();
    expect(tips[0]?.log).toEqual(['data-visible=true', 'data-visible=false']);
    tooltips.hide();
    expect(tips[0]?.log).toHaveLength(2);
    tooltips.update(pointer);
    expect(tips[0]?.log).toEqual(['data-visible=true', 'data-visible=false', 'data-visible=true']);
  });

  it('has nothing to do for a champion without models: no boxes, no tooltips', () => {
    const tooltips = new HudTooltips([], []);
    tooltips.measure();
    tooltips.update(at(1, 1));
    tooltips.hide();
    expect(tooltips.shown).toBe(-1);
  });
});
