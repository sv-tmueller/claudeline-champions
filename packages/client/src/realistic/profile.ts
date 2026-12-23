// What is special about one champion. Everything else is shared.
import type { Slot } from '@claudeline/sim';
import type { ActionRule, Animator } from './animator';
import type { Constraint } from './hand-constraint';
import type { Rig } from './rig';

export type ActionKey = Slot | `EX_${Slot}`;

export interface RealisticProfile {
  id: string;
  /** FNV-1a fingerprints of the reviewed export. */
  glb: number;
  json: number;
  /** The joint whose rotation turns the legs under a gait. */
  hips: string;
  /** The first joint of the upper body, blended in model space. */
  split: string;
  /** A held weapon's joint, blended in model space as well. For an export whose clips grip the weapon differently. */
  held?: string;
  /** Clips the legs follow while moving, too. */
  fullBody: readonly string[];
  /**
   * The casts that flash at their launch point as they fire. The point is the clip's `launch` in the manifest: midway
   * between the `midpoint_of` joints when it names them, else the `anchor` joint.
   */
  flashes?: readonly ActionKey[];
  /** Clip name to the tick after which a full-body clip lets the legs follow movement again. */
  legsFree?: Readonly<Record<string, number>>;
  /** Overrides the manifest's `actions`. An EX without its own entry uses the slot's clip. */
  actions?: Partial<Record<ActionKey, string>>;
  /** Ticks of the fade into a clip when it is not the usual 3. 0 cuts without a fade. */
  fadeIn?: Readonly<Record<string, number>>;
  /**
   * A gait that fades out keeps its last turn of the hips, which is at most 53 degrees. Without it the gait follows the
   * direction on, and a reversal spins the hips round.
   */
  holdGait?: boolean;
  /**
   * A hand that some clips take off its hold: the manifest field with the ticks a clip has it off, and the length of the
   * fades that start with it off, into the next clip and after an interrupt. A clip with its own `fadeIn` keeps that.
   */
  release?: { ticks: 'string_free_ticks'; in: number; stop: number };
  /** Ticks of the fade into a landing when it is not the usual 2. */
  fadeLand?: number;
  /** Where the health bar sits, metres up and north, when it is not `REALISTIC_BAR_UP` and `REALISTIC_BAR_NORTH`. */
  bar?: { up: number; north: number };
  constrain?: (rig: Rig) => Constraint;
  rule?: (animator: Animator) => ActionRule;
}
