// Quillon on the shared player, against her real export.
import { readFile } from 'node:fs/promises';
import { MeshStandardMaterial, Quaternion, SkinnedMesh, Texture, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Slot } from '@claudeline/sim';
import { Animator, FADE, TPS } from './animator';
import { loadRealistic } from './load';
import { RealisticMotion } from './motion';
import { QUILLON } from './profile-quillon';
import { Rig, type Pose } from './rig';
import { parseWithoutImages } from './test-asset';

interface ClipData {
  duration_ticks: number;
  events: { fire?: number };
  launch?: { anchor: string; tick: number; position_model_space: number[] };
  left_hand_free_ticks?: number[];
}

let rig: Rig;
let clips: Record<string, ClipData>;
let actions: Record<string, string>;
let fullBodyClips: string[];
let kit: { slots: Record<Slot, { windupTicks: number; ex?: { windupTicks: number } }> };

beforeAll(async () => {
  const base = new URL('../../../../assets/realistic/quillon/', import.meta.url);
  const manifest = JSON.parse(await readFile(new URL('quillon.json', base), 'utf8'));
  clips = manifest.clips;
  fullBodyClips = manifest.blending.full_body_clips;
  actions = { ...manifest.actions, ...QUILLON.actions };
  rig = new Rig(await parseWithoutImages(await readFile(new URL('quillon.glb', base))), manifest);
  kit = JSON.parse(await readFile(new URL('../../../../data/kits/quillon.json', import.meta.url), 'utf8'));
});

const CASTS: readonly (readonly [string, Slot, boolean, string])[] = [
  ['M1', 'M1', false, 'RodBolt'],
  ['M2', 'M2', false, 'BindShot'],
  ['EX_M2', 'M2', true, 'BindShotHeavy'],
  ['SPACE', 'SPACE', false, 'Skip'],
  ['Q', 'Q', false, 'SnareOrb'],
  ['E', 'E', false, 'Lance'],
  ['EX_E', 'E', true, 'LanceFast'],
  ['R', 'R', false, 'HushWard'],
  ['F', 'F', false, 'Sunspear'],
];
const LOCKED = ['SnareOrb', 'Lance', 'LanceFast', 'Sunspear'];
const RUN_SPEED = 5.5;
const DIRECTIONS = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => (k * Math.PI) / 4);

const angle = (a: Pose, b: Pose, j: number) =>
  new Quaternion().fromArray(a.q, 4 * j).angleTo(new Quaternion().fromArray(b.q, 4 * j));
const degrees = (radians: number) => (radians * 180) / Math.PI;
const copy = (pose: Pose): Pose => ({ p: pose.p.slice(), q: pose.q.slice(), s: pose.s.slice() });
const gap = (pose: Pose) =>
  rig
    .modelP(pose, rig.index.palm_L!, new Vector3())
    .distanceTo(rig.modelP(pose, rig.index.grip_L!, new Vector3()));

/** The largest turn of one joint in one tick of a clip as authored, degrees. */
function clipStep(name: string): number {
  const a = rig.pose(),
    b = rig.pose();
  let worst = 0;
  for (let k = 0; k < clips[name]!.duration_ticks; k++) {
    rig.sample(name, k / TPS, a);
    rig.sample(name, (k + 1) / TPS, b);
    for (let j = 0; j < rig.n; j++) worst = Math.max(worst, degrees(angle(a, b, j)));
  }
  return worst;
}

interface Frame {
  label: string;
  /** The clip of the run, and the other loop the frame may hold. */
  clip: string;
  before: Pose;
  pose: Pose;
  action: string | null;
  tick: number;
}

/** The ticks a run stops its cast at. The game interrupts a windup only, so every tick of it; a cast without one, which
 *  the game never interrupts, is stopped at five points of its clip. */
function stops(clip: string): number[] {
  const fire = clips[clip]!.events.fire!;
  if (fire > 0) return Array.from({ length: fire - 1 }, (_, i) => i + 1);
  return [1, 2, 3, 4, 5].map((k) => Math.round((clips[clip]!.duration_ticks * k) / 6));
}

/** Every clip, standing and running in eight directions, and every cast also interrupted. */
function runs(each: (frame: Frame) => void) {
  const casts = [...CASTS.map((cast) => cast[3]), 'Hit', 'Death'];
  const loops = ['Guard', 'Run', 'Backpedal', 'StrafeLeft', 'StrafeRight'];
  for (const moving of [null, ...DIRECTIONS]) {
    const scenario = (clip: string, stopAt: number | null) => {
      const animator = new Animator(rig, QUILLON);
      if (moving !== null) animator.velocity(RUN_SPEED * Math.cos(moving), RUN_SPEED * Math.sin(moving));
      for (let i = 0; i < 20; i++) animator.update(1 / TPS);
      let before = copy(animator.out);
      const cast = !loops.includes(clip);
      if (cast) animator.play(clip);
      // The windup of a locked cast holds the champion where it stands, as the simulation does.
      const locked = LOCKED.includes(clip);
      if (locked) animator.velocity(0, 0);
      const total = cast ? clips[clip]!.duration_ticks + 12 : clips[clip]!.duration_ticks;
      const label = `${clip} ${moving === null ? 'standing' : `at ${degrees(moving)}`}${stopAt === null ? '' : ` stopped at ${stopAt}`}`;
      for (let i = 0; i < total; i++) {
        if (i === stopAt) animator.stop();
        if (locked && moving !== null && i === clips[clip]!.events.fire! && stopAt === null) {
          animator.velocity(RUN_SPEED * Math.cos(moving), RUN_SPEED * Math.sin(moving));
        }
        const pose = animator.update(1 / TPS);
        each({ label: `${label}, frame ${i}`, clip, before, pose, action: animator.action, tick: animator.t * TPS });
        before = copy(pose);
      }
    };
    for (const clip of loops) scenario(clip, null);
    for (const clip of casts) {
      scenario(clip, null);
      if (clip === 'Hit' || clip === 'Death') continue;
      for (const at of stops(clip)) scenario(clip, at);
    }
  }
}

it('the pinned export loads', async () => {
  const read = async (url: string) =>
    Uint8Array.from(await readFile(new URL('../../../../assets/' + url, import.meta.url))).buffer;
  const asset = await loadRealistic(QUILLON, read, async (bytes) => {
    const gltf = await parseWithoutImages(new Uint8Array(bytes));
    // Node decodes no images, so the maps are stand-ins.
    const map = () => new Texture();
    (gltf.scene.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh).material = new MeshStandardMaterial({
      map: map(),
      normalMap: map(),
      roughnessMap: map(),
    });
    return gltf;
  });
  expect(asset?.id).toBe('quillon');
  asset!.dispose();
});

it('each cast plays its clip', () => {
  for (const [entry, slot, ex, clip] of CASTS) {
    const animator = new Animator(rig, QUILLON);
    new RealisticMotion(animator, actions).cast(1, slot, ex);
    expect(animator.action, entry).toBe(clip);
    const windup = ex ? kit.slots[slot].ex!.windupTicks : kit.slots[slot].windupTicks;
    expect(clips[clip]!.events.fire, entry).toBe(windup);
  }
  expect(QUILLON.fullBody).toEqual(fullBodyClips);
  expect(Object.keys(QUILLON.legsFree!).sort()).toEqual([...LOCKED].sort());
  for (const [clip, tick] of Object.entries(QUILLON.legsFree!)) expect(tick, clip).toBe(clips[clip]!.events.fire);
});

it('the launch anchor is where the manifest says at the fire tick', () => {
  const measured: string[] = [];
  for (const [clip, data] of Object.entries(clips)) {
    if (!data.launch) continue;
    const animator = new Animator(rig, QUILLON);
    animator.update(1 / TPS);
    animator.play(clip);
    for (let i = 0; i < data.launch.tick; i++) animator.update(1 / TPS);
    // A tick-0 launch is drawn while the pose still fades in from guard: hold the clip's first frame instead.
    if (data.launch.tick === 0) animator.fade = 0;
    const pose = animator.update(0);
    const at = rig.modelP(pose, rig.index[data.launch.anchor]!, new Vector3());
    const off = at.distanceTo(new Vector3().fromArray(data.launch.position_model_space));
    measured.push(`${clip} ${(off * 1000).toFixed(1)} mm`);
    expect(off, `${clip}: ${measured.at(-1)}`).toBeLessThan(0.01);
  }
  expect(measured).toHaveLength(9);
  console.log(`launch anchor error: ${measured.join(', ')}`);
});

// Each of these tests plays a hundred thousand frames: seconds alone, more beside the rest of the suite.
const RUNS_MS = 60_000;

describe('over every clip, direction and interrupt', () => {
  it('the left palm holds the rod', () => {
    let worst = 0;
    let where = '';
    runs(({ label, pose, action, tick }) => {
      const free = action ? clips[action]!.left_hand_free_ticks : undefined;
      if (free && tick >= free[0]! && tick <= free[1]!) return;
      const off = gap(pose);
      if (off > worst) [worst, where] = [off, label];
    });
    console.log(`palm to grip: ${(worst * 1000).toFixed(2)} mm at ${where}`);
    expect(worst, where).toBeLessThan(0.005);
  }, RUNS_MS);

  it('no joint jumps', () => {
    const steps = new Map<string, number>();
    const step = (name: string) => steps.get(name) ?? steps.set(name, clipStep(name)).get(name)!;
    const loop = Math.max(step('Guard'), step('Run'), step('Backpedal'), step('StrafeLeft'), step('StrafeRight'));
    const worst = new Map<string, { turn: number; where: string }>();
    runs(({ label, clip, before, pose }) => {
      const key = label.includes('stopped') ? `${clip} stopped` : clip;
      for (let j = 0; j < rig.n; j++) {
        const turn = degrees(angle(before, pose, j));
        if (turn > (worst.get(key)?.turn ?? -1)) worst.set(key, { turn, where: `${label}, ${rig.bones[j]!.name}` });
      }
    });
    const lines: string[] = [];
    for (const [key, { turn, where }] of worst) {
      const clip = key.replace(' stopped', '');
      const own = Math.max(step(clip), loop);
      lines.push(`${key} ${turn.toFixed(1)} (own ${own.toFixed(1)}) at ${where}`);
      expect(turn, where).toBeLessThan(own + 15);
    }
    console.log(`largest joint step, degrees: ${lines.join(', ')}`);
  }, RUNS_MS);

  it('Skip leaves the root alone', () => {
    const root = rig.index.root!;
    let worst = 0;
    let where = '';
    let frames = 0;
    runs(({ label, pose }) => {
      frames++;
      let off = 0;
      for (let i = 0; i < 3; i++) off = Math.max(off, Math.abs(pose.p[3 * root + i]! - rig.restP[3 * root + i]!));
      for (let i = 0; i < 4; i++) off = Math.max(off, Math.abs(pose.q[4 * root + i]! - rig.restQ[4 * root + i]!));
      if (off > worst) [worst, where] = [off, label];
    });
    expect(frames).toBeGreaterThan(0);
    expect(worst, where).toBeLessThan(1e-9);
  }, RUNS_MS);
});

it('a cut-off cast does not twirl the rod', () => {
  const rod = (pose: Pose) => rig.modelQ(pose, rig.index.weapon!, new Quaternion());
  const names = CASTS.map((cast) => cast[3]);
  let worst = 0;
  let where = '';
  /** Cuts `first` off at a tick and compares the rod's whole turn in the fade with the direct way. */
  const cut = (first: string, at: number, second: string | null) => {
    const animator = new Animator(rig, QUILLON);
    for (let i = 0; i < 20; i++) animator.update(1 / TPS);
    animator.play(first);
    for (let i = 0; i < at; i++) animator.update(1 / TPS);
    const start = rod(animator.out);
    if (second === null) animator.stop();
    else animator.play(second);
    let before = start;
    let turned = 0;
    for (let i = 0; i < (second === null ? FADE.interrupt : FADE.in); i++) {
      const now = rod(animator.update(1 / TPS));
      turned += before.angleTo(now);
      before = now;
    }
    const extra = degrees(turned - start.angleTo(before));
    if (extra > worst) [worst, where] = [extra, `${first} at ${at}, then ${second ?? 'an interrupt'}`];
  };
  for (const first of names) {
    const { events, duration_ticks: length } = clips[first]!;
    // An interrupt only comes in the windup, the next cast only after the release.
    for (let at = 1; at < events.fire!; at++) cut(first, at, null);
    for (let at = events.fire! + 1; at < length; at += 3) for (const second of names) cut(first, at, second);
  }
  console.log(`rod turned beyond the direct way: ${worst.toFixed(0)} degrees at ${where}`);
  // 32 is Hush Ward's own gesture in its first ticks. Without `held` this read 357.
  expect(worst, where).toBeLessThan(40);
});

it('the legs run again after a locked cast', () => {
  for (const clip of LOCKED) {
    const fire = clips[clip]!.events.fire!;
    const cast = new Animator(rig, QUILLON);
    const plain = new Animator(rig, QUILLON);
    for (const animator of [cast, plain]) animator.update(1 / TPS);
    cast.play(clip);
    for (let i = 0; i < fire; i++) for (const animator of [cast, plain]) animator.update(1 / TPS);
    for (const animator of [cast, plain]) animator.velocity(RUN_SPEED, 0);
    for (let i = 0; i < 8; i++) for (const animator of [cast, plain]) animator.update(1 / TPS);
    expect(cast.action, clip).toBe(clip);
    for (const joint of ['thighL', 'thighR']) {
      expect(degrees(angle(cast.out, plain.out, rig.index[joint]!)), `${clip} ${joint}`).toBeLessThan(1);
    }
    const spine = (pose: Pose) => rig.modelQ(pose, rig.index.spine!, new Quaternion());
    const alone = new Animator(rig, QUILLON);
    alone.update(1 / TPS);
    alone.play(clip);
    for (let i = 0; i < fire + 8; i++) alone.update(1 / TPS);
    expect(degrees(spine(cast.out).angleTo(spine(alone.out))), `${clip} spine`).toBeLessThan(0.1);
  }
});

it('a hit does not replace a cast', () => {
  const animator = new Animator(rig, QUILLON);
  const motion = new RealisticMotion(animator, actions);
  motion.cast(1, 'E', false);
  motion.hit(5);
  expect(animator.action).toBe('Lance');
});

it('an interrupt returns to guard or run', () => {
  for (const speed of [0, RUN_SPEED]) {
    const cast = new Animator(rig, QUILLON);
    const plain = new Animator(rig, QUILLON);
    for (const animator of [cast, plain]) {
      animator.velocity(speed, 0);
      for (let i = 0; i < 20; i++) animator.update(1 / TPS);
    }
    cast.play('Sunspear');
    for (let i = 0; i < 20; i++) for (const animator of [cast, plain]) animator.update(1 / TPS);
    cast.stop();
    for (let i = 0; i < 12; i++) for (const animator of [cast, plain]) animator.update(1 / TPS);
    expect(cast.action).toBeNull();
    for (let j = 0; j < rig.n; j++) {
      expect(degrees(angle(cast.out, plain.out, j)), rig.bones[j]!.name).toBeLessThan(0.1);
    }
  }
});

it('death holds its last pose', () => {
  const animator = new Animator(rig, QUILLON);
  const motion = new RealisticMotion(animator, actions);
  motion.death(1);
  motion.advance(80);
  const last = copy(animator.out);
  motion.advance(300);
  expect(animator.action).toBe('Death');
  // Compared as rotations: a quaternion and its negative are one rotation.
  for (let j = 0; j < rig.n; j++) expect(degrees(angle(animator.out, last, j)), rig.bones[j]!.name).toBeLessThan(0.001);
  for (let i = 0; i < last.p.length; i++) expect(animator.out.p[i]).toBeCloseTo(last.p[i]!, 12);
});

it('a round reset clears a cast in progress', () => {
  const used = new Animator(rig, QUILLON);
  const motion = new RealisticMotion(used, actions);
  motion.advance(1);
  motion.cast(2, 'F', false);
  motion.advance(20);
  motion.reset(21);
  motion.advance(30);
  const fresh = new Animator(rig, QUILLON);
  fresh.update(9 / TPS);
  expect(used.action).toBeNull();
  expect(used.out.q).toEqual(fresh.out.q);
});
