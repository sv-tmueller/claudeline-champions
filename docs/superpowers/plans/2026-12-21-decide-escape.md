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
