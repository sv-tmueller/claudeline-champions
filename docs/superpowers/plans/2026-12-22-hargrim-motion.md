# hargrim-motion implementation plan

Use superpowers:executing-plans in Native mode.

Review base: 2b51c91af6e1f9a3f9f702e552aa18b3a8cf4f26

## Done means

The realistic character alone follows the client timeline. Guard and directional locomotion blend with kit-specific actions, both grips remain on the weapon during attacks and the feet keep cycling while walking. Basic and heavy strikes contact at ticks 9 and 24. Interrupt, hit, dash end, death and round reset respect simulation events. The frame path reuses its buffers and never changes gameplay.

## Not now

Classic animation changes, online, gameplay timing and visual redesign.

## Review focus

Do not keep a stale attack or death after a reset. Avoid allocations in the render loop.

## Tasks

1. [ ] Write failing tests under packages/client/src for a new hargrim-sampler.ts reading the real GLB tracks. Port the supplied animator.js math to readable typed TypeScript with preallocated tracks, poses and scratch vectors. Sample local transforms, model-space spine and left grip correction, skipping deliberate releases. Check both attacks during motion and transitions with real joints within 5 mm. Check guard, stride phase, strafe and backward motion, and the final Death pose. Run focused Vitest, commit and push.
2. [ ] Add failing tests for event ordering and elapsed time, moving casts and interruption, slot and EX mapping, early and normal landings, hit priority and reset. In packages/client/src wire the realistic view and match-scene.ts to a typed action controller. Use the actual drawn game time, elapsed ticks from the event, and character-relative walk velocity. Respect fog gating for damage. Use dashEnded for landing. Normal Space skips slam, EX preserves a short downswing and F lands on dash end. Ensure the classic path remains unchanged. Run focused tests, lint and typecheck, commit and push. Record ledger.

## Outcome

Ported the supplied Mac motion reference to a preallocated client sampler. The 80 focused tests include real weapon rotations at ticks 9 and 24, hand alignment, movement, dash variants, interrupts, death and reset. Lint and typecheck passed after a pose factory annotation fix. No changes to simulation. Wall overhang and foot sliding on turns remain art limitations for the match trial.

One medium-effort 6.2 Astra developer completed both tasks. Review and full checks are reported separately at integration. Usage is measured from available session records. No scope changes.
