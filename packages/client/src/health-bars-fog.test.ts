import { createMatch, parseArenaDef, type ChampionState } from '@claudeline/sim';
import type { Sprite } from 'three';
import { describe, expect, it } from 'vitest';
import arena01Json from '../../../data/test-arenas/arena01.json';
import { createHealthBars, type HealthBars } from './health-bars';
import type { Pose } from './interpolate';

// The fog hides an enemy's bar and pips with the champion (fog of war F3): `update` takes the marks of the
// sight record, one per champion by id, and a champion is drawn when its mark is 1. Without marks every bar
// that is alive shows. A hidden bar reads like a dead one (percent -1, the hook's 'x').

function four(): ChampionState[] {
  return createMatch(
    {
      teamSize: 2,
      players: [
        { championId: 'hargrim', team: 'A' },
        { championId: 'quillon', team: 'A' },
        { championId: 'lumeth', team: 'B' },
        { championId: 'skerrow', team: 'B' },
      ],
    },
    parseArenaDef(arena01Json),
    1,
  ).champions;
}

function poses(champions: readonly ChampionState[]): Pose[] {
  return champions.map((c) => ({ x: c.x, y: c.y, facing: 0 }));
}

function sprites(bars: HealthBars): Sprite[] {
  return bars.group.children as Sprite[];
}

/** The back and the fill of champion `id`. */
function barOf(bars: HealthBars, id: number): Sprite[] {
  return [sprites(bars)[id * 2] as Sprite, sprites(bars)[id * 2 + 1] as Sprite];
}

describe('health bars under fog', () => {
  it('hides the bar of a champion whose mark is 0, and reads it as -1 like a dead one', () => {
    const champions = four();
    const bars = createHealthBars(champions, 'A');
    bars.update(champions, poses(champions), Uint8Array.of(1, 1, 0, 1));
    expect(barOf(bars, 2).map((sprite) => sprite.visible)).toEqual([false, false]);
    expect(bars.percent(2)).toBe(-1);
    for (const id of [0, 1, 3]) expect(barOf(bars, id).map((sprite) => sprite.visible), `bar ${id}`).toEqual([true, true]);
    expect(bars.percent(3)).toBe(100);
  });

  it('shows the bar again, with its percent, the update its mark turns to 1', () => {
    const champions = four();
    const bars = createHealthBars(champions, 'A');
    bars.update(champions, poses(champions), Uint8Array.of(1, 1, 0, 1));
    const changed = bars.update(champions, poses(champions), Uint8Array.of(1, 1, 1, 1));
    expect(changed).toBe(true);
    expect(bars.changed(2)).toBe(true);
    expect(bars.percent(2)).toBe(100);
    expect(barOf(bars, 2).map((sprite) => sprite.visible)).toEqual([true, true]);
  });

  it('shows every living bar when there are no marks, the fog being off', () => {
    const champions = four();
    const bars = createHealthBars(champions, 'A');
    bars.update(champions, poses(champions));
    for (let id = 0; id < 4; id++) expect(bars.percent(id)).toBe(100);
  });

  it('hides the pip row of a hidden champion and shows it again with the count', () => {
    const champions = four();
    (champions[2] as ChampionState).counter = { count: 2, lastHitTick: 0 };
    const bars = createHealthBars(champions, 'A', [0, 0, 3, 0]);
    const pips = sprites(bars).slice(8, 11);
    expect(pips).toHaveLength(3);
    bars.update(champions, poses(champions), Uint8Array.of(1, 1, 0, 1));
    expect(pips.map((pip) => pip.visible)).toEqual([false, false, false]);
    expect(bars.counterCount(2)).toBe(-1);
    bars.update(champions, poses(champions), Uint8Array.of(1, 1, 1, 1));
    expect(pips.map((pip) => pip.visible)).toEqual([true, true, true]);
    expect(bars.counterCount(2)).toBe(2);
  });

  it('writes a sprite visibility only when it changes, so a steady frame writes none', () => {
    const champions = four();
    const bars = createHealthBars(champions, 'A');
    let writes = 0;
    for (const sprite of sprites(bars)) {
      let value = sprite.visible;
      Object.defineProperty(sprite, 'visible', {
        get: () => value,
        set: (next: boolean) => {
          writes += 1;
          value = next;
        },
      });
    }
    const marks = Uint8Array.of(1, 1, 0, 1);
    bars.update(champions, poses(champions), marks);
    const first = writes;
    for (let i = 0; i < 5; i++) bars.update(champions, poses(champions), marks);
    expect(writes - first, 'five steady updates').toBe(0);
    bars.update(champions, poses(champions), Uint8Array.of(1, 1, 1, 1));
    expect(writes - first, 'one bar shown: its back and its fill').toBe(2);
  });
});
