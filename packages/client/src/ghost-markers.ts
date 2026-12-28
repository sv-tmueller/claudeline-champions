import type { ChampionState, TeamId } from '@claudeline/sim';
import { Group, Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import { PROJECTILE_ENEMY_COLOUR } from './entity-views';
import type { AlphaClock } from './interpolate';

/*
 * The ghost marker (fog of war F4, docs/superpowers/specs/2026-12-07-fog-of-war-design.md, section 5, decision 2):
 * a ring at the place an enemy was when the local team last saw it, which fades over 120 ticks (2 s). No bar and
 * no model: it is a cue of where to look, not information of where the champion is. It is the client's memory of
 * what it was shown, so it is no leak: it keeps the position of the last update the champion was seen at, never
 * the position the sim holds now. A starting value, tuned by eye like the other numbers of the fog.
 */

/** How long a ring lives from the update that lost the enemy, in sim ticks. */
export const GHOST_TICKS = 120;
/** The ring lies above the impact rings (0.04) and just under the orb ring (0.05). */
export const GHOST_Y = 0.045;
/** The ring's radius, a champion's body and a margin; its width. */
const GHOST_OUTER = 0.75;
const GHOST_INNER = 0.6;
/** The opacity a ring starts at, before the fade. */
const GHOST_OPACITY = 0.9;

/**
 * One ring for each champion, by id, made once and only ever shown or hidden (the views of the pool of
 * `ImpactRings`, one slot a champion, so nothing is allocated after startup). `update` runs after every step with
 * the champion marks of the sight record: a living enemy whose mark turns from 1 to 0 gets its ring, one whose mark
 * is 1 again loses it, and a champion that dies or whose mark is never 1 gets none. `draw` runs every frame, places
 * the live rings and fades them by the tick and the clock's alpha. A visibility is written only when it changes.
 * Without marks (the fog is off, or the phase has none) every ring and every memory is cleared, so a round starts
 * with nothing remembered.
 */
export class GhostMarkers {
  readonly group = new Group();
  /** Rings showing right now. */
  count = 0;
  /** The ids of the champions whose rings show, bit `i` for champion `i`: the `data-ghosts` hook. */
  mask = 0;
  private readonly team: TeamId;
  private readonly meshes: Mesh[] = [];
  private readonly materials: MeshBasicMaterial[] = [];
  /** Where each enemy stood at the last update its mark was 1: sim metres, in doubles that never box. */
  private readonly lastX: Float64Array;
  private readonly lastY: Float64Array;
  /** The tick each ring started on. */
  private readonly startTicks: Int32Array;
  /** Whether the enemy was seen alive at the last update, so that leaving sight leaves a ring. */
  private readonly known: Uint8Array;
  private readonly active: Uint8Array;

  constructor(champions: readonly ChampionState[], team: TeamId) {
    this.team = team;
    const n = champions.length;
    this.lastX = new Float64Array(n);
    this.lastY = new Float64Array(n);
    this.startTicks = new Int32Array(n);
    this.known = new Uint8Array(n);
    this.active = new Uint8Array(n);
    const geometry = new RingGeometry(GHOST_INNER, GHOST_OUTER, 32);
    for (let i = 0; i < n; i++) {
      // Each ring fades on its own, so each has its own material.
      const material = new MeshBasicMaterial({
        color: PROJECTILE_ENEMY_COLOUR,
        transparent: true,
        opacity: GHOST_OPACITY,
        depthWrite: false,
      });
      const mesh = new Mesh(geometry, material);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = GHOST_Y;
      mesh.visible = false;
      this.group.add(mesh);
      this.meshes.push(mesh);
      this.materials.push(material);
    }
  }

  /**
   * Call after every step (online: for every pair of snapshots), once the sight record is written: `marks` is
   * `Fog.championMarks()`, the mark of each champion by id, or undefined when the fog does not apply. The tick
   * and the champions are the state's: online every snapshot brings new champion objects.
   */
  update(state: { readonly tick: number; readonly champions: readonly ChampionState[] }, marks: Uint8Array | undefined): void {
    if (marks === undefined) {
      this.clear();
      return;
    }
    const champions = state.champions;
    for (let i = 0; i < champions.length; i++) {
      const champion = champions[i] as ChampionState;
      if (champion.team === this.team) continue;
      if (!champion.alive) {
        // A dead enemy leaves no ring, and a corpse that goes out of sight leaves none either.
        this.known[i] = 0;
        this.hide(i);
      } else if (marks[i] === 1) {
        this.known[i] = 1;
        this.lastX[i] = champion.x;
        this.lastY[i] = champion.y;
        this.hide(i);
      } else if (this.known[i] === 1) {
        this.known[i] = 0;
        this.show(i, state.tick);
      }
    }
  }

  /** `tick` is the sim tick; the clock record holds the fraction of the next one already elapsed. */
  draw(tick: number, clock: AlphaClock): void {
    const alpha = clock.alpha;
    for (let i = 0; i < this.active.length; i++) {
      if (this.active[i] !== 1) continue;
      const age = tick - (this.startTicks[i] as number) + alpha;
      if (age >= GHOST_TICKS) {
        this.hide(i);
        continue;
      }
      const mesh = this.meshes[i] as Mesh;
      const position = mesh.position;
      position.x = this.lastX[i] as number;
      position.z = -(this.lastY[i] as number);
      (this.materials[i] as MeshBasicMaterial).opacity = GHOST_OPACITY * (1 - Math.max(age, 0) / GHOST_TICKS);
    }
  }

  private show(i: number, tick: number): void {
    this.startTicks[i] = tick;
    // The position is `draw`'s: it runs before the render of the frame, and it is optimized, where this runs once
    // in a while in V8's interpreter, which boxes the double it loads (24 B a call in the heap probe).
    if (this.active[i] !== 1) {
      this.active[i] = 1;
      this.count += 1;
      this.mask |= 1 << i;
      (this.meshes[i] as Mesh).visible = true;
    }
  }

  private hide(i: number): void {
    if (this.active[i] !== 1) return;
    this.active[i] = 0;
    this.count -= 1;
    this.mask &= ~(1 << i);
    (this.meshes[i] as Mesh).visible = false;
  }

  private clear(): void {
    for (let i = 0; i < this.active.length; i++) {
      this.known[i] = 0;
      this.hide(i);
    }
  }
}

export function createGhostMarkers(champions: readonly ChampionState[], team: TeamId): GhostMarkers {
  return new GhostMarkers(champions, team);
}
