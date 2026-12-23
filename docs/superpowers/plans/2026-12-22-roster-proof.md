# Roster proof implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, Native mode. `AGENTS.md` and the spec take precedence over skill defaults.

Review base: 73f7128a99aabf20a75b776e3019e6305e54b81c

**Goal:** Browser tests, measurements and screenshots that let an independent reviewer judge the milestone without trusting its authors.

**Architecture:** Tests go into the repo. The capture and measurement script and everything it writes stay in `/home/claude/github/claudeline-alpha-assessment/Realistic-Roster-Review/` (below: the evidence directory).

**Spec:** `docs/superpowers/specs/2026-12-22-realistic-roster.md`. Brief: `BRIEF.md` in the evidence directory, sections 7, 8, 9 and the handoff list.

## Done means

- Every item of the brief's section 8 names a test that covers it, in a table in `docs/architecture/testing.md`.
- `measurements.json` and `measurements.md` compare classic, Hargrim only, and Hargrim with Quillon under identical conditions.
- Every screenshot of the brief's section 9 exists at native resolution, with the tick, facing and zoom it was taken at.
- Known limits are written down with a screenshot or a number each.

## Not now

New features, fixes to cloth, walls or foot sliding, optimisations, committed screenshots, hardware frame rate claims.

## Review focus

- Leaving a match must release every realistic geometry, texture and skeleton exactly once.
- A measurement run that lost a frame, a model or a setting must fail, not report.

## Global constraints

- Same arena, seed, camera, viewport and tick window in all three runs. SwiftShader is software rendering: no claim about real graphics cards.
- Browser tests wait on ticks or hooks with a limit of at least 60 s. Under load this machine plays a realistic 3v3 at about 12 ticks a second.
- No debug surface is added to production code. Use `__runProbeFrames`, the canvas hooks and three's devtools event, as `e2e/hargrim.spec.ts` does.
- A defect found here is reported to the lead with a failing test. It is fixed here only if it breaks an acceptance point, crashes or loses data.

### Task 1: Close the test gaps

**Files:** `e2e/realistic.spec.ts`, unit tests next to the code, `docs/architecture/testing.md`.

- [ ] List the 17 items of the brief's section 8 and the test that covers each. Write a test for every item without one. Expected gaps, to be checked first:
  - Quillon's Skip in the browser: the champion's view is at the simulation's position on the frame after the cast, with no slide through the wall between.
  - Death and the next round in 3v3 with both champions: the dead hold the last pose, and the next round starts in guard.
  - An unseen realistic enemy is not drawn and has no bar and no flash, and appears in the right pose when seen again.
  - Two clones of one champion in different poses at the same time.
  - Every Quillon cast in the browser, both EX and a Sunspear with a full meter included. Plan 3's spec presses F without the energy and casts no EX.
  - Quillon alone under the one-champion allocation limit, with Hargrim's manifest answered by a 404.
  - A flash whose fade moves within a tick, not in whole ticks (`+ clock.alpha` in `launch-flash.ts`). Plan 4's review could remove it unnoticed.
  - Leaving the page releases each shared resource once, and every clone's skeleton. Plan 2's review found no test that fails when a clone's skeleton is not registered.
- [ ] Commit and push.

### Task 2: Measure and capture

**Files:** `capture.cjs` in the evidence directory, adapted from `/home/claude/github/claudeline-alpha-assessment/Hargrim-Match/capture.cjs`. It takes the server address and the output directory as arguments.

- [ ] Before recording, prove that a missing match frame, a failed response, a wrong view count and a wrong tick window each stop the script.
- [ ] Measure the three setups, each three times in rotating order, 240 frames after 30 warm-up frames: median and p95 frame interval, draw calls and triangles per frame, downloaded model bytes, texture memory estimated as width by height by 4 by 4/3 per map, counts of shared and per-instance geometries, materials, textures and skeletons, and the same counts after leaving. Record browser, backend, viewport, arena, seed, commit and load average. Report the spread, not only the best run.
- [ ] Capture the 15 subjects of section 9 at 1280 by 720 and device scale 1. Bars: every facing that was bad at the old placement, at both zooms. Casts at the release tick. Write `frames.json` with the hooks of every shot.
- [ ] Capture as a strip of single ticks, on top of the 15: Lance followed by Rod Bolt, Lance followed by Skip, and Snare Orb cut off by a stun. The rod is kept steady by `held` and the wrist turns instead (up to 131 degrees in one frame). Nobody has judged on screen how that looks.
- [ ] Look at every screenshot. A subject that cannot be recognised is taken again.

### Task 3: Write down the limits

**Files:** `docs/realistic-roster-playtest.md`, in the form of `docs/hargrim-playtest.md`.

- [ ] One screen: how to try it, the measurements in one table, and the known limits (walls, cloth, foot sliding, shots leaving the simulated position instead of the weapon tip, a raised bar lying over a champion further north in a crowd or under the round timer at the top centre, the left hand moving up to 22 cm in the first tick after a cut-off Snare Orb or Hush Ward, offline only), each with its evidence file. Commit and push.

## Outcome

Every item of the brief's test list names the tests that cover it (`docs/architecture/testing.md`, "Realistic roster coverage"). The three setups are measured, the 15 subjects are captured, and the known limits are in `docs/realistic-roster-playtest.md`. No shipped code changed. One defect was found that is older than this milestone: a teleport slides for part of one tick (below).

**Tests added**
- In the browser: Skip stands where the simulation is from the next tick on, all nine Quillon casts with both EX and a full-meter Sunspear, 3v3 with two Quillons posing apart, death and the next round, an unseen enemy without view or bar, the release of every realistic resource on leaving, and Quillon alone under the one-champion allocation limit.
- Unit tests: two clones in different poses, the release of every clone's skeleton, a flash that fades within a tick, and the pose of an unseen champion that goes on through a cast and an interrupt.
- Each was seen to fail with the behaviour broken by hand.

**Measured** on ea612af, offline 3v3, the same 240 frames, three runs each in rotating order, software rendering on a busy shared machine:

| | Classic | Hargrim | Hargrim and Quillon |
|---|---|---|---|
| Median frame interval | 50 ms | 117 ms | 183 ms |
| 95th percentile | 67 ms | 133 to 150 ms | 200 ms |
| Triangles per frame | 5,584 | 85,998 | 159,727 |

These numbers say nothing about a real graphics card. The intervals are multiples of 16.7 ms. The full table is in `measurements.md` in the evidence directory. Only tests and docs changed after ea612af.

**Checks** on 1744eb3, in a clean worktree outside `.git`: lint, typecheck, 5,603 unit tests (23 skipped), both asset validators, 224 asset tests (3 skipped), 96 Playwright tests without a retry and the production build all pass. The parts of `npm run check` ran side by side, Playwright alone at the end.

**The teleport slide.** A frame drawn inside the tick of a Skip shows Quillon between start and landing: at 5.52 m when the simulation already had her at 7.28 m. The classic Quillon does exactly the same, and `interpolate.ts` is unchanged in this milestone. It is not fixed here, because the fix would change the classic game. The failing test and its output are in `skip-slide/` in the evidence directory.

**Rulings**
- This plan expected "no slide through the wall" on the frame after the cast. That holds from the next tick on, and the test's title now says so.
- "Skip through a wall" is tested over the low wall. The simulation needs line of sight for a teleport, so no champion can Skip through a high block.
- The right pose of a champion that is seen again is proven by a unit test. The browser test shows that nothing is drawn while it is unseen and that its pose keeps moving.
- The strip of Snare Orb cut off by a stun comes from a client altered for the capture: Hargrim's M1 also stuns there, and the white hit flash is off. It would hide the pose.

**Seen in the tick strips**
- Lance then Rod Bolt shows no snap.
- Lance then Skip turns the body and rod about half a turn in one tick. A Skip out of guard does the same, so it is the clip's own spin. A launch flash that is still fading follows the rod tip through it.
- The 22 cm step of the left hand after a cut-off Snare Orb cannot be seen at strip size.

**Review.** One separate Claude reviewer on the session model failed 4255f57 with three findings, all right, and passed 1744eb3 after one correction pass in tests, docs and evidence:
- a test claimed that Skip has no slide, and could not see it, because it steps whole ticks,
- `frames.json` gave wrong ticks for two strips, because a later capture run had stopped early,
- the raised bar was shown with a picture of a classic champion's bar.

A fourth point is corrected too: the browser test of the unseen enemy named the flash without testing it. The unit tests do. This is not the independent review. That is Astra's, on the whole milestone.

**Deferred**
- Drawing a teleport without the slide, for classic and realistic champions alike.
- One small object allocated per frame with Quillon alone still passes the one-champion limit, because she reads about 1,500 bytes below it. Two arrays per frame fail.

**Not verified:** a real graphics card, and how anything looks in motion: gait, foot sliding, cloth against limbs, and the turn of the wrist.

**Measurements:** one Sonnet 5.6 developer at medium effort (270,737 tokens, 210 tool calls, 72 minutes), one Claude Opus 5.6 reviewer at medium effort (reported as 217,846 and 234,814 tokens, 57 tool calls, 13 minutes in two passes). No interruption by Thomas. Added and removed lines without this plan: source 0 and 0, tests 525 and 5, docs 65 and 1.
