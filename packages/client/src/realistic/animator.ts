// The shared player: one locomotion layer, one action layer and the champion's constraint. No allocation per frame.
// The split joint is blended in model space (that keeps the aim of a strike independent of what the hips do under it), and
// so is a held weapon that the profile names.
import { Quaternion, Vector3 } from 'three';
import type { Constraint } from './hand-constraint';
import type { RealisticProfile } from './profile';
import { apart, keepSide, slerpLong, type Pose, type Rig } from './rig';

export const TPS = 60;
const qa = new Quaternion(),
  qc = new Quaternion();
const parentRot = new Quaternion(),
  inverse = new Quaternion(),
  keep = new Quaternion(),
  weapon = new Quaternion(),
  yaw = new Quaternion();
const parentPos = new Vector3(),
  hipPos = new Vector3();
const LOOP = ['Run', 'StrafeLeft', 'Backpedal', 'StrafeRight']; // travel angle 0, 90, 180, 270 degrees from the facing
const UP = new Vector3(0, 1, 0);
/** Where the split joint and a held weapon stand in `sides`: the two ends of their model-space blends. */
const SPLIT = 0,
  HELD = 8;
/** The scale of a hidden prop during a fade. */
const HIDDEN = 0.001;
const smooth = (x: number) => {
  x = Math.min(1, Math.max(0, x));
  return x * x * (3 - 2 * x);
};
/** A champion's own handling of an action. */
export interface ActionRule {
  start(name: string, ex: boolean): void;
  /** Runs right after the action clock moves. */
  step(): void;
  /** True when the rule handled the landing. */
  land(): boolean;
  reset(): void;
}

export const FADE = { in: 3, out: 6, interrupt: 6, move: 8, gait: 6, death: 4, land: 2 }; // ticks

export class Animator {
  readonly A: Pose;
  readonly B: Pose;
  readonly C: Pose;
  readonly snap: Pose;
  readonly out: Pose;
  readonly speed0: number;
  vx = 0;
  vy = 0;
  move = 0;
  // Typed arrays, so that a champion that never walked has the same kind as one that did: with plain ones the first holds
  // whole numbers, and V8's Maglev boxes every double loaded at a place that has seen both.
  readonly dir = new Float64Array([1, 0]);
  phase = 0;
  guardT = 0;
  action: string | null = null;
  t = 0;
  warp = 1;
  fade = 0;
  fadeN = 0;
  snapLower = false;
  rate = 1;
  gait = 0;
  readonly gw = new Float64Array(4);
  readonly turn = new Float64Array(4);
  started = false;
  last = 0;
  private readonly fullBody: ReadonlySet<string>;
  private readonly legsFree: Readonly<Record<string, number>>;
  private readonly constraint: Constraint | undefined;
  private readonly rule: ActionRule | undefined;
  private readonly hips: number;
  private readonly split: number;
  /** The weapon joint of a profile that names one, else -1. */
  private readonly held: number;
  // Which side of the arc the running fade turns each joint (rig.ts). `fadeTo` is last frame's target of each joint and
  // `sides` the two ends of the model-space blends, `long` and `longModel` mark what now turns the long way.
  private sided = false;
  private readonly fadeTo: Float64Array;
  private readonly long: Uint8Array;
  private readonly sides = new Float64Array(16);
  private readonly ends = new Float64Array(8);
  private readonly longModel = new Uint8Array(2);
  private readonly weight = new Float64Array(1);
  private readonly fadeIn: Readonly<Record<string, number>>;
  private readonly holdGait: boolean;
  private readonly release: RealisticProfile['release'];
  private readonly fadeLand: number;
  /** Whether the last composed pose had the hand on its hold, and whether the frozen pose of the running fade had. */
  private onHold = true;
  private snapOnHold = true;
  /** The ticks of the running update. As an argument V8 would box them on every frame (issue #89). */
  private step = 0;
  constructor(
    readonly rig: Rig,
    profile: RealisticProfile,
  ) {
    this.fullBody = new Set(profile.fullBody);
    this.legsFree = profile.legsFree ?? {};
    this.fadeIn = profile.fadeIn ?? {};
    this.holdGait = profile.holdGait ?? false;
    this.release = profile.release;
    this.fadeLand = profile.fadeLand ?? FADE.land;
    this.constraint = profile.constrain?.(rig);
    this.rule = profile.rule?.(this);
    const joint = (name: string) => {
      const index = rig.index[name];
      if (index === undefined) throw new Error(`missing joint ${name}`);
      return index;
    };
    this.hips = joint(profile.hips);
    this.split = joint(profile.split);
    this.held = profile.held === undefined ? -1 : joint(profile.held);
    this.A = rig.pose();
    this.B = rig.pose();
    this.C = rig.pose();
    this.snap = rig.pose();
    this.out = rig.pose();
    this.fadeTo = new Float64Array(4 * rig.n);
    this.long = new Uint8Array(rig.n);
    this.speed0 = rig.manifest?.clips?.Run?.nominal_speed_mps ?? 5.5;
    this.reset();
  }
  reset() {
    this.vx = this.vy = 0;
    this.move = 0;
    this.started = false;
    this.last = 0;
    this.dir[0] = 1;
    this.dir[1] = 0;
    this.phase = 0;
    this.guardT = 0;
    this.action = null;
    this.t = 0;
    this.warp = 1;
    this.fade = 0;
    this.fadeN = 0;
    this.sided = false;
    this.onHold = this.snapOnHold = true;
    this.snapLower = false;
    this.rate = 1;
    this.gait = 0;
    this.gw.fill(0);
    this.turn.fill(0);
    this.rule?.reset();
  }
  /** velocity relative to the facing, m/s: x forward, y left */
  velocity(x: number, y: number) {
    this.vx = x;
    this.vy = y;
  }
  /** A Hit does not replace a running action (the game's rule). */
  play(name: string, ex = false) {
    if (name === 'Hit' && this.action) return;
    const usual = this.onHold ? FADE.in : this.release!.in;
    this.freeze(this.fadeIn[name] ?? (name === 'Death' ? FADE.death : usual), true);
    this.action = name;
    this.t = 0;
    this.warp = 1;
    this.rule?.start(name, ex);
  }
  /** call when the client's dash ends, early or not: the rule's landing, else a jump to the clip's landing section. */
  land() {
    if (!this.action || this.rule?.land()) return;
    const sec = this.rig.manifest.clips[this.action]!.sections;
    if (!sec.landing) return;
    const k = this.t * TPS,
      at = sec.landing[0]!;
    if (k >= at) return;
    this.freeze(this.fadeLand, true);
    this.t = at / TPS;
  }
  stop(fade = this.onHold ? FADE.interrupt : this.release!.stop) {
    if (!this.action) return;
    this.freeze(fade, this.legsHeld() > 0 || this.move < 0.5);
    this.action = null;
  }
  /** How much the running action owns the legs of a moving champion: 1 a full-body clip, 0 an upper-body one. A clip in
   *  `legsFree` hands them over from its tick on, over the usual move fade. */
  private legsHeld() {
    const name = this.action!;
    if (!this.fullBody.has(name)) return 0;
    const from = this.legsFree[name];
    return from === undefined ? 1 : 1 - smooth((this.t * TPS - from) / FADE.move);
  }
  freeze(n: number, lower: boolean) {
    this.snap.p.set(this.out.p);
    this.snap.q.set(this.out.q);
    this.snap.s.set(this.out.s);
    this.fade = this.fadeN = this.started ? n : 0;
    this.sided = false;
    this.snapLower = lower;
    this.snapOnHold = this.onHold;
  }
  update(dt: number) {
    this.started = true;
    const s = Math.hypot(this.vx, this.vy);
    const goal = s > 0.3 ? 1 : 0;
    const st = (dt * TPS) / FADE.move;
    this.move += Math.max(-st, Math.min(st, goal - this.move));
    if (this.move <= 0) this.phase = 0;
    if (s > 0.3) {
      const k = 1 - Math.exp((-dt * TPS) / 3);
      this.dir[0] = this.dir[0]! + (this.vx / s - this.dir[0]!) * k;
      this.dir[1] = this.dir[1]! + (this.vy / s - this.dir[1]!) * k;
      this.last = s;
    }
    this.step = dt * TPS;
    this.gaitStep();
    this.rate = (this.last) / this.speed0;
    const d = this.rig.clips.Run?.duration ?? 1;
    if (this.move > 0) this.phase = (this.phase + (dt * this.rate) / d) % 1;
    this.guardT = (this.guardT + dt) % this.rig.clips.Guard!.duration;
    if (this.action) {
      this.t += dt * this.warp;
      this.rule?.step();
    }
    if (this.action) {
      const c = this.rig.clips[this.action]!;
      if (this.t >= c.duration - 1e-9) {
        if (this.action === 'Death') this.t = c.duration;
        else this.action = null;
      }
    }
    if (this.fade > 0) this.fade = Math.max(0, this.fade - dt * TPS);
    this.compose();
    return this.out;
  }
  /** picks the gait whose own direction is nearest, with 8 degrees of hysteresis; the rest of the angle is a turn of the hips (at most 53 for
   *  the chosen gait; a fading one keeps its last turn if the profile holds it, else it follows the direction on) */
  gaitStep() {
    const a = Math.atan2(this.dir[1]!, this.dir[0]!) / (Math.PI / 2);
    if (Math.abs(gaitOffset(a, this.gait)) > 0.5 + 8 / 90 || this.move === 0) {
      this.gait = 0;
      for (let i = 1; i < 4; i++) if (Math.abs(gaitOffset(a, i)) < Math.abs(gaitOffset(a, this.gait))) this.gait = i;
      if (this.move === 0) this.gw.fill(0);
    }
    const st = this.step / FADE.gait;
    for (let i = 0; i < 4; i++) this.gw[i] = Math.max(0, Math.min(1, this.gw[i]! + (i === this.gait ? st : -st)));
    if (!(this.gw[0]! || this.gw[1]! || this.gw[2]! || this.gw[3]!)) this.gw[this.gait] = 1;
    for (let i = 0; i < 4; i++) {
      if (i === this.gait || !this.holdGait) this.turn[i] = gaitOffset(a, i) * (Math.PI / 2);
    }
  }
  /** a gait with its hips and legs turned by `turn` about the vertical; the spine keeps its model-space rotation, so the aim does not move */
  gaitPose(i: number, o: Pose) {
    const rig = this.rig,
      pv = this.hips,
      s = this.split,
      t = this.turn[i]!;
    rig.sample(LOOP[i]!, this.phase * rig.clips[LOOP[i]!]!.duration, o);
    if (Math.abs(t) < 1e-5) return o;
    const spineRotation = rig.modelQ(o, s, keep),
      par = rig.parent[pv]!,
      P = rig.modelQ(o, par, parentRot),
      pp = rig.modelP(o, par, parentPos),
      y = yaw.setFromAxisAngle(UP, t),
      hip = rig.modelP(o, pv, hipPos).applyQuaternion(y).sub(pp).applyQuaternion(inverse.copy(P).invert());
    rig
      .modelQ(o, pv, qa)
      .premultiply(y)
      .premultiply(P.invert())
      .toArray(o.q, 4 * pv);
    hip.toArray(o.p, 3 * pv);
    rig
      .modelQ(o, rig.parent[s]!, qa)
      .invert()
      .multiply(spineRotation)
      .toArray(o.q, 4 * s);
    return o;
  }
  compose() {
    const { rig, A, B, C, out } = this;
    rig.sample('Guard', this.guardT, A);
    if (this.move > 0 && rig.clips.Run) {
      let sum = 0;
      for (let i = 0; i < 4; i++) {
        const w = smooth(this.gw[i]!);
        if (w <= 0) continue;
        sum += w;
        if (sum === w) this.gaitPose(i, B);
        else this.over(B, this.gaitPose(i, C), w / sum, w / sum);
      }
      const m = smooth(this.move);
      this.over(A, B, m, m);
    }
    if (this.action) {
      const c = rig.clips[this.action]!;
      rig.sample(this.action, Math.min(this.t, c.duration), C);
      const left = (c.duration - this.t) * TPS;
      const wu = this.action === 'Death' ? 1 : smooth(left / FADE.out),
        wl = wu * (1 - smooth(this.move) * (1 - this.legsHeld()));
      this.over(A, C, wu, wl);
      // The action's own scale, at full weight: a clip hides and shows its prop on its own ticks.
      A.s.set(C.s);
    }
    out.p.set(A.p);
    out.q.set(A.q);
    out.s.set(A.s);
    if (this.fade > 0) {
      const w = smooth(1 - this.fade / this.fadeN);
      const t = B;
      t.p.set(out.p);
      t.q.set(out.q);
      out.p.set(this.snap.p);
      out.q.set(this.snap.q);
      if (!this.snapLower) {
        rig.mix(out, t, 1, 0);
      }
      this.takeSides(out, t);
      this.over(out, t, w, this.snapLower ? w : 1, true);
      // A prop is drawn whole or not at all, and one the frozen pose hides stays hidden until the fade ends. `out.s`
      // already holds the new scale, which stands once the fade is over; the margin takes the fade clock's rounding.
      if (this.fade > 1e-9) {
        for (let i = 0; i < out.s.length; i++) out.s[i] = this.snap.s[i]! < 0.5 || out.s[i]! < 0.5 ? HIDDEN : 1;
      }
    }
    this.onHold = (this.fade <= 1e-9 || this.snapOnHold) && this.clipHolds();
    this.constraint?.(out, this.action, this.t * TPS, this.onHold);
  }
  /** Whether the playing clip has the hand on its hold: it is off between the two ticks the clip names, not on them. */
  private clipHolds() {
    if (!this.release || !this.action) return true;
    const free = this.rig.manifest.clips[this.action]![this.release.ticks];
    const tick = this.t * TPS;
    // The margin takes the rounding of the action clock.
    return !free || tick < free[0]! + 1e-4 || tick > free[1]! - 1e-4;
  }
  /** Marks what the running fade turns the long way, from the frozen pose `from` to the live target `to`. Its first
   *  frame takes the shortest arc, and each later one continues the target's sign from the frame before. */
  private takeSides(from: Pose, to: Pose) {
    const first = !this.sided;
    this.sided = true;
    for (let j = 0; j < this.rig.n; j++) {
      const o = 4 * j;
      keepSide(to.q, o, first ? from.q : this.fadeTo, o, this.fadeTo, o);
      this.long[j] = apart(from.q, o, this.fadeTo, o) ? 1 : 0;
    }
    this.takeModelSides(from, to, this.split, SPLIT, first);
    if (this.held >= 0) this.takeModelSides(from, to, this.held, HELD, first);
  }
  /** The same for a blend in model space, where the frozen end can move under it: both ends continue their sign. */
  private takeModelSides(from: Pose, to: Pose, joint: number, at: number, first: boolean) {
    const { ends, sides } = this;
    this.rig.modelQ(from, joint, qa).toArray(ends, 0);
    this.rig.modelQ(to, joint, qc).toArray(ends, 4);
    keepSide(ends, 0, first ? ends : sides, first ? 0 : at, sides, at);
    keepSide(ends, 4, sides, first ? at : at + 4, sides, at + 4);
    this.longModel[at === SPLIT ? 0 : 1] = apart(sides, at, sides, at + 4) ? 1 : 0;
  }
  /** `a` towards `b` by `weight[0]` in model space, the long way round. The weight travels in the array, not as an
   *  argument, which would box a double (issue #89). */
  private turnLong(a: Quaternion, b: Quaternion) {
    const { ends, weight } = this;
    a.toArray(ends, 0);
    b.toArray(ends, 4);
    slerpLong(ends, 0, ends, 4, weight);
    a.fromArray(ends);
  }
  /** upper and lower half of b over a, with the spine turned in model space, and a held weapon too: the joint that carries
   *  it turns to match, so a changed grip turns the hand on the weapon and does not swing the weapon. `fading` is the
   *  blend from the frozen pose, which keeps its arc side. */
  over(a: Pose, b: Pose, wu: number, wl: number, fading = false) {
    const rig = this.rig,
      s = this.split,
      held = this.held;
    this.weight[0] = wu;
    if (held >= 0) {
      const from = rig.modelQ(a, held, weapon),
        to = rig.modelQ(b, held, qc);
      if (fading && this.longModel[1] === 1 && wu < 1) this.turnLong(from, to);
      else from.slerp(to, wu);
    }
    const x = rig.modelQ(a, s, keep),
      y = rig.modelQ(b, s, qc);
    const long = fading ? this.long : undefined;
    rig.mix(a, b, wl, 0, long);
    rig.mix(a, b, wu, 1, long);
    if (fading && this.longModel[0] === 1 && wu < 1) this.turnLong(x, y);
    else x.slerp(y, wu);
    rig
      .modelQ(a, rig.parent[s]!, qa)
      .invert()
      .multiply(x)
      .toArray(a.q, 4 * s);
    if (held < 0 || wu <= 0) return;
    const carrier = rig.parent[held]!;
    rig
      .modelQ(a, rig.parent[carrier]!, qa)
      .invert()
      .multiply(weapon)
      .multiply(inverse.fromArray(a.q, 4 * held).invert())
      .toArray(a.q, 4 * carrier);
  }
  write(bones = this.rig.bones) {
    const o = this.out;
    for (let j = 0; j < bones.length; j++) {
      bones[j]!.position.fromArray(o.p, 3 * j);
      bones[j]!.quaternion.fromArray(o.q, 4 * j);
      bones[j]!.scale.fromArray(o.s, 3 * j);
    }
  }
}

function gaitOffset(angle: number, i: number) {
  const d = angle - i;
  return d - 4 * Math.round(d / 4);
}
