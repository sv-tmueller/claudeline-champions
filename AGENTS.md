# Claudeline Champions

A top-down arena fighter. The approved design is in
`docs/superpowers/specs/2026-10-01-claudeline-champions-design.md`. The living
architecture reference is in `docs/architecture/`.

The repo is an npm workspaces monorepo: `packages/sim`, `packages/bots`,
`packages/protocol`, `packages/server` and `packages/client`. TypeScript is
`~6.0` only. Node `^22.15` or `>=24`.

## Useful commands

```bash
npm ci                           # install from the lockfile
npx playwright install chromium  # one-time per machine; check and e2e fail without it
npm run dev                      # dev server at http://127.0.0.1:5173; CLAUDELINE_PORT=<port>
                                 # picks another port, and e2e follows it
npm run check                    # lint, typecheck, unit tests, asset checks, Playwright e2e: the check suite
npm run test                     # Vitest unit tests (all projects)
npm run lint                     # ESLint, includes the package boundary rules
npm run typecheck                # tsc for sim, bots, protocol, server, client and the tools/tests config
npm run e2e                      # Playwright e2e; screenshots scene.png,
                                 # arena.png, arena-overlay.png, walk.png,
                                 # combat.png, death.png, match.png, result.png,
                                 # ring.png, scene-arena02.png,
                                 # scene-arena03.png, scene-durnhal.png,
                                 # scene-quarry.png, scene-lockworks.png,
                                 # scene-meridian.png, scene-quarry-start.png,
                                 # scene-wrenna.png, scene-ysmeer.png,
                                 # match-arena02.png, match-3v3.png,
                                 # match-3v3-arena02.png, menu.png, menu-kit.png,
                                 # scoreboard.png, lingering.png,
                                 # orb.png, fuse.png, camera.png, tooltip.png,
                                 # fog.png, fog-floor-arena01.png, countdown.png,
                                 # fog-floor-arena02.png, fog-floor-arena03.png,
                                 # preview.png, friends.png, friends-start.png,
                                 # room.png, room-1080.png, room-two.png,
                                 # room-guest.png, room-champions.png,
                                 # room-east.png, room-east-1080.png,
                                 # room-networks.png, room-byhand.png,
                                 # room-away.png, lost.png,
                                 # match-not-loaded.png, online.png,
                                 # online-fog-start.png, online-fog.png,
                                 # online-fog-ring.png, online-menu.png,
                                 # online-result.png, settings.png, settings-says.png,
                                 # settings-1080.png, pause.png, pause-1080.png,
                                 # result-1080.png, defeat.png, defeat-1080.png,
                                 # start.png, start-1080.png, champions.png,
                                 # champions-1080.png, numbers.png, and of
                                 # menus.spec one of each state of the menus at
                                 # 1280 and 1920 wide, in test-results/*/
npm run balance                  # bot-versus-bot win-rate report: plays 39312
                                 # matches (nine kits, the energy orb on, each
                                 # bot with its team's sight) and writes the
                                 # block of docs/design/balance.md, which took
                                 # 11789.5 s (196 min) on a shared 6-core Linux
                                 # host at a 1-minute load average of 1 to 55,
                                 # mean 30 (measured; the load is most of
                                 # it: --vision full took 11232.6 s in the same
                                 # window, the sight costs 9.2 percent more CPU,
                                 # and 7511.9 s was the full-vision run before
                                 # on a quieter host). The committed block is
                                 # the nine-kit one played with the sight. Flags
                                 # after `--`: --vision sight|full (sight is
                                 # the default; full plays the bots on the
                                 # whole state, the play before the fog),
                                 # --check compares a fresh run with
                                 # the committed block, --out <file> writes
                                 # there instead, --seeds N plays the seeds 1 to
                                 # N in every mode, --mode 2v2|3v3 plays one mode
                                 # (needs --out or --check; --check then compares
                                 # only that mode's rows). Seeds per config: the
                                 # largest even number at or under 200 over the
                                 # cell's fills (28 in 2v2, 4 in 3v3). Needs
                                 # Node 22.15. The manual workflow
                                 # .github/workflows/balance.yml runs --check
                                 # --mode on a runner, one job per mode. The
                                 # committed block predates the recoverable
                                 # health band (#354, rules.md section 5), so
                                 # --check fails until #356 regenerates it.
npm run server                   # the online router on ws://127.0.0.1:8787 (PORT and HOST override):
                                 # one ws port, one forked child process per room; Node 22.15+
npm run online                   # play with friends: builds the page, then page and router on one port (8787)
                                 # of EVERY network of the computer (PORT and HOST override); accepts a
                                 # WebSocket only from its own page (docs/online-with-friends.md)
npm run fixtures:search -- <kit>   # rebuild a kit's scripted roster fixture; Node 22.15+
npm run pictures                 # draws the menus' pictures into assets/menus from the game's models, with the
                                 # Chromium of the browser tests; only the missing ones and those whose model
                                 # changed, `-- --all` draws all. No port. A test fails while one is missing or old
npm run assets:validate          # validate_glb.py over assets/models (Python 3.9+, no Blender)
npm run assets:test              # tools/blender unit tests; the Blender ones skip without Blender
npm run trace                    # drops out of optimized code in one match, from Chromium's trace; manual,
                                 # starts its own dev server (CLAUDELINE_PORT); Linux only, needs coreutils'
                                 # libstdbuf.so; -- --parse <log> needs no browser
npm run build                    # production client bundle; CI runs it, check does not
```

CI runs typecheck, lint, unit tests and the asset checks on every pull request,
docs-only ones included, and on pushes to main that touch code. The bots heap
job (`vitest.heap.config.ts` on Node 26.7.0 and Node 24) runs on the same
triggers. Build and e2e run only on ready pull requests and on main; a gate job
("Build and Playwright gate") fails on a draft, so a draft cannot merge. The gate is the
required check in place of the build and Playwright jobs.

## Package dependency rules

- `sim` imports nothing outside itself. It has no DOM lib. It never reads the
  wall clock, never calls `Math.random`, and never touches `window`,
  `document`, `fetch` or Node built-ins.
- `bots` imports `sim` only.
- `client` imports `sim`, `bots` and `protocol`. It owns rendering, input, audio and UI.
- Lint (`eslint.config.js`) enforces the import rules, including relative
  paths into `node_modules`, `packages`, `tests` or `e2e`, and relative paths
  from bots source and bots tests into sim. In sim and bots source it also bans
  dynamic `import()` and `import()` types. In `packages/bots/src` it also bans
  `Date`, `performance`, `Math.random`, `Date.now` and `performance.now`; the
  sim's math ban is not copied. In `packages/sim/src` it also bans `Date`,
  `performance`, `Math.random`, `setTimeout`, `setInterval`, `window`,
  `document` and `fetch`, ignores inline `eslint-disable` comments, and bans
  V8's transcendental math, which differs in the last bit between CPUs:
  `Math.atan2`, `atan`, `sin`, `cos`, `tan`, `asin`, `acos`, `exp`, `log`,
  `log2`, `log10`, `pow`, `hypot`, `cbrt`, `expm1`, `log1p`, `sinh`, `cosh`,
  `tanh` and the `**` operator. Use the fdlibm ports in
  `packages/sim/src/dmath.ts` (`atan`, `atan2`, and `sin` and `cos` for
  |x| < 1647099) or a constant in kit data. `tests/lint-boundaries.test.ts`
  checks that each rule fires.
- The sim and bots tsconfigs (`lib: ["ES2023"]`, `types: []`) make any other
  browser or Node global a type error.
- Review, the replay tests and the dmath bit-pattern fixtures enforce the other
  determinism rules (spec section 4.8).
- Rules for `protocol` and `server` (both built) are in the amendment under
  spec section 3.2; lint has a block for each and denies `server` imports in
  the client.

## Local flow

- Flow: local
- Integration branch: main
- OrchestrAI workflow: autonomous-v1

Use the installed OrchestrAI workflow for new milestones. Thomas approves
the design once. Run plans in order within each milestone, review and test,
then integrate verified milestones into main one at a time, each through a
checked milestone PR with a merge commit. Ask Thomas before merging the exact
pending changes. There is no dev branch. Never push directly to main. Keep in-flight legacy
plans on their original rules.

These instructions take precedence over conflicting process and skill defaults.
Use the installed Superpowers skills where available.
In Claude Code invoke `/orchestrai:tm-advisor`. In Codex select
`orchestrai:tm-advisor`. Use it for local advice under these rules.
Never use tm-kickoff, the old agent types or subagent-driven-development. Leave GitHub
settings, CI and issues alone. Only read issues if Thomas asks.

### Before development

- Read `docs/milestones/<id>.md` or the legacy `docs/milestone.md` and any `docs/feedback.md` before proposing work.
  Use brainstorming with Thomas. Agree whether an idea serves this milestone,
  belongs in `docs/later.md`, or starts the next milestone.
- Keep the milestone to one screen with its name, a **Done means** checklist
  Thomas can try as a whole, and plans marked planned, running, kept or dropped.
  If unchosen, ask Thomas which feature comes first. Append playtest notes to
  `docs/feedback.md` and deferred work to `docs/later.md`, one line per item.
- Run one plan at a time per milestone, about 1 to 3 human hours at most. Split larger ideas
  before starting. Use the plugin's milestone and plan worktrees.
  Save the starting SHA as `Review base:` in each plan.
- Commit the approved design in `docs/superpowers/specs/`. Use writing-plans
  for dated plans in `docs/superpowers/plans/`.
- Both design and plan state **Done means** and **Not now**. Limit Review
  Focus to two lines about crashes or data loss. Build, test and document
  only what acceptance requires, preserving the game rules above. Defer
  unrelated work, including unrelated documentation corrections.

### Execution and review

- Use medium effort throughout and only general-purpose agents. The lead
  designs and plans. Only project-sized designs get a builder check for open
  questions on the session model. Never dispatch above the session model.
- Dispatch one developer one model tier below the session for the entire
  plan. Use superpowers:executing-plans in Native mode. Work test-first,
  commit and push the plan branch to origin after every task. Keep the
  progress ledger local under `.superpowers/sdd/`. Stop after the last ledger
  entry and report. Leave review, fixes, cleanup and finishing to others.
- Record rulings that preserve or narrow scope. Stop and report if scope
  must grow or the same check still fails after two fix attempts.
- Use requesting-code-review for one reviewer on the session model. Review
  only `Review base..HEAD`. If the direction is wrong or a task needs rewriting,
  fix nothing and report to Thomas. Otherwise verify findings and fix only
  acceptance failures, crashes or data loss in one pass. No regrading,
  refactoring, restyling or review loops. Prove each fix with a failing then
  passing test, commit fixes and run `npm run check` once at the end.
  Report each fix with its test and everything left alone.
- The lead records deferred items and commits `## Outcome` in the plan before
  deleting the ledger. Include rulings, deferred findings and unverified work.
  Verify before reporting. Keep and push the plan branch. No finish menu or
  plan PR.

### Trial 2 measurements

Time design approval through report separately from setup and design.
Record interruptions, agent runs, models, effort, review findings and fixes,
scope changes and deferrals, added source/test/docs lines and developer peak
input. Report usage per role from session deltas (Codex token_count when the
Claude report cannot read the session). Cached input is included in input.
Record available costs only and distinguish later playtest defects from
review findings. Include results and any workflow deviations in Outcome.
