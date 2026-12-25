// Throwaway (spike/balance-study): plays the jobs run.ts sends it.
import { DEFAULT_ROUNDS_TO_WIN, SLOTS, SPIKE, TRACE, createMatch, createTeamSight, hasLineOfSight, step, teamSight } from '@claudeline/sim';
import type { AbilityEffect, KitDef, PlayerInput, TeamId } from '@claudeline/sim';
import { createBot } from '@claudeline/bots';
import { MATCH_BUDGET_TICKS, botSeed, matchConfig, xOnTeamA } from '../harness.ts';
import type { Config } from '../harness.ts';
import { loadInputs } from '../inputs.ts';

export interface Variant {
  name: string;
  /** `champion.path.in.the.kit` to its value, `slots.` left out: `hargrim.M1.effects.0.radius`. */
  kits?: Record<string, unknown>;
  spike?: Record<string, unknown>;
}
export interface Job { id: number; variant: Variant; arena: string; seed: number; configs: Config[]; metrics: boolean }
export type Sums = Record<string, Record<string, number>>;

const inputs = loadInputs(new URL('../../../', import.meta.url));
const OFF = JSON.stringify(SPIKE);

export function patched(kits: readonly KitDef[], patch: Record<string, unknown> = {}): KitDef[] {
  const out = JSON.parse(JSON.stringify(kits)) as KitDef[];
  for (const [path, value] of Object.entries(patch)) {
    const parts = path.split('.');
    const kit = out.find((k) => k.id === parts[0]);
    if (!kit) throw new Error(`no kit ${path}`);
    let node = (parts.length === 2 ? kit : kit.slots) as unknown as Record<string, unknown>;
    for (const part of parts.slice(1, -1)) {
      if (node[part] === undefined) throw new Error(`no path ${path}`);
      node = node[part] as Record<string, unknown>;
    }
    const last = parts.at(-1) as string;
    if (node[last] === undefined) throw new Error(`no field ${path}`);
    node[last] = value;
  }
  return out;
}

/** The centre distance at which a basic attack can touch an enemy. */
function reachOf(kit: KitDef): number {
  const e = kit.slots.M1.effects[0] as AbilityEffect;
  if (e.type === 'meleeArc') return e.radius + 0.5;
  if (e.type === 'projectile') return (e.speed * e.lifetimeTicks) / 60 + e.radius + 0.5;
  throw new Error('M1');
}
const MELEE = new Set(['hargrim', 'durnhal', 'skerrow']);
const BUCKETS = [3, 6, 10, Infinity];

function play(config: Config, arenaId: string, kits: readonly KitDef[], seed: number, sums: Sums | null) {
  const arena = inputs.arenas.find((a) => a.id === arenaId);
  if (!arena) throw new Error(arenaId);
  const match = matchConfig(config, seed, inputs.orbs.get(arenaId));
  const state = createMatch({ ...match, roundsToWin: DEFAULT_ROUNDS_TO_WIN }, arena, seed, kits);
  const bots = state.champions.map((c) =>
    createBot(c.id, SPIKE.tier[c.championId] ?? SPIKE.tier['*'] ?? 'normal', botSeed(seed, c.id)));
  const sights = { A: createTeamSight(), B: createTeamSight() };
  const inp: PlayerInput[] = [];
  const rounds: { length: number; suddenDeath: boolean; draw: boolean; firstHit: number | null }[] = [];
  let winner: TeamId | null = null;
  let startedAt = 0, suddenDeath = false, firstHit: number | null = null, ended = false;

  // One close-range champion against a team that has none, with a ranged partner.
  const alone = MELEE.has(config.x) !== MELEE.has(config.y) && config.fill.every((f) => !MELEE.has(f));
  const add = (champ: number, key: string, n = 1): void => {
    if (sums === null || champ < 0) return;
    const id = (state.champions[champ] as { championId: string }).championId;
    const row = (sums[id] ??= {});
    row[key] = (row[key] ?? 0) + n;
    if (alone) {
      const own = (sums[`${id}@alone`] ??= {});
      own[key] = (own[key] ?? 0) + n;
    }
  };
  const kitOf = state.champions.map((c) => kits.find((k) => k.id === c.championId) as KitDef);
  const reach = kitOf.map(reachOf);
  const bucket = state.champions.map(() => 3);
  const recent: { t: number; from: number; n: number }[][] = state.champions.map(() => []);
  const intents = state.champions.map(() => 'idle');
  const targets = state.champions.map(() => -1);
  let deaths = 0;
  if (sums !== null) {
    TRACE.damage = (target, source, removed, absorbed, label) => {
      if (source < 0) { add(target, 'taken.ring', removed); return; }
      add(source, `dealt.${label}`, removed + absorbed);
      add(source, 'dealt', removed + absorbed);
      add(source, `dealtAt${bucket[source]}`, removed + absorbed);
      add(target, 'taken', removed);
      add(target, 'soaked', absorbed);
      add(target, `takenAt${bucket[target]}`, removed + absorbed);
      recent[target]?.push({ t: state.tick, from: source, n: removed });
    };
    TRACE.backstab = (bonus) => { add(0, 'behindHits'); add(0, 'behindBonus', bonus); };
    TRACE.broke = (_t, source, left) => { add(source, 'controlBroken'); add(source, 'controlTicksLost', left); };
  } else { TRACE.damage = null; TRACE.backstab = null; TRACE.broke = null; }

  while (!ended && state.tick < MATCH_BUDGET_TICKS) {
    teamSight(state, 'A', sights.A);
    teamSight(state, 'B', sights.B);
    bots.forEach((bot, i) => {
      inp[i] = bot.think(state, sights[(state.champions[i] as { team: TeamId }).team]);
    });
    if (sums !== null && state.match?.phase === 'round') {
      for (const c of state.champions) {
        if (!c.alive) continue;
        const i = c.id;
        const seen = (bots[i] as { inspect(): { intent: string; targetId: number } }).inspect();
        intents[i] = seen.intent;
        targets[i] = seen.targetId;
        add(i, 'alive');
        add(i, `intent.${seen.intent}`);
        if (seen.targetId >= 0) add(seen.targetId, 'targetedBy');
        let near = Infinity, inReach = false;
        for (const e of state.champions) {
          if (e.team === c.team || !e.alive) continue;
          add(i, 'enemyTicks');
          const d = Math.sqrt((e.x - c.x) ** 2 + (e.y - c.y) ** 2);
          near = Math.min(near, d);
          if (d <= (reach[i] as number) && ((reach[i] as number) < 5 || hasLineOfSight(state, c, e))) inReach = true;
        }
        bucket[i] = BUCKETS.findIndex((b) => near <= b);
        add(i, `at${bucket[i]}`);
        if (inReach) add(i, 'inReach');
        for (const type of ['stun', 'root', 'silence', 'slow'] as const) if (c.statuses.some((s) => s.type === type)) add(i, type);
      }
    }
    step(state, inp);
    for (const e of state.events) {
      if (e.type === 'roundStarted') {
        startedAt = state.tick; suddenDeath = false; firstHit = null; deaths = 0;
        for (const c of state.champions) add(c.id, 'rounds');
      } else if (e.type === 'suddenDeathStarted') suddenDeath = true;
      else if (e.type === 'damage') {
        if (firstHit === null && e.sourceId >= 0 && state.champions[e.sourceId]?.team !== state.champions[e.targetId]?.team) firstHit = state.tick - startedAt;
      } else if (e.type === 'roundEnded') {
        rounds.push({ length: state.tick - startedAt, suddenDeath, draw: e.winner === null, firstHit });
        if (e.winner !== null) for (const c of state.champions) if (c.team === e.winner) add(c.id, 'roundsWon');
      } else if (e.type === 'matchEnded') { winner = e.winner; ended = true; }
      else if (sums !== null) {
        if (e.type === 'castStarted') { add(e.championId, `cast.${e.slot}${e.ex ? '+' : ''}`); }
        else if (e.type === 'castInterrupted') add(e.championId, 'interrupted');
        else if (e.type === 'meleeArc') { if (e.targetIds.length > 0) add(e.ownerId, 'arcHit'); else add(e.ownerId, 'arcMiss'); }
        else if (e.type === 'heal') { add(e.sourceId, 'healed', e.amount); add(e.targetId, 'healedFrom', e.amount); }
        else if (e.type === 'shieldAbsorbed') { /* counted in damage */ }
        else if (e.type === 'energyGained') { add(e.championId, 'energyHits'); }
        else if (e.type === 'statusApplied' && (e.status === 'stun' || e.status === 'root')) { add(e.sourceId, 'controls'); add(e.sourceId, 'controlTicks', e.remainingTicks); }
        else if (e.type === 'death') {
          const i = e.targetId;
          add(i, 'deaths');
          if (deaths++ === 0) add(i, 'firstDeath');
          add(i, 'deathAt', state.tick - startedAt);
          add(i, `deathIntent.${intents[i]}`);
          add(i, `deathDist${bucket[i]}`);
          const c = state.champions[i];
          const last = (recent[i] ?? []).filter((r) => state.tick - r.t <= 180);
          if (new Set(last.map((r) => r.from)).size > 1) add(i, 'deathByTwo');
          if (e.sourceId >= 0) add(e.sourceId, 'kills'); else add(i, 'deathByRing');
          if (c) add(i, 'deathEnergy', c.energy);
          recent[i] = [];
        }
      }
    }
  }
  const x: TeamId = xOnTeamA(seed) ? 'A' : 'B';
  return { x: config.x, y: config.y, fill: config.fill.length === 1 ? config.fill[0] : config.fill.join('+'), seed, xWon: winner === null ? null : winner === x, rounds };
}

process.on('message', (job: Job) => {
  Object.assign(SPIKE, JSON.parse(OFF), job.variant.spike ?? {});
  const kits = patched(inputs.kits, job.variant.kits);
  const sums: Sums | null = job.metrics ? {} : null;
  const rows = job.configs.map((c) => play(c, job.arena, kits, job.seed, sums));
  process.send?.({ id: job.id, rows, sums });
});
process.send?.('ready');
void SLOTS;
