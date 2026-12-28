# Champion base implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, Native mode. `AGENTS.md` and the spec take precedence over skill defaults.

Review base: 6f6a926029eff36226b0988c2d4cde24842d275f

**Goal:** All seven packages are in the repo, the shared player can do what they need, and Lumeth is playable as the first champion on it.

**Architecture:** One profile file per champion, as today. The shared player gets a few small additions, each a profile field or a manifest field. The checks every champion must pass live in one module that each champion's test file calls with its own data.

**Spec:** `docs/superpowers/specs/2026-12-23-realistic-champions.md`. "R1" to "R6" below are its required changes.

## Done means

- `assets/realistic/<id>/` holds the GLB and manifest of all seven, byte for byte. `npm run assets:validate` passes for nine packages.
- `?graphics=realistic&champion=lumeth` plays a realistic Lumeth offline, and the default 3v3 shows Hargrim, Quillon and Lumeth realistic.
- A weapon is never drawn partly scaled because of a blend (R1, on a synthetic rig here, on the real weapons in plans 2 and 3).
- A cast launches from the midpoint of two joints when its manifest says so (R2).
- Any champion can be the pick in the developer sandbox.
- `pose-fixture.test.ts`, `profile-quillon.test.ts`, `e2e/hargrim.spec.ts` are unedited and pass. The three existing allocation limits are unchanged and hold.

## Not now

The other six profiles, the teleport fix, Wrenna's string, the benchmark, any change to a GLB or a manifest, `packages/sim`, `bots`, `data/`, `.github`.

## Review focus

- A package whose named joint is missing must fall back to classic, never throw in the match.
- No object, array, closure or string per frame.

## Global constraints

- The staged packages are in `/tmp/claude-1001/s/213105563837/scratchpad/staging/<id>/`. Copy them, do not open the archives and run nothing from them. SHA256 (GLB, manifest):
  - lumeth `f3972bcc54a08fa31819e8e7a7669e0f7e98582dc4a9df05c85a20546a552aa5` `d866fd13978e6664b79b4c68585a9e0a044b6320b3d595e458f9c9c773eecd44`
  - skerrow `bac1e70b0c3f7d9420d48b6cc5e48b5a63cc6aabc7df26b54493439f1e54b241` `02cfcf4ef450f4cc829acd3eb6874916d3d0d7ebe10239b2fa01b431e3d9dafd`
  - durnhal `cf024ccc3d9cf5a2634015948bc96fb88c771b4261600f8f5f06fe92842efdf4` `9d3e79bfb35c3157392a1632764225b33d5b8e8544b6aed46300ee222e2a2428`
  - wrenna `9dd63dfeb6f58e5a92834ee236f30ce034b61fea6f051af073597cc52ec4eb9d` `cf620ee0d3c4df5f99211396500d4cff0846f3fa29fdce59d4276cd5160916a7`
  - ondrel `34bb1cd1d3e9483157bd01daf77e2a6b5ca95d06376a208a1c983172407ec134` `15ba35c56fe09cb7099cc0b5afce321dc82222d015c7b2894d4b21c4b0ce84ba`
  - brimwick `3732cae0ec9448dffaa4b7bad6adcf4d2627a2a90395cb86473a15a8f7bd7764` `644d51bef844678f122a5423737901e4a20af74716db6857d80ff1f9d107c82d`
  - ysmeer `46ca27d1dcaca28e4f468a8b3eb49e03f9d17b8c48473634b1231de133f1e956` `f49702a94263b3369861e0e1ca5cbd73604f5c00456b68f4f0f0a72eb90dd6f3`
- Vite does not serve from inside `.git`. For Playwright use a detached worktree outside `.git` (`git worktree add --detach /home/claude/github/claudeline-champions-run <sha>`, `npm ci` there once, then `git checkout --detach <sha>` for later commits), with `CLAUDELINE_PORT=5572`. Never touch port 5512.
- Hargrim's numbers may not move: after every change to `rig.ts` or `animator.ts`, run `node /home/claude/github/claudeline-alpha-assessment/Realistic-Roster-Review/pose-proof/compare.mjs <this worktree>`, which must report 0 different.
- A failed check in a full run is written into the ledger, with its isolated rerun next to it. After two failed fix attempts on one check, stop and report.

### Task 1: The packages and the validator

**Files:** `assets/realistic/<id>/`, `tools/blender/validate_realistic.py`, `test_validate_realistic.py`, `docs/architecture/assets.md`

- [ ] Failing tests first, on copies of real packages: `midpoint_of` that is not a list of two different joints, or names a joint the skin lacks, fails with the clip's name. So does a `string_free_ticks` or `hand_free_ticks` range outside the clip.
- [ ] Implement in `check_clip_extras`. `launch.midpoint_of` is optional. `string_free_ticks` is one range, `hand_free_ticks` an object of ranges by hand.
- [ ] Copy the 14 files. `sha256sum -c` against the list above. `npm run assets:validate` prints nine `OK` lines. Say in `assets.md` what `midpoint_of` means and that the validator checks it. Commit and push.

### Task 2: The shared player

**Files:** `rig.ts`, `animator.ts`, `profile.ts`, `motion.ts`, `load.ts`, `launch-flash.ts`, `feedback.ts` and their tests

**Interfaces**
- `RealisticProfile.fadeIn?: Readonly<Record<string, number>>`: ticks of the fade into a clip when it is not the usual 3. 0 cuts without a fade.
- `RealisticProfile.gaitTurn?: number`: the most a fading gait may turn the hips, in degrees. Without it nothing is limited, as today. The seven new champions use 53.
- `RealisticProfile.bar?: { up: number; north: number }`: where the health bar sits when it is not `REALISTIC_BAR_UP` and `REALISTIC_BAR_NORTH`. The loaded rig carries it to `healthBars.anchor` in `match-scene.ts`. No champion of this plan uses it.
- `Manifest` clip: `launch?: { anchor: string; midpoint_of?: readonly string[] }`.
- `RealisticMotion.launchJoints(slot, ex): readonly number[] | undefined` replaces `flashJoint`. `JointSource.jointPosition(joints: readonly number[], out: Vector3)` is their mean in the current pose. `LaunchFlashes.fire(id, tick, joints)`.

- [ ] Failing tests first:
  - `a blend never scales a weapon`: extend the bare rig test of PR #488. During every fade each component of the prop's scale is either the hidden value or 1. A prop hidden in the frozen pose stays hidden until the fade ends and is 1 on the tick the fade ends. A prop half through its ramp counts as hidden below 0.5 and as shown from 0.5 on. Inside a clip without a fade, the authored ramp is played exactly. PR #488's expectation of 0.5 halfway through an interrupt changes to hidden: record that as a ruling.
  - Death, a new cast and an interrupt while the prop is hidden, and a round reset, which shows it at once.
  - `a clip with its own fade`: `fadeIn` 1 and 0 on the bare rig. With 0 the first frame is the clip's own.
  - `a reversal turns the hips at most gaitTurn degrees`, and without the field the numbers are today's.
  - `a profile may name its own place for the bar`, in `match-scene` or `load-views` terms: that champion's bar is there, the others stay at 1.6 and 1.4.
  - `launches from the midpoint of two joints`, `falls back when a launch joint is missing` (for `anchor` and for each of the two `midpoint_of` names).
- [ ] Implement. Scale never goes through a weighted mix: a layer that plays an action gives its own scale, and a fade decides per joint between the frozen and the new value. `snap.s` below 0.5 means hidden, written as 0.001. Nothing allocates per frame. Run the pose comparison. Commit and push.

### Task 3: The sandbox takes any pick

**Files:** `launch.ts`, `match-setup.ts` and their tests, `docs/architecture/client.md`

- [ ] Failing tests first. Pick Hargrim or none, and pick Quillon: the four players, the kits and the bots are exactly today's. Any other pick: `[pick, hargrim]` on team A against Lumeth and Skerrow, with the kits of Hargrim, Quillon and the pick. When the pick is Lumeth or Skerrow, Ysmeer takes that enemy's place, so no enemy has a kit and none deals damage. An unknown pick is still the default. A production build still ignores the sandbox.
- [ ] Implement. Commit and push.

### Task 4: The checks every champion must pass, and Lumeth

**Files:** Create `packages/client/src/realistic/champion-checks.ts` (test helper, like `test-asset.ts`), `profile-lumeth.ts`, `profile-lumeth.test.ts`. Modify `roster.ts`, `roster.test.ts`, `bar-sweep.test.ts`, `e2e/heap-probe.ts` (`COMBAT_CODE`), `tests/heap-probe.test.ts`.

**Interface:** `checkChampion(profile: RealisticProfile, options)` declares the tests below for one champion, reading the export, the manifest and `data/kits/<id>.json`. `options` names what is special: `jumps?: Record<clip, degrees>` for a named exception, `hidden?: Record<clip, { joint; from; to }>`, `teleports?: clip[]`. Later plans call it once per champion, each from its own test file, so that Vitest runs them side by side. Take the scenarios from `profile-quillon.test.ts` (`runs`, `stops`, `clipStep`).

Lumeth: `glb: 4081592186`, `json: 191888779`, hips `pelvis`, split `spine`, full body `Glide` and `Death`, `legsFree: { Glide: 12 }`, `gaitTurn: 53`, `flashes: ['M1', 'M2', 'EX_M2']`, no constraint, no rule.

- [ ] The checks, each a named test:
  - `the pinned export loads`, through `loadRealistic` with the profile's fingerprints.
  - `each cast plays its clip on the kit's tick`, EX included. An EX without its own clip uses the slot's.
  - `flashes are exactly the casts that fire a projectile`: `profile.flashes` against the kit's effects at any depth of the cast itself, not of what a hit does.
  - `the launch point is where the manifest says`: at the fire tick, standing, within 1 cm of `position_model_space`. Running in eight directions, it equals the same joints' mean read from the written bones, within 1e-6 m.
  - `hands hold their grips`: every pair in `attachment.grip_check` within 5 mm in every run. Excluded: the clip's release range in `hand_release_ranges`, and the fade that starts inside one. The test also asserts that no exclusion lasts longer than the range plus that fade.
  - `no joint jumps`: today's rule (the clip's own largest step plus 15 degrees), with `options.jumps` as the only exceptions. The runs include a reversal of the walking direction.
  - `lands on time and early`: for each clip with a `landing` section, `land()` on the landing tick and at every tick before it, standing and running. The pose is in the landing section within the landing fade, and back in guard or run at the end. Without any `land()` (the round ended in mid-dash) the clip lands by itself on its landing tick and ends.
  - `an interrupt returns to guard or run`, from every tick of every windup.
  - `the legs run again` after each `legsFree` tick, as Quillon's test does, for clips the simulation locks and for dashes.
  - `a hit does not replace a cast`, `death holds its last pose` (from guard and from the middle of every cast), `a round reset clears a cast in progress`.
  - `weapons show and hide on their ticks`: every joint's scale is 1 in every frame of every run, except `options.hidden`.
- [ ] Each check must be able to fail: break one value for each (a fingerprint, a flash, a clip name, a grip joint, a legs tick) and see the named test fail. Write the list into the ledger.
- [ ] `bar-sweep.test.ts`: a champion has one or more cues, each a joint list and, for a weapon, the length of its far end along its longest axis, as today's `tip`. A cue without a length counts whole. Lumeth: `handR`, `fingAR`, `fingBR`, `thumbR`. Use the profile's own bar place when it has one. Hargrim's and Quillon's cues and casts stay as they are. Same grid (25 by 41, two zooms, eight facings), same limit of 25%. One test per champion. If the file takes longer than 30 s alone, split it by champion or reject whole tips by their bounding box first. Never thin the grid.
- [ ] Commit and push.

### Task 5: Lumeth in the browser

**Files:** Create `e2e/realistic-support.ts` and `e2e/realistic-roster.spec.ts`. Modify `e2e/realistic.spec.ts`, `e2e/realistic-probe.spec.ts`, `docs/architecture/client.md`, `testing.md`.

- [ ] Move the helpers of `realistic.spec.ts` that a second spec needs into `realistic-support.ts`, unchanged. Quillon's cast test becomes a function of a champion's data, `releasesEveryCast(page, champion)`, and Quillon still goes through it with the same numbers.
- [ ] `realistic-roster.spec.ts`: `every cast of a realistic Lumeth plays its clip and flashes on its release tick`, in the sandbox, both EX and F with a full meter included. A cast that fires no projectile shows no flash from its start to 8 ticks after its release.
- [ ] Line-ups: a test about the match as players get it now expects Lumeth realistic. A test about a mixed match answers Lumeth's files with a 404. The probe scenes answer Lumeth's and Skerrow's manifests with a 404, so that they draw what they drew when their limits were set.
- [ ] Say in `client.md` which champions have an export and how the sandbox pick works. Commit and push.

### Last step

- [ ] In the outside worktree at the final commit: lint, typecheck, unit tests, asset checks and build side by side, then Playwright alone. Report every failure and rerun as it happened. Stop after the last ledger entry and report. Leave review, `## Outcome` and cleanup to the lead.

## Outcome

All seven packages are in, the shared player has the additions of the design, and Lumeth is playable with her realistic look. Hargrim and Quillon keep theirs: 890,358 pose values of Hargrim compared with the code before, 0 different.

| Done means | Proof |
|---|---|
| Seven packages, hashes as in Astra's log, one validator | 14 SHA256, `npm run assets:validate` (nine OK), `test_launch_and_free_ticks` |
| Launch from an anchor or a midpoint, missing joints refused (R2) | `launch-flash.test.ts`, `load.test.ts`; Lumeth's three shots at most 0.6 mm from the manifest's point |
| A weapon is drawn whole or not at all (R1) | `animator.test.ts` "a blend never scales a weapon", "a round reset shows a hidden prop at once" |
| Any champion in the developer sandbox | `launch.test.ts`, `match-setup.test.ts` |
| Lumeth passes the shared checks | `profile-lumeth.test.ts`, `bar-sweep.test.ts` (0% covered), `realistic-roster.spec.ts` |

**Added during the plan, by the lead**
- **A fade keeps the side of the arc it started on** (983c243). Binding Sigil, cut off at tick 18 or 19 while walking, turned Lumeth's hand 137 degrees in one tick, because the frozen hand stood half a turn from the live one. This changes 23 of 48,000 random frames of Quillon and 14 of Hargrim, none of them in the recorded poses.
- **A gait that fades out keeps its turn of the hips** (`holdGait`, 95efabe), in place of the limit of 53 degrees the packages ask for. With the limit, a reversed diagonal walk still turned the hips 103 degrees in one tick. The turn stays within the 53 degrees. Off for Hargrim and Quillon.

**Review** (one independent reviewer, Opus 5.6, medium effort, on 6f6a926..4ad1c01): ready after fixes, four Important findings, all confirmed and fixed in one pass.

| Finding | Fix | Red before, green after |
|---|---|---|
| The weapon check never asked whether a weapon was hidden or came back | Every frame is compared with the clip and the frozen pose | Three broken players on Durnhal's export |
| A clip missing from `fullBody` removed its own check | The list comes from each clip's `layer` in the package | Lumeth without Glide, without Death |
| Some clips had a joint limit over 180 degrees | Each joint has its own limit: its own largest step, 15 degrees and the speed of the running blend | Her head turned 172 degrees for one tick; Glide and Death without a fade |
| The hips jumped 103 degrees in a reversed diagonal walk | `holdGait`, and the runs reverse from every direction | "no joint jumps" |

The limit of the last milestone (the clip's largest step plus 15) stays for every run it covered. A cast cut off by the next and a reversed walk are new runs and are judged by the limit per joint alone, because a fade of 3 ticks between two far poses is faster than any clip.

**Allocation (R6), limits unchanged**

| Second-lowest of four windows, bytes | Before the plan (5 runs) | Reviewed commit 4ad1c01 (5 runs) | Final f3add58 (4 runs alone, then the full suite) | Limit |
|---|---|---|---|---|
| Hargrim | 4848 to 5184 | 4944 to 5472 | 4824 to 5088, 5160 | 5524 |
| Quillon and Hargrim | 8600 to 9112 | 8536 to 9308 | 8600 to 9104, 8944 | 9368 |
| Quillon alone | 3768 to 3984 | 3816 to 4272 | 3936 to 4008, 3984 | 5524 |

The fade's arc side first boxed the blend weight on every frame (4ad1c01 removed that). f3add58 passes the frame time through a field. The readings are back in the old range, but which of the last changes did it is not proven: the profile still shows about 1,670 bytes in `gaitStep` with two champions, as before the milestone. A turn the long way round still boxes a few numbers while such a fade runs.

**Checks**
- 95efabe, first full run after the fixes: everything passed except three of 99 Playwright tests, all in `realistic-probe.spec.ts`. Two were a wrong assumption in the lead's own tightening (not every scene asks for every blocked file). The third was real: Quillon and Hargrim read 9,480 bytes against 9,368.
- f3add58, final: lint, typecheck, 5,640 unit tests (23 skipped), 227 asset tests (3 skipped), nine packages valid, production build, 99 of 99 Playwright tests in one run without a retry. Only this file was added afterwards.

**Rulings**
- Wrenna's manifest lets the string go until tick 79 in a Death of 78 ticks. The validator allows one tick more for Death alone. The manifest stays as it is.
- The test of PR #488 that expected a weapon at half its size halfway through an interrupt now expects it hidden (R1).
- `champion-checks.ts` reads files with `node:fs`, so `packages/client/tsconfig.json` leaves it out. `tsconfig.tools.json` still checks it.
- In the sandbox the probe scenes answer Lumeth's and Skerrow's manifests with a 404, so that the limits keep measuring what they were set for.

**Deferred:** `bar-sweep.test.ts` leaves out Lumeth's area casts, dash and veils (the reviewer measured them: 0% covered).

**Not verified:** a real graphics card, browsers other than Chromium.

**Trial measurements:** one developer (Sonnet 5.6, medium effort, 3 stints: the blocker, the plan, the allocation), one reviewer (Opus 5.6, medium effort), fixes by the lead. One stop by the repository's rule. Added lines: source 242, tests 1,448, docs 252, manifests 9,016.
