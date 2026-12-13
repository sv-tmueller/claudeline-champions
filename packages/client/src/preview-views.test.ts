import type { KitDef } from '@claudeline/sim';
import { Vector3, type Mesh, type MeshBasicMaterial } from 'three';
import { describe, expect, it, vi } from 'vitest';
import brimwickJson from '../../../data/kits/brimwick.json';
import hargrimJson from '../../../data/kits/hargrim.json';
import skerrowJson from '../../../data/kits/skerrow.json';
import durnhalJson from '../../../data/kits/durnhal.json';
import lumethJson from '../../../data/kits/lumeth.json';
import ondrelJson from '../../../data/kits/ondrel.json';
import quillonJson from '../../../data/kits/quillon.json';
import wrennaJson from '../../../data/kits/wrenna.json';
import ysmeerJson from '../../../data/kits/ysmeer.json';
import {
  TELEPORT_LINE_WIDTH,
  createPlacement,
  placePlan,
  planKit,
  type BlockTest,
  type Placement,
  type PlacedShape,
  type PreviewPlan,
  type PreviewPlans,
  type PreviewShape,
  type ShapeKind,
} from './preview-plan';
import { ARMED_OPACITY, PROJECTILE_ALLY_COLOUR } from './entity-views';
import { ENEMY_BAR_COLOUR } from './health-bars';
import {
  NOT_READY_COLOUR,
  PREVIEW_Y,
  partsOf,
  createPreviewViews,
  type PoolKind,
  type PreviewViews,
} from './preview-views';

const kitOf = (json: unknown): KitDef => json as KitDef;
const BRIMWICK = kitOf(brimwickJson);
const HARGRIM = kitOf(hargrimJson);
const ONDREL = kitOf(ondrelJson);
const SKERROW = kitOf(skerrowJson);
const YSMEER = kitOf(ysmeerJson);

function meshes(views: PreviewViews): Mesh[] {
  return views.group.children as Mesh[];
}

function viewsOf(kit: KitDef): PreviewViews {
  return createPreviewViews(planKit(kit));
}

// The counts are the ones section 7 of the aim preview design pins for option A: four pools of four
// slots, six materials (a fill and an outline for each of ready, not ready and blocked), three
// geometries shared by every mesh (disc, ring, lane) and one wedge geometry per distinct arc angle.
describe('preview views at construction', () => {
  it('makes 16 meshes, four pools of four slots, in one group', () => {
    const views = viewsOf(SKERROW);
    expect(meshes(views)).toHaveLength(16);
    for (const kind of ['disc', 'ring', 'lane', 'wedge']) {
      expect(meshes(views).filter((mesh) => mesh.name === `preview-${kind}`), kind).toHaveLength(4);
    }
  });

  it('makes six materials', () => {
    expect(viewsOf(SKERROW).materials).toHaveLength(6);
    expect(new Set(viewsOf(SKERROW).materials).size).toBe(6);
  });

  it('makes three shared geometries and one wedge geometry per distinct arc angle of the kit', () => {
    // Skerrow has arcs of 90 degrees and a full circle, Hargrim one arc of 100 degrees, Brimwick none.
    expect(viewsOf(SKERROW).geometries).toHaveLength(3 + 2);
    expect(viewsOf(HARGRIM).geometries).toHaveLength(3 + 1);
    expect(viewsOf(BRIMWICK).geometries).toHaveLength(3);
    expect(new Set(viewsOf(SKERROW).geometries).size).toBe(5);
  });

  it('gives every mesh a geometry from that list and the disc, ring and lane pools one each', () => {
    const views = viewsOf(SKERROW);
    for (const mesh of meshes(views)) expect(views.geometries).toContain(mesh.geometry);
    for (const kind of ['disc', 'ring', 'lane']) {
      const pool = meshes(views).filter((mesh) => mesh.name === `preview-${kind}`);
      expect(new Set(pool.map((mesh) => mesh.geometry)).size, kind).toBe(1);
    }
  });

  it('starts hidden, lays every mesh flat and draws at 0.05, above the impact rings at 0.04', () => {
    expect(PREVIEW_Y).toBe(0.05);
    const views = viewsOf(SKERROW);
    for (const mesh of meshes(views)) {
      expect(mesh.visible).toBe(false);
      expect(mesh.rotation.x).toBeCloseTo(-Math.PI / 2, 12);
      expect(mesh.position.y).toBe(PREVIEW_Y);
    }
  });
});

// ---------------------------------------------------------------------------------------------
// A frame: one placement written onto the pools.
// ---------------------------------------------------------------------------------------------

const CLEAR: BlockTest = () => false;
const BLOCKED: BlockTest = () => true;

interface Rig {
  plans: PreviewPlans;
  views: PreviewViews;
  placement: Placement;
}

function rig(kit: KitDef): Rig {
  const plans = planKit(kit);
  return { plans, views: createPreviewViews(plans), placement: createPlacement(plans.maxShapes) };
}

/** Places `plan` for a caster at (x, y) metres aiming at (aimX, aimY) metres, and draws it. */
function frame(
  r: Rig,
  plan: PreviewPlan,
  caster: readonly [number, number],
  aim: readonly [number, number],
  ready = true,
  blocked: BlockTest = CLEAR,
): void {
  placePlan(plan, r.placement, caster[0], caster[1], 'A', Math.round(aim[0] * 100), Math.round(aim[1] * 100), blocked);
  r.views.draw(r.placement, ready);
}

function shown(views: PreviewViews, kind: PoolKind): Mesh[] {
  return meshes(views).filter((mesh) => mesh.name === `preview-${kind}` && mesh.visible);
}

/** Where a point of a mesh's own plane lands in the scene, read back as the sim's (x, y) at the preview height. */
function simPoint(mesh: Mesh, localX: number, localY: number): [number, number] {
  mesh.updateMatrixWorld(true);
  const point = new Vector3(localX, localY, 0).applyMatrix4(mesh.matrixWorld);
  expect(point.y).toBeCloseTo(PREVIEW_Y, 12);
  return [point.x, -point.z];
}

function expectPoint(actual: readonly [number, number], expected: readonly [number, number]): void {
  expect(actual[0]).toBeCloseTo(expected[0], 9);
  expect(actual[1]).toBeCloseTo(expected[1], 9);
}

function colourOf(mesh: Mesh): string {
  return `#${(mesh.material as MeshBasicMaterial).color.getHexString()}`;
}

function opacityOf(mesh: Mesh): number {
  return (mesh.material as MeshBasicMaterial).opacity;
}

describe('preview views, one placed shape of each kind', () => {
  it("draws Brimwick's M1 as a lane from her along the aim, 11 m long and 0.6 m wide", () => {
    const r = rig(BRIMWICK);
    frame(r, r.plans.base.M1, [1, 2], [1, 12]);
    const lanes = shown(r.views, 'lane');
    expect(lanes).toHaveLength(1);
    expect(shown(r.views, 'disc')).toHaveLength(0);
    expect(shown(r.views, 'ring')).toHaveLength(0);
    expect(shown(r.views, 'wedge')).toHaveLength(0);
    const lane = lanes[0] as Mesh;
    expect(lane.position.x).toBe(1);
    expect(lane.position.y).toBe(PREVIEW_Y);
    expect(lane.position.z).toBe(-2);
    expect(lane.scale.toArray()).toEqual([11, 0.6, 1]);
    // The lane starts at its origin and runs to the far end along +y, which the scene draws along -z.
    expectPoint(simPoint(lane, 0, 0), [1, 2]);
    expectPoint(simPoint(lane, 1, 0), [1, 13]);
    // Its width is centred on that line: local +y is the left of the direction, which is -x for +y.
    expectPoint(simPoint(lane, 0, 0.5), [1 - 0.3, 2]);
  });

  it("draws Hargrim's M2 as a disc and its outline ring, 2 m in radius, 2.5 m ahead of her", () => {
    const r = rig(HARGRIM);
    frame(r, r.plans.base.M2, [0, 0], [10, 0]);
    const [disc] = shown(r.views, 'disc') as [Mesh];
    const [ring] = shown(r.views, 'ring') as [Mesh];
    expect(shown(r.views, 'disc')).toHaveLength(1);
    expect(shown(r.views, 'ring')).toHaveLength(1);
    for (const mesh of [disc, ring]) {
      expect(mesh.position.x).toBe(2.5);
      expect(mesh.position.y).toBe(PREVIEW_Y);
      expect(mesh.position.z).toBeCloseTo(0, 12);
      expect(mesh.scale.toArray()).toEqual([2, 2, 1]);
    }
  });

  it("draws Ysmeer's Q as a lane and, where it ends, the end area's disc and ring", () => {
    const r = rig(YSMEER);
    frame(r, r.plans.base.Q, [0, 0], [0, 7]);
    const lane = shown(r.views, 'lane')[0] as Mesh;
    expect(lane.scale.toArray()).toEqual([10, 1, 1]);
    const disc = shown(r.views, 'disc')[0] as Mesh;
    const ring = shown(r.views, 'ring')[0] as Mesh;
    for (const mesh of [disc, ring]) {
      expectPoint([mesh.position.x, -mesh.position.z], [0, 10]);
      expect(mesh.scale.toArray()).toEqual([2, 2, 1]);
    }
  });

  it("draws Hargrim's M1 as a wedge of 100 degrees along the aim, as long as its radius", () => {
    const r = rig(HARGRIM);
    const radius = (HARGRIM.slots.M1.effects[0] as { radius: number }).radius;
    frame(r, r.plans.base.M1, [3, 4], [3, 9]);
    const wedges = shown(r.views, 'wedge');
    expect(wedges).toHaveLength(1);
    expect(shown(r.views, 'lane')).toHaveLength(0);
    const wedge = wedges[0] as Mesh;
    expectPoint([wedge.position.x, -wedge.position.z], [3, 4]);
    expect(wedge.scale.toArray()).toEqual([radius, radius, 1]);
    // The arc is centred on the aim: its tip lies `radius` along +y.
    expectPoint(simPoint(wedge, 1, 0), [3, 4 + radius]);
    // The geometry is the kit's one arc: a fan of half-angle acos(cosHalfAngle).
    expect(wedge.geometry).toBe(r.views.geometries[3]);
  });

  it("gives each of Skerrow's two arc angles its own wedge geometry", () => {
    const r = rig(SKERROW);
    // M1 is the 90 degree arc and F, after its teleport, is the full circle.
    frame(r, r.plans.base.M1, [0, 0], [5, 0]);
    const first = (shown(r.views, 'wedge')[0] as Mesh).geometry;
    frame(r, r.plans.base.F, [0, 0], [5, 0]);
    const second = (shown(r.views, 'wedge')[0] as Mesh).geometry;
    expect(first).not.toBe(second);
    expect(r.views.geometries).toContain(first);
    expect(r.views.geometries).toContain(second);
  });

  it("draws Hargrim's SPACE as a dash lane of two champion radii and a ring of 0.5 m at the landing", () => {
    const r = rig(HARGRIM);
    const distance = (HARGRIM.slots.SPACE.effects[0] as { distance: number }).distance;
    frame(r, r.plans.base.SPACE, [0, 0], [0, 5]);
    const lane = shown(r.views, 'lane')[0] as Mesh;
    expect(lane.scale.toArray()).toEqual([distance, 1, 1]);
    expectPoint(simPoint(lane, 1, 0), [0, distance]);
    const ring = shown(r.views, 'ring')[0] as Mesh;
    expectPoint([ring.position.x, -ring.position.z], [0, distance]);
    expect(ring.scale.toArray()).toEqual([0.5, 0.5, 1]);
    expect(shown(r.views, 'disc')).toHaveLength(0);
  });

  it("draws Brimwick's SPACE as a thin line from her to the landing and a ring of 0.5 m there", () => {
    const r = rig(BRIMWICK);
    frame(r, r.plans.base.SPACE, [0, 0], [4, 0]);
    const line = shown(r.views, 'lane')[0] as Mesh;
    expect(line.scale.toArray()).toEqual([4, TELEPORT_LINE_WIDTH, 1]);
    const ring = shown(r.views, 'ring')[0] as Mesh;
    expectPoint([ring.position.x, -ring.position.z], [4, 0]);
    expect(ring.scale.toArray()).toEqual([0.5, 0.5, 1]);
    // The line is an outline: a line 0.1 m wide at the opacity of a fill would not be seen.
    expect(opacityOf(line)).toBe(0.9);
  });

  it("draws Hargrim's R, which has no place, as the ring on her own circle", () => {
    const r = rig(HARGRIM);
    frame(r, r.plans.base.R, [6, -2], [0, 0]);
    const rings = shown(r.views, 'ring');
    expect(rings).toHaveLength(1);
    const ring = rings[0] as Mesh;
    expectPoint([ring.position.x, -ring.position.z], [6, -2]);
    expect(ring.scale.toArray()).toEqual([0.5, 0.5, 1]);
    expect(shown(r.views, 'disc')).toHaveLength(0);
    expect(shown(r.views, 'lane')).toHaveLength(0);
    expect(shown(r.views, 'wedge')).toHaveLength(0);
  });

  it('turns the yaw to the direction of the sim, not to its mirror', () => {
    const r = rig(BRIMWICK);
    frame(r, r.plans.base.M1, [0, 0], [-3, -4]);
    const lane = shown(r.views, 'lane')[0] as Mesh;
    expectPoint(simPoint(lane, 1, 0), [-11 * 0.6, -11 * 0.8]);
    // The left of (-0.6, -0.8) is (0.8, -0.6).
    expectPoint(simPoint(lane, 0, 0.5), [0.8 * 0.3, -0.6 * 0.3]);
  });
});

// The materials: a mesh takes the look of the state of the frame, and takes it by assignment only when
// the state differs from what it last had.
describe('preview views, the three looks', () => {
  it('draws a ready preview in the ally projectile colour, the fill faint and the outline at 0.9', () => {
    const r = rig(HARGRIM);
    frame(r, r.plans.base.M2, [0, 0], [10, 0]);
    const disc = shown(r.views, 'disc')[0] as Mesh;
    const ring = shown(r.views, 'ring')[0] as Mesh;
    expect(colourOf(disc)).toBe(PROJECTILE_ALLY_COLOUR);
    expect(colourOf(ring)).toBe(PROJECTILE_ALLY_COLOUR);
    expect(opacityOf(disc)).toBe(ARMED_OPACITY);
    expect(opacityOf(ring)).toBe(0.9);
  });

  it('draws a preview that is not ready in a grey, with the same two opacities', () => {
    const r = rig(HARGRIM);
    frame(r, r.plans.base.M2, [0, 0], [10, 0], false);
    const disc = shown(r.views, 'disc')[0] as Mesh;
    const ring = shown(r.views, 'ring')[0] as Mesh;
    expect(colourOf(disc)).toBe(NOT_READY_COLOUR);
    expect(colourOf(ring)).toBe(NOT_READY_COLOUR);
    expect(opacityOf(disc)).toBe(ARMED_OPACITY);
    expect(opacityOf(ring)).toBe(0.9);
  });

  it("draws a blocked teleport's line and ring in the enemy bar colour", () => {
    const r = rig(BRIMWICK);
    frame(r, r.plans.base.SPACE, [0, 0], [4, 0], true, BLOCKED);
    expect(colourOf(shown(r.views, 'lane')[0] as Mesh)).toBe(ENEMY_BAR_COLOUR);
    expect(colourOf(shown(r.views, 'ring')[0] as Mesh)).toBe(ENEMY_BAR_COLOUR);
    frame(r, r.plans.base.SPACE, [0, 0], [4, 0], true, CLEAR);
    expect(colourOf(shown(r.views, 'lane')[0] as Mesh)).toBe(PROJECTILE_ALLY_COLOUR);
    expect(colourOf(shown(r.views, 'ring')[0] as Mesh)).toBe(PROJECTILE_ALLY_COLOUR);
  });

  it('lets a blocked teleport stay red when the slot is not ready, since the block is about the aim', () => {
    const r = rig(BRIMWICK);
    frame(r, r.plans.base.SPACE, [0, 0], [4, 0], false, BLOCKED);
    expect(colourOf(shown(r.views, 'ring')[0] as Mesh)).toBe(ENEMY_BAR_COLOUR);
  });

  it('colours the shapes after a blocked teleport by readiness, not as blocked', () => {
    const r = rig(SKERROW);
    // F is a teleport and then a melee arc from the landing.
    frame(r, r.plans.base.F, [0, 0], [4, 0], true, BLOCKED);
    expect(colourOf(shown(r.views, 'ring')[0] as Mesh)).toBe(ENEMY_BAR_COLOUR);
    expect(colourOf(shown(r.views, 'wedge')[0] as Mesh)).toBe(PROJECTILE_ALLY_COLOUR);
  });

  it('draws every mesh transparent, without writing depth, so it reads over the disc it announces', () => {
    const views = viewsOf(SKERROW);
    for (const material of views.materials) {
      expect(material.transparent).toBe(true);
      expect(material.depthWrite).toBe(false);
    }
  });
});

/** Counts the writes to one property of every mesh: the property becomes an accessor over its value. */
function countWrites(views: PreviewViews, key: 'material' | 'geometry'): () => number {
  let writes = 0;
  for (const mesh of meshes(views)) {
    let value = mesh[key];
    Object.defineProperty(mesh, key, {
      configurable: true,
      get: () => value,
      set: (next) => {
        writes++;
        value = next;
      },
    });
  }
  return () => writes;
}

describe('preview views assign a material only when the state of a mesh changes', () => {
  it('assigns nothing while the shapes, their places and the state stay', () => {
    const r = rig(HARGRIM);
    frame(r, r.plans.base.M2, [0, 0], [10, 0]);
    const writes = countWrites(r.views, 'material');
    for (let i = 0; i < 30; i++) frame(r, r.plans.base.M2, [i * 0.1, 0], [10 + i, i]);
    expect(writes()).toBe(0);
  });

  it('assigns once for each mesh that goes from ready to not ready, and again on the way back', () => {
    const r = rig(HARGRIM);
    frame(r, r.plans.base.M2, [0, 0], [10, 0]);
    const writes = countWrites(r.views, 'material');
    frame(r, r.plans.base.M2, [0, 0], [10, 0], false);
    // The disc and its ring.
    expect(writes()).toBe(2);
    frame(r, r.plans.base.M2, [0, 0], [10, 0], false);
    expect(writes()).toBe(2);
    frame(r, r.plans.base.M2, [0, 0], [10, 0], true);
    expect(writes()).toBe(4);
  });

  it('assigns the blocked look to the two meshes of a teleport and takes it off again', () => {
    const r = rig(BRIMWICK);
    frame(r, r.plans.base.SPACE, [0, 0], [4, 0]);
    const writes = countWrites(r.views, 'material');
    frame(r, r.plans.base.SPACE, [0, 0], [4, 0], true, BLOCKED);
    expect(writes()).toBe(2);
    frame(r, r.plans.base.SPACE, [0, 0], [4.5, 0], true, BLOCKED);
    expect(writes()).toBe(2);
    frame(r, r.plans.base.SPACE, [0, 0], [4.5, 0], true, CLEAR);
    expect(writes()).toBe(4);
  });

  it('assigns nothing to a slot that keeps its look when another ability takes the pool', () => {
    const r = rig(HARGRIM);
    frame(r, r.plans.base.M2, [0, 0], [10, 0]);
    const writes = countWrites(r.views, 'material');
    // Q is another circle in the same two pools and the same look.
    frame(r, r.plans.base.Q, [0, 0], [10, 0]);
    expect(writes()).toBe(0);
  });

  it('assigns a wedge geometry only when a wedge slot changes its arc', () => {
    const r = rig(SKERROW);
    frame(r, r.plans.base.M1, [0, 0], [5, 0]);
    const writes = countWrites(r.views, 'geometry');
    for (let i = 0; i < 10; i++) frame(r, r.plans.base.M1, [0, 0], [5, i]);
    expect(writes()).toBe(0);
    frame(r, r.plans.base.F, [0, 0], [5, 0]);
    expect(writes()).toBe(1);
    frame(r, r.plans.base.F, [0, 0], [5, 1]);
    expect(writes()).toBe(1);
  });
});

describe('preview views hide what a frame does not draw', () => {
  it('hides every slot when the placement is empty', () => {
    const r = rig(HARGRIM);
    frame(r, r.plans.base.M2, [0, 0], [10, 0]);
    expect(meshes(r.views).some((mesh) => mesh.visible)).toBe(true);
    r.placement.count = 0;
    r.views.draw(r.placement, true);
    expect(meshes(r.views).filter((mesh) => mesh.visible)).toHaveLength(0);
  });

  it('hides the slots of the last ability that the next one does not use', () => {
    const r = rig(HARGRIM);
    frame(r, r.plans.base.M2, [0, 0], [10, 0]);
    expect(shown(r.views, 'disc')).toHaveLength(1);
    frame(r, r.plans.base.R, [0, 0], [0, 0]);
    expect(shown(r.views, 'disc')).toHaveLength(0);
    expect(shown(r.views, 'ring')).toHaveLength(1);
  });
});

/** A plan of `count` circles of radii 1, 2, 3 ... all at the caster's feet: distinct in size, equal in place. */
function circlesPlan(count: number): { plan: PreviewPlan; placement: Placement } {
  const plans = planKit(HARGRIM);
  const circle = plans.base.Q.shapes[0] as PreviewShape;
  const shapes = Array.from({ length: count }, (_, i) => ({ ...circle, reach: 'none' as const, radius: i + 1 }));
  return { plan: { ...plans.base.Q, shapes }, placement: createPlacement(count) };
}

describe('preview views, equal shapes and a full pool', () => {
  it("draws Ondrel's Reed Fence, two equal circles, once", () => {
    const r = rig(ONDREL);
    frame(r, r.plans.base.Q, [2, 3], [9, 3]);
    expect(r.placement.count).toBe(2);
    expect(shown(r.views, 'disc')).toHaveLength(1);
    expect(shown(r.views, 'ring')).toHaveLength(1);
  });

  it('draws two circles at one place that differ in size twice', () => {
    const r = rig(HARGRIM);
    const { plan, placement } = circlesPlan(2);
    placePlan(plan, placement, 0, 0, 'A', 100, 0, CLEAR);
    r.views.draw(placement, true);
    expect(shown(r.views, 'disc').map((mesh) => mesh.scale.x)).toEqual([1, 2]);
  });

  it('draws two circles of one size at two places twice', () => {
    const r = rig(HARGRIM);
    const { plan, placement } = circlesPlan(2);
    placePlan(plan, placement, 0, 0, 'A', 100, 0, CLEAR);
    (placement.shapes[1] as PlacedShape).endX += 1;
    (placement.shapes[1] as PlacedShape).shape = { ...(placement.shapes[0] as PlacedShape).shape };
    r.views.draw(placement, true);
    expect(shown(r.views, 'disc').map((mesh) => mesh.position.x)).toEqual([0, 1]);
  });

  it('draws two lanes of one place and size twice when their directions differ, and a circle once', () => {
    const r = rig(BRIMWICK);
    r.placement = createPlacement(2);
    frame(r, r.plans.base.M1, [0, 0], [5, 0]);
    const first = r.placement.shapes[0] as PlacedShape;
    const second = r.placement.shapes[1] as PlacedShape;
    Object.assign(second, first, { dirX: 0, dirY: 1 });
    r.placement.count = 2;
    r.views.draw(r.placement, true);
    expect(shown(r.views, 'lane')).toHaveLength(2);
    const area = rig(HARGRIM);
    area.placement = createPlacement(2);
    frame(area, area.plans.base.M2, [0, 0], [10, 0]);
    Object.assign(area.placement.shapes[1] as PlacedShape, area.placement.shapes[0], { dirX: 0, dirY: 1 });
    area.placement.count = 2;
    area.views.draw(area.placement, true);
    expect(shown(area.views, 'disc')).toHaveLength(1);
  });

  it('draws the first four circles of a plan with six', () => {
    const r = rig(HARGRIM);
    const { plan, placement } = circlesPlan(6);
    placePlan(plan, placement, 0, 0, 'A', 100, 0, CLEAR);
    expect(placement.count).toBe(6);
    r.views.draw(placement, true);
    expect(shown(r.views, 'disc').map((mesh) => mesh.scale.x)).toEqual([1, 2, 3, 4]);
    expect(shown(r.views, 'ring').map((mesh) => mesh.scale.x)).toEqual([1, 2, 3, 4]);
    expect(meshes(r.views)).toHaveLength(16);
  });

  it('counts the pools apart: a full disc pool leaves the lane pool free', () => {
    const r = rig(YSMEER);
    const circle = r.plans.base.Q.shapes[1] as PreviewShape;
    const lane = r.plans.base.Q.shapes[0] as PreviewShape;
    const shapes = [
      ...Array.from({ length: 5 }, (_, i) => ({ ...circle, radius: i + 1 })),
      lane,
    ];
    const placement = createPlacement(6);
    placePlan({ ...r.plans.base.Q, shapes }, placement, 0, 0, 'A', 500, 0, CLEAR);
    r.views.draw(placement, true);
    expect(shown(r.views, 'disc')).toHaveLength(4);
    expect(shown(r.views, 'lane')).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------------------------
// The roster: every slot and EX variant of the nine kits, drawn from its real plan.
// ---------------------------------------------------------------------------------------------

const KITS: readonly (readonly [string, KitDef])[] = [
  ['brimwick', BRIMWICK],
  ['durnhal', kitOf(durnhalJson)],
  ['hargrim', HARGRIM],
  ['lumeth', kitOf(lumethJson)],
  ['ondrel', ONDREL],
  ['quillon', kitOf(quillonJson)],
  ['skerrow', SKERROW],
  ['wrenna', kitOf(wrennaJson)],
  ['ysmeer', YSMEER],
];

/** What the preview design's section 5 says a frame draws, written once more from a placement: the oracle. */
interface Part {
  pool: PoolKind;
  x: number;
  y: number;
  sx: number;
  sy: number;
  /** For a lane and a wedge, where its local (1, 0) lies: the far end along the direction. */
  tip: readonly [number, number] | null;
  arc: number;
  look: 'ready' | 'notReady' | 'blocked';
  outline: boolean;
}

function expectedParts(placement: Placement, ready: boolean): Part[] {
  const parts: Part[] = [];
  for (let i = 0; i < placement.count; i++) {
    const placed = placement.shapes[i] as PlacedShape;
    const shape = placed.shape;
    const base = ready ? 'ready' : 'notReady';
    const lane = (outline: boolean, look: Part['look']): Part => ({
      pool: 'lane',
      x: placed.x,
      y: placed.y,
      sx: placed.length,
      sy: shape.width,
      tip: [placed.x + placed.dirX * placed.length, placed.y + placed.dirY * placed.length],
      arc: 1,
      look,
      outline,
    });
    const circle = (pool: PoolKind, outline: boolean, look: Part['look']): Part => ({
      pool,
      x: placed.endX,
      y: placed.endY,
      sx: shape.radius,
      sy: shape.radius,
      tip: null,
      arc: 1,
      look,
      outline,
    });
    switch (shape.kind) {
      case 'lane':
        parts.push(lane(false, base));
        break;
      case 'area':
      case 'endArea':
        parts.push(circle('disc', false, base), circle('ring', true, base));
        break;
      case 'wedge':
        parts.push({
          pool: 'wedge',
          x: placed.x,
          y: placed.y,
          sx: shape.radius,
          sy: shape.radius,
          tip: [placed.x + placed.dirX * shape.radius, placed.y + placed.dirY * shape.radius],
          arc: shape.cosHalfAngle,
          look: base,
          outline: false,
        });
        break;
      case 'dash':
        parts.push(lane(false, base), circle('ring', true, base));
        break;
      case 'teleport': {
        const look = placed.blocked ? 'blocked' : base;
        parts.push(lane(true, look), circle('ring', true, look));
        break;
      }
      case 'self':
        parts.push(circle('ring', true, base));
        break;
    }
  }
  const seen = new Set<string>();
  const kept: Part[] = [];
  const perPool: Record<string, number> = { disc: 0, ring: 0, lane: 0, wedge: 0 };
  for (const part of parts) {
    const key = `${part.pool}|${part.x}|${part.y}|${part.sx}|${part.sy}|${String(part.tip)}|${part.arc}`;
    if (seen.has(key) || (perPool[part.pool] as number) >= 4) continue;
    seen.add(key);
    perPool[part.pool] = (perPool[part.pool] as number) + 1;
    kept.push(part);
  }
  return kept;
}

const LOOK_COLOUR = { ready: PROJECTILE_ALLY_COLOUR, notReady: NOT_READY_COLOUR, blocked: ENEMY_BAR_COLOUR };
const POOLS: readonly PoolKind[] = ['disc', 'ring', 'lane', 'wedge'];

const CASTER: readonly [number, number] = [-3.5, 2.25];
const AIMS: readonly (readonly [number, number])[] = [
  [16.5, 5.25], // far: past every range, so an aim clamp binds
  [-2, 3.25], // near: inside every range
  [-3.5, 2.25], // on her: the self aim
  [-33.5, -7.75],
];

describe.each(KITS)('preview views draw every slot and EX variant of %s', (_name, kit) => {
  it('shows the meshes of the plan at the place, yaw and scale the placement says, in each look', () => {
    const r = rig(kit);
    expect(r.plans.all.length).toBeGreaterThanOrEqual(9);
    for (const plan of r.plans.all) {
      for (const aim of AIMS) {
        for (const [ready, blocked] of [
          [true, CLEAR],
          [false, CLEAR],
          [true, BLOCKED],
        ] as const) {
          const label = `${plan.slot}${plan.ex ? ' EX' : ''} aimed at ${aim.join(',')} ready ${ready}`;
          frame(r, plan, CASTER, aim, ready, blocked);
          const expected = expectedParts(r.placement, ready);
          expect(expected.length, `${label}: something is drawn`).toBeGreaterThan(0);
          for (const pool of POOLS) {
            const wanted = expected.filter((part) => part.pool === pool);
            const drawn = shown(r.views, pool);
            expect(drawn, `${label}: meshes of ${pool}`).toHaveLength(wanted.length);
            wanted.forEach((part, i) => {
              const mesh = drawn[i] as Mesh;
              const at = `${label}: ${pool} ${i}`;
              expect(mesh.position.x, `${at} x`).toBeCloseTo(part.x, 9);
              expect(-mesh.position.z, `${at} y`).toBeCloseTo(part.y, 9);
              expect(mesh.position.y, `${at} height`).toBe(PREVIEW_Y);
              expect(mesh.scale.x, `${at} scale x`).toBeCloseTo(part.sx, 9);
              expect(mesh.scale.y, `${at} scale y`).toBeCloseTo(part.sy, 9);
              if (part.tip !== null) expectPoint(simPoint(mesh, 1, 0), part.tip);
              expect(colourOf(mesh), `${at} colour`).toBe(LOOK_COLOUR[part.look]);
              expect(opacityOf(mesh), `${at} opacity`).toBe(part.outline ? 0.9 : ARMED_OPACITY);
            });
          }
        }
      }
    }
  });
});

it('covers the 81 abilities of the nine kits: 63 slots and 18 EX variants', () => {
  const plans = KITS.flatMap(([, kit]) => planKit(kit).all);
  expect(plans).toHaveLength(81);
  expect(plans.filter((plan) => plan.ex)).toHaveLength(18);
});

describe('the pools hold what the roster places', () => {
  function counts(plan: PreviewPlan): Record<PoolKind, number> {
    const total: Record<PoolKind, number> = { disc: 0, ring: 0, lane: 0, wedge: 0 };
    for (const shape of plan.shapes) for (const part of partsOf(shape.kind)) total[part.pool]++;
    return total;
  }

  it.each(KITS)('places at most four shapes of one pool in any ability or EX variant of %s', (_name, kit) => {
    for (const plan of planKit(kit).all) {
      const total = counts(plan);
      for (const pool of POOLS) {
        expect(total[pool], `${plan.slot}${plan.ex ? ' EX' : ''} ${pool}`).toBeLessThanOrEqual(4);
      }
    }
  });

  it('shows, for each kind of shape, the meshes partsOf says: the mapping and the frame agree', () => {
    const kinds = new Set<ShapeKind>();
    for (const [name, kit] of KITS) {
      const r = rig(kit);
      const one = createPlacement(1);
      for (const plan of r.plans.all) {
        for (const shape of plan.shapes) {
          kinds.add(shape.kind);
          Object.assign(one.shapes[0] as PlacedShape, {
            shape,
            x: 1,
            y: 2,
            endX: 4,
            endY: 2,
            dirX: 1,
            dirY: 0,
            length: 3,
            blocked: false,
          });
          one.count = 1;
          r.views.draw(one, true);
          const wanted: Record<PoolKind, number> = { disc: 0, ring: 0, lane: 0, wedge: 0 };
          for (const part of partsOf(shape.kind)) wanted[part.pool]++;
          for (const pool of POOLS) {
            expect(shown(r.views, pool), `${name} ${plan.slot} ${shape.kind} ${pool}`).toHaveLength(wanted[pool]);
          }
        }
      }
    }
    expect([...kinds].sort()).toEqual(['area', 'dash', 'endArea', 'lane', 'self', 'teleport', 'wedge']);
  });

  it('hands back the same table of parts for a kind on every call, so a frame that reads it makes no array', () => {
    const kinds: readonly ShapeKind[] = ['lane', 'area', 'endArea', 'wedge', 'dash', 'teleport', 'self'];
    for (const kind of kinds) {
      expect(partsOf(kind), kind).toBe(partsOf(kind));
      expect(partsOf(kind).length, kind).toBeGreaterThan(0);
    }
  });

  it('says what each part of a teleport is: a thin line in the outline material and a ring, both able to be blocked', () => {
    expect(partsOf('teleport')).toEqual([
      expect.objectContaining({ pool: 'lane', outline: true, blockable: true }),
      expect.objectContaining({ pool: 'ring', outline: true, blockable: true }),
    ]);
    expect(partsOf('dash').every((part) => !part.blockable)).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------
// After construction, nothing is made.
// ---------------------------------------------------------------------------------------------

/** Every object the views own or hand to the scene: the scene graph of the pools and what hangs on it. */
function objectsOf(views: PreviewViews): Set<unknown> {
  const all = new Set<unknown>([views.group, views.group.children, views.materials, views.geometries]);
  for (const mesh of meshes(views)) {
    for (const part of [
      mesh,
      mesh.position,
      mesh.scale,
      mesh.rotation,
      mesh.quaternion,
      mesh.matrix,
      mesh.matrixWorld,
      mesh.material,
      mesh.geometry,
      mesh.userData,
    ]) {
      all.add(part);
    }
  }
  // A mesh takes any of the six materials in time, so each belongs to the set from the start.
  for (const material of views.materials) {
    all.add(material);
    all.add(material.color);
  }
  for (const geometry of views.geometries) {
    all.add(geometry);
    all.add(geometry.attributes);
    all.add(geometry.index);
  }
  return all;
}

// What this catches: an object the views keep that was not there after construction (a new mesh, material,
// geometry, vector or Euler hung on a mesh), and, with the second case, a fresh tuple given to
// `rotation.fromArray`. What it does not catch: a temporary allocation inside `draw`, such as a local array,
// a closure or a string, which dies before the walk. The byte measurement of a frame is the heap probe's
// (V3 adds this module to `COMBAT_CODE`), not this test's.
describe('preview views make no new object after startup', () => {
  it('keeps the same objects through a run of frames over every plan of the nine kits', () => {
    for (const [name, kit] of KITS) {
      const r = rig(kit);
      const before = objectsOf(r.views);
      const meshesBefore = [...meshes(r.views)];
      for (let round = 0; round < 3; round++) {
        for (const plan of r.plans.all) {
          for (const aim of AIMS) {
            frame(r, plan, [CASTER[0] + round, CASTER[1]], aim, round !== 1, round === 2 ? BLOCKED : CLEAR);
          }
        }
      }
      const after = objectsOf(r.views);
      expect(after.size, name).toBe(before.size);
      for (const object of after) expect(before.has(object), `${name}: an object the views did not have`).toBe(true);
      expect(meshes(r.views), name).toHaveLength(16);
      meshes(r.views).forEach((mesh, i) => expect(mesh, name).toBe(meshesBefore[i]));
      expect(r.views.materials).toHaveLength(6);
    }
  });

  it('writes the fields of each mesh: no set call, the yaw through rotation.fromArray', () => {
    const r = rig(SKERROW);
    const sets = meshes(r.views).flatMap((mesh) => [
      vi.spyOn(mesh.position, 'set'),
      vi.spyOn(mesh.scale, 'set'),
      vi.spyOn(mesh.rotation, 'set'),
      vi.spyOn(mesh.position, 'copy'),
      vi.spyOn(mesh.scale, 'copy'),
    ]);
    const fromArray = meshes(r.views).map((mesh) => vi.spyOn(mesh.rotation, 'fromArray'));
    for (const plan of r.plans.all) for (const aim of AIMS) frame(r, plan, CASTER, aim);
    for (const spy of sets) expect(spy).not.toHaveBeenCalled();
    expect(fromArray.reduce((sum, spy) => sum + spy.mock.calls.length, 0)).toBeGreaterThan(0);
    // One preallocated tuple: the same array object every time.
    const calls = fromArray.flatMap((spy) => spy.mock.calls);
    expect(new Set(calls.map((call) => call[0])).size).toBe(1);
  });
});

// ---------------------------------------------------------------------------------------------
// The colours stay out of the pixel boxes of the e2e specs.
// ---------------------------------------------------------------------------------------------

type Rgb = readonly [number, number, number];

// The boxes the e2e specs count pixels in, copied the way hud-palette.test.ts copies them (lint keeps a
// unit test from importing e2e): combat.spec's WHITE is 255 within 5 per channel and its RING is #ffd23f
// within 8, and arena.spec counts a pixel of the magenta overlay when red and blue are both more than 50
// above green.
const WHITE_BOX = { min: [250, 250, 250], max: [255, 255, 255] } as const;
const RING_BOX = { min: [0xff - 8, 0xd2 - 8, 0x3f - 8], max: [255, 0xd2 + 8, 0x3f + 8] } as const;
const MIN_BOX_DISTANCE = 75;

function rgbOf(hex: string): Rgb {
  return [Number.parseInt(hex.slice(1, 3), 16), Number.parseInt(hex.slice(3, 5), 16), Number.parseInt(hex.slice(5, 7), 16)];
}

/** How far a colour is from the nearest colour of a box. */
function distanceToBox(colour: Rgb, box: { readonly min: Rgb; readonly max: Rgb }): number {
  let sum = 0;
  for (let i = 0; i < 3; i++) {
    const channel = colour[i] as number;
    const nearest = Math.min(Math.max(channel, box.min[i] as number), box.max[i] as number);
    sum += (channel - nearest) ** 2;
  }
  return Math.sqrt(sum);
}

describe('the colours of the three looks', () => {
  const looks: readonly (readonly [string, string])[] = [
    ['ready', PROJECTILE_ALLY_COLOUR],
    ['not ready', NOT_READY_COLOUR],
    ['blocked', ENEMY_BAR_COLOUR],
  ];

  it('makes the six materials from the three colours, a fill and an outline each', () => {
    const colours = viewsOf(SKERROW).materials.map((material) => `#${material.color.getHexString()}`);
    expect(colours).toEqual(looks.flatMap(([, colour]) => [colour, colour]));
  });

  it.each(looks)('keeps %s at least 75 away from the white box and the ring box', (_name, colour) => {
    expect(distanceToBox(rgbOf(colour), WHITE_BOX)).toBeGreaterThanOrEqual(MIN_BOX_DISTANCE);
    expect(distanceToBox(rgbOf(colour), RING_BOX)).toBeGreaterThanOrEqual(MIN_BOX_DISTANCE);
  });

  it.each(looks)('keeps %s and its blends with black out of the boxes and off the magenta relation', (_name, colour) => {
    const [r, g, b] = rgbOf(colour);
    for (let step = 0; step <= 64; step++) {
      const scaled: Rgb = [(r * step) / 64, (g * step) / 64, (b * step) / 64];
      expect(distanceToBox(scaled, WHITE_BOX), `${colour} at ${step}/64 and white`).toBeGreaterThan(0);
      expect(distanceToBox(scaled, RING_BOX), `${colour} at ${step}/64 and the ring`).toBeGreaterThan(0);
      expect(scaled[0] - scaled[1] > 50 && scaled[2] - scaled[1] > 50, `${colour} at ${step}/64 is magenta`).toBe(false);
    }
  });

  it('makes the not-ready colour a neutral grey, as the design says', () => {
    // tools/blender/test_champion_models.py holds it 80 away from the floors, trims and bodies.
    const [r, g, b] = rgbOf(NOT_READY_COLOUR);
    expect(r === g && g === b).toBe(true);
  });

  it('keeps the blocked colour the enemy bar colour of the health bars', () => {
    expect(ENEMY_BAR_COLOUR).toBe('#ff4d4f');
  });
});
