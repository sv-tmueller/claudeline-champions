# Quillon play implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, Native mode. `AGENTS.md` and the spec take precedence over skill defaults.

Review base: 1ca3a2f4a3c4432175e594279a578942e5f8998d

**Goal:** `?graphics=realistic` shows Hargrim and Quillon in offline matches, and the setting survives the select and result screens.

**Architecture:** Quillon is one profile file on the shared player of plan 2. The graphics choice is part of `Launch`, so every link that already carries the setup carries it too.

**Spec:** `docs/superpowers/specs/2026-12-22-realistic-roster.md`. Brief: `/home/claude/github/claudeline-alpha-assessment/Realistic-Roster-Review/BRIEF.md`, sections 3, 4, 6 and 8.

## Done means

- `/?graphics=realistic` opens the select. Start, a rematch, the menu and the result links all keep the setting. `&teamsize=3` and the other launch keys work with it.
- Every finished realistic champion in the match is realistic, the others are classic. Without the parameter nothing changes, and no realistic file is downloaded.
- `?hargrim=realistic` works as before: Hargrim only, no select, links without the setting.
- Quillon plays all 16 clips. Each of the nine casts reaches its launch pose on the kit's tick.
- The left palm stays within 5 mm of its grip outside the release ranges, in every clip and every blend.
- Skip moves nothing by itself. The simulation places the champion.
- One broken asset costs only that champion the realistic look.

## Not now

Health bars, launch flashes, online matches, realistic by default, quality settings, the other seven champions, kit or simulation changes, edits to either export.

## Review focus

- A missing, slow or broken Quillon file must not delay or block Hargrim or the match beyond the load itself.
- A cast, hit, interrupt, death or round reset arriving in any order must not leave a wrong or frozen pose.

## Global constraints

- Hargrim's pose fixture and the exact comparison of plan 2 stay green.
- No object, array, closure or string per frame. `REALISTIC_ALLOCATION_LIMIT_BYTES` must hold with Quillon too.
- Online stays classic: `profilesFor` returns nothing when `online` is true.

### Task 1: Quillon's profile

**Files:** Create `packages/client/src/realistic/profile-quillon.ts` and its test. Modify `profile.ts`, `animator.ts`, `roster.ts`.

- `QUILLON`: `glb: 1956979071`, `json: 3851520348`, hips `pelvis`, split `spine`, full body `SnareOrb`, `Lance`, `LanceFast`, `Sunspear`, `Death`. No `actions`, because the manifest has them. No rule. `constrain` is `handOnShaft` with the joints Hargrim uses, which the export shares.
- `RealisticProfile.legsFree?: Readonly<Record<string, number>>`: clip name to tick. From that tick a full-body clip is treated like an upper-body one in `compose` and `stop`. Quillon: `SnareOrb: 24`, `Lance: 36`, `LanceFast: 18`, `Sunspear: 48`. Hargrim has none, and the code path must not change his numbers.

- [ ] Failing tests first, on the real export read from `assets/realistic/quillon` with `test-asset.ts`:
  - `each cast plays its clip`: all nine, EX included, through `RealisticMotion.cast`. `legsFree` equals `events.fire` for each entry, and `events.fire` equals the kit's windup.
  - `the launch anchor is where the manifest says at the fire tick`: standing, facing 0, each clip with a `launch` block, within 1 cm of `position_model_space`.
  - `the left palm holds the rod`: every clip standing and running in eight directions, in steps of 1/60 s, with interrupts at five points of each cast. Palm to `grip_L` at most 5 mm outside the free ranges.
  - `no joint jumps`: over the same runs, no joint turns more than the largest step of the clip itself plus 15 degrees between two frames, range borders and cast ends included. If a real clip needs another margin, record the measured figure and why.
  - `the legs run again after a locked cast`: moving from the fire tick, the thighs match the run pose within 1 degree 8 ticks later, while the spine still follows the cast.
  - `Skip leaves the root alone`: `root` keeps its rest position in every frame.
  - `a hit does not replace a cast`, `an interrupt returns to guard or run`, `death holds its last pose`, `a round reset clears a cast in progress`.
  - Guards that plan 2's review found untested, for the shared code: a dead champion ignores a cast and an interrupt; a late tick does not move the clock back; `roundStarted` resets every realistic champion; stopping a moving champion's full-body clip fades the legs from the frozen pose.
  - Append to the end of the pose script what it does not reach: a landing and a plain Dash while moving, a full-body stop while moving, Death while moving and over a Dash. Add at most 8 marks, recorded from the a51a01d sampler. The 40 existing marks stay byte-identical, and the fixture stays under 100 KB.
- [ ] Implement. `fullBody.has(action)` is asked in `compose` and in `stop`: both must use one helper that knows `legsFree`. Run the pose fixture and `node /home/claude/github/claudeline-alpha-assessment/Realistic-Roster-Review/pose-proof/compare.mjs <this worktree>` again, which must report 0 different. Commit and push.

### Task 2: The graphics setting

**Files:** `launch.ts`, `select-dom.ts`, `result-dom.ts`, `menu-dom.ts` if needed, `main.ts`, `realistic/roster.ts` and their tests.

- `Launch.graphics?: 'realistic'`, set by `parseLaunch` only for the exact value `realistic`, absent otherwise.
- `relaunch(champion, difficulty, arena, teamSize, graphics?)` appends `graphics=realistic` last when it is set. Without it the string is byte-identical to today's.
- `buildSelect`, `teamEntries`, `difficultyEntries` and the other entry builders pass it on. `runSelect` starts from the address's `graphics`, not from an empty query.
- `graphics` is not a launch key, so `opensSelect('?graphics=realistic', [])` is true.
- `profilesFor`: `graphics=realistic` gives every profile whose champion is in the match. `hargrim=realistic` gives Hargrim's and stays the only parameter of its kind: today's code would also accept `quillon=realistic`, which no document promises, so it goes. Both together give the union.

- [ ] Failing tests first: the rules above; every link of the select, the menu and the result panel with and without the setting; unknown values such as `graphics=Realistic` and an empty one stay classic; online returns no profile.
- [ ] Implement. Commit and push.

### Task 3: In the browser

**Files:** Create `e2e/realistic.spec.ts`. Modify `docs/architecture/client.md`, `docs/architecture/assets.md`.

- [ ] Write the spec, following `e2e/hargrim.spec.ts`:
  - From `/?graphics=realistic`: choose Quillon and 3v3 on the select, start, and read `data-realistic`. The address still has the setting. Move, then cast each slot and check that the match goes on without a console error.
  - A 3v3 with both champions: each asset is requested once, and duplicates have their own skeletons.
  - Quillon's GLB malformed: Quillon is classic, Hargrim realistic, and the match starts. The same with Hargrim's manifest missing (404). The same with both broken: all classic.
  - The default address downloads nothing under `/realistic/`.
- [ ] Add `profile-quillon` to `COMBAT_CODE` and to its test. Run the realistic probe scene with Quillon too (`/?scene=sandbox&champion=quillon&graphics=realistic`), M1 held and walking. The limit stays the same. If Quillon reads higher, find out why before touching the limit.
- [ ] In `assets.md`, replace the last sentence of the import guide with the profile step: compute the two fingerprints from the reviewed files, write the profile, add it to `REALISTIC_PROFILES`, run the listed tests. In `client.md`, add the setting. Commit and push.

## Outcome

`/?graphics=realistic` shows Hargrim and Quillon in offline matches, and the select, the menu and the result links keep the setting. Quillon is one profile file on the shared player and plays all 16 clips. Without the parameter nothing changes.

**Measured on the real export**
- All nine casts reach their clip and release on the kit's tick. The launch anchor is within 0.8 mm of the manifest.
- The left palm stays within 0.03 mm of its grip outside the release ranges, in every clip, eight directions and every interrupt tick.
- In whole clips and interrupts no joint turns more in a tick than the clip's own largest step plus 15 degrees. A cast that follows a cast can exceed that: Lance at tick 41, then Skip, turns the hand 131 degrees, and Skip's own largest step is 83.
- 8 ticks after a locked cast releases, the thighs are within 1 degree of the run pose while the spine stays on the cast.
- Hargrim: 890,358 numbers compared with the a51a01d sampler, 0 different.

**Allocation**, bytes per 30-frame window: Hargrim alone 4,944 to 5,424 in the last five attempts, Quillon alone 3,696 to 4,272 in three (with a temporary edit), both together 8,528 to 9,268. The one-champion limit is 5,524 and the new limit for two is 9,368, each 100 above the largest clean reading.

**Checks** on fa0519e, in a clean worktree outside `.git`: lint, typecheck, 5,567 unit tests (23 skipped), both asset validators, 224 asset tests (3 skipped), 88 Playwright tests without a retry and the production build all pass. The parts of `npm run check` ran side by side, Playwright alone at the end.

**Fixed after the build**
- When a cast was cut off by an interrupt, or by the next cast after the release, the rod twirled through up to 357 degrees more than the direct way. It happened every time Rod Bolt followed Lance within 15 ticks of the release. A profile can now name a held weapon, which is blended in model space. The largest excess is now 32 degrees, which is Hush Ward's own gesture. `a cut-off cast does not twirl the rod` and `no joint jumps` fail without it.
- A full check on 104305c failed one of 88 browser tests. It allowed five seconds for one second of match time, and the machine was busy. Traced under load, the match ran at about 12 ticks a second without stopping or an error. The wait now allows 60 seconds, and the test passes under the same load.

**Rulings**
- This plan said the allocation limit stays the same. The sandbox scene with Quillon draws two realistic champions, so it has its own limit. The one-champion limit rose from 5,476 to 5,524 by the existing rule, after a clean attempt read 52 below it.
- `hargrim=realistic` stays the only parameter of its kind. `quillon=realistic` is ignored.
- Legs are handed over across the usual 8-tick move fade.
- Skip and Hush Ward launch at tick 0. Their anchors are measured on the clip's first frame, because the drawn pose still fades in from guard.
- The joint step test holds a champion still during a locked windup, as the simulation does.

**Review.** One separate Claude reviewer on the session model passed d2d3410 without a required fix, and then 104305c with the fix for the rod. They measured up to 358 degrees without it and 34 with it. fa0519e changes only the wait in the browser test and a comment. This is not the independent review. That is Astra's, on the whole milestone.

**Deferred to plan 5**
- A browser test that casts both EX and a Sunspear with a full meter.
- A committed allocation test for Quillon alone.

**Deferred**
- The left hand moves up to 22 cm in the first tick when Snare Orb or Hush Ward is cut off, because it has to return to the rod.
- At release the projectile covers part of the rod, because it keeps its simulated position. Plan 4 adds a flash at the tip.
- The joint step test is weak for clips with a large step of their own, such as Death.

**Not verified:** how the transitions look on a real graphics card in motion.

**Measurements:** one Sonnet 5.6 developer at medium effort (255,282 tokens, 77 tool calls, 52 minutes), one Claude Opus 5.6 reviewer at medium effort (reported as 168,773 and 192,277 tokens, 31 tool calls, 13 minutes in two passes). The lead wrote the fix. No interruption by Thomas. Added and removed lines without this plan: source 106 and 24, tests 731 and 19, docs 41 and 11.
