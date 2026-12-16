import { expect } from 'vitest';
import { Button, ORB_COLLECTIBLE_TICKS, SLOTS, checksum, cloneState, hasLineOfSight, step } from '@claudeline/sim';
import type { ChampionState, GameState, KitDef, PlayerInput, SimEvent, Slot } from '@claudeline/sim';
import {
  oracleCornered,
  oracleDashLanding,
  oracleLanding,
  teleportAfterWalksAhead,
  triggerProblems,
} from './escape-oracle';
import type { EscapeRow, OracleLanding } from './escape-oracle';
import type { MatchRun } from './helpers';
import {
  checkInvariants,
  clearShotOracle,
  createStallTracker,
  createTeleportTally,
  jsonKits,
  kitOf,
  eightKits,
  nineKits,
  rosterKits,
  sevenKits,
  sixKits,
  stallMessage,
  tallyTeleports,
  validInput,
} from './helpers';
import type { TeleportTally, WorstStall } from './helpers';
import { hargrimKit, quillonKit } from './kits';

export const TICKS = 3600;

/**
 * A band of centre distances. A row without `margin` is a kit band, tested with the 1 m range
 * margin off its top; an opener row (see bots.md, Openers and escapes) is the literal band with
 * `margin: 0`. `motion` is the condition of an opener: the target walks away from the champion or
 * toward it, by the sign of (target - champion) . target velocity. `needs` is the other one.
 */
export interface Band {
  min: number;
  max: number;
  margin?: number;
  motion?: 'away' | 'closing';
  /**
   * Quiet Dart: the target has an escape ready, see `escapeReady`. Binding Sigil: the target is
   * within 6 m of an alive ally of the champion, itself not counted, see `nearAlly`.
   */
  needs?: 'escapeReady' | 'nearAlly';
}

// The oracle's own band and clearance tables, one per kit set, written out from the kit files
// and not from src: they must not import the code under test. Keys are `champion:SLOT` and
// `champion:SLOT:ex`. A pressed slot that is not in a table fails the test, so a slot with no band
// is never pressed. The clearance is the width of the shot of each pressed ability: the first
// projectile radius, or the champion radius 0.5 for an ability with no projectile.
export interface KitSet {
  name: string;
  kits: () => KitDef[];
  bands: Record<string, Band>;
  clearances: Record<string, number>;
  /** The ally rows: the slots a champion presses at an ally, see `AllyRow`. */
  allies: Record<string, AllyRow>;
}

/**
 * An ally slot, written from the kit file (docs/architecture/bots.md, Casting, Ally slots): the
 * slot is pressed at an alive ally of the champion that can take at least `need` health (no
 * overheal): is missing it and, for a `heals` row, has it in its `recoverable` band (rules.md
 * section 5, #463; a shield restores no health and reads the health missing alone), within `reach`
 * less the 1 m margin of it, and for a bolt with a clear shot of
 * `clearance`. A bolt never hits its owner (the champion is not an ally of itself) and is aimed at
 * the ally; an area on allies is placed on the champion and counts the champion itself. Of several
 * allies the one with the lowest health fraction is the one, a tie going to the lower id.
 */
export interface AllyRow {
  bolt: boolean;
  /** Speed times lifetime over 60 for a bolt; the radius plus 0.5 for an area. */
  reach: number;
  need: number;
  /** True when `need` is a heal, which the band of the ally bounds; false for a shield. */
  heals: boolean;
  /** The width of the shot of a bolt; unused for an area. */
  clearance: number;
  /** The speed of a bolt, which the aim leads with. */
  speed: number;
}

/**
 * The escape rows, the same for both kit sets (Skip is a 4 m teleport in each; it is fixed in the
 * shipped kit and not in the test kit, which the oracle does not need: it reads the landing from
 * the sim). An escape press has no band and no shot test: it needs the trigger (a retreat with the
 * target within 6 m, or a kite inside rangeMin), and for a teleport a landing that the oracle finds
 * by its own first-of-five search. Hush Ward is pressed only when Skip is not ready or has none.
 */
export const ESCAPES: Record<string, EscapeRow> = {
  'hargrim:R': { slot: 'R', teleport: null, after: null },
  'quillon:SPACE': { slot: 'SPACE', teleport: 4, after: null },
  'quillon:R': { slot: 'R', teleport: null, after: { slot: 'SPACE', teleport: 4 } },
  // Vanish Step: a 5 m teleport that is not fixed (the shipped Skerrow kit only).
  'skerrow:R': { slot: 'R', teleport: 5, after: null },
  // Lunge away (#438): a 6 m dash with a landing of its own, pressed only with Vanish Step not
  // ready or without a landing. The slot has the opener band of 5 to 6 m too (below), which passes
  // a press off the trigger; on the trigger the dash hold lets only this row through, and the press
  // is the base Lunge below the energy of an EX press, and the EX Lunge from it (#475, the next row).
  'skerrow:SPACE': { slot: 'SPACE', teleport: null, dash: 6, after: { slot: 'R', teleport: 5 } },
  // The EX Lunge away (#475): the same escape with the EX dash of 8 m, searched with its own range.
  'skerrow:SPACE:ex': { slot: 'SPACE', teleport: null, dash: 8, after: { slot: 'R', teleport: 5 } },
  // Lantern Burst: the trigger is Lumeth's own (3 m, any intent but idle), and it costs nothing.
  'lumeth:E': { slot: 'E', teleport: null, after: null },
  // Glide: a 4 m dash with a landing of its own, pressed only with Lantern Burst not ready.
  'lumeth:SPACE': { slot: 'SPACE', teleport: null, dash: 4, after: { slot: 'E', teleport: null } },
  // Reed Step: a 4.5 m dash with a landing of its own, the first escape of Ondrel; Reed Screen
  // follows it, pressed only when Reed Step is not ready, rooted or without a landing.
  'ondrel:SPACE': { slot: 'SPACE', teleport: null, dash: 4.5, after: null },
  'ondrel:R': { slot: 'R', teleport: null, after: { slot: 'SPACE', teleport: null, dash: 4.5 } },
  // Flare Step: a 6 m teleport that is not fixed, the first escape of Brimwick; Smoke Pot follows.
  'brimwick:SPACE': { slot: 'SPACE', teleport: 6, after: null },
  'brimwick:R': { slot: 'R', teleport: null, after: { slot: 'SPACE', teleport: 6 } },
  // Bulwark Charge: a 5 m dash with a landing of its own, the first escape of Durnhal and an escape
  // only (no band below, so a press off the trigger fails the run); Aegis Line follows it, pressed
  // only when Bulwark Charge is not ready, rooted or without a landing.
  'durnhal:SPACE': { slot: 'SPACE', teleport: null, dash: 5, after: null },
  'durnhal:R': { slot: 'R', teleport: null, after: { slot: 'SPACE', teleport: null, dash: 5 } },
  // Tumble: a 5 m dash with a landing of its own, the first escape of Wrenna and an escape only (no
  // band below); Fade Step follows it, pressed only when Tumble is not ready, rooted or without a
  // landing, and spends the counter to cut Tumble's cooldown.
  'wrenna:SPACE': { slot: 'SPACE', teleport: null, dash: 5, after: null },
  'wrenna:R': { slot: 'R', teleport: null, after: { slot: 'SPACE', teleport: null, dash: 5 } },
  // Drift: a 4 m dash with a landing of its own, the first escape of Ysmeer and an escape only (no
  // band below); Eclipse follows it, pressed only when Drift is not ready, rooted or without a landing.
  'ysmeer:SPACE': { slot: 'SPACE', teleport: null, dash: 4, after: null },
  'ysmeer:R': { slot: 'R', teleport: null, after: { slot: 'SPACE', teleport: null, dash: 4 } },
};

/**
 * Whether the target has a way out, by the escape rows above: one of its escape slots has a
 * cooldown of at most 1 and it is neither stunned nor silenced. Written here from the rows, not
 * from the rules of src.
 */
function escapeReady(target: ChampionState): boolean {
  if (target.statuses.some((st) => st.type === 'stun' || st.type === 'silence')) return false;
  return Object.entries(ESCAPES).some(
    ([key, row]) =>
      key.startsWith(`${target.championId}:`) &&
      (target.cooldowns[SLOTS.indexOf(row.slot)] ?? Infinity) <= 1,
  );
}

/**
 * Whether the target is within 6 m of an alive ally of `c`, `c` itself not counted. Written here
 * from the rule of bots.md (Openers and escapes), not from the code of the bot.
 */
function nearAlly(state: GameState, c: ChampionState, target: ChampionState): boolean {
  return state.champions.some(
    (o) =>
      o.alive &&
      o.team === c.team &&
      o.id !== c.id &&
      Math.hypot(o.x - target.x, o.y - target.y) <= 6,
  );
}

/**
 * The ultimates the bot holds for a low or cornered target: the key and the health at or below
 * which a target is low, the damage F does (written from the kit files: 40 for Reaper's Dance, 55
 * for Grand Finale). A press passes only when the target is that low or the oracle finds it
 * cornered. Drowned Ground is not held: its damage reads one pulse of the five.
 */
export const HELD: Record<string, number> = { 'skerrow:F': 40, 'brimwick:F': 55 };

const HARGRIM_BANDS: Record<string, Band> = {
  'hargrim:M1': { min: 0, max: 3 },
  'hargrim:M2': { min: 0, max: 5 },
  'hargrim:M2:ex': { min: 0, max: 5.75 },
  'hargrim:SPACE': { min: 4, max: 5, margin: 0 },
  'hargrim:SPACE:ex': { min: 0, max: 9 },
  'hargrim:E': { min: 4, max: 7, margin: 0, motion: 'away' },
  'hargrim:F': { min: 0, max: 10 },
};
const HARGRIM_CLEARANCES: Record<string, number> = {
  'hargrim:M1': 0.5,
  'hargrim:M2': 0.5,
  'hargrim:M2:ex': 0.5,
  'hargrim:SPACE': 0.5,
  'hargrim:SPACE:ex': 0.5,
  'hargrim:E': 0.4,
  'hargrim:F': 0.5,
};

// data/kits/skerrow.json, in the shipped set only (the test kits have no Skerrow): a melee arc is
// its radius plus 0.5; the bolts are speed times lifetime in ticks over 60; Lunge is the opener
// band [5, 6] with no margin; the EX Lunge is the dash 8 plus its arc 2 plus 0.5; the ultimate is
// the teleport 8 plus its arc 2.5 plus 0.5.
const SKERROW_BANDS: Record<string, Band> = {
  'skerrow:M1': { min: 0, max: 2.5 },
  'skerrow:M2': { min: 0, max: (24 * 25) / 60 },
  'skerrow:SPACE': { min: 5, max: 6, margin: 0 },
  'skerrow:SPACE:ex': { min: 0, max: 10.5 },
  'skerrow:Q': { min: 0, max: (20 * 33) / 60, needs: 'escapeReady' },
  'skerrow:E': { min: 0, max: 3 },
  'skerrow:E:ex': { min: 0, max: 3 },
  'skerrow:F': { min: 0, max: 11 },
};
const SKERROW_CLEARANCES: Record<string, number> = {
  'skerrow:M1': 0.5,
  'skerrow:M2': 0.2,
  'skerrow:SPACE': 0.5,
  'skerrow:SPACE:ex': 0.5,
  'skerrow:Q': 0.3,
  'skerrow:E': 0.5,
  'skerrow:E:ex': 0.5,
  'skerrow:F': 0.5,
};

// data/kits/lumeth.json, in the shipped set only. The enemy bands: Mend Bolt is a bolt of 20 m/s for
// 36 ticks (12 m), which she also presses at an enemy when no ally needs it; Binding Sigil is an area
// at the aim, range 9 plus radius 2 plus 0.5, an opener at a target beside an ally; Lantern Burst
// is an area around her, radius 3 plus 0.5, which she presses as an escape (the row in `ESCAPES`;
// the band is the kit's and is never what presses it, because her trigger reaches farther than its
// top). Soothing Surge, Aegis Veil and Dawnbloom reach allies only (Dawnbloom's slow on enemies is
// no reason to press it), so they have no band: they are pressed through the ally rows below, and
// without an ally that qualifies a press of them fails the run.
const LUMETH_BANDS: Record<string, Band> = {
  'lumeth:M1': { min: 0, max: (20 * 36) / 60 },
  'lumeth:Q': { min: 0, max: 11.5, needs: 'nearAlly' },
  'lumeth:E': { min: 0, max: 3.5 },
};
const LUMETH_CLEARANCES: Record<string, number> = {
  'lumeth:M1': 0.35,
  'lumeth:Q': 0.5,
  'lumeth:E': 0.5,
};
// Her ally rows: Mend Bolt heals 10 (20 m/s, 36 ticks, 0.35 m); Soothing Surge 14 (16 m/s, 38 ticks,
// 0.5 m); Aegis Veil shields 30 and Dawnbloom heals 30, both on allies within 5 m of her plus 0.5.
// The EX variants of M2 and R have no row: they have no enemy band and are never pressed.
const LUMETH_ALLIES: Record<string, AllyRow> = {
  'lumeth:M1': { bolt: true, reach: (20 * 36) / 60, need: 10, heals: true, clearance: 0.35, speed: 20 },
  'lumeth:M2': { bolt: true, reach: (16 * 38) / 60, need: 14, heals: true, clearance: 0.5, speed: 16 },
  'lumeth:R': { bolt: false, reach: 5.5, need: 30, heals: false, clearance: 0, speed: 0 },
  'lumeth:F': { bolt: false, reach: 5.5, need: 30, heals: true, clearance: 0, speed: 0 },
};

// data/kits/ondrel.json, in the six-kit set only: the Mire is an area at the aim (range 8, radius 2,
// and 2.5 for the EX variant) plus 0.5; Undertow is a bolt of 16 m/s for 30 ticks, an opener at a
// target walking away; Reed Step reaches the area it leaves behind (radius 1.5 plus 0.5), which
// is a band beside its escape row; Reed Fence and Reed Screen are areas around her (radius 2.5 and
// 3, plus 0.5); Drowned Ground is the area at the aim (range 8, radius 4) plus 0.5 and is not held.
const ONDREL_BANDS: Record<string, Band> = {
  'ondrel:M1': { min: 0, max: (20 * 30) / 60 },
  'ondrel:M2': { min: 0, max: 8 + 2 + 0.5 },
  'ondrel:M2:ex': { min: 0, max: 8 + 2.5 + 0.5 },
  'ondrel:SPACE': { min: 0, max: 1.5 + 0.5 },
  'ondrel:Q': { min: 0, max: 2.5 + 0.5 },
  'ondrel:E': { min: 0, max: (16 * 30) / 60, motion: 'away' },
  'ondrel:E:ex': { min: 0, max: (16 * 30) / 60 },
  'ondrel:R': { min: 0, max: 3 + 0.5 },
  'ondrel:F': { min: 0, max: 8 + 4 + 0.5 },
};
const ONDREL_CLEARANCES: Record<string, number> = {
  'ondrel:M1': 0.3,
  'ondrel:M2': 0.5,
  'ondrel:M2:ex': 0.5,
  'ondrel:SPACE': 0.5,
  'ondrel:Q': 0.5,
  'ondrel:E': 0.5,
  'ondrel:E:ex': 0.5,
  'ondrel:R': 0.5,
  'ondrel:F': 0.5,
};

// data/kits/brimwick.json, in the six-kit set only: Firecracker is an area at the aim (range 9,
// radius 1.5, and 2 for the EX variant) plus 0.5; Flash Powder, Starshell and Grand Finale are
// bolts, the first an opener at a target walking toward her; Flare Step reaches nobody (a teleport,
// so it has no band); Smoke Pot is the area around her (radius 3.5) plus 0.5.
const BRIMWICK_BANDS: Record<string, Band> = {
  'brimwick:M1': { min: 0, max: (20 * 33) / 60 },
  'brimwick:M2': { min: 0, max: 9 + 1.5 + 0.5 },
  'brimwick:M2:ex': { min: 0, max: 9 + 2 + 0.5 },
  'brimwick:Q': { min: 0, max: (24 * 25) / 60, motion: 'closing' },
  'brimwick:E': { min: 0, max: (12 * 50) / 60 },
  'brimwick:E:ex': { min: 0, max: (12 * 50) / 60 },
  'brimwick:R': { min: 0, max: 3.5 + 0.5 },
  'brimwick:F': { min: 0, max: (20 * 36) / 60 },
};
const BRIMWICK_CLEARANCES: Record<string, number> = {
  'brimwick:M1': 0.3,
  'brimwick:M2': 0.5,
  'brimwick:M2:ex': 0.5,
  'brimwick:Q': 0.35,
  'brimwick:E': 0.6,
  'brimwick:E:ex': 0.6,
  'brimwick:R': 0.5,
  'brimwick:F': 0.5,
};

// data/kits/durnhal.json, in the seven-kit set only: the M1 arc is its radius plus 0.5; Shield Bash
// (M2) is an area ahead of him (2 m ahead, radius 2) plus 0.5; the Q area is around him (radius 2.5)
// plus 0.5; Breaker Throw is a bolt of 18 m/s for 30 ticks, an opener at a target walking away, its
// EX variant without the condition; Last Bastion is the area around him (radius 4.5) plus 0.5 and is
// not held. Bulwark Charge has no band here (it is an escape only, a flag of its rule, and the row
// in `ESCAPES`), and Aegis Line reaches no enemy (its area is on allies), so neither has a band.
const DURNHAL_BANDS: Record<string, Band> = {
  'durnhal:M1': { min: 0, max: 3.5 + 0.5 },
  'durnhal:M2': { min: 0, max: 2 + 2 + 0.5 },
  'durnhal:M2:ex': { min: 0, max: 2 + 2 + 0.5 },
  'durnhal:Q': { min: 0, max: 2.5 + 0.5 },
  'durnhal:E': { min: 0, max: (18 * 30) / 60, motion: 'away' },
  'durnhal:E:ex': { min: 0, max: (18 * 30) / 60 },
  'durnhal:F': { min: 0, max: 4.5 + 0.5 },
};
const DURNHAL_CLEARANCES: Record<string, number> = {
  'durnhal:M1': 0.5,
  'durnhal:M2': 0.5,
  'durnhal:M2:ex': 0.5,
  'durnhal:Q': 0.5,
  'durnhal:E': 0.4,
  'durnhal:E:ex': 0.4,
  'durnhal:F': 0.5,
};

// data/kits/wrenna.json, in the eight-kit set only: Longbow, Poison Dart, Pinning Shot and Heartseeker
// are bolts (speed times lifetime in ticks over 60), Pinning Shot an opener at a target walking
// toward her; Heartseeker and its EX variant share a reach. The Rain of Arrows is the area at the
// aim (range 13, radius 3) plus 0.5. Tumble and Fade Step reach nobody (a dash and a shield), so
// neither has a band: they are pressed as escapes, the rows in `ESCAPES`.
const WRENNA_BANDS: Record<string, Band> = {
  'wrenna:M1': { min: 0, max: (24 * 35) / 60 },
  'wrenna:M2': { min: 0, max: (22 * 35) / 60 },
  'wrenna:M2:ex': { min: 0, max: (22 * 35) / 60 },
  'wrenna:Q': { min: 0, max: (20 * 36) / 60, motion: 'closing' },
  'wrenna:E': { min: 0, max: (25 * 38) / 60 },
  'wrenna:E:ex': { min: 0, max: (25 * 38) / 60 },
  'wrenna:F': { min: 0, max: 13 + 3 + 0.5 },
};
const WRENNA_CLEARANCES: Record<string, number> = {
  'wrenna:M1': 0.25,
  'wrenna:M2': 0.35,
  'wrenna:M2:ex': 0.35,
  'wrenna:Q': 0.4,
  'wrenna:E': 0.25,
  'wrenna:E:ex': 0.25,
  'wrenna:F': 0.5,
};

// data/kits/ysmeer.json, in the nine-kit set only: Starbolt, Gravity Well and Comet are bolts (speed
// times lifetime in ticks over 60; the `endArea` of Gravity Well and of the Comet EX adds nothing to
// the reach); the Falling Star (range 11, radius 2, and 2.5 for the EX variant) and Supernova (range
// 12, radius 3.5) are areas at the aim plus 0.5, and the fuse changes no band; Eclipse is the area
// around her (radius 3) plus 0.5. Drift reaches nobody (a dash), so it has no band: it is pressed as
// an escape, the row in `ESCAPES`. No slot has an opener condition.
const YSMEER_BANDS: Record<string, Band> = {
  'ysmeer:M1': { min: 0, max: (20 * 33) / 60 },
  'ysmeer:M2': { min: 0, max: 11 + 2 + 0.5 },
  'ysmeer:M2:ex': { min: 0, max: 11 + 2.5 + 0.5 },
  'ysmeer:Q': { min: 0, max: (12 * 50) / 60 },
  'ysmeer:E': { min: 0, max: (18 * 40) / 60 },
  'ysmeer:E:ex': { min: 0, max: (18 * 40) / 60 },
  'ysmeer:R': { min: 0, max: 3 + 0.5 },
  'ysmeer:F': { min: 0, max: 12 + 3.5 + 0.5 },
};
const YSMEER_CLEARANCES: Record<string, number> = {
  'ysmeer:M1': 0.25,
  'ysmeer:M2': 0.5,
  'ysmeer:M2:ex': 0.5,
  'ysmeer:Q': 0.5,
  'ysmeer:E': 0.4,
  'ysmeer:E:ex': 0.4,
  'ysmeer:R': 0.5,
  'ysmeer:F': 0.5,
};

export const KIT_SETS: KitSet[] = [
  {
    // packages/bots/test/kits.ts: Quillon with speeds and lifetimes that give exact decimal
    // reaches.
    name: 'the test kits',
    kits: () => [hargrimKit(), quillonKit()],
    bands: {
      ...HARGRIM_BANDS,
      'quillon:M1': { min: 0, max: 14 },
      'quillon:M2': { min: 0, max: 12 },
      'quillon:M2:ex': { min: 0, max: 12 },
      'quillon:Q': { min: 0, max: 10, motion: 'closing' },
      'quillon:E': { min: 0, max: 18 },
      'quillon:E:ex': { min: 0, max: 18 },
      'quillon:F': { min: 0, max: 20 },
    },
    clearances: {
      ...HARGRIM_CLEARANCES,
      'quillon:M1': 0.25,
      'quillon:M2': 0.4,
      'quillon:M2:ex': 0.6,
      'quillon:Q': 0.6,
      'quillon:E': 0.2,
      'quillon:E:ex': 0.2,
      'quillon:F': 0.6,
    },
    allies: {},
  },
  {
    // data/kits/hargrim.json and quillon.json: speed times lifetime in ticks over 60 for each bolt.
    name: 'the three shipped kits',
    kits: jsonKits,
    bands: {
      ...HARGRIM_BANDS,
      'quillon:M1': { min: 0, max: (22 * 38) / 60 },
      'quillon:M2': { min: 0, max: (14 * 51) / 60 },
      'quillon:M2:ex': { min: 0, max: (14 * 51) / 60 },
      'quillon:Q': { min: 0, max: 10, motion: 'closing' },
      'quillon:E': { min: 0, max: (25 * 43) / 60 },
      'quillon:E:ex': { min: 0, max: (25 * 43) / 60 },
      'quillon:F': { min: 0, max: 20 },
      ...SKERROW_BANDS,
      ...LUMETH_BANDS,
    },
    clearances: {
      ...HARGRIM_CLEARANCES,
      'quillon:M1': 0.25,
      'quillon:M2': 0.4,
      'quillon:M2:ex': 0.6,
      'quillon:Q': 0.6,
      'quillon:E': 0.2,
      'quillon:E:ex': 0.2,
      'quillon:F': 0.6,
      ...SKERROW_CLEARANCES,
      ...LUMETH_CLEARANCES,
    },
    allies: LUMETH_ALLIES,
  },
];

/** The shipped set with Lumeth's kit: `jsonKits()` has no Lumeth, so the plain runs stay as they were. */
export const LUMETH_SET: KitSet = { ...(KIT_SETS[1] as KitSet), name: 'the four shipped kits', kits: rosterKits };
/** The shipped set with Ondrel's and Brimwick's kits too: the six kits, for the runs of the two new champions. */
export const SIX_SET: KitSet = {
  ...(KIT_SETS[1] as KitSet),
  name: 'the six shipped kits',
  kits: sixKits,
  bands: { ...(KIT_SETS[1] as KitSet).bands, ...ONDREL_BANDS, ...BRIMWICK_BANDS },
  clearances: {
    ...(KIT_SETS[1] as KitSet).clearances,
    ...ONDREL_CLEARANCES,
    ...BRIMWICK_CLEARANCES,
  },
};

/** The seven shipped kits: the six and Durnhal's, for the runs of #211. */
export const SEVEN_SET: KitSet = {
  ...SIX_SET,
  name: 'the seven shipped kits',
  kits: sevenKits,
  bands: { ...SIX_SET.bands, ...DURNHAL_BANDS },
  clearances: { ...SIX_SET.clearances, ...DURNHAL_CLEARANCES },
};

/** The eight shipped kits: the seven and Wrenna's, for the runs of #281. */
export const EIGHT_SET: KitSet = {
  ...SEVEN_SET,
  name: 'the eight shipped kits',
  kits: eightKits,
  bands: { ...SEVEN_SET.bands, ...WRENNA_BANDS },
  clearances: { ...SEVEN_SET.clearances, ...WRENNA_CLEARANCES },
};

/** The nine shipped kits: the eight and Ysmeer's, for the runs of #307. */
export const NINE_SET: KitSet = {
  ...EIGHT_SET,
  name: 'the nine shipped kits',
  kits: nineKits,
  bands: { ...EIGHT_SET.bands, ...YSMEER_BANDS },
  clearances: { ...EIGHT_SET.clearances, ...YSMEER_CLEARANCES },
};

/** The pressed abilities that start with a dash, which a root skips and an escape think holds. */
const DASHES = new Set([
  'hargrim:SPACE',
  'hargrim:SPACE:ex',
  'hargrim:F',
  'skerrow:SPACE',
  'skerrow:SPACE:ex',
  'lumeth:SPACE',
  'ondrel:SPACE',
  'durnhal:SPACE',
  'wrenna:SPACE',
  'ysmeer:SPACE',
]);

/**
 * The pressed abilities whose first top-level effect is a melee arc, written from the kit files
 * (data/kits/hargrim.json, skerrow.json and durnhal.json; the test kits' Hargrim M1 is one too).
 * The sim's arc ignores obstacles (melee.ts), so a press of one needs neither a line of sight nor
 * a clear shot (bots.md, Clear shot). An arc after a dash or a teleport (the EX Lunge, Reaper's
 * Dance) is not one: the dash stops at an obstacle and the teleport needs a line of sight.
 */
export const MELEE = new Set(['hargrim:M1', 'skerrow:M1', 'skerrow:E', 'skerrow:E:ex', 'durnhal:M1']);
/**
 * The EX variants that are not cast while the champion holds counter stacks: the base ability
 * spends them (the `spendBase` rule, bots.md, Order and variants). Written from Wrenna's kit
 * text: Heartseeker adds 4 damage a stack and costs no energy, the EX costs 25 and adds nothing.
 */
const SPEND_BASE = new Set(['wrenna:E:ex']);
const MARGIN = 1;
const EX_COST = 25;
const ULTIMATE_COST = 100;

interface Press {
  id: number;
  slot: Slot;
  ex: boolean;
  key: string;
  gates: string;
  /** Where the oracle says an escape teleport or dash lands, for the check after the step. */
  landing: OracleLanding | null;
  /** The distance of a dash escape (Glide): no teleport event follows, a `dashStarted` does. Else null. */
  dash: number | null;
  /** Where the champion stood when it pressed, which the direction of the dash is read from. */
  from: { x: number; y: number };
  /** True when the match was in warmup, round end or match end: the sim ignores buttons then. */
  outsideRound: boolean;
}

function hasStatus(c: ChampionState, type: string): boolean {
  return c.statuses.some((s) => s.type === type);
}

/** The slot and EX flag a valid input presses; null when it presses nothing. */
function pressedSlot(input: PlayerInput): { slot: Slot; ex: boolean } | null {
  if (input.buttons === 0) return null;
  const slot = SLOTS.find((s) => (input.buttons & Button[s]) !== 0);
  return slot === undefined ? null : { slot, ex: (input.buttons & Button.SHIFT) !== 0 };
}

/**
 * The ally a press of an ally row is at, written from the definition and not from src: of the alive
 * champions of the team of `c` (not `c` itself for a bolt) that are missing at least `need` health
 * and, for a heal, hold at least `need` in their `recoverable` band,
 * within `reach` less the margin and, for a bolt, in a clear shot, the one with the lowest health
 * fraction, the lower id on a tie. Null when none.
 */
function oracleAlly(state: GameState, c: ChampionState, row: AllyRow): ChampionState | null {
  let best: ChampionState | null = null;
  for (const o of state.champions) {
    if (!o.alive || o.team !== c.team) continue;
    if (row.bolt && o.id === c.id) continue;
    if (o.maxHealth - o.health < row.need) continue;
    if (row.heals && o.recoverable < row.need) continue;
    if (Math.hypot(o.x - c.x, o.y - c.y) > row.reach - MARGIN) continue;
    if (row.bolt && !clearShotOracle(state, c, o, row.clearance)) continue;
    if (best === null || o.health / o.maxHealth < best.health / best.maxHealth) best = o;
  }
  return best;
}

/**
 * Where a bolt of `speed` aimed from `from` meets `to` walking at its velocity: the positive root
 * of (v.v - s^2) t^2 + 2 (d.v) t + d.d = 0, and the target's own point when there is none.
 */
function oracleLead(from: ChampionState, to: ChampionState, speed: number): { x: number; y: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const a = to.vx * to.vx + to.vy * to.vy - speed * speed;
  const b = 2 * (dx * to.vx + dy * to.vy);
  const c = dx * dx + dy * dy;
  if (c === 0 || !(a < 0)) return { x: to.x, y: to.y };
  const root = Math.sqrt(b * b - 4 * a * c);
  const t = b >= 0 ? (b + root) / (-2 * a) : (2 * c) / (root - b);
  return t > 0 && Number.isFinite(t) ? { x: to.x + to.vx * t, y: to.y + to.vy * t } : { x: to.x, y: to.y };
}

/** The widest aim error of any tier, in degrees (easy: 12), and a little for the whole centimetres. */
const AIM_TOLERANCE = 12.1;

/** The reasons a press of this input on this state breaks a documented gate; empty when none. */
export function pressProblems(
  state: GameState,
  c: ChampionState,
  pressed: { slot: Slot; ex: boolean },
  acted: { intent: string; targetId: number },
  input: PlayerInput,
  set: KitSet,
): { problems: string[]; key: string; gates: string; landing: OracleLanding | null } {
  const key = `${c.championId}:${pressed.slot}${pressed.ex ? ':ex' : ''}`;
  const targetId = acted.targetId;
  const target = state.champions[targetId];
  const problems: string[] = [];
  let escape = ESCAPES[key];
  // A slot that is an escape and has a band of its own (Reed Step, Reed Screen, Smoke Pot) passes
  // as an escape when the trigger holds, and otherwise as an ordinary press on its band.
  if (
    escape !== undefined &&
    set.bands[key] !== undefined &&
    target !== undefined &&
    triggerProblems(c, target, acted.intent).length > 0
  ) {
    escape = undefined;
  }
  let landing: OracleLanding | null = null;
  const d = target === undefined ? NaN : Math.hypot(c.x - target.x, c.y - target.y);
  const cooldown = c.cooldowns[SLOTS.indexOf(pressed.slot)] ?? Infinity;
  const gates =
    `d ${d}, cooldown ${cooldown}, energy ${c.energy}, windupLeft ${c.cast?.windupLeft ?? 'none'}, ` +
    `statuses ${c.statuses.map((s) => s.type).join(',') || 'none'}`;
  const band = set.bands[key];
  const allyRow = pressed.ex ? undefined : set.allies[key];
  const ally = allyRow === undefined ? null : oracleAlly(state, c, allyRow);
  const held = pressed.ex ? undefined : HELD[key];
  if (
    held !== undefined &&
    target !== undefined &&
    !(target.health <= held || oracleCornered(state, target, c))
  ) {
    problems.push(`${key} pressed at a target with ${target.health} health that is not cornered`);
  }
  if (band === undefined && escape === undefined && allyRow === undefined) {
    problems.push(`${key} has no reach band in the oracle table`);
  }
  if (target === undefined || !target.alive || target.team === c.team) {
    problems.push(`target ${targetId} is not an alive enemy`);
  } else if (escape !== undefined) {
    problems.push(...triggerProblems(c, target, acted.intent));
    // An escape row with an EX twin (Lunge away): below the reserve's 75 energy and from the 25 of
    // an EX press the variant is due, so the base press is wrong (written from the rule of bots.md),
    // unless the variant has no landing: then the base ability is what would be cast, with its own
    // landing checked below (decision 9 on #474).
    const twin = ESCAPES[`${key}:ex`];
    if (
      !pressed.ex &&
      twin !== undefined &&
      c.energy >= EX_COST &&
      c.energy < ULTIMATE_COST - EX_COST &&
      (twin.dash === undefined || oracleDashLanding(state, c, target, twin.dash) !== null)
    ) {
      problems.push(`${key} pressed as the base ability with ${c.energy} energy: its EX variant is due`);
    }
    if (escape.teleport !== null) {
      landing = oracleLanding(state, c, target, escape.slot, escape.teleport);
      if (landing === null) problems.push('a teleport escape was pressed with no landing');
      else if (input.aimX !== landing.aimX || input.aimY !== landing.aimY) {
        problems.push(
          `aim ${input.aimX},${input.aimY} is not the first landing's ${landing.aimX},${landing.aimY} (direction ${landing.k})`,
        );
      }
    }
    if (escape.dash !== undefined) {
      landing = oracleDashLanding(state, c, target, escape.dash);
      if (landing === null) problems.push('a dash escape was pressed with no landing');
      else if (input.aimX !== landing.aimX || input.aimY !== landing.aimY) {
        problems.push(
          `aim ${input.aimX},${input.aimY} is not the first dash landing's ${landing.aimX},${landing.aimY} (direction ${landing.k})`,
        );
      }
    }
    if (escape.after !== null) {
      const { slot: firstSlot, teleport, dash } = escape.after;
      // A rooted champion cannot start a dash, so a dash escape ahead of this one is not ready.
      const ready =
        (c.cooldowns[SLOTS.indexOf(firstSlot)] ?? Infinity) <= 1 &&
        !(dash !== undefined && hasStatus(c, 'root'));
      const landing =
        dash !== undefined
          ? oracleDashLanding(state, c, target, dash) !== null
          : teleport === null || oracleLanding(state, c, target, firstSlot, teleport) !== null;
      if (ready && landing) {
        problems.push(
          `${key} pressed with ${firstSlot} ready${teleport === null && dash === undefined ? '' : ' and a landing'}`,
        );
      }
    }
  } else if (allyRow !== undefined && (band === undefined || ally !== null)) {
    // An ally press: some ally qualifies (a bolt with a band, Mend Bolt, is also pressed at an enemy
    // when none does, which the branch below tests). The enemy is the acted target all the same: she
    // never heals on an idle think, which the first branch above tests.
    if (ally === null) problems.push(`${key} pressed with no ally that qualifies`);
    // A bolt is aimed at the ally, led with its speed, within the widest aim error; a press that
    // fires a cast on this very tick (a cast in progress) aims for that cast instead.
    else if (allyRow.bolt && c.cast === null) {
      const lead = oracleLead(c, ally, allyRow.speed);
      const ax = input.aimX / 100 - c.x;
      const ay = input.aimY / 100 - c.y;
      const px = lead.x - c.x;
      const py = lead.y - c.y;
      const off = (Math.abs(Math.atan2(ax * py - ay * px, ax * px + ay * py)) * 180) / Math.PI;
      if (!(off <= AIM_TOLERANCE)) {
        problems.push(`aim ${input.aimX},${input.aimY} is ${off} degrees off ally ${ally.id}`);
      }
    }
  } else if (band !== undefined) {
    // A melee arc ignores obstacles: no line of sight and no clear shot are asked of its press.
    if (!MELEE.has(key) && !hasLineOfSight(state, c, target)) problems.push('no line of sight');
    const clearance = set.clearances[key];
    if (!MELEE.has(key) && clearance !== undefined && !clearShotOracle(state, c, target, clearance)) {
      problems.push(`no clear shot of width ${clearance}`);
    }
    if (band !== undefined) {
      const top = band.max - (band.margin ?? MARGIN);
      if (!(band.min <= d && d <= top)) problems.push(`distance ${d} outside [${band.min}, ${top}]`);
      const dot = (target.x - c.x) * target.vx + (target.y - c.y) * target.vy;
      if (band.motion === 'away' && !(dot > 0)) problems.push(`target not moving away: dot ${dot}`);
      if (band.motion === 'closing' && !(dot < 0)) problems.push(`target not closing: dot ${dot}`);
      if (band.needs === 'escapeReady' && !escapeReady(target)) {
        problems.push(`${key} pressed at a target with no escape ready`);
      }
      if (band.needs === 'nearAlly' && !nearAlly(state, c, target)) {
        problems.push(`${key} pressed at a target that is not within 6 m of an ally`);
      }
    }
  }
  if (SPEND_BASE.has(key) && (c.counter?.count ?? 0) > 0) {
    problems.push(`${key} cast with ${c.counter?.count} counter stacks that the base ability spends`);
  }
  if (cooldown > 1) problems.push(`cooldown ${cooldown} above 1`);
  const cost = pressed.slot === 'F' ? ULTIMATE_COST : pressed.ex ? EX_COST : 0;
  if (c.energy < cost) problems.push(`energy ${c.energy} below ${cost}`);
  if (hasStatus(c, 'stun') || hasStatus(c, 'silence')) problems.push('stunned or silenced');
  if (hasStatus(c, 'root') && DASHES.has(key)) problems.push('rooted and the ability holds a dash');
  // The dash hold: on an escape think (the trigger of the escape rows) no dash is pressed.
  if (
    target !== undefined &&
    escape === undefined &&
    DASHES.has(key) &&
    triggerProblems(c, target, acted.intent).length === 0
  ) {
    problems.push(`${key} is a dash pressed on an escape think (${acted.intent})`);
  }
  if (c.cast !== null && c.cast.windupLeft !== 1) problems.push(`windupLeft ${c.cast.windupLeft}`);
  return { problems, key, gates, landing };
}

/**
 * Whether the sim may have refused this press in the step, for a reason other than the bot's gates.
 */
function explained(events: readonly SimEvent[], press: Press): boolean {
  // `step` runs only the aim and the facing outside the round phase of a match, so the buttons of
  // a bot that thinks in the warmup or the pause between rounds start nothing.
  if (press.outsideRound) return true;
  for (const e of events) {
    const sameCast = e.type === 'castStarted' && e.championId === press.id && e.slot === press.slot;
    if (sameCast && e.ex === press.ex) {
      return true;
    }
    // A champion before this one in the step turn order can kill it, stun it or silence it, or
    // root it when the ability holds a dash, ahead of its own step 3d.
    if (e.type === 'death' && e.targetId === press.id) return true;
    if (e.type === 'statusApplied' && e.targetId === press.id) {
      if (e.status === 'stun' || e.status === 'silence') return true;
      if (e.status === 'root' && DASHES.has(press.key)) return true;
    }
  }
  return false;
}

/** What a played match leaves for the tests to assert on. */
export interface Played {
  state: GameState;
  worst: WorstStall;
  started: number[];
  /** Casts started per `champion:SLOT` (an EX variant counts under its slot). */
  slots: Record<string, number>;
  exStarted: number[];
  ultimates: number[];
  /** A champion that had a cast fire killed an enemy. */
  killed: boolean;
  /**
   * The teleports of the run: the escape teleports (pressed with a landing) and every other one
   * (Reaper's Dance), each with how many the sim blocked.
   */
  tally: TeleportTally;
  /** The champion of each teleport the tally counted apart, in order: who cast Reaper's Dance. */
  otherTeleporters: number[];
  /** Dash escapes (Glide) the sim started, each checked against the oracle's landing. */
  glides: number;
  /**
   * Escape teleports that did not end on the standing landing, because a champion ahead of the
   * caster in the turn order walked or died first, and matched the turn-order model (#146).
   */
  displaced: number;
  /** The tick on which a team had no champion alive, or -1. */
  eliminatedAt: number;
  /** The tick on which a Skerrow first started a SPACE (a Lunge, EX or not), or -1. */
  firstLunge: number;
  /**
   * Projectile hits per `champion:SLOT:ally` or `champion:SLOT:enemy`: the slot of the cast that
   * fired the projectile, and whether the target was on the owner's team (never the owner).
   */
  hits: Record<string, number>;
  /** Per champion id, the heal events with that champion as source on an ally other than itself. */
  allyHeals: number[];
  /** Per champion id, the thinks on which it pressed a button, whether or not the sim started it. */
  presses: number[];
  /** The ticks from roundStarted to roundEnded of the rounds that were not sudden death, in order. */
  rounds: number[];
  /**
   * The energy orb of a match with `energyOrb` (all zero without it): the rounds in which it became
   * collectible (a round that ended before tick 1200 is not one), the `orbTaken` events, and the
   * takes by the team of the champion that took it.
   */
  orb: { rounds: number; taken: number; byTeam: { A: number; B: number } };
  summary: string;
}

/**
 * Optional observers of `play`: `before` runs on the state the bots thought on, ahead of the step,
 * with the inputs they returned; `after` runs on the stepped state, with its events. Neither may
 * change the state.
 */
export interface PlayHooks {
  before?: (state: GameState, inputs: readonly PlayerInput[]) => void;
  after?: (state: GameState) => void;
}

/**
  * Plays `ticks` ticks of a match of bots (`TICKS` by default), or until its matchEnd, and checks
  * every tick: the bots leave the state alone, every input is valid, every press passes the oracle
  * of `set` on the state the bot thought on and the sim starts it (or something explains why not),
  * the invariants hold, and the stall tracker is fed.
 */
export function play(
  set: KitSet,
  run: MatchRun,
  ticks: number = TICKS,
  hooks: PlayHooks = {},
): Played {
  const { state, bots } = run;
  const tracker = createStallTracker(state, bots);
  const started = state.champions.map(() => 0);
  const slots: Record<string, number> = {};
  const exStarted = state.champions.map(() => 0);
  const ultimates = state.champions.map(() => 0);
  const fired = new Set<number>();
  let killed = false;
  const tally = createTeleportTally();
  const otherTeleporters: number[] = [];
  let eliminatedAt = -1;
  let glides = 0;
  let displaced = 0;
  let firstLunge = -1;
  let firstDeath = -1;
  const presses = state.champions.map(() => 0);
  const hits: Record<string, number> = {};
  const rounds: number[] = [];
  let roundStartedAt = 0;
  let suddenDeath = false;
  const orb = { rounds: 0, taken: 0, byTeam: { A: 0, B: 0 } };
  let orbCounted = false;
  const allyHeals = state.champions.map(() => 0);
  /** The `champion:SLOT` of the cast that fired each projectile still to be heard of. */
  const projectileSlot = new Map<number, string>();

  for (let t = 0; t < ticks; t++) {
    const before = checksum(state);
    const inputs = bots.map((bot) => {
      const input = bot.think(state);
      expect(checksum(state), `tick ${t}`).toBe(before);
      return input;
    });
    const pending: Press[] = [];
    const outsideRound = state.match !== undefined && state.match.phase !== 'round';
    state.champions.forEach((c, id) => {
      const input = inputs[id];
      if (input === undefined) throw new Error(`no input ${id}`);
      expect(validInput(input, kitOf(state, c)), `tick ${t} champion ${id}`).toBe(true);
      const pressed = pressedSlot(input);
      const acted = bots[id]?.inspect();
      if (pressed === null || acted === undefined) return;
      presses[id] = (presses[id] ?? 0) + 1;
      const { problems, key, gates, landing } = pressProblems(state, c, pressed, acted, input, set);
      expect(problems, `tick ${t} champion ${id} pressed ${key}: ${gates}`).toEqual([]);
      const dash = ESCAPES[key]?.dash ?? null;
      pending.push({
        id,
        slot: pressed.slot,
        ex: pressed.ex,
        key,
        gates,
        landing,
        dash,
        from: { x: c.x, y: c.y },
        outsideRound,
      });
    });
    tracker.observe(inputs);
    hooks.before?.(state, inputs);
    const tick = state.tick;
    // Before the step, only on a tick with an escape teleport press: the state the bots thought on
    // and the real inputs, for the turn-order model of the champions ahead of the caster. The inputs
    // are the bots' own records, which nothing overwrites before the model reads them in this
    // tick; the model copies the ones it steps with.
    const beforeStep = pending.some((press) => press.landing !== null && press.dash === null)
      ? { state: cloneState(state), inputs }
      : null;
    // The inputs are the bots' own records; step reads them and keeps no reference.
    step(state, inputs);
    hooks.after?.(state);

    for (const press of pending) {
      expect(
        explained(state.events, press),
        `tick ${tick} champion ${press.id} pressed ${press.slot}${press.ex ? ' with SHIFT' : ''} and the sim started nothing: ${press.gates}`,
      ).toBe(true);
    }
    // Only the escape teleports are pinned to a landing and to never being blocked: Reaper's Dance
    // teleports after an 18 tick windup, aimed at where the target is when it fires, and may be
    // blocked legitimately, so the tally counts it apart.
    const escapes = pending.filter((press) => press.landing !== null && press.dash === null);
    const found = tallyTeleports(
      tally,
      state.events,
      escapes.map((press) => press.id),
    );
    for (const e of state.events) {
      if (e.type === 'teleport' && !found.includes(e)) otherTeleporters.push(e.championId);
    }
    escapes.forEach((press, n) => {
      const event = found[n];
      if (event === undefined || press.landing === null) return;
      // The sim puts the champion where the oracle found the first landing.
      if (event.toX === press.landing.x && event.toY === press.landing.y) return;
      // Otherwise a champion ahead of it in the turn order (a lower id) walked first, or a champion
      // ahead killed one (a melee arc kills without moving, and the dead no longer push a landing
      // out): the end is the model's, bit for bit, and a champion ahead moved or one died (#146).
      const model =
        beforeStep === null ? null : teleportAfterWalksAhead(beforeStep.state, press.id, beforeStep.inputs);
      const standing = `${press.landing.x},${press.landing.y}`;
      expect(model, `tick ${tick} champion ${press.id} teleport is not the standing landing ${standing}`).not.toBeNull();
      if (model === null) return;
      expect(
        [event.toX, event.toY],
        `tick ${tick} champion ${press.id} teleport is neither the standing landing ${standing} nor the turn-order model`,
      ).toEqual([model.x, model.y]);
      expect(
        model.aheadMoved,
        `tick ${tick} champion ${press.id} teleport left the standing landing ${standing} and no champion ahead moved and none died`,
      ).toBe(true);
      displaced++;
    });
    // A dash escape: the sim starts a dash from the press, along the direction of the aim the oracle
    // found, which leaves the target (the landing is on the far side of the champion).
    let dashEscapes = 0;
    for (const press of pending) {
      if (press.dash === null || press.landing === null) continue;
      const dashEvent = state.events.find(
        (e) => e.type === 'dashStarted' && e.championId === press.id,
      );
      if (dashEvent === undefined || dashEvent.type !== 'dashStarted') continue;
      dashEscapes++;
      const vx = press.landing.aimX / 100 - press.from.x;
      const vy = press.landing.aimY / 100 - press.from.y;
      const length = Math.hypot(vx, vy);
      expect(Math.abs(dashEvent.dirX - vx / length), `tick ${tick} dash direction x`).toBeLessThan(1e-9);
      expect(Math.abs(dashEvent.dirY - vy / length), `tick ${tick} dash direction y`).toBeLessThan(1e-9);
      expect(dashEvent.distance).toBe(press.dash);
    }
    glides += dashEscapes;
    for (const e of state.events) {
      if (e.type === 'castStarted') {
        if (e.slot === 'SPACE' && state.champions[e.championId]?.championId === 'skerrow') {
          if (firstLunge < 0) firstLunge = tick;
        }
        started[e.championId] = (started[e.championId] ?? 0) + 1;
        const slotKey = `${state.champions[e.championId]?.championId}:${e.slot}`;
        slots[slotKey] = (slots[slotKey] ?? 0) + 1;
        if (e.ex) exStarted[e.championId] = (exStarted[e.championId] ?? 0) + 1;
        if (e.slot === 'F') ultimates[e.championId] = (ultimates[e.championId] ?? 0) + 1;
      } else if (e.type === 'castFired') {
        fired.add(e.championId);
      } else if (e.type === 'roundStarted') {
        roundStartedAt = state.tick;
        suddenDeath = false;
        orbCounted = false;
      } else if (e.type === 'orbTaken') {
        orb.taken++;
        const taker = state.champions[e.championId];
        if (taker !== undefined) orb.byTeam[taker.team]++;
      } else if (e.type === 'suddenDeathStarted') {
        suddenDeath = true;
      } else if (e.type === 'roundEnded') {
        if (!suddenDeath) rounds.push(state.tick - roundStartedAt);
      } else if (e.type === 'projectileSpawned') {
        // The cast that fired it fires in this very step, on the turn of its owner.
        const cast = state.events.find((x) => x.type === 'castFired' && x.championId === e.ownerId);
        if (cast?.type === 'castFired') {
          projectileSlot.set(e.projectileId, `${state.champions[e.ownerId]?.championId}:${cast.slot}`);
        }
      } else if (e.type === 'projectileHit') {
        const owner = state.champions[e.ownerId];
        const target = state.champions[e.targetId];
        const slotKey = projectileSlot.get(e.projectileId);
        if (owner && target && slotKey !== undefined) {
          const key = `${slotKey}:${owner.team === target.team ? 'ally' : 'enemy'}`;
          hits[key] = (hits[key] ?? 0) + 1;
        }
      } else if (e.type === 'heal') {
        const source = state.champions[e.sourceId];
        const target = state.champions[e.targetId];
        if (source && target && source.team === target.team && source.id !== target.id) {
          allyHeals[e.sourceId] = (allyHeals[e.sourceId] ?? 0) + 1;
        }
      } else if (e.type === 'death') {
        if (firstDeath < 0) firstDeath = tick;
        const victim = state.champions[e.targetId];
        const killer = state.champions[e.sourceId];
        if (victim && killer && victim.team !== killer.team && fired.has(e.sourceId)) killed = true;
      }
    }
    if (eliminatedAt < 0) {
      const alive = (team: string) => state.champions.some((c) => c.alive && c.team === team);
      if (!alive('A') || !alive('B')) eliminatedAt = state.tick;
    }
    // A round counts for the orb once the match has reached tick 1200 of it with the orb in the
    // match (taken or not): the tick from which a champion can take it.
    if (
      !orbCounted &&
      state.match?.orb !== undefined &&
      state.match.phase === 'round' &&
      state.match.phaseTicks >= ORB_COLLECTIBLE_TICKS
    ) {
      orbCounted = true;
      orb.rounds++;
    }
    expect(checkInvariants(state)).toEqual([]);
    expect(Number.isFinite(checksum(state))).toBe(true);
    if (state.match?.phase === 'matchEnd') break;
  }

  const summary = `first death tick ${firstDeath}; casts ${started.join(',')}; ex ${exStarted.join(',')}; F ${ultimates.join(',')}; escape teleports ${tally.escapes} (${tally.blockedEscapes} blocked), others ${tally.others} (${tally.blockedOthers} blocked); eliminated ${eliminatedAt}; first Lunge ${firstLunge}; dash escapes ${glides}; displaced ${displaced}; slots ${JSON.stringify(slots)}; hits ${JSON.stringify(hits)}; ally heals ${allyHeals.join(',')}; presses ${presses.join(',')}; health ${state.champions.map((c) => `${c.health}/${c.maxHealth}`).join(',')}`;
  return {
    state,
    worst: tracker.worst(),
    started,
    slots,
    exStarted,
    ultimates,
    killed,
    tally,
    otherTeleporters,
    eliminatedAt,
    glides,
    displaced,
    firstLunge,
    hits,
    allyHeals,
    presses,
    rounds,
    orb,
    summary,
  };
}

export function expectNoStall(played: Played): void {
  const { worst } = played;
  expect(
    worst.length,
    stallMessage(worst),
  ).toBeLessThanOrEqual(120);
}
