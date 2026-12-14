import { createTeamSight, type GameState, type TeamSight } from '@claudeline/sim';
import { RedFormat, LinearFilter, ShaderLib, UnsignedByteType, type Mesh, type MeshBasicMaterial, type PlaneGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import {
  FLOOR_DARK,
  FLOOR_LIT,
  FLOOR_REFRESH_TICKS,
  FloorOverlay,
  createFloorOverlay,
} from './floor-overlay';
import { arena, place, scene } from './fog-scene';

// The unseen floor (fog of war F4, design section 8, option 5B): a 60 by 40 texture of 0.5 m cells, one byte a
// cell, 0 where a living champion of the team sees the cell's centre and 255 where none does, on a plane just above
// the floor, refreshed every third tick. The scene is fog-scene.ts: team A at (-8, 0) and (-8, 0.5), a pillar of
// radius 1.5 at the origin, so the floor behind the pillar from the allies is dark and the rest of the floor is lit.

const TEAM = 'A';
/** The ground a cell is under: column and row of the point, 0.5 m cells from the corner (-15, -10). */
const COLS = 60;
const ROWS = 40;

function view(fog: boolean): { team: 'A'; sight: TeamSight } {
  const sight = createTeamSight();
  sight.fog = fog;
  return { team: TEAM, sight };
}

/** The byte of the cell that holds the point (x, y). */
function byteAt(overlay: FloorOverlay, x: number, y: number): number {
  const col = Math.floor((x + 15) / 0.5);
  const row = Math.floor((y + 10) / 0.5);
  return overlay.bytes[row * COLS + col] as number;
}

function refreshed(state: GameState): FloorOverlay {
  const overlay = createFloorOverlay(arena);
  overlay.update(state, view(true));
  return overlay;
}

describe('FloorOverlay cells', () => {
  it('is a 60 by 40 texture of 0.5 m cells, a byte a cell, with linear filtering', () => {
    const overlay = createFloorOverlay(arena);
    expect(overlay.cols).toBe(COLS);
    expect(overlay.rows).toBe(ROWS);
    expect(overlay.bytes).toBeInstanceOf(Uint8Array);
    expect(overlay.bytes).toHaveLength(2400);
    const texture = overlay.texture;
    expect([texture.image.width, texture.image.height]).toEqual([COLS, ROWS]);
    expect(texture.image.data).toBe(overlay.bytes);
    expect(texture.format).toBe(RedFormat);
    expect(texture.type).toBe(UnsignedByteType);
    expect(texture.magFilter).toBe(LinearFilter);
    expect(texture.minFilter).toBe(LinearFilter);
    expect(texture.generateMipmaps).toBe(false);
    expect(texture.unpackAlignment).toBe(1);
  });

  it('lights the cells an ally sees and darkens the cells the pillar hides from both allies', () => {
    const overlay = refreshed(scene());
    expect(byteAt(overlay, -7.75, 0.25), 'under the ally').toBe(FLOOR_LIT);
    expect(byteAt(overlay, 0.25, 5.25), 'north of the pillar, in sight').toBe(FLOOR_LIT);
    expect(byteAt(overlay, 8.25, 0.25), 'behind the pillar from both allies').toBe(FLOOR_DARK);
    expect(byteAt(overlay, 8.25, -0.25), 'behind the pillar, the other row').toBe(FLOOR_DARK);
    expect(byteAt(overlay, 0.25, 0.25), 'inside the pillar').toBe(FLOOR_DARK);
  });

  it('lights a cell that any one ally sees', () => {
    const state = scene();
    place(state, 1, 8, -6);
    const overlay = refreshed(state);
    expect(byteAt(overlay, 8.25, 0.25), 'the second ally has a clear segment').toBe(FLOOR_LIT);
  });

  it('adds no light for an enemy, and none for a dead ally', () => {
    const living = scene();
    place(living, 1, 8, -6);
    expect(byteAt(refreshed(living), 8.25, 0.25), 'the living ally has a clear segment').toBe(FLOOR_LIT);
    const dead = scene();
    place(dead, 1, 8, -6);
    (dead.champions[1] as { alive: boolean }).alive = false;
    expect(byteAt(refreshed(dead), 8.25, 0.25), 'a dead ally gives no sight').toBe(FLOOR_DARK);
    const enemy = scene();
    place(enemy, 3, 8, -5);
    expect(byteAt(refreshed(enemy), 8.25, 0.25), 'an enemy champion gives the team no sight').toBe(FLOOR_DARK);
  });

  it('is dark everywhere when no ally of the team lives', () => {
    const state = scene();
    for (const id of [0, 1]) (state.champions[id] as { alive: boolean }).alive = false;
    const overlay = refreshed(state);
    expect(overlay.bytes.every((byte) => byte === FLOOR_DARK)).toBe(true);
  });

  it('writes the bytes of the team that looks: team B sees the floor the pillar hides from team A', () => {
    const overlay = createFloorOverlay(arena);
    const sight = createTeamSight();
    sight.fog = true;
    const state = scene();
    place(state, 3, 8, 0.5);
    overlay.update(state, { team: 'B', sight });
    expect(byteAt(overlay, 8.25, 0.25), 'next to team B').toBe(FLOOR_LIT);
    expect(byteAt(overlay, -8.25, 0.25), 'behind the pillar from team B').toBe(FLOOR_DARK);
  });
});

describe('FloorOverlay plane', () => {
  it('covers the arena just above the floor, below the area discs (0.03)', () => {
    const overlay = createFloorOverlay(arena);
    const mesh = overlay.mesh as Mesh<PlaneGeometry, MeshBasicMaterial>;
    expect(mesh.geometry.parameters.width).toBe(arena.size.width);
    expect(mesh.geometry.parameters.height).toBe(arena.size.height);
    expect(mesh.position.y).toBeGreaterThan(0);
    expect(mesh.position.y).toBeLessThan(0.03);
    expect(mesh.material.map).toBe(overlay.texture);
    expect(mesh.material.transparent).toBe(true);
    expect(mesh.material.depthWrite).toBe(false);
  });

  it('reads the byte as the alpha of a black plane: the shader samples the red channel of the map', () => {
    const mesh = createFloorOverlay(arena).mesh as Mesh<PlaneGeometry, MeshBasicMaterial>;
    expect(mesh.material.color.getHex()).toBe(0);
    // The patch replaces a chunk of three's own basic shader, so the shader still has to hold that chunk: a three
    // that dropped it would turn the patch into a silent no-op.
    expect(ShaderLib.basic.fragmentShader).toContain('#include <map_fragment>');
    const shader = { fragmentShader: 'before\n#include <map_fragment>\nafter' };
    mesh.material.onBeforeCompile(shader as never, undefined as never);
    expect(shader.fragmentShader).not.toContain('#include <map_fragment>');
    expect(shader.fragmentShader).toContain('texture2D( map, vMapUv ).r');
    expect(shader.fragmentShader).toContain('diffuseColor.a *=');
  });

  it('maps the texture so that row 0 is the south edge and column 0 the west edge', () => {
    const overlay = createFloorOverlay(arena);
    const mesh = overlay.mesh as Mesh<PlaneGeometry>;
    const position = mesh.geometry.getAttribute('position');
    const uv = mesh.geometry.getAttribute('uv');
    for (let i = 0; i < position.count; i++) {
      // The plane lies on the ground: its local (x, y) is the scene's (x, 0, -y), which is the sim's (x, y).
      const simX = position.getX(i);
      const simY = position.getY(i);
      expect(uv.getX(i), `u at x = ${simX}`).toBeCloseTo((simX + 15) / 30, 6);
      expect(uv.getY(i), `v at y = ${simY}`).toBeCloseTo((simY + 10) / 20, 6);
    }
    // The rotation that lays the plane on the floor sends the plane's +y to the scene's -z, which is the sim's +y.
    expect(mesh.rotation.x).toBeCloseTo(-Math.PI / 2, 9);
  });

  it('draws before the other transparent things, so the area discs and the rings lie on it', () => {
    expect(createFloorOverlay(arena).mesh.renderOrder).toBeLessThan(0);
  });
});

describe('FloorOverlay refresh', () => {
  it('refreshes every third tick, and on the first tick of the fog', () => {
    const state = scene();
    const overlay = createFloorOverlay(arena);
    const fog = view(true);
    expect(FLOOR_REFRESH_TICKS).toBe(3);
    const refreshTicks: number[] = [];
    for (let tick = 4; tick <= 12; tick++) {
      state.tick = tick;
      const before = overlay.refreshes;
      overlay.update(state, fog);
      if (overlay.refreshes !== before) refreshTicks.push(tick);
    }
    expect(refreshTicks, 'tick 4 is the first of the fog; 6, 9 and 12 are divisible by 3').toEqual([4, 6, 9, 12]);
  });

  it('flags the texture for upload once a refresh and never between', () => {
    const state = scene();
    const overlay = createFloorOverlay(arena);
    const fog = view(true);
    state.tick = 3;
    overlay.update(state, fog);
    const version = overlay.texture.version;
    state.tick = 4;
    overlay.update(state, fog);
    state.tick = 5;
    overlay.update(state, fog);
    expect(overlay.texture.version, 'ticks 4 and 5 upload nothing').toBe(version);
    state.tick = 6;
    overlay.update(state, fog);
    expect(overlay.texture.version, 'tick 6 uploads once').toBe(version + 1);
  });

  it('writes the bytes in place: the array and the texture keep their identity', () => {
    const state = scene();
    const overlay = createFloorOverlay(arena);
    const bytes = overlay.bytes;
    const data = overlay.texture.image.data;
    state.tick = 3;
    overlay.update(state, view(true));
    place(state, 0, -8, 4);
    state.tick = 6;
    overlay.update(state, view(true));
    expect(overlay.bytes).toBe(bytes);
    expect(overlay.texture.image.data).toBe(data);
  });

  it('lags the allies by the ticks between refreshes: the floor follows an ally at the next refresh only', () => {
    const state = scene();
    const overlay = createFloorOverlay(arena);
    const fog = view(true);
    state.tick = 3;
    overlay.update(state, fog);
    expect(byteAt(overlay, 8.25, 0.25)).toBe(FLOOR_DARK);
    place(state, 1, 8, -6);
    state.tick = 4;
    overlay.update(state, fog);
    expect(byteAt(overlay, 8.25, 0.25), 'tick 4 is not a refresh').toBe(FLOOR_DARK);
    state.tick = 6;
    overlay.update(state, fog);
    expect(byteAt(overlay, 8.25, 0.25), 'tick 6 is').toBe(FLOOR_LIT);
  });
});

describe('FloorOverlay without the fog', () => {
  it('is hidden, and refreshes nothing, while the sight says the fog does not apply', () => {
    const state = scene();
    const overlay = createFloorOverlay(arena);
    state.tick = 3;
    overlay.update(state, view(false));
    expect(overlay.mesh.visible).toBe(false);
    expect(overlay.refreshes).toBe(0);
  });

  it('shows when the fog begins, refreshed that tick whatever the tick is, and hides when it ends', () => {
    const state = scene();
    const overlay = createFloorOverlay(arena);
    state.tick = 4;
    overlay.update(state, view(true));
    expect(overlay.mesh.visible).toBe(true);
    expect(overlay.refreshes).toBe(1);
    expect(byteAt(overlay, 8.25, 0.25)).toBe(FLOOR_DARK);
    state.tick = 5;
    overlay.update(state, view(false));
    expect(overlay.mesh.visible).toBe(false);
    // The fog comes back in the next round: the first tick refreshes again.
    state.tick = 7;
    overlay.update(state, view(true));
    expect(overlay.mesh.visible).toBe(true);
    expect(overlay.refreshes).toBe(2);
  });

  it('starts hidden, so a page with the fog off never shows it', () => {
    expect(createFloorOverlay(arena).mesh.visible).toBe(false);
  });
});
