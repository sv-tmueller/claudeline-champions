# Large layouts, implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, Native mode. `AGENTS.md` and the spec take precedence over skill defaults.

Review base: b0fa117f0c5122f14b1f384f08a59919e3fa7ad1

**Goal:** The three 42 x 28 m layouts are in the repository, checked by the arena rules, and one list says which arenas the game offers and in what order. Players see no change yet.

**Architecture:** The layout files come from the branch the Mac uses. A new file `data/arena-order.json` holds the ids of the offered arenas. The sim gets one pure function that applies it, and the page, the server and the balance tool call it where they sort by id today. This plan lists the three small arenas, and large-switch puts the new ones there.

**Spec:** `docs/superpowers/specs/2026-12-24-larger-arenas.md` (Layouts; Design: Order of the arenas, Simple models).

## Done means

- `data/arenas/quarry.json`, `lockworks.json` and `meridian.json` hold the layouts of the spec, with their orb points in `data/orbs.json`.
- All three pass every arena rule without an exception, with opposing spawns 30 to 36 m apart.
- The page, the online lobby and the balance tool offer exactly the arenas of `data/arena-order.json`, in that order. Today that is Arena 1, 2, 3, as before.
- `npm run check` and `npm run build` pass, whether or not the models from the Mac are there.

## Not now

Offering the new arenas, moving the small ones to `data/test-arenas`, the default arena, zoom and settings, bots and fog at the new size, the models (all large-switch). Any change to a layout.

## Review focus

- An arena without a model must not be reachable: not by the select, not by an address, not in a room.
- A wrong list (unknown id, double id, empty) must fail at load with its name, not in a match.

## Global constraints

- The layouts are Thomas's approved ones. Take commit 4b493e8 of `origin/mac/larger-arenas-models` with `git cherry-pick`, and don't edit the three files. The branch on the Mac has the same bytes, so its models fit later without a conflict.
- No recorded match and no checksum changes.
- Tests with Vite run in the checkout `/home/claude/github/claudeline-champions-larger-arenas` with `CLAUDELINE_PORT=5611`, and heavy runs through `flock /tmp/claude-1001/s/943057916211/scratchpad/heavy.lock`.
- The new menus are built in another session. Leave `select-dom.ts`, `result-dom.ts`, `menu-dom.ts` and `lobby-dom.ts` alone, and keep the change in `main.ts` to the lines that build `arenas`.

### Task 1: The layouts and the arena rules

**Files:** `data/arenas/{quarry,lockworks,meridian}.json`, `data/orbs.json` (cherry-pick); `tools/blender/test_arena_principles.py`, `test_export_determinism.py`, `test_validate_glb.py`, `test_arena_models.py` where they name the arenas; `tools/blender/README.md`; `docs/design/arenas.md`.

- [ ] Commit this plan, then cherry-pick 4b493e8.
- [ ] Failing first: `OPPOSING_SPAWNS = (30.0, 36.0)`. Then `ALLOWED_DEVIATIONS` lists "opposing spawns" for the three small arenas in the place the checks report it, with a comment that large-switch moves them out of this folder. The three new ones have no entry.
- [ ] The mutation tests of `PrincipleCheckTests` start from `lockworks` instead of `arena02`, so the base breaks no rule. Each still breaks exactly the rule it names. `test_arena02_layout_numbers` stays, and one like it pins the new ones: for `quarry`, `lockworks`, `meridian` in this order blocks 15, 16, 17, cover share 0.0546, 0.0527, 0.0510, farthest floor point from cover 7.52, 7.55, 7.93 m, walkable end circle 21.19, 28.26, 24.26 m2.
- [ ] A test compares the layouts with the table of the spec: size, ring 25.2 to 3 m at 10 per second, spawns, and for each arena the list of blocks in the order the spec gives (top to bottom, west before east, north before south). The realistic courts find blocks by their number, so the order is part of the contract.
- [ ] `test_export_determinism.py` and its neighbours accept a definition whose model is not there yet, for these three ids only, and still fail for a model without a definition or for a small arena without a model.
- [ ] `tools/blender/README.md`: the three commands. `arenas.md`: section 1 (42 x 28 m), 3 (30 to 36 m), 6 (59 to 118 m2 of 1,176 m2), 7 (25.2 m, and the corner at 25.24 m), 8 (three rows for the new arenas with their idea from the spec, and that the small ones are for tests from large-switch on), 9 (three orb points). Each changed number marked `(amended 2026-12-26, larger arenas)`.
- [ ] `npm run assets:validate` and `npm run assets:test` pass. Commit.

### Task 2: One list of offered arenas

**Files:** Create `data/arena-order.json` with `["arena01", "arena02", "arena03"]`. Modify `packages/sim/src/arena.ts` and `index.ts`, `packages/client/src/main.ts` (only where `arenas` is built), `packages/server/src/data.ts`, `tools/balance/inputs.ts`. Tests beside each. The sentences that say every file in `data/arenas` is offered: `docs/architecture/packages.md:21`, `assets.md:130`, `client.md:300`, `online.md:128`, `README.md:91`, and the balance tool's comment in `inputs.ts`.

**Interfaces:** Produces `offeredArenas(arenas: readonly ArenaDef[], order: unknown): ArenaDef[]` in `@claudeline/sim`.
- `order` is the parsed file: a list of ids. The result has those arenas in that order, and leaves out every other one.
- `undefined` means there is no such file: all arenas sorted by id, as today. Only data folders made by tests are like that.
- It throws `Invalid arena order: ...` with the id for an id with no arena, a double id, an entry that is no text, or an empty list.

- [ ] Failing tests in `packages/sim/test/arena.test.ts` for the order, the arenas left out, `undefined`, and each error with its text.
- [ ] Failing tests: `loadRoomData()` on the repository's data gives the listed arenas in the file's order; on a folder of its own with `arena-order.json` naming `bb` before `aa` the listings and the first arena of a new room follow it; an arena that is not listed is in neither `listings` nor `arenas`; a folder without the file works as today. `loadInputs` of the balance tool likewise.
- [ ] Failing client test: an address with `arena=quarry` starts the default arena, and the select gets three arenas.
- [ ] Implement. The server reads the file like `orbs.json`: missing is allowed, a broken one throws. Commit.

After task 2 run lint, typecheck, the unit tests and the asset checks once in the checkout, and stop. The review and the final `npm run check` follow.
