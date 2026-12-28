# Countdown snap implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, Native mode. `AGENTS.md` and the spec take precedence over skill defaults.

Review base: 6ca70d3122eb37e530509d7751e74fa16497f6cb

**Goal:** Champions and camera stand at the spawns from the first frame of every countdown, offline and online.

**Architecture:** `spawnCount` in `interpolate.ts` counts how often the sim put everyone back. Each start compares it between the two states it blends and, when it differs, takes the newer poses as the places before.

**Tech stack:** TypeScript, Vitest, three.

**Spec:** `docs/superpowers/specs/2026-12-28-countdown-snap-design.md`

## Done means

As in the spec.

## Not now

As in the spec. No change in `packages/sim`, `packages/protocol` or `packages/server`.

## Constraints

- The frame path allocates nothing: no new object, array or closure per step, pair or frame.
- In this worktree every command that starts a server or a browser runs with `CLAUDELINE_PORT=5273`: port 5173 serves Thomas's playtest from another checkout and must not be used or stopped.

## Review focus

- The first pair of a page that joins or returns mid-match, and a pair whose two snapshots are the same one, still draw.
- An enemy hidden in the older snapshot still starts where the newer one has it.

### Task 1: Offline

**Files:** `packages/client/src/interpolate.ts`, `packages/client/src/local-start.ts`; tests `interpolate.test.ts`, `local-start.test.ts` beside them.

**Produces:** `export function spawnCount(match: Pick<MatchState, 'phase' | 'round'> | undefined): number` in `interpolate.ts`. `round + 1` in the `warmup` phase, else `round`; 0 without a match.

- [x] Test `spawnCount`, "goes up once a countdown and not again as its round starts": for warmup 0, round 1, roundEnd 1, warmup 1, round 2, roundEnd 2, matchEnd 2 it is 1, 1, 1, 2, 2, 2, 2; for `undefined` it is 0.
- [x] Test in `local-start.test.ts`, "draws everyone and the camera at the spawns from the first step of the countdown", on Quarry Court: play frame by frame to the first frame of `warmup` in round 1. Before that frame at least one champion other than the human is more than 1 m from its spawn (else the test proves nothing). The human idles, so move the local champion too: hold a movement key through the fake page's input during the round, and assert that this champion was off its spawn as well. Then compare the drawn views (children of `Champions` in `page.scene`; sim y is -z) and the camera position with those of a frame late in the same countdown, to 6 decimals, once in the boundary frame (blend near 0) and once after a further loop call half a step later (blend near 0.5, no sim step). Assert the blend fraction in both, so rounding of the clock cannot turn the case into a blend of 1.
- [x] Run both, see them fail for the right reason: `npx vitest run packages/client/src/interpolate.test.ts packages/client/src/local-start.test.ts`.
- [x] In `stepSim`, read the count before `step` and compare after it; when it differs, `capturePoses(state.champions, scene.previousPoses)` before the events are routed.
- [x] Both pass. Commit `fix(client): champions and camera snap to the spawns as a countdown starts (#489)` and push.

### Task 2: Online

**Files:** `packages/client/src/online-start.ts`; test `online-start.test.ts`, in `the fog of an online match`, with its `script`, `fogged`, `show`, `poseAt`, `moveTo` and `nextRound`.

**Consumes:** `spawnCount` of task 1.

- [x] Test "draws everyone and the camera at the spawns from the first pair of the countdown": champions 0 to 3 moved off their spawns in every snapshot before tick 213, at their spawns from it on. With `show(210)` they are drawn where they were moved. With `show(213)` `poseAt` gives the spawn of each of the four at 0 and at 0.5, and the real camera stands where it stands late in the countdown.
- [x] Test "does so when a stall skips the whole countdown": a stream with no snapshot from the end of round 1 up to one in round 2; the first pair that shows round 2 gives the spawns at 0 and 0.5.
- [x] Test "still blends within the countdown": two snapshots of one countdown with another facing give the facing between them at 0.5.
- [x] The first two fail, the third passes: `npx vitest run packages/client/src/online-start.test.ts`.
- [x] In `showPair`, `before[i]` is B's champion when A hides it or when the counts of A and B differ.
- [x] All pass. Commit and push.

### Task 3: Documents

**Files:** `docs/architecture/client.md` (Loop; "What B means for the rest"), `docs/later.md`.

- [x] Loop: two or three sentences after the paragraph on teleports. Online part: one sentence. Remove the line "Larger arenas — snap player poses and camera at the countdown boundary…" from `docs/later.md`.
- [x] `npm run lint` and `npm run typecheck` pass. Commit and push.

## Outcome

Built as planned. From the first frame of every countdown, champions and camera are drawn at the spawns, offline and online, also when a stall skips the countdown.

**Tests:** each snap test failed before the fix with a champion still at its old place. The reviewer then broke the fix in a copy: with the snap off, with a camera that eases or lags behind snapped champions, and with the phase compared instead of the count. The new tests caught each one, the camera cases on the camera assertion.

**Review:** no acceptance failure, crash or loss of data, so no fixes. Two minor notes: the milestone file did not list this plan (added), and online the camera is compared only in the first drawn frame of the pair, not halfway (left alone: it reads the same drawn pose as the champion, and the offline test covers both).

**Checks** on 71feb41, a Mac with 18 cores: every part of `npm run check`, run as separate commands and partly side by side, and `npm run build` pass: lint, typecheck, 6,143 unit tests (23 skipped), 234 asset tests, asset validation and 176 browser tests. After that only this plan and the milestone file changed.

**Rulings**
- The unit test wraps the loop clock, since the page does not expose the blend fraction.
- The orchestrai plugin refuses `main` as the integration branch, so the worktree was made by hand and the pull request holds this one plan.

**Not verified:** a real network stall, allocation by a heap probe of the changed online path (by reading there is none), a player's eye on the countdown.

**Measurements:** interruptions 0. Agent runs 2, both at medium effort: developer Sonnet 5.6 (117,937 tokens, 107 s), reviewer Opus 5.6 (109,829 tokens, 125 s). Per-role input, cache and peak figures were not recorded. Scope changes none. Lines added before this outcome: source 22, tests 161, docs 103.
