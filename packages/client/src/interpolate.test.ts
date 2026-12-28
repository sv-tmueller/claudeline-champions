import { Button, createMatch, parseArenaDef, step, type GameState, type PlayerInput, type SimEvent, type Slot } from '@claudeline/sim';
import { describe, expect, it, vi } from 'vitest';
import { Object3D } from 'three';
import arena01Json from '../../../data/test-arenas/arena01.json';
import { routeEvents, type FeedbackHandlers } from './feedback';
import { Fog, showChampions } from './fog';
import { capturePoses, createPoses, interpolatePoses, lerpAngle, placeChampion, spawnCount, type Pose } from './interpolate';
import { BRIMWICK_KIT, HARGRIM_KIT, QUILLON_KIT, SKERROW_KIT } from './test-kits';

const DEG = Math.PI / 180;

function champion(x: number, y: number, facing: number): Pose {
  return { x, y, facing };
}

/** Compares two angles on the circle. */
function expectSameAngle(actual: number, expected: number): void {
  expect(Math.cos(actual)).toBeCloseTo(Math.cos(expected), 9);
  expect(Math.sin(actual)).toBeCloseTo(Math.sin(expected), 9);
}

describe('lerpAngle', () => {
  it('goes from 170 to -170 degrees through 180, not through 0', () => {
    const mid = lerpAngle(170 * DEG, -170 * DEG, 0.5);
    expect(Math.cos(mid)).toBeCloseTo(-1, 9);
    expect(Math.abs(Math.sin(mid))).toBeLessThan(1e-9);
  });

  it('goes from -170 to 170 degrees through 180 as well', () => {
    const mid = lerpAngle(-170 * DEG, 170 * DEG, 0.5);
    expect(Math.cos(mid)).toBeCloseTo(-1, 9);
  });

  it('puts a quarter of the 20 degree arc at 175 degrees', () => {
    expectSameAngle(lerpAngle(170 * DEG, -170 * DEG, 0.25), 175 * DEG);
  });

  it('goes from 0 to pi/2 through pi/4', () => {
    expect(lerpAngle(0, Math.PI / 2, 0.5)).toBeCloseTo(Math.PI / 4, 12);
  });

  it('returns the start at 0 and the end modulo 2 pi at 1', () => {
    expect(lerpAngle(3, -3, 0)).toBe(3);
    expectSameAngle(lerpAngle(3, -3, 1), -3);
    expect(lerpAngle(1, 1, 0.7)).toBeCloseTo(1, 12);
  });
});

describe('capturePoses', () => {
  it('copies the champion positions and facings', () => {
    const poses = createPoses(2);
    capturePoses([champion(1, 2, 0.5), champion(3, 4, -1)], poses);
    expect(poses).toEqual([champion(1, 2, 0.5), champion(3, 4, -1)]);
  });

  it('is unaffected by later champion changes and reuses its objects', () => {
    const poses = createPoses(1);
    const pose = poses[0];
    const champions = [champion(1, 2, 0.5)];
    capturePoses(champions, poses);
    champions[0] = champion(9, 9, 9);
    expect(poses[0]).toEqual(champion(1, 2, 0.5));
    capturePoses(champions, poses);
    expect(poses[0]).toBe(pose);
    expect(poses[0]).toEqual(champion(9, 9, 9));
  });

  it('keeps champion fields that are not poses out of the buffer', () => {
    const poses = createPoses(1);
    const withHealth = { ...champion(1, 2, 0.5), health: 7 };
    capturePoses([withHealth], poses);
    expect(Object.keys(poses[0] ?? {}).sort()).toEqual(['facing', 'x', 'y']);
  });
});

describe('spawnCount', () => {
  it('goes up once a countdown and not again as its round starts', () => {
    const phases = [
      ['warmup', 0],
      ['round', 1],
      ['roundEnd', 1],
      ['warmup', 1],
      ['round', 2],
      ['roundEnd', 2],
      ['matchEnd', 2],
    ] as const;
    expect(phases.map(([phase, round]) => spawnCount({ phase, round }))).toEqual([1, 1, 1, 2, 2, 2, 2]);
    expect(spawnCount(undefined)).toBe(0);
  });
});

describe('interpolatePoses', () => {
  const previous = [champion(0, 0, 0), champion(10, -4, 170 * DEG)];
  const current = [champion(2, 6, Math.PI / 2), champion(12, -8, -170 * DEG)];

  it('equals the previous pose at alpha 0', () => {
    const out = createPoses(2);
    interpolatePoses(previous, current, { alpha: 0 }, out);
    expect(out[0]).toEqual(previous[0]);
    expect(out[1]).toEqual(previous[1]);
  });

  it('is halfway at alpha 0.5, with facing along the shortest arc', () => {
    const out = createPoses(2);
    interpolatePoses(previous, current, { alpha: 0.5 }, out);
    expect(out[0]?.x).toBeCloseTo(1, 12);
    expect(out[0]?.y).toBeCloseTo(3, 12);
    expect(out[0]?.facing).toBeCloseTo(Math.PI / 4, 12);
    expect(out[1]?.x).toBeCloseTo(11, 12);
    expect(out[1]?.y).toBeCloseTo(-6, 12);
    expect(Math.cos(out[1]?.facing ?? 0)).toBeCloseTo(-1, 9);
  });

  it('equals the current pose at alpha 1, facing modulo 2 pi', () => {
    const out = createPoses(2);
    interpolatePoses(previous, current, { alpha: 1 }, out);
    for (const [i, pose] of out.entries()) {
      expect(pose.x).toBeCloseTo(current[i]?.x ?? NaN, 12);
      expect(pose.y).toBeCloseTo(current[i]?.y ?? NaN, 12);
      expectSameAngle(pose.facing, current[i]?.facing ?? NaN);
    }
  });

  it('writes into the given buffer without replacing its objects', () => {
    const out = createPoses(2);
    const first = out[0];
    interpolatePoses(previous, current, { alpha: 0.5 }, out);
    expect(out[0]).toBe(first);
  });
});

describe('placeChampion', () => {
  const poses: Pose[] = [
    champion(0, 0, 0),
    champion(3.25, -7.5, 1),
    champion(-12, 2, -2.5),
    champion(14.5, 0.25, Math.PI),
    // Facing is not wrapped: a lerp can leave (-pi, pi].
    champion(1, 1, 3.5 * Math.PI),
  ];

  it.each(poses)('puts the view where set and the rotation.y setter would, for pose %#', (pose) => {
    const placed = new Object3D();
    placeChampion(placed, pose);
    const expected = new Object3D();
    expected.position.set(pose.x, 0, -pose.y);
    expected.rotation.y = pose.facing;
    // Object.is per component: -0 and 0 differ, and so would a different axis order.
    const same = (a: number[], b: number[]): boolean[] => a.map((v, i) => Object.is(v, b[i]));
    expect(same(placed.position.toArray(), expected.position.toArray())).toEqual([true, true, true]);
    expect(same(placed.quaternion.toArray(), expected.quaternion.toArray())).toEqual([true, true, true, true]);
    expect(placed.rotation.toArray()).toEqual(expected.rotation.toArray());
  });

  it('turns about the vertical axis only, whatever the view had', () => {
    const view = new Object3D();
    view.rotation.set(0.3, 0.4, 0.5);
    placeChampion(view, champion(0, 0, 1));
    expect([view.rotation.x, view.rotation.z]).toEqual([0, 0]);
    expect(view.rotation.y).toBe(1);
  });

  it('does not call the position set or the rotation setter, which take raw doubles', () => {
    const view = new Object3D();
    const set = vi.spyOn(view.position, 'set');
    const setY = vi.spyOn(view.rotation, 'y', 'set');
    placeChampion(view, champion(1, 2, 3));
    expect(set).not.toHaveBeenCalled();
    expect(setY).not.toHaveBeenCalled();
  });
});

describe('a teleport of an offline match', () => {
  const arena = parseArenaDef(arena01Json);
  const ALPHAS = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1 - Number.EPSILON, 1];
  type Point = readonly [number, number];

  /** Champion 0 is the caster; the others stand far off unless a test moves them. */
  function match(caster: string, at: Point = [-4, 3], roundsToWin?: number): GameState {
    const ids = [caster, 'hargrim', 'hargrim', 'skerrow'];
    const state = createMatch(
      { teamSize: 2, players: ids.map((championId, i) => ({ championId, team: i < 2 ? 'A' : 'B' })), roundsToWin },
      arena,
      1,
      [QUILLON_KIT, HARGRIM_KIT, SKERROW_KIT, BRIMWICK_KIT],
    );
    place(state, 0, at);
    return state;
  }

  function place(state: GameState, id: number, [x, y]: Point): void {
    const champion = state.champions[id]!;
    champion.x = x;
    champion.y = y;
  }

  const cast = (slot: Slot, [x, y]: Point): PlayerInput => ({
    moveX: 0,
    moveY: 0,
    aimX: Math.round(x * 100),
    aimY: Math.round(y * 100),
    buttons: Button[slot],
  });

  const nobody = new Proxy({}, { get: () => () => undefined }) as FeedbackHandlers;

  /** One tick as the offline loop plays it. */
  function tick(state: GameState, inputs: (PlayerInput | undefined)[], previous: Pose[], fog?: Fog): void {
    capturePoses(state.champions, previous);
    step(state, inputs);
    fog?.update(state);
    routeEvents(state, nobody, fog, previous);
  }

  function teleportOf(state: GameState, id: number): Extract<SimEvent, { type: 'teleport' }> {
    const event = state.events.find((e) => e.type === 'teleport' && e.championId === id);
    if (event?.type !== 'teleport') throw new Error(`champion ${id} did not teleport`);
    return event;
  }

  function drawnAt(state: GameState, previous: Pose[], alpha: number, id = 0): Pose {
    const out = createPoses(state.champions.length);
    interpolatePoses(previous, state.champions, { alpha }, out);
    return out[id]!;
  }

  const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

  /** At every alpha the drawn place lies between the resolved destination and the place after the tick. */
  function expectFromDestination(state: GameState, previous: Pose[]): void {
    const event = teleportOf(state, 0);
    const to = { x: event.toX, y: event.toY };
    const after = state.champions[0]!;
    for (const alpha of ALPHAS) {
      const drawn = drawnAt(state, previous, alpha);
      expect(distance(drawn, to) + distance(drawn, after), `alpha ${alpha}`).toBeCloseTo(distance(to, after), 9);
    }
  }

  const CASTS = [
    { name: "Quillon's Skip", id: 'quillon', slot: 'SPACE', windup: 0 },
    { name: "Skerrow's Vanishing Step", id: 'skerrow', slot: 'R', windup: 0 },
    { name: "Skerrow's Reaper's Dance", id: 'skerrow', slot: 'F', windup: 18 },
    { name: "Brimwick's Flare Step", id: 'brimwick', slot: 'SPACE', windup: 0 },
  ] as const;

  /** Presses the cast and plays up to and with the tick that teleports. */
  function castTeleport(state: GameState, slot: Slot, windup: number, aim: Point, previous: Pose[]): void {
    state.champions[0]!.energy = 100;
    tick(state, [cast(slot, aim)], previous);
    for (let i = 0; i < windup; i++) tick(state, [], previous);
  }

  it.each(CASTS)('draws $name at its destination from its own tick on', ({ id, slot, windup }) => {
    const state = match(id);
    const previous = createPoses(4);
    castTeleport(state, slot, windup, [0, 3], previous);
    const event = teleportOf(state, 0);
    expect(event.blocked).toBe(false);
    expect(Math.hypot(event.toX - event.fromX, event.toY - event.fromY), 'she went').toBeGreaterThan(3);
    expectFromDestination(state, previous);
    expect(previous[0]!.facing, 'the facing stays').toBe(Math.atan2(0, 1));
  });

  it.each([
    { into: 'a body', id: 'skerrow', from: [-4, 3], aim: [0, 3], body: [0, 3] },
    { into: 'a low wall', id: 'skerrow', from: [-6, 2], aim: [-6, 4.8], body: undefined },
  ] as const)('draws a teleport into $into at the place it was pushed to', ({ id, from, aim, body }) => {
    const state = match(id, from);
    if (body) place(state, 2, body);
    const previous = createPoses(4);
    castTeleport(state, 'R', 0, aim, previous);
    const event = teleportOf(state, 0);
    expect(event.blocked).toBe(false);
    expect(Math.hypot(event.toX - aim[0], event.toY - aim[1]), 'pushed out').toBeGreaterThan(0.3);
    expect(previous[0]).toMatchObject({ x: event.toX, y: event.toY });
    expectFromDestination(state, previous);
  });

  it('leaves a blocked teleport and the walk of its tick alone', () => {
    // Across the pillar in the middle.
    const state = match('quillon', [-2.5, 0]);
    const previous = createPoses(4);
    const before = createPoses(4);
    capturePoses(state.champions, before);
    tick(state, [{ ...cast('SPACE', [2.5, 0]), moveY: 1 }], previous);
    expect(teleportOf(state, 0).blocked).toBe(true);
    expect(previous).toEqual(before);
    expect(drawnAt(state, previous, 0.5).y).toBeCloseTo((state.champions[0]!.y + 0) / 2, 9);
    // The sim's blocked event carries the start, so only a made-up one shows that it is not read.
    state.events = [{ type: 'teleport', championId: 0, fromX: 0, fromY: 0, toX: 9, toY: 9, blocked: true }];
    routeEvents(state, nobody, undefined, previous);
    expect(previous).toEqual(before);
  });

  it("interpolates others that walk, dash and are knocked back in the tick of one's teleport as before", () => {
    const state = match('quillon');
    place(state, 1, [-4, -3]);
    place(state, 2, [4, -3]);
    place(state, 3, [4, 3]);
    knockBack(state, 2);
    const previous = createPoses(4);
    const before = createPoses(4);
    capturePoses(state.champions, before);
    // Champion 1 walks, champion 3 starts her dash.
    tick(state, [cast('SPACE', [0, 3]), { ...cast('M1', [0, -3]), moveX: 1, buttons: 0 }, undefined, cast('SPACE', [4, 8])], previous);
    teleportOf(state, 0);
    expect(previous.slice(1)).toEqual(before.slice(1));
    for (const id of [1, 2, 3]) {
      expect(distance(state.champions[id]!, before[id]!), `champion ${id} moved`).toBeGreaterThan(0.05);
    }
  });

  function knockBack(state: GameState, id: number): void {
    state.champions[id]!.statuses.push({
      type: 'knockback',
      dirX: 0,
      dirY: -1,
      distance: 2,
      totalTicks: 10,
      remainingTicks: 10,
      sourceId: 3,
      slot: null,
      castId: null,
    } as GameState['champions'][number]['statuses'][number]);
  }

  it("draws a knockback in the tick of one's own teleport from the destination on", () => {
    const state = match('quillon');
    knockBack(state, 0);
    const previous = createPoses(4);
    tick(state, [cast('SPACE', [0, 3])], previous);
    const event = teleportOf(state, 0);
    expect(distance(state.champions[0]!, { x: event.toX, y: event.toY }), 'pushed on').toBeGreaterThan(0.1);
    expectFromDestination(state, previous);
  });

  it('never draws an enemy that teleports out of sight on the way there', () => {
    // The fog applies in a round alone, so this one has a match flow, past its warmup.
    const state = match('quillon', [-6, 0], 2);
    state.match!.phase = 'round';
    place(state, 1, [-6, -0.5]);
    place(state, 2, [12, -8]);
    place(state, 3, [3, 3]);
    const fog = new Fog('A', true);
    const views = state.champions.map(() => ({ visible: true }));
    const previous = createPoses(4);
    tick(state, [], previous, fog);
    expect(state.champions[3]!.championId).toBe('skerrow');
    showChampions(views, fog.championMarks());
    expect(views[3]!.visible, 'seen before').toBe(true);
    // Behind the pillar in the middle.
    tick(state, [undefined, undefined, undefined, cast('R', [3, 0])], previous, fog);
    showChampions(views, fog.championMarks());
    const { toX, toY } = teleportOf(state, 3);
    expect(views[3]!.visible, 'gone').toBe(false);
    for (const alpha of ALPHAS) expect(drawnAt(state, previous, alpha, 3)).toMatchObject({ x: toX, y: toY });
  });

  it('keeps the drawn place over two steps in one frame', () => {
    // The teleport in the first of the two, then in the second.
    const first = match('quillon');
    const previous = createPoses(4);
    tick(first, [cast('SPACE', [0, 3])], previous);
    const { toX, toY } = teleportOf(first, 0);
    tick(first, [], previous);
    for (const alpha of ALPHAS) expect(drawnAt(first, previous, alpha)).toMatchObject({ x: toX, y: toY });

    const second = match('quillon');
    tick(second, [], previous);
    tick(second, [cast('SPACE', [0, 3])], previous);
    expectFromDestination(second, previous);
  });
});
