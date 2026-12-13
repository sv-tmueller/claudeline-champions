import { describe, expect, it } from 'vitest';
import { createMatch, hasLineOfSight, parseArenaDef } from '@claudeline/sim';
import type { AbilitySpec, KitDef, TeamId } from '@claudeline/sim';
import arena01Json from '../../../data/arenas/arena01.json';
import brimwickJson from '../../../data/kits/brimwick.json';
import durnhalJson from '../../../data/kits/durnhal.json';
import hargrimJson from '../../../data/kits/hargrim.json';
import lumethJson from '../../../data/kits/lumeth.json';
import ondrelJson from '../../../data/kits/ondrel.json';
import quillonJson from '../../../data/kits/quillon.json';
import skerrowJson from '../../../data/kits/skerrow.json';
import wrennaJson from '../../../data/kits/wrenna.json';
import ysmeerJson from '../../../data/kits/ysmeer.json';
import { createPlacement, placePlan, planAbility } from './preview-plan';
import type { BlockTest, PlacedShape, PreviewPlan, PreviewShape } from './preview-plan';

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

/** The shapes placed for a plan, from a caster at (x, y) in meters aiming at (aimX, aimY) in meters. */
function place(
  plan: PreviewPlan,
  caster: { x: number; y: number; team?: TeamId },
  aim: { x: number; y: number },
  blocked: BlockTest = () => false,
): PlacedShape[] {
  const out = createPlacement(plan.shapes.length);
  placePlan(plan, out, caster.x, caster.y, caster.team ?? 'A', Math.round(aim.x * 100), Math.round(aim.y * 100), blocked);
  return out.shapes.slice(0, out.count);
}

describe('placePlan, a lane and an area', () => {
  it("lays Brimwick's M1 lane from the caster along the direction to the aim, 11 m long", () => {
    const [lane] = place(planAbility('M1', false, BRIMWICK.slots.M1), { x: 1, y: 2 }, { x: 1, y: 7 });
    expect(lane).toMatchObject({ x: 1, y: 2, dirX: 0, dirY: 1, length: 11 });
    expect(lane?.endX).toBeCloseTo(1, 12);
    expect(lane?.endY).toBeCloseTo(13, 12);
  });

  it('takes the team forward direction when the aim is on the caster: +x for A and -x for B', () => {
    const plan = planAbility('M1', false, BRIMWICK.slots.M1);
    expect(place(plan, { x: 3, y: 3 }, { x: 3, y: 3 })[0]).toMatchObject({ dirX: 1, dirY: 0 });
    expect(place(plan, { x: 3, y: 3, team: 'B' }, { x: 3, y: 3 })[0]).toMatchObject({ dirX: -1, dirY: 0 });
  });

  it("puts the circle of Hargrim's Ground Slam 2.5 m ahead, whatever the aim distance", () => {
    const plan = planAbility('M2', false, HARGRIM.slots.M2);
    for (const far of [0.4, 3, 30]) {
      const [circle] = place(plan, { x: 0, y: 0 }, { x: 0, y: far });
      expect(circle).toMatchObject({ x: 0, y: 2.5, endY: 2.5, length: 2.5 });
    }
  });

  it("slides the circle of Brimwick's M2 to the cursor and stops it at 9 m", () => {
    const plan = planAbility('M2', false, BRIMWICK.slots.M2);
    expect(place(plan, { x: 0, y: 0 }, { x: 4, y: 0 })[0]).toMatchObject({ x: 4, y: 0 });
    expect(place(plan, { x: 0, y: 0 }, { x: 9, y: 0 })[0]).toMatchObject({ x: 9, y: 0 });
    expect(place(plan, { x: 0, y: 0 }, { x: 30, y: 0 })[0]).toMatchObject({ x: 9, y: 0 });
  });

  it('puts the circle on the caster for a self placement, and at her feet when the aim is on her', () => {
    const plan = planAbility('Q', false, HARGRIM.slots.Q);
    expect(place(plan, { x: 2, y: -3 }, { x: 9, y: 9 })[0]).toMatchObject({ x: 2, y: -3 });
    const aimOnHer = planAbility('M2', false, BRIMWICK.slots.M2);
    expect(place(aimOnHer, { x: 2, y: -3 }, { x: 2, y: -3 })[0]).toMatchObject({ x: 2, y: -3 });
  });

  it("puts the circle at the end of the lane for Ysmeer's Q end area", () => {
    const placed = place(planAbility('Q', false, YSMEER.slots.Q), { x: 0, y: 0 }, { x: 0, y: -5 });
    expect(placed.map((p) => p.shape.kind)).toEqual(['lane', 'endArea']);
    expect(placed[1]?.x).toBeCloseTo(0, 12);
    expect(placed[1]?.y).toBeCloseTo(-10, 12);
  });

  it("lays Hargrim's M1 wedge on the caster along the direction", () => {
    const [wedge] = place(planAbility('M1', false, HARGRIM.slots.M1), { x: 1, y: 1 }, { x: 4, y: 5 });
    expect(wedge).toMatchObject({ x: 1, y: 1 });
    expect(wedge?.dirX).toBeCloseTo(0.6, 12);
    expect(wedge?.dirY).toBeCloseTo(0.8, 12);
  });
});

describe('placePlan, a dash and a teleport', () => {
  it("lays Durnhal's dash 5 m along the direction and its circle at the landing point", () => {
    const placed = place(planAbility('SPACE', false, DURNHAL.slots.SPACE), { x: 0, y: 0 }, { x: 0, y: 1 });
    expect(placed.map((p) => p.shape.kind)).toEqual(['dash', 'area']);
    expect(placed[0]).toMatchObject({ x: 0, y: 0, endX: 0, endY: 5, length: 5 });
    expect(placed[1]).toMatchObject({ x: 0, y: 5 });
  });

  it('goes the full dash distance and does not clamp to a near aim', () => {
    const [dash] = place(planAbility('SPACE', false, DURNHAL.slots.SPACE), { x: 0, y: 0 }, { x: 0, y: 1 });
    expect(dash?.endY).toBe(5);
  });

  it('puts the circle of a dash end on the dash line, along the direction to the aim from the start', () => {
    const ex = HARGRIM.slots.SPACE.ex as AbilitySpec;
    const placed = place(planAbility('SPACE', true, ex), { x: 0, y: 0 }, { x: 3, y: 4 });
    expect(placed[1]?.x).toBeCloseTo(4.2, 12);
    expect(placed[1]?.y).toBeCloseTo(5.6, 12);
  });

  it("keeps an effect listed after a top-level dash at the start point: Ondrel's SPACE circle", () => {
    const placed = place(planAbility('SPACE', false, ONDREL.slots.SPACE), { x: 1, y: 1 }, { x: 9, y: 1 });
    expect(placed[1]).toMatchObject({ x: 1, y: 1 });
  });

  it("lands Quillon's fixed teleport 4 m out even when the aim is nearer", () => {
    const [tele] = place(planAbility('SPACE', false, QUILLON.slots.SPACE), { x: 0, y: 0 }, { x: 1, y: 0 });
    expect(tele).toMatchObject({ x: 0, y: 0, endX: 4, endY: 0, length: 4 });
  });

  it("stops Skerrow's R teleport at the aim, up to 5 m", () => {
    const plan = planAbility('R', false, SKERROW.slots.R);
    expect(place(plan, { x: 0, y: 0 }, { x: 0, y: 3 })[0]).toMatchObject({ endX: 0, endY: 3, length: 3 });
    expect(place(plan, { x: 0, y: 0 }, { x: 0, y: 30 })[0]).toMatchObject({ endX: 0, endY: 5, length: 5 });
  });

  it("draws the arc after Skerrow's F teleport from the landing point, taking the direction again from there", () => {
    const plan = planAbility('F', false, SKERROW.slots.F);
    const far = place(plan, { x: 0, y: 0 }, { x: 0, y: 20 });
    expect(far.map((p) => p.shape.kind)).toEqual(['teleport', 'wedge']);
    expect(far[1]).toMatchObject({ x: 0, y: 8, dirX: 0, dirY: 1 });
    // The aim is where she lands: no direction from there, so the team's forward direction.
    const onLanding = place(plan, { x: 0, y: 0 }, { x: 0, y: 5 });
    expect(onLanding[1]).toMatchObject({ x: 0, y: 5, dirX: 1, dirY: 0 });
    expect(place(plan, { x: 0, y: 0, team: 'B' }, { x: 0, y: 5 })[1]).toMatchObject({ dirX: -1, dirY: 0 });
  });

  it('flags a teleport blocked by what the block test says of the segment from her to the landing', () => {
    const seen: [number, number, number, number][] = [];
    const block: BlockTest = (from, to) => {
      seen.push([from.x, from.y, to.x, to.y]);
      return true;
    };
    const plan = planAbility('F', false, SKERROW.slots.F);
    const placed = place(plan, { x: 0, y: 0 }, { x: 0, y: 20 }, block);
    expect(placed[0]?.blocked).toBe(true);
    // Only the teleport asks: the arc after it is no segment.
    expect(seen).toEqual([[0, 0, 0, 8]]);
    expect(placed[1]?.blocked).toBe(false);
    expect(place(plan, { x: 0, y: 0 }, { x: 0, y: 20 })[0]?.blocked).toBe(false);
  });

  it('can bind the sim hasLineOfSight as the block test', () => {
    const state = createMatch(
      { teamSize: 2, players: ['a', 'b', 'c', 'd'].map((id, i) => ({ championId: id, team: i < 2 ? 'A' : 'B' })) },
      parseArenaDef(arena01Json),
      1,
    );
    const block: BlockTest = (from, to) => !hasLineOfSight(state, from, to);
    const plan = planAbility('SPACE', false, QUILLON.slots.SPACE);
    // The pillar at the arena centre (0, 0, r 1.5) lies between x = -1.5 and x = 1.5 on this line.
    expect(place(plan, { x: -2, y: 0 }, { x: 5, y: 0 }, block)[0]?.blocked).toBe(true);
    expect(place(plan, { x: -2, y: 4 }, { x: 5, y: 4 }, block)[0]?.blocked).toBe(false);
  });
});

describe('placePlan, the self ring', () => {
  it('places the ring of an ability with no shape on the caster', () => {
    const placed = place(planAbility('R', false, HARGRIM.slots.R), { x: 4, y: 5 }, { x: 0, y: 0 });
    expect(placed).toHaveLength(1);
    expect(placed[0]).toMatchObject({ x: 4, y: 5 });
    expect(placed[0]?.shape.kind).toBe('self');
  });

  it("swaps Lumeth's M1 lane for the self ring when the aim is within 0.5 m of her, the boundary included", () => {
    const plan = planAbility('M1', false, LUMETH.slots.M1);
    const kinds = (aimX: number): string[] => place(plan, { x: 0, y: 0 }, { x: aimX, y: 0 }).map((p) => p.shape.kind);
    expect(kinds(0)).toEqual(['self']);
    expect(kinds(0.5)).toEqual(['self']);
    expect(kinds(0.51)).toEqual(['lane']);
    expect(kinds(6)).toEqual(['lane']);
  });

  it('measures the self aim from where the effect fires: after a teleport, from the landing', () => {
    const spec: AbilitySpec = {
      windupTicks: 0,
      movement: 'free',
      effects: [
        { type: 'teleport', range: 4, fixed: true },
        {
          type: 'projectile',
          speed: 10,
          radius: 0.2,
          lifetimeTicks: 30,
          pierce: false,
          effects: [{ type: 'damage', amount: 1 }],
          allyEffects: [{ type: 'heal', amount: 1 }],
        },
      ],
    };
    const plan = planAbility('M1', false, spec);
    // Aim 4.3 m out: 4.3 m from her now, 0.3 m from where she will stand.
    expect(place(plan, { x: 0, y: 0 }, { x: 4.3, y: 0 }).map((p) => p.shape.kind)).toEqual(['teleport', 'self']);
    expect(place(plan, { x: 0, y: 0 }, { x: 9, y: 0 }).map((p) => p.shape.kind)).toEqual(['teleport', 'lane']);
  });
});

describe('placePlan, the placement', () => {
  it('reuses its records: a second call writes into the same objects', () => {
    const plan = planAbility('SPACE', false, DURNHAL.slots.SPACE);
    const out = createPlacement(plan.shapes.length);
    placePlan(plan, out, 0, 0, 'A', 0, 100, () => false);
    const first = [...out.shapes];
    placePlan(plan, out, 1, 1, 'A', 100, 100, () => false);
    first.forEach((record, i) => expect(out.shapes[i]).toBe(record));
    expect(out.count).toBe(2);
  });
});
