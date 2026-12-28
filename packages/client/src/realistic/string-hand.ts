// Keeps the drawing hand on the string after any blend: the fingers on the nock and the arrow pointing through the rest.
// Each clip is authored so; a blend of two is not. Two-bone solve, and the hand keeps its turn.
import { Quaternion, Vector3 } from 'three';
import type { Constraint } from './hand-constraint';
import type { Pose, Rig } from './rig';

export interface StringJoints {
  upper: string;
  /** The skinning joint at the elbow, which takes half of the forearm's extra bend. */
  elbow: string;
  fore: string;
  hand: string;
  pinch: string;
  nock: string;
  arrow: string;
  rest: string;
}

const UP = new Vector3(0, 1, 0);
const shoulder = new Vector3(),
  elbowAt = new Vector3(),
  wrist = new Vector3(),
  goal = new Vector3(),
  off = new Vector3(),
  towards = new Vector3(),
  pole = new Vector3(),
  bend = new Vector3(),
  from = new Vector3(),
  to = new Vector3();
const handRot = new Quaternion(),
  swing = new Quaternion(),
  half = new Quaternion(),
  modelRot = new Quaternion(),
  parentRot = new Quaternion();

/** A constraint for a rig, at work only while the hand is on the string. */
export function handOnString(joints: StringJoints): (rig: Rig) => Constraint {
  return (rig) => {
    const joint = (name: string) => {
      const index = rig.index[name];
      if (index === undefined) throw new Error(`missing joint ${name}`);
      return index;
    };
    const U = joint(joints.upper),
      B = joint(joints.elbow),
      F = joint(joints.fore),
      H = joint(joints.hand),
      P = joint(joints.pinch),
      N = joint(joints.nock),
      A = joint(joints.arrow),
      R = joint(joints.rest);
    // The bones keep their lengths in every clip. Worked out here: only a fade needs `reach`, too seldom for V8 to compile
    // it soon, and until then every step of arithmetic on a double allocates.
    const bone = (j: number) => Math.hypot(rig.restP[3 * j]!, rig.restP[3 * j + 1]!, rig.restP[3 * j + 2]!);
    const upper = bone(F),
      fore = bone(H),
      shortest = Math.abs(upper - fore) + 1e-4,
      longest = (upper + fore) * 0.9995,
      upperSq = upper * upper,
      difference = upperSq - fore * fore;
    /** Turns joint `j` by `turn` in model space, about its own origin. */
    const turn = (o: Pose, j: number, by: Quaternion) => {
      rig.modelQ(o, rig.parent[j]!, parentRot);
      rig.modelQ(o, j, modelRot).premultiply(by).premultiply(parentRot.invert()).normalize().toArray(o.q, 4 * j);
    };
    const reach = (o: Pose) => {
      // The hand keeps its turn, so the fingers move with the wrist.
      off.copy(rig.modelP(o, N, to)).sub(rig.modelP(o, P, from));
      if (off.lengthSq() < 1e-12) return;
      rig.modelP(o, U, shoulder);
      rig.modelP(o, F, elbowAt);
      rig.modelP(o, H, wrist);
      rig.modelQ(o, H, handRot);
      goal.copy(wrist).add(off);
      towards.copy(goal).sub(shoulder);
      let d = towards.length();
      if (d > longest) d = longest;
      else if (d < shortest) d = shortest;
      towards.normalize();
      goal.copy(shoulder).addScaledVector(towards, d);
      const along = (difference / d + d) / 2,
        outSq = upperSq - along * along;
      // The elbow's side of the line from shoulder to wrist, carried over to the new line.
      pole.copy(elbowAt).sub(shoulder).projectOnPlane(towards).normalize();
      bend.copy(shoulder).addScaledVector(towards, along);
      if (outSq > 0) bend.addScaledVector(pole, Math.sqrt(outSq));
      from.copy(elbowAt).sub(shoulder).normalize();
      to.copy(bend).sub(shoulder).normalize();
      turn(o, U, swing.setFromUnitVectors(from, to));
      from.copy(rig.modelP(o, H, wrist)).sub(rig.modelP(o, F, elbowAt)).normalize();
      to.copy(goal).sub(elbowAt).normalize();
      turn(o, F, swing.setFromUnitVectors(from, to));
      turn(o, B, half.identity().slerp(swing, 0.5));
      rig.modelQ(o, F, parentRot).invert();
      parentRot.multiply(handRot).normalize().toArray(o.q, 4 * H);
    };
    const aim = (o: Pose) => {
      to.copy(rig.modelP(o, R, to)).sub(rig.modelP(o, A, from)).normalize();
      from.copy(UP).applyQuaternion(rig.modelQ(o, A, modelRot));
      if (from.distanceToSquared(to) < 1e-12) return;
      turn(o, A, swing.setFromUnitVectors(from, to));
    };
    return (pose, _action, _tick, held) => {
      if (!held) return;
      reach(pose);
      aim(pose);
    };
  };
}
