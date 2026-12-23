// Wrenna's fingers on the string and her arrow on its rest after blending, against her real export.
import { readFile } from 'node:fs/promises';
import { Quaternion, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { Animator, TPS } from './animator';
import type { Constraint } from './hand-constraint';
import type { RealisticProfile } from './profile';
import { Rig, type Manifest, type Pose } from './rig';
import { handOnString } from './string-hand';
import { parseWithoutImages } from './test-asset';

const JOINTS = {
  upper: 'upperR',
  elbow: 'elbowR',
  fore: 'foreR',
  hand: 'handR',
  pinch: 'pinch_R',
  nock: 'nock',
  arrow: 'arrow',
  rest: 'rest',
};

let rig: Rig;
let clips: string[];
beforeAll(async () => {
  const base = new URL('../../../../assets/realistic/wrenna/', import.meta.url);
  const manifest = JSON.parse(await readFile(new URL('wrenna.json', base), 'utf8')) as Manifest;
  rig = new Rig(await parseWithoutImages(await readFile(new URL('wrenna.glb', base))), manifest);
  clips = Object.keys(manifest.clips).filter((name) => !['Guard', 'Run', 'Backpedal', 'StrafeLeft', 'StrafeRight'].includes(name));
});

const at = (pose: Pose, name: string) => rig.modelP(pose, rig.index[name]!, new Vector3());
const turned = (pose: Pose, name: string) => rig.modelQ(pose, rig.index[name]!, new Quaternion()).normalize();
const degrees = (radians: number) => (radians * 180) / Math.PI;
const copy = (pose: Pose): Pose => ({ p: pose.p.slice(), q: pose.q.slice(), s: pose.s.slice() });
/** The arrow's +Y axis against the line from the arrow's joint to the rest, degrees. */
const offRest = (pose: Pose) =>
  degrees(new Vector3(0, 1, 0).applyQuaternion(turned(pose, 'arrow')).angleTo(at(pose, 'rest').sub(at(pose, 'arrow'))));
/** The largest change of one local number between two poses, over the joints not named. */
const moved = (a: Pose, b: Pose, except: readonly string[] = []) => {
  const skip = new Set(except.map((name) => rig.index[name]!));
  let most = 0;
  for (let j = 0; j < rig.n; j++) {
    if (skip.has(j)) continue;
    for (let i = 3 * j; i < 3 * j + 3; i++) most = Math.max(most, Math.abs(a.p[i]! - b.p[i]!), Math.abs(a.s[i]! - b.s[i]!));
    for (let i = 4 * j; i < 4 * j + 4; i++) most = Math.max(most, Math.abs(a.q[i]! - b.q[i]!));
  }
  return most;
};

/** An animator whose constraint is watched: the pose before it, the pose after it and what it was told. */
function watched(each: (before: Pose, after: Pose, held: boolean, constraint: Constraint) => void) {
  const profile: RealisticProfile = {
    id: 'wrenna',
    glb: 0,
    json: 0,
    hips: 'pelvis',
    split: 'spine',
    fullBody: ['Tumble', 'Death'],
    release: { ticks: 'string_free_ticks', in: 6, stop: 10 },
    constrain: (of) => {
      const solve = handOnString(JOINTS)(of);
      return (pose, action, tick, held) => {
        const before = copy(pose);
        solve(pose, action, tick, held);
        each(before, pose, held, solve);
      };
    },
  };
  return new Animator(rig, profile);
}

/** Every clip standing and walking eight ways, every windup of a cast interrupted, and every cast cut off by another. */
function play(animator: Animator): void {
  const ticks = (count: number) => {
    for (let i = 0; i < count; i++) animator.update(1 / TPS);
  };
  const start = (moving: number | null) => {
    animator.reset();
    if (moving !== null) animator.velocity(5.5 * Math.cos(moving), 5.5 * Math.sin(moving));
    ticks(20);
  };
  const length = (name: string) => rig.manifest.clips[name] as unknown as { duration_ticks: number; events: { fire?: number } };
  const casts = clips.filter((name) => name !== 'Hit' && name !== 'Death');
  for (const moving of [null, 0, 1, 2, 3, 4, 5, 6, 7].map((k) => (k === null ? null : (k * Math.PI) / 4))) {
    for (const name of clips) {
      start(moving);
      animator.play(name);
      ticks(length(name).duration_ticks + 12);
    }
  }
  for (const name of casts) {
    for (let stop = 1; stop < (length(name).events.fire ?? 0); stop++) {
      start(null);
      animator.play(name);
      ticks(stop);
      animator.stop();
      ticks(16);
    }
  }
  for (const first of casts) {
    for (const next of casts) {
      for (const cut of [(length(first).events.fire ?? 0) + 2, length(first).duration_ticks - 3]) {
        start(null);
        animator.play(first);
        ticks(cut);
        animator.play(next);
        ticks(length(next).duration_ticks + 12);
      }
    }
  }
}

describe('the hand on the string', () => {
  it('puts the fingers on the nock and the arrow on the rest in every held frame, and leaves a free hand alone', () => {
    let held = 0,
      free = 0;
    const worst = { fingers: 0, arrow: 0, axis: 0, hand: 0, others: 0, freed: 0 };
    play(
      watched((before, after, hold) => {
        if (!hold) {
          free++;
          worst.freed = Math.max(worst.freed, moved(before, after));
          return;
        }
        held++;
        worst.fingers = Math.max(worst.fingers, at(after, 'pinch_R').distanceTo(at(after, 'nock')));
        worst.arrow = Math.max(worst.arrow, at(after, 'arrow').distanceTo(at(after, 'nock')));
        worst.axis = Math.max(worst.axis, offRest(after));
        worst.hand = Math.max(worst.hand, degrees(turned(before, 'handR').angleTo(turned(after, 'handR'))));
        worst.others = Math.max(worst.others, moved(before, after, ['upperR', 'elbowR', 'foreR', 'handR', 'arrow']));
      }),
    );
    console.log(
      `string hand over ${held} held and ${free} free frames: fingers ${(worst.fingers * 1000).toFixed(3)} mm, arrow ${(worst.arrow * 1000).toFixed(3)} mm, axis ${worst.axis.toFixed(4)} degrees, hand turned ${worst.hand.toExponential(1)} degrees`,
    );
    expect(held).toBeGreaterThan(1000);
    expect(free).toBeGreaterThan(1000);
    expect(worst.fingers).toBeLessThan(0.005);
    expect(worst.arrow).toBeLessThan(0.005);
    expect(worst.axis).toBeLessThan(1);
    expect(worst.hand).toBeLessThan(0.001);
    expect(worst.others).toBe(0);
    expect(worst.freed).toBe(0);
  }, 60_000);

  it('does not move a pose that is already right', () => {
    let most = 0;
    let checked = 0;
    const animator = watched((_before, after, held, solve) => {
      if (!held) return;
      const again = copy(after);
      solve(again, null, 0, true);
      most = Math.max(most, moved(after, again));
      checked++;
    });
    animator.velocity(5.5, 0);
    animator.play('Longbow');
    for (let i = 0; i < 50; i++) animator.update(1 / TPS);
    expect(checked).toBeGreaterThan(10);
    expect(most).toBeLessThanOrEqual(1e-6);
  });

  it('stretches the arm towards a string out of reach', () => {
    const solve = handOnString(JOINTS)(rig);
    const pose = rig.sample('Guard', 0, rig.pose());
    const local = 3 * rig.index['nock']!;
    pose.p[local] = pose.p[local]! - 3;
    solve(pose, null, 0, true);
    for (const value of [...pose.p, ...pose.q]) expect(Number.isFinite(value)).toBe(true);
    const [shoulder, elbow, wrist] = ['upperR', 'foreR', 'handR'].map((name) => at(pose, name));
    const arm = shoulder!.distanceTo(elbow!) + elbow!.distanceTo(wrist!);
    expect(shoulder!.distanceTo(wrist!) / arm).toBeGreaterThan(0.999);
    const towards = at(pose, 'nock').sub(shoulder!);
    expect(degrees(wrist!.clone().sub(shoulder!).angleTo(towards))).toBeLessThan(15);
  });

  it('keeps the elbow on its side', () => {
    const solve = handOnString(JOINTS)(rig);
    const pose = rig.sample('Guard', 0, rig.pose());
    const side = () => {
      const [shoulder, elbow] = ['upperR', 'foreR'].map((name) => at(pose, name));
      const line = at(pose, 'handR').sub(shoulder!).normalize();
      const out = elbow!.sub(shoulder!);
      return out.addScaledVector(line, -out.dot(line)).normalize();
    };
    const before = side();
    const local = 3 * rig.index['nock']!;
    pose.p[local + 1] = pose.p[local + 1]! + 0.1;
    const bent = (name: string) => new Quaternion().fromArray(pose.q, 4 * rig.index[name]!).normalize();
    const [forearm, helper] = [bent('foreR'), bent('elbowR')];
    solve(pose, null, 0, true);
    expect(side().dot(before)).toBeGreaterThan(0.9);
    // The skinning joint at the elbow takes half of the forearm's extra bend.
    expect(forearm.angleTo(bent('foreR'))).toBeGreaterThan(0.02);
    expect(helper.angleTo(bent('elbowR'))).toBeCloseTo(forearm.angleTo(bent('foreR')) / 2, 5);
    expect(at(pose, 'pinch_R').distanceTo(at(pose, 'nock'))).toBeLessThan(1e-6);
  });
});
