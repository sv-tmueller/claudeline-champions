# Attribute class U (#350)

Review base: 50330e5b8ad273f3632281e0a58207b43f2e704b

## Done means
Reproducible candidate measurements for C0–C5 distinguish observed allocation from possible causes and quantify reference contamination or state the limits.

## Tasks
1. Confirm bots.md lacks attribution. Use a disposable harness with frozen match inputs and forced V8 tiers for nearerThanEnemies, kiteStepInto, chooseEscape and kiteDirectionInto. Check tier status, an empty control and repeatability. Document method and results in docs/architecture/bots.md.
2. Check figures against raw results and record what the reference windows permit us to conclude. Preserve the probe and evidence locally for review.

## Not now
No shipped harness, bot changes or @176 ruling.

## Review focus
Check that replay cannot mutate live match state.
