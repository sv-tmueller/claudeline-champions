# Fable pre-review: Nine Realistic Champions

> **Remark for later: this is not Astra's review.**
> Fable (Claude Fable 5.2) did this pre-review on 2026-12-25 in Astra's place, because no Astra usage was left.
> Astra re-reviews this milestone later, even if development has gone on by then.
> Section 6 lists where Astra should look first.

- **Reviewed:** `6f6a926..3994f39` (61 commits) in the milestone worktree, read only.
- **Changed:** nothing in any repository. Nothing was merged or pushed.
- **Where things ran:** the checks in the clean copy `claudeline-champions-run`, my own probes in throwaway copies of the end commit.
- **Evidence:** `fable-pre-review/` next to this file (probe sources, their output, seven pictures).
- **Verdict in one line:** ready for dev. No fix is needed first. One step at the merge is mandatory (I5), two decisions are yours (I1, I2). The full verdict is in section 7.

## 1. What I ran

| Check | Result |
|---|---|
| Lint, typecheck, production build | pass |
| Unit tests | 5,781 passed, 23 skipped (the handoff's numbers) |
| Asset validators and asset tests | pass, nine realistic packages; 227 run, 3 skipped (no Blender) |
| Browser suite, one full run | 124 of 125. Another session's checks ran on the machine at the same time (load average above 20 on 6 cores). The one failure passed 3 of 3 alone (finding I3) |
| The 14 asset files against Astra's pinned SHA256 values | 14 of 14 match |
| `packages/sim`, `bots`, `protocol`, `server`, `data`, `.github` | no change in the range |
| `pose-fixture.test.ts`, `profile-quillon.test.ts`, `e2e/hargrim.spec.ts` | unchanged, and they pass |
| Hargrim's poses against the old player (`compare.mjs`) | 0 of 890,358 values differ; the negative control sees 15,816 |
| All ten limit constants in `e2e/heap-probe.ts` | identical at both ends of the range |
| Scale tracks in the nine GLBs (own script) | only `arrow` (7 clips) and `hammer` (2 clips), values 0.001 and 1 only; every rest scale is 1 |
| Trial merge into today's `dev` (scratch clone) | one conflict; tested both ways (finding I5) |
| The benchmark script, Wrenna's line-up, 60 frames | runs, and repeats the committed figures: 16,541,232 bytes cold, 1,630 warm, 47 draw calls, about 212,700 triangles |
| The game itself, started by me | select, a 3v3 as Wrenna with six realistic champions, four champions in the sandbox: no console error |

**Allocation, second-lowest of windows 1 to 4, bytes:**

| Scene | In the full run (busy machine) | Alone | Limit |
|---|---|---|---|
| Hargrim | 5,328 | 5,256, 5,160, 5,160, 5,016, 5,208, 5,376 | 5,524 |
| Quillon and Hargrim | 7,032 | 7,416, 7,272, 7,536 | 9,368 |
| Quillon alone | 4,248 | not repeated | 5,524 |
| Wrenna alone | 3,792 | not repeated | 5,524 |
| Ysmeer alone | 3,504 | not repeated | 5,524 |

**My own probes:**

- **Live matches.** Eight bot matches through the real simulation (six at 60 Hz, 30,176 ticks; two at 144 Hz, 8,402 ticks). Every champion is drawn by the real `RealisticMotion` and `Animator`. No value that is not a number. No weapon partly scaled in a fade (0 frames). Partly scaled frames occur only in the clips' own ramps.
- **Floor.** The lowest point of the feet's skin against the floor: in the authored clips alone, in steady walking, in walks that turn, in casts as the game plays them, and in dashes that end early. The measure agrees with three's own skinning to under 0.01 mm. It gives 10.1 cm where the lead's test gives 10.0 cm.
- **Fast ticks.** Every turn of a joint by more than 100 degrees in one tick of an authored clip, with the distance its tips swing.
- **Mutations** in a throwaway copy, to see that the tests bite:

| What I broke | Tests that turned red |
|---|---|
| The hips fix of 95efabe (`animator.ts:243`) | 2: "a gait that fades out in a reversal keeps its turn of the hips", Lumeth's "no joint jumps" |
| A hidden weapon stays hidden through a fade (`animator.ts:316`) | 6, in `animator.test.ts`, `profile-wrenna.test.ts`, `profile-durnhal.test.ts` |
| The same, and a blend mixes scale again | 10 |
| The teleport snap (`feedback.ts:128`) | 9 of 30 in `interpolate.test.ts` |
| The benchmark tool before 8b2639f, with the tests of 8b2639f | 4 of 13, the ones the fix names |

## 2. Findings

### Critical

None. I found no crash, no data loss, no way for an export to block a match, and no failed acceptance point.

### Important

**I1. About one Longbow in five is drawn with no arrow and no draw. The handoff names only the one after Barbed Arrow.**

- **Measured.** In the six bot matches at 60 Hz, 85 of 383 Longbow shots had no arrow in any frame of the windup (22%). At 144 Hz it was 24 of 120 (20%).
- **When.** Every Longbow that starts on the tick another shot fires: after Heartseeker 24 of 24, Barbed Arrow EX 19 of 19, Barbed Arrow 15 of 15, Pinning Shot 7 of 7. A Longbow with no shot in the 30 ticks before it always had its arrow (0 of 266).
- **For a player who holds the left button** (one minute, scripted): M1 alone 0 of 86. With M2 also held 5 of 80. With Q as well 11 of 79. With E as well 19 of 78 (24%).
- **Why.** The simulation starts casts from held buttons and tries M1 last (`packages/sim/src/cast.ts:327-329`), so a held M1 starts on the first free tick. A hidden weapon stays hidden through the fade (`packages/client/src/realistic/animator.ts:315-316`). The fade from a free string hand is 6 ticks (`profile-wrenna.ts:19`). That is Longbow's whole windup (`data/kits/wrenna.json:10-11`), and at tick 6 Longbow hides its own arrow. The drawing hand travels back to the string in the same 6 ticks, so the shot has no full draw either.
- **Standing.** This is the rule of the approved design (design line 61), and her package asks for it. It is not a code defect. But the handoff describes one case, and it is every chained shot.
- **Suggestion.** Decide it by eye on the Mac. Two things to try, both keep R1 (the arrow is still whole or gone):
  - A shorter fade into Longbow from a free hand, as Tumble and Fade Step have (2 ticks). The arrow and the draw then show for 4 of the 6 ticks. The hand moves back faster than her package asks.
  - The arrow follows the incoming clip from the start of the fade. It is then on the string before the hand is.

**I2. The feet go below the floor on all nine champions, not only on Wrenna and Durnhal. Two figures in the record are too low.**

| Champion | Lowest in the eight bot matches | Lowest I found by script | In which case |
|---|---|---|---|
| Hargrim (in `dev` since the last milestone) | 10.9 cm | 13.0 cm | a walk that turns from backwards to diagonally forwards |
| Durnhal | 7.5 cm | **11.0 cm** | Bulwark Charge that lands at tick 12 in a diagonal walk |
| Wrenna | 8.4 cm | 10.1 cm | Tumble that lands at tick 9 in a diagonal walk (the lead's case) |
| Quillon (in `dev` since the last milestone) | 9.1 cm | 10.0 cm | Lance, walking on after the release |
| Skerrow | 5.5 cm | 8.6 cm | Lunge EX that lands at tick 9 in a diagonal walk |
| Ondrel | 6.5 cm | 7.6 cm | Drowned Ground, walking on after the release |
| Lumeth | 6.2 cm | 6.2 cm | Dawnbloom, walking on after the release |
| Brimwick | 6.0 cm | 6.2 cm | Smoke Pot from a stand into a walk |
| Ysmeer | 3.5 cm | 3.3 cm | Comet, walking on after the release |

- **The clips are clean.** In the authored clips alone no foot goes below 1 cm, and steady walking in eight directions stays within 2 mm of the floor. Every dip comes from the player's blending: a gait that fades, legs that take up the walk after a cast, a landing fade.
- **How often.** In the 60 Hz matches the feet were more than 2 cm under the floor in 0.2% (Ysmeer) to 2.2% (Wrenna) of the frames, and more than 5 cm in at most 0.25% (Hargrim: 33 of 13,435 frames). The longest run under 5 cm was 4 ticks.
- **What is wrong in the record.** Durnhal's figure is 11 cm, not 8 (`docs/realistic-champions-playtest.md:28`, handoff 13.1, design line 48). The known limits name two champions where all nine dip. The only floor test is Wrenna's Tumble (`profile-wrenna.test.ts:259-293`).
- **Wrenna's 10 cm is confirmed,** on the skin itself and not only on the three points per foot that the test reads.
- **Standing.** Not new with this range, as far as I can tell: Hargrim and Quillon are in `dev` already, their profiles and exports are unchanged, and Hargrim's recorded poses are identical. I did not measure the base commit itself. The dips are short, and small on screen (the design counts under 3 pixels for 5 cm).
- **Suggestion.** The deferral is still reasonable, but decide it again on these figures. If it is corrected, correct it once in the shared player after blending: raise the pelvis by the depth of the lowest sole, which is what `assets/realistic/wrenna/wrenna.json:1130` asks for her Tumble. A correction for the Tumble alone would leave eight champions as they are. It would change Hargrim's and Quillon's recorded poses, so it needs a design and not a quick fix.

**I3. Two browser checks are fragile on a slower or busier machine, and CI has never run this milestone.**

- **a. A 5-second wait in the 3v3 test.** `cast` in `e2e/realistic.spec.ts:42-46` waits the default 5 seconds for a slot to go on cooldown. In the test at line 48, R can only start when E's locked windup of 36 ticks is over, so the match must run at 7.2 ticks a second or more. This milestone made the scene heavier: six realistic champions instead of four. The test's own comment at line 83 counts 12 ticks a second on a busy machine. It failed in my full run and passed 3 of 3 alone (about 15 seconds each). Suggestion: give `cast` the 60 seconds that the last poll of the same test already has.
- **b. Hargrim's memory margin.** My seven readings are 5,016 to 5,376 bytes, the handoff's highest is 5,424, the limit is 5,524 (`e2e/heap-probe.ts:117-122`). 6 of 6 passed alone, with 148 bytes to spare at the least. The limit sits 100 bytes above the largest clean reading, and clean readings spread over 600 bytes. So it can fail without a defect. Nothing to change now. If it fails on a runner, repeat it alone before looking for a cause.

Both matter at the release to `main`, where the build and browser gate runs on a GitHub runner for the first time.

**I4. No allocation check plays the match as players get it.**

- Every scene in `e2e/realistic-probe.spec.ts` answers Lumeth's and Skerrow's manifests with a 404 (line 66). The five scenes hold one or two realistic champions. The sandbox with `?graphics=realistic` has four, a 3v3 has six.
- R6 is met as written: no limit changed. The ruling is in plan 1's Outcome (`docs/superpowers/plans/2026-12-23-champion-base.md:162`), but the handoff does not list it among its decisions.
- Why it matters: three memory defects fixed in this milestone were of one kind. One champion's data changed how V8 compiles code that all champions share (2d11de0, 0119670, bafed8b). Each showed only in a match that held the right champions together.
- Suggestion: a follow-up plan with one scene of six different exports and its own limit. Not before the merge.

**I5. The merge into `dev` conflicts exactly where the teleport fix is wired, and only one browser test notices a wrong resolution.**

- Since today `dev` holds the online milestone (7f21d2c). A trial merge of this milestone into it has one conflict: `routeEvents` of the scene in `packages/client/src/match-scene.ts` (lines 572-573 in this range). The online side renamed `fog` to `told`, this side added `previous`. The two tests below ran on abf2cf4, which differs from 7f21d2c only in `docs/later.md`.
- **Right:** `routeEvents(state, previous) { routeEvents(state, feedback, told, previous); routeSounds(state, platform.sound, localId, told);`. In my scratch clone the client typechecks with it, 93 unit tests pass (`interpolate.test.ts`, `feedback.test.ts`) and `e2e/teleport.spec.ts` passes for both looks (0.00 cm).
- **Wrong** (the online side alone, without `previous`): the typecheck still passes and the same 93 unit tests still pass. Only `e2e/teleport.spec.ts` fails, for classic and realistic alike (176 cm between start and landing). R3 would be undone for every champion, and no unit test would notice.
- The online start still calls `scene.routeEvents(routedState)` without the poses in the merged tree (`online-start.ts:268`), as R3 needs.
- **Suggestion.** After the merge, run `e2e/teleport.spec.ts` before anything else. Later, a unit test for this one line would close the hole.

### Minor

**M1. The joint-jump tests bound what the player adds, not what a clip does.** The limit is each clip's own largest step plus 15 degrees (`champion-checks.ts:460`, and `:359` for blended runs). So a jump inside an authored clip passes by construction. The clips hold some very fast single ticks:

- Wrenna's right arm reaches for the next arrow within one tick: in Longbow at tick 14 (the upper arm turns 108 degrees, the elbow moves 34 cm), in Heartseeker at tick 44 (32 cm) and in Arrow Storm at tick 48 (36 cm). Longbow is her most played clip.
- Skerrow's Lunge and Lunge EX throw the blade arm at tick 2 (the blade tip moves 36 and 37 cm). Lunge rolls the blade hand by 175 degrees at tick 14 (32 cm).
- Lumeth's Glide throws the right arm at tick 3 (the elbow moves 32 cm).
- Brimwick's Flare Step turns both hands by 160 and 175 degrees at tick 7 (the fingers swing 20 and 23 cm).
- Ondrel's Undertow EX turns the right hand by 178 degrees at tick 5 (the fingers swing 22 cm).
- Cloth in Lumeth's and Ondrel's Death clips swings 43 and 28 cm in one tick.

These may be intended snaps. The numbers cannot tell. They are in the pinned packages, outside this range. Watch these moments on the Mac. The full list is in `fable-pre-review/output/probe-turns-report.txt`.

**M2. The benchmark draws at pixel ratio 1 in 1280 by 720** (`tools/realistic-benchmark.mjs:216,286`). The game itself draws at up to ratio 2 (`match-scene.ts:238`). On a Retina display the script measures a quarter of the pixels of real play, or less in full screen. Read the Mac numbers with that in mind.

**M3. Hargrim and Quillon keep the old hips** (`holdGait` is set for the seven only). A reversed walk still spins their hips in one tick, which is the defect the lead fixed for the seven. It was left so that their recorded poses stay the same. A later decision.

**M4. Size.** The seven new exports are 3.4 to 4.2 MB each. A 3v3 with six different champions downloads up to 23.6 MB. With the limit of 20 seconds per download (`load.ts:33`) that needs about 9.5 Mbit/s. A slower line waits 20 seconds and then plays classic. The known limits say this for four exports. It matters before realistic becomes the default.

**M5. A note on what the browser tests prove.** `open()` in `e2e/realistic-support.ts:34-54` replaces `renderer.render`, so the tests that use it (among them `teleport.spec.ts` and the hammer, arrow and Flare Step tests) prove skeletons, events and positions, not pixels. The testing page says so (`docs/architecture/testing.md:614`). Pixels are drawn in the 3v3 test, the nine fallback tests, the stall tests and the allocation scenes. Nothing to change.

## 3. Your five questions

### 3.1 Are R1 to R6 really met?

| | Verdict | My own evidence |
|---|---|---|
| R1 weapon visibility | **Met** | Tests read. 6 to 10 of them turn red when I break the rule. In 38,578 ticks of bot matches at 60 and 144 Hz no weapon was partly scaled in a fade. Its consequence is I1 |
| R2 launch points | **Met** | The profiles' flash lists equal the casts that fire a projectile in the kits: 25 for the seven. The loader and the validator check the joints (`load.ts:133-141`, `validate_realistic.py:408-419`) |
| R3 teleports | **Met** | 9 unit tests turn red without the snap. `teleport.spec.ts` passes for both looks (0.00 cm). `online-start.ts` and `main.ts` are unchanged. See I5 for the merge |
| R4 exceptions | **Met** | Skerrow's legs at 30 (`profile-skerrow.ts:13`). Ysmeer's exception is named in her test at 90 degrees for a measured 89.8. The string test asserts under 5 mm over more than 1,000 held frames. Last Bastion is tested both ways. The bar sweep runs 25 by 41 positions, two zooms, eight facings, all nine, limit 25% |
| R5 performance | **Met here, open on the Mac** | The report holds every figure R5 names, and the script repeats them here. Both stall tests pass. Software rendering says nothing about your Mac |
| R6 allocation limits | **Met as written** | All limits identical. The Outcomes report failed runs honestly and name the lucky run of plan 2 as luck. See I3b and I4 for what the limits do not cover |

### 3.2 The decisions in section 8

1. **Hidden weapon through a fade.** Consistent with her package and the design. Far more frequent than described: I1. Your decision.
2. **A fade keeps its arc side (983c243).** Sound. It removes a turn of Lumeth's hand by 137 degrees in one tick. Hargrim's scripted poses are unchanged (0 of 890,358). I did not repeat the count of 23 and 14 changed random frames.
3. **Split limit for joint steps.** Principled but loose: in a 3-tick fade a joint may turn its own largest step plus 15 plus 87 degrees. See M1 for what the limit cannot see.
4. **Hips keep their turn (`holdGait`).** Pinned by two tests (my mutation). Not applied to Hargrim and Quillon: M3.
5. **Legs follow movement after a locked cast.** Right, or the champion would glide. It is one of the moments where the feet dip (Arrow Storm 6.9 cm, Drowned Ground 7.6 cm): I2.
6. **Durnhal's bar at 1.6 m.** The sweep proves it. It is the farthest bar from its champion.
7. **Classic code changed for speed.** I read the three places. What is drawn does not change: the classic browser tests pass, and a unit test pins that a champion with an on-hit counter plays the same clips.
8. **Bar sweeps may take 30 seconds.** Only a time limit. Grid and 25% are untouched.
9. **Fingerprints in code.** Fine. It is a pin against a wrong file, not a security measure.

### 3.3 The known defects in section 13

- **Wrenna's floor dip:** confirmed at 10.1 cm. It is neither the largest nor special to her: I2.
- **Durnhal's 8 cm:** it is 11.0 cm by my measure, and still without a test: I2.
- **Hargrim's memory margin:** as described. 6 of 6 passed alone, smallest margin 148 bytes: I3b.
- **Ysmeer's 89.8 degrees:** named, pictured, measured. Accepted as approved.
- **No arrow after Barbed Arrow:** true and understated: I1.

### 3.4 The fixes nobody had read (95efabe, f3add58, 8b2639f)

I read all three in full and found no defect.

- **95efabe:** `holdGait` replaces the limit on the hip turn. With the fix undone, two tests fail, so it is pinned. The wider champion checks are real checks: they failed under my mutations of the weapon rule.
- **f3add58:** `gaitStep()` reads the frame time from a field instead of an argument. The arithmetic is the same. The probe now counts its own 404 answers and allows no other problem, which is stricter than before.
- **8b2639f:** the benchmark ignores only the icon request of a headed browser, and the frame check follows the game's own clock. With the tool of the commit before, the four tests the fix names fail.

### 3.5 How the nine look

From the handoff's pictures (`nine-comparison.png`, four of the sheets, the match pictures, the exception strips) and seven of my own (`fable-pre-review/pictures/`).

- **Coherent.** Same scale, light and camera for all nine. Silhouettes and weapons read from the game's camera. The models are detailed (Wrenna's bow, string and quiver; Durnhal's shield and hammer; Skerrow's two blades).
- **Low contrast at the game's zoom.** Muted cloth on the flat grey floor reads worse than the saturated classic colours. Wrenna most of all: pale cloth on grey (`fable-pre-review/pictures/match-3v3-wrenna-a.png`). Judge this again when the realistic arenas and the lighting exist.
- **The bars float.** A bar sits 1.4 m north of a realistic champion (older rule, unchanged in this range; Durnhal 1.6 m). In a melee it lies on a neighbour: in `fable-pre-review/pictures/match-3v3-wrenna-b.png` the enemy Hargrim's red bar covers Wrenna, who stands north of him. Watch whether you can still tell whose bar is whose.
- **Heavy.** About 213,000 to 222,000 triangles a frame in a 3v3 against 5,258 classic. Fine for a real graphics card, unknown until the Mac run.
- **What I cannot judge:** anything in motion. Nobody has watched this build move, and neither have I. The numbers in I1, I2 and M1 say where to look.

## 4. What is strong

- The R1 and R3 tests are exact and they bite: every mutation I tried turned the right tests red.
- All nine have a fallback test, and the stall is tested with one and with two of four exports. A failed export cannot block a match: the loader never rejects, and a file with a wrong fingerprint never reaches the parser.
- The assets are byte for byte the ones Astra pinned, and the protected packages are untouched.
- The Outcomes report failures plainly: the lucky allocation run, the developer's stop, the 10 cm that should have been 5.
- The memory defects were found and fixed at their cause, not by raising a limit.

## 5. Not verified by me

- macOS, a real graphics card, 120 Hz, browsers other than Chromium.
- Anything in motion by eye.
- Online play. I only read that its code path is unchanged.
- CI. No run exists for this range.
- The merged result beyond the client typecheck, two unit test files and the teleport browser test.
- Memory over several matches in a row. The disposal test covers one.
- The developer's ledger of plan 3. The data protection check flagged it, so I did not open it.
- The count of changed random frames in decision 2, and the pixel size of the floor dips on screen.
- The floor figures at the base commit.
- The Blender tests (3 skipped, no Blender here).

## 6. For Astra's re-review

Everything so far is Claude reviewing Claude: Opus built and reviewed, Fable pre-reviewed. Astra's independent view is still owed. Start here:

1. **I1 and I2 by eye,** and whether my floor measure is fair (every skin vertex that the foot and toe joints carry by 60% or more, against y = 0).
2. **M1:** the fast single ticks inside the pinned packages, which Astra reviewed as files.
3. **The merged result** with the online milestone, at `routeEvents` (I5).
4. **Allocation with six different exports** (I4), and the first CI run (I3).
5. **The hips of Hargrim and Quillon** (M3) and the arc side of a fade (decision 2), which touch the two champions Astra already passed.

The probes can be repeated: `fable-pre-review/README.md` says how.

## 7. Verdict

**Ready for dev.**

No finding needs a change in the milestone before the merge. The feature is opt-in and offline only. The classic game is unchanged in every check. A failed export never blocks a match. The six required changes hold.

What goes with it:

- **At the merge (mandatory):** resolve the one conflict as in I5 and run `e2e/teleport.spec.ts` on the merged result. A wrong resolution passes the typecheck and the unit tests.
- **Before the release to `main`:** lengthen the 5-second wait (I3a), correct the floor figures in the playtest page (I2), and know that Hargrim's memory check can fail without a defect (I3b).
- **Your decisions, best at the Mac playtest:** the arrow in chained shots (I1), and a floor correction for all nine or for none (I2).
- **A follow-up plan:** one allocation scene with six different exports (I4).
- **Later:** Astra's re-review (section 6).

One thing only you can decide: the design says that Astra reviews the whole range before anything reaches `dev`. This report is a Claude pass and does not replace that review. Merging on it means changing that rule for this milestone.
