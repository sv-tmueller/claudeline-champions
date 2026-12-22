// Reference blending for hargrim.glb: a plain sampler, one locomotion layer, one action layer, and the left-hand solve.
// No AnimationMixer and no allocation per frame. All rotations are joint-local except the spine, which is blended in model space
// (that keeps the aim of a strike independent of what the hips do under it).
import { Quaternion, Vector3, Bone, type AnimationClip, type Object3D } from 'three';

export const TPS = 60;
type Pose = { p: Float64Array; q: Float64Array };
export interface Manifest {
  upper_body_mask: string[];
  clips: Record<
    string,
    { nominal_speed_mps?: number; sections: Record<string, number[]>; left_hand_free_ticks?: number[] }
  >;
}
type Track = { j: number; pos: boolean; times: Float32Array; values: Float32Array };
function slerp(
  out: Float64Array,
  offset: number,
  a: Float32Array | Float64Array,
  ai: number,
  b: Float32Array | Float64Array,
  bi: number,
  t: number,
) {
  qa.fromArray(a, ai).slerp(qb.fromArray(b, bi), t).toArray(out, offset);
}
const qa = new Quaternion(),
  qb = new Quaternion(),
  qc = new Quaternion(),
  qd = new Quaternion();
const v0 = new Vector3(),
  v1 = new Vector3(),
  v2 = new Vector3(),
  v3 = new Vector3(),
  v4 = new Vector3();
const axis = new Vector3(),
  delta = new Vector3(),
  segmentA = new Vector3(),
  segmentB = new Vector3(),
  reachDir = new Vector3(),
  palmOffset = new Vector3();
const parentRot = new Quaternion(),
  localRot = new Quaternion(),
  inverse = new Quaternion(),
  keep = new Quaternion(),
  yaw = new Quaternion();
const parentPos = new Vector3(),
  hipPos = new Vector3();
export class Rig {
  readonly bones: Bone[] = [];
  readonly index: Record<string, number> = {};
  readonly parent: number[];
  readonly upper: Uint8Array;
  readonly restP: Float64Array;
  readonly restQ: Float64Array;
  readonly n: number;
  readonly clips: Record<string, { duration: number; tracks: Track[] }> = {};
  constructor(
    gltf: { scene: Object3D; animations: readonly AnimationClip[] },
    readonly manifest: Manifest,
  ) {
    gltf.scene.traverse((node) => {
      if (node instanceof Bone) {
        this.index[node.name] = this.bones.length;
        this.bones.push(node);
      }
    });
    this.n = this.bones.length;
    this.parent = this.bones.map((b) => this.index[b.parent?.name ?? ''] ?? -1);
    this.restP = new Float64Array(3 * this.n);
    this.restQ = new Float64Array(4 * this.n);
    this.upper = Uint8Array.from(this.bones, (b) => Number(manifest.upper_body_mask.includes(b.name)));
    this.bones.forEach((b, i) => {
      b.position.toArray(this.restP, 3 * i);
      b.quaternion.toArray(this.restQ, 4 * i);
    });
    for (const clip of gltf.animations) {
      const tracks: Track[] = [];
      for (const track of clip.tracks) {
        const [bone, property] = track.name.split('.');
        const j = this.index[bone!];
        if (j !== undefined && (property === 'quaternion' || property === 'position'))
          tracks.push({ j, pos: property === 'position', times: track.times, values: track.values });
      }
      this.clips[clip.name] = { duration: clip.duration, tracks };
    }
  }
  pose(): Pose {
    return { p: new Float64Array(3 * this.n), q: new Float64Array(4 * this.n) };
  }
  /** linear sampling of every track at t seconds; joints without a track take their rest value */
  sample(name: string, t: number, o: Pose) {
    o.p.set(this.restP);
    o.q.set(this.restQ);
    const c = this.clips[name]!;
    for (let trackIndex = 0; trackIndex < c.tracks.length; trackIndex++) {
      const k = c.tracks[trackIndex]!;
      const T = k.times;
      let a = 0,
        b = T.length - 1;
      const w = k.pos ? 3 : 4,
        V = k.values,
        D = k.pos ? o.p : o.q,
        d = w * k.j;
      if (t <= T[0]!) b = 0;
      else if (t >= T[b]!) a = b;
      else
        while (b - a > 1) {
          const m = (a + b) >> 1;
          if (T[m]! <= t) a = m;
          else b = m;
        }
      const f = b === a ? 0 : (t - T[a]!) / (T[b]! - T[a]!);
      if (k.pos) for (let i = 0; i < 3; i++) D[d + i] = V[a * 3 + i]! + (V[b * 3 + i]! - V[a * 3 + i]!) * f;
      else slerp(D, d, V, a * 4, V, b * 4, f);
    }
    return o;
  }
  /** a <- mix(a, b, w) for the joints of one half: half 1 upper, 0 lower, 2 all */
  mix(a: Pose, b: Pose, w: number, half: number) {
    if (w <= 0) return;
    for (let j = 0; j < this.n; j++) {
      if (half !== 2 && this.upper[j]! !== half) continue;
      for (let i = 3 * j; i < 3 * j + 3; i++) a.p[i] = a.p[i]! + (b.p[i]! - a.p[i]!) * w;
      slerp(a.q, 4 * j, a.q, 4 * j, b.q, 4 * j, w);
    }
  }
  /** model-space rotation of a joint */
  modelQ(o: Pose, j: number, out: Quaternion) {
    out.fromArray(o.q, 4 * j);
    for (let k = this.parent[j]!; k >= 0; k = this.parent[k]!) out.premultiply(qd.fromArray(o.q, 4 * k));
    return out;
  }
  modelP(o: Pose, j: number, out: Vector3) {
    out.fromArray(o.p, 3 * j);
    for (let k = this.parent[j]!; k >= 0; k = this.parent[k]!)
      out.applyQuaternion(qd.fromArray(o.q, 4 * k)).add(v4.fromArray(o.p, 3 * k));
    return out;
  }
}

/** closes the left hand after any blend: palm on `grip_L`, turned like `handL_target`; both ride on the weapon joint. Two-bone solve. */
export function solveLeftHand(rig: Rig, o: Pose) {
  const I = rig.index,
    U = I.upperL!,
    F = I.foreL!,
    H = I.handL!,
    T = I.handL_target!;
  const S = rig.modelP(o, U, v0),
    E = rig.modelP(o, F, v1),
    W = rig.modelP(o, H, v2),
    G = goal(rig, o, v3);
  if (W.distanceToSquared(G) < 1e-10) return 0;
  // out of reach: slide the hand along the haft (local +Y of the weapon joint) to the nearest point the arm can touch
  const a = S.distanceTo(E),
    b = E.distanceTo(W),
    R = (a + b) * 0.998;
  if (S.distanceTo(G) > R) {
    const h = axis.set(0, 1, 0).applyQuaternion(rig.modelQ(o, I.weapon!, qa)),
      d = delta.subVectors(S, G),
      m = d.dot(h),
      off2 = Math.max(0, d.lengthSq() - m * m),
      k = R * R > off2 ? m - Math.sign(m) * Math.sqrt(R * R - off2) : m;
    o.p[3 * I.grip_L! + 1] = o.p[3 * I.grip_L! + 1]! + k;
    goal(rig, o, v3);
  }
  // still short (only inside some fades): the shoulder reaches after it by the missing centimetres
  const lack = S.distanceTo(G) - R;
  if (lack > 1e-5) {
    const d = delta.subVectors(G, S).normalize().multiplyScalar(lack);
    S.add(d);
    E.add(d);
    W.add(d);
    d.applyQuaternion(rig.modelQ(o, rig.parent[U]!, qa).invert());
    for (let i = 0; i < 3; i++) o.p[3 * U + i] = o.p[3 * U + i]! + d.getComponent(i);
  }
  const reach = Math.min(S.distanceTo(G), (a + b) * 0.9995);
  const x = segmentA.subVectors(E, S),
    y = segmentB.subVectors(W, E),
    z = reachDir.subVectors(W, S);
  const ax = axis.crossVectors(x, y);
  if (ax.lengthSq() < 1e-10) ax.set(0, 1, 0);
  ax.normalize();
  const now = Math.acos(Math.min(1, Math.max(-1, x.dot(y) / (a * b)))),
    want = Math.PI - Math.acos(Math.min(1, Math.max(-1, (a * a + b * b - reach * reach) / (2 * a * b))));
  turn(rig, o, F, qa.setFromAxisAngle(ax, want - now));
  rig.modelP(o, H, v2);
  z.copy(v2).sub(v0).normalize();
  turn(rig, o, U, qa.setFromUnitVectors(z, x.copy(v3).sub(v0).normalize()));
  rig.modelQ(o, T, qa);
  rig.modelQ(o, rig.parent[H]!, qb).invert();
  qb.multiply(qa).toArray(o.q, 4 * H);
  return Math.max(0, lack);
}
/** wrist position that puts the palm on grip_L */
function goal(rig: Rig, o: Pose, out: Vector3) {
  const I = rig.index,
    p = palmOffset.fromArray(rig.restP, 3 * I.palm_L!).applyQuaternion(rig.modelQ(o, I.handL_target!, qa));
  return rig.modelP(o, I.grip_L!, out).sub(p);
}
function turn(rig: Rig, o: Pose, j: number, q: Quaternion) {
  const P = rig.modelQ(o, rig.parent[j]!, parentRot),
    L = localRot.fromArray(o.q, 4 * j);
  inverse
    .copy(P)
    .invert()
    .multiply(q)
    .multiply(P)
    .multiply(L)
    .normalize()
    .toArray(o.q, 4 * j);
}

const LOOP = ['Run', 'StrafeLeft', 'Backpedal', 'StrafeRight']; // travel angle 0, 90, 180, 270 degrees from the facing
const FULL = new Set(['Hook', 'Dash', 'Ultimate', 'Death']);
const UP = new Vector3(0, 1, 0);
const smooth = (x: number) => {
  x = Math.min(1, Math.max(0, x));
  return x * x * (3 - 2 * x);
};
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
  readonly dir = [1, 0];
  phase = 0;
  guardT = 0;
  action: string | null = null;
  t = 0;
  warp = 1;
  slam = true;
  fade = 0;
  fadeN = 0;
  snapLower = false;
  rate = 1;
  gait = 0;
  readonly gw = [0, 0, 0, 0];
  readonly turn = [0, 0, 0, 0];
  started = false;
  last = 0;
  constructor(readonly rig: Rig) {
    this.A = rig.pose();
    this.B = rig.pose();
    this.C = rig.pose();
    this.snap = rig.pose();
    this.out = rig.pose();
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
    this.slam = true;
    this.fade = 0;
    this.fadeN = 0;
    this.snapLower = false;
    this.rate = 1;
    this.gait = 0;
    this.gw.fill(0);
    this.turn.fill(0);
  }
  /** velocity relative to the facing, m/s: x forward, y left */
  velocity(x: number, y: number) {
    this.vx = x;
    this.vy = y;
  }
  /** slam: false is the plain SPACE dash, true the EX dash. A Hit does not replace a running action (the game's rule). */
  play(name: string, slam = true) {
    if (name === 'Hit' && this.action) return;
    this.freeze(name === 'Death' ? FADE.death : FADE.in, true);
    this.action = name;
    this.t = 0;
    this.slam = slam;
    this.warp = 1;
  }
  /** call when the client's dash ends, early or not. Plain dash: back to locomotion. EX dash before its swing: play the baked swing at double speed, so both hands stay on the haft. Otherwise jump to the landing. */
  land() {
    const sec = this.action ? this.rig.manifest.clips[this.action]!.sections : undefined;
    if (!sec || !sec.landing) return;
    if (this.action === 'Dash' && !this.slam) {
      this.stop();
      return;
    }
    const k = this.t * TPS,
      s = sec.landing[0]!;
    if (k >= s) return;
    this.freeze(FADE.land, true);
    if (sec.swing && k < sec.swing![0]!) {
      this.t = sec.swing![0]! / TPS;
      this.warp = 2;
    } else this.t = s / TPS;
  }
  stop(fade = FADE.interrupt) {
    if (!this.action) return;
    this.freeze(fade, FULL.has(this.action) || this.move < 0.5);
    this.action = null;
  }
  freeze(n: number, lower: boolean) {
    this.snap.p.set(this.out.p);
    this.snap.q.set(this.out.q);
    this.fade = this.fadeN = this.started ? n : 0;
    this.snapLower = lower;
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
    this.gaitStep(dt);
    this.rate = (this.last) / this.speed0;
    const d = this.rig.clips.Run?.duration ?? 1;
    if (this.move > 0) this.phase = (this.phase + (dt * this.rate) / d) % 1;
    this.guardT = (this.guardT + dt) % this.rig.clips.Guard!.duration;
    if (this.action) {
      const sec = this.rig.manifest.clips[this.action]!.sections;
      this.t += dt * this.warp;
      if (this.warp > 1 && this.t * TPS >= sec.swing![1]!) {
        this.t = sec.swing![1]! / TPS + (this.t - sec.swing![1]! / TPS) / this.warp;
        this.warp = 1;
      }
      if (this.action === 'Dash' && !this.slam && this.t * TPS > sec.carry![1]!) {
        this.t = sec.carry![1]! / TPS;
      }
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
  /** picks the gait whose own direction is nearest, with 8 degrees of hysteresis; the rest of the angle is a turn of the hips (at most 53) */
  gaitStep(dt: number) {
    const a = Math.atan2(this.dir[1]!, this.dir[0]!) / (Math.PI / 2);
    if (Math.abs(gaitOffset(a, this.gait)) > 0.5 + 8 / 90 || this.move === 0) {
      this.gait = 0;
      for (let i = 1; i < 4; i++) if (Math.abs(gaitOffset(a, i)) < Math.abs(gaitOffset(a, this.gait))) this.gait = i;
      if (this.move === 0) this.gw.fill(0);
    }
    const st = (dt * TPS) / FADE.gait;
    for (let i = 0; i < 4; i++) this.gw[i] = Math.max(0, Math.min(1, this.gw[i]! + (i === this.gait ? st : -st)));
    if (!(this.gw[0]! || this.gw[1]! || this.gw[2]! || this.gw[3]!)) this.gw[this.gait] = 1;
    for (let i = 0; i < 4; i++) this.turn[i] = gaitOffset(a, i) * (Math.PI / 2);
  }
  /** a gait with its hips and legs turned by `turn` about the vertical; the spine keeps its model-space rotation, so the aim does not move */
  gaitPose(i: number, o: Pose) {
    const rig = this.rig,
      pv = rig.index.pelvis!,
      s = rig.index.spine!,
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
        wl = FULL.has(this.action) ? wu : wu * (1 - smooth(this.move));
      this.over(A, C, wu, wl);
    }
    out.p.set(A.p);
    out.q.set(A.q);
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
      this.over(out, t, w, this.snapLower ? w : 1);
    }
    const release = this.action && rig.manifest.clips[this.action]?.left_hand_free_ticks;
    if (!release || this.t * TPS < release[0]! || this.t * TPS > release[1]!) solveLeftHand(rig, out);
  }
  /** upper and lower half of b over a, with the spine turned in model space */
  over(a: Pose, b: Pose, wu: number, wl: number) {
    const rig = this.rig,
      s = rig.index.spine!;
    const x = rig.modelQ(a, s, keep),
      y = rig.modelQ(b, s, qc);
    rig.mix(a, b, wl, 0);
    rig.mix(a, b, wu, 1);
    x.slerp(y, wu);
    rig
      .modelQ(a, rig.parent[s]!, qa)
      .invert()
      .multiply(x)
      .toArray(a.q, 4 * s);
  }
  write(bones = this.rig.bones) {
    const o = this.out;
    for (let j = 0; j < bones.length; j++) {
      bones[j]!.position.fromArray(o.p, 3 * j);
      bones[j]!.quaternion.fromArray(o.q, 4 * j);
    }
  }
}

function gaitOffset(angle: number, i: number) {
  const d = angle - i;
  return d - 4 * Math.round(d / 4);
}
