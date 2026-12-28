import type { Slot } from '@claudeline/sim';
import { Vector3 } from 'three';
import type { DrawFrame } from '../match-scene';
import type { Pose } from '../interpolate';
import type { Animator } from './animator';
import type { ActionKey, RealisticProfile } from './profile';

const at = new Vector3();

/** Step the action clock to each event before applying it, even when several sim steps precede one draw. */
export class RealisticMotion {
  private lastTick = -1;
  constructor(
    private readonly animator: Animator,
    private readonly actions: NonNullable<RealisticProfile['actions']>,
    /** The launch joints of each cast that flashes. */
    private readonly flashes: Partial<Record<ActionKey, readonly number[]>> = {},
  ) {}
  /** The joints the cast flashes midway between as it fires, if it flashes. An EX is looked up as `cast` looks up its clip. */
  launchJoints(slot: Slot, ex: boolean): readonly number[] | undefined {
    const key: ActionKey = ex && this.actions[`EX_${slot}`] ? `EX_${slot}` : slot;
    return this.flashes[key];
  }
  /** The mean of the joints' places in the current pose, in model space. */
  jointPosition(joints: readonly number[], out: Vector3): void {
    out.set(0, 0, 0);
    for (let i = 0; i < joints.length; i++) out.add(this.animator.rig.modelP(this.animator.out, joints[i]!, at));
    out.divideScalar(joints.length);
  }
  advance(tick: number) {
    const elapsed = this.lastTick < 0 ? 0 : Math.max(0, tick - this.lastTick);
    this.lastTick = Math.max(this.lastTick, tick);
    this.animator.update(elapsed / 60);
  }
  cast(tick: number, slot: Slot, ex: boolean) {
    this.advance(tick);
    const name = (ex ? this.actions[`EX_${slot}`] : undefined) ?? this.actions[slot];
    if (name && this.animator.action !== 'Death') this.animator.play(name, ex);
  }
  hit(tick: number) {
    this.advance(tick);
    this.animator.play('Hit');
  }
  interrupt(tick: number) {
    this.advance(tick);
    if (this.animator.action !== 'Death') this.animator.stop();
  }
  land(tick: number) {
    this.advance(tick);
    this.animator.land();
  }
  death(tick: number) {
    this.advance(tick);
    this.animator.play('Death');
  }
  reset(tick: number) {
    this.lastTick = tick;
    this.animator.reset();
  }
  draw(frame: DrawFrame, pose: Pose, id: number) {
    const champion = frame.state.champions[id]!;
    const forwardX = Math.cos(pose.facing),
      forwardY = Math.sin(pose.facing);
    this.animator.velocity(
      champion.vx * forwardX + champion.vy * forwardY,
      champion.vy * forwardX - champion.vx * forwardY,
    );
    this.advance(frame.drawn?.ticks ?? frame.state.tick + frame.alpha.alpha);
    this.animator.write();
  }
}
