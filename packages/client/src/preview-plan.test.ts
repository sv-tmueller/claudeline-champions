import { describe, expect, it } from 'vitest';
import type { AbilitySpec, KitDef } from '@claudeline/sim';
import brimwickJson from '../../../data/kits/brimwick.json';
import durnhalJson from '../../../data/kits/durnhal.json';
import hargrimJson from '../../../data/kits/hargrim.json';
import lumethJson from '../../../data/kits/lumeth.json';
import ondrelJson from '../../../data/kits/ondrel.json';
import quillonJson from '../../../data/kits/quillon.json';
import skerrowJson from '../../../data/kits/skerrow.json';
import wrennaJson from '../../../data/kits/wrenna.json';
import ysmeerJson from '../../../data/kits/ysmeer.json';
import { planAbility } from './preview-plan';
import type { PreviewShape } from './preview-plan';

// The numbers below are read off the kit files by hand on purpose (speed times lifetime over the
// tick rate, and so on): the module reads the kit data, and these cases hold it to the documents.

const kitOf = (json: unknown): KitDef => json as KitDef;
const BRIMWICK = kitOf(brimwickJson);
const DURNHAL = kitOf(durnhalJson);
const HARGRIM = kitOf(hargrimJson);
const LUMETH = kitOf(lumethJson);
const ONDREL = kitOf(ondrelJson);
const QUILLON = kitOf(quillonJson);
const SKERROW = kitOf(skerrowJson);
const WRENNA = kitOf(wrennaJson);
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

describe('planAbility, an area', () => {
  it("plans Hargrim's Ground Slam as a circle of 2 m, 2.5 m ahead of her", () => {
    const plan = planAbility('M2', false, HARGRIM.slots.M2);
    expect(plan.shapes).toHaveLength(1);
    expect(plan.shapes[0]).toMatchObject({
      kind: 'area',
      steps: [],
      reach: 'fixed',
      reachMeters: 2.5,
      radius: 2,
    });
  });

  it("plans Brimwick's M2 as a circle that slides to the aim and stops at 9 m, and its EX variant at 2 m", () => {
    expect(planAbility('M2', false, BRIMWICK.slots.M2).shapes[0]).toMatchObject({
      kind: 'area',
      reach: 'aim',
      reachMeters: 9,
      radius: 1.5,
    });
    expect(planAbility('M2', true, BRIMWICK.slots.M2.ex as AbilitySpec).shapes[0]).toMatchObject({
      reach: 'aim',
      reachMeters: 9,
      radius: 2,
    });
  });

  it("plans Ondrel's Q as two circles of 2.5 m on her, in the order of the data", () => {
    const plan = planAbility('Q', false, ONDREL.slots.Q);
    expect(plan.shapes.map((s) => [s.kind, s.reach, s.radius])).toEqual([
      ['area', 'none', 2.5],
      ['area', 'none', 2.5],
    ]);
  });
});

describe('planAbility, a melee arc', () => {
  it("plans Hargrim's M1 as a wedge of 2.5 m with the half-angle of 100 degrees", () => {
    const [wedge] = planAbility('M1', false, HARGRIM.slots.M1).shapes;
    expect(wedge).toMatchObject({ kind: 'wedge', steps: [], reach: 'none', radius: 2.5 });
    expect((wedge as PreviewShape).cosHalfAngle).toBe(0.6427876097);
    expect(((wedge as PreviewShape).halfAngle * 180) / Math.PI).toBeCloseTo(50, 6);
  });

  it("plans Skerrow's F arc as a full circle: a half-angle of 180 degrees", () => {
    const wedge = planAbility('F', false, SKERROW.slots.F).shapes[1] as PreviewShape;
    expect(wedge.kind).toBe('wedge');
    expect(wedge.cosHalfAngle).toBe(-1);
    expect(wedge.halfAngle).toBe(Math.PI);
  });
});

describe('planAbility, a dash', () => {
  it("plans Hargrim's SPACE as a lane of 1 m by 5 m with a ring of 0.5 m at its end", () => {
    const plan = planAbility('SPACE', false, HARGRIM.slots.SPACE);
    expect(plan.shapes).toHaveLength(1);
    expect(plan.shapes[0]).toMatchObject({
      kind: 'dash',
      steps: [],
      reach: 'fixed',
      reachMeters: 5,
      width: 1,
      radius: 0.5,
    });
  });

  it("draws the effects in a dash's then from the landing point: Durnhal's SPACE circle follows the dash", () => {
    const plan = planAbility('SPACE', false, DURNHAL.slots.SPACE);
    expect(plan.shapes.map((s) => s.kind)).toEqual(['dash', 'area']);
    expect(plan.shapes[1]).toMatchObject({
      reach: 'none',
      radius: 1.5,
      steps: [{ type: 'dash', distance: 5 }],
    });
  });

  it("draws an effect listed after a top-level dash from the start point: Ondrel's SPACE circle", () => {
    const plan = planAbility('SPACE', false, ONDREL.slots.SPACE);
    expect(plan.shapes.map((s) => [s.kind, s.steps])).toEqual([
      ['dash', []],
      ['area', []],
    ]);
  });

  it('plans the EX variant of a dash with its own distance and the area at its end', () => {
    const ex = HARGRIM.slots.SPACE.ex as AbilitySpec;
    const plan = planAbility('SPACE', true, ex);
    expect(plan.shapes.map((s) => s.kind)).toEqual(['dash', 'area']);
    expect(plan.shapes[0]).toMatchObject({ reachMeters: 7 });
    expect(plan.shapes[1]?.steps).toEqual([{ type: 'dash', distance: 7 }]);
  });
});

describe('planAbility, a teleport', () => {
  it("plans Quillon's SPACE as a landing ring and a line, 4 m out whatever the aim", () => {
    const plan = planAbility('SPACE', false, QUILLON.slots.SPACE);
    expect(plan.shapes).toHaveLength(1);
    expect(plan.shapes[0]).toMatchObject({ kind: 'teleport', steps: [], reach: 'fixed', reachMeters: 4, radius: 0.5 });
  });

  it("plans Skerrow's R as a teleport up to 5 m that stops at the aim", () => {
    const [tele] = planAbility('R', false, SKERROW.slots.R).shapes;
    expect(tele).toMatchObject({ kind: 'teleport', reach: 'aim', reachMeters: 5 });
  });

  it("draws the arc after Skerrow's F teleport from the landing point", () => {
    const plan = planAbility('F', false, SKERROW.slots.F);
    expect(plan.shapes.map((s) => s.kind)).toEqual(['teleport', 'wedge']);
    expect(plan.shapes[1]?.steps).toEqual([{ type: 'teleport', range: 8, fixed: false }]);
  });
});

describe('planAbility, effects with no place', () => {
  it("plans nothing for Wrenna's counter-spending projectile but the lane: the spend is a marker", () => {
    const plan = planAbility('E', false, WRENNA.slots.E);
    expect(plan.shapes.map((s) => s.kind)).toEqual(['lane']);
  });

  it("plans only the self ring for Wrenna's R, a spend of the cooldown kind and a shield", () => {
    const plan = planAbility('R', false, WRENNA.slots.R);
    expect(plan.shapes.map((s) => [s.kind, s.show])).toEqual([['self', 'always']]);
  });

  it("plans only the self ring for Hargrim's R, a shield and a status", () => {
    const plan = planAbility('R', false, HARGRIM.slots.R);
    expect(plan.shapes.map((s) => [s.kind, s.radius])).toEqual([['self', 0.5]]);
  });

  it('plans only the self ring for a top-level heal, which no shipped kit has', () => {
    const heal: AbilitySpec = { windupTicks: 0, movement: 'free', effects: [{ type: 'heal', amount: 5 }] };
    expect(planAbility('R', false, heal).shapes.map((s) => s.kind)).toEqual(['self']);
  });

  it('plans only the self ring for a spend of the damage kind alone', () => {
    const spend: AbilitySpec = {
      windupTicks: 0,
      movement: 'free',
      effects: [{ type: 'consumeCounter', bonusDamagePerStack: 4 }],
    };
    expect(planAbility('R', false, spend).shapes.map((s) => s.kind)).toEqual(['self']);
  });

  it('adds no self ring to an ability that has a shape, with a status beside it', () => {
    const plan = planAbility('R', false, BRIMWICK.slots.R);
    expect(plan.shapes.map((s) => s.kind)).toEqual(['area']);
  });
});

describe('planAbility, a projectile with ally effects', () => {
  it("plans Lumeth's M1 lane to give way to a self ring when she aims at herself", () => {
    const plan = planAbility('M1', false, LUMETH.slots.M1);
    expect(plan.shapes.map((s) => [s.kind, s.show])).toEqual([
      ['lane', 'unlessSelfAim'],
      ['self', 'onSelfAim'],
    ]);
    expect(plan.shapes[1]).toMatchObject({ steps: [], radius: 0.5 });
  });
});
