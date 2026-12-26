import { describe, expect, it } from 'vitest';
import { SLOTS, createMatch, hasLineOfSight, lineOfSight, parseArenaDef } from '@claudeline/sim';
import type { AbilitySpec, KitDef, Slot, TeamId } from '@claudeline/sim';
import arena01Json from '../../../data/test-arenas/arena01.json';
import arena02Json from '../../../data/test-arenas/arena02.json';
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
import type { AbilityStatRow } from './ability-stats';
import { arenaBlockTest, createPlacement, placePlan, planAbility, planKit } from './preview-plan';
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
    // The teleport asks, and so does the arc after it, about the same segment: the arc starts where the sim's
    // teleport leaves her, which depends on the answer. The arc is no segment itself, so it is never flagged.
    expect(seen).toEqual([
      [0, 0, 0, 8],
      [0, 0, 0, 8],
    ]);
    expect(placed[1]?.blocked).toBe(false);
    expect(place(plan, { x: 0, y: 0 }, { x: 0, y: 20 })[0]?.blocked).toBe(false);
  });

  it("draws the arc after a blocked Skerrow's F teleport from where she stands, as the sim fires it", () => {
    const plan = planAbility('F', false, SKERROW.slots.F);
    const blocked = place(plan, { x: 1, y: 2 }, { x: 1, y: 22 }, () => true);
    // The marker stays at the landing it would have, red; the arc does not go with it.
    expect(blocked[0]).toMatchObject({ endX: 1, endY: 10, blocked: true });
    expect(blocked[1]).toMatchObject({ x: 1, y: 2, dirX: 0, dirY: 1, blocked: false });
    // The aim is 8 m out: no direction from the landing, but 8 m from where she stays.
    expect(place(plan, { x: 1, y: 2 }, { x: 1, y: 10 }, () => true)[1]).toMatchObject({ x: 1, y: 2, dirX: 0, dirY: 1 });
    expect(place(plan, { x: 1, y: 2 }, { x: 1, y: 10 })[1]).toMatchObject({ x: 1, y: 10, dirX: 1, dirY: 0 });
  });

  it('measures the self aim from where she stands when the teleport before the effect is blocked', () => {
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
    // Aim 4.3 m out: 0.3 m from the landing, so the self ring there, but 4.3 m from her when the landing is refused.
    expect(place(plan, { x: 0, y: 0 }, { x: 4.3, y: 0 }, () => true).map((p) => p.shape.kind)).toEqual(['teleport', 'lane']);
    expect(place(plan, { x: 0, y: 0 }, { x: 4.3, y: 0 }, () => false).map((p) => p.shape.kind)).toEqual(['teleport', 'self']);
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

describe('planAbility, the shapes whose place depends on the direction', () => {
  const flags = (kit: KitDef, slot: Slot): [string, boolean][] =>
    planAbility(slot, false, kit.slots[slot]).shapes.map((s) => [s.kind, s.byDirection]);

  it('flags a lane, a wedge, an area ahead, a dash and a fixed teleport', () => {
    expect(flags(BRIMWICK, 'M1')).toEqual([['lane', true]]);
    expect(flags(HARGRIM, 'M1')).toEqual([['wedge', true]]);
    expect(flags(HARGRIM, 'M2')).toEqual([['area', true]]);
    expect(flags(DURNHAL, 'SPACE')).toEqual([
      ['dash', true],
      ['area', true],
    ]);
    expect(flags(QUILLON, 'SPACE')).toEqual([['teleport', true]]);
    expect(flags(YSMEER, 'Q')).toEqual([
      ['lane', true],
      ['endArea', true],
    ]);
  });

  it('leaves the ring, the area on her, the area at the aim and the teleport to the aim unflagged', () => {
    expect(flags(HARGRIM, 'R')).toEqual([['self', false]]);
    expect(flags(HARGRIM, 'Q')).toEqual([['area', false]]);
    expect(flags(BRIMWICK, 'M2')).toEqual([['area', false]]);
    expect(flags(SKERROW, 'R')).toEqual([['teleport', false]]);
  });

  it('flags the arc after a teleport, and an area on her after a dash', () => {
    expect(flags(SKERROW, 'F')).toEqual([
      ['teleport', false],
      ['wedge', true],
    ]);
    // Ondrel's SPACE lists a circle after a top-level dash: it is the dash's, so the direction decides it.
    expect(flags(ONDREL, 'SPACE')[0]).toEqual(['dash', true]);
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

const KITS: readonly KitDef[] = [HARGRIM, QUILLON, LUMETH, SKERROW, ONDREL, BRIMWICK, DURNHAL, WRENNA, YSMEER];

/** Every slot and every EX variant of a kit, with the ability it casts. */
function abilitiesOf(kit: KitDef): { slot: Slot; ex: boolean; spec: AbilitySpec }[] {
  const list: { slot: Slot; ex: boolean; spec: AbilitySpec }[] = [];
  for (const slot of SLOTS) {
    list.push({ slot, ex: false, spec: kit.slots[slot] });
    const ex = kit.slots[slot].ex;
    if (ex !== undefined) list.push({ slot, ex: true, spec: ex });
  }
  return list;
}

describe('planKit', () => {
  it('makes a plan for each of the 7 slots and each of the 2 EX variants of every kit, 81 in all', () => {
    let total = 0;
    for (const kit of KITS) {
      const plans = planKit(kit);
      expect(plans.all).toHaveLength(9);
      for (const slot of SLOTS) {
        expect(plans.base[slot]).toMatchObject({ slot, ex: false, slotIndex: SLOTS.indexOf(slot) });
        expect(plans.ex[slot] !== undefined).toBe(kit.ex.includes(slot));
        if (kit.ex.includes(slot)) expect(plans.ex[slot]).toMatchObject({ slot, ex: true });
      }
      total += plans.all.length;
    }
    expect(total).toBe(81);
  });

  it('puts the energy cost on the EX variants (25) and the ultimate (100) and nothing on the rest', () => {
    const plans = planKit(HARGRIM);
    expect(plans.base.F.cost).toBe(100);
    expect(plans.base.M1.cost).toBe(0);
    expect(plans.ex.M2?.cost).toBe(25);
    expect(plans.ex.SPACE?.cost).toBe(25);
  });

  it('marks the plans that hold a top-level dash, so a rooted champion is not ready for them', () => {
    const plans = planKit(HARGRIM);
    expect(plans.base.SPACE.holdsDash).toBe(true);
    expect(plans.ex.SPACE?.holdsDash).toBe(true);
    expect(plans.base.F.holdsDash).toBe(true);
    expect(plans.base.M1.holdsDash).toBe(false);
    expect(planKit(SKERROW).base.SPACE.holdsDash).toBe(true);
    expect(planKit(QUILLON).base.SPACE.holdsDash).toBe(false);
  });

  it('counts the shapes of the 81 abilities as the spec does: 3 with none, 68 with one, 10 with two', () => {
    const counts = new Map<number, number>();
    for (const kit of KITS) {
      for (const plan of planKit(kit).all) {
        const effects = plan.shapes.filter((shape) => shape.kind !== 'self').length;
        // A plan with no effect shape holds the self ring and nothing else.
        if (effects === 0) expect(plan.shapes.map((shape) => shape.kind)).toEqual(['self']);
        counts.set(effects, (counts.get(effects) ?? 0) + 1);
      }
    }
    expect(Object.fromEntries(counts)).toEqual({ 0: 3, 1: 68, 2: 10 });
  });

  it('has no ability with more than four shapes of one kind, the size of a pool of the views', () => {
    for (const kit of KITS) {
      for (const plan of planKit(kit).all) {
        const perKind = new Map<string, number>();
        for (const shape of plan.shapes) perKind.set(shape.kind, (perKind.get(shape.kind) ?? 0) + 1);
        for (const [kind, n] of perKind) expect(n, `${kit.id} ${plan.slot} ${kind}`).toBeLessThanOrEqual(4);
      }
    }
  });

  it('reports the most shapes of any plan, which sizes a placement', () => {
    for (const kit of KITS) {
      const plans = planKit(kit);
      expect(plans.maxShapes).toBe(Math.max(...plans.all.map((plan) => plan.shapes.length)));
    }
  });
});

// Must not break: a number on the floor equals the number in the panel. Each stat row of an ability that
// names a length or a radius is matched with the shape that draws it, as the multiset of its values.

/** The `num` of ability-stats.ts: at most two decimals, no trailing zeros. */
function num(n: number): string {
  return String(Math.round(n * 100) / 100);
}

function rowValues(rows: AbilityStatRow[], matches: (label: string) => boolean): string[] {
  return rows.filter((row) => matches(row.label)).map((row) => row.value).sort();
}

function ofKind(plan: PreviewPlan, ...kinds: string[]): PreviewShape[] {
  return plan.shapes.filter((shape) => kinds.includes(shape.kind));
}

describe('the numbers of the preview against the stat rows of ability-stats.ts', () => {
  for (const kit of KITS) {
    for (const { slot, ex, spec } of abilitiesOf(kit)) {
      it(`${kit.id} ${slot}${ex ? ' EX' : ''}: every length and radius on the floor is a row of the panel`, () => {
        const plan = planAbility(slot, ex, spec);
        const rows = abilityStats(kit, slot, ex);
        const sorted = (values: string[]): string[] => [...values].sort();

        // A projectile's Range is its lane's length and a melee arc's Range its wedge's radius.
        expect(rowValues(rows, (l) => l.toLowerCase().endsWith('range'))).toEqual(
          sorted([
            ...ofKind(plan, 'lane').map((shape) => `${num(shape.reachMeters)} m`),
            ...ofKind(plan, 'wedge').map((shape) => `${num(shape.radius)} m`),
          ]),
        );
        // Radius is half a lane's width, an area's radius and an end area's radius.
        expect(rowValues(rows, (l) => l.toLowerCase().endsWith('radius'))).toEqual(
          sorted([
            ...ofKind(plan, 'lane').map((shape) => `${num(shape.width / 2)} m`),
            ...ofKind(plan, 'area', 'endArea').map((shape) => `${num(shape.radius)} m`),
          ]),
        );
        // The arc in degrees, the full angle: -1 is 360.
        expect(rowValues(rows, (l) => l.toLowerCase().endsWith('arc'))).toEqual(
          sorted(ofKind(plan, 'wedge').map((shape) => `${num((2 * shape.halfAngle * 180) / Math.PI)} degrees`)),
        );
        // Where an area is centred.
        expect(rowValues(rows, (l) => l.toLowerCase().endsWith('centre'))).toEqual(
          sorted(
            ofKind(plan, 'area').map((shape) => {
              if (shape.reach === 'none') return 'around caster';
              if (shape.reach === 'fixed') return `${num(shape.reachMeters)} m ahead`;
              return `at the aim, up to ${num(shape.reachMeters)} m`;
            }),
          ),
        );
        // A dash's distance, before its duration.
        expect(rowValues(rows, (l) => l.toLowerCase().endsWith('dash')).map((value) => value.split(' in ')[0])).toEqual(
          sorted(ofKind(plan, 'dash').map((shape) => `${num(shape.reachMeters)} m`)),
        );
        // A teleport's range, and whether it goes up to it.
        expect(rowValues(rows, (l) => l.toLowerCase().endsWith('teleport'))).toEqual(
          sorted(
            ofKind(plan, 'teleport').map(
              (shape) => `${shape.reach === 'aim' ? 'up to ' : ''}${num(shape.reachMeters)} m toward the aim`,
            ),
          ),
        );
      });
    }
  }
});

// The polarity: `BlockTest` is true when blocked and the sim's `lineOfSight` is true when clear, so the
// binding negates it once. These cases hold the negation and the arena it reads.
describe('arenaBlockTest', () => {
  function onArena(arena: unknown): ReturnType<typeof createMatch> {
    return createMatch(
      { teamSize: 2, players: ['a', 'b', 'c', 'd'].map((id, i) => ({ championId: id, team: i < 2 ? 'A' : 'B' })) },
      parseArenaDef(arena),
      1,
    );
  }

  it('is true for a segment through the pillar of arena01 and false for a clear one', () => {
    const block = arenaBlockTest(onArena(arena01Json));
    // The pillar at the arena centre (0, 0, r 1.5) lies between x = -1.5 and x = 1.5 on this line.
    expect(block({ x: -2, y: 0 }, { x: 5, y: 0 })).toBe(true);
    expect(block({ x: -2, y: 4 }, { x: 5, y: 4 })).toBe(false);
  });

  it('is the negation of the sim lineOfSight, and of hasLineOfSight, on a grid of segments', () => {
    const state = onArena(arena01Json);
    const block = arenaBlockTest(state);
    let blocked = 0;
    let clear = 0;
    for (let fromX = -12; fromX <= 12; fromX += 4) {
      for (let fromY = -8; fromY <= 8; fromY += 4) {
        for (let toX = -12; toX <= 12; toX += 3) {
          for (let toY = -8; toY <= 8; toY += 3) {
            const from = { x: fromX, y: fromY };
            const to = { x: toX, y: toY };
            const where = `${fromX},${fromY} to ${toX},${toY}`;
            expect(block(from, to), where).toBe(!lineOfSight(state, from, to));
            expect(block(from, to), `${where} against hasLineOfSight`).toBe(!hasLineOfSight(state, from, to));
            if (block(from, to)) blocked++;
            else clear++;
          }
        }
      }
    }
    // The grid has both answers, so a constant function does not pass.
    expect(blocked).toBeGreaterThan(50);
    expect(clear).toBeGreaterThan(50);
  });

  it('reads the arena of the state it is bound to', () => {
    // The line along y = 0 crosses the centre pillar of arena01 and nothing of arena02 between x = -4 and x = 4.
    expect(arenaBlockTest(onArena(arena01Json))({ x: -4, y: 0 }, { x: 4, y: 0 })).toBe(true);
    expect(arenaBlockTest(onArena(arena02Json))({ x: -4, y: 0 }, { x: 4, y: 0 })).toBe(false);
  });

  it('marks the teleport of a placed plan blocked through a pillar and not across clear floor', () => {
    const block = arenaBlockTest(onArena(arena01Json));
    const plan = planAbility('SPACE', false, QUILLON.slots.SPACE);
    expect(place(plan, { x: -2, y: 0 }, { x: 5, y: 0 }, block)[0]?.blocked).toBe(true);
    expect(place(plan, { x: -2, y: 4 }, { x: 5, y: 4 }, block)[0]?.blocked).toBe(false);
  });
});
