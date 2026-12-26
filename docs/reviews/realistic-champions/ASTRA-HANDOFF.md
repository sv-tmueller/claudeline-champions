# Astra review handoff: Nine Realistic Champions

> **Update of 2026-12-25: merged into `dev`, and your review is still owed.**
> You had no usage left, so Claude Fable 5.2 did a pre-review, and Thomas decided to merge on it and to have you re-review later. Nothing went to `main`.
>
> - **Merge:** `74036a9`, parents `7f21d2c` (`dev` with the online milestone) and `3994f39` (this milestone). `dev` after it: `5889319`. The range in section 5 is unchanged and still the one to review.
> - **The one conflict** was in `routeEvents` of `packages/client/src/match-scene.ts`, where the teleport fix is wired. Offline passes the previous poses on, online must not. See `git show 74036a9`.
> - **Checks on the merged result:** lint, typecheck, production build and asset checks pass, 6,118 unit tests pass (23 skipped), and all 133 browser tests pass in one run without a retry. `e2e/teleport.spec.ts` ran first: 0.00 cm for both looks.
> - **Pre-review:** `FABLE-PRE-REVIEW.md` in this directory, probes in `fable-pre-review/`. Section 6 there says where to look first, and so does `docs/milestones/realistic-champions.md` in the repository.
> - **Two statements below are corrected by it.** Longbow shows no arrow after any chained shot, 85 of 383 in bot matches, not only after Barbed Arrow (sections 8 and 13). The feet of all nine dip below the floor, and Durnhal's by up to 11.0 cm, not 8 (section 13). The lead repeated the floor measure for Durnhal, Wrenna and Hargrim and got the same figures.
>
> Everything below is the handoff as written on 2026-12-24, before the merge, except section 16.

Written by the lead (Claude Opus 5.6) for an independent review in a separate session. **The independent review has not happened yet.** Each plan was read by a separate Claude reviewer on the same model as the lead. That is the workflow's own gate and does not replace your review.

The milestone is not merged into `dev`, nothing goes to `main`, and nothing is released. PR #488 was merged into `dev` first, as Thomas approved, with its head at d9b4d4c and all required checks green.

## 1. Milestone and plans

Milestone `realistic-champions`, four plans in this order.

| Plan | What it delivers | Reviewed commit | Plan tip | Merge into the milestone branch |
|---|---|---|---|---|
| `champion-base` | The seven packages with the repaired manifests, the shared additions, the test table, Lumeth | 4ad1c01, fixes to f3add58 | 2d8988f | cd4d1b1 |
| `five-champions` | The teleport fix, Skerrow, Brimwick, Ondrel, Ysmeer, Durnhal | 0aa190d | 4ffe5ae | 56ae3b5 |
| `wrenna` | Wrenna: fingers on the string and arrow on its rest after blending | 0119670 | 8c2f156 | ea3aef7 |
| `nine-proof` | Fallback for all nine, the benchmark, measurements, pictures, known limits | 856f7c3, fixes to 8b2639f | aedeb44 | 3994f39 |

The fixes after the reviews of plans 1 and 4 were made and tested by the lead. No reviewer has read them again, as the workflow asks for one pass. They are 95efabe and f3add58 in plan 1, and 8b2639f in plan 4.

## 2. Locations

- Repository: `/home/claude/github/claudeline-champions` (its checkout stays on `dev`)
- Code to review: `/home/claude/github/claudeline-champions/.git/orchestrai/milestones/realistic-champions/worktree`
- Plan worktrees: the folders `plan-<name>` next to it
- Clean worktree for running things: `/home/claude/github/claudeline-champions-run`, detached at the end commit, dependencies installed
- Evidence: `/home/claude/github/claudeline-alpha-assessment/Realistic-Champions-Review/`

Vite does not serve from worktrees inside `.git`. Run the game, Playwright and `npm run check` in the clean worktree. Vite's settings are unchanged.

## 3. Commits

- Start: `6f6a926029eff36226b0988c2d4cde24842d275f` (`dev`, the merge of PR #488)
- End: `3994f39e5c89a0d1a8308a0cf98437906b522de9` (`milestone/realistic-champions`)

## 4. Branches

| Branch | Commit | GitHub |
|---|---|---|
| `milestone/realistic-champions` | 3994f39 | local only |
| `design/realistic-champions` | 7e65911 | local only |
| `plan/realistic-champions/champion-base` | 2d8988f | pushed, same commit |
| `plan/realistic-champions/five-champions` | 4ffe5ae | pushed, same commit |
| `plan/realistic-champions/wrenna` | 8c2f156 | pushed, same commit |
| `plan/realistic-champions/nine-proof` | aedeb44 | pushed, same commit |

`dev` is at 6f6a926, here and on GitHub, and GitHub's `main` is at bb597ee, where it was. There is no pull request for this milestone. The last plan branch contains the three before it, so all code is on GitHub. Only the last merge commit and the design branch are local.

## 5. Review range and how to try it

```
cd /home/claude/github/claudeline-champions/.git/orchestrai/milestones/realistic-champions/worktree
git diff 6f6a926029eff36226b0988c2d4cde24842d275f..3994f39e5c89a0d1a8308a0cf98437906b522de9
```

61 commits, 81 files changed, 14,409 insertions(+), 541 deletions(-). 9,016 of the added lines are the seven manifests.

To try it, in the clean worktree: `CLAUDELINE_PORT=5572 npm run dev`, then open

- `http://127.0.0.1:5572/?graphics=realistic` to pick any of the nine
- `http://127.0.0.1:5572/?scene=sandbox&champion=wrenna&graphics=realistic&fog=off` to try one champion's casts (any of `hargrim`, `quillon`, `lumeth`, `skerrow`, `ondrel`, `brimwick`, `durnhal`, `wrenna`, `ysmeer`)
- `http://127.0.0.1:5572/` for the classic game, still the default

**On Thomas's Mac (M5 Pro).** The plan branch on GitHub has the same code as the milestone branch:

```
git fetch origin
git switch --detach origin/plan/realistic-champions/nine-proof
npm ci
npx playwright install chromium
npm run build
npm run bench:realistic -- --headed --out test-results/benchmark
```

It writes `benchmark.md` and `benchmark.json` into `test-results/benchmark`. A window opens for each run and should stay in front. `--only wrenna` runs one setup and `--frames <n>` fewer frames. If something is wrong with a run, it stops with the reason and writes nothing.

## 6. Design and acceptance

Thomas approved the design on 2026-12-23, with your six changes: `docs/superpowers/specs/2026-12-23-realistic-champions.md`. File names below without a folder are in `packages/client/src/` or its `realistic/` folder. `docs/architecture/testing.md` has the full coverage table.

| Acceptance point | Where it is shown |
|---|---|
| All nine can be picked and played offline, classic is the default, online stays classic | `e2e/realistic-roster.spec.ts` "each of the nine, picked in the select, ...", `roster.test.ts`, `e2e/realistic.spec.ts` "the default address downloads nothing realistic" |
| A missing, broken or stalled export costs only that champion its look | `realistic-roster.spec.ts`: one fallback test for each of the nine, one and two stalled downloads among four exports; `load.test.ts` |
| Every cast and EX of the seven plays its own clip and releases on its kit tick | the shared checks in `champion-checks.ts`, run by each `profile-<id>.test.ts`; a browser test per champion |
| Landing on time and early, interrupt, death and round reset for the seven | the same shared checks |
| Hargrim and Quillon are unchanged | `pose-fixture.test.ts`, `profile-quillon.test.ts` and `e2e/hargrim.spec.ts` unedited; 890,358 numbers of Hargrim's poses compared with the code before, 0 different |
| Nothing changes in `packages/sim`, `bots`, `protocol`, `server`, `data/`, `.github` | the range is empty for these paths |
| Picture sheets and the comparison of nine | section 12 |

| Your change | What holds | Test |
|---|---|---|
| **R1** weapon visibility | Hammer and arrow leave and return on the authored ticks. Every hidden tick is cut off by every cast and by death, at 60 and 144 Hz, and by a round reset. No blend scales a weapon | `profile-durnhal.test.ts`, `profile-wrenna.test.ts`, `animator.test.ts`, two browser tests |
| **R2** launch points | `midpoint_of` when present, else `anchor`, from the final blended pose. All 25 casts of the seven that fire flash there, at most 0.7 mm off, and no other cast flashes. Missing joints are refused by the validator and the loader | shared checks, `launch-flash.test.ts`, `load.test.ts`, `test_launch_and_free_ticks` in `tools/blender` |
| **R3** teleports | Offline, classic and realistic, drawn at the resolved destination from the teleport's own tick on. Quillon, both of Skerrow's, Brimwick. Blocked teleports, walking, dashes, knockback, bars and fog as before. Online drawing is untouched | `interpolate.test.ts`, `e2e/teleport.spec.ts` |
| **R4** exceptions | Skerrow's legs are free at tick 30. Ysmeer's Eclipse is a named exception: 89.8 degrees in one tick against 88.3, its own limit is 90. Wrenna's fingers: 0.001 mm at most over 26,121 held frames, against 5 mm. Last Bastion both ways. The bar sweep for all nine at full resolution, 25% | `profile-*.test.ts`, `string-hand.test.ts`, `bar-sweep.test.ts` |
| **R5** performance | Measured here, script for the Mac ready, stalled download tested | section 11 |
| **R6** allocation | All limits unchanged. Failed runs and reruns are in the plans' Outcomes and in section 10 | `e2e/realistic-probe.spec.ts` |

## 7. What was built

- **Seven champions,** each one profile file on the shared player of Hargrim and Quillon. The GLBs are the ones from the Source archives and the manifests the repaired files next to them, both pinned by the SHA256 values in your `repaired-validation-d9b4d4c.log`. No script from an archive was run.
- **Shared additions:** launch from the midpoint of two joints, a fade length per clip, weapons that are drawn whole or not at all, a place for the bar and an angle for the hips per champion, any champion in the developer sandbox.
- **Wrenna's string hand** (`string-hand.ts`): after every blend her arm is solved so that the fingers are on the string and the arrow is on its rest.
- **Teleports:** offline, a teleport is no longer drawn as a slide. This changes classic matches too, as approved.
- **Benchmark:** `npm run bench:realistic`.

## 8. Decisions worth questioning

The spec's last section, "Lead's calls", holds decisions the lead made. They are not Thomas's words. These matter most:

1. **A hidden weapon stays hidden until a fade ends.** So Wrenna's Longbow, cast at the first possible tick after Barbed Arrow, shows no arrow at all, and in chained casts the arrow can be hidden for 40 ticks. Durnhal's package asks for the hammer to grow back in the fade. R1 was read as overruling that.
2. **The shared player changed for Hargrim and Quillon in rare frames.** A fade between poses half a turn apart now keeps the side it started on (983c243). That changes 23 of 48,000 random frames of Quillon and 14 of Hargrim, none in the recorded poses.
3. **The limit for joint steps was split.** The old limit still covers every run it covered. A cast cut off by the next one, and a reversed walk, are judged by a limit for each joint: its own largest step, 15 degrees and the speed of the fade.
4. **Hips:** the packages ask for a limit of 53 degrees while a gait fades out. The player keeps the turn it had instead (`holdGait`), because the limit alone still let the hips jump 103 degrees. The turn stays within 53 degrees.
5. **Legs follow movement again after a locked cast releases,** although the packages keep them planted. The simulation lets the champion walk from there on, so planted legs would glide.
6. **Durnhal's bar is 1.6 m north of him,** the other eight at 1.4 m. At 1.4 m it covers up to 35% of his hammer head.
7. **Classic code was changed in three places for speed,** without a change in what is drawn: `champion-anim.ts` (a cost Wrenna already had in classic matches), the player's own arrays, and the class for a pose in `interpolate.ts`. The reasons are in the Outcomes of plans 3 and 4.
8. **The bar sweeps may take 30 seconds instead of 5.** Grid and 25% limit are as you asked.
9. **Every new export needs its fingerprint in the code,** as in the last milestone.

## 9. Files

The full list is `git diff --stat` over the range. Grouped:

- **New client code:** in `packages/client/src/realistic/` the seven `profile-<id>.ts` and `string-hand.ts`
- **Changed client code:** the shared player (`animator`, `motion`, `rig`, `load`, `profile`, `roster`), `interpolate.ts`, `champion-anim.ts`, `launch-flash.ts` and the files that connect them to the match
- **Assets:** a GLB and a manifest for each of the seven in `assets/realistic/`
- **Tools:** `tools/realistic-benchmark.mjs`, `tools/blender/validate_realistic.py`, one script line in `package.json`, `eslint.config.js` and `tsconfig.tools.json` for the new tool
- **Tests:** next to the code, plus `champion-checks.ts` and `e2e/` (`realistic-roster`, `realistic-support`, `realistic-probe`, `teleport`)
- **Docs:** `docs/realistic-champions-playtest.md`, `docs/architecture/`, the milestone, the design and four plans

## 10. Tests

Full check on `8b2639f` in the clean worktree. After it only the Outcome of plan 4 and the figures on the playtest page changed, and the plan was merged.

| Part | Result |
|---|---|
| Lint, typecheck | pass |
| Unit tests | 5,781 pass, 23 skipped |
| Asset validators | pass, all nine realistic packages |
| Asset tests | 227 run, 3 of them skipped because they need Blender |
| Playwright, the full suite twice | 125 of 125 and 125 of 125, no retry |
| Production build | pass |
| Hargrim's poses against his original player | 0 of 890,358 values different |

The parts were started side by side and not through the one `npm run check` command, with Playwright alone at the end. The build is not part of that command.

To repeat it:

```
cd /home/claude/github/claudeline-champions-run
npm run lint && npm run typecheck && npm run test && npm run assets:validate && npm run assets:test
npm run build
CLAUDELINE_PORT=5572 npm run e2e
npm run bench:realistic -- --out /tmp/benchmark
node /home/claude/github/claudeline-alpha-assessment/Realistic-Roster-Review/pose-proof/compare.mjs /home/claude/github/claudeline-champions-run
```

Run Playwright and the benchmark alone, because other work on the machine changes what they measure. For the pictures, start `CLAUDELINE_PORT=5572 npm run dev` and run `node capture.cjs http://127.0.0.1:5572 <output directory> /home/claude/github/claudeline-champions-run` from the evidence directory. Use a new output directory, so that the pictures here stay as they are.

**Full checks that failed on the way (R6)**

| Where | What failed | Alone, or after the fix |
|---|---|---|
| Plan 1, 95efabe | 3 of 99 browser tests, all allocation scenes. Two were a wrong assumption in the test itself. One was real: Quillon and Hargrim, 9,480 of 9,368 bytes | f3add58: 99 of 99 |
| Plan 3, 093a412 | 1 of 111: Quillon and Hargrim, 9,424 of 9,368 bytes. Cause: whole numbers and fractions mixed in the player's arrays | 0119670: 111 of 111, and 7,152 to 7,488 in 5 runs |
| Plan 3, before the check | Wrenna's own scene, 10,896 to 11,760 of 5,524 bytes in 6 runs. The developer stopped by the repository's rule after one failed fix | Four causes found by the lead, 3,888 to 4,320 in 7 runs |
| Plan 4, readings by hand | Ysmeer, 6,312 to 6,720 of 5,524 bytes in every run. No test covered her | One cause, fixed, a scene of her own: 3,072 to 3,624 in 8 runs |

**One correction.** The Outcome of plan 2 reports the memory readings as passing. That was a lucky run: read again, Hargrim's scene was over its limit in 1 of 4 runs there. Plan 3 fixed the cause.

## 11. Performance

Offline 3v3 on arena01 against normal bots, 1280 by 720, the player standing still. 240 frames from tick 360, three runs per setup in rotating order, on `8b2639f`, headless. A range is the lowest and highest of the three.

| | Classic | Realistic, default line-up | Four exports, Brimwick | Four exports, Wrenna |
|---|---|---|---|---|
| Cold start to the round, s | 3.3 | 6.4 to 7.3 | 6.3 to 6.7 | 6.3 to 6.5 |
| Warm start to the round, s | 3.3 | 6.8 to 7.1 | 6.5 to 6.7 | 6.0 to 6.5 |
| Downloaded, cold, bytes | 491,304 | 12,783,962 | 17,142,555 | 16,541,232 |
| Downloaded, warm, bytes | 995 | 1,376 | 1,630 | 1,630 |
| Frame interval, median, ms | 50 to 67 | 233 to 250 | 200 to 233 | 217 to 233 |
| Frame interval, p95, ms | 50 to 67 | 267 to 283 | 233 to 250 | 250 to 267 |
| Script in a frame, median, ms | 1.2 to 1.3 | 1.9 to 2.0 | 1.9 to 2.1 | 2.1 to 2.2 |
| Script in a frame, p95, ms | 2.0 to 2.3 | 3.3 to 3.9 | 3.5 to 3.8 | 3.6 to 3.9 |
| Draw calls per frame | 49 to 50 | 44 | 44 | 47 |
| Triangles per frame | 5,258 | 222,110 | 215,163 | 212,839 |
| Geometries, textures | 28 to 29, 14 | 27, 18 | 28, 21 | 28, 21 |
| The same after leaving | 28 to 29, 14 | 24, 3 | 24, 3 | 24, 3 |

**This is software rendering** (Chromium 153 with SwiftShader) on a shared machine with 6 cores at a load of 5 to 6. It compares the setups with each other and says nothing about a real graphics card. A run with the frame limit off and a run in a visible browser on a virtual display gave similar numbers. All reports are in the evidence directory.

What is left after leaving is the arena, the bars and the effects, which go with the page. The champions' own geometries, textures and skeletons are released once each, and a test counts them. Classic releases nothing by itself, as before.

**Allocation,** bytes of combat code per window of 30 frames, second-lowest of four windows. Limits unchanged:

| Scene | Lead at bafed8b, 3 runs | Reviewer at 856f7c3, 3 runs | Both full checks at 8b2639f | Limit |
|---|---|---|---|---|
| Hargrim | 5,040 to 5,280 | 4,944 to 5,208 | 5,184 and **5,424** | 5,524 |
| Quillon and Hargrim | 7,176 to 7,680 | 7,104 to 7,584 | 7,368 and 7,176 | 9,368 |
| Quillon alone | 4,128 to 4,224 | 3,840 to 4,056 | 3,720 and 3,864 | 5,524 |
| Wrenna alone | 3,936 to 4,200 | 4,080 to 4,320 | 4,416 and 3,960 | 5,524 |
| Ysmeer alone | 3,288 to 3,624 | 3,156 to 3,552 | 3,072 and 3,432 | 5,524 |

The other five were read by hand and have no test: 3,408 to 4,296 bytes, three runs each. `measurements/allocation.md` has every reading.

## 12. Evidence

Everything is in the evidence directory. It is not in Git.

- `nine-comparison.png`: all nine from the same spot, at the same scale, light, camera and facing. Realistic above, classic below, in guard and on the release tick of M1
- `sheet-<id>.png`, nine: guard, run, every cast and EX on its release tick, landing, interrupt, death
- `match-<setup>-<view>.png`, eight: the four setups of the benchmark, follow view and whole arena
- `exception-*`: Durnhal's hammer (3), Ysmeer's Eclipse tick by tick with its numbers, Wrenna's string, her shot without an arrow, her floor dip, and the four teleports
- `frames.json`: what the game reported for each picture
- `measurements/`: `benchmark.md` and `.json`, `allocation.md` with every reading. `benchmark-headed.*` is the run in a visible browser, `benchmark-5232cfc.*` an earlier one
- `checkpoints/`: pictures from plans 2 and 3
- `capture.cjs`: made the pictures, on 9bbf605. Client code changed once after that, the class for a pose (bafed8b), and it changes no value

**How to read the pictures**

- The sheets and the comparison leave projectiles out, because they would cover the hands at the release. The launch flashes stay, and some still cover a hand or a weapon tip.
- The interrupt and death cells come from a game that was changed in the browser for the picture only: a bot was added whose M1 stuns, or M1 does 999 damage. `frames.json` says so, the captions do not.
- In `nine-comparison.png` the classic M1 row carries the names of the realistic clips. In Skerrow's death cell a second body lies against hers.
- `exception-wrenna-floor-dip.png` shows 7.5 cm of the 10 cm.

## 13. Known defects and risks

`docs/realistic-champions-playtest.md` lists all of them with numbers.

**Please look at these first**

1. **Wrenna's feet dip up to 10 cm below the floor, not 5 cm.** Thomas deferred the correction on the figure of 5 cm. The larger one came out in plan 3: a Tumble that ends early while she walks to her left. Standing it is 2.4 cm at most. Durnhal dips up to 8 cm, and no test pins his.
2. **Cost.** In software rendering, realistic matches take 200 to 250 ms a frame against 50 to 67 ms for classic. Whether that matters on a real graphics card is unknown until the benchmark has run on the Mac.
3. **Hargrim's thin memory margin.** Up to 5,424 of 5,524 bytes in the eleven runs since the last correction, with single windows up to 5,856. The test takes the second-lowest of four windows. It could fail on another machine without a defect.
4. **Slow networks.** Four exports are about 17 MB, and each download has 20 seconds. Below about 7 Mbit/s champions fall back to classic.

**How it looks**

5. No arrow is visible for Longbow right after Barbed Arrow (section 8, point 1).
6. Ysmeer's right hand turns 89.8 degrees in one tick at the start of Eclipse.
7. Hargrim's Chain Hook has no launch flash, because his package names no launch point.
8. A hammer or an arrow in flight has no model of its own. Projectiles keep their look, as approved.
9. A raised bar can lie over a champion further north, or slip under the round timer at the top centre.
10. Feet skate on turns, weapons pass through walls, cloth clips into limbs. Quillon's left hand moves up to 22 cm in one tick after Snare Orb or Hush Ward is cut off, as in the last milestone. When Death lets go of Wrenna's string inside its own fade, her hand can move 24 mm in one frame.

**Tests**

11. No test pins the one-tick fades of Vanishing Step and Aegis Line, or Wrenna's 2- and 3-tick fades at Tumble.
12. No test would notice if online drawing began to snap teleports. Its file is unchanged.

## 14. Not verified

- **macOS and a real graphics card.** The headed benchmark ran here on a virtual display with software rendering only.
- Anything in motion by eye. No person has played this build yet.
- Browsers other than Chromium, and a 120 Hz display.
- Realistic champions online. They are off there by design; only unchanged files and a unit test show it.
- CI. The branches have no pull request, so no CI job has run on them.
- The progress log of plan 3's developer. The data protection check on this machine flagged it, so nobody opened it. It is still in that plan's worktree. The Outcome of plan 3 rests on the developer's report, the code and the lead's own runs.

## 15. Deferred

- Wrenna's floor correction, by Thomas's decision (see section 13, point 1)
- Models for a flying hammer and arrow
- Arena and environment, online realistic models, realistic by default, quality settings
- Each plan's `## Outcome` lists the small findings that were left alone, with reasons

## 16. State and next step

All four plans are built, checked and merged into `milestone/realistic-champions`. Since 2026-12-25 the milestone is in `dev` (see the update at the top).

**Next:** Astra reviews the range in section 5 and the merge, and reports to Thomas. Fixes then come as new commits on top of `dev`. A release to `main` needs Thomas's own approval.

If you want fixes, please name the file, the input and what goes wrong.

## 17. Time and usage

- **Working time:** design approved on 2026-12-23 at 17:00 UTC, handoff finished on 2026-12-24 at about 05:10 UTC. In between Thomas only asked to keep going. Two stops by the repository's rule, both for memory limits (plans 1 and 3) and both resolved by the lead
- **Costs in money are not available** per role. The token numbers are what the tool reports at the end of a run. They fall when a long run is condensed on the way, so they are not totals.

| Run | Model | Tokens | Tool calls | Minutes |
|---|---|---|---|---|
| Check of the design | Claude Opus 5.6 | 231,812 | 35 | 4 |
| Plan 1 developer, 3 stints | Claude Sonnet 5.6 | 291,173, then 140,861 and 156,256 | 64, then 55 | 100 |
| Plan 1 reviewer | Claude Opus 5.6 | 221,654 | 30 | 11 |
| Plan 2 developer, 4 stints | Claude Sonnet 5.6 | 267,744, 320,749, 122,409, 144,684 | 67, 89, 116, 14 | 144 |
| Plan 2 reviewer | Claude Opus 5.6 | 184,542 | 30 | 7 |
| Plan 3 developer | Claude Sonnet 5.6 | 111,583 | 103 | 58 |
| Plan 3 reviewer | Claude Opus 5.6 | 214,771 | 43 | 31 |
| Plan 4 developer | Claude Sonnet 5.6 | 228,373 | 178 | 138 |
| Plan 4 reviewer | Claude Opus 5.6 | 274,334 | 96 | 57 |

All ran at medium effort, as the repository's rules say. Most of the minutes in plan 4 are waiting for test runs. The lead's own usage is not included.
