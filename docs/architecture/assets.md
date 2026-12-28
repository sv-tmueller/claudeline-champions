# Asset pipeline

`tools/blender`. Source: spec sections 8 and 8.1.

## Blender scripts

- Blender runs locally in background mode: `tools/blender/run.sh <script.py> -- <args>`
  locates Blender at `$BLENDER` or `/Applications/Blender.app/Contents/MacOS/Blender`.
- `gen_arena.py --arena data/arenas/<id>.json --out assets/models/arenas/<id>.glb`
  (`data/test-arenas/<id>.json` for a small arena)
  builds floor, boundary walls and every obstacle from the arena definition.
- `gen_champion.py --champion <id> --out assets/models/champions/<id>.glb`
  builds a low-poly rigged humanoid with the six clips the spec names (`Idle`,
  `Run`, `Attack`, `Cast`, `Hit`, `Death`), each keying only the channels it
  moves.
- `preview.py --out <dir> [--champion <id> | --arena <id>]` renders committed
  glbs to PNGs in `--out` for local eyeballing: two arena views and a champion
  rest view plus one strip per clip keyed at every key. `--out` is never under
  `assets/`, the renders are local-only, not deterministic and not run in CI.
- `validate_glb.py` uses only the Python standard library: checks the glb
  magic and chunk layout, that required node names are present, and a
  champion's rig and clips. It also checks the arena JSON that an arena model
  is built from (see [Validator](#validator)). CI runs it on committed assets
  so Blender itself is never needed in CI.
- Generated `.glb` files are committed. Regenerating is a local step.

## Node naming

Arena nodes: `Floor`, `Wall_N`, `Wall_S`, `Wall_E`, `Wall_W`,
`Obstacle_<index>` matching the obstacle's index in the JSON.

## Asset contracts

These go beyond the spec. They are what the client and the sim can rely on.
The commands and file list are in `tools/blender/README.md`.

### Coordinates and origins

- Blender XY is sim XY, and Z is up. The exporter writes Blender `(x, y, z)`
  as glTF `(x, z, -y)`, which is the client mapping `(x, 0, -y)` on the
  ground. The scripts do no axis conversion.
- The floor and the walls keep their origin at the arena centre.
- Obstacles and the champion have their origin at their base. An obstacle sits
  at location `(x, y, 0)` and its geometry runs from local z = 0 up to its
  height. The champion has its origin at the feet.
- Watch the names in the arena schema. A rect's `h` is its extent along Y, and
  `height` is its extent along Z. `size.height` is the extent along Y too, not
  vertical.

### Arena model

- `Floor` covers exactly `size.width` by `size.height`, 0.2 m thick, with its
  slab top at z = 0. It is a floor-coloured field inside a 1 m trim border,
  cut as a 3 by 3 grid of boxes that share whole edges. The cuts are at
  x = -15, -14, 14, 15 and y = -10, -9, 9, 10 for the small arenas, and at
  x = -21, -20, 20, 21 and y = -14, -13, 13, 14 for the large ones. The centre
  cell is `floor` and the other eight are `trim`.
- One trim disc marks each spawn, teamA then teamB in JSON order. It is part
  of the `Floor` mesh, not a node: 0.6 m in radius, 32 segments, standing
  0.01 m above the slab top and wholly on the field (the generator asserts
  it). The client draws its overlay at 0.02 m, area views at 0.03 m and
  impact rings at 0.04 m, so every one of them stays above a disc.
- Three trim inlays also sit inside the `Floor` mesh, so the floor tells
  players where the fight ends and where the orb is:
  - The end circle marks where sudden death ends: an annulus 0.1 m wide
    centred on `ring.endRadius` (inner `endRadius - 0.05`, outer
    `endRadius + 0.05`), 32 segments, from z = 0 to 0.01. It is hand wound
    from explicit vertices, because `add_solid`'s centroid test would point
    the inner wall outwards.
  - The centre line runs along the mirror axis, x = 0, wall to wall (the
    walls' inner faces at y = `+-size.height / 2`), 0.1 m wide, its top at
    0.008 m.
  - The orb mark is a filled disc of 0.3 m radius, 32 segments, at the
    arena's point in `data/orbs.json`, from z = 0 to 0.01. An arena with no
    row there gets no mark. The client's orb ring is drawn at 0.05 m, above
    it.
  - The heights are stacked on purpose. The ring and the mark stand at 0.01
    m, like the discs, and the line at 0.008 m, under both, so the line's top
    face is never coplanar with theirs where it crosses the ring (y ~ 3 in
    every arena) or the mark (every orb point is on x = 0). Nothing is above
    0.01 m, so the 0.03 m area discs, the 0.04 m impact rings and the 0.05 m
    orb ring all stay above the inlays. The generator asserts that the ring
    and the mark fit on the field, and that the mark clears the ring's inner
    edge, so the two equal-height inlays can never meet.
- The walls are 0.5 m thick and 1.0 m high. They sit outside the playable
  area, with their inner faces on the edge of the rectangle (x = +-15 and
  y = +-10 for arena 1). Each wall is a `wall` box up to 0.9 m and a `trim`
  cap from 0.9 m to 1.0 m with the same footprint, in the same mesh. The
  cap's two long top edges are chamfered by 0.05 m and its ends are square,
  so the wall is still 1.0 m high.
- `Wall_N` is at +y and `Wall_E` is at +x. `Wall_N` and `Wall_S` are longer by
  two wall thicknesses (31 m for arena 1) so the corners close.
- Obstacle models use a different flat material for blocking and non-blocking
  obstacles, so a viewer can see which obstacles stop projectiles. Each reads
  as a silhouette from the top-down camera, one profile per kind (issue
  #237), all built from explicit vertices as stacked convex bands, so every
  vertex stays inside the footprint prism and nothing stands above `height`:
  - a blocking rect is a wall segment, mirroring the walls: a full-footprint
    base course to `BASE_COURSE = 0.15`, a body inset by
    `OBSTACLE_INSET = 0.1` to `height - TOP_COURSE`, and a cap back out to
    the full footprint from `TOP_COURSE = 0.15` below the top;
  - a blocking circle is a column: a full-radius base ring to
    `BASE_RING_HEIGHT = 0.15`, a shaft at `r - OBSTACLE_INSET`, and a
    full-radius capital from `CAPITAL_HEIGHT = 0.15` below the top;
  - a non-blocking rect is a crate: a body to `height - GROOVE_DEPTH`, then
    slats reaching `height`, spanning the short axis fully and separated by
    `GROOVE_WIDTH = 0.06` gaps whose floors are `GROOVE_DEPTH = 0.05` below
    the top;
  - a non-blocking circle is a barrel: alternating hoop bands at `r`
    (`HOOP_HEIGHT = 0.06`) and body bands at `r - HOOP_INSET = 0.05`, ending
    at `height`.

  The footprint, the height and the origin are unchanged. The generator
  asserts that every inset leaves a positive shaft radius or slat width, so
  an obstacle smaller than the committed minimum fails loudly. `arena03` ships
  two non-blocking circles, the barrels at (5, 0) and (-5, 0), so the fourth
  profile the schema allows is live in committed data; the dispatch is keyed
  by `(type, blocksProjectiles)` and needed no generator edit.
- The node set does not change: the discs, the inlays and the caps are
  geometry inside the existing meshes with the `trim` material, so
  `validate_glb.py` and [Node naming](#node-naming) stay as they are.
  `test_arena_models.py` checks the discs against the JSON spawns, the
  inlays against the JSON ring radius and the orb table, the four obstacle
  profiles and the caps from the vertex data.
- Five flat materials: `floor`, `trim`, `wall`, `blocking` and `open`.
- The visuals come from the same JSON as the collision.
- Every arena has a case in `test_export_determinism.py`, and
  `ArenaCoverageTests` fails if an arena glb, an arena definition or a case is
  missing. A definition is in `data/arenas` or `data/test-arenas`, never both. The walls sit at
  half of `size`: x = +-15 and y = +-10 in the small arenas, x = +-21 and
  y = +-14 in the large ones. No arena after `arena01` needed a generator
  change: `gen_arena.py` is driven by the JSON.
- The client offers the arenas `data/arena-order.json` lists, in its order:
  `quarry` (the default), `lockworks` and `meridian`. `?arena=<id>` picks one
  and so its model (`lockworks.glb` for `lockworks`), and the champion screen
  links to each. The small arenas of `data/test-arenas` are listed nowhere;
  the dev server opens one by its address, and `arena01` is the sandbox's.
- `test_arena_principles.py` checks every arena definition of `data/arenas`
  against the [arena principles](../design/arenas.md), and none may break one.
  The small arenas of `data/test-arenas` are not checked: they break the spawn
  distance of the larger size, and `arena01` two more rules.

### Champion model

- The node name is `Champion`. The validator requires it in every file under
  `champions/`.
- The champion faces +X in both Blender and glTF. The client sets
  `rotation.y = aimAngle` directly, so the front must stay on +X.
- The origin is at the feet. The footprint stays inside a 0.5 m radius and the
  model is about 1.7 m tall.
- Flat colours only. Every champion model is rigged and has six clips, which
  the client plays through its own sampler ([client](client.md#animation)).
- Each of the nine roster ids has `champions/<id>.glb` with the placeholder's
  nodes, origin, facing, body geometry, rig, clips and accent. They differ only
  in body colour, one cue and one head piece that stay below 1.9 m, Durnhal's,
  Wrenna's and the head pieces in parts on more than one bone. The client
  registers and loads all nine (batch #177, package C, then #212 for Durnhal,
  #281 for Wrenna and #307 for Ysmeer). Ysmeer's `champions/ysmeer.glb` (#273)
  has the same parts, with a night blue body, a star crown and two star motes; it
  loads with her select entry (#307), and `scene-ysmeer.png` is the one in-game
  look at it.
  `placeholder.glb` stays the generic model and has the same rig and clips, so
  every champion id has them. The ids, colours, cues and head pieces are in
  [`tools/blender/README.md`](../../tools/blender/README.md).
- The scene lists one node, `Rig`. Its children are `Hips` and the skinned mesh
  `Champion`, and neither `Rig` nor `Champion` has a translation, rotation or
  scale. The rest pose is the static geometry, so the bind pose matches the
  model drawn before the rig existed. A model with no clip playing shows its
  bind pose: scale 1, facing +X, origin at the feet.
- Every part is rigid: each vertex has weight 1.0 on one bone.
- The client clones each model with SkeletonUtils' `clone`. `Object3D.clone`
  shares the source skeleton, so every view of a rigged model would draw at the
  arena origin.

### Rig

One rig for all ten models, in Blender coordinates (Z up). Every bone has
roll 0 and is not connected to its parent. L is +Y, the champion's left when
it faces +X. The validator checks the names and the parents.

| Bone | Parent | Head | Tail | Carries (rigid, weight 1.0) |
|------|--------|------|------|-----------------------------|
| `Hips` | node `Rig` | (0, 0, 0.80) | (0, 0, 0.90) | nothing; the root that moves the whole body |
| `Spine` | `Hips` | (0, 0, 0.90) | (0, 0, 1.70) | torso, head, chest plate, visor, every champion's head piece, Hargrim's shoulder blocks, Lumeth's halo, Ondrel's reed bundle, Brimwick's fuse cap, Wrenna's quiver, Ysmeer's star motes |
| `Arm_L` | `Spine` | (0, 0.34, 1.40) | (0, 0.34, 0.80) | the left arm box, Durnhal's shield, Wrenna's bow |
| `Arm_R` | `Spine` | (0, -0.34, 1.40) | (0, -0.34, 0.80) | the right arm box, Quillon's staff, Skerrow's blade, Durnhal's hammer |
| `Leg_L` | `Hips` | (0, 0.12, 0.80) | (0, 0.12, 0.00) | the left leg box |
| `Leg_R` | `Hips` | (0, -0.12, 0.80) | (0, -0.12, 0.00) | the right leg box |

### Clips

The scene rate is 30 fps. Every clip keys only the channels in its Channels
column, at each listed frame, all with LINEAR interpolation. The exporter
writes only the channels an action keys, so an unkeyed channel is absent from
the glb, and `key_clip` asserts that such a channel is at rest at every key. The
client's sampler gives an unkeyed bone its rest pose, as three's mixer does, so
played alone `Attack`, `Cast` and `Hit` show the legs and `Hips` at rest. The
last key of a looping clip equals its first. The pose values are constants in
`gen_champion.py`, with nothing random and nothing time-based. No pose puts a
model above 1.90 m or any vertex below the floor (by more than 0.1 mm), at a key
or between keys.

The floor holds between keys by two rules. The client's interpolation lerps
`Hips` and slerps each turn, and a rigid 0.8 m leg with a 0.09 m half width
lifts its lowest corner by 0.8 (1 - cos a) - 0.09 sin |a| at leg angle a. That
lift is convex in a, so a foot planted at both ends of a key interval sinks in
between, by about 0.1 a^2 (a in radians, 0.037 m for a 35 degree turn).

- R1: no key interval has a foot planted at both ends while its leg turns.
- R2: leaving or entering a planted key, `Hips` rises at least as fast as the
  foot's corner sinks. For a vertical leg that is 0.09 m per radian.

The rig has no knee bone: one would cost about 4 KB per model even keyed
sparsely. The validator checks the names, the key counts, the length and each
clip's exact channel set, and that each channel's output is a FLOAT accessor
(VEC4 for a rotation, VEC3 for a translation) with one element per key. The
contract tests read the shared key times from the BIN and compare them with the
Keys column, check the posed top and floor at every key, check that `Idle` and
`Run` end on the pose they start with (within 1e-6), and sample 20 steps in
each key interval (slerp for rotations, lerp for translations) against the same
floor and top.

| Clip | Frames | Seconds | Keys | Channels | Plays |
|------|--------|---------|------|----------|-------|
| `Idle` | 60 | 2.000 | 0, 30, 60 | `Spine, Arm_L, Arm_R, Hips translation` | loops |
| `Run` | 20 | 0.667 | 0, 3, 5, 7, 10, 13, 15, 17, 20 | `Spine, Arm_L, Arm_R, Leg_L, Leg_R, Hips translation` | loops |
| `Attack` | 12 | 0.400 | 0, 2, 4, 12 | `Spine, Arm_L, Arm_R` | once, from rest back to rest |
| `Cast` | 15 | 0.500 | 0, 5, 9, 15 | `Spine, Arm_L, Arm_R` | once, from rest back to rest |
| `Hit` | 9 | 0.300 | 0, 2, 9 | `Spine, Arm_L, Arm_R` | once, from rest back to rest |
| `Death` | 30 | 1.000 | 0, 10, 20, 30 | `Hips, Hips translation, Spine, Arm_L, Arm_R` | once, holds the last frame |

In the Channels column a bare bone name means that bone's rotation.

- `Run` is the movement clip. Its nine keys alternate the planted passing key
  (legs and arms at 0, `Hips` at rest) with a lift-off key (legs 13 degrees,
  `Hips` +0.022 m, the feet 22 mm up) and a split (legs 35 degrees,
  `Hips` +0.035 m, the flight phase with the feet 0.128 m up), in the order
  split, lift-off, pass, lift-off, split, lift-off, pass, lift-off, split with
  the legs mirrored in the second half. Only the passing keys are planted, so
  R1 holds, and `Hips` rises 0.022 m over 13 degrees (0.097 m per radian) after
  a passing key, so R2 holds. The top is at most 1.874 m, under the health bar
  at 1.97 m. At 5.5 m/s a step covers 1.83 m of ground against about 0.92 m of
  foot travel, so the feet slide unless the client scales the clip.
- `Attack` is built for the first slot's cast. The strike at 0.133 s falls
  between the 0.1 s and 0.15 s windups of the first slot, and the clip ends
  inside the shortest cooldown of that slot (0.4 s). The staff lies horizontal
  at the strike. `Arm_R` turned past about 105 degrees from hanging lifts
  Quillon's staff over 1.90 m. `Cast` serves the other slots. `Hit` leans the
  spine back and throws the arms outward.
- `Death` jolts `Hips` up 0.035 m at key 10 (R2, 0.100 m per radian), sinks it
  at key 20 and lies on the floor at key 30 (the lowest vertex 0.6 mm up). The
  client holds the last frame.
- The cue and head-piece meshes ride the bones that move them: Hargrim's
  shoulder blocks, Lumeth's halo, Ondrel's reed bundle, Brimwick's fuse cap,
  Wrenna's quiver, Ysmeer's star motes and every champion's head piece on
  `Spine` (the `Attack` yaw, the `Hit` lean), Quillon's staff, Skerrow's blade
  and Durnhal's hammer on `Arm_R` (the `Attack` swing, the `Hit` lift) and
  Durnhal's shield and Wrenna's bow on `Arm_L` (the `Cast` raise). All clips are
  shared, with no per-champion poses.
- A head piece tops out at 1.85 m at rest, below the whole-model 1.90 m bound,
  because `Run` lifts `Hips` 0.035 m: a 1.85 m rest top is 1.885 m posed,
  under the 1.90 m clip limit with room for the `Hit` lean. The bound is per
  head-piece box, not a whole-model rule (Quillon's staff already reaches
  exactly 1.85 m at rest), and no head piece hides the accent visor (z 1.55 to
  1.61 m, x from 0.11 m). A head piece is one to three boxes on `Spine`, in the
  body colour, like a cue.

### Export

The exporter writes the keys as authored, not sampled at every frame, and only
the channels each clip keys, which keeps each file under 47 KiB (the largest,
Lumeth's two-box cowl, is 46.8 KiB). Every skin and
animation flag of the exporter that bears on the output is set by name in
`blender_common.export_glb(out, rigged=True)`, so a changed default in a later
Blender cannot move the bytes unseen. That includes
`export_optimize_animation_size`, which is off so the exporter never drops a
key it takes for a duplicate, and the other animation flags at their 5.2
defaults (frame step, the sampling fallback, negative frames, NLA, merge and
pointer options). Pinning them left the bytes unchanged. Arenas call it with
`rigged=False` and keep exactly the flags they had.

Blender's exporter falls back to baking a channel when its components differ
in key count, key times or interpolation, or when a bone has a constraint. The
key scheme avoids all of these, and the validator's key-count and LINEAR checks
catch a fallback. Blender 5 removed `action.fcurves`, and Python's
`keyframe_insert` ignores the new-keyframe interpolation preference (the factory
default is BEZIER, which exports as CUBICSPLINE), so `key_clip` sets each key
to LINEAR itself.

### Regenerating

Only Blender 5.2.1 LTS may regenerate the committed models (`Blender --version`
must print it). Regenerate each model into a scratch directory twice and `cmp`
both runs against the committed file. `test_export_determinism.py` does this
four times per model. Regenerate the arenas in place: `git status` must stay
clean for them. Every champion file must stay under 48 KiB, and the budget does
not move to make a model fit.

## Validator

`validate_glb.py` checks structure and content. Every glb fails if it has
`textures` or `images`, which enforces flat colours. An arena also fails if it
has `animations` or `skins`.

- The parent folder decides the rules. `arenas/<id>.glb` is checked against
  `data/arenas/<id>.json` or `data/test-arenas/<id>.json`. `champions/*.glb` needs the rig and the clips above:
  - the `Champion` node has a mesh and a skin, and there is exactly one skin
  - the joint names are exactly the six, once each, and every joint's parent
    matches the rig table (`Hips` hangs from the node `Rig`)
  - `inverseBindMatrices` is a FLOAT MAT4 accessor with one entry per joint
  - every `Champion` primitive has `JOINTS_0` and `WEIGHTS_0`
  - the animations are exactly the six clip names
  - channels target the joints only, with the path rotation or translation,
    and only `Hips` translates
  - each clip's channels are exactly the set in the Clips table, once each
  - every sampler of a clip shares one input accessor, so every channel has
    the same key times
  - every sampler is LINEAR, and the input accessor has the clip's key count,
    a minimum of 0 and a maximum of frames / 30 within 1e-4
- The two tables above and the validator's `RIG`, `CLIPS` and `CHANNELS`
  constants are checked against each other by a unit test, so they cannot
  drift.
- For an arena, each `Obstacle_i` translation must be `(x_i, 0, -y_i)` within
  1e-4, so the model cannot drift from the collision data.
- The validator also checks the arena JSON itself. It must match the shape in
  spec 8.1 key for key, with positive sizes, 2 to 3 spawns per team, obstacles
  and spawns inside the playable rectangle, no spawn touching an obstacle,
  `startRadius > endRadius > 0`, and exact mirror symmetry across `x = 0`.
- It exits 1 if any file fails, and also if it finds no glb at all.

## Realistic champion packages

A realistic champion is a textured export made outside this repo. It sits next
to the classic model and does not replace it. `validate_realistic.py` uses only
the Python standard library, and `npm run assets:validate` runs it as
`validate_realistic.py assets/realistic data/kits`.

### Layout

```
assets/realistic/<id>/<id>.glb    the model, self-contained
assets/realistic/<id>/<id>.json   its manifest
data/kits/<id>.json               the kit it is checked against
```

A package folder holds exactly those two files, and `assets/realistic` holds
only package folders. Anything else, a `.DS_Store` included, fails the check.

### Budgets

The GLB is at most 8 MiB, with at most 60,000 triangles, 64 joints and three
WebP images of at most 2048 by 2048. The only extension allowed is
`EXT_texture_webp`.

### What the validator proves

- The GLB is one skinned mesh with embedded buffers and images, inside the
  budgets.
- The manifest's `id`, `triangles` and `glb_bytes`, when present, match the kit
  and the file.
- The clips are the five loops, `Hit`, `Death` and the clips `actions` maps,
  in both the GLB and the manifest.
- `actions` names every kit slot and EX, and each clip's `fire` tick is that
  ability's `windupTicks`. A `land` tick belongs to a dash.
- Clip lengths, key ticks and animation values are consistent and finite, and
  only joints are animated.
- Every animation track is a joint's translation, rotation or scale with LINEAR
  interpolation (the glTF default when none is named). The client's sampler
  plays nothing else. Scale is for a prop that a clip hides, such as a thrown
  hammer: launch points and the hand constraint leave it out.
- The upper-body mask, launch anchors, attachment parents, grip pairs, hand
  target and left-hand free ticks are consistent with the skeleton and clips.
- A launch may name `midpoint_of`, two different joints: the shot then leaves
  from the point midway between them, and `anchor` still names one joint. The
  validator checks that both are joints, and that `string_free_ticks` (one range)
  and `hand_free_ticks` (ranges by hand) lie inside their clip. `Death` alone may
  end `string_free_ticks` one tick past itself: it holds its last pose and the
  hand never goes back.

It does not judge visual quality, whether the hands stay on the weapon between
keys, or how two clips look blended. Those need eyes on the game.

Two rules go beyond the asset queue's own checker, because the client needs
them. A clip with a `land` event also has `sections.landing`, which is
`[land, duration_ticks]`. A clip that lets the left hand go has
`left_hand_free_ticks`, equal to its left-hand entry in `hand_release_ranges`.
`grip_check` has one pair per hand that holds something, and a champion without
a held weapon leaves it out.

Hargrim's manifest predates this format. The validator converts a copy of it
(`normalise`) and leaves the file alone. A new package uses Quillon's format.

### Importing a package

Treat the delivered archive as untrusted. Never run a script from it. A
manifest that was generated there is checked, not trusted.

1. Compare the archive's SHA256 (`sha256sum <archive>`) with the one in its
   review.
2. List it without extracting (`unzip -l <archive>`).
3. Extract only the GLB and the manifest into a new empty directory outside the
   repo (`unzip <archive> <glb path> <manifest path> -d <dir>`).
4. Check the pair there. The validator takes a folder of packages, so put the
   two files in `<staging>/<id>/` and run
   `python3 -B tools/blender/validate_realistic.py <staging> data/kits`.
5. Copy the two files into `assets/realistic/<id>/`.
6. Compare the SHA256 of each copy with the reviewed values.
7. Run `npm run assets:validate` and commit.

Then add the client profile that puts the champion in the game:

1. Compute the two fingerprints (FNV-1a, 32 bit) from the reviewed files:
   `node -e "let h=2166136261;for(const b of require('fs').readFileSync(process.argv[1]))h=Math.imul(h^b,16777619);console.log(h>>>0)" <file>`.
2. Write `packages/client/src/realistic/profile-<id>.ts`
   ([client](client.md), "Realistic champions").
3. Add it to `REALISTIC_PROFILES` in `roster.ts`, and its name to `COMBAT_CODE`
   in `e2e/heap-probe.ts` and to the test in `tests/heap-probe.test.ts`.
4. Run `npx vitest run packages/client/src/realistic tests/heap-probe`, with a
   test on the real export like `profile-quillon.test.ts`, then
   `npx playwright test e2e/realistic.spec.ts e2e/realistic-probe.spec.ts`.

## Arena definition

File: `data/arenas/<id>.json`, or `data/test-arenas/<id>.json` for a small
arena. The sim reads it for collision and the Blender
scripts read it for visuals.

```json
{
  "id": "arena01",
  "name": "Arena 1",
  "size": { "width": 30, "height": 20 },
  "spawns": {
    "teamA": [[-12, 2], [-12, -2], [-12, 0]],
    "teamB": [[12, 2], [12, -2], [12, 0]]
  },
  "obstacles": [
    { "type": "circle", "x": 0, "y": 0, "r": 1.5, "height": 2.0, "blocksProjectiles": true },
    { "type": "rect", "x": -6, "y": 5, "w": 3, "h": 1, "height": 0.6, "blocksProjectiles": false }
  ],
  "ring": { "startRadius": 18, "endRadius": 3, "damagePerSecond": 10 }
}
```

- `size` is the playable rectangle centred on the origin, in meters.
- `spawns` lists up to three points per team; a 2v2 uses the first two.
- Every obstacle blocks movement. `blocksProjectiles` also blocks line of sight.
- `height` is visual only.
- Arena 1 is left-right symmetric (mirror across `x = 0`). The validator
  requires this of every arena, as the [arena principles](../design/arenas.md)
  extend it.

See [simulation](simulation.md) for how the sim uses obstacles, spawns and the
ring.
