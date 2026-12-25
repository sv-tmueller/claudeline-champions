// Throwaway check (spike/balance-test): what each version brings into a match, and that the rules hold there.
import { Button, SPIKE, createTeamSight, step, teamSight, type KitDef, type PlayerInput } from '@claudeline/sim';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createBotDriver, createBotSights, updateBotSights } from './bot-driver';
import { VERSIONS, applyVersion, createTrialMatch, listenFeedback, trialArena, trialOrb, versionById } from './trial-versions';

const dir = new URL('../../../data/kits/', import.meta.url);
const shipped = readdirSync(dir).sort().map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as KitDef);
const OFF = JSON.parse(JSON.stringify(SPIKE)) as typeof SPIKE;

/** Every leaf of the kits as `champion.path`, `slots.` left out. */
function leaves(kits: readonly KitDef[]): Map<string, unknown> {
  const out = new Map<string, unknown>();
  const walk = (node: unknown, path: string) => {
    if (node === null || typeof node !== 'object') out.set(path, node);
    else for (const [key, value] of Object.entries(node)) walk(value, key === 'slots' ? path : `${path}.${key}`);
  };
  for (const kit of kits) walk(kit, kit.id);
  return out;
}

function start(version: string, lineup: string[]) {
  const kits = applyVersion(versionById(version), shipped);
  const match = createTrialMatch(lineup, trialArena, kits, trialOrb());
  return match;
}

const R1 = {
  'hargrim.M1.effects.0.effects.0.amount': 16, 'hargrim.R.effects.0.absorb': 60, 'hargrim.R.cooldownTicks': 480,
  'durnhal.M1.effects.0.effects.0.amount': 17, 'durnhal.R.effects.0.effects.0.absorb': 60, 'durnhal.R.cooldownTicks': 480,
  'skerrow.maxHealth': 160, 'skerrow.M1.effects.0.effects.0.amount': 16, 'skerrow.SPACE.cooldownTicks': 240,
  'quillon.M1.effects.0.effects.0.amount': 9, 'wrenna.M1.effects.0.effects.0.amount': 9,
  'ysmeer.M2.effects.0.effects.0.amount': 16, 'ysmeer.M2.ex.effects.0.effects.0.amount': 16, 'ysmeer.M2.cooldownTicks': 360,
  'lumeth.M1.cooldownTicks': 42, 'lumeth.M1.effects.0.effects.0.amount': 8, 'lumeth.R.effects.0.effects.0.absorb': 20,
};
const HOLD = {
  'brimwick.Q.effects.0.effects.1.status.ticks': 90, 'lumeth.Q.effects.0.effects.1.status.ticks': 150,
  'quillon.Q.effects.0.effects.1.status.ticks': 120, 'wrenna.Q.effects.0.effects.1.status.ticks': 120,
};
const HABITS = { meleeMargin: 0.5, approach: { hargrim: ['R'], durnhal: ['SPACE', 'R'] }, noRetreat: ['hargrim', 'durnhal', 'skerrow'] };
const EXPECTED = {
  v1: { numbers: {}, spike: OFF },
  v2: { numbers: R1, spike: { ...OFF, ...HABITS } },
  v3: { numbers: R1, spike: { ...OFF, ...HABITS, backstab: { percent: 20, cos: 0, by: 'facing' } } },
  v4: { numbers: { ...R1, ...HOLD }, spike: { ...OFF, ...HABITS, breaks: ['brimwick.Q', 'lumeth.Q', 'quillon.Q', 'wrenna.Q'], botRespect: true } },
  v5: { numbers: R1, spike: { ...OFF, ...HABITS, gcd: 18 } },
} as const;

describe('what arrives in the match', () => {
  it('has five versions', () => expect(VERSIONS.map((v) => v.id)).toEqual(Object.keys(EXPECTED)));
  // v1 comes last as well, so that nothing of an earlier version stays behind.
  it.each(['v1', 'v2', 'v3', 'v4', 'v5', 'v1'] as const)('%s: switches and numbers, nothing else', (id) => {
    const { state } = start(id, ['hargrim', 'quillon', 'wrenna', 'lumeth']);
    expect(SPIKE).toEqual(EXPECTED[id].spike);
    const before = leaves(shipped);
    const numbers: Record<string, number> = EXPECTED[id].numbers;
    const after = leaves(applyVersion(versionById(id), shipped));
    expect(after).toEqual(new Map([...before, ...Object.entries(numbers)]));
    for (const kit of state.kits) {
      for (const [path, value] of Object.entries(numbers)) {
        if (path.startsWith(`${kit.id}.`)) expect(leaves([kit]).get(path), path).toBe(value);
      }
    }
  });
  it('takes the same champion on both teams', () => {
    const { state } = start('v2', ['hargrim', 'quillon', 'hargrim', 'quillon']);
    expect(state.champions.map((c) => `${c.championId}${c.team}`)).toEqual(['hargrimA', 'quillonA', 'hargrimB', 'quillonB']);
  });
});

/** A duel on open ground: champion 0 casts at champion 2 four metres away, who aims at or away from her. */
function duel(version: string, caster: string) {
  const { state } = start(version, [caster, 'hargrim', 'skerrow', 'durnhal']);
  const said: string[] = [];
  listenFeedback(0, (text) => said.push(text));
  while (state.match?.phase !== 'round') step(state, []);
  const me = state.champions[0]!;
  const them = state.champions[2]!;
  const place = (c: typeof me, x: number, y: number) => Object.assign(c, { x, y });
  place(me, -2, -8);
  place(them, 2, -8);
  place(state.champions[1]!, -10, 8);
  place(state.champions[3]!, 10, 8);
  let away = true;
  const tick = (buttons = 0) => {
    const inputs: PlayerInput[] = [];
    inputs[0] = { moveX: 0, moveY: 0, aimX: Math.round(them.x * 100), aimY: Math.round(them.y * 100), buttons };
    inputs[2] = { moveX: 0, moveY: 0, aimX: away ? 1500 : -1500, aimY: -800, buttons: 0 };
    step(state, inputs);
  };
  return {
    state, me, them, said, tick,
    face(value: boolean) { away = value; },
    /** Casts once and returns the health the target lost. */
    hit(button: number) {
      const before = them.health;
      me.cooldowns = me.cooldowns.map(() => 0);
      tick(button);
      for (let i = 0; i < 70; i++) tick();
      return before - them.health;
    },
  };
}

describe('from behind', () => {
  it.each(['v1', 'v2', 'v3', 'v4', 'v5'])('%s', (version) => {
    const d = duel(version, 'quillon');
    const base = version === 'v1' ? 11 : 9;
    d.face(false);
    expect(d.hit(Button.M1)).toBeCloseTo(base);
    expect(d.said).toEqual([]);
    d.face(true);
    expect(d.hit(Button.M1)).toBeCloseTo(version === 'v3' ? base * 1.2 : base);
    expect(d.said).toEqual(version === 'v3' ? ['From behind'] : []);
  });
  it('leaves area attacks out', () => {
    const d = duel('v3', 'lumeth');
    expect(d.hit(Button.Q)).toBe(8);
    expect(d.said).toEqual([]);
  });
});

describe('a hold', () => {
  it.each(['v1', 'v2', 'v3', 'v4', 'v5'])('%s', (version) => {
    const d = duel(version, 'quillon');
    d.tick(Button.Q);
    const root = () => d.them.statuses.find((s) => s.type === 'root');
    while (!root() && d.state.tick < 1000) d.tick();
    expect(root()?.remainingTicks).toBe(version === 'v4' ? 120 : 60);
    // Past the short pause of version 5.
    for (let i = 0; i < 20; i++) d.tick();
    d.tick(Button.M1);
    const health = d.them.health;
    for (let i = 0; i < 25; i++) d.tick();
    expect(d.them.health).toBeLessThan(health);
    expect(root() === undefined).toBe(version === 'v4');
    expect(d.said.includes('Hold broken')).toBe(version === 'v4');
  });
});

describe('the short pause', () => {
  it.each(['v1', 'v2', 'v3', 'v4', 'v5'])('%s', (version) => {
    const d = duel(version, 'quillon');
    let fired = -1;
    let second = -1;
    for (let i = 0; i < 60 && second < 0; i++) {
      d.tick(fired < 0 ? Button.M1 : Button.M2);
      for (const e of d.state.events) {
        if (e.type === 'castFired' && e.championId === 0 && fired < 0) fired = d.state.tick;
        if (e.type === 'castStarted' && e.championId === 0 && e.slot === 'M2') second = d.state.tick;
      }
    }
    expect(second - fired).toBe(version === 'v5' ? 18 : 1);
  });
});

describe('whole matches with four bots', () => {
  it.each(VERSIONS.map((v) => v.id))('%s ends, with a countdown before every round', (id) => {
    const { state } = start(id, ['hargrim', 'quillon', 'wrenna', 'lumeth']);
    const mine = createTeamSight();
    const sights = createBotSights('A', mine);
    const bots = createBotDriver([0, 1, 2, 3], 'normal', 1);
    const inputs: (PlayerInput | undefined)[] = state.champions.map(() => undefined);
    let countdowns = 0;
    let before = '';
    while (state.match?.phase !== 'matchEnd' && state.tick < 60_000) {
      teamSight(state, 'A', mine);
      updateBotSights(state, sights, 'A');
      bots.think(state, inputs, sights);
      step(state, inputs);
      const phase = state.match?.phase as string;
      if (phase === 'warmup' && before !== 'warmup') countdowns++;
      before = phase;
    }
    expect(state.match?.phase).toBe('matchEnd');
    expect(countdowns).toBe(state.match!.score.A + state.match!.score.B > 0 ? state.match!.round : 1);
    console.log(id, `${state.match?.score.A}:${state.match?.score.B}`, `${(state.tick / 60).toFixed(0)} s`);
  });
});
