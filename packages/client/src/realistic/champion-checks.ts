// Test helper: what every champion on the shared player must pass, declared as tests against its real export, manifest
// and kit. Each champion's test file calls `checkChampion` once, so that Vitest runs the champions side by side.
import { readFile } from 'node:fs/promises';
import { MeshStandardMaterial, Quaternion, SkinnedMesh, Texture, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { SLOTS, type AbilitySpec, type KitDef, type Slot } from '@claudeline/sim';
import { Animator, FADE, TPS } from './animator';
import { loadRealistic, type RealisticAsset } from './load';
import { RealisticMotion } from './motion';
import type { ActionKey, RealisticProfile } from './profile';
import { Rig, type Manifest, type Pose } from './rig';
import { parseWithoutImages } from './test-asset';

/** What is special about one champion's checks. */
export interface ChampionExceptions {
  /** Clip to the largest joint step it may take in one tick, degrees, in place of its own largest step plus 15. */
  jumps?: Readonly<Record<string, number>>;
  /** Clip to the joint it hides, and the first and last tick at which the clip has it hidden. */
  hidden?: Readonly<Record<string, { joint: string; from: number; to: number }>>;
  /** Clips that move the champion at once: the frame that enters one is no joint jump. */
  teleports?: readonly string[];
  /** A champion's own checks over the same scripted runs, declared beside the shared ones. */
  also?: (runs: Runs) => void;
}

export interface Frame {
  label: string;
  /** The clip the run is about, and whether this frame is the one that entered it. */
  clip: string;
  entered: boolean;
  /** The run blends two gestures or two gaits that may be half a turn apart, so no clip bounds its steps. */
  blended: boolean;
  /** The length of the fade this frame is part of, 0 without one. */
  fading: number;
  before: Pose;
  animator: Animator;
}

/** Plays every scripted run, with the champion's profile or a watched copy of it. */
export type Runs = (each: (frame: Frame) => void, player?: RealisticProfile) => void;

interface ClipData {
  duration_ticks: number;
  events: { fire?: number; land?: number };
  sections: Record<string, number[]>;
  launch?: { anchor: string; midpoint_of?: string[]; tick: number; position_model_space: number[] };
  /** Which half of the body the clip owns, in the package's words. */
  layer: string;
}

/** The ticks a clip lets go of a grip: of one hand, or of each hand it names. */
interface Release {
  hand?: string;
  free_ticks: number[];
  left?: { free_ticks: number[] };
  right?: { free_ticks: number[] };
  /** A bow's names for the two: the drawing hand off the string, the bow hand off the bow. */
  right_from_string?: { free_ticks: number[] };
  left_from_bow?: { free_ticks: number[] };
}

interface Loaded {
  manifest: Manifest & {
    clips: Record<string, ClipData>;
    attachment: { grip_check?: Record<string, unknown> };
    hand_release_ranges?: Record<string, Release>;
  };
  kit: KitDef;
  actions: Record<string, string>;
}

/** A cast of the kit, the EX ones included. */
interface Cast {
  key: ActionKey;
  slot: Slot;
  ex: boolean;
  ability: Pick<AbilitySpec, 'windupTicks' | 'movement' | 'effects'>;
  clip: string;
}

const LOOPS = ['Guard', 'Run', 'Backpedal', 'StrafeLeft', 'StrafeRight'];
const DIRECTIONS = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => (k * Math.PI) / 4);
// Every run plays tens of thousands of frames: seconds alone, more beside the rest of the suite.
const RUNS_MS = 60_000;

const degrees = (radians: number) => (radians * 180) / Math.PI;
/** The most a blend over `ticks` ticks turns two poses half a turn apart in one tick, degrees. */
const blendStep = (ticks: number) => {
  const weight = (k: number) => (k / ticks) ** 2 * (3 - (2 * k) / ticks);
  let most = 0;
  for (let k = 1; k <= ticks; k++) most = Math.max(most, weight(k) - weight(k - 1));
  return 180 * most;
};
const qa = new Quaternion(),
  qb = new Quaternion();
/** The turn of joint `j` between two poses, radians. */
const angle = (a: Pose, b: Pose, j: number) => qa.fromArray(a.q, 4 * j).angleTo(qb.fromArray(b.q, 4 * j));
const copy = (to: Pose, from: Pose) => {
  to.p.set(from.p);
  to.q.set(from.q);
  to.s.set(from.s);
};

/** The projectiles the cast itself fires, at any depth of it, not what a hit does. */
const shoots = (effects: AbilitySpec['effects']): boolean =>
  effects.some((effect) => effect.type === 'projectile' || (effect.type === 'dash' && shoots(effect.then)));

const readAsset = async (url: string) =>
  Uint8Array.from(await readFile(new URL('../../../../assets/' + url, import.meta.url))).buffer;

/** A reviewed export with stand-in maps, since Node decodes no images. */
async function parse(bytes: ArrayBuffer) {
  const gltf = await parseWithoutImages(new Uint8Array(bytes));
  const map = () => new Texture();
  (gltf.scene.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh).material = new MeshStandardMaterial({
    map: map(),
    normalMap: map(),
    roughnessMap: map(),
  });
  return gltf;
}

const released = (release: Release | undefined, hand: string): number[] | undefined =>
  (hand === 'right' ? (release?.right ?? release?.right_from_string) : (release?.left ?? release?.left_from_bow))
    ?.free_ticks ?? ((release?.hand ?? 'left') === hand ? release?.free_ticks : undefined);

export function checkChampion(profile: RealisticProfile, options: ChampionExceptions = {}): void {
  describe(`${profile.id} on the shared player`, () => {
    let data: Loaded;
    let rig: Rig;
    let asset: RealisticAsset | undefined;
    let casts: Cast[];
    let speed: number;

    beforeAll(async () => {
      const base = `realistic/${profile.id}/${profile.id}`;
      const manifest = JSON.parse(new TextDecoder().decode(await readAsset(`${base}.json`))) as Loaded['manifest'];
      const kit = JSON.parse(
        await readFile(new URL(`../../../../data/kits/${profile.id}.json`, import.meta.url), 'utf8'),
      ) as KitDef;
      data = { manifest, kit, actions: { ...manifest.actions, ...profile.actions } };
      rig = new Rig(await parse(await readAsset(`${base}.glb`)), manifest);
      asset = await loadRealistic(profile, readAsset, parse);
      speed = kit.moveSpeed;
      casts = SLOTS.flatMap((slot) => {
        const spec = kit.slots[slot];
        return (spec.ex ? [false, true] : [false]).map((ex): Cast => {
          const key: ActionKey = ex ? `EX_${slot}` : slot;
          return { key, slot, ex, ability: ex ? spec.ex! : spec, clip: data.actions[key] ?? data.actions[slot]! };
        });
      });
    });

    const clip = (name: string) => data.manifest.clips[name]!;
    /** The clips of the casts, each once. */
    const castClips = () => [...new Set(casts.map((cast) => cast.clip))];
    const locked = (name: string) => casts.some((cast) => cast.clip === name && cast.ability.movement === 'locked');

    /** An animator that has stood or run for 20 ticks. `moving` is the walking direction, null to stand. */
    function ready(moving: number | null, player = profile): Animator {
      const animator = new Animator(rig, player);
      walk(animator, moving);
      for (let i = 0; i < 20; i++) animator.update(1 / TPS);
      return animator;
    }
    function walk(animator: Animator, moving: number | null): void {
      if (moving === null) animator.velocity(0, 0);
      else animator.velocity(speed * Math.cos(moving), speed * Math.sin(moving));
    }
    const ticks = (count: number, ...animators: Animator[]) => {
      for (let i = 0; i < count; i++) for (const animator of animators) animator.update(1 / TPS);
    };
    /** Both poses are the same to a tenth of a degree. */
    const expectSame = (a: Animator, b: Animator, label: string) => {
      for (let j = 0; j < rig.n; j++) {
        expect(degrees(angle(a.out, b.out, j)), `${label}, ${rig.bones[j]!.name}`).toBeLessThan(0.1);
      }
    };

    /** One scripted run: what the champion does before each of its frames. */
    function run(
      name: string,
      moving: number | null,
      total: number,
      act: (frame: number, animator: Animator) => void,
      each: (frame: Frame) => void,
      label: string,
      /** The clip a frame is about, in a run that blends two gestures or gaits. */
      about?: (frame: number) => string,
      player = profile,
    ) {
      const animator = ready(moving, player);
      const before = rig.pose();
      copy(before, animator.out);
      const frame: Frame = { label: '', clip: name, entered: false, blended: about !== undefined, fading: 0, before, animator };
      for (let i = 0; i < total; i++) {
        const action = animator.action;
        const clock = animator.t;
        act(i, animator);
        const fading = animator.fade > 0 ? animator.fadeN : 0;
        animator.update(1 / TPS);
        frame.fading = animator.fade > 0 ? animator.fadeN : fading;
        frame.label = `${label}, frame ${i}`;
        frame.clip = about?.(i) ?? name;
        frame.entered = animator.action === frame.clip && (action !== frame.clip || animator.t < clock);
        each(frame);
        copy(before, animator.out);
      }
    }

    /** The ticks a run stops its cast at. The game interrupts a windup only, so every tick of it; a cast without one is
     *  stopped at five points of its clip. */
    function stops(name: string): number[] {
      const fire = clip(name).events.fire ?? 0;
      if (fire > 0) return Array.from({ length: fire - 1 }, (_, i) => i + 1);
      return [1, 2, 3, 4, 5].map((k) => Math.round((clip(name).duration_ticks * k) / 6));
    }

    /**
     * Every clip, standing and walking in eight directions, every cast also interrupted and cut off by the next one, and
     * the walking direction reversed under the loops and every cast.
     */
    function runs(each: (frame: Frame) => void, player = profile) {
      const clips = [...castClips(), 'Hit', 'Death'];
      for (const moving of [null, ...DIRECTIONS]) {
        const at = moving === null ? 'standing' : `at ${degrees(moving)}`;
        for (const name of LOOPS) run(name, moving, clip(name).duration_ticks, () => {}, each, `${name} ${at}`, undefined, player);
        for (const name of clips) {
          const total = clip(name).duration_ticks + 12;
          const release = clip(name).events.fire ?? 0;
          for (const stopAt of [null, ...(name === 'Hit' || name === 'Death' ? [] : stops(name))]) {
            const act = (i: number, animator: Animator) => {
              if (i === 0) {
                animator.play(name);
                // The windup of a locked cast holds the champion where it stands, as the simulation does.
                if (locked(name)) walk(animator, null);
              }
              if (i === stopAt) animator.stop();
              if (i === release && locked(name) && stopAt === null) walk(animator, moving);
            };
            const label = `${name} ${at}${stopAt === null ? '' : ` stopped at ${stopAt}`}`;
            run(name, moving, total, act, each, label, undefined, player);
          }
        }
      }
      for (const first of castClips()) {
        const cut = (clip(first).events.fire ?? 0) + 2;
        for (const next of castClips()) {
          const act = (i: number, animator: Animator) => {
            if (i === 0) animator.play(first);
            if (i === cut) animator.play(next);
          };
          const about = (i: number) => (i < cut ? first : next);
          run(next, null, cut + clip(next).duration_ticks + 12, act, each, `${first} cut off by ${next}`, about, player);
        }
      }
      for (const forward of DIRECTIONS.slice(0, 4)) {
        for (const name of ['Run', ...castClips()]) {
          const act = (i: number, animator: Animator) => {
            if (i === 0 && name !== 'Run') animator.play(name);
            // Back and forth, longer and shorter than the gait's fade.
            if (i === 4 || i === 20) walk(animator, forward + Math.PI);
            if (i === 12 || i === 22) walk(animator, forward);
          };
          run(name, forward, 36, act, each, `${name} reversing from ${degrees(forward)}`, () => name, player);
        }
      }
    }

    const steps = new Map<string, number[]>();
    /** Per joint: its largest turn in one tick of a clip as authored, degrees. */
    function ownSteps(name: string): number[] {
      let most = steps.get(name);
      if (most) return most;
      most = rig.bones.map(() => 0);
      const a = rig.pose(),
        b = rig.pose();
      for (let k = 0; k < clip(name).duration_ticks; k++) {
        rig.sample(name, k / TPS, a);
        rig.sample(name, (k + 1) / TPS, b);
        for (let j = 0; j < rig.n; j++) most[j] = Math.max(most[j]!, degrees(angle(a, b, j)));
      }
      steps.set(name, most);
      return most;
    }

    interface Measured {
      frames: number;
      /** Per grip pair: the widest gap outside the releases, metres. */
      grips: Map<string, { gap: number; where: string }>;
      longestExclusions: string[];
      /** Per clip: the largest turn of one joint in one tick outside the blended runs, degrees. */
      steps: Map<string, { turn: number; where: string }>;
      /** In every run: turns past what the joint itself does in the clip or the loops, plus the blend that runs. */
      jumps: string[];
      scales: string[];
    }
    let measured: Measured | undefined;

    /** The runs are played once, and every check over them reads what they showed. */
    function measure(): Measured {
      if (measured) return measured;
      const result: Measured = { frames: 0, grips: new Map(), longestExclusions: [], steps: new Map(), jumps: [], scales: [] };
      const pairs = Object.entries(data.manifest.attachment.grip_check ?? {})
        .filter((entry): entry is [string, string[]] => Array.isArray(entry[1]))
        .map(([hand, pair]) => ({
          hand,
          // A nocked arrow leaves the string with the drawing hand.
          holder: hand === 'arrow' ? 'right' : hand,
          joints: pair.map((name) => rig.index[name]!),
          free: 0,
          fade: 0,
          range: 0,
        }));
      for (const pair of pairs) expect(pair.joints.every((j) => j !== undefined), `${pair.hand} grip joints`).toBe(true);
      const releases = data.manifest.hand_release_ranges ?? {};
      const a = new Vector3();
      const b = new Vector3();
      const authored = rig.pose();
      const props = new Set(Object.values(options.hidden ?? {}).map(({ joint }) => rig.index[joint]!));
      const loopSteps = rig.bones.map((_, j) => Math.max(...LOOPS.map((name) => ownSteps(name)[j]!)));
      runs(({ label, clip: name, entered, blended, fading: fadeTicks, before, animator }) => {
        result.frames++;
        const pose = animator.out;
        const tick = animator.t * TPS;
        const action = animator.action;

        for (const pair of pairs) {
          const range = action === null ? undefined : released(releases[action], pair.holder);
          const free = range !== undefined && tick >= range[0]! - 1e-6 && tick <= range[1]! + 1e-6;
          // A fade that starts inside a release range still comes back from the free hand.
          if (label.endsWith(', frame 0')) pair.fade = 0;
          if (label.endsWith(', frame 0') || entered) pair.free = 0;
          const fading = animator.fade > 0 && pair.fade > 0;
          if (!free && !fading) {
            pair.free = pair.fade = 0;
            const gap = rig.modelP(pose, pair.joints[0]!, a).distanceTo(rig.modelP(pose, pair.joints[1]!, b));
            if (gap > (result.grips.get(pair.hand)?.gap ?? -1)) result.grips.set(pair.hand, { gap, where: label });
            continue;
          }
          if (free) {
            pair.fade = animator.fadeN > 0 ? animator.fadeN : FADE.interrupt;
            pair.range = range![1]! - range![0]! + 1;
          }
          // A held last pose is no time passing, so it does not count.
          if (action === null || tick < clip(action).duration_ticks - 1e-3) pair.free++;
          // The longest a hand may be off: its range, and the fade that brings it back.
          const back = Math.max(FADE.interrupt, profile.release?.stop ?? 0);
          if (pair.free > (range ? range[1]! - range[0]! + 1 : pair.range) + back) {
            result.longestExclusions.push(`${pair.hand} free for ${pair.free} ticks at ${label}`);
          }
        }

        const teleported = entered && options.teleports?.includes(name);
        if (!teleported) {
          let worst = result.steps.get(name);
          const clipSteps = ownSteps(name);
          // The gaits and the end of a clip blend over 6 ticks or more at any time.
          const blend = 15 + blendStep(fadeTicks > 0 ? Math.min(fadeTicks, FADE.gait) : FADE.gait);
          for (let j = 0; j < rig.n; j++) {
            const turn = degrees(angle(before, pose, j));
            if (!blended && (!worst || turn > worst.turn)) {
              result.steps.set(name, (worst = { turn, where: `${label}, ${rig.bones[j]!.name}` }));
            }
            const most = Math.max(clipSteps[j]!, loopSteps[j]!) + blend;
            if (turn > most) {
              result.jumps.push(`${rig.bones[j]!.name} turns ${turn.toFixed(1)} of ${most.toFixed(1)} at ${label}`);
            }
          }
        }

        // Outside a fade the clip's own scale. In one, hidden while the frozen pose or the clip hides it, else whole.
        if (action !== null) rig.sample(action, Math.min(animator.t, rig.clips[action]!.duration), authored);
        for (let i = 0; i < pose.s.length; i++) {
          const own = action === null ? 1 : authored.s[i]!;
          const hides = props.has(Math.floor(i / 3));
          const faded = hides && (own < 0.5 || animator.snap.s[i]! < 0.5) ? 0.001 : 1;
          const right = animator.fade > 1e-9 ? faded : hides ? own : 1;
          if (Math.abs(pose.s[i]! - right) > 1e-6) {
            result.scales.push(`${rig.bones[Math.floor(i / 3)]!.name} is ${pose.s[i]!}, not ${right}, at ${label}`);
          }
        }
      });
      return (measured = result);
    }

    it('the pinned export loads', () => {
      expect(asset?.id).toBe(profile.id);
    });

    it("each cast plays its clip on the kit's tick", () => {
      for (const cast of casts) {
        const animator = new Animator(rig, profile);
        new RealisticMotion(animator, data.actions).cast(1, cast.slot, cast.ex);
        expect(animator.action, cast.key).toBe(cast.clip);
        expect(clip(cast.clip)?.events.fire, cast.key).toBe(cast.ability.windupTicks);
      }
    });

    it('flashes are exactly the casts that fire a projectile', () => {
      // An EX without its own clip flashes with the slot's.
      const firing = casts.filter((cast) => shoots(cast.ability.effects) && (!cast.ex || data.actions[cast.key]));
      expect([...(profile.flashes ?? [])].sort()).toEqual(firing.map((cast) => cast.key).sort());
    });

    it('the launch point is where the manifest says', () => {
      const measuredPoints: string[] = [];
      const at = new Vector3();
      const bone = new Vector3();
      const mean = new Vector3();
      for (const key of profile.flashes ?? []) {
        const cast = casts.find((entry) => entry.key === key)!;
        const launch = clip(cast.clip).launch!;
        const names = launch.midpoint_of ?? [launch.anchor];
        for (const moving of [null, ...DIRECTIONS]) {
          const realistic = asset!.clone();
          const animator = (realistic.motion as unknown as { animator: Animator }).animator;
          walk(animator, moving);
          for (let i = 0; i < 20; i++) animator.update(1 / TPS);
          animator.play(cast.clip);
          for (let i = 0; i < launch.tick; i++) animator.update(1 / TPS);
          realistic.motion.jointPosition(realistic.motion.launchJoints(cast.slot, cast.ex)!, at);
          if (moving === null) {
            const off = at.distanceTo(new Vector3().fromArray(launch.position_model_space));
            measuredPoints.push(`${cast.clip} ${(off * 1000).toFixed(1)} mm`);
            expect(off, measuredPoints.at(-1)).toBeLessThan(0.01);
          }
          animator.write();
          // A prop hidden on its launch tick still has its launch point: compare with the bones at full scale.
          for (const { joint } of Object.values(options.hidden ?? {})) {
            realistic.mesh.skeleton.bones.find((b) => b.name === joint)!.scale.setScalar(1);
          }
          realistic.root.updateMatrixWorld(true);
          mean.set(0, 0, 0);
          for (const name of names) {
            mean.add(realistic.mesh.skeleton.bones.find((b) => b.name === name)!.getWorldPosition(bone));
          }
          mean.divideScalar(names.length);
          expect(at.distanceTo(mean), `${cast.clip} walking ${moving}`).toBeLessThan(1e-6);
        }
      }
      console.log(`${profile.id} launch point error: ${measuredPoints.join(', ')}`);
    });

    it('hands hold their grips', () => {
      const { frames, grips, longestExclusions } = measure();
      expect(frames).toBeGreaterThan(0);
      const lines = [...grips].map(([hand, { gap, where }]) => `${hand} ${(gap * 1000).toFixed(2)} mm at ${where}`);
      console.log(`${profile.id} grips over ${frames} frames: ${lines.join(', ')}`);
      for (const [hand, { gap, where }] of grips) expect(gap, `${hand} at ${where}`).toBeLessThan(0.005);
      expect(longestExclusions.slice(0, 3)).toEqual([]);
    }, RUNS_MS);

    it('no joint jumps', () => {
      const own = (name: string) => Math.max(...ownSteps(name));
      const loop = Math.max(...LOOPS.map(own));
      const lines: string[] = [];
      const over: string[] = [];
      for (const [name, { turn, where }] of measure().steps) {
        const limit = options.jumps?.[name] ?? Math.max(own(name), loop) + 15;
        lines.push(`${name} ${turn.toFixed(1)} of ${limit.toFixed(1)}`);
        if (turn >= limit) over.push(`${name} turns ${turn.toFixed(1)} of ${limit.toFixed(1)} at ${where}`);
      }
      console.log(`${profile.id} largest joint step, degrees: ${lines.join(', ')}`);
      expect(over).toEqual([]);
      expect(measure().jumps.slice(0, 5)).toEqual([]);
    }, RUNS_MS);

    it('lands on time and early', () => {
      for (const name of castClips()) {
        const landing = clip(name).sections.landing;
        if (!landing) continue;
        const land = clip(name).events.land!;
        for (const moving of [null, 0]) {
          // Null lands nothing: the round ended in mid-dash, and the clip lands by itself.
          for (const at of [null, ...Array.from({ length: land }, (_, i) => i + 1)]) {
            const label = `${name} ${moving === null ? 'standing' : 'running'}, land at ${at}`;
            const cast = ready(moving);
            const plain = ready(moving);
            cast.play(name);
            ticks(at ?? land, cast, plain);
            if (at !== null) cast.land();
            ticks(profile.fadeLand ?? FADE.land, cast, plain);
            expect(cast.action, label).toBe(name);
            expect(cast.t * TPS, label).toBeGreaterThanOrEqual(landing[0]! - 1e-6);
            expect(cast.t * TPS, label).toBeLessThanOrEqual(landing[1]!);
            expect(cast.fade, label).toBeLessThan(1e-6);
            ticks(clip(name).duration_ticks - landing[0]!, cast, plain);
            expect(cast.action, label).toBeNull();
            expectSame(cast, plain, label);
          }
        }
      }
    }, RUNS_MS);

    it('an interrupt returns to guard or run', () => {
      for (const name of castClips()) {
        for (let at = 1; at < (clip(name).events.fire ?? 0); at++) {
          for (const moving of [null, 0]) {
            const cast = ready(moving);
            const plain = ready(moving);
            cast.play(name);
            ticks(at, cast, plain);
            cast.stop();
            ticks(12, cast, plain);
            expect(cast.action).toBeNull();
            expectSame(cast, plain, `${name} stopped at ${at} ${moving === null ? 'standing' : 'running'}`);
          }
        }
      }
    }, RUNS_MS);

    it('the legs run again', () => {
      // The package says it per clip: full body throughout, or until it lands, a named tick or a number of ticks.
      const full = Object.keys(data.manifest.clips).filter((name) => clip(name).layer.startsWith('full body'));
      expect([...profile.fullBody].sort()).toEqual(full.sort());
      const held = full.filter((name) => name !== 'Death');
      // A cast that is full body throughout hands the legs over at its release, where the kit lets the champion walk.
      const free = (name: string) =>
        Number(/\(tick (\d+)\)|for (\d+) ticks/.exec(clip(name).layer)?.slice(1).find(Boolean)) ||
        (clip(name).events.land ?? clip(name).events.fire!);
      expect(profile.legsFree ?? {}).toEqual(Object.fromEntries(held.map((name) => [name, free(name)])));
      for (const name of held) {
        const cast = ready(null);
        const plain = ready(null);
        const alone = ready(null);
        cast.play(name);
        alone.play(name);
        ticks(free(name), cast, plain, alone);
        for (const animator of [cast, plain]) walk(animator, 0);
        ticks(FADE.move, cast, plain, alone);
        expect(cast.action, name).toBe(name);
        for (const joint of ['thighL', 'thighR']) {
          expect(degrees(angle(cast.out, plain.out, rig.index[joint]!)), `${name} ${joint}`).toBeLessThan(1);
        }
        const spine = (pose: Pose) => rig.modelQ(pose, rig.index[profile.split]!, new Quaternion());
        expect(degrees(spine(cast.out).angleTo(spine(alone.out))), `${name} spine`).toBeLessThan(0.1);
      }
    });

    it('a hit does not replace a cast', () => {
      for (const cast of casts) {
        const animator = new Animator(rig, profile);
        const motion = new RealisticMotion(animator, data.actions);
        motion.cast(1, cast.slot, cast.ex);
        motion.hit(2);
        expect(animator.action, cast.key).toBe(cast.clip);
      }
    });

    it('death holds its last pose', () => {
      for (const name of [null, ...castClips()]) {
        const animator = ready(null);
        if (name !== null) {
          animator.play(name);
          ticks(Math.round(clip(name).duration_ticks / 2), animator);
        }
        animator.play('Death');
        ticks(clip('Death').duration_ticks, animator);
        const last = rig.pose();
        copy(last, animator.out);
        ticks(60, animator);
        expect(animator.action).toBe('Death');
        // Compared as rotations: a quaternion and its negative are one rotation.
        for (let j = 0; j < rig.n; j++) {
          expect(degrees(angle(animator.out, last, j)), `from ${name}, ${rig.bones[j]!.name}`).toBeLessThan(0.001);
        }
        for (let i = 0; i < last.p.length; i++) expect(animator.out.p[i]).toBeCloseTo(last.p[i]!, 12);
      }
    });

    it('a round reset clears a cast in progress', () => {
      for (const cast of casts) {
        const used = new Animator(rig, profile);
        const motion = new RealisticMotion(used, data.actions);
        motion.advance(1);
        motion.cast(2, cast.slot, cast.ex);
        motion.advance(8);
        motion.reset(21);
        motion.advance(30);
        const fresh = new Animator(rig, profile);
        fresh.update(9 / TPS);
        expect(used.action, cast.key).toBeNull();
        expect(used.out.q, cast.key).toEqual(fresh.out.q);
        expect(used.out.s, cast.key).toEqual(fresh.out.s);
      }
    });

    it('weapons show and hide on their ticks', () => {
      for (const [name, { joint, from, to }] of Object.entries(options.hidden ?? {})) {
        const pose = rig.pose();
        const j = rig.index[joint]!;
        for (let tick = 0; tick <= clip(name).duration_ticks; tick++) {
          rig.sample(name, tick / TPS, pose);
          expect(pose.s[3 * j]! < 0.5, `${name}, ${joint} at tick ${tick}`).toBe(tick >= from && tick <= to);
        }
      }
      expect(measure().scales.slice(0, 3)).toEqual([]);
    }, RUNS_MS);

    options.also?.(runs);
  });
}
