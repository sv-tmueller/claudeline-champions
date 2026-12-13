// The event filter of fog of war F2 (design section 5.1): `filterEventsFor` delivers a batch to one
// team by the class of each event. The table below has a case for every one of the 26 event types
// (delivered, dropped and, where the class has one, altered), on the scene of `redact-scene.ts`.
import { describe, expect, it } from 'vitest';
import { cloneState, debug, eventClass, filterEventsFor, lineOfSight, redactFor } from '../src/index';
import type { EventClass, GameState, SimEvent } from '../src/index';
import { champion } from './helpers';
import { scene, sightOf } from './redact-scene';

// The classes of design section 5.1, written again here so that the code's own table is checked
// against the design and not against itself.
const SPEC_CLASS: Record<SimEvent['type'], EventClass> = {
  roundStarted: 'public',
  suddenDeathStarted: 'public',
  roundEnded: 'public',
  matchEnded: 'public',
  orbSpawn: 'public',
  death: 'public',
  orbTaken: 'public',
  damage: 'champion',
  heal: 'champion',
  statusApplied: 'champion',
  statusExpired: 'champion',
  shieldAbsorbed: 'champion',
  castStarted: 'champion',
  castFired: 'champion',
  castInterrupted: 'champion',
  energyGained: 'champion',
  projectileSpawned: 'place',
  projectileHit: 'place',
  projectileExpired: 'place',
  areaSpawned: 'place',
  areaTick: 'place',
  areaExpired: 'place',
  meleeArc: 'place',
  teleport: 'place',
  dashStarted: 'place',
  dashEnded: 'place',
};

/** The types whose class alters an event it delivers (5.1), so each needs an altered case. */
const ALTERED = new Set<SimEvent['type']>([
  'orbTaken',
  'energyGained',
  'projectileHit',
  'areaTick',
  'meleeArc',
]);

/** A point that team A sees from its champions at (-8, 0) and (-8, 0.5), and one the pillar hides. */
const SEEN = { x: 0, y: 5 };
const HIDDEN = { x: 8.5, y: 0.2 };
type At = { x: number; y: number };

interface Case {
  name: string;
  input: SimEvent[];
  expected: SimEvent[];
}

function bolt(state: GameState, ownerId: number, x: number, y: number): number {
  return debug.spawnProjectile(state, {
    ownerId,
    x,
    y,
    dirX: 1,
    dirY: 0,
    speed: 1,
    radius: 0.2,
    lifetimeTicks: 50,
    pierce: false,
    effects: [],
  });
}

function zone(state: GameState, ownerId: number, x: number, y: number): number {
  return debug.spawnArea(state, {
    ownerId,
    x,
    y,
    radius: 1,
    durationTicks: 50,
    intervalTicks: 10,
    targets: 'enemies',
    effects: [],
  });
}

/** The scene with a bolt and an area of an unseen enemy, of a seen enemy and of an ally. */
function eventScene() {
  const state = scene();
  const ids = {
    hiddenBolt: bolt(state, 2, 6, 0),
    seenBolt: bolt(state, 3, 6, 6),
    allyBolt: bolt(state, 0, -6, 0),
    hiddenArea: zone(state, 2, 6, 0),
    seenArea: zone(state, 3, 6, 6),
    allyArea: zone(state, 0, -6, 0),
  };
  state.events = [];
  return { state, ids };
}

type Ids = ReturnType<typeof eventScene>['ids'];

const same = (name: string, event: SimEvent): Case => ({ name, input: [event], expected: [event] });
const gone = (name: string, event: SimEvent): Case => ({ name, input: [event], expected: [] });
const alter = (name: string, event: SimEvent, expected: SimEvent): Case => ({
  name,
  input: [event],
  expected: [expected],
});

const spawnBolt = (id: number, ownerId: number, at: At): SimEvent => ({
  type: 'projectileSpawned',
  projectileId: id,
  ownerId,
  ...at,
  vx: 1,
  vy: 0,
  radius: 0.2,
});
const spawnArea = (id: number, ownerId: number, at: At): SimEvent => ({
  type: 'areaSpawned',
  areaId: id,
  ownerId,
  ...at,
  radius: 1,
});
const expireBolt = (id: number, at: At): SimEvent => ({
  type: 'projectileExpired',
  projectileId: id,
  reason: 'lifetime',
  ...at,
});
const expireArea = (areaId: number): SimEvent => ({ type: 'areaExpired', areaId });
const hit = (ownerId: number, targetId: number, at: At): SimEvent => ({
  type: 'projectileHit',
  projectileId: 900,
  ownerId,
  targetId,
  ...at,
});
const arc = (ownerId: number, targetIds: number[], at: At): SimEvent => ({
  type: 'meleeArc',
  ownerId,
  ...at,
  dirX: 1,
  dirY: 0,
  radius: 2,
  cosHalfAngle: 0.5,
  targetIds,
});
const tick = (areaId: number, targetIds: number[]): SimEvent => ({
  type: 'areaTick',
  areaId,
  targetIds,
});
const damage = (targetId: number, sourceId: number): SimEvent => ({
  type: 'damage',
  targetId,
  sourceId,
  amount: 7,
  health: 53,
});
const heal = (targetId: number, sourceId: number): SimEvent => ({
  type: 'heal',
  targetId,
  sourceId,
  amount: 7,
  health: 53,
});
const applied = (targetId: number, sourceId: number): SimEvent => ({
  type: 'statusApplied',
  targetId,
  sourceId,
  slot: 'Q',
  status: 'stun',
  remainingTicks: 9,
});
const expired = (targetId: number, sourceId: number): SimEvent => ({
  type: 'statusExpired',
  targetId,
  sourceId,
  slot: 'Q',
  status: 'stun',
  reason: 'expired',
});
const absorbed = (targetId: number, sourceId: number): SimEvent => ({
  type: 'shieldAbsorbed',
  targetId,
  sourceId,
  amount: 4,
  absorbLeft: 6,
});
const started = (championId: number): SimEvent => ({
  type: 'castStarted',
  championId,
  castId: 30,
  slot: 'E',
  ex: false,
  windupTicks: 6,
  cost: 0,
});
const fired = (championId: number): SimEvent => ({
  type: 'castFired',
  championId,
  castId: 30,
  slot: 'E',
  ex: false,
});
const interrupted = (championId: number): SimEvent => ({
  type: 'castInterrupted',
  championId,
  castId: 30,
  slot: 'E',
  ex: false,
  reason: 'stun',
});
const gained = (championId: number, targetId: number): SimEvent => ({
  type: 'energyGained',
  championId,
  castId: 30,
  targetId,
  amount: 8,
  energy: 40,
});
const taken = (championId: number, amount = 25, energy = 80): SimEvent => ({
  type: 'orbTaken',
  round: 1,
  championId,
  amount,
  energy,
});
const teleport = (championId: number, from: At, to: At): SimEvent => ({
  type: 'teleport',
  championId,
  fromX: from.x,
  fromY: from.y,
  toX: to.x,
  toY: to.y,
  blocked: false,
});
const dashStart = (championId: number, at: At): SimEvent => ({
  type: 'dashStarted',
  championId,
  ...at,
  dirX: 1,
  dirY: 0,
  distance: 3,
  ticks: 6,
});
const dashEnd = (championId: number, at: At): SimEvent => ({
  type: 'dashEnded',
  championId,
  ...at,
  reason: 'complete',
});

/** Champions 0 and 1 are allies of team A, 3 is a seen enemy and 2 an unseen one. */
function aboutTarget(make: (target: number, source: number) => SimEvent): Case[] {
  return [
    same('an ally is the target', make(0, 2)),
    same('a seen enemy is the target', make(3, 0)),
    gone('an unseen enemy is the target', make(2, 0)),
  ];
}

function aboutChampion(make: (championId: number) => SimEvent): Case[] {
  return [
    same('the champion is an ally', make(1)),
    same('the champion is a seen enemy', make(3)),
    gone('the champion is an unseen enemy', make(2)),
  ];
}

/** One list of cases for each event type; a record, so a 27th type is a type error until it has cases. */
function casesOf(ids: Ids): Record<SimEvent['type'], Case[]> {
  return {
    roundStarted: [same('always', { type: 'roundStarted', round: 2 })],
    suddenDeathStarted: [same('always', { type: 'suddenDeathStarted', round: 2, radius: 12 })],
    roundEnded: [
      same('always', { type: 'roundEnded', round: 2, winner: 'B', scoreA: 1, scoreB: 1 }),
    ],
    matchEnded: [same('always', { type: 'matchEnded', winner: 'B', scoreA: 1, scoreB: 3 })],
    orbSpawn: [same('always', { type: 'orbSpawn', round: 2, x: 0, y: 2.5 })],
    death: [
      same('an ally dies', { type: 'death', targetId: 0, sourceId: 2 }),
      same('an unseen enemy dies', { type: 'death', targetId: 2, sourceId: 3 }),
    ],
    orbTaken: [
      same('an ally takes it', taken(1)),
      alter('an unseen enemy takes it', taken(2), taken(2, 0, 0)),
      alter('a seen enemy takes it', taken(3), taken(3, 0, 0)),
    ],
    damage: aboutTarget(damage),
    heal: aboutTarget(heal),
    statusApplied: aboutTarget(applied),
    statusExpired: aboutTarget(expired),
    shieldAbsorbed: aboutTarget(absorbed),
    castStarted: aboutChampion(started),
    castFired: aboutChampion(fired),
    castInterrupted: aboutChampion(interrupted),
    energyGained: [
      same('an allied caster, an ally the target', gained(0, 1)),
      same('an allied caster, a seen enemy the target', gained(0, 3)),
      alter('an allied caster, an unseen enemy the target', gained(0, 2), gained(0, -1)),
      gone('a seen enemy is the caster', gained(3, 0)),
      gone('an unseen enemy is the caster', gained(2, 0)),
    ],
    projectileSpawned: [
      same('an ally fires at an unseen point', spawnBolt(901, 0, HIDDEN)),
      same('an enemy fires at a seen point', spawnBolt(902, 2, SEEN)),
      gone('an enemy fires at an unseen point', spawnBolt(903, 3, HIDDEN)),
    ],
    projectileHit: [
      same('an ally is the target, at an unseen point', hit(2, 0, HIDDEN)),
      same('a seen enemy is hit at a seen point', hit(3, 3, SEEN)),
      alter('an ally hits an unseen enemy', hit(0, 2, HIDDEN), hit(0, -1, HIDDEN)),
      alter('an unseen enemy is hit at a seen point', hit(3, 2, SEEN), hit(3, -1, SEEN)),
      gone('two enemies at an unseen point', hit(2, 3, HIDDEN)),
    ],
    projectileExpired: [
      same('a seen point', expireBolt(904, SEEN)),
      same('an ally bolt in the state, at an unseen point (a batch `step` never emits: it removes the entity with its expiry)', expireBolt(ids.allyBolt, HIDDEN)),
      gone('an enemy bolt in the state, at an unseen point (a batch `step` never emits: it removes the entity with its expiry)', expireBolt(ids.hiddenBolt, HIDDEN)),
      gone('a bolt in neither the state nor the batch, at an unseen point', expireBolt(905, HIDDEN)),
      {
        name: 'a bolt that is gone, spawned by an ally in the batch, ends at an unseen point',
        input: [spawnBolt(906, 1, SEEN), expireBolt(906, HIDDEN)],
        expected: [spawnBolt(906, 1, SEEN), expireBolt(906, HIDDEN)],
      },
    ],
    areaSpawned: [
      same('an ally owns it, at an unseen point', spawnArea(907, 1, HIDDEN)),
      same('an enemy owns it, at a seen point', spawnArea(908, 3, SEEN)),
      gone('an enemy owns it, at an unseen point', spawnArea(909, 2, HIDDEN)),
    ],
    areaTick: [
      alter(
        'a seen area cuts its targets to the delivered champions',
        tick(ids.seenArea, [0, 3, 2]),
        tick(ids.seenArea, [0, 3]),
      ),
      alter(
        'an unseen area that reaches an ally',
        tick(ids.hiddenArea, [0, 2]),
        tick(ids.hiddenArea, [0]),
      ),
      alter('an ally area', tick(ids.allyArea, [2, 3]), tick(ids.allyArea, [3])),
      gone('an unseen area with no ally in reach', tick(ids.hiddenArea, [2])),
    ],
    areaExpired: [
      same('an ally area in the state (a batch `step` never emits: it removes the entity with its expiry)', expireArea(ids.allyArea)),
      same('a seen area in the state (a batch `step` never emits: it removes the entity with its expiry)', expireArea(ids.seenArea)),
      gone('an unseen area in the state (a batch `step` never emits: it removes the entity with its expiry)', expireArea(ids.hiddenArea)),
      gone('an area in neither the state nor the batch', expireArea(910)),
      {
        name: 'an area that is gone, spawned in the batch by an ally',
        input: [spawnArea(911, 0, HIDDEN), expireArea(911)],
        expected: [spawnArea(911, 0, HIDDEN), expireArea(911)],
      },
      {
        name: 'an area that is gone, spawned in the batch by an enemy at an unseen point',
        input: [spawnArea(912, 2, HIDDEN), expireArea(912)],
        expected: [],
      },
      {
        name: 'an area that is gone, spawned in the batch by an enemy at a seen point',
        input: [spawnArea(913, 3, SEEN), expireArea(913)],
        expected: [spawnArea(913, 3, SEEN), expireArea(913)],
      },
    ],
    meleeArc: [
      alter(
        'an ally swings; the target list is cut to the delivered champions',
        arc(0, [2, 3], { x: -7, y: 0 }),
        arc(0, [3], { x: -7, y: 0 }),
      ),
      same('a seen enemy hits an ally', arc(3, [0], { x: 8, y: 6 })),
      alter(
        'an unseen enemy hits two allies through the wall: its point is zeroed',
        arc(2, [0, 1], { x: 8, y: 0 }),
        arc(2, [0, 1], { x: 0, y: 0 }),
      ),
      alter(
        'an unseen enemy swings at a seen point: the point is zeroed',
        arc(2, [], SEEN),
        arc(2, [], { x: 0, y: 0 }),
      ),
      gone('an unseen enemy swings at an unseen point and hits no ally', arc(2, [3], HIDDEN)),
    ],
    teleport: [
      same('an ally, from and to unseen points', teleport(0, HIDDEN, HIDDEN)),
      same('a seen enemy, from and to seen points', teleport(3, SEEN, { x: 1, y: 6 })),
      gone('an enemy from a seen point to an unseen one', teleport(3, SEEN, HIDDEN)),
      gone('an enemy from an unseen point to a seen one', teleport(2, HIDDEN, SEEN)),
      gone('an enemy, both points unseen', teleport(2, HIDDEN, { x: 8, y: 0.3 })),
    ],
    dashStarted: [
      same('an ally at an unseen point', dashStart(1, HIDDEN)),
      same('an enemy at a seen point', dashStart(3, SEEN)),
      gone('an enemy at an unseen point', dashStart(2, HIDDEN)),
    ],
    dashEnded: [
      same('an ally at an unseen point', dashEnd(1, HIDDEN)),
      same('an enemy at a seen point', dashEnd(3, SEEN)),
      gone('an enemy at an unseen point', dashEnd(2, HIDDEN)),
    ],
  };
}

const TYPES = Object.keys(SPEC_CLASS) as SimEvent['type'][];

describe('the classes of the events (5.1)', () => {
  it('has 26 event types, each in the class the design gives it', () => {
    expect(TYPES).toHaveLength(26);
    for (const type of TYPES) expect(eventClass(type), type).toBe(SPEC_CLASS[type]);
  });

});

describe('filterEventsFor', () => {
  it('has a scene where the points are what the cases say', () => {
    const { state } = eventScene();
    const sight = sightOf(state, 'A');
    expect([0, 1, 3].map((id) => sight.champions[id])).toEqual([1, 1, 1]);
    expect(sight.champions[2]).toBe(0);
    const seenFrom = (p: At) =>
      [0, 1].some((id) => lineOfSight(state, champion(state, id), p));
    expect(seenFrom(SEEN)).toBe(true);
    expect(seenFrom(HIDDEN)).toBe(false);
  });

  const { ids } = eventScene();
  const cases = casesOf(ids);

  for (const type of TYPES) {
    describe(`${type} (${SPEC_CLASS[type]})`, () => {
      it('has a delivered case, a dropped case unless it is public, and an altered case where its class has one', () => {
        const list = cases[type];
        const delivered = list.some((c) => c.expected.some((e) => e.type === type));
        const dropped = list.some(
          (c) => c.input.some((e) => e.type === type) && !c.expected.some((e) => e.type === type),
        );
        const altered = list.some((c) =>
          c.expected.some(
            (e) =>
              e.type === type &&
              !c.input.some((i) => JSON.stringify(i) === JSON.stringify(e)),
          ),
        );
        expect(delivered).toBe(true);
        expect(dropped).toBe(SPEC_CLASS[type] !== 'public');
        expect(altered).toBe(ALTERED.has(type));
      });

      for (const c of cases[type]) {
        it(c.name, () => {
          const { state } = eventScene();
          const sight = sightOf(state, 'A');
          const input = cloneState({ ...state, events: c.input }).events;
          const out = filterEventsFor(state, 'A', sight, c.input);
          expect(out).toEqual(c.expected);
          // The input is not changed.
          expect(c.input).toEqual(input);
        });
      }
    });
  }

  it('delivers an event it does not alter as the input object, and an altered one as a copy', () => {
    const { state } = eventScene();
    const sight = sightOf(state, 'A');
    const plain = damage(0, 2);
    const changed = taken(2);
    const [a, b] = filterEventsFor(state, 'A', sight, [plain, changed]);
    expect(a).toBe(plain);
    expect(b).not.toBe(changed);
    expect(changed).toEqual(taken(2));
  });

  it('keeps the order of the batch', () => {
    const { state } = eventScene();
    const sight = sightOf(state, 'A');
    const batch = [damage(0, 2), damage(2, 0), heal(1, 0), damage(3, 0), { type: 'roundStarted', round: 3 } as SimEvent];
    const out = filterEventsFor(state, 'A', sight, batch);
    expect(out).toEqual([batch[0], batch[2], batch[3], batch[4]]);
  });

  it('shows team B what team B sees', () => {
    const { state } = eventScene();
    // Team A's champions are behind the pillar from team B's champion 2, and champion 3 sees them,
    // so move champion 3 behind it as well.
    champion(state, 3).x = 8;
    champion(state, 3).y = 0.4;
    const sight = sightOf(state, 'B');
    expect(sight.champions[0]).toBe(0);
    expect(filterEventsFor(state, 'B', sight, [damage(0, 2), damage(2, 0)])).toEqual([damage(2, 0)]);
  });

  it('delivers everything whole with the fog off, an enemy taker of the orb included', () => {
    const { state } = eventScene();
    state.match!.phase = 'roundEnd';
    const sight = sightOf(state, 'A');
    expect(sight.fog).toBe(false);
    const batch = [damage(2, 0), taken(2), gained(3, 0), spawnBolt(1, 2, HIDDEN), arc(2, [0], { x: 8, y: 0 })];
    const out = filterEventsFor(state, 'A', sight, batch);
    expect(out).toEqual(batch);
    expect(out).not.toBe(batch);
  });
});

describe('redactFor and the events of the state', () => {
  it('holds the filtered events of the step, and leaves the input events alone', () => {
    const { state } = eventScene();
    state.events = [damage(0, 2), damage(2, 0), taken(2), spawnBolt(5, 2, HIDDEN)];
    const before = cloneState(state);
    const sight = sightOf(state, 'A');
    const out = redactFor(state, 'A', sight);
    expect(out.events).toEqual([damage(0, 2), taken(2, 0, 0)]);
    expect(out.events).toEqual(filterEventsFor(state, 'A', sight, state.events));
    expect(state).toEqual(before);
    expect(out.events[0]).not.toBe(state.events[0]);
  });
});
