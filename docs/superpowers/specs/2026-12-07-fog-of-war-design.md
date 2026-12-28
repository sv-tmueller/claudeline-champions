# Claudeline Champions: fog of war

Date: 2026-12-07
Status: proposed design, for the owner's approval (merging the pull request is the approval)
Owner: Thomas Mueller (sv-tmueller)

The owner asked for fog of war on 2026-12-03. This is the design for it, issue
[#340](https://github.com/sv-tmueller/claudeline-champions/issues/340) of batch
[#359](https://github.com/sv-tmueller/claudeline-champions/issues/359). It
contains no code and changes no other file. It extends section 5 and section 6
of the [design spec](2026-10-01-claudeline-champions-design.md) and sits next to
the [online design](2026-10-17-online-design.md), which it must not contradict
silently: section 11 lists every section of the online design that an option
would amend, and nothing there is amended until the owner has approved an option
and a build package writes the dated line.

How to read it. Each decision has its options, one recommendation and the
consequences of each option. Every claim about the code names the file it comes
from. A number that was measured for this design says how, in the same place.
Numbers that are starting values (a memory time, a fade time, a cell size) are
for the owner to tune by eye, as the camera package
[#336](https://github.com/sv-tmueller/claudeline-champions/issues/336) does, and
are kept as named constants when built.

## 1. Intent and non-goals

Intent: a team sees only what its living champions can see. Enemy champions,
their projectiles and their areas are drawn when a living champion of the local
team has a line of sight to them, and are not drawn otherwise. That is a rules
change and not a drawing detail: if only the client draws it, the bots still see
everything, and online it is a wallhack, because every snapshot carries every
champion (`packages/server/src/room.ts`, `snapshots`, writes
`snapshotStateJson(run.state)` for every client).

Non-goals:

- Any change to `docs/design/rules.md`, the sim, the bots, the protocol, the
  server or the client in this pull request. The build packages are proposed in
  section 12 and filed after the owner has merged this design.
- Stealth statuses, brush or grass, wards, pings, a minimap, and "revealed for a
  moment when it attacks". None exists today (`docs/design/rules.md` section 8
  lists the HUD, and it has no minimap), and none is needed for the rule below.
- Spectating (milestone 9, section 1 of the online design). The one place where
  it matters is noted in decision 3: the filter takes a team, and a spectator
  would be a third value of it.
- Hiding the map. The obstacles, the spawn points, the ring and the orb point
  are public data, sent once in `matchStart` (section 6 of the online design),
  and stay drawn.

## 2. The decisions at a glance

| # | Decision | Recommendation | Main cost of it |
|---|----------|----------------|-----------------|
| 1 | The vision rule | Line of sight shared by the team's living champions, centre to centre, through the obstacles flagged `blocksProjectiles`, no range limit | In the open nothing is hidden: a champion sees 56 percent of the floor on arena01 and arena02 and 67 percent on arena03 (section 9) |
| 2 | What is hidden | Enemy champions with their bars, projectiles and areas by their position, a ghost marker for 2 s; deaths, the ring, the orb and the scores stay public | A fight out of sight is neither shown nor heard |
| 3 | Where it is enforced | The sim owns a pure vision function; the server sends each team a redacted snapshot; a local match draws through the same function | Snapshots are written twice per cadence and the protocol version goes up by one (to 2 unless P7 of the online design lands first, section 6.1) |
| 4 | What the bots know | What their team sees, plus a memory of 5 s, in the local game (F9) and online (F7) | The nine-kit balance report must be played again (216 cells, 39 312 matches) |
| 5 | How it is drawn | Hide the actors and darken the unseen floor with a 0.5 m texture refreshed at 20 Hz | One more draw call and a texture upload at 20 Hz |
| 6 | The arenas | Ship the three as they are | Melee kits feel it only on the approach (section 9) |
| 7 | Match rules | Fog only in the `round` phase; the ring is public and reveals nothing; a dead player sees through the living allies | A dead champion adds no sight |

The package map for these choices is section 12: ten packages, each S or M (F5 is split into F5a and F5b).

## 3. What the code does today

These are the facts the options rest on.

- The sim has the rule already. `hasLineOfSight(state, from, to)`
  (`packages/sim/src/sight.ts`) is false when the segment touches an obstacle
  with `blocksProjectiles`; a tangent counts as blocked and the boundary is
  ignored because the arena is convex (`docs/architecture/simulation.md`, Line
  of sight). It is symmetric: the segment from A to B is the segment from B to A.
- `step` has no notion of who sees what. Every `GameState` holds every champion,
  projectile and area (`packages/sim/src/state.ts`). The only consumer of the
  seeded random number generator is the orb tie (`packages/sim/src/orb.ts`,
  `nextRandom`), so `state.rng` says nothing about positions.
- The bots read the full state. `docs/architecture/bots.md` (API) and spec
  section 6 both say so: "fairness comes from difficulty tiers, not hidden
  information". The reads that matter: the target is the nearest alive enemy
  (`packages/bots/src/bot.ts`, the target choice), the finisher and the reach
  test scan every alive enemy (`bot.ts`), the dodge reads `state.projectiles`
  (`packages/bots/src/dodge.ts`), the orb contest compares the bot's distance
  with every alive enemy's (`packages/bots/src/orb.ts`, `nearerThanEnemies`),
  and the opener rule reads an enemy's cooldowns (`packages/bots/src/casting.ts`,
  `targetEscapeReady`). The bots already refuse a shot with no clear line, with
  their own allocation-free copy of the sight test (`packages/bots/src/sight.ts`,
  `lineOfSight`, `clearShot`), but they walk toward an enemy behind a pillar
  because they know where it stands.
- The client draws everything. `main.ts` `stepSim` steps the sim, routes the
  events (`routeEvents` in `feedback.ts`, `routeSounds` in `audio.ts`) and syncs
  the entity views; `draw` places every champion, projectile, area and health
  bar. The local player is champion 0 on team A (`HUMAN_ID` in `main.ts`, and
  section 9 of the online design lists it as an assumption to remove).
- The camera follows the local champion's drawn position and zooms, and at zoom 1
  or while she is dead it frames the whole arena (`followCamera` and `fitCamera` in
  `packages/client/src/camera.ts`; #336, merged as `ae72bb9`; `docs/architecture/client.md`,
  Camera).
- Online, `Room.snapshots` writes the whole state once and splices it into each
  client's envelope (`packages/server/src/room.ts`, `packages/protocol/src/codec.ts`,
  `snapshotStateJson` and `encodeSnapshot`). `PROTOCOL_VERSION` is 1
  (`packages/protocol/src/constants.ts`). Server, protocol and the client's net
  core (`packages/client/src/net/`) are built; the router, the online match path,
  the lobby and reconnect (P3, P4b, P4c, P5 of section 13 of the online design)
  are not.
- The balance reports were all played with full vision: the harness runs bot
  against bot at the normal tier over the full state (`docs/design/balance.md`
  section 3, Tier and rules). The nine-kit block is 216 cells and 39 312
  matches, with 29 cells in band (section 4 of that file).

## 4. Decision 1: the vision rule

A point is seen by a team when at least one living champion of the team has a
line of sight to it, by the sim's own rule. Dead champions give no sight.

| Option | The rule | Consequences |
|--------|----------|--------------|
| 1A (recommended) | Shared by the team, centre to centre, no range limit | One rule, the sim's: `vision.ts` tests the segment with an allocation-free port of `hasLineOfSight` that gives the same answer (section 6.1), because the sim's function allocates and the client runs the test every tick. Symmetric: the segment from A to B is the segment from B to A, so an enemy you see is an enemy whose team sees you. A bolt flies a straight line that clears every blocker (a stricter test than the centre segment), so shots do not come round corners; one can still arrive from a shooter the target has stopped seeing, because either of them moved in the bolt's flight. Fog then bites only where the three arenas have blockers (section 9). No new number to balance. No M1 outranges the sight: the longest are Wrenna's 14 m and Quillon's 13.9 m (speed times lifetime in `data/kits/wrenna.json` and `quillon.json`, and `docs/architecture/bots.md`, Profiles) |
| 1B | 1A plus a disc of radius R round each living champion | A second rule on top of the sim's, with its own number. Measured on the three arenas (section 9): the mean share of the floor one champion sees falls from 56, 56 and 67 percent to 34, 33 and 36 percent at R = 12 m and to 40, 39 and 44 percent at R = 14 m. Below R = 14 m the M1 of Wrenna and of Quillon outranges her team's sight and she shoots at what her team cannot see; at R = 10 m five of the nine M1s do (Brimwick 11 m, Lumeth 12 m, Ysmeer 11 m, Quillon 13.9 m, Wrenna 14 m; Ondrel's 10 m just reaches). The round start is blind in any case: the nearest opposing spawn points are 22 m (arena02, arena03) and 24 m (arena01) apart (`data/arenas/`). A range needs a drawn edge, which makes the overlay of decision 5 a union of discs as well as shadows |
| 1C | Per champion: each player sees only what their own champion sees | Simplest to reason about, and useless with bot allies: a bot that sees an enemy tells nobody. Online, a 3v3 would need every human to scout alone. Not a team game |

A second, smaller choice inside 1A: how a champion's body is tested.

| Option | Test | Consequences |
|--------|------|--------------|
| centre (recommended) | One segment, centre to centre, with the sim's rule | The same answer as `hasLineOfSight`, which a test compares on random segments and on every arena's grid; symmetric. An enemy whose centre is just inside a shadow while half its body shows is not seen, so a champion can stand half out of cover |
| body | Seen if any of three segments clears, the centre and two shifted by the champion radius of 0.5 m, as `clearShot` does (`packages/bots/src/sight.ts`) | An enemy is seen as soon as a bolt could hit it, which is what a player expects from "I can hit it". Not symmetric unless both bodies are tested, and three times the tests per pair |

Recommendation: 1A with the centre test. If the owner finds the half-body case
wrong by eye, the body test is a local change to one function, so it is not a
decision that locks anything.

## 5. Decision 2: what is hidden

The rule: a thing is hidden from a team when it belongs to the other team and is
not seen. The map and the match state are never hidden.

| Thing | Recommendation | Alternative and its consequence |
|-------|----------------|---------------------------------|
| Enemy champion: model, world bar, counter pips, shield and status marks, hit flash | Hidden whole when its centre is unseen (`health-bars.ts`, `champion-look.ts` and the clips follow the view) | None weighed: a bar that stays tells where the champion is |
| Enemy projectile | Seen when its centre is seen | Always drawn: a player sees a fight out of sight and can trace each bolt back to where it was fired, which is the place the fog hides, so the fog is toothless against the one thing that kills. Not recommended |
| Enemy area, fused or not | Seen when its centre is seen, or a living teammate stands inside it | Seen when its owner is seen: an enemy's armed area on a lit floor would not be drawn while its owner stands behind a pillar. Not recommended |
| The energy orb and its warning | Always drawn for both teams, as an objective (the point is in `data/orbs.json` and in `matchStart.config.energyOrb`, so hiding it hides nothing) | Hiding the orb until seen: pointless, the point is public |
| The ring | Always drawn (`state.match.ring` is public) | None |
| Impact rings, hit flashes | By the position of the event (section 5.1) | None |
| Last-seen marker | A ghost ring at the last seen position for 120 ticks (2 s), fading, no bar, no model | No marker: a champion vanishes at once, which is the cheapest and gives the player no cue of where it was. Persistent until re-seen: it reads as live information and misleads (it is a position the champion left). The marker is the client's memory of what it was sent, so it is no leak. Starting value, tuned by eye |
| Kill feed | Unchanged: every death, with killer and victim, and every orb pickup with the taker (`kill-feed.ts`) | Hide the killer when unseen: a death is the one fact the round turns on, and the scoreboard already shows who is alive. Naming an unseen killer gives its identity and not its place. Accepted |
| Scoreboard | Unchanged: alive or dead, kills, deaths of every champion (`scoreboard.ts`), derived from the death events | None: it holds no position, health or energy |
| Sounds | The hit sound plays only when the event is delivered (section 5.1), so a hit between two unseen champions is silent; death, round start, round end and the orb warning stay global; the cast sound is local only already (`docs/architecture/client.md`, Audio) | Unchanged global hit sound: it tells a fight is on out of sight. It carries no position (`routeSounds` in `audio.ts` does not pan), so the leak is small, but a healing bolt between two enemies behind a pillar would be heard |
| Orb pickup by an enemy | The line and the orb vanishing stay; the taker's energy is not sent | Hide the line: the orb disappearing from view tells the taker's team, so the line adds only the name |

### 5.1 The events

Under the recommended place of enforcement (decision 3) the server filters the
event batches per team. The 26 `SimEvent` types of `packages/sim/src/state.ts`
fall in three classes. The class is a rule for the build package to test, not a
list of fields.

| Class | Delivered when | Events |
|-------|----------------|--------|
| Public | Always, to both teams | `roundStarted`, `suddenDeathStarted`, `roundEnded`, `matchEnded`, `orbSpawn`, `death`, `orbTaken` (the `amount` and `energy` of an enemy taker are zeroed) |
| By champion | The champion the event is about is an ally, or is seen at the end of the step. That champion is the `targetId` of `damage`, `heal`, `statusApplied`, `statusExpired` and `shieldAbsorbed`, and the `championId` of the others | `damage`, `heal`, `statusApplied`, `statusExpired`, `shieldAbsorbed`, `castStarted`, `castFired`, `castInterrupted`, and `energyGained` (the caster must be an ally: nothing in the client reads an enemy's energy, or `energyGained` at all; its `targetId` is set to -1 when that champion is an unseen enemy) |
| By place | The point of the event is seen, or its owner or target is an ally | `projectileSpawned`, `projectileHit`, `projectileExpired`, `areaSpawned`, `areaTick`, `areaExpired`, `meleeArc`, `teleport`, `dashStarted`, `dashEnded` (a `targetIds` list is cut to the delivered champions, and the `targetId` of a `projectileHit` is set to -1 when that champion is an unseen enemy: `feedback.ts` `hit` already reads an unknown champion as a yellow ring; the `x` and `y` of a `meleeArc` are zeroed when its owner is an unseen enemy: an arc ignores obstacles, so an unseen enemy can hit an ally through a wall, and the event carries the caster's exact point, `packages/sim/src/melee.ts`) |

What is still revealed, accepted. The kill feed gives the killer of a death and
the taker of an orb pickup (`kill-feed.ts`), so an unseen enemy's identity but not
its place: the orb point is public, so a pickup says the taker was at a point
everyone knows. The scoreboard gives alive or dead, kills and deaths of every
champion (`scoreboard.ts`), counts from the death events. The sounds give a
death, a round start, a round end and the orb warning to everyone, and they do
not pan, so they carry no place. `damage` carries the `sourceId` of an unseen
enemy that hit you, and a `projectileHit` on an ally carries its `ownerId` (both
an identity). A `meleeArc` of an unseen enemy that hits an ally is delivered,
because its target is an ally, with its point zeroed:
the arc's direction, radius and half-angle stay, so the team learns that the
enemy swung from within the kit's reach of its ally, which the `damage` already
says, and not where the enemy stood. `state.nextEntityId` counts the projectiles and
casts of both teams (enemy activity as a number). `state.rng` is sent as it is; it is
drawn only at a tied orb pickup (`orb.ts`), so a client can predict the next
tie-break between champions that touch the orb at once. A seen enemy's whole record,
cooldowns and energy included, is sent (decision 3 weighs stripping it). An
ally's bolt that hits an unseen enemy delivers a `projectileHit` (its owner is an
ally), and the `projectileExpired` with the reason `hit` repeats the point: the
x and y are the bolt's centre at contact, so the team learns that an enemy was
within about a bolt radius plus a champion radius of that point at that tick.
The ring and the hit sound need the point, and the team saw its own bolt fly
there, so it is accepted; the identity of the enemy is not sent (`targetId` is
-1, above).

## 6. Decision 3: where it is enforced

| Option | What it is | Consequences |
|--------|------------|--------------|
| 3A | The client only: the client computes the vision and does not draw what is unseen | No change to sim, server or protocol. Online it is a wallhack: the snapshot holds every champion (`packages/server/src/room.ts`), so a modified client reads them; this is the case the issue names. A local match is fine, since the player has the state in memory anyway. The bots still see everything unless decision 4 changes them |
| 3B (recommended) | The sim owns a pure vision function and a redaction of the state and the events for a team; the server sends each team a redacted snapshot; a local match applies the same function before drawing | The wallhack is closed for positions, health, bars and projectiles. One rule in one file, tested once, used by the server, the client and the bots. The local and the online draw read the same shape, which the P4b split of `main.ts` needs anyway (section 9 of the online design). `step`, the checksum fixtures and the replay tests do not change: the filter reads a state and writes a copy |
| 3C | The sim keeps what each team has seen in `GameState` (a field in `match`) and steps it | One owner of the truth, but every checksum that covers a match with flow changes, and so does every fixture of one; the snapshot grows. It computes the same answer as 3B on demand from the state, so nothing is gained for that cost (`docs/architecture/simulation.md`, Match flow, explains why a missing key is kept missing: the fixtures stay bit for bit) |

### 6.1 The shape of 3B

An illustration; the package picks the names.

- `packages/sim/src/vision.ts`, next to `sight.ts`: `teamSight(state, team, out)`
  writes into a record the caller owns which champions, projectiles and areas of
  the other team are seen. It is allocation-free, because the client runs it
  every tick and the heap probe measures that frame (section 8). The test it
  calls, and that F4's floor refresh calls, is not the sim's `hasLineOfSight`:
  that function allocates about 128 B a call on arena01 (`packages/bots/src/sight.ts`,
  the comment on `lineOfSight`), so nine champion pairs a tick, a team of three
  against three, would write about 1.2 KB in one tick, and a floor refresh, 2400
  cells against up to three allies, would write up to 7200 calls times 128 B, about
  0.9 MB. The probe's limits would not catch it: the 600 B and 780 B cover
  `COMBAT_CODE`, the client's files, and `summarise` files the sim's bytes under
  `sim/`, outside the limit (`e2e/heap-probe.ts`). F1's own allocation test, the one
  the bots' `sight.ts` has, is what keeps `vision.ts` at 0 B, and the 0.9 MB a refresh
  is the reason for the port. It is a port
  of it into `vision.ts`: the circle sweep and the slab test with a radius of 0,
  over the arena's blockers as numbers in a typed array, the same operations in
  the same order, as the bots' copy does (`lineOfSight`, `packages/bots/src/sight.ts`).
  `sim` cannot import `bots`, so F1 writes its own port and its unit test compares
  it with `hasLineOfSight` on random segments and on the grid of every arena, as
  the bots' test does (`packages/bots/test/sight.test.ts`, "gives the sim answer
  on random segments"). The rule of decision 1 is therefore the sim's rule, with
  its answer, and not its function. The alternative, rewriting `hasLineOfSight`
  itself to be allocation-free, would let the bots' copy go too, but it changes
  a function that `step` reaches through `teleport` (`packages/sim/src/motion.ts:122`);
  it is a choice for F1, and the answer must not change either way. The new file
  follows the sim's lint (`packages/sim/src/**`: no `Math.atan2`, no `**`; the
  sweeps use only `+ - * /` and `sqrt`).
- It is off outside the `round` phase and off in free play (no `state.match`),
  see decision 7, so every existing sim and bots test that never builds a match
  with flow is untouched.
- `redactFor(state, team, sight)` returns the snapshot's state: the champions
  array keeps its length and order (a champion's id is its index, and the client,
  the bots and the events use it), and an unseen enemy keeps `id`, `team`,
  `championId`, `alive` and `maxHealth` while its position, velocity, aim,
  facing, health, energy, statuses, cooldowns, dash, cast and counter are zeroed
  or empty. The state gains `hidden: number[]`, the ids of the redacted
  champions, which is what the client reads. Unseen enemy projectiles and areas
  are removed (the arrays stay in id order), and `casts` loses the records of
  hidden casters. A client that only draws and ignores `hidden` draws a champion
  at the origin, which leaks nothing. A client that steps the sim on the state is
  worse off: an unseen enemy is an alive body at the origin, and the sim treats
  every other champion as a static circle at its position
  (`packages/sim/src/collision.ts`, `resolveChampion`) and a projectile's contact
  loop tests every alive champion it may hit, wherever it stands
  (`packages/sim/src/projectile.ts`). The
  prediction of the online design (P6a and P6b, section 13) is such a client, so
  it must step with the `hidden` champions removed, or marked dead for the step;
  section 11 gives it a line.
- The server builds one redacted state per team and writes two strings per
  snapshot where it writes one (`Room.snapshots`), and filters each client's
  pending batches by its team. Every snapshot carries `hidden`, so
  `PROTOCOL_VERSION` goes up by one, as section 6 of the online design requires
  for a change of a message's shape; an old client would draw redacted entries.
  Delta snapshots (P7, section 13 of the online design) bump it too ("Version" in
  section 6), so the value depends on which of the two lands first: 2 for F7 if
  P7 is not built, 3 if it is, and the dated line of section 11 names the value
  then. P7 sends a difference between two snapshots; with 3B it must be a
  difference between two redacted states of the same team, so the package that
  lands second adapts to the other.
- The server's check of section 12 of the online design changes from "the
  client's rebuilt state has the server's checksum" to "the rebuilt state has
  the checksum of `redactFor(state, team)`".

Cost, measured for this design. Method: a scratch script, not committed, run on
this checkout with `node --experimental-strip-types --import
./tools/balance/register.ts` (Node 24.22.3, an AMD EPYC-Milan host with 6 cores,
Linux; one process for each run, two runs on each arena). The positions are 1000
configurations of three allies and three enemies, each champion at a point drawn
by a seeded linear congruential generator, more than 0.5 m clear of every
obstacle, and each figure is the mean over the 1000 after a
warm-up. Per tick, the nine ally-enemy pairs: 0.77 to 0.83 us with the sim's
`hasLineOfSight` and 0.51 to 0.59 us with the bots' allocation-free
`lineOfSight`, the model of F1's port (the operations are the same, so F1
measures its own). The floor refresh of decision 5 (2400 cells, up to three
allies, stopping at the first that sees the cell): 0.20 to 0.24 ms with the sim's
function and 0.12 to 0.13 ms with the bots' copy.

Scope, so the figures are not read for more than they are: they time the
champion-pair tests only. `teamSight` also tests every enemy projectile and area
against the allies, and the server adds `redactFor`, the per-team event filter and
the second encoding; none of that was measured. The ratio to the server's tick is
an estimate across two machines: the tick of section 8 of the online design (a
mean of 0.049 to 0.093 ms and a 99th percentile of 0.19 to 0.81 ms) was measured
on an Apple M5 Pro with Node 22.23, and the figures above on the Linux host
named. With that caveat the nine pairs are about 0.5 to 1.2 percent of the mean
tick with F1's test (0.51 us of 0.093 ms and 0.59 us of 0.049 ms); F7 measures
the whole on one machine. Writing the state twice a snapshot adds the 2.7 to
2.8 KB `state` encoding once more every third tick. The redacted state is not
larger than the full one, so the sizes measured in section 8 (a mean of 3.0 to
3.3 KB a message, the largest 8065 B) stay an upper bound; the package measures
again.

### 6.2 What a seen enemy carries

Within 3B, a second choice: when an enemy is seen, what does its record hold?

| Option | Consequences |
|--------|--------------|
| Whole (recommended) | The bots read an enemy's cooldowns (`targetEscapeReady`, `casting.ts`), so nothing in the bots changes. A modified client reads the cooldowns and energy of an enemy it already sees: an information leak, not a positional one |
| Stripped to what the client draws | Closes that leak. The bots lose the escape read, so their openers change and the balance block moves for a reason unrelated to fog. A seen enemy is also not a place to hide what it just did: the cast shows |

Recommended whole, and noted as a hardening for the packages after the first.

Section 11 lists the sections of the online design that each option of this
decision would amend.

## 7. Decision 4: what the bots know

| Option | What a bot reads | Consequences for `docs/architecture/bots.md` | What happens to the balance reports |
|--------|------------------|----------------------------------------------|--------------------------------------|
| 4A | The full state, as today | The API paragraph and spec section 6 get one dated line saying the bots keep the full state deliberately. Nothing else | No bot and no sim step changes, so `npm run balance -- --check` still reproduces the nine-kit block of `b6978fa` without a regeneration (the check ignores the head line, `docs/design/balance.md` section 7). Every report stays valid, and stays a measure of full vision. The game a human plays with fog, against bots that see through pillars, is the one that nothing measures. Enemy bots know where the human's team stands: in the usual local 2v2 or 3v3 the human team has fog and the enemy team has none |
| 4B | What the team sees, with no memory | `think` takes the team's sight (below). Target, finisher, reach test, dodge, orb contest and the opener read only seen things. `Idle` ("no enemy is alive", Decisions) becomes "no enemy is seen" and the bot stands: a new behaviour is needed, a search, and then it is a memory in all but name | Every report is replaced: the bots change (see below). A bot that stands still when the enemy steps behind a pillar makes matches that end by the ring (`rules.md` section 1.1) more often. Not measured; the package measures it |
| 4C (recommended) | What the team sees, plus a memory of 5 s (300 ticks, a starting value) of each enemy's last seen position and velocity, and a search of the last seen place | As 4B plus a section on the memory: typed arrays, allocated once per bot, because `think` allocates nothing (`docs/architecture/bots.md`, Allocation, and the heap job on Node 26.7.0 and Node 24 in CI). The Determinism section gains "the memory is private state; `think` stays a pure function of the state and that state". The orb contest counts a remembered enemy as near. Dodge sees only seen projectiles. The bots of the local game are wired by the client's driver, F9 (below) | As 4B |

How a bot is given its view, for 4B and 4C: `think(state, sight?)`. With no
second argument the bot has full vision, so every existing bots test and call
site is unchanged. The bot receives the full `GameState` and the sight record of
decision 3 and promises to read only what the record marks. That promise is
tested: the output of a bot on a state is the same when every unseen enemy,
projectile and area is replaced by random values (a metamorphic test, in the
package). The server hands each bot its team's record in step 2 of the tick
order (section 4 of the online design).

The local game needs its own wiring, and without it 4B and 4C would leave its
bots on full vision. `createBotDriver(...).think(state, inputs)`
(`packages/client/src/bot-driver.ts`) calls `entry.bot.think(state)` (line 32)
with no second argument, and `stepSim` in `main.ts` calls it once a tick (line
332), so by the rule above every bot of the human's local match, allies and
enemies, keeps full vision. This is the game the recommendation below is chosen
for. F9 of section 12 closes it: `stepSim` fills a sight record for each team
that has a bot, with F1's `teamSight`, and the driver passes each bot the record
of the team of its champion (`state.champions[id].team`). It stays allocation-free,
since `bot-driver.ts` is counted by the heap probe (`COMBAT_CODE` in
`e2e/heap-probe.ts`) and the existing callers of `think(state, inputs)` keep full
vision by the same default. The record of the human's team is the one F3 already
computes for the drawing, so the second record costs one more `teamSight` a tick
for the enemy team.

What 4B and 4C do to the balance reports, in full, because every report so far
was measured with full vision:

- The bots change, so the block of section 4 of `docs/design/balance.md` must be
  regenerated: section 7 of that file says to run `--check` after any change to a
  kit, the sim or the bots, and `--check` exits 1 on any difference.
- The full run is 216 cells and 39 312 matches (108 cells and 21 168 matches in
  2v2, 108 and 18 144 in 3v3). It took 7511.9 s, 125 minutes, locally, and on the
  runner the two check steps took 47 min 56 s (2v2) and 97 min 48 s (3v3) and the
  two jobs 48 min 25 s and 98 min 3 s, with the timeouts of
  `.github/workflows/balance.yml` at 150 and 250 minutes (`balance.md` section 7).
  The run must play the bots as shipped, so the harness
  passes each bot its team's sight; a flag `--vision full` keeps the old play for
  a comparison and for reproducing the block of `b6978fa`.
- All earlier reports stay as history and are labelled full vision: the
  four-kit baseline (24 cells), the six-kit report (90), the seven-kit report
  (126) and the nine-kit report (216), and the readings of sections 5.1 to 5.13
  and 6, which name cells of those blocks. None of them is re-read. The in-band
  count of the new block (29 of 216 today, with 12 in 2v2 and 17 in 3v3) may be
  higher or lower; no direction is predicted here, because none was measured.
- The package that plays it reads the block, as the nine-kit one (#327) did: it
  counts and states figures, and tunes no kit against it. A kit change that
  fog suggests is its own issue, as `balance.md` section 6 handles every pass.
- The harness `tools/balance` and `npm run balance -- --check` and the manual
  workflow keep their form; only the committed block and the head line change.
- No committed checksum fixture of a bot-driven match exists
  (`docs/architecture/bots.md`, Determinism, batch #32 decision 1), so no
  fixture moves. The roster fixtures that `npm run fixtures:search` rebuilds are
  scripted inputs (CLAUDE.md), not bot-driven.

Recommendation: 4C. The reason is the human's game: with 3A or 3B and 4A the
enemy bots would play a different game from the human's, and the team of the
human would carry bot allies that walk to an enemy nobody has seen. If the owner
wants the fog on screen first, 4A is the interim: the sim function, the client
and the server land without touching the bots or the report, and 4C follows as
its own packages (F5a, F5b, F6 and F9 of section 12, with the bot rows of F7), so the
choice is also a choice of order. Until F9 lands the bots of the local game keep
full vision, whichever of F5a, F5b and F6 are in.

Built as 4C by F5a (#397: `think(state, sight?)` and the sight-gated reads) and F5b (#409: the
memory and the search), `docs/architecture/bots.md`, Fog of war. Three readings the table leaves
open, written here so that no reader has to infer them: the memory starts a round, and a bot's first think
under fog, with each enemy at its spawn point (the arena's, public; measured on the first pairing of the harness, on arena02 and arena03 no enemy
is in sight at the start of a round in either mode, and a bot that remembered nothing would stand
there until an enemy came into sight); the search goes to the last seen place moved along the last seen velocity for
at most 30 ticks, kept inside the arena, and the last seen place itself when that one is inside an obstacle (the velocity is stored for it); and a bot at the place stands
until the memory has run out, 300 ticks after the sighting: it does not drop a place it can see is
empty. (Search v2, #439, changed the last reading: a searching bot drops a place that a living
champion of its team sees with no enemy at it, and goes to the next remembered place; it dodges the
projectiles the record marks. Still one place at a time, and the 300 and 30 ticks unchanged.)

## 8. Decision 5: how it is drawn, and its cost with a following camera

The camera of [#336](https://github.com/sv-tmueller/claudeline-champions/issues/336)
is the approved design, and it is on main (PR #360, merged as `ae72bb9`; the
settings' default zoom is #344). As built: the camera follows the local
champion's drawn position, the wheel and the zoom keys zoom from 12 m away at zoom
0 to the whole-arena view at zoom 1, a match starts at zoom 0.4 until the player
stores another default zoom (about 25 m of ground across at 16:9), the camera
moves before the aim is sampled in a frame, and the view is the whole arena while
the local champion is dead. Its follow update (`followCamera`) allocates nothing
per frame, and PR #360 reported `main.ts:frameMany` at 312 to 528 B in the probe
windows of `e2e/combat.spec.ts` against the limit the spec keeps.
`packages/client/src/camera.ts` still has `fitCamera`, which is the whole-arena
view at zoom 1.

What the camera changes for fog is small, and it is listed so no one has to
guess:

- Visibility is computed per tick in `stepSim`, from sim positions, and is
  independent of the camera. A camera that moves every frame costs the fog
  nothing.
- Off screen, three skips objects outside the frustum by default. At zoom 0.4 a
  view is about 25 m across of a 30 m arena, so little is skipped; no saving is
  counted on.
- An overlay in the world is drawn for the floor on screen whatever the zoom: the
  floor fills the viewport at every zoom, so the pixels the overlay touches do
  not change with the follow camera. What changes is how big a cell looks: at
  zoom 0.4 on a 1920 px wide canvas one metre is about 77 px, so a 0.5 m cell is
  about 38 px and the edge of a shadow is soft by about a cell.
- The overlay is a world object, so it needs nothing from the camera's update, and
  the pointer aim (ground under the cursor) is unchanged.
- While the local champion is dead the view is the whole arena (#336), and the
  fog is drawn from the living allies (decision 7), so the dead player sees the
  same floor the team sees.

The options for the drawing:

| Option | Drawing | Frame-path cost | Consequences |
|--------|---------|-----------------|--------------|
| 5A | Hide only: the unseen enemy views, bars, projectiles, areas, rings, and the ghost marker; the floor is lit as today | Per tick, nine pair tests, 0.51 to 0.59 us with F1's test (measured on the bots' copy, section 6.1). Visibility of a view is written only when it changes, as `orb-view.ts` does, so a steady frame writes nothing. The marker is a pooled mesh | A player cannot see where the shadows are: an enemy appears and disappears and the reason has to be worked out from the pillars. Cheapest, and the one that is easiest to keep inside the probe |
| 5B (recommended) | 5A plus a darkened unseen floor: a 60 by 40 texture (a 0.5 m cell, the size of the bots' grid, `NAV_CELL_SIZE` in `packages/bots/src/grid.ts`), one byte a cell, sampled with linear filtering on a plane just above the floor, refreshed every third tick (20 Hz) | The refresh is 2400 cells, each tested against up to three allies and stopping at the first that sees it: 0.12 to 0.13 ms with the allocation-free test of F1 (measured on the bots' copy of it, as in section 6.1, two runs on each arena) and 0.20 to 0.24 ms with the sim's `hasLineOfSight`, which would also write up to 7200 calls times 128 B, about 0.9 MB, each refresh. The refresh calls F1's test, the one `teamSight` calls, so it allocates nothing. At 20 Hz that is 0.24 to 0.26 percent of a core. The upload is 2400 B, one draw call. A typed array is written in place and the texture is flagged, which allocates nothing. Three ticks at 5.5 m/s (`BASE_MOVE_SPEED`, `packages/sim/src/constants.ts`) is 0.275 m, less than a cell, so the lag is inside the softness of the edge | The player sees the shadows and can play to them. The edge is soft by a cell and can disagree with the exact test by up to a cell, so a champion can be hidden a hair inside a lit area; the exact test decides what is drawn, the texture only paints. The refresh runs in `stepSim`, so the fog-on probe windows of F3 and F4 count it |
| 5C | 5A plus a fragment shader that tests every pixel against the three allies and the blockers, from uniforms | No CPU cost, and an exact edge. The GPU does up to 3 allies times 8 blockers (the arenas have 7 or 8 blockers, section 9) segment tests a pixel, about 24, on every floor pixel: 2 million pixels at 1080p, 8 million at 4K, at 60 fps. Not measured here, and it may be a large load for an integrated GPU | Exact and free of the grid mismatch, at a cost nobody has measured on the target machines. A reduced-size render target would bring it back; that is 5B's cost with more moving parts |

A champion fading out is a choice of its own. A hard cut (the recommendation) is
free. A fade needs a transparent material for every enemy view and a fourth mode
in `champion-look.ts`, which has three today (`LookMode`: 'normal', 'flash' and
'dead', the champion's own materials, the flash and the dead material); it is a
follow-up if the owner wants it.

Where the counted code grows: any new frame-path module joins `COMBAT_CODE` in
`e2e/heap-probe.ts`, so the limits (600 B for the sandbox scene and 780 B for the
live scene, per window of the probe, `docs/architecture/testing.md`) apply to it.
Both probe specs read an enemy's hooks in the round phase. `combat.spec.ts`
expects all four `bar` hooks at '100' once the round starts (line 180), the
`anim` hooks of champions 0 to 2 (:182, champion 2 is an enemy), and the bar and
the clip of the target, champion 2, after each hit (:219, :222, :228);
`live-probe.spec.ts` reads `bar0` to `bar3` and `anim0` to
`anim3` (:159, :161), and asserts `data-projectiles` and `data-hits`, which
count what is delivered and drawn, in its measured windows (:312, :313). The
rule is that a spec that reads an enemy's hook runs with a dev address
`fog=off`, as #336 gives the pixel-mapping specs `zoom=1`. So both probe specs
run with `fog=off` too, which keeps their assertions as they are, and then
neither runs the fog's frame path. `fog=off` also gives the bot driver no sight
record (F9): the local bots keep full vision under it, so `live-probe.spec.ts`
plays the match it plays today, its windows stand, and its 18 000 B bots limit
(`LIVE_BOTS_LIMIT_BYTES` in `e2e/heap-probe.ts`), which was set on full-vision
bots, stands with them. F3 therefore adds a fog-on scene to the
probe, in `e2e/fog.spec.ts`: the sandbox or the live scene, as F3 picks, with the
machinery of `e2e/heap-probe.ts` that the two probe specs share, the median of
five windows held to the limit of that scene, and no assertion on an enemy's
hook. F4 adds the ghost marker and the floor refresh to the same scene.

Recommendation: 5B. The line of sight the player cannot see is a rule the player
cannot learn.

## 9. Decision 6: do the arenas have enough blockers

The counts are read from `data/arenas/arena01.json`, `arena02.json` and
`arena03.json`. A blocker is an obstacle with `blocksProjectiles: true`.

| Arena | Obstacles | Blockers | Of them circles and rects | Non-blocking (low cover) | Blocker area | Share of the 600 m2 floor |
|-------|-----------|----------|---------------------------|--------------------------|--------------|----------------------------|
| arena01 | 9 | 7 | 3 and 4 | 2 | 27.35 m2 | 4.56 percent |
| arena02 | 12 | 8 | 6 and 2 | 4 | 24.10 m2 | 4.02 percent |
| arena03 | 13 | 7 | 6 and 1 | 6 | 20.10 m2 | 3.35 percent |

Does it matter? The count alone does not say; what matters is how often two
champions that want to fight cannot see each other. Method: a scratch script, not
committed, run with the sim's `hasLineOfSight` on the real arena files. The
points are the centres of the 1 m grid of the floor (600 on each arena) that are
more than 0.5 m clear of every obstacle, blocking or low: the distance from the
point to the edge of the circle or rectangle is above 0.5 m. A point at exactly
0.5 m is out, and the grid puts one beside every obstacle with an edge on a whole
metre; with "at least 0.5 m" the counts would be 532, 540 and 532, and the
figures below would move by up to 1.8 points (the mean share seen within 14 m on
arena02 goes from 38.7 to 40.5 percent). That leaves 524, 500 and 488 points on
the three arenas, and every unordered pair of them is tested.

Share of pairs with no line of sight, by the distance between the two:

| Distance | arena01 | arena02 | arena03 |
|----------|---------|---------|---------|
| under 6 m | 7.7 percent | 8.5 percent | 5.6 percent |
| 6 to 10 m | 25.4 percent | 25.5 percent | 16.7 percent |
| 10 to 15 m | 41.3 percent | 41.1 percent | 28.6 percent |
| 15 m and more | 66.1 percent | 65.1 percent | 50.9 percent |

Share of the free floor one champion sees, with no range limit and with a limit
(decision 1, option 1B). For each point, the points it sees, itself included, as a
share of all the points (within the range if there is one: a distance of at most
R); the table is the mean over the points:

| Range | arena01 | arena02 | arena03 |
|-------|---------|---------|---------|
| 8 m | 20.1 percent | 19.7 percent | 20.8 percent |
| 10 m | 27.5 percent | 27.0 percent | 29.3 percent |
| 12 m | 33.5 percent | 32.8 percent | 36.5 percent |
| 14 m | 39.7 percent | 38.7 percent | 44.0 percent |
| none | 56.1 percent | 56.0 percent | 67.4 percent |

At the start of a round, opposing spawn pairs with a line of sight (nine pairs of
the three spawns of each team): 2 on arena01 (the two pairs on the `y = 2` and
`y = -2` rows), 0 on arena02 and 0 on arena03.

Reading. Fog matters at the ranges the roster fights at: a quarter of the pairs
6 to 10 m apart are hidden from each other on arena01 and arena02 and a sixth on
arena03, and two fifths and over a quarter at 10 to 15 m. At melee range it
hardly matters (5.6 to 8.5 percent under 6 m): for Hargrim, Skerrow and Durnhal (an
M1 arc of 2.5, 2 and 3.5 m, `data/kits/hargrim.json`, `skerrow.json` and
`durnhal.json`) fog is felt on the approach and not in the fight. Arena03 has
the fewest blockers by area, a single wall and six circles, and is the most open
(its low cover blocks no line); arena01 and arena02 are about equal.

Options:

| Option | Consequences |
|--------|--------------|
| Ship the three as they are (recommended) | No data change. The blockers were placed by the rules of `docs/design/arenas.md` section 6 (a blocker within 8 m of every point; 5 to 10 percent of the floor for obstacles of both kinds, which holds: 5.6, 6.0 and 5.9 percent), and they already shape the fights. After the first build, a screenshot per arena and these numbers are checked again and the owner decides by eye |
| Add range (decision 1, 1B) | Makes the open floor foggy. See that decision |
| Change the layouts or add a fourth arena | A change of `data/arenas`, of the models of `assets/models` and of the balance block, which is also stale after decision 4. Not proposed; if the owner wants more shadow on arena03 it is its own issue |

## 10. Decision 7: the match rules it touches

The phases first. The fog applies only in the `round` phase of a match with flow
(`state.match.phase === 'round'`, `docs/architecture/simulation.md`, Match flow).

| Phase | Recommendation | Consequences |
|-------|----------------|--------------|
| `warmup` (180 ticks), `roundEnd` (180 ticks), `matchEnd` | Everything is seen | Nothing happens in a locked phase, so revealing costs no information. The enemy composition is public from `matchStart`, and the spawn points are public data. At `roundStarted` the enemies vanish, and the round end shows how the round was decided |
| `round` | Fog on | The one phase with play |
| Free play (no `state.match`) | Fog off | The sim and bots tests that build a match without `roundsToWin`, and the dev tools, keep full vision. The client has no free play: its sandbox scene and its standard match both run the match flow (`packages/client/src/match-setup.ts`), so fog applies in both, and the e2e specs that read an enemy's hook need `fog=off` (decision 5) |

The alternative, fog from tick 0 including warmup, hides the enemy at its known
spawn for 3 s and gains nothing.

The sudden-death ring (`rules.md` section 1.1, `state.match.ring`):

| Option | Consequences |
|--------|--------------|
| The ring is public and reveals nothing (recommended) | `rules.md` section 1.1 does not change. The ring ends a stalemate by damage, with no win by timer. Where the last circle is open (arena02: no blocker within 4.5 m of the centre, the orb point is the centre) the end is fought in full view; on arena01 a pillar of radius 1.5 m stands in the last circle (3 m), and on arena03 a wall of 1 by 4 m does, so the last standoff can still be played around cover |
| Reveal every champion from the start of sudden death | Ends hiding, so the last 30 s are fought in view. One line in `rules.md` section 1.1 and one case in the vision function. It takes cover out of the last 30 s, where the ring has already forced the teams together |
| Reveal a champion that is outside the ring | A hider in the damage zone is shown to be there. Doubly special-cased; the damage already tells the player |

The view while the local champion is dead:

| Option | Consequences |
|--------|--------------|
| The team's sight, the whole arena framed (recommended) | The camera of #336 shows the whole arena, and the fog is drawn from the living allies. A dead champion adds no sight, so the view of the dead player shrinks as allies fall, which is right. One snapshot per team stays enough, and a dead player online cannot read the enemy's position and call it out: there is nothing in the data |
| Everything is seen by the dead player | Easier for a dead player to enjoy the round. Online it is a ghosting channel (a dead player tells a teammate where the enemy is, off the game), and the server must send that seat a full snapshot, a third encoding. Not recommended; it is the first thing to reconsider if the owner wants a spectating feel |
| The sight of the champion the dead player follows | Needs a follow input and a rule for which ally: a spectator feature (milestone 9). Not now |

The rest is unchanged: the round timer, the ring warning and the score are
public (`rules.md` section 8, HUD). The debug overlay (`debug-overlay.ts`) needs
a rule. The F3 key ships in production builds (`main.ts:184-190` has no DEV gate;
only F4 is dev-only), and `updateChampionCircles(overlay, drawnPoses)`
(`main.ts:395`) puts a circle on every champion from the drawn poses. Locally that
shows every hidden enemy, so a player could press F3 and see through the fog.
Online it shows a circle at the origin for each hidden champion (decision 3), which
leaks nothing and is wrong. The rule, built in F3: a champion's circle is shown
only when its view is drawn (an ally or a seen enemy), written only when that
changes; the outlines of the arena and the obstacles are public and stay.

## 11. The sections of the online design an option would amend

Nothing is amended by this pull request. The table says which sections each
option of decision 3 and of decision 4 would amend, so that a package writes a
dated line in each, in the form of the amendments already in the file, and
nothing is contradicted silently. A dash means unchanged.

| Section of `2026-10-17-online-design.md` | 3A client only | 3B server filters (recommended) | 3C sim state | 4B and 4C bots see the team |
|-------------------------------------------|----------------|----------------------------------|--------------|------------------------------|
| 1 Intent and non-goals | - | The non-goal "Spectating" gains a note: the filter takes a team and a spectator is a later third value | as 3B | - |
| 2 Decisions and amendments, the Snapshots row | - | "Full-state JSON" becomes the state of what the team sees; the row's alternatives gain the full state | as 3B, and the state carries the sets | - |
| 3 Package layout and rules, bots and sim ("Unchanged. Nothing in this design weakens a `sim` or `bots` rule") | - | The sentence stays true (the new sim file obeys the sim lint) but gains a line: `sim` gains `vision.ts` | as 3B | The bots' `think` takes a second argument; the sentence gains a line |
| 4 The process model, order within a tick, steps 2, 4 and 5 and "Defaults a package may tune" | - | Step 2: each bot gets its team's sight. Steps 4 and 5: a batch is filtered per team and a snapshot is built per team. No new default | as 3B | Step 2 |
| 5 The lobby and the ready flow | - | - | - | - |
| 6 The messages | - | `SnapshotState` gains `hidden`; `PROTOCOL_VERSION` goes up by one, to 2 or to 3 after P7 ("Version"); the `snapshot` row. `matchStart` is unchanged: the arena, the kits and the orb point are public | the state shape | - |
| 7 Inputs | - | - | - | - |
| 8 Snapshots | - | "Content" (the client no longer rebuilds the server's `GameState` or its checksum: it rebuilds the redacted one), "Off cadence", "Events" (filtered), "Cost" (the state is serialized once per team), "Backpressure" and the measured sizes (measured again) | as 3B, sizes grow | - |
| 9 Client rendering | A visibility pass in the client's draw and its sound routing; the "No prediction" bullet is untouched | The buffer and the interpolation read `hidden`; an entity that enters or leaves sight between snapshot A and B follows the existing rule "an entity only in B gets a slot where B has it and does not move in between", with the ghost marker of decision 2; the assumptions list gains "fog uses the local team of `matchStart.you`". The "No prediction" bullet is untouched, but P6a and P6b (prediction, section 13) must step with the `hidden` champions removed or dead, because a redacted enemy is an alive body at the origin (section 6.1) | as 3B | - |
| 10 Reconnect | - | "In a match": the snapshot sent at once and the batch of the tick just stepped are redacted for the returning seat's team; the ghost memory of the client starts empty | as 3B | The bot that takes a seat after the grace period gets the team's sight |
| 11 Security baseline, first bullet ("no hidden information to leak, because the game has none and the bots read the full state too") | The sentence becomes false: it must say that fog is cosmetic online and a wallhack is possible | The sentence becomes: the server withholds what a team cannot see; the residue is listed in decision 2 (`damage.sourceId`, `nextEntityId`, a seen enemy's whole record, the contact point of an ally's bolt that hits an unseen enemy, and the direction and reach of a melee swing from an unseen enemy that hit an ally, whose point is zeroed) | as 3B | "and the bots read the full state too" is dropped |
| 12 Test strategy | - | The protocol round trip and the headless test: the checksum rebuilt by the client equals the checksum of the redacted state; new rows: no hidden entity in a redacted snapshot, and the filter of each event class | as 3B | The bots' metamorphic test (decision 4) |
| 13 The package map | - | New rows F7 and F8 of this design's section 12; P6a and P6b gain the rule of row 9; P7 sends a difference between two redacted states of one team, and takes the next version after F7's, or F7 takes the next after P7's | as 3B | - |

Decision 4A, and decisions 1, 2, 5, 6 and 7 as such, amend no section of the
online design: they act through the place of enforcement, and the events filter of
decision 2 is the "Events" amendment of section 8 in the 3B column.

Other documents the build packages amend, so none goes stale:

- Design spec: section 5 (Client: the scene and the HUD; a dated amendment, as
  #336 writes for the camera), section 6 (Bots: "They read the full state"),
  section 3.3 (Data flow: "GameState' -> server snapshot"), section 4.7 (match
  flow, if the phase rule is kept) and section 7 ("Server authority is the
  anti-cheat baseline", which stays true and gains the filter).
- `docs/design/rules.md`: section 1 (the phases), section 7 (Camera) and section
  8 (HUD), and a new subsection on vision.
- `docs/architecture/`: `simulation.md` (Line of sight), `bots.md` (API,
  Decisions, Allocation, Testing, Not built yet), `client.md` (Scene, Audio,
  Online), `online.md` (Netcode, Anti-cheat), `testing.md` (the probe's counted
  code), and the screenshot list of `CLAUDE.md`.
- `docs/design/balance.md`, only with 4B or 4C: sections 1, 3 (Tier and rules),
  4 (the block) and 7.

Written 2026-12-25 by plan online-fog-server of the
[play with friends design](2026-12-25-online-friends.md), which built 3B and the online half of 4C (F7):
the dated lines of the 3B and bot columns are in the online design. Section 9
there waits for plan online-fog-view. The sizes and tick times measured again
are in its section 8: a snapshot of a team is 14 to 29 percent smaller than the
full one, and the tick's 99th percentile with six humans is 0.2 ms.

## 12. The package map

Sizes follow the planning scale (S, M, L). Each package is one pull request and
every row is S or M. The rows are for the recommended options: 1A with the centre
test, the events of decision 2, 3B with a whole seen enemy, 4C (F5a, F5b, F6, F9 and the bot
rows of F7), 5B, the arenas as
they are, and the rules of decision 7. The packages are filed after the owner has
merged this design, as the non-goals say.

| # | Package | Size | Blocked by |
|---|---------|------|------------|
| F1 | `sim`: `vision.ts`, an allocation-free `teamSight` over champions, projectiles and areas, with its own allocation-free port of the line-of-sight test (section 6.1) exported for F4, off outside the `round` phase and in free play, unit tests (the port gives the answer of `hasLineOfSight` on random segments and on every arena's grid, symmetry, the dead give no sight, the phase gating, the allocation test the bots' `sight.ts` has), `rules.md` vision subsection, `simulation.md` | M | this spec |
| F2 | `sim`: `redactFor` for the state and the three classes of events, including the zeroed point of a `meleeArc` whose owner is an unseen enemy, `hidden`, tests including a fuzz that no hidden champion's position, health or energy survives and a test that no `meleeArc` of an unseen owner carries its point, and the check that `step` and every committed checksum are unchanged | M | F1 |
| F3 | `client`, local path: the per-tick sight in `stepSim`, hidden enemy views, bars, projectiles, areas, impact rings and flashes, the sound gating, the debug overlay rule of decision 7, the `fog=off` address parameter and the hooks the e2e needs, the probe's `COMBAT_CODE` entry, `e2e/fog.spec.ts` with `fog.png` and its fog-on probe scene (section 8), `client.md`, `rules.md` sections 7 and 8, spec section 5 amendment, the screenshot list of `CLAUDE.md` | M | F1, F2 (#336 for the dead view is on main) |
| F4 | `client`: the ghost marker of decision 2, and the unseen-floor overlay (the 60 by 40 texture, 20 Hz), their coverage in the fog-on probe scene and a screenshot per arena | M | F3 |
| F5a | `bots`: `think(state, sight?)` and the sight-gated reads, the metamorphic test, the heap check, `bots.md` (done, #397) | M | F1 |
| F5b | `bots`: the memory of 5 s and the search, the orb contest counting a remembered enemy, the metamorphic test pressing F, the heap check of a memory, `bots.md`, the amendment of section 6 of the design spec (#409) | M | F5a |
| F6 | `balance`: the harness plays the bots with their team's sight, `--vision full`, the regenerated block, the reading of it against the block of `b6978fa`, `balance.md` sections 1, 3, 4 and 7, CLAUDE.md's `npm run balance` entry | M | F5b (and about 125 minutes of local play, or the manual workflow's two jobs, 98 minutes on the runner) |
| F7 | `protocol` and `server`: `hidden` in `SnapshotState`, `PROTOCOL_VERSION` raised by one (2, or 3 after P7), a snapshot per team, filtered batches, the bots given their sight, the redacted-checksum test, sizes and tick cost measured again, the amendment lines of section 11 | M | F2, F5b for the bots, P2 (built) |
| F8 | `client`, online path: the buffer and interpolation read `hidden` and the ghost memory, the online draw shares F3's code | M | F7, F3 and P4b of the online design (not built) |
| F9 | `client`, the local game's bots: `stepSim` fills a `teamSight` record for each team that has a bot, `bot-driver.ts` passes each bot the record of its champion's team (`think(state, inputs, sights)`, the old call keeps full vision), `fog=off` gives the driver no sight record, so the local bots keep full vision under it and the live probe's match and limits stand (section 8), a unit test that a bot of the driver ignores an unseen enemy, the heap probe still at its limits (`bot-driver.ts` is in `COMBAT_CODE`; the driver's sight path runs only in F3's fog-on scene, since the two probe specs run with `fog=off`), `client.md` | S | F3 (the record in `stepSim`) and F5b (`think(state, sight?)`, with the memory) |

Order: F1, then F2, then F3, F4, F5a and F7 in parallel, then F5b after F5a, F6 after F5b, F8
after F7 and P4b, and F9 after F3 and F5b. Until F9 lands, the bots of a local game
keep full vision. With 4A in place of 4C, F5a, F5b, F6 and F9 go and F7 has no bot rows,
which makes six packages and removes the 125-minute run. With 3A in place of
3B, F2, F7 and F8 go and F3 gains the sound and event filter, which makes seven
packages (F9 stays) and leaves the wallhack open.

## 13. What merging this approves

Merging this pull request approves the recommendations of section 2 as the design
of fog of war, and permits the packages of section 12 to be filed. It changes no
behaviour. If the owner prefers another option, the consequences above are the
list of what to change, and the pull request is the place to say so before it is
merged. The decisions that are cheapest to reverse by eye, and so are not worth
blocking on, are the centre against the body test (decision 1), the 2 s ghost
marker, the 5 s bot memory and the 0.5 m cell. The ones that are not cheap are
the place of enforcement (decision 3) and the bots (decision 4), which decide
the protocol version and a 125-minute balance run.
