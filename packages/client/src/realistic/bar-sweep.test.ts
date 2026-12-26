// The health bar against what it may not hide, on screen (spec, "Health bar"): every champion's reviewed export at the
// fire or strike tick of every launching or striking clip, turned eight ways, over the whole arena, at the start zoom and
// the whole arena view, through the client's own camera and bar sprites. A bar may cover at most a quarter of a weapon's
// tip, or of a casting hand.
import { readFile } from 'node:fs/promises';
import { createMatch, parseArenaDef, CHAMPION_RADIUS } from '@claudeline/sim';
import { Box3, PerspectiveCamera, Vector3, type SkinnedMesh, type Sprite } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import arena01Json from '../../../../data/test-arenas/arena01.json';
import { CAMERA_VERTICAL_FOV_DEG, createCameraRig, fitCameraRig, followCamera, START_ZOOM } from '../camera';
import { createHealthBars, REALISTIC_BAR_NORTH, REALISTIC_BAR_UP } from '../health-bars';
import { placeChampion, type Pose } from '../interpolate';
import { TPS } from './animator';
import type { RealisticProfile } from './profile';
import { BRIMWICK } from './profile-brimwick';
import { DURNHAL } from './profile-durnhal';
import { HARGRIM } from './profile-hargrim';
import { LUMETH } from './profile-lumeth';
import { ONDREL } from './profile-ondrel';
import { QUILLON } from './profile-quillon';
import { SKERROW } from './profile-skerrow';
import { WRENNA } from './profile-wrenna';
import { YSMEER } from './profile-ysmeer';
import { Rig, type Manifest } from './rig';
import { parseWithoutImages } from './test-asset';

const arena = parseArenaDef(arena01Json);
/** The viewport of the screenshots, 16:9. */
const WIDTH = 1280;
const HEIGHT = 720;
const ZOOMS = [START_ZOOM, 1];
const FACINGS = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => (k * Math.PI) / 4);
// As far as a champion can stand, edges, corners and centre included.
const HALF_X = arena.size.width / 2 - CHAMPION_RADIUS;
const HALF_Y = arena.size.height / 2 - CHAMPION_RADIUS;
const COLUMNS = 25;
const ROWS = 41;
const MOST_COVERED = 0.25;
// Every sweep checks hundreds of thousands of points: seconds alone, more beside the rest of the suite.
const SWEEP_MS = 30_000;

/** What a bar may not hide: the vertices its joints carry. */
interface Cue {
  joints: readonly string[];
  /** For a weapon, the length of its far end that counts, metres, along its longest axis. Without it all counts. */
  length?: number;
  /** Every how many of them is swept, 5 unless the cue has too few for that. */
  every?: number;
}

interface Champion {
  profile: RealisticProfile;
  cues: readonly Cue[];
  /** Clip and the manifest event at which it launches or strikes. Guard is the stance, at its start. */
  casts: readonly (readonly [string, string])[];
}

const CHAMPIONS: readonly Champion[] = [
  {
    profile: HARGRIM,
    cues: [{ joints: ['weapon'], length: 0.3 }],
    casts: [['BasicAttack', 'strike'], ['HeavyAttack', 'strike'], ['Hook', 'release'], ['Dash', 'land'], ['Ultimate', 'land'], ['Guard', '']],
  },
  {
    profile: QUILLON,
    cues: [{ joints: ['weapon'], length: 0.2 }],
    casts: [['RodBolt', 'fire'], ['BindShot', 'fire'], ['BindShotHeavy', 'fire'], ['SnareOrb', 'fire'], ['Lance', 'fire'], ['LanceFast', 'fire'], ['Sunspear', 'fire'], ['Guard', '']],
  },
  {
    profile: LUMETH,
    // She casts with her right hand: the lantern stays in the left.
    cues: [{ joints: ['handR', 'fingAR', 'fingBR', 'thumbR'] }],
    casts: [['MendBolt', 'fire'], ['SoothingSurge', 'fire'], ['SoothingSurgeEX', 'fire'], ['BindingSigil', 'fire'], ['Guard', '']],
  },
  {
    profile: SKERROW,
    // Both blades' ends, and the left hand, which throws the knife.
    cues: [
      // A blade's end is a few dozen vertices: all of them.
      { joints: ['bladeR'], length: 0.3, every: 1 },
      { joints: ['bladeL'], length: 0.3, every: 1 },
      { joints: ['handL', 'fingAL', 'fingBL', 'thumbL'] },
    ],
    casts: [['TwinCut', 'fire'], ['TwinCut', 'second_cut'], ['ThrowingKnife', 'fire'], ['QuietDart', 'fire'], ['Lunge', 'land'], ['LungeEX', 'land'], ['LungeEX', 'second_cut'], ['Rend', 'fire'], ['RendEX', 'fire'], ['RendEX', 'tear'], ['ReapersDance', 'fire'], ['Guard', '']],
  },
  {
    profile: BRIMWICK,
    // She casts with her right hand: the striker stays in the left.
    cues: [{ joints: ['handR', 'fingAR', 'fingBR', 'thumbR'] }],
    casts: [['SparkFlick', 'fire'], ['Firecracker', 'fire'], ['FirecrackerEX', 'fire'], ['FlashPowder', 'fire'], ['Starshell', 'fire'], ['StarshellEX', 'fire'], ['GrandFinale', 'fire'], ['Guard', '']],
  },
  {
    profile: ONDREL,
    // He casts with his right hand: the left holds the harness loop.
    cues: [{ joints: ['handR', 'fingAR', 'fingBR', 'thumbR'] }],
    casts: [['ClodToss', 'fire'], ['Mire', 'fire'], ['MireEX', 'fire'], ['ReedStep', 'land'], ['ReedFence', 'fire'], ['Undertow', 'fire'], ['UndertowEX', 'fire'], ['ReedScreen', 'fire'], ['DrownedGround', 'fire'], ['Guard', '']],
  },
  {
    profile: YSMEER,
    // Her right hand: she holds nothing.
    cues: [{ joints: ['handR', 'fingAR', 'fingBR', 'thumbR'] }],
    casts: [['Starbolt', 'fire'], ['FallingStar', 'fire'], ['FallingStarEX', 'fire'], ['Drift', 'land'], ['GravityWell', 'fire'], ['Comet', 'fire'], ['CometEX', 'fire'], ['Supernova', 'fire'], ['Guard', '']],
  },
  {
    profile: WRENNA,
    // The arrow's point, and the bow's limbs.
    // The arrow's end is a few dozen vertices: all of them.
    cues: [{ joints: ['arrow'], length: 0.3, every: 1 }, { joints: ['limbU0', 'limbU1', 'limbL0', 'limbL1'] }],
    casts: [['Longbow', 'fire'], ['BarbedArrow', 'fire'], ['BarbedArrowEX', 'fire'], ['Tumble', 'land'], ['PinningShot', 'fire'], ['Heartseeker', 'fire'], ['HeartseekerEX', 'fire'], ['ArrowStorm', 'fire'], ['Guard', '']],
  },
  {
    profile: DURNHAL,
    // The hammer's head, and the shield.
    cues: [{ joints: ['hammer'], length: 0.3 }, { joints: ['shield'] }],
    casts: [['Warhammer', 'fire'], ['SunderingBlow', 'fire'], ['SunderingBlowEX', 'fire'], ['BulwarkCharge', 'land'], ['GroundingSlam', 'fire'], ['BreakerThrow', 'fire'], ['BreakerThrowEX', 'fire'], ['AegisLine', 'raised'], ['LastBastion', 'fire'], ['Guard', '']],
  },
];

/** The vertices of a cue: those its joints alone carry, and of a weapon only its far end. */
function vertices(mesh: SkinnedMesh, { joints, length }: Cue): number[] {
  const carriers = joints.map((name) => mesh.skeleton.bones.findIndex((bone) => bone.name === name));
  expect(carriers, joints.join()).not.toContain(-1);
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  const carried: number[] = [];
  for (let v = 0; v < position!.count; v++) {
    let weight = 0;
    for (let k = 0; k < 4; k++) if (carriers.includes(skinIndex!.getComponent(v, k))) weight += skinWeight!.getComponent(v, k);
    if (weight > 0.99) carried.push(v);
  }
  if (length === undefined) return carried;
  // In the first joint's own space: the longest axis of the weapon, and the end of it that is farther from the joint.
  const local = carried.map((v) =>
    new Vector3()
      .fromBufferAttribute(position!, v)
      .applyMatrix4(mesh.bindMatrix)
      .applyMatrix4(mesh.skeleton.boneInverses[carriers[0]!]!),
  );
  const box = new Box3().setFromPoints(local);
  const size = box.getSize(new Vector3()).toArray();
  const axis = size.indexOf(Math.max(...size));
  const [low, high] = [box.min.getComponent(axis), box.max.getComponent(axis)];
  const [end, sign] = Math.abs(high) >= Math.abs(low) ? [high, 1] : [low, -1];
  return carried.filter((_, i) => sign * (local[i]!.getComponent(axis) - end) > -length);
}

interface Tips {
  id: string;
  label: string;
  points: Vector3[];
}

/** The points of each cue around a champion at the origin, one set per cue, cast and facing. */
const tips: Tips[] = [];

beforeAll(async () => {
  for (const { profile, cues, casts } of CHAMPIONS) {
    const base = new URL(`../../../../assets/realistic/${profile.id}/`, import.meta.url);
    const manifest = JSON.parse(await readFile(new URL(`${profile.id}.json`, base), 'utf8')) as Manifest & {
      clips: Record<string, { events: Record<string, number> }>;
    };
    const gltf = await parseWithoutImages(await readFile(new URL(`${profile.id}.glb`, base)));
    const rig = new Rig(gltf, manifest);
    const mesh = gltf.scene.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh;
    const sets = cues.map((cue) => {
      const points = vertices(mesh, cue).filter((_, i) => i % (cue.every ?? 5) === 0);
      expect(points.length, `${profile.id} ${cue.joints.join()}`).toBeGreaterThan(20);
      return points;
    });

    const pose = rig.pose();
    for (const [clip, event] of casts) {
      const tick = event === '' ? 0 : manifest.clips[clip]!.events[event]!;
      expect(tick, `${clip} ${event}`).toBeGreaterThanOrEqual(0);
      rig.sample(clip, tick / TPS, pose);
      for (let j = 0; j < rig.n; j++) {
        rig.bones[j]!.position.fromArray(pose.p, 3 * j);
        rig.bones[j]!.quaternion.fromArray(pose.q, 4 * j);
      }
      for (const facing of FACINGS) {
        placeChampion(gltf.scene, { x: 0, y: 0, facing });
        gltf.scene.updateMatrixWorld(true);
        sets.forEach((set, c) => {
          tips.push({
            id: profile.id,
            label: `${profile.id} ${cues[c]!.joints[0]} ${clip} facing ${Math.round((facing * 180) / Math.PI)}`,
            points: set.map((v) => mesh.getVertexPosition(v, new Vector3()).applyMatrix4(mesh.matrixWorld)),
          });
        });
      }
    }
  }
});

/** The worst share of a set of `tips` behind a bar anchored `up` and `north`, and where that was. Without them the bar is
 *  as built. */
function sweep(tips: readonly Tips[], up?: number, north?: number) {
  const champions = createMatch(
    { teamSize: 2, players: (['A', 'A', 'B', 'B'] as const).map((team) => ({ championId: 'quillon', team })) },
    arena,
    1,
  ).champions;
  const bars = createHealthBars(champions, 'A');
  if (up !== undefined && north !== undefined) bars.anchor(0, up, north);
  const back = bars.group.children[0] as Sprite;
  const camera = new PerspectiveCamera(CAMERA_VERTICAL_FOV_DEG, 1, 0.1, 500);
  const rig = createCameraRig(START_ZOOM);
  fitCameraRig(rig, camera, WIDTH, HEIGHT, arena);
  const centre = new Vector3();
  const corner = new Vector3();
  const point = new Vector3();
  const result = { worst: 0, at: '', positions: 0, checks: 0, over: 0 };
  for (const zoom of ZOOMS) {
    rig.zoom = zoom;
    for (let column = 0; column < COLUMNS; column++) {
      for (let row = 0; row < ROWS; row++) {
        const pose: Pose = { x: -HALF_X + (2 * HALF_X * column) / (COLUMNS - 1), y: -HALF_Y + (2 * HALF_Y * row) / (ROWS - 1), facing: 0 };
        followCamera(camera, rig, pose, true);
        bars.update(champions, [pose, pose, pose, pose]);
        // The back's rectangle, as the sprite shader builds it: its size added in view space, then projected.
        centre.copy(back.position).applyMatrix4(camera.matrixWorldInverse);
        corner.set(centre.x + back.scale.x / 2, centre.y + back.scale.y / 2, centre.z).applyMatrix4(camera.projectionMatrix);
        centre.applyMatrix4(camera.projectionMatrix);
        const halfWidth = corner.x - centre.x;
        const halfHeight = corner.y - centre.y;
        result.positions++;
        for (const { label, points } of tips) {
          let covered = 0;
          for (const p of points) {
            point.set(p.x + pose.x, p.y, p.z - pose.y).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
            if (Math.abs(point.x - centre.x) <= halfWidth && Math.abs(point.y - centre.y) <= halfHeight) covered++;
          }
          const share = covered / points.length;
          result.checks++;
          if (share > MOST_COVERED) result.over++;
          if (share > result.worst) {
            result.worst = share;
            result.at = `${label}, x ${pose.x.toFixed(1)} y ${pose.y.toFixed(1)}, zoom ${zoom}`;
          }
        }
      }
    }
  }
  return result;
}

const report = (name: string, r: ReturnType<typeof sweep>) =>
  console.log(
    `bar sweep ${name}: worst ${(100 * r.worst).toFixed(0)}% (${r.at}); ${r.positions} camera positions, ${r.checks} tip checks, ${r.over} over ${100 * MOST_COVERED}%`,
  );

describe('the bar over the weapon tip', () => {
  it('covers more than a quarter of some tip at the classic anchor', () => {
    const result = sweep(tips);
    report('classic', result);
    expect(result.worst).toBeGreaterThan(MOST_COVERED);
  }, SWEEP_MS);

  it.each(CHAMPIONS)('covers at most a quarter of every tip of $profile.id at its anchor', ({ profile }) => {
    const own = tips.filter((tip) => tip.id === profile.id);
    const result = sweep(own, profile.bar?.up ?? REALISTIC_BAR_UP, profile.bar?.north ?? REALISTIC_BAR_NORTH);
    report(profile.id, result);
    expect(result.positions).toBe(ZOOMS.length * COLUMNS * ROWS);
    expect(result.checks).toBe(result.positions * own.length);
    expect(result.worst, result.at).toBeLessThanOrEqual(MOST_COVERED);
  }, SWEEP_MS);

  // Why his bar is farther north than the others'.
  it("covers more than a quarter of Durnhal's hammer head in a throw to the north at the usual anchor", () => {
    const head = tips.filter((tip) => tip.label.startsWith('durnhal hammer BreakerThrow facing 90'));
    expect(head).toHaveLength(1);
    const usual = sweep(head, REALISTIC_BAR_UP, REALISTIC_BAR_NORTH);
    report('durnhal at the usual anchor', usual);
    expect(usual.worst).toBeGreaterThan(MOST_COVERED);
    const own = sweep(head, DURNHAL.bar!.up, DURNHAL.bar!.north);
    report('durnhal at his own', own);
    expect(own.worst).toBe(0);
  }, SWEEP_MS);
});
