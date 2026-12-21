# Publish the post-warm-up rule (#353)

Review base: 6fcf37fce7377ae7ba38022774b853e59640e75c

## Done means
State what the measurements support in the default and other shipped matches. Account for #345–352 with accepted and exited rows, figures, trace references and the approved exceptions. Answer the four #303 criteria in the guide for the eventual release.

## Tasks
1. Confirm the gaps in the current rule. Verify each claim against its source slice or trace. Rewrite Allocation in docs/architecture/bots.md with a concise decision summary pointing to detailed tables. Record both warm-up approvals. Preserve the limits on #350, class X and follow-ups. Check docs/architecture/README.md for repeated claims.
2. Apply #353 review notes from #468, #469 and #467 to the guide. Define a numeric warning margin for one-run E, check its application, name all five zero-tick marks and explain the bot ranking. Correct C5 ownSpawnInto and the cross-test map effects. Cross-check the figures and the #303 coverage.

## Not now
No package changes, new measurements, PR or release. The #303 closure through a PR remains a release step.

## Review focus
Verify no runtime code changes.
