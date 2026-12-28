import { readFile } from 'node:fs/promises';
import type { GameState, SimEvent, Slot, TeamId } from '@claudeline/sim';
import { MeshStandardMaterial, NormalBlending, Sprite, SpriteMaterial, Texture, Vector3, type SkinnedMesh } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { ChampionAnim } from './champion-anim';
import { createAnims } from './champion-anim';
import { PROJECTILE_ALLY_COLOUR, PROJECTILE_ENEMY_COLOUR } from './entity-views';
import { CombatFeedback, routeEvents } from './feedback';
import type { FogView } from './fog';
import { PIP_ORDER } from './health-bars';
import { createImpactRings } from './impact-rings';
import { placeChampion, type Pose } from './interpolate';
import { createKillFeed } from './kill-feed';
import { createLaunchFlashes, LAUNCH_FLASH_TICKS } from './launch-flash';
import type { DrawFrame } from './match-scene';
import { loadRealistic, type RealisticAsset, type RealisticRig } from './realistic/load';
import { HARGRIM } from './realistic/profile-hargrim';
import { QUILLON } from './realistic/profile-quillon';
import { parseWithoutImages } from './realistic/test-asset';

const read = async (url: string) => Uint8Array.from(await readFile(new URL('../../../assets/' + url, import.meta.url))).buffer;

/** A reviewed export with stand-in maps, since Node decodes no images. */
const parse = async (bytes: ArrayBuffer) => {
  const gltf = await parseWithoutImages(new Uint8Array(bytes));
  const mesh = gltf.scene.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh;
  mesh.material = new MeshStandardMaterial({ map: new Texture(), normalMap: new Texture(), roughnessMap: new Texture() });
  return gltf;
};

let quillon: RealisticAsset;
let hargrim: RealisticAsset;

beforeAll(async () => {
  quillon = (await loadRealistic(QUILLON, read, parse))!;
  hargrim = (await loadRealistic(HARGRIM, read, parse))!;
});

/** The nine casts of Quillon's kit, and where her manifest launches each of the seven that shoot. */
const CASTS: readonly (readonly [string, Slot, boolean, string | null])[] = [
  ['M1', 'M1', false, 'rod_tip'],
  ['M2', 'M2', false, 'rod_tip'],
  ['EX_M2', 'M2', true, 'rod_tip'],
  ['SPACE', 'SPACE', false, null],
  ['Q', 'Q', false, 'palm_L'],
  ['E', 'E', false, 'rod_tip'],
  ['EX_E', 'E', true, 'rod_tip'],
  ['R', 'R', false, null],
  ['F', 'F', false, 'rod_tip'],
];

const TEAMS: readonly TeamId[] = ['A', 'B'];

/** A match of champion 0 (team A, the local team) and champion 1 (team B), each with its view as given. */
function setup(rigs: readonly (RealisticRig | undefined)[] = [quillon.clone(), quillon.clone()]) {
  const champions = TEAMS.map((team) => ({ team }));
  const flashes = createLaunchFlashes(champions, 'A');
  const anims: ChampionAnim[] = createAnims(champions.length);
  const feedback = new CombatFeedback(champions, 'A', createImpactRings(), createKillFeed(), anims, undefined, undefined, flashes);
  rigs.forEach((rig, id) => {
    if (!rig) return;
    feedback.realistic[id] = rig.motion;
    flashes.bind(id, rig.root, rig.motion);
  });
  const route = (tick: number, events: SimEvent[], fog?: FogView) =>
    routeEvents({ tick, events, champions, projectiles: [], areas: [] } as unknown as GameState, feedback, fog);
  const sprite = (id: number) => flashes.group.children[id] as Sprite;
  const draw = (tick: number, alpha = 0, marks?: Uint8Array) => flashes.draw(tick, { alpha }, marks);
  return { flashes, feedback, route, sprite, draw, rigs };
}

const started = (championId: number, slot: Slot, ex = false): SimEvent => ({ type: 'castStarted', championId, castId: 1, slot, ex }) as SimEvent;
const fired = (championId: number, slot: Slot, ex = false): SimEvent => ({ type: 'castFired', championId, castId: 1, slot, ex }) as SimEvent;

describe('the casts that flash', () => {
  it.each(CASTS)('%s', (_key, slot, ex, anchor) => {
    const { flashes, route, draw, rigs } = setup();
    route(1, [fired(0, slot, ex)]);
    draw(1);
    expect(flashes.visibleCount).toBe(anchor === null ? 0 : 1);
    if (anchor !== null) {
      const names = rigs[0]!.mesh.skeleton.bones.map((bone) => bone.name);
      expect(rigs[0]!.motion.launchJoints(slot, ex)!.map((joint) => names[joint])).toEqual([anchor]);
    }
  });

  it('never Hargrim, and never a classic champion', () => {
    const { flashes, route, draw } = setup([hargrim.clone(), undefined]);
    for (const [, slot, ex] of CASTS) {
      route(1, [fired(0, slot, ex), fired(1, slot, ex)]);
      draw(1);
      expect(flashes.visibleCount).toBe(0);
    }
  });

  it('never an interrupted cast', () => {
    const { flashes, route, draw } = setup();
    route(1, [started(0, 'E')]);
    route(10, [{ type: 'castInterrupted', championId: 0, castId: 1, slot: 'E' } as SimEvent]);
    draw(10);
    expect(flashes.visibleCount).toBe(0);
  });
});

/** Quillon's export with Lance's launch changed: the manifest and the profile that pins it. */
async function relaunched(launch: Record<string, unknown>) {
  const manifest = JSON.parse(new TextDecoder().decode(await read('realistic/quillon/quillon.json')));
  Object.assign(manifest.clips.Lance.launch, launch);
  const bytes = new TextEncoder().encode(JSON.stringify(manifest));
  let hash = 2166136261;
  for (const byte of bytes) hash = Math.imul(hash ^ byte, 16777619);
  return loadRealistic(
    { ...QUILLON, json: hash >>> 0 },
    async (url) => (url.endsWith('.json') ? Uint8Array.from(bytes).buffer : read(url)),
    parse,
  );
}

describe('the launch point', () => {
  it('launches from the midpoint of two joints', async () => {
    const asset = (await relaunched({ midpoint_of: ['palm_L', 'palm_R'] }))!;
    const rig = asset.clone();
    const { route, draw, sprite } = setup([rig, undefined]);
    const names = rig.mesh.skeleton.bones.map((bone) => bone.name);
    rig.motion.cast(1, 'E', false);
    rig.motion.advance(20);
    route(20, [fired(0, 'E')]);
    draw(20);
    const palms = ['palm_L', 'palm_R'].map((name) => {
      const at = new Vector3();
      rig.motion.jointPosition([names.indexOf(name)], at);
      return at;
    });
    expect(palms[0]!.distanceTo(palms[1]!)).toBeGreaterThan(0.1);
    const middle = palms[0]!.clone().add(palms[1]!).multiplyScalar(0.5);
    expect(sprite(0).position.distanceTo(middle)).toBeLessThan(1e-12);
    asset.dispose();
  });

  it.each([
    ['anchor', { anchor: 'nowhere' }],
    ['anchor beside midpoint_of', { anchor: 'nowhere', midpoint_of: ['palm_L', 'palm_R'] }],
    ['first midpoint_of name', { midpoint_of: ['nowhere', 'palm_R'] }],
    ['second midpoint_of name', { midpoint_of: ['palm_L', 'nowhere'] }],
  ])('falls back when a launch joint is missing: the %s', async (_what, launch) => {
    expect(await relaunched(launch)).toBeUndefined();
  });
});

describe('the life of a flash', () => {
  it('starts on the tick the cast fired, shrinks, fades and ends after 8 ticks', () => {
    const { flashes, route, sprite, draw } = setup();
    draw(19, 0.9);
    expect(flashes.visibleCount).toBe(0);
    route(20, [fired(0, 'M1')]);
    draw(20);
    expect(LAUNCH_FLASH_TICKS).toBe(8);
    expect(sprite(0).visible).toBe(true);
    const material = sprite(0).material as SpriteMaterial;
    const [size, opacity] = [sprite(0).scale.x, material.opacity];
    expect(opacity).toBe(1);
    draw(24);
    expect(sprite(0).scale.x).toBeLessThan(size);
    expect(material.opacity).toBeCloseTo(0.5, 12);
    draw(27, 0.9);
    expect(flashes.visibleCount).toBe(1);
    draw(28);
    expect(flashes.visibleCount).toBe(0);
    expect(sprite(0).visible).toBe(false);
  });

  it('fades and shrinks within a tick, not in whole ticks', () => {
    const { route, sprite, draw } = setup();
    route(20, [fired(0, 'M1')]);
    draw(20);
    const material = sprite(0).material as SpriteMaterial;
    const start = sprite(0).scale.x;
    draw(20, 0.5);
    expect(material.opacity).toBeCloseTo(1 - 0.5 / LAUNCH_FLASH_TICKS, 12);
    const half = sprite(0).scale.x;
    expect(half).toBeLessThan(start);
    draw(21);
    expect(sprite(0).scale.x).toBeLessThan(half);
  });

  it('starts again on a new cast', () => {
    const { route, sprite, draw, flashes } = setup();
    route(20, [fired(0, 'M1')]);
    draw(26);
    route(26, [fired(0, 'M1')]);
    draw(26);
    expect((sprite(0).material as SpriteMaterial).opacity).toBe(1);
    draw(33);
    expect(flashes.visibleCount).toBe(1);
  });

  it('ends with its champion dying, and only hers', () => {
    const { flashes, route, sprite, draw } = setup();
    route(20, [fired(0, 'M1'), fired(1, 'M1')]);
    route(21, [{ type: 'death', targetId: 0, sourceId: 1 } as SimEvent]);
    draw(21);
    expect([sprite(0).visible, sprite(1).visible]).toEqual([false, true]);
    expect(flashes.visibleCount).toBe(1);
  });

  it('ends with a new round', () => {
    const { flashes, route, sprite, draw } = setup();
    route(20, [fired(0, 'M1'), fired(1, 'M1')]);
    draw(20);
    route(21, [{ type: 'roundStarted', round: 2 } as SimEvent]);
    expect(flashes.visibleCount).toBe(0);
    draw(21);
    expect([sprite(0).visible, sprite(1).visible]).toEqual([false, false]);
  });

  it('ends for good when its champion goes into the fog', () => {
    const { flashes, route, sprite, draw } = setup();
    route(20, [fired(1, 'M1')]);
    draw(20, 0, Uint8Array.of(1, 1));
    expect(flashes.visibleCount).toBe(1);
    draw(21, 0, Uint8Array.of(1, 0));
    expect(flashes.visibleCount).toBe(0);
    expect(sprite(1).visible).toBe(false);
    draw(22, 0, Uint8Array.of(1, 1));
    expect(flashes.visibleCount).toBe(0);
  });

  it('is not routed for a champion the team does not see', () => {
    const { flashes, route, draw } = setup();
    const fog = { team: 'A', sight: { fog: true, champions: Uint8Array.of(1, 0), projectiles: new Uint8Array(0), areas: new Uint8Array(0) } } as unknown as FogView;
    route(20, [fired(1, 'M1')], fog);
    draw(20);
    expect(flashes.visibleCount).toBe(0);
    route(20, [fired(0, 'M1')], fog);
    draw(20);
    expect(flashes.visibleCount).toBe(1);
  });

  it('is in the team projectile colour, over the bar and never behind the scene', () => {
    const { sprite } = setup();
    for (const [id, colour] of [[0, PROJECTILE_ALLY_COLOUR], [1, PROJECTILE_ENEMY_COLOUR]] as const) {
      const material = sprite(id).material as SpriteMaterial;
      expect(`#${material.color.getHexString()}`).toBe(colour);
      expect(material.depthTest).toBe(false);
      // Added to the light floor, either colour ends near white.
      expect(material.blending).toBe(NormalBlending);
      expect(sprite(id).renderOrder).toBeGreaterThan(PIP_ORDER);
    }
  });
});

describe('a champion the team does not see', () => {
  it('keeps its pose moving through cast and interrupt, so it shows the right one when seen again', () => {
    const fog = { team: 'A', sight: { fog: true, champions: Uint8Array.of(1, 0), projectiles: new Uint8Array(0), areas: new Uint8Array(0) } } as unknown as FogView;
    const hidden = setup();
    const seen = setup();
    const pose: Pose = { x: 0, y: 0, facing: 0 };
    const frame = (tick: number) => ({ state: { tick, champions: [{ vx: 0, vy: 0 }, { vx: 0, vy: 0 }] }, alpha: { alpha: 0 } }) as unknown as DrawFrame;
    const bones = (rig: RealisticRig) => rig.mesh.skeleton.bones.flatMap((bone) => bone.quaternion.toArray() as number[]);
    /** The same events for both, one of them under the fog that hides champion 1. Neither is drawn until `tick`. */
    const both = (tick: number, events: SimEvent[]) => {
      hidden.route(tick, events, fog);
      seen.route(tick, events);
    };
    const shown = (tick: number) => [hidden, seen].map(({ rigs }) => {
      rigs[1]!.motion.draw(frame(tick), pose, 1);
      return bones(rigs[1]!);
    });
    const [guard] = shown(1);
    both(2, [started(1, 'F')]);
    const [mid, control] = shown(30);
    expect(mid).toEqual(control);
    expect(mid).not.toEqual(guard);
    both(31, [{ type: 'castInterrupted', championId: 1, castId: 1, slot: 'F' } as SimEvent]);
    const [after, afterControl] = shown(50);
    expect(after).toEqual(afterControl);
    expect(after).not.toEqual(mid);
  });
});

describe('the place of a flash', () => {
  const FACINGS = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  const shots = CASTS.filter((cast) => cast[3] !== null);
  const RUN = 5.5;

  it.each(shots)('%s is on its launch joint within 1 mm, standing and running, four ways', (_key, slot, ex, anchor) => {
    for (const facing of FACINGS) {
      for (const running of [false, true]) {
        const rig = quillon.clone();
        const { route, sprite, draw } = setup([rig]);
        const pose: Pose = { x: 3.25, y: -2.5, facing };
        // Running east, whatever she faces.
        const champion = { vx: running ? RUN : 0, vy: 0 };
        const frame = (tick: number) => ({ state: { tick, champions: [champion] }, alpha: { alpha: 0 } }) as unknown as DrawFrame;
        const show = (tick: number) => {
          placeChampion(rig.root, pose);
          rig.motion.draw(frame(tick), pose, 0);
          draw(tick);
        };
        for (let tick = 1; tick <= 20; tick++) show(tick);
        route(20, [started(0, slot, ex)]);
        const release = 20 + { M1: 6, M2: 18, Q: 24, E: ex ? 18 : 36, F: 48 }[slot as 'M1'];
        for (let tick = 21; tick < release; tick++) show(tick);
        route(release, [fired(0, slot, ex)]);
        // On the release tick and while the flash lives, it follows the joint.
        for (const tick of [release, release + 3, release + 7]) {
          show(tick);
          rig.root.updateMatrixWorld(true);
          const bone = rig.mesh.skeleton.bones.find((b) => b.name === anchor)!;
          const gap = sprite(0).position.distanceTo(bone.getWorldPosition(new Vector3()));
          expect(sprite(0).visible).toBe(true);
          expect(gap, `${facing} ${running} tick ${tick - release}`).toBeLessThan(0.001);
        }
      }
    }
  });
});
