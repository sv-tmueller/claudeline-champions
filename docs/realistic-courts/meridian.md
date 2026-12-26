# The Meridian at 42 x 28 m

Brief for rebuilding the accepted realistic court for `data/arenas/meridian.json`. The old court is 30 x 20 m.

**When:** after Thomas's playtest of the three layouts. A finished court freezes its layout.
**Source:** the accepted pilot's scripts, which are not in this repository. File names and line numbers below are theirs. They built the court with SHA-256 `2872a1c662e420846ec5b81d974b162a71cbd9116f4eccb60ae34c988431c500`. Nothing here has been built or run.

## What stays
The art direction: a high observatory terrace just before dusk, a single central spine, barrels and optics cases that are clearly shootable over. The dome, the armillary, the mountain, the materials and both texture atlases (2048 x 1152 each, `mr_core.py`). Astra: "accept" (`Meridian-Astra-Review.md`).

## Layout
17 blocks, 4 of them new. "Old" is the block number in `data/test-arenas/arena03.json`, the layout the court was built for. Positions and sizes are in metres.

| New | Position | Size, height | Old court made it | Old | Old size, height |
| ---: | --- | --- | --- | ---: | --- |
| 0 | (0, 0) | 1 x 4, 2 | spine | 0 | 1 x 4, 2 |
| 1 | (-16.5, 7.5) | r 1.2, 2 | new block | | |
| 2 | (16.5, 7.5) | r 1.2, 2 | new block | | |
| 3 | (-16.5, -7.5) | r 1.2, 2 | new block | | |
| 4 | (16.5, -7.5) | r 1.2, 2 | new block | | |
| 5 | (-8.5, 8.5) | r 1, 2 | corner drum | 4 | r 1, 2 |
| 6 | (8.5, 8.5) | r 1, 2 | corner drum | 3 | r 1, 2 |
| 7 | (-8.5, -8.5) | r 1, 2 | corner drum | 6 | r 1, 2 |
| 8 | (8.5, -8.5) | r 1, 2 | corner drum | 5 | r 1, 2 |
| 9 | (0, 10.5) | r 1, 2 | drum with a slit | 1 | r 0.75, 2 |
| 10 | (0, -10.5) | r 1, 2 | drum with a slit | 2 | r 0.75, 2 |
| 11 | (-6, 5.5) | 3.5 x 1, 0.6 | optics case | 8 | 3 x 1, 0.6 |
| 12 | (6, 5.5) | 3.5 x 1, 0.6 | optics case | 7 | 3 x 1, 0.6 |
| 13 | (-6, -5.5) | 3.5 x 1, 0.6 | optics case | 10 | 3 x 1, 0.6 |
| 14 | (6, -5.5) | 3.5 x 1, 0.6 | optics case | 9 | 3 x 1, 0.6 |
| 15 | (-5.5, 0) | r 0.9, 0.6 | barrel | 12 | r 0.75, 0.6 |
| 16 | (5.5, 0) | r 0.9, 0.6 | barrel | 11 | r 0.75, 0.6 |

## What must change
- **The two drums with a slit (blocks 9 and 10).** The form is chosen for pillars under r 0.9 (`mr_browser.py:712`). These grow from r 0.75 to 1.0 and would become plain corner drums. Raise the limit for them, and scale the top: its texture is 1.5 m across (`mr_browser.py:586`), the drum 2 m.
- **The barrels** grow from r 0.75 to 0.9. The lid's texture is 1.40 m across (`mr_browser.py:697`) and laid on by real size; the new lid is about 1.63 m. Scale it.
- **Cases and barrels are numbered by block**, `k - 7` and `k - 11` (`mr_browser.py:710-711`). The block numbers go up by 4. No case would be turned any more (`turn = k in (1, 2)`, `:644`), and the barrels change their look. The new file also lists west before east, the old one east before west. For the accepted look turn blocks 11 (north-west) and 14 (south-east): pass `k - 11` and set `turn = k in (0, 3)`. For the barrels pass `16 - k`.
- **Optics cases** go from 3 to 3.5 m. Their skids stay at x -1.14, 0 and 1.14 (`mr_browser.py:646`).
- **Floor.** Ten courses on each side of the meridian, stretched to the width (`mr_core.py:231-232`): 28 m becomes 40 m, so each gets 43% wider. Add courses.
- **Floor shading.** One picture of 768 x 512 (`build_browser.py:162`): 26 pixels per metre become 18.
- **Backdrop.** The ridges are measured from the wall and follow (`mr_scenery.py:115`). The terrace does not: the galleries (`:16-17`), their posts and instruments (`:226-230`) and the dome (`:293`) are at fixed positions, and the first gallery, the instruments at x 16.95 and part of the dome would stand inside the new court. Move them 6 m out at the sides and 4 m at the top and bottom, then check the widest zoom, also at 21:9.
- **Fixed in the old size or name:** `build_master.py:176` (the joint filling under the floor, 30.3 x 20.3), `:179` (wall cores), `:213` (camera fit); `build_browser.py:189,197`; `mr_core.py:10-11` and `finalize_glb.py:13,32,112` (the name `arena03`); `validate_meridian.py:11-12`, `:186` (centre line), `:192`; `check_sightlines.py:28,32,34,38-39,44,66-71,80,83` (the points it tests on walls and floor, the camera and the players); `check_wall_feet.py:12`; `layout_proof.py:38,54-55`; `package.py:13`. The browser scripts open the match by the old id: `capture.mjs`, `motion.mjs`, `measure_frames.mjs`, `find_ring.mjs`, `see_through.mjs`, `see_through_wide.mjs` and `verify_loading.mjs:6,42,48`, which also waits for `arena03`. The key routes in `capture.mjs:14-18` are timed for the old court. **This list is not complete.** Search the scripts for the old id and for 30, 20, 15 and 10.

## Limits
Targets until the first court is rebuilt and measured on the Mac. Whether they are right is still an open question to Astra.

| | Accepted court | Its validator allows | Target |
| --- | ---: | ---: | ---: |
| Triangles | 115,542 | 120,000 | 150,000 |
| File | 8,184,028 bytes | 8 MiB | 10 MiB |
| Draw calls (primitives) | 30 | 36 | 44 |
| Textures, decoded | 56.0 MiB | 64 MiB | 64 MiB |

The larger-arenas design estimates about 169,000 triangles and 10.4 MB if today's detail simply repeats.

## What a finished court freezes
The order and size of every block, the spawns, the orb point, the end circle and the centre line. A later change to any of them means building the court again. The block number seeds the look of each block, so even a new order changes the picture.

## How it is checked
- On the Mac, `./arena_src/rebuild.sh all` (Blender 5.2). It ends with `validate_meridian.py`, after the changes above.
- First copy the new layout and orb point into the pilot's `reference/data`. The validator compares node origins with the simple model (`validate_meridian.py:123`), so give it `assets/models/arenas/meridian.glb`.
- `check_sightlines.py` and `see_through.py` at every zoom and at 4:3, 16:9, 21:9 and 32:9: nothing outside the court hides a champion, no hole shows.
- Screenshots at the widest zoom at 16:9 and 21:9: the backdrop fills the picture.
- In the game, on the Mac: frame times and load time, then Astra's review of the court. The game cannot load a textured arena yet; that belongs to the design `realistic-arenas` (branch `design/realistic-arenas`, approved on 2026-12-24; its later changes, marked "New", are not yet).
