import { describe, expect, it } from 'vitest';
import {
  Button,
  MAX_ENERGY,
  ORB_COLLECTIBLE_TICKS,
  SLOTS,
  cloneState,
  createMatch,
  createTeamSight,
  debug,
  orbPointFor,
  parseArenaDef,
  step,
  teamSight,
} from '@claudeline/sim';
import type {
  ArenaDef,
  ChampionState,
  GameState,
  MatchConfig,
  PlayerInput,
  StatusInstance,
  TeamId,
  TeamSight,
} from '@claudeline/sim';
import arena03Json from '../../../data/test-arenas/arena03.json';
import orbsJson from '../../../data/orbs.json';
import { createBot } from '../src/bot';
import type { Bot } from '../src/bot';
import { MEMORY_TICKS } from '../src/memory';
import { arena01, arena02, nineKits } from './helpers';

// The sight of a bot (fog of war F5a, docs/architecture/bots.md API): `think(state, sight?)` reads an
// enemy champion, a projectile or an area of the other team only when the record marks it. The
// promise is tested here as the spec of section 7 gives it, a metamorphic test: a twin bot that
// thinks on the state with every unseen enemy champion, projectile and area replaced by random
// values gives the same output as the bot that thinks on the state, tick after tick, so the bot's
// private state (its target, delay ring, cast runs, follower, dodge memo and rng) is covered too.
// Since F5b (#409) that covers the memory of 5 s as well, and the clones carry full energy in alternate
// blocks, so that the bots press F and a read that only feeds F is visible. Since search v2 (#439) it covers
// the places a searching bot drops (it reads where its team stands, not an enemy) and the bolts it dodges.

const arena03: ArenaDef = parseArenaDef(arena03Json);
const ARENAS: readonly ArenaDef[] = [arena01, arena02, arena03];

/** The nine shipped kits, in the order of the balance harness. */
const KIT_IDS: readonly string[] = [
  'brimwick',
  'durnhal',
  'hargrim',
  'lumeth',
  'ondrel',
  'quillon',
  'skerrow',
  'wrenna',
  'ysmeer',
];

type Rng = () => number;

/**
 * `cloneState` for a test that clones every tick: the arena and the kits are shared, not copied (a
 * bot keeps them by identity, so a copy of each would rebuild its grid and kit cache every tick),
 * and the JSON round trip skips them.
 */
function cloneLight(state: GameState): GameState {
  const { arena, kits } = state;
  state.arena = {} as ArenaDef;
  state.kits = [];
  try {
    const copy = cloneState(state);
    copy.arena = arena;
    copy.kits = kits;
    return copy;
  } finally {
    state.arena = arena;
    state.kits = kits;
  }
}

/** mulberry32: a seeded generator for the test's own draws (the bots keep their own). */
function makeRng(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(list: readonly T[], rng: Rng): T {
  return list[Math.floor(rng() * list.length)] as T;
}

/**
 * The match of kit `index` of the nine in `teamSize` v `teamSize`: that kit leads team A, the next
 * kits (cyclically) fill the two teams, so across the nine indices every kit plays every slot of
 * team A's side and each kit meets six or more others.
 */
function configFor(index: number, teamSize: 2 | 3): MatchConfig {
  const kit = (offset: number): string => KIT_IDS[(index + offset) % KIT_IDS.length] as string;
  const players: MatchConfig['players'] = [];
  for (let i = 0; i < teamSize; i++) players.push({ championId: kit(i), team: 'A' });
  for (let i = 0; i < teamSize; i++) players.push({ championId: kit(teamSize + 1 + i * 2), team: 'B' });
  return { teamSize, roundsToWin: 3, players };
}

function withOrb(config: MatchConfig, arena: ArenaDef): MatchConfig {
  const point = orbPointFor(orbsJson, arena);
  if (point === undefined) throw new Error(`no orb point for ${arena.id}`);
  return { ...config, energyOrb: point };
}

/** A record that marks every champion, projectile and area of `state`. */
function markAll(record: TeamSight, state: GameState, fog: boolean, mark: 0 | 1): void {
  record.fog = fog;
  record.champions = new Uint8Array(state.champions.length).fill(mark);
  record.projectiles = new Uint8Array(state.projectiles.length).fill(mark);
  record.areas = new Uint8Array(state.areas.length).fill(mark);
}

/**
 * A record of arbitrary marks: what the team owns is 1, every enemy thing is 1 or 0 by a draw. With
 * `held` (a mark per champion id, kept by the caller), the mark of an enemy champion is the one held
 * and not a new draw, so that it stays for as long as the caller keeps it.
 */
function randomRecord(record: TeamSight, state: GameState, team: TeamId, rng: Rng, held?: Uint8Array): void {
  record.fog = true;
  record.champions = new Uint8Array(state.champions.length);
  record.projectiles = new Uint8Array(state.projectiles.length);
  record.areas = new Uint8Array(state.areas.length);
  for (const c of state.champions) {
    record.champions[c.id] = c.team === team || (held === undefined ? rng() < 0.5 : held[c.id] === 1) ? 1 : 0;
  }
  state.projectiles.forEach((p, i) => {
    record.projectiles[i] = p.team === team || rng() < 0.5 ? 1 : 0;
  });
  state.areas.forEach((a, i) => {
    record.areas[i] = a.team === team || rng() < 0.5 ? 1 : 0;
  });
}

/**
 * Bolts and areas of both teams on top of the match's own, drawn at random: half of the bolts fly at
 * a champion of the other team within the width of a champion, so a dodge has something to read
 * from every side. They live in a clone that is never stepped.
 */
function addDecoys(state: GameState, rng: Rng): void {
  const { width, height } = state.arena.size;
  for (const team of ['A', 'B'] as const) {
    const owners = state.champions.filter((c) => c.team === team);
    const victims = state.champions.filter((c) => c.team !== team);
    for (let k = 0; k < 3; k++) {
      const x = (rng() - 0.5) * width * 0.9;
      const y = (rng() - 0.5) * height * 0.9;
      const victim = pick(victims, rng);
      let dx = victim.x + (rng() - 0.5) * 1.2 - x;
      let dy = victim.y + (rng() - 0.5) * 1.2 - y;
      if (rng() < 0.3) {
        dx = rng() - 0.5;
        dy = rng() - 0.5;
      }
      if (dx === 0 && dy === 0) dx = 1;
      debug.spawnProjectile(state, {
        ownerId: pick(owners, rng).id,
        x,
        y,
        dirX: dx,
        dirY: dy,
        speed: 10 + rng() * 15,
        radius: 0.2 + rng() * 0.3,
        lifetimeTicks: 30 + Math.floor(rng() * 90),
        pierce: rng() < 0.3,
        effects: [{ type: 'damage', amount: 5 }],
      });
    }
    debug.spawnArea(state, {
      ownerId: pick(owners, rng).id,
      x: (rng() - 0.5) * width * 0.9,
      y: (rng() - 0.5) * height * 0.9,
      radius: 1 + rng() * 2,
      durationTicks: 60,
      intervalTicks: 30,
      targets: 'enemies',
      effects: [{ type: 'damage', amount: 3 }],
    });
  }
}

function randomStatus(rng: Rng): StatusInstance {
  const base = { sourceId: Math.floor(rng() * 6), slot: null, remainingTicks: 1 + Math.floor(rng() * 300) };
  switch (Math.floor(rng() * 6)) {
    case 0:
      return { ...base, type: pick(['stun', 'root', 'silence', 'invulnerable'] as const, rng) };
    case 1:
      return { ...base, type: pick(['slow', 'haste'] as const, rng), percent: Math.floor(rng() * 60) };
    case 2:
      return { ...base, type: 'shield', absorb: 1 + Math.floor(rng() * 80) };
    case 3:
      return {
        ...base,
        type: pick(['dot', 'hot'] as const, rng),
        perPulse: 1 + Math.floor(rng() * 9),
        ticksToNextPulse: 1 + Math.floor(rng() * 30),
      };
    case 4:
      return { ...base, type: 'wound', stacks: 1 + Math.floor(rng() * 3) };
    default:
      return {
        ...base,
        type: 'knockback',
        dirX: 1,
        dirY: 0,
        distance: rng() * 5,
        totalTicks: 10 + Math.floor(rng() * 20),
      };
  }
}

/** Every value of an enemy champion but its id and team, replaced by a random one. */
function scrambleChampion(c: ChampionState, arena: ArenaDef, rng: Rng): void {
  c.championId = pick(KIT_IDS, rng);
  c.x = (rng() - 0.5) * arena.size.width * 1.1;
  c.y = (rng() - 0.5) * arena.size.height * 1.1;
  c.vx = (rng() - 0.5) * 24;
  c.vy = (rng() - 0.5) * 24;
  c.facing = (rng() - 0.5) * 7;
  c.aimX = Math.round((rng() - 0.5) * 4000);
  c.aimY = Math.round((rng() - 0.5) * 4000);
  c.maxHealth = 1 + Math.floor(rng() * 400);
  c.health = rng() * c.maxHealth;
  c.recoverable = rng() * 0.4 * c.maxHealth;
  c.energy = rng() * 100;
  c.alive = rng() < 0.7;
  c.statuses = Array.from({ length: Math.floor(rng() * 4) }, () => randomStatus(rng));
  c.dash =
    rng() < 0.2
      ? { dirX: 0, dirY: 1, stepLength: rng(), ticksLeft: 1 + Math.floor(rng() * 20), castId: null, then: [] }
      : null;
  c.cooldowns = c.cooldowns.map(() => Math.floor(rng() * 700));
  c.cast =
    rng() < 0.3
      ? {
          castId: Math.floor(rng() * 50),
          slot: pick(SLOTS, rng),
          ex: rng() < 0.5,
          windupTicks: 20,
          windupLeft: 1 + Math.floor(rng() * 19),
        }
      : null;
  if (rng() < 0.5) c.counter = { count: Math.floor(rng() * 5), lastHitTick: Math.floor(rng() * 1000) };
  else delete c.counter;
}

/**
 * `copy` is a clone of `state`; every enemy champion, projectile and area that `record` does not
 * mark is replaced in it by random values. Returns how many of each it replaced.
 */
function scramble(
  copy: GameState,
  record: TeamSight,
  team: TeamId,
  rng: Rng,
): { champions: number; projectiles: number; areas: number } {
  const hidden = { champions: 0, projectiles: 0, areas: 0 };
  for (const c of copy.champions) {
    if (c.team === team || record.champions[c.id] === 1) continue;
    scrambleChampion(c, copy.arena, rng);
    hidden.champions++;
  }
  const { width, height } = copy.arena.size;
  copy.projectiles.forEach((p, i) => {
    if (p.team === team || record.projectiles[i] === 1) return;
    p.id = 1000 + Math.floor(rng() * 1000);
    p.x = (rng() - 0.5) * width * 1.1;
    p.y = (rng() - 0.5) * height * 1.1;
    p.vx = (rng() - 0.5) * 50;
    p.vy = (rng() - 0.5) * 50;
    p.radius = 0.1 + rng() * 0.6;
    p.remainingTicks = 1 + Math.floor(rng() * 120);
    p.pierce = rng() < 0.5;
    p.hitIds = rng() < 0.3 ? [Math.floor(rng() * 6)] : [];
    p.effects = rng() < 0.2 ? [] : [{ type: 'damage', amount: 1 + Math.floor(rng() * 30) }];
    p.ownerId = Math.floor(rng() * copy.champions.length);
    hidden.projectiles++;
  });
  copy.areas.forEach((a, i) => {
    if (a.team === team || record.areas[i] === 1) return;
    a.id = 1000 + Math.floor(rng() * 1000);
    a.x = (rng() - 0.5) * width * 1.1;
    a.y = (rng() - 0.5) * height * 1.1;
    a.radius = 0.5 + rng() * 4;
    a.remainingTicks = 1 + Math.floor(rng() * 300);
    a.intervalTicks = 1 + Math.floor(rng() * 60);
    a.ticksToNextApply = Math.floor(rng() * 60);
    a.effects = [{ type: 'damage', amount: 1 + Math.floor(rng() * 20) }];
    hidden.areas++;
  });
  return hidden;
}

/** What one think gave, as comparable text: the input and the intent and target of the bot. */
function outcome(bot: Bot, input: PlayerInput): string {
  const { intent, targetId } = bot.inspect();
  return `${input.moveX},${input.moveY},${input.aimX},${input.aimY},${input.buttons},${intent},${targetId}`;
}

interface Tally {
  ticks: number;
  /** Thinks with at least one enemy thing replaced. */
  scrambled: number;
  hiddenChampions: number;
  hiddenProjectiles: number;
  hiddenAreas: number;
  /** Thinks that acted on a seen enemy (an intent other than idle). */
  acted: number;
  /** Thinks with a button pressed, by the kit of the bot. */
  presses: Map<string, number>;
  /** Thinks that pressed F, the ultimate, by the kit of the bot. */
  fPresses: Map<string, number>;
  /** Thinks of a living bot that stood idle (no enemy seen) and walked, with the orb not shown: the search. */
  searches: number;
  /**
   * Of those, the thinks on which the record marked a bolt of the other team: the dodge of a searching bot
   * (#439) has a bolt to read, and the clones replace the bolts the record leaves out.
   */
  searchesUnderFire: number;
  /** Thinks that were shown the bot at full energy (a clone carried 100 energy for every champion). */
  fullEnergyTicks: number;
  /** Thinks on which the bot of this kit acted. */
  actedByKit: Map<string, number>;
  /** Thinks on which the bot had an enemy it did not see while it saw another. */
  mixed: number;
  /** Ticks on which the bots were shown the energy orb up (collectible and not taken). */
  orbTicks: number;
  mismatches: string[];
}

function createTally(): Tally {
  return {
    ticks: 0,
    scrambled: 0,
    hiddenChampions: 0,
    hiddenProjectiles: 0,
    hiddenAreas: 0,
    acted: 0,
    presses: new Map(),
    fPresses: new Map(),
    searches: 0,
    searchesUnderFire: 0,
    fullEnergyTicks: 0,
    actedByKit: new Map(),
    mixed: 0,
    orbTicks: 0,
    mismatches: [],
  };
}

function bump(map: Map<string, number>, key: string): void {
  map.set(key, (map.get(key) ?? 0) + 1);
}

type RecordMode = 'geometry' | 'random' | 'sticky';

/**
 * In `sticky` mode the mark of an enemy champion holds for this many ticks before a new coin: a
 * target stays seen (or unseen) long enough for a windup, a press run or a cast to see it through,
 * which a coin on every tick never allows. The blocks of the champions are staggered by id.
 */
const STICKY_TICKS = 60;

/** The length of a block of ticks in which every champion of the clones carries full energy. */
const FULL_ENERGY_TICKS = 60;

/** The metamorphic test is live only if at least this many thinks press F in a mode that can show it. */
const FLOOR_F_PRESSES = 500;

/**
 * Plays a match of full-vision bots (the world), and each tick lets a twin pair of bots per champion
 * think: one on a clone of the state with bolts and areas added, the other on a second clone with
 * every enemy thing the record leaves unmarked replaced by random values. Both get the same record.
 * `geometry` is `teamSight`'s record; `random` marks enemy things by a coin on every tick, so any enemy
 * may be unseen on any tick, which is what makes a read of one visible in every scene; `sticky`
 * flips the coin of each enemy champion once per `STICKY_TICKS`, and keeps the coins of bolts and
 * areas per tick, so that a read that only feeds a press (a run of ticks on one target) is seen too.
 */
function playTwins(config: MatchConfig, arena: ArenaDef, seed: number, ticks: number, mode: RecordMode): Tally {
  const tally = createTally();
  const rng = makeRng(seed * 7919 + (mode === 'geometry' ? 0 : mode === 'random' ? 1 : 2));
  const world = createMatch(config, arena, seed, nineKits());
  const drivers = world.champions.map((c) => createBot(c.id, 'normal', seed * 100 + c.id));
  const seen = world.champions.map((c) => createBot(c.id, 'normal', seed * 100 + c.id + 50));
  const twins = world.champions.map((c) => createBot(c.id, 'normal', seed * 100 + c.id + 50));
  const records = { A: createTeamSight(), B: createTeamSight() };
  const held = { A: new Uint8Array(world.champions.length), B: new Uint8Array(world.champions.length) };
  const inputs: PlayerInput[] = [];
  for (let t = 0; t < ticks; t++) {
    const base = cloneLight(world);
    // The orb is up for the bots in every other block of 30 ticks (a block is two reaction delays of
    // a normal bot, so what it decides in one it acts on in the same one), whatever tick the round is
    // on, and lies next to the champion of the block, so that the bots of its team are nearer to it
    // than the enemies they see and contest it, which makes the reach test of the contest read the
    // enemies it must not. The clones are not stepped, so the world is not touched.
    const match = base.match;
    const block = Math.floor(t / 30);
    let orbShown = false;
    if (match !== undefined && match.orb !== undefined && match.phase === 'round' && block % 2 === 0) {
      orbShown = true;
      const beside = base.champions[(block * 7) % base.champions.length] as ChampionState;
      match.phaseTicks = Math.max(match.phaseTicks, ORB_COLLECTIBLE_TICKS);
      match.orb = { x: beside.x + 0.8, y: beside.y, taken: false };
      tally.orbTicks++;
    }
    // Every champion of the clone carries full energy in every other block of 60 ticks (the orb's
    // blocks are 30, so the two overlap in some ticks and not in others), whatever its bar is in the
    // match: the ultimate costs 100, the bars of a match rarely get there, and with no F press the
    // reads that only feed F (its band, the cues that gate it, the energy it holds back) are
    // invisible to the test. The clones are not stepped, so the world is not touched.
    if (Math.floor(t / FULL_ENERGY_TICKS) % 2 === 0) {
      for (const c of base.champions) c.energy = MAX_ENERGY;
      tally.fullEnergyTicks++;
    }
    addDecoys(base, rng);
    for (const team of ['A', 'B'] as const) {
      const record = records[team];
      if (mode === 'geometry') teamSight(base, team, record);
      else if (mode === 'random') randomRecord(record, base, team, rng);
      else {
        for (const c of base.champions) {
          if ((t + c.id * 20) % STICKY_TICKS === 0) held[team][c.id] = rng() < 0.5 ? 1 : 0;
        }
        randomRecord(record, base, team, rng, held[team]);
      }
      const copy = cloneLight(base);
      const hidden = scramble(copy, record, team, rng);
      if (hidden.champions + hidden.projectiles + hidden.areas > 0) tally.scrambled++;
      tally.hiddenChampions += hidden.champions;
      tally.hiddenProjectiles += hidden.projectiles;
      tally.hiddenAreas += hidden.areas;
      for (const c of base.champions) {
        if (c.team !== team) continue;
        const bot = seen[c.id] as Bot;
        const twin = twins[c.id] as Bot;
        const a = bot.think(base, record);
        const aText = outcome(bot, a);
        const b = twin.think(copy, record);
        const bText = outcome(twin, b);
        if (aText !== bText && tally.mismatches.length < 3) {
          tally.mismatches.push(`tick ${base.tick}, champion ${c.id} (${c.championId}), ${mode}: ${aText} against ${bText}`);
        }
        const fields = aText.split(',');
        if (c.alive && fields[5] === 'idle' && !orbShown && (fields[0] !== '0' || fields[1] !== '0')) {
          tally.searches++;
          if (base.projectiles.some((p, k) => p.team !== team && record.projectiles[k] === 1)) tally.searchesUnderFire++;
        }
        if (c.alive && fields[5] !== 'idle') {
          tally.acted++;
          bump(tally.actedByKit, c.championId);
          if (a.buttons !== 0) bump(tally.presses, c.championId);
          if ((a.buttons & Button.F) !== 0) bump(tally.fPresses, c.championId);
          const enemyUnseen = base.champions.some((e) => e.team !== team && e.alive && record.champions[e.id] !== 1);
          if (enemyUnseen) tally.mixed++;
        }
      }
    }
    tally.ticks++;
    world.champions.forEach((c, i) => {
      inputs[i] = (drivers[i] as Bot).think(world);
    });
    step(world, inputs);
    if (world.match?.phase === 'matchEnd') break;
  }
  return tally;
}

describe('a bot reads only what its record marks (metamorphic)', () => {
  // The matches: `configFor(i, size)` puts the kits i and i+1 on team A and i+3 and i+5 (2v2), or i, i+1,
  // i+2 and i+4, i+6, i+8 (3v3), on team B, indices cyclic over the nine kits. These indices cover
  // every kit in both modes (a test below says so), each on the next arena in turn, 1000 ticks (the
  // round starts at tick 180, the first fights come before tick 600).
  const INDICES: Record<2 | 3, readonly number[]> = { 2: [0, 4, 6, 8], 3: [0, 1, 4] };
  const cases = ([2, 3] as const).flatMap((size) =>
    INDICES[size].map((i) => ({
      kit: KIT_IDS[i] as string,
      i,
      size,
      arena: ARENAS[(i + size) % ARENAS.length] as ArenaDef,
    })),
  );

  it('plays every kit in both modes', () => {
    for (const size of [2, 3] as const) {
      const played = new Set(
        cases.filter((c) => c.size === size).flatMap((c) => configFor(c.i, size).players.map((p) => p.championId)),
      );
      expect([...played].sort(), `${size}v${size}`).toEqual([...KIT_IDS].sort());
    }
  });

  // The geometry, random and sticky modes read 5.8, 12.4 and 4.3 s locally; the whole file read 29.5 s
  // on the runner (job 151186803340, 41.8 s before the sticky mode in another job), geometry and random
  // 8.4 and 20.2 s of it in an earlier job. The sticky mode adds about 4 s. The timeout of 120 s leaves
  // room for a loaded runner, since each run is a fixed number of ticks.
  for (const mode of ['geometry', 'random', 'sticky'] as const) {
    it(`gives the same output when every unseen enemy is replaced by random values: ${mode} record, every kit, both modes`, { timeout: 120_000 }, () => {
      const total = createTally();
      for (const { kit, i, size, arena } of cases) {
        const tally = playTwins(withOrb(configFor(i, size), arena), arena, 11 + i * 2 + size, 1000, mode);
        expect(tally.mismatches, `${kit} ${size}v${size} on ${arena.id}`).toEqual([]);
        total.ticks += tally.ticks;
        total.scrambled += tally.scrambled;
        total.hiddenChampions += tally.hiddenChampions;
        total.hiddenProjectiles += tally.hiddenProjectiles;
        total.hiddenAreas += tally.hiddenAreas;
        total.acted += tally.acted;
        total.mixed += tally.mixed;
        total.orbTicks += tally.orbTicks;
        total.fullEnergyTicks += tally.fullEnergyTicks;
        total.searches += tally.searches;
        total.searchesUnderFire += tally.searchesUnderFire;
        for (const [k, n] of tally.presses) total.presses.set(k, (total.presses.get(k) ?? 0) + n);
        for (const [k, n] of tally.fPresses) total.fPresses.set(k, (total.fPresses.get(k) ?? 0) + n);
        for (const [k, n] of tally.actedByKit) total.actedByKit.set(k, (total.actedByKit.get(k) ?? 0) + n);
      }
      console.log(
        `metamorphic ${mode}: ${total.ticks} ticks, ${total.scrambled} thinks with a replaced thing (${total.hiddenChampions} champions, ${total.hiddenProjectiles} projectiles, ${total.hiddenAreas} areas), ${total.acted} acting thinks, ${total.mixed} of them with an unseen enemy alive; presses ${[...total.presses].map(([k, n]) => `${k} ${n}`).join(', ')}; ${total.fullEnergyTicks} ticks at full energy, ${total.searches} thinks of a search (${total.searchesUnderFire} with a marked bolt of the other team in the state), F presses ${[...total.fPresses].map(([k, n]) => `${k} ${n}`).join(', ')}`,
      );
      // The test is live: things were hidden and replaced, in every kind, while the bots acted, and
      // every kit's profile acted and pressed.
      expect(total.hiddenChampions).toBeGreaterThan(1000);
      expect(total.hiddenProjectiles).toBeGreaterThan(1000);
      expect(total.hiddenAreas).toBeGreaterThan(100);
      expect(total.orbTicks, 'ticks with the orb up').toBeGreaterThan(500);
      expect(total.mixed, 'acting thinks with an unseen enemy alive').toBeGreaterThan(500);
      for (const kit of KIT_IDS) {
        expect(total.actedByKit.get(kit) ?? 0, `${kit} acted`).toBeGreaterThan(200);
        // With a coin for every mark on every tick, a target comes and goes too fast for the longest
        // windups.
        if (mode !== 'random') expect(total.presses.get(kit) ?? 0, `${kit} pressed`).toBeGreaterThan(0);
      }
      // F is pressed: a read that only feeds F is visible only if some bot presses it. With a coin for
      // every mark on every tick a target never stays seen for the run an F press needs, so the random
      // mode is left out, as it is for the presses above.
      expect(total.fullEnergyTicks, 'ticks at full energy').toBeGreaterThan(300);
      // The bots search: F5b's memory is private state that a read of an unseen enemy would corrupt, and
      // it shows only in thinks that walk to a remembered place. The geometry record hides too few
      // enemies for it (14 thinks), the other two hide enough.
      if (mode !== 'geometry') expect(total.searches, 'thinks of a search').toBeGreaterThan(1000);
      // The searching bot dodges (#439): it reads the bolts the record marks, and the clones carry bolts the
      // record leaves out, replaced by random ones, so a dodge that read an unmarked bolt would drift from its
      // twin. The searches that have a marked bolt of the other team to read.
      if (mode !== 'geometry') expect(total.searchesUnderFire, 'thinks of a search with a marked bolt').toBeGreaterThan(500);
      if (mode !== 'random') {
        const fPresses = [...total.fPresses.values()].reduce((sum, n) => sum + n, 0);
        expect(fPresses, 'thinks that pressed F').toBeGreaterThan(FLOOR_F_PRESSES);
      }
    });
  }
});

/** Plays matches to their end: the bot without a record decides, and two bots with one must agree. */
function playTriple(config: MatchConfig, arena: ArenaDef, seed: number): { ticks: number; presses: number; problems: string[] } {
  const world = createMatch(config, arena, seed, nineKits());
  const plain = world.champions.map((c) => createBot(c.id, 'normal', seed * 100 + c.id));
  const all = world.champions.map((c) => createBot(c.id, 'normal', seed * 100 + c.id));
  const off = world.champions.map((c) => createBot(c.id, 'normal', seed * 100 + c.id));
  const recordAll = createTeamSight();
  // `fog` off with marks that say "unseen": the flag decides, the bot reads everything.
  const recordOff = createTeamSight();
  const inputs: PlayerInput[] = [];
  const problems: string[] = [];
  let presses = 0;
  while (world.tick < 60_000 && world.match?.phase !== 'matchEnd') {
    markAll(recordAll, world, true, 1);
    markAll(recordOff, world, false, 0);
    world.champions.forEach((c, i) => {
      const input = (plain[i] as Bot).think(world);
      const a = outcome(plain[i] as Bot, input);
      const b = outcome(all[i] as Bot, (all[i] as Bot).think(world, recordAll));
      const d = outcome(off[i] as Bot, (off[i] as Bot).think(world, recordOff));
      if ((a !== b || a !== d) && problems.length < 3) {
        problems.push(`tick ${world.tick}, champion ${c.id}: no record ${a}, all marked ${b}, fog off ${d}`);
      }
      inputs[i] = input;
      if (input.buttons !== 0) presses++;
    });
    step(world, inputs);
  }
  return { ticks: world.tick, presses, problems };
}

describe('a record that marks everything, and a record with fog off, change nothing', () => {
  const cases = [
    { name: '2v2 arena01', config: configFor(0, 2), arena: arena01, seed: 3 },
    { name: '2v2 arena03', config: configFor(7, 2), arena: arena03, seed: 5 },
    { name: '3v3 arena01', config: configFor(2, 3), arena: arena01, seed: 6 },
    { name: '3v3 arena03', config: configFor(5, 3), arena: arena03, seed: 7 },
  ];
  // Each match reads 0.8 to 2.9 s locally and 1.4 to 4.3 s on the runner (job 151169386624), so the
  // timeout is the smallest of 10, 15 and 20 s that is twice the slowest runner time (docs/architecture/testing.md).
  it.each(cases)('gives every input of think(state) over a whole match: $name', { timeout: 10_000 }, ({ config, arena, seed }) => {
    const result = playTriple(withOrb(config, arena), arena, seed);
    console.log(`all-marked and fog-off twins, ${result.ticks} ticks, ${result.presses} presses`);
    expect(result.problems).toEqual([]);
    expect(result.ticks).toBeGreaterThan(1500);
    expect(result.presses).toBeGreaterThan(20);
  });
});

function setupDuel(): GameState {
  const config: MatchConfig = {
    teamSize: 2,
    roundsToWin: 3,
    players: [
      { championId: 'hargrim', team: 'A' },
      { championId: 'quillon', team: 'A' },
      { championId: 'hargrim', team: 'B' },
      { championId: 'quillon', team: 'B' },
    ],
  };
  const state = createMatch(config, arena01, 1, nineKits());
  while (state.match?.phase !== 'round') step(state, []);
  return state;
}

function put(state: GameState, id: number, x: number, y: number): void {
  const c = state.champions[id] as ChampionState;
  c.x = x;
  c.y = y;
}

/** The state twice: with the enemies alive and in plain view of champion 0, and with them dead. */
function enemiesAliveAndDead(meX: number, meY: number): { alive: GameState; dead: GameState } {
  const alive = setupDuel();
  put(alive, 0, meX, meY);
  put(alive, 1, -9, -6);
  put(alive, 2, 5, -4);
  put(alive, 3, 6, -5);
  // A bolt of the enemy that flies straight at champion 0: a dodge would sidestep it.
  debug.spawnProjectile(alive, {
    ownerId: 2,
    x: meX + 8,
    y: meY,
    dirX: -1,
    dirY: 0,
    speed: 20,
    radius: 0.25,
    lifetimeTicks: 60,
    pierce: false,
    effects: [{ type: 'damage', amount: 10 }],
  });
  debug.spawnArea(alive, {
    ownerId: 2,
    x: meX,
    y: meY,
    radius: 2,
    durationTicks: 600,
    intervalTicks: 30,
    targets: 'enemies',
    effects: [{ type: 'damage', amount: 2 }],
  });
  const dead = cloneLight(alive);
  for (const id of [2, 3]) (dead.champions[id] as ChampionState).alive = false;
  dead.projectiles = [];
  dead.areas = [];
  return { alive, dead };
}

describe('a bot with a record that marks no enemy', () => {
  for (const orbUp of [false, true]) {
    it(`decides what it decides when no enemy is alive${orbUp ? ', with the orb up' : ''}`, () => {
      const { alive, dead } = orbUp ? enemiesAliveAndDead(-3, 2.5) : enemiesAliveAndDead(-5, -4);
      if (orbUp) {
        for (const s of [alive, dead]) {
          const match = s.match;
          if (match === undefined) throw new Error('no match flow');
          match.phaseTicks = 1300;
          match.orb = { x: 0, y: 2.5, taken: false };
        }
      }
      // A ring of no size leaves the exploration (#460, explore.test.ts) no cell to walk to, so this pins the idle of
      // Decisions that a bot with nothing to search falls back on when there is no place to explore.
      for (const s of [alive, dead]) {
        const match = s.match;
        if (match === undefined) throw new Error('no match flow');
        match.ring = { x: 0, y: 0, radius: 0, damagePerTick: 0 };
      }
      const record = createTeamSight();
      markAll(record, alive, true, 0);
      // The team's own are marked, as `teamSight` writes them.
      record.champions[0] = 1;
      record.champions[1] = 1;
      for (const tier of ['easy', 'normal', 'hard'] as const) {
        const idle = createBot(0, tier, 9);
        const blind = createBot(0, tier, 9);
        const me = alive.champions[0] as ChampionState;
        const moved: string[] = [];
        // The first think of a bot in a round remembers where the enemies spawn (F5b, bots.md, the
        // memory), and a bot that remembers an enemy it does not see searches for it. So the bot thinks
        // once, and the pin is of the think that comes after the memory has run out: no enemy seen, none
        // remembered, which is the idle of Decisions. Both bots take the first think, to keep step.
        alive.tick = dead.tick = 1000;
        idle.think(dead);
        blind.think(alive, record);
        alive.tick = dead.tick = 1000 + MEMORY_TICKS + 1;
        for (let i = 0; i < 90; i++) {
          const expected = outcome(idle, idle.think(dead));
          const got = outcome(blind, blind.think(alive, record));
          moved.push(got);
          expect(got, `${tier} think ${i}`).toBe(expected);
        }
        expect(blind.inspect(), tier).toEqual({ intent: 'idle', targetId: -1 });
        if (orbUp) {
          // The orb is not hidden: it is what the bot walks to, as it does with no enemy alive.
          expect(moved.some((text) => !text.startsWith('0,0,')), `${tier} walks to the orb`).toBe(true);
        } else {
          for (const text of moved) expect(text, tier).toBe(`0,0,${me.aimX},${me.aimY},0,idle,-1`);
        }
      }
    });
  }

  it('does not dodge a bolt it does not see, and dodges the same bolt once it is marked', () => {
    // Champions 2 and 3 are seen, so the bot has a target; the bolt at champion 0 is the only thing
    // the record leaves out. Unmarked, the bot decides what it decides with no bolt in the state;
    // marked, the dodge reads it and the output differs on some think (a coin of the bot's own).
    const { alive } = enemiesAliveAndDead(-5, -4);
    const marked = createTeamSight();
    markAll(marked, alive, true, 1);
    const unmarked = createTeamSight();
    markAll(unmarked, alive, true, 1);
    unmarked.projectiles[0] = 0;
    const bare = cloneLight(alive);
    bare.projectiles = [];
    let differ = 0;
    // One coin a bolt decides whether the bot dodges it: eight seeds, so that some draw a yes.
    for (let seed = 1; seed <= 8; seed++) {
      const ignoring = createBot(0, 'hard', seed);
      const without = createBot(0, 'hard', seed);
      const reading = createBot(0, 'hard', seed);
      for (let i = 0; i < 60; i++) {
        const ignored = outcome(ignoring, ignoring.think(alive, unmarked));
        expect(ignored, `seed ${seed} think ${i}`).toBe(outcome(without, without.think(bare)));
        if (outcome(reading, reading.think(alive, marked)) !== ignored) differ++;
      }
    }
    expect(differ, 'thinks on which reading the bolt changed the output').toBeGreaterThan(0);
  });
});
