// Wrenna on the shared player, against her real export: the shared checks, her fingers on the string over the same runs,
// her arrow on its ticks, and how far her feet dip in a Tumble.
import { readFile } from 'node:fs/promises';
import { Quaternion, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { Animator, FADE, TPS } from './animator';
import { checkChampion, type Runs } from './champion-checks';
import type { RealisticProfile } from './profile';
import { WRENNA } from './profile-wrenna';
import { Rig, type Manifest, type Pose } from './rig';
import { parseWithoutImages } from './test-asset';

/** The first and last whole tick at which each shot has the arrow away. */
const AWAY: Readonly<Record<string, readonly [number, number]>> = {
  Longbow: [6, 17],
  BarbedArrow: [18, 31],
  BarbedArrowEX: [18, 33],
  PinningShot: [18, 31],
  Heartseeker: [30, 47],
  HeartseekerEX: [30, 50],
  ArrowStorm: [36, 51],
};
const CASTS = [...Object.keys(AWAY), 'Tumble', 'FadeStep'];
/** The ticks each clip has the drawing hand off the string: between these two, held at both. */
const FREE: Readonly<Record<string, readonly [number, number]>> = {
  Longbow: [5.5, 33],
  BarbedArrow: [17.5, 47],
  BarbedArrowEX: [17.5, 49],
  Tumble: [0.5, 25],
  PinningShot: [17.5, 47],
  Heartseeker: [29.5, 63],
  HeartseekerEX: [29.5, 66],
  ArrowStorm: [35.5, 67],
  Death: [1.5, 79],
};
const SPEED = 5.5;
const DIRECTIONS = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => (k * Math.PI) / 4);

let rig: Rig;
let manifest: Manifest & { clips: Record<string, { duration_ticks: number; string_free_ticks?: number[] }> };
beforeAll(async () => {
  const base = new URL('../../../../assets/realistic/wrenna/', import.meta.url);
  manifest = JSON.parse(await readFile(new URL('wrenna.json', base), 'utf8')) as typeof manifest;
  rig = new Rig(await parseWithoutImages(await readFile(new URL('wrenna.glb', base))), manifest);
});

const at = (pose: Pose, name: string) => rig.modelP(pose, rig.index[name]!, new Vector3());
const degrees = (radians: number) => (radians * 180) / Math.PI;
const offRest = (pose: Pose) => {
  const axis = new Vector3(0, 1, 0).applyQuaternion(rig.modelQ(pose, rig.index['arrow']!, new Quaternion()).normalize());
  return degrees(axis.angleTo(at(pose, 'rest').sub(at(pose, 'arrow'))));
};
const mm = (metres: number) => `${(metres * 1000).toFixed(3)} mm`;
const free = (action: string | null, tick: number) => {
  const range = action === null ? undefined : FREE[action];
  return range !== undefined && tick > range[0] + 1e-4 && tick < range[1] - 1e-4;
};

function ownChecks(runs: Runs): void {
  it('the fingers hold the string', () => {
    for (const [name, clip] of Object.entries(manifest.clips)) expect(clip.string_free_ticks, name).toEqual(FREE[name]);
    let fromFree = false,
      was = false,
      stretch = 0,
      back = 0,
      faded = false,
      after = 0;
    const longest = { frames: 0, where: '' };
    const worst = { fingers: [0, ''], arrow: [0, ''], axis: [0, ''], correction: [0, ''], move: [0, ''], faded: [0, ''], cut: [0, ''] };
    const keep = (key: keyof typeof worst, value: number, where: string) => {
      if (value > (worst[key][0] as number)) worst[key] = [value, where];
    };
    const unsolved = new Vector3(),
      solved = new Vector3();
    const watched: RealisticProfile = {
      ...WRENNA,
      constrain: (of) => {
        const solve = WRENNA.constrain!(of);
        return (pose, action, tick, held) => {
          unsolved.copy(at(pose, 'pinch_R'));
          solve(pose, action, tick, held);
          solved.copy(at(pose, 'pinch_R'));
        };
      },
    };
    const sample = rig.pose();
    runs(({ label, before, animator }) => {
      const pose = animator.out;
      const tick = animator.t * TPS;
      const action = animator.action;
      if (label.endsWith(', frame 0')) {
        fromFree = was = faded = false;
        stretch = 0;
      }
      // A fade that began on this frame comes from the pose of the last one.
      if (animator.fade > 0 && animator.fade >= animator.fadeN - 1 - 1e-6) {
        fromFree = was;
        if (fromFree) {
          const name = action ?? 'interrupt';
          const length = action === null ? 10 : (WRENNA.fadeIn![name] ?? (name === 'Death' ? FADE.death : 6));
          expect(animator.fadeN, `the fade from a free hand into ${name} at ${label}`).toBe(length);
        }
      }
      const excluded = free(action, tick) || (animator.fade > 1e-9 && fromFree);
      if (label.includes(' cut off by ')) {
        for (let j = 0; j < rig.n; j++) {
          const a = new Quaternion().fromArray(before.q, 4 * j).normalize();
          const turn = degrees(a.angleTo(new Quaternion().fromArray(pose.q, 4 * j).normalize()));
          keep('cut', turn, `${label}, ${rig.bones[j]!.name}`);
        }
      }
      if (excluded) {
        faded ||= animator.fade > 1e-9;
        // A held last pose is no time passing, and Death lets go for good.
        if (action !== 'Death') stretch++;
        if (stretch > longest.frames) Object.assign(longest, { frames: stretch, where: label });
      } else {
        stretch = 0;
        keep('fingers', at(pose, 'pinch_R').distanceTo(at(pose, 'nock')), label);
        keep('arrow', at(pose, 'arrow').distanceTo(at(pose, 'nock')), label);
        keep('axis', offRest(pose), label);
        if (was) {
          back++;
          keep('correction', solved.distanceTo(unsolved), label);
          // How far the hand went on screen, past what the clip alone does in this tick.
          let own = 0;
          if (action !== null) {
            const then = at(rig.sample(action, Math.max(0, animator.t - 1 / TPS), sample), 'pinch_R');
            own = at(rig.sample(action, animator.t, sample), 'pinch_R').distanceTo(then);
          }
          const past = at(pose, 'pinch_R').distanceTo(at(before, 'pinch_R')) - own;
          if (faded) after++;
          keep(faded ? 'faded' : 'move', past, label);
        }
        faded = false;
      }
      was = excluded;
    }, watched);
    /** The whole ticks strictly inside the longest release of a cast. */
    const most = Math.max(...CASTS.filter((name) => FREE[name]).map((name) => Math.ceil(FREE[name]![1]) - Math.floor(FREE[name]![0]) - 1));
    console.log(
      `wrenna string: fingers ${mm(worst.fingers[0] as number)} at ${worst.fingers[1]}; arrow ${mm(worst.arrow[0] as number)} at ${worst.arrow[1]}; ` +
        `axis ${(worst.axis[0] as number).toFixed(4)} degrees at ${worst.axis[1]}; longest excluded ${longest.frames} of ${most} ticks at ${longest.where}; ` +
        `${back} returns to the string (${after} after a fade), the solve then moves the hand at most ${mm(worst.correction[0] as number)} at ${worst.correction[1]}; ` +
        `the hand past the clip's own step ${mm(worst.move[0] as number)} at ${worst.move[1]}, after a fade ${mm(worst.faded[0] as number)} at ${worst.faded[1]}; largest joint step in a cut-off cast ${(worst.cut[0] as number).toFixed(1)} degrees at ${worst.cut[1]}`,
    );
    expect(back).toBeGreaterThan(0);
    // To the last digits, so every frame outside an excluded one was solved: a clip alone is up to 0.15 mm off.
    expect(worst.fingers[0], worst.fingers[1] as string).toBeLessThan(1e-6);
    expect(worst.arrow[0], worst.arrow[1] as string).toBeLessThan(0.005);
    expect(worst.axis[0], worst.axis[1] as string).toBeLessThan(1);
    expect(longest.frames, longest.where).toBe(most);
    expect(worst.correction[0], worst.correction[1] as string).toBeLessThan(0.005);
    // Back at the end of a release the clip's own frame came before. After a fade the frame before is still on the
    // fade's way, which is the fade's step and not the solve's: there the line above bounds the solve.
    expect(worst.move[0], worst.move[1] as string).toBeLessThan(0.005);
  }, 60_000);
}

checkChampion(WRENNA, {
  hidden: Object.fromEntries(Object.entries(AWAY).map(([clip, [from, to]]) => [clip, { joint: 'arrow', from, to }])),
  also: ownChecks,
});

/** An animator that has stood (0) or run east for 20 ticks. */
function ready(speed = 0): Animator {
  const animator = new Animator(rig, WRENNA);
  animator.velocity(speed, 0);
  for (let i = 0; i < 20; i++) animator.update(1 / TPS);
  return animator;
}
const play = (animator: Animator, ticks: number, hz = TPS) => {
  for (let i = 0; i < Math.round((ticks * hz) / TPS); i++) animator.update(1 / hz);
};

describe('the arrow', () => {
  const scale = (animator: Animator) => animator.out.s[3 * rig.index['arrow']!]!;
  const shots = Object.entries(AWAY);

  it('is gone and back on its ticks in every shot', () => {
    for (const speed of [0, SPEED]) {
      for (const [clip, [from, to]] of shots) {
        const animator = ready(speed);
        animator.play(clip);
        for (let tick = 1; tick <= manifest.clips[clip]!.duration_ticks; tick++) {
          play(animator, 1);
          const where = `${clip} at ${speed} m/s, tick ${tick}`;
          if (tick >= from && tick <= to) expect(scale(animator), where).toBeLessThan(0.0011);
          else expect(scale(animator), where).toBeCloseTo(1, 5);
        }
      }
    }
  });

  it('is never hidden in a shot interrupted in its windup', () => {
    for (const hz of [TPS, 144]) {
      for (const [clip, [from]] of shots) {
        for (let stop = 1; stop < from; stop++) {
          const animator = ready(SPEED);
          animator.play(clip);
          play(animator, stop, hz);
          animator.stop();
          for (let i = 0; i < 30; i++) {
            animator.update(1 / hz);
            expect(scale(animator), `${clip} stopped at ${stop}, ${hz} Hz, frame ${i}`).toBeCloseTo(1, 5);
          }
        }
      }
    }
  });

  it('stays hidden until the fade ends when the next cast or death cuts in, then is as that clip has it', () => {
    for (const hz of [TPS, 144]) {
      for (const [clip, [from, to]] of shots) {
        for (let cut = from; cut <= to; cut++) {
          for (const next of [...CASTS, 'Death']) {
            const animator = ready();
            animator.play(clip);
            // The first frame at or past the tick: the clip switches within the half tick before it.
            for (let i = 0; i < Math.ceil((cut * hz) / TPS - 1e-9); i++) animator.update(1 / hz);
            expect(scale(animator)).toBeLessThan(0.0011);
            animator.play(next);
            for (let i = 0; i < Math.round((12 * hz) / TPS); i++) {
              animator.update(1 / hz);
              const where = `${next} from tick ${cut} of ${clip} at ${hz} Hz, frame ${i}`;
              const value = scale(animator);
              const own = animator.action === null ? 1 : rig.sample(animator.action, animator.t, rig.pose()).s[3 * rig.index['arrow']!]!;
              if (animator.fade > 1e-9) expect(value, where).toBeLessThan(0.0011);
              else expect(value, where).toBeCloseTo(own, 5);
            }
          }
        }
      }
    }
  }, 60_000);

  it('is on the string from tick 2 of a Longbow that starts as another shot fires', () => {
    const letGo = FREE['Longbow']![0];
    for (const speed of [0, SPEED]) {
      for (const hz of [TPS, 144]) {
        for (const [clip, [from]] of shots.filter(([name]) => name !== 'Longbow')) {
          const animator = ready(speed);
          animator.play(clip);
          for (let i = 0; i < Math.ceil((from * hz) / TPS - 1e-9); i++) animator.update(1 / hz);
          expect(scale(animator)).toBeLessThan(0.0011);
          animator.play('Longbow');
          for (let i = 0; i < Math.round((12 * hz) / TPS); i++) {
            animator.update(1 / hz);
            const tick = animator.t * TPS;
            const where = `Longbow after ${clip} at ${speed} m/s, ${hz} Hz, tick ${tick.toFixed(3)}`;
            if (tick < 2 - 1e-4) {
              expect(scale(animator), where).toBeLessThan(0.0011);
              continue;
            }
            // The clip makes the arrow smaller from the tick the hand lets go, and hides it at tick 6.
            const own = rig.sample('Longbow', animator.t, rig.pose()).s[3 * rig.index['arrow']!]!;
            expect(scale(animator), where).toBeCloseTo(own, 5);
            if (tick < letGo - 1e-4) {
              expect(scale(animator), where).toBeCloseTo(1, 5);
              expect(at(animator.out, 'pinch_R').distanceTo(at(animator.out, 'nock')), where).toBeLessThan(0.005);
            }
          }
        }
      }
    }
  });

  it('shows from the first tick of a single Longbow and of one after a Tumble', () => {
    for (const speed of [0, SPEED]) {
      for (const hz of [TPS, 144]) {
        // 0 is the single one: no Tumble before it.
        for (let tumbled = 0; tumbled <= manifest.clips['Tumble']!.duration_ticks; tumbled++) {
          const animator = ready(speed);
          if (tumbled > 0) animator.play('Tumble');
          play(animator, tumbled, hz);
          animator.play('Longbow');
          for (let i = 1; (i * TPS) / hz < FREE['Longbow']![0]; i++) {
            animator.update(1 / hz);
            expect(scale(animator), `after ${tumbled} ticks of Tumble at ${speed} m/s, ${hz} Hz, frame ${i}`).toBeCloseTo(1, 5);
          }
        }
      }
    }
  });

  it('is back at once after a round reset', () => {
    for (const [clip, [from, to]] of shots) {
      for (let tick = from; tick <= to; tick++) {
        const animator = ready();
        animator.play(clip);
        play(animator, tick);
        animator.reset();
        animator.update(1 / TPS);
        expect(animator.action).toBeNull();
        expect(scale(animator), `${clip} reset at ${tick}`).toBeCloseTo(1, 5);
      }
    }
  });
});

describe('the Tumble', () => {
  /** The heel and ball of each foot and the tip of each toe: metres along the joint's x axis. */
  const SOLE = ['L', 'R'].flatMap((side) =>
    ([['foot', -0.1], ['foot', 0.084], ['toe', 0.075]] as const).map(([joint, x]) => ({ joint: joint + side, x })),
  );

  // A known limit, not corrected: the package lifts the hips, we do not. The number is the one in the playtest notes.
  it('dips the feet below the floor by the known amount when it ends early in a walk', () => {
    let lowest = { y: 0, where: '' };
    let runs = 0;
    const point = new Vector3(),
      q = new Quaternion();
    for (const moving of [null, ...DIRECTIONS]) {
      /** One Tumble, with something happening at one of its ticks. */
      const tumble = (tick: number, label: string, act: (animator: Animator) => void) => {
        const animator = new Animator(rig, WRENNA);
        if (moving !== null) animator.velocity(SPEED * Math.cos(moving), SPEED * Math.sin(moving));
        play(animator, 20);
        animator.play('Tumble');
        runs++;
        for (let frame = 1; frame <= 56; frame++) {
          if (frame === tick + 1) act(animator);
          animator.update(1 / TPS);
          for (const { joint, x } of SOLE) {
            const j = rig.index[joint]!;
            point.set(x, 0, 0).applyQuaternion(rig.modelQ(animator.out, j, q)).add(at(animator.out, joint));
            if (point.y < lowest.y) {
              const facing = moving === null ? 'standing' : `at ${degrees(moving)}`;
              lowest = { y: point.y, where: `${label} ${facing}, frame ${frame}, ${joint} ${x}` };
            }
          }
        }
      };
      tumble(60, 'played through', () => {});
      for (let tick = 1; tick <= 15; tick++) tumble(tick, `landed at ${tick}`, (animator) => animator.land());
      for (let tick = 1; tick < 40; tick++) {
        tumble(tick, `interrupted at ${tick}`, (animator) => animator.stop());
        for (const next of [...CASTS, 'Death']) tumble(tick, `cut off by ${next} at ${tick}`, (animator) => animator.play(next));
      }
    }
    console.log(`wrenna lowest sole over ${runs} Tumbles: ${mm(-lowest.y)} below the floor, ${lowest.where}`);
    expect(lowest.y).toBeCloseTo(-0.1002, 3);
  }, 60_000);
});
