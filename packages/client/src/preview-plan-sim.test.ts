import {
  Button,
  WARMUP_TICKS,
  cloneState,
  createMatch,
  hasLineOfSight,
  parseArenaDef,
  step,
  type GameState,
  type KitDef,
  type PlayerInput,
  type SimEvent,
  type StatusInstance,
} from '@claudeline/sim';
import { describe, expect, it } from 'vitest';
import arena01Json from '../../../data/test-arenas/arena01.json';
import brimwickJson from '../../../data/kits/brimwick.json';
import durnhalJson from '../../../data/kits/durnhal.json';
import hargrimJson from '../../../data/kits/hargrim.json';
import lumethJson from '../../../data/kits/lumeth.json';
import ondrelJson from '../../../data/kits/ondrel.json';
import quillonJson from '../../../data/kits/quillon.json';
import skerrowJson from '../../../data/kits/skerrow.json';
import wrennaJson from '../../../data/kits/wrenna.json';
import ysmeerJson from '../../../data/kits/ysmeer.json';
import { createPlacement, isReady, placePlan, planKit } from './preview-plan';
import type { PlacedShape, PreviewPlan } from './preview-plan';

// The preview of a slot is ready exactly when a held button for that slot would start a cast in the next
// step. The oracle is the real sim: a lone champion (the three others dead, so nothing is hit, no energy
// is earned and no stun lands), no counter spend, and a clone of the state stepped once with the button
// held. The preview reads the state after a step, as a frame does.

const KITS: readonly KitDef[] = [
  hargrimJson,
  quillonJson,
  lumethJson,
  skerrowJson,
  ondrelJson,
  brimwickJson,
  durnhalJson,
  wrennaJson,
  ysmeerJson,
].map((json) => json as unknown as KitDef);

const LONE = 0;

/** A free play match of the kit's champion alone on arena01; `roundsToWin` makes it a match with flow. */
function lone(kit: KitDef, roundsToWin?: number): GameState {
  const state = createMatch(
    {
      teamSize: 2,
      players: [
        { championId: kit.id, team: 'A' },
        { championId: 'nobody', team: 'A' },
        { championId: 'nobody', team: 'B' },
        { championId: 'nobody', team: 'B' },
      ],
      ...(roundsToWin === undefined ? {} : { roundsToWin }),
    },
    parseArenaDef(arena01Json),
    1,
    [kit],
  );
  for (const champion of state.champions) if (champion.id !== LONE) champion.alive = false;
  return state;
}

function self(state: GameState): GameState['champions'][number] {
  const found = state.champions[LONE];
  if (!found) throw new Error('no lone champion');
  return found;
}

/** The input of the lone champion holding the button of the plan's slot, Shift for an EX variant, or nothing. */
function inputs(state: GameState, plan: PreviewPlan | null): (PlayerInput | undefined)[] {
  const champion = self(state);
  const buttons = plan === null ? 0 : Button[plan.slot] | (plan.ex ? Button.SHIFT : 0);
  return state.champions.map((c) =>
    c.id === LONE ? { moveX: 0, moveY: 0, aimX: champion.aimX, aimY: champion.aimY, buttons } : undefined,
  );
}

/** Whether holding the plan's button in the next step starts that cast, on a copy of the state. */
function startsCast(state: GameState, plan: PreviewPlan): boolean {
  const copy = cloneState(state);
  step(copy, inputs(copy, plan));
  return copy.events.some(
    (event) =>
      event.type === 'castStarted' && event.championId === LONE && event.slot === plan.slot && event.ex === plan.ex,
  );
}

function ready(state: GameState, plan: PreviewPlan): boolean {
  return isReady(plan, self(state), state.match?.phase);
}

/** Every plan of every kit, each with the kit it came from. */
function everyPlan(): { kit: KitDef; plan: PreviewPlan }[] {
  return KITS.flatMap((kit) => planKit(kit).all.map((plan) => ({ kit, plan })));
}

function label(kit: KitDef, plan: PreviewPlan): string {
  return `${kit.id} ${plan.slot}${plan.ex ? ' EX' : ''}`;
}

function windupOf(kit: KitDef, plan: PreviewPlan): number {
  return (plan.ex ? kit.slots[plan.slot].ex : kit.slots[plan.slot])?.windupTicks ?? 0;
}

// Each case plays hundreds of ticks of 81 abilities; a loaded host needs more than the default 5 s.
describe('the ready test against the real sim', { timeout: 60_000 }, () => {
  it('agrees with a held button on every tick of the windup and the cooldown after a cast, and four past its end', () => {
    let expectedTicks = 0;
    let checked = 0;
    for (const { kit, plan } of everyPlan()) {
      const state = lone(kit);
      self(state).energy = 100;
      expect(ready(state, plan), label(kit, plan)).toBe(true);
      expect(startsCast(state, plan), label(kit, plan)).toBe(true);
      step(state, inputs(state, plan));
      expect(self(state).cooldowns[plan.slotIndex]).toBe(kit.slots[plan.slot].cooldownTicks);
      const ticks = kit.slots[plan.slot].cooldownTicks + 4;
      expectedTicks += ticks;
      for (let tick = 1; tick <= ticks; tick++) {
        // Topped up every tick, so that the energy of the cost never decides: the next case does that.
        self(state).energy = 100;
        const expected = startsCast(state, plan);
        expect(ready(state, plan), `${label(kit, plan)} tick ${tick}`).toBe(expected);
        step(state, inputs(state, null));
        checked++;
      }
    }
    expect(checked).toBe(expectedTicks);
  });

  it('is ready exactly at a cooldown of 1 or 0, since the step takes 1 off before it looks', () => {
    for (const { kit, plan } of everyPlan()) {
      const state = lone(kit);
      self(state).energy = 100;
      for (const cooldown of [0, 1, 2, 3]) {
        self(state).cooldowns[plan.slotIndex] = cooldown;
        expect(ready(state, plan), `${label(kit, plan)} cooldown ${cooldown}`).toBe(cooldown <= 1);
        expect(startsCast(state, plan), `${label(kit, plan)} cooldown ${cooldown}`).toBe(cooldown <= 1);
      }
    }
  });

  it('agrees on every tick of a windup, with 1 turn left included, at a cooldown of 0, 1 and 2', () => {
    let windups = 0;
    for (const { kit, plan } of everyPlan()) {
      const windupTicks = windupOf(kit, plan);
      if (windupTicks === 0) continue;
      for (const cooldown of [0, 1, 2]) {
        const state = lone(kit);
        self(state).energy = 100;
        step(state, inputs(state, plan));
        expect(self(state).cast, label(kit, plan)).not.toBeNull();
        let sawLastTurn = false;
        for (let tick = 1; tick <= windupTicks + 1; tick++) {
          self(state).energy = 100;
          self(state).cooldowns[plan.slotIndex] = cooldown;
          const left = self(state).cast?.windupLeft;
          const expected = startsCast(state, plan);
          expect(ready(state, plan), `${label(kit, plan)} windupLeft ${String(left)} cooldown ${cooldown}`).toBe(expected);
          // The edge: with 1 turn left the cast fires first, then the cooldown the step took 1 off decides.
          if (left === 1) {
            sawLastTurn = true;
            expect(expected).toBe(cooldown <= 1);
          }
          if (left !== undefined && left > 1) expect(expected).toBe(false);
          step(state, inputs(state, null));
        }
        expect(sawLastTurn, label(kit, plan)).toBe(true);
        windups++;
      }
    }
    // 60 of the 81 abilities wind up (spec section 4).
    expect(windups).toBe(60 * 3);
  });

  it('is ready exactly when the energy is at least the cost: 25 for an EX variant, 100 for F, 0 for the rest', () => {
    for (const { kit, plan } of everyPlan()) {
      for (const energy of [0, 24, 25, 26, 99, 100]) {
        const state = lone(kit);
        self(state).energy = energy;
        const expected = startsCast(state, plan);
        expect(ready(state, plan), `${label(kit, plan)} energy ${energy}`).toBe(expected);
        expect(expected, `${label(kit, plan)} energy ${energy}`).toBe(energy >= plan.cost);
      }
    }
  });

  it('is not ready while stunned or silenced, and not for a dash while rooted, on every tick of the status', () => {
    for (const type of ['stun', 'silence', 'root'] as const) {
      for (const { kit, plan } of everyPlan()) {
        const state = lone(kit);
        const status = { type, sourceId: LONE, slot: null, remainingTicks: 3 } as StatusInstance;
        self(state).statuses.push(status);
        for (let tick = 0; tick < 5; tick++) {
          self(state).energy = 100;
          const held = self(state).statuses.length > 0;
          const expected = startsCast(state, plan);
          expect(ready(state, plan), `${label(kit, plan)} ${type} tick ${tick}`).toBe(expected);
          if (held && type !== 'root') expect(expected).toBe(false);
          if (held && type === 'root') expect(expected).toBe(!plan.holdsDash);
          if (!held) expect(expected).toBe(true);
          step(state, inputs(state, null));
        }
      }
    }
  });

  it('is not ready once she is dead', () => {
    for (const { kit, plan } of everyPlan()) {
      const state = lone(kit);
      self(state).energy = 100;
      self(state).alive = false;
      expect(ready(state, plan), label(kit, plan)).toBe(false);
      expect(startsCast(state, plan), label(kit, plan)).toBe(false);
    }
  });

  it('is ready only in the round phase of a match with flow', () => {
    for (const { kit, plan } of everyPlan()) {
      const state = lone(kit, 2);
      self(state).energy = 100;
      expect(state.match?.phase).toBe('warmup');
      expect(ready(state, plan), `${label(kit, plan)} warmup`).toBe(false);
      expect(startsCast(state, plan), `${label(kit, plan)} warmup`).toBe(false);
      for (let tick = 0; tick < WARMUP_TICKS; tick++) step(state, inputs(state, null));
      expect(state.match?.phase).toBe('round');
      self(state).energy = 100;
      expect(ready(state, plan), `${label(kit, plan)} round`).toBe(true);
      expect(startsCast(state, plan), `${label(kit, plan)} round`).toBe(true);
      for (const phase of ['roundEnd', 'matchEnd'] as const) {
        (state.match as NonNullable<GameState['match']>).phase = phase;
        expect(ready(state, plan), `${label(kit, plan)} ${phase}`).toBe(false);
        expect(startsCast(state, plan), `${label(kit, plan)} ${phase}`).toBe(false);
      }
    }
  });
});

// The second oracle: where the plan puts a circle, the end of a lane, a landing and an arc is where `step`
// puts the area, the projectile at the end of its lifetime, the champion after a dash or a teleport and
// the arc. The caster stands on the clear northwest of arena01 and aims twice: a cursor 3 m out, which
// every clamp follows, and one 15 m out, which every clamp stops.

const STAND = { x: -14, y: 2.5 };
const AIMS = [
  { name: 'near', cmX: -1100, cmY: 290 },
  { name: 'far', cmX: 100, cmY: 330 },
] as const;

interface Point2 {
  x: number;
  y: number;
}

/** What the sim made, by kind, for one cast held once and left to play out. */
function played(kit: KitDef, plan: PreviewPlan, cmX: number, cmY: number): SimEvent[] {
  const state = lone(kit);
  const champion = self(state);
  champion.x = STAND.x;
  champion.y = STAND.y;
  champion.energy = 100;
  champion.aimX = cmX;
  champion.aimY = cmY;
  const events: SimEvent[] = [];
  for (let tick = 0; tick < 240; tick++) {
    step(state, inputs(state, tick === 0 ? plan : null));
    events.push(...state.events);
  }
  return events;
}

function byPosition(points: Point2[]): Point2[] {
  return [...points].sort((a, b) => a.x - b.x || a.y - b.y);
}

function expectSamePoints(actual: Point2[], expected: Point2[], what: string): void {
  expect(actual, what).toHaveLength(expected.length);
  const a = byPosition(actual);
  const e = byPosition(expected);
  for (let i = 0; i < e.length; i++) {
    expect((a[i] as Point2).x, `${what} x`).toBeCloseTo((e[i] as Point2).x, 6);
    expect((a[i] as Point2).y, `${what} y`).toBeCloseTo((e[i] as Point2).y, 6);
  }
}

describe('the placement against the real sim', { timeout: 60_000 }, () => {
  for (const aim of AIMS) {
    it(`puts every circle, lane end, landing and arc where the sim puts it, with the ${aim.name} aim`, () => {
      for (const { kit, plan } of everyPlan()) {
        const events = played(kit, plan, aim.cmX, aim.cmY);
        const out = createPlacement(plan.shapes.length);
        placePlan(plan, out, STAND.x, STAND.y, 'A', aim.cmX, aim.cmY, () => false);
        const placed = out.shapes.slice(0, out.count);
        const of = (...kinds: string[]): PlacedShape[] => placed.filter((p) => kinds.includes(p.shape.kind));
        const where = `${label(kit, plan)}, ${aim.name} aim`;

        expectSamePoints(
          events.flatMap((e) => (e.type === 'areaSpawned' ? [{ x: e.x, y: e.y }] : [])),
          of('area', 'endArea').map((p) => ({ x: p.x, y: p.y })),
          `${where}: areas`,
        );
        expectSamePoints(
          events.flatMap((e) => (e.type === 'projectileExpired' && e.reason === 'lifetime' ? [{ x: e.x, y: e.y }] : [])),
          of('lane').map((p) => ({ x: p.endX, y: p.endY })),
          `${where}: lane ends`,
        );
        expectSamePoints(
          events.flatMap((e) => (e.type === 'teleport' ? [{ x: e.toX, y: e.toY }] : [])),
          of('teleport').map((p) => ({ x: p.endX, y: p.endY })),
          `${where}: teleports`,
        );
        expect(
          events.some((e) => e.type === 'teleport' && e.blocked),
          `${where}: a teleport the sim blocked`,
        ).toBe(false);
        expectSamePoints(
          events.flatMap((e) => (e.type === 'dashEnded' ? [{ x: e.x, y: e.y }] : [])),
          of('dash').map((p) => ({ x: p.endX, y: p.endY })),
          `${where}: dash ends`,
        );
        expectSamePoints(
          events.flatMap((e) => (e.type === 'meleeArc' ? [{ x: e.x, y: e.y }] : [])),
          of('wedge').map((p) => ({ x: p.x, y: p.y })),
          `${where}: arc origins`,
        );
        const arcs = events.flatMap((e) => (e.type === 'meleeArc' ? [e] : []));
        const wedges = of('wedge');
        expect(arcs, `${where}: arcs`).toHaveLength(wedges.length);
        arcs.forEach((arc, i) => {
          expect(arc.dirX, `${where}: arc direction`).toBeCloseTo((wedges[i] as PlacedShape).dirX, 6);
          expect(arc.dirY, `${where}: arc direction`).toBeCloseTo((wedges[i] as PlacedShape).dirY, 6);
        });
      }
    });
  }

  it('flags the same teleport blocked as the sim blocks, binding hasLineOfSight, on the pillar of arena01', () => {
    // Quillon's SPACE goes 4 m along the aim, Skerrow's R up to 5 m: from (-2, 0) toward (+x) both cross the pillar.
    for (const [kit, slot] of [
      [KITS[1], 'SPACE'],
      [KITS[3], 'R'],
    ] as const) {
      const plan = planKit(kit as KitDef).base[slot];
      for (const [x, y] of [
        [-2, 0],
        [-2, 4],
      ] as const) {
        const state = lone(kit as KitDef);
        const champion = self(state);
        champion.x = x;
        champion.y = y;
        champion.aimX = 500;
        champion.aimY = Math.round(y * 100);
        const out = createPlacement(plan.shapes.length);
        placePlan(
          plan,
          out,
          x,
          y,
          'A',
          champion.aimX,
          champion.aimY,
          (from, to) => !hasLineOfSight(state, from, to),
        );
        step(state, inputs(state, plan));
        const teleport = state.events.find((e) => e.type === 'teleport');
        if (teleport?.type !== 'teleport') throw new Error('no teleport');
        expect(out.shapes[0]?.blocked).toBe(teleport.blocked);
        expect(teleport.blocked).toBe(y === 0);
      }
    }
  });
});
