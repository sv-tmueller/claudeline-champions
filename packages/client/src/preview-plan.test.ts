import { describe, expect, it } from 'vitest';
import type { KitDef } from '@claudeline/sim';
import brimwickJson from '../../../data/kits/brimwick.json';
import ysmeerJson from '../../../data/kits/ysmeer.json';
import { planAbility } from './preview-plan';

// The numbers below are read off the kit files by hand on purpose (speed times lifetime over the
// tick rate, and so on): the module reads the kit data, and these cases hold it to the documents.

const kitOf = (json: unknown): KitDef => json as KitDef;
const BRIMWICK = kitOf(brimwickJson);
const YSMEER = kitOf(ysmeerJson);

describe('planAbility, a projectile', () => {
  it("plans Brimwick's M1 as one lane as long as the flight (20 m/s for 33 ticks) and as wide as the bolt", () => {
    const plan = planAbility('M1', false, BRIMWICK.slots.M1);
    expect(plan.shapes).toHaveLength(1);
    expect(plan.shapes[0]).toMatchObject({
      kind: 'lane',
      steps: [],
      reach: 'fixed',
      reachMeters: 11,
      width: 0.6,
      show: 'always',
    });
  });

  it("plans Ysmeer's Q with a circle of the end area's radius at the lane's end", () => {
    const plan = planAbility('Q', false, YSMEER.slots.Q);
    expect(plan.shapes).toHaveLength(2);
    expect(plan.shapes[0]).toMatchObject({ kind: 'lane', reachMeters: 10, width: 1 });
    expect(plan.shapes[1]).toMatchObject({
      kind: 'endArea',
      steps: [],
      reach: 'fixed',
      reachMeters: 10,
      radius: 2,
    });
  });
});
