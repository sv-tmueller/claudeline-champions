import {
  CircleGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RingGeometry,
  type BufferGeometry,
} from 'three';
import { ARMED_OPACITY, PROJECTILE_ALLY_COLOUR } from './entity-views';
import { ENEMY_BAR_COLOUR } from './health-bars';
import type { PreviewPlans } from './preview-plan';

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

/** A preview that is not ready: a neutral grey, still an aiming aid. */
export const NOT_READY_COLOUR = '#8c8c8c';

/** The outline of the armed look of an area (`entity-views.ts`). */
const OUTLINE_OPACITY = 0.9;
const RING_INNER = 0.92;
const WEDGE_SEGMENTS = 24;

function fillMaterial(colour: string): MeshBasicMaterial {
  return new MeshBasicMaterial({ color: colour, transparent: true, opacity: ARMED_OPACITY, depthWrite: false });
}

function outlineMaterial(colour: string): MeshBasicMaterial {
  return new MeshBasicMaterial({ color: colour, transparent: true, opacity: OUTLINE_OPACITY, depthWrite: false });
}

/** The meshes of the preview: made once from the plans of a kit, written by `draw` and never made again. */
export class PreviewViews {
  readonly group = new Group();
  /** Ready, not ready and blocked, each a fill then an outline. */
  readonly materials: readonly MeshBasicMaterial[];
  /** The disc, the ring and the lane, then one wedge geometry per distinct arc angle of the kit. */
  readonly geometries: readonly BufferGeometry[];

  constructor(plans: PreviewPlans) {
    this.materials = [
      fillMaterial(PROJECTILE_ALLY_COLOUR),
      outlineMaterial(PROJECTILE_ALLY_COLOUR),
      fillMaterial(NOT_READY_COLOUR),
      outlineMaterial(NOT_READY_COLOUR),
      fillMaterial(ENEMY_BAR_COLOUR),
      outlineMaterial(ENEMY_BAR_COLOUR),
    ];
    const disc = new CircleGeometry(1, 48);
    const ring = new RingGeometry(RING_INNER, 1, 48);
    const lane = new PlaneGeometry(1, 1).translate(0.5, 0, 0);
    const wedges: BufferGeometry[] = [];
    const halfAngles: number[] = [];
    for (const plan of plans.all) {
      for (const shape of plan.shapes) {
        if (shape.kind !== 'wedge' || halfAngles.includes(shape.cosHalfAngle)) continue;
        halfAngles.push(shape.cosHalfAngle);
        wedges.push(new CircleGeometry(1, WEDGE_SEGMENTS, -shape.halfAngle, 2 * shape.halfAngle));
      }
    }
    this.geometries = [disc, ring, lane, ...wedges];
    const geometryOf: Record<PoolKind, BufferGeometry> = {
      disc,
      ring,
      lane,
      // A kit without an arc has no wedge to draw: the pool holds hidden discs.
      wedge: wedges[0] ?? disc,
    };
    for (const kind of POOL_KINDS) {
      for (let i = 0; i < POOL_SLOTS; i++) {
        const mesh = new Mesh(geometryOf[kind], this.materials[0]);
        mesh.name = `preview-${kind}`;
        mesh.visible = false;
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.y = PREVIEW_Y;
        this.group.add(mesh);
      }
    }
    this.group.name = 'Preview';
  }
}

/** Builds the meshes for the kit whose plans (`planKit`) are given, once when the match starts. */
export function createPreviewViews(plans: PreviewPlans): PreviewViews {
  return new PreviewViews(plans);
}
