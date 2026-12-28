import { type GameState } from '@claudeline/sim';
import type { BufferGeometry, Mesh, MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { GHOST_TICKS, createGhostMarkers, type GhostMarkers } from './ghost-markers';
import { place, scene } from './fog-scene';

// The ghost marker (fog of war F4, design section 5, decision 2): where an enemy was when the team last saw it,
// a ring that fades over 120 ticks (2 s) with no bar and no model, started the update the champion's mark turns
// from 1 to 0 while it lives. It is the client's memory of what it was shown, so it holds the position of the last
// update the champion was seen, never the position it has now. Champion ids of fog-scene.ts: 0 and 1 are team A
// (the local team), 2 and 3 are team B.

const STILL = { alpha: 0 };

function setup(): { state: GameState; ghosts: GhostMarkers } {
  const state = scene();
  return { state, ghosts: createGhostMarkers(state.champions, 'A') };
}

function ring(ghosts: GhostMarkers, id: number): Mesh<BufferGeometry, MeshBasicMaterial> {
  return ghosts.group.children[id] as Mesh<BufferGeometry, MeshBasicMaterial>;
}

/** Where champion `id`'s ring is drawn, as the sim's (x, y): the scene's z is minus the sim's y. */
function drawnAt(ghosts: GhostMarkers, id: number): { x: number; y: number } {
  const position = ring(ghosts, id).position;
  return { x: position.x, y: -position.z };
}

const SEEN = Uint8Array.of(1, 1, 1, 1);
const SECOND_ENEMY_UNSEEN = Uint8Array.of(1, 1, 0, 1);

describe('GhostMarkers', () => {
  it('has a ring for each champion, all hidden at the start', () => {
    const { state, ghosts } = setup();
    expect(ghosts.group.children).toHaveLength(state.champions.length);
    expect(ghosts.group.children.every((child) => !child.visible)).toBe(true);
    expect(ghosts.count).toBe(0);
    expect(ghosts.mask).toBe(0);
  });

  it('leaves a ring where the enemy was last seen when its mark turns to 0, not where it is now', () => {
    const { state, ghosts } = setup();
    place(state, 2, 8, 3);
    state.tick = 100;
    ghosts.update(state, SEEN);
    expect(ghosts.count).toBe(0);
    // It moves on while it is out of sight; the ring stays where the team saw it last.
    place(state, 2, 11, -4);
    state.tick = 101;
    ghosts.update(state, SECOND_ENEMY_UNSEEN);
    ghosts.draw(state.tick, STILL);
    expect(ring(ghosts, 2).visible).toBe(true);
    expect(ghosts.count).toBe(1);
    expect(ghosts.mask).toBe(0b0100);
    expect(drawnAt(ghosts, 2)).toEqual({ x: 8, y: 3 });
    // Later updates do not move it either.
    place(state, 2, -3, -4);
    state.tick = 102;
    ghosts.update(state, SECOND_ENEMY_UNSEEN);
    ghosts.draw(state.tick, STILL);
    expect(drawnAt(ghosts, 2)).toEqual({ x: 8, y: 3 });
  });

  it('keeps no ring for an enemy that was never seen: the fog begins with it out of sight', () => {
    const { state, ghosts } = setup();
    state.tick = 100;
    ghosts.update(state, SECOND_ENEMY_UNSEEN);
    ghosts.update(state, SECOND_ENEMY_UNSEEN);
    ghosts.draw(state.tick, STILL);
    expect(ghosts.count).toBe(0);
    expect(ring(ghosts, 2).visible).toBe(false);
  });

  it('keeps no ring for a champion of the local team', () => {
    const { state, ghosts } = setup();
    ghosts.update(state, SEEN);
    ghosts.update(state, Uint8Array.of(0, 0, 1, 1));
    ghosts.draw(state.tick, STILL);
    expect(ghosts.count).toBe(0);
    expect(ghosts.mask).toBe(0);
  });

  it('lasts 120 ticks from the update that lost the enemy, and is gone at the draw of the 120th', () => {
    const { state, ghosts } = setup();
    expect(GHOST_TICKS).toBe(120);
    state.tick = 200;
    ghosts.update(state, SEEN);
    state.tick = 201;
    ghosts.update(state, SECOND_ENEMY_UNSEEN);
    ghosts.draw(201 + 119, STILL);
    expect(ring(ghosts, 2).visible, 'tick 320, 119 ticks on').toBe(true);
    ghosts.draw(201 + 120, STILL);
    expect(ring(ghosts, 2).visible, 'tick 321, 120 ticks on').toBe(false);
    expect(ghosts.count).toBe(0);
    expect(ghosts.mask).toBe(0);
  });

  it('fades: the opacity falls from its start to nothing over the 120 ticks', () => {
    const { state, ghosts } = setup();
    state.tick = 10;
    ghosts.update(state, SEEN);
    state.tick = 11;
    ghosts.update(state, SECOND_ENEMY_UNSEEN);
    const opacity = (ticks: number): number => {
      ghosts.draw(11 + ticks, STILL);
      return ring(ghosts, 2).material.opacity;
    };
    const start = opacity(0);
    const middle = opacity(60);
    const end = opacity(119);
    expect(start).toBeGreaterThan(0);
    expect(start).toBeLessThanOrEqual(1);
    expect(middle).toBeLessThan(start);
    expect(middle).toBeGreaterThan(end);
    expect(end).toBeGreaterThan(0);
    expect(end).toBeLessThan(0.05);
  });

  it('fades with the clock between ticks as well: a fraction of a tick is a fraction of the fade', () => {
    const { state, ghosts } = setup();
    ghosts.update(state, SEEN);
    state.tick = 11;
    ghosts.update(state, SECOND_ENEMY_UNSEEN);
    ghosts.draw(11 + 30, { alpha: 0 });
    const whole = ring(ghosts, 2).material.opacity;
    ghosts.draw(11 + 30, { alpha: 0.5 });
    expect(ring(ghosts, 2).material.opacity).toBeLessThan(whole);
  });

  it('is hidden at once when the enemy is seen again', () => {
    const { state, ghosts } = setup();
    ghosts.update(state, SEEN);
    state.tick = 5;
    ghosts.update(state, SECOND_ENEMY_UNSEEN);
    ghosts.draw(5, STILL);
    expect(ghosts.count).toBe(1);
    state.tick = 6;
    ghosts.update(state, SEEN);
    expect(ring(ghosts, 2).visible).toBe(false);
    expect(ghosts.count).toBe(0);
    expect(ghosts.mask).toBe(0);
  });

  it('starts a new ring, at the new last seen place, when the enemy leaves sight again', () => {
    const { state, ghosts } = setup();
    place(state, 2, 8, 3);
    ghosts.update(state, SEEN);
    state.tick = 5;
    ghosts.update(state, SECOND_ENEMY_UNSEEN);
    state.tick = 6;
    place(state, 2, 9, -2);
    ghosts.update(state, SEEN);
    place(state, 2, 12, -5);
    state.tick = 7;
    ghosts.update(state, SECOND_ENEMY_UNSEEN);
    ghosts.draw(7 + 100, STILL);
    expect(ring(ghosts, 2).visible, 'the second ring has its own 120 ticks').toBe(true);
    expect(drawnAt(ghosts, 2)).toEqual({ x: 9, y: -2 });
  });

  it('leaves no ring when the enemy dies out of sight, and takes the one it has away', () => {
    const { state, ghosts } = setup();
    ghosts.update(state, SEEN);
    state.tick = 5;
    ghosts.update(state, SECOND_ENEMY_UNSEEN);
    ghosts.draw(5, STILL);
    expect(ghosts.count).toBe(1);
    (state.champions[2] as { alive: boolean }).alive = false;
    state.tick = 6;
    ghosts.update(state, SECOND_ENEMY_UNSEEN);
    expect(ghosts.count, 'a dead champion leaves no marker of a place it is not at').toBe(0);
    expect(ring(ghosts, 2).visible).toBe(false);
  });

  it('leaves no ring for a corpse whose place goes out of sight', () => {
    const { state, ghosts } = setup();
    (state.champions[2] as { alive: boolean }).alive = false;
    ghosts.update(state, SEEN);
    state.tick = 5;
    ghosts.update(state, SECOND_ENEMY_UNSEEN);
    expect(ghosts.count).toBe(0);
  });

  it('forgets everything when the fog is off, so the next round leaves no ring for a champion it never saw', () => {
    const { state, ghosts } = setup();
    ghosts.update(state, SEEN);
    state.tick = 5;
    ghosts.update(state, SECOND_ENEMY_UNSEEN);
    ghosts.draw(5, STILL);
    expect(ghosts.count).toBe(1);
    // The round ends: no marks, the whole state is drawn.
    ghosts.update(state, undefined);
    expect(ghosts.count).toBe(0);
    expect(ring(ghosts, 2).visible).toBe(false);
    // The next round begins with the champion out of sight: it was not seen in the fog, so no ring.
    state.tick = 400;
    ghosts.update(state, SECOND_ENEMY_UNSEEN);
    ghosts.draw(400, STILL);
    expect(ghosts.count).toBe(0);
  });

  it('writes the visibility of a ring only when it changes', () => {
    const { state, ghosts } = setup();
    let writes = 0;
    const mesh = ring(ghosts, 2);
    let value = mesh.visible;
    Object.defineProperty(mesh, 'visible', {
      get: () => value,
      set: (next: boolean) => {
        writes += 1;
        value = next;
      },
    });
    ghosts.update(state, SEEN);
    for (let tick = 1; tick <= 4; tick++) {
      state.tick = tick;
      ghosts.update(state, SECOND_ENEMY_UNSEEN);
      ghosts.draw(tick, STILL);
    }
    expect(writes, 'one show for four updates and draws').toBe(1);
    ghosts.draw(11 + 200, STILL);
    expect(writes, 'and one hide').toBe(2);
  });
  it('reads the champions of the state it is given: online every snapshot brings new ones', () => {
    const { state, ghosts } = setup();
    const next = structuredClone(state);
    place(next, 2, 9, -2);
    ghosts.update(next, SEEN);
    next.tick = 5;
    ghosts.update(next, SECOND_ENEMY_UNSEEN);
    ghosts.draw(5, STILL);
    expect(drawnAt(ghosts, 2)).toEqual({ x: 9, y: -2 });
  });
});
