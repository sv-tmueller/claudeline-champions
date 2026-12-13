import type { ChampionState, TeamSight } from '@claudeline/sim';

// What a bot may read of the other team (fog of war F5a, bots.md API): `think(state, sight?)` gets
// the sight record of its own team (`TeamSight` of the sim's vision.ts) and reads an enemy
// champion, a projectile or an area only when the record marks it. These are the tests every reader
// makes, one cheap test each, so the default path (no record) stays the code it was. They take the
// record and an object and return a boolean, which Maglev inlines without boxing anything.
//
// A mark is 1 for seen and 0 for not seen, and a mark past the end of the array reads undefined,
// which is not 1: an entity the record does not list is not seen. Allies, the arena, the match
// state, the orb and the ring are never hidden and never come through here.
//
// No bot reads `state.areas` today (the bolts are the only thing of the other team that the dodge
// reads besides the champions), so there is no area test; the day a bot reads one, it adds
// `view.areas[index] === 1` here and the metamorphic test (packages/bots/test/fog.test.ts) already
// replaces the unseen areas.

/**
 * Whether a bot with `view` may read the champion `c`, an enemy of it. True with no record and with
 * a record whose `fog` is off; else true when the record marks the champion.
 */
export function seesChampion(view: TeamSight | undefined, c: ChampionState): boolean {
  return view === undefined || !view.fog || view.champions[c.id] === 1;
}

/**
 * Whether a bot with `view` may read the projectile at `index` of `state.projectiles`, one of the
 * other team. True with no record and with a record whose `fog` is off; else true when marked.
 */
export function seesProjectile(view: TeamSight | undefined, index: number): boolean {
  return view === undefined || !view.fog || view.projectiles[index] === 1;
}
