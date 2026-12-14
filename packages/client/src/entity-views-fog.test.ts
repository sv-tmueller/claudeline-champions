import type { TeamId } from '@claudeline/sim';
import type { Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { createAreaViews, createProjectileViews, type EntityViews, type ViewEntity } from './entity-views';

// The fog hides the views of what the team does not see (fog of war F3): `sync` takes the marks of the
// sight record, one per entity by its index in the array it is given, and a view is shown when its mark is 1.
// No marks means the fog is off, and every view shows.

function entity(id: number, team: TeamId, x = 0): ViewEntity {
  return { id, team, x, y: 0, radius: 0.25 };
}

function pool(views: EntityViews): Mesh[] {
  return views.group.children as Mesh[];
}

function shown(views: EntityViews): number[] {
  return pool(views).flatMap((mesh, i) => (mesh.visible ? [i] : []));
}

/** Counts the writes to each mesh's `visible`, which is a plain field; returns the running total. */
function watchWrites(views: EntityViews): { total: number } {
  const writes = { total: 0 };
  for (const mesh of pool(views)) {
    let value = mesh.visible;
    Object.defineProperty(mesh, 'visible', {
      get: () => value,
      set: (next: boolean) => {
        writes.total += 1;
        value = next;
      },
    });
  }
  return writes;
}

function frame(views: EntityViews, list: ViewEntity[], marks?: Uint8Array): void {
  views.capture(list);
  views.sync(list, marks);
}

describe('entity views under fog', () => {
  it('shows only the views whose mark is 1, and counts only those', () => {
    const views = createProjectileViews('A');
    const list = [entity(1, 'B'), entity(2, 'B'), entity(3, 'A')];
    frame(views, list, Uint8Array.of(0, 1, 1));
    expect(views.count).toBe(2);
    expect(shown(views)).toEqual([1, 2]);
  });

  it('shows every view when there are no marks, the fog being off', () => {
    const views = createAreaViews('A');
    frame(views, [entity(1, 'B'), entity(2, 'B')]);
    expect(views.count).toBe(2);
    expect(shown(views)).toEqual([0, 1]);
  });

  it('shows a hidden view again the frame its mark turns to 1, on the same mesh', () => {
    const views = createProjectileViews('A');
    const list = [entity(1, 'B')];
    frame(views, list, Uint8Array.of(0));
    expect(views.count).toBe(0);
    const mesh = pool(views)[0] as Mesh;
    expect(mesh.visible).toBe(false);
    frame(views, list, Uint8Array.of(1));
    expect(views.count).toBe(1);
    expect(mesh.visible).toBe(true);
    frame(views, list, Uint8Array.of(0));
    expect(views.count).toBe(0);
    expect(mesh.visible).toBe(false);
  });

  it('writes a visibility only when it changes, so a steady frame writes nothing', () => {
    const views = createProjectileViews('A');
    const list = [entity(1, 'B'), entity(2, 'B'), entity(3, 'A')];
    const marks = Uint8Array.of(0, 1, 1);
    frame(views, list, marks);
    const writes = watchWrites(views);
    for (let i = 0; i < 5; i++) frame(views, list, marks);
    expect(writes.total, 'five steady frames').toBe(0);
    frame(views, list, Uint8Array.of(1, 1, 1));
    expect(writes.total, 'one view turned on').toBe(1);
  });

  it('keeps the count right when a hidden view is released, and when a view acquired hidden is shown', () => {
    const views = createProjectileViews('A');
    frame(views, [entity(1, 'B'), entity(2, 'B')], Uint8Array.of(0, 1));
    expect(views.count).toBe(1);
    // Entity 1 is gone: its view was hidden, so the count does not change.
    frame(views, [entity(2, 'B')], Uint8Array.of(1));
    expect(views.count).toBe(1);
    // Entity 2 is gone too.
    frame(views, [], Uint8Array.of());
    expect(views.count).toBe(0);
    expect(shown(views)).toEqual([]);
  });

  it('a recycled hidden slot does not leave a stale count or a visible mesh', () => {
    const views = createProjectileViews('A');
    frame(views, [entity(1, 'B')], Uint8Array.of(0));
    frame(views, [], Uint8Array.of());
    // The slot comes back for entity 7, which is seen.
    frame(views, [entity(7, 'B')], Uint8Array.of(1));
    expect(views.count).toBe(1);
    expect(shown(views)).toEqual([0]);
  });

  it('an armed area that is hidden draws neither its ring nor its filling disc', () => {
    const views = createAreaViews('A');
    const armed: ViewEntity = { ...entity(1, 'B'), fuseTicks: 90, ticksToNextApply: 45 };
    frame(views, [armed], Uint8Array.of(0));
    const mesh = pool(views)[0] as Mesh;
    // The ring and the disc are children of the area's mesh, which is not drawn, so neither is.
    expect(mesh.visible).toBe(false);
    expect(mesh.children.length).toBe(2);
    frame(views, [armed], Uint8Array.of(1));
    expect(mesh.visible).toBe(true);
    expect(mesh.children.map((child) => child.visible)).toEqual([true, true]);
  });
});
