# The Lockworks at 42 x 28 m

Brief for rebuilding the accepted realistic court for `data/arenas/lockworks.json`. The old court is 30 x 20 m.

**When:** after Thomas's playtest of the three layouts. A finished court freezes its layout.
**Source:** the accepted pilot's scripts, which are not in this repository. File names and line numbers below are theirs. They built the court with SHA-256 `f70f580e31cd536300f7817c72503ef9333fbf0ecf493726941f30995b9a0873`. Nothing here has been built or run.

## What stays
The art direction: a cool canal platform above quiet water. Lock gates and capstans stop shots, blue freight cases do not. The quay, the moored barge, the materials and both texture atlases (2048 x 1280 and 2048 x 1024, `lw_core.py`). Astra: "Accept" (`Lockworks-Astra-Review.md`).

## Layout
16 blocks, 4 of them new. "Old" is the block number in `data/test-arenas/arena02.json`, the layout the court was built for. Positions and sizes are in metres.

| New | Position | Size, height | Old court made it | Old | Old size, height |
| ---: | --- | --- | --- | ---: | --- |
| 0 | (-7, 0) | 1 x 5.5, 2 | lock gate | 0 | 1 x 4, 2 |
| 1 | (7, 0) | 1 x 5.5, 2 | lock gate | 1 | 1 x 4, 2 |
| 2 | (-16.5, 7.5) | r 1.2, 2 | new block | | |
| 3 | (16.5, 7.5) | r 1.2, 2 | new block | | |
| 4 | (-16.5, -7.5) | r 1.2, 2 | new block | | |
| 5 | (16.5, -7.5) | r 1.2, 2 | new block | | |
| 6 | (-9, 8.5) | r 1, 2 | capstan | 2 | r 1, 2 |
| 7 | (9, 8.5) | r 1, 2 | capstan | 3 | r 1, 2 |
| 8 | (-9, -8.5) | r 1, 2 | capstan | 4 | r 1, 2 |
| 9 | (9, -8.5) | r 1, 2 | capstan | 5 | r 1, 2 |
| 10 | (0, 10.5) | r 1, 2 | capstan | 6 | r 0.75, 2 |
| 11 | (0, -10.5) | r 1, 2 | capstan | 7 | r 0.75, 2 |
| 12 | (-4, 5.5) | 3.5 x 1, 0.6 | freight cases | 8 | 3 x 1, 0.6 |
| 13 | (4, 5.5) | 3.5 x 1, 0.6 | freight cases | 9 | 3 x 1, 0.6 |
| 14 | (-4, -5.5) | 3.5 x 1, 0.6 | freight cases | 10 | 3 x 1, 0.6 |
| 15 | (4, -5.5) | 3.5 x 1, 0.6 | freight cases | 11 | 3 x 1, 0.6 |

## What must change
- **The two gates.** The gate is built for a wall of 4 m: the iron shoe runs from -2 to 2 (`lw_browser.py:429`), the dark core to 1.90 (`:433`), the end posts stand at 1.956 (`:444`) with their iron straps at 1.954 (`:468`) and the planks end inside them (`:447`). Blocks 0 and 1 are 5.5 m long. Unchanged, 0.75 m of each end would be empty, and the footprint check would fail.
- **Capstans.** Ten instead of six, four of them r 1.2. They follow the radius (`lw_browser.py:585`), and r 1.2 gets the large form. The ten alone are about 68,000 triangles (larger-arenas design): the first place to save.
- **Freight cases** are three per block (`lw_browser.py:684`): each goes from 0.97 to 1.14 m wide. They are numbered by block, `k - 8` (`:728`). The block numbers go up by 4, so the slightly crooked lids, listed by number (`:702`), are lost unless that becomes `k - 12`.
- **Floor.** 14 rows (`lw_core.py:216-217`): 18 m becomes 26 m, so each row gets 44% deeper. Add rows.
- **Floor shading.** One picture of 768 x 512 (`build_browser.py:162`): 26 pixels per metre become 18.
- **Backdrop.** All of it is at fixed positions (`lw_scenery.py:15-19`). Move it 6 m out at the sides and 4 m at the top and bottom: the near ledge (x 17) and the far banks (x 21.3) would otherwise lie inside the new court or its wall (to 21.5). The barge (y 14.86, `:442`) and the spare gate (x -24.4, `:507`) move too. Then check the widest zoom, also at 21:9.
- **Fixed in the old size or name:** `build_master.py:153` (the joint filling under the floor, 30.3 x 20.3), `:156` (wall cores), `:189` (camera fit); `build_browser.py:189,197`; `lw_core.py:10-11` and `finalize_glb.py:13,32,112` (the name `arena02`); `validate_lockworks.py:11-12`, `:186` (centre line), `:192`; `check_sightlines.py:28,32,34,38-39,44,66-71,80,83` (the points it tests on walls and floor, the camera and the players); `check_wall_feet.py:12`; `layout_proof.py:38,54-55`; `package.py:10`. The browser scripts open the match by the old id: `capture.mjs`, `motion.mjs`, `measure_frames.mjs`, `find_ring.mjs`, `see_through.mjs`, `see_through_wide.mjs`, `probe_routes.mjs` and `verify_loading.mjs:6,42,48`, which also waits for `arena02`. The key routes in `capture.mjs:14-18` are timed for the old court. **This list is not complete.** Search the scripts for the old id and for 30, 20, 15 and 10.

## Limits
Targets until the first court is rebuilt and measured on the Mac. Whether they are right is still an open question to Astra.

| | Accepted court | Its validator allows | Target |
| --- | ---: | ---: | ---: |
| Triangles | 109,546 | 120,000 | 150,000 |
| File | 7,478,108 bytes | 8 MiB | 10 MiB |
| Draw calls (primitives) | 22 | 36 | 44 |
| Textures, decoded | 56.0 MiB | 64 MiB | 64 MiB |

The larger-arenas design estimates about 167,000 triangles and 9.4 MB if today's detail simply repeats.

## What a finished court freezes
The order and size of every block, the spawns, the orb point, the end circle and the centre line. A later change to any of them means building the court again. The block number seeds the look of each block, so even a new order changes the picture.

## How it is checked
- On the Mac, `./arena_src/rebuild.sh all` (Blender 5.2). It ends with `validate_lockworks.py`, after the changes above.
- First copy the new layout and orb point into the pilot's `reference/data`. The validator compares node origins with the simple model (`validate_lockworks.py:123`), so give it `assets/models/arenas/lockworks.glb`.
- `check_sightlines.py` and `see_through.py` at every zoom and at 4:3, 16:9, 21:9 and 32:9: nothing outside the court hides a champion, no hole shows.
- Screenshots at the widest zoom at 16:9 and 21:9: the backdrop fills the picture.
- In the game, on the Mac: frame times and load time, then Astra's review of the court. The game cannot load a textured arena yet; that belongs to the design `realistic-arenas` (branch `design/realistic-arenas`, approved on 2026-12-24; its later changes, marked "New", are not yet).
