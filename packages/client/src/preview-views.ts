import {
  CircleGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RingGeometry,
  type BufferGeometry,
  type Euler,
  type Vector3,
} from 'three';
import { ARMED_OPACITY, PROJECTILE_ALLY_COLOUR } from './entity-views';
import { ENEMY_BAR_COLOUR } from './health-bars';
import type { PlacedShape, Placement, PreviewPlans, ShapeKind } from './preview-plan';

// The aim and range preview, part two (docs/superpowers/specs/2026-12-07-aim-preview-and-icons-design.md,
// sections 7 and 8, row V2): the pooled meshes that draw a `Placement` of `preview-plan.ts`. They are made
// once, here, and a frame writes a placement onto them by field. Nothing here reads a kit but to find the
// arc angles, and nothing is wired into the scene yet.

/** Above the overlay lines at 0.02, the area discs at 0.03 and the impact rings at 0.04, so it reads over the disc it announces. */
export const PREVIEW_Y = 0.05;

/** The four kinds of mesh a placement is drawn with. */
export type PoolKind = 'disc' | 'ring' | 'lane' | 'wedge';

export const POOL_KINDS: readonly PoolKind[] = ['disc', 'ring', 'lane', 'wedge'];

/** Slots in each pool: a placement with more of a kind draws the first four. */
export const POOL_SLOTS = 4;

/**
 * A preview that is not ready: a dark neutral grey, still an aiming aid. It keeps 80 from every arena floor,
 * trim and roster body, which tools/blender/test_champion_models.py holds every colour the world view draws
 * to (`#5f5f5f` to `#646464` do). It sits 17 from `DEAD_COLOUR`, which the lead accepted: the preview is a
 * ring on the floor and the dead colour is a champion's.
 */
export const NOT_READY_COLOUR = '#606060';

/** The outline of the armed look of an area (`entity-views.ts`). */
const OUTLINE_OPACITY = 0.9;
const RING_INNER = 0.92;
const DISC_SEGMENTS = 48;
const WEDGE_SEGMENTS = 24;

// Pool indices, in the order of `POOL_KINDS`.
const DISC = 0;
const RING = 1;
const LANE = 2;
const WEDGE = 3;

// A material is `state * 2 + role`: the state of the frame, then a fill or an outline.
const FILL = 0;
const OUTLINE = 1;
const READY = 0;
const NOT_READY = 1;
const BLOCKED = 2;

function unreachable(value: never): never {
  throw new Error(`no pool for ${JSON.stringify(value)}`);
}

/** One mesh a placed shape is drawn with: the pool it comes from, whether it takes the outline material, whether the block test colours it. */
export interface Part {
  readonly pool: PoolKind;
  /** The index of `pool` in `POOL_KINDS`, which indexes the slots. */
  readonly index: number;
  readonly outline: boolean;
  /** Whether a placed shape the block test refused draws this part in the blocked look. */
  readonly blockable: boolean;
}

const LANE_FILL: Part = { pool: 'lane', index: LANE, outline: false, blockable: false };
const DISC_FILL: Part = { pool: 'disc', index: DISC, outline: false, blockable: false };
const WEDGE_FILL: Part = { pool: 'wedge', index: WEDGE, outline: false, blockable: false };
const RING_OUTLINE: Part = { pool: 'ring', index: RING, outline: true, blockable: false };
// The line of a teleport is 0.1 m wide, so it takes the outline's opacity: a fill at 0.12 would not be seen.
const LANE_OUTLINE_BLOCKABLE: Part = { pool: 'lane', index: LANE, outline: true, blockable: true };
const RING_OUTLINE_BLOCKABLE: Part = { pool: 'ring', index: RING, outline: true, blockable: true };

const LANE_PARTS: readonly Part[] = [LANE_FILL];
const CIRCLE_PARTS: readonly Part[] = [DISC_FILL, RING_OUTLINE];
const WEDGE_PARTS: readonly Part[] = [WEDGE_FILL];
const DASH_PARTS: readonly Part[] = [LANE_FILL, RING_OUTLINE];
const TELEPORT_PARTS: readonly Part[] = [LANE_OUTLINE_BLOCKABLE, RING_OUTLINE_BLOCKABLE];
const SELF_PARTS: readonly Part[] = [RING_OUTLINE];

/**
 * The meshes a placed shape of `kind` is drawn with: the one place the mapping from a `ShapeKind` to the
 * pools is written. A circle is a disc and its outline ring, a dash is a lane and a ring at its landing, a
 * teleport is a thin line, drawn as a lane, and a ring at its landing, and the self ring is a ring. `draw`
 * reads the tables this returns, the same module-level arrays on every call, so a frame makes no array; a
 * roster test counts them against the four slots of a pool.
 */
export function partsOf(kind: ShapeKind): readonly Part[] {
  switch (kind) {
    case 'lane':
      return LANE_PARTS;
    case 'area':
    case 'endArea':
      return CIRCLE_PARTS;
    case 'wedge':
      return WEDGE_PARTS;
    case 'dash':
      return DASH_PARTS;
    case 'teleport':
      return TELEPORT_PARTS;
    case 'self':
      return SELF_PARTS;
    default:
      return unreachable(kind);
  }
}

function fillMaterial(colour: string): MeshBasicMaterial {
  return new MeshBasicMaterial({ color: colour, transparent: true, opacity: ARMED_OPACITY, depthWrite: false });
}

function outlineMaterial(colour: string): MeshBasicMaterial {
  return new MeshBasicMaterial({ color: colour, transparent: true, opacity: OUTLINE_OPACITY, depthWrite: false });
}

/** A slot's yaw goes through `rotation.fromArray` over this tuple: flat, the yaw, no roll. Read by `fromArray` at once. */
const ANGLES: [number, number, number] = [-Math.PI / 2, 0, 0];

interface Slot {
  readonly mesh: Mesh;
  /** The mesh's own vectors, written field by field: a raw double crossing a call is boxed where V8 does not inline it. */
  readonly position: Vector3;
  readonly scale: Vector3;
  readonly rotation: Euler;
  readonly pool: number;
  readonly index: number;
  /** What the slot draws this frame, in the sim's metres: the anchor, the scale and the yaw (0 for a circle). */
  x: number;
  y: number;
  sx: number;
  sy: number;
  yaw: number;
  /** The index of the wedge geometry the slot draws this frame; 0 for the other pools. */
  geometry: number;
  /** The index of the wedge geometry the mesh holds. */
  heldGeometry: number;
  /** The index in `materials` the mesh holds. */
  material: number;
}

/**
 * The meshes of the preview: made once from the plans of a kit, written by `draw` and never made again.
 * A frame allocates nothing: it writes the fields of the slots and of their meshes.
 */
export class PreviewViews {
  readonly group = new Group();
  /** Ready, not ready and blocked, each a fill then an outline. */
  readonly materials: readonly MeshBasicMaterial[];
  /** The disc, the ring and the lane, then one wedge geometry per distinct arc angle of the kit. */
  readonly geometries: readonly BufferGeometry[];
  private readonly pools: readonly (readonly Slot[])[];
  /** How many slots of each pool the frame has written. */
  private readonly used = new Int32Array(4);
  /** The cosine of the half-angle of each wedge geometry, in the order of the wedge geometries of `geometries`. */
  private readonly wedgeCosines: readonly number[];
  private readonly wedgeGeometries: readonly BufferGeometry[];

  constructor(plans: PreviewPlans) {
    this.materials = [
      fillMaterial(PROJECTILE_ALLY_COLOUR),
      outlineMaterial(PROJECTILE_ALLY_COLOUR),
      fillMaterial(NOT_READY_COLOUR),
      outlineMaterial(NOT_READY_COLOUR),
      fillMaterial(ENEMY_BAR_COLOUR),
      outlineMaterial(ENEMY_BAR_COLOUR),
    ];
    const disc = new CircleGeometry(1, DISC_SEGMENTS);
    const ring = new RingGeometry(RING_INNER, 1, DISC_SEGMENTS);
    const lane = new PlaneGeometry(1, 1).translate(0.5, 0, 0);
    const wedges: BufferGeometry[] = [];
    const cosines: number[] = [];
    for (const plan of plans.all) {
      for (const shape of plan.shapes) {
        if (shape.kind !== 'wedge' || cosines.includes(shape.cosHalfAngle)) continue;
        cosines.push(shape.cosHalfAngle);
        wedges.push(new CircleGeometry(1, WEDGE_SEGMENTS, -shape.halfAngle, 2 * shape.halfAngle));
      }
    }
    this.wedgeCosines = cosines;
    this.wedgeGeometries = wedges;
    this.geometries = [disc, ring, lane, ...wedges];
    // A kit without an arc has no wedge to draw: the pool holds hidden discs.
    const geometryOf = [disc, ring, lane, wedges[0] ?? disc];
    const pools: Slot[][] = [];
    for (let pool = 0; pool < POOL_KINDS.length; pool++) {
      const slots: Slot[] = [];
      for (let index = 0; index < POOL_SLOTS; index++) {
        const mesh = new Mesh(geometryOf[pool], this.materials[0]);
        mesh.name = `preview-${POOL_KINDS[pool]}`;
        mesh.visible = false;
        // Laid flat, then turned about the vertical: the yaw is the direction of the sim.
        mesh.rotation.order = 'YXZ';
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.y = PREVIEW_Y;
        this.group.add(mesh);
        slots.push({
          mesh,
          position: mesh.position,
          scale: mesh.scale,
          rotation: mesh.rotation,
          pool,
          index,
          // Not Smis: the fields are doubles from creation, so V8 never has to widen them in a frame.
          x: 0.5,
          y: 0.5,
          sx: 0.5,
          sy: 0.5,
          yaw: 0.5,
          geometry: 0,
          heldGeometry: 0,
          material: 0,
        });
      }
      pools.push(slots);
    }
    this.pools = pools;
    this.group.name = 'Preview';
  }

  /**
   * Writes one placement onto the meshes: each placed shape takes the next free slot of its pools, with the
   * position, yaw, scale and visibility written by field, and the slots no shape took are hidden. `ready`
   * is whether the slot's cast would start (`isReady`); a placed shape that is `blocked` takes the blocked
   * look whatever `ready` says. Two shapes of one pool at the same place and size are drawn once, and a
   * pool that is full draws the first four. Nothing is made or looked up by key.
   */
  draw(placement: Placement, ready: boolean): void {
    const used = this.used;
    used.fill(0);
    const state = ready ? READY : NOT_READY;
    for (let i = 0; i < placement.count; i++) {
      const placed = placement.shapes[i] as PlacedShape;
      const shape = placed.shape;
      const parts = partsOf(shape.kind);
      for (let p = 0; p < parts.length; p++) {
        const part = parts[p] as Part;
        const look = part.blockable && placed.blocked ? BLOCKED : state;
        const material = look * 2 + (part.outline ? OUTLINE : FILL);
        switch (part.pool) {
          case 'lane':
            this.lane(placed, material);
            break;
          case 'wedge':
            this.wedge(placed, material);
            break;
          case 'disc':
          case 'ring':
            this.circle(part.index, placed, material);
            break;
          default:
            return unreachable(part.pool);
        }
      }
    }
    for (let pool = 0; pool < POOL_KINDS.length; pool++) {
      const slots = this.pools[pool] as readonly Slot[];
      for (let index = used[pool] as number; index < POOL_SLOTS; index++) (slots[index] as Slot).mesh.visible = false;
    }
  }

  // The helpers below take the placed record, and read and write its fields, so that no raw double crosses
  // a call (`placeChampion` in `interpolate.ts`). Each fills the next slot of a pool and `commit`s it.

  private lane(placed: PlacedShape, material: number): void {
    const slot = this.claim(LANE);
    if (slot === undefined) return;
    slot.x = placed.x;
    slot.y = placed.y;
    slot.sx = placed.length;
    slot.sy = placed.shape.width;
    slot.yaw = Math.atan2(placed.dirY, placed.dirX);
    this.commit(slot, material);
  }

  /** A circle at the far end of the placed shape: an area's centre, a landing, or the origin of a ring that reaches nowhere. */
  private circle(pool: number, placed: PlacedShape, material: number): void {
    const slot = this.claim(pool);
    if (slot === undefined) return;
    slot.x = placed.endX;
    slot.y = placed.endY;
    slot.sx = placed.shape.radius;
    slot.sy = placed.shape.radius;
    slot.yaw = 0;
    this.commit(slot, material);
  }

  private wedge(placed: PlacedShape, material: number): void {
    const slot = this.claim(WEDGE);
    if (slot === undefined) return;
    const shape = placed.shape;
    let geometry = 0;
    while (geometry < this.wedgeCosines.length && this.wedgeCosines[geometry] !== shape.cosHalfAngle) geometry++;
    // A shape of a plan these views were not built for has no geometry: nothing is drawn for it.
    if (geometry === this.wedgeCosines.length) return;
    slot.x = placed.x;
    slot.y = placed.y;
    slot.sx = shape.radius;
    slot.sy = shape.radius;
    slot.yaw = Math.atan2(placed.dirY, placed.dirX);
    slot.geometry = geometry;
    this.commit(slot, material);
  }

  /** The next free slot of a pool, or undefined when the pool is full. */
  private claim(pool: number): Slot | undefined {
    const index = this.used[pool] as number;
    return index < POOL_SLOTS ? (this.pools[pool] as readonly Slot[])[index] : undefined;
  }

  /**
   * Takes a claimed slot, unless an earlier slot of the pool already draws the same thing, and writes it
   * onto its mesh.
   */
  private commit(slot: Slot, material: number): void {
    const slots = this.pools[slot.pool] as readonly Slot[];
    for (let i = 0; i < slot.index; i++) {
      const other = slots[i] as Slot;
      if (
        other.x === slot.x &&
        other.y === slot.y &&
        other.sx === slot.sx &&
        other.sy === slot.sy &&
        other.yaw === slot.yaw &&
        other.geometry === slot.geometry
      ) {
        return;
      }
    }
    this.used[slot.pool] = slot.index + 1;
    const mesh = slot.mesh;
    const position = slot.position;
    position.x = slot.x;
    position.z = -slot.y;
    slot.scale.x = slot.sx;
    slot.scale.y = slot.sy;
    if (slot.pool === LANE || slot.pool === WEDGE) {
      ANGLES[1] = slot.yaw;
      slot.rotation.fromArray(ANGLES);
    }
    // A mesh takes a geometry or a material only when it differs from what it holds.
    if (slot.pool === WEDGE && slot.geometry !== slot.heldGeometry) {
      slot.heldGeometry = slot.geometry;
      mesh.geometry = this.wedgeGeometries[slot.geometry] as BufferGeometry;
    }
    if (material !== slot.material) {
      slot.material = material;
      mesh.material = this.materials[material] as MeshBasicMaterial;
    }
    mesh.visible = true;
  }
}

/** Builds the meshes for the kit whose plans (`planKit`) are given, once when the match starts. */
export function createPreviewViews(plans: PreviewPlans): PreviewViews {
  return new PreviewViews(plans);
}
