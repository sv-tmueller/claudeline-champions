// The health bar against the weapon tip, on screen (spec, "Health bar"): both reviewed exports at the fire or strike
// tick of every launching or striking clip, turned eight ways, over the whole arena, at the start zoom and the whole
// arena view, through the client's own camera and bar sprites. A bar may cover at most a quarter of a tip.
import { readFile } from 'node:fs/promises';
import { createMatch, parseArenaDef, CHAMPION_RADIUS } from '@claudeline/sim';
import { PerspectiveCamera, Vector3, type SkinnedMesh, type Sprite } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import arena01Json from '../../../../data/arenas/arena01.json';
import { CAMERA_VERTICAL_FOV_DEG, createCameraRig, fitCameraRig, followCamera, START_ZOOM } from '../camera';
import { createHealthBars, REALISTIC_BAR_NORTH, REALISTIC_BAR_UP } from '../health-bars';
import { placeChampion, type Pose } from '../interpolate';
import { TPS } from './animator';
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

interface Champion {
  id: string;
  /** The top of the weapon along its own axis that counts as the tip, metres. */
  tip: number;
  /** Clip and the manifest event at which it launches or strikes. Guard is the stance, at its start. */
  casts: readonly (readonly [string, string])[];
}

const CHAMPIONS: readonly Champion[] = [
  {
    id: 'hargrim',
    tip: 0.3,
    casts: [['BasicAttack', 'strike'], ['HeavyAttack', 'strike'], ['Hook', 'release'], ['Dash', 'land'], ['Ultimate', 'land'], ['Guard', '']],
  },
  {
    id: 'quillon',
    tip: 0.2,
    casts: [['RodBolt', 'fire'], ['BindShot', 'fire'], ['BindShotHeavy', 'fire'], ['SnareOrb', 'fire'], ['Lance', 'fire'], ['LanceFast', 'fire'], ['Sunspear', 'fire'], ['Guard', '']],
  },
];

/** The tip's points around a champion at the origin, one set per cast and facing. */
const tips: { label: string; points: Vector3[] }[] = [];

beforeAll(async () => {
  for (const champion of CHAMPIONS) {
    const base = new URL(`../../../../assets/realistic/${champion.id}/`, import.meta.url);
    const manifest = JSON.parse(await readFile(new URL(`${champion.id}.json`, base), 'utf8')) as Manifest & {
      clips: Record<string, { events: Record<string, number> }>;
    };
    const gltf = await parseWithoutImages(await readFile(new URL(`${champion.id}.glb`, base)));
    const rig = new Rig(gltf, manifest);
    const mesh = gltf.scene.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh;
    const weapon = mesh.skeleton.bones.findIndex((bone) => bone.name === 'weapon');
    // The vertices the weapon joint alone carries, in its own space; the highest of them are the tip.
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
    const carried: Vector3[] = [];
    for (let v = 0; v < position!.count; v++) {
      let weight = 0;
      for (let k = 0; k < 4; k++) if (skinIndex!.getComponent(v, k) === weapon) weight += skinWeight!.getComponent(v, k);
      if (weight > 0.99) {
        carried.push(new Vector3().fromBufferAttribute(position!, v).applyMatrix4(mesh.bindMatrix).applyMatrix4(mesh.skeleton.boneInverses[weapon]!));
      }
    }
    const top = Math.max(...carried.map((v) => v.y));
    const tip = carried.filter((v) => v.y > top - champion.tip).filter((_, i) => i % 5 === 0);
    expect(tip.length, `${champion.id} tip`).toBeGreaterThan(20);

    const pose = rig.pose();
    for (const [clip, event] of champion.casts) {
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
        const world = mesh.skeleton.bones[weapon]!.matrixWorld;
        tips.push({
          label: `${champion.id} ${clip} facing ${Math.round((facing * 180) / Math.PI)}`,
          points: tip.map((v) => v.clone().applyMatrix4(world)),
        });
      }
    }
  }
});

/** The worst share of a tip behind a bar anchored `up` and `north`, and where that was. Without them the bar is as built. */
function sweep(up?: number, north?: number) {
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
    const result = sweep();
    report('classic', result);
    expect(result.worst).toBeGreaterThan(MOST_COVERED);
  });

  it('covers at most a quarter of every tip at the realistic anchor', () => {
    const result = sweep(REALISTIC_BAR_UP, REALISTIC_BAR_NORTH);
    report('realistic', result);
    expect(result.positions).toBe(ZOOMS.length * COLUMNS * ROWS);
    expect(result.worst, result.at).toBeLessThanOrEqual(MOST_COVERED);
  });
});
