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
