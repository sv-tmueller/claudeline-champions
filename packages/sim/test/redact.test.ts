// What a team may be sent (fog of war F2, design sections 5, 5.1, 6.1 and 6.2): `redactFor`, a copy
// of the state without what the team does not see. The scenes are a 2v2 with match flow in its
// round phase on an open arena with one pillar at the origin, so who sees whom is easy to read:
// champions 0 and 1 are team A, 2 and 3 are team B.
import { describe, expect, it } from 'vitest';
import { checksum, cloneState, createMatch, debug, redactFor } from '../src/index';
import type { ChampionState, GameState } from '../src/index';
import { champion, config2v2, place } from './helpers';
import { pillar, scene, sightOf } from './redact-scene';

/** The copy without its `hidden` key: what a state without redaction would hold. */
function withoutHidden(state: GameState): GameState {
  const copy = cloneState(state);
  delete copy.hidden;
  return copy;
}

/** Gives champion `id` something in every field that a redaction has to clear. */
function load(c: ChampionState): void {
  c.vx = 1.5;
  c.vy = -2.5;
  c.facing = 0.75;
  c.aimX = 333;
  c.aimY = -444;
  c.health = 61.5;
  c.recoverable = 33.25;
  c.energy = 47;
  c.statuses.push({ type: 'stun', sourceId: 0, slot: 'Q', remainingTicks: 9 });
  c.dash = {
    dirX: 1,
    dirY: 0,
    stepLength: 0.4,
    ticksLeft: 3,
    castId: null,
    then: [],
  };
  c.cooldowns = c.cooldowns.map((_, i) => 10 + i);
  c.cast = { castId: 5, slot: 'E', ex: false, windupTicks: 6, windupLeft: 4 };
}

describe('redactFor: champions', () => {
  it('keeps the champions array length and order, and the five public fields of an unseen enemy', () => {
    const state = scene();
    load(champion(state, 2));
    const sight = sightOf(state, 'A');
    expect(sight.champions[2]).toBe(0);
    const out = redactFor(state, 'A', sight);
    expect(out.champions.map((c) => c.id)).toEqual([0, 1, 2, 3]);
    const input = champion(state, 2);
    const redacted = champion(out, 2);
    expect(redacted).toMatchObject({
      id: input.id,
      team: input.team,
      championId: input.championId,
      alive: input.alive,
      maxHealth: input.maxHealth,
    });
  });

  it('zeroes or empties every other field of an unseen enemy', () => {
    const state = scene();
    load(champion(state, 2));
    const out = redactFor(state, 'A', sightOf(state, 'A'));
    const redacted = champion(out, 2);
    expect(redacted).toMatchObject({
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      facing: 0,
      aimX: 0,
      aimY: 0,
      health: 0,
      recoverable: 0,
      energy: 0,
      statuses: [],
      dash: null,
      cast: null,
    });
    expect(redacted.cooldowns).toEqual(champion(state, 2).cooldowns.map(() => 0));
    expect(Object.keys(redacted).sort()).toEqual(
      [
        'aimX',
        'aimY',
        'alive',
        'championId',
        'cast',
        'cooldowns',
        'dash',
        'energy',
        'facing',
        'health',
        'id',
        'maxHealth',
        'recoverable',
        'statuses',
        'team',
        'vx',
        'vy',
        'x',
        'y',
      ].sort(),
    );
  });

  it('hides the recoverable band of an unseen enemy as it hides its health, and shows the rest', () => {
    const state = scene();
    champion(state, 2).health = 70;
    champion(state, 2).recoverable = 33.25;
    champion(state, 3).health = 80;
    champion(state, 3).recoverable = 21.5;
    champion(state, 1).health = 90;
    champion(state, 1).recoverable = 17;
    const sight = sightOf(state, 'A');
    expect(sight.champions[2]).toBe(0);
    expect(sight.champions[3]).toBe(1);
    const out = redactFor(state, 'A', sight);
    expect(champion(out, 2).health).toBe(0);
    expect(champion(out, 2).recoverable).toBe(0);
    expect(JSON.stringify(champion(out, 2))).not.toContain('33.25');
    // A seen enemy and an ally keep theirs.
    expect(champion(out, 3).recoverable).toBe(21.5);
    expect(champion(out, 1).recoverable).toBe(17);
    // Redaction reads the state and leaves it alone.
    expect(champion(state, 2).recoverable).toBe(33.25);
  });

  it('zeroes the counter of an unseen enemy whose kit has one, and adds none to a kit without', () => {
    const state = scene();
    champion(state, 2).counter = { count: 2, lastHitTick: 77 };
    const out = redactFor(state, 'A', sightOf(state, 'A'));
    expect(champion(out, 2).counter).toEqual({ count: 0, lastHitTick: 0 });
    expect('counter' in champion(out, 3)).toBe(false);
    expect('counter' in champion(out, 0)).toBe(false);
  });

  it('keeps a seen enemy and every ally whole (6.2)', () => {
    const state = scene();
    load(champion(state, 0));
    load(champion(state, 3));
    const out = redactFor(state, 'A', sightOf(state, 'A'));
    expect(champion(out, 3)).toEqual(champion(state, 3));
    expect(champion(out, 0)).toEqual(champion(state, 0));
    expect(champion(out, 1)).toEqual(champion(state, 1));
  });

  it('redacts for team B what it does not see, and shows it team A as it is', () => {
    const state = scene();
    load(champion(state, 0));
    load(champion(state, 1));
    // Both champions of team B behind the pillar: the pillar is between them and team A.
    place(state, 3, 8, 0.4);
    const sight = sightOf(state, 'B');
    expect(sight.champions[0]).toBe(0);
    expect(sight.champions[1]).toBe(0);
    const out = redactFor(state, 'B', sight);
    expect(out.hidden).toEqual([0, 1]);
    expect(champion(out, 0).x).toBe(0);
    expect(champion(out, 1).health).toBe(0);
    expect(champion(out, 1).recoverable).toBe(0);
    expect(champion(out, 2)).toEqual(champion(state, 2));
    expect(champion(out, 3)).toEqual(champion(state, 3));
  });

  it('lists the redacted champions in id order in hidden', () => {
    const state = scene();
    // Team B fully hidden from team A: move champion 3 behind the pillar too.
    place(state, 3, 8, 0.4);
    const sight = sightOf(state, 'A');
    expect(sight.champions[2]).toBe(0);
    expect(sight.champions[3]).toBe(0);
    const out = redactFor(state, 'A', sight);
    expect(out.hidden).toEqual([2, 3]);
  });

  it('redacts a dead unseen enemy too, with alive false kept', () => {
    const state = scene();
    const dead = champion(state, 2);
    dead.alive = false;
    dead.health = 0;
    const out = redactFor(state, 'A', sightOf(state, 'A'));
    expect(out.hidden).toEqual([2]);
    expect(champion(out, 2)).toMatchObject({ alive: false, x: 0, y: 0 });
  });

  it('reads a mark that is missing as not seen', () => {
    const state = scene();
    const sight = sightOf(state, 'A');
    sight.champions = new Uint8Array(0);
    const out = redactFor(state, 'A', sight);
    expect(out.hidden).toEqual([2, 3]);
  });
});

describe('redactFor: projectiles, areas and casts', () => {
  function withEntities(state: GameState) {
    // An enemy bolt and area out of sight (behind the pillar), one of each in sight, and an ally's.
    const hiddenBolt = debug.spawnProjectile(state, {
      ownerId: 2,
      x: 6,
      y: 0,
      dirX: 1,
      dirY: 0,
      speed: 1,
      radius: 0.2,
      lifetimeTicks: 50,
      pierce: false,
      effects: [],
    });
    const seenBolt = debug.spawnProjectile(state, {
      ownerId: 3,
      x: 6,
      y: 6,
      dirX: 1,
      dirY: 0,
      speed: 1,
      radius: 0.2,
      lifetimeTicks: 50,
      pierce: false,
      effects: [],
    });
    const allyBolt = debug.spawnProjectile(state, {
      ownerId: 0,
      x: -6,
      y: 0,
      dirX: -1,
      dirY: 0,
      speed: 1,
      radius: 0.2,
      lifetimeTicks: 50,
      pierce: false,
      effects: [],
    });
    const hiddenArea = debug.spawnArea(state, {
      ownerId: 2,
      x: 6,
      y: 0,
      radius: 1,
      durationTicks: 50,
      intervalTicks: 10,
      targets: 'enemies',
      effects: [],
    });
    const seenArea = debug.spawnArea(state, {
      ownerId: 3,
      x: 6,
      y: 6,
      radius: 1,
      durationTicks: 50,
      intervalTicks: 10,
      targets: 'enemies',
      effects: [],
    });
    return { hiddenBolt, seenBolt, allyBolt, hiddenArea, seenArea };
  }

  it('removes unseen enemy projectiles and areas and keeps the others in id order', () => {
    const state = scene();
    const ids = withEntities(state);
    const sight = sightOf(state, 'A');
    const out = redactFor(state, 'A', sight);
    expect(out.projectiles.map((p) => p.id)).toEqual([ids.seenBolt, ids.allyBolt]);
    expect(out.areas.map((a) => a.id)).toEqual([ids.seenArea]);
    expect(out.projectiles[0]).toEqual(state.projectiles[1]);
  });

  it('keeps an enemy area that a living ally stands in, as the sight says', () => {
    const state = scene();
    const ids = withEntities(state);
    // An enemy area whose centre is hidden but which reaches champion 0.
    const reaching = debug.spawnArea(state, {
      ownerId: 2,
      x: -8,
      y: 0,
      radius: 2,
      durationTicks: 50,
      intervalTicks: 10,
      targets: 'enemies',
      effects: [],
    });
    const out = redactFor(state, 'A', sightOf(state, 'A'));
    expect(out.areas.map((a) => a.id)).toEqual([ids.seenArea, reaching]);
  });

  it('drops the cast records of hidden casters and keeps the others', () => {
    const state = scene();
    state.casts.push(
      { id: 20, casterId: 2, slot: 'M1', ex: false, credited: [] },
      { id: 21, casterId: 3, slot: 'M1', ex: false, credited: [] },
      { id: 22, casterId: 0, slot: 'Q', ex: false, credited: [] },
    );
    const out = redactFor(state, 'A', sightOf(state, 'A'));
    expect(out.casts.map((c) => c.id)).toEqual([21, 22]);
  });

  it('names no unseen enemy in the credited list of a cast or the hitIds of a piercing bolt', () => {
    const state = scene();
    // Champion 2 is unseen, 3 is seen. An allied piercing bolt has hit both; an allied cast has
    // credited both, and a cast of the seen enemy 3 has credited its unseen teammate 2 and itself.
    const bolt = debug.spawnProjectile(state, {
      ownerId: 0,
      x: -6,
      y: 0,
      dirX: -1,
      dirY: 0,
      speed: 1,
      radius: 0.2,
      lifetimeTicks: 50,
      pierce: true,
      effects: [],
    });
    const spawned = state.projectiles.find((p) => p.id === bolt)!;
    spawned.hitIds.push(2, 3, 1);
    state.casts.push(
      { id: 20, casterId: 0, slot: 'Q', ex: false, credited: [3, 2, 1] },
      { id: 21, casterId: 3, slot: 'Q', ex: false, credited: [2, 3] },
    );
    const sight = sightOf(state, 'A');
    expect(sight.champions[2]).toBe(0);
    expect(sight.champions[3]).toBe(1);
    const out = redactFor(state, 'A', sight);
    expect(out.projectiles.find((p) => p.id === bolt)?.hitIds).toEqual([3, 1]);
    expect(out.casts.find((c) => c.id === 20)?.credited).toEqual([3, 1]);
    expect(out.casts.find((c) => c.id === 21)?.credited).toEqual([3]);
    // The input keeps what it had, and the copy shares no array with it.
    expect(spawned.hitIds).toEqual([2, 3, 1]);
    expect(state.casts.find((c) => c.id === 20)?.credited).toEqual([3, 2, 1]);
  });

  it('keeps the rest of the state: tick, match, arena, kits, nextEntityId', () => {
    const state = scene();
    const out = redactFor(state, 'A', sightOf(state, 'A'));
    expect(out.tick).toBe(state.tick);
    expect(out.rng).toBe(state.rng);
    expect(out.match).toEqual(state.match);
    expect(out.arena).toBe(state.arena);
    expect(out.kits).toBe(state.kits);
    expect(out.nextEntityId).toBe(state.nextEntityId);
  });
});

describe('redactFor: a copy, and fog off', () => {
  it('leaves the input state untouched, and shares no object with it', () => {
    const state = scene();
    load(champion(state, 2));
    state.casts.push({ id: 20, casterId: 2, slot: 'M1', ex: false, credited: [] });
    const before = cloneState(state);
    const sumBefore = checksum(state);
    const sight = sightOf(state, 'A');
    const out = redactFor(state, 'A', sight);
    expect(state).toEqual(before);
    expect(checksum(state)).toBe(sumBefore);
    for (let i = 0; i < state.champions.length; i++) {
      expect(out.champions[i]).not.toBe(state.champions[i]);
    }
    expect(out.match).not.toBe(state.match);
    // Changing the copy never reaches the input.
    champion(out, 0).statuses.push({ type: 'stun', sourceId: 0, slot: null, remainingTicks: 1 });
    expect(state).toEqual(before);
  });

  it('can be called twice on one state, one team after the other, with the same answers', () => {
    const state = scene();
    const a1 = redactFor(state, 'A', sightOf(state, 'A'));
    const b = redactFor(state, 'B', sightOf(state, 'B'));
    const a2 = redactFor(state, 'A', sightOf(state, 'A'));
    expect(a2).toEqual(a1);
    expect(b.hidden).not.toEqual(a1.hidden);
  });

  it('with everything seen has an empty hidden and the content of the input', () => {
    const state = scene();
    place(state, 2, 8, 6);
    const sight = sightOf(state, 'A');
    expect(sight.champions[2]).toBe(1);
    expect(sight.champions[3]).toBe(1);
    const out = redactFor(state, 'A', sight);
    expect(out.hidden).toEqual([]);
    expect(checksum(withoutHidden(out))).toBe(checksum(state));
  });

  it('with the fog off returns everything, with an empty hidden, even for marks of 0', () => {
    const state = scene();
    state.match!.phase = 'roundEnd';
    load(champion(state, 2));
    const sight = sightOf(state, 'A');
    expect(sight.fog).toBe(false);
    sight.champions.fill(0);
    sight.projectiles.fill(0);
    sight.areas.fill(0);
    debug.spawnProjectile(state, {
      ownerId: 2,
      x: 6,
      y: 0,
      dirX: 1,
      dirY: 0,
      speed: 1,
      radius: 0.2,
      lifetimeTicks: 50,
      pierce: false,
      effects: [],
    });
    state.events = [];
    const out = redactFor(state, 'A', sight);
    expect(out.hidden).toEqual([]);
    expect(out.projectiles).toHaveLength(1);
    expect(checksum(withoutHidden(out))).toBe(checksum(state));
  });

  it('with no match flow (free play) returns everything', () => {
    const state = createMatch(config2v2(), pillar, 1);
    place(state, 2, 8, 0);
    const sight = sightOf(state, 'A');
    expect(sight.fog).toBe(false);
    const out = redactFor(state, 'A', sight);
    expect(out.hidden).toEqual([]);
    expect(champion(out, 2).x).toBe(8);
  });
});

describe('checksum of a redacted state', () => {
  it('is defined, stable, and covers hidden, with no change for a state without it', () => {
    const state = scene();
    const sumOfInput = checksum(state);
    const a = redactFor(state, 'A', sightOf(state, 'A'));
    const b = redactFor(state, 'A', sightOf(state, 'A'));
    expect(checksum(a)).toBe(checksum(b));
    expect(checksum(a)).not.toBe(sumOfInput);
    // Which champions are hidden is part of it.
    const other = cloneState(a);
    other.hidden = [];
    expect(checksum(other)).not.toBe(checksum(a));
    // And a state that has no `hidden` key has the checksum it always had.
    expect('hidden' in state).toBe(false);
    expect(checksum(state)).toBe(sumOfInput);
  });
});
