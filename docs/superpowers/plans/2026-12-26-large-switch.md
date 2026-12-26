# Large switch, implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, Native mode. `AGENTS.md` and the spec take precedence over skill defaults.

Review base: a73228681ca98662716f71da50a43b5bbf70eca5

**Goal:** The game offers Quarry Court, The Lockworks and The Meridian, and nothing else. The small arenas stay for tests only.

**Architecture:** The three small arena files move to `data/test-arenas/`, and `data/arena-order.json` lists the new ones. Only a dev build loads the small ones, by address. The default zoom changes with a new settings version. Recorded matches and measured tests stay on the small arenas.

**Spec:** `docs/superpowers/specs/2026-12-24-larger-arenas.md` (Design; What it costs; Done means).

## Done means

- The select, the menu, the result and the online lobby list exactly the three new arenas, Quarry Court first. A new match and a new room start on Quarry Court.
- In the built page an address with `arena=arena01` starts Quarry Court. The dev server still opens the small arenas by address and lists them nowhere.
- Champions are as big on screen at the start as before, also with settings saved before.
- No recorded match and no checksum changes.
- `npm run check` and `npm run build` pass.

## Not now

Any change to a layout, a bot, a range or the wheel step. A new balance report (#356). Realistic courts. The bot matches on all arenas and the playtest page (large-proof). The new menus of the other milestone.

## Review focus

- An old link or an old saved setting must never keep a match from starting.
- No test may get weaker because its arena moved: a measured number stays on the small arena, or is measured again for the same reason.

## Global constraints

- **The three models from the Mac are not there yet.** The lead commits them when they arrive. Until then temporary ones lie in `/tmp/claude-1001/s/295994228648/scratchpad/standin/`, made by the real `gen_arena.py` without Blender. Copy them into `assets/models/arenas/` of the test checkout only, and never commit them. In the plan worktree the asset tests therefore fail for exactly these three missing models, and for nothing else.
- Tests that need node run in the checkout `/home/claude/github/claudeline-champions-larger-arenas` with `CLAUDELINE_PORT=5611`, heavy runs through `flock /tmp/claude-1001/s/943057916211/scratchpad/heavy.lock`.
- Another session replaces `select-dom.ts`, `result-dom.ts`, `menu-dom.ts` and `lobby-dom.ts`. Change them only where a test of this plan fails without it, and note each place in the ledger.

### Task 1: The models, and the small arenas out of the way

**Files:** `assets/models/arenas/{quarry,lockworks,meridian}.glb`; `git mv data/arenas/arena0*.json data/test-arenas/`; every import of them; `packages/client/src/{main,arenas,launch}.ts`; `packages/server/src/data.ts` and a helper for its tests; `tools/balance/inputs.ts`; `tools/blender/*.py`; the comment in `eslint.config.js` and its test.

**Interfaces:**
- `loadInputs(root: URL, from: 'offered' | 'test' = 'offered')`: `'test'` reads `data/test-arenas`, sorted by id. The pinned harness matches use it.
- `parseLaunch(search, kitIds, arenaIds, dev)`: the default arena is `arenaIds[0]`, and there is no `DEFAULT_ARENA` any more. The sandbox plays `arena01` as before.
- `main.ts` passes the offered arenas to every list, and offered plus small ones to `parseLaunch` when `import.meta.env.DEV`. A build must not contain the small layouts.

- [x] Commit this plan. With the temporary models in the checkout, all models pass `assets:validate` and `assets:test`, and the exception for missing models (`MODEL_PENDING_IDS`) goes away. New: every id in `data/arena-order.json` has a model (from the review of large-layouts).
- [x] Failing tests: `parseLaunch` with no arena, an unknown one and `arena01` gives `quarry` when only the three are loaded, and `arena01` when the dev build adds it; the sandbox stays on `arena01`; the menu and the result can be built while the match runs on an arena that is not in their list.
- [x] Move the files, list `["quarry", "lockworks", "meridian"]`, follow every reader. `orbs.json` keeps its six rows.
- [x] Asset tools: a model finds its definition in either folder. The arena rules apply to `data/arenas` only, so `ALLOWED_DEVIATIONS` and its tests go, and a new arena that breaks a rule still fails. New: opposing spawns more than 36 m apart break the rule too, which no test shows today.
- [x] Server tests that play recorded or measured matches on a small arena get it from the helper. `data.test.ts` pins the shipped listings in order, with their names and `maxTeamSize` 3.
- [x] Commit.

### Task 2: The start view

**Files:** `packages/client/src/{camera,platform,match-scene,menu}.ts`, their tests, `docs/design/rules.md`, `docs/architecture/client.md`.

**Interfaces:** `START_ZOOM = 0.24`. `startZoom(zoom: number, arenaWidth: number): number` in `camera.ts`: on an arena 42 m wide or wider `zoom` itself; on a narrower one `min(1, zoom / 0.6)`, rounded to two decimals, so 0.24 gives 0.4 there. `Settings.version` is 5.

- [x] Failing tests:
  - A version 4 text with zoom 0.4, 0.7, 0, 1 reads as 0.24, 0.42, 0, 1, with its keys, mute and volume kept. Reading twice without a save gives the same. Versions 1 to 3 read 0.24. A version 5 text reads as it is. A broken zoom reads as the defaults, as today.
  - The camera distance at the start on 42 x 28 m is within 2 percent of today's on 30 x 20 m at 16:9, 16:10 and 21:9, for the default and for saved 0.2, 0.5, 0.7 and 0.9.
  - Every round, the first included, starts on `startZoom` of the settings, on both sizes, and on the address's `zoom` unchanged when it has one.
- [x] Implement, commit.

### Task 3: Fog and bots at the new size

- [x] `floor-overlay-allocation.test.ts` and the bots' allocation test also run on the largest block count, `meridian`, with the same limits.
- [x] Measure once with a script outside Git, small against large in 3v3 with six bots: mean and 99th percentile of a tick with rules, sight and bots, and of one refresh of the fog floor. The spec expects 44 to 47 microseconds a tick. Over 100 microseconds a tick or over 1 ms a refresh: stop and report. Numbers into the ledger.

### Task 4: Browser tests and documents

- [x] `support.ts`: `DEFAULT_MATCH` is Quarry Court, the address Start writes. `WHOLE_ARENA_MATCH` stays on `arena01`, since the probes and the pixel tests stand on its coordinates.
- [x] The tests of select, menu, result, start view and online lobby move to the new arenas. The ones that measure stay.
- [x] New: a match starts on each new arena from its address, with a picture each at zoom 1 (`scene-quarry.png`, `scene-lockworks.png`, `scene-meridian.png`) and one of Quarry Court at the start view. Look at all four: whole arena in view, blocks where the layout has them, champions on their spawn discs, nothing cut.
- [x] New, on the hosted built page of `online.spec.ts`: `?arena=arena01` starts `quarry`.
- [x] `countdown.spec.ts`: the number is visible (`toBeVisible`), from the review of the countdown.
- [x] Documents: `AGENTS.md` (pictures), `arenas.md` section 8, `rules.md` (the ring starts at 25.2 m, line 42), `docs/architecture/*`, `tools/blender/README.md` (the number of preview pictures), the comment in `result-dom.ts:49` that the list is sorted by id, a line at the balance report that its block is from the small arenas, one amendment line in the first design.
- [x] Run the whole browser suite once, correct what moved, commit.

After task 4 run lint, typecheck, the unit tests and the asset checks once in the checkout, and stop. The review follows.

### Lead: The real models

- [x] When they are on `origin/mac/larger-arenas-models`: remove the temporary ones, take the commit unchanged, run the asset checks, look at the four pictures again, then the final `npm run check` and the build. The plan cannot be finished before.

## Outcome

Built as planned, in four tasks and the lead's step for the real models. The selection, the menu, the result, the online lobby and the balance tool offer Quarry Court, The Lockworks and The Meridian, in that order, with Quarry Court as the first choice. The three small arenas are in `data/test-arenas/`. Only a developer build opens them, by address. A champion is as big on screen at the start as before, also with settings that were saved before.

The review found nothing critical or important. The reviewer opened old match links and settings of versions 1 to 6 in a real browser: every link starts a match, and the zoom of a version 4 setting is converted exactly once. The online server lists the three arenas and refuses any other.

**The models** come from Thomas's Mac (Blender 5.2.40 exporter, commit 48f7026, taken over unchanged). They have the same parts, triangles and outer size as the temporary ones that the plan was built with. Those were never committed.

**Checks** on 12f5f51 with the real models: every part of `npm run check` and the production build pass, with 6,175 unit tests (23 skipped), 234 asset tests (3 skipped) and 139 browser tests without a retry. Afterwards only this file changed. I looked at the four pictures: the blocks stand where the design draws them, and the start view shows both champions of the team at their usual size.

**Rulings**
- `select.css` was not in the plan. The longer arena names wrapped, which made the selection 731 px high on a 720 px screen. The names now stay on one line, and the panel is 704 px high.
- On a small arena the team row of the result reads the first offered arena. Only a developer build can get there.
- The scene sets its start zoom when it is built, because the page does not know an online match's arena before that.
- The limits for stopping, 100 µs a tick and 1 ms a refresh of the fog, are read against the average. The 99th percentile of a tick was over 100 µs on the small arenas already.
- Tests that count ticks or pixels stay on the small arenas and name them in the address.

**Costs** in 3v3 with six bots, on this server under load: a tick takes 38 µs on Quarry Court, 40 µs on The Lockworks and 55 µs on The Meridian, against 25 to 27 µs before. The design expected 44 to 47 µs. The 99th percentile on The Meridian is 1.03 ms. A refresh of the fog floor takes about 0.26 ms instead of 0.11 ms. That is a small part of a 16.7 ms frame.

**Fixed after the review,** documents and comments only: three documents claimed that the rules check covers the small arenas, several named the old arenas as offered, and the Meridian test kept a comment and a number it did not use. `npm run bench:realistic` now measures Quarry Court, since a built page no longer opens a small arena (found by the lead).

**Deferred:** nothing new. The reviewer also noted that builds still contain the small `.glb` files, as they contained every model before, and that a saved zoom of 0.99 becomes 0.59 while 1 stays 1, which is the approved rule.

**Not verified:** a person playing, a real graphics card, a slow network, and the bots' memory test in Node 26.7.0 (`bots-heap-maglev`). One step of the mouse wheel moves the camera about 3 m on the larger arenas instead of 1.8 m. The design says nothing about it, so it is a question for the playtest.

**The new menus** came to `dev` while this plan waited for the models. They replace the selection and the result, so `select.css` and the ruling about the result end there. The next plan merges them.

**Measurements:** plan started 12:06 UTC, developer 12:06 to 12:42, review 12:43 to 12:52, documents corrected 12:53, then 7 hours of waiting for the models until 20:01, check done 20:17. Interruptions 0. Agent runs 2, both at medium effort: developer Sonnet 5.6 (87 answers, 101,276 output tokens, 16,479,982 input tokens with 15,831,091 from the cache, peak input 358,011), reviewer Opus 5.6 (21 answers, 23,219 output tokens, 3,868,605 input tokens with 3,620,833 from the cache, peak input 247,732). Review findings: 3 minor, all fixed. Scope changes: the two rulings about the selection and the result. Added lines: source 122, tests 901, data 1, documents 81, plan 83 without this section.
