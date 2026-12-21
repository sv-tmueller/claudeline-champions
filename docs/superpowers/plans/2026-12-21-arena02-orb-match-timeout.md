# Arena02 orb match timeout implementation plan

Use superpowers:executing-plans in Native mode with one developer.
Review base: 11f0bde09402f8ef94b252e9e1ec89829daacad0

**Goal** — Determine whether the offline arena02 orb match needs more than
60 seconds to provide twice the slowest observed runtime (#483).

**Architecture** — Measure both seeded matches through Vitest's JSON reporter
and pair each case with its existing console output. Keep timing policy local
to the test file. No permanent instrumentation is needed.

**Tech stack** — Repository Node ^22.15 or >=24, TypeScript ~6.0 and Vitest.
**Spec** — [Approved design](../specs/2026-12-21-arena02-orb-match-timeout-design.md)

## Done means

- [x] Five focused and three full unit runs yield per-arena durations and
      match results, with machine context and failed attempts recorded.
- [x] Arena02 has at least twice its slowest measured duration. Keep the
      current limit if sufficient. Arena01 stays at 60,000 ms.
- [x] Both cases pass unchanged gameplay checks. Verify any change with a
      focused run. Run `npm run check` once at the end of review.

## Not now

Scene positions are plan two. Exclude online matches, CI changes, performance
tuning, new seeds, gameplay changes and weaker assertions or simulation limits.

## Global constraints

Work on `plan/arena02-orb-match-timeout`. Keep the progress ledger under
`.superpowers/sdd/` locally. At confirmation start the Trial 2 clock and
record usage baselines separately from setup and design. Follow AGENTS.md
for stop conditions, role handoffs, measurements and branch pushes.

## Review focus

Report a test process crash or loss of measurement records.

### Task 1. Measure the existing cases and apply the decision rule

**Files** — Test and conditionally edit `packages/bots/test/orb-match.test.ts`.
Record the evidence in this plan. In `docs/milestone.md` mark only the
timeout plan running. Leave the keep decision to Thomas.

- [x] From the root, check the branch and clean checkout. Use `npm ci` if
      dependencies are missing. In one Bash session prepare local storage.

```bash
git status --short --branch
study=$(mktemp -d)
echo "$study"
node -p 'JSON.stringify({node:process.version,cpus:require("node:os").cpus().length})' | tee "$study/host"
measure_orb_match() {
  local prefix="$study/$1" status=0
  shift
  cut -d' ' -f1 /proc/loadavg > "$prefix.load"
  npm run test -- "$@" --reporter=default --reporter=json \
    --outputFile.json="$prefix.json" > "$prefix.log" 2>&1 || status=$?
  cut -d' ' -f1 /proc/loadavg >> "$prefix.load"
  echo "$status" > "$prefix.exit"
  cat "$prefix.load"
  grep 'orb match arena' "$prefix.log"
  node -e '
    const rows = require(process.argv[1]).testResults
      .filter(f => f.name.endsWith("/orb-match.test.ts"))
      .flatMap(f => f.assertionResults)
    for (const r of rows) console.log(r.title, r.status, r.duration)
    if (rows.length !== 2 || rows.some(r => !Number.isFinite(r.duration))) process.exit(1)
  ' "$prefix.json" || return 1
  return "$status"
}
```

- [x] Run the existing tests first. Invoke each command separately, checking
      the log and report before proceeding. Each call starts a fresh process
      with normal worker settings. Keep the study path in the local ledger.

```bash
measure_orb_match focused1 packages/bots/test/orb-match.test.ts
measure_orb_match focused2 packages/bots/test/orb-match.test.ts
measure_orb_match focused3 packages/bots/test/orb-match.test.ts
measure_orb_match focused4 packages/bots/test/orb-match.test.ts
measure_orb_match focused5 packages/bots/test/orb-match.test.ts
measure_orb_match suite1
measure_orb_match suite2
measure_orb_match suite3
```

- [x] Expect two passing cases per run. Compare each arena with its first
      completed log. Record run ID, load before and after, arena, duration
      in ms, end tick, longest round, pickups, collectible rounds and status
      under a Measurements heading in this plan. Record host data once.
      Stop and report gameplay failures or varying seeded results.
- [x] Preserve every failed attempt under its own ID. Inspect the log for
      failures outside the study. An incomplete timeout is a lower bound.
      For an arena02 timeout only, use the per-case form below temporarily
      with 120000 ms for arena02 and repeat the affected command with a
      fresh ID. Restore the original registration before the decision.
      Count all valid completed slow observations, including retries.
- [x] Test the existing margin before editing the final timeout. Pass every
      completed arena02 case duration at full precision as arguments to
      this Bash function. Exclude incomplete cases and suite totals.

```bash
check_orb_margin() {
  node -e '
    const times = process.argv.slice(2).map(Number)
    if (times.length < 8 || times.some(t => !Number.isFinite(t) || t <= 0))
      throw Error("Incomplete arena02 timings")
    const maximum = Math.max(...times)
    const required = Math.ceil(2 * maximum)
    console.log({maximum, doubled: 2 * maximum, timeout: Math.max(60000, required)})
    require("node:assert/strict").ok(Number(process.argv[1]) >= required)
  ' "$@"
}
```

- [x] Run `check_orb_margin 60000 "${times[@]}"` after populating the Bash
      array `times` with the recorded arena02 durations. A pass at or below
      30,000 ms means keep the file unchanged and commit evidence alone
      with the milestone status. A failure above 30,000 ms establishes
      insufficient headroom even if Vitest passed.
- **Skipped.** Only on insufficient headroom, set the shell variable `limit` to
      the printed integer timeout. Move the unchanged callback body into
      a local function named `checkOrbMatch(cell: Cell): void`. Replace
      `it.each(CELLS)` inside the existing describe block with this structure.
      Use the printed integer as the literal value of `arena02Timeout`
      in the test. The shell command generates the exact declaration.

```bash
printf 'const arena02Timeout = %s;\n' "$limit"
```

```ts
for (const cell of CELLS) {
  const timeout = cell.arena.id === 'arena02' ? arena02Timeout : 60_000;
  it(`takes the orb in most rounds on ${cell.arena.id}`, { timeout }, () => {
    checkOrbMatch(cell);
  });
}
```

- **Skipped.** If changed, replace the old 6–8 s and shared timeout comment with
      the measured maximum and doubled limit. Inspect the diff for unchanged
      names, order and assertions. Run `check_orb_margin "$limit" "${times[@]}"`
      and `measure_orb_match verify packages/bots/test/orb-match.test.ts`.
      Expect both to pass with the original match results. Keep verification
      separate from the eight-run sample.
- [x] Record the maximum, doubled value and decision. Check off completed
      steps, run `git diff --check`, then commit and push the task.

```bash
git add docs/milestone.md docs/superpowers/plans/2026-12-21-arena02-orb-match-timeout.md packages/bots/test/orb-match.test.ts
git commit -m "test: record the measured arena02 orb match timeout decision (#483)"
git push origin HEAD:refs/heads/plan/arena02-orb-match-timeout
```

- [x] Write the final local ledger entry, stop and report to the lead.

## Lead handoff

Request one review of Review base..HEAD under AGENTS.md. After any allowed
fixes, run `npm run check` once. Move Measurements into the final Outcome,
record verification, rulings, deferrals and Trial 2 figures, commit and push
the plan branch before removing the ledger. Leave integration to Thomas.

## Outcome

Keep the existing 60-second timeout. The slowest arena02 run took 15.817 s.
The approved twofold margin requires 31.634 s. Thomas accepted a measurement-only
result. No test or game files changed. The reported timeout did not recur on
this host. Its cause and behavior under heavier load remain unverified.

One reviewer checked `11f0bde..0d356b8` against all 16 case records. No
findings, fixes or deferred findings. The lead ran `npm run check` once after
review. Lint, typecheck and asset validation passed. Vitest passed 5,515
with 23 skips, asset tests ran 206 with 3 skips, and Chromium passed all 79.
Skipped tests remain unverified. No playtest defects were reported during
execution. Scene positions remain in the separate second plan.

### Trial 2

Setup through confirmation took 10 min 42 s including design, planning and
decision waits. Execution from confirmation at 08:30:57 UTC through this
report at 08:49:19 UTC took 18 min 21 s on 2026-12-21.
No interruptions, scope changes or retries. One developer run and one
reviewer run, both general purpose. All roles used medium effort. The
existing clean plan checkout served as the workspace. No additional worktree
was created. The conditional code and verification steps were unnecessary.

Codex token_count deltas through report preparation include cached input.
The final commit, push and chat response fall after the usage snapshot.
Costs were unavailable. Developer peak single-request input was 28,110 tokens.

| Role | Model | Input | Cached within input | Output |
| --- | --- | ---: | ---: | ---: |
| Lead setup and design | gpt-6.3-astra | 704,075 | 673,170 | 5,895 |
| Lead execution | gpt-6.3-astra | 1,358,228 | 1,345,537 | 3,239 |
| Developer | gpt-6.2-astra | 771,466 | 753,803 | 2,871 |
| Reviewer | gpt-6.3-astra | 104,047 | 88,903 | 622 |

Added lines from review base including this outcome total 0 source, 0 test
and 292 documentation lines.

### Measurements

Node v24.22.3 reported 6 CPUs. Each run started a fresh Vitest process with
normal worker settings. Load is the one-minute host load before and after the
run. All eight attempts passed. Each full suite reported 5,515 passing tests
and 23 skipped tests.

| Run | Load | Arena | Duration (ms) | End tick | Longest round (ticks) | Pickups | Collectible rounds | Status |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| focused1 | 0.18 → 0.64 | arena01 | 8792.596585000001 | 8486 | 2687 | 2 | 3 | passed |
| focused1 | 0.18 → 0.64 | arena02 | 13927.398844000001 | 12736 | 4471 | 4 | 4 | passed |
| focused2 | 0.64 → 0.82 | arena01 | 9363.91533 | 8486 | 2687 | 2 | 3 | passed |
| focused2 | 0.64 → 0.82 | arena02 | 14027.222366000002 | 12736 | 4471 | 4 | 4 | passed |
| focused3 | 0.82 → 0.88 | arena01 | 8705.871357 | 8486 | 2687 | 2 | 3 | passed |
| focused3 | 0.82 → 0.88 | arena02 | 13453.449045999998 | 12736 | 4471 | 4 | 4 | passed |
| focused4 | 0.88 → 0.99 | arena01 | 9298.08048 | 8486 | 2687 | 2 | 3 | passed |
| focused4 | 0.88 → 0.99 | arena02 | 15028.914273 | 12736 | 4471 | 4 | 4 | passed |
| focused5 | 0.99 → 1.23 | arena01 | 9463.238104 | 8486 | 2687 | 2 | 3 | passed |
| focused5 | 0.99 → 1.23 | arena02 | 13504.761738000001 | 12736 | 4471 | 4 | 4 | passed |
| suite1 | 1.23 → 6.75 | arena01 | 10491.321880000001 | 8486 | 2687 | 2 | 3 | passed |
| suite1 | 1.23 → 6.75 | arena02 | 14846.578443000002 | 12736 | 4471 | 4 | 4 | passed |
| suite2 | 6.75 → 6.97 | arena01 | 9990.690297000001 | 8486 | 2687 | 2 | 3 | passed |
| suite2 | 6.75 → 6.97 | arena02 | 14989.163394000001 | 12736 | 4471 | 4 | 4 | passed |
| suite3 | 6.97 → 6.67 | arena01 | 9735.616009000001 | 8486 | 2687 | 2 | 3 | passed |
| suite3 | 6.97 → 6.67 | arena02 | 15816.93823 | 12736 | 4471 | 4 | 4 | passed |

Arena02 peaked in suite3 at 15,816.93823 ms. Twice that duration is
31,633.87646 ms, which rounds up to 31,634 ms. The existing 60,000 ms
limit passed the margin check. Both arenas retain their current registration
and timeout. Every seeded match reproduced its first run's log.
