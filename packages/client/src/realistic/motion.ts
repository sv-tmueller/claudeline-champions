import type { Slot } from '@claudeline/sim';
import type { Vector3 } from 'three';
import type { DrawFrame } from '../match-scene';
import type { Pose } from '../interpolate';
import type { Animator } from './animator';
import type { ActionKey, RealisticProfile } from './profile';

/** Step the action clock to each event before applying it, even when several sim steps precede one draw. */
export class RealisticMotion {
  private lastTick = -1;
  constructor(
    private readonly animator: Animator,
    private readonly actions: NonNullable<RealisticProfile['actions']>,
    /** The launch joint of each cast that flashes. */
    private readonly flashes: Partial<Record<ActionKey, number>> = {},
  ) {}
  /** The joint the cast flashes on as it fires, or -1. An EX is looked up as `cast` looks up its clip. */
  flashJoint(slot: Slot, ex: boolean): number {
    const key: ActionKey = ex && this.actions[`EX_${slot}`] ? `EX_${slot}` : slot;
    return this.flashes[key] ?? -1;
  }
  /** Where a joint is in the current pose, in model space. */
  jointPosition(joint: number, out: Vector3): void {
    this.animator.rig.modelP(this.animator.out, joint, out);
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
