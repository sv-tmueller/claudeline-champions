# hargrim-match implementation plan

Use superpowers:executing-plans in Native mode.

Review base: 6e0652d0b430a11091850973cd293cab4807180e

## Done means

Demonstrate the realistic offline match and safe fallback with repeatable Chromium tests. Record a matched 3v3 comparison, both camera distances, eight attack directions, wall behavior and remaining defects. Record checks and production build. Preserve all ordinary launch behavior and simulation rules.

## Not now

Game art revisions, new champions, arena changes, quality settings and release.

## Review focus

Broken optional files must not prevent playing. Keep benchmark work out of normal game frames.

## Tasks

1. [ ] In e2e/hargrim.spec.ts add a test with an initially incorrect opt-in switch to see the positive assertion fail, then use the real switch. Confirm two slots, one fetch per asset, rendered match during walking and attack, console health, plus malformed optional file fallback. Use actual Three.js scene evidence or a deterministic visual difference where possible. Keep assertions stable under software rendering. Run focused Playwright in a clean external checkout, commit and push.
2. [ ] Validate an external Playwright capture run by checking missing frames or bad responses fail before recording. Use existing test hooks, no production debug surface. Save evidence outside Git for both camera distances, 8 directions of basic and heavy strikes, and a wall contact. Compare 1280x720 offline 3v3 classic and realistic using same browser, zoom, roster, seed and observation interval after warmup. Record renderer and median/p95 frame intervals plus model bytes. Document steps, observed behavior and limits in docs/hargrim-playtest.md. Run npm run build. Commit and push. Record local ledger.

## Outcome

Two Chromium cases passed for a shared download, independent skins, moving and attacking, and classic fallback. The capture script rejected a blank page. The 16 directional attack samples, moving strike, wall and camera checks and two matched 240-interval measurements are documented in docs/hargrim-playtest.md. The production build passed with a bundle size warning. North-facing hammer occlusion, wall penetration, foot slide and performance on hardware remain for human evaluation. No scope changes.

One medium-effort 6.2 Astra developer added 54 test lines and 28 playtest lines. A usage interruption paused reporting after capture. Vite checks used a checkout outside .git. Independent review, suite, times and available usage are reported at integration.
