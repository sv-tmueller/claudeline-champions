import { createBot } from '@claudeline/bots';
import type { Bot } from '@claudeline/bots';
import { snapshotStateJson } from '@claudeline/protocol';
import type { Difficulty, ServerMessage, SnapshotMessage } from '@claudeline/protocol';
import {
  CHAMPION_RADIUS,
  checksum,
  createMatch,
  createTeamSight,
  lineOfSight,
  redactFor,
  step,
  teamSight,
} from '@claudeline/sim';
import type { ArenaDef, GameState, SimEvent, TeamId } from '@claudeline/sim';
import { beforeAll, describe, expect, it } from 'vitest';
import { HOLD_MS } from '../src/room';
import { Harness, smallArenaData } from './loopback';
import type { TestClient } from './loopback';

// Fog of war online (play with friends design, and the fog design sections 5.1 and 6.1): each team
// is sent what it may see, and its bots see no more. A whole 3v3 on arena02, which has walls, with a
// human on each team.

const data = smallArenaData();
const ARENA_ID = 'arena02';
const DIFFICULTY: Difficulty = 'hard';
const TEAMS = ['A', 'B'] as const;

interface Played {
  harness: Harness;
  host: TestClient;
  guest: TestClient;
}

function setUp(entropy: number): Played {
  const harness = new Harness({ entropy, roundsToWin: 2, keepStates: true, data });
  const host = harness.client();
  host.create('Ada');
  harness.flush();
  host.send({ t: 'settings', settings: { teamSize: 3, arenaId: ARENA_ID, difficulty: DIFFICULTY } });
  harness.flush();
  const guest = harness.client();
  guest.join('Bo');
  harness.flush();
  guest.send({ t: 'select', team: 'B', championId: data.roster[data.roster.length - 1] ?? '' });
  harness.flush();
  for (const p of [host, guest]) p.send({ t: 'ready', ready: true });
  harness.flush();
  return { harness, host, guest };
}

/** The match to its end. The guest's socket is slow now and then, so it also catches up. */
function playOut({ harness, host, guest }: Played): void {
  let frames = 0;
  while (harness.room.phase === 'match') {
    if (frames % 600 === 300) harness.room.congested(guest.conn, true);
    if (frames % 600 === 345) harness.room.congested(guest.conn, false);
    harness.playFrame([host, guest]);
    if (++frames > 120_000) throw new Error('the match did not end');
  }
}

// The oracle. It reads the texts a team was sent and the whole states the server stepped, and asks
// `lineOfSight` alone who sees what: nothing of `redact.ts` or `teamSight` decides what is allowed.

interface Audit {
  findings: string[];
  /** How often an enemy was unseen in a snapshot, and how many events of a fogged tick were read. */
  unseen: number;
  events: number;
}

/** What a champion keeps when it is unseen: who it is, whether it lives, and its full health. */
const PUBLIC_CHAMPION = ['id', 'team', 'championId', 'alive', 'maxHealth'];
/** `rng` and `nextEntityId` are accepted (design 5.1); `match` holds the score, the ring and the orb. */
const STATE_KEYS = ['tick', 'rng', 'champions', 'nextEntityId', 'projectiles', 'areas', 'casts', 'match', 'hidden'];
/** The messages that carry no state: the lobby, the public start and end of a match, and the line. */
const OTHER_MESSAGES: ServerMessage['t'][] = ['welcome', 'room', 'matchStart', 'matchEnd', 'pong'];

/**
 * The only fields of an event that may name an unseen enemy (design 5.1). Each tells who did
 * something, not where that champion is; the points are checked apart.
 */
const MAY_NAME_AN_UNSEEN_ENEMY = new Set([
  'death.targetId', // public: the scoreboard shows who is alive
  'death.sourceId', // public: the kill feed names the killer
  'orbTaken.championId', // public: the orb point is known to everyone
  'damage.sourceId', // who hit a champion the team knows of
  'shieldAbsorbed.sourceId', // who hit its shield
  'heal.sourceId', // who healed it
  'statusApplied.sourceId', // whose status it has
  'statusExpired.sourceId', // whose status ran out
  'projectileSpawned.ownerId', // whose bolt started at a point an ally sees
  'projectileHit.ownerId', // whose bolt hit an ally or a seen point
  'areaSpawned.ownerId', // whose area lies at a seen point
  'meleeArc.ownerId', // who swung at an ally; the point is zeroed
  'teleport.championId', // who blinked between two seen points
  'dashStarted.championId', // who set off at a seen point
  'dashEnded.championId', // who arrived at a seen point
]);

const fogged = (s: GameState): boolean => s.match?.phase === 'round';

function allySees(s: GameState, team: TeamId, point: { x: number; y: number }): boolean {
  return s.champions.some((a) => a.team === team && a.alive && lineOfSight(s, a, point));
}

function allyInReach(s: GameState, team: TeamId, area: { x: number; y: number; radius: number }): boolean {
  return s.champions.some(
    (a) => a.team === team && a.alive && Math.hypot(a.x - area.x, a.y - area.y) <= area.radius + CHAMPION_RADIUS,
  );
}

function unseenEnemies(s: GameState, team: TeamId): Set<number> {
  if (!fogged(s)) return new Set();
  return new Set(s.champions.filter((c) => c.team !== team && !allySees(s, team, c)).map((c) => c.id));
}

/** Zero, null, or a list or record of nothing else. */
function blank(v: unknown): boolean {
  if (v === 0 || v === null) return true;
  return typeof v === 'object' && Object.values(v).every(blank);
}

function auditState(sent: GameState, full: GameState, team: TeamId, audit: Audit): void {
  const note = (what: string) => audit.findings.push(`state at tick ${full.tick} for ${team}: ${what}`);
  for (const key of Object.keys(sent)) if (!STATE_KEYS.includes(key)) note(`the key ${key}`);
  if (!fogged(full)) return;
  const unseen = unseenEnemies(full, team);
  audit.unseen += unseen.size;
  for (const champion of sent.champions) {
    if (!unseen.has(champion.id)) continue;
    for (const [key, value] of Object.entries(champion)) {
      if (!PUBLIC_CHAMPION.includes(key) && !blank(value)) note(`champion ${champion.id} has ${key}`);
    }
  }
  for (const p of sent.projectiles) {
    if (p.team !== team && !allySees(full, team, p)) note(`projectile ${p.id} at a point no ally sees`);
    if (p.hitIds.some((id) => unseen.has(id))) note(`projectile ${p.id} lists an unseen champion`);
  }
  for (const a of sent.areas) {
    // An enemy area that an ally stands in is shown: it acts on that ally (design 5).
    if (a.team !== team && !allySees(full, team, a) && !allyInReach(full, team, a)) {
      note(`area ${a.id} at a point no ally sees`);
    }
  }
  for (const cast of sent.casts) {
    if (unseen.has(cast.casterId)) note(`a cast of champion ${cast.casterId}`);
    if (cast.credited.some((id) => unseen.has(id))) note(`cast ${cast.id} lists an unseen champion`);
  }
}

function auditEvents(events: readonly SimEvent[], full: GameState, team: TeamId, audit: Audit): void {
  if (!fogged(full)) return;
  const unseen = unseenEnemies(full, team);
  const isAlly = (id: unknown): boolean => typeof id === 'number' && full.champions[id]?.team === team;
  for (const event of events) {
    audit.events++;
    const note = (what: string) => audit.findings.push(`event ${event.type} at tick ${full.tick} for ${team}: ${what}`);
    const e = event as unknown as Record<string, unknown>;
    for (const key of ['targetId', 'sourceId', 'ownerId', 'championId']) {
      if (unseen.has(e[key] as number) && !MAY_NAME_AN_UNSEEN_ENEMY.has(`${event.type}.${key}`)) note(`${key} is unseen`);
    }
    const targets = (e['targetIds'] ?? []) as number[];
    if (targets.some((id) => unseen.has(id))) note('targetIds lists an unseen champion');
    if (event.type === 'orbTaken' && !isAlly(event.championId) && (event.amount !== 0 || event.energy !== 0)) {
      note("an enemy's energy");
    }

    // A point may be out of sight only for these reasons.
    if (event.type === 'orbSpawn') continue; // public: the orb point is data everyone has
    if (isAlly(e['ownerId']) || isAlly(e['championId'])) continue; // the team's own champion did it
    if (event.type === 'projectileHit' && isAlly(event.targetId)) continue; // the point is on an ally
    // The team's own bolt, fired in this very step: it repeats the point of its hit (design 5.1).
    if (
      event.type === 'projectileExpired' &&
      events.some((s) => s.type === 'projectileSpawned' && s.projectileId === event.projectileId && isAlly(s.ownerId))
    ) {
      continue;
    }
    if (event.type === 'meleeArc') {
      if (event.x === 0 && event.y === 0) continue; // the zeroed point of an unseen swinger
      if (!unseen.has(event.ownerId)) continue; // a swinger the team sees at the end of the step
    }
    for (const [x, y] of [['x', 'y'], ['fromX', 'fromY'], ['toX', 'toY']] as const) {
      if (typeof e[x] === 'number' && !allySees(full, team, { x: e[x], y: e[y] as number })) {
        note(`${x}, ${y} no ally sees`);
      }
    }
  }
}

/** The whole state of a tick, as the server stepped it. */
function fullAt(harness: Harness, arena: ArenaDef, tick: number): GameState {
  const json = harness.observed.states.get(tick);
  if (json === undefined) throw new Error(`no state was kept for tick ${tick}`);
  return { ...(JSON.parse(json) as GameState), arena, kits: [], events: [] };
}

/** Reads every text a team was sent. */
function audit(harness: Harness, client: TestClient, texts: readonly string[] = client.texts): Audit {
  const out: Audit = { findings: [], unseen: 0, events: 0 };
  const arena = client.start?.arena;
  if (arena === undefined) throw new Error('no matchStart');
  for (const text of texts) {
    const message = JSON.parse(text) as ServerMessage;
    if (message.t !== 'snapshot') {
      if (!OTHER_MESSAGES.includes(message.t) || 'state' in message || 'events' in message) {
        out.findings.push(`a message ${message.t}`);
      }
      continue;
    }
    const sent = message.state as GameState;
    auditState(sent, fullAt(harness, arena, message.tick), client.team, out);
    for (const batch of message.events) {
      auditEvents(batch.events, fullAt(harness, arena, batch.tick), client.team, out);
    }
  }
  return out;
}

/** The snapshot texts of a client, each changed by `change`. */
function altered(client: TestClient, change: (message: SnapshotMessage, since: number) => void): string[] {
  let since = 0;
  return client.texts.map((text) => {
    const message = JSON.parse(text) as ServerMessage;
    if (message.t !== 'snapshot') return text;
    change(message, since);
    since = message.tick;
    return JSON.stringify(message);
  });
}

/**
 * Runs the recorded match again with its seed and inputs, and asks a bot of its own for every
 * champion a bot drove: how many of its inputs differ from the ones the Room's bot gave.
 */
function botsThatDiffer({ harness, host, guest }: Played, vision: 'sight' | 'full'): { inputs: number; differ: number } {
  const { observed } = harness;
  const { config, seed, matchEndedAt } = observed;
  const def = data.arenas.find((a) => a.id === ARENA_ID);
  if (config === null || seed === null || matchEndedAt === null || def === undefined || host.start === null) {
    throw new Error('no match was observed');
  }
  const local = createMatch(config, def, seed, data.kits);
  // The sight records of a local match (the client's `updateBotSights` writes one of them each step).
  const sights = { A: createTeamSight(), B: createTeamSight() };
  const see = () => TEAMS.forEach((team) => teamSight(local, team, sights[team]));
  see();
  const bots: (Bot | undefined)[] = local.champions.map(() => undefined);
  const humans = new Set([host.start.you, guest.start?.you]);
  const out = { inputs: 0, differ: 0 };
  for (let tick = 1; tick <= matchEndedAt; tick++) {
    const recorded = observed.inputs.get(tick) ?? [];
    for (const c of local.champions) {
      // The humans of `playOut` always send an input, so the others are the bots.
      if (humans.has(c.id)) continue;
      const bot = (bots[c.id] ??= createBot(c.id, DIFFICULTY, seed * 100 + c.id));
      const input = bot.think(local, vision === 'sight' ? sights[c.team] : undefined);
      out.inputs++;
      if (JSON.stringify({ ...input }) !== JSON.stringify(recorded[c.id])) out.differ++;
    }
    step(local, recorded.slice());
    see();
  }
  expect(checksum(local)).toBe(observed.checksums.get(matchEndedAt));
  return out;
}

describe('a match with the fog', () => {
  let played: Played;

  beforeAll(() => {
    played = setUp(5);
    playOut(played);
  }, 60_000);

  it("each team's state is the redacted one", () => {
    const { harness, host, guest } = played;
    expect([host.team, guest.team]).toEqual(['A', 'B']);
    for (const client of [host, guest]) {
      expect(client.rebuilt.length).toBeGreaterThan(300);
      for (const { tick, checksum: rebuilt } of client.rebuilt) {
        expect(rebuilt, `checksum at tick ${tick}`).toBe(harness.observed.shown[client.team].get(tick));
      }
      const hidden = client.of('snapshot').filter((s) => (s.state.hidden?.length ?? 0) > 0);
      expect(hidden.length).toBeGreaterThan(100);
    }
    const differ = host.rebuilt.filter((r) => harness.observed.shown.B.get(r.tick) !== r.checksum);
    expect(differ.length).toBeGreaterThan(100);
  });

  it('nothing about an unseen enemy leaves the room', { timeout: 20_000 }, () => {
    const { harness, host, guest } = played;
    for (const client of [host, guest]) {
      const result = audit(harness, client);
      expect(result.findings.slice(0, 10)).toEqual([]);
      expect(result.unseen).toBeGreaterThan(200);
      expect(result.events).toBeGreaterThan(100);
    }
  });

  it('the oracle finds a leak', { timeout: 20_000 }, () => {
    const { harness, host } = played;
    const wholeStates = altered(host, (message) => {
      message.state = JSON.parse(harness.observed.states.get(message.tick) ?? '') as SnapshotMessage['state'];
    });
    const fromStates = audit(harness, host, wholeStates).findings;
    expect(fromStates.some((f) => /^state .* champion \d has x$/.test(f))).toBe(true);
    expect(fromStates.filter((f) => f.startsWith('event'))).toEqual([]);

    const wholeEvents = altered(host, (message, since) => {
      message.events = [...harness.observed.events]
        .filter(([tick]) => tick > since && tick <= message.tick)
        .map(([tick, events]) => ({ tick, events }));
    });
    const fromEvents = audit(harness, host, wholeEvents).findings;
    expect(fromEvents.some((f) => f.startsWith('event'))).toBe(true);
    expect(fromEvents.filter((f) => f.startsWith('state'))).toEqual([]);
  });

  it('a bot cannot act on what its team does not see', { timeout: 20_000 }, () => {
    const seeing = botsThatDiffer(played, 'sight');
    expect(seeing.inputs).toBeGreaterThan(1000);
    expect(seeing.differ).toBe(0);
    expect(botsThatDiffer(played, 'full').differ).toBeGreaterThan(0);
  });
});

/** Plays until the team of `client` has an unseen enemy in the state of a snapshot. */
function untilHidden({ harness, host, guest }: Played, client: TestClient): void {
  for (let i = 0; i < 20_000; i++) {
    harness.playFrame([host, guest]);
    if ((client.state?.hidden?.length ?? 0) > 0) return;
  }
  throw new Error('no enemy was ever hidden');
}

describe('a return and a stand-in under the fog', () => {
  it('the first snapshot after a return is redacted for that seat\'s team', () => {
    const played = setUp(5);
    const { harness } = played;
    for (const old of [played.host, played.guest]) {
      untilHidden(played, old);
      const team = old.team;
      old.disconnect();
      harness.flush();
      const again = harness.client();
      again.reconnect(old.welcome?.token ?? '');
      harness.flush();
      const live = harness.observed.live;
      if (live === null) throw new Error('no state');
      const sight = createTeamSight();
      teamSight(live, team, sight);
      const expected = redactFor(live, team, sight);
      expect(expected.hidden?.length).toBeGreaterThan(0);
      const snapshot = again.of('snapshot')[0];
      expect(JSON.stringify(snapshot?.state)).toBe(snapshotStateJson(expected));
      expect(snapshot?.events).toEqual([]);
      expect(audit(harness, again).findings).toEqual([]);
      if (old === played.host) played.host = again;
      else played.guest = again;
    }
  });

  it("the bot that stands in for a player sees with that player's team", { timeout: 20_000 }, () => {
    const played = setUp(5);
    const { harness, host, guest } = played;
    const id = guest.start?.you ?? -1;
    const seed = harness.observed.seed ?? 0;
    const def = data.arenas.find((a) => a.id === ARENA_ID);
    const config = harness.observed.config;
    if (def === undefined || config === null) throw new Error('no match');
    guest.disconnect();
    harness.flush();
    harness.sleep(HOLD_MS);
    for (let i = 0; i < 1500; i++) harness.playFrame([host]);
    expect(harness.room.phase).toBe('match');

    const local = createMatch(config, def, seed, data.kits);
    const sight = createTeamSight();
    let bot: Bot | undefined;
    let full: Bot | undefined;
    let differ = 0;
    let differFull = 0;
    for (let tick = 1; tick <= harness.observed.steps; tick++) {
      const recorded = harness.observed.inputs.get(tick) ?? [];
      if (recorded[id] !== undefined) {
        bot ??= createBot(id, 'hard', seed * 100 + id);
        full ??= createBot(id, 'hard', seed * 100 + id);
        teamSight(local, 'B', sight);
        const given = JSON.stringify(recorded[id]);
        if (JSON.stringify({ ...bot.think(local, sight) }) !== given) differ++;
        if (JSON.stringify({ ...full.think(local) }) !== given) differFull++;
      }
      step(local, recorded.slice());
    }
    expect(bot).toBeDefined();
    expect(differ).toBe(0);
    expect(differFull).toBeGreaterThan(0);
  });
});

// The scoreboard's numbers: a team may have its own up to now, and the enemies' only up to the end of the
// last round. The oracle reads the whole events the server stepped, and what the other team was sent.

const COLUMNS = ['damage', 'healing', 'hits', 'attempts'] as const;

/** By tick, by champion id: the health it took from the other team, and gave to its own, up to that tick. */
function healthMoved({ observed }: Harness): { damage: number[]; healing: number[] }[] {
  const players = observed.config?.players ?? [];
  const sum = { damage: players.map(() => 0), healing: players.map(() => 0) };
  const out: (typeof sum)[] = [structuredClone(sum)];
  for (let tick = 1; tick <= observed.steps; tick++) {
    for (const e of observed.events.get(tick) ?? []) {
      if (e.type !== 'damage' && e.type !== 'heal') continue;
      const source = players[e.sourceId];
      const enemy = source?.team !== players[e.targetId]?.team;
      if (source === undefined || enemy !== (e.type === 'damage')) continue;
      const column = e.type === 'damage' ? sum.damage : sum.healing;
      column[e.sourceId] = (column[e.sourceId] ?? 0) + e.amount;
    }
    out.push({ damage: sum.damage.map(Math.round), healing: sum.healing.map(Math.round) });
  }
  return out;
}

/**
 * What the messages of `client` say about the numbers and may not, or say wrong. `others` are the
 * clients of the other team. `held` counts the snapshots that kept back an enemy's newer damage.
 */
function auditNumbers(harness: Harness, client: TestClient, others: readonly TestClient[], texts: readonly string[] = client.texts) {
  const out = { findings: [] as string[], held: 0 };
  const { observed } = harness;
  const ends = [...observed.events].filter(([, events]) => events.some((e) => e.type === 'roundEnded')).map(([tick]) => tick);
  const theirs = others.flatMap((other) => other.of('snapshot'));
  const moved = healthMoved(harness);
  for (const text of texts) {
    const message = JSON.parse(text) as ServerMessage;
    const note = (what: string) => out.findings.push(`${message.t}${message.t === 'snapshot' ? ` at tick ${message.tick}` : ''}: ${what}`);
    if (message.t !== 'snapshot') {
      if (/"(numbers|damage|healing|hits|attempts)":/.test(JSON.stringify({ ...message, kits: [] }))) note('numbers');
      continue;
    }
    for (const key of Object.keys(message)) {
      if (!['t', 'tick', 'ack', 'state', 'numbers', 'events'].includes(key)) note(`the key ${key}`);
    }
    const end = ends.filter((tick) => tick <= message.tick).at(-1);
    // Nothing is counted between the end of a round and the next one, so any snapshot of that pause will do.
    const settled = end === undefined ? undefined : theirs.find((s) => s.tick >= end && s.tick < end + 6);
    const now = moved[message.tick];
    observed.config?.players.forEach((player, id) => {
      const sent = COLUMNS.map((column) => message.numbers[column][id]);
      if (player.team === client.team) {
        if (sent[0] !== now?.damage[id] || sent[1] !== now?.healing[id]) note(`champion ${id} of the team has ${sent.join(' ')}`);
        return;
      }
      if (end === undefined) {
        if (sent.some((n) => n !== -1)) note(`enemy ${id} has numbers before a round has ended`);
        return;
      }
      const allowed = settled === undefined ? [] : COLUMNS.map((column) => settled.numbers[column][id]);
      if (sent.join(' ') !== allowed.join(' ')) note(`enemy ${id} has ${sent.join(' ')}, not ${allowed.join(' ')}`);
      if ((now?.damage[id] ?? 0) > (sent[0] ?? 0)) out.held++;
    });
  }
  return out;
}

describe("the scoreboard's numbers under the fog", () => {
  it('no message has the enemy numbers of the running round, also not after a return', { timeout: 60_000 }, () => {
    const played = setUp(5);
    const { harness, host } = played;
    const clients = { A: [host], B: [played.guest] };
    const frames = (until: () => boolean): void => {
      for (let i = 0; !until(); i++) {
        if (i > 30_000) throw new Error('the match did not get there');
        harness.playFrame([host, played.guest]);
      }
    };
    /** The guest comes back on a new socket once round `round` has run for ten seconds. */
    const returnIn = (round: number): TestClient => {
      frames(() => harness.observed.live?.match?.round === round && (harness.observed.live.match.phaseTicks ?? 0) >= 600);
      expect(harness.observed.live?.match?.phase).toBe('round');
      const old = played.guest;
      old.disconnect();
      harness.flush();
      const again = harness.client();
      again.reconnect(old.welcome?.token ?? '');
      harness.flush();
      played.guest = again;
      clients.B.push(again);
      expect(again.of('snapshot')).toHaveLength(1);
      return again;
    };
    const first = returnIn(1).of('snapshot')[0]?.numbers;
    expect(first?.damage.slice(0, 3)).toEqual([-1, -1, -1]);
    const second = returnIn(2).of('snapshot')[0]?.numbers;
    expect(second?.attempts.every((n) => n > 0)).toBe(true);
    frames(() => harness.room.phase === 'lobby');

    let held = 0;
    for (const [client, others] of [[host, clients.B], ...clients.B.map((c) => [c, clients.A] as const)] as const) {
      const result = auditNumbers(harness, client, others);
      expect(result.findings.slice(0, 5)).toEqual([]);
      held += result.held;
    }
    expect(held).toBeGreaterThan(500);
    // Both teams end on the same totals of all six.
    expect(host.of('snapshot').at(-1)?.numbers).toEqual(played.guest.of('snapshot').at(-1)?.numbers);

    // The oracle finds a leak: the enemies' live numbers in the snapshots of the host.
    const theirs = new Map(clients.B.flatMap((c) => c.of('snapshot')).map((s) => [s.tick, s.numbers]));
    const leaked = altered(host, (message) => {
      const live = theirs.get(message.tick);
      if (live === undefined) return;
      for (const column of COLUMNS) for (const id of [3, 4, 5]) message.numbers[column][id] = live[column][id] ?? 0;
    });
    expect(auditNumbers(harness, host, clients.B, leaked).findings.length).toBeGreaterThan(100);
  });
});
