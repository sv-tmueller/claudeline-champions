# Round countdown, implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, Native mode. `AGENTS.md` and the spec take precedence over skill defaults.

Review base: 4863f8dd8674cb692d7288facab725847619404c

**Goal:** Every round starts with a 3, 2, 1, against bots and online, with the champions already standing upright at their spawns.

**Architecture:** After the round end pause the sim resets the round and goes back to the phase `warmup`, which already exists before round 1. The page readies its clips, orb and zoom when it first sees that phase, and no longer when the round starts. Both match starts call the same method for that. There is no new event and no new message.

**Spec:** `docs/superpowers/specs/2026-12-24-larger-arenas.md` (Design: Countdown, What moves to the start of the countdown, No new network message; What it costs: Tests).

## Done means

- Every round starts with 3, 2, 1 on screen, before round 1 too, against bots and online.
- From the first moment of the countdown the champions stand upright at their spawns at full health and the view is the start view. They can aim, but not move or cast.
- The round number, the round clock and the start sound change when the countdown ends, as today.
- A browser test with two players covers the countdown of a second round.
- Every recorded match that plays one round gives the same result as before.
- `npm run check` and `npm run build` pass.

## Not now

The new arenas, zoom 0.24 and the settings version (later plans), a sound for each number, a setting for the countdown, a new balance report (#356), a smoother move from the place of death to the spawn.

## Review focus

- Nothing of the last round may still show in the countdown: a fallen champion, a dash, a shot, a flash, the orb. Online this also holds after a stall, when old events arrive late.
- The recorded matches: only those that play more than one round may change, and only because of the countdown.

## Global constraints

- The countdown is `WARMUP_TICKS` (180) long, after `ROUND_END_TICKS` (180) of pause. A round decided in the step that makes the tick T has its countdown from T + 179 and starts at T + 359.
- `MatchPhase` stays `'warmup' | 'round' | 'roundEnd' | 'matchEnd'`, and `PROTOCOL_VERSION` does not change. If something needs a new event or message, stop and report.
- The frame path allocates nothing in a steady phase (heap probe of `e2e/combat.spec.ts`).
- A test that fails because rounds start later gets the new number, measured, and the old check stays as strict. Never widen a tolerance or remove a check. A failure with another cause is a finding, not a number to update.
- Vite serves nothing from inside `.git`. Run client tests, browser tests and builds in the checkout `/home/claude/github/claudeline-champions-larger-arenas` (detached, `npm ci` done): commit in the plan worktree, then `git checkout --detach <sha>` there. Use `CLAUDELINE_PORT=5611`. Other sessions use this computer: one heavy thing at a time, and repeat a test that failed under load alone before you believe it.

### Task 1: The rule

**Files:** Modify `packages/sim/src/flow.ts`, the comments on `MatchPhase` and `MatchState.round` in `state.ts`, `docs/design/rules.md`, `docs/architecture/simulation.md`, `docs/superpowers/specs/2026-10-01-claudeline-champions-design.md`. Tests in `packages/sim/test/`, then every test the rule changes.

**Interfaces:** Produces the phase `warmup` with `match.round >= 1` between rounds. `match.round` is still the last decided round there.

- [x] Commit the approved design, its picture `2026-12-24-larger-arenas.svg`, `docs/milestones/larger-arenas.md` and this plan first.
- [x] Failing tests in `flow.test.ts` or `rounds.test.ts`:
  - `the pause goes into a countdown`: decided at T; at T + 178 the phase is `roundEnd` and the dead are dead; at T + 179 it is `warmup` with `phaseTicks` 0 and the round number unchanged; every champion is alive at its spawn, with full health, empty band, no energy, cooldown, status, dash or cast; ring gone, orb untaken, no projectile, area or cast record; no event in that step.
  - `the next round starts when the countdown ends`: `roundStarted` with the next number at T + 359, and in no step before.
  - `nobody moves or casts in the countdown`: every button and a direction held for 180 ticks: positions, energy and lists unchanged, aim and facing follow.
  - `the last round has no countdown`: with the deciding win the step at T + 179 gives `matchEnded` and `matchEnd`.
  - `nothing is hidden in the countdown`: `teamSight(...).fog` is false in it and true from the round on.
- [x] Split the reset out of `startRound` as `resetRound(state, match)`. The end of the pause calls it and sets phase and clock. `startRound` still resets too, so round 1 and a dev shot fired during the countdown behave as today.
- [x] Run the projects sim, bots, protocol, server and tools. Write the list of changed tests with the cause of each into the ledger. The spec counted 34 tests in 9 files and two recorded matches. If a recorded match of one round changes, stop.
- [x] Record those matches again with the tool that made them, and update the measured ticks.
- [x] Documents: the state machine and its table, "Warmup happens once", and 1.2 (the reset comes before the countdown) in `rules.md`; `simulation.md`, Match flow; one amendment line under the state machine of the first design, dated 2026-12-26, naming the larger arenas design. Commit.

### Task 2: The page gets ready at the start of the countdown

**Files:** Modify `packages/client/src/feedback.ts`, `match-scene.ts`, `local-start.ts`, `online-start.ts`. Test in `feedback.test.ts`, `online-start.test.ts`, and a test that drives the local match (`match-setup.test.ts` or a new file on `test-page.ts`).

**Interfaces:**
- `FeedbackHandlers.roundStarted(tick: number, round: number): void`
- `CombatFeedback.standReady(state: GameState, tick: number): void`, and `MatchScene.standReady(state: GameState, tick: number): void`, which passes it on.

What `CombatFeedback.roundStarted` does today (flashes cleared, realistic champions reset, orb hidden, clips snapped, `onRoundStart` for the zoom) becomes one private method that runs once per round. A field holds the round the page is ready for. It starts at 1, since a new page stands ready for round 1.

- `standReady` runs it when the phase is `warmup`, `match.round` has reached that field, and `tick` is past the last event of the round before: `tick > state.tick - match.phaseTicks - ROUND_END_TICKS + 1`. Online the state shown can be ahead of the events still to come, and a death told afterwards would lay a champion down again.
- `roundStarted` runs it only when the page is not ready for that round yet, for a page that slept through the countdown.
- `local-start.ts` calls it after `scene.routeEvents` in every step. `online-start.ts` calls it once per frame after the released batches and before the hooks are written, with `frameRecord.state` and `frameRecord.tick`.

- [x] Failing tests:
  - `gets ready once, at the start of the countdown`: a second `standReady` and the `roundStarted` after it change nothing. A wheel step made during the countdown is therefore still there when the round starts.
  - `a page that slept through the countdown gets ready at roundStarted`.
  - `round 1 needs no reset`: the zoom chosen in the first countdown stays.
  - `waits for the events of the round before`: state in the countdown, tick before its last event: nothing happens; then the death is routed, then a later tick: the champion stands.
  - Local, a real match stepped to its second round: in the first step of the countdown every clip is `Idle`, the champion who died included, and the zoom is the start zoom.
  - Online, the scripted server over a round's end: the same on the first frame that shows the countdown. Then again with the frame loop asleep from before the last death until the middle of the countdown.
  - A page loaded online in the middle of a later countdown shows everyone standing.
- [x] Implement, run the client project, commit. Update `docs/architecture/client.md` (feedback, Camera) and the sentence on the start zoom in `rules.md`: the zoom of the settings now applies from the next countdown.

### Task 3: The number on screen

**Files:** Modify `packages/client/src/hud-views.ts`, `hud.ts`, `hud-dom.ts`, `hud.css`. Test in `hud-views.test.ts`, `hud.test.ts`, `hud-palette.test.ts` as it stands.

**Interfaces:** `RoundView.countdown: number`: in `warmup` `ceil((WARMUP_TICKS - phaseTicks) / TICK_RATE)`, so 3 at 0 to 59 ticks, 2 at 60 to 119, 1 at 120 to 179; 0 in every other phase and in free play. The element is `[data-hud="countdown"]` with `data-visible` and the number as its text.

- [x] Failing tests for the values at 0, 59, 60, 119, 120 and 179, for the other phases, and that the element is written only when the number changes.
- [x] Implement. One large digit on the HUD's dark panel, in the HUD's text colour, in the upper middle: under the timer and the ring warning, clear of the local champion in the centre and of the ability boxes at 1280x720, 1920x1080 and 2560x1080. Under the menu, the scoreboard and the result. No animation.
- [x] Commit. `client.md`: the HUD entry.

### Task 4: Browser tests

**Files:** Create `e2e/countdown.spec.ts`. Modify `e2e/online.spec.ts`, `e2e/short-match-server.ts`, and the specs that name a moment in a later round. `docs/architecture/testing.md`, the list of pictures in `AGENTS.md`.

- [x] `every round starts with 3, 2, 1` (against bots, paused clock): 3, 2, 1 before round 1. Change the zoom, run to the end of round 1. On the first frame of the countdown: `data-round` 1, the number 3, timer 1:30, zoom at the start zoom, every bar 100, every clip `Idle`, the local champion at her spawn. Hold a movement key and the mouse button through the countdown: position and `data-projectiles` stay. One wheel step in the countdown survives the round's start. Then `data-round` 2, no number, and she moves. Picture `countdown.png` at 1280x720.
- [x] Online, in the test of the hosted page that plays a match to its end: that server plays to two wins instead of one, and on both pages an observer in the page notes the canvas hooks and the number at every change. Both saw the countdown with `data-round` 1, and from its first note on the clips are `Idle`, the bars 100 and the zoom the start zoom. The digits seen fall and lie in 3 to 1; at this server's fast clock a slow frame may miss one. Raise the time limit only by what the second round costs, measured.
- [x] Show that both tests can fail: without the calls of `standReady` from task 2 they are red. Note the output in the ledger, do not commit it.
- [x] Run the whole browser suite once. Correct the specs whose moments moved, by the rule above. Commit.

After task 4 run lint, typecheck, the unit tests and the asset checks once in the checkout, and stop. The review and the final `npm run check` follow.

## Outcome

Built as planned, in four tasks. Every round starts with a 3, 2, 1, against bots and online, and from its first moment the champions stand at their spawns at full health with the start view.

The review found nothing critical or important, so no code was changed after it. It found four sentences in the documents that no longer held, which were corrected (1796ed9).

**Checks** on 1796ed9: lint, typecheck, asset checks (227 tests, 3 skipped), 6,137 unit tests (23 skipped) and the production build pass. The browser suite gave 133 passed and **1 failed**: `fog.spec.ts`, the memory probe of the live match with fog. It stopped with "found 11 window markers, expected 10", so it counted its own markers wrongly and never compared the game's figures. Repeated alone it passed three times of three, with 336 to 648 bytes against a limit of 780, and it had passed in the developer's run. This plan does not touch the probe. Why it saw an eleventh marker is not known. Afterwards only documents changed.

**Rulings**
- Two recorded matches of more than one round were recorded again: `scripted-rounds-arena01-2v2` (12,500 ticks instead of 11,700) and `scripted-orb-arena01-2v2` (4,500 instead of 4,300). The reviewer compared them with the old ones: no difference besides the added countdowns. No recorded match of one round changed.
- Bots play other matches when later rounds start later, so the measured lengths and budgets in the bot tests are new. The reviewer played 600 matches per case for the large jumps of Lumeth in 3v3: chance, except on Arena 2 in 3v3, where later rounds last about 13 percent longer, closer to the first round.
- The server of the two-player browser test runs at 1.5 times the normal speed instead of 4. A page catches up at most twice as fast, so at 4 it fell behind and the test measured that.
- `realistic.spec.ts` checks the guard pose at the start of the countdown, where the reset now happens, and again at the round's start.
- The HUD table in `rules.md` has a row for the countdown.

**Deferred**
- `countdown.spec.ts` does not notice a number that is there but invisible. One `toBeVisible()` closes that, in large-switch, which changes this file anyway.
- Two protections have no test of their own: `standReady` runs after the released batches online, and it hides the orb.
- In `docs/later.md`: bots that wait at their spawns for about 12 s, a fallen champion online after a stall of more than about 3.4 s over a round's end, and the probe's eleventh marker.
- Stale end ticks in comments and constants of `match-setup.test.ts` and `match-end.spec.ts`. They hide nothing.

**Not verified:** a person playing it, a real graphics card, a real slow network, and Arena 3 or other champions and difficulties in the reviewer's bot matches. `balance --check` still waits for #356.

**Measurements:** milestone claimed 08:58 UTC, developer 09:04 to 10:22, review 10:23 to 10:57, check and repeats 10:58 to 11:15. Interruptions 0. Agent runs 2, both at medium effort: developer Sonnet 5.6 (115 answers, 109,388 output tokens, 22,802,863 input tokens with 21,817,670 from the cache, peak input 366,971), reviewer Opus 5.6 (31 answers, 38,887 output tokens, 6,738,673 input tokens with 6,468,984 from the cache, peak input 282,848). Review findings: 4 minor, 1 fixed, 3 left. Scope changes none. Added lines: source 104, tests 732, recorded matches 146, documents 337 without this section.
