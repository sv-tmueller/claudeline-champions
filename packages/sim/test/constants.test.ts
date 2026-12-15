import { describe, expect, it } from 'vitest';
import {
  COUNTER_MAX_BONUS_PER_STACK,
  COUNTER_MAX_CAP,
  COUNTER_MAX_COOLDOWN_PER_STACK,
  COUNTER_MAX_WINDOW_TICKS,
  COUNTER_MIN_WINDOW_TICKS,
  DEFAULT_ROUNDS_TO_WIN,
  ENERGY_GAIN_M1,
  ENERGY_GAIN_SKILL,
  ENERGY_GAIN_ULTIMATE,
  EX_ENERGY_COST,
  HASTE_CAP_PERCENT,
  KNOCKBACK_CAP_METERS,
  MAX_ARENA_METERS,
  MAX_DASH_DISTANCE,
  MAX_ENERGY,
  MAX_MAGNITUDE,
  MAX_STATUS_TICKS,
  MAX_TELEPORT_METERS,
  MIN_DASH_DISTANCE,
  MOTION_SUBSTEP_METERS,
  ORB_COLLECTIBLE_TICKS,
  ORB_ENERGY,
  ORB_RADIUS,
  ORB_WARNING_TICKS,
  RING_SOURCE_ID,
  ROUND_END_TICKS,
  ROUND_TICKS,
  RECOVERABLE_PERCENT,
  SELF_CAST_HEAL_PERCENT,
  SLOWED_WINDUP_FACTOR,
  SLOW_CAP_PERCENT,
  STATUS_PULSE_TICKS,
  STUN_CAP_TICKS,
  SUDDEN_DEATH_TICKS,
  ULTIMATE_ENERGY_COST,
  WARMUP_TICKS,
  WOUND_MAX_STACKS,
  WOUND_PERCENT_PER_STACK,
} from '../src/index';

describe('status and motion constants', () => {
  it('holds the rules.md caps and the sim-level step sizes', () => {
    expect(STUN_CAP_TICKS).toBe(120);
    expect(SLOW_CAP_PERCENT).toBe(70);
    expect(HASTE_CAP_PERCENT).toBe(50);
    expect(WOUND_PERCENT_PER_STACK).toBe(10);
    expect(WOUND_MAX_STACKS).toBe(3);
    expect(RECOVERABLE_PERCENT).toBe(40);
    expect(KNOCKBACK_CAP_METERS).toBe(6);
    expect(STATUS_PULSE_TICKS).toBe(30);
    expect(MOTION_SUBSTEP_METERS).toBe(0.25);
  });

  it('holds the bounds on status, shield and knockback specs', () => {
    expect(MAX_STATUS_TICKS).toBe(36000);
    expect(MAX_MAGNITUDE).toBe(1e6);
  });

  it('holds the bounds on dash and teleport specs', () => {
    expect(MAX_DASH_DISTANCE).toBe(1000);
    expect(MIN_DASH_DISTANCE).toBe(1e-6);
    expect(MAX_TELEPORT_METERS).toBe(1e9);
  });

  it('holds the bound on arena dimensions and coordinates', () => {
    expect(MAX_ARENA_METERS).toBe(1e6);
  });

  it('holds the energy rules of rules.md sections 2 and 3', () => {
    expect(EX_ENERGY_COST).toBe(25);
    expect(ULTIMATE_ENERGY_COST).toBe(100);
    expect(MAX_ENERGY).toBe(100);
    expect(SLOWED_WINDUP_FACTOR).toBe(0.5);
    expect(SELF_CAST_HEAL_PERCENT).toBe(60);
    expect(ENERGY_GAIN_M1).toBe(5);
    expect(ENERGY_GAIN_SKILL).toBe(10);
    expect(ENERGY_GAIN_ULTIMATE).toBe(15);
  });
});

describe('match flow constants', () => {
  it('holds the rules.md section 1 timings in ticks', () => {
    expect(WARMUP_TICKS).toBe(180);
    expect(ROUND_TICKS).toBe(5400);
    expect(SUDDEN_DEATH_TICKS).toBe(1800);
    expect(ROUND_END_TICKS).toBe(180);
  });

  it('holds the standard rounds to win and the ring damage source id', () => {
    expect(DEFAULT_ROUNDS_TO_WIN).toBe(3);
    expect(RING_SOURCE_ID).toBe(-1);
  });
});

describe('energy orb constants', () => {
  it('holds the rules.md section 3.3 numbers: 17 s warning, 20 s pickup, 0.5 m, 25 energy', () => {
    expect(ORB_WARNING_TICKS).toBe(1020);
    expect(ORB_COLLECTIBLE_TICKS).toBe(1200);
    expect(ORB_RADIUS).toBe(0.5);
    expect(ORB_ENERGY).toBe(25);
  });
});

describe('on-hit counter constants', () => {
  it('holds the v3 design section 4.4 bounds: a cap of at most 5, a window of 60 to 600 ticks', () => {
    expect(COUNTER_MAX_CAP).toBe(5);
    expect(COUNTER_MIN_WINDOW_TICKS).toBe(60);
    expect(COUNTER_MAX_WINDOW_TICKS).toBe(600);
  });

  it('holds the spend-verb bounds: a bonus of at most 30 per stack, a cut of at most 600 per stack', () => {
    expect(COUNTER_MAX_BONUS_PER_STACK).toBe(30);
    expect(COUNTER_MAX_COOLDOWN_PER_STACK).toBe(600);
  });
});
