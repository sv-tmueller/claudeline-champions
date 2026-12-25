// Throwaway (spike/balance-test): the five versions of the balance test, their switches and numbers, and the match.
// No DOM here, so trial-flow.test.ts reads what arrives in a match.
import {
  DEFAULT_ROUNDS_TO_WIN,
  SPIKE,
  TRACE,
  createMatch,
  orbPointFor,
  parseArenaDef,
  setCountdownEveryRound,
  type ArenaDef,
  type KitDef,
  type OrbPoint,
  type Spike,
} from '@claudeline/sim';
import size42 from '../../../data/arenas/size42.json';
import { LOCAL_SEED, type LocalMatch } from './match-setup';
// A copy of Balance-Study/data/batches/val-a.json. Its variant R1 is the recommended set of the report.
import study from './trial-r1.json';

const found = study.variants.find((variant) => variant.name === 'R1');
if (!found) throw new Error('no variant R1');
const R1_KITS: Readonly<Record<string, number>> = found.kits;
const R1_SPIKE = found.spike as Partial<Spike>;

/** Flash Powder, Binding Sigil, Snare Orb and Pinning Shot: the breaks-long variant of the study. */
const HOLDS = ['brimwick.Q', 'lumeth.Q', 'quillon.Q', 'wrenna.Q'];
const HOLD_TICKS: Readonly<Record<string, number>> = {
  'brimwick.Q.effects.0.effects.1.status.ticks': 90,
  'lumeth.Q.effects.0.effects.1.status.ticks': 150,
  'quillon.Q.effects.0.effects.1.status.ticks': 120,
  'wrenna.Q.effects.0.effects.1.status.ticks': 120,
};

export const trialArena: ArenaDef = (() => {
  const def = { ...parseArenaDef(size42), id: 'size42', name: 'Arena 1' };
  // The drawn height only, the sim ignores it: every shot-blocking block is 2 m.
  def.obstacles = def.obstacles.map((o) => ({ ...o, height: o.blocksProjectiles ? 2 : 0.6 }));
  return def;
})();

export const trialOrb = () => orbPointFor({ size42: { x: 0, y: 2.5 } }, trialArena);

export interface Version {
  id: string;
  title: string;
  note: string;
  kits: Readonly<Record<string, number>>;
  spike: Partial<Spike>;
}

export const VERSIONS: readonly Version[] = [
  { id: 'v1', title: 'Today', note: 'Today’s numbers and today’s bots.', kits: {}, spike: {} },
  {
    id: 'v2',
    title: 'New numbers',
    note: 'New numbers, and bots that play close-range champions better.',
    kits: R1_KITS,
    spike: R1_SPIKE,
  },
  {
    id: 'v3',
    title: 'From behind',
    note: 'Version 2, and hits from behind do 20% more damage, area attacks excepted. Behind is the half away from where the victim aims.',
    kits: R1_KITS,
    spike: { ...R1_SPIKE, backstab: { percent: 20, cos: 0, by: 'facing' } },
  },
  {
    id: 'v4',
    title: 'Holds that break',
    note: 'Version 2, and Flash Powder, Binding Sigil, Snare Orb and Pinning Shot hold longer but end on damage. Bots leave a held enemy alone while they can fight another.',
    kits: { ...R1_KITS, ...HOLD_TICKS },
    spike: { ...R1_SPIKE, breaks: HOLDS, botRespect: true },
  },
  {
    id: 'v5',
    title: 'Short pause',
    note: 'Version 2, and 0.3 s after every cast in which no other cast can start.',
    kits: R1_KITS,
    spike: { ...R1_SPIKE, gcd: 18 },
  },
];

export const versionById = (id: string | null): Version => VERSIONS.find((v) => v.id === id) ?? (VERSIONS[0] as Version);

/** The kits with the values of `patch`, by `champion.path.in.the.kit`, `slots.` left out (the study's `patched`). */
function patched(kits: readonly KitDef[], patch: Readonly<Record<string, number>>): KitDef[] {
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

const OFF = JSON.stringify(SPIKE);

/** Sets the switches of a version, the countdown included, and returns its kits. Call before the match is made. */
export function applyVersion(version: Version, kits: readonly KitDef[]): KitDef[] {
  Object.assign(SPIKE, JSON.parse(OFF), version.spike);
  setCountdownEveryRound(true);
  return patched(kits, version.kits);
}

/** The 2v2: you (champion 0), your partner, enemy 1, enemy 2. */
export function createTrialMatch(lineup: readonly string[], arena: ArenaDef, kits: readonly KitDef[], orb: OrbPoint | undefined): LocalMatch {
  const players = lineup.map((championId, i) => ({ championId, team: i < 2 ? ('A' as const) : ('B' as const) }));
  const config = { teamSize: 2 as const, players, roundsToWin: DEFAULT_ROUNDS_TO_WIN, ...(orb ? { energyOrb: orb } : {}) };
  return { state: createMatch(config, arena, LOCAL_SEED, kits), botIds: [1, 2, 3] };
}

/** The two things nobody can see, told for champion `localId`. */
export function listenFeedback(localId: number, show: (text: string) => void): void {
  TRACE.backstab = (_bonus, sourceId) => {
    if (sourceId === localId) show('From behind');
  };
  TRACE.broke = (targetId, _sourceId, _left, holderId) => {
    if (targetId === localId || holderId === localId) show('Hold broken');
  };
}
