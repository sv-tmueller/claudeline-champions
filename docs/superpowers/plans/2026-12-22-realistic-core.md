# Realistic core implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, Native mode. `AGENTS.md` and the spec take precedence over skill defaults.

Review base: acc15010c93dc4bb3e7a94e752ad2b1d3dc7f72a

**Goal:** Hargrim runs on a shared realistic loader and animation player, with poses bit-identical to today's.

**Architecture:** A new folder `packages/client/src/realistic/` holds the generic parts. One profile file per champion holds what is special about that champion. `hargrim-view.ts`, `hargrim-motion.ts` and `hargrim-sampler.ts` are split into it and deleted.

**Spec:** `docs/superpowers/specs/2026-12-22-realistic-roster.md`. Brief: `/home/claude/github/claudeline-alpha-assessment/Realistic-Roster-Review/BRIEF.md`, sections 1, 2 and 8.

## Done means

- `?hargrim=realistic` looks and behaves as before, and `e2e/hargrim.spec.ts` passes without edits.
- The new player's poses equal the old sampler's bit for bit over the whole pose script, on this machine.
- No generic file names a champion, a clip other than the seven common ones, or an arm or weapon joint.
- A failed realistic asset falls back for that champion only and releases what it had loaded.
- The allocation probe counts the realistic code, and it allocates no more than today's.

## Not now

Quillon, `?graphics=realistic`, health bars, launch flashes, online matches, changes to classic rendering, any visual change to Hargrim.

## Review focus

- A failed or half-loaded realistic asset must not block the match or leak textures.
- No stale action, fade or dash state may survive a reset or a death.

## Global constraints

- Keep the order of floating-point operations when moving code. A tidier formula is a changed pose.
- No object, array, closure or string is created per frame. Per event is fine. A double that crosses a call can be boxed by V8, so a signature below may change if the probe asks for it.
- Measured at a51a01d, 30-frame windows, sandbox, 320 by 180, bytes in `hargrim-*.ts`: standing about 3,300 to 3,700, holding M1 3,100 to 3,500, walking 2,400 to 2,800. The classic path reads about 0.

## Interfaces, in `packages/client/src/realistic/`

`rig.ts`
- `interface Manifest { upper_body_mask: string[]; clips: Record<string, { nominal_speed_mps?: number; sections: Record<string, number[]>; left_hand_free_ticks?: number[] }>; actions?: Record<string, string> }`. Both real manifests already use these keys.
- `type Pose = { p: Float64Array; q: Float64Array }`, `class Rig` with today's `sample`, `mix`, `modelQ`, `modelP`, `pose`.

`animator.ts`
- `class Animator { constructor(rig: Rig, profile: RealisticProfile) }` with today's `velocity`, `play(name, ex)`, `land`, `stop`, `reset`, `update`, `write`.
- `interface ActionRule { start(name: string, ex: boolean): void; step(): void; land(): boolean; reset(): void }`. `step` runs right after the action clock moves. `land` returns true when the rule handled the landing. A rule reads and sets the animator's `action`, `t` and `warp` (clock speed, 1 by default) and calls its `freeze` and `stop`.
- Without a rule, `land` jumps to `sections.landing[0]` with the 2-tick fade, and does nothing for a clip without that section.

`hand-constraint.ts`
- `type Constraint = (pose: Pose, action: string | null, tick: number) => void`
- `handOnShaft(joints: { upper; fore; hand; palm; grip; target; shaft: string }): (rig: Rig) => Constraint`. It is today's `solveLeftHand` with named joints, and it skips the clip's `left_hand_free_ticks`.

`profile.ts`
- `type ActionKey = Slot | `EX_${Slot}``
- `interface RealisticProfile { id: string; glb: number; json: number; hips: string; split: string; fullBody: readonly string[]; actions?: Partial<Record<ActionKey, string>>; constrain?: (rig: Rig) => Constraint; rule?: (animator: Animator) => ActionRule }`
- `glb` and `json` are the FNV-1a fingerprints. `actions` overrides `manifest.actions`. An EX without its own entry uses the slot's clip.

`motion.ts`: `class RealisticMotion`, today's `HargrimMotion` with the action table passed in.

`load.ts`
- `interface RealisticRig { id: string; root: Object3D; mesh: SkinnedMesh; motion: RealisticMotion }`
- `interface RealisticAsset { id: string; clone(): RealisticRig; dispose(): void }`
- `loadRealistic(profile, read?, parse?): Promise<RealisticAsset | undefined>`. It never rejects.

`profile-hargrim.ts`: `HARGRIM`. It holds the fingerprints 3113750696 and 648433913, the slot table, `Hook`, `Dash`, `Ultimate`, `Death` as full body, the hand constraint, and the Dash rule (plain dash holds at `carry` and stops on landing, EX dash plays `swing` at double speed).

`roster.ts`: `REALISTIC_PROFILES`, and `profilesFor(search: string, online: boolean, ids: readonly string[]): readonly RealisticProfile[]`, which replaces `wantsHargrim`.

### Task 1: Record today's poses

- [ ] Commit this plan. The design documents are already in the branch history.
- [ ] Add a test helper with the pose script: a fixed list of steps, each with `dt`, an optional velocity and an optional call. It covers all 14 clips; eight travel directions at 5.5 and 2.75 m/s with a full reversal; every action standing and moving; a stop in mid-windup standing and moving; plain Dash landed early, on time and never; EX Dash landed before, in and after `swing`; Ultimate landed early and on time; Hit alone and during an action; Death over an action, held for 2 seconds; a reset in mid-fade. `dt` takes the values 0, 1/144, 1/60 and 3/60.
- [ ] Record a fixture from the unchanged `hargrim-sampler.ts` at up to 40 points of the script, all joints, at most 100 KB. Add a test that replays the script against it within 1e-6. It passes on the old code. Change one key by hand and see it fail, then restore. Commit and push.

### Task 2: Split the generic player from Hargrim

- [ ] Port `hargrim-sampler.test.ts` to the new modules first and see it fail to import. Add these tests:
  - `a rig without arms, weapon or constraint plays`: a small built skeleton with root, hips, split and two legs, the seven common clips and one action. It runs, moves, plays, stops, dies and resets.
  - `an EX without its own clip uses the slot clip`, and one with its own clip uses that.
  - `a landing without a landing section changes nothing`.
  - `reset clears action, fade and rule state`: after a reset in mid EX Dash, 60 updates equal those of a fresh animator bit for bit.
- [ ] Create the modules above. Move code, do not rewrite it. The pose fixture test must stay green.
- [ ] Write a one-off comparison outside the repo, in `Realistic-Roster-Review/pose-proof/` next to the brief. It bundles the old sampler, taken with `git show a51a01d:packages/client/src/hargrim-sampler.ts`, and the new player, runs the whole pose script on both and compares every number with `Object.is`. Print the count compared. It must report zero differences. Keep the script and its output there. Commit and push the repo part.

### Task 3: Load, bind and release

**Files:** Modify `load-views.ts`, `page.ts`, `main.ts`, `match-scene.ts`, `feedback.ts` and their tests. Delete the three `hargrim-*.ts` files and their tests.

- `loadViews(arena, ids, profiles, load?, optional = loadRealistic)`.
- `LoadedViews.realistic?: Map<number, RealisticRig>` replaces `hargrimRigs`. `Feedback.realistic` replaces `Feedback.hargrim`.
- The canvas keeps `data-hargrim-views`. It also gets `data-realistic`, such as `0:hargrim 3:hargrim`, written once at load and absent without realistic views.

- [ ] Failing tests first: today's cases ported; two profiles where one fails, so the other stays realistic and the failed one gets its classic model; a classic model that fails to load releases every realistic asset once; an asset that parses but lacks a required map or clip releases its geometry, material, textures and images; duplicates share geometry, material and textures and own their skeletons; `dispose` twice releases once.
- [ ] Implement. Load all requested realistic assets in parallel. Build one rig inside `loadRealistic`, so a manifest that does not fit the skeleton falls back instead of throwing later.
- [ ] Run the client tests, `npm run lint`, `npm run typecheck`. In a clean detached worktree outside `.git`, run `npx playwright test e2e/hargrim.spec.ts e2e/combat.spec.ts` on the pushed commit. Commit and push.

### Task 4: Count the realistic code in the probe

**Files:** `e2e/heap-probe.ts`, a new `e2e/realistic-probe.spec.ts`, `tests/heap-probe.test.ts`, `docs/architecture/client.md`, `docs/architecture/testing.md`.

- [ ] Add the realistic files that run per frame to `COMBAT_CODE`. Add a sandbox scene with `hargrim=realistic`, M1 held and the champion walking, five measured windows, asserted with `pickSteadyLow`.
- [ ] Take ten local attempts, one worker. Set `REALISTIC_ALLOCATION_LIMIT_BYTES` 100 B above the largest clean value. Measure a51a01d the same way in the same scene. The new value must not exceed the old one. Prove the limit catches an escaping object per `update` call, then remove the mutation. Record both ranges in `testing.md`.
- [ ] Describe the realistic system in `client.md` in one short section: the files, what belongs in a profile, the fallback, the release, and the pose proof. Commit and push.
