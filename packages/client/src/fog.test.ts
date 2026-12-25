import {
  createMatch,
  debug,
  eventClass,
  filterEventsFor,
  type GameState,
  type SimEvent,
} from '@claudeline/sim';
import { describe, expect, it } from 'vitest';
import { Fog, delivered, drawnMask, showChampions } from './fog';
import { HIDDEN, PLAYERS, SEEN, arena, place, scene } from './fog-scene';

function marks(array: Uint8Array | undefined, n: number): number[] | undefined {
  return array === undefined ? undefined : Array.from(array.subarray(0, n));
}

describe('Fog.fromServer', () => {
  it('marks the champions that `hidden` names unseen, and every projectile and area seen', () => {
    const state = scene();
    const shot = debug.spawnProjectile(state, {
      ownerId: 2,
      x: 8,
      y: 0,
      dirX: 1,
      dirY: 0,
      speed: 1,
      radius: 0.2,
      lifetimeTicks: 50,
      pierce: false,
      effects: [],
    });
    expect(shot).not.toBeNull();
    state.hidden = [3];
    const fog = new Fog('A', true);
    fog.fromServer(state);
    expect(fog.sight.fog).toBe(true);
    expect(marks(fog.championMarks(), 4)).toEqual([1, 1, 1, 0]);
    expect(marks(fog.projectileMarks(), state.projectiles.length)).toEqual(state.projectiles.map(() => 1));
    // The next snapshot's list replaces the last one's.
    state.hidden = [2];
    fog.fromServer(state);
    expect(marks(fog.championMarks(), 4)).toEqual([1, 1, 0, 1]);
  });

  it('applies in the round phase only, as the sim decides it', () => {
    const state = scene();
    state.hidden = [2];
    const fog = new Fog('A', true);
    for (const phase of ['warmup', 'roundEnd', 'matchEnd'] as const) {
      (state.match as NonNullable<GameState['match']>).phase = phase;
      fog.fromServer(state);
      expect(fog.championMarks(), phase).toBeUndefined();
    }
  });
});

describe('Fog.update', () => {
  it('marks the champion behind the blocker unseen and the others seen', () => {
    const state = scene();
    const fog = new Fog('A', true);
    fog.update(state);
    expect(fog.sight.fog).toBe(true);
    expect(marks(fog.championMarks(), 4)).toEqual([1, 1, 0, 1]);
  });

  it('shows an enemy again when an ally moves to where it is seen', () => {
    const state = scene();
    const fog = new Fog('A', true);
    fog.update(state);
    expect(marks(fog.championMarks(), 4)).toEqual([1, 1, 0, 1]);
    place(state, 0, -8, 4);
    fog.update(state);
    expect(marks(fog.championMarks(), 4)).toEqual([1, 1, 1, 1]);
  });

  it('draws everything with the fog off: no marks are read, and the sight is never computed', () => {
    const state = scene();
    const fog = new Fog('A', false);
    fog.update(state);
    expect(fog.sight.fog).toBe(false);
    expect(fog.championMarks()).toBeUndefined();
    expect(fog.projectileMarks()).toBeUndefined();
    expect(fog.areaMarks()).toBeUndefined();
  });

  it('draws everything outside the round phase, the warmup included', () => {
    const state = createMatch(
      { teamSize: 2, roundsToWin: 3, players: [...PLAYERS] },
      arena,
      1,
    );
    expect(state.match?.phase).toBe('warmup');
    place(state, 2, 8, 0);
    const fog = new Fog('A', true);
    fog.update(state);
    expect(fog.sight.fog).toBe(false);
    expect(fog.championMarks()).toBeUndefined();
  });

  it('while the local champion is dead the sight is the living allies', () => {
    const state = scene();
    const fog = new Fog('A', true);
    // Champion 0 is dead and stands where she sees champion 2; champion 1 stands where it is hidden.
    place(state, 0, -8, 4);
    const dead = state.champions[0];
    if (dead) dead.alive = false;
    fog.update(state);
    expect(marks(fog.championMarks(), 4)).toEqual([1, 1, 0, 1]);
    // The living ally moves to where it sees champion 2.
    place(state, 1, -8, 4);
    fog.update(state);
    expect(marks(fog.championMarks(), 4)).toEqual([1, 1, 1, 1]);
  });

  it('hides an enemy projectile and an enemy area whose centre is unseen, and shows a seen one', () => {
    const state = scene();
    const shot = (ownerId: number, at: { x: number; y: number }): number =>
      debug.spawnProjectile(state, {
        ownerId,
        x: at.x,
        y: at.y,
        dirX: 1,
        dirY: 0,
        speed: 1,
        radius: 0.2,
        lifetimeTicks: 50,
        pierce: false,
        effects: [],
      });
    const zone = (ownerId: number, at: { x: number; y: number }): number =>
      debug.spawnArea(state, {
        ownerId,
        x: at.x,
        y: at.y,
        radius: 1,
        durationTicks: 50,
        intervalTicks: 10,
        targets: 'enemies',
        effects: [],
      });
    shot(2, HIDDEN);
    shot(3, SEEN);
    shot(0, HIDDEN);
    zone(2, HIDDEN);
    zone(3, SEEN);
    const fog = new Fog('A', true);
    fog.update(state);
    expect(marks(fog.projectileMarks(), 3)).toEqual([0, 1, 1]);
    expect(marks(fog.areaMarks(), 2)).toEqual([0, 1]);
  });
});

// The sound and the rings follow the events the team is sent. `filterEventsFor` (F2) is the rule the
// online path will use; the client's gate allocates nothing, so it is its own code, and this table pins
// it to the same answer on every one of the 26 event types in every combination of seen, hidden, ally and
// unknown that the type's fields can take.
describe('delivered', () => {
  // Ids: an ally (0), a seen enemy (3), a hidden enemy (2) and one that is no champion (-1).
  const IDS = [0, 3, 2, -1];
  const POINTS = [SEEN, HIDDEN];

  function events(state: GameState): SimEvent[] {
    const bolt = (ownerId: number, at: { x: number; y: number }): number =>
      debug.spawnProjectile(state, {
        ownerId,
        x: at.x,
        y: at.y,
        dirX: 1,
        dirY: 0,
        speed: 1,
        radius: 0.2,
        lifetimeTicks: 50,
        pierce: false,
        effects: [],
      });
    const zone = (ownerId: number, at: { x: number; y: number }): number =>
      debug.spawnArea(state, {
        ownerId,
        x: at.x,
        y: at.y,
        radius: 1,
        durationTicks: 50,
        intervalTicks: 10,
        targets: 'enemies',
        effects: [],
      });
    // Live entities of every owner at both places, so a projectile or area id names a team and a mark.
    const projectiles = [bolt(0, SEEN), bolt(0, HIDDEN), bolt(2, SEEN), bolt(2, HIDDEN), bolt(3, SEEN)];
    const areas = [zone(0, SEEN), zone(0, HIDDEN), zone(2, SEEN), zone(2, HIDDEN), zone(3, SEEN)];
    const out: SimEvent[] = [];
    out.push({ type: 'roundStarted', round: 1 } as unknown as SimEvent);
    for (const type of ['suddenDeathStarted', 'matchEnded'] as const) out.push({ type } as unknown as SimEvent);
    out.push({ type: 'roundEnded', winner: 'A' } as unknown as SimEvent);
    out.push({ type: 'orbSpawn' } as unknown as SimEvent);
    for (const a of IDS) {
      for (const b of IDS) {
        out.push({ type: 'death', targetId: a, sourceId: b });
        out.push({ type: 'orbTaken', championId: a, amount: 20, energy: 50 } as unknown as SimEvent);
        out.push({ type: 'damage', targetId: a, sourceId: b, amount: 5, health: 80 });
        out.push({ type: 'heal', targetId: a, sourceId: b, amount: 5, health: 80 });
        out.push({ type: 'statusApplied', targetId: a, sourceId: b, slot: null, status: 'slowed', remainingTicks: 5 } as unknown as SimEvent);
        out.push({ type: 'statusExpired', targetId: a, sourceId: b, slot: null, status: 'slowed', reason: 'expired' } as unknown as SimEvent);
        out.push({ type: 'shieldAbsorbed', targetId: a, sourceId: b, amount: 5, absorbLeft: 0 });
        out.push({ type: 'castStarted', championId: a, slot: 'M1' } as unknown as SimEvent);
        out.push({ type: 'castFired', championId: a, slot: 'M1' } as unknown as SimEvent);
        out.push({ type: 'castInterrupted', championId: a, slot: 'M1' } as unknown as SimEvent);
        out.push({ type: 'energyGained', championId: a, targetId: b, amount: 5 } as unknown as SimEvent);
        for (const p of POINTS) {
          out.push({ type: 'projectileSpawned', projectileId: 1, ownerId: a, x: p.x, y: p.y, vx: 1, vy: 0, radius: 0.2 });
          out.push({ type: 'projectileHit', projectileId: 1, ownerId: a, targetId: b, x: p.x, y: p.y });
          out.push({ type: 'areaSpawned', areaId: 1, ownerId: a, x: p.x, y: p.y, radius: 1 });
          out.push({ type: 'dashStarted', championId: a, x: p.x, y: p.y } as unknown as SimEvent);
          out.push({ type: 'dashEnded', championId: a, x: p.x, y: p.y } as unknown as SimEvent);
          out.push({ type: 'meleeArc', ownerId: a, x: p.x, y: p.y, dirX: 1, dirY: 0, radius: 2, cosHalfAngle: 0.5, targetIds: [b] });
          for (const q of POINTS) {
            out.push({ type: 'teleport', championId: a, fromX: p.x, fromY: p.y, toX: q.x, toY: q.y, blocked: false });
          }
        }
        out.push({ type: 'areaTick', areaId: 1, targetIds: [a, b] });
      }
    }
    for (const id of projectiles) {
      for (const p of POINTS) {
        out.push({ type: 'projectileExpired', projectileId: id, reason: 'lifetime', x: p.x, y: p.y });
      }
    }
    for (const id of areas) {
      out.push({ type: 'areaExpired', areaId: id });
      for (const a of IDS) out.push({ type: 'areaTick', areaId: id, targetIds: [a] });
    }
    return out;
  }

  /**
   * The batches the gate is judged on: each event alone, and the expiries of an entity the step removed (it is no
   * longer in the state, so its owner is known only from the spawn of the same batch) with and without that spawn.
   */
  function cases(state: GameState): SimEvent[][] {
    const out = events(state).map((event) => [event]);
    for (const p of POINTS) {
      const expired: SimEvent = { type: 'projectileExpired', projectileId: 900, reason: 'obstacle', x: p.x, y: p.y };
      out.push([expired]);
      for (const owner of IDS) {
        out.push([{ type: 'projectileSpawned', projectileId: 900, ownerId: owner, x: p.x, y: p.y, vx: 1, vy: 0, radius: 0.2 }, expired]);
      }
    }
    out.push([{ type: 'areaExpired', areaId: 901 }]);
    for (const p of POINTS) {
      for (const owner of IDS) {
        out.push([
          { type: 'areaSpawned', areaId: 901, ownerId: owner, x: p.x, y: p.y, radius: 1 },
          { type: 'areaExpired', areaId: 901 },
        ]);
      }
    }
    return out;
  }

  it('covers every event type of the sim', () => {
    const state = scene();
    const types = new Set(cases(state).flat().map((event) => event.type));
    const classes: Record<SimEvent['type'], true> = {
      roundStarted: true, suddenDeathStarted: true, roundEnded: true, matchEnded: true, orbSpawn: true,
      death: true, orbTaken: true, damage: true, heal: true, statusApplied: true, statusExpired: true,
      shieldAbsorbed: true, castStarted: true, castFired: true, castInterrupted: true, energyGained: true,
      projectileSpawned: true, projectileHit: true, projectileExpired: true, areaSpawned: true, areaTick: true,
      areaExpired: true, meleeArc: true, teleport: true, dashStarted: true, dashEnded: true,
    };
    expect([...types].sort()).toEqual(Object.keys(classes).sort());
  });

  it('gives the verdict of filterEventsFor on every event, with its batch as the context', () => {
    for (const team of ['A', 'B'] as const) {
      const state = scene();
      const fog = new Fog(team, true);
      const batches = cases(state);
      fog.update(state);
      let delivering = 0;
      for (const batch of batches) {
        const event = batch[batch.length - 1] as SimEvent;
        state.events = batch;
        // The events before the last are spawns, which are judged by themselves: the last event came through
        // when the batch gives one event more than the batch without it.
        const want =
          filterEventsFor(state, team, fog.sight, batch).length >
          filterEventsFor(state, team, fog.sight, batch.slice(0, -1)).length;
        if (want) delivering += 1;
        expect(delivered(state, fog, event), `team ${team}: ${JSON.stringify(batch)}`).toBe(want);
      }
      expect(delivering, 'the corpus has events of every verdict').toBeGreaterThan(batches.length / 4);
      expect(delivering).toBeLessThan(batches.length);
    }
  });

  it('delivers everything with the fog off', () => {
    const state = scene();
    const fog = new Fog('A', false);
    fog.update(state);
    for (const event of events(state)) expect(delivered(state, fog, event)).toBe(true);
  });

  it('delivers every public event whole, and an ally event of every class', () => {
    const state = scene();
    const fog = new Fog('A', true);
    fog.update(state);
    for (const event of events(state)) {
      if (eventClass(event.type) === 'public') expect(delivered(state, fog, event), event.type).toBe(true);
    }
  });
});

describe('showChampions', () => {
  const views = (n: number): { visible: boolean }[] => Array.from({ length: n }, () => ({ visible: true }));

  it('hides the view of a champion whose mark is 0 and gives the mask of the drawn ones', () => {
    const list = views(4);
    const mask = showChampions(list, Uint8Array.of(1, 1, 0, 1));
    expect(list.map((view) => view.visible)).toEqual([true, true, false, true]);
    expect(mask).toBe(0b1011);
  });

  it('shows it again when its mark turns to 1', () => {
    const list = views(4);
    showChampions(list, Uint8Array.of(1, 1, 0, 1));
    expect(showChampions(list, Uint8Array.of(1, 1, 1, 1))).toBe(0b1111);
    expect(list.every((view) => view.visible)).toBe(true);
  });

  it('draws every view when there are no marks, the fog being off', () => {
    const list = views(3);
    list[1]!.visible = false;
    expect(showChampions(list, undefined)).toBe(0b111);
    expect(list.every((view) => view.visible)).toBe(true);
  });

  it('writes a view only when its visibility changes', () => {
    const list = views(3);
    let writes = 0;
    for (const view of list) {
      let value = view.visible;
      Object.defineProperty(view, 'visible', {
        get: () => value,
        set: (next: boolean) => {
          writes += 1;
          value = next;
        },
      });
    }
    const marks = Uint8Array.of(1, 0, 1);
    showChampions(list, marks);
    expect(writes, 'the first call hides one').toBe(1);
    for (let i = 0; i < 5; i++) showChampions(list, marks);
    expect(writes, 'five steady calls').toBe(1);
  });
});

describe('drawnMask', () => {
  it('gives the bit of each champion whose mark is 1, as showChampions does', () => {
    const list = Array.from({ length: 4 }, () => ({ visible: true }));
    const marks = Uint8Array.of(1, 1, 0, 1);
    expect(drawnMask(marks, 4)).toBe(0b1011);
    expect(drawnMask(marks, 4)).toBe(showChampions(list, marks));
  });

  it('reads only the first `count` marks, the record being longer than the state', () => {
    expect(drawnMask(Uint8Array.of(1, 0, 1, 1, 1, 1, 1, 1), 2)).toBe(0b01);
  });

  it('is every champion when there are no marks, the fog being off', () => {
    expect(drawnMask(undefined, 4)).toBe(0b1111);
  });
});
