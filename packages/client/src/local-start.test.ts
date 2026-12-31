/// <reference types="vite/client" />
// local-start.ts reads `import.meta.env`, and tsconfig.tools.json, which typechecks the tests, has no Vite types.
import { createBot } from '@claudeline/bots';
import { countStep, createMatchTally, parseArenaDef, type GameState, type MatchTally } from '@claudeline/sim';
import { Group } from 'three';
import { describe, expect, it, vi } from 'vitest';
import quarryJson from '../../../data/arenas/quarry.json';
import arena01Json from '../../../data/test-arenas/arena01.json';
import { startLocal } from './local-start';
import { STEP_MS, type FixedStepClock } from './loop';
import { fakePage } from './test-page';
import { TEST_KITS } from './test-kits';

// The local start driven through a fake page: the real sim and bots, one frame a tick, over the fake canvas
// whose attributes are the hooks. The human stands still, so the bots decide the round.

// The loop clock of every start, so a test can say at what fraction of a tick a frame was drawn.
const clocks = vi.hoisted((): FixedStepClock[] => []);
vi.mock('./loop', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./loop')>();
  return {
    ...actual,
    createFixedStepClock: (scale?: number) => {
      const clock = actual.createFixedStepClock(scale);
      clocks.push(clock);
      return clock;
    },
  };
});

// A second count beside each start's own, of everyone and up to now, so a test can say what the page may not show yet.
const tallies = vi.hoisted((): MatchTally[] => []);
vi.mock('./local-numbers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./local-numbers')>();
  return {
    createLocalNumbers: (...args: Parameters<typeof actual.createLocalNumbers>) => {
      const own = actual.createLocalNumbers(...args);
      const tally = createMatchTally(args[0]);
      tallies.push(tally);
      return {
        count(state: GameState) {
          own.count(state);
          countStep(tally, state);
        },
      };
    },
  };
});

// The real bots, whose making the test of the difficulties reads.
vi.mock('@claudeline/bots', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@claudeline/bots')>();
  return { ...actual, createBot: vi.fn(actual.createBot) };
});

const ANIM_HOOKS = ['data-anim0', 'data-anim1', 'data-anim2', 'data-anim3'];

describe('the bots of a local match', () => {
  it.each([
    [1, ['easy']],
    [2, ['hard', 'easy', 'easy']],
    [3, ['hard', 'hard', 'easy', 'easy', 'easy']],
  ] as const)('play with the difficulty of their team in a match of %i a team', async (teamSize, difficulties) => {
    vi.mocked(createBot).mockClear();
    const fake = fakePage();
    fake.page.loadViews = (_arena, ids) =>
      Promise.resolve({ champions: ids.map(() => new Group()), rigs: ids.map(() => null) });
    await startLocal(fake.page, {
      launch: { scene: 'match', champion: 'hargrim', opponent: 'hargrim', difficulty: 'easy', allyDifficulty: 'hard', arena: quarryJson.id, teamSize },
      arena: parseArenaDef(quarryJson),
      kits: TEST_KITS,
      orb: undefined,
      devLaunch: undefined,
    });
    // The player is champion 0. The ids go on through the player's team, then through the other one.
    expect(vi.mocked(createBot).mock.calls.map(([id, difficulty]) => [id, difficulty])).toEqual(
      difficulties.map((difficulty, i) => [i + 1, difficulty]),
    );
  });
});

describe('the countdown of a local match', () => {
  it.each([
    ['a small arena', arena01Json, Number.NaN, 0.4],
    ['a large arena', quarryJson, Number.NaN, 0.24],
    ['a small arena with a zoom in the address', arena01Json, 0.3, 0.3],
    ['a large arena with a zoom in the address', quarryJson, 0.3, 0.3],
  ])('has everyone up and the start zoom from its first step, and from the first of round 1, on %s', { timeout: 60_000 }, async (_name, arenaJson, addressZoom, start) => {
    const fake = fakePage();
    Object.assign(fake.page, { addressZoom });
    // Champions with no model, so the clip hooks are written.
    fake.page.loadViews = (_arena, ids) =>
      Promise.resolve({ champions: ids.map(() => new Group()), rigs: ids.map(() => null) });
    await startLocal(fake.page, {
      launch: { scene: 'match', champion: 'hargrim', opponent: 'hargrim', difficulty: 'normal', allyDifficulty: 'normal', arena: arenaJson.id, teamSize: 2 },
      arena: parseArenaDef(arenaJson),
      kits: TEST_KITS,
      orb: undefined,
      devLaunch: undefined,
    });
    const hooks = fake.canvas.attributes;
    let frames = 0;
    const frame = (): void => {
      fake.nowMs = frames++ * STEP_MS;
      fake.loop()!(fake.nowMs);
    };
    // The first round starts on the start zoom too, whatever the rig held when the page was built.
    frame();
    expect([fake.page.cameraRig.zoom, hooks['data-zoom']]).toEqual([start, String(start)]);
    const fell = new Set<string>();
    while (!(hooks['data-phase'] === 'warmup' && hooks['data-round'] === '1')) {
      frame();
      for (const hook of ANIM_HOOKS) if (hooks[hook] === 'Death') fell.add(hook);
      // A zoom the player chose in the round, which the countdown takes back.
      if (hooks['data-phase'] === 'roundEnd') fake.page.cameraRig.zoom = 1;
      if (frames > 20_000) throw new Error('round 1 never ended');
    }
    expect(fell.size).toBeGreaterThan(0);
    expect(ANIM_HOOKS.map((hook) => hooks[hook])).toEqual(['Idle', 'Idle', 'Idle', 'Idle']);
    expect([fake.page.cameraRig.zoom, hooks['data-zoom']]).toEqual([start, String(start)]);
  });

  it('draws everyone and the camera at the spawns from the first step of the countdown', { timeout: 60_000 }, async () => {
    const fake = fakePage();
    fake.page.loadViews = (_arena, ids) =>
      Promise.resolve({ champions: ids.map(() => new Group()), rigs: ids.map(() => null) });
    const arena = parseArenaDef(quarryJson);
    await startLocal(fake.page, {
      launch: { scene: 'match', champion: 'hargrim', opponent: 'hargrim', difficulty: 'normal', allyDifficulty: 'normal', arena: arena.id, teamSize: 2 },
      arena,
      kits: TEST_KITS,
      orb: undefined,
      devLaunch: undefined,
    });
    const hooks = fake.canvas.attributes;
    const clock = clocks.at(-1)!;
    const spawns = [...arena.spawns.teamA.slice(0, 2), ...arena.spawns.teamB.slice(0, 2)];
    /** Where the champion views and the camera are drawn. */
    const drawn = () => ({
      views: fake.page.scene.getObjectByName('Champions')!.children.map((view) => [view.position.x, view.position.z]),
      camera: fake.page.camera.position.toArray(),
    });
    const offSpawn = (views: number[][], id: number): number =>
      Math.hypot(views[id]![0]! - spawns[id]![0]!, -views[id]![1]! - spawns[id]![1]!);
    // A tenth of a millisecond after the tick's time, so the blend of a frame is just over 0 and never just under 1.
    const frameAt = (ticks: number): void => {
      fake.nowMs = ticks * STEP_MS + 0.1;
      fake.loop()!(fake.nowMs);
    };
    let ticks = 0;
    frameAt(ticks);
    let before = drawn();
    let walking = false;
    for (;;) {
      frameAt(++ticks);
      if (hooks['data-phase'] === 'warmup' && hooks['data-round'] === '1') break;
      before = drawn();
      // The human walks in the round, so that she ends it off her spawn too.
      if (!walking && hooks['data-phase'] === 'round') {
        walking = true;
        const key = Object.assign(new Event('keydown', { cancelable: true }), { code: 'KeyD', repeat: false, ctrlKey: false, metaKey: false, altKey: false });
        fake.page.window.dispatchEvent(key);
      }
      if (ticks > 20_000) throw new Error('round 1 never ended');
    }
    expect(offSpawn(before.views, 0)).toBeGreaterThan(1);
    expect(Math.max(...[1, 2, 3].map((id) => offSpawn(before.views, id)))).toBeGreaterThan(1);

    const tick = hooks['data-tick'];
    const atBoundary = drawn();
    expect(clock.alpha).toBeLessThan(0.05);
    frameAt(ticks + 0.5);
    const halfway = drawn();
    expect(clock.alpha).toBeCloseTo(0.5, 1);
    expect(hooks['data-tick']).toBe(tick);
    for (let i = 1; i <= 60; i++) frameAt(ticks + i);
    expect(hooks['data-phase']).toBe('warmup');
    const late = drawn();
    for (let id = 0; id < spawns.length; id++) expect(offSpawn(late.views, id)).toBeCloseTo(0, 6);

    for (const [name, seen] of [['first frame', atBoundary], ['half a step on', halfway]] as const) {
      for (let id = 0; id < spawns.length; id++) {
        expect(seen.views[id]![0], `${name}, champion ${id} x`).toBeCloseTo(late.views[id]![0]!, 6);
        expect(seen.views[id]![1], `${name}, champion ${id} z`).toBeCloseTo(late.views[id]![1]!, 6);
      }
      for (let axis = 0; axis < 3; axis++) {
        expect(seen.camera[axis], `${name}, camera ${axis}`).toBeCloseTo(late.camera[axis]!, 6);
      }
    }
  });
});

describe('the scoreboard of a local match', () => {
  it("changes the enemies' numbers only when a round ends, and ends on the totals of all", { timeout: 60_000 }, async () => {
    const fake = fakePage();
    await startLocal(fake.page, {
      launch: { scene: 'match', champion: 'hargrim', opponent: 'hargrim', difficulty: 'normal', allyDifficulty: 'normal', arena: arena01Json.id, teamSize: 2 },
      arena: parseArenaDef(arena01Json),
      kits: TEST_KITS,
      orb: undefined,
      devLaunch: undefined,
    });
    const hooks = fake.canvas.attributes;
    const cells = (id: number) => {
      const row = fake.dom.rows[id]!;
      return [row.damage, row.healing, row.hitRate];
    };
    const enemyWrites = () => [2, 3].flatMap(cells).reduce((sum, cell) => sum + cell.log.length, 0);
    const allyWrites = () => [0, 1].flatMap(cells).reduce((sum, cell) => sum + cell.log.length, 0);
    let phase = 'warmup';
    let seen = 0;
    let live = 0;
    for (let frames = 0; phase !== 'matchEnd'; frames++) {
      if (frames > 60_000) throw new Error('the match never ended');
      const own = allyWrites();
      fake.nowMs = frames * STEP_MS;
      fake.loop()!(fake.nowMs);
      const now = hooks['data-phase'] ?? phase;
      if (allyWrites() > own && now === 'round') live++;
      if (enemyWrites() !== seen) {
        expect([phase, now], `the enemies' numbers in frame ${frames}`).toEqual(['round', 'roundEnd']);
        seen = enemyWrites();
      }
      phase = now;
    }
    expect(live).toBeGreaterThan(10);
    expect(seen).toBeGreaterThan(0);
    const { damage, hits, attempts } = tallies.at(-1)!.live;
    for (const id of [0, 1, 2, 3]) {
      const [dealt, , rate] = cells(id).map((cell) => cell.log.at(-1));
      expect(dealt ?? 'text=0', `the damage of champion ${id}`).toBe(`text=${Math.round(damage[id]!)}`);
      const percent = attempts[id]! > 0 ? `text=${Math.round((100 * hits[id]!) / attempts[id]!)}%` : undefined;
      expect(rate, `the hit rate of champion ${id}`).toBe(percent);
    }
    expect(damage[2]! + damage[3]!).toBeGreaterThan(0);
  });
});
