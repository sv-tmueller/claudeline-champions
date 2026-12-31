import type { Difficulty } from '@claudeline/bots';
import type { MatchConfig } from '@claudeline/sim';
import { ROSTER_IDS } from './roster';

/** The bot tiers, easiest first. A test checks each one against the bots package. */
export const DIFFICULTIES: readonly Difficulty[] = ['easy', 'normal', 'hard'];
export const DIFFICULTY_LABELS: Record<Difficulty, string> = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };

export type SceneName = 'match' | 'sandbox';

/** Champions per team. */
export type TeamSize = MatchConfig['teamSize'];

/** The team size of a text: 1 and 3 only for exactly these, else 2. */
export function readTeamSize(text: string | null): TeamSize {
  return text === '1' ? 1 : text === '3' ? 3 : 2;
}

/** What the page address asks for. */
export interface Launch {
  /** `match` is the 1v1, 2v2 or 3v3 against bots. `sandbox` is the dev-only scene of the e2e specs. */
  scene: SceneName;
  /** The champion the human plays: an id with a loaded kit. */
  champion: string;
  /** The champion of the bot in a 1v1: an id with a loaded kit. The other team sizes have their own row of enemies. */
  opponent: string;
  /** The tier of the bots on the other team. */
  difficulty: Difficulty;
  /** The tier of the bots on the human's team: that of the other team unless the address names one. */
  allyDifficulty: Difficulty;
  /** The arena of the match: an id with a loaded definition. The sandbox always plays arena01. */
  arena: string;
  /** The team size the address asks for. The sandbox always asks 2; an arena may still play 2v2 (`playableTeamSize`). */
  teamSize: TeamSize;
  /** `realistic` draws the champions that have a realistic export with it, offline. Absent: classic. */
  graphics?: 'realistic';
}

/** The arena of the dev-only sandbox: the walk spec and the heap probe stand on its coordinates. */
const SANDBOX_ARENA = 'arena01';

/**
 * Reads the query string. `kitIds` are the ids with a loaded kit, `arenaIds`
 * the ids with a loaded arena, `dev` is
 * `import.meta.env.DEV`: a production build has one scene, so the sandbox is
 * honoured only when `dev` is true. Takes the string, not the location, so a
 * later platform layer can pass its own launch arguments. The champion is the
 * first kit of the roster order unless the query names another kit, in the
 * sandbox too (`createLocalMatch` says how it takes the pick), and so is the opponent. The arena is the id the query names if it is in
 * `arenaIds`, else the first of them, which is the first offered one. The sandbox ignores the query and plays
 * arena01, a test arena that only a dev build loads.
 * The team size is that of `readTeamSize`, and the sandbox
 * (a four-champion roster) reads 2. The ally bots play the difficulty of the enemy bots unless
 * `allydifficulty` names a tier, so a link from before that key plays the same match. `graphics` is set for the exact value `realistic` only.
 */
export function parseLaunch(
  search: string,
  kitIds: readonly string[],
  arenaIds: readonly string[],
  dev: boolean,
): Launch {
  const params = new URLSearchParams(search);
  const fallback = ROSTER_IDS.find((id) => kitIds.includes(id)) ?? kitIds[0] ?? (ROSTER_IDS[0] as string);
  const asked = params.get('champion') ?? '';
  const sandbox = dev && params.get('scene') === 'sandbox';
  const champion = kitIds.includes(asked) ? asked : fallback;
  const askedOpponent = params.get('opponent') ?? '';
  const opponent = kitIds.includes(askedOpponent) ? askedOpponent : fallback;
  const difficulty = DIFFICULTIES.find((tier) => tier === params.get('difficulty')) ?? 'normal';
  const allyDifficulty = DIFFICULTIES.find((tier) => tier === params.get('allydifficulty')) ?? difficulty;
  const askedArena = sandbox ? SANDBOX_ARENA : (params.get('arena') ?? '');
  const arena = arenaIds.includes(askedArena) ? askedArena : (arenaIds[0] ?? '');
  const teamSize = sandbox ? 2 : readTeamSize(params.get('teamsize'));
  const graphics: Pick<Launch, 'graphics'> = params.get('graphics') === 'realistic' ? { graphics: 'realistic' } : {};
  return { scene: sandbox ? 'sandbox' : 'match', champion, opponent, difficulty, allyDifficulty, arena, teamSize, ...graphics };
}

/** The setup the champion screen opens on: the defaults, keeping the graphics of the address, which is not a launch key. */
export function selectLaunch(search: string, kitIds: readonly string[], arenaIds: readonly string[]): Launch {
  const { graphics } = parseLaunch(search, kitIds, arenaIds, false);
  return { ...parseLaunch('', kitIds, arenaIds, false), ...(graphics ? { graphics } : {}) };
}

/** The keys of the address that start a match without the menus, in every build. */
const LAUNCH_KEYS: readonly string[] = ['champion', 'difficulty', 'allydifficulty', 'arena', 'teamsize', 'opponent'];

/**
 * Whether the page opens on the menus before a match: when the query string has
 * none of the six launch keys and none of `devKeys`. "Has" is
 * `URLSearchParams.has`, so a key with any value, an empty or unknown one
 * included, skips the screen and plays as the address says; keys are
 * case-sensitive, like `parseLaunch` reads them. A bare address, a lone
 * question mark and unrelated keys open it. `devKeys` are the dev-only keys
 * (`DEV_LAUNCH_KEYS`, passed only in a dev build), so their names live in
 * dev-launch.ts and never ship.
 */
export function opensSelect(search: string, devKeys: readonly string[]): boolean {
  const params = new URLSearchParams(search);
  return params.get('hargrim') !== 'realistic' && !LAUNCH_KEYS.some((key) => params.has(key)) && !devKeys.some((key) => params.has(key));
}

/**
 * The query of a relaunch: the setup is the address, so a link is the whole choice. The ally difficulty is
 * written only when it is not the enemy difficulty, and the opponent only for a 1v1.
 */
export function relaunch({ champion, opponent, difficulty, allyDifficulty, arena, teamSize, graphics }: Omit<Launch, 'scene'>): string {
  const params = new URLSearchParams({ champion, difficulty });
  if (allyDifficulty !== difficulty) params.set('allydifficulty', allyDifficulty);
  params.set('arena', arena);
  params.set('teamsize', String(teamSize));
  if (teamSize === 1) params.set('opponent', opponent);
  if (graphics) params.set('graphics', graphics);
  return `?${params.toString()}`;
}
