// A skinned rig and its clips: linear sampling, mixing of two poses and model-space transforms. No AnimationMixer and no
// allocation per frame. All rotations are joint-local.
import { Quaternion, Vector3, Bone, type AnimationClip, type Object3D } from 'three';

export interface Manifest {
  upper_body_mask: string[];
  clips: Record<
    string,
    {
      nominal_speed_mps?: number;
      sections: Record<string, number[]>;
      left_hand_free_ticks?: number[];
      /** The joint a shot leaves from, or the two it leaves from midway between. */
      launch?: { anchor: string; midpoint_of?: readonly string[] };
    }
  >;
  actions?: Record<string, string>;
}
/** Per joint: position, rotation and scale. */
export type Pose = { p: Float64Array; q: Float64Array; s: Float64Array };
type Track = { j: number; part: keyof Pose; times: Float32Array; values: Float32Array };
const PARTS: Readonly<Record<string, keyof Pose>> = { position: 'p', quaternion: 'q', scale: 's' };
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
  qd = new Quaternion();
const v4 = new Vector3();
export class Rig {
  readonly bones: Bone[] = [];
  readonly index: Record<string, number> = {};
  readonly parent: number[];
  readonly upper: Uint8Array;
  readonly restP: Float64Array;
  readonly restQ: Float64Array;
  readonly restS: Float64Array;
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
    this.restS = new Float64Array(3 * this.n);
    this.upper = Uint8Array.from(this.bones, (b) => Number(manifest.upper_body_mask.includes(b.name)));
    this.bones.forEach((b, i) => {
      b.position.toArray(this.restP, 3 * i);
      b.quaternion.toArray(this.restQ, 4 * i);
      b.scale.toArray(this.restS, 3 * i);
    });
    for (const clip of gltf.animations) {
      const tracks: Track[] = [];
      for (const track of clip.tracks) {
        const [bone, property] = track.name.split('.');
        const j = this.index[bone!];
        const part = PARTS[property!];
        if (j !== undefined && part) tracks.push({ j, part, times: track.times, values: track.values });
      }
      this.clips[clip.name] = { duration: clip.duration, tracks };
    }
  }
  pose(): Pose {
    return { p: new Float64Array(3 * this.n), q: new Float64Array(4 * this.n), s: new Float64Array(3 * this.n) };
  }
  /** linear sampling of every track at t seconds; joints without a track take their rest value */
  sample(name: string, t: number, o: Pose) {
    o.p.set(this.restP);
    o.q.set(this.restQ);
    o.s.set(this.restS);
    const c = this.clips[name]!;
    for (let trackIndex = 0; trackIndex < c.tracks.length; trackIndex++) {
      const k = c.tracks[trackIndex]!;
      const T = k.times;
      let a = 0,
        b = T.length - 1;
      const turns = k.part === 'q',
        w = turns ? 4 : 3,
        V = k.values,
        D = o[k.part],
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
      if (turns) slerp(D, d, V, a * 4, V, b * 4, f);
      else for (let i = 0; i < 3; i++) D[d + i] = V[a * 3 + i]! + (V[b * 3 + i]! - V[a * 3 + i]!) * f;
    }
    return o;
  }
  /** a <- mix(a, b, w) for the joints of one half: half 1 upper, 0 lower, 2 all. Scale is never mixed: it hides a prop,
   *  and a weighted mix would draw the prop partly there. */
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
  /** model-space position of a joint. It leaves scale out: a hidden prop's joints stay where the prop would be. */
  modelP(o: Pose, j: number, out: Vector3) {
    out.fromArray(o.p, 3 * j);
    for (let k = this.parent[j]!; k >= 0; k = this.parent[k]!)
      out.applyQuaternion(qd.fromArray(o.q, 4 * k)).add(v4.fromArray(o.p, 3 * k));
    return out;
  }
}
