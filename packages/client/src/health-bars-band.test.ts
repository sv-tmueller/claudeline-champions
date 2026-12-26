import { createMatch, parseArenaDef, redactFor, type ChampionState, type TeamSight } from '@claudeline/sim';
import type { Sprite, SpriteMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import arena01Json from '../../../data/test-arenas/arena01.json';
import {
  ALLY_BAND_COLOUR,
  ALLY_BAR_COLOUR,
  BAR_HEIGHT,
  BAR_WIDTH,
  BAR_Y,
  ENEMY_BAND_COLOUR,
  createHealthBars,
  type HealthBars,
} from './health-bars';
import type { Pose } from './interpolate';

// The recoverable band (rules.md section 5, #354) is a lighter segment on the world bar, drawn from the end of
// the health to the end of the band, beside the damage already taken (#355). One pooled sprite per champion,
// after the pip rows, built with the bars: `update` only moves it, scales it and flips its `visible`.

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

/** The band sprite of champion `id`: the last `n` children of the group, in id order, after the bars and pips. */
function bandOf(bars: HealthBars, id: number, count = 4): Sprite {
  const children = bars.group.children as Sprite[];
  return children[children.length - count + id] as Sprite;
}

function fillOf(bars: HealthBars, id: number): Sprite {
  return (bars.group.children as Sprite[])[id * 2 + 1] as Sprite;
}

function hex(sprite: Sprite): string {
  return `#${(sprite.material as SpriteMaterial).color.getHexString()}`;
}

/**
 * Sets health and band of champion `id`, the way a fight leaves them, as shares of its maximum
 * (the four champions have 120 to 160), so that the same numbers read for each.
 */
function wound(champions: ChampionState[], id: number, health: number, recoverable: number): ChampionState {
  const champion = champions[id] as ChampionState;
  champion.health = health * champion.maxHealth;
  champion.recoverable = recoverable * champion.maxHealth;
  return champion;
}

describe('health bar band sprites', () => {
  it('makes one band sprite per champion, in a lighter colour of the champion team, from shared materials', () => {
    const champions = four();
    const bars = createHealthBars(champions, 'A', [3, 0, 0, 0]);
    expect((bars.group.children as Sprite[]).length).toBe(8 + 3 + 4);
    expect([0, 1, 2, 3].map((id) => hex(bandOf(bars, id)))).toEqual([
      ALLY_BAND_COLOUR,
      ALLY_BAND_COLOUR,
      ENEMY_BAND_COLOUR,
      ENEMY_BAND_COLOUR,
    ]);
    expect(bandOf(bars, 0).material).toBe(bandOf(bars, 1).material);
    expect(bandOf(bars, 2).material).toBe(bandOf(bars, 3).material);
    expect(ALLY_BAND_COLOUR).not.toBe(ALLY_BAR_COLOUR);
    const flipped = createHealthBars(champions, 'B');
    expect(hex(bandOf(flipped, 0))).toBe(ENEMY_BAND_COLOUR);
    expect(hex(bandOf(flipped, 3))).toBe(ALLY_BAND_COLOUR);
  });

  it('draws the band in the bar pass, over the back and as high as the fill', () => {
    const bars = createHealthBars(four(), 'A');
    const band = bandOf(bars, 0);
    const material = band.material as SpriteMaterial;
    expect(material.transparent).toBe(true);
    expect(material.depthTest).toBe(false);
    expect(band.renderOrder).toBeGreaterThan((bars.group.children[0] as Sprite).renderOrder);
    expect(band.center.y).toBe(0.5);
    expect(band.scale.y).toBeCloseTo(BAR_HEIGHT, 12);
  });

  it('shows no band at zero: the sprite is hidden', () => {
    const champions = four();
    const bars = createHealthBars(champions, 'A');
    wound(champions, 2, 0.6, 0);
    bars.update(champions, poses(champions));
    for (let id = 0; id < 4; id++) expect(bandOf(bars, id).visible, `band ${id}`).toBe(false);
  });

  it('draws a partial band from the end of the health, as wide as the band', () => {
    const champions = four();
    const bars = createHealthBars(champions, 'A');
    const target = wound(champions, 2, 0.6, 0.25);
    bars.update(champions, poses(champions));
    const band = bandOf(bars, 2);
    expect(band.visible).toBe(true);
    expect(band.scale.x).toBeCloseTo(BAR_WIDTH * 0.25, 12);
    // Its left edge is the fill's right edge.
    const fill = fillOf(bars, 2);
    expect(band.position.x).toBeCloseTo(fill.position.x + fill.scale.x, 12);
    expect(band.position.x).toBeCloseTo(target.x - BAR_WIDTH / 2 + BAR_WIDTH * 0.6, 12);
    expect(band.position.y).toBeCloseTo(BAR_Y, 12);
    expect(band.position.z).toBeCloseTo(-target.y, 12);
    expect(band.scale.y).toBeCloseTo(BAR_HEIGHT, 12);
  });

  it('draws a full band, all the damage taken, up to the right edge of the bar', () => {
    const champions = four();
    const bars = createHealthBars(champions, 'A');
    const target = wound(champions, 2, 0.6, 0.4);
    bars.update(champions, poses(champions));
    const band = bandOf(bars, 2);
    expect(band.scale.x).toBeCloseTo(BAR_WIDTH * 0.4, 12);
    expect(band.position.x + band.scale.x).toBeCloseTo(target.x + BAR_WIDTH / 2, 12);
  });

  it('draws the cap of the band, 40 percent of the maximum, as 0.4 of the bar width', () => {
    const champions = four();
    const bars = createHealthBars(champions, 'A');
    const target = wound(champions, 3, 0.25, 0.4);
    bars.update(champions, poses(champions));
    expect(bandOf(bars, 3).scale.x).toBeCloseTo(BAR_WIDTH * 0.4, 12);
    expect(bandOf(bars, 3).position.x).toBeCloseTo(target.x - BAR_WIDTH / 2 + BAR_WIDTH * 0.25, 12);
  });

  it('empties as the band drains and hides again at zero', () => {
    const champions = four();
    const bars = createHealthBars(champions, 'A');
    wound(champions, 2, 0.4, 0.4);
    bars.update(champions, poses(champions));
    const widths: number[] = [];
    for (const [health, band] of [
      [0.55, 0.25],
      [0.8, 0],
    ] as const) {
      wound(champions, 2, health, band);
      bars.update(champions, poses(champions));
      widths.push(bandOf(bars, 2).visible ? bandOf(bars, 2).scale.x : 0);
    }
    expect(widths[0]).toBeCloseTo(BAR_WIDTH * 0.25, 12);
    expect(widths[1]).toBe(0);
    expect(bandOf(bars, 2).visible).toBe(false);
  });

  it('never draws past the right edge of the bar, whatever the band holds', () => {
    const champions = four();
    const bars = createHealthBars(champions, 'A');
    const target = wound(champions, 2, 0.9, 0.8);
    bars.update(champions, poses(champions));
    const band = bandOf(bars, 2);
    expect(band.position.x + band.scale.x).toBeLessThanOrEqual(target.x + BAR_WIDTH / 2 + 1e-9);
    // A bad value draws nothing and breaks nothing.
    wound(champions, 2, 0.6, -0.1);
    bars.update(champions, poses(champions));
    expect(bandOf(bars, 2).visible).toBe(false);
    wound(champions, 2, 0.6, Number.NaN);
    bars.update(champions, poses(champions));
    expect(bandOf(bars, 2).visible).toBe(false);
  });

  it('follows the bar when the champion moves', () => {
    const champions = four();
    const bars = createHealthBars(champions, 'A');
    wound(champions, 2, 0.6, 0.25);
    const moved = poses(champions);
    moved[2] = { x: 10, y: 5, facing: 0 };
    bars.update(champions, moved);
    expect(bandOf(bars, 2).position.x).toBeCloseTo(10 - BAR_WIDTH / 2 + BAR_WIDTH * 0.6, 12);
    expect(bandOf(bars, 2).position.z).toBeCloseTo(-5, 12);
  });

  it('hides the band of a dead champion and of one the fog hides, and draws it again when seen', () => {
    const champions = four();
    const bars = createHealthBars(champions, 'A');
    wound(champions, 2, 0.6, 0.25);
    wound(champions, 3, 0.6, 0.25);
    bars.update(champions, poses(champions), Uint8Array.of(1, 1, 0, 1));
    expect(bandOf(bars, 2).visible).toBe(false);
    expect(bandOf(bars, 3).visible).toBe(true);
    bars.update(champions, poses(champions), Uint8Array.of(1, 1, 1, 1));
    expect(bandOf(bars, 2).visible).toBe(true);
    (champions[3] as ChampionState).alive = false;
    (champions[3] as ChampionState).health = 0;
    bars.update(champions, poses(champions), Uint8Array.of(1, 1, 1, 1));
    expect(bandOf(bars, 3).visible).toBe(false);
  });

  it('draws nothing for a champion the server redacted: its band is 0 with its health', () => {
    const state = createMatch(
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
    );
    wound(state.champions, 2, 0.6, 0.25);
    const sight: TeamSight = {
      fog: true,
      champions: Uint8Array.of(1, 1, 0, 1),
      projectiles: new Uint8Array(0),
      areas: new Uint8Array(0),
    };
    const seen = redactFor(state, 'A', sight).champions;
    expect((seen[2] as ChampionState).recoverable).toBe(0);
    const bars = createHealthBars(seen, 'A');
    // With the sight record, and without it: the bar of the unseen champion shows no band either way.
    bars.update(seen, poses(seen), Uint8Array.of(1, 1, 0, 1));
    expect(bandOf(bars, 2).visible).toBe(false);
    bars.update(seen, poses(seen));
    expect(bandOf(bars, 2).visible).toBe(false);
  });

  it('shows the band again from the whole state when the champion comes back into sight', () => {
    const champions = four();
    const bars = createHealthBars(champions, 'A');
    const unseen = four();
    bars.update(unseen, poses(unseen), Uint8Array.of(1, 1, 0, 1));
    expect(bandOf(bars, 2).visible).toBe(false);
    wound(champions, 2, 0.6, 0.25);
    bars.update(champions, poses(champions), Uint8Array.of(1, 1, 1, 1));
    expect(bandOf(bars, 2).visible).toBe(true);
    expect(bandOf(bars, 2).scale.x).toBeCloseTo(BAR_WIDTH * 0.25, 12);
  });

  it('adds no sprite and no material in an update', () => {
    const champions = four();
    const bars = createHealthBars(champions, 'A');
    const before = (bars.group.children as Sprite[]).map((sprite) => sprite.material);
    for (let step = 0; step < 6; step++) {
      wound(champions, 2, 0.9 - step * 0.05, step * 0.05);
      bars.update(champions, poses(champions));
    }
    const after = (bars.group.children as Sprite[]).map((sprite) => sprite.material);
    expect(after).toEqual(before);
    expect(bars.group.children).toHaveLength(8 + 4);
  });
});
