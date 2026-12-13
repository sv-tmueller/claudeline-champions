import type { KitDef } from '@claudeline/sim';
import type { Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import brimwickJson from '../../../data/kits/brimwick.json';
import hargrimJson from '../../../data/kits/hargrim.json';
import skerrowJson from '../../../data/kits/skerrow.json';
import { planKit } from './preview-plan';
import { PREVIEW_Y, createPreviewViews, type PreviewViews } from './preview-views';

const kitOf = (json: unknown): KitDef => json as KitDef;
const BRIMWICK = kitOf(brimwickJson);
const HARGRIM = kitOf(hargrimJson);
const SKERROW = kitOf(skerrowJson);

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
