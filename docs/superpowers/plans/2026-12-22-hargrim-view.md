# hargrim-view implementation plan

Use superpowers:executing-plans in Native mode.

Review base: aef2b6c693594af4713149b92ea895c15e5dfb52

## Done means

Offline ?hargrim=realistic shows the finish-1 Hargrim in guard in the existing scene. One download per asset per match, independent skeletons and shared resources. All ordinary matches, other champions, fog, team, death and flash cues remain intact. Missing or invalid optional assets use classic Hargrim. Release resources on teardown.

## Not now

Animation beyond a guard pose, online changes, roster migration, match measurements.

## Review focus

Never strand a match on failed optional loading. Do not retain resources on teardown.

## Tasks

1. [ ] In packages/client/src add hargrim-view.test.ts for activation, duplicate Hargrims, independent poses and bad assets. See the focused Vitest test fail. Implement hargrim-view.ts with a typed optional loader using Three.js, relative URLs and SkeletonUtils. Verify the pinned GLB and manifest before use, handle unavailable WebP and failed loads. Run focused tests, commit and push.
2. [ ] Add failing tests for scene binding, default and fallback. Wire the offline main.ts loadViews, page.ts and match-scene.ts, launch/select parsing if needed. Keep the existing rig path for classic slots. Initialize realistic views in Guard and expose a typed rig for the motion plan. Preserve look effects and dispose shared resources exactly once. Run focused tests, lint and typecheck. Exercise the opt-in match in Chromium, confirm the rendered model and no page errors. Commit, push and record local ledger.

## Outcome

The opt-in loader fetched one GLB and one manifest for two independent offline 3v3 views. Chromium rendered Guard with no page errors. Fallback, activation and disposal tests passed. 41 focused tests, lint and typecheck passed after adding the missing devKeys test argument. No scope changes. Motion follows in the next plan.

One medium-effort 6.2 Astra developer added 154 client and 71 test lines. Vite rejects worktrees under .git, so browser checks use the same tracked content via git archive. Exact-tip independent review and full suite results are reported with integration. Usage and cost unavailable per role.
