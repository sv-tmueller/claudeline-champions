# Bar readability implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, Native mode. `AGENTS.md` and the spec take precedence over skill defaults.

Review base: 555d6b606a934173df5de25e1016f051ada6458b

**Goal:** The health bar of a realistic champion no longer covers the weapon when it matters, and Quillon's shots have a short flash at the launch point.

**Architecture:** `HealthBars` keeps one anchor per champion. A new pooled `LaunchFlashes`, built like `ImpactRings`, draws at a joint of the realistic rig when the sim's `castFired` arrives.

**Spec:** `docs/superpowers/specs/2026-12-22-realistic-roster.md`, including the lead's calls on bar placement and launch flash. Brief: `/home/claude/github/claudeline-alpha-assessment/Realistic-Roster-Review/BRIEF.md`, section 4.

## Done means

- A realistic champion's bar, counter pips and recovery band sit 1.6 m up and 1.4 m north of the champion. A classic champion's are exactly where they are today, in a mixed match too.
- In the committed sweep no bar covers more than 25 percent of a weapon tip at release: every launching or striking cast of both champions, eight facings, zoom 0.4 and 1, positions over the whole arena.
- Quillon's M1, M2, EX M2, Q, E, EX E and F flash at the launch anchor on the release tick, over the bar, in the team's projectile colour. Nothing else flashes.
- A champion the team does not see has no flash and no bar.

## Not now

Any change to classic bars, colours, sizes or draw order, bar collision between champions, flashes for Hargrim or classic champions, sounds, projectile positions, camera changes.

## Review focus

- A flash must not survive a round reset, a death or its champion going into the fog, and must not show a hidden champion's position.
- A realistic asset that fell back must leave that champion's bar at the classic place.

## Global constraints

- World +x is screen right, and north on screen is world -z, which is sim +y.
- No object, array or closure per frame, and no double through a call or a branch in `HealthBars.update` (see its comment). Both allocation limits must hold unchanged.

### Task 1: Bar anchors

**Files:** `packages/client/src/health-bars.ts`, `match-scene.ts`, a new `packages/client/src/realistic/bar-sweep.test.ts`, the existing health bar tests.

- `export const REALISTIC_BAR_UP = 1.6` and `export const REALISTIC_BAR_NORTH = 1.4`.
- `HealthBars.anchor(id: number, up: number, north: number): void`. The defaults are `BAR_Y` and 0. The pip row keeps its distance below the bar. `match-scene.ts` calls it once per realistic view after the load.

- [ ] Failing tests first: an anchored champion's back, fill, band and pips move together and keep their widths, order and visibility rules; the other champions' positions equal today's exactly; an unknown id changes nothing; a champion whose asset fell back keeps the classic place.
- [ ] Port the lead's sweep from `/tmp/claude-1001/s/213105563837/scratchpad/work/sweep.mjs` into `bar-sweep.test.ts`. Use the real exports, the client's own camera code and constants, and the shared rig at each clip's fire or strike tick. It must fail at the classic anchor (up to 100 percent covered) and pass at the new one. Thin the grid if the test takes over 5 seconds, but keep the arena's corners, edges and centre.
- [ ] If the new anchor fails with the client's real camera, try other fixed anchors in the same sweep and record the choice. If none passes, stop and report. Commit and push.

### Task 2: Launch flash

**Files:** Create `packages/client/src/launch-flash.ts` and its test. Modify `feedback.ts`, `match-scene.ts`, `realistic/profile.ts`, `profile-quillon.ts`, `animator.ts` or `rig.ts`.

- `RealisticProfile.flashes?: readonly ActionKey[]`. Quillon: `M1`, `M2`, `EX_M2`, `Q`, `E`, `EX_E`, `F`. The anchor joint is the clip's `launch.anchor` in the manifest.
- `feedback.ts` routes `castFired` behind `delivered`, like `castStarted`.
- `LaunchFlashes`: one slot per champion, built once. `fire(id, tick, joint)`, `draw(tick, tickAlpha, marks)`, `clear()`. A flash lasts 8 ticks, follows its joint, shrinks and fades. Additive sprite, no depth test, render order above the pips.
- The position is the joint's model-space position from the player's current pose, moved by the same position and rotation the champion's view has. Never the manifest's standing position: while she runs, the live tip is up to 91 mm away from it at release.
- The canvas gets `data-flashes`, the number visible, written only when it changes.

- [ ] Failing tests first: exactly the seven casts flash; the flash starts on the tick of `castFired`; its position equals the bone's world position within 1 mm for each anchor and four facings, standing and running; it ends after 8 ticks; a new cast restarts it; an interrupted cast never flashes; death, round start and fog clear it; an unseen champion's `castFired` is not routed; Hargrim and classic champions never flash.
- [ ] Implement. Run both heap probe specs in the clean worktree outside `.git`. Commit and push.

### Task 3: In the browser

**Files:** `e2e/realistic.spec.ts`, `docs/architecture/client.md`.

- [ ] Add a spec: a realistic Quillon in the sandbox fires M1 and `data-flashes` becomes 1 and then 0. A mixed match shows the realistic and the classic bar at their own places, read from the sprites through the scene as `e2e/hargrim.spec.ts` does.
- [ ] Describe the anchor and the flash in `client.md` in a few lines. Commit and push.

## Outcome

A realistic champion's bar, pips and recovery band sit 1.6 m up and 1.4 m north of it. Classic champions' stay where they were, in mixed matches and after a fallback too. Quillon's seven shots flash for 8 ticks at the launch point, over the bar, in the team's projectile colour.

**Measured**
- The committed sweep checks 2,050 camera positions and 229,600 weapon tips with the client's camera: up to 100 percent covered at the old anchor, 0 percent at the new one. The reviewer got 0 percent at other zooms, window shapes and with moving poses, and 15 percent with the camera on another champion.
- Of 117 anchors tried, from 0.6 to 3.3 m up and 0 to 2 m north, none that hides nothing floats lower than the chosen one: 51 pixels above a 1.8 m head in the follow view, where a classic bar floats 10. Three that stay within the 25 percent limit float 1 to 3 pixels lower, too little to matter.
- The flash is on the drawn joint, also while running (difference under 1e-14 m).
- Allocation per 30-frame window in the final check: 4,200 bytes for Hargrim (limit 5,524) and 8,864 for Hargrim with Quillon (limit 9,368). Both limits are unchanged.

**Checks** on eb15c33, in a clean worktree outside `.git`: lint, typecheck, 5,599 unit tests (23 skipped), both asset validators, 224 asset tests (3 skipped), 90 Playwright tests without a retry and the production build all pass. The parts of `npm run check` ran side by side, Playwright alone at the end.

**Fixed after the build**
- The flash looked white. Additive blending on the light floor washed out both team colours, the enemy's most. It now uses normal blending. `is in the team projectile colour, over the bar and never behind the scene` failed before. Screenshots before and after show the difference.

**Rulings**
- This plan asked for an additive sprite and for the team's colour. The colour is the acceptance point, so the blending changed.
- `castFired` passes the fog gate. `castStarted` does not today, and that stays.
- An export without the launch joint of a flashing cast falls back to the classic model, as for a missing clip.
- The fallback of the bar is proven in the browser, because no unit test builds the match scene with realistic models.

**Review.** One separate Claude reviewer on the session model passed 90caf05 without a required fix, and then eb15c33 with the colour fix. This is not the independent review. That is Astra's, on the whole milestone.

**Deferred**
- In a crowd a raised bar can lie over a champion about 2 m further north, or just under its feet, so its owner is less clear than with a classic bar. Moving bars apart was not part of this plan.
- At the top centre of the arena the raised bar can slip under the round timer in the follow view.
- No test catches a flash that fades in whole ticks, or an EX that would launch from another joint than its plain cast. Quillon has no such EX.

**Not verified:** counter pips beside a realistic champion in a screenshot, because neither has a counter. Unit tests cover their place. How bars and flashes read on a real graphics card in motion.

**Measurements:** one Sonnet 5.6 developer at medium effort (246,143 tokens, 73 tool calls, 36 minutes), one Claude Opus 5.6 reviewer at medium effort (reported as 169,968 and 181,207 tokens, 37 tool calls, 5 minutes in two passes). The lead wrote the fix. No interruption by Thomas. Added and removed lines without this plan: source 232 and 16, tests 543 and 5, docs 11 and 0.
