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

## Outcome

The two tasks passed the independent table check against 96 replay readings and
controls. Sparkplug reproduced 36 B in kiteDirectionInto. The historical match
cannot be attributed from these samples. Carry both C1 estimates into the
hook-free recheck. No source or test changes, scope changes, interruptions or
deferred findings. The full suite and exact-tip review are gates after this entry.

Trial 2 started at approval on 2026-12-21 around 13:50 UTC. The developer
(gpt-6.2-astra, medium, one run) finished by 13:56 UTC with 1,373,542 input
tokens including 1,322,371 cached, 7,694 output and peak input of 61,743.
The plan adds 48 architecture lines plus the design, manifest and plan.
Superpowers skills were unavailable, so the lead and developer followed the
repository steps directly. Final review and lead usage belong to the milestone
report. No measured price is available.
