# Quarry Court at 42 x 28 m

Brief for rebuilding the accepted realistic court for `data/arenas/quarry.json`. The old court is 30 x 20 m.

**When:** after Thomas's playtest of the three layouts. A finished court freezes its layout.
**Source:** the scripts of the accepted **art pass**, which are not in this repository. File names and line numbers below are theirs. The delivery holds an older set of the same scripts from the first review: do not use that one. The right one built the court with SHA-256 `c7ddf7e82b9347d10ad09e453295105cbc41b23db20147798ab016aed436040f`. Nothing here has been built or run.

## What stays
The art direction: an open limestone practice court in late morning, cut stone in long rows outside. Warm masonry stops shots, cool slate stacks do not. The millstones, the materials and both texture atlases (2048 x 1536 and 2048 x 1024, `qc_core.py`). Astra on the art pass: "Accept" and "Use this version as the visual standard" (`Quarry-Astra-Art-Pass.md`).

## Layout
15 blocks, 6 of them new. "Old" is the block number in `data/test-arenas/arena01.json`, the layout the court was built for. Positions and sizes are in metres.

| New | Position | Size, height | Old court made it | Old | Old size, height |
| ---: | --- | --- | --- | ---: | --- |
| 0 | (0, 0) | r 1.5, 2 | big millstone | 0 | r 1.5, 2 |
| 1 | (-13, 0) | 1 x 4, 2 | masonry wall | 1 | 1 x 3, 1.5 |
| 2 | (13, 0) | 1 x 4, 2 | masonry wall | 2 | 1 x 3, 1.5 |
| 3 | (0, 10) | 5 x 1, 2 | masonry wall | 7 | 4 x 1, 1.5 |
| 4 | (0, -10) | 5 x 1, 2 | masonry wall | 8 | 4 x 1, 1.5 |
| 5 | (-14.5, 8.5) | r 1.2, 2 | new block | | |
| 6 | (14.5, 8.5) | r 1.2, 2 | new block | | |
| 7 | (-14.5, -8.5) | r 1.2, 2 | new block | | |
| 8 | (14.5, -8.5) | r 1.2, 2 | new block | | |
| 9 | (-7, -7) | r 1.2, 2 | small millstone | 5 | r 1, 1.5 |
| 10 | (7, -7) | r 1.2, 2 | small millstone | 6 | r 1, 1.5 |
| 11 | (-6.5, 2.5) | r 0.8, 2 | new block | | |
| 12 | (6.5, 2.5) | r 0.8, 2 | new block | | |
| 13 | (-8, 7) | 4 x 1, 0.6 | slate stack | 3 | 3 x 1, 0.6 |
| 14 | (8, 7) | 4 x 1, 0.6 | slate stack | 4 | 3 x 1, 0.6 |

## What must change
- **Small millstones (blocks 5 to 12).** Millstones above r 1.2 use the large texture (`qc_browser.py:492`). The small one shows 2.09 m (`qc_core.py:175`) and is laid on by real size (`qc_browser.py:374-377`). A stone of r 1.2 is 2.4 m across, so its top would read into the neighbouring pictures of the atlas. Blocks 5 to 10 need the large texture or a scaled one.
- **Taller blocks.** Walls and small millstones go from 1.5 to 2.0 m. The number of courses is fixed (`qc_browser.py:274-300`), so wall courses grow by 43% and the drum of a small millstone by about half. Judge it by eye, or add a course.
- **Slate stacks** stay three per block (`qc_browser.py:448`): each goes from 0.96 to 1.29 m wide. The bearers under them sit at fixed offsets (`qc_browser.py:455`).
- **Floor.** 15 rows of fixed number, stretched to the depth (`qc_core.py:225-226`): 18 m becomes 26 m, so each row gets 44% deeper. Add rows.
- **Floor shading.** One picture of 1024 x 682 (`build_browser.py:160`): 34 pixels per metre become 24. Do not make it larger, the textures are already at 63.6 of 64 MiB.
- **Backdrop.** The ground steps are measured from the wall and move by themselves (`qc_scenery.py:18-21`). The block rows, the south kerb and the spoil heaps are not: they have fixed ends (`qc_scenery.py:199-213`). The wall moves 6 m out at the sides and 4 m at the top and bottom, so the kerb (x -14.6 to 15.4) ends short of it and the north row (-23.5 to 24) barely passes it. Extend them, and check the far steps fill the picture.
- **Fixed in the old size or name:** `build_master.py:24` (nine blocks), `:88` (30 x 20), `:103` (wall cores), `:155` (camera fit); `build_browser.py:187,195`; `qc_core.py:10-11` and `finalize_glb.py:13,32,112` (the name `arena01`); `validate_quarry.py:11-12`, `:186` (centre line), `:192`; `check_sightlines.py:28,32,34,38-39,44,66-71,80,83` (the points it tests on walls and floor, the camera and the players); `layout_proof.py:38,54-55`; `package.py:10-11`. The browser scripts name no arena, so they get the game's first one, and `verify_loading.mjs:6` names `arena01`. The key routes in `capture.mjs:10-14` are timed for the old court. **This list is not complete.** Search the scripts for the old id and for 30, 20, 15 and 10.

## Limits
Targets until the first court is rebuilt and measured on the Mac. Whether they are right is still an open question to Astra.

| | Accepted court | Its validator allows | Target |
| --- | ---: | ---: | ---: |
| Triangles | 108,266 | 120,000 | 150,000 |
| File | 8,000,460 bytes | 8 MiB | 10 MiB |
| Draw calls (primitives) | 26 | 36 | 44 |
| Textures, decoded | 63.6 MiB | 64 MiB | 64 MiB |

The larger-arenas design estimates about 170,000 triangles and 10.3 MB if today's detail simply repeats.

## What a finished court freezes
The order and size of every block, the spawns, the orb point, the end circle and the centre line. A later change to any of them means building the court again. The block number seeds the look of each block, so even a new order changes the picture.

## How it is checked
- On the Mac, `./arena_src/rebuild.sh all` (Blender 5.2). It ends with `validate_quarry.py`, after the changes above.
- First copy the new layout and orb point into the pilot's `reference/data`. The validator compares node origins with the simple model (`validate_quarry.py:123`), so give it `assets/models/arenas/quarry.glb`.
- `check_sightlines.py` and `see_through.py` at every zoom and at 4:3, 16:9, 21:9 and 32:9: nothing outside the court hides a champion, no hole shows.
- Screenshots at the widest zoom at 16:9 and 21:9: the backdrop fills the picture.
- In the game, on the Mac: frame times and load time, then Astra's review of the court. The game cannot load a textured arena yet; that belongs to the design `realistic-arenas` (branch `design/realistic-arenas`, approved on 2026-12-24; its later changes, marked "New", are not yet).
