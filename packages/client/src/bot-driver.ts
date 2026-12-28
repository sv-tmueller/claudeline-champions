import { createBot, type Bot, type Difficulty } from '@claudeline/bots';
import { createTeamSight, teamSight, type GameState, type PlayerInput, type TeamId, type TeamSight } from '@claudeline/sim';

/**
 * The sight record of each team that has a bot (fog of war F9): the records of `teamSight`, written for the
 * state the bots think on. The driver reads the record of a bot's own team and never writes one.
 */
export interface BotSights {
  readonly A: TeamSight;
  readonly B: TeamSight;
}

/**
 * The records of a local match with the fog on: the human team's is the one the client already writes for
 * the drawing (`Fog.sight`), used as it is, and the other team gets one of its own, allocated once.
 */
export function createBotSights(humanTeam: TeamId, humanSight: TeamSight): BotSights {
  return humanTeam === 'A' ? { A: humanSight, B: createTeamSight() } : { A: createTeamSight(), B: humanSight };
}

/**
 * Call after every step, with the human's record written (`Fog.update`): writes the record of the team that
 * is not the human's, one more `teamSight` a tick. Allocates nothing once the record has grown to the state.
 */
export function updateBotSights(state: GameState, sights: BotSights, humanTeam: TeamId): void {
  if (humanTeam === 'A') teamSight(state, 'B', sights.B);
  else teamSight(state, 'A', sights.A);
}

/** Drives the bots of a match, in the main thread. */
export interface BotDriver {
  /**
   * Call once per tick, before `step`: writes `inputs[id]` for every driven id
   * and touches no other entry. Each bot returns its own record, which its next
   * think overwrites (by the bots' API), and the sim copies it in `step`.
   *
   * `sights` is the sight of each team, written for this state: each bot reads the record of its
   * champion's team (`state.champions[id].team`) and so sees what its team sees. With none, every bot
   * has full vision, which is how the old call and `fog=off` play.
   */
  think(state: GameState, inputs: (PlayerInput | undefined)[], sights?: BotSights): void;
}

interface Driven {
  id: number;
  bot: Bot;
}

/**
 * One bot per id, all on the same difficulty or each on the one `difficulty` gives for its id. The bot of champion `id` gets
 * the seed `seed * 100 + id`, so the bots of one match draw from separate
 * streams and the same seed gives the same bots. The list is built once and
 * `think` is an indexed loop over it, since it runs in the frame path: this
 * file is counted by the heap probe in e2e/combat.spec.ts.
 */
export function createBotDriver(
  ids: readonly number[],
  difficulty: Difficulty | ((id: number) => Difficulty),
  seed: number,
): BotDriver {
  const tierOf = typeof difficulty === 'function' ? difficulty : () => difficulty;
  const driven: Driven[] = ids.map((id) => ({ id, bot: createBot(id, tierOf(id), seed * 100 + id) }));
  return {
    think(state, inputs, sights) {
      for (let i = 0; i < driven.length; i++) {
        const entry = driven[i] as Driven;
        const team = (state.champions[entry.id] as { team: TeamId }).team;
        inputs[entry.id] = entry.bot.think(state, sights === undefined ? undefined : sights[team]);
      }
    },
  };
}
