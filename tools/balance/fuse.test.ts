import { describe, expect, it } from 'vitest';
import { Button, createMatch, step } from '@claudeline/sim';
import type { ArenaDef, ChampionState, GameState, MatchConfig, PlayerInput } from '@claudeline/sim';
import { loadInputs } from './inputs.ts';
import {
  MOVING_FROM,
  STATIONARY_BELOW,
  createFuseWatch,
  playFuseMatch,
  renderFuse,
  speedClass,
  summarizeFuse,
} from './fuse.ts';
import type { FuseCast } from './fuse.ts';

const DATA = loadInputs(new URL('../../', import.meta.url), 'test');
const ARENA01 = DATA.arenas.find((a) => a.id === 'arena01') as ArenaDef;
const OPEN: ArenaDef = { ...ARENA01, id: 'open', obstacles: [] };

/**
 * Ysmeer (champion 0) and one Hargrim (champion 2) at `enemyX`, on an open arena, the two other
 * champions dead; `alsoAlive` keeps one of them alive, where it stands (the second enemy is 3).
 */
function scene(enemyX: number, alsoAlive: readonly number[] = []): GameState {
  const config: MatchConfig = {
    teamSize: 2,
    players: [
      { championId: 'ysmeer', team: 'A' },
      { championId: 'hargrim', team: 'A' },
      { championId: 'hargrim', team: 'B' },
      { championId: 'hargrim', team: 'B' },
    ],
  };
  const state = createMatch(config, OPEN, 1, DATA.kits);
  for (const id of [1, 3].filter((i) => !alsoAlive.includes(i))) (state.champions[id] as ChampionState).alive = false;
  const me = state.champions[0] as ChampionState;
  const enemy = state.champions[2] as ChampionState;
  me.x = -6;
  me.y = 0;
  enemy.x = enemyX;
  enemy.y = 0;
  return state;
}

type Walk = -1 | 0 | 1;

/**
 * Ysmeer presses `button` on the first tick and aims at the enemy on every tick; the enemy walks
 * along x by `walk` (-1, 0 or 1, or a function of the tick); `before` runs before each tick's step.
 */
function cast(
  state: GameState,
  button: number,
  walk: Walk | ((tick: number) => Walk),
  ticks: number,
  before?: (state: GameState, tick: number) => void,
): FuseCast[] {
  const watch = createFuseWatch();
  for (let t = 0; t < ticks; t++) {
    before?.(state, t);
    const enemy = state.champions[2] as ChampionState;
    const press: PlayerInput = {
      moveX: 0,
      moveY: 0,
      aimX: Math.round(enemy.x * 100),
      aimY: Math.round(enemy.y * 100),
      buttons: t === 0 ? button : 0,
    };
    const walker: PlayerInput = { moveX: typeof walk === 'function' ? walk(t) : walk, moveY: 0, aimX: 0, aimY: 0, buttons: 0 };
    const idle: PlayerInput = { moveX: 0, moveY: 0, aimX: 0, aimY: 0, buttons: 0 };
    step(state, [press, idle, walker, idle]);
    watch.observe(state);
  }
  return watch.casts;
}

describe('the fuse watch, on a scene of the sim', () => {
  it('records a Falling Star that lands on a standing target as a hit at the centre', () => {
    const casts = cast(scene(3), Button.M2, 0, 120);
    expect(casts).toHaveLength(1);
    const c = casts[0] as FuseCast;
    expect([c.slot, c.ex, c.damage, c.fuse]).toEqual(['M2', false, 20, 45]);
    expect(c.landTick - c.fireTick).toBe(45);
    expect(c.hit).toBe(true);
    expect(c.hitAny).toBe(true);
    expect(c.speed).toBe(0);
    expect(c.distance).toBeLessThan(0.01);
    expect(c.leadHit).toBe(true);
  });

  it('records a Falling Star at a target walking across the fuse at full speed as a miss that a straight lead would have hit', () => {
    const casts = cast(scene(3), Button.M2, -1, 160);
    expect(casts).toHaveLength(1);
    const c = casts[0] as FuseCast;
    // Walking toward her from tick 0, the aim follows it through the windup of 24 ticks and the 45 of
    // the fuse then carry it 4.1 m past the centre, beyond the 2.5 m of the radius and the champion.
    expect(c.speed).toBeGreaterThan(5);
    expect(speedClass(c.speed)).toBe('moving');
    expect(c.hit).toBe(false);
    expect(c.hitAny).toBe(false);
    expect(c.distance).toBeGreaterThan(4);
    expect(c.leadHit).toBe(true);
    expect(c.leadError).toBeLessThan(2.5);
  });

  it('records a pulse that kills its target as a hit on a target that was alive', () => {
    const state = scene(3);
    (state.champions[2] as ChampionState).health = 15;
    const casts = cast(state, Button.M2, 0, 120);
    expect(casts).toHaveLength(1);
    const c = casts[0] as FuseCast;
    expect((state.champions[2] as ChampionState).alive).toBe(false);
    expect(c.hit).toBe(true);
    expect(c.targetAlive).toBe(true);
    expect(summarizeFuse(casts, 20).dead).toBe(0);
  });

  it('records a target that died in the fuse, before the pulse, as dead and not as a hit', () => {
    const state = scene(3);
    const casts = cast(state, Button.M2, 0, 120, (s, tick) => {
      if (tick === 40) (s.champions[2] as ChampionState).alive = false;
    });
    expect(casts).toHaveLength(1);
    const c = casts[0] as FuseCast;
    expect(c.hit).toBe(false);
    expect(c.hitAny).toBe(false);
    expect(c.targetAlive).toBe(false);
    expect(summarizeFuse(casts, 0).dead).toBe(1);
  });

  it('records a miss of the target as a miss while a second enemy stays in the area and takes the hit', () => {
    const state = scene(3, [3]);
    const other = state.champions[3] as ChampionState;
    other.x = 1;
    other.y = 1.5;
    const casts = cast(state, Button.M2, -1, 160);
    expect(casts).toHaveLength(1);
    const c = casts[0] as FuseCast;
    // The target is the enemy nearest to the centre at the spawn, the walker, and it walks out.
    expect(c.targetId).toBe(2);
    expect(c.hit).toBe(false);
    expect(c.hitAny).toBe(true);
    expect(c.distance).toBeGreaterThan(4);
    expect(other.health).toBeLessThan(other.maxHealth);
  });

  it('reads the speed of a target that starts to walk 6 ticks before the cast fires over the 10 ticks, not over its whole walk', () => {
    const probe = cast(scene(3), Button.M2, 0, 120);
    const fired = (probe[0] as FuseCast).fireTick;
    const casts = cast(scene(3), Button.M2, (t) => (t >= fired - 6 ? -1 : 0), 160);
    expect(casts).toHaveLength(1);
    const c = casts[0] as FuseCast;
    expect(c.fireTick).toBe(fired);
    // 6 of the 10 ticks at the walking speed of 5.5 m/s.
    expect(c.speed).toBeCloseTo(3.3, 5);
    expect(speedClass(c.speed)).toBe('moving');
  });

  it('does not count a walk that ended before the 10 ticks of the lookback', () => {
    const probe = cast(scene(3), Button.M2, 0, 120);
    const fired = (probe[0] as FuseCast).fireTick;
    const casts = cast(scene(3), Button.M2, (t) => (t < fired - 10 ? -1 : 0), 160);
    expect(casts).toHaveLength(1);
    const c = casts[0] as FuseCast;
    expect(c.speed).toBe(0);
    expect(speedClass(c.speed)).toBe('stationary');
  });

  it('reads Supernova from the F cast, with its damage of 55 and its fuse of 90', () => {
    const state = scene(3);
    (state.champions[0] as ChampionState).energy = 100;
    const casts = cast(state, Button.F, 0, 160);
    expect(casts).toHaveLength(1);
    const c = casts[0] as FuseCast;
    expect([c.slot, c.ex, c.damage, c.fuse]).toEqual(['F', false, 55, 90]);
    expect(c.hit).toBe(true);
  });

  it('counts an area still armed when the watch is read as unresolved, and not as a cast', () => {
    const state = scene(3);
    const watch = createFuseWatch();
    for (let t = 0; t < 40; t++) {
      const press: PlayerInput = { moveX: 0, moveY: 0, aimX: 300, aimY: 0, buttons: t === 0 ? Button.M2 : 0 };
      const idle: PlayerInput = { moveX: 0, moveY: 0, aimX: 0, aimY: 0, buttons: 0 };
      step(state, [press, idle, idle, idle]);
      watch.observe(state);
    }
    expect(watch.casts).toHaveLength(0);
    expect(watch.unresolved()).toBe(1);
  });

  it('counts the damage a champion dealt to the other team', () => {
    const state = scene(3);
    const watch = createFuseWatch();
    for (let t = 0; t < 120; t++) {
      const press: PlayerInput = { moveX: 0, moveY: 0, aimX: 300, aimY: 0, buttons: t === 0 ? Button.M2 : 0 };
      const idle: PlayerInput = { moveX: 0, moveY: 0, aimX: 0, aimY: 0, buttons: 0 };
      step(state, [press, idle, idle, idle]);
      watch.observe(state);
    }
    expect(watch.damageDealt.get(0)).toBe(20);
    expect(watch.damageDealt.get(2)).toBeUndefined();
  });
});

describe('the speed classes', () => {
  it('splits at the two thresholds, the upper one inclusive', () => {
    expect(STATIONARY_BELOW).toBe(0.5);
    expect(MOVING_FROM).toBe(2.75);
    expect(speedClass(0)).toBe('stationary');
    expect(speedClass(0.49)).toBe('stationary');
    expect(speedClass(0.5)).toBe('slow');
    expect(speedClass(2.74)).toBe('slow');
    expect(speedClass(2.75)).toBe('moving');
    expect(speedClass(5.5)).toBe('moving');
  });
});

function made(over: Partial<FuseCast>): FuseCast {
  return {
    championId: 0,
    slot: 'M2',
    ex: false,
    fireTick: 100,
    landTick: 145,
    fuse: 45,
    targetId: 2,
    speed: 5.5,
    hit: false,
    hitAny: false,
    distance: 4,
    moved: 4,
    leadHit: true,
    leadError: 0.5,
    targetAlive: true,
    damage: 20,
    ...over,
  };
}

describe('summarizeFuse', () => {
  const casts = [
    made({ hit: true, speed: 5.5 }),
    made({ hit: false, speed: 5.5 }),
    made({ hit: false, speed: 5.5, leadHit: false }),
    made({ hit: true, speed: 0 }),
    made({ hit: true, speed: 0 }),
    made({ slot: 'F', damage: 55, fuse: 90, speed: 5.5 }),
    made({ hit: false, speed: 5.5, targetAlive: false }),
  ];

  it('counts hits, misses and lead hits per ability and speed class, and leaves a dead target out', () => {
    const summary = summarizeFuse(casts, 1000);
    const star = summary.rows.find((r) => r.label === 'Falling Star' && r.speed === 'moving');
    expect(star).toMatchObject({ n: 3, hits: 1, leadHits: 2, lost: 40 });
    const still = summary.rows.find((r) => r.label === 'Falling Star' && r.speed === 'stationary');
    expect(still).toMatchObject({ n: 2, hits: 2, lost: 0 });
    const nova = summary.rows.find((r) => r.label === 'Supernova' && r.speed === 'moving');
    expect(nova).toMatchObject({ n: 1, hits: 0, lost: 55 });
    expect(summary.dead).toBe(1);
  });

  it('gives the share of damage lost and what a straight lead could give back at the stationary rate', () => {
    const summary = summarizeFuse(casts, 1000);
    // 95 damage missed on moving targets, over 1000 dealt plus the 95.
    expect(summary.lostMoving).toBe(95);
    expect(summary.lostShare).toBeCloseTo(95 / 1095, 10);
    // The moving Falling Stars hit 1 of 3 and the standing ones 2 of 2: 2 more hits of 20.
    expect(summary.leadGain).toBeCloseTo(40, 10);
    // And the straight lead hits the one missed Falling Star and the missed Supernova it covers: 20 and 55.
    expect(summary.leadGainModel).toBe(75);
  });

  it('counts the damage a straight lead would lose: the moving casts that hit now and that it would miss', () => {
    const summary = summarizeFuse(
      [
        made({ hit: true, leadHit: false }),
        made({ hit: true, leadHit: true }),
        made({ hit: false, leadHit: true }),
        made({ slot: 'F', damage: 55, hit: true, leadHit: false }),
        made({ hit: true, leadHit: false, speed: 0 }),
      ],
      1000,
    );
    // The two moving hits it would miss, 20 and 55; the standing one is not a moving cast.
    expect(summary.leadLossModel).toBe(75);
    expect(summary.leadGainModel).toBe(20);
  });

  it('renders a markdown table with the counts and the rate in percent with one decimal', () => {
    const text = renderFuse(summarizeFuse(casts, 1000));
    expect(text).toContain('| Falling Star | moving | 3 | 1 | 33.3 | 2 | 66.7 |');
    expect(text).toContain('| Falling Star | stationary | 2 | 2 | 100.0 | 2 | 100.0 |');
  });
});

describe('playFuseMatch', () => {
  it('plays one seeded match of Ysmeer with the orb on and watches her fused casts, the same twice', () => {
    const config = { x: 'hargrim', y: 'ysmeer', mode: '2v2' as const, fill: ['quillon'] };
    const arena = DATA.arenas.find((a) => a.id === 'arena01') as ArenaDef;
    const orb = DATA.orbs.get('arena01');
    const one = playFuseMatch(config, arena, DATA.kits, 2, orb);
    const two = playFuseMatch(config, arena, DATA.kits, 2, orb);
    expect(one.casts.length).toBeGreaterThan(0);
    expect(one.casts.every((c) => c.slot === 'M2' || c.slot === 'F')).toBe(true);
    expect(one.casts).toEqual(two.casts);
    expect(one.damage).toBeGreaterThan(0);
    expect(one.damage).toBe(two.damage);
    expect(one.unresolved).toBe(two.unresolved);
  });
});
