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
- [ ] Failing tests first, on the loopback harness:
  - `each team's state is the redacted one`: at every snapshot of a whole match the client's rebuilt state has the checksum of `redactFor` over the state the observer saw at that tick. Not vacuous: some snapshots have a `hidden` enemy for each team, and the two teams' states differ.
  - `nothing about an unseen enemy leaves the room`: an oracle that uses only `lineOfSight` and the observer's full states reads every text sent to a team. For every champion of the other team that no living ally sees at that tick: position, velocity, aim, facing, health, energy, statuses, cooldowns, dash and cast are zero or empty, no projectile or area of the other team lies at a point no ally sees, no cast record names the champion, and no event of the tick carries the champion's id or point except the cases listed in section 5.1 of the fog design. The list of exceptions is written out in the test, one line each with its reason.
  - `the oracle finds a leak`: the same oracle over the unredacted state reports one.
  - `a bot cannot act on what its team does not see`: the bots' inputs of a match equal those of a local match driven with `updateBotSights`, and differ from one with full vision.
  - `the first snapshot after a return is redacted for that seat's team`.
- [ ] Implement. Commit.

### Task 2: Measure and write down

**Files:** `docs/superpowers/specs/2026-10-17-online-design.md` and `2026-12-07-fog-of-war-design.md` (the lines of section 11, column 3B), `docs/architecture/online.md`, `bots.md` where it says how online bots see.

- [ ] Three seeded 3v3 matches with six humans on the loopback: mean and largest snapshot per team, mean and 99th percentile of a tick, before (the review base) and after, on this computer, alone. Give the command. Write the numbers next to the old ones.
- [ ] Run lint, typecheck, `npx vitest run --project protocol --project server --project client`, `e2e/online.spec.ts`. Commit.
