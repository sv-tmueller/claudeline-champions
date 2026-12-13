import type { KitDef } from '@claudeline/sim';
import { Vector3, type Mesh, type MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import brimwickJson from '../../../data/kits/brimwick.json';
import hargrimJson from '../../../data/kits/hargrim.json';
import skerrowJson from '../../../data/kits/skerrow.json';
import ondrelJson from '../../../data/kits/ondrel.json';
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
} from './preview-plan';
import { ARMED_OPACITY, PROJECTILE_ALLY_COLOUR } from './entity-views';
import { ENEMY_BAR_COLOUR } from './health-bars';
import {
  NOT_READY_COLOUR,
  PREVIEW_Y,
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
    const { r: red, g, b } = (disc.material as MeshBasicMaterial).color;
    expect(red === g && g === b, 'a neutral grey').toBe(true);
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
