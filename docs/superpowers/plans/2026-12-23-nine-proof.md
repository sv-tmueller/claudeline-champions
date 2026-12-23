# Nine proof implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, Native mode. `AGENTS.md` and the spec take precedence over skill defaults.

Review base: ea3aef706dfc701922eaa9459263cd3ba784d0f3

**Goal:** Tests, measurements and pictures that let an independent reviewer judge all nine champions without trusting their authors.

**Architecture:** Tests and the benchmark go into the repo. Everything they write, and the capture script, stay in `/home/claude/github/claudeline-alpha-assessment/Realistic-Champions-Review/` (below: the evidence directory).

**Spec:** `docs/superpowers/specs/2026-12-23-realistic-champions.md`, "Done means", R4, R5, R6.

## Done means

- The fallback is shown in the browser for each of the nine, and a stalled download among four exports costs only that champion its look (R5).
- `node tools/realistic-benchmark.mjs` measures everything R5 lists, on this server and on Thomas's Mac.
- A picture sheet per new champion, one sheet of all nine at the same scale, light and camera angle, and the evidence for every exception.
- `docs/realistic-champions-playtest.md` lists every known limit with its number or picture.

## Not now

New features, optimisations, fixes to feet, walls or cloth, committed pictures, claims about real graphics cards, CI changes.

## Review focus

- A failed or slow export must never block a match, whichever champion it belongs to.
- A measurement that lost a frame, a model or a setting must fail, not report.

## Global constraints

- As in plans 1 to 3. No debug surface in production code. A defect found here is reported to the lead with a failing test, and fixed here only if it breaks an acceptance point, crashes or loses data.

### Task 1: Fallback and stalls

- [ ] In `realistic-roster.spec.ts`, one test per champion as the pick of a 3v3: its GLB malformed or its manifest missing (alternate them). It is classic with the classic bar, every other champion is realistic, no other champion's classic model is loaded, the round starts and no page error appears.
- [ ] One match with four different exports in which one GLB stalls: the other three are realistic and the round starts. Two that stall at once do not wait twice.
- [ ] The nine as the pick from `/?graphics=realistic` through the select, one test: each loads its own export and the round starts.
- [ ] Leaving a match with four exports releases every shared geometry, material and texture once and every skeleton once.
- [ ] Commit and push.

### Task 2: The benchmark

**Files:** Create `tools/realistic-benchmark.mjs`, its test in `tools/` for the pure parts (percentiles, the table, the checks that stop it), and `npm run bench:realistic`. Say in `docs/architecture/testing.md` how to run it. `AGENTS.md` stays as it is.

It builds nothing itself. It serves `packages/client/dist` with Vite's preview on a free port, opens Playwright's Chromium and plays the production page with its own animation loop. Options: `--out <dir>`, `--headed`, `--frames <n>`, `--only <setup>`.

- [ ] Four setups in 3v3 on arena01, the human standing still: classic, the default line-up realistic (pick Hargrim), and four exports with Brimwick (largest file) and with Wrenna (most work per frame) as the pick. Three runs each in rotating order.
- [ ] Per run: cold start (new browser context) and warm start (the same page again) from navigation to the round, the realistic champions that loaded, bytes over the network for each, median and p95 frame interval, median and p95 time spent inside the frame callback, draw calls and triangles per frame, geometries and textures, and the same two after leaving the page. For the frames take 600 after tick 360, or 240 on a software renderer.
- [ ] The report names the browser, the renderer string, whether it is a software renderer, the viewport, pixel ratio, display rate as measured, commit, CPU, load average, and the server's cache headers. A software renderer gets a line that these frames say nothing about a graphics card. Nothing personal goes into it: no user name, host name or path.
- [ ] The frame interval cannot fall below the display's own. A second pass with Chromium's frame limit switched off gives the uncapped numbers, marked as such.
- [ ] Prove that it stops with a reason when a champion fell back, a response failed, the tick window is wrong or the page reports an error.
- [ ] Run it here once in full. Allocation readings: each of the nine alone in the sandbox scene, realistic and classic, three times each, by hand with the untracked probe `/tmp/claude-1001/s/213105563837/scratchpad/zz-alloc.spec.ts.txt` (copy it into `e2e/`, remove it afterwards), every reading reported and none asserted. One reading proves nothing: plan 2 passed on one and failed on others (outcome of plan 3). A champion whose second-lowest of windows 1 to 4 is over 5,524 B twice is reported to the lead with the function that allocates. Commit and push the tool.

### Task 3: Pictures

**Files:** `capture.cjs` in the evidence directory, adapted from `../Realistic-Roster-Review/capture.cjs`.

- [ ] Per champion a sheet `sheet-<id>.png`: guard, run, every cast and EX on its release tick from the game's own camera angle and close enough to judge hands and weapon, the landing, the interrupt, the last death pose. Each cell is labelled with clip, tick and facing.
- [ ] `nine-comparison.png`: all nine in guard, same scale, light, camera angle and facing, and a second row on the release tick of M1. Realistic above, classic below, in the same layout.
- [ ] Copy the evidence for Ysmeer's exception, Durnhal's hammer, Wrenna's string, her shot without a visible arrow after Barbed Arrow, and her floor dip (10 cm, not the 5 cm the design names), and the four teleports from `checkpoints/`, taken again where the code has changed since.
- [ ] One 3v3 picture per setup of the benchmark, in the follow view and the whole arena. `frames.json` holds what the game reported for each picture.
- [ ] Look at every picture. One in which the subject cannot be recognised is taken again.

### Task 4: Known limits and the coverage table

- [ ] `docs/realistic-champions-playtest.md`, one screen: how to try it, the measurements in one table, every known limit with its evidence. `docs/architecture/testing.md`: a row per acceptance point of the spec with the tests that prove it. Commit and push.

### Last step

- [ ] As in plan 2, with the full Playwright run twice, both reported.
