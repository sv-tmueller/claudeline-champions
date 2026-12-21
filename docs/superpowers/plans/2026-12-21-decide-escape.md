# Decide chooseEscape @176 (#350)

Review base: 7f6fdca46a2985d1e87bd523b839054eba001f18

## Done means
Apply #318 to C1, Durnhal 3v3 arena01 and Skerrow 3v3 arena02, both type feedback and keyed access. Publish the evidence in bots.md.

## Tasks
1. Confirm the open rows. Run three fresh hook-free traces per shipped configuration after #349. Check raw offsets, reason and duration. Reconcile with the historical windows and #318. Document per-run evidence and provisional decisions.
2. If a fix is required and reproducible, first demonstrate a failing Node Maglev pin, then add only the feedback needed in escape.ts. Verify per-step checksum equality across the configurations and three hook-free runs per affected configuration. Otherwise document the measured no-source-fix exit with limits. Verify the decision table, determinism and heap tests.

## Not now
No unrelated drops, gameplay changes or limit changes.

## Review focus
Check changes for bot crashes and divergence.

## Outcome

The historical accesses were absent from all nine hook-free logs. Rule #318
step 1 ends these rows without a source change. No checksum comparison or
new Maglev pin was triggered. The later call at @229 is distinct. Its byte
cost remains unmeasured and outside #350. Determinism passed 14 tests and
the Node 26.7 heap projects passed 33 with 11 skips. The full suite and review
of this tip are pending gates. Checks use an identical detached checkout
outside .git because Vite blocked the first plan's browser tests there.
All 79 passed on the first plan's detached retry.

Trial 2 ran from 14:03 to 17:21 UTC including a usage interruption from
about 14:09 to 17:20. The same developer resumed with completed traces.
One gpt-6.2-astra developer at medium effort used 1,659,019 input tokens
including 1,568,266 cached, 6,422 output and peak input 60,781. Added 38
architecture lines plus this plan, no source or test lines. No scope change.
No Superpowers install or measured cost was available. Review and lead
usage follow in the milestone report.
