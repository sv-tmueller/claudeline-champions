import { readFile } from 'node:fs/promises';
import { AnimationClip, Bone, Group, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three';
import { expect, it } from 'vitest';
import { Animator, FADE } from './animator';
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

// The bare rig with a prop on the waist, which Strike sees until 0.1 s and scales to nothing by 0.2 s.
function propped(profile: RealisticProfile = BARE) {
  const rig = bare();
  const { waist } = Object.fromEntries(rig.bones.map((bone) => [bone.name, bone]));
  const prop = Object.assign(new Bone(), { name: 'prop' });
  const tip = Object.assign(new Bone(), { name: 'tip' });
  prop.position.set(0.2, 0, 0);
  tip.position.set(0, 0.7, 0);
  waist!.add(prop.add(tip));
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
  const anim = new Animator(new Rig({ scene, animations }, { ...rig.manifest, upper_body_mask: mask }), profile);
  const shown = () => {
    anim.write();
    return prop.scale.toArray();
  };
  return { anim, shown, waist: waist!, motion: new RealisticMotion(anim, { M1: 'Strike', M2: 'StrikeEx' }) };
}

it('hides a prop its clip scales away and shows it again after a cast cut off', () => {
  const { anim, shown, waist } = propped();
  anim.update(1 / 60);
  anim.play('Strike');
  anim.update(0.1);
  expect(shown()).toEqual([1, 1, 1]);
  anim.update(0.05);
  for (const value of shown()) expect(value).toBeCloseTo(0.5);
  anim.update(0.1);
  expect(shown()).toEqual([0, 0, 0]);
  expect(waist.scale.toArray()).toEqual([1, 1, 1]);
  // A launch flash sits on the tip: hidden or not, it is where the prop would be.
  expect(anim.rig.modelP(anim.out, anim.rig.index.tip!, new Vector3()).toArray()).toEqual([0.2, 1.7, 0]);
  anim.stop();
  anim.update(3 / 60);
  expect(shown()).toEqual([0.001, 0.001, 0.001]);
  anim.update(3 / 60);
  expect(shown()).toEqual([1, 1, 1]);
});

const HIDDEN = [0.001, 0.001, 0.001];
const SHOWN = [1, 1, 1];

it('a blend never scales a weapon', () => {
  // A prop hidden when the pose is frozen stays hidden to the end of the fade, and is back on the tick it ends.
  for (const [name, ticks] of [
    ['interrupt', FADE.interrupt],
    ['StrikeEx', FADE.in],
    ['Death', FADE.death],
  ] as const) {
    const { anim, shown } = propped();
    anim.update(1 / 60);
    anim.play('Strike');
    anim.update(0.25);
    if (name === 'interrupt') anim.stop();
    else anim.play(name);
    for (let i = 1; i < ticks; i++) {
      anim.update(1 / 60);
      expect(shown(), `${name}, fade tick ${i}`).toEqual(HIDDEN);
    }
    anim.update(1 / 60);
    expect(shown(), `${name}, fade over`).toEqual(SHOWN);
  }
  // Half through its ramp the frozen prop counts as hidden below 0.5 and as shown from 0.5 on.
  for (const [at, expected] of [
    [0.14, SHOWN],
    [0.16, HIDDEN],
  ] as const) {
    const { anim, shown } = propped();
    anim.update(1 / 60);
    anim.play('Strike');
    anim.update(at);
    anim.stop();
    for (let i = 1; i < FADE.interrupt; i++) {
      anim.update(1 / 60);
      expect(shown(), `frozen at ${at}, fade tick ${i}`).toEqual(expected);
    }
  }
  // Without a fade the authored ramp is played exactly: every tick of the clip past the fade into it.
  const { anim, shown } = propped();
  const authored = anim.rig.pose();
  anim.update(1 / 60);
  anim.play('Strike');
  for (let i = 1; i <= 20; i++) {
    anim.update(1 / 60);
    if (i <= FADE.in) continue;
    anim.rig.sample('Strike', anim.t, authored);
    const prop = 3 * anim.rig.index.prop!;
    expect(shown(), `tick ${i}`).toEqual([...authored.s.slice(prop, prop + 3)]);
  }
});

it('a round reset shows a hidden prop at once', () => {
  const { shown, motion } = propped();
  motion.cast(1, 'M1', false);
  motion.advance(16);
  expect(shown()).toEqual([0, 0, 0]);
  motion.reset(17);
  motion.advance(17);
  expect(shown()).toEqual(SHOWN);
});

it('a clip with its own fade', () => {
  const rig = bare();
  const anim = new Animator(rig, { ...BARE, fadeIn: { Strike: 1, StrikeEx: 0 } });
  const apart = (q: Float64Array) => {
    let worst = 0;
    for (let j = 0; j < rig.n; j++) {
      // Float32 keys are not quite unit, which `angleTo` would read as a turn.
      const a = new Quaternion().fromArray(anim.out.q, 4 * j).normalize();
      worst = Math.max(worst, a.angleTo(new Quaternion().fromArray(q, 4 * j).normalize()));
    }
    return worst;
  };
  const off = (name: string) => apart(rig.sample(name, anim.t, rig.pose()).q);
  anim.update(1 / 60);
  anim.play('StrikeEx');
  anim.update(0);
  expect(off('StrikeEx')).toBeLessThan(1e-6);
  anim.reset();
  anim.update(1 / 60);
  const guard = anim.out.q.slice();
  anim.play('Strike');
  anim.update(0);
  expect(apart(guard)).toBeLessThan(1e-6);
  anim.update(1 / 60);
  expect(off('Strike')).toBeLessThan(1e-6);
});

it('a gait that fades out in a reversal keeps its turn of the hips', () => {
  /** The largest turn and the largest change of it in one tick of a gait that has weight before and after, degrees. */
  const worst = (profile: RealisticProfile, angle: number) => {
    const anim = new Animator(bare(), profile);
    let turn = 0;
    let change = 0;
    for (const sign of [1, -1, 1]) {
      anim.velocity(sign * 5.5 * Math.cos(angle), sign * 5.5 * Math.sin(angle));
      for (let i = 0; i < 20; i++) {
        const before = [...anim.turn];
        const weights = [...anim.gw];
        anim.update(1 / 60);
        for (let g = 0; g < 4; g++) {
          if (!(anim.gw[g]! > 0)) continue;
          turn = Math.max(turn, Math.abs(anim.turn[g]!));
          if (weights[g]! > 0) change = Math.max(change, Math.abs(anim.turn[g]! - before[g]!));
        }
      }
    }
    return { turn: (turn * 180) / Math.PI, change: (change * 180) / Math.PI };
  };
  for (const angle of [0, Math.PI / 4]) {
    const held = worst({ ...BARE, holdGait: true }, angle);
    expect(held.turn).toBeLessThan(53.01);
    // The chosen gait still follows the direction as it settles.
    expect(held.change).toBeLessThan(15);
  }
  expect(worst(BARE, 0).turn).toBeGreaterThan(179);
  expect(worst(BARE, Math.PI / 4).change).toBeGreaterThan(90);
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

// The bare rig whose Guard turns legL and the waist about X from 150 to 210 degrees in half a second, 2 degrees a tick,
// while every other clip leaves them at rest. A cast cut off then fades towards a target that passes 180 degrees from it.
function turning(profile: RealisticProfile = BARE) {
  const rig = bare();
  const about = (angle: number) => new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (angle * Math.PI) / 180);
  const animations = Object.entries(rig.clips).map(
    ([name, { duration }]) =>
      new AnimationClip(
        name,
        duration,
        ['legL', 'waist'].map(
          (bone) =>
            new QuaternionKeyframeTrack(
              `${bone}.quaternion`,
              [0, duration],
              [...about(name === 'Guard' ? 150 : 0).toArray(), ...about(name === 'Guard' ? 210 : 0).toArray()],
            ),
        ),
      ),
  );
  const anim = new Animator(new Rig({ scene: rig.bones[0]!.parent!, animations }, rig.manifest), profile);
  /** The turn of a joint about X in the composed pose, in (-180, 180] degrees. Model space is the same here: nothing
   *  above either joint turns. */
  const turn = (name: string) => {
    const q = anim.out.q;
    const o = 4 * anim.rig.index[name]!;
    const angle = (2 * Math.atan2(q[o]!, q[o + 3]!) * 180) / Math.PI;
    return angle > 180 ? angle - 360 : angle <= -180 ? angle + 360 : angle;
  };
  /** Cuts off a cast on the tick Guard reads about 178 degrees. */
  const cut = () => {
    anim.update(1 / 60);
    anim.play('Strike');
    for (let i = 0; i < 13; i++) anim.update(1 / 60);
    anim.stop();
  };
  return { anim, turn, cut };
}

it.each([
  ['a joint', 'legL', BARE],
  ['the split joint', 'waist', BARE],
  ['a held weapon', 'legL', { ...BARE, held: 'legL' }],
] as const)('a fade keeps its arc side when the target passes 180 degrees: %s', (_what, joint, profile) => {
  const { anim, turn, cut } = turning(profile);
  cut();
  let before = turn(joint);
  expect(before).toBeCloseTo(0, 3);
  for (let i = 1; i <= FADE.interrupt; i++) {
    anim.update(1 / 60);
    // Unwrapped, since the target itself ends past 180.
    const now = turn(joint) < -90 ? turn(joint) + 360 : turn(joint);
    expect(now - before, `tick ${i}`).toBeGreaterThan(0);
    expect(now - before, `tick ${i}`).toBeLessThan(60);
    before = now;
  }
  // The last tick of the fade is the target exactly.
  const target = anim.rig.sample('Guard', anim.guardT, anim.rig.pose());
  const o = 4 * anim.rig.index[joint]!;
  const is = new Quaternion().fromArray(anim.out.q, o).normalize();
  expect(is.angleTo(new Quaternion().fromArray(target.q, o).normalize())).toBeLessThan(1e-6);
  expect(before).toBeGreaterThan(180);
});

it('a second cast in the middle of such a fade starts afresh, the short way', () => {
  const { anim, turn, cut } = turning();
  cut();
  for (let i = 0; i < 4; i++) anim.update(1 / 60);
  let before = turn('legL');
  expect(before).toBeGreaterThan(90);
  anim.play('StrikeEx');
  for (let i = 1; i <= FADE.in; i++) {
    anim.update(1 / 60);
    for (const joint of ['legL', 'waist']) expect(turn(joint), `${joint} tick ${i}`).toBeGreaterThanOrEqual(-1e-3);
    expect(turn('legL'), `tick ${i}`).toBeLessThan(before);
    before = turn('legL');
  }
  expect(before).toBeCloseTo(0, 3);
});

/** The bare rig with a hold that Strike lets go from tick 6 to tick 18, and what the constraint was last told of it. */
function holding(more: Partial<RealisticProfile> = {}) {
  const rig = bare();
  rig.manifest.clips.Strike!.string_free_ticks = [5.5, 18];
  const seen: boolean[] = [];
  const anim = new Animator(rig, {
    ...BARE,
    release: { ticks: 'string_free_ticks', in: 6, stop: 10 },
    ...more,
    constrain: () => (_pose, _action, _tick, held) => void seen.push(held),
  });
  const ticks = (count: number) => Array.from({ length: count }, () => (anim.update(1 / 60), seen.at(-1)!));
  ticks(1);
  return { anim, ticks };
}
const times = (count: number, held: boolean) => Array<boolean>(count).fill(held);

it('the hand is off its hold inside the free ticks of its clip, not at their ends', () => {
  const { anim, ticks } = holding();
  anim.play('Strike');
  expect(ticks(20)).toEqual([...times(5, true), ...times(12, false), ...times(3, true)]);
});

it('a fade that starts with the hand off its hold is longer and leaves it off until it ends', () => {
  for (const [what, act, fade] of [
    ['cast', (anim: Animator) => anim.play('StrikeEx'), 6],
    ['interrupt', (anim: Animator) => anim.stop(), 10],
    ['death', (anim: Animator) => anim.play('Death'), FADE.death],
  ] as const) {
    const { anim, ticks } = holding();
    anim.play('Strike');
    ticks(9);
    act(anim);
    expect(anim.fadeN, what).toBe(fade);
    expect(ticks(fade), what).toEqual([...times(fade - 1, false), true]);
  }
});

it('a fade that starts with the hand on its hold keeps its usual length and the hand on it', () => {
  for (const at of [5, 19]) {
    for (const [act, fade] of [
      [(anim: Animator) => anim.play('StrikeEx'), FADE.in],
      [(anim: Animator) => anim.stop(), FADE.interrupt],
    ] as const) {
      const { anim, ticks } = holding();
      anim.play('Strike');
      ticks(at);
      act(anim);
      expect(anim.fadeN, `at ${at}`).toBe(fade);
      expect(ticks(fade), `at ${at}`).toEqual(times(fade, true));
    }
  }
});

it('a clip with its own fade keeps it from a free hand, and the clip fading in can still let go', () => {
  const { anim, ticks } = holding({ fadeIn: { StrikeEx: 2 } });
  anim.play('Strike');
  ticks(9);
  anim.play('StrikeEx');
  expect(anim.fadeN).toBe(2);
  expect(ticks(2)).toEqual([false, true]);
  // Strike lets go inside its own fade in: on the blend the hand is off from then on.
  anim.play('Strike');
  expect(ticks(7)).toEqual([...times(5, true), false, false]);
});

it('casts in a row, each before the last fade has ended, hand the free hand on', () => {
  const { anim, ticks } = holding();
  anim.play('Strike');
  ticks(9);
  for (const name of ['StrikeEx', 'StrikeEx', 'StrikeEx']) {
    anim.play(name);
    expect(anim.fadeN).toBe(6);
    expect(ticks(3)).toEqual(times(3, false));
  }
  expect(ticks(3)).toEqual([false, false, true]);
});

it('a reset puts the hand back on its hold, after death too', () => {
  const { anim, ticks } = holding();
  anim.play('Strike');
  ticks(9);
  anim.reset();
  expect(ticks(1)).toEqual([true]);
  anim.play('StrikeEx');
  expect(anim.fadeN).toBe(FADE.in);
  anim.play('Strike');
  ticks(9);
  anim.play('Death');
  ticks(60);
  anim.reset();
  expect(ticks(1)).toEqual([true]);
  anim.play('StrikeEx');
  expect(anim.fadeN).toBe(FADE.in);
});

it('a landing may fade for longer than usual', () => {
  const { anim } = holding({ fadeLand: 3 });
  anim.rig.manifest.clips.Strike!.sections.landing = [20, 30];
  anim.play('Strike');
  anim.update(4 / 60);
  anim.land();
  expect(anim.fadeN).toBe(3);
});
