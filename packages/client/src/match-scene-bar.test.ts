// Where a realistic champion's health bar sits, through the match scene (match-scene.ts).
import { createMatch, parseArenaDef } from '@claudeline/sim';
import { Group, SkinnedMesh, Sprite } from 'three';
import { expect, it } from 'vitest';
import arena01Json from '../../../data/test-arenas/arena01.json';
import { Fog } from './fog';
import { BAR_WIDTH } from './health-bars';
import { createMatchScene } from './match-scene';
import type { RealisticRig } from './realistic/load';
import type { RealisticMotion } from './realistic/motion';
import { fakePage } from './test-page';

const arena = parseArenaDef(arena01Json);

it('a profile may name its own place for the bar', async () => {
  const state = createMatch(
    { teamSize: 2, players: (['A', 'A', 'B', 'B'] as const).map((team) => ({ championId: 'quillon', team })) },
    arena,
    1,
  );
  const { page } = fakePage();
  const rig = (bar?: RealisticRig['bar']): RealisticRig => ({
    id: 'quillon',
    root: new Group(),
    mesh: new SkinnedMesh(),
    motion: { draw() {}, jointPosition() {} } as unknown as RealisticMotion,
    ...(bar ? { bar } : {}),
  });
  page.loadViews = async (_arena, ids) => {
    const realistic = new Map([
      [0, rig({ up: 1.7, north: 1.8 })],
      [1, rig()],
    ]);
    return { champions: ids.map((_, id) => realistic.get(id)?.root ?? new Group()), rigs: ids.map(() => null), realistic };
  };
  const scene = createMatchScene(page, {
    state,
    localId: 0,
    arena,
    roundsToWin: 3,
    fog: new Fog('A', false),
    online: false,
    alpha: { alpha: 1 },
  });
  await scene.loadModels();
  scene.draw();
  const bars = page.scene.children.find(
    (child) => child.children[0] instanceof Sprite && child.children[0].scale.x === BAR_WIDTH + 0.08,
  )!;
  // The back of champion `id`'s bar, up and north of where the champion stands.
  const place = (id: number) => {
    const back = bars.children[2 * id]!;
    return [back.position.y, -back.position.z - state.champions[id]!.y].map((value) => Number(value.toFixed(9)));
  };
  expect(place(0)).toEqual([1.7, 1.8]);
  expect(place(1)).toEqual([1.6, 1.4]);
  expect(place(2)).toEqual([2.1, 0]);
});
