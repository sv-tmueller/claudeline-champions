import type { Difficulty } from '@claudeline/bots';
import { ROSTER_IDS } from './roster';

/** The bot tiers, easiest first. A test checks each one against the bots package. */
export const DIFFICULTIES: readonly Difficulty[] = ['easy', 'normal', 'hard'];

export type SceneName = 'match' | 'sandbox';

/** What the page address asks for. */
export interface Launch {
  /** `match` is the 2v2 or 3v3 against bots. `sandbox` is the dev-only scene of the e2e specs. */
  scene: SceneName;
  /** The champion the human plays: an id with a loaded kit. */
  champion: string;
  /** The tier of every bot. */
  difficulty: Difficulty;
  /** The arena of the match: an id with a loaded definition. The sandbox always plays arena01. */
  arena: string;
  /** The team size the address asks for. The sandbox always asks 2; an arena may still play 2v2 (`playableTeamSize`). */
  teamSize: 2 | 3;
  /** `realistic` draws the champions that have a realistic export with it, offline. Absent: classic. */
  graphics?: 'realistic';
}

/** The arena the page plays when the address names none that exists. */
const DEFAULT_ARENA = 'arena01';

/**
 * Reads the query string. `kitIds` are the ids with a loaded kit, `arenaIds`
 * the ids with a loaded arena, `dev` is
 * `import.meta.env.DEV`: a production build has one scene, so the sandbox is
 * honoured only when `dev` is true. Takes the string, not the location, so a
 * later platform layer can pass its own launch arguments. The champion is the
 * first kit of the roster order unless the query names another kit; the
 * sandbox keeps it only for Quillon (`createLocalMatch` swaps her to champion 0, so
 * the heap probe of the preview key can hold a teleport slot, #436) and reads any
 * other as the first kit, which it plays. The arena is the id the query names if it is loaded,
 * else arena01, else the first loaded id; the sandbox ignores it too, since
 * the walk spec and the heap probe stand on the coordinates of arena01.
 * The team size is 3 only for the exact string "3", else 2, and the sandbox
 * (a four-champion roster) reads 2. `graphics` is set for the exact value `realistic` only.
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
  // The sandbox plays Quillon or Hargrim only (`createLocalMatch`), and the menu and the result screen show this id, so
  // it keeps the pick for Quillon alone and reads every other as the fallback.
  const champion = kitIds.includes(asked) && (!sandbox || asked === 'quillon') ? asked : fallback;
  const difficulty = DIFFICULTIES.find((tier) => tier === params.get('difficulty')) ?? 'normal';
  const fallbackArena = arenaIds.includes(DEFAULT_ARENA) ? DEFAULT_ARENA : (arenaIds[0] ?? DEFAULT_ARENA);
  const askedArena = params.get('arena') ?? '';
  const arena = !sandbox && arenaIds.includes(askedArena) ? askedArena : fallbackArena;
  const teamSize = !sandbox && params.get('teamsize') === '3' ? 3 : 2;
  const graphics: Pick<Launch, 'graphics'> = params.get('graphics') === 'realistic' ? { graphics: 'realistic' } : {};
  return { scene: sandbox ? 'sandbox' : 'match', champion, difficulty, arena, teamSize, ...graphics };
}

/** The setup the select opens on: the defaults, keeping the graphics of the address, which is not a launch key. */
export function selectLaunch(search: string, kitIds: readonly string[], arenaIds: readonly string[]): Launch {
  const { graphics } = parseLaunch(search, kitIds, arenaIds, false);
  return { ...parseLaunch('', kitIds, arenaIds, false), ...(graphics ? { graphics } : {}) };
}

/** The keys of the address that start a match without the select, in every build. */
const LAUNCH_KEYS: readonly string[] = ['champion', 'difficulty', 'arena', 'teamsize'];

/**
 * Whether the page opens on the pre-match select: when the query string has
 * none of the four launch keys and none of `devKeys`. "Has" is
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

/** The query of a relaunch: the setup is the address, so a link is the whole choice. */
export function relaunch(
  champion: string,
  difficulty: Difficulty,
  arena: string,
  teamSize: 2 | 3,
  graphics?: Launch['graphics'],
): string {
  const params = new URLSearchParams({ champion, difficulty, arena, teamsize: String(teamSize) });
  if (graphics) params.set('graphics', graphics);
  return `?${params.toString()}`;
}
