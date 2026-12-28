# Nine realistic champions • independent post-merge review

27 December 2026 · Codex · requested Astra follow-up to Opus 5.6 and Fable 5.2

**Keep the merge on dev.** I found no roster defect that warrants a rollback or a change to the work built on it. For the opt-in look, I would allow the roster to go forward once the known five-second browser assertion is addressed and the release candidate passes its checks. This review covers the roster only. It gives no approval to release the other milestones on dev. Classic remains the default and online stays classic.

Thomas authorized the merge on Fable's pre-review while Astra was unavailable. This is the subsequent independent review. It cannot retroactively satisfy the design's original ordering. I inspected the 61-commit delta `6f6a926..3994f39`, the merge `74036a9` with `7f21d2c`, and relevant changes through origin/dev `21a873f`. I ran tests on the merge in a separate directory. No edits to either branch, no push, no CI or issue changes.

## Decisions and findings

### Wrenna • change the description and consider a small follow-up

The arrow disappears for roughly one in five Longbows in this sample. The string still draws. In a chain, Wrenna's fingers are returning to the string while it draws back on its own. At game scale the bright launch flash remains legible. In the close-up strip the missing second arrow is easy to see. I would keep the approved rule for this opt-in release and test a shorter return into Longbow before promoting the look to default. Check arm speed, finger contact, full-size arrow visibility and the unchanged release tick together. A simple change to visibility risks putting an arrow in a hand still reaching behind her.

I extended Fable's live probe on the merged tree. Same six full-sight bot matches, seeds 11–16, 30,176 ticks, one draw per tick. The original counter and the event counter ran side by side.

| Measure | Longbows | No arrow throughout windup |
| --- | ---: | ---: |
| Fable's counter at draw time | 383 | 85 (22.2%) |
| Actual M1 castFired events | 402 | 87 (21.6%) |
| Of those, previous ability fired on the same tick as M1 started | 66 | 66 |
| Of those, previous ability fired earlier | 336 | 21 |

The original probe clears an open shot on the next cast, death or interruption before the draw loop counts it. A shot can already have fired in that step. All 402 events had six recorded windup frames. The 21 delayed cases started 1–15 ticks after another ability fired. These rates describe scripted lineups and play, not a population estimate.

For the 66 immediate chains, median nock-to-rest separation grew from 226 to 388 mm over ticks 0–5, compared with 230 to 401 mm for visible shots. Median fingertip gap fell from 235 to 19 mm on immediate chains. None reached 5 mm by tick 5. This is allowed by the explicit six-tick free-hand fade. Longbow itself releases the string after tick 5.5 and fires at 6. See `realistic/profile-wrenna.ts:19`, `realistic/animator.ts:315–319` and the Wrenna manifest. The test of held frames can pass while an entire windup lacks contact.

### Feet • keep the deferral across all nine

Fable's threshold sums the skin weights of the foot and toe joints and includes vertices at 60% or higher. That is a reasonable sole-depth proxy. It excludes some mixed-weight vertices and measures a worst point relative to model ground, not the area visibly clipped by the court. The guard calibration and comparison to Three's skinning support its use. The Tumble strip shows the short landing dip. Its pictured minimum of −75 mm is one sequence, not the worst case.

Fable's scripted maxima include Hargrim 13.0 cm, Durnhal 11.0 cm and Wrenna 10.1 cm. In Fable's 60 Hz runs the longest stretch below −5 cm was four frames. The corrected playtest page is the better reference than the original design estimates. I would revisit this if visible during normal play. A shared correction has a larger regression surface than Wrenna's fade, including existing poses, launch positions and bar clearance. I did not repeat the full scripted maxima sweep.

### Allocation and stability

The standard offline 3v3 loads three or four unique exports and creates six rigs. The enemy trio is fixed, and two allies repeat members of that trio (`match-setup.ts:98–105`). Six different downloads and the corresponding 23.6 MB estimate describe a possible future lineup. Use the four-export Wrenna match for a production baseline. Keep the six-export case as a stress test.

The cooldown assertion in `e2e/realistic.spec.ts:44` still relies on Playwright's five-second default. Give just this assertion the proposed 60 seconds before release. Keep the press, cooldown assertion and release. A timeout is a test reliability risk. Hargrim's small margin in Fable's single-rig samples is a separate risk. Preserve the existing limits.

### Low priority • a degenerate rotation

In `realistic/rig.ts:51–60`, the fallback in `slerpLong` linearly combines antipodal unit quaternions. With [0,0,0,1] and [0,0,0,−1] at weight 0.5 I reproduced [0,0,0,0], an invalid rotation. This is a helper-level edge case. The first frame selects the short arc and a later frame would need to reach a full turn for this exact input to occur. Over the same six matches I checked local joint quaternion lengths across all six rigs each tick. The largest deviation from one was 0.00000087. Keep the arc-side fix. If a future clip can reach that case, add a unit-length regression test and use the preceding arc direction to define the path through the ambiguity.

## Acceptance and merge

- **R1** passes the authored visibility rule, including the above consequence. Scale is taken from the action and kept binary during a fade. Durnhal's hammer can reappear abruptly. The shared rule takes priority over the export's suggested growth during blending.
- **R2** uses the final blended pose. The loader resolves anchor and midpoint joints. The validator also requires two distinct midpoint names. Scale is deliberately ignored when locating a hidden arrow tip. The point tests and cast tests cover the seven profiles. Hargrim's Chain Hook still lacks an authored flash.
- **R3** is correctly merged. The only combined hunk is in `match-scene.ts:575–577` at the merge. It passes both the delivered visibility information and optional previous poses. Offline supplies them at `local-start.ts:91`. Online omits them at `online-start.ts:268`. Blocked teleports return early. The later countdown changes preserve the split. The online profile selector returns an empty list. A focused negative test for online snapping would be useful.
- **R4** covers the named cases, including Skerrow's tick 30, Last Bastion's early exit, Wrenna's held frames, the full bar sweep and Ysmeer's 90° Eclipse cap. That cap applies to the whole clip. The step tests bound additional movement from blending and permit fast authored ticks. Wrenna's tick-14 reach and the other source snaps deserve a motion check. The Eclipse strip reads as a quick outward gesture. Hargrim and Quillon retain their previous gait reversal behavior. Preserve their fixtures for this release.
- **R5** has a repeatable script and software-rendered evidence. The 1280×720, pixel ratio 1 benchmark cannot establish Retina or native full-screen performance. Run the headed Mac benchmark and compare with ordinary play before making realistic the default. The current benchmark uses Quarry Court, so a direct timing comparison to the old arena would mix changes.
- **R6** retains the limits. Isolated and failed runs are recorded in the handoff. The extra stress measurements below are exploratory.
- **Review fixes** — 95efabe holds the fading gait's turn and expands checks. f3add58 moves the time step into a field and accounts for expected 404s. 8b2639f accommodates headed browser icon errors and variable frame intervals. I found no release blocker in these changes. I did not repeat Fable's mutation campaign.
- **Scope** — no milestone diff in sim, bots, protocol, server, data or .github. Later work on dev changed menus, arenas and round timing. The production files under client/src/realistic are unchanged since the merge.

## Evidence

### Six rigs

To avoid confusing startup compilation with steady play, I ran the client for 3,000 frames before sampling ticks 3000–3149. Chromium, 320×180, fog off, M1 held, five 30-frame windows, the repository's `pickSteadyLow` statistic (second lowest of the last four). Three runs each, combat-code bytes per selected window, excluding bots and the simulation.

| Scene | Run 1 | Run 2 | Run 3 |
| --- | ---: | ---: | ---: |
| Classic Wrenna 3v3 | 648 | 480 | 600 |
| Realistic Wrenna, standard 3v3 | 15,024 | 14,616 | 16,208 |
| Realistic Wrenna, six distinct exports | 18,480 | 18,048 | 18,144 |

I used the existing browser test helper that updates world matrices and skips WebGL. The six-export variant intercepts only the test page's match setup to replace the two allies with Ysmeer and Durnhal. The game state changes with those allies. The delta cannot be attributed solely to different assets. The standard and classic cases have the same lineup. Recurring samples include Animator.update, Animator.compose and RealisticMotion.draw. These figures show allocation pressure. They do not measure retained memory or establish a leak. There is no approved 3v3 realistic limit to fail. I recommend a dedicated test of the ordinary four-export match with a stable sampling interval and its own budget. Earlier samples at tick 719 were much noisier.

A further standard run enabled real WebGL for 90 frames of warmup and all 150 measured frames after using matrix updates for the first 2,910. The five counted windows were 32,828, 32,780, 28,760, 26,760 and 17,904 bytes. Animation allocations persisted. Health bar pip updates accounted for 11,928 of the selected 26,760 bytes. The downward trend argues for longer renderer warmup before setting a limit. The attempt with WebGL on from frame one was terminated before producing samples.

### Verification record

- On `74036a9`, 2,338 client and tool tests passed across 102 files, excluding the balance folder and review probes. Asset validation passed, and 227 asset tests ran with 3 skipped. The full unit command was terminated before its summary. The balance CLI test initially failed in an archive missing Git metadata. Both CLI tests passed in isolation after supplying the merge's Git metadata.
- On `21a873f`, five focused Playwright tests passed, including champion selection into a realistic 3v3, default classic downloads, death and round reset, and both teleport cases. Both revisions measured 0.00 cm unwanted movement for the champion, bar and camera. These teleport tests inspect transforms with rendering stubbed.
- I inspected the supplied comparison, match, Eclipse, arrow and foot stills. I did not assess uninterrupted motion on a physical display, Mac hardware, live hosted network conditions or CI. I did not rerun the entire historical check suite or the original allocation gates. The handoff's 6,118 unit and 133 browser passes are prior evidence. Several test commands overlapped on this shared host, so their wall times are unsuitable for performance comparisons.
- On the merge, 45 Playwright cases passed before termination, covering the online flow, casting, fallback, stalls, teleport, reset and more. The remaining two cases were interrupted again, including an attempt at a smaller viewport. At the original 1280×720, disposal passed separately and all nine select-to-round cases passed in three groups of three with identical per-pick assertions. Continuity across all nine in one browser session remains unverified in this review.
- Files in `astra-re-review/` include logs and disposable probes. Run them in a scratch checkout of 74036a9. Place zz-*.test.ts in packages/client/src/realistic. Run each with Vitest filtered to "bot matches at 60 Hz". The probes extend Fable's probe, write relative to the working directory and append to their output files. Use fresh outputs. The FIRE records, read by summary.py, count actual releases. The older end summary uses Fable's counter. NORM lines alone are relevant for the norm probe. For the browser probes place *.config.ts at the root and the remaining browser TypeScript files in e2e. Use CLAUDELINE_PORT=6388 with stress.config.ts for warm.spec.ts and hybrid.spec.ts, with one worker. For shard.spec.ts use reuse.config.ts with port 6393 and START set to 0, 3 or 6.
