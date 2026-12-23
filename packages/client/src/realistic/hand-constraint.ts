// Keeps the off hand on a two-handed haft after any blend: the palm on its grip, turned like the hand target; both ride
// on the shaft joint. Two-bone solve.
import { Quaternion, Vector3 } from 'three';
import type { Pose, Rig } from './rig';

/**
 * Corrects a composed pose. `tick` is the time in the action's clip, meaningless when there is none. `held` says that the
 * playing clip has the hand on its hold and that the pose a running fade comes from had it too (the profile's `release`;
 * always true without one).
 */
export type Constraint = (pose: Pose, action: string | null, tick: number, held: boolean) => void;

export interface ShaftJoints {
  upper: string;
  fore: string;
  hand: string;
  palm: string;
  grip: string;
  target: string;
  shaft: string;
}

const qa = new Quaternion(),
  qb = new Quaternion();
const v0 = new Vector3(),
  v1 = new Vector3(),
  v2 = new Vector3(),
  v3 = new Vector3();
const axis = new Vector3(),
  delta = new Vector3(),
  segmentA = new Vector3(),
  segmentB = new Vector3(),
  reachDir = new Vector3(),
  palmOffset = new Vector3();
const parentRot = new Quaternion(),
  localRot = new Quaternion(),
  inverse = new Quaternion();

/** A constraint for a rig, skipped during the clip's `left_hand_free_ticks`. */
export function handOnShaft(joints: ShaftJoints): (rig: Rig) => Constraint {
  return (rig) => {
    const joint = (name: string) => {
      const index = rig.index[name];
      if (index === undefined) throw new Error(`missing joint ${name}`);
      return index;
    };
    const U = joint(joints.upper),
      F = joint(joints.fore),
      H = joint(joints.hand),
      T = joint(joints.target),
      palm = joint(joints.palm),
      grip = joint(joints.grip),
      shaft = joint(joints.shaft);
    const solve = (o: Pose) => {
      const S = rig.modelP(o, U, v0),
        E = rig.modelP(o, F, v1),
        W = rig.modelP(o, H, v2),
        G = goal(rig, o, palm, grip, T, v3);
      if (W.distanceToSquared(G) < 1e-10) return;
      // out of reach: slide the hand along the haft (local +Y of the shaft joint) to the nearest point the arm can touch
      const a = S.distanceTo(E),
        b = E.distanceTo(W),
        R = (a + b) * 0.998;
      if (S.distanceTo(G) > R) {
        const h = axis.set(0, 1, 0).applyQuaternion(rig.modelQ(o, shaft, qa)),
          d = delta.subVectors(S, G),
          m = d.dot(h),
          off2 = Math.max(0, d.lengthSq() - m * m),
          k = R * R > off2 ? m - Math.sign(m) * Math.sqrt(R * R - off2) : m;
        o.p[3 * grip + 1] = o.p[3 * grip + 1]! + k;
        goal(rig, o, palm, grip, T, v3);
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
    };
    return (pose, action, tick) => {
      const release = action && rig.manifest.clips[action]?.left_hand_free_ticks;
      if (!release || tick < release[0]! || tick > release[1]!) solve(pose);
    };
  };
}

/** wrist position that puts the palm on the grip */
function goal(rig: Rig, o: Pose, palm: number, grip: number, target: number, out: Vector3) {
  const p = palmOffset.fromArray(rig.restP, 3 * palm).applyQuaternion(rig.modelQ(o, target, qa));
  return rig.modelP(o, grip, out).sub(p);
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
