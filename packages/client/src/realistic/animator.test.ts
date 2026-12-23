import { readFile } from 'node:fs/promises';
import { AnimationClip, Bone, Group, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three';
import { expect, it } from 'vitest';
import { Animator } from './animator';
import { RealisticMotion } from './motion';
import type { RealisticProfile } from './profile';
import { HARGRIM } from './profile-hargrim';
import { Rig, type Manifest } from './rig';
import { parseWithoutImages } from './test-asset';

async function hargrim() {
  const base = new URL('../../../../assets/realistic/hargrim/', import.meta.url);
  const asset = await parseWithoutImages(await readFile(new URL('hargrim.glb', base)));
  const manifest = JSON.parse(await readFile(new URL('hargrim.json', base), 'utf8')) as Manifest;
  return new Rig(asset, manifest);
}

const COMMON = ['Guard', 'Run', 'Backpedal', 'StrafeLeft', 'StrafeRight', 'Hit', 'Death'];
const BARE: RealisticProfile = { id: 'bare', glb: 0, json: 0, hips: 'hips', split: 'waist', fullBody: ['Death'] };

// A built skeleton with no arms and no weapon: root, hips, split and two legs. Each clip turns every joint by its own
// angle and lifts the hips, so clips tell apart.
function bare() {
  const bones = ['root', 'hips', 'waist', 'legL', 'legR'].map((name) => Object.assign(new Bone(), { name }));
  const [root, hips, waist, legL, legR] = bones as [Bone, Bone, Bone, Bone, Bone];
  root.add(hips);
  hips.add(waist, legL, legR);
  hips.position.set(0, 1, 0);
  const scene = new Group().add(root);
  const names = [...COMMON, 'Strike', 'StrikeEx'];
  const animations = names.map((name, i) => {
    const turned = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.05 * (i + 1));
    const end = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.04 * (i + 1));
    return new AnimationClip(name, 0.5, [
      ...[hips, waist, legL, legR].map(
        (bone) => new QuaternionKeyframeTrack(`${bone.name}.quaternion`, [0, 0.5], [...turned.toArray(), ...end.toArray()]),
      ),
      new VectorKeyframeTrack('hips.position', [0, 0.5], [0, 1, 0, 0, 1.01 + 0.01 * i, 0]),
    ]);
  });
  const manifest: Manifest = {
    upper_body_mask: ['waist'],
    clips: Object.fromEntries(names.map((name) => [name, { sections: {} }])),
  };
  return new Rig({ scene, animations }, manifest);
}

it('keeps both palms on the hammer through moving strikes and holds the last death frame', async () => {
  const rig = await hargrim();
  const anim = new Animator(rig, HARGRIM);
  const authored = rig.pose();
  const weapon = rig.index.weapon!;
  const weaponRotation = (pose: typeof authored) => rig.modelQ(pose, weapon, new Quaternion()).normalize();
  expect(weaponRotation(anim.update(0)).angleTo(weaponRotation(rig.sample('Guard', 0, authored)))).toBeLessThan(0.001);
  for (const [direction, name] of [
    [0, 'BasicAttack'],
    [1, 'HeavyAttack'],
    [2, 'BasicAttack'],
  ] as const) {
    anim.velocity(direction === 0 ? 5.5 : direction === 2 ? -5.5 : 0, direction === 1 ? 5.5 : 0);
    for (let i = 0; i < 35; i++) anim.update(1 / 60);
    expect(anim.gait).toBe(direction);
    anim.play(name);
    const start = anim.phase;
    const footStart = rig.modelP(anim.out, rig.index.footL!, new Vector3());
    for (let i = 0; i < 30; i++) {
      const pose = anim.update(1 / 60);
      for (const side of ['L', 'R']) {
        const palm = rig.modelP(pose, rig.index['palm_' + side]!, new Vector3());
        const grip = rig.modelP(pose, rig.index['grip_' + side]!, new Vector3());
        expect(palm.distanceTo(grip)).toBeLessThan(0.005);
      }
      if (i === 7) {
        expect(anim.phase).not.toBe(start);
        expect(rig.modelP(pose, rig.index.footL!, new Vector3()).distanceTo(footStart)).toBeGreaterThan(0.01);
      }
      if (i + 1 === (name === 'BasicAttack' ? 9 : 24)) {
        const contact = rig.sample(name, (i + 1) / 60, authored);
        expect(weaponRotation(pose).angleTo(weaponRotation(contact))).toBeLessThan(0.001);
      }
    }
  }
  anim.play('Death');
  const final = anim.update(2).q.slice();
  expect(anim.update(1).q).toEqual(final);
});

it('plays from event ticks, preserves event order, and lands each dash variant', async () => {
  const anim = new Animator(await hargrim(), HARGRIM);
  const motion = new RealisticMotion(anim, HARGRIM.actions!);
  for (const [slot, clip] of [
    ['Q', 'Rally'],
    ['E', 'Hook'],
    ['R', 'Shield'],
    ['M2', 'HeavyAttack'],
    ['M1', 'BasicAttack'],
  ] as const) {
    motion.cast(20, slot, false);
    expect(anim.action).toBe(clip);
  }
  motion.hit(22);
  motion.advance(29);
  expect(anim.action).toBe('BasicAttack');
  expect(anim.t * 60).toBeCloseTo(9);
  motion.interrupt(30);
  motion.hit(30);
  expect(anim.action).toBe('Hit');
  motion.cast(31, 'SPACE', false);
  motion.advance(45);
  expect(anim.t * 60).toBeCloseTo(11);
  motion.land(45);
  expect(anim.action).toBeNull();
  motion.cast(50, 'SPACE', true);
  motion.land(53);
  motion.advance(54);
  expect(anim.t * 60).toBeCloseTo(13);
  motion.advance(62);
  expect(anim.t * 60).toBeCloseTo(22);
  motion.cast(65, 'SPACE', true);
  motion.land(79);
  expect(anim.t * 60).toBeCloseTo(15);
  motion.cast(80, 'F', false);
  motion.land(127);
  expect(anim.t * 60).toBeCloseTo(48);
  motion.death(128);
  motion.hit(150);
  expect(anim.action).toBe('Death');
  motion.reset(180);
  expect(anim.action).toBeNull();
});

it('a rig without arms, weapon or constraint plays', () => {
  const rig = bare();
  const anim = new Animator(rig, BARE);
  const motion = new RealisticMotion(anim, { M1: 'Strike' });
  const hips = () => anim.out.p[3 * rig.index.hips! + 1]!;
  const guard = anim.update(1 / 60).q.slice();
  anim.velocity(0, 5.5);
  for (let i = 0; i < 20; i++) anim.update(1 / 60);
  expect(anim.move).toBe(1);
  expect(anim.gait).toBe(1);
  expect(anim.out.q).not.toEqual(guard);
  motion.cast(1, 'M1', false);
  motion.advance(10);
  expect(anim.action).toBe('Strike');
  motion.interrupt(10);
  expect(anim.action).toBeNull();
  motion.death(11);
  motion.advance(300);
  expect(anim.action).toBe('Death');
  expect(hips()).toBeGreaterThan(1);
  motion.reset(301);
  expect(anim.action).toBeNull();
  anim.write();
  expect(rig.bones[rig.index.hips!]!.position.y).toBe(hips());
});

it('hides a prop its clip scales away and fades it back in when the cast is cut off', () => {
  const rig = bare();
  const { waist } = Object.fromEntries(rig.bones.map((bone) => [bone.name, bone]));
  const prop = Object.assign(new Bone(), { name: 'prop' });
  const tip = Object.assign(new Bone(), { name: 'tip' });
  prop.position.set(0.2, 0, 0);
  tip.position.set(0, 0.7, 0);
  waist!.add(prop.add(tip));
  // Strike with its prop: seen until 0.1 s, gone from 0.2 s on.
  const animations = Object.entries(rig.clips).map(
    ([name, { duration }]) =>
      new AnimationClip(name, duration, [
        new VectorKeyframeTrack('hips.position', [0, duration], [0, 1, 0, 0, 1, 0]),
        ...(name === 'Strike'
          ? [new VectorKeyframeTrack('prop.scale', [0, 0.1, 0.2, 0.5], [1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0])]
          : []),
      ]),
  );
  const scene = rig.bones[0]!.parent!;
  const mask = ['waist', 'prop', 'tip'];
  const anim = new Animator(new Rig({ scene, animations }, { ...rig.manifest, upper_body_mask: mask }), BARE);
  const shown = () => {
    anim.write();
    return prop.scale.toArray();
  };
  anim.update(1 / 60);
  anim.play('Strike');
  anim.update(0.1);
  expect(shown()).toEqual([1, 1, 1]);
  anim.update(0.05);
  for (const value of shown()) expect(value).toBeCloseTo(0.5);
  anim.update(0.1);
  expect(shown()).toEqual([0, 0, 0]);
  expect(waist!.scale.toArray()).toEqual([1, 1, 1]);
  // A launch flash sits on the tip: hidden or not, it is where the prop would be.
  expect(anim.rig.modelP(anim.out, anim.rig.index.tip!, new Vector3()).toArray()).toEqual([0.2, 1.7, 0]);
  anim.stop();
  anim.update(3 / 60);
  for (const value of shown()) expect(value).toBeCloseTo(0.5);
  anim.update(3 / 60);
  expect(shown()).toEqual([1, 1, 1]);
});

it('an EX without its own clip uses the slot clip', () => {
  const anim = new Animator(bare(), BARE);
  const motion = new RealisticMotion(anim, { M1: 'Strike', M2: 'Strike', EX_M2: 'StrikeEx' });
  motion.cast(1, 'M1', true);
  expect(anim.action).toBe('Strike');
  motion.cast(2, 'M2', true);
  expect(anim.action).toBe('StrikeEx');
  motion.cast(3, 'M2', false);
  expect(anim.action).toBe('Strike');
  motion.interrupt(4);
  motion.cast(5, 'Q', false);
  expect(anim.action).toBeNull();
});

it('a landing without a landing section changes nothing', () => {
  const anim = new Animator(bare(), BARE);
  anim.update(1 / 60);
  anim.play('Strike', false);
  anim.update(6 / 60);
  const before = [anim.t, anim.fade, anim.warp, anim.action];
  anim.land();
  expect([anim.t, anim.fade, anim.warp, anim.action]).toEqual(before);
});

it('reset clears action, fade and rule state', async () => {
  const rig = await hargrim();
  const used = new Animator(rig, HARGRIM);
  used.velocity(5.5, 0);
  for (let i = 0; i < 20; i++) used.update(1 / 60);
  used.play('Dash', true);
  for (let i = 0; i < 5; i++) used.update(1 / 60);
  used.land();
  used.update(1 / 60);
  expect([used.action, used.warp, used.fade > 0]).toEqual(['Dash', 2, true]);
  used.reset();
  const fresh = new Animator(rig, HARGRIM);
  for (const anim of [used, fresh]) anim.velocity(2.75, 2.75);
  for (let i = 0; i < 60; i++) {
    const a = used.update(1 / 60);
    const b = fresh.update(1 / 60);
    expect([used.action, used.warp, used.fade]).toEqual([fresh.action, fresh.warp, fresh.fade]);
    expect([...a.p, ...a.q].every((value, j) => Object.is(value, [...b.p, ...b.q][j]))).toBe(true);
  }
});

it('a dead champion ignores a cast and an interrupt', () => {
  const anim = new Animator(bare(), BARE);
  const motion = new RealisticMotion(anim, { M1: 'Strike' });
  motion.death(1);
  motion.cast(2, 'M1', false);
  expect(anim.action).toBe('Death');
  motion.interrupt(3);
  expect(anim.action).toBe('Death');
});

it('a late tick does not move the clock back', () => {
  const anim = new Animator(bare(), BARE);
  const motion = new RealisticMotion(anim, { M1: 'Strike' });
  motion.cast(10, 'M1', false);
  motion.advance(14);
  motion.advance(8);
  motion.advance(15);
  expect(anim.t * 60).toBeCloseTo(5);
});

it("stopping a moving champion's full-body clip fades the legs from the frozen pose", () => {
  const rig = bare();
  const anim = new Animator(rig, { ...BARE, fullBody: ['Strike'] });
  anim.velocity(5.5, 0);
  for (let i = 0; i < 20; i++) anim.update(1 / 60);
  anim.play('Strike');
  for (let i = 0; i < 6; i++) anim.update(1 / 60);
  const leg = rig.index.legL!;
  const turn = (q: Float64Array) => new Quaternion().fromArray(q, 4 * leg);
  const held = turn(anim.out.q);
  anim.stop();
  const first = turn(anim.update(0).q);
  expect(first.angleTo(held)).toBeLessThan(1e-6);
  const next = turn(anim.update(1 / 60).q);
  for (let i = 0; i < 10; i++) anim.update(1 / 60);
  // The first faded tick is still near the frozen pose, far from where the legs end up.
  expect(next.angleTo(held)).toBeLessThan(turn(anim.out.q).angleTo(held) / 2);
});
