# Offline match reliability — orb timeout and Ysmeer scene numbers

[Issue #483](https://github.com/sv-tmueller/claudeline-champions/issues/483)
records two CI timings missing from the [local study](../plans/2026-12-21-arena02-orb-match-timeout.md#outcome).
The study's eight runs remain valid. Its slowest arena02 run took 15.817 s.
The runner took 32.767 s after #476, when the match grew from 9,167 to
12,736 ticks. Twice the runner time is 65,534 ms, above the current 60,000 ms.
This evidence supersedes the study's recommendation to keep 60 seconds.

## Done means

- [ ] The two existing seeded orb cases share a 90,000 ms timeout. The
      comment records both CI job IDs and times and explains the margin.
- [ ] The testing guide distinguishes the historical 60 s limit from the
      current 90 s limit. The bots guide gives the old and current positions
      of Ysmeer's three allocation scenes.
- [ ] Both cases pass with the same assertions and seeded results.
      The full check suite passes.

## Approach

In `packages/bots/test/orb-match.test.ts`, change only the timeout literal
on `it.each(CELLS)` and the timing comment. Keeping that registration means
arena01 also gets 90 s. This preserves the case names, order and shared
callback. The limit leaves 24,466 ms beyond twice the slowest runner time.

Attribute the CI evidence to #483. Job 153426127690 on main at `6608425`
took 17,819 ms and job 153434462835 took 32,767 ms. Keep local measurements
distinct from runner times. In `docs/architecture/testing.md`, put the old
orb timeout claims in historical context and state the current rule and
limit alongside the runner evidence.

In `docs/architecture/bots.md`, describe Ysmeer's scenes as 24th through
26th of 26 after #307 and 26th through 28th since #475. Two Skerrow scenes
precede them. The ally orb scene added by #476 follows them, bringing the
total to 29. These are one-based positions in `buildScenes()` in
`packages/bots/test/allocation.test.ts`.

## Verification

Check the existing limit against 65,534 ms before and after the edit.
Inspect the test diff for only the comment and timeout change. Run the
focused orb test and compare with the study. Arena01 ended at tick 8,486
with two pickups in three collectible rounds. Arena02 ended at tick 12,736
with four in four. Count the scenes in source order and check both guides
against the source. Run `npm run check` once after review.

## Not now

No changes to gameplay, bot logic, seeds, simulation budgets, allocation
tests, spawn coordinates, online play or CI configuration. Preserve the
first plan's original record. No new timing study or permanent test tooling.
