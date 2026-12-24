// Throwaway check: whole matches of the four versions through the client's own match setup and bot driver.
import { setCountdownEveryRound, step, type KitDef, type PlayerInput } from '@claudeline/sim';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createBotDriver, createBotSights, updateBotSights } from './bot-driver';
import { createLocalMatch } from './match-setup';
import { trialArenas, trialOrb } from './trial';
import { createTeamSight, teamSight } from '@claudeline/sim';

const dir = new URL('../../../data/kits/', import.meta.url);
const kits = readdirSync(dir).map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as KitDef);

describe.each(trialArenas.flatMap((arena) => ([2, 3] as const).map((teamSize) => ({ arena, teamSize }))))('$arena.id $teamSize', ({ arena, teamSize }) => {
  it('plays a whole match with the countdown it should have', () => {
    const countdown = arena.id !== 'v1';
    setCountdownEveryRound(countdown);
    const { state, botIds } = createLocalMatch({ scene: 'match', champion: 'hargrim', difficulty: 'normal', arena: arena.id, teamSize }, arena, kits, undefined, trialOrb(arena));
    expect(state.champions.length).toBe(teamSize * 2);
    const mine = createTeamSight();
    const sights = createBotSights('A', mine);
    const bots = createBotDriver(botIds, 'normal', 1);
    const inputs: (PlayerInput | undefined)[] = state.champions.map(() => undefined);
    const phases: string[] = [];
    const lengths: Record<string, Set<number>> = {};
    let since = 0;
    let atSpawn = true;
    while (state.match?.phase !== 'matchEnd' && state.tick < 60_000) {
      teamSight(state, 'A', mine);
      updateBotSights(state, sights, 'A');
      bots.think(state, inputs, sights);
      const before = state.match?.phase as string;
      if (phases.length === 0) phases.push(before);
      step(state, inputs);
      const after = state.match?.phase as string;
      if (after === 'warmup' && phases.length > 1) {
        const a = state.champions.filter((c) => c.team === 'A');
        atSpawn &&= a.every((c, i) => c.x === arena.spawns.teamA[i]?.[0] && c.alive && c.health === c.maxHealth);
      }
      if (after !== before) {
        (lengths[before] ??= new Set()).add(state.tick - since);
        since = state.tick;
        phases.push(after);
      }
    }
    expect(phases.at(-1)).toBe('matchEnd');
    const text = phases.join(' ');
    if (countdown) {
      expect(text).not.toContain('roundEnd round');
      expect([...(lengths['warmup'] as Set<number>)]).toEqual([180]);
    } else expect(text).not.toContain('roundEnd warmup');
    expect(atSpawn).toBe(true);
    // The deciding tick is the first of today's 180 (flow.ts), so 179 follow it, in version 1 too.
    expect([...(lengths['roundEnd'] as Set<number>)]).toEqual([179]);
    console.log(arena.id, `${teamSize}v${teamSize}`, `${state.match?.score.A}:${state.match?.score.B}`, `${(state.tick / 60).toFixed(0)} s`);
  });
});
