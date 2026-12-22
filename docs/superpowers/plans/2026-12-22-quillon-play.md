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
