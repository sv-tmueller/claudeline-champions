import {
  DEFAULT_ROUNDS_TO_WIN,
  createMatch,
  type ArenaDef,
  type GameState,
  type KitDef,
  type MatchConfig,
  type OrbPoint,
  type PlayerConfig,
} from '@claudeline/sim';
import type { Launch, TeamSize } from './launch';

/** The seed of the local match. The bots derive their own from it. */
export const LOCAL_SEED = 1;

export interface LocalMatch {
  state: GameState;
  /** The champion ids a bot plays. Champion 0 is the human. */
  botIds: readonly number[];
}

// The sandbox of the e2e specs: its roster has Lumeth and Skerrow on team B, and
// the scene names exactly the Hargrim and Quillon kits itself, plus the pick's, so a
// kit file that joins the match later never changes the scene (champion 3 stays a bot
// without a kit, which deals no damage).
const SANDBOX_PLAYERS: readonly PlayerConfig[] = [
  { championId: 'hargrim', team: 'A' },
  { championId: 'quillon', team: 'A' },
  { championId: 'lumeth', team: 'B' },
  { championId: 'skerrow', team: 'B' },
];
const SANDBOX_KIT_IDS = ['hargrim', 'quillon'];
/** Stands in for the enemy the pick is: it has no kit there either. */
const SANDBOX_STAND_IN = 'ysmeer';
const SANDBOX_BOT_IDS: readonly number[] = [3];

// Team B of the 2v2 and the 3v3, in champion order. Team A is team B with the pick in place of its
// own entry, or of the first entry when the pick is not in the row. The 3v3 of the Hargrim
// pick is the headless 3v3 of the bots package, its `lumeth3v3` row (hargrim, quillon and
// lumeth a side). The 2v2 row has no healer, so the 2v2 matches and the live scene do not
// move. The pick stays champion 0, first on team A.
const ENEMY_ROSTER: Readonly<Record<2 | 3, readonly string[]>> = {
  2: ['hargrim', 'quillon'],
  3: ['hargrim', 'quillon', 'lumeth'],
};

/**
 * The team size the match plays: 1 when asked, the asked 3 only on an arena with three spawns on both
 * teams, else 2. The sim throws when a spawn is missing, so an arena file with two spawns a
 * team (legal for an arena, arenas.md section 3) plays 2v2 and never reaches the throw.
 */
export function playableTeamSize(asked: TeamSize, arena: Pick<ArenaDef, 'spawns'>): TeamSize {
  if (asked === 1) return 1;
  return asked === 3 && arena.spawns.teamA.length >= 3 && arena.spawns.teamB.length >= 3 ? 3 : 2;
}

function kitById(kits: readonly KitDef[], id: string): KitDef {
  const kit = kits.find((candidate) => candidate.id === id);
  if (!kit) throw new Error(`the sandbox needs the kit "${id}", which is not loaded`);
  return kit;
}

/**
 * The match the page starts, 1v1, 2v2 or 3v3 (`playableTeamSize`). Champion 0 is the pick
 * of the launch on team A, the next champions of team A are its ally bots and the
 * champions of team B are the enemy bots, by `ENEMY_ROSTER`, or in a 1v1 the opponent of the launch. The local team is always
 * A. Every champion needs a kit. The scene `sandbox` is the dev-only scene of the heap probe,
 * the walk spec and the realistic specs: the old four-champion roster with the two kits and one bot.
 * A pick other than those two takes champion 0 with Hargrim beside it and brings its own kit, so
 * any champion can be tried; an enemy it stands in for gives its place to Ysmeer.
 * Both run the match flow, `roundsToWin` rounds to win. The standard match plays with the energy
 * orb at `energyOrb` (the arena's row of `data/orbs.json`, read by main.ts); the sandbox ignores it,
 * and a missing point leaves the `energyOrb` key out of the config.
 */
export function createLocalMatch(
  launch: Launch,
  arena: ArenaDef,
  kits: readonly KitDef[],
  roundsToWin: number = DEFAULT_ROUNDS_TO_WIN,
  energyOrb?: OrbPoint,
): LocalMatch {
  if (launch.scene === 'sandbox') {
    const pick = launch.champion;
    const other = !SANDBOX_KIT_IDS.includes(pick) && kits.some((kit) => kit.id === pick);
    const sandboxKits = [...SANDBOX_KIT_IDS, ...(other ? [pick] : [])].map((id) => kitById(kits, id));
    // Quillon is champion 0 with Hargrim beside her: the heap probe of the preview key plays her, whose SPACE is a
    // teleport (#436). Hargrim, and a pick without a kit, is the roster as written.
    let players: readonly PlayerConfig[] = SANDBOX_PLAYERS;
    if (pick === 'quillon') players = [SANDBOX_PLAYERS[1]!, SANDBOX_PLAYERS[0]!, ...SANDBOX_PLAYERS.slice(2)];
    else if (other) {
      const enemies = SANDBOX_PLAYERS.slice(2).map((player) =>
        player.championId === pick ? { ...player, championId: SANDBOX_STAND_IN } : player,
      );
      players = [{ championId: pick, team: 'A' }, SANDBOX_PLAYERS[0]!, ...enemies];
    }
    const state = createMatch({ teamSize: 2, players: [...players], roundsToWin }, arena, LOCAL_SEED, sandboxKits);
    return { state, botIds: SANDBOX_BOT_IDS };
  }
  const teamSize = playableTeamSize(launch.teamSize, arena);
  const enemies = teamSize === 1 ? [launch.opponent] : ENEMY_ROSTER[teamSize];
  const own = enemies.indexOf(launch.champion);
  const allies = enemies.filter((_, index) => index !== (own < 0 ? 0 : own));
  const players: PlayerConfig[] = [
    { championId: launch.champion, team: 'A' },
    ...allies.map((championId): PlayerConfig => ({ championId, team: 'A' })),
    ...enemies.map((championId): PlayerConfig => ({ championId, team: 'B' })),
  ];
  const config: MatchConfig = { teamSize, players, roundsToWin };
  if (energyOrb !== undefined) config.energyOrb = energyOrb;
  const state = createMatch(config, arena, LOCAL_SEED, kits);
  return { state, botIds: Array.from({ length: 2 * teamSize - 1 }, (_, index) => index + 1) };
}
