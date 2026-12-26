# Large proof, implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, Native mode. `AGENTS.md` and the spec take precedence over skill defaults.

Review base: bdef79d36d268337807f6723c17edd99792529dc

**Goal:** The larger arenas run in the new menus that are on `dev` since 2026-12-26, with numbers that show the three arenas work, one page Thomas plays them by, and three briefs from which the realistic courts are rebuilt.

**Architecture:** `dev` is merged into this branch first, so that everything after it is measured and played on the game as it will be. Beyond that merge no game code changes. A script outside Git plays bot matches on the finished build with the harness of `tools/balance`. The results go into one playtest page, and the court facts from the design and the pilots' own scripts go into one brief per court.

**Spec:** `docs/superpowers/specs/2026-12-24-larger-arenas.md` (Two places to watch, Bot matches, Realistic courts, Risks).

## Done means

- The branch contains `dev` at 6e007c7, and the three arenas can be chosen, played, paused and left in the new menus, against bots and in a room.
- Bots finish every match on all three arenas in 2v2 and 3v3, at least 1,000 matches per arena and mode.
- `docs/larger-arenas-playtest.md` lets Thomas start and judge all three arenas on the Mac in about 20 minutes, against bots and with a second player.
- `docs/realistic-courts/quarry.md`, `lockworks.md` and `meridian.md` hold everything the rebuild on the Mac needs, checked against the pilots' scripts.
- `npm run check` and `npm run build` pass.

## Not now

Any change to the game beyond what the merge needs, a layout, a bot or a limit. Building the two alternatives. The balance report (#356). The realistic courts themselves. Anything of `realistic-arenas` marked "New", which Thomas has not approved.

## Review focus

- The merge: something of `dev` or of plans 1 to 3 that got lost in a conflict. A crash when a screen meets an arena it does not know.
- A bot match that never ends, or one team that wins because of its side.
- A wrong block number in a brief: the court would then dress the wrong block.

## Global constraints

- Read `/home/claude/github/claudeline-alpha-assessment` only, change nothing there. The repository is public: no personal data and no paths of a home folder in the new pages.
- Every number in a page comes from a run or a file of this plan, with the commit it was measured on. What nobody has tried on a Mac says so.

### Task 1: Take in `dev`

One merge commit of `6e007c7` into this branch, then adaptations as commits of their own. A trial merge had text conflicts in 13 files, and 4 files that are deleted on `dev` and changed here. `docs/architecture/menus.md` describes the new menus.

- [x] **Keep deleted:** `result-dom.ts`, `select.css`, `graphics-links.test.ts`, `e2e/select.spec.ts` (now `champions.spec.ts`). `menu.ts` and `menu.test.ts`: the version of `dev`, since saving moved to `player-settings.ts`, which writes back the version it was given.
- [x] **`main.ts`:** the version of `dev` with `pageArenas(...)`, `playable` and `playableIds` in place of the sorted list. The menus, `selectLaunch` and the recovery in the `catch` get the offered arenas. Only `parseLaunch` in `play()` and `arenaById` get the playable ones.
- [x] **Pause on a test arena:** `openChampions` throws for an arena that is not in its list, so `changeSetup()` passes `arenaIds.includes(launch.arena) ? launch : { ...launch, arena: arenaIds[0]! }`. First a browser test that opens the champion screen from the pause on `?arena=arena01` and fails. This replaces the fallback in `result-dom.ts`.
- [x] **`match-scene.ts`:** `startRoundZoom` reads `startZoom(settings.zoom, arena.size.width)`. The calls stay where plans 1 and 3 put them: when the scene is built and from `getReady`, not from `roundStarted`.
- [x] **Pictures:** `npm run pictures` with the three real models, look at all three maps, delete `assets/menus/arena01.webp` to `arena03.webp`. `tools/menu-pictures.mjs` stays as it is: it lists `data/arenas`, which holds exactly the three offered arenas since plan 3.
- [x] **Browser tests:** `champions`, `menu`, `match-end`, `online` and `settings` name the small arenas or count from the start zoom 0.4. A test about a menu uses the offered arenas, a test about play keeps its small one by address. `menus.spec.ts` walks every screen in six window sizes: the longer arena names must fit on one line there, which was the reason for the change in `select.css`.
- [x] **Documents:** `client.md`, `testing.md`, `rules.md` keep both sides. Nothing may still name `#select`, `#result` or the small arenas as offered.
- [x] Run lint, typecheck, unit tests, asset checks and the browser tests of the files above. Compare `git diff 6e007c7..HEAD --stat` with the diffs of plans 1 to 3: every file that is missing there needs a reason in the ledger.

### Task 2: Bot matches

- [x] Start from `/tmp/claude-1001/s/295994228648/scratchpad/large-proof/matches.ts` (outside Git, not committed). Play all 36 pairings with all fills on the three arenas in 2v2 and 3v3, normal bots, the orb on, each team with its own sight, at least 1,000 matches per arena and mode. Run three processes with `nice -n 15` in the background, about 20 minutes. Start them **before task 1**: they load everything when they start, and `dev` changes nothing in the rules, the bots, the data or the balance tool. My first sample of 432 matches (72 per arena and mode) had none unfinished.
- [x] Report per arena and mode: unfinished matches, first hit, round length (mean, longest), rounds in sudden death, draws, and wins of the west team with the 95 percent range. Each pairing plays from both sides equally often. A side that is clearly off 50 on a new arena, and not on the small one before it, is a finding: stop and report. In my sample the west team won 57 percent in 2v2 and 49 percent in 3v3, which is too few matches to say anything.
- [x] The same in 2v2 on the small arenas, so that the page can say what changed for the player.

### Task 3: The playtest page

`docs/larger-arenas-playtest.md`, one page, in plain words.

- [x] How to start it on the Mac, against bots and with a second player (`docs/online-with-friends.md`), and the address of each arena.
- [x] What is new: size, countdown, start view, saved zoom, names, order.
- [x] Ten or fewer questions to answer while playing, each with where to look. Among them the two places of the design: the orb in the open centre of The Lockworks, and the way between spawn and divider on The Meridian, each with its ready alternative and its numbers from the design. A finding there means one changed layout file and one new simple model, not a new plan. Further: the way to the first fight, the length of the countdown and of rounds, the wheel (one step moves the camera about 3 m instead of 1.8 m), the whole-arena view while dead, and bots that stand at their spawns for some seconds.
- [x] A pointer to the open lists for the menus (end of `2026-12-26-menu-proof.md`) and for online play, so that one session on the Mac can cover all three.
- [x] The table of task 2, with one sentence that bots play without the countdown, and what is not verified.

### Task 4: Three briefs

One page per court, the same sections in each: what stays (art direction, materials, textures), the layout, what must change, limits, what a finished court freezes, how it is checked.

- [x] The layout as a table with the number of every block in `data/arenas/<id>.json`, its size and what the old court made of it, with the old block number beside it. Generate the numbers from the files with a script, and check them against the file again after writing.
- [x] What must change, from "Realistic courts" of the design, each point checked in the pilot's own scripts with file and line: backdrop (6 m further out at the sides, 4 m at the top and bottom, also at 21:9), the gate of The Lockworks, the slit drum of The Meridian, the numbers of crates and barrels, the floor rows, and everything fixed in the old size.
- [x] The limits are targets until the first court is measured: 150,000 triangles, 10 MiB, 44 draw calls, 64 MiB of textures. The question to Astra about them is still open.
- [x] The order: after Thomas's playtest, since a finished court freezes its layout.

After task 4 run lint, typecheck, the unit tests and the asset checks once in the checkout, and stop. The review and the final `npm run check` follow.

## Outcome

Built as planned, in four tasks. The three arenas run in the new menus: they can be chosen, played, paused and left, against bots and in a room. Bots finished all 12,096 matches on them, in 2v2 and 3v3. `docs/larger-arenas-playtest.md` is the page for Thomas's playtest, and `docs/realistic-courts/` holds a brief for each court.

**The merge of `dev`** (a8a86fd) had conflicts in 17 files. Four of them left with the old screens: `result-dom.ts`, `select.css`, `graphics-links.test.ts` and `select.spec.ts`. The review and the session that built the menus both read the result: nothing of either side is lost, and no test was dropped or weakened.

**Fixed with a failing test first:** "Change champion or arena" in the pause of a small test arena ended in an error, since the champion screen does not know that arena. It now opens with Quarry Court. Only a developer build can get there.

**Bot matches:** the tables are on the playtest page. Nothing favours a side: the west team won 49.4 to 51.7 percent. The first hit comes after about 3 s instead of 2, and a round in 2v2 is 2 to 6 s longer. A second run on Quarry Court with other seeds gave 51.2 percent in 2v2. The 57 percent of my first small sample was chance.

**The courts' scripts against the design**
- Its "crates and barrels are found by a fixed number" is wrong. The kind of block decides, and the number only varies the look. The numbers still go up by 4.
- Quarry Court's backdrop follows the court size only partly.
- New: the r 1.2 pillars of Quarry Court, the barrels of The Meridian and its drum with the slit each get a texture that is too small for them.

**Review:** nothing critical and nothing wrong in the game. Two important findings, both in the briefs, and two minor ones, all fixed (fc17bf9). The Quarry Court brief did not say that the scripts of the art pass count and not the older set beside them. All three lists of places with the old size were incomplete. The turned cases of The Meridian would have come out mirrored, and the straps of The Lockworks' gates were missing.

**Checks:** on 225b5e5 every part of `npm run check` and the production build pass, with 6,138 unit tests (23 skipped), 234 asset tests (3 skipped) and 176 browser tests without a retry. Afterwards only documents and one comment in `e2e/support.ts` changed. The merge into `dev` runs everything again on the merged commit.

**Rulings**
- A test about the champion screen or the room uses the offered arenas. A match that is played to its end keeps its small arena.
- In the match script every pairing plays from both sides equally often, which makes 3,024 matches an arena in 3v3 instead of 1,008.

**Deferred:** nothing new. Whether bots stand at their spawns on the larger arenas is question 7 of the playtest.

**Not verified:** a Mac, a second computer, a person playing, a real graphics card, a slow network, the bots' memory test in Node 26.7.0, and anything in the briefs in Blender. The last point of the design, "Thomas has played all three arenas on the Mac", is open until the playtest.

**Measurements:** plan started 20:17 UTC, developer 20:20 to 21:03, review and full check from 21:04, review done 21:07, check done 21:21. Interruptions 0. Agent runs 2, both at medium effort: developer Sonnet 5.6 (110 answers, 92,479 output tokens, 24,611,019 input tokens with 23,962,589 from the cache, peak input 351,624), reviewer Opus 5.6 (14 answers, 22,025 output tokens, 2,227,309 input tokens with 1,966,553 from the cache, peak input 260,730). Review findings: 2 important, 2 minor, all fixed, plus 1 found by me and 2 outdated sentences found by the menus session. Scope changes: the merge of `dev`, which came in while plan 3 waited for the models. Added lines without the merge: source 3, tests 81, data 6, documents 255.
