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
// The lengths of one solve. In an array and not in arguments, which would box a double (issue #89).
const UPPER = 0,
  FORE = 1,
  FAR = 2,
  LINE = 3,
  ALONG = 4,
  OUT = 5,
  ASIDE = 6;
const size = new Float64Array(7);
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
    /** Turns joint `j` by `turn` in model space, about its own origin. */
    const turn = (o: Pose, j: number, by: Quaternion) => {
      rig.modelQ(o, rig.parent[j]!, parentRot);
      rig.modelQ(o, j, modelRot).premultiply(by).premultiply(parentRot.invert()).normalize().toArray(o.q, 4 * j);
    };
    const reach = (o: Pose) => {
      // The hand keeps its turn, so the fingers move with the wrist.
      rig.modelP(o, N, to);
      off.subVectors(to, rig.modelP(o, P, from));
      if (off.x * off.x + off.y * off.y + off.z * off.z < 1e-12) return;
      rig.modelP(o, U, shoulder);
      rig.modelP(o, F, elbowAt);
      rig.modelP(o, H, wrist);
      rig.modelQ(o, H, handRot);
      goal.addVectors(wrist, off);
      from.subVectors(elbowAt, shoulder);
      size[UPPER] = Math.sqrt(from.x * from.x + from.y * from.y + from.z * from.z);
      from.subVectors(wrist, elbowAt);
      size[FORE] = Math.sqrt(from.x * from.x + from.y * from.y + from.z * from.z);
      towards.subVectors(goal, shoulder);
      size[FAR] = Math.sqrt(towards.x * towards.x + towards.y * towards.y + towards.z * towards.z);
      // Out of reach, the arm stops just short of straight.
      size[LINE] = Math.max(
        Math.abs(size[UPPER]! - size[FORE]!) + 1e-4,
        Math.min(size[FAR]!, (size[UPPER]! + size[FORE]!) * 0.9995),
      );
      size[ALONG] = (size[UPPER]! * size[UPPER]! - size[FORE]! * size[FORE]! + size[LINE]! * size[LINE]!) / (2 * size[LINE]!);
      size[OUT] = Math.sqrt(Math.max(size[UPPER]! * size[UPPER]! - size[ALONG]! * size[ALONG]!, 0));
      towards.x /= size[FAR]!;
      towards.y /= size[FAR]!;
      towards.z /= size[FAR]!;
      // The elbow's side of the line from shoulder to wrist, carried over to the new line.
      pole.subVectors(elbowAt, shoulder);
      size[ASIDE] = pole.x * towards.x + pole.y * towards.y + pole.z * towards.z;
      pole.x -= towards.x * size[ASIDE]!;
      pole.y -= towards.y * size[ASIDE]!;
      pole.z -= towards.z * size[ASIDE]!;
      pole.normalize();
      goal.x = shoulder.x + towards.x * size[LINE]!;
      goal.y = shoulder.y + towards.y * size[LINE]!;
      goal.z = shoulder.z + towards.z * size[LINE]!;
      bend.x = shoulder.x + towards.x * size[ALONG]! + pole.x * size[OUT]!;
      bend.y = shoulder.y + towards.y * size[ALONG]! + pole.y * size[OUT]!;
      bend.z = shoulder.z + towards.z * size[ALONG]! + pole.z * size[OUT]!;
      from.subVectors(elbowAt, shoulder).normalize();
      to.subVectors(bend, shoulder).normalize();
      turn(o, U, swing.setFromUnitVectors(from, to));
      rig.modelP(o, H, wrist);
      from.subVectors(wrist, rig.modelP(o, F, elbowAt)).normalize();
      to.subVectors(goal, elbowAt).normalize();
      turn(o, F, swing.setFromUnitVectors(from, to));
      turn(o, B, half.identity().slerp(swing, 0.5));
      rig.modelQ(o, F, parentRot).invert();
      parentRot.multiply(handRot).normalize().toArray(o.q, 4 * H);
    };
    const aim = (o: Pose) => {
      rig.modelP(o, R, to);
      to.sub(rig.modelP(o, A, from)).normalize();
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
