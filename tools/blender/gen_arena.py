"""Build an arena glb from an arena definition.

Usage: tools/blender/run.sh tools/blender/gen_arena.py -- \
    --arena data/arenas/<id>.json (a test arena: data/test-arenas/<id>.json) --out assets/models/arenas/<id>.glb

Blender XY is sim XY and Z is up. The glTF exporter turns that into the
client mapping (x, 0, -y), so no axis conversion happens here.

The visual pass lives inside the existing nodes, so the node set is the
validator's: the Floor mesh holds a trim border, the spawn discs and the
field, plus the floor inlays (the end circle, the centre line, the orb mark
and, in an arena of `PLATEAUS`, the plateau and its ramps), and each Wall_*
mesh holds the wall and its trim cap. Each `Obstacle_i` mesh holds the profile
its kind names (issue #237): a blocking rect is a wall
segment, a blocking circle a column, a non-blocking rect a crate and a
non-blocking circle a barrel. Every added shape is built from explicit
vertices and faces (or `create_cone`, the op main's discs used), never from an
op whose face order can vary between runs: `bmesh.ops.bevel` is not used.
"""
import argparse
import json
import math
import os
import sys
from pathlib import Path

sys.dont_write_bytecode = True  # keep __pycache__ out of tools/blender
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bmesh  # noqa: E402
from mathutils import Matrix  # noqa: E402

import blender_common as common  # noqa: E402

FLOOR_THICKNESS = 0.2
WALL_THICKNESS = 0.5
WALL_HEIGHT = 1.0
TRIM_WIDTH = 1.0  # the floor's border, from the wall's inner face inwards
DISC_RADIUS = 0.6  # a spawn disc
DISC_HEIGHT = 0.01  # the disc stands this far above the slab top at z = 0
RING_INLAY_WIDTH = 0.1  # the end circle's band, centred on ring.endRadius
LINE_WIDTH = 0.1  # the centre line's width, matching the ring's band
LINE_HEIGHT = 0.008  # the line's top, under DISC_HEIGHT so no faces are coplanar
MARK_RADIUS = 0.3  # the orb mark's radius
# The arenas with a marked high ground, by id. It is a picture on the flat
# floor (issue #550), so it is not in the definition, which holds the rules
# alone. The plateau is a trim sheet. Each ramp is a flight of RAMP_STEPS
# steps up to the plateau's edge at x = +-`half_width`, every step a dark band
# and then a trim one, and the trim gets wider step by step on the way up.
PLATEAUS = {
    "highcourt": {"half_width": 7.75, "south": 7.25, "north": 14.0, "ramp_south": 12.0, "ramp_length": 2.0},
}
RAMP_STEPS = 4
# The four obstacle profiles: a blocking rect is a wall segment, a blocking
# circle a column, a non-blocking rect a crate and a non-blocking circle a
# barrel. Each is stacked convex bands from the base to the height, so every
# vertex stays inside the footprint and nothing stands above the top face.
OBSTACLE_INSET = 0.1  # a wall segment's body or a column's shaft, inwards
BASE_COURSE = 0.15  # a wall segment's base course, full footprint
TOP_COURSE = 0.15  # a wall segment's cap, full footprint
BASE_RING_HEIGHT = 0.15  # a column's base ring, full radius
CAPITAL_HEIGHT = 0.15  # a column's capital, full radius
GROOVE_DEPTH = 0.05  # a crate's slat grooves, below the height
GROOVE_WIDTH = 0.06  # the gap between two crate slats
CRATE_GROOVES = 2  # the gaps across a crate's long axis
HOOP_INSET = 0.05  # a barrel's hoop bands, outwards of the body
HOOP_HEIGHT = 0.06  # a barrel's hoop band height
BARREL_HOOPS = 3  # a barrel's hoop bands, the first at the base, the last at the top
CAP_HEIGHT = 0.1  # a wall's trim cap, the top of the wall height
CAP_BEVEL = 0.05  # the chamfer on a cap's two long top edges
CIRCLE_SEGMENTS = 32

# The orb table sits at the repo root, named by the README's command lines,
# which pass only --arena and --out.
DEFAULT_ORBS = Path(__file__).resolve().parents[2] / "data" / "orbs.json"

COLOURS = {
    "floor": (0.30, 0.32, 0.36),
    "trim": (0.50, 0.45, 0.30),
    "wall": (0.12, 0.13, 0.15),
    "blocking": (0.55, 0.28, 0.18),
    "open": (0.25, 0.50, 0.70),
}


def add_solid(bm, points, faces, material_index=0):
    """Add a convex solid from explicit points and faces.

    Each face is a tuple of indices into `points`. A face is wound so that its
    normal points away from the solid's centre, whatever order it is listed
    in, so the sides of a prism do not each need a hand-checked winding.
    """
    verts = [bm.verts.new(point) for point in points]
    centre = [sum(point[axis] for point in points) / len(points) for axis in range(3)]
    for indices in faces:
        ring = [points[i] for i in indices]
        # Newell's normal of the polygon, and the polygon's own centre.
        normal = [0.0, 0.0, 0.0]
        for k, a in enumerate(ring):
            b = ring[(k + 1) % len(ring)]
            normal[0] += (a[1] - b[1]) * (a[2] + b[2])
            normal[1] += (a[2] - b[2]) * (a[0] + b[0])
            normal[2] += (a[0] - b[0]) * (a[1] + b[1])
        middle = [sum(v[axis] for v in ring) / len(ring) for axis in range(3)]
        outward = sum(normal[axis] * (middle[axis] - centre[axis]) for axis in range(3))
        assert outward != 0.0, "a degenerate face"
        order = indices if outward > 0 else tuple(reversed(indices))
        face = bm.faces.new([verts[i] for i in order])
        face.material_index = material_index


def ring_faces(lower, upper, count):
    """Quads between two rings of `count` points that start at `lower` and `upper`."""
    return [
        (lower + k, lower + (k + 1) % count, upper + (k + 1) % count, upper + k)
        for k in range(count)
    ]


def prism(bm, z0, z1, hx, hy, material_index=0):
    """An axis-aligned box from z0 to z1, its footprint +-hx by +-hy."""
    assert z0 < z1, "a band with no height"
    assert hx > 0.0 and hy > 0.0, "a band with no footprint"
    assert z0 >= 0.0, "a band below the base"
    points = [
        (-hx, -hy, z0),
        (hx, -hy, z0),
        (hx, hy, z0),
        (-hx, hy, z0),
        (-hx, -hy, z1),
        (hx, -hy, z1),
        (hx, hy, z1),
        (-hx, hy, z1),
    ]
    faces = [(0, 1, 2, 3), (4, 5, 6, 7)]
    faces += ring_faces(0, 4, 4)
    add_solid(bm, points, faces, material_index)


def cylinder(bm, z0, z1, radius, material_index=0):
    """A solid cylinder from z0 to z1 at `radius`, CIRCLE_SEGMENTS sides.

    A solid band, not an annulus: the concentric steps a stacked profile makes
    read as rings from the top-down camera, and add_solid's convex-only
    winding test is left alone (the `add_ring_inlay` annulus is the one place
    that needed hand-wound faces).
    """
    assert z0 < z1, "a band with no height"
    assert radius > 0.0, "a band with no radius"
    assert z0 >= 0.0, "a band below the base"
    n = CIRCLE_SEGMENTS
    points = []
    for z in (z0, z1):
        for k in range(n):
            angle = 2 * math.pi * k / n
            points.append((radius * math.cos(angle), radius * math.sin(angle), z))
    faces = [tuple(range(n)), tuple(range(n, 2 * n))]
    faces += ring_faces(0, n, n)
    add_solid(bm, points, faces, material_index)


def rect_obstacle(bm, ob):
    """A blocking rect: a wall segment, mirroring `build_wall`'s stack.

    A full-footprint base course, a body inset by OBSTACLE_INSET and a cap
    back out to the footprint, so the top face is the JSON footprint at the
    JSON height. The three bands share edges, so each z-slice is one value.
    """
    height = ob["height"]
    hx, hy = ob["w"] / 2, ob["h"] / 2
    assert hx - OBSTACLE_INSET > 0.0 and hy - OBSTACLE_INSET > 0.0, "a wall segment too thin for its body"
    assert BASE_COURSE + TOP_COURSE < height, "a wall segment too short for base and cap"
    prism(bm, 0.0, BASE_COURSE, hx, hy)
    prism(bm, BASE_COURSE, height - TOP_COURSE, hx - OBSTACLE_INSET, hy - OBSTACLE_INSET)
    prism(bm, height - TOP_COURSE, height, hx, hy)


def circle_obstacle(bm, ob):
    """A blocking circle: a column with a base ring and a capital.

    Full-radius bands top and bottom, an inset shaft between, so the top face
    is the JSON radius at the JSON height.
    """
    height = ob["height"]
    r = ob["r"]
    assert r - OBSTACLE_INSET > 0.0, "a column too thin for its shaft"
    assert BASE_RING_HEIGHT + CAPITAL_HEIGHT < height, "a column too short for base ring and capital"
    cylinder(bm, 0.0, BASE_RING_HEIGHT, r)
    cylinder(bm, BASE_RING_HEIGHT, height - CAPITAL_HEIGHT, r - OBSTACLE_INSET)
    cylinder(bm, height - CAPITAL_HEIGHT, height, r)


def crate_obstacle(bm, ob):
    """A non-blocking rect: a crate whose top is divided by slat grooves.

    The body runs to `height - GROOVE_DEPTH`; slats on top reach exactly
    `height`, span the short axis fully and are separated by GROOVE_WIDTH
    gaps, whose floors are the body's own top.
    """
    height = ob["height"]
    hx, hy = ob["w"] / 2, ob["h"] / 2
    top = height - GROOVE_DEPTH
    assert top > 0.0, "a crate shorter than its groove depth"
    prism(bm, 0.0, top, hx, hy)
    long_axis = 0 if ob["w"] >= ob["h"] else 1
    long_half = hx if long_axis == 0 else hy
    short_half = hy if long_axis == 0 else hx
    slats = CRATE_GROOVES + 1
    width = (2 * long_half - GROOVE_WIDTH * CRATE_GROOVES) / slats
    assert width > 0.0, "a crate too short for its grooves"
    for k in range(slats):
        centre = [0.0, 0.0, top + GROOVE_DEPTH / 2]
        centre[long_axis] = -long_half + k * (width + GROOVE_WIDTH) + width / 2
        size = [0.0, 0.0, GROOVE_DEPTH]
        size[long_axis] = width
        size[1 - long_axis] = 2 * short_half
        common.add_box(bm, tuple(centre), tuple(size))


def barrel_obstacle(bm, ob):
    """A non-blocking circle: a barrel whose hoops alternate with its body.

    Hoop bands at the JSON radius, body bands inset by HOOP_INSET, from the
    base to the JSON height, so the top face is the JSON radius at that
    height. The barrel is the fourth kind the schema allows, live in the
    committed data since arena03's two non-blocking circles, the barrels at
    (5, 0) and (-5, 0). It is dispatched like the others, so adding one needs
    no edit here.
    """
    height = ob["height"]
    r = ob["r"]
    assert r - HOOP_INSET > 0.0, "a barrel too thin for its hoops"
    body_count = BARREL_HOOPS - 1
    body_height = (height - BARREL_HOOPS * HOOP_HEIGHT) / body_count
    assert body_height > 0.0, "a barrel too short for its hoops"
    z = 0.0
    for band in range(BARREL_HOOPS):
        cylinder(bm, z, z + HOOP_HEIGHT, r)
        z += HOOP_HEIGHT
        if band < body_count:
            cylinder(bm, z, z + body_height, r - HOOP_INSET)
            z += body_height
    assert abs(z - height) < 1e-9, "the barrel bands do not reach the height"


# The profile each obstacle kind gets, keyed by (type, blocksProjectiles).
# A new arena picks its profiles from the JSON, so it needs no edit here.
OBSTACLE_PROFILES = {
    ("rect", True): rect_obstacle,
    ("circle", True): circle_obstacle,
    ("rect", False): crate_obstacle,
    ("circle", False): barrel_obstacle,
}


def build_obstacle(index, ob, materials):
    name = "Obstacle_%d" % index
    material = materials["blocking" if ob["blocksProjectiles"] else "open"]
    location = (ob["x"], ob["y"], 0.0)
    # Origin at the base: the mesh runs from z = 0 up to height, inside the
    # footprint, with the profile its kind names.
    profile = OBSTACLE_PROFILES[(ob["type"], bool(ob["blocksProjectiles"]))]
    bm = bmesh.new()
    profile(bm, ob)
    return common.new_object(name, bm, [material], location)


def add_disc(bm, x, y, material_index, radius=DISC_RADIUS):
    # The op may reuse the slots of faces it freed, so the new faces are not
    # always the last ones in `bm.faces`. Take them from the new vertices.
    made = bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=CIRCLE_SEGMENTS,
        radius1=radius,
        radius2=radius,
        depth=DISC_HEIGHT,
        matrix=Matrix.Translation((x, y, DISC_HEIGHT / 2)),
    )
    for vert in made["verts"]:
        for face in vert.link_faces:
            face.material_index = material_index


def add_ring_inlay(bm, end_radius, material_index):
    """The end circle: an annulus of RING_INLAY_WIDTH centred on `end_radius`.

    add_solid is not used here: its winding computes each face's outward
    direction against the solid's centroid and promises a convex solid. An
    annulus is neither, and the centroid test would point the inner wall the
    wrong way (its face centres are still at a positive radius from the
    origin, so the "outward" direction there is the ring's, not the hole's).
    The four face groups are hand-wound instead, and the vertices are
    explicit, so the face order is fixed between runs.
    """
    inner = end_radius - RING_INLAY_WIDTH / 2
    outer = end_radius + RING_INLAY_WIDTH / 2
    n = CIRCLE_SEGMENTS
    # Four rings of n vertices, so ring k spans [k*n, (k+1)*n).
    points = []
    for z, r in ((0.0, inner), (0.0, outer), (DISC_HEIGHT, inner), (DISC_HEIGHT, outer)):
        for k in range(n):
            angle = 2 * math.pi * k / n
            points.append((r * math.cos(angle), r * math.sin(angle), z))
    faces = ring_faces(3 * n, 2 * n, n)  # the top, wound anticlockwise from +z
    faces += ring_faces(0, n, n)  # the base, wound clockwise from +z
    faces += ring_faces(n, 3 * n, n)  # the outer wall, facing outwards
    faces += ring_faces(2 * n, 0, n)  # the inner wall, facing inwards
    verts = [bm.verts.new(point) for point in points]
    for indices in faces:
        face = bm.faces.new([verts[i] for i in indices])
        face.material_index = material_index


def add_centre_line(bm, half_d, material_index):
    """The mirror axis: a LINE_WIDTH band on x = 0, wall to wall."""
    common.add_box(bm, (0.0, 0.0, LINE_HEIGHT / 2), (LINE_WIDTH, 2 * half_d, LINE_HEIGHT), material_index)


def add_sheet(bm, x0, x1, y0, y1, material_index):
    """A flat rectangle on the floor, as high as a disc.

    add_solid and not common.add_box, which takes the last faces of `bm` for
    its own: after the discs that is wrong (see add_disc).
    """
    points = [(x, y, z) for z in (0.0, DISC_HEIGHT) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
    add_solid(bm, points, [(0, 1, 2, 3), (4, 5, 6, 7)] + ring_faces(0, 4, 4), material_index)


def add_plateau(bm, plateau, trim_index, dark_index):
    """The plateau and its two ramps, side by side and never overlapping."""
    edge, north = plateau["half_width"], plateau["north"]
    add_sheet(bm, -edge, edge, plateau["south"], north, trim_index)
    step = plateau["ramp_length"] / RAMP_STEPS
    for side in (-1, 1):
        for k in range(RAMP_STEPS):
            # Step k counts from the plateau outwards.
            inner = edge + k * step
            dark = step * (k + 1) / (RAMP_STEPS + 1)
            for near, far, index in ((inner, inner + dark, dark_index), (inner + dark, inner + step, trim_index)):
                x0, x1 = sorted((side * near, side * far))
                add_sheet(bm, x0, x1, plateau["ramp_south"], north, index)


def build_floor(arena, materials, orbs):
    half_w = arena["size"]["width"] / 2
    half_d = arena["size"]["height"] / 2
    x_cuts = (-half_w, -half_w + TRIM_WIDTH, half_w - TRIM_WIDTH, half_w)
    y_cuts = (-half_d, -half_d + TRIM_WIDTH, half_d - TRIM_WIDTH, half_d)
    # A 3 by 3 grid of boxes that share whole edges: the centre cell is the
    # field, the eight around it the trim border. The union is the full slab
    # with its top at z = 0.
    bm = bmesh.new()
    for i in range(3):
        for j in range(3):
            centre = (
                (x_cuts[i] + x_cuts[i + 1]) / 2,
                (y_cuts[j] + y_cuts[j + 1]) / 2,
                -FLOOR_THICKNESS / 2,
            )
            size = (x_cuts[i + 1] - x_cuts[i], y_cuts[j + 1] - y_cuts[j], FLOOR_THICKNESS)
            common.add_box(bm, centre, size, 0 if (i, j) == (1, 1) else 1)
    # One trim disc under each spawn, teamA then teamB in JSON order. It must
    # sit wholly on the field, so it never meets the border.
    for team in ("teamA", "teamB"):
        for x, y in arena["spawns"][team]:
            assert abs(x) + DISC_RADIUS <= half_w - TRIM_WIDTH, "spawn %s disc leaves the field" % ((x, y),)
            assert abs(y) + DISC_RADIUS <= half_d - TRIM_WIDTH, "spawn %s disc leaves the field" % ((x, y),)
            add_disc(bm, x, y, 1)
    # The inlays, after the discs and in a fixed order: the face order drives
    # the exported bytes. The ring and the mark stand DISC_HEIGHT above the
    # slab, exactly like the discs; the line stands LINE_HEIGHT, under both, so
    # their top faces are never coplanar where the line crosses them.
    end_radius = arena["ring"]["endRadius"]
    assert end_radius + RING_INLAY_WIDTH / 2 <= half_w - TRIM_WIDTH, "the end circle leaves the field"
    assert end_radius + RING_INLAY_WIDTH / 2 <= half_d - TRIM_WIDTH, "the end circle leaves the field"
    add_ring_inlay(bm, end_radius, 1)
    add_centre_line(bm, half_d, 1)
    # An arena with no row in the orb table gets no mark.
    orb = orbs.get(arena["id"])
    if orb is not None:
        assert abs(orb["x"]) + MARK_RADIUS <= half_w - TRIM_WIDTH, "the orb mark leaves the field"
        assert abs(orb["y"]) + MARK_RADIUS <= half_d - TRIM_WIDTH, "the orb mark leaves the field"
        assert abs(orb["y"]) + MARK_RADIUS <= end_radius - RING_INLAY_WIDTH / 2, "the orb mark meets the end circle"
        add_disc(bm, orb["x"], orb["y"], 1, MARK_RADIUS)
    slots = [materials["floor"], materials["trim"]]
    plateau = PLATEAUS.get(arena["id"])
    if plateau is not None:
        slots.append(materials["wall"])
        add_plateau(bm, plateau, 1, 2)
    common.new_object("Floor", bm, slots)


def build_wall(name, centre, size, materials):
    """A wall box up to the cap, and a trim cap whose long top edges are chamfered."""
    wall_top = WALL_HEIGHT - CAP_HEIGHT
    bm = bmesh.new()
    common.add_box(bm, (centre[0], centre[1], wall_top / 2), (size[0], size[1], wall_top), 0)
    # The cap is a prism along the wall's long axis with a hexagonal section
    # across its thickness: the sides rise to CAP_HEIGHT - CAP_BEVEL, then
    # chamfer in by CAP_BEVEL. Its ends are square.
    long_axis = 0 if size[0] > size[1] else 1
    across = 1 - long_axis
    half_thick = size[across] / 2
    half_long = size[long_axis] / 2
    section = (
        (-half_thick, wall_top),
        (half_thick, wall_top),
        (half_thick, WALL_HEIGHT - CAP_BEVEL),
        (half_thick - CAP_BEVEL, WALL_HEIGHT),
        (-half_thick + CAP_BEVEL, WALL_HEIGHT),
        (-half_thick, WALL_HEIGHT - CAP_BEVEL),
    )
    points = []
    for along in (-half_long, half_long):
        for offset, z in section:
            point = [0.0, 0.0, z]
            point[long_axis] = centre[long_axis] + along
            point[across] = centre[across] + offset
            points.append(tuple(point))
    count = len(section)
    faces = [tuple(range(count)), tuple(range(count, 2 * count))]
    faces += [(k, (k + 1) % count, count + (k + 1) % count, count + k) for k in range(count)]
    add_solid(bm, points, faces, 1)
    common.new_object(name, bm, [materials["wall"], materials["trim"]])


def build_arena(arena, orbs):
    width = arena["size"]["width"]
    depth = arena["size"]["height"]  # extent along Y, not vertical
    half_w, half_d = width / 2, depth / 2
    t = WALL_THICKNESS
    materials = {key: common.make_material(key, rgb) for key, rgb in COLOURS.items()}

    # The floor top sits at z = 0; the discs and the inlays stand above it.
    build_floor(arena, materials, orbs)
    # Inner faces sit on x = +-half_w and y = +-half_d. N and S are longer by
    # two wall thicknesses so the corners close.
    walls = {
        "Wall_N": ((0, half_d + t / 2), (width + 2 * t, t)),
        "Wall_S": ((0, -half_d - t / 2), (width + 2 * t, t)),
        "Wall_E": ((half_w + t / 2, 0), (t, depth)),
        "Wall_W": ((-half_w - t / 2, 0), (t, depth)),
    }
    for name, (xy, size) in walls.items():
        build_wall(name, xy, size, materials)
    for index, ob in enumerate(arena["obstacles"]):
        build_obstacle(index, ob, materials)


def read_orbs(path):
    """The orb table, or an empty one when the file is missing.

    The server reads a missing table as empty (packages/server/src/data.ts), so
    an arena with no row gets no mark. The point itself is not validated here:
    the sim's checkOrbPoint owns that at load.
    """
    if not os.path.isfile(path):
        return {}
    with open(path) as f:
        return json.load(f)


def main():
    parser = argparse.ArgumentParser(prog="gen_arena.py")
    parser.add_argument("--arena", required=True, help="path to the arena definition, in data/arenas or data/test-arenas")
    parser.add_argument("--out", required=True, help="path of the glb to write")
    parser.add_argument("--orbs", default=str(DEFAULT_ORBS), help="the orb table (default data/orbs.json)")
    args = parser.parse_args(common.script_args())

    with open(args.arena) as f:
        arena = json.load(f)
    common.clear_scene()
    build_arena(arena, read_orbs(args.orbs))
    common.export_glb(args.out)


main()
