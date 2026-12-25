// The short flash at the launch point of a realistic champion's shot (spec, "Launch flash"). It sits on a joint of the
// drawn rig, over the health bar, so the release reads even where the bar is near the weapon.
import type { TeamId } from '@claudeline/sim';
import { DataTexture, Group, LinearFilter, type Object3D, Sprite, SpriteMaterial, Vector3 } from 'three';
import { PROJECTILE_ALLY_COLOUR, PROJECTILE_ENEMY_COLOUR } from './entity-views';
import { PIP_ORDER } from './health-bars';
import type { AlphaClock } from './interpolate';

/** How long a flash lives, in sim ticks. */
export const LAUNCH_FLASH_TICKS = 8;
/** Across the flash as it starts, metres; it shrinks to `1 - SHRINK` of that. */
const SIZE = 0.9;
const SHRINK = 0.6;
const TEXELS = 32;

/** Where the joints of a champion are, in the model space of its view. */
export interface JointSource {
  /** The mean of the joints' places. */
  jointPosition(joints: readonly number[], out: Vector3): void;
}

/** A soft round spot, white so that the material colours it. */
function spot(): DataTexture {
  const data = new Uint8Array(4 * TEXELS * TEXELS).fill(255);
  for (let y = 0; y < TEXELS; y++) {
    for (let x = 0; x < TEXELS; x++) {
      const dx = (2 * x + 1) / TEXELS - 1,
        dy = (2 * y + 1) / TEXELS - 1;
      const near = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy));
      // Full over the middle third, then out to nothing at the edge.
      data[4 * (y * TEXELS + x) + 3] = Math.round(255 * Math.min(1, 1.5 * near));
    }
  }
  const texture = new DataTexture(data, TEXELS, TEXELS);
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/**
 * One flash per champion, built once: a champion has one rod. A new shot restarts its flash. It follows the joint it
 * started on, shrinks and fades, and is gone for good once its champion is not seen. Age is measured in sim ticks.
 */
export class LaunchFlashes {
  readonly group = new Group();
  /** Flashes showing right now. */
  visibleCount = 0;
  private readonly sprites: Sprite[] = [];
  private readonly views: (Object3D | undefined)[] = [];
  private readonly sources: (JointSource | undefined)[] = [];
  private readonly joints: (readonly number[])[] = [];
  private readonly startTicks: number[] = [];
  private readonly active: boolean[] = [];
  private readonly at = new Vector3();

  constructor(champions: readonly { readonly team: TeamId }[], localTeam: TeamId) {
    const map = spot();
    for (const champion of champions) {
      // Each flash fades on its own, so each has its own material. No depth test, as the bars it is drawn over. Normal
      // blending: added to the light floor, the enemy's orange and the ally's blue both end near white.
      const material = new SpriteMaterial({
        map,
        color: champion.team === localTeam ? PROJECTILE_ALLY_COLOUR : PROJECTILE_ENEMY_COLOUR,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });
      const sprite = new Sprite(material);
      sprite.renderOrder = PIP_ORDER + 1;
      sprite.visible = false;
      this.group.add(sprite);
      this.sprites.push(sprite);
      this.views.push(undefined);
      this.sources.push(undefined);
      this.joints.push([]);
      this.startTicks.push(0);
      this.active.push(false);
    }
  }

  /** The view of champion `id` and the joints it is drawn with. A champion that is never bound never flashes. */
  bind(id: number, view: Object3D, source: JointSource): void {
    this.views[id] = view;
    this.sources[id] = source;
  }

  /** Starts the flash of champion `id` midway between `joints` at `tick`. The next `draw` places it. */
  fire(id: number, tick: number, joints: readonly number[]): void {
    if (this.sources[id] === undefined) return;
    this.joints[id] = joints;
    this.startTicks[id] = tick;
    if (!this.active[id]) this.visibleCount += 1;
    this.active[id] = true;
  }

  /** Ends the flash of champion `id`, or every flash. */
  clear(id?: number): void {
    for (let i = 0; i < this.sprites.length; i++) {
      if ((id !== undefined && i !== id) || !this.active[i]) continue;
      this.active[i] = false;
      (this.sprites[i] as Sprite).visible = false;
      this.visibleCount -= 1;
    }
  }

  /**
   * Call after the views are placed and posed: each flash goes to its joint, moved and turned as its champion's view.
   * `marks` is the fog's record (`Fog.championMarks`). Allocates nothing.
   */
  draw(tick: number, clock: AlphaClock, marks?: Uint8Array): void {
    for (let i = 0; i < this.sprites.length; i++) {
      if (!this.active[i]) continue;
      const sprite = this.sprites[i] as Sprite;
      const age = tick - (this.startTicks[i] as number) + clock.alpha;
      if (age >= LAUNCH_FLASH_TICKS || (marks !== undefined && marks[i] !== 1)) {
        this.active[i] = false;
        sprite.visible = false;
        this.visibleCount -= 1;
        continue;
      }
      const view = this.views[i] as Object3D;
      (this.sources[i] as JointSource).jointPosition(this.joints[i] as readonly number[], this.at);
      this.at.applyQuaternion(view.quaternion).add(view.position);
      sprite.position.copy(this.at);
      const progress = Math.max(age, 0) / LAUNCH_FLASH_TICKS;
      sprite.scale.x = sprite.scale.y = SIZE * (1 - SHRINK * progress);
      (sprite.material as SpriteMaterial).opacity = 1 - progress;
      sprite.visible = true;
    }
  }
}

export function createLaunchFlashes(champions: readonly { readonly team: TeamId }[], localTeam: TeamId): LaunchFlashes {
  return new LaunchFlashes(champions, localTeam);
}
