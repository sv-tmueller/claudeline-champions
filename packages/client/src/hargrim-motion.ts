import type { Slot } from '@claudeline/sim';
import type { Animator } from './hargrim-sampler';
import type { DrawFrame } from './match-scene';
import type { Pose } from './interpolate';

const actions: Record<Slot, string> = {
  M1: 'BasicAttack',
  M2: 'HeavyAttack',
  Q: 'Rally',
  E: 'Hook',
  R: 'Shield',
  SPACE: 'Dash',
  F: 'Ultimate',
};

/** Step the action clock to each event before applying it, even when several sim steps precede one draw. */
export class HargrimMotion {
  private lastTick = -1;
  constructor(private readonly animator: Animator) {}
  advance(tick: number) {
    const elapsed = this.lastTick < 0 ? 0 : Math.max(0, tick - this.lastTick);
    this.lastTick = Math.max(this.lastTick, tick);
    this.animator.update(elapsed / 60);
  }
  cast(tick: number, slot: Slot, ex: boolean) {
    this.advance(tick);
    if (this.animator.action !== 'Death') this.animator.play(actions[slot], ex);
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
