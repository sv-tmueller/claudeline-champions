import type { GameState, SimEvent } from '@claudeline/sim';
import { describe, expect, it } from 'vitest';
import { SOUNDS, routeSounds } from './audio';
import { createAnims } from './champion-anim';
import { CombatFeedback, routeEvents } from './feedback';
import { Fog } from './fog';
import { HIDDEN, SEEN, scene } from './fog-scene';
import { createImpactRings } from './impact-rings';
import { createKillFeed } from './kill-feed';

// What the team does not see makes no ring, no flash and no sound (fog of war F3, design 5 and 5.1): the
// routing of a step's events asks the fog gate (`delivered`, fog.test.ts) before it spawns a ring, starts a
// flash or plays a hit. The scene is `fog-scene.ts`: team A is champions 0 and 1, champion 2 of team B is
// behind the pillar (unseen), champion 3 is seen. A point is SEEN or HIDDEN from team A.

function stateWith(events: SimEvent[], fogOn = true): { state: GameState; fog: Fog } {
  const state = scene();
  state.events = events;
  const fog = new Fog('A', fogOn);
  fog.update(state);
  return { state, fog };
}

function feedbackOf(state: GameState): { feedback: CombatFeedback; rings: ReturnType<typeof createImpactRings>; anims: ReturnType<typeof createAnims> } {
  const rings = createImpactRings();
  const anims = createAnims(4);
  return { feedback: new CombatFeedback(state.champions, 'A', rings, createKillFeed(), anims), rings, anims };
}

const hit = (ownerId: number, targetId: number, at: { x: number; y: number }): SimEvent => ({
  type: 'projectileHit',
  projectileId: 1,
  ownerId,
  targetId,
  x: at.x,
  y: at.y,
});

describe('routeEvents under fog', () => {
  it('makes no ring and counts no hit for a bolt between unseen enemies', () => {
    const { state, fog } = stateWith([hit(2, 2, HIDDEN)]);
    const { feedback, rings } = feedbackOf(state);
    routeEvents(state, feedback, fog);
    expect(feedback.hits).toBe(0);
    expect(rings.visibleCount).toBe(0);
  });

  it('rings a hit at a seen place, and a hit of an ally at a place nobody of the team sees', () => {
    const { state, fog } = stateWith([hit(3, 0, SEEN), hit(0, 2, HIDDEN)]);
    const { feedback, rings } = feedbackOf(state);
    routeEvents(state, feedback, fog);
    expect(feedback.hits).toBe(2);
    expect(rings.visibleCount).toBe(2);
  });

  it('makes no ring for a bolt that ended at a place the team does not see', () => {
    const ended = (at: { x: number; y: number }): SimEvent => ({ type: 'projectileExpired', projectileId: 9, reason: 'obstacle', x: at.x, y: at.y });
    const hidden = stateWith([ended(HIDDEN)]);
    const a = feedbackOf(hidden.state);
    routeEvents(hidden.state, a.feedback, hidden.fog);
    expect(a.rings.visibleCount).toBe(0);
    const seen = stateWith([ended(SEEN)]);
    const b = feedbackOf(seen.state);
    routeEvents(seen.state, b.feedback, seen.fog);
    expect(b.rings.visibleCount).toBe(1);
  });

  it('starts no flash on an unseen enemy, and flashes a seen one and an ally', () => {
    const damage = (targetId: number): SimEvent => ({ type: 'damage', targetId, sourceId: 0, amount: 10, health: 90 });
    const { state, fog } = stateWith([damage(2), damage(3), damage(1)]);
    const { feedback } = feedbackOf(state);
    routeEvents(state, feedback, fog);
    expect([0, 1, 2, 3].map((id) => feedback.isFlashing(id, state.tick))).toEqual([false, true, false, true]);
  });

  it('keeps the clips of an unseen enemy going: its cast, its dash and its death still trigger', () => {
    const { state, fog } = stateWith([
      { type: 'castStarted', championId: 2, castId: 1, slot: 'M1' } as SimEvent,
      { type: 'dashStarted', championId: 2, x: HIDDEN.x, y: HIDDEN.y } as SimEvent,
      { type: 'death', targetId: 2, sourceId: 0 },
    ]);
    const { feedback, anims } = feedbackOf(state);
    routeEvents(state, feedback, fog);
    const anim = anims[2];
    expect(anim?.pendCast, 'the cast').toBeGreaterThan(0);
    expect(anim?.dashing, 'the dash').toBe(1);
    expect(anim?.pendDeath, 'the death').toBe(1);
    expect(feedback.deaths, 'a death is public').toBe(1);
  });

  it('routes every event with the fog off, as without a fog', () => {
    const { state, fog } = stateWith([hit(2, 2, HIDDEN)], false);
    const { feedback, rings } = feedbackOf(state);
    routeEvents(state, feedback, fog);
    expect(feedback.hits).toBe(1);
    expect(rings.visibleCount).toBe(1);
  });
});

function soundsOf(state: GameState, fog: Fog): number[] {
  const plays: number[] = [];
  routeSounds(state, { play: (sound) => plays.push(sound) }, 0, fog);
  return plays;
}

describe('routeSounds under fog', () => {
  it('plays no hit for a bolt between unseen enemies, and one for a seen hit', () => {
    const hidden = stateWith([hit(2, 2, HIDDEN)]);
    expect(soundsOf(hidden.state, hidden.fog)).toEqual([]);
    const seen = stateWith([hit(3, 0, SEEN)]);
    expect(soundsOf(seen.state, seen.fog)).toEqual([SOUNDS.hit]);
  });

  it('plays a hit for a bolt of an ally that lands where the team cannot see', () => {
    const { state, fog } = stateWith([hit(0, 2, HIDDEN)]);
    expect(soundsOf(state, fog)).toEqual([SOUNDS.hit]);
  });

  it('plays a melee hit only when the team is told of the arc', () => {
    const arc = (ownerId: number, targetIds: number[], at: { x: number; y: number }): SimEvent => ({
      type: 'meleeArc',
      ownerId,
      x: at.x,
      y: at.y,
      dirX: 1,
      dirY: 0,
      radius: 2,
      cosHalfAngle: 0.5,
      targetIds,
    });
    const between = stateWith([arc(2, [2], HIDDEN)]);
    expect(soundsOf(between.state, between.fog), 'unseen enemies').toEqual([]);
    const onAlly = stateWith([arc(2, [0], HIDDEN)]);
    expect(soundsOf(onAlly.state, onAlly.fog), 'an unseen enemy hits an ally').toEqual([SOUNDS.hit]);
    const empty = stateWith([arc(3, [], SEEN)]);
    expect(soundsOf(empty.state, empty.fog), 'a seen arc that hits nothing').toEqual([]);
  });

  it('keeps the global sounds, the death, the round start and end and the orb warning, and the local cast', () => {
    const { state, fog } = stateWith([
      { type: 'death', targetId: 2, sourceId: 0 },
      { type: 'roundStarted', round: 2 } as SimEvent,
      { type: 'roundEnded', round: 1 } as SimEvent,
      { type: 'orbSpawn', round: 1, x: 0, y: 2.5 } as SimEvent,
      { type: 'castStarted', championId: 0, castId: 1, slot: 'M1' } as SimEvent,
      { type: 'castStarted', championId: 2, castId: 2, slot: 'M1' } as SimEvent,
    ]);
    expect(soundsOf(state, fog)).toEqual([SOUNDS.death, SOUNDS.roundStart, SOUNDS.roundEnd, SOUNDS.orbWarning, SOUNDS.cast]);
  });

  it('plays the hit of an unseen enemy with the fog off', () => {
    const { state, fog } = stateWith([hit(2, 2, HIDDEN)], false);
    expect(soundsOf(state, fog)).toEqual([SOUNDS.hit]);
  });
});
