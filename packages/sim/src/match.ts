import type { ArenaDef } from './arena';
import { DEFAULT_MAX_HEALTH } from './constants';
import { SLOTS } from './input';
import { validateKit } from './kit';
import type { KitDef } from './kit';
import { checkOrbPoint } from './orb';
import type { ChampionState, GameState, MatchConfig, TeamId } from './state';

function fail(problem: string): never {
  throw new Error(`Invalid match: ${problem}`);
}

/**
 * Starts a match. `kits` are the ability kits, plain data: a player whose `championId` equals a
 * kit's id gets that kit's health, speed and abilities, and any other player gets none and the
 * default health and base speed. Every kit given is validated and an id may appear once; the state
 * keeps a copy of the kits the players use, in the order they were given. With `roundsToWin` the
 * match starts in its warmup (see `flow.ts`); without it the match is free play and the state has
 * no `match` key. With `energyOrb` the point is validated, and a match with flow gets the orb.
 */
export function createMatch(
  config: MatchConfig,
  arena: ArenaDef,
  seed: number,
  kits: readonly KitDef[] = [],
): GameState {
  const { teamSize, players, roundsToWin, energyOrb } = config;
  if (teamSize !== 1 && teamSize !== 2 && teamSize !== 3) fail('teamSize must be 1, 2 or 3');
  if (players.length !== 2 * teamSize) {
    fail(`expected ${2 * teamSize} players, got ${players.length}`);
  }
  if (!Number.isInteger(seed)) fail('seed must be an integer');
  if (roundsToWin !== undefined && !(Number.isSafeInteger(roundsToWin) && roundsToWin >= 1)) {
    fail('roundsToWin must be a positive integer');
  }
  if (energyOrb !== undefined) {
    const problem = checkOrbPoint(energyOrb, arena);
    if (problem !== undefined) fail(`energyOrb ${problem}`);
  }

  const checked = kits.map((kit) => validateKit(kit));
  const ids = new Set<string>();
  for (const kit of checked) {
    if (ids.has(kit.id)) fail(`duplicate kit id "${kit.id}"`);
    ids.add(kit.id);
  }
  const used = checked.filter((kit) => players.some((p) => p.championId === kit.id));

  const teams: TeamId[] = ['A', 'B'];
  for (const team of teams) {
    const count = players.filter((p) => p.team === team).length;
    if (count !== teamSize) fail(`team ${team} has ${count} players, expected ${teamSize}`);
    const spawns = team === 'A' ? arena.spawns.teamA : arena.spawns.teamB;
    if (spawns.length < teamSize) {
      fail(`team ${team} has ${spawns.length} spawns, needs ${teamSize}`);
    }
  }

  const placed: Record<TeamId, number> = { A: 0, B: 0 };
  const champions: ChampionState[] = players.map((player, id) => {
    const slot = placed[player.team]++;
    const spawns = player.team === 'A' ? arena.spawns.teamA : arena.spawns.teamB;
    const [x, y] = spawns[slot] as [number, number];
    const ahead = player.team === 'A' ? 100 : -100;
    const kit = used.find((k) => k.id === player.championId);
    const maxHealth = kit ? kit.maxHealth : DEFAULT_MAX_HEALTH;
    const built: ChampionState = {
      id,
      team: player.team,
      championId: player.championId,
      x,
      y,
      vx: 0,
      vy: 0,
      facing: player.team === 'A' ? 0 : Math.PI,
      aimX: Math.round(x * 100) + ahead,
      aimY: Math.round(y * 100) + 0,
      // A double at first, set to the whole `maxHealth` below, like `recoverable`: see there.
      health: 0.5,
      maxHealth,
      recoverable: 0.5,
      energy: 0,
      alive: true,
      statuses: [],
      dash: null,
      cooldowns: SLOTS.map(() => 0),
      cast: null,
    };
    // V8 gives a field the representation of the first value stored in it: a whole number makes it a
    // Smi, and the first value that is not whole changes it to a double, which marks the optimized code
    // of every function that loads from a champion, in the bots, the sim and the client, for
    // deoptimization at once (47 to 85 marks in a Chromium trace). Two things take a fraction of a point:
    // the ring (`damagePerSecond / TICK_RATE` a tick) and a heal that a wound cuts (`applyHeal`: `amount *
    // (100 - 10 * stacks) / 100`), which changes `health` and `recoverable` in the same tick. Of 1512
    // seeded 2v2 matches 294 get a fractional health: 193 first by the ring, 101 first by a wound-cut heal,
    // as early as tick 360 in round 1. The literals above make both fields doubles from the start, and these
    // stores give them their values. The values are the same: no checksum, state or snapshot reads a
    // representation (#349; bots.md, "The wave of class X in C3 (#349, slice 5 of #303)").
    built.health = maxHealth;
    built.recoverable = 0;
    // The key is left out, never undefined, for a kit with no counter (`checksum` throws on it).
    if (kit?.counter !== undefined) built.counter = { count: 0, lastHitTick: 0 };
    return built;
  });

  const state: GameState = {
    tick: 0,
    // A double at first, set to the seed below: the first draw stores a word past the Smi range (see below).
    rng: 0.5,
    arena: JSON.parse(JSON.stringify(arena)) as ArenaDef,
    champions,
    nextEntityId: champions.length,
    projectiles: [],
    areas: [],
    kits: used,
    casts: [],
    events: [],
  };
  // The third first value that is not a Smi: `nextRandom` stores a uint32 word, and one past 2^30 (Chromium's
  // Smi range; Node's goes to 2^31) makes a field that was a Smi a double, and with it the map of the state
  // that every function taking `(state, ...)` checks (`stepCounters`, `teamSight`, `isReferenced`: the 65
  // marks of tick 5489, 4289 + `ORB_COLLECTIBLE_TICKS`, the first orb contest of round 3, in the fog-on
  // Durnhal 3v3 arena03 trace; bots.md, "The wave of class X in C3 (#349, slice 5 of #303)"). The seed is stored after the literal, as for the
  // champions above. Nothing resets `rng` later: only `nextRandom` writes it. The value is the seed, so the
  // sequence is the same, and the 0.5 is never read.
  state.rng = seed >>> 0;
  // A key that is missing, not undefined, marks free play: checksum and JSON both see the difference.
  if (roundsToWin !== undefined) {
    state.match = {
      phase: 'warmup',
      phaseTicks: 0,
      round: 0,
      roundsToWin,
      score: { A: 0, B: 0 },
      ring: null,
    };
    // Copies plus 0, never the config object, and never a -0.
    if (energyOrb !== undefined) {
      state.match.orb = { x: energyOrb.x + 0, y: energyOrb.y + 0, taken: false };
    }
  }
  return state;
}
