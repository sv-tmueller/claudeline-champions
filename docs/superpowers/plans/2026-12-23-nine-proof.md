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

## Outcome

All nine champions are shown to fall back, stall, load and leave as the design asks, the benchmark runs with one command, and the pictures and limits are ready for the independent review.

| Done means | Proof |
|---|---|
| The fallback for each of the nine, a stall among four exports (R5) | `realistic-roster.spec.ts`: "each of the nine, picked in the select, ...", nine fallback tests (malformed GLB and missing manifest in turn), one and two stalled downloads, release on leaving |
| The benchmark (R5) | `tools/realistic-benchmark.mjs`, 13 unit tests for its stops. In full, headless, at 5232cfc and again at 8b2639f, and headed with the documented command at 8b2639f on a virtual display. **Not run on a Mac** |
| Pictures | In the evidence directory: nine sheets, `nine-comparison.png`, eight match pictures, eleven for the exceptions |
| Known limits | `docs/realistic-champions-playtest.md`, coverage table in `docs/architecture/testing.md` |

**A defect found by the measurements: Ysmeer allocated 6,312 to 6,720 bytes a window** (limit 5,524) in every run of the developer's readings by hand. No asserted scene played her. V8 keeps object literals and parsed JSON records of the same size and first keys in one family of shapes. Her manifest is the only one that holds records `{ x, y, z }` of lists, and parsing it turned the `x` and `y` of every pose `{ x, y, facing }` from numbers into "anything", so each fraction written to a pose was a new object. A pose is a class of its own now (bafed8b). Her new scene in `realistic-probe.spec.ts` read 6,720 without the change and 3,072 to 3,624 in eight runs with it. No value changes.

**Checks** at 8b2639f, the last commit before this file:

| Part | Result |
|---|---|
| Lint, typecheck, build | pass |
| Unit tests | 5,781 pass, 23 skipped |
| Asset validators | pass, nine realistic packages |
| Asset tests | 227 run, 3 skipped (no Blender) |
| Playwright, twice | 125 of 125 and 125 of 125, no retry (10.7 and 10.6 minutes) |
| Poses of Hargrim against the old player | 0 of 890,358 values different |
| Benchmark in full | 24 of 24 runs headed, 24 of 24 headless |

Allocation in the two browser runs, limits unchanged: Hargrim 5,184 and **5,424** of 5,524 bytes, Quillon and Hargrim 7,368 and 7,176 of 9,368, Quillon alone 3,720 and 3,864, Wrenna 4,416 and 3,960, Ysmeer 3,072 and 3,432 of 5,524. Hargrim's margin is thin, as it was before the milestone. After 8b2639f only this file and the figures on the playtest page changed.

**Review** (one independent reviewer, Opus 5.6, medium effort, ea3aef7..856f7c3): ready after fixes, two Important findings, both in the benchmark, both confirmed and fixed in one pass (8b2639f).

| Finding | Fix | Red before, green after |
|---|---|---|
| Every headed run stopped: a headed browser asks for `/favicon.ico`, which the build does not have. Headed is the way it is run on the Mac | That one address is ignored. Any other console error now names its file | "a console error, with the file it is about ...", and the headed run itself |
| Frames of 70 to 100 ms were taken for a match that fell behind, because the game's clock drops its backlog there | Each frame must step what its own time and the time since the last tick are worth, which holds for every state of the clock | "no frame time the game itself can keep up with" plays the game's own clock 1,000 times; "a match that stands still for one tick too long" shows it is stricter than before |

The reviewer broke values in a copy, each was caught, and found that no other object of the game shares a shape with a manifest record in a way that costs anything per frame. What a match still holds after leaving (24 geometries, 3 textures) is the arena, bars and effects, which go with the page.

**Rulings**
- `eslint.config.js` and `tsconfig.tools.json` changed so that the tool is linted and its test typed. No CI or Vite setting.
- Helpers that two browser specs use moved from `realistic.spec.ts` to `realistic-support.ts`.
- The sheets and the comparison leave projectiles out, which would cover the hands at the release. The launch flashes stay.
- The interrupt and death cells come from a game changed in the browser only (a bot added, its M1 stuns, the white hit flash off; M1 damage 999). `frames.json` says so, the captions do not.

**Left alone (Minor):** the classic M1 row of the comparison carries the realistic clip names. In Skerrow's death cell a second body lies against hers. The benchmark's check for an old build does not look at `vite.config.ts` and the lockfile. The coverage table has no row for the packages that must not change; the reviewer compared them, no difference. Two wrong figures on the playtest page were corrected with the fixes, and its table now has the numbers of 8b2639f.

**Failures on the way:** lint and type errors in new files before their commit. One run of the developer hit its time limit and left a server of its own behind, which was stopped. The capture script needed three corrections and several pictures were taken again. None of these was in the game.

**Not verified:** macOS, a real graphics card, a 120 Hz display, browsers other than Chromium.

**Trial measurements:** one developer (Sonnet 5.6, medium effort, one stint, no stop), one reviewer (Opus 5.6, medium effort), the fixes by the lead. Added lines: source 501 (480 of them the benchmark), tests 413, docs 154 without this section.
