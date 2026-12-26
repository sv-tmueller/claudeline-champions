// Durnhal on the shared player, against his real export.
import { readFile } from 'node:fs/promises';
import { Button, createMatch, debug, parseArenaDef, step, type KitDef, type PlayerInput } from '@claudeline/sim';
import { Quaternion, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import arena01Json from '../../../../data/test-arenas/arena01.json';
import durnhalJson from '../../../../data/kits/durnhal.json';
import { Animator, FADE, TPS } from './animator';
import { checkChampion } from './champion-checks';
import { DURNHAL } from './profile-durnhal';
import { Rig, type Manifest, type Pose } from './rig';
import { parseWithoutImages } from './test-asset';

// A throw lets the hammer go: it is hidden on these ticks, and grows back on the three after them.
checkChampion(DURNHAL, {
  hidden: { BreakerThrow: { joint: 'hammer', from: 19, to: 37 }, BreakerThrowEX: { joint: 'hammer', from: 19, to: 41 } },
});

/** The most a blend over `ticks` ticks turns two poses half a turn apart in one tick, degrees. */
const blendStep = (ticks: number) => {
  const weight = (k: number) => (k / ticks) ** 2 * (3 - (2 * k) / ticks);
  return 180 * Math.max(...Array.from({ length: ticks }, (_, i) => weight(i + 1) - weight(i)));
};
const LOOPS = ['Guard', 'Run', 'Backpedal', 'StrafeLeft', 'StrafeRight'];
const SPEED = 5.5;

let rig: Rig;
beforeAll(async () => {
  const base = new URL('../../../../assets/realistic/durnhal/', import.meta.url);
  const manifest = JSON.parse(await readFile(new URL('durnhal.json', base), 'utf8')) as Manifest;
  rig = new Rig(await parseWithoutImages(await readFile(new URL('durnhal.glb', base))), manifest);
});

const qa = new Quaternion(),
  qb = new Quaternion();
const turn = (a: Pose, b: Pose, j: number) => (qa.fromArray(a.q, 4 * j).angleTo(qb.fromArray(b.q, 4 * j)) * 180) / Math.PI;
const snapshot = (pose: Pose): Pose => ({ p: pose.p.slice(), q: pose.q.slice(), s: pose.s.slice() });

/** An animator that has stood (0) or run east for 20 ticks. */
function ready(speed = 0): Animator {
  const animator = new Animator(rig, DURNHAL);
  animator.velocity(speed, 0);
  for (let i = 0; i < 20; i++) animator.update(1 / TPS);
  return animator;
}
const play = (animator: Animator, ticks: number, hz = TPS) => {
  for (let i = 0; i < Math.round((ticks * hz) / TPS); i++) animator.update(1 / hz);
};

describe('Last Bastion', () => {
  /** Per joint: the largest turn of one tick of the clip or a loop, and the interrupt fade on top. */
  function limits(): number[] {
    const a = rig.pose(),
      b = rig.pose();
    return rig.bones.map((_, j) => {
      let most = 0;
      for (const name of [...LOOPS, 'LastBastion']) {
        for (let k = 0; k < Math.round(rig.clips[name]!.duration * TPS); k++) {
          most = Math.max(most, turn(rig.sample(name, k / TPS, a), rig.sample(name, (k + 1) / TPS, b), j));
        }
      }
      return most + 15 + blendStep(FADE.interrupt);
    });
  }

  it('plays to its end when he stands still', () => {
    const animator = ready();
    animator.play('LastBastion');
    play(animator, 87);
    expect(animator.action).toBe('LastBastion');
    // The export's length is a float32, a hair over 88 ticks.
    play(animator, 2);
    expect(animator.action).toBeNull();
  });

  it('ends when he walks after the hit, and is back in the run within the fade', () => {
    const most = limits();
    for (const hz of [TPS, 144]) {
      for (let at = 31; at < 58; at++) {
        const label = `walking from tick ${at} at ${hz} Hz`;
        const cast = ready();
        const plain = ready();
        cast.play('LastBastion');
        play(cast, at - 1, hz);
        play(plain, at - 1, hz);
        expect(cast.action, label).toBe('LastBastion');
        for (const animator of [cast, plain]) animator.velocity(SPEED, 0);
        const frames = Math.round((FADE.interrupt * hz) / TPS) + 1;
        for (let i = 0; i < frames; i++) {
          const before = snapshot(cast.out);
          cast.update(1 / hz);
          plain.update(1 / hz);
          expect(cast.action, label).toBeNull();
          let moved = 0;
          for (let j = 0; j < rig.n; j++) {
            const step = turn(before, cast.out, j);
            moved = Math.max(moved, step);
            expect(step, `${label}, frame ${i}, ${rig.bones[j]!.name}`).toBeLessThan(most[j]!);
          }
          // The first frame of the way back is a step of it: not a repeat of the planted pose, not the whole way at once.
          if (i > 0) continue;
          const gap = rig.bones.map((_, j) => turn(before, plain.out, j));
          const farthest = gap.indexOf(Math.max(...gap));
          expect(moved, label).toBeGreaterThan(0.2);
          expect(turn(before, cast.out, farthest), `${label}, ${rig.bones[farthest]!.name}`).toBeLessThan(gap[farthest]! / 2);
        }
        for (let j = 0; j < rig.n; j++) expect(turn(cast.out, plain.out, j), `${label}, ${rig.bones[j]!.name}`).toBeLessThan(0.1);
      }
    }
  });

  it('keeps the upper body in the clip and frees the legs from tick 58 on', () => {
    for (const at of [58, 59, 70]) {
      const cast = ready();
      const plain = ready();
      const still = ready();
      cast.play('LastBastion');
      still.play('LastBastion');
      for (const animator of [cast, plain, still]) play(animator, at);
      for (const animator of [cast, plain]) animator.velocity(SPEED, 0);
      for (const animator of [cast, plain, still]) play(animator, FADE.move);
      expect(cast.action, `walking from ${at}`).toBe('LastBastion');
      for (const joint of ['thighL', 'thighR']) expect(turn(cast.out, plain.out, rig.index[joint]!), joint).toBeLessThan(1);
      const spine = rig.index[DURNHAL.split]!;
      const model = (pose: Pose) => rig.modelQ(pose, spine, new Quaternion());
      expect((model(cast.out).angleTo(model(still.out)) * 180) / Math.PI).toBeLessThan(0.1);
    }
  });

  it('is not ended by a knockback, which is no order to walk, and is by a slowed walk', () => {
    const state = createMatch(
      { teamSize: 2, players: (['A', 'A', 'B', 'B'] as const).map((team) => ({ championId: 'durnhal', team })) },
      parseArenaDef(arena01Json),
      1,
      [durnhalJson as unknown as KitDef],
    );
    const caster = state.champions[0]!;
    caster.x = -4;
    caster.y = 3;
    caster.energy = 100;
    const animator = ready();
    const stand: PlayerInput = { moveX: 0, moveY: 0, aimX: 0, aimY: 300, buttons: 0 };
    /** One tick as the client plays it: the sim, then the animator with the velocity the sim has him walk at. */
    function tick(input: PlayerInput): void {
      step(state, [input]);
      if (state.events.some((e) => e.type === 'castStarted' && e.championId === 0)) animator.play('LastBastion');
      animator.velocity(caster.vx, caster.vy);
      animator.update(1 / TPS);
    }
    tick({ ...stand, buttons: Button.F });
    for (let i = 1; i < 36; i++) tick(stand);
    // An enemy's shot from a metre off, which pushes him back.
    debug.spawnProjectile(state, {
      ownerId: 2,
      x: caster.x + 1,
      y: caster.y,
      dirX: -1,
      dirY: 0,
      speed: 60,
      radius: 0.3,
      lifetimeTicks: 2,
      pierce: false,
      effects: [{ type: 'knockback', distance: 2, ticks: 10, direction: 'away' }],
    });
    const x = caster.x;
    for (let i = 0; i < 6; i++) tick(stand);
    expect(x - caster.x, 'pushed back').toBeGreaterThan(0.5);
    expect(animator.action).toBe('LastBastion');
    // The most the sim slows: he still walks.
    caster.statuses.push({ type: 'slow', percent: 70, remainingTicks: 60, sourceId: 2, slot: null });
    tick({ ...stand, moveX: 1 });
    expect(Math.hypot(caster.vx, caster.vy)).toBeCloseTo(0.3 * SPEED, 6);
    expect(animator.action).toBeNull();
  });
});

describe('the hammer', () => {
  const scale = (animator: Animator) => animator.out.s[3 * rig.index['hammer']!]!;
  const THROWS = [
    { clip: 'BreakerThrow', hidden: [19, 36], ramp: [37, 38], whole: 39 },
    { clip: 'BreakerThrowEX', hidden: [19, 40], ramp: [41, 42], whole: 43 },
  ] as const;

  it.each(THROWS)('leaves and returns on its ticks in $clip', ({ clip, hidden, ramp, whole }) => {
    for (const speed of [0, SPEED]) {
      const animator = ready(speed);
      animator.play(clip);
      for (let tick = 1; tick <= Math.round(rig.clips[clip]!.duration * TPS); tick++) {
        play(animator, 1);
        const at = `${clip} at ${speed} m/s, tick ${tick}`;
        if (tick >= hidden[0] && tick <= hidden[1]) expect(scale(animator), at).toBeLessThan(0.0011);
        else if (tick === ramp[0]) expect(scale(animator), at).toBeCloseTo(1 / 3, 2);
        else if (tick === ramp[1]) expect(scale(animator), at).toBeCloseTo(2 / 3, 2);
        else expect(scale(animator), at).toBeCloseTo(1, 5);
        expect(tick < whole || scale(animator) > 0.999, at).toBe(true);
      }
    }
  });

  const hand = () => ['palm_R', 'grip_R'].map((name) => rig.index[name]!);
  const RELEASE: Readonly<Record<string, readonly [number, number]>> = { BreakerThrow: [18, 39], BreakerThrowEX: [18, 43], Death: [7, 78] };
  const CASTS = ['Warhammer', 'SunderingBlow', 'SunderingBlowEX', 'BulwarkCharge', 'GroundingSlam', 'BreakerThrow', 'BreakerThrowEX', 'AegisLine', 'LastBastion'];

  /**
   * One frame: hidden, whole, or outside a fade the ramp of the clip it is in, and in the hand whenever it is drawn
   * outside the release ticks. A hand that comes back from a release fades to the grip.
   */
  function check(animator: Animator, at: string): void {
    const value = scale(animator);
    const action = animator.action;
    if (value > 0.0011 && value < 0.999) {
      expect(animator.fade, `${at}: a blended scale ${value}`).toBeLessThan(1e-9);
      const own = rig.sample(action!, animator.t, rig.pose()).s[3 * rig.index['hammer']!]!;
      expect(value, `${at}: not the clip's own ramp`).toBeCloseTo(own, 9);
    }
    const release = action === null ? undefined : RELEASE[action];
    const tick = animator.t * TPS;
    const free = release !== undefined && tick >= release[0] - 1e-6 && tick <= release[1] + 1e-6;
    if (value > 0.5 && !free && animator.fade < 1e-9) {
      const [palm, grip] = hand().map((j) => rig.modelP(animator.out, j, new Vector3()));
      expect(palm!.distanceTo(grip!), at).toBeLessThan(0.005);
    }
  }

  it('is never hidden in a throw cut off in its windup', () => {
    for (const hz of [TPS, 144]) {
      for (const { clip } of THROWS) {
        for (let at = 1; at < 18; at++) {
          const animator = ready(SPEED);
          animator.play(clip);
          play(animator, at, hz);
          animator.stop();
          for (let i = 0; i < 30; i++) {
            animator.update(1 / hz);
            expect(scale(animator), `${clip} stopped at ${at}, ${hz} Hz, frame ${i}`).toBeCloseTo(1, 5);
            check(animator, `${clip} stopped at ${at}, ${hz} Hz, frame ${i}`);
          }
        }
      }
    }
  });

  it('stays hidden until the fade ends when the next cast or death cuts in, then is whole', () => {
    for (const hz of [TPS, 144]) {
      for (const { clip, hidden } of THROWS) {
        for (let at: number = hidden[0]; at <= hidden[1]; at++) {
          for (const next of [...CASTS, 'Death']) {
            const animator = ready();
            animator.play(clip);
            play(animator, at, hz);
            expect(scale(animator)).toBeLessThan(0.0011);
            animator.play(next);
            const label = `${next} from tick ${at} of ${clip} at ${hz} Hz`;
            const fade = animator.fadeN;
            for (let i = 0; i < Math.round((12 * hz) / TPS); i++) {
              animator.update(1 / hz);
              check(animator, `${label}, frame ${i}`);
              // The next throw hides it on its own ticks, which these frames do not reach.
              if (animator.fade > 1e-9) expect(scale(animator), `${label}, frame ${i}`).toBeLessThan(0.0011);
              else if (((i + 1) * TPS) / hz > fade + 1e-6) expect(scale(animator), `${label}, frame ${i}`).toBeCloseTo(1, 5);
            }
          }
        }
      }
    }
  });

  it('is in the hand or away as the clip says, in every frame of every cast, cut into every other', () => {
    for (const hz of [TPS, 144]) {
      for (const first of CASTS) {
        for (const next of CASTS) {
          for (let cut = 1; cut < Math.round(rig.clips[first]!.duration * TPS); cut += 1) {
            const animator = ready();
            animator.play(first);
            play(animator, cut, hz);
            check(animator, `${first} at ${cut}, ${hz} Hz`);
            animator.play(next);
            for (let i = 0; i < 16; i++) {
              animator.update(1 / hz);
              check(animator, `${next} cutting ${first} at ${cut}, ${hz} Hz, frame ${i}`);
            }
          }
        }
      }
    }
  }, 60_000);

  it('is back at once after a round reset', () => {
    for (const { clip, hidden } of THROWS) {
      for (let at: number = hidden[0]; at <= hidden[1]; at++) {
        const animator = ready();
        animator.play(clip);
        play(animator, at);
        animator.reset();
        animator.update(1 / TPS);
        expect(animator.action).toBeNull();
        expect(scale(animator), `${clip} reset at ${at}`).toBeCloseTo(1, 5);
      }
    }
  });
});
