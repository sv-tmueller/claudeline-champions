# Five champions implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, Native mode. `AGENTS.md` and the spec take precedence over skill defaults.

Review base: cd4d1b1e198f1d40e026eb20f22dbc0493d47a34

**Goal:** Skerrow, Brimwick, Ondrel, Ysmeer and Durnhal are playable with their realistic look, and no champion slides through a teleport offline.

**Architecture:** One profile and one test file per champion on `champion-checks.ts` of plan 1. The teleport fix is one function in `interpolate.ts` that the offline loop calls after each step.

**Spec:** `docs/superpowers/specs/2026-12-23-realistic-champions.md`, R1 to R4.

## Done means

- The five champions pass every check of `checkChampion`, the bar sweep and their browser test.
- A successful teleport is drawn at its resolved destination from its own tick on, offline, classic and realistic (R3).
- Durnhal's hammer leaves and returns on its authored ticks and is never partly scaled by a blend (R1).
- Last Bastion works both ways (R4), Reaper's Dance frees the legs at tick 30 (R4), Ysmeer's exception is named, measured and pictured (R4).

## Not now

Wrenna, the per-champion fallback tests, the benchmark, online drawing, round starts (they slide for one tick today and stay as they are), any change to a GLB or a manifest, `packages/sim`, `bots`, `data/`, `.github`.

## Review focus

- A blocked teleport, a dash, a knockback or a walk must be drawn exactly as before.
- A cast, landing, interrupt, death and round reset in any order must not leave a missing weapon or a frozen pose.

## Global constraints

- Every profile: hips `pelvis`, split `spine`, `holdGait: true`, no `held`, no `actions`.
- The profiles below, without checkpoint-only details, already pass `checkChampion` in a throwaway file of the lead's, except where a task says otherwise. A failure therefore points to a typing error first.
- As in plan 1: work test-first, commit and push after every task, pose comparison after every change to `rig.ts` or `animator.ts`, Playwright only in the worktree outside `.git` on port 5572, existing limits unchanged, failures and reruns into the ledger, stop after two failed fixes on one check.
- **Three checkpoints.** Stop after tasks 3, 5 and 6 and report: the commit, the test results, the measured numbers and the path of the pictures. Go on only when the lead says so.
- Pictures go to `/home/claude/github/claudeline-alpha-assessment/Realistic-Champions-Review/checkpoints/`, never into the repo.

### Task 1: Teleports without the slide

**Files:** `packages/client/src/interpolate.ts`, `local-start.ts`, `interpolate.test.ts`, `e2e/realistic.spec.ts` or a new spec beside it, `docs/architecture/client.md`

**Interface:** `snapTeleports(events: readonly SimEvent[], previous: Pose[]): void`. For every `teleport` event that is not `blocked` it writes the event's `toX` and `toY` into the champion's previous pose. The facing stays. `local-start.ts` calls it right after `step`. The online start does not call it. No allocation, and no raw double as an argument (issue #89).

- [ ] Failing tests first, on a real match state stepped with `step`:
  - Quillon's Skip, Skerrow's Vanishing Step and Reaper's Dance, Brimwick's Flare Step: at every `alpha` from 0 to 1 the drawn place lies between the resolved destination and the place after the tick, never on the way there.
  - A teleport that is pushed out of a body or a wall is drawn at the resolved place.
  - A blocked teleport changes nothing. A champion that walks, dashes or is knocked back in the same tick as another's teleport is interpolated as before. A knockback in the tick of one's own teleport is drawn from the destination on.
  - Two steps in one frame.
- [ ] In the browser, classic and realistic, between two ticks: the view, the health bar and the camera are at the destination. `Realistic-Roster-Review/skip-slide/skip-slide.spec.ts` (evidence folder of the last milestone) is the failing test for Quillon, start from it. With the fog on, an enemy that teleports out of sight is never drawn on the way.
- [ ] Correct the comment in `realistic.spec.ts` and the line in `docs/realistic-roster-playtest.md` that call the slide a known limit. Commit and push.

### Task 2: Skerrow

`glb: 4243702036`, `json: 1354375757`. Full body `Lunge`, `LungeEX`, `ReapersDance`, `Death`. `legsFree: { Lunge: 12, LungeEX: 12, ReapersDance: 30 }`. `fadeIn: { VanishStep: 1 }`. `flashes: ['M2', 'Q']`. Bar cues: the last 0.3 m of `bladeR`, the last 0.3 m of `bladeL`, and `handL`, which throws.

- [ ] `checkChampion`, the bar sweep, the browser test. The browser test needs Skerrow next to an enemy to fill the meter: walk to within the reach of M1. An interrupted Reaper's Dance (cut off before tick 18) shows neither the snap nor a teleport. Commit and push.

### Task 3: Brimwick

`glb: 3572648654`, `json: 2528411012`. Full body `FlareStep`, `Starshell`, `StarshellEX`, `GrandFinale`, `Death`. `legsFree: { FlareStep: 6, Starshell: 42, StarshellEX: 24, GrandFinale: 60 }`. `fadeIn: { FlareStep: 0 }`. `flashes: ['M1', 'Q', 'E', 'EX_E', 'F']`. Bar cue: the right hand as for Lumeth.

- [ ] As for Skerrow. On the frame of the Flare Step the pose is the clip's first frame and the view is at the destination. F flashes at the midpoint of both palms, not at the right one (they differ by 10.6 cm). Commit and push.
- [ ] **Checkpoint (a).** Pictures: a strip of single ticks for each of the four teleports, classic and realistic.

### Task 4: Ondrel

`glb: 2136895862`, `json: 1660640247`. Full body `ReedStep`, `DrownedGround`, `Death`. `legsFree: { ReedStep: 15, DrownedGround: 42 }`. `flashes: ['M1', 'E', 'EX_E']`. Bar cue: the right hand.

- [ ] As above. The left fist holds the harness loop (`palm_L`, `grip_L`) outside the release ranges. Commit and push.

### Task 5: Ysmeer

`glb: 1809752426`, `json: 3539349231`. Full body `Drift`, `Death`. `legsFree: { Drift: 12 }`. `flashes: ['M1', 'Q', 'E', 'EX_E']`. Bar cue: the right hand. No grip pair.

- [ ] As above. `no joint jumps` fails for `Eclipse` alone, during its fade-in from standing: `handR` turns 89.8 degrees in frame 2 against a limit of 88.3 (own largest step 73.3). This is the exception Thomas approved (R4). Name it in `options.jumps` as `{ Eclipse: 90 }` and say in the test which joint, which tick and why. No other clip gets an exception.
- [ ] Evidence for the exception in `checkpoints/ysmeer-eclipse/`: a strip of single ticks from two before the cast to ten after it, standing and running, and the joint's turn per tick as numbers, in the fade and in the clip alone. Commit and push.
- [ ] **Checkpoint (b).**

### Task 6: Durnhal

`glb: 3684641411`, `json: 3432109158`. Full body `BulwarkCharge`, `LastBastion`, `Death`. `legsFree: { BulwarkCharge: 15, LastBastion: 58 }`. `fadeIn: { AegisLine: 1 }`. `flashes: ['E', 'EX_E']`. `bar: { up: 1.6, north: 1.6 }`. Bar cues: the last 0.3 m of `hammer`, and `shield`. At the usual 1.4 m north the bar covers up to 35% of the hammer head in Breaker Throw facing north near the north edge, at 1.6 m none (the lead's sweep). The test must show both. A rule in `profile-durnhal.ts`: when he is ordered to walk after tick 30 and before tick 58 of `LastBastion`, stop the clip with the usual interrupt fade.

- [ ] Failing tests first, on top of `checkChampion`:
  - `Last Bastion plays to its end when he stands still` and `Last Bastion ends when he walks after the hit`: from every tick 31 to 57, back in the run within the fade, no joint jump. Walking from tick 58 on keeps the upper body in the clip and frees the legs. A knockback alone does not end it.
  - `the hammer leaves and returns on its ticks`, at whole ticks. Breaker Throw: scale 1 up to tick 18, hidden from 19 to 36, 1/3 and 2/3 at 37 and 38, 1 from 39 on. The EX: hidden from 19 to 40, 1/3 and 2/3 at 41 and 42, 1 from 43 on.
  - `options.hidden`: `hammer` in `BreakerThrow` from 19 to 37 and in `BreakerThrowEX` from 19 to 41, which are the ticks with a scale under one half.
  - The hammer in a throw cut off in its windup (never hidden), in the next cast from every hidden tick (hidden until the fade ends, then whole), in death from a hidden tick, after a round reset.
  - The hammer is in the hand (`palm_R`, `grip_R` within 5 mm) whenever it is drawn, outside the release ranges.
- [ ] The browser test, and one more: after a Breaker Throw the skin's `hammer` bone has the hidden scale on tick 20 and 1 on tick 39.
- [ ] Add the five profiles to the docs and to `COMBAT_CODE`. Commit and push.
- [ ] **Checkpoint (c).** Pictures: a strip of Breaker Throw from tick 16 to 42, and of Breaker Throw followed by Warhammer.

### Last step

- [ ] In the outside worktree at the final commit: lint, typecheck, unit tests, asset checks and build side by side, then Playwright alone. Report every failure and rerun as it happened. Stop after the last ledger entry and report. Leave review, `## Outcome` and cleanup to the lead.

## Outcome

Skerrow, Brimwick, Ondrel, Ysmeer and Durnhal are playable with their realistic look, and offline no champion slides through a teleport any more, classic or realistic.

| Done means | Proof |
|---|---|
| Shared checks, bar sweep and browser test for all five | `profile-*.test.ts`, `bar-sweep.test.ts` (0% covered at their anchors), `realistic-roster.spec.ts`. Launch points at most 0.7 mm off, grips 0.00 mm |
| A teleport is drawn at its resolved destination (R3) | `interpolate.test.ts` on real matches: all four teleports, pushed out of a body and a wall, blocked, others walking, dashing or knocked back in the same tick, two steps in a frame, fog. `teleport.spec.ts`: view, bar and camera, both looks. A Skip was drawn up to 176 cm off both its ends before, 0 now |
| Durnhal's hammer (R1) | `profile-durnhal.test.ts`: exact ticks, every hidden tick cut off by every cast and by death at 60 and 144 Hz, round reset. In the browser the bone reads 1, 0.001 and 1 at ticks 18, 20 and 39 |
| Last Bastion both ways, Reaper's Dance at 30 (R4) | `profile-durnhal.test.ts` (ends at a walk from ticks 31 to 57, not at a knockback), "the legs run again" |
| Ysmeer's exception (R4) | Eclipse, `handR`, third tick of the cast from standing: 89.8 degrees against 88.3. The clip alone turns the hand 73.3 and 67.1 degrees on ticks 2 and 3. Strip and numbers in the evidence directory, `checkpoints/ysmeer-eclipse/` |

**Checks** at 0aa190d: lint, typecheck, build, 5,736 unit tests (23 skipped), nine packages valid, 227 asset tests (3 skipped), 108 of 108 Playwright tests in one run without a retry, pose comparison 0 of 890,358 different. Allocation, limits unchanged: Hargrim 5,208 of 5,524 bytes, Quillon and Hargrim 9,064 of 9,368, Quillon alone 3,984 of 5,524. Only this file was added afterwards.

**Checkpoints:** the lead read the code, ran the tests and looked at the pictures after Brimwick, after Ysmeer and after Durnhal. All three were accepted without a change.

**Review** (one independent reviewer, Opus 5.6, medium effort, cd4d1b1..0aa190d): ready, no Critical or Important finding, so nothing was changed. About 20 values were broken in a copy and every one was caught. The reviewer also played Durnhal for 60,000 random ticks through the real simulation without a planted glide or a missing hammer.

**Rulings**
- The bar sweeps may take 30 s instead of 5 s, those of the older champions too, because they grow with every champion. The 25% limit, the grid and the sample floor are unchanged. An early stop at the first covered tip, tried before, was taken back.
- Brimwick's Flare Step is a hard cut in the package (`teleport` 0), so the frame that enters it is exempt from the joint limit. A test pins that frame to the clip's first pose.
- The fog case and the interrupted Reaper's Dance are unit tests on the real fog and simulation: nothing in the sandbox can make an enemy teleport or stun.
- The bar at the usual 1.4 m covers 31% of Durnhal's hammer head on the test's sample and 34 to 35% with every vertex.

**Failures on the way:** lint failed on an unused import that c94511f had already pushed (3f6f7b8 fixed it). Ondrel's browser test failed while the energy shots had won the round, so the support now fills the meter again. The rest were mistakes in new tests before their first commit.

**Left alone (Minor):** no unit test pins the one-tick fades of Vanishing Step and Aegis Line. Lowering the tick from which Last Bastion may end fails no test, because the simulation holds Durnhal until then. The browser support could fail, but never pass, wrongly if a round ends right as the meter fills.

**Not verified:** a real graphics card, browsers other than Chromium. No allocation scene plays these five, plan 4 reads them once by hand.

**Trial measurements:** one developer (Sonnet 5.6, medium effort, four stints), one reviewer (Opus 5.6, medium effort), no fix pass, no stop. Added lines: source 132, tests 952, docs 109.
