# Online fog, server, implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, Native mode. `AGENTS.md` and the spec take precedence over skill defaults.

Review base: c8469390b61e155910e173df74260f98128334bd

**Goal:** A browser never receives what its team cannot see, and online bots see no more than offline bots do.

**Architecture:** After every step the room writes the sight of both teams with the sim's `teamSight`. Bots think with the record of their team. Each team's events go through `filterEventsFor` and its snapshots through `redactFor`, both already in the sim and used by nothing else yet. No new rule is written here.

**Spec:** `docs/superpowers/specs/2026-12-25-online-friends.md` (Fog), on top of `2026-12-07-fog-of-war-design.md` sections 5.1, 6.1, 11 and 12 (F7).

## Done means

- Snapshots, event batches and the first snapshot after a return hold for each team what `redactFor` and `filterEventsFor` give, and nothing else about a champion.
- Online bots think with their team's sight. A bot that stands in for a player does too.
- Message sizes and tick times are measured again and written down.

## Not now

Drawing the fog (online-fog-view). Until then the page shows an unseen enemy at the middle of the arena, so this plan and the next reach `dev` together. A new source for the owner of an expired bolt (the sim's note at `filterEventsFor`). Smaller messages (P7).

## Review focus

- No path may send the full state or an unfiltered event: the regular snapshot, the congested one that catches up, the one after a return, the last one before `matchEnd`. The counts in `matchStart` are public, like every death.
- A player who changes from human to stand-in bot and back must keep the sight of the right team.

## Global constraints

- `packages/sim` does not change, and every committed checksum stays.
- The sight is written once per step and team, never per client.
- The tick of a 3v3 with six humans stays under 3 ms at the 99th percentile on this computer, measured alone.

### Task 1: The room looks through the eyes of each team

**Files:** Modify `packages/server/src/room.ts`, and the server tests that compare a client's state with the full state.

- `MatchRun.sights: { A: TeamSight; B: TeamSight }`, written with `teamSight` when the match is created and after every step.
- `bot.think(state, run.sights[team])` for every bot, stand-ins included.
- `pending` batches: per team, `filterEventsFor(state, team, sight, state.events)`, cloned as today. A team without an event gets no batch for the tick.
- `snapshots`: `snapshotStateJson(redactFor(state, team, sight))` once per team that has a connected human. The snapshot after `reconnect` uses the same function.
- [x] Failing tests first, on the loopback harness:
  - `each team's state is the redacted one`: at every snapshot of a whole match the client's rebuilt state has the checksum of `redactFor` over the state the observer saw at that tick. Not vacuous: some snapshots have a `hidden` enemy for each team, and the two teams' states differ.
  - `nothing about an unseen enemy leaves the room`: an oracle that uses only `lineOfSight` and the observer's full states reads every text sent to a team. For every champion of the other team that no living ally sees at that tick: position, velocity, aim, facing, health, energy, statuses, cooldowns, dash and cast are zero or empty, no projectile or area of the other team lies at a point no ally sees, no cast record names the champion, and no event of the tick carries the champion's id or point except the cases listed in section 5.1 of the fog design. The list of exceptions is written out in the test, one line each with its reason.
  - `the oracle finds a leak`: the same oracle over the unredacted state reports one.
  - `a bot cannot act on what its team does not see`: the bots' inputs of a match equal those of a local match driven with `updateBotSights`, and differ from one with full vision.
  - `the first snapshot after a return is redacted for that seat's team`.
- [x] Implement. Commit.

### Task 2: Measure and write down

**Files:** `docs/superpowers/specs/2026-10-17-online-design.md` and `2026-12-07-fog-of-war-design.md` (the lines of section 11, column 3B), `docs/architecture/online.md`, `bots.md` where it says how online bots see.

- [x] Three seeded 3v3 matches with six humans on the loopback: mean and largest snapshot per team, mean and 99th percentile of a tick, before (the review base) and after, on this computer, alone. Give the command. Write the numbers next to the old ones.
- [x] Run lint, typecheck, `npx vitest run --project protocol --project server --project client`, `e2e/online.spec.ts`. Commit.

## Outcome

Built as planned, in two tasks. The room sends each team only what it may see, and every online bot, stand-ins included, thinks with its team's sight.

The review found no leak, no crash and no data loss, so nothing was changed after it. The reviewer wrote a second check with rules of their own and compared 32,513 snapshots and 54,628 events, each checked for one player, from five matches with returns, congestion and stand-in bots in the mix: no deviation. Twelve faults put in on purpose were all found by that check, ten of them by the committed test.

**Checks** on ef18fd4: every part of `npm run check` and the production build pass, with 5,843 unit tests (23 skipped), 225 asset tests (3 skipped) and 105 Playwright tests without a retry. Afterwards only this file changed.

**Measured** on three 3v3 matches with six scripted humans, the same matches before and after, on this computer alone:

| | Update to a player, mean | Largest | Tick, mean | Tick, 99th percentile |
| --- | ---: | ---: | ---: | ---: |
| Before | 3,248 to 3,462 bytes | 8,231 bytes | 0.024 to 0.030 ms | 0.128 ms |
| After | 2,474 to 2,807 bytes | 5,842 bytes | 0.041 to 0.050 ms | 0.202 ms |

So the fog costs about 0.02 ms per tick and saves about a fifth of the traffic. The limit was 3 ms. The largest single tick after the change took 3.6 ms.

**Rulings**
- The server tests may not import the client, so the comparison of the bots uses `teamSight` directly and not the client's `updateBotSights`.
- The list of what a team may still learn about an unseen enemy has two entries that section 5.1 of the fog design does not name word for word. The reviewer confirmed that the approved design covers both. A shield that absorbs a hit names the attacker, as damage does. An enemy area is sent to a team when one of them stands in it, even if its centre is unseen.
- The measuring script steers its humans by the server's whole state, so that both runs play the same matches.
- In the browser test for two players the host now walks into the open before the guest's page is read.

**Deferred**
- The committed leak test does not notice two faults in `packages/sim/src/redact.ts` that the tests of the sim do notice: the point of an unseen melee swing, and the end of an unseen area. A check of `areaId` in `auditEvents` would close half of that.
- `redactFor` also filters the events of the state, which the snapshot then leaves out. A little wasted work, far below the limit.

**Not verified:** a second computer, a real network, and message sizes and tick times with bots (only six humans were measured). Until online-fog-view the page shows an unseen enemy at the middle of the arena.

**Measurements:** plan started 18:01 UTC, developer 18:01 to 18:13, review 18:14 to 18:26, check done 18:36. Interruptions 0. Agent runs 2: developer Sonnet 5.6 (26 answers, 52,833 output tokens, 5,062,801 input tokens with 4,816,130 from the cache, peak input 259,838), reviewer Opus 5.6 (12 answers, 18,375 output tokens, 1,382,376 input tokens with 1,233,311 from the cache, peak input 149,041), both at medium effort. Review findings: 1 minor, a gap in a test, deferred. Scope changes none. Added lines: source 53, tests 474, documents 194 without this section.
