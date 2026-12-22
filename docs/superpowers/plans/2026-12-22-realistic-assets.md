# Realistic assets implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, Native mode. `AGENTS.md` and the spec take precedence over skill defaults.

Review base: a51a01d88663c3944a148eeff5223aef586d9b24

**Goal:** One standard-library validator checks every realistic champion package against its kit, and Quillon's reviewed files are in the repo unchanged.

**Architecture:** `validate_hargrim.py` becomes `validate_realistic.py`. Its GLB checks stay as they are. Hargrim's older manifest is first normalised to the queue format, so one set of rules covers both champions.

**Spec:** `docs/superpowers/specs/2026-12-22-realistic-roster.md`. Brief: `/home/claude/github/claudeline-alpha-assessment/Realistic-Roster-Review/BRIEF.md`, section 5.

## Done means

- `npm run assets:validate` checks the classic models as before, then every folder in `assets/realistic` against `data/kits/<id>.json`.
- Both real exports pass. Each broken copy named below fails with a message that names the clip, ability or joint.
- `assets/realistic/quillon/` holds the two reviewed files, byte for byte.
- `docs/architecture/assets.md` says how to import the next package safely.

## Not now

Client code, the other seven champions, changes to `validate_glb.py`, any change to Hargrim's files, CI configuration.

## Review focus

- A malformed package must exit 1 with a message, never a traceback or a pass.
- The import must not change or run anything from an archive.

## Global constraints

- Python 3.9 standard library only. Tests use `unittest` and run through `npm run assets:test`.
- Budgets stay: 8 MiB, 60,000 triangles, 64 joints, three WebP images of at most 2048 by 2048.
- Quillon's GLB SHA256 is `f8e46e3457aeaf6d34a69ecc7357f4c0500b9a858a4a93cd70844ee369da1202`. Her manifest SHA256 is `66fe1cab34216351bdde9fe39d1e325d5cc123d0487443aab56dc166420a3a43`.

### Task 1: Commit the design and Quillon's files

**Files:** Create `assets/realistic/quillon/quillon.glb`, `assets/realistic/quillon/quillon.json`. Commit the spec, the milestone record and this plan, which are already in the worktree.

- [ ] Commit the three documents first, alone.
- [ ] Extract only `out/quillon.glb` and `out/quillon.json` from `/home/claude/Quillon-Source.zip` into a new empty temporary directory outside the repo. Do not extract or run anything else.
- [ ] Check both SHA256 values above, copy the files in, check the values again on the copies. Commit and push.

### Task 2: One validator for both manifests

**Files:** `git mv` `tools/blender/validate_hargrim.py` to `validate_realistic.py` and `test_validate_hargrim.py` to `test_validate_realistic.py`. Modify `package.json` (`assets:validate`).

**Interfaces, all in `validate_realistic.py`:**
- `validate_resources(blob: bytes) -> Asset`: unchanged, plus the extension rule below.
- `load_manifest(text: str) -> dict`: rejects duplicate keys and `NaN` or `Infinity`.
- `normalise(manifest: dict, champion: str) -> dict`: returns a copy in queue format. Only `hargrim` differs from its input.
- `validate(blob: bytes, manifest: dict, kit: dict) -> None`: raises `ValueError`. The champion is `kit['id']`.
- `main(argv=None) -> int`: `validate_realistic.py <packages dir> <kits dir>`.

**Hargrim's normalisation** (clip, event that becomes `fire`): M1 BasicAttack strike, M2 and EX_M2 HeavyAttack strike, SPACE and EX_SPACE Dash launch, Q Rally release, E Hook release, R Shield active, F Ultimate launch. His `land` stays required at 15 for Dash and 48 for Ultimate, and BasicAttack `ready` at 36.

**Rules `validate` adds to the existing ones:**
1. `extensionsUsed` and `extensionsRequired` hold nothing but `EXT_texture_webp`.
2. `id`, when present, equals the kit id. `triangles` and `glb_bytes`, when present, match the file.
3. The clips are the five loops, Hit, Death and the mapped action clips. Nothing missing, repeated or unmapped.
4. `actions` has exactly the kit's slots plus `EX_<slot>` for each entry of `kit['ex']`.
5. The clip's `events.fire` equals `windupTicks` of the slot, or of the slot's `ex`.
6. Base abilities use distinct clips. An EX uses its slot's clip or one no base ability uses.
7. `events.land`, when present, belongs to an ability with a `dash` effect, is later than `fire`, and `sections.landing` is `[land, duration_ticks]`.
8. `upper_body_mask` is a nonempty proper subset of the joints, without repeats. Joint names are unique.
9. Every `launch.anchor`, every `attachment` entry with a `parent`, both `grip_check` pairs and `left_hand_target`, when present, name joints. `launch.tick` equals `fire`. An attachment's `parent` is that joint's real parent.
10. `left_hand_free_ticks` is an ascending pair inside the clip, and equals `hand_release_ranges` when that exists.

A champion with no `grip_check` and no `left_hand_target` is valid: later champions need not hold a two-handed weapon.

- [ ] Port the existing tests to the new module and signature, using `data/kits/hargrim.json`. Run `python3 -B -m unittest discover -s tools/blender -p test_validate_realistic.py` and see the import fail.
- [ ] Add `RealPackageTests`, reading the committed files:
  - `test_real_exports_pass` for `hargrim` and `quillon`.
  - `test_broken_manifest`, one `subTest` each on a deep copy of Quillon's: Lance `fire` 37; no `EX_E`; an extra `EX_Q`; `EX_E` mapped to `RodBolt`; no `Skip` clip; `Lance.launch.anchor` `"nowhere"`; `Lance.launch.tick` 35; mask of all joints; mask with a repeat; SnareOrb free ticks `[0, 60]`; `id` `"lumeth"`; `triangles` 1; `rod_tip` parent `"handL"`.
  - `test_broken_glb`, with a helper that rewrites the JSON chunk: a renamed animation; an animation named twice; an image with a `uri`; `extensionsRequired` with `KHR_draco_mesh_compression`; a channel on a node that is not a joint; one non-finite rotation value.
  - `test_no_hand_constraint`: Quillon's manifest without `grip_check` and `left_hand_target` passes.
  - `test_kit_timing`: Quillon's manifest against a kit copy with M1 `windupTicks` 7 fails.
- [ ] Add `CommandTests` with a temporary directory: both real packages return 0; an empty directory, a missing manifest, an unexpected extra file, a folder without a kit, a truncated GLB, a duplicated JSON key and a `NaN` each return 1 and print one line per problem to stderr.
- [ ] See the new tests fail, then implement. Each package prints one line on success: id, triangles, joints, clips, bytes.
- [ ] Set `assets:validate` to `python3 tools/blender/validate_glb.py assets/models && python3 tools/blender/validate_realistic.py assets/realistic data/kits`. Run it and `npm run assets:test`. Commit and push.

### Task 3: Import guide

**Files:** Modify `docs/architecture/assets.md` (new section `## Realistic champion packages` after `## Validator`), and the one line in `docs/architecture/testing.md` that lists asset validation.

- [ ] Describe the folder layout, the budgets, what the validator proves, and what it does not: visual quality, continuous hand contact, blends.
- [ ] Give the import steps in order: compare the archive's SHA256 with the review; list it; extract only the GLB and manifest into a new empty directory; run the validator on that directory; copy; compare hashes again; commit. State that archive scripts are never run and that a generated manifest is checked, not trusted. Leave one line saying the client profile step follows with the client work.
- [ ] Run `npm run lint`, `npm run assets:validate`, `npm run assets:test`. Commit and push.
