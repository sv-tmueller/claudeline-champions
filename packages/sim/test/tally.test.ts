import { describe, expect, it } from 'vitest';
import {
  Button,
  RING_SOURCE_ID,
  countStep,
  createMatch,
  createMatchNumbers,
  createMatchTally,
  step,
  writeNumbersFor,
} from '../src/index';
import type { AbilityEffect, Effect, GameState, MatchNumbers, MatchTally, PlayerInput, SlotSpec, TeamId, ThenEffect } from '../src/index';
import { applyDamage, applyHeal } from '../src/health';
import { applyShield, applyStatus } from '../src/status';
import { champion, config2v2, hurt, input, openArena, place } from './helpers';
import { kitWith, quiet } from './kits';

// The rules of the scoreboard's numbers (rules.md section 6), one ability at a time: champion 0 casts
// with M1, champion 1 is the ally, champions 2 and 3 are the enemies.

const HIT: Effect[] = [{ type: 'damage', amount: 10 }];
const ALLY = 1;
const ENEMY = 2;
const OTHER = 3;

interface Scene {
  state: GameState;
  tally: MatchTally;
  /** One step with the buttons of champion 0, aimed at (aimX, aimY) in meters. */
  tick(buttons?: number, aimX?: number, aimY?: number): void;
  run(ticks: number): void;
  numbers(team?: TeamId): MatchNumbers;
  /** Damage, healing, hits and attempts of champion 0 as its team sees them. */
  own(): number[];
}

/** Champion 0 at the origin with `effects` on M1, the others out of the way until a test places them. */
function scene(effects: AbilityEffect[], spec: Partial<SlotSpec> = {}, roundsToWin?: number): Scene {
  const kit = kitWith('caster', { M1: quiet({ effects, cooldownTicks: 600, ...spec }) }, { ex: ['M1', 'Q'] });
  const config = config2v2();
  config.players[0] = { championId: 'caster', team: 'A' };
  if (roundsToWin !== undefined) config.roundsToWin = roundsToWin;
  const state = createMatch(config, openArena(), 1, [kit]);
  const tally = createMatchTally(state);
  const built: Scene = {
    state,
    tally,
    tick(buttons = 0, aimX = 10, aimY = 0) {
      const inputs: PlayerInput[] = state.champions.map(() => input(0, 0));
      inputs[0] = input(0, 0, aimX * 100, aimY * 100, buttons);
      step(state, inputs);
      countStep(tally, state);
    },
    run(ticks) {
      for (let i = 0; i < ticks; i++) built.tick();
    },
    numbers(team = 'A') {
      const out = createMatchNumbers(state.champions, team);
      writeNumbersFor(tally, state, team, out);
      return out;
    },
    own() {
      const { damage, healing, hits, attempts } = built.numbers();
      return [damage[0], healing[0], hits[0], attempts[0]] as number[];
    },
  };
  while (state.match?.phase === 'warmup') built.tick();
  place(state, 0, 0, 0);
  place(state, ALLY, -8, -8);
  place(state, ENEMY, 8, 8);
  place(state, OTHER, 8, -8);
  return built;
}

const bolt = (over: Partial<Extract<AbilityEffect, { type: 'projectile' }>> = {}): AbilityEffect => ({
  type: 'projectile',
  speed: 20,
  radius: 0.3,
  lifetimeTicks: 40,
  pierce: false,
  effects: HIT,
  ...over,
});

const around = (over: Partial<Extract<AbilityEffect, { type: 'area' }>> = {}): ThenEffect => ({
  type: 'area',
  placement: { type: 'self' },
  radius: 3,
  durationTicks: 1,
  intervalTicks: 1,
  targets: 'enemies',
  effects: HIT,
  ...over,
});

const swing: AbilityEffect = { type: 'meleeArc', radius: 2, cosHalfAngle: 0, effects: HIT };

describe('hits and attempts', () => {
  it('counts a projectile when it is fired, and its hit when it lands', () => {
    const s = scene([bolt()]);
    place(s.state, ENEMY, 5, 0);
    s.tick(Button.M1);
    expect(s.own()).toEqual([0, 0, 0, 1]);
    s.run(30);
    expect(s.own()).toEqual([10, 0, 1, 1]);
  });

  it('counts a projectile that hits nobody as an attempt only', () => {
    const s = scene([bolt()]);
    s.tick(Button.M1);
    s.run(60);
    expect(s.own()).toEqual([0, 0, 0, 1]);
  });

  it('counts a piercing projectile through two enemies as one hit', () => {
    const s = scene([bolt({ pierce: true })]);
    place(s.state, ENEMY, 4, 0);
    place(s.state, OTHER, 7, 0);
    s.tick(Button.M1);
    s.run(60);
    expect(s.own()).toEqual([20, 0, 1, 1]);
  });

  it('counts a melee swing, with two enemies in it as one hit and with none as a miss', () => {
    const s = scene([swing], { cooldownTicks: 1 });
    place(s.state, ENEMY, 1.5, 0.6);
    place(s.state, OTHER, 1.5, -0.6);
    s.tick(Button.M1);
    expect(s.own()).toEqual([20, 0, 1, 1]);
    s.tick();
    s.tick(Button.M1, -10);
    expect(s.own()).toEqual([20, 0, 1, 2]);
  });

  it('counts an area with three pulses as one hit, also when only the last one reaches an enemy', () => {
    const s = scene([around({ durationTicks: 21, intervalTicks: 10 })], { cooldownTicks: 60 });
    place(s.state, ENEMY, 2, 0);
    s.tick(Button.M1);
    s.run(40);
    expect(s.own()).toEqual([30, 0, 1, 1]);
    place(s.state, ENEMY, 8, 8);
    s.run(40);
    s.tick(Button.M1);
    s.run(12);
    expect(s.own()).toEqual([30, 0, 1, 2]);
    place(s.state, ENEMY, 2, 0);
    s.run(20);
    expect(s.own()).toEqual([40, 0, 2, 2]);
  });

  it('counts a fused area as an attempt at once and as a hit when it bursts', () => {
    const s = scene([around({ fuseTicks: 30 })]);
    place(s.state, ENEMY, 2, 0);
    s.tick(Button.M1);
    s.run(20);
    expect(s.own()).toEqual([0, 0, 0, 1]);
    s.run(20);
    expect(s.own()).toEqual([10, 0, 1, 1]);
  });

  it('counts the area a projectile leaves as the hit of its cast', () => {
    const endArea = { radius: 2, durationTicks: 1, intervalTicks: 1, targets: 'enemies' as const, effects: HIT };
    const s = scene([bolt({ lifetimeTicks: 12, endArea })]);
    // The bolt ends at (4, 0), beside the enemy.
    place(s.state, ENEMY, 4, 2);
    s.tick(Button.M1);
    s.run(30);
    expect(s.own()).toEqual([10, 0, 1, 1]);
  });

  it('counts an attack at the end of a dash as one attempt and one hit', () => {
    const s = scene([{ type: 'dash', distance: 4, ticks: 10, then: [around()] }]);
    place(s.state, ENEMY, 6, 0);
    s.tick(Button.M1);
    expect(s.own()).toEqual([0, 0, 0, 1]);
    s.run(20);
    expect(s.own()).toEqual([10, 0, 1, 1]);
  });

  it('counts a healing shot that reaches an ally as a hit, also at full health', () => {
    const s = scene([bolt({ effects: [], allyEffects: [{ type: 'heal', amount: 15 }] })], { cooldownTicks: 60 });
    place(s.state, ALLY, 5, 0);
    s.tick(Button.M1);
    s.run(60);
    expect(s.own()).toEqual([0, 0, 1, 1]);
    hurt(s.state, ALLY, 90);
    s.tick(Button.M1);
    s.run(60);
    expect(s.own()).toEqual([0, 15, 2, 2]);
    place(s.state, ALLY, -8, -8);
    s.tick(Button.M1);
    s.run(60);
    expect(s.own()).toEqual([0, 15, 2, 3]);
  });

  it('does not count a self-cast, but its healing', () => {
    const s = scene([bolt({ allyEffects: [{ type: 'heal', amount: 20 }] })]);
    hurt(s.state, 0, 90);
    s.tick(Button.M1, 0, 0);
    s.run(30);
    // 60 percent of 20 on the caster (rules.md section 2.5).
    expect(s.own()).toEqual([0, 12, 0, 0]);
  });

  it('counts a hit that a shield absorbs', () => {
    const s = scene([swing]);
    place(s.state, ENEMY, 1.5, 0);
    applyShield(s.state, ENEMY, { absorb: 50, ticks: 100 }, { sourceId: ENEMY, slot: null });
    s.tick(Button.M1);
    expect(s.own()).toEqual([0, 0, 1, 1]);
  });

  it('does not count an interrupted windup', () => {
    const s = scene([swing], { windupTicks: 10 });
    place(s.state, ENEMY, 1.5, 0);
    s.tick(Button.M1);
    applyStatus(s.state, 0, { type: 'stun', ticks: 30 }, { sourceId: ENEMY, slot: null });
    s.run(60);
    expect(s.own()).toEqual([0, 0, 0, 0]);
  });

  it('does not count an ability with no damage and no healing shot', () => {
    const slow: Effect[] = [{ type: 'applyStatus', status: { type: 'slow', percent: 30, ticks: 30 } }];
    const s = scene([around({ effects: slow }), around({ targets: 'allies', effects: [{ type: 'heal', amount: 5 }] })]);
    place(s.state, ENEMY, 2, 0);
    s.tick(Button.M1);
    s.run(10);
    expect(s.own()).toEqual([0, 0, 0, 0]);
  });

  it('counts an EX variant', () => {
    const s = scene([bolt()], { ex: { windupTicks: 0, movement: 'free', effects: [swing] } });
    place(s.state, ENEMY, 1.5, 0);
    champion(s.state, 0).energy = 25;
    s.tick(Button.M1 | Button.SHIFT);
    expect(s.own()).toEqual([10, 0, 1, 1]);
  });
});

describe('damage and healing', () => {
  const SOURCE = { sourceId: 0, slot: 'M1' as const };

  it('counts the health taken, damage over time included, and not what a shield absorbed', () => {
    const s = scene([{ ...swing, effects: [...HIT, { type: 'applyStatus', status: { type: 'dot', perPulse: 3, ticks: 60 } }] }]);
    place(s.state, ENEMY, 1.5, 0);
    applyShield(s.state, ENEMY, { absorb: 4, ticks: 5 }, { sourceId: ENEMY, slot: null });
    s.tick(Button.M1);
    expect(s.own()[0]).toBe(6);
    s.run(80);
    expect(s.own()[0]).toBe(12);
  });

  it('counts only the health that was left', () => {
    const s = scene([swing]);
    place(s.state, ENEMY, 1.5, 0);
    hurt(s.state, ENEMY, 4);
    s.tick(Button.M1);
    expect(s.own()[0]).toBe(4);
  });

  it('counts the health given back, heal over time included, and not what restored nothing', () => {
    const s = scene([swing]);
    hurt(s.state, ALLY, 80);
    applyStatus(s.state, ALLY, { type: 'hot', perPulse: 4, ticks: 60 }, SOURCE);
    s.run(80);
    expect(s.own()[1]).toBe(8);
    // 3 health is missing: the rest of the heal restores nothing.
    hurt(s.state, ALLY, champion(s.state, ALLY).maxHealth - 3);
    applyStatus(s.state, ALLY, { type: 'hot', perPulse: 10, ticks: 60 }, SOURCE);
    s.run(80);
    expect(s.own()[1]).toBe(11);
  });

  it('counts the damage of the ring, and damage to an ally, for nobody', () => {
    const s = scene([swing]);
    hurt(s.state, ENEMY, 80);
    // The events of a step, written by the sim's own two functions.
    applyDamage(s.state, ENEMY, 7, RING_SOURCE_ID, true);
    applyDamage(s.state, ALLY, 7, 0);
    applyHeal(s.state, ENEMY, 7, 0);
    expect(s.state.events.map((e) => e.type)).toEqual(['damage', 'damage', 'heal']);
    countStep(s.tally, s.state);
    expect(s.own()).toEqual([0, 0, 0, 0]);
    expect(s.numbers('A').damage).toEqual([0, 0, -1, -1]);
  });

  it('adds up fractions and shows whole numbers', () => {
    const s = scene([swing]);
    for (let i = 0; i < 4; i++) applyDamage(s.state, ENEMY, 1.4, 0);
    countStep(s.tally, s.state);
    expect(s.own()[0]).toBe(6);
  });
});

describe('what a team may know', () => {
  it("shows its own numbers live and the enemies' up to the last round end, a draw included", () => {
    const s = scene([swing], { cooldownTicks: 1 }, 3);
    place(s.state, ENEMY, 1.5, 0);
    s.tick(Button.M1);
    expect(s.numbers('A').damage).toEqual([10, 0, -1, -1]);
    expect(s.numbers('B')).toEqual({
      damage: [-1, -1, 0, 0],
      healing: [-1, -1, 0, 0],
      hits: [-1, -1, 0, 0],
      attempts: [-1, -1, 0, 0],
    });

    // A draw: the last champion of each team falls in the same step.
    for (const c of s.state.champions) c.alive = false;
    s.tick();
    expect(s.state.events).toContainEqual(expect.objectContaining({ type: 'roundEnded', winner: null }));
    expect(s.numbers('B').damage).toEqual([10, 0, 0, 0]);
    expect(s.numbers('B').attempts).toEqual([1, 0, 0, 0]);

    while (s.state.match?.phase !== 'round') s.tick();
    place(s.state, 0, 0, 0);
    place(s.state, ENEMY, 1.5, 0);
    s.tick(Button.M1);
    expect(s.numbers('A').damage[0]).toBe(20);
    expect(s.numbers('B').damage[0]).toBe(10);
    expect(s.numbers('B').hits[0]).toBe(1);
    expect(s.numbers('B').attempts[0]).toBe(1);
  });
});
