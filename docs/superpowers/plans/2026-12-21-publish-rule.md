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

## Outcome

The architecture guide and index now record both approvals and scope the
zero-byte claim to the heap guards. The source tables supply the per-class
costs, decisions and limits for #303. A 5 B margin on either side of 8 B
flags single-run evidence for readers. This editorial choice has no effect
on #318 decisions. The separate partial-run warning still applies. Source
checks and git diff --check passed. No source or test files changed.

The release PR still needs to answer and close #303 after release approval.
No package comment edit, new measurements or wider fixes were included.
The prior plan passed 5,515 unit tests and 79 browser tests. A process timeout
required rerunning its browser stage. This tip requires independent review
and full checks before integration.

Trial 2 began this plan at 17:30 UTC. One gpt-6.2-astra developer at medium
effort finished by 17:33 UTC with 397,487 input including 365,209 cached,
4,294 output and peak input 48,251. The guide and index gained 49 lines.
No interruption in this plan or measured price. The repository workflow
substituted for unavailable Superpowers skills. Final usage, independent
review and check results follow in the milestone report.

Independent review found one missing partial-run warning on Durnhal's
insideShrunkBoundary @0. A focused assertion failed before and passed
after adding the label. The two-of-three frequency, 10.0 B upper bound and
persistence decision stand. No other findings. The preliminary suite was
interrupted to run checks on the corrected commit.
