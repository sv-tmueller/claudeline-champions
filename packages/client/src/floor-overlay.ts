import { NAV_CELL_SIZE } from '@claudeline/bots';
import { lineOfSight, type ArenaDef, type GameState, type Point } from '@claudeline/sim';
import { DataTexture, LinearFilter, Mesh, MeshBasicMaterial, PlaneGeometry, RedFormat, UnsignedByteType } from 'three';
import type { FogView } from './fog';

/*
 * The unseen floor (fog of war F4, docs/superpowers/specs/2026-12-07-fog-of-war-design.md, section 8, option 5B):
 * a texture of one byte a cell, the cell being the bots' 0.5 m grid (`NAV_CELL_SIZE`), 84 by 56 on the offered
 * arenas, that darkens the floor no living champion of the local team has a line of sight to. It is a plane
 * just above the floor, black, whose alpha is the texture, sampled with linear filtering, so the edge of a
 * shadow is soft by about a cell. The exact test decides what is drawn (the champion views, the projectiles
 * and the areas read the sight record); this only paints, so a champion may be hidden a hair inside a lit
 * area. The refresh runs in `stepSim` every third tick (20 Hz): three ticks at 5.5 m/s is 0.275 m, less than a
 * cell, so the lag is inside the softness of the edge.
 */

/** The byte of a cell a living champion of the team sees. */
export const FLOOR_LIT = 0;
/** The byte of a cell no living champion of the team sees: the darkest the plane gets. */
export const FLOOR_DARK = 255;
/** The refresh runs on the ticks divisible by this: 20 Hz at the sim's 60. */
export const FLOOR_REFRESH_TICKS = 3;
/** The alpha of a dark cell, a starting value for the owner to tune by eye. */
export const FLOOR_DARKNESS = 0.55;
/** Above the floor, below the area discs (0.03), the impact rings (0.04) and the orb ring (0.05). */
export const FLOOR_Y = 0.02;

/**
 * The floor's plane and its texture. `update` is called after every step, with the sight record of that step:
 * outside the fog (`fog.sight.fog` false: free play, the warmup, the round end, `fog=off`) the plane is hidden
 * and nothing is computed; in the fog it refreshes on the first tick and then every third. A refresh tests the
 * centre of each of the 4704 cells against the living allies, stopping at the first that has a clear segment,
 * with the sim's allocation-free `lineOfSight` (the test `teamSight` calls), and writes the byte in place; the
 * client's write allocates nothing, and flags the texture for one upload of 4704 B. That upload is three's, at
 * 20 Hz, and is not covered by "allocates nothing": `getTextureCacheKey` in three's `initTexture` builds an
 * array and a string each time, and three is not in the heap probe's `COMBAT_CODE`, so the probe never counts it.
 */
export class FloorOverlay {
  readonly mesh: Mesh;
  readonly texture: DataTexture;
  /** One byte a cell, row-major from the south-west corner: `FLOOR_LIT` or `FLOOR_DARK`. */
  readonly bytes: Uint8Array;
  readonly cols: number;
  readonly rows: number;
  /** Refreshes so far. */
  refreshes = 0;
  private readonly originX: number;
  private readonly originY: number;
  /** The centre of the cell being tested: the sight test takes one point object, and a fresh one a call would allocate. */
  private readonly cell: Point = { x: 0, y: 0 };
  private wasFog = false;

  constructor(arena: ArenaDef) {
    const { width, height } = arena.size;
    // The bots' count, with the same epsilon, so a cell of the floor is a cell of the grid.
    this.cols = Math.ceil(width / NAV_CELL_SIZE - 1e-9);
    this.rows = Math.ceil(height / NAV_CELL_SIZE - 1e-9);
    this.originX = -width / 2;
    this.originY = -height / 2;
    this.bytes = new Uint8Array(this.cols * this.rows);
    this.texture = new DataTexture(this.bytes, this.cols, this.rows, RedFormat, UnsignedByteType);
    this.texture.magFilter = LinearFilter;
    this.texture.minFilter = LinearFilter;
    this.texture.generateMipmaps = false;
    this.texture.unpackAlignment = 1;
    this.texture.needsUpdate = true;
    // The plane is black and the byte is its alpha. three allocates a texture as immutable storage, which an
    // alpha-only format (an unsized one) cannot be, so the byte is the red channel of a one-channel texture and
    // the material's map chunk reads it as the alpha, which no stock map slot does (`alphaMap` reads green).
    const material = new MeshBasicMaterial({
      color: 0x000000,
      map: this.texture,
      transparent: true,
      opacity: FLOOR_DARKNESS,
      depthWrite: false,
    });
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        'diffuseColor.a *= texture2D( map, vMapUv ).r;',
      );
    };
    this.mesh = new Mesh(new PlaneGeometry(width, height), material);
    // The plane's local (x, y) is the sim's (x, y) once it lies on the ground: scene (x, 0, -y).
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.y = FLOOR_Y;
    // Before the other transparent things, so the area discs, the rings and the bars lie on it.
    this.mesh.renderOrder = -1;
    this.mesh.visible = false;
  }

  /** Call after every step, with the sight of the step (`Fog.update` first). */
  update(state: GameState, fog: FogView): void {
    if (!fog.sight.fog) {
      if (this.mesh.visible) this.mesh.visible = false;
      this.wasFog = false;
      return;
    }
    if (this.wasFog && state.tick % FLOOR_REFRESH_TICKS !== 0) return;
    this.wasFog = true;
    if (!this.mesh.visible) this.mesh.visible = true;
    this.refresh(state, fog.team);
  }

  /** Writes every cell now: `FLOOR_LIT` where a living champion of `team` has a line of sight to its centre. */
  refresh(state: GameState, team: FogView['team']): void {
    const champions = state.champions;
    const cell = this.cell;
    const bytes = this.bytes;
    const size = NAV_CELL_SIZE;
    let at = 0;
    for (let row = 0; row < this.rows; row++) {
      cell.y = this.originY + (row + 0.5) * size;
      for (let col = 0; col < this.cols; col++) {
        cell.x = this.originX + (col + 0.5) * size;
        let lit = false;
        for (let i = 0; i < champions.length; i++) {
          const ally = champions[i] as GameState['champions'][number];
          if (ally.team === team && ally.alive && lineOfSight(state, ally, cell)) {
            lit = true;
            break;
          }
        }
        bytes[at++] = lit ? FLOOR_LIT : FLOOR_DARK;
      }
    }
    this.texture.needsUpdate = true;
    this.refreshes += 1;
  }
}

export function createFloorOverlay(arena: ArenaDef): FloorOverlay {
  return new FloorOverlay(arena);
}
