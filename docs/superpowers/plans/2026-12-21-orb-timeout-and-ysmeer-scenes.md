# Orb match timeout and Ysmeer scene numbers implementation plan

Use superpowers:executing-plans in Native mode with one developer.
Review base: 7216711aada8be3794f2faad5d4e18197d1fe3fa

**Goal** — Give both offline orb matches a 90 s timeout and correct the two
architecture guides for #483.

**Architecture** — Keep the shared Vitest registration and change only its
timeout and timing comment. Verify the scene numbers against the ordered
array returned by `buildScenes()`.

**Tech stack** — Repository Node ^22.15 or >=24, TypeScript ~6.0 and Vitest.
**Spec** — [Approved design](../specs/2026-12-21-orb-timeout-and-ysmeer-scenes-design.md)

## Done means

- [ ] Both cases use 90,000 ms. The comment cites both CI jobs, local
      evidence and the twice-slowest rule.
- [ ] The testing guide dates the old limit and explains the current one.
      The bots guide distinguishes the original and current Ysmeer positions.
- [ ] Both seeded results match Plan 1 and `npm run check` passes.

## Not now

Leave gameplay, seeds, simulation limits, assertions, allocation tests,
spawn coordinates, online play, CI and Plan 1 unchanged. No new timing
study or permanent test tooling.

## Global constraints

Work on `plan/orb-timeout-and-ysmeer-scenes`. Start Trial 2 timing and usage
deltas at plan confirmation. Keep the ledger in `.superpowers/sdd/` locally.
Follow AGENTS.md for stop conditions and the review handoff.

## Review focus

Check for crashes or loss of recorded evidence.

### Task 1. Apply the runner margin and correct both guides

**Files** — Edit `packages/bots/test/orb-match.test.ts`,
`docs/architecture/testing.md` and `docs/architecture/bots.md`. Track
progress in this plan and `docs/milestone.md`. Read
`packages/bots/test/allocation.test.ts` for scene order.

- [ ] Check `git status --short --branch` for the clean plan branch. Mark
      Plan 2 running in the milestone. Run this one-off Bash check before
      changing the timeout. Expect the margin assertion to fail at 60,000 ms.
      The local study alone cannot reproduce the runner load.

```bash
check_orb_runner_margin() {
  node <<'JS'
const assert = require('node:assert/strict');
const src = require('node:fs').readFileSync('packages/bots/test/orb-match.test.ts', 'utf8');
const line = src.split('\n').find(s => s.includes('it.each(CELLS)'));
const limit = Number(line.match(/timeout: ([\d_]+)/)[1].replaceAll('_', ''));
const minimum = 2 * Math.max(17819, 32767);
assert.ok(limit >= minimum, limit + ' ms is below ' + minimum + ' ms');
assert.equal(limit, 90000);
JS
}
check_orb_runner_margin
```

- [ ] In the existing `it.each(CELLS)` line replace `60_000` with `90_000`.
      Replace the two comment lines starting at `// suite: the unit job` with

```ts
// suite: the unit job is near its time). The local study peaked at 15.817 s on arena02.
// #483 records arena02 at 17,819 ms on main (6608425, job 153426127690) and 32,767 ms
// after #476 (job 153434462835). Both cells get 90 s to cover at least twice the
// slowest runner time (65,534 ms required).
```

- [ ] Rerun `check_orb_runner_margin` and expect exit 0. Inspect
      `git diff -- packages/bots/test/orb-match.test.ts` for those two edits.
      Run `npm run test -- packages/bots/test/orb-match.test.ts --reporter=verbose`.
      Require two passes and compare the log with the first study.

| Arena | End tick | Longest round | Pickups / collectible rounds | Worst stall |
| --- | ---: | ---: | ---: | ---: |
| arena01 | 8486 | 2687 | 2 / 3 | 41 |
| arena02 | 12736 | 4471 | 4 / 4 | 16 |

- [ ] In the seeded orb paragraph in `docs/architecture/testing.md` put the
      #225 timings and 60 s decision in the past tense. Replace “the 60 s
      timeout still covers twice the slowest” with “the 60 s timeout still
      covered twice the slowest runner time then recorded”. Before “They
      are the only matches” insert the following, preserving the old jobs.

> After #476, arena02 grew from 9,167 to 12,736 ticks. #483 records
> 17,819 ms on main at `6608425` (job 153426127690) and 32,767 ms after
> #476 (job 153434462835). Twice the slowest runner time is 65,534 ms.
> Both orb matches now use 90 s per case.

- [ ] Check the actual array before editing the bots guide. Expect 29
      entries and the four names below in positions 26 through 29.

```bash
node <<'JS'
const ts = require('typescript');
const assert = require('node:assert/strict');
const path = 'packages/bots/test/allocation.test.ts';
const file = ts.createSourceFile(path, require('node:fs').readFileSync(path, 'utf8'), ts.ScriptTarget.Latest);
const fn = file.statements.find(s => ts.isFunctionDeclaration(s) && s.name?.text === 'buildScenes');
const entries = fn.body.statements.find(ts.isReturnStatement).expression.elements;
assert.equal(entries.length, 29);
assert.deepEqual(entries.slice(25).map(e => e.arguments[0].text), [
  'ysmeer star windup', 'ysmeer well press', 'dodge, end-area bolt', 'orb left to an ally'
]);
JS
```

- [ ] In `docs/architecture/bots.md` replace the parenthesis after “list
      entries after Wrenna's” with “(the 24th to 26th of 26 after #307,
      the 26th to 28th since #475, with 29 scenes in total after #476)”.
      Compare both edited passages to the source and the approved design.

- [ ] Check completed steps in this plan. Keep the final suite pending.
      Inspect `git diff` and commit only the listed files.

```bash
git diff --check
git add packages/bots/test/orb-match.test.ts docs/architecture/{bots,testing}.md \
  docs/milestone.md docs/superpowers/plans/2026-12-21-orb-timeout-and-ysmeer-scenes.md
git commit -m "test: allow 90 seconds for orb matches and correct Ysmeer scene numbers (#483)"
git push origin HEAD:refs/heads/plan/orb-timeout-and-ysmeer-scenes
```

- [ ] Complete the local ledger, stop and report to the lead.

## Lead handoff

Request one review of Review base..HEAD. After any allowed fixes, run
`npm run check` once. Record verification, rulings, deferrals, unverified
work and Trial 2 measurements in the Outcome. Commit and push the plan
branch, verify the remote tip and remove the ledger. Thomas decides whether
to keep the result.
