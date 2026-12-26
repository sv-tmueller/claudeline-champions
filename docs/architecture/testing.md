# Testing and quality gates

Source: spec section 9.

## Check suite

`npm run check` runs lint, typecheck, unit tests, the asset checks
(`assets:validate` and `assets:test`) and the Playwright e2e specs
(`e2e/*.spec.ts`). It is the check suite every package must pass.

CI is split by cost:

- Typecheck, lint, unit tests and the asset checks run on every pull
  request, drafts and docs-only ones included, and on pushes to main that touch
  code.
- The bots' heap check (`packages/bots/test/allocation.test.ts`) runs in its
  own job on the Node majors the unit job does not run, through
  `vitest.heap.config.ts`: Node 26.7.0 (pinned; V8 14.6) in the default tiers
  and in Maglev alone, the tier a browser match runs the bots in (`--maglev
  --no-turbofan --no-concurrent-recompilation --no-use-osr`; the last two
  switch off background compilation and OSR, which the browser keeps on, so
  that the figures do not depend on compile timing), and Node 24 in the
  default tiers. Wrenna's spend scene (#281) is a list entry of the scene test
  in both tiers (#290 put it back into the Maglev run), so her `spendBase`
  branch has Maglev coverage; as a test of its own after the -0 pins it would read
  32 B, a known limit (#303). Ysmeer's three scenes (#307: a star windup over a fused
  area, a Gravity Well press and a dodge over an end-area bolt) are list entries too, and
  read 0 B in both tiers, as do Skerrow's two EX Lunge away scenes (#475, 28 scenes since: `skerrow ex lunge away`,
  the EX press aimed 8 m off, and `skerrow ex lunge away, no 8 m landing`, a pillar on each 8 m end so that the
  press falls back to the base Lunge after a second landing search) and `orb left to an ally` (#476, the last of
  the 29 scenes: the orb contest scene with the bot's ally alive and nearer the orb, the only scene with a living
  ally in a match with the orb on, so that `nearestOfAllies` runs its comparison and its early return). The Maglev project also runs
  `packages/sim/test/vision-allocation-maglev.test.ts` (#382: `teamSight` and the
  line-of-sight port, 0 B on Node 26.7.0; Node 24's Maglev boxes `Math.sqrt`, so
  the project is Node 26 only). The Maglev project also runs
  `packages/bots/test/dodge-feedback.test.ts` (#346: the first time `dodgeInto` meets a case,
  two yes coins and a bolt that has hit a champion, and since #439 the first place the search drops,
  0 B on Node 26.7.0; a file of its own because
  V8 shares the type feedback of a function between all bots of a process, so a scene of
  `allocation.test.ts` that reaches a case warms it for every pin after it). It also runs
  `packages/bots/test/cold-branch-feedback.test.ts` (#351: the first bot of slot 2 and of team B to reach
  `ownSpawnInto`, 32 B a think before the change and 0 after, and the first path from a cell to itself in
  `findPath`, read as the tier of the function with `%GetOptimizationStatus`, for which the project has the fifth flag
  `--allow-natives-syntax`), in a file of its own for the same reason. Both projects also run
  `packages/bots/test/fog-allocation.test.ts` (#397: a think with a sight record, 13
  scenes, 15 since #409 added the memory and the search, 18 since #439 added the drop and the dodge of
  the search, 19 since #427 added the search's obstacle fallback, 21 since #463 added the Lumeth
  heal on the band (`lumeth heal, band full, enemy marked` and `lumeth heal, band empty, enemy
  marked`), 23 since #460 added the exploration (`explore, nothing marked, nothing remembered` and
  `explore, end circle with the pillar between`), and a hold test of its own beside them
  (`retreat hold, enemy remembered`, #460), in a file of its own so that the pins of
  `allocation.test.ts` stay where they are). The unit job runs both files on Node 22
  (`allocation.test.ts` and `fog-allocation.test.ts`; the `bots` project of
  `vitest.config.ts` includes every file of `packages/bots/test`; 5.7 s for the second in
  job 151169386624). The job has no
  `needs:`, runs on drafts in parallel with the unit job and takes about half a
  minute.
  See [bots](bots.md), Testing.
- Build and the Playwright e2e specs (`e2e/*.spec.ts`) run on pull requests
  that are ready for review and on pushes to main. They skip draft pull
  requests. They start only after the typecheck, lint, unit test and asset
  check job passes.
- The gate job ("Build and Playwright gate") runs last, always, and passes
  only if the build job and the Playwright job both ended `success`. GitHub
  counts a skipped job as passing, so on a draft the two jobs' own checks are
  green without having run; the gate is red there (#405), so a draft cannot
  merge. Marking the pull request ready starts a new run (`ready_for_review`)
  and the gate turns green when both jobs pass. Branch protection on main
  requires "Typecheck, lint, unit tests and asset checks", the two bots heap
  jobs ("Bots heap check, Node 24" and "Bots heap check, Node 26.7.0"), the
  gate and `orchestrai/review`. Since 2026-12-15 the gate is required in place
  of "Production build" and "Playwright smoke test", which are no longer
  required checks themselves.
- Changes that touch only `docs/` or Markdown files run the full CI on pull
  requests, because the required checks must always report and `assets:test`
  reads `docs/architecture/assets.md`. A push to main that touches only those
  files does not trigger CI.
- The balance workflow (`.github/workflows/balance.yml`) is not part of CI.
  It runs only by hand (see [Balance reproduction](#balance-reproduction)).

The unit job's time is mostly `npm run test`, and Vitest's order decides how
much of the job the three workers spend busy (#285). The runner has 4 vCPUs, so
Vitest starts 3 workers. Its default order groups the files by project name, and
the `tools` project came last: on job 132439224766 (the pull request run of
PR #288 at 9bf4bee, the same tree as main's 4eb2778; the job 527 s, Vitest
444 s) `tools/balance/harness.test.ts` (135 s) started at 310 s and
`tools/balance/run.test.ts` (106 s) at 317 s, and for the last 128 s only
one or two workers were busy (the files' times add up to 1154 s, so 2.6
workers busy on average). `tests/vitest-sequencer.ts`, registered in
`vitest.config.ts`, moves the files on its `SLOW_FIRST` list to the front,
in list order, and leaves every other file in Vitest's order. No test is
cut, skipped or changed. That tree read 4251 passed and 6 skipped in 152
files (job 132439224766). 09a6ad4, which adds only the sequencer, its test
file and its registration in `vitest.config.ts` and `tsconfig.tools.json`
to it, read 4258 passed and 6 skipped in 153 files (job 132449462016): +7
from the sequencer's test file, and no other file's count changed.

- The list as first written is every file that took 10 s or more in job 132439224766, slowest
  first, except that `packages/bots/test/allocation.test.ts` goes first. It has
  always run first, and its readings depend on the load around it and on what the
  tests before it allocated (a major GC inside a measured window deoptimizes the
  shared Maglev code of dead bots, #290; the test keeps its bots alive since).
  Its run conditions in the unit job did change: it still starts first, but now
  beside the two heaviest files, `durnhal.test.ts` (178 s) and `ondrel.test.ts`
  (148 s) in job 132439224766, where it used to start beside light bots files.
  It was green in every measured attempt: the unit job and both heap jobs passed
  in all eight runs of the table below, the baseline included. #290, closed by
  PR #302, settled the within-file part (what the earlier scenes leave behind).
  The load from the two files that now start beside it rests on those green
  attempts only. The heap jobs run the file alone and are not affected by the
  order.
  `tests/vitest-sequencer.test.ts` fails if a listed path does not exist, so a
  renamed file cannot silently drop back to the end.
- The rule: a file that reads 10 s or more in a unit job, on a slow runner
  included, goes on the list at its place by time. A new champion's bot file
  (`packages/bots/test/<kit>.test.ts`) takes this check on its first CI run.
  #307 applied it: `ysmeer.test.ts` read 16.2, 16.1 and 14.0 s in the three unit jobs of its pull
  request (runs 43691427587, 43692315600 and 43692924665, fast runners) and sits between the loopback
  file (23 s) and `reproduce.test.ts` (12 s). The balance CLI's file, whose one row plays 756 matches
  with nine kits, read 154.6, 165.5 and 151.4 s (the row alone 152.4 and 163.3 s, about 229 s on a slow
  runner, twice which is 457 s inside its 600 s), above every other file, so it moved to second place,
  after the heap check. The rest of the list was re-ordered by the mean of those three jobs, since
  the file times had moved since job 132439224766: harness 119 s, durnhal 118 s (harness was listed behind
  ondrel, and clip-sampler ahead of brimwick and lumeth, before), ondrel 99 s, brimwick 79 s, lumeth 72 s, clip-sampler 70 s,
  headless-kits 65 s, orb-match 37 s, loopback 23 s, ysmeer 15 s, reproduce 12 s, wrenna 11 s and
  roster-fixtures 9.9 s (under 10 s in this mean, kept as it read 10.0 s in one of the three). Files within a few
  seconds of each other swap places between runs, so the order of such neighbours is not exact.
  #397 applied it to `packages/bots/test/fog.test.ts` (the metamorphic test of the sight-gated reads,
  and the equivalence of `think(state)` with an all-marked record and with `fog` off): it read 41.8 s
  in job 151169386624, where it started 424 s into a 489 s Vitest run, and 30.6 s in job 151172848074
  (an earlier, larger form of it read 95.5 s); with the sticky mode of its third metamorphic test, which
  adds about 4 s, it read 29.5 s in job 151186803340, and 33.8 s in job 151189150851. #409 added full-energy blocks to
  it (the bots press F, which they did not) and the memory of 5 s, and it read 38.3 s in job 151456836545. It sits between `orb-match.test.ts` (37 s) and the
  loopback file (23 s).
- The result, on the same runner speed: 2.9 workers busy in every attempt
  (2.88), against 2.6, and the job 374 and 369 s on two fast runners (Vitest 302
  and 304 s, typecheck 15 s). On slow runners the job reads 469 s (job
  132456632009, Vitest 391 s, typecheck 18 s) and 510 and 509 s (jobs
  132458686040 and 132461266927, Vitest 429 and 426 s, typecheck 20 s), against
  527 s on the unordered run. The three workers cannot do better than the files'
  times divided by 3: 1237 s of file time is 412 s, and the run took 429 s. The
  slow reading was above the old trigger of 480 s, and the order and the worker
  count were used up, so the limit and the trigger were re-sized (see the
  decision below).
- One worker per CPU (`--maxWorkers=100%`, four workers) was tried in CI only and
  dropped. The work is CPU-bound, so each file took 38 percent longer with four
  workers than with three (the files' times add up to 1210 s against 870 s on
  two runners of the same speed) and the wall time did not fall: Vitest 315 s
  (job 132452763764, 384 s) against 302 and 304 s on a fast runner, and 414 s
  (job 132454443211, 496 s, typecheck 21 s) against 429 s on a slow one, which
  is within the spread between runners. The change was not worth the risk to
  the timeouts, which are sized from three-worker runner times. The bots heap
  check passed in all four attempts.

| Run (SHA) | Workers | Job | Job s | Typecheck s | Vitest s | File-time sum s | Workers busy |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PR #288 at 9bf4bee (main's 4eb2778 tree) | 3, default order | 132439224766 | 527 | 20 to 21 | 444.4 | 1154 | 2.6 |
| 09a6ad4, attempt 1 | 3, slow files first | 132449462016 | 374 | 15 | 302.5 | 870 | 2.88 |
| 09a6ad4, attempt 2 | 3, slow files first | 132451025209 | 369 | 15 | 303.9 | 875 | 2.88 |
| 2119bc3, attempt 1 | 4 | 132452763764 | 384 | 16 | 315.4 | 1210 | 3.84 |
| 2119bc3, attempt 2 | 4 | 132454443211 | 496 | 21 | 414.5 | 1594 | 3.85 |
| f0dee39, attempt 1 | 3, slow files first | 132456632009 | 469 | 18 | 390.6 | 1125 | 2.88 |
| f0dee39, attempt 2 | 3, slow files first | 132458686040 | 510 | 20 | 429.1 | 1237 | 2.88 |
| 3c3bd7f, attempt 1 | 3, slow files first | 132461266927 | 509 | 20 | 426.4 | 1231 | 2.89 |

The decision (#285): the unit job's `timeout-minutes` is 15 minutes and the
trigger is 12 minutes (720 s), both since #285; they were 10 minutes and 8
minutes (480 s). They change together, because the trigger is a margin below the
limit, and 12 of 15 minutes leaves the job 25 percent of slowdown before the
limit stops it. The reason:

- The order is used up. Three workers cannot run faster than the summed file time
  over three: 1237 s of file time gives 412 s, and the run took 429 s.
- The fourth worker was tried and dropped (figures above): the work is CPU-bound,
  each file took 38 percent longer, and the job read 496 s on a slow runner,
  inside the spread between runners.
- The runners differ by a factor of about 1.4 on the same code (Vitest 302 and
  304 s on a fast runner, 426 to 429 s on a slow one), and the slow ones are
  common (10 of 27 recent runs), so the slow reading is the one to compare with
  the trigger. Ordering saves 20 to 60 s on every runner, but the slow reading
  still sits at 509 and 510 s.
- Each new champion adds about 65 s to the job (#281), so the 480 s trigger would
  have fired again with the next kit. Ysmeer's package read 400 and 404 s on fast runners (Vitest 333
  and 336 s, typecheck 15 and 16 s; main at e335907 read 378 s on one), so about 570 s on a slow one by
  the factor of 1.4, against the trigger of 720 s.

The check name and the branch protection do not change, and no test is cut. When
a slow-runner unit job on main passes 12 minutes again, the trigger calls for
this, in order: the list rule above first (every file at 10 s or more is on the
list at its place); then a second unit job or a larger runner. Both need the
owner, a second job because its name must be added to the branch protection to make
it a required check, a larger runner because of its cost. A test is never
cut to get under the trigger.

Rescan with the log command below, then add the job id and the times to this
table. The typecheck step's seconds (15 on a fast runner, 20 and over on a slow
one) tell the runner's speed, because every step slows by the same factor.

Vitest's default test timeout is 5 s, and the GitHub runner is slower and less
steady than a development machine: the same code read 2.9, 3.9 and 5.9 s for
one test on three runs in a day. A unit test whose runner time passes 2.5 s
therefore gets its own timeout, as an options object
(`it(name, { timeout: N }, fn)`, and the same position for `it.each`), and a
comment above it with its runner times, its local time and the rule. There is
no project-level `testTimeout`, which would hide the next slow test. The rule:
the timeout is the smallest of 10, 15 or 20 s that is at least twice the
slowest runner time seen in the logs. When a test passes half of its timeout,
apply the rule again.

A synchronous test's timeout is checked when its body returns, so no value
stops a hang. The unit job's `timeout-minutes: 15` does that. What the value
bounds is a slowdown.

To rescan, read the unit job's times from a CI run. Vitest prints a time
from 300 ms (its default `slowTestThreshold`), in colour, and the
`[0-9]{4}ms` filter keeps the times of 1 s and up:

```bash
gh api --allow-escape-sequences repos/OWNER/REPO/actions/jobs/JOB_ID/logs \
  | perl -pe 's/\e\[[0-9;]*m//g' | grep -aE '[0-9]{4}ms$'
```

The tests with their own timeout for this reason. Local times are from one
full `npm run test` on an Apple M5 Pro with Node 22.23.2; runner times are
ubuntu-latest, Node 22, over the five logs of 5e0bf3d, #127 and 5820f16 (two
green, three red attempts of identical code); green is the first range, red
the second. The three clip-sampler green ranges are over the eight-model unit
jobs of the three green runs of PR #219 (41207597802, 41210693459,
41211772728); their red ranges are still from 5820f16. The eight-model local
figures were measured at a load average of about 240 on 18 CPUs with other
jobs running, so they are not idle figures: the seven-model idle baseline was
1.1 to 1.8 s for the Run test, 0.34 to 0.47 s and 0.41 to 0.54 s for the two
others. The sampler has nine models since #281 (Wrenna's) and ten since #307 (Ysmeer's):
the three cases below gain one case each per model, which read 2.0, 0.62 and 0.77 s
(Wrenna) and 2.0, 0.68 and 0.83 s (Ysmeer) locally on Linux x64 (Node 24, a load average
of 3 to 7 and then 6 to 10) beside Durnhal's 1.9, 0.61 and 0.72 s, so the figures and the
timeouts stand.

- `packages/bots/test/allocation.test.ts`, "allocates under the limit per
  think in every scene": 1.6 s locally, 2.9 to 3.9 s green, 5.7 to 5.9 s red,
  timeout 15 s. With the settle of #133 (one window a scene on the runner): 4.8
  to 6.9 s over the three attempts of PR #184, the heap jobs 3.6 to 5.3 s, the
  timeout stays 15 s (twice 6.9 s is 13.8 s). With the two orb scenes of #225 (21
  scenes) the unit job reads 8.2 s (job 125568510485, 8152 ms), twice which is 16.3 s,
  so the timeout is 20 s; on a loaded machine (load average 25 on 6 CPUs) it read 16.4 s
  and failed the old 15 s. The "brimwick windup" scene of #187 (the 22nd) adds 1.2 s
  locally for the one window, well inside the budget. With Wrenna's scene (the 23rd) on a
  six-core Linux host: 3.55 to 3.75 s in the Maglev project, 3.8 to 4.0 s in the default
  tiers, and 14.2 to 14.7 s for a red run to the cap of the settle on Node 22.23.3 (the
  `{ slot, ex }` mutation; main's file reads 14.3 to 14.6 s there), so the timeout stays 20 s.
  With Ysmeer's three scenes (the 24th to 26th, 26 scenes after #307): 4.8 s on Node 24 in the default tiers, and
  4.6 s in Maglev and 4.8 s in the default tiers on Node 26.7.0, on a Linux host at a load
  average of 6 to 10. The unit job (run 43691427587, b2bab13, Node 22, a fast runner) reads 6.7 s,
  under the 10 s at which the timeout rule has no step left (6.7 s again in the second run), and the heap jobs read 2.9 s (Node 24),
  3.0 s (Node 26.7.0, default tiers) and 3.3 s (Node 26.7.0, Maglev alone); twice 6.7 s is 13.4 s, so
  the timeout stays 20 s.
- `packages/client/src/clip-sampler.test.ts`, "entering and leaving Run at
  every phase" (eight models): 2.5 to 4.0 s locally, 3.3 to
  7.2 s green, 3.3 to 8.0 s red, timeout 20 s.
- `packages/sim/test/toolkit-stress.test.ts`, "gives the same checksum when
  run twice": 1.05 s locally, 2.0 to 2.5 s green, 3.6 to 3.8 s red, timeout
  10 s.
- `packages/sim/test/rounds.test.ts`, "passes the match, collision, status,
  ability, -0, JSON and checksum oracles at every step": 1.1 s locally, 2.0
  to 2.4 s green, 2.5 to 3.6 s red, timeout 10 s.
- `packages/bots/test/bot.test.ts`, "matches the reference chain on random
  frozen states, to the centimetre": 1.0 s locally, 1.4 to 1.7 s green, 2.6
  to 3.0 s red, timeout 10 s.
- `packages/bots/test/allocation.test.ts`, "allocates only the path it plans,
  across arena01: the follower's whole plan step": 0.75 s locally, 1.6 to
  1.7 s green, 2.3 to 2.7 s red, timeout 10 s.
- `packages/client/src/clip-sampler.test.ts`, "with Attack, Cast and Hit over
  Idle and over Run" (eight models): 0.79 to 1.16 s locally, 1.0 to 2.7 s
  green, 1.1 to 2.6 s red, timeout 10 s.
- `packages/client/src/clip-sampler.test.ts`, "through Death from every
  state, and the snap back" (eight models): 0.91 to 1.25 s locally, 1.3 to 3.0
  s green, 1.1 to 3.0 s red, timeout 10 s.
- `packages/server/test/room.test.ts`, "keeps the settings and the choices,
  and lets the room play again": 1.8 s locally, 3.7 s on the runner (job
  121633905207, 779e504), timeout 10 s.
- `packages/server/test/room.test.ts`, "frees the seats of humans who were
  disconnected, moves the host, and calls empty() at the end": 1.6 s locally,
  3.7 s on the runner (job 121633905207, 779e504), 2.1 s on main before #204
  (job 122125510999), then 4.2, 5.05 (5049 ms) and 4.3 s with Durnhal's file
  (jobs 122175440820, 122182006132 and 122189679246); twice 5.05 s is 10.1 s,
  so the timeout was 15 s. With Durnhal's own profile (#211) it read 1.33 s
  (job 125514192190) and 1.76, 1.39 and 1.43 s (the three attempts of run
  41517296595); twice 1.76 s is 3.5 s, so the timeout is 10 s again.

Durnhal's file (#204) made the server field a Durnhal bot on the default range
profile in these matches and in both loopback specs, until #211 (step 1.3 of
roadmap #176, the bots half) gave him a profile. The loopback `beforeAll` is the row that moved. Timed
around its body on one machine, the 2v2 hook went from 1.1 s to 1.5 to 1.7 s
and the 3v3 hook from 2.5 to 3.1 s to 4.8 to 5.1 s, so the runner-to-local
ratio of the header of `loopback.test.ts` (4.5 s over 2.7 s) gave about 8.3 s
for the 3v3 hook. The runner was slower: the file took 17.0 s in job
122173425469 (rows about 4.1 s); on f07e9df the 3v3 hook failed with "Hook
timed out in 15000ms" (job 122175440820, the file 28.7 s with the 3v3 rows
skipped); and with a 20 s timeout on 0d986a7 the file took 24.3 s and its two
rows 5.9 s (job 122182006132), so the two hooks took 18.4 s and, by the local
split of 1.6 s to 5.0 s, the 3v3 hook about 14 s; on 1019df2 the file took
32.6 s (job 122189679246), so the hooks took about 24 s and the 3v3 hook about
18 s. The log has no time for a `beforeAll`. Twice that is above the 20 s top
of the rule, so the hook takes the 60 s of the long-match precedent below and
its work is not cut (decision 4 on issue #203). The same job read 5.74 s for
the 3v3 row "matches a local sim of the same seed, kits and inputs at every
tick" (2.19 s for the 2v2 one; main read 3.2 s and 1.5 s), past half of its
10 s, so the loopback rows take 15 s, set on the `describe.each` for both
specs. The room row "frees the seats" is the other one that moved, in the list
above; "keeps the settings and the choices" took 0.44 s locally and 0.95 to
1.4 s on those runners, inside its mark.

The energy orb (#224) is on in these matches too, since the Room sets `energyOrb`
for every arena with a point. It moved no hook: `loopback.test.ts` took 10.2 and
10.6 s with the orb on and 10.5 and 11.3 s with the line out, in two runs each
on one machine (this one is slower than the 8.8 to 9.1 s of the author's), so
the 60 s hook and the 15 s rows stay. The orb adds one comparison per step; a
round that reaches 17 s emits two events. `loopback-orb.test.ts` plays up to
the first pickup in a `beforeAll` (20 s, the top of the rule; about 1 s for the
file locally, the runner being 3 to 4 times slower), and its non-vacuous row,
which plays 3000 frames with no orb, has a 15 s timeout.

The re-read with Durnhal's profile (#211), by the rule above. The hook bodies
were timed by a console line (a commit of its own, removed again) in the unit job
of 07464a5, three attempts of run 41517296595 (jobs 125524240852, 125528394943
and 125531597608): the 2v2 hook 5.27, 3.91 and 3.70 s, the 3v3 hook 18.23, 13.57
and 13.39 s, the file 30.8, 23.0 and 22.1 s, the rows 1.68, 1.25 and 1.27 s
(2v2) and 5.39, 4.07 and 3.59 s (3v3). Twice the slowest hook is 36.5 s, above
the 20 s top of the rule, so the `beforeAll` keeps 60 s; twice the slowest 3v3
row is 10.8 s, so the rows keep 15 s. The room row "frees the seats" read 1.33
s (job 125514192190) and 1.76, 1.39 and 1.43 s, so it takes 10 s (the rule: twice
1.76 s is 3.5 s). The profile does not make the hooks faster than the default
one did: on one machine (Linux x64, Node 22.23.4, load about 5) they took 3.7 and
10.9 s with it and 3.5 and 8.9 s without (his three profile rows left out), and
the file read 16.1 to 30.8 s on the runner in the five jobs of the branch
(runs 41514425270 and 41516291837 read 17.9 and 16.1 s) against 17.0 to 32.6 s
before.

Ysmeer's file (#271) sorts last, so she is the last roster seat: the 3v3 guest of
`loopback.test.ts` and the second player of the 2v2 rows of `room.test.ts` (the
lines that pick `roster[roster.length - 1]`) now play her. No bot plays her, the
bot seats stay the first five of the roster, and her fused areas and end areas
cross the codec for the first time. Timed on one machine (Linux x64, Node 24.22.3)
with the hook bodies timed by a line that was removed again, with her file and
with it moved out of `data/kits`: the 2v2 hook 2.0 against 1.9 s and the 3v3 hook
7.8 and 7.7 against 4.6 and 4.4 s, the loopback file 13.0 and 12.9 against 8.8 and
8.7 s, and `room.test.ts` with the loopback file 13.0 against 9.0 s. The runner
read slower than that machine, by the unit job of this change (run 43596034449,
Node 22.23.4): the loopback file took 29.0 s, against 13.0 s locally (about 2.2
times) and against 16.1 and 21.8 s on the last two pushes to main (runs
43594168597 and 43551194321), and the rows "matches a local sim of the same
seed, kits and inputs at every tick" read 1.16 s (2v2) and 4.05 s (3v3). The log
has no time for a `beforeAll`, so the 3v3 hook is derived: the file less the two
rows is 23.8 s, and less the 2v2 hook at 2.2 times its 2.0 s locally (about 4.4
s) leaves at most about 19 s: an upper bound, because the file time still holds
the 18 other rows (nine a spec, of ten), which the log does not print. That is
under half of its 60 s, so the rule needs no second pass, and the 3v3 row's
4.05 s is under half of its 15 s. The ratio of the
header of `loopback.test.ts` (4.5 s over 2.7 s, about 1.7) underestimated the
runner here, as it did for Durnhal's file above. No timeout moves.

`tools/balance/harness.test.ts` "plays 36 cells over the shipped data" (the four
v1 kits) has a 200 s timeout (150 s before arena03 of #238, and 120 s before the
dodge of #137), and it is the
thinnest margin in the suite: 30.7 s locally with the third arena (22.4 s on two,
18.6 s before the dodge), 47.3 to 59.6 s on
the runner before the dodge and 62.4 s after it (job 117369238607), so about 85.5 s
with the arena's third more (62.4 x 30.7 / 22.4). By the rule,
twice the slowest runner time is 171 s, so the timeout is 200 s, which is 29 s
over it; the test sits at 43 percent of its timeout.

The seeded matches of `packages/bots/test/ondrel.test.ts` (ten cells),
`brimwick.test.ts` (eight) and `durnhal.test.ts` (twelve, #211) play each cell to matchEnd under the press oracle and
have their own timeouts too: 60 s a cell and 30 s for each of the three long
start-edit runs (the long-match precedent of `lumeth.test.ts`, which has 120 s;
the two Reed Screen runs of 120 ticks take 0.5 s on the runner and have none). A
cell takes 2 to 5 s locally (Apple M5 Pro, Node 22.23.2; a file alone 27 to 40
s) and 7.0 to 25.4 s (Ondrel) and 7.2 to 22.2 s (Brimwick) on the runner,
ubuntu-latest, Node 22 (job 121726022078 of 056def8, with the other long files
running beside them); twice the slowest is 50.8 s, so 60 s. The long start edits
read 7.1 s (Drowned Ground) and 10.0 and 10.4 s (Grand Finale) there, and 11.5,
9.4 and 8.5 s in job 122125510999; twice the slowest is 23 s, above the 20 s top
of the rule, so they keep the 30 s of the long-match precedent. The two files
take 161 s and 120 s of job 121726022078, beside `lumeth.test.ts` (117 s) and
`headless-kits.test.ts` (95 s), and the unit job went from 2 min 24 s on main
(4cfe695) to 5 min 49 s (305 s of Vitest). On main it reads 6 min 4 s at bce9662
(job 122194680307, 320 s of Vitest: `ondrel.test.ts` 154 s, `lumeth.test.ts` 125
s, `brimwick.test.ts` 120 s, `tools/balance/harness.test.ts` 90 s,
`headless-kits.test.ts` 90 s), 61 percent of the then `timeout-minutes: 10`. One
test's runner time has spread 2x in a day (2.9 to 5.9 s, see Check suite), and a
day that slow for the whole job would have passed those 10 minutes from 5
minutes on, so the job kept less than that margin. The trigger: once a unit job
on main passes 12 minutes (720 s, 8 minutes until #285), no test is cut. It
calls for the list rule of the Check suite section first, then a second job or a
larger runner, which need the owner; the run order and the fourth worker were
used up on #285, with the figures there, and the limit and the trigger were
re-sized together there, with the reason. The cost of the cells is the price of
the coverage, and #285 decided to keep it.

`durnhal.test.ts` (#211) has the same timeouts, set by the same rule. A cell
takes 4.3 to 10.3 s locally (Linux x64, Node 22.23.4, load about 4, the file alone
66 s) and 5.2 to 17.1 s on the runner over the three attempts of run 41517296595
of 07464a5, 3.3 to 7.3 s in an earlier job (125520587212): twice 17.1 s is 34.2 s,
so 60 s. The Last Bastion run read 10.9, 6.1 and 8.5 s (twice the slowest is
21.7 s, above 20 s, so 30 s); the two Aegis Line runs of 120 ticks 0.34 to 0.46
s, with no timeout. The file took 155, 107 and 113 s of those attempts. The unit
job of that commit took 449, 342 and 336 s (Vitest 370, 272 and 271 s), against
373 s (Vitest 295 s) on main at 88b5603 (job 124649346673); the first attempt ran
on a slow runner (`ondrel.test.ts` 147 s against 99 and 104 s) and stayed under
the trigger, which was 8 minutes (480 s) at the time, at 94 percent of it. The
two pushes before it, without and with the file, took 230 and 254 s (the second
one red on a melee-key list that this package then extended).

The seeded orb matches of `packages/bots/test/orb-match.test.ts` (#225: two cells, a
Quillon and a Hargrim against a Lumeth and a Hargrim on each arena, with the energy orb
on, 3 rounds to win) had the timeout of the cells above, 60 s a cell. A cell took 3.7 s
locally (a Linux x86 host, Node 24.22, with little else running) and 23.5 and 23.7 s (arena01)
and 21.0 and 26.6 s (arena02) on the runner (jobs 125568510485 and 125574546646 of runs
41530318344 and 41532073021, the file 44.5 and 50.3 s beside the other long files), so
twice the slowest was 53.2 s and the timeout stayed 60 s. The unit job of the draft pull
request read 7 min 11 s and 7 min 24 s (347.8 and 353.0 s of Vitest over 146 files) with
them. #187 re-read the scan and moved the cells to the Lumeth mirror (its rounds are long
enough for the orb rounds; the Quillon v Lumeth pair of #225 then read exactly half on
arena01): 8.0 and 6.2 s locally, the arena01 cell's rounds longer than the old pair's, so
the 60 s timeout still covered twice the slowest runner time then recorded.
After #476, arena02 grew from 9,167 to 12,736 ticks. #483 records
17,819 ms on main at `6608425` (job 153426127690) and 32,767 ms after
#476 (job 153434462835). Twice the slowest runner time is 65,534 ms.
Both orb matches now use 90 s per case. They are the only matches the
package commits (the optional orb-on determinism row was left out for the unit
job's time), and the job was to pass the 8 minutes the trigger was then, once the
unit job of #230, which read up to 449 s, merged with them (#285 re-sized it to
12 minutes).

The Wrenna cell (`wrenna.test.ts`, one seeded 2v2 match) read 11.0 s on the runner
(unit job of run 43544274291, 9fe3ec7). Twice that is 22 s, above the 20 s top of
the rule, so it keeps the 60 s timeout of the long-match precedent.

The Ysmeer cell and her free-play run (`ysmeer.test.ts`, #307) have the timeouts of the cell
above, 60 s and 30 s (the long-match precedent and the start-edit precedent of
`durnhal.test.ts`). Locally (Linux x64, Node 24.22.3, load average 6 to 10) the cell takes 5.1 s and
the run 4.4 s, the whole file about 10 s. On the runner (unit jobs of runs 43691427587 and 43692315600, fast
runners: typecheck 15 and 16 s, Node 22) the cell read 8.8 and 8.0 s and the run 7.3 and 8.0 s, the file
16.2 and 16.1 s. The
slowest cell read 8.845 s, so twice it is 17.7 s, but runners differ by about 1.4, which makes 24.8 s on a slow one, above the 20 s
top of the rule, so the cell keeps its 60 s and the run its 30 s (as `wrenna.test.ts` and
`durnhal.test.ts` do). The three sampler cases for her read 5.2, 1.6 and 1.6 s there, against
Wrenna's 4.0, 1.7 and 1.9 s: twice her slowest, 5.160 s, is 10.3 s, under the 20 s of the first and the
timeouts stand.

## Test types

- Unit tests (Vitest): sim math, collision, statuses, abilities, match flow,
  replay fixtures with checksums. See [simulation](simulation.md).
- The sim's scripted fixtures: `scripted-arena01-2v2.json` (combat),
  `scripted-abilities-arena01-2v2.json`, `scripted-rounds-arena01-2v2.json`
  (match flow, orb off), `scripted-orb-arena01-2v2.json` (#218, the only one
  with `energyOrb`, played by `orb-fixture.test.ts` and covered by its own
  coverage test; the other fixtures leave the key out, so they keep their
  checksums) and the roster fixtures, one per kit. `orb.test.ts` holds the unit rows
  of the orb: the switch, the warning and pickup ticks, the cap, the draw for a
  tie across seeds 1 to 32 and the point's validation. `counter.test.ts` (#227)
  holds the unit rows of the on-hit counter with test kits, so a rule is tested
  apart from any shipped kit: the build per hit and its cap, each pinned reading
  (EX, shield, invulnerable, pulses, dead caster, no cast), the decay boundary,
  the frozen pause, the round reset and a run that equals the same run without
  the declaration, counter keys stripped. Wrenna's real kit (#270, the first
  with a counter) is pinned in `roster-kits.test.ts`: Focus build and decay, and
  both spends. The ability oracle of `ability-watch.ts` knows the cooldown
  verb: a slot that did not start a cast loses one tick, and the slot a fired
  `consumeCounter` names also loses its verb per stack held before the step,
  never below 0. Only the first spend of a step cuts, as it takes the whole
  counter, and a cut by a windup cast that fired before the named slot's own
  cast started in the step is skipped, because the new cast resets the slot.
- Integration tests: bot-versus-bot headless matches. See [bots](bots.md).
- The client's energy orb tests (#224): `orb-view.test.ts` plays the standard 2v2
  with the orb on, on the real sim and the real feedback and sound routing, in
  the order of one frame of `main.ts`. It pins the modes against the events and
  the off-by-one of the round clock (the state that emits `orbSpawn` reads 1021,
  the view shows the orb from the state that reads 1200, one step before the
  first that can take it), the feed line of kind orb that names champion 0, the
  warning sound once a round and none for the pickup, and an orb nobody takes
  hidden at `roundEnded` and shown again in the next round. The rows of
  `kill-feed.test.ts`, `hud.test.ts` (the line, and its rewrite when a slot
  changes kind), `feedback.test.ts` (the routing, integers only, no tallies)
  and `audio.test.ts` (six voices) are its units. `match-setup.test.ts` pins
  that the standard match gets the orb (and the sandbox does not), and its
  `playToTheEnd` plays with it, so the `*_END_TICK` rows are the match the page
  plays: they did not move with the orb on while the bots ignored it (5476, 5381, 10 470
  and 11 903 on the bots of #213), and three of the four moved with the bots of #225, which contest
  it (5476, 5794, 7557 and 8780), so each match logs the warnings and pickups it saw. Every other client unit test is orb-off.
- Balance harness tests (the `tools` Vitest project, `tools/**/*.test.ts`): the
  pairings, fills and the seed schedule (28 and 4 seeds at nine kits), the cell plan (a
  seven-name kit list gives 21 pairings and 126 cells over three arenas, with 5 and 20
  fills, played by nothing; the shipped data has nine kits, 36 pairings and 7 and 42
  fills), the orb wiring (the nine-kit roster, each arena's loaded point,
  and `matchConfig` set and left out),
  `playMatch` against a reference loop with the arena orb, the aggregation and
  the report text, the
  one-mode `--check` on synthetic blocks, and the CLI's flags. They run in
  `npm run test` with the other projects and play 1 or 2 seeds, not the full
  report; only the CLI row plays nine-kit cells (756 matches, one seed of the 2v2
  mode, 108 rows, with the orb on; on the loaded check box the timeout is 600 s), the 3v3
  success path is a
  36-match row on the four v1 kits (with the orb, timeout 180 s; the CLI's 3v3 row at six
  kits is 360 matches, so
  it was replaced, not given a longer timeout). The CLI's error rows pin the
  message of each rule, so a parser that rejects `--mode 3v3` fails them; the case spawns the CLI ten
  times in a row and has a 20 s timeout (3.3 to 3.5 s alone, 4.5 to 8.7 s on a host at load 38 to 72, #426). Two
  smoke rows play Brimwick v Ondrel at seed 1, one match a mode, to a decision.
  One `playMatch` row plays the match of #123 (Quillon v Skerrow, 3v3, arena01,
  seed 6) and asserts that it ends in a decision, with no end tick. The same
  project holds the fixture search's tests (`tools/fixtures/*.test.ts`): the
  format against the committed bytes, the pure search cases, the reproduction of
  the roster fixtures and the CLI (see [Fixture search](#fixture-search)).
- Protocol tests (the `protocol` Vitest project, `packages/protocol/test`): the
  round trips and one golden text of all sixteen messages, the key-order and
  stray-field tests, a reject table with the edge pair of every bound, and a
  3v3 on arena02 whose snapshots, spliced and decoded, rebuild to the live
  `checksum` (with checks that it saw a projectile, an area, a status, and
  snapshot ticks with and without events). See [online](online.md).
- Trace parser tests (the `tools` Vitest project, `tools/trace/parse.test.ts`,
  #328): trace lines in, rows out, with no browser and no file: a drop that
  never recompiles, one recompiled in its own window, a compile before the drop
  line, an OSR compile, a mark followed by a lazy bailout, the window a line
  belongs to, names outside `packages/bots/src`, the ambiguous names, the
  warm-up and match ends, `botsNames` on source snippets, the format, and five
  lines as Chromium 153.0.8010.12 printed them. The command itself,
  `npm run trace`, starts a browser and is manual: no workflow runs it, and
  Playwright does not collect `tools/` (`testDir: 'e2e'`). It is Linux-only:
  Chromium block-buffers its output at 4096 bytes on a pipe, which would date
  a trace line to a later window, so the runner preloads coreutils'
  `libstdbuf.so` (`LD_PRELOAD`, `_STDBUF_O=L`) and refuses to run without it.
  The log's header line names the buffering mode.
- Server tests (the `server` Vitest project, `packages/server/test`): the
  input queue, the step clock and the data loader, the lobby rules as pure
  functions, the Room's lobby and loop rows, the bad-message counter, the
  two-way `Difficulty` check (its compile-time rows are checked by
  `tsc -p tsconfig.tools.json`, since Vitest does not typecheck) and the
  loopback test: a 2v2 on arena01 and a 3v3 on arena02 through the codec, with a
  checksum match at every snapshot, complete event batches, a local run of the
  same seed and inputs that reaches the server's checksum at every tick (and a
  run at another tier that does not), and a sha256 over every text in both
  directions that is the same across two runs. It pins no end tick, winner or
  champion list. It plays to two rounds won, not three, and took about 5.5 s
  locally and 11.5 s on the runner (job 121656797139, de0ef18) before
  Durnhal's file; with it the file takes 8.8 to 9.1 s locally (5.1 to 5.6 s on
  the same machine without it) and 17.0 to 32.6 s on the runner (jobs
  122173425469, 122175440820, 122182006132 and 122189679246, see the timeouts
  above); at
  three rounds it took 14 s locally and 29 s on the runner (job 121633905207).
  Since #224 the Room's matches have the orb on, as the product does (the
  local reference run reads `energyOrb` from the observed config, so the
  comparison covers it), and `loopback-orb.test.ts` walks a human on team A to
  the orb point of arena01 with three humans standing still and no bot (a bot
  profile, Durnhal's since #211, hunts and kills the walker in about 500 ticks,
  before the orb is up, so the room has four humans): both clients' `matchStart` carries the table's point, `orbSpawn` and
  `orbTaken` arrive once each in the round of the pickup at the server's tick
  and equal to the server's copies, the state rebuilt at the first snapshot
  after the pickup has the orb taken and the taker's energy of the event, every
  snapshot rebuilds the server's checksum, and a data set with no row for the
  arena (the non-vacuous row) gives no `energyOrb` key and no orb events. The
  data test has the shipped points, the empty table for a directory without
  `orbs.json` and the `Invalid orb table` throw. See [online](online.md).
- Socket tests (the same project, #433): `socket.test.ts` starts the router on
  port 0 and forks real room children (`test/room-child-fast.ts` where a match
  must play in seconds: a clock ten times the wall clock, one round to win, and
  seeded entropy for the checksum row; the production entry where it does not).
  A host and a guest who joined by code play a 2v2 to `matchEnd` against two
  bots with inputs, and the child's pid is gone after they leave (checked right after
  `closed`, which the router sends only after the exit, see below). A seeded match
  in the child has the checksum of the in-process `Room` at every snapshot (its
  entropy was seen to fail the comparison when the in-process seed differs).
  A quiet socket that answers the router's ping stays past the idle time, one
  that does not (`autoPong: false`) is closed, and a pong does not extend the
  time for the first message.
  Rows for each refusal and close of the router (the congested close through
  `congestionBytes: -1`, a child in `test/room-child-rogue.ts` that
  addresses another room's socket, and a child in `test/room-child-empty.ts`
  that says `empty` and stays alive, so the cap `roomFull` row counts a running
  child and not a code in the table), a start on a taken port (`EADDRINUSE`), and an `afterEach` that closes the clients,
  waits at most 30 s for every room to end, and fails any test whose room does not
  or leaves a child alive. A write that finds the child's channel shut (EPIPE: a `close`
  that reaches the child while it disconnects) makes the child report an `error` before its
  `exit`. The router used to end the room on that error, so on a loaded host the `closed` event
  named a child that was still alive for a few milliseconds, which broke the documented order
  (`closed` comes after the process has exited, `close()` resolves once the children have
  exited: `router.ts` `RoomEvent`, online.md) and failed `expect(alive(pid)).toBe(false)` right
  after `roomClosed` (run 49426526756 on the runner, twice: the `plays a match` case and the
  alive check after `router.close()`; under load 1 run in 50 on a six-core host at load
  average 45, with an EPIPE on that pid in the log, #451). The router was the thing that broke,
  so `router.ts` now drops only the code at an `error` (as at `empty`) and leaves the end of
  the room to `exit`; a child with no process left at the error (no pid, or an exit code or
  signal already set) ends it there, because Node says `exit` may or may not follow an error.
  `router-child-error.test.ts` wraps `fork` (`vi.mock`) to reach the real child and emit the
  `error` on it: the code is dropped and no `closed` comes while the child lives, `closed`
  comes after its exit, and `close()` waits for it (these three failed on the old router: a
  `closed` event with the child alive); a fake child that has an exit code or a signal ends its
  room once at the error and sends no exit (it passed on the old router, and pins the branch).
  A failed spawn (no pid) is the case `create` already refuses with `roomFull` before it
  registers a room, which no test fakes. `socket.test.ts` checks `alive(pid)` right after
  `roomClosed`, which the router now guarantees. Beside it:
  `room-code.test.ts`, `ipc.test.ts` and `congestion.test.ts` (the Room's `congested` flag on the
  loopback). The file takes about 10 s locally.
- E2e tests (Playwright, `e2e/*.spec.ts`): the client loads, renders the arena
  and responds to input; each spec writes its screenshots to the test output
  for human review (the live probe spec has no picture).
- Asset validation: `validate_glb.py` over `assets/models/` and
  `validate_realistic.py` over `assets/realistic/`. See [assets](assets.md).
- Strict TypeScript, ESLint with the dependency-boundary rule. See
  [packages](packages.md).

### Realistic roster coverage

The test list of the realistic roster milestone (`docs/superpowers/specs/2026-12-22-realistic-roster.md`). `C` is
`packages/client/src`. The `realistic.spec.ts` tests that step the match pause the clock before the page loads and run
frames through `__runProbeFrames` with the GPU left out, so the same input gives the same match; they compare the drawn
skeleton with the export's own clips, loaded in the test.

| Item | Tests |
| --- | --- |
| Existing classic rendering | `e2e/realistic.spec.ts` "the default address downloads nothing realistic", and the classic e2e specs (`scene`, `match`, `combat`, `walk`) |
| Existing realistic Hargrim rendering | `e2e/hargrim.spec.ts`, `C/realistic/pose-fixture.test.ts`, `C/realistic/animator.test.ts` |
| Quillon activation | `C/realistic/roster.test.ts`, `C/realistic/profile-quillon.test.ts` "the pinned export loads", `realistic.spec.ts` "the select keeps the setting into a 3v3 with every realistic champion" |
| Combined realistic rendering | `realistic.spec.ts` "the select keeps the setting ...", `realistic-probe.spec.ts` (Quillon with Hargrim) |
| Duplicate champion instances | `C/load-views.test.ts` "binds duplicate ... slots with one asset request", `realistic.spec.ts` "in 3v3 two Quillons pose apart ..." |
| Independent skeleton animation | `C/realistic/load.test.ts` ("loads the pinned pair once and gives duplicates their own skeletons over shared resources", "gives two clones of one champion their own poses at the same time"), `realistic.spec.ts` "in 3v3 two Quillons pose apart ..." |
| Shared resources | `load.test.ts` "loads the pinned pair once and gives duplicates their own skeletons over shared resources" |
| Missing and malformed asset fallback | `load.test.ts` ("releases an asset that parses but lacks ...", "falls back before parsing unrecognized bytes"), `load-views.test.ts`, `realistic.spec.ts` "... costs only that champion its realistic look" |
| Stalled asset download | `load.test.ts` "gives up on a GLB whose ... stalls when the download limit ends, and closes the request", `realistic.spec.ts` "a Quillon GLB whose ... stalls costs only her realistic look, and the round starts" |
| All ability mappings and EX variants | `profile-quillon.test.ts` "each cast plays its clip", `animator.test.ts` ("plays from event ticks ...", "an EX without its own clip uses the slot clip"), `realistic.spec.ts` "every cast of a realistic Quillon plays its clip ..." (all nine in the browser) |
| Moving casts | `animator.test.ts` "keeps both palms on the hammer through moving strikes ...", `profile-quillon.test.ts` ("the legs run again after a locked cast", "over every clip, direction and interrupt"), `realistic-probe.spec.ts` |
| Projectile release timing | `profile-quillon.test.ts` ("each cast plays its clip", "the launch anchor is where the manifest says ..."), `C/launch-flash.test.ts` ("the place of a flash", "fades and shrinks within a tick"), `realistic.spec.ts` "every cast ... flashes on its release tick" |
| Teleportation | `profile-quillon.test.ts` "Skip leaves the root alone", `realistic.spec.ts` "Skip puts the view where the simulation is from the next tick on ..." (whole ticks; a frame inside the tick of the cast still slides, see `docs/realistic-roster-playtest.md`) |
| Interruptions | `animator.test.ts` ("a dead champion ignores a cast and an interrupt", "stopping a moving champion's full-body clip ..."), `profile-quillon.test.ts` ("a cut-off cast does not twirl the rod", "an interrupt returns to guard or run", "a hit does not replace a cast") |
| Death and round restart | `profile-quillon.test.ts` ("death holds its last pose", "a round reset clears a cast in progress"), `realistic.spec.ts` "... the dead hold their last pose and the next round starts in guard" |
| Fog visibility | `launch-flash.test.ts` ("ends for good when its champion goes into the fog", "a champion the team does not see"), `realistic.spec.ts` "an unseen realistic enemy has no view or bar ..." (no enemy fires while unseen there, so the flash is left to the unit tests) |
| Health-bar readability | `C/realistic/bar-sweep.test.ts`, `C/health-bars.test.ts`, `realistic.spec.ts` ("a mixed match shows the realistic and the classic bar ...") |
| Resource cleanup | `load.test.ts` "releases each shared resource once and every clone's skeleton ...", `load-views.test.ts` "releases every realistic asset once when a classic model fails to load", `realistic.spec.ts` "leaving the page releases every realistic geometry ..." |

### The realistic champions

`C/realistic/champion-checks.ts` declares what every champion on the shared
player must pass, against its real export, manifest and kit: the pinned export
loads, each cast and EX plays its clip on the kit's tick, the flashes are
exactly the casts that fire a projectile, the launch point, the grips, the
largest joint step (reversals and a cast cutting off the last one included),
landing, interrupt, the legs after a locked cast or a dash, hit, death, round
reset and weapon scale. A champion's own test file calls it once
(`profile-lumeth.test.ts`), with its named exceptions. `bar-sweep.test.ts` has one
test per champion for what its bar may not hide. `e2e/realistic-roster.spec.ts`
plays every cast of each in the sandbox, and `e2e/realistic-support.ts` holds
what it shares with `realistic.spec.ts`. In `realistic.spec.ts` the tests about
a mixed match answer Lumeth's files with a 404.

### Nine realistic champions coverage

The acceptance points of `docs/superpowers/specs/2026-12-23-realistic-champions.md`, "Done means" and R1 to R6. `C`
is `packages/client/src`. "shared checks" are `C/realistic/champion-checks.ts`, run by each champion's
`profile-<id>.test.ts` (Hargrim's and Quillon's own tests stay as they were).

| Point | Tests |
| --- | --- |
| All nine picked and played offline; classic the default, online classic | `e2e/realistic-roster.spec.ts` "each of the nine, picked in the select, ...", `C/realistic/roster.test.ts` ("online stays classic", "stays classic without the exact value"), `realistic.spec.ts` "the default address downloads nothing realistic" |
| A missing, broken or stalled export costs only that champion its look | `realistic-roster.spec.ts` "... only <id> of the 3v3 is classic" (nine) and "with four exports, a stalled GLB of ..." (one, two), `realistic.spec.ts` "... costs only that champion its realistic look", `C/realistic/load.test.ts`, `C/load-views.test.ts` |
| Every cast and EX plays its clip and releases on its kit tick | shared checks "each cast plays its clip on the kit's tick", `realistic-roster.spec.ts` "every cast of a realistic <name> ..." |
| Landing, interrupt, death, round reset for the seven | shared checks ("lands on time and early", "an interrupt returns to guard or run", "death holds its last pose", "a round reset clears a cast in progress") |
| Hargrim and Quillon unchanged | `C/realistic/pose-fixture.test.ts`, `profile-quillon.test.ts`, `e2e/hargrim.spec.ts`, unedited |
| A browser test over all casts of each new champion, and picture sheets | `realistic-roster.spec.ts`; the sheets are made by the capture script of the evidence directory, outside Git |
| R1 weapon visibility | `profile-durnhal.test.ts` (throws), `profile-wrenna.test.ts` (arrow), `C/realistic/animator.test.ts` ("a blend never scales a weapon", "a round reset shows a hidden prop at once"), two browser tests in `realistic-roster.spec.ts` |
| R2 launch points | shared checks ("flashes are exactly the casts that fire a projectile", "the launch point is where the manifest says"), `C/launch-flash.test.ts` ("launches from the midpoint of two joints"), `tools/blender` `test_launch_and_free_ticks` |
| R3 teleports | `C/interpolate.test.ts` (all four teleports, blocked, others moving, fog), `e2e/teleport.spec.ts` (view, bar, camera, both looks) |
| R4 Skerrow's legs at tick 30, Ysmeer's exception, Wrenna's fingers, Last Bastion | `profile-skerrow.test.ts` and shared checks "the legs run again", `profile-ysmeer.test.ts` (`jumps`), `C/realistic/string-hand.test.ts` and `profile-wrenna.test.ts`, `profile-durnhal.test.ts` ("plays to its end ...", "ends when he walks after the hit ...") |
| R4 health bar sweep for all nine | `C/realistic/bar-sweep.test.ts` |
| R5 cost of start, download, frames and resources | `npm run bench:realistic` (below), `tools/realistic-benchmark.test.ts` for its stops; disposal in `load.test.ts`, `load-views.test.ts`, `realistic.spec.ts` and `realistic-roster.spec.ts` "leaving ..."; the stalled download as above |
| R6 allocation | `e2e/realistic-probe.spec.ts` (limits unchanged) |

### The realistic benchmark

Manual, on any machine with a checkout; CI neither runs nor builds it.

```bash
npm ci
npx playwright install chromium
npm run build
npm run bench:realistic -- --headed --out test-results/benchmark
```

It serves `packages/client/dist` with Vite's preview and plays the production
page: classic, the default line-up realistic, and four exports with Brimwick
(the largest file) and with Wrenna (the most work per frame) as the pick, three
runs each. A run loads the match in a new browser context (cold), again in the
same page (warm), and times 600 frames from tick 360 (240 on a software
renderer), the human standing still. A second pass switches Chromium's frame
limit off. It writes `benchmark.md` and `benchmark.json`, and stops with a
reason when a champion fell back, a response failed, the page reported an error,
frames are missing or the tick window is wrong, or the build is older than the
sources. `--frames <n>` and `--only classic|default|brimwick|wrenna` shorten it.

Use `--headed` for numbers of a real graphics card: a headless Chromium may
render in software, and the report says so when it does. The viewport is
1280x720 at pixel ratio 1.

## Balance reproduction

`npm run balance` plays all 39 312 matches of the nine listed kits for the report in
[balance.md](../design/balance.md) and writes its block, each bot with its team's
sight; `-- --check`
regenerates the block in memory and exits 1 when it differs from the committed
one (the head line is not compared), `-- --out <file>` writes the block to a
file and `-- --seeds N` plays the seeds 1 to N in every mode played, instead of
the schedule (about 200 matches a cell: seeds 1 to the largest even number at or
under 200 over the cell's fills, per mode). `-- --mode 2v2|3v3` plays one mode;
it needs `--out` or `--check`, and with `--check` compares that mode's cell rows
and budget-hit lines only. `-- --vision sight|full` says what the bots read:
`sight`, the default, is their team's sight with a memory of 5 s; `full` is the
whole state, the play before the fog of war (#454), for a comparison with
`--out`. The text of the block names the sight, so `--check` needs the vision the
block was written with (a `--check --mode` compares rows, not the text of the block). It needs Node 22.15 or later, for
`module.registerHooks` (see `tools/balance/register.ts`), which is why the
`engines` field of `package.json` reads `^22.15.0 || >=24`. It is not in
`npm run check`: the full run of the nine kits now listed plays 39 312 matches
(216 cells, at 28 seeds a 2v2 config and 4 a 3v3 config). The committed block
is the one played with the sight (#454); that run took 11789.5 s (196 minutes)
on a shared 6-core Linux host at a 1-minute load average of 1 to 55 (mean 30,
measured; the load is most of it: `--vision full` took 11232.6 s in the same
window, and the sight costs 9.2 percent more CPU). The nine-kit report of #327
(full vision, the block of `b6978fa`) took 7511.9 s (125 minutes) on the same 6-core host,
also under load, a dated figure and not what the default run takes now (balance.md
section 7 has the hosts and the loads). It plays every kit of `HARNESS_KITS` in
`tools/balance/inputs.ts` (the kits it lists, so a kit file added to the
directory joins the report by being listed there; Durnhal joined them at his
step 1.3, #244, Wrenna at her step 3.4, #281, and Ysmeer at her step 4.3, #307,
so every kit file is listed). Every
cell plays the standard match, so it sets the arena's orb
point from `data/orbs.json` (spec section 6).

`.github/workflows/balance.yml` runs `npm run balance -- --check --mode <mode>`
on a runner, one job per mode (`workflow_dispatch` only, so it never runs on a
pull request or a push). It can be dispatched with
`gh workflow run balance.yml --ref <branch>` once the file is on the default
branch. The whole run was 12 to 16 minutes at four kits (measured on the runner). At seven
kits with the orb and three arenas it was about 31 minutes locally by match
count, not measured (2v2 11.2, 3v3 19.5, 12 600 matches each), and the two
runner jobs of its PR (#257) took 34 min 18 s and 57 min 55 s.

Measured at nine kits (#327, run 45402308044, one dispatch on `7f4d51b`, both
jobs successful): the 2v2 check step `played 21168 matches in 2876.1 s` (47 min
56 s, the job 48 min 25 s) and the 3v3 check step `played 18144 matches in
5868.4 s` (97 min 48 s, the job 98 min 3 s). The two jobs run side by side, so
the run took as long as the 3v3 job. Before that run the nine-kit time was an
estimate by match count, not a measurement: the six-kit three-arena 8.0 and
13.4 minutes, scaled by the match counts (21 168 in 2v2, 18 144 in 3v3), give
18.8 (2v2) and 28.1 (3v3) locally, about 47 together, and 2.9 to 3.1 times that
on a runner was about 55 to 58 (2v2) and 82 to 87 (3v3). The measurement fell
outside both ranges (2v2 below, 3v3 above), so the factor of 2.9 to 3.1 does
not hold at nine kits (2.55 and 3.48 against the local estimates). The local
run of #327's block (full vision) took 7511.9 s on a shared host and is in balance.md
section 7, with the later run of the block played with the sight.

The jobs have `timeout-minutes` of 150 (2v2) and 290 (3v3). The sizing rule is
twice the measured check time (the failure step plays the mode again), plus a
margin of at least 25 percent, rounded up to the next multiple of 10 minutes,
under the 6 hours GitHub allows a hosted job: on #327's runner times 3v3 was
97.8 x 2 x 1.25 = 244.5, so 250 (up from 220, which was sized from the estimate:
175 x 1.25 is 218.75 before rounding, and the measurement broke it), and 2v2 is
47.9 x 2 x 1.25 = 119.8, so the rule gives 120 and 150 stays, above the rule.
Those times are of the full-vision block of #327. The committed block is played with the
sight, which costs 9.2 percent more CPU, and has not run on the runner, so the 3v3
timeout was raised to 290 (#461) as an estimate and not a measurement:
97.8 x 1.158 x 2 x 1.25 = 283, so 290, with 1.158 the CPU of the sight run
over that of #327's run (balance.md section 7); 2v2 holds at 150 (47.9 x 1.092 x 2 x 1.25
is 131, so 140). The runner run of #356 will measure the real times, and the timeout is
resized from them. A timeout value does not change what the run computes, so the run
stays valid for the block.
The committed block is the one played with the sight (#454), which replaced the nine-kit
report of #327 (full vision), so `npm run balance -- --check` and the manual workflow
compare a fresh run of the nine kits with it. It predates the recoverable health band
(#354, rules.md section 5), so `--check` fails until #356 regenerates the block. The
seeds are never lowered to fit the runner. The runs on record are in
[balance.md](../design/balance.md#7-how-to-regenerate).

## Fixture search

`npm run fixtures:search -- <kit> [--out <file>] [--max-attempts N]` searches
the scripted roster fixture of `data/kits/<kit>.json` and writes it to
`packages/sim/test/fixtures/scripted-roster-<kit>-arena01-2v2.json` (or to
`--out`), byte for byte in the layout of the committed files. It needs Node
22.15 or later, like `npm run balance`, and takes well under a second for a
short search (about 10 to 20 ms per attempt and 0.3 s for the replay; the
default limit of 1000 attempts is 10 to 20 s). The code is `tools/fixtures/`;
the format, the replay loop, the coverage items and the oracle wiring are
`packages/sim/test/roster-fixture.ts`, shared with
`roster-fixtures.test.ts`, so the search and the test have one definition of
each (see [packages](packages.md)).

What it does:

- It plays attempts 1, 2, 3 and so on of the seeded random player the header of
  `roster-fixtures.test.ts` records (mulberry32 seeded with the attempt number,
  2400 ticks on arena01 in the 2v2 mirror of the kit, the match seed of
  `SEEDS`), and stops at the first attempt that misses nothing of `EXPECTED`.
- It replays that attempt with the shared loop, under the ability oracle, for
  the checkpoints at every 100 ticks and the final checksum, which are the
  values the test compares, and writes the file.
- It exits 1 and writes nothing when that attempt has an oracle problem (it is
  named, and no later attempt is tried: a drop, not a skip), when no attempt
  within `--max-attempts` covers everything (the message names the attempt that
  missed the fewest items and those items), when the kit has no
  `data/kits/<kit>.json`, no `EXPECTED` entry or no `SEEDS` entry, and on bad
  arguments. The wall time goes to stdout only.
- Its player uses exact operations only, as the fixtures must be the same on
  every platform: no `Math.hypot` and no transcendental function. The tools lint
  does not ban them, so review enforces it.

`tools/fixtures/reproduce.test.ts` runs the search on the committed roster
fixtures and compares the bytes: Hargrim's attempt 1, Quillon's attempt 23,
Ondrel's attempt 2, Brimwick's attempt 10, Durnhal's attempt 2, Wrenna's
attempt 26 and Ysmeer's attempt 7 on the current kits, and Skerrow's attempt 6 and Lumeth's attempt 2 on the kits they were
searched on (the Rend damage 20 and the Binding Sigil radius 1.5 put back in
memory, as #125 changed those numbers and regenerated only the checkpoints),
with the checkpoints of the current kits. Each row of the test names the kit
numbers it is pinned on, with the change that moved them. Each row has a 15 s timeout since #426: a row
reads 0.7 to 2.3 s on a host at load 25 and up to 6.1 s beside two e2e loops (load 38 to 72), over the 5 s
default. It runs on the CI
unit job, on Linux x86, which is the cross-platform proof of the tool. The
record is in the header of `roster-fixtures.test.ts`.

`tools/fixtures/run.test.ts` spawns the CLI in each of its three cases (one search, a search that
fails, and seven bad calls in a row) and has a 20 s timeout on each since #451, up from the 5 s default.
Measured on a six-core Linux host with two e2e loops beside it (load average 36 to 41) the cases read up
to 2.9 s, 1.3 s and 4.9 s in 25 runs, and with three more copies of the file (load average 33 to 54) up
to 4.9 s, 2.0 s and 7.4 s in 30 runs, where the seven calls went red on the default in 18 of them (30 of 30
runs were green with the timeout, the slowest case 6.1 s at load 48 to 54). The rule of the check suite gives
15 s (twice 7.4 s is 14.9 s); 7.4 s is within 0.1 s of its half, so 20 s, as `tools/balance/run.test.ts`
has. The bodies are synchronous, so the timeout stops no hang (above).

A change to a kit file that turns the coverage red is met by rebuilding its
fixture with the tool in the same commit ([balance.md](../design/balance.md),
section 6.3); a change that keeps the coverage green regenerates only the
checksums, by the method of the test's header. A rebuilt fixture is a new
script, so its replay checksums are new: its pull request replays
`roster-fixtures.test.ts` in a `linux/amd64` container (see
[Cross-platform determinism](#cross-platform-determinism)) before it goes
ready.

A kit change also touches the kit's row in `reproduce.test.ts` and its attempt
record in the header of `roster-fixtures.test.ts`, and a red row is not a
failed pre-check (decision 13 of batch #134):

- After a rebuild, the row's attempt is the one the tool printed, its kit is the
  current one (no pins), and the header records the attempt.
- After a coverage-green change, the committed script stays the one searched on
  the kit before the change, so the row is pinned on the kit as searched: add a
  pin that puts the old number back in memory, with a comment naming the change,
  and let the header say which kit numbers the search ran on. The search on the
  current kit may settle on another attempt without any rebuild (after #125,
  Skerrow on 2 and Lumeth on 5, and Lumeth on 6 after #191, whose self-cast
  rule moved only her checkpoints and checksum).

A new kit, the recipe (batch 12 followed it for Ondrel and Brimwick, #148,
batch 16 for Durnhal, #204, and #270 and #271 for Wrenna and Ysmeer):

1. Add `data/kits/<id>.json`.
2. Add its entries to `EXPECTED` (what its fixture must show: the casts, the
   energy gains, the dash `then`s and the statuses) and to `SEEDS` (the next
   match seed that no kit of `SEEDS` has) in `packages/sim/test/roster-fixture.ts`. The tool
   stops with a message that names the file when either is missing.
3. Run `npm run fixtures:search -- <id>`. When no attempt within the limit
   covers, the kit's `EXPECTED` asks for something a mirror may never show:
   read the items the message names.
4. Add the fixture's JSON import, the kit's JSON import and a `SUBJECTS` row to
   `roster-fixtures.test.ts`, and the kit's attempt and match seed to its
   header; add the kit to `tools/fixtures/reproduce.test.ts` and to the
   `KITS` of `tools/fixtures/format.test.ts`.
5. Replay `roster-fixtures.test.ts` and `roster-kits.test.ts` and then
   `reproduce.test.ts` and `format.test.ts` in a `linux/amd64` container, as
   above, and apply the timeout rule of the check suite to a reproduce row whose
   runner time passes 2.5 s. The rows of Ondrel (attempt 2), Brimwick (attempt
   10) and Durnhal (attempt 2) took 1.23, 0.84 and 0.68 s on the runner (0.36,
   0.32 and 0.28 s locally), so they have no timeout of their own. Wrenna's row
   (attempt 26) takes about 1.5 s locally and 2.14 s on the runner (job
   132029295648 of #274, ubuntu-latest, Node 22.23.4), also under the mark.
   Ysmeer's row (attempt 7) takes 0.7 s locally and 1.78 s on the runner (the
   unit job of #295, run 43596034449, ubuntu-latest, Node 22.23.4), also under
   the mark.

## Playwright e2e

The specs are in `e2e/*.spec.ts`. They run against the Vite dev server, which
Playwright starts itself, on port 5173 or on `CLAUDELINE_PORT` when it is set.
It starts the game server (`npm run server`) beside it, on the port
`serverPort` of `e2e/port.ts` gives: 8787 beside 5173, and another for each
`CLAUDELINE_PORT`. On the port above that one it starts
`e2e/short-match-server.ts`, whose rooms play two rounds to win on a clock one
and a half times as fast (a page's render clock catches up at most twice as fast
as real time, so it cannot follow a faster room). That one first builds the page, into `node_modules/.cache` so that
a `npm run build` at the same time does not disturb it, and hands it out on its
own port as `npm run online` does. `online.spec.ts`: "Play with friends"
and Back, two browsers that enter one room and leave it (`lobby-start.png`,
`lobby-room.png`), two players who pick, ready up and play into the first round
(`online.png`, the guest's screen; the room's panel is measured at 1280 x 720 for
every champion, with the abilities open and closed), the fog of an online match on The Lockworks
(`online-fog-start.png`, `online-fog.png`, `online-fog-ring.png`: two browsers and two players with no page,
so no bot walks into sight, and one of the two walks an exact way, however slowly the pages draw), and a code no room has, a
port where nothing listens and a server address that is not valid, each with its
sentence. It also reloads the lobby and opens a second tab (`lobby-away.png`),
reloads and cuts a running match through a TCP relay in the test (`lost.png`),
and, on the built page, joins by the copied link, plays a short match to its result,
back to the lobby and into a second one, with no request to any other address
(`online-result.png`). In that last one, an observer in both pages
(`noteCountdowns` of `support.ts`) notes the canvas hooks and the countdown
number at every change, and both pages must have seen the countdown of the second
round: clips Idle, bars full and the start zoom from its first note on, and
numbers that fall from 3 to 1 (a slow frame may miss one). Also on the built page,
an old link to `?arena=arena01` starts Quarry Court.

A bare `/` opens the pre-match select, not a match (see
[client](client.md#pre-match-select)). A spec that wants the default match
enters on `DEFAULT_MATCH` of `e2e/support.ts`,
`/?champion=hargrim&difficulty=normal&arena=quarry&teamsize=2`, the address
Start writes for the defaults. A spec that stands on measured ticks or on the
coordinates of the small arena enters on `WHOLE_ARENA_MATCH`, the same match on
arena01 at zoom 1. Only `select.spec.ts`
enters on a bare `/`, through a constant, so a grep for `goto('/')` finds no
other spec.

The camera follows the local champion and a match starts zoomed in
([client](client.md#camera)). A spec that maps pixels to ground points, or whose
picture is the whole arena, launches with `zoom=1`, where the view is the former
fixed one: `WHOLE_ARENA_MATCH` is the match on the small test arena `arena01` with
`&zoom=1`, on whose coordinates the probes and the pixel tests stand, and the other
addresses carry `&zoom=1` themselves (`arena`, `scene`, `match`, `orb`,
`lingering`, `walk`, `fuse`, `self-cast`, `live-probe` and `combat`). The one
spec that plays the follow camera is `camera.spec.ts`, and `combat.spec.ts`
wheels in to the start zoom before its heap probe, so the measured windows run
the follow update on a zoomed camera.

- `select.spec.ts`: the pre-match select (`select.png`, at 1280x720). On `/` the
  panel shows and no canvas exists; the champion row is the nine roster ids in
  order, all available, on one line inside the panel's padding, the panel inside the 1280 x
  720 viewport (`expectChampionRowFits` of `support.ts`: the select panel measures
  1216 x 647 px with a row of 1114 px, and at most 704 px with the longest kit panel; `match-end.spec.ts` and `menu.spec.ts` call it for the
  result panel, 1208 x 679 px with a row of 1106 px, and the menu's select, 1208 x 666 px with the same row;
  the helper also reads the computed gap and entry padding of the champion row against the arena row's, 1.0u
  of 1.5u and 0.8u of 1.2u, which fails when a later shared rule of the same specificity overrides them: it
  did in `menu.css` until fix round 2 of #307, where the row measured 1157 px and the panel 1260 px), with Hargrim, Quarry Court, 2v2 and normal current, the three large arenas listed and the
  Start href the default setup. Picking Quillon, The Lockworks, 3v3 and Hard updates
  each `data-current`, leaves the address search empty and makes the Start href
  `?champion=quillon&difficulty=hard&arena=lockworks&teamsize=3`. Start plays it:
  `canvas[data-arena="lockworks"][data-tick]` appears, the search equals the href,
  health reads 120 / 120, `data-bar5` exists, `#select` is empty, and the
  result panel's and the menu's rows read hard, The Lockworks and 3v3 as current with
  links that carry them. `page.reload()` goes straight into the same match, and
  `/?champion=quillon` and `/?difficulty=brutal` show no panel and a canvas
  while `/?foo=1` shows the panel. A keyboard pick (focus an entry, press
  Enter), on Quillon and then on Hard, leaves the focus on the rebuilt entry,
  now current, and the address search stays empty. The kit panel (`data-part="kit-panel"`)
  shows Hargrim's seven slots in HUD order with an EX line under M2 and SPACE (`Shift + M2`,
  name ending in EX, an `Energy cost` row of `EX_ENERGY_COST`), no digit in any sentence, and
  Quillon's after a pick, with her EX lines under M2 and E; picking each of the nine keeps seven plain
  lines and two EX lines, the rows of every line equal to `abilityStats` for the kit file
  (`expectKitRows` of `support.ts`), and the select panel inside the viewport.
- `arena.spec.ts`: the arena and the F3 overlay render (`arena.png`,
  `arena-overlay.png`), and `data-arena` is set only after the first draw.
- `scene.spec.ts`: the default match's HUD (`scene.png`): health, the round
  timer against the tick, the hidden result panel with its champion, arena and
  team select (every href writes `teamsize`, with 2v2 current), and the launch
  address `?champion=quillon`. Five rows next to it, `?champion=ondrel`,
  `?champion=brimwick`, `?champion=durnhal`, `?champion=wrenna` and `?champion=ysmeer`, read health
  130 / 130, 120 / 120, 160 / 160, 120 / 120 and 120 / 120, the scoreboard's row 0 name (built hidden at
  startup, so readable without Tab) as Ondrel, Brimwick, Durnhal, Wrenna and Ysmeer, and the champion
  glbs the page requests (collected with `page.on('request')` before `goto`)
  as the pick's own, Quillon's and Hargrim's, with no `placeholder.glb`; they
  are red when the roster has no such id, and a missing clip is a page error
  at load. Durnhal's row also writes `scene-durnhal.png` (1280x720), the one
  in-game look at his model, and Wrenna's `scene-wrenna.png` with the HUD's counter pips
  visible and three slots, the first e2e read of pips on a real kit, and Ysmeer's
  `scene-ysmeer.png` (1280x720), the one in-game look at her model. A row on
  `/?arena=<id>&zoom=1&fog=off` for each of `quarry`, `lockworks` and `meridian` reads the
  human on the first spawn and writes `scene-<id>.png`, and one on the default match reads
  the start zoom 0.24 (`scene-quarry-start.png`). The rows on `/?arena=arena02` and
  `/?arena=arena03` (`scene-arena02.png`, `scene-arena03.png`) show that the dev server
  opens a small arena from its address and lists it nowhere. A row on
  `/?teamsize=3` reads `data-bar0` to `data-bar5` at 100 and no `data-bar6`, the
  human at (-1700, 200), 3v3 current and the links carrying `teamsize=3`. The
  default test also reads the difficulty row (easy, normal and hard, normal
  current, the three hrefs written out). A row on
  `/?champion=quillon&difficulty=hard&arena=lockworks&teamsize=3` has hard current
  and every link of the other three rows carrying `difficulty=hard` (fourteen links:
  nine champions, three arenas, two team sizes), and `/?difficulty=brutal` reads
  normal as current. The default test lists eight `data-hud` elements (the
  eighth is `scoreboard`, hidden and not displayed) and reads
  `data-silenced="false"` on all seven slots, while only F reads
  `data-blocked="true"`: the silence flag is not the energy gate. The box (package I3 of the icons
  design): a case reads the seven boxes of the default match, each with the glyph and badges the walk
  of `abilityGlyph` gives for Hargrim's kit file (`readKit` of `support.ts`), the name of the ability text
  table, the key (`Space` for SPACE, `M1` and `M2` for the mouse) and the EX pip on his two `ex` slots only;
  a case writes the 63 names of the nine kits one after another into the name cell and fails on any whose
  `scrollWidth` passes its `clientWidth`; and the default test checks a box 6.5 units wide, a glyph 4 and a
  row of 49.5 at 1280x720 and 1920x1080, and that the middle of a line or a solid piece of every glyph
  hits the canvas (`elementFromPoint`), so no glyph takes the pointer.
- `hud.spec.ts`: the shield, the scoreboard and the silence flag, on the
  sandbox (`/?scene=sandbox`) with a paused clock and tick budgets, like
  `combat.spec.ts` (`scoreboard.png`, at 1280x720). At the start the
  scoreboard is hidden and not displayed, with the header (Champion, K, D) and
  four rows in id order (Hargrim, Quillon ally; Lumeth, Skerrow enemy), all
  alive at 0 and 0; the shield is hidden at 0 absorb and every slot reads
  `data-silenced="false"`. F4 shots kill Lumeth; KeyR shows the shield with
  `data-absorb="40"`, and the bounding boxes read its fill at 0.25 of the
  health track's width and its left edge at 0.75 of it. Holding Tab shows the
  scoreboard with Hargrim at 1 and 0, Lumeth dead at 0 and 1 and the others
  alive at 0 and 0, and takes the picture; releasing it hides it. After the
  shield's 240 ticks it is hidden at 0 again. There are no pixel counts, so a
  change of the arena or the palette cannot move it. The silence is read false
  only: no champion of the sandbox silences the human (Skerrow, the only
  silencer, has no kit there), and the flag is shown in the headless scripted
  scene of `hud-scene.test.ts` on the real sim (a client unit test: R shows 40
  absorb, Skerrow's Quiet Dart takes 8 of it and silences all seven slots for
  its 90 ticks, a scripted kill counts on the scoreboard), decision 6 of batch
  #134. The test makes 18 hook reads and runs the flights and waits as batches
  of one `runFor`, and sets a 60 s timeout. It takes 5.1 s locally. On the
  runner a frame is 17 to 24 ms at the probe viewport (about 560 of them: the
  warmup, the 130 ticks of a shot's flight, the 240 of the shield and about 11
  read one by one) and 105 to 210 ms at 1280x720 (about 6), and a read costs 32
  to 75 ms, so the body takes about 17 s and the page load and the screenshot
  make it about 22 s. The timeout is more than twice that, as the rule asks.
- `orb.spec.ts`: the energy orb in the browser (`orb.png`, at 1280x720), on
  `?champion=hargrim&difficulty=easy&arena=arena01&teamsize=2&fog=off` with a paused clock in frames of
  16 ms and a read after every frame at 320x180. The easy bots leave the human alive, where the normal
  ones kill it before the orb. The bots walk to the orb from the warning (tick 1020, #437), so a bot
  stands on it at tick 1200 and takes it on the first step that can: the orb is up for the one state
  that reads 1200. The first test therefore runs at `timescale=1` (a frame is a tick, so a read sees
  that state; the second test keeps `timescale=10`). It reads `data-orb` hidden through the warmup,
  then `warning`, then `up`, then `hidden`, in that order, with no orb-coloured pixel (`#2f4bff`,
  tolerance 24) in a 1280x720 picture before the warning and more than 100 in `orb.png`, taken in the
  state that reads `up` with no frame after it (212 in the last run, the sphere and its ring): the
  viewport is set to 1280x720 30 ticks before the orb, because a resize clears the canvas until the
  next frame. The idle human takes nothing, a bot takes the orb on the next step (up at tick 1380 and
  hidden at 1381 in the last run) and the line names the taker; a round that ended first would leave it
  hidden with no line, which the test also accepts. The second leaves the human at its spawn and waits
  for the pickup: a feed line `data-kind="orb"` that names a champion (any taker; an enemy Quillon in
  the last run) with an ally or enemy `data-team`, and an orb part "Energy orb". It used to walk the
  human to the orb; since the pre-walk the bots meet it there and the round ended before the pickup
  (tick 1324). No tick is pinned. The units behind it are the client's orb tests above and the
  server's loopback orb spec. It is not in the heap probe: the probe's windows fall before the warning.
- `lingering.spec.ts`: the first lingering area a match draws
  (`lingering.png`, at 1280x720), on `?champion=ondrel&difficulty=normal&arena=arena01&teamsize=2`
  with a paused clock and tick budgets, like `hud.spec.ts`. After the warmup,
  KeyQ (Reed Fence, an 18 tick windup, a keyboard cast so no pointer is
  derived) reads `data-anim0` Idle+Cast within 3 ticks of the press and
  `data-areas` 1, not 2 (the one-hit circle of the same cast lasts a tick and
  never reaches a view), at a read inside the 120 ticks and ten ticks before
  their end, and 0 within 20 ticks of it. The picture is one frame at 1280x720
  while the fence is down; no pixel counts. The units behind it are
  `entity-views-lingering.test.ts`, which plays each of Ondrel's lingering
  paths on the real sim. The test runs about 360 frames at 17 to 24 ms
  (320x180) and 2 at 105 to 210 ms, about 50 reads at 32 to 75 ms, so the body
  takes about 9 to 13 s and the test about 15 s with the load; the 45 s
  timeout is more than twice that. It does not use `__runProbeFrames`.
- `preview.spec.ts`: the aim preview (`preview.png`, at 1280x720), on the dev-only
  sandbox with a paused clock and tick budgets, like `fuse.spec.ts`. After the warmup
  the cursor goes east of the centre and `data-preview` reads 0; M1 held (Hargrim's arc,
  windup 9) reads 1, one wedge, and goes back to 0 with the windup; E held (the bolt,
  windup 18) reads 1, one lane, for longer. A second case holds the preview key (#436, V4):
  V alone reads 0, V with E reads 1 and stays 1 for longer than E's windup and its recast
  with the E box still ready and not winding up (nothing cast), a held M1 casts nothing under
  V either, and letting go of V with E held casts it (the box goes to cooldown). The units
  behind it are `preview.test.ts`,
  `preview-plan.test.ts` and `preview-views.test.ts`. Both probe specs hold M1, whose
  windup draws a preview: the sandbox runs single frames through the hook until
  `data-preview` is above 0 before its measured windows (`framesUntilPreview` in
  `heap-probe.ts`), and the live spec reads `data-preview` with the M1 box's
  `data-windup` at every read (the two agree) and requires a preview at one of the
  measured reads.
- `fuse.spec.ts`: the armed look of a fused area (`fuse.png`, at 1280x720), on
  the dev-only sandbox with a paused clock and tick budgets, like
  `lingering.spec.ts`. Only Ysmeer's kit has fuses (#271; she is in the select
  since #307, but the sandbox plays the Hargrim and Quillon kits), so Shift+F4
  spawns one at the aim through `debug.spawnArea` (fuse 90 ticks, radius 2.5 m,
  one hit of 30 damage to the enemy team; client.md, Input). After the warmup the cursor goes
  to the pixel of champion 2 (12, 2) at the probe viewport, one frame samples
  it, and Shift+F4 reads `debugAreas` 1 and `debugShots` 0. `data-areas` then
  reads 1 within 3 ticks, at 30 ticks and at 60, with `data-bar2` 100 each time;
  the picture is one frame at 1280x720 while it is armed, no pixel counts; and
  `data-areas` reads 0 within 90 ticks of the spawn, give or take a frame, with
  `data-bar2` 75 (30 of 120 health). The units behind it are
  `entity-views-fuse.test.ts` and `area.test.ts`. About 300 frames at 17 to 24
  ms (320x180) and 2 at 105 to 210 ms, so the body takes about 6 to 9 s and the
  test about 12 s with the load; the 150 s timeout is more than twice the slowest reading (51.4 s). It
  does not use `__runProbeFrames`, and the heap probe plays no fused area, so
  the armed path of `entity-views.ts:follow` (which reads and writes fields and
  creates no object by construction) is not measured by a probe window.
- `self-cast.spec.ts`: the held C key (no screenshot), on
  `?champion=lumeth&difficulty=normal&arena=arena01&teamsize=2` with a paused
  clock and tick budgets, like `lingering.spec.ts`. With the cursor at the
  canvas centre (about 12 m from her), C and M1 read the `data-windup` of the
  slot true and then false (the cast fired) with `data-projectiles` 0 at the
  fire tick and four ticks after, and the slot not ready; the same for M2
  (Soothing Surge, an 18 tick windup); C and R show the shield at absorb 30;
  after C is released M1 reads ready again and the next cast reads
  `data-projectiles` 1 or more, which shows that the aim returned to the
  cursor. The page exposes no sim events, so the landing itself (no
  `projectileSpawned`, the heals of 6, 8.4 and 13.2, the hot, the shield, and
  the EX with its 25 energy, which only hits on bots earn) is asserted by
  `packages/client/src/self-cast-scene.test.ts` on the real sim; the e2e leaves
  the EX out so that it does not depend on bot behaviour. Bot projectiles also
  count in `data-projectiles`: the first one of this match is 79 ticks into the
  round with an idle human (measured), and the spec fails with that reason if a
  read of 0 comes within 20 ticks of it (the last one is 35 ticks in). The
  test runs about 250 frames at 17 to 24 ms (320x180) and about 70 reads at 32
  to 75 ms, so the body takes about 6 to 11 s and the test about 15 s with the
  load on the runner (2.0 to 2.7 s locally); the 150 s timeout is more than
  twice the slowest reading (59.2 s). The once-per-step mapping of `main.ts` is not pinned here (see
  client.md, Input).
- `countdown.spec.ts`: the countdown before every round against the bots, on the
  paused clock at `?timescale=10` (`countdown.png`, 1280x720): 3, 2, 1 before
  round 1; on the first frame after round 1 the number 3, a 1:30 timer, the start
  zoom, full bars, every clip Idle and the champion at her spawn; a movement key
  and the left button held do nothing, a wheel step made in it survives the
  round's start, and then she moves.
- `camera.spec.ts`: the follow camera (`camera.png`, the zoomed-in match at
  1280x720), on arena01 without `zoom`, so it starts at 0.4 (0.24 on a large arena). The hooks
  are `data-zoom` (the session zoom, written by the wheel handler) and
  `data-view` (`follow`, or `arena` at zoom 1 and while the champion is dead).
  It checks the start zoom, the wheel's steps (0.4, 0.5, 0.3, down to 0, up to
  1, one step for any delta) and that the view is `arena` at zoom 1, that the
  wheel does nothing while the menu is open, that the zoom keys step the same way
  (`=` and `-`, clamped to 0 and 1), do nothing while the menu is open and follow
  a rebinding made in the keys view, that a resting pointer keeps its
  offset from the champion as she walks (her facing, which follows the aim,
  stays east of her for a pixel 2 m east on the close view, where a fixed
  camera would have her turn west after 2 m) and turns east on the whole arena
  for a pixel that is west of the camera at zoom 0, and that the view is
  `arena` while she is dead (bar hidden) with the session zoom kept and
  `follow` again in the next round. The death is the idle human's on the hard
  tier at `?timescale=10`, which the bots decide, so a match that ends with her
  dead fails by that name. The test of the round-start reset (the wheel and a key
  twice, every round back on 0.4) runs on a paused clock in steps of 30 frames at
  320x180, since the match is three rounds and a slow host on a real clock lets
  round 3 start before the second wait reads the round it waits past (a match
  with no round 4: #406). Two more tests on the same launch, on the real clock,
  change the zoom (the keys with an address `zoom`, or the slider of the menu
  saved during the match), wait for the next round and expect its start zoom:
  the address's `zoom` when it has one, or the slider's saved value. The zoom keys test waits for the
  first round before it presses a key. The
  units are `camera.test.ts` and `input.test.ts`.
- `tooltip.spec.ts`: the ability names under the HUD boxes and the hover tooltip
  (`tooltip.png`, at 1280x720), on the default match with a paused clock. It
  reads the names and that the row keeps its width at 320x180, then moves the
  real mouse over each box after a resize and reads `data-visible` of the
  tooltips (one at a time, the EX line on the two slots of Hargrim's `ex` only,
  hidden off the boxes and while the Escape menu is open, back after it). The
  rows are read as labels and values only: their content is the unit tests'. A
  second test holds M1 with the left button over the M1 box and M2 with the
  right button over the M2 box: both cast, and the `contextmenu` event of the
  right click is prevented, which only holds if the canvas is the target, so a
  box that took pointer events fails it (seen with `pointer-events: auto` on the
  boxes).
- `walk.spec.ts`: input and the camera (`walk.png`), on the dev-only sandbox
  scene `/?scene=sandbox&zoom=1`, after the round phase begins. The sandbox has one bot
  that never comes near, so the exact-position assertions do not depend on bots.
- `combat.spec.ts`: the F4 debug shot, flashes, rings and kills (`combat.png`),
  the clips (`data-anim0` to `data-anim3`, see client.md, Animation) and the
  heap probe below, on the sandbox. Before the probe hook runs, on the fake
  clock: M1 once reads `data-anim0` Idle+Attack within 3 ticks of the press and
  Idle again within 30 (the button goes up after one tick, so the cooldown
  allows no second cast), the first hit reads `data-anim2` Idle+Hit, the death
  reads Death, `death.png` is taken once the corpse has lain for its 60 ticks
  (it shows the corpse drawn, which is the unculled mesh), and the last read,
  300 ticks on, still reads Death. `data-anim1` reads Idle at every check
  (champion 3 is a bot and walks).
- `fog.spec.ts`: the fog of war on the local path (fog of war F3 and F4, `fog.png`, `fog-floor-arena01.png`,
  `fog-floor-arena02.png`, `fog-floor-arena03.png`), seven tests with the fog on.
  The visibility test plays the sandbox: the human (champion 0) walks south until the block at x = -8 is
  on her segment to Lumeth (champion 2, idle at her spawn) and Quillon's segment runs through the pillar,
  so `data-seen` loses 2 and `data-bar2` reads `x`; the floor under Lumeth is dark in the bytes of the
  dev-only hook `__floorBytes` and the human's is lit, `data-ghosts` lists Lumeth; `fog.png` is taken then. The dev-only hook
  `__fireDebugFrom` spawns a bolt and a fused area owned by Lumeth at her unseen point, and neither is
  drawn (`data-projectiles` and `data-areas` do not move), while an ally's bolt is; the human walks back
  north, and `data-seen` regains 2, `data-bar2` reads 100, her armed area and her bolt are drawn, her ghost
  marker is gone and the floor under her is lit at the next refresh. The sound,
  the ring and the flash of an unseen enemy are `fog-routing.test.ts`, on the real sim. The ghost marker
  test holds the human south until Lumeth is hidden and reads `data-ghosts` 110 ticks later (still showing)
  and 130 ticks later (gone) with her still hidden: the marker lasts the 120 ticks of `GHOST_TICKS`. The
  floor test runs once for each small arena, in a 2v2 at the round's start at 1280x720: `data-floor`
  is `on`, the bytes are lit or dark with 3 to 70 percent of them dark and the cell under the human lit,
  and a second page loads the same address with `fog=off` and the same tick (to a frame): the pictures are
  compared pixel by pixel in the page, and the floor is darker where the fog is on in 3 to 30 percent of the
  pixels (10.6 to 15.1 percent read; a floor that does not sample its texture is dark whole, about half
  of the viewport, which the upper bound catches: the first alpha-only format did exactly that). The two
  heap-probe scenes are below.
- `live-probe.spec.ts`: the heap probe's second scene, Hargrim's 2v2 on arena01
  (`WHOLE_ARENA_MATCH`, with `fog=off`) at time scale 1 with a pointer that moves before every
  window, no picture (see the heap probe below). It also reads the clips of the
  match: `data-anim0` starts with Run at every measured read (the human walks,
  with M1 held), a bot reads Cast and a champion reads Hit in some read, and the
  victim of the measured round's first death reads Death. The reads are the same on
  every attempt, since the bots are deterministic and the hook paces the windows
  (on the bots of #213, round 4 at ticks 9089 to 9239): a bot reads Attack from the
  first read (tick 9089), Cast from 9119, and Hit comes at 9239 (Idle+Hit); on the
  bots of #137, round 3 at 4349 to 4499: Cast from the first read, Attack from
  4439 and Hit at 4469.
- `match.spec.ts`: the first round of the default match against bots, once per
  arena and team size (`match.png`, and `match-arena02.png` for
  `/?arena=arena02`; `match-3v3.png` and `match-3v3-arena02.png` for the same
  addresses with `teamsize=3`): input, one bar hook per champion (four, or six
  in a 3v3), a projectile and a hit within tick budgets, the timer and the
  hidden result panel. It asserts budgets only, never an exact tick, because
  any bots change can move the ticks: the 3v3 rows log the headless ticks next
  to the ones they read (projectile 267 and 271, hit 290 and 319, with a Lumeth
  on each team, as before the dodge; 267 and 275, 301 and 307 with two
  Quillons a side) and assert
  the budgets of the 2v2 rows.
- `match-end.spec.ts`: tests on the dev-only time scale `?timescale=100`
  (client.md, Launch and match), on a paused clock in frames of 16 ms that run
  96 ticks each, read every 5 frames at 320x180. One plays the default match
  with an idle human to its result screen (`result.png`), once per arena
  (`/?arena=arena02&timescale=100` for arena02) and team size (`teamsize=3` for
  the 3v3 rows), within a budget of ticks and frames per row: 15 000 and 182 on
  arena01 (`ceil(15000 / 96) + 25`; it ends at tick 5664 in the e2e and 5476 in
  a headless run, a Defeat 1 : 3, on the bots of #225 and of #213), 15 000 and 182 on arena02
  (tick 5794 headless and 6144 in the e2e, a Defeat 1 : 3; 5381 headless on the bots of #213),
  and 24 000 and 275 on the 3v3 of arena01 (it ends at tick 7557 headless and 7584 in the
  e2e, a Defeat 0 : 3; 10 470 and 10 944, a Victory 3 : 2, on the bots of #213) and 25 000 and
  286 on the 3v3 of arena02 (tick 8780 headless and 9024 in the e2e, a Defeat 0 : 3; 11 903 and
  11 904, a Defeat 2 : 3, on the bots of #213). The energy orb has been on in these matches since #224 and moved
  none of these ticks on the bots of #213 (they ignored it, and an idle human takes nothing); the
  bots of #225 contest it and moved three of the four (above). The 3v3 round term is 4400 (4376,
  arena02, round 3; 2900 on the bots of #213), so the budgets do not move: 7557 + 8800 + 7000 and 8780
  + 8800 + 7000 round up to 24 000 and 25 000. On the bots of #137 the rows were 14 000 and
  171 (5184 in the e2e, 4936 headless), 22 000 and 255 (12 384 and 12 191), 19 000
  and 223 (6144 and 5774, a Defeat 0 : 3) and 29 000 and 328 (16 224 and 15 773). A headless run through the client's setup
  and driver gives each row's tick, in `match-setup.test.ts`. The budget is
  that tick plus two rounds of about 1000 and one round to sudden death of about
  7000, rounded up to 1000, and the frames are ceil(ticks / 96) + 25. The 3v3
  rounds run longer, so their rows use 2900 for a round (the longest measured is
  2801, with a Lumeth on each team and the dodge, not measured again at #213; it was
  1954 before the dodge and 1557 with two Quillons a side). Each row logs its wall time, and a row
  over 40 s gets its own timeout. The test follows the Quillon link of the
  result panel, which keeps the arena and the team size. The arena01 2v2 row
  also holds Tab at the match end: the scoreboard shows over the result panel,
  its deaths column sums to `data-deaths` (every death counts for its victim),
  its kills column is at most that (a ring death credits no kill), and
  releasing Tab hides it. The other plays the
  sandbox to the red edge: the ring warning hidden until 600 ticks before the
  ring, the countdown, the radius text equal to the sim's within 0.1 m and
  falling, and the red edge (`ring.png`, counted as red pixels against a picture
  without the edge). These assert budgets and tick relations from the rules, and
  the frame budget makes a page without the scale fail at once, however fast the
  machine is.
- `menu.spec.ts`: the Escape menu on a paused clock in frames of 16 ms
  (`menu.png`, `menu-kit.png`). The pause: 60 frames under the open menu leave the tick as it
  was, and the 10 frames after Resume run at most 10 ticks (8 with the clock
  reset of the resume, 13 without it, which catches up the paused 960 ms to the
  5 step cap). Restart reloads the page on the same champion and arena, back to
  select relaunches on The Lockworks (its team row is read there), the select's 3v3
  link reloads to six bars with the menu hidden and Restart keeps it, and a
  rebinding of right to KeyL is refused on a second action as a duplicate,
  survives `page.reload()`, moves the champion east on KeyL and not on KeyD, and
  is reset. Another case rebinds Q to KeyZ and SPACE to Digit1 and reads the HUD boxes (`Z` and `1`,
  the others unchanged, a refused duplicate changing none) and each tooltip's key and EX key (`Z`, `1`
  and `Shift + 1`; `hud.test.ts` "writes a rebound key into the tooltip of its slot" is its unit), reloads
  (the boxes and the tooltips show the saved keys) and resets (`Space` and `Q` again). The menu is clicked at 1280x720 and the frames run at 320x180. The
  menu's select reads the difficulty row (normal current, the three hrefs), its
  hard link reloads to
  `?champion=hargrim&difficulty=hard&arena=quarry&teamsize=2` with hard current
  in the menu, and Restart keeps it. The kit view (`menu-kit.png`): on a Quillon match the Kit
  button shows the view with the match still paused, every line of the kit panel holds the rows
  `abilityStats` gives for her kit file (`expectKitRows` of `support.ts`, which reads the file and the
  client's own `abilityStats`, so the spec holds no number and follows every balance change), seven base
  lines and two EX lines, and the panel lies inside the viewport; Escape goes back to the main view with
  the menu open, a second Escape closes it, and the Back button goes back the same way. A sound test replaces
  `window.AudioContext` with a counting fake through `page.addInitScript`
  (a play is one `cancelScheduledValues` on a voice, voices in `SOUNDS` order,
  and the fake's `currentTime` throws) and runs on `/?timescale=100` in 96-tick
  frames: a key press in the warmup is the gesture, the mouse is held for one
  frame of the round, and at the end of round 1 the round-start plays equal
  `data-round`, the round-end plays are 1, the death plays equal `data-deaths`,
  the hit plays are at least `data-hits` and more than 0, and the cast plays at
  least 1. Mute from the menu: the button reads "Sound: off" and no count moves
  through the next round start. After `page.reload()` the settings hold
  version 5 and a true `muted`, the button reads muted and the round start is
  silent; unmuting plays the next round start once and the round end before it.
  A volume test uses the same fake, whose master gain records its `value`: the
  gain is 0.2 at the default volume and follows `input` events of the slider at
  once (0.2 times the volume), nothing is stored until its `change` event, and the
  mute and a rebind save the volume with them. A new page builds the master at the
  stored volume and the slider shows it. A migration test seeds a version 2 text
  (a rebind and a true mute) before the page loads: the button reads muted, the
  slider reads 1, the rebind shows, and the first save is version 5 with all three and
  the default zoom. A second migration test seeds a version 3 text (ten actions, a
  rebind, a true mute and a volume of 0.3): the volume slider reads 0.3, the zoom
  slider 0.24, the keys view shows `=` and `-` on the two zoom rows, and the first save
  carries all of it. A third seeds a text that binds `=` to another action and reads
  the defaults whole. The default-zoom test drags the zoom slider (nothing is stored
  and the session zoom stays), releases it (version 5 with `zoom` and the volume), and
  closes the menu with a move that was not released (saved by the close); a new page
  starts on the stored zoom (`data-zoom`), the slider shows it, and `zoom=1` in the
  address overrides it with the store unchanged. The main view and the keys view,
  with its twelve rows in two columns, lie inside the 1280 x 720 viewport.

- Run them with `CI=1`. Without it Playwright reuses whatever listens on the
  port, which can be a sibling session's dev server serving other code. With
  `CI=1` it always starts its own, and fails with "already used" when something
  holds the port. `npm run check` does not set it (its last step is
  `npm run e2e`, which is plain `playwright test`), so run `CI=1 npm run check`.
  CI sets it itself. `CI=1` on a development host does not make the live probe and the fog-on probe take
  their runner timeouts: those are chosen by `GITHUB_ACTIONS` (see Timeouts under host load), so a host run
  with `CI=1` keeps their 1200 s.
- The port is `CLAUDELINE_PORT`, default 5173. It sets Vite's port, `baseURL`
  and `webServer.url` together, read and validated by `e2e/port.ts`: a plain
  decimal from 1024 to 65535, and any other value, an empty one included, stops
  with an error that names it. A session that runs beside others picks a port
  no other session uses. The lanes plan's convention is 6 followed by the issue
  number, so 6172 for #172, and it runs `CLAUDELINE_PORT=6172 CI=1 npm run check`.
  Two checkouts on two ports run the suite at once. CI never sets the variable,
  so it runs on 5173. The heap probe keys scripts by path, not by origin, so its
  figures do not depend on the port.
- A port already in use says nothing about the code. When the holder serves
  the page, Playwright fails at once with "already used". When a holder on
  127.0.0.1 answers anything else or drops the connection, Vite's strictPort
  error ("Port <port> is already in use") fails the run at once. A holder that
  accepts the connection and never answers stalls the run before any spec
  starts, with no error. In each case `lsof -nP -iTCP:<port> -sTCP:LISTEN`
  names the holder; pick another port.
- Assertions are tick-based only. A spec paces itself by the canvas hook
  `data-tick` and by the other hooks and HUD attributes, and never by a
  wall-clock wait, so a slow machine cannot change what it sees. The combat
  spec installs a paused Playwright clock and runs it frame by frame.
- Timeouts under host load (#426). A case that plays time on the paused page clock (`hud.spec.ts`,
  `lingering.spec.ts`) or through the dev-only frame hook (`live-probe.spec.ts` and the fog-on probe of
  `fog.spec.ts`, whose fake clock never runs) waits on no wall clock, so the load of the host cannot
  change what it sees; it changes how long the case takes, since the wall time is the cost of its frames
  (software WebGL, or the frames of the hook) and of its page round trips. No clock can move that wait,
  so the timeout is the fix, sized from a measurement beside two other `npm run e2e` loops on a
  shared six-core Linux host (load average 40 to 75), where the cases took up to six times their time alone
  and the timeouts sized from runner times went red although each case passed alone. The rule is the one
  above for unit tests: more than twice the slowest run that finished (a cut run has no reading), and a
  run past half of the timeout applies it again. The readings, with the loops running beside three
  `npm run check` runs of the same code:
  - `hud.spec.ts` 60 s to 240 s. 5 s locally alone; beside the loops 6 of 10 runs were cut at 60 s and the
    4 that finished read 49.0 to 57.2 s, and 5 more runs read 48.7 to 57.4 s. Beside the checks the slowest
    readings were 1.8, 1.7 and 1.5 min, so the timeout is above twice 1.8 min (216 s).
  - `lingering.spec.ts` 45 s to 150 s. 10 to 15 s alone; 4 of 10 runs were cut at 45 s and the 6 that
    finished read 26.2 to 44.6 s, and 5 more runs read 30.4 to 41.7 s. Beside the checks the slowest
    readings were 1.1, 1.1 and 1.0 min, so the timeout is above twice 1.1 min (132 s, 138 s with the
    rounding of the minute).
  - `live-probe.spec.ts` 360 s to 1200 s on a development host. 45 to 57 s alone; 6.1 min twice beside the
    loops, two runs of the full suite cut at 360 s (6.0 and 6.1 min), and with a long timeout 5.1 to 8.0 min
    in the loops and 9.0, 5.7 and 4.4 min in the checks. Twice 9.0 min is 1080 s.
  - the fog-on probe of `fog.spec.ts` (its own constant): the same frames, 1200 s on a development host.
    4.2 to 7.2 min in the loops and 8.5, 4.8 and 4.7 min in the checks; twice 8.5 min is 1020 s.
  - the fog-on hide and show case of `fog.spec.ts` keeps 360 s: 36.8 s to 2.1 min in the same runs.

  On the Actions runner the two probes get shorter timeouts, selected by `GITHUB_ACTIONS`, which only
  Actions sets (not by `CI`, which a development host sets by hand: `CI=1 npm run check`, above, keeps the
  1200 s values there):
  `live-probe.spec.ts` 360 s and the fog-on probe 240 s. 1200 s is the whole `timeout-minutes: 20` of the
  e2e job, so on the runner a hang would end as a cancelled job with no test name, and the slowdown the
  timeout bounds would be the job's. The sizes come from the runner's own readings in 8 runs on main (runs
  49249095845 to 49362098342): the live probe read 1.0 to 2.5 min (2.5 min twice, 150 s), the fog-on probe
  49.7 s to 1.6 min (96 s), and 360 s is 2.4 times 150 s, 240 s is 2.5 times 96 s. A hung probe fails on the
  runner with its name, and the slowdown it tolerates there is 2.4 to 2.5 times the slowest reading of main.
  The load figures above are the development host's. They did not make the whole suite load-proof (a
  non-goal of #426): at that load three `npm run check` runs passed the five cases every time, but one
  failed on `scene.spec.ts` (its 30 s default) and one on `combat.spec.ts` (4.1 min against its 240 s), and
  the loops also saw `fuse.spec.ts`, `preview.spec.ts`, `walk.spec.ts`, `self-cast.spec.ts` and
  `camera.spec.ts` (the view-moves case) time out. #451 gave those, and `orb.spec.ts:127`, timeouts by the same rule.
  The cases play time on the paused page clock (`combat`, `fuse`, `preview`, `self-cast`, `orb`) or
  follow the real one a tick at a time (`walk`), and `scene` is page round trips. `camera` does both: only
  `camera.spec.ts:318` (the round-start reset) installs the paused clock, and the other seven (`:48`, `:88`, `:110`,
  `:148`, `:192`, `:344` and `:364`) run on the real clock and wait on the page's hooks, with no tick budget. No clock
  moves the wait, so the timeout is the fix. The readings are from two `npm run e2e` loops (three workers each, a copy of main) on a six-core
  Linux host at a load average of 33 to 62: 12 runs of the full suite in the loops, and the case alone in one worker
  beside them, three runs before and three after. A cut run has no reading, so it counts as its timeout. Times are alone /
  on the runner (job 152065770376, the ready CI run 49403246817 of #446, a fast runner) / in the 12 runs of the loops / alone beside the loops
  before, after. A slow runner reads more: the readings below are from job 152160955534 (main, the e2e job took
  11.7 min) and 152108743887 (`walk`), and each timeout is 3.7 to 9.5 times them: `scene` 21.7 s (90 s, 4.1 times;
  the old 30 s was past half), `walk` 19.8 s (90 s, 4.5; the old 30 s was past half), `fuse` 16.3 s (150 s, 9.2), `preview` 21.0 s (180 s, 8.6),
  `self-cast` 15.8 s (150 s, 9.5), `camera` 41.0 s for its first case (150 s, 3.7; the old 60 s was past half), `orb`
  58.1 s (360 s, 6.2; the old 120 s was just under half) and `combat` 2.0 min (600 s, 5.0; the old 240 s was at half). No
  `GITHUB_ACTIONS` split of the values is needed. The slow runner already read past half of the old values of `scene`, `walk` and `camera`
  and at half of the old value of `combat`, so keeping those there would break the rule on the runner too. `orb` is the exception: its old 120 s
  still holds the rule on the runner (twice 58.1 s is 116.2 s, and 58.1 s is under half of 120 s). It gets 360 s there too for another reason:
  #451 sizes one value per case from the slowest local reading under load, and a larger value on the runner costs nothing unless a case
  hangs. The new values hold the rule on both hosts. A single hang still fails
  by name inside the 20 min e2e job (600 s is its largest, next to a suite of 6 to 12 min), and `combat`'s waits after
  the page load are tick budgets.
  - `scene.spec.ts` (the render test, which had the 30 s default) to 90 s: 5.9 s / 11.2 s / 16.4 to 29.0 s, one cut at
    30 s / 21.8 to 24.4 s, 15.2 to 30.1 s.
  - `walk.spec.ts` (its three cases, 30 s default) to 90 s: 5.0 to 6.1 s / 6.2 to 8.1 s / 9.9 to 26.4 s, one cut at 30 s /
    up to 27.3 s, up to 25.9 s.
  - `fuse.spec.ts` 45 s to 150 s: 4.0 s / 8.3 s / 20.8 to 31.2 s, two cut at 45 s / 21.6 to 24.3 s, 17.6 to 34.4 s.
  - `preview.spec.ts` 60 s to 180 s: 5.2 and 5.9 s / 10.7 s (the first case) / 19.0 to 47.8 s / 22.4 to 31.6 s, 25.5 to 37.9 s.
  - `self-cast.spec.ts` 45 s to 150 s: 4.2 s / 8.7 s / 18.4 to 42.7 s / 19.5 to 28.2 s, 21.4 to 26.3 s.
  - `camera.spec.ts` (its eight cases share the constant) 60 s to 150 s: 11.0 s for the view-moves case alone / 16.6 s for it / the
    three slowest cases 24.9 to 49.9 s, one cut at 60 s / 20.2 to 27.1 s, 24.6 to 34.4 s.
  - `orb.spec.ts` (the first case, about 1440 frames at the time scale 1) 120 s to 360 s: 18.4 s / 34.5 s (the second case
    4.6 s) / 96 to 108 s in 4 runs and 6 of 10 cut at 120 s / 3 of 3 cut at 120 s; with a long timeout 108 to 138 s, and
    132 to 138 s with 360 s.
  - `combat.spec.ts` (shared with the hold-V case) 240 s to 600 s: 21 s / 1.1 min / 2.5 to 3.4 min, two cut at 240 s
    (4.1 min in the loops of #426) / 2.6 to 3.5 min, 1.7 to 2.9 min; the hold-V case read 59 to 138 s.

  The slowest runs came when more processes ran beside the loops (the fixture CLI test three times at once, load average
  38 to 54): `fuse` 51.4 s, `preview` 66 s and `self-cast` 59.2 s. Each timeout is more than twice the slowest
  reading, or twice the old timeout for a case that was cut, and no reading is past half of it. They apply on the
  runner too, where the largest, 600 s, is half of the e2e job's 20 minutes (the probes' runner values above are
  unchanged). Each case still fails on what it checks, from a mutation under the same load: Hargrim's health 160 to
  161 (`scene`), her move speed 5.5 to 6 (`walk`), the damage of the Shift+F4 area 30 to 20 (`fuse`) and of the F4 shot
  (`combat`), the `data-preview` count written as 0 (`preview`), the self-cast key read as another key (`self-cast`), the
  camera that stops following her after 0.5 m (`camera`), the orb colour changed (`orb`). `camera` had two
  mutations. The one that stops following her after 0.5 m fails on an assertion (`camera.spec.ts:129`, "still facing
  east"). The first one tried, `lookAtPoint.x = 0 * keep` in `camera.ts:151`, failed the view-moves case on the 150 s
  test timeout after 2.5 min (`page.waitForFunction: Test timeout of 150000ms exceeded`), not on an assertion: the
  real-clock waits of that case (`camera.spec.ts:123` to `:142`) have no tick budget, so a camera regression there
  takes the whole timeout to show. It still fails the case, and #451 did not move the case onto the paused clock with
  a tick budget. Left as it is: the
  floor rows of `fog.spec.ts` (line 371, 240 s) read up to 132 s in the loops, past half, and no run was cut.
- Global retries are 0 in `playwright.config.ts`. A flaky spec is a bug.
- No spec has retries. `combat.spec.ts` had two, because 1 runner attempt in 6
  on 791b232 (job 111860976393) failed the probe with a first-window spike of
  3636 B in `main.ts:writeCombatHooks`. The spike isolation of #77 (run
  37434090996 on 623b031: jobs 112172123856, 112172123943, 112172123885 and
  112172123841, six attempts per scene per job, 24 per scene, the limit at 1 B
  with `expect.soft`, no retries) found the sandbox's spikes in 5 of 24
  attempts, each in one window: `writeCombatHooks` 1780 and 1712 B,
  `hud.ts:updateRing` 1440 B, `loop.ts:advance` 864 B and `entity-views.ts:find`
  864 B. Each is a one-off (one window of the attempt, in a function that reads
  0 B in its other windows) in a window where nothing was written (the sandbox's
  state does not change), so they are JIT finalization, and no settle window
  removes them. Both scenes therefore assert the median of five measured windows
  and the retries are gone (decision 12 on #63): one spiked window does not move
  the median, and a per-call or per-tick regression raises all five. (The sandbox
  moved to the second-lowest of windows 1 to 4 in #378: see the limits bullet
  below.) A local run
  of six attempts with `--js-flags=--trace-opt --trace-deopt` shows each of
  `writeCombatHooks`, `writeHooks`, `advance`, `updateRound` and `frameMany`
  marked "hot and stable" and compiled by Maglev once per attempt, with no
  deopt, so a tier-up happens during an attempt (those six attempts read no
  spike: the tracing slows the page). The live scene's spikes are one-offs too,
  but fall in windows with events (see the heap probe).

### The heap probe

The sampler is not free of side effects (#290, #304). The CDP sampling profiler, started with
garbage included, forces a full Mark-Compact whenever it is stopped. A full collection clears the
weak objects embedded in optimized code (`embedded weak objects cleared`) and throws that code back
to baseline code, where every double load and double result is boxed. A probe that started and
stopped a session per window therefore forced one collection per window (32 in 32 windows of a
Wrenna 3v3 match; 43 against 2 in the first measurement of #290) and read bytes in functions that
allocate nothing while they stay in TurboFan or Maglev. The CDP cannot include garbage without the
collection: with `includeObjectsCollectedByMajorGC` and `includeObjectsCollectedByMinorGC` both
true, or with the minor flag alone, every stop collected (20 in 20 windows with the minor flag
alone); with neither flag there was no collection and no garbage in the profile either (2.7 to 28 KB
a window where the garbage sessions read 330 to 880 KB). So the probe keeps the flags and starts
the collection less often: all the measured windows of an attempt run inside one session, and the
one collection happens when it stops, after the last window.

The windows are told apart inside the session by markers. `runMarkedWindow` runs a window as one
`page.evaluate` that calls the page's `probeWindowMarker` (installed by `openProbe`, an array of
1024 elements, so a 4 KB sample the sampler records every time), then the frame hook, then the
marker again. `stopSampling` returns the profile with its `samples` (node id, size and an
ordinal; the ordinals follow time, the array is in no set order), and `splitWindows` gives each
window the samples whose ordinals lie between its two markers, summed per node and sorted by
`summarise` like a whole profile used to be. The reads, key presses and pointer moves between
windows run inside the session too, and their samples lie outside every window. A profile with
other than two markers per window throws.

The control, one function measured both ways (Chromium 153.0.8010.12, a scratch script, not
committed; the same Wrenna 3v3 match on arena01 with an idle human, 150 plain windows of 30 frames
and then 32 measured, `dodgeInto` bytes in the 32 windows, 3 runs of each): with a session per
window, 32 collections, `dodgeInto` read 40 332 to 41 316, 46 428 to 48 384 and 67 584 to 69 600 B
in windows 3, 4 and 5, and 24 B in three or four others, 0 B in the rest; with one session, 1
collection (the stop, traced in 3 of 3 runs), 0 B in all 32 windows of all 3 runs.
The totals of the windows agree to a few percent (330 to 880 KB: the sweep files and
three's render). The two scenes read the same functions in the same ranges before and after (live:
counted code 336 to 708 B and bots 2.9 to 8.3 KB a window, `splitPath`, `plan`, `cellCenter`,
`seekShot`, `acquire` and `frameMany`; sandbox: 300 to 1200 B, `frameMany`, `acquire` and
`bot.ts:move`; 3 runs of each with the change and 3 without, and no median near a limit), so
no limit moved. The tier of a reported function is still not printed: reading it needs
`--allow-natives-syntax` and a handle on the function, and a function that is not exported has none.

Three specs count the allocations of the per-frame code over windows of frames,
with the sampling heap profiler and garbage included, so a plain heap delta is
not needed: `combat.spec.ts` on the dev-only sandbox, `live-probe.spec.ts` on
the default match, and `fog.spec.ts` on the default match with the fog of war on and, for the
hide and show windows, on the sandbox with it on.
The first two run with `fog=off` (`FOG_OFF` in `support.ts`, and each spec asserts
`data-fog` reads `off`): the fog's frame path is not in their windows, their enemy
hooks stand, and the local bots keep full vision, so the limits of 580, 780 and
18 000 B were measured on the frame they still run. The fog-on scenes are the
third and the fourth, below. They share `e2e/heap-probe.ts`, which is not a spec (like
`support.ts`) and holds the counted-code pattern, the limits, `summarise`, the
window runners (`runWindow` and `runMarkedWindow`), `openProbe`, `startSampling` and
`stopSampling`, `splitWindows`, `measureWindows`, `probeLine` and the one function
that picks the asserted figure. Each spec keeps its scene, its driving and its
end assertions. `tests/heap-probe.test.ts` pins the pure part.

- The sandbox scene is `/?scene=sandbox`: Hargrim and Quillon against Lumeth and
  Skerrow with match flow and exactly the Hargrim and Quillon kits, where only
  champion 3 (Skerrow, no kit, so it deals no damage) is a bot. The spec runs
  the 180 warmup ticks at 320x180, switches to 1280x720 for steps 2 to 7, and
  goes back to 320x180 for step 8, because on the runner a frame renders in 105
  to 210 ms at 1280x720 and the probe never looks at pixels. It is in a steady
  state: eight shots in flight and nothing to hit, with M1 held from the first
  warm-up volley to the end of the measured windows. M1 is Hargrim's arc, a
  36-tick cooldown with a reach of 3 m and nothing in reach, so the windows
  cover `startCast`, the windup, `castFired`, the arc, the cast record dropped,
  the HUD's cooldown and windup writes, the round phase and a live bot through
  the glue. The engine warms up on 4 volleys and 5 windows of 30 frames are
  measured right after the fifth volley, with no settle window: 150 ticks,
  before the first shot ends at 162. The end assertions prove the casting ran
  (the M1 icon is on cooldown) and that nothing else happened (the round, one
  death, the bot at 100, no flash).
- The realistic scene (`realistic-probe.spec.ts`): the sandbox with
  `?hargrim=realistic`, M1 held and the champion walking diagonally, south-east
  and north-west in turn, with the pointer west of him so that the arc hurts
  nobody. In every scene Lumeth's and Skerrow's manifests are answered with a
  404, so that they are drawn classic, as when the limits were set. A second scene does the same as Quillon
  (`champion=quillon&graphics=realistic`), where Hargrim, her ally, is drawn
  realistic too and stands idle: two rigs, so it has its own limit,
  `REALISTIC_PAIR_ALLOCATION_LIMIT_BYTES`, 9368 B (8528 to 9268 B over 24 local
  attempts; Quillon alone read 3696 to 4272 B with Hargrim left out by a
  temporary edit). A third scene plays her alone, with Hargrim's manifest
  answered by a 404, under the one-champion limit (the asserted figure read
  3804 to 3864 B in four attempts; the limit is so far above that one small
  escaping object a frame passes, about 4750 B, and two arrays a frame fail,
  6940 B). A fourth and a fifth scene play Wrenna and Ysmeer alone under the same
  limit. Ysmeer's manifest holds `{ x, y, z }` records of lists, which cost the
  poses their double fields while they were literals (6720 B, `PoseRecord` in
  `interpolate.ts`). 24 warm-up windows, then five measured ones, asserted with
  `pickSteadyLow` against `REALISTIC_ALLOCATION_LIMIT_BYTES`, 5524 B. The
  counted files are the sandbox's plus the player's per-frame ones
  (`src/realistic/`), whose bytes (about 4.1 to 5.3 KB a window) are boxed
  doubles of its maths. Measured locally, one worker, on a shared 6-core host at
  a 1-minute load of 5 to 7, the new player and the Hargrim-only code it
  replaced (`a51a01d`, its three `hargrim-*.ts` files counted instead), ten
  attempts each in a row and ten each in turns: the asserted figure read 4896 to
  5376 B and 4824 to 5304 B new, 4872 to 5328 B and 4968 to 5592 B old. So the
  player allocates what the old code did; a single set of ten can read higher on
  either side (the first set's largest was 48 B above the old one's). The limit is
  100 B above the largest clean new value, 5424 B, read in one of the five attempts
  after `held` was added (4944 to 5424 B). An escaping `{ dt }` in every
  `Animator.update` read 5748, 5776 and 5792 B and failed 3 of 3 attempts.
- The preview key window (#436, V4; `combat.spec.ts`, its second test): the sandbox with Quillon
  as the human (`/?scene=sandbox&champion=quillon&zoom=1&fog=off`), because the two scenes above hold M1
  and never draw a teleport marker, and Hargrim has no teleport. Quillon's SPACE is one with no windup, so
  its marker is drawn only because the preview key is held: V and SPACE are held from the warm-up to the end,
  the preview (one shape, a ring and a thin line) is drawn in every frame, and nothing is cast (the SPACE box
  stays ready), so the scene is as still as a scene can be. The warm-up is 24 windows of 30 frames, as many as
  the first scene's four volleys: a first attempt with 4 windows read 28 KB counted, all of it in the camera, the
  hooks and the aim sampling still in the lower tiers, and none in the preview modules (they read 0 B, warmed by
  `AimPreview.prime()`). Then the same five windows and the same figure as the first scene, the second-lowest of
  windows 1 to 4 against `COMBAT_ALLOCATION_LIMIT_BYTES`, 580 B, after the same profiler sanity floor
  (`PROFILER_SANITY_BYTES`, 80 KB outside the sweep files; this scene reads 365 to 383 KB). Seven local attempts (a load of 11 to 21)
  read 360, 312, 408, 408, 432, 360 and 456 B, the largest 124 B under the limit; the counted bytes of a window
  are `frameMany` alone (264 to 528 B), with one-off windows of 1200 B and 2652 B in two attempts that
  the second-lowest does not take. A positive control: an array of four numbers made in the key's branch of
  `AimPreview.update` reads 2032 B at the same figure (2452, 1880, 2064 and 2032 in windows 1 to 4) and
  fails it. The block test of the marker is the sim's `lineOfSight`, whose bytes the probe files under `sim/`
  and does not count; `packages/sim/test/vision-allocation.test.ts` measures it. The window proves that the
  counted code of a held key on a teleport slot is clean.
- The live scene is Hargrim's 2v2 on arena01, entered on `WHOLE_ARENA_MATCH` (a bare `/`
  opens the select), at time scale 1, where the hooks and the HUD change in
  every window (the human's `data-p0x` and `data-f0` on every tick, projectiles,
  hits and bars as the bots fight) and a pointer moves before every window. It
  is the scene that counts the table-driven change writes and the pointer aim
  with real changes. The clock is paused before the page loads and never runs a
  frame, so the first read is tick 0 and every tick is the hook's. The warm-up
  is plain windows with no profiler from tick 0 to the first round that begins
  after tick 2100 (round 3, begun by tick 3869 on the bots of #437, which walk to the orb from its
  warning, and by tick 3149 on those of #225, on every run so far: the bots are deterministic; it was tick 8000 and round 4, begun by tick
  8969, on the bots of #213, and round 3, begun by tick 4289, on the bots of #137),
  then 12 plain windows of the round (the lead, 360 ticks; 11 on the bots of #225), then the next 5 windows
  are measured, ticks 4229 to 4379 (3479 to 3629 on the bots of #225). The figures
  that follow are those of round 3 on the bots of #137 (the warm-up and the
  lead of 2 windows, ticks 4349 to 4499), kept as the derivation of the lead; the
  #213 paragraph below says what moved them. The
  lead is derived from three 17-window runs of round 3 with the pointer on the
  bots of #137, all three identical: the first projectile spawns in window 2
  (ticks 4349 to 4379), the first hits land in window 4 (three at once), and
  then 0 to 2 hits land per window (window 6 reads none) and 0 to 2 projectiles
  are live at the reads to the end of the run (tick 4799), with the first death
  of the round read at tick 4859. The lead is 2, the first-projectile window, as
  #97 derived it (decision 9 of batch #134); it was 4 with the first projectile
  in window 4 before the dodge (round 3 begun by tick 2609, windows 2729 to
  2879, first death at 3419) and 5 before the dash hold of #98 (round 3 by tick
  2879, first death at 3539). The margin after the last measured window is 360
  ticks (the floor is 60; 300 on the bots of #213). The human walks W and D in the first window, then A
  and D in turn at y of about 3.9 m, west of the block at x = -8, with M1 held;
  Hargrim's M1 windup is `slowed`, so the walk goes on under the cast.
- The fog-on scene (`fog.spec.ts`, fog of war F3 and F4). It is the live scene with the fog on: the same
  address without `fog=off`, the same driving (`live-driver.ts`, which `live-probe.spec.ts` imports
  too: the walk, the two pointer pixels and the driver), the same warm-up to round 3, lead of 11
  windows and five measured windows. Since F9 (#413) its bots think on their team's sight, so it is no
  longer the live scene's match (round 3 began at tick 2639 with 5 deaths, the windows ended at tick 3119),
  and it is the only scene where the bot driver's sight path runs. Each step computes `teamSight` into one
  record for the human's team and one for the other team (`updateBotSights`), refreshes the unseen floor on
  every third tick (F4: 2400 cells, `floor-overlay.ts`), updates the ghost markers, each routed
  event asks `delivered`, and each frame writes the views' visibility, the bars' and the debug circles' and the
  markers' only when it changes and draws the live markers. The counted code is the live scene's `COMBAT_CODE`
  plus `fog.ts`, `floor-overlay.ts` and `ghost-markers.ts`. The median of
  the five windows is held to `FOG_ALLOCATION_LIMIT_BYTES`, 780 B, and the bots' median to
  `LIVE_BOTS_LIMIT_BYTES`; it asserts nothing about an enemy's hook (the fog decides what those read),
  only that the match went on as the live scene's does (the round, the deaths, the human's walk and facing
  following the pointer, M1 cast) and that `data-fog` is `on` and `data-floor` is `on`. The four local attempts of F3
  read counted bytes per window of 480 336 432 504 552, 712 504 584 536 360, 552 480 488 432 480 and 528 504 528 504
  600 (medians 480, 536, 480 and 528 B), and the live scene with the fog off in the same run 624 456 560
  384 624 (median 560 B): `fog.ts` and the sight read 0 B and the figures are `frameMany` and the
  view acquire. With the refresh and the markers counted (F4, a local attempt on the pre-F9 match) the
  windows read 384 540 624 456 576 B, median 540 B: `floor-overlay.ts` and the sight read 0 B, and the figures are
  `frameMany` (288 to 456 B), the view acquire (48 to 240 B) and, once, a `ghost-markers.ts:show` of 132 B in window 1, a
  ring that began and ended between two reads. A two-element array per `Fog.update` call failed it 3 of 3 (medians 1216 to
  1344 B, 640 to 768 B of them in `stepSim`). The log line `heap probe fog sight` counts the reads that found a
  champion view hidden (13 of 117, none in the measured windows, which all end with the four champions in
  sight: the hooks are read once, after a window, so a hide and show inside one is not seen by them). On a loaded machine the 360 s test timeout fired before the run ended (a live attempt is
  about 3800 frames, 2.6 to 5 minutes on a host at a load of 30 to 50), so the timeout of the fog-on probe is 1200 s on a development host (`CI=1` or not) and 240 s on the Actions runner (`GITHUB_ACTIONS`) since #426 (see Timeouts
  under host load above; the hide and show case keeps 360 s); the figures above were read on
  a scratch copy with the timeout raised. After F9 one local run read 456 336 432 480 552 B (median 456 B,
  `fog.ts` and the sight code 0 B) and the bots' windows 2964 13336 8836 6840 4308 B (median 6840 B
  against 18 000), with 4 of 104 reads finding a champion view hidden and none in the windows.
- The fog-on hide and show scene (`fog.spec.ts`, fog of war F4). The live scene's windows end with every champion
  drawn, so they do not gate a view, a bar, a clip hook or a ghost marker that changes. This scene does: the
  sandbox (`/?scene=sandbox&zoom=1`, the fog on, at the probe viewport) with the human walking south for a window
  of 30 ticks and north for the next, across the line where the block at x = -8 hides Lumeth, so every window
  holds one change of what the team sees (hidden by about the seventh tick going south, seen by about the
  twenty-fourth going north): her view, `data-seen`, her bar and clip hooks, `data-ghosts`, the floor's
  refresh and the start or the end of her ghost marker. The engine warms up on 12 south-north cycles, and then five
  windows are measured, south, north, south, north, south, with the keys pressed and released between windows. Each
  window's read is asserted: hidden after a south window (`data-seen` without 2, `data-bar2` and `data-anim2` `x`,
  `data-ghosts` with 2, the floor under her dark) and seen after a north one. The median of the five is held to
  `FOG_HIDE_ALLOCATION_LIMIT_BYTES`, 580 B (see its comment in `heap-probe.ts`), read by the limit rule on
  the F9 head (F9 merged), 15 local attempts in 5 batches of 3 (the limit at 1 B, `expect.soft`); the V3 head (the
  aim preview merged) was then read at the committed 580 B with a plain `expect`, 15 local attempts in 5 batches of
  3 as well (the windows are logged before the assert, so no figure is lost). F9 head: medians of 336, 384 (7 times), 408 (4 times), 432, 456 and 480 B; V3 head: 336 (3
  times), 360 (5), 384 (3) and 408 B (4); runner attempts, F9 head 312, 360 and 432 B and V3 head 360, 384 and 432 B
  (one on the head before F9 read 412 B). Everything counted but `frameMany` (192 to 552 B a window) reads 0 B bar
  one-window spikes (`champion-look.ts:set` 976 and 3744 B, `clip-sampler.ts:slerpFlat` 3532 B,
  `main.ts:writeCombatHooks` 3752 B, `camera.ts:followCamera` 864 B, and on the runner `kill-feed.ts:expire` 680 B)
  that do not move a median; the 2332 B window of the first review round (head 85d9a8e) was a local `npm run check`,
  not a runner window: a local spike in `main.ts:writeCombatHooks` (1948 B, plus `frameMany` 384 B), this function's
  second (3752 B on the V3 head). The
  limit is 100 B above the largest clean median (480 B). What it gates: an array of 64 numbers made on each
  visibility change (280 B a window) read medians of 640, 688 and 712 B and fails it 3 of 3. What it does not: an
  array of 24 numbers (120 to 136 B a window) read medians of 456, 576 and 576 B (520 and 520 B before F9), under
  the limit, and an array of 10 (64 B a window) is below that. No limit fits beside the 24-number array (the largest
  clean median is 480 B and the rule's accepted margin is 96 to 120 B), and the limit is not pulled down to fail it,
  as the rule says; a change path that allocates under about 200 B a window is below what five windows of 30
  frames, with the hook's own 192 to 552 B, can tell. The sandbox's bot is not asserted.
- The live scene on the bots of #213 (a melee champion stands inside its reach).
  The first two rounds now run until tick 7529, not 4289, so round 3 is no longer
  the measured round: on the old constants (warm-up 2100, lead 2, windows 2 to 6
  of round 3) the counted code of the windows reads 3252 to 3456 B (`writeHooks`
  about 2.5 KB, `hud.ts:updateHealth` 0.3 KB), over the limit of 780 B, in two
  runs; main's bots on the same machine read a median of 456 B in round 3 at tick
  4289. Moving the lead inside round 3 does not help: leads 2 and 3 read a median of
  2448 to 3456 B of counted code (the windows read 2.4 to 3.8 KB each), leads 4, 5 and 6 read a bots median of 42 284, 45 920
  and 46 152 B (the follower's `splitPath`, over the limit of 18 000 B), and with
  lead 10 no projectile is live. Round 4 (begun by tick 8969, after a warm-up to
  tick 8000, budget 15 000) is clean from its first window: lead 4, windows 4 to
  8, ticks 9089 to 9239, counted code 276 to 660 B in every window and the bots
  2.5 to 10.5 KB (the same in 3 of 3 attempts to within a few bytes), a projectile live in every window, the first death
  read at tick 9539 (margin 300). Leads 1, 2 and 3 pass the byte limits but fail
  the assertion that a champion is staggered by a hit in a measured read, so the
  lead is 4. A live attempt is about 9600 frames, so the test timeout went from
  180 s to 360 s (it was about 2x the runner's time at 4900 frames; it would be
  about 1.05x at 9600). Scratch measurements on 3 runs of the final constants
  with `--repeat-each=3` (2.2 min locally with other jobs running), and the
  variants above in a scratch copy of the tree; the match-end rows moved with
  the rest of the cascade (see match-end.spec.ts above).
- The live scene on the bots of #437 (the bots walk to the energy orb from its warning at tick 1020).
  The match moves from the first orb round on: round 3 begins by tick 3869 (3149 before) and the lead
  11 left every measured read without a champion staggered by a hit (the assertion "a champion staggered
  by a hit in some measured read" failed in 2 runs of 2, once under a full `npm run check` and once alone
  with `--workers=1`). A scan of 40 plain windows of round 3 (not committed: the lead loop with a log of
  each read) read the first projectile live by window 2, the first death at tick 4439 (window 18, bar 2
  of the four) and a champion in `+Hit` at tick 4379 only (window 16). The lead is 12: the five windows
  are 12 to 16 of round 3, ticks 4229 to 4379, 60 ticks before the first death (the floor). Limits and
  warm-up (2100) do not move. `--repeat-each=3`, local, Node 24: 3 of 3 passed, counted-code medians
  of 528 and 600 B in the two attempts read (limit 780), bots medians of 3440 and 3248 B (limit 18 000),
  the projectile, hit, cast, preview and stagger assertions held in all three. The windows are before the
  warning, so the figures moved with the match and not with the orb code.
- The live scene on the bots of #225 (the bots contest the energy orb, which is on
  in this match since #224). The match now ends at tick 4619 in the page, so the
  warm-up to tick 8000 of the bots of #213 finds no round and fails the spec ("the
  match ended at tick 4619 before a round began"). The constants were re-measured,
  as decisions 7 and 11 of batch #223 allow (the limits of 600, 780 and 18 000 B
  do not move): the warm-up is 2100 again (round 3 begins by tick 3149; its budget
  is 2100 + 7000 = 9100), and the lead 11. The lead is read off a scratch run of 30
  measured windows from the round start, with the profiler on in each (one session
  per window, as every profiled run did before #304: see "The heap probe" above), and
  the median of the bots' bytes over each run of five: leads 0 to 9 read 57 628, 38 356,
  36 668, 33 120, 21 552, 33 120, 33 120, 24 696, 20 768 and 20 768 B (the plans of
  the chase, `splitPath` 12 to 35 KB a window, over the limit of 18 000 B; the orb is
  not warned before tick 1020, so no walk to it runs in them), lead 10 reads 8724, lead 11
  6928 and lead 12 2320 B, and the
  first death of the round is read at tick 3719, so lead 12 would leave the floor of
  60 ticks and lead 11 leaves 90. The five windows are 11 to 15 of round 3, ticks 3479
  to 3629: the round's first projectile is live by window 2, and the windows hold a
  hit, a bot casting and a champion staggered by a hit. On the final constants
  (`--repeat-each=3`, local, Node 24, 1.9 min for 3 attempts) the three attempts read
  counted-code medians of 456, 396 and 432 B (limit 780) and bots medians of 7196, 6644
  and 6936 B (limit 18 000), with the first death at tick 3719 and the margin 90. The
  windows fall 330 to 480 ticks into a round, before the warning at 1020 and the
  orb at 1200, so `orb-view.ts` is hidden and `orb.ts` is in no window; the figures
  moved with the match and not with the orb code. A live attempt is about 3800 frames
  (about 9600 on the bots of #213); the test timeout stays 360 s. `orb.spec.ts` and
  the `match-end.spec.ts` rows ran green with `--repeat-each=3` on the same tree: the
  orb is up from tick 1392 and taken at tick 1468 in the first test, and the match-end
  figures are in the rows above.
- The live scene's pointer. Before every window of the run, from the first read
  (the warm-up, the lead, the measured windows and the run-on), a synthetic
  `mousemove` is dispatched on `window` through `page.evaluate`. The page runs
  the client's listener before the call returns, as it does for the keys, so the
  window that follows samples it. Two pixels of the 320x180 viewport alternate
  by window, (63, 39) and (45, 97). They are derived like the ground points of
  `walk.spec.ts`, 'faces the mouse cursor', with the client's own raycast (the
  fitted camera of arena01 at 320x180, project the ground point, round the
  pixel, cast it back), and the derivation is a comment in the spec: the first
  reads as (-14.05, 9.02) m, north-west, and the second as (-13.98, -1.04) m,
  south-west. Both lie west of the walk, 4 to 6 m to the side of the human, so
  the facing stays over 0.5 in |sin| and Hargrim's M1 arc points away from the
  enemies, which come from the east. The real mouse is the walk spec's: the
  probe only needs the listener's path (`pointerMove`, then `sampleAim` and
  `groundAimFromPointer` on every frame). The end assertions: phase round, the
  same round and the same death count at every read, the human's bar not "x", a
  projectile in flight at some read and a hit landed between the first read and
  the last (the counts per window are in the log), 29 to 31 ticks per window,
  `p0x` and `f0` different across every window, |sin f0| over 0.5 at every read
  after a measured window, and the sign of sin f0 at each of those reads equal
  to the side of the pointer point that window started with (that proves the aim
  followed the pointer through `sampleAim` in every window), M1 on cooldown in
  at least one read, then the sanity floor, the limit and the bots bound. After
  them the windows run on to the first death of the round, which must come at
  least 60 ticks after the last measured window. Logged, not asserted: per
  window, the projectiles, hits and bars that changed. `combat.spec.ts` has no
  pointer: F4 fires at the default aim.
- Why the live scene is measured in round 3. A live match gives the engine no
  time before its first death (tick 449 on the normal bots of f7e10f0, 719 on
  easy): from tick 0 the counted code read 16 to 81 KB per window, and 3 to 6 KB
  at ticks 570 to 720 (the heap numbers of code that has not reached the
  optimizing tier: `draw`, `loop.ts:advance`, `health-bars.ts:update`,
  `writeHooks`). Rounds 1 and 2 supply the time. The profiler and the tier-up,
  answered by a bounded local test on 1670d1b (a scratch spec, not committed): 3
  attempts with the profiler on in every window from tick 0 (a session per window then, with the
  collection each stop forced: see the start of this section), against 3 first
  profiled at tick 800, 1200 and 1600, one attempt each. The profiler does not
  move the tier-up of the per-frame functions. `writeHooks`, `advance`,
  `health-bars.ts:update`, `main.ts:draw` and the interpolation read bytes up to
  tick 689 in all three fully profiled attempts (2.4 to 4.1 KB of counted code
  per window at ticks 689, 659 and 629), and none of them reads a byte in the
  first profiled window of the attempts that start at 809, 1229 and 1619, so the
  engine had tiered them up with the profiler off just as it did with it on. The
  bytes that remain after tick 800 are the event paths and one-offs, in both
  groups alike. The counted code was last at or over 780 B at tick 1469, 1829
  and 2069 in the fully profiled attempts and at 1739 (first profiled at 800),
  1829 (1200) and 2219 (1600), and every one of those windows is an event window
  of a fight at 780 to 868 B (`entity-views.ts:acquire`,
  `feedback.ts:routeEvents` and `impact-rings.ts:spawn` over a `frameMany` of
  336 to 612 B) or a one-off (`champion-look.ts:set` 1296 and 1936 B,
  `hud.ts:updateRing` 1296 B, `main.ts:writeCombatHooks` 864 B), plus one fight
  window at tick 3419 of 792 and 804 B in the attempts that start at 1200 and
  1600. So the first tick from which the counted code stays under the limit is
  not a sharp figure, and 2100 stays as the warm-up with the profiler off: it is
  not shorter with the profiler on, and no attempt shows the profiler delaying
  the clean state. Counting tier-up in ticks rather than time
  (`--no-concurrent-recompilation`) does not clean the bots' figures either: it
  moves which functions box ([bots](bots.md#in-the-browser)).
- A window is one `page.evaluate` call of the client's dev-only hook,
  `window.__runProbeFrames(30)`, which runs `frameMany` in `local-start.ts`: 30 calls
  of `frame` with timestamps one tick apart (one sim tick each), with no
  `requestAnimationFrame` and no three animation loop. The sandbox's steps 2 to
  7 keep the paused Playwright clock and their tick-exact reads. Once the hook
  has run, the fake clock must never run a frame again: the hook's timestamps
  are ahead of it, and the loop clock returns no step for a timestamp behind its
  last. The F4 volleys between sandbox windows go through the keyboard: a key
  press is dispatched in the page before its call returns, and `fireVolley`
  reads `debugShots` back and checks that all 8 fired, so every shot is in the
  state before the next window. The live scene's keys go the same way between
  windows. The hook is behind `import.meta.env.DEV`, like F4; see the dist grep
  in [client](client.md).
- The counted code is the `COMBAT_CODE` pattern: the combat render modules,
  the pose and overlay helpers, the loop clock, the input sampler, the pointer
  aim (`camera.ts`), the HUD writer and its views, the tooltip hover of the
  ability boxes (`hud-tooltip.ts`, whose `update` runs every frame), the scoreboard writer
  (`scoreboard.ts`; its DOM module `scoreboard-dom.ts`, with the Tab listener,
  is event code and is not counted), the kill feed, the champion names, the
  result screen's writer (`result-screen.ts`), the text tables of the hooks and
  the HUD (`hook-text.ts`), the client's bot-driving glue
  (`bot-driver.ts`), the realistic player's per-frame files (`realistic/`:
  `animator.ts`, `rig.ts`, `hand-constraint.ts`, `motion.ts` and each
  champion's profile file), the sound (`audio.ts`: `routeSounds` and `play` run on
  every step's events, and both probe specs unlock the audio with a real
  gesture before the first measured window, so the counted calls reach real
  Web Audio), the champions' clips (`champion-anim.ts`, the state machine, and
  `clip-sampler.ts`, which poses the bones: both run for every champion in every
  frame), the orb view (`orb-view.ts`, whose `sync` runs after every step; it is
  hidden in the windows, which fall before the warning, and reads 0 B), the aim
  preview (`preview.ts`, which picks the plan of the cast in its windup, and
  `preview-plan.ts` and `preview-views.ts`, which place and draw it; the sim's
  `lineOfSight` behind the teleport marker is `sim/vision.ts` and is not counted,
  and no window plays a teleport: its allocation is the sim's own allocation test)
  and everything in `main.ts`, `match-scene.ts` and `local-start.ts` (since #434 `main.ts` is the page and
  runs once; the hook hosting `frameMany` is in `local-start.ts`, and the draw, the sampling of the aim and the
  hook writers are in `match-scene.ts`, so the figures of earlier batches that name `main.ts:frameMany`,
  `main.ts:draw` or `main.ts:writeCombatHooks` are those functions) and the
  one `opensSelect` call of the page's module evaluation. The pre-match select
  (`select-dom.ts`, with `launch.ts` and `result-dom.ts`, uncounted builders
  like `hud-dom.ts`) never runs in a frame and never runs in either probe, since
  both addresses carry a key, so `COMBAT_CODE` has no entry for it.
  Three's `onAnimationFrame` is logged and not counted: no frame
  of a measured window runs through it. A new module on the frame path goes
  into the pattern. The bots package is not counted, and its bytes are the
  sixth figure of the probe line; the live scene bounds them apart: the median
  of the five measured windows' bots figures (not the bots figure of the
  window that is the median by counted bytes) must be at most
  `LIVE_BOTS_LIMIT_BYTES`, 18 000 B (`heap-probe.ts` has the figures, and
  bots.md, Allocation, In the browser, the causes). The bytes in a browser
  window were: 0.6 to 0.9 KB per window in the sandbox (`bot.ts:move` of its
  one bot, not asserted; `rng.ts:next` is gone since #108), and in the live
  scene's measured windows on bc1d6f1 25 to 131 KB per window on the runner, a
  median window of 52 and 40 KB in two jobs (39 to 44 KB over 15 local
  attempts): the garbage of the plan search, about 53 KB a plan, and the calls
  V8's Maglev tier boxes, `Number.isFinite` and `hypot2` among them (bots.md).
  After the fixes of #93 the median window read 3.2 to 4.0 KB locally (windows
  of about 6.1, 10.8, 2.6, 3.7 and 1.6 KB) and 3588, 3912 and 3756 B in the
  three runner jobs on 04be0f9, on windows 5 to 9 of round 3. The dash hold of
  #98 moved the measured windows to windows 4 to 8 of a round 3 that begins at
  tick 2609, and there the median window reads 6404 to 7996 B over 15 local
  attempts, 6952, 7348 and 7200 B in three runner jobs on 4ea802d and up to
  7568 B in the tester's twelve attempts (main's bots read 5744 to 6416 B
  there). The dodge of #137 moved the round to begin at tick 4289, and the lead
  of 2 puts the measured windows at windows 2 to 6 (ticks 4349 to 4499), the
  first plans of the chase: the median window reads 8908 to 11 980 B over 15
  local attempts, the top three (11 720 to 11 980 B) with one interpreted call
  of 2.5 to 2.9 KB in window 3 (the windows 17.5 to 20.6 KB, 8.9 to 11.9 KB, 1.0
  to 1.4 KB, 12.6 to 13.3 KB and 3.7 to 4.0 KB). Windows 2 and 3 are the
  follower's plans by function (`splitPath` 13.3 to 13.9 KB and 6.4 to 6.7 KB),
  mostly the cold plans of the chase: with the dodge off (a different match,
  round 3 by tick 2609) they read 14.5 and 14.6 KB against 17.5 to 20.6 KB and
  8.9 to 11.9 KB here, and a replan after a sidestep lands in `follow.ts` too.
  The limit is now 18 000 B: 50 percent above the largest clean median, 11 980
  B (17 970, rounded up to 100; it was 12 000 B, 50 percent above #98's
  7996 B), the same rule, with the three attempts that have one interpreted
  call counted clean (decision 12 of #91). The 15 medians are 8908, 9012, 9056,
  9056, 9200, 9296, 9296, 9368, 9388, 9416, 9480, 9484, 11 720, 11 844 and
  11 980 B. At the merge the rule is applied again over every source (the
  decision 18 addendum of #91). It is under
  a quarter of the smallest median with the fixes reverted (208.2 KB on these
  windows, 61.9 KB on #98's, 38.9 KB on the old ones), which fails the bound in
  every attempt (3 of 3 local on these windows). It does not catch one reverted
  fix alone (`aim`'s 1.2 KB leaves the median under the bound). A runner median
  above the limit reopens it. The windows after a round starts are
  not asserted: megabytes before the fixes, 0.04 to 0.72 MB in the first window
  of a round after them, locally (bots.md). `summarise` gives the bots' files
  the prefix `bots/`, as it gives the sim's `sim/`, so a bots file such as
  `bot.ts` never matches a client entry. Bytes of an inlined callee land on its
  caller: V8 inlines `frame` and its callees into `frameMany`, so their bytes
  show on it, and bots bytes inlined into the glue show in `bot-driver.ts` or
  `stepSim`.
- A blind mode, seen locally only. In some local attempts every counted function
  read 0 B, `frameMany` included (which otherwise reads 252 to 588 B per window,
  one boxed number per frame), and a mutation read no mutation-sized figure: 13
  and 15 attempts of the first two 35-attempt runs read 0 B, and in mutation
  runs two lines read 216 to 276 B (a blind `frame` array and a blind
  `BotDriver.think` array; the same lines read 1664 to 1764 B and 1448 to 1552 B
  when rerun), with the machine busy throughout. It came back on 8d80073 in a
  35-repeat run in a single browser process, from the sixth attempt on, and not
  in batches of 3 repeats (13 live and 10 sandbox attempts, and 15 live attempts
  in 5 batches, had none). So the practice is batches of 3 repeats per
  invocation, and the criterion for calling an attempt non-blind is that every
  one of its windows has counted bytes (a window with 0 B counted, or a mutation
  run whose medians sit at the `frameMany` figure, is blind): the 15 live
  attempts of 1670d1b all read at least 276 B in every window and the 15 sandbox
  ones at least 204 B (5 batches of 3 each). The local figures below rest on
  such attempts only (the lowest median was 528 B live and 324 B in the
  sandbox). Two live mutation runs of that head read blind, passed and had to be
  rerun: the `data-p0x` template at 24 B in 3 of 3 attempts and the
  `BotDriver.think` array at 0 to 24 B; they read 2428 to 2628 B and 1536 to
  1568 B when rerun. No runner attempt was blind (48 of 48 of the isolation read
  at least 228 B in the counted code), but 216 to 276 B, the figure of a blind
  mutation run, is above that, so a floor on the bytes does not separate blind
  from clean: a green local run proves nothing alone, a mutation check needs
  every attempt red and the mutated function in the log, and a clean read near 0
  B is not a measurement of the code.
- The live scene asserts the median of the five measured windows, and the
  sandbox, since #378, the second-lowest of windows 1 to 4 (`pickSteadyLow` in
  `e2e/heap-probe.ts`: window 0 is left out, and of the other four the
  second-lowest decides, so one or two spiked windows cannot move it and three
  high ones fail it; see the #378 bullet below). A window's figure is its counted
  bytes (see the retries bullet above for why). Window 0 of the sandbox holds the first-frame acquire of the
  volley's eight views and reads 636 to 1092 B counted in every attempt (80
  attempts: the 24 runner lines of the isolation, 35 local, the 15 of 1670d1b
  and the 6 runner attempts of 3def3bc, which reached 1092; the acquire is 336
  to 660 B of it, and 720 to 1176 B in the 15 attempts of #378), which both
  statistics ignore; the live scene's windows hold the
  round's first projectiles, the first hit and the rings: the event paths
  (`entity-views.ts:acquire`, `feedback.ts:routeEvents`,
  `impact-rings.ts:spawn`) cost 24 to 330 B in a window, with one-off spikes of
  1.3 to 5 KB in `hud.ts`, `impact-rings.ts`, `main.ts` and `champion-look.ts`,
  each in one window.
- The limits are literals in `e2e/heap-probe.ts`, one per scene, with their
  figures in the comment beside them. Both follow the limit rule: about 100 B
  above the largest clean median, local and runner, and below the smallest
  mutation the scene gates. They were read on a copy of the spec with the limit
  at 1 B and `expect.soft`, 15 attempts per scene on 1670d1b in 5 batches of 3
  repeats, none blind. Sandbox until #378: 600 B on the median of five (since #378
  580 B on the second-lowest of windows 1 to 4, in the #378 bullet below; the
  derivation of the 600 B follows as it was). In a steady state every counted function
  reads 0 B except `frameMany`, which reads 300 to 588 B (9 to 18 B per frame,
  one boxed number per frame at the call into `frame`, which stays whatever the
  shape of the hook: the timestamp as an argument, as an integer, in a field of
  the loop clock, and with no argument at all, where no number crosses the call)
  and carries the bytes of whatever V8 inlines into it. The largest clean median
  of five is 504 B, from the 24 runner attempts of the isolation (before the
  fixes of #87 and #89) and, with the fixes in, once locally on b7df9fb (2
  attempts: 336 and 504 B). The other figures with the fixes in: at most 456 B
  over the 15 local attempts, 480 B over the tester's 3 local attempts on
  3def3bc (360, 480 and 480 B) and 456 B over the 6 runner attempts on 3def3bc
  (384, 360, 432, 432, 456 and 408 B, run 37456539110). The limit is 96 B above
  504 B (about 100 B, to a round 600 B) and 292 B under the smallest
  sandbox-gated mutation (892 B). It was 640 B, 136 B above the largest figure,
  which is outside the margins the rule has accepted (96 to 120 B). Against 600
  B the eight per-call mutations of the table were rerun on the sandbox and all
  failed 3 of 3 (medians 940 to 3132 B). The worst window is not a stable
  figure: window 0 read 744 to 1032 B clean in the 15 attempts, 792 to 1092 B in
  the 6 runner attempts (636 to 1068 B in the 74 attempts before those) and 1224
  to 2140 B with a spike. Live: 780 B, its own literal, because the event
  windows raise the base and a moving pointer is present in every window: on
  1670d1b the median of five was at most 684 B over the 15 local attempts (a
  worst clean window of 780 B, and 3 spikes in 75 windows: `feedback.ts:hit`
  1548 B, `hud.ts:updateRound` 1944 B and `health-bars.ts:update` 1944 B), above
  the sandbox's 600 B of then. The runner medians of the earlier shape (7b80afd, no
  pointer, `draw` excluded: jobs 112201476995, 112203346352 and 112205063119)
  were 588, 540 and 660 B, at 1.0 to 1.1 min per live attempt; the six runner
  attempts on 3def3bc read 660, 552, 636, 516, 576 and 528 B, with `sampleAim`,
  `camera.ts` and `draw` at 0 B in every window, 41 s to 1.1 min per live
  attempt (1.1 min, 50.8 s, 40.9 s, 51.3 s, 1.1 min and 47.4 s, about 2.7x
  margin against the 180 s timeout) and 2.7 to 4.2 min for the whole Playwright
  run of 19 tests. The live limit is 96 B above the largest clean local median
  (684 B), 120 B above the largest of those runner medians (660 B) and 228 B
  under the smallest live-gated mutation, the per-change `data-p0x` write (1008
  to 1176 B). A runner live median above 780 B reopens the limit under the limit
  rule (about 100 B above the largest clean median, below the smallest
  live-gated mutation; if none fits, stop and report). The figures of the PR's
  runner proof are in its body.
- The sandbox limit read again on 722f6e4 (#378). The record of PR #380 comes
  first, as it was written, and the change it led to after it. One
  CI attempt read 712 B (run 48995896254, first attempt, job 150704153349): the
  windows were 1004, 360, 4824, 384 and 712 B, window 0 with the volley's acquire
  and a `kill-feed.ts:expire` of 140 B, window 2 with an `entity-views.ts:find`
  spike of 4440 B, and window 4 with `frameMany` at 504 B and `hud.ts:updateShield`
  at 208 B. When window 0 and one more window are high, the median is the largest
  of the other three, so one more one-off of 200 B or so in them decides the
  attempt. Over 95 attempts of the probe with the limit at 1 B (15 local in 5
  batches of 3 repeats, 11 earlier CI attempts (the 10 clean ones of the table below and the failed one, which has its own row), and 69 runner attempts of the
  temporary workflow runs 49081646398 and 49082182101, 24 of them plain and 45
  with V8's `--trace-deopt --trace-opt`) the medians were 336 to 480 B locally,
  288 to 528 B on the runner (504 B at most without the trace flags) and 712 B once.
  `hud.ts:updateShield` read above 0 B in 3 attempts, all on the runner: 208 B and
  236 B in window 4 (the failed attempt, and run 49002324404) and 5480 B in window
  3 (job 150977790653); `hud-tooltip.ts` read 0 B in every window. It is not
  steady code: in the 39 traced attempts with window marks (36 on the runner, 3
  local) the only deoptimizations of the HUD's status readers are "wrong map" at `readShieldView` and `readSlotViews`, in every
  attempt before window 0 (the priming's `source` literal is the only map their
  first load has seen when the real champion arrives), and none in a measured
  window; the Maglev compile of `updateShield` is marked and completed inside
  window 4 (every local attempt, 19 of the 36 runner ones), those of `frameMany`
  and `readShieldView` inside windows 0 and 1. With `--no-maglev --no-turbofan`
  `updateShield` reads 0 B in the lower tiers (3 local attempts). So the 208 B is
  taken to be the install of the compiled code landing in a window on a loaded
  runner, which is a reading and not a proof. No limit fits the rule: the
  smallest sandbox-gated mutation, the `ResultScreen.update` template, now reads
  656 to 704 B over 6 local attempts (892 to 944 B on 1670d1b; 128 to 416 B of
  it in `result-screen.ts:update` itself), 56 B over 600 B and under the 712 B
  of a clean attempt. The two ranges overlap, so a limit that passes the clean
  712 B (about 812 B by the rule) no longer fails that mutation.

  The change (the owner's answer to the open question, option 1): the sandbox
  asserts the second-lowest of windows 1 to 4 (`pickSteadyLow`) against 580 B,
  and the live probe keeps the median of five and 780 B. Why this statistic:
  window 0 always holds the volley's acquire (720 to 1176 B counted in the 15
  local attempts, `entity-views.ts:acquire` 432 to 648 B of it), and a compile,
  an install or a collection lands as a one-off in a window or two (9540 B in
  `hud.ts:updateRing`, window 1 locally; 16 756 B in a runner window 2; the 4824
  B of `entity-views.ts:find` of the failed attempt), while a regression raises
  every window. The second-lowest of windows 1 to 4 fails only when three of
  the four are high, so one or two spikes cannot move it; the median of five
  could not give that when window 0 and one more window were high (712 B), and
  the lowest of the four (a single low window decides) and the mean of the
  middle two (548 B on the failed attempt, 622 B on the weakest mutation) do not
  separate better. The limit rule, read on a scratch copy of the spec with the
  limit at 1 B and `expect.soft` (15 local attempts in 5 batches of 3 repeats
  on af330db, none blind, the host loaded by the probe's own runs) and on the
  runner attempts of the temporary workflow runs, whose per-window figures the
  logs hold:

  | Clean source | Attempts | Largest second-lowest of windows 1 to 4, B |
  |---|---|---|
  | Runner, plain (runs 49081646398 and 49082182101) | 24 | 480 (windows 1008, 480, 16 756, 504, 384; the median of five read 504) |
  | Runner, `--trace-deopt --trace-opt` (same runs) | 45 | 456 |
  | CI attempts before the temporary workflow runs (one per run: 48990896633, 48990960897, 48998217112, 48995017749, 48993556079, 48991048255, 49003729640, 48992451697, 49002324404, and the second attempt of 48995896254) | 10 | 432 (312 to 432) |
  | Local, `af330db` | 15 | 408 (288 to 408; the median of five read 336 to 480) |
  | The failed attempt (run 48995896254, windows 1004, 360, 4824, 384, 712) | 1 | 384 |

  The largest clean value is 480 B, a runner attempt, and the limit is 580 B, 100
  B above it. The 500 B first proposed is 20 B above a runner value and was not
  used. `hud.ts:updateShield` read 180 or 208 B in window 4 of 7 of the 51 local
  attempts of this read (never in windows 0 to 3) and `hud-tooltip.ts` 0 B in
  every window.

  The eleven mutations the sandbox still gates, as the second-lowest of windows
  1 to 4 over 3 local attempts each (af330db, one batch of 3 repeats, each
  window read from the log; the lines are those of the table of the mutation
  rule below). Every attempt reads above 580 B:

  | Mutation | Second-lowest of windows 1 to 4, B |
  |---|---|
  | template per `Hud.update` (the smallest that stays gated) | 992 to 1088 |
  | template per `Scoreboard.update` | 1028 to 1056 |
  | array per `BotDriver.think` | 1136 to 1240 |
  | closure in `routeEvents` | 1224 to 1364 |
  | array in `frame` | 1440 to 1464 |
  | clip time as an argument | 1728 to 1852 |
  | `toPlayerInput` literal | 1968 to 2088 |
  | template to `data-p0x` per call | 2240 to 2312 |
  | object in `draw` | 2760 to 2940 |
  | binding table per frame (`poseChampion`) | 3084 to 3228 |
  | object per view update (`poseChampion`) | 3096 to 3364 |

  One confirmation against the real assertion, on the final code: the
  `Hud.update` template fails the sandbox in 3 of 3 attempts (see the PR body
  for the windows). The other ten are shown from the windows, since the
  statistic is a pure function of them.

  The `ResultScreen.update` template was not gated by any probe after this
  change, and is gated since #391 by a Node allocation test of its own (see
  "The Node allocation test of `ResultScreen.update`" below). The live
  probe never gated it (836 to 860 B against 780 B, and 704 B and 752 B passed
  in the 12 attempts before), and the sandbox no longer does: it reads 544 to
  704 B as the second-lowest of windows 1 to 4 over 6 attempts (672, 704, 640
  and then 544, 568, 652 on the real spec at 580 B; 464 to 664 B as the lowest
  of the four) and the real assertion missed it in 2 of 3 attempts (544 and
  568 B passed, 652 B failed). The mutation adds only 128 to 448 B a window
  (`result-screen.ts:update`) on a `frameMany` of 192 to 552 B, so it sits
  64 B above the largest clean runner value (480 B), and no statistic and limit
  of the windows read here keeps about 100 B on both sides of it (the lowest of
  the four: 464 B against 432 B clean; the mean of the middle two: 622 B against
  548 B; the median of five: 672 B against the 712 B of the failed attempt).
  The owner took the loss of this gate over a limit that fails clean
  attempts, and #391 gave the mutation the gate of its own described below.
- `main.ts:sampleAim`, `camera.ts` and `entity-views.ts:draw` read 0 B. On
  1670d1b the three read 0 B in all 75 windows of the 15 live attempts (the
  pointer present and moving), and `draw` and the camera module in all 75
  windows of the sandbox. Both were once the live scene's allocations: the aim
  sampling made a DOMRect, an NDC object and a hit object per frame (about 85 B,
  2.3 to 2.7 KB per window, issue #87), and `draw` called `mesh.position.set(x,
  y, z)` per live slot, three raw doubles that V8 boxes where the optimizing
  tier does not inline `Vector3.set` (a cold branch with few live views: on the
  runner `draw` read 228 to 912 B per window, and 1.1 to 1.5 KB in the window of
  the first hit, in 19 of 24 attempts, and the live scene had to leave it out of
  its count, issue #89). The reproduction is a run with
  `--js-flags="--no-turbofan --no-maglev-inlining"` on a scratch Playwright
  config (never committed): before the fix `entity-views.ts:draw` read 156 to
  1164 B per window in 15 of 15 live windows, and 0 B in 15 of 15 after it. The
  rule for both: no raw double crosses a call on the frame path, so the code
  passes objects in and reads fields out (the canvas rect is copied into an
  object once per resize, the ground point is written into a scratch record, and
  `draw` writes the fields of the mesh's position).
- Five more frame-path functions read 0 B (#117). On 13dab62 plus the carries,
  `main.ts:draw`, `entity-views.ts:draw`,
  `debug-overlay.ts:updateChampionCircles`, `feedback.ts:routeEvents` and
  `impact-rings.ts:spawn` read 0 B in all 60 windows of the 12 local attempts of
  each scene (4 batches of 3 repeats, none blind). `draw` places the champion
  views through `placeChampion` (position fields, the facing through
  `rotation.fromArray`), the overlay's circles group is handed back once from
  the build, the draw calls take the clock record and `routeEvents` passes the
  event records. One lesson came from the rings: a hit is rare, so its code runs
  in V8's interpreter, where every load of a double field allocates a heap
  number. With the record passed on, `spawn` still read 24 to 252 B in the
  windows that hold a hit, because it loaded `x` and `y`; it now keeps the
  record and the rings' `draw` (hot) reads the coordinates, and the colour is
  copied only when a ring's tint changes. Before the carries `routeEvents` read
  24 to 132 B and `spawn` 24 to 108 B in those windows. The counted medians
  stayed in the old range: 336 to 456 B on the sandbox and 408 to 552 B live.
  Logged, not asserted: `impact-rings.ts:draw` reads 24 B in window 1 of the
  sandbox in 5 of 12 attempts (the first ring it draws), and one-off spikes of
  `interpolate.ts:placeChampion` (4332 B, once, sandbox) and
  `audio.ts:routeSounds` (1944 B, once, live) fell in one window each.
- The animation modules read 0 B (#111). On 415ba94 (the code of the package
  after its fix round), `champion-anim.ts` and `clip-sampler.ts` read 0 B in all
  75 sandbox windows and in 74 of 75 live windows of the 15 local attempts of
  each scene (5 batches of 3 repeats, none blind), the exception being one
  window of 468 B in `clip-sampler.ts:blendChannel`. Across the 27 attempts per
  scene of the round's reruns the modules read 0 B but for one-off windows: 1 of
  135 sandbox and 2 of 135 live windows, 144 to 468 B each, in `blendChannel` or
  `slerpFlat`, with no median moved. The counted medians stayed in the old
  range: 336 to 432 B on the sandbox and 432 to 588 B live, against 600 B and
  780 B, so no limit moves. The bots' medians were 6608 to 7728 B. Logged, not
  asserted: `impact-rings.ts:draw` read 24 B in window 1 of the sandbox in 11 of
  15 attempts, and one-off spikes of `main.ts:draw` (6672 B, sandbox, once) and
  `main.ts:writeCombatHooks` (1944 B, live, once) fell in one window each. The
  fix round added a 3-tick crossfade when a cast replaces an overlay, and
  without a priming script the live scene read one-off 2 to 10 KB spikes in
  `slerpFlat` and `writePose` in 5 of 12 attempts (0 of 6 without the
  crossfade): the first replacement of a playing overlay was a branch V8 had no
  feedback for. `createClipRig` now poses a scripted match (`scriptAnims`, every
  state of the machine, a crossfade included) through the new rig at load and
  puts the bones back at rest, which cut it to the one window above. The package
  found three things on the way, each the kind of bytes that is easy to ship:
  - A double that comes out of a branch merge with an integer constant on one
    side (`x = cond ? 1 : w`, a `let` assigned in an `if`, a negation under an
    `if`) is boxed by V8's Maglev: one heap number, 12 to 16 B, on every call.
    The first state machine read 24 to 768 B per window in `stepRun`, 150 KB in
    a bench of 12 000 calls (a scratch spec that imports the module in the page
    and runs it under the sampling profiler, never committed), and 0 B in all of
    them once every such merge became a store in a branch or arithmetic on a 0
    or 1.
  - A branch V8 has no feedback for deoptimizes the function that holds it, and
    the function then runs in the interpreter for hundreds of calls, where every
    double allocates. The first state machine read `champion.dash` and its
    `dirX` and `dirY`, and the first dash of the live match (a bot's Glide) cost
    25 to 29 KB per window in `stepRun` for the four windows after it and 7.8 KB
    in `stepOverlay`, which is inlined into the same caller. The dash is now the
    sim's `dashStarted` and `dashEnded` events, which the cold handler turns
    into an integer, and the direction of a dash is the displacement of the
    frame.
  - A closure that captures a parameter makes its function allocate a context on
    every call, not once per closure: the row below with `() => anim.mode` read
    2.0 to 2.5 KB a window in `stepRun`, where `() => RUN_SETTLE` (nothing
    captured) is one function object per transition.
- To read the per-function figures, read the "combat code allocated" line of a
  failure message, or the per-window lines `heap probe <scene> attempt N window
  W: counted ...` that every attempt logs. Excluding `frameMany` from the
  pattern is not an option: with it excluded, the escaping array in `frame` and
  the `ResultScreen.update` template passed, because V8 inlines their code into
  `frameMany`.
- The sanity floor: the lowest window outside the sim's three sweep files
  (`projectile.ts`, `geometry.ts` and `area.ts`, whose garbage was about 790 KB
  per window until #62 and is 5.7 to 18 KB now, total minus outside the sweep
  files in 9 windows of a local run on 66f4828) must exceed 80 KB, about a third
  of the lowest figure measured with the hook on a head that contains #62,
  264,652 B. The floor only proves that the profiler sees garbage.
- The mutation rule: a change to the probe, its pattern or the frame path is
  checked by applying each of these alone, on each scene, and seeing the spec
  fail on every attempt of the scene or scenes the table gives it (all three
  attempts, with no retries): an escaping array in `frame`, a template string
  written to `data-p0x` on every `writeHooks` call, a closure in `routeEvents`,
  an escaping `{x, y}` in the entity views' `draw`, the old `toPlayerInput`
  literal, a template string built on every `Hud.update` call, an escaping array
  built on every `BotDriver.think` call, a template string built on every
  `ResultScreen.update` call and the canvas rect asked from the DOM on every
  `sampleAim` call. The first seven fail every attempt on both scenes, `draw`
  among them since the exclusion is gone. Each line keeps its object reachable
  through `globalThis` (the compiler removes an unused one: the lesson of #72).
  The median of five, as bytes per attempt over 3 attempts, plus the line, both
  columns on 1670d1b with the measured windows after the lead; the sandbox
  column is the median of five against 600 B, as it was read then, and the
  figures of the sandbox's statistic since #378 are in the #378 bullet above.
  Two kinds of line are gated by one scene, as decision 2 on #91 reads the
  criterion: the per-change pair and the rect row are the live scene's (the
  sandbox never changes the position or the facing in a window and never moves
  the pointer). The `ResultScreen.update` template is gated by no scene since
  #378 but by a Node test since #391 (it read 892 to 944 B as the median of five against 600 B,
  and 544 to 704 B as the second-lowest of windows 1 to 4 against 580 B; on the live scene
  it read red in 3 of 3 attempts here, but only 56 B over the limit, and 704 B
  and 752 B passed under 780 B in the 12 attempts before). The limit is 580 B
  on the sandbox (the second-lowest of windows 1 to 4) and 780 B on the live
  scene (the median of five). Places are given by function, since line numbers
  go stale:

  | Mutation | Function and place | The line as applied | Sandbox, B | Live, B |
  |---|---|---|---|---|
  | array in `frame` | `main.ts:frame`, after `const steps = clock.advance(now);` | `(globalThis as unknown as { __j?: unknown }).__j = [steps, now];` | 1600 to 1728 | 1720 to 1876 |
  | template to `data-p0x` per call | `main.ts:writeHooks`, after `const x = Math.round(champion.x * 100);` | `` canvas.setAttribute('data-p0x', `${x},${Math.round(champion.y * 100)}`); `` | 2844 to 3068 | 2428 to 2628 |
  | closure in `routeEvents` | `feedback.ts:routeEvents`, first line | `(globalThis as unknown as { __f?: unknown }).__f = () => state.tick;` | 1884 to 2020 | 1800 to 1988 |
  | object in `draw` | `entity-views.ts:draw`, after `const y = this.options.y;` | `(globalThis as unknown as { __o?: unknown }).__o = { x: alpha, y };` | 3024 to 3144 | 3068 to 3348 |
  | `toPlayerInput` literal | `input.ts:toPlayerInput`, replacing `return out;` | `return { moveX: out.moveX, moveY: out.moveY, aimX, aimY, buttons };` | 2016 to 2088 | 2216 to 2320 |
  | template per `Hud.update` | `hud.ts:update`, first line | `` (globalThis as unknown as { __t?: unknown }).__t = `t${state.tick}`; `` | 1612 to 1776 | 1352 to 1468 |
  | array per `BotDriver.think` | `bot-driver.ts:think`, first line | `(globalThis as unknown as { __b?: unknown }).__b = [state.tick, inputs.length];` | 1320 to 1996 | 1536 to 1568 |
  | template per `ResultScreen.update` | `result-screen.ts:update`, first line | `` (globalThis as unknown as { __r?: unknown }).__r = `r${state.match?.round}`; `` | 892 to 944 (not gated since #378: 544 to 704 against 580; gated by the Node test of #391: 24.2 B a call against 4 B) | 836 to 860 (not gated: red here, 56 B over the limit; gated by the Node test of #391) |
  | rect per frame in `sampleAim` | `main.ts:sampleAim`, the rect argument of `groundAimFromPointer` | `renderer.domElement.getBoundingClientRect()` in place of `canvasRect` | 336 to 504 (passes: no pointer) | 1020 to 1148 (live-gated) |
  | object per view update | `clip-sampler.ts:poseChampion`, first line | `(globalThis as unknown as { __m?: unknown }).__m = { t: rig.time[0] };` | 3728 to 3820 | 3584 to 3740 |
  | binding table per frame | `clip-sampler.ts:poseChampion`, first line | `(globalThis as unknown as { __m?: unknown }).__m = rig.bones.map((bone) => bone.quaternion);` | 3604 to 3740 | 3588 to 3848 |
  | clip time as an argument | `champion-anim.ts:updateAnims` and `updateAnim` | `updateAnim(anim, champion, now)` and the `now` parameter in place of the `D_NOW` write and read | 1548 to 1692 | 1596 to 1764 |
  | closure per transition | `champion-anim.ts:stepRun`, after `anim.mode = RUN_SETTLE;` | `(globalThis as unknown as { __m?: unknown }).__m = () => RUN_SETTLE;` | 384 to 408 (passes) | 460 to 544 (passes) |
  | template per `Scoreboard.update` | `scoreboard.ts:update`, first line | `` (globalThis as unknown as { __s?: unknown }).__s = `s${(state as unknown as { tick: number }).tick}`; `` | 1124 to 1320 | 1260 to 1368 |

  The four rows of #111, each applied alone on 415ba94 with 3 attempts per
  scene: the first three fail 6 of 6 (the object and the table name
  `clip-sampler.ts:poseChampion` at 3.1 to 3.5 KB a window, and the argument
  names `main.ts:draw` or `champion-anim.ts:updateAnims`, by where V8 inlines
  it, at 1.0 to 1.2 KB), and the closure passes 6 of 6, which is the expected
  reading: it is one function object per transition, a few per window, so
  `stepRun` reads 28 to 140 B in the windows of the live scene and nothing in
  the sandbox, where no walk stops in a window. It is recorded like the
  `createGain` row of the audio (client.md, Audio). The existing rows rerun on
  f67a490, all red 6 of 6: the array in `frame` (sandbox 1512 to 1664 B,
  live 1628 to 1804 B), the closure in `routeEvents` (1620 to 1744 B and 1712 to
  1768 B) and the object in the entity views' `draw` (3072 to 3120 B and 3000 to
  3100 B), against clean medians of 324 to 456 B and 432 to 576 B.

  The row of #138 and two reruns, each applied alone on b44efbd (the PR
  rebased onto the bots dodge of #137, d3c0902) with 3 attempts per scene: the
  template per `Scoreboard.update` fails 6 of 6 (`scoreboard.ts:update` at 684
  to 896 B a window), the template per `Hud.update` reruns red 6 of 6 (sandbox
  1096 to 1284 B, live 1276 to 1488 B; `hud.ts:update` at 764 to 984 B) and so
  does the closure in `routeEvents` (1680 to 1720 B and 1752 to 1768 B;
  `feedback.ts:routeEvents` at 1256 to 1372 B). The clean medians of the same
  code are 300 to 564 B on the sandbox (the 564 B is explained below, at
  the medians of the local runs) and 408 to 564 B on the live scene (bots
  8992 to 11 776 B; the ranges widened to main's spread, measured in the #150
  runs on 97a12af and e036f5a, named below).

  A mutation in the bots' think or the HUD lands on the caller V8 inlines it
  into (`stepSim`, `frameMany`), so read the function names of the failure
  message with that in mind. The rect row names `main.ts:stepSim` and
  `frameMany` in the log, since `sampleAim` is inlined into the sim step.
- The per-change writes, live scene only. The sandbox never changes the position
  or the facing in a window, so only the live scene can see them. Applied alone,
  inside the existing guards of `writeHooks`: the `data-p0x` write as
  `canvas.setAttribute('data-p0x', x.toFixed(0));` and the `data-f0` write as
  `canvas.setAttribute('data-f0', (facing / 1000).toFixed(3));`. Not a bare
  `${x}`: V8's number-to-string cache returns a cached string for an integer it
  has seen, and the walk revisits the same centimetres every second window, so
  that form could read 0 B. Run once per scene, 3 attempts each: both pass on
  the sandbox (medians 336 to 384 B and 360 to 408 B, under 600 B), which is the
  gap, and both fail on the live scene, every attempt (1008 to 1176 B and 1300
  to 1388 B on 1670d1b; 948 to 1028 B and 1220 to 1276 B on 8d80073, before the
  pointer joined the scene). The per-event writes (the flash, the bars, the
  counts) are not mutated: they are on review only. The rect row of the table is
  live-only for the same reason: the sandbox's pointer never moves.
- Each attempt logs one line, `heap probe <scene> attempt N: bytes per window,
  total/onAnimationFrame/fake requestAnimationFrame/outside the sweep
  files/counted code/bots`, with the six figures of each measured window (N is
  the repeat index, 0 without `--repeat-each`), and for every window with
  counted bytes a line with its functions, counted and bots, so every runner log
  names the function of any spike, whether the attempt passed or failed. The
  fake `requestAnimationFrame` figure reads 0 B now (no window runs a frame
  through the fake clock); a nonzero one means one did.
- The HUD writes state with `setAttribute`, not `dataset`. With `dataset`, the
  casting windows read 96 to 128 B in `hud.ts:updateSlots` in 5 of 5 attempts at
  limit 1 when it was first measured, and 3 of 10 attempts on a rerun (128, 80
  and 32 B in the worst window, 0 B in the other 7). `setAttribute` read 0 B in
  every attempt of every clean run.
- The lingering-area path runs in neither scene: the sandbox is Hargrim and
  Quillon against Lumeth and Skerrow with only the Hargrim and Quillon kits,
  and the live probe is `WHOLE_ARENA_MATCH` on `ENEMY_ROSTER`, so neither plays an
  Ondrel and no area outlives its tick in a measured window. Neither scene
  changed with the roster at six (batch #177, package C): the live round 3 still
  begins by tick 4289 and the windows stay at 4349 to 4499 (until #213: the measured round
  is round 4, windows 9089 to 9239, see the live scene on the bots of #213 above). A live area slot
  runs the capture, sync, find and draw code the projectile views run in both
  scenes (`entity-views.ts:draw` and `find` read 0 B there), and the pool grows
  only past 16 slots, which Ondrel's at most five areas never reach. `roster.ts`
  runs only when the HUD and the scoreboard are built. Scratch check, nothing
  committed, `combat.spec.ts` and `live-probe.spec.ts` with `--repeat-each=3`
  in three separate runs: the counted medians are 360 to 432 B on the sandbox
  (limit 600) and 408 to 552 B on the live scene (limit 780), the live bots
  8984 to 11 788 B (limit 18 000), and neither `roster.ts` nor
  `entity-views.ts:draw` or `find` appears among the per-window functions.
- The shield branch and the silence branch run in neither scene (the human of
  both casts no R, and no champion there silences it), and neither is added to
  `combat.spec` or `live-probe.spec`, which would move the documented scenes.
  The scan of the statuses runs in every frame of both. The shield is checked
  once by hand, with a copy of `combat.spec.ts` that holds KeyR in the first
  warm-up volley and again before the measured volley, so the shield
  (`data-absorb="40"`) shows at the start and at the end of the five windows.
  The copy is never committed. In 3 attempts a `Float64Array` sum in
  `readShieldView` read 636 to 936 B a window in `hud-views.ts:readShieldView`:
  the function is called once per frame, so it is still in the lower tiers,
  where a loaded or added double boxes. With an `Int32Array` sum of per-shield
  ceilings the shield readers (`readShieldView` and `readSlotViews`) read 0 B in
  all 15 windows (counted medians 408 to 504 B); `hud.ts` as a whole does not
  always, since one-off blips in `updateRound` and `updateEnergy` also occur on
  the unmodified spec. The live scene showed `readSlotViews` and
  `readShieldView` at 48 to 480 B a window before `primeStatusReads` (client.md,
  the frame path); with it they read 0 B in 3 attempts. The change writes (the
  shield's start and width, the silenced flag) are on review, like the other
  per-change writes. The medians of the local `--repeat-each=3` runs on b44efbd
  (the rebased head) are 300 to 564 B on the sandbox (limit 600; 348 to 480 B in
  a further six) and 456 to 468 B on the live scene (limit 780), the live bots
  11 344 to 11 776 B (limit 18 000, at the lead of 2 of #137). The 564 B is
  not #138 code: the windows of that attempt read 768 B (the window-0
  acquire), 456, 564, 324 and 1248 B, the 1248 B window holding a one-off
  `loop.ts:advance` read of 864 B, so the median lands on a window that has
  only `frameMany` bytes, and 564 B is inside that function's range of 252 to
  588 B per window (the blind-mode bullet above). The live and bots ranges are
  widened from b44efbd's 456 to 468 B and 11 344 to 11 776 B to main's
  measured spread, live 408 to 564 B and bots 8992 to 11 776 B, the local
  medians of the #150 runs on 97a12af (live 468 to 528 B, bots 9208 to
  11 676 B) and on e036f5a (live 408 to 564 B, bots 8992 to 11 672 B). With the
  energy orb on (#224; `--repeat-each=3`, local, Node 24, on the bots of #213)
  the three live attempts read medians of 432, 516 and 372 B (limit 780) and
  the bots 6444, 6788 and 6580 B (limit 18 000), with the same ticks as before
  (windows at 9119 to 9239 in round 4, the first death at 9539): the windows
  fall 150 to 270 ticks into a round, before the warning, so `orb-view.ts` is
  hidden and reads 0 B, and the event paths of the windows are the old ones
  (`entity-views.ts:acquire`, `feedback.ts:routeEvents` at 24 B in 3 of 15
  windows). The limits did not move.
- The Node allocation test of `ResultScreen.update` (#391) is the gate of the
  template string per `update` call, which neither probe gates (the live one
  never did; the sandbox's statistic lost it in #378: 544 to 704 B against
  580 B, with no limit that keeps about 100 B on both sides). The test is
  `packages/client/src/result-screen-allocation.test.ts`, in the `client`
  project of `npm run test`, so the unit job runs it on Node 22. `update` reads
  a match state and writes through three handles, so it runs in Node with the
  `fake()` elements the client's other tests use (no browser, no jsdom, no new
  dependency). The figure is the median over 15 windows of the `heapUsed` delta
  around 1000 steady calls, per call, after 30 000 warm-up calls through the
  same loop; the median is not moved by the one window a scavenge shrinks or a
  compile inflates. It runs three states for the local team A, a won `matchEnd` one (A:3 B:1, Victory; the panel shown once,
  and the test asserts that no measured call wrote), a lost `matchEnd` one (A:1 B:3, Defeat, which
  pins the Defeat arm) and a `round` one (hidden).
  The limit is 4 B a call. It sits 3.7 B above the clean reading (0.256 B a
  call, the `memoryUsage` pair's 256 B over 1000 calls) and 20 B below the
  mutation's (24.24 to 24.26 B a call), so one V8 object per call (a heap
  number is 12 to 16 B) would cross it. The probes' "about 100 B" is a per-window margin
  (a probe window is 30 frames), not a per-call one. Clean `update` reads 0.14 to 0.26 B a call, which is
  the empty pair (`process.memoryUsage()` allocates by itself) over 1000 calls,
  and the mutation, the template of the mutation table (`` `r${state.match?.round}` ``
  kept in `globalThis.__r`, first line of `update`), reads 24.2 B a call: 24.16
  to 24.26 B in `matchEnd` and 24.26 B in `round`. The V8 constant-folding check
  is a control in the same test: the same string made in the test's own call
  wrapper, kept reachable, must read over the limit (24.0 to 24.3 B a call), so a
  measurement that folded the string away would fail the control, and the
  mutation applied to `result-screen.ts` itself reads the same. The table of
  attempts, all on a loaded host (Node 24.22.3 unless said otherwise):

  | Attempts | Result |
  |---|---|
  | Clean, 15 alone in a row | 15 of 15 pass |
  | Clean, 15 as 5 batches of 3 in parallel (the host loaded) | 15 of 15 pass |
  | Clean, Node 22.24.0, 15 alone | 15 of 15 pass |
  | Mutation, Node 24.22.3 | 3 of 3 fail, 24.16 to 24.26 B against 4 B, both states |
  | Mutation, Node 22.24.0 | 3 of 3 fail, 24.24 to 24.26 B against 4 B, both states |
  | Clean, with the lost-match state (three states), 15 alone in a row | 15 of 15 pass |
  | Mutation, with the lost-match state (three states) | 3 of 3 fail, 24.256 B against 4 B, all three states |

  What it does not gate: an allocation on a branch the three steady states do
  not reach (the writes run once, in the call that shows the panel, which the
  test makes before the warm-up), and anything that depends on how a browser tiers `update`
  up. `result-screen` stays in `COMBAT_CODE`, so the browser probes still
  count its bytes. A new branch of `update` that runs in a steady state needs a
  state of its own in the test.
- The history, which is why the windows use a hook: with the windows on the fake
  clock, `onAnimationFrame` had two modes. Playwright's fake clock hands out ids
  of 1e12 and up, so each `requestAnimationFrame` call boxes about three heap
  numbers (36 B per frame). In the clean mode (0 to 72 B in `onAnimationFrame`)
  the fake clock's own function holds them (about 1075 B per window); in the bad
  mode (about 1100 B per window) Maglev inlines it into `onAnimationFrame`. The
  runner entered the bad mode in every attempt once the sandbox had kits, match
  flow and a driven bot (run 37335049730, batch #53 decisions 5 and 13), so
  retries could not cover it. Turning Maglev's inlining off removed the mode but
  made the counted functions allocate 6.6 to 7 KB per window (boxed doubles at
  the call boundaries that no longer inline), so the flag was dropped. Loop
  fields as doubles from creation, `draw` reading the clock itself, a timestamp
  as an integer and a hook that passes no timestamp changed nothing in the mode
  or in the hook's 9 to 18 B per frame.

## Cross-platform determinism

The sim gives the same bits on every platform (spec section 4.8, rule 4).

- Every port in `packages/sim/src/dmath.ts` has a committed bit-pattern fixture
  over 2000 seeded inputs. The fixtures are authored on ARM macOS and checked
  by CI on Linux x86.
- Fixture inputs use exact operations only, so every CPU builds the same inputs.
- V8's transcendental functions may appear in sim tests as accuracy
  references within an ulp tolerance. They are never the source of an exact
  expected value.
- A change that moves a dmath fixture or a replay checksum is also run in a
  `linux/amd64` container before its pull request goes ready.
