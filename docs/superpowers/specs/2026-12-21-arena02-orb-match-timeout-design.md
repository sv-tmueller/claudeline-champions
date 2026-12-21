# Offline match reliability — arena02 orb match timeout (#483)

The offline Lumeth mirror in `packages/bots/test/orb-match.test.ts` currently
allows 60 seconds per arena. The match has separate simulation limits.
Measure wall time under both isolated and ordinary suite conditions before
deciding whether arena02 needs a longer timeout.

## Done means

- [ ] Record five isolated runs of the orb match file and three normal unit
      suite runs. Include both arenas in every run.
- [ ] Report the slowest arena02 case, its doubled duration and the resulting
      timeout decision. A measurement-only outcome is valid.
- [ ] Both cases pass their existing checks. Verify any timeout change with
      the focused test and run `npm run check` once at the end of review.

## Measurement

Use a fresh Vitest process each time. Run `npm run test -- packages/bots/test/orb-match.test.ts`
five times and `npm run test` three times with the normal worker settings.
Capture individual case durations in milliseconds from Vitest's report.
File and suite totals include other work and cannot determine the timeout.

Record Node version and CPU count once. For each run record the run type,
one-minute host load average at start and finish, and each arena's duration,
end tick, longest round, orb pickups and collectible rounds. Use the existing
match log. Keep the results in the plan's Outcome.

## Decision

Let M be the largest arena02 duration across all eight runs. Keep 60,000 ms
when M is at most 30,000 ms. Otherwise set only arena02 to twice M rounded
up to the next whole millisecond. Leave arena01 at 60,000 ms as a comparison.
Use per-case Vitest options if a change is needed. Keep the same test names,
order and shared match logic.

Record failed attempts. A timeout without a completed match gives only a
lower bound. If needed, temporarily extend the arena02 limit locally to
measure a complete run under the same conditions. Include any valid completed
slow match in the maximum. Restore the agreed limit before verification.
If match results vary for the same seed or a gameplay assertion fails, stop
and report the evidence. A longer timeout cannot resolve that failure.

## Not now

Scene positions belong to the second plan. Exclude online play, CI changes,
performance tuning, changes to seeds, bots or simulation rules, and any
relaxation of tick budgets, stall limits or assertions.
