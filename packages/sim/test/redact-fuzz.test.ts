// The fuzz of fog of war F2 (design section 12, the row of `redactFor`): seeded matches of several
// kits, both modes and the three arenas, with match flow on, played by a crude driver that walks at
// the nearest enemy, aims at it and presses buttons. At every step, for each team, nothing a hidden
// champion owns (position, health, energy) may be found in the redacted state or in a delivered
// event. The oracle is written from the fields of the events, not from the filter's own table.
import { describe, expect, it } from 'vitest';
import arena02Json from '../../../data/test-arenas/arena02.json';
import arena03Json from '../../../data/test-arenas/arena03.json';
import orbs from '../../../data/orbs.json';
import brimwickJson from '../../../data/kits/brimwick.json';
import durnhalJson from '../../../data/kits/durnhal.json';
import hargrimJson from '../../../data/kits/hargrim.json';
import lumethJson from '../../../data/kits/lumeth.json';
import ondrelJson from '../../../data/kits/ondrel.json';
import quillonJson from '../../../data/kits/quillon.json';
import skerrowJson from '../../../data/kits/skerrow.json';
import wrennaJson from '../../../data/kits/wrenna.json';
import ysmeerJson from '../../../data/kits/ysmeer.json';
import {
  Button,
  WARMUP_TICKS,
  checksum,
  createMatch,
  createTeamSight,
  filterEventsFor,
  lineOfSight,
  orbPointFor,
  parseArenaDef,
  redactFor,
  step,
  teamSight,
} from '../src/index';
import type {
  ArenaDef,
  GameState,
  MatchConfig,
  PlayerInput,
  SimEvent,
  TeamId,
} from '../src/index';
import { validateKit } from '../src/kit';
import { meleeArc } from '../src/melee';
import { nextRandom } from '../src/rng';
import { arena01, champion, input, openArena, place } from './helpers';
import { pillar } from './redact-scene';

const arena02 = parseArenaDef(arena02Json);
const arena03 = parseArenaDef(arena03Json);
const allKits = [
  hargrimJson,
  quillonJson,
  skerrowJson,
  lumethJson,
  ondrelJson,
  brimwickJson,
  wrennaJson,
  durnhalJson,
  ysmeerJson,
].map((json) => validateKit(json));

interface Scenario {
  name: string;
  arena: ArenaDef;
  /** The champions by player index: teamSize of team A, then teamSize of team B. */
  championIds: string[];
  seed: number;
}

const scenarios: Scenario[] = [
  {
    name: '2v2 on arena01',
    arena: arena01,
    championIds: ['hargrim', 'quillon', 'lumeth', 'skerrow'],
    seed: 11,
  },
  {
    name: '2v2 on arena02',
    arena: arena02,
    championIds: ['ondrel', 'brimwick', 'wrenna', 'durnhal'],
    seed: 12,
  },
  {
    name: '2v2 on arena03',
    arena: arena03,
    championIds: ['ysmeer', 'wrenna', 'hargrim', 'skerrow'],
    seed: 13,
  },
  {
    name: '3v3 on arena01',
    arena: arena01,
    championIds: ['hargrim', 'lumeth', 'wrenna', 'quillon', 'durnhal', 'ysmeer'],
    seed: 14,
  },
  {
    name: '3v3 on arena02',
    arena: arena02,
    championIds: ['skerrow', 'brimwick', 'ondrel', 'hargrim', 'wrenna', 'lumeth'],
    seed: 15,
  },
  {
    name: '3v3 on arena03',
    arena: arena03,
    championIds: ['durnhal', 'quillon', 'ysmeer', 'ondrel', 'skerrow', 'brimwick'],
    seed: 16,
  },
];

const TICKS_AFTER_WARMUP = 2400;

function matchOf(s: Scenario): GameState {
  const teamSize = (s.championIds.length / 2) as 2 | 3;
  const orb = orbPointFor(orbs, s.arena);
  const config: MatchConfig = {
    teamSize,
    roundsToWin: 2,
    ...(orb ? { energyOrb: orb } : {}),
    players: s.championIds.map((championId, i) => ({
      championId,
      team: i < teamSize ? 'A' : 'B',
    })),
  };
  return createMatch(config, s.arena, s.seed, allKits);
}

/** Walks at the nearest living enemy, aims at it, holds M1 and taps the other buttons. */
function drive(state: GameState, rng: { rng: number }): PlayerInput[] {
  return state.champions.map((c) => {
    let target = c;
    let best = Infinity;
    for (const other of state.champions) {
      if (other.team === c.team || !other.alive) continue;
      const d = (other.x - c.x) ** 2 + (other.y - c.y) ** 2;
      if (d < best) {
        best = d;
        target = other;
      }
    }
    const wander = nextRandom(rng) < 0.25;
    const axis = (delta: number): -1 | 0 | 1 => {
      if (wander) return nextRandom(rng) < 0.33 ? -1 : nextRandom(rng) < 0.5 ? 0 : 1;
      return Math.abs(delta) < 1 ? 0 : delta < 0 ? -1 : 1;
    };
    let buttons = nextRandom(rng) < 0.6 ? Button.M1 : 0;
    for (const bit of [Button.M2, Button.SPACE, Button.Q, Button.E, Button.R, Button.F]) {
      if (nextRandom(rng) < 0.04) buttons |= bit;
    }
    return {
      moveX: axis(target.x - c.x),
      moveY: axis(target.y - c.y),
      aimX: Math.round(target.x * 100),
      aimY: Math.round(target.y * 100),
      buttons,
    };
  });
}

/** Values long enough that finding one in a JSON text is no coincidence with a round arena number. */
function searchable(value: number): string | undefined {
  const text = String(value);
  return Math.abs(value) > 0.01 && text.replace(/[-.]/g, '').length >= 6 ? text : undefined;
}

/** Whether `text` holds the number `digits` as a whole number, not as the end of `-digits`. */
function containsNumber(text: string, digits: string): boolean {
  const escaped = digits.replace(/[.-]/g, '\\$&');
  return new RegExp(`(?<![-\\d.])${escaped}(?![\\d.])`).test(text);
}

/**
 * The problems with what team `team` was sent for one step, given the true state after it. A
 * hidden champion is one the redacted state lists in `hidden`; `shown` collects the coordinates
 * the team has legitimately been shown. Returns one message for each.
 */
function leaks(
  shown: Set<number>,
  fog: boolean,
  team: TeamId,
  state: GameState,
  redacted: GameState,
  delivered: readonly SimEvent[],
): string[] {
  const problems: string[] = [];
  // Without the fog everything is sent, and the energy in an enemy's event is no leak.
  if (!fog) return redacted.hidden?.length === 0 ? [] : ['hidden is not empty without the fog'];
  const hidden = redacted.hidden ?? [];
  const isHidden = (id: number) => hidden.includes(id);
  // A value that a champion of the team or a seen one has held in this match says nothing about a
  // hidden one that holds it now: the spawns are mirrored, so two champions share a coordinate to
  // the last digit, and a swing of one carries the coordinate that the other stands on.
  for (const c of redacted.champions) if (!isHidden(c.id)) shown.add(c.x).add(c.y);
  for (const p of [...redacted.projectiles, ...redacted.areas]) shown.add(p.x).add(p.y);
  for (const id of hidden) {
    const truth = champion(state, id);
    const seen = champion(redacted, id);
    for (const key of ['x', 'y', 'vx', 'vy', 'health', 'recoverable', 'energy'] as const) {
      if (seen[key] !== 0) problems.push(`champion ${id} ${key} is ${seen[key]} in the state`);
    }
    // The exact position, searched for in the text of everything sent (the arena and the kits
    // are the same objects as the input's and hold no champion).
    const sent = JSON.stringify({ ...redacted, arena: null, kits: null }) + JSON.stringify(delivered);
    for (const key of ['x', 'y'] as const) {
      const text = shown.has(truth[key]) ? undefined : searchable(truth[key]);
      if (text !== undefined && containsNumber(sent, text)) {
        problems.push(`champion ${id} ${key} ${text} is in the text`);
      }
    }
  }
  // The lists that name the champions a cast hit hold no hidden one (an ally's bolt or cast may have
  // hit an enemy the team does not see).
  for (const p of redacted.projectiles) {
    for (const id of p.hitIds) if (isHidden(id)) problems.push(`projectile ${p.id}: hitIds names ${id}`);
  }
  for (const c of redacted.casts) {
    for (const id of c.credited) if (isHidden(id)) problems.push(`cast ${c.id}: credited names ${id}`);
  }
  for (const e of delivered) {
    const where = `${e.type} at tick ${state.tick}`;
    switch (e.type) {
      case 'damage':
      case 'heal':
      case 'statusApplied':
      case 'statusExpired':
      case 'shieldAbsorbed':
        if (isHidden(e.targetId)) problems.push(`${where}: the target ${e.targetId} is hidden`);
        break;
      case 'castStarted':
      case 'castFired':
      case 'castInterrupted':
        if (isHidden(e.championId)) problems.push(`${where}: the champion ${e.championId} is hidden`);
        break;
      case 'energyGained':
        // The energy in it is the caster's: only an ally's may be sent.
        if (state.champions[e.championId]?.team !== team) {
          problems.push(`${where}: the energy of the enemy ${e.championId} is sent`);
        }
        if (isHidden(e.targetId)) problems.push(`${where}: the target ${e.targetId} is hidden`);
        break;
      case 'orbTaken':
        if (isHidden(e.championId) && (e.amount !== 0 || e.energy !== 0)) {
          problems.push(`${where}: the energy of ${e.championId} is sent`);
        }
        break;
      case 'teleport':
        // An enemy's blink is sent only when a living champion of the team has a clear line to both
        // of its points; an ally's is the team's own. Each point is read off the event's fields.
        if (state.champions[e.championId]?.team !== team) {
          for (const [end, x, y] of [
            ['from', e.fromX, e.fromY],
            ['to', e.toX, e.toY],
          ] as const) {
            const point = { x, y };
            const seen = state.champions.some(
              (c) => c.team === team && c.alive && lineOfSight(state, c, point),
            );
            if (!seen) problems.push(`${where}: the ${end} point of ${e.championId} is unseen`);
          }
        }
        break;
      case 'projectileHit':
        if (isHidden(e.targetId)) problems.push(`${where}: the target ${e.targetId} is hidden`);
        break;
      case 'areaTick':
        for (const id of e.targetIds) if (isHidden(id)) problems.push(`${where}: target ${id} is hidden`);
        break;
      case 'meleeArc':
        for (const id of e.targetIds) if (isHidden(id)) problems.push(`${where}: target ${id} is hidden`);
        if (isHidden(e.ownerId) && (e.x !== 0 || e.y !== 0)) {
          problems.push(`${where}: the point of ${e.ownerId} is sent`);
        }
        break;
      default:
        break;
    }
  }
  return problems;
}

interface Tally {
  steps: number;
  hiddenSteps: number;
  delivered: number;
  dropped: number;
  altered: number;
}

// Timeout: each scenario plays 2580 steps and redacts them for both teams. Measured in the review of
// #399: 8.4 to 14.4 s a scenario at `nice 19` while the e2e suite ran (Vitest's default is 5 s), and
// 7.0 s for the whole file on CI. 30 s is twice the slowest of those (14.4 s), rounded up.
const SCENARIO_TIMEOUT = 30_000;

describe('the fuzz: nothing hidden is sent', () => {
  for (const scenario of scenarios) {
    it(`sends no position, health or energy of a hidden champion in ${scenario.name}`, { timeout: SCENARIO_TIMEOUT }, () => {
      const state = matchOf(scenario);
      const rng = { rng: scenario.seed * 7919 };
      const sights = { A: createTeamSight(), B: createTeamSight() };
      const shownBy = { A: new Set<number>(), B: new Set<number>() };
      const tally: Tally = { steps: 0, hiddenSteps: 0, delivered: 0, dropped: 0, altered: 0 };
      const problems: string[] = [];
      for (let t = 0; t < WARMUP_TICKS + TICKS_AFTER_WARMUP; t++) {
        step(state, drive(state, rng));
        const before = JSON.stringify(state);
        for (const team of ['A', 'B'] as TeamId[]) {
          const sight = sights[team];
          teamSight(state, team, sight);
          const redacted = redactFor(state, team, sight);
          const delivered = redacted.events;
          // A redacted state has a checksum: hidden is covered and nothing in it is not plain JSON.
          if (t % 25 === 0) expect(Number.isInteger(checksum(redacted))).toBe(true);
          problems.push(...leaks(shownBy[team], sight.fog, team, state, redacted, delivered));
          // What the champions array holds is the same length and order, whoever is hidden.
          expect(redacted.champions.map((c) => c.id)).toEqual(state.champions.map((c) => c.id));
          if (sight.fog) {
            tally.steps++;
            tally.hiddenSteps += redacted.hidden!.length > 0 ? 1 : 0;
            tally.delivered += delivered.length;
            tally.dropped += state.events.length - delivered.length;
            tally.altered += delivered.filter(
              (e) => !state.events.some((o) => JSON.stringify(o) === JSON.stringify(e)),
            ).length;
          }
          // The filter is the same function on its own.
          expect(filterEventsFor(state, team, sight, state.events)).toEqual(delivered);
        }
        // Neither call changed the state.
        if (JSON.stringify(state) !== before) problems.push(`the state changed at tick ${state.tick}`);
        if (problems.length > 0) break;
      }
      expect(problems.slice(0, 10)).toEqual([]);
      // The match was one where the fog bit and events were both delivered and held back.
      expect(tally.steps).toBeGreaterThan(1000);
      expect(tally.hiddenSteps).toBeGreaterThan(100);
      expect(tally.delivered).toBeGreaterThan(50);
      expect(tally.dropped).toBeGreaterThan(0);
    });
  }

  it('alters events of the kinds the classes alter, over all the scenarios', { timeout: SCENARIO_TIMEOUT }, () => {
    // A thin check that the oracle was run on altered events too: sum over one scenario of each mode.
    let altered = 0;
    for (const scenario of [scenarios[0]!, scenarios[3]!]) {
      const state = matchOf(scenario);
      const rng = { rng: scenario.seed * 7919 };
      const sight = createTeamSight();
      for (let t = 0; t < WARMUP_TICKS + TICKS_AFTER_WARMUP; t++) {
        step(state, drive(state, rng));
        teamSight(state, 'A', sight);
        const delivered = filterEventsFor(state, 'A', sight, state.events);
        altered += delivered.filter(
          (e) => !state.events.some((o) => JSON.stringify(o) === JSON.stringify(e)),
        ).length;
      }
    }
    expect(altered).toBeGreaterThan(0);
  });
});

describe('a teleport with one seen end', () => {
  // The fuzz's drivers seldom blink from a seen point to an unseen one or the other way, so these two
  // are made: team B's skerrows blink with `R` (range 5, no cost). Team A stands at (-8, 0) and
  // (-8, 0.5); the pillar at the origin hides every point at x = 3.5 whose y is below about 2.
  it('is not sent, and the oracle reads both points of it', () => {
    const config: MatchConfig = {
      teamSize: 2,
      roundsToWin: 3,
      players: [
        { championId: 'hargrim', team: 'A' },
        { championId: 'hargrim', team: 'A' },
        { championId: 'skerrow', team: 'B' },
        { championId: 'skerrow', team: 'B' },
      ],
    };
    const state = createMatch(config, pillar, 1, allKits);
    for (let i = 0; i < WARMUP_TICKS; i++) step(state, []);
    expect(state.match?.phase).toBe('round');
    place(state, 0, -8, 0);
    place(state, 1, -8, 0.5);
    // Champion 2 starts behind the pillar and blinks to a seen point, champion 3 the other way.
    place(state, 2, 3.5, 0.3);
    place(state, 3, 3.5, 6);
    state.events = [];
    const blink: PlayerInput[] = [];
    blink[2] = input(0, 0, 350, 530, Button.R);
    blink[3] = input(0, 0, 350, 100, Button.R);
    step(state, blink);
    const raw = state.events.filter((e) => e.type === 'teleport');
    expect(raw.map((e) => e.championId)).toEqual([2, 3]);
    const sight = createTeamSight();
    teamSight(state, 'A', sight);
    const redacted = redactFor(state, 'A', sight);
    expect(redacted.events.filter((e) => e.type === 'teleport')).toEqual([]);
    expect(leaks(new Set(), sight.fog, 'A', state, redacted, redacted.events)).toEqual([]);
    // Delivered whole, the same events are flagged for the unseen end of each.
    const whole = leaks(new Set(), sight.fog, 'A', state, redacted, raw);
    expect(whole.filter((m) => m.includes('the to point of 3 is unseen'))).toHaveLength(1);
    expect(whole.filter((m) => m.includes('the from point of 2 is unseen'))).toHaveLength(1);
  });
});

describe('a melee arc of an unseen owner', () => {
  /** A wall at the middle with an ally on one side and a hargrim on the other, in reach. */
  function wallScene(): GameState {
    const wall = openArena([
      { type: 'rect', x: 0, y: 0, w: 1, h: 10, height: 2, blocksProjectiles: true },
    ]);
    const config: MatchConfig = {
      teamSize: 2,
      roundsToWin: 3,
      players: [
        { championId: 'hargrim', team: 'A' },
        { championId: 'hargrim', team: 'A' },
        { championId: 'hargrim', team: 'B' },
        { championId: 'hargrim', team: 'B' },
      ],
    };
    const state = createMatch(config, wall, 1, allKits);
    for (let i = 0; i < WARMUP_TICKS; i++) step(state, []);
    expect(state.match?.phase).toBe('round');
    place(state, 0, -1.5, 0);
    place(state, 1, -6, 0);
    place(state, 2, 1.4137, 0.0321);
    place(state, 3, 12, 8);
    state.events = [];
    return state;
  }

  it('does not carry its point, though it hits an ally through the wall', () => {
    const state = wallScene();
    // The enemy aims at the ally, 2.9 m off, inside the kit's 2.5 m reach plus the body.
    const attack: PlayerInput[] = [];
    attack[2] = input(0, 0, -150, 0, Button.M1);
    const sights = createTeamSight();
    let arcs = 0;
    for (let t = 0; t < 30; t++) {
      step(state, attack);
      teamSight(state, 'A', sights);
      expect(sights.champions[2], 'the enemy stays unseen').toBe(0);
      const raw = state.events.filter((e) => e.type === 'meleeArc');
      const redacted = redactFor(state, 'A', sights);
      const sent = redacted.events.filter((e) => e.type === 'meleeArc');
      for (const arc of raw) {
        expect(arc.ownerId).toBe(2);
        expect(arc.x).toBe(champion(state, 2).x);
        // The arc hit the ally behind the wall, so it is delivered, without its point.
        expect(arc.targetIds).toContain(0);
      }
      arcs += sent.length;
      for (const arc of sent) {
        expect(arc.x).toBe(0);
        expect(arc.y).toBe(0);
        expect(arc.targetIds).toEqual([0]);
      }
      const text = JSON.stringify({ ...redacted, arena: null, kits: null });
      expect(text).not.toContain('1.4137');
      expect(text).not.toContain('0.0321');
    }
    expect(arcs).toBeGreaterThan(0);
  });

  it('is built on a real swing: the sim itself reaches the ally from where the enemy stands', () => {
    const state = wallScene();
    expect(
      meleeArc(state, {
        ownerId: 2,
        x: champion(state, 2).x,
        y: champion(state, 2).y,
        dirX: -1,
        dirY: 0,
        radius: 2.5,
        cosHalfAngle: 0.6427876097,
        effects: [],
      }),
    ).toEqual([0]);
  });
});
