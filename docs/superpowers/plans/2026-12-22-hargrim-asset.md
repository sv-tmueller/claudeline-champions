# Hargrim asset implementation plan

Use superpowers:executing-plans in Native mode. Review base follows.

Review base: c288a482fbbc2c357f86179005406ddd94b1ca24

## Done means

The separate validator accepts the actual approved self-contained Hargrim export and matching manifest and rejects missing clips, timing drift, invalid skin or over-budget resources. Classic checks still run unchanged. Use Python 3.9 standard library with unittest alongside the existing asset tools.

## Not now

Viewer, motion runtime, match testing and changes to other champions.

## Review focus

Malformed data must fail cleanly before loading. Preserve original exports.

## 1. Container and resources

- [ ] In tools/blender/test_validate_hargrim.py build a tiny in-memory GLB fixture. Exercise a valid textured skinned mesh and broken lengths, URI dependencies, invalid joints, missing texture bindings and oversized image headers. Run python3 -B -m unittest discover -s tools/blender -p test_validate_hargrim.py and see it fail.
- [ ] Add tools/blender/validate_hargrim.py. Check GLB 2 chunks and references, one embedded buffer, one skinned indexed triangle primitive, usable joints and weights, embedded base color, normal and packed ORM textures. Use provisional ceilings of 8 MiB, 60k triangles, 64 joints and three 2048-square WebP images. Verify actual header dimensions. Keep errors actionable.
- [ ] Run the tests and resource check on the local pilot. Commit and push only validator and tests.

## 2. Motion and manifest

- [ ] Add failing fixture tests for missing, repeated and empty actions, mismatched duration, nonmonotone key times, bad mask joints, absent grip anchors and incorrect release or landing ticks.
- [ ] Validate actual GLB animation samplers and channel targets. Compare named clips against the 14 requested in the Mac brief and cross-check durations, loop flags, upper-body mask, grips and event ticks at 60 Hz. Start with a simple internal manifest format. Reconcile it with the real export in task 3. Provide a CLI taking GLB and JSON paths, with nonzero exit and concise diagnostics on failure.
- [ ] Run focused tests, confirm the pilot cannot pass full validation, commit and push. If final files are pending record progress and pause here.

## 3. Final export

- [ ] Inspect original Mac archive and manifest. Confirm budgets against reviewed files. Add failing regression tests for any schema mismatch before adapting the validator. Preserve the source originals.
- [ ] Place verified hargrim.glb and hargrim.json in assets/realistic/hargrim/ and append the separate check to npm run assets:validate in package.json. Test against the real pair and run npm run assets:validate and npm run assets:test.
- [ ] Commit and push. Record the ledger and return to the lead for independent review and full checks.

## Outcome

The 4,358,004-byte finish-1 GLB and manifest match the Mac originals. The pilot passed the resource check and failed the 14-clip check as intended. The manifest regression failed before adaptation and passed after. The classic and separate realistic validation commands passed and 210 asset tests ran with three skips. Visual playback and early landings belong to the client plans. No scope change.

One medium-effort developer (6.2 Astra, two sessions split for the Mac export) added 264 validator and 131 test lines plus the package hook. The lead used the verified design and a separate reviewer checks the final tip. The asset wait interrupted wall time. Full checks and exact-tip review are integration gates, with results reported separately. Per-role usage and cost are unavailable here.

The independent reviewer found detached joints and invalid skeleton roots passed. test_skin_tree failed on four mutations before the scene traversal fix and passed afterward, including a cycle and a wrong ancestor. The real export still passes.
