"""Contract tests for the committed champion glbs. Standard library only.

They read `assets/models/champions/*.glb` and check what the client relies on
(the `Rig` root with the joints and one skinned `Champion` mesh, a bind pose
equal to the rest pose, rigid weights, feet at the origin, facing +X, a top
below the health bar at rest and at every key of every clip, the cue and head
piece boxes of every roster id, the head pieces' 1.85 m rest bound and 0.5 m
footprint) and that the roster bodies stay easy to tell apart on screen. No
Blender is needed, so they run in CI.
"""
import copy
import json
import math
import struct
import unittest
from collections import Counter
from pathlib import Path

from test_validate_glb import MODEL_PENDING_IDS, table_rows

REPO = Path(__file__).resolve().parents[2]
CHAMPIONS_DIR = REPO / "assets" / "models" / "champions"
# One glb per arena definition, so a new arena is checked without an edit here.
# A definition without a glb fails the lookup, except a large arena that still
# waits for its model. A glb without a definition fails ArenaCoverageTests in
# test_export_determinism.py.
ARENA_GLBS = {
    path.stem: glb
    for path in sorted((REPO / "data" / "arenas").glob("*.json"))
    for glb in [REPO / "assets" / "models" / "arenas" / ("%s.glb" % path.stem)]
    if glb.exists() or path.stem not in MODEL_PENDING_IDS
}

CHUNK_JSON = 0x4E4F534A
CHUNK_BIN = 0x004E4942

IDS = {
    "placeholder",
    "hargrim",
    "quillon",
    "lumeth",
    "skerrow",
    "ondrel",
    "brimwick",
    "durnhal",
    "wrenna",
    "ysmeer",
}
ROSTER = (
    "hargrim",
    "quillon",
    "lumeth",
    "skerrow",
    "ondrel",
    "brimwick",
    "durnhal",
    "wrenna",
    "ysmeer",
)
# The health bar's back starts at BAR_Y - BAR_HEIGHT / 2 - BORDER = 2.1 - 0.09 - 0.04
# = 1.97 m (health-bars.ts), so a model must end below that.
MAX_TOP = 1.90
# A head piece box tops out at 1.85 m at rest: Run lifts Hips 0.035 m, so a
# 1.85 m rest top stays under the 1.90 m clip limit with room for the lean.
MAX_HEAD_TOP = 1.85
MAX_GROUND_RADIUS = 0.50
MAX_BYTES = 48 * 1024
MAX_TRIANGLES = 600
FOOT_TOLERANCE = 1e-4
MATRIX_TOLERANCE = 1e-5
WEIGHT_TOLERANCE = 1e-6
TOP_TOLERANCE = 1e-6
# A pose may put a vertex this far below the floor (0.1 mm) and no further.
FLOOR_TOLERANCE = 1e-4
KEY_TIME_TOLERANCE = 1e-4
FPS = 30
# Between two keys three interpolates a rotation with slerp and a translation
# with lerp. The poses are built so the floor holds between keys too (the two
# rules are in gen_champion.py), so the interior samples are held to the same
# tolerance as the keys.
SAMPLE_STEPS = 20
SAMPLED_FLOOR = -FLOOR_TOLERANCE
# The key frames of each clip. assets.md's Clips table lists the same frames,
# and a test fails if they drift apart.
KEY_FRAMES = {
    "Idle": (0, 30, 60),
    "Run": (0, 3, 5, 7, 10, 13, 15, 17, 20),
    "Attack": (0, 2, 4, 12),
    "Cast": (0, 5, 9, 15),
    "Hit": (0, 2, 9),
    "Death": (0, 10, 20, 30),
}
LOOPING = ("Idle", "Run")
LOOP_TOLERANCE = 1e-6

JOINTS = ("Hips", "Spine", "Arm_L", "Arm_R", "Leg_L", "Leg_R")
NODE_COUNT = 8  # the six joints, Champion and Rig

OVERLAY_B_MINUS_G = 45  # arena.spec counts r-g > 50 and b-g > 50 as overlay
MIN_DISTANCE = 80

# Colours the client draws next to a champion. They are copied from
# packages/client/src: ALLY_BAR_COLOUR and ENEMY_BAR_COLOUR (health-bars.ts), with
# ALLY_BAND_COLOUR and ENEMY_BAND_COLOUR (the lighter recoverable band of the bars, #355),
# RING_COLOUR (impact-rings.ts), DEAD_COLOUR (champion-look.ts),
# PROJECTILE_ALLY_COLOUR and PROJECTILE_ENEMY_COLOUR (entity-views.ts),
# ORB_COLOUR (orb-view.ts, the energy orb and its warning ring),
# NOT_READY_COLOUR (preview-views.ts, the aim preview of a cast that is not ready), the
# FLASH_COLOUR (champion-look.ts, the white hit flash) and the debug overlay line
# (debug-overlay.ts).
# The client may change them, so update this list in the same change.
CLIENT_COLOURS = {
    "ally bar": (0x3D, 0xDC, 0x84),
    "enemy bar": (0xFF, 0x4D, 0x4F),
    "ally bar band": (0x8C, 0xFF, 0xBE),
    "enemy bar band": (0xFF, 0x7D, 0x7D),
    "impact ring": (0xFF, 0xD2, 0x3F),
    "hit flash": (0xFF, 0xFF, 0xFF),
    "dead grey": (0x5A, 0x60, 0x70),
    "ally projectile": (0x5C, 0xD6, 0xFF),
    "enemy projectile": (0xFF, 0x8A, 0x5C),
    "energy orb": (0x2F, 0x4B, 0xFF),
    "preview not ready": (0x60, 0x60, 0x60),
    "debug overlay": (0xFF, 0x00, 0xFF),
}


# glb reading


def split_glb(data):
    """Return (document, bin chunk). Asserts the file is a well formed glb."""
    magic, version, length = struct.unpack("<4sII", data[:12])
    assert magic == b"glTF" and version == 2 and length == len(data)
    doc, bin_chunk, offset = None, b"", 12
    while offset < len(data):
        chunk_length, chunk_type = struct.unpack("<II", data[offset : offset + 8])
        body = data[offset + 8 : offset + 8 + chunk_length]
        if chunk_type == CHUNK_JSON:
            doc = json.loads(body.decode("utf-8"))
        elif chunk_type == CHUNK_BIN:
            bin_chunk = body
        offset += 8 + chunk_length
    assert doc is not None, "no JSON chunk"
    return doc, bin_chunk


def accessor_location(doc, index):
    """Return (byte offset in the BIN chunk, count) of a POSITION accessor."""
    accessor = doc["accessors"][index]
    assert accessor["componentType"] == 5126, "POSITION must be float32"
    assert accessor["type"] == "VEC3", "POSITION must be VEC3"
    view = doc["bufferViews"][accessor["bufferView"]]
    assert view.get("byteStride", 12) == 12, "POSITION must be tightly packed"
    return view.get("byteOffset", 0) + accessor.get("byteOffset", 0), accessor["count"]


def primitives(doc):
    return [p for mesh in doc["meshes"] for p in mesh["primitives"]]


def positions(doc, bin_chunk, primitive):
    offset, count = accessor_location(doc, primitive["attributes"]["POSITION"])
    return list(struct.iter_unpack("<3f", bytes(bin_chunk[offset : offset + 12 * count])))


def triangle_count(doc):
    total = 0
    for primitive in primitives(doc):
        assert primitive.get("mode", 4) == 4, "only triangle lists are counted"
        total += doc["accessors"][primitive["indices"]]["count"] // 3
    return total


COMPONENT_FORMATS = {5121: ("B", 1), 5123: ("H", 2), 5125: ("I", 4), 5126: ("f", 4)}
TYPE_WIDTHS = {"SCALAR": 1, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def read_accessor(doc, bin_chunk, index):
    """Return the accessor's elements as a list of tuples, honouring byteStride."""
    accessor = doc["accessors"][index]
    code, size = COMPONENT_FORMATS[accessor["componentType"]]
    width = TYPE_WIDTHS[accessor["type"]]
    view = doc["bufferViews"][accessor["bufferView"]]
    stride = view.get("byteStride", size * width)
    start = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
    fmt = "<%d%s" % (width, code)
    return [
        struct.unpack_from(fmt, bytes(bin_chunk), start + i * stride)
        for i in range(accessor["count"])
    ]


def accessor_offset(doc, index):
    """The byte offset of the accessor's first element in the BIN chunk."""
    accessor = doc["accessors"][index]
    view = doc["bufferViews"][accessor["bufferView"]]
    return view.get("byteOffset", 0) + accessor.get("byteOffset", 0)


def identity():
    return [[1.0 if r == c else 0.0 for c in range(4)] for r in range(4)]


def mat_mul(a, b):
    return [[sum(a[r][k] * b[k][c] for k in range(4)) for c in range(4)] for r in range(4)]


def trs_matrix(translation, rotation, scale):
    """A row-major 4x4 from a glTF translation, quaternion (x, y, z, w) and scale."""
    x, y, z, w = rotation
    rot = [
        [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
    ]
    m = identity()
    for r in range(3):
        for c in range(3):
            m[r][c] = rot[r][c] * scale[c]
        m[r][3] = translation[r]
    return m


def column_major(flat):
    return [[flat[c * 4 + r] for c in range(4)] for r in range(4)]


def node_trs(node):
    return (
        tuple(node.get("translation", (0.0, 0.0, 0.0))),
        tuple(node.get("rotation", (0.0, 0.0, 0.0, 1.0))),
        tuple(node.get("scale", (1.0, 1.0, 1.0))),
    )


def world_matrices(doc, pose):
    """World matrix per node index. `pose` maps a node index to (t, r, s) overrides."""
    nodes = doc["nodes"]
    parent = {c: i for i, n in enumerate(nodes) for c in n.get("children", [])}
    cache = {}

    def world(i):
        if i not in cache:
            local = trs_matrix(*pose.get(i, node_trs(nodes[i])))
            cache[i] = mat_mul(world(parent[i]), local) if i in parent else local
        return cache[i]

    return [world(i) for i in range(len(nodes))]


def material_index_in_range(doc, primitive):
    index = primitive.get("material")
    return isinstance(index, int) and 0 <= index < len(doc.get("materials", []))


def material_name(doc, primitive):
    """The material's name, or None when the material or its name is missing."""
    if not material_index_in_range(doc, primitive):
        return None
    return doc["materials"][primitive["material"]].get("name")


def srgb8(linear):
    c = 12.92 * linear if linear <= 0.0031308 else 1.055 * linear ** (1 / 2.4) - 0.055
    return min(255, max(0, round(c * 255)))


def material_rgb8(doc, name):
    material = next(m for m in doc["materials"] if m["name"] == name)
    factor = material["pbrMetallicRoughness"]["baseColorFactor"]
    return tuple(srgb8(c) for c in factor[:3])


def base_color_factor(doc, name):
    """The raw linear baseColorFactor of a material, not 8-bit values."""
    material = next(m for m in doc["materials"] if m["name"] == name)
    return tuple(material["pbrMetallicRoughness"]["baseColorFactor"])


def distance(a, b):
    return math.sqrt(sum((p - q) ** 2 for p, q in zip(a, b)))


def hex_of(rgb):
    return "#%02x%02x%02x" % rgb


# contract


def layout_problems(doc):
    """The node layout: `Rig` at the scene root over the joints and `Champion`."""
    problems = []
    nodes = doc.get("nodes", [])
    if len(nodes) != NODE_COUNT:
        problems.append("expected %d nodes, found %d" % (NODE_COUNT, len(nodes)))
    by_name = {n.get("name"): n for n in nodes}
    champion, rig = by_name.get("Champion"), by_name.get("Rig")
    if champion is None or "mesh" not in champion or "skin" not in champion:
        problems.append("Champion must have a mesh and a skin")
    if champion is not None:
        for key in ("translation", "rotation", "scale", "matrix", "children"):
            if key in champion:
                problems.append("the Champion node must not have %s" % key)
    if rig is None:
        problems.append("no node named Rig")
    else:
        for key in ("translation", "rotation", "scale", "matrix"):
            if key in rig:
                problems.append("the Rig node must not have %s" % key)
        children = sorted(nodes[c].get("name") for c in rig.get("children", []))
        if children != ["Champion", "Hips"]:
            problems.append(
                "the Rig node's children must be Hips and Champion, found %r" % children
            )
    scenes = doc.get("scenes", [])
    rig_index = nodes.index(rig) if rig is not None else None
    if doc.get("scene") != 0 or len(scenes) != 1 or scenes[0].get("nodes") != [rig_index]:
        problems.append("the default scene must list only Rig")
    return problems


def champion_primitives(doc):
    index = next(n["mesh"] for n in doc["nodes"] if n.get("name") == "Champion")
    return doc["meshes"][index]["primitives"]


def skinned_vertices(doc, bin_chunk):
    """Every Champion vertex as (position, joints, weights)."""
    vertices = []
    for primitive in champion_primitives(doc):
        attributes = primitive["attributes"]
        vertices += zip(
            read_accessor(doc, bin_chunk, attributes["POSITION"]),
            read_accessor(doc, bin_chunk, attributes["JOINTS_0"]),
            read_accessor(doc, bin_chunk, attributes["WEIGHTS_0"]),
        )
    return vertices


def bind_problems(doc, joints, inverse):
    """Every joint's rest world matrix times its inverse bind matrix is the identity."""
    problems = []
    rest = world_matrices(doc, {})
    for joint, ibm in zip(joints, inverse):
        product = mat_mul(rest[joint], ibm)
        off = max(abs(product[r][c] - identity()[r][c]) for r in range(4) for c in range(4))
        if off > MATRIX_TOLERANCE:
            name = doc["nodes"][joint]["name"]
            problems.append("bind pose of %s differs from the rest pose" % name)
    return problems


def weight_problems(vertices, joint_count):
    """Every vertex is rigid: one joint at weight 1.0, the others at 0."""
    for _, indices, weights in vertices:
        ones = [w for w in weights if abs(w - 1.0) <= WEIGHT_TOLERANCE]
        zeros = [w for w in weights if abs(w) <= WEIGHT_TOLERANCE]
        if len(ones) != 1 or len(zeros) != 3 or any(i >= joint_count for i in indices):
            return ["every vertex must be rigid on one joint at weight 1.0"]
    return []


def clip_times(doc, bin_chunk, animation):
    """The clip's key times, or None when its samplers do not share one input."""
    inputs = {s["input"] for s in animation["samplers"]}
    if len(inputs) != 1:
        return None
    return [t for (t,) in read_accessor(doc, bin_chunk, inputs.pop())]


def slerp(a, b, t):
    """Quaternion (x, y, z, w) interpolation along the short arc, as three does."""
    if t == 0:
        return tuple(a)
    dot = sum(p * q for p, q in zip(a, b))
    if dot < 0:
        b, dot = tuple(-q for q in b), -dot
    if dot > 0.9995:
        mixed = [p + t * (q - p) for p, q in zip(a, b)]
    else:
        theta = math.acos(dot)
        wa = math.sin((1 - t) * theta) / math.sin(theta)
        wb = math.sin(t * theta) / math.sin(theta)
        mixed = [wa * p + wb * q for p, q in zip(a, b)]
    length = math.sqrt(sum(c * c for c in mixed))
    return tuple(c / length for c in mixed)


def lerp(a, b, t):
    return tuple(p + t * (q - p) for p, q in zip(a, b))


def clip_values(doc, bin_chunk, animation):
    """The animated output per (node, path): one value per key."""
    values = {}
    for channel in animation["channels"]:
        sampler = animation["samplers"][channel["sampler"]]
        target = channel["target"]
        values[(target["node"], target["path"])] = read_accessor(
            doc, bin_chunk, sampler["output"]
        )
    return values


def pose_between(doc, values, key, fraction):
    """The pose a fraction of the way from `key` to the next key."""
    pose = {}
    for (node, path), outputs in values.items():
        t, r, s = pose.get(node, node_trs(doc["nodes"][node]))
        after = outputs[min(key + 1, len(outputs) - 1)]
        if path == "translation":
            pose[node] = (lerp(outputs[key], after, fraction), r, s)
        else:
            pose[node] = (t, slerp(outputs[key], after, fraction), s)
    return pose


def pose_extremes(doc, joints, inverse, vertices, pose):
    """The lowest and the highest skinned vertex height in a pose."""
    world = world_matrices(doc, pose)
    skin_matrices = [mat_mul(world[j], ibm) for j, ibm in zip(joints, inverse)]
    heights = [posed_y(skin_matrices, v) for v in vertices]
    return min(heights), max(heights)


def sampled_extremes(doc, joints, inverse, vertices, values, keys):
    """The lowest and highest height over the interior samples of every key interval.

    Returns (low, low_at, high) where `low_at` is the (key, fraction) of the low.
    """
    low, low_at, high = math.inf, None, -math.inf
    for key in range(keys - 1):
        for step in range(1, SAMPLE_STEPS):
            fraction = step / SAMPLE_STEPS
            pose = pose_between(doc, values, key, fraction)
            bottom, top = pose_extremes(doc, joints, inverse, vertices, pose)
            if bottom < low:
                low, low_at = bottom, (key, fraction)
            high = max(high, top)
    return low, low_at, high


def clip_problems(doc, bin_chunk, joints, inverse, vertices):
    """The key times against the table, then the posed top and floor at every key."""
    problems = []
    for animation in doc["animations"]:
        name = animation["name"]
        times = clip_times(doc, bin_chunk, animation)
        if times is None:
            problems.append("clip %s: the samplers must share one input accessor" % name)
            continue
        wanted = [frame / FPS for frame in KEY_FRAMES[name]]
        if len(times) != len(wanted) or any(
            abs(t - w) > KEY_TIME_TOLERANCE for t, w in zip(times, wanted)
        ):
            problems.append(
                "clip %s: key times %s differ from the table frames %s / %d"
                % (name, [round(t, 4) for t in times], list(KEY_FRAMES[name]), FPS)
            )
            continue
        values = clip_values(doc, bin_chunk, animation)
        if name in LOOPING:
            for (node, path), outputs in values.items():
                if any(abs(p - q) > LOOP_TOLERANCE for p, q in zip(outputs[0], outputs[-1])):
                    problems.append(
                        "loop of %s does not close: %s %s starts at %s and ends at %s"
                        % (name, doc["nodes"][node]["name"], path, outputs[0], outputs[-1])
                    )
        for key in range(len(times)):
            pose = pose_between(doc, values, key, 0)
            low, high = pose_extremes(doc, joints, inverse, vertices, pose)
            if high > MAX_TOP + TOP_TOLERANCE:
                problems.append(
                    "posed top is %.4f m in %s at key %d, the limit is %.2f m"
                    % (high, name, key, MAX_TOP)
                )
            if low < -FLOOR_TOLERANCE:
                problems.append(
                    "posed floor is %.4f m in %s at key %d, no vertex may be below 0"
                    % (low, name, key)
                )
        low, low_at, high = sampled_extremes(doc, joints, inverse, vertices, values, len(times))
        if low < SAMPLED_FLOOR:
            problems.append(
                "sampled floor is %.4f m in %s after key %d (%.2f of the way), "
                "the limit is %.4f m" % (low, name, low_at[0], low_at[1], SAMPLED_FLOOR)
            )
        if high > MAX_TOP + TOP_TOLERANCE:
            problems.append(
                "sampled top is %.4f m in %s between keys, the limit is %.2f m"
                % (high, name, MAX_TOP)
            )
    return problems


def rig_problems(doc, bin_chunk):
    """The joints, the bind pose, the weights and every clip's keys, top and floor."""
    skin = doc["skins"][0]
    joints = skin["joints"]
    if sorted(doc["nodes"][j]["name"] for j in joints) != sorted(JOINTS):
        return ["the skin joints must be %s" % ", ".join(JOINTS)]
    inverse = [column_major(m) for m in read_accessor(doc, bin_chunk, skin["inverseBindMatrices"])]
    vertices = skinned_vertices(doc, bin_chunk)
    problems = bind_problems(doc, joints, inverse) + weight_problems(vertices, len(joints))
    if problems:
        return problems
    return clip_problems(doc, bin_chunk, joints, inverse, vertices)


def posed_y(skin_matrices, vertex):
    (x, y, z), indices, weights = vertex
    return sum(
        w * (m[1][0] * x + m[1][1] * y + m[1][2] * z + m[1][3])
        for i, w in zip(indices, weights)
        for m in (skin_matrices[i],)
    )


def contract_problems(doc, bin_chunk):
    """Return a list of problems. An empty list means the contract holds."""
    problems = layout_problems(doc)
    if len(doc.get("meshes", [])) != 1:
        problems.append("expected exactly one mesh")
    names = [m.get("name") for m in doc.get("materials", [])]
    if names != ["body", "accent"]:
        problems.append("materials must be body then accent, found %r" % names)

    ys, radii, accent_xs = [], [], []
    for primitive in primitives(doc):
        name = material_name(doc, primitive)
        if "material" not in primitive:
            problems.append("a primitive has no material")
        elif not material_index_in_range(doc, primitive):
            problems.append("a primitive's material index out of range")
        elif not isinstance(name, str):
            problems.append("a primitive's material has no name")
        is_accent = name == "accent"
        for x, y, z in positions(doc, bin_chunk, primitive):
            ys.append(y)
            radii.append(math.sqrt(x * x + z * z))
            if is_accent:
                accent_xs.append(x)
    if not ys:
        return problems + ["the mesh has no vertices"]
    if abs(min(ys)) > FOOT_TOLERANCE:
        problems.append("lowest point is %.4f m, the feet must be at 0" % min(ys))
    if max(ys) > MAX_TOP:
        problems.append("top is %.4f m, the limit is %.2f m" % (max(ys), MAX_TOP))
    if max(radii) > MAX_GROUND_RADIUS:
        problems.append(
            "ground radius is %.4f m, the limit is %.2f m" % (max(radii), MAX_GROUND_RADIUS)
        )
    if any(x <= 0 for x in accent_xs):
        problems.append("every accent vertex must have x > 0 so the accent marks the front")
    if triangle_count(doc) > MAX_TRIANGLES:
        problems.append("more than %d triangles" % MAX_TRIANGLES)
    if not problems:
        problems += rig_problems(doc, bin_chunk)
    return problems


def overlay_colour_problem(rgb):
    """Rule a for one 8-bit colour: it cannot read as the magenta debug overlay."""
    r, g, b = rgb
    if b - g > OVERLAY_B_MINUS_G:
        return "colour %s has b - g = %d, the limit is %d" % (hex_of((r, g, b)), b - g, OVERLAY_B_MINUS_G)
    return None


def overlay_problem(doc):
    """Rule a: no body colour can read as the magenta debug overlay."""
    return overlay_colour_problem(material_rgb8(doc, "body"))


# test helpers


def champion_paths():
    return sorted(CHAMPIONS_DIR.glob("*.glb"))


def load(path):
    return split_glb(Path(path).read_bytes())


def node_named(doc, name):
    return next(n for n in doc["nodes"] if n.get("name") == name)


def joint_index(doc, name):
    return next(i for i, n in enumerate(doc["nodes"]) if n.get("name") == name)


def clip_named(doc, name):
    return next(a for a in doc["animations"] if a["name"] == name)


def channel_of(doc, clip, joint, path):
    target = {"node": joint_index(doc, joint), "path": path}
    return next(c for c in clip_named(doc, clip)["channels"] if c["target"] == target)


def accent_primitive(doc):
    return next(p for p in primitives(doc) if material_name(doc, p) == "accent")


def body_primitive(doc):
    return next(p for p in primitives(doc) if material_name(doc, p) == "body")


def set_vertex(doc, bin_chunk, primitive, index, xyz):
    offset, _ = accessor_location(doc, primitive["attributes"]["POSITION"])
    struct.pack_into("<3f", bin_chunk, offset + 12 * index, *xyz)


class CommittedChampionTests(unittest.TestCase):
    def test_champion_files_are_exactly_the_roster_and_the_placeholder(self):
        self.assertEqual({p.stem for p in champion_paths()}, IDS)

    def test_every_file_meets_the_contract(self):
        for path in champion_paths():
            with self.subTest(file=path.name):
                doc, bin_chunk = load(path)
                self.assertEqual(contract_problems(doc, bin_chunk), [])

    def test_every_file_fits_the_size_budget(self):
        for path in champion_paths():
            with self.subTest(file=path.name):
                self.assertLessEqual(path.stat().st_size, MAX_BYTES)

    def test_the_accent_is_the_same_in_every_file(self):
        accents = {path.name: base_color_factor(load(path)[0], "accent") for path in champion_paths()}
        self.assertEqual(len(set(accents.values())), 1, accents)

    def test_no_body_colour_can_read_as_the_debug_overlay(self):
        for path in champion_paths():
            with self.subTest(file=path.name):
                self.assertIsNone(overlay_problem(load(path)[0]))

    def test_roster_colours_stay_distinct_from_the_scene_and_each_other(self):
        placeholder_doc = load(CHAMPIONS_DIR / "placeholder.glb")[0]
        others = dict(CLIENT_COLOURS)
        for arena_id, path in ARENA_GLBS.items():
            arena_doc = load(path)[0]
            others["%s floor" % arena_id] = material_rgb8(arena_doc, "floor")
            others["%s trim" % arena_id] = material_rgb8(arena_doc, "trim")
        others["accent"] = material_rgb8(placeholder_doc, "accent")
        others["placeholder body"] = material_rgb8(placeholder_doc, "body")
        bodies = {i: material_rgb8(load(CHAMPIONS_DIR / ("%s.glb" % i))[0], "body") for i in ROSTER}
        for champion, colour in bodies.items():
            candidates = dict(others)
            candidates.update({"%s body" % o: c for o, c in bodies.items() if o != champion})
            for label, other in candidates.items():
                with self.subTest(champion=champion, against=label):
                    self.assertGreaterEqual(
                        distance(colour, other),
                        MIN_DISTANCE,
                        "%s %s is too close to %s %s"
                        % (champion, hex_of(colour), label, hex_of(other)),
                    )

    def test_the_arena_floor_and_trim_stay_distinct_from_what_the_client_draws(self):
        # The trim is also held to the placeholder body (decision 7 of batch
        # #134). The floor is not: it was never held to it (48.5 away), and the
        # placeholder is not a roster champion.
        placeholder_doc = load(CHAMPIONS_DIR / "placeholder.glb")[0]
        others = dict(CLIENT_COLOURS)
        others["accent"] = material_rgb8(placeholder_doc, "accent")
        for arena_id, path in ARENA_GLBS.items():
            arena_doc = load(path)[0]
            for surface in ("floor", "trim"):
                colour = material_rgb8(arena_doc, surface)
                candidates = dict(others)
                if surface == "trim":
                    candidates["placeholder body"] = material_rgb8(placeholder_doc, "body")
                for label, other in candidates.items():
                    with self.subTest(arena=arena_id, surface=surface, against=label):
                        self.assertGreaterEqual(
                            distance(colour, other),
                            MIN_DISTANCE,
                            "%s %s %s is too close to %s %s"
                            % (arena_id, surface, hex_of(colour), label, hex_of(other)),
                        )

    def test_no_arena_material_can_read_as_the_debug_overlay(self):
        for arena_id, path in ARENA_GLBS.items():
            doc = load(path)[0]
            for material in doc["materials"]:
                with self.subTest(arena=arena_id, material=material["name"]):
                    rgb = material_rgb8(doc, material["name"])
                    self.assertIsNone(overlay_colour_problem(rgb))


def rounded(position):
    return tuple(round(c, 6) for c in position)


# What gives each roster id its silhouette beyond the placeholder body: one cue
# and one head piece, both in the body material, so the accent still marks only
# the front. Every entry is (tag, box) with the tag `cue` or `head`, and a box
# is (bone, centre, size[, rotation]) in Blender coordinates, the shape
# `blender_common.box_matrix` builds. A 3-tuple is a box with no rotation; a
# 4-tuple adds an Euler XYZ in degrees applied about the box's centre.
#
# The cues: hargrim's two shoulder blocks, quillon's staff, skerrow's blade,
# ondrel's reed bundle, durnhal's shield on Arm_L with his hammer on Arm_R and
# wrenna's bow on Arm_L with her quiver on Spine and ysmeer's two star motes on
# Spine (docs/design/roster-v1.md, roster-v2.md and roster-v3.md). Brimwick's
# cue is his fuse cap and that same box is his head piece too: it carries the
# `head` tag alone, so the 24-vertices-per-box count does not count it twice.
# Lumeth's cue is the one that is not a box -- see RING_CUES below.
#
# The head pieces (issue #239) are one to three boxes on Spine. Every one tops
# out at or under 1.85 m at rest -- the Run clip lifts Hips 0.035 m and the
# shared clips must stay under the 1.90 m limit -- and every corner stays inside
# the 0.5 m ground radius. Each sits at or above about 1.62 m or behind x = 0,
# so none of them hides the accent visor (z 1.55 to 1.61 m, x from 0.11 m).
BOXES = {
    "hargrim": (
        ("cue", ("Spine", (0.0, -0.34, 1.46), (0.28, 0.22, 0.14))),
        ("cue", ("Spine", (0.0, 0.34, 1.46), (0.28, 0.22, 0.14))),
        # A flat-topped helm: a crown box and two cheek guards flanking the head.
        # The guards' bottoms are 1.62 m, clear of the visor below.
        ("head", ("Spine", (0.0, 0.0, 1.735), (0.34, 0.34, 0.13))),
        ("head", ("Spine", (0.0, -0.18, 1.71), (0.16, 0.06, 0.18))),
        ("head", ("Spine", (0.0, 0.18, 1.71), (0.16, 0.06, 0.18))),
    ),
    "quillon": (
        ("cue", ("Arm_R", (0.04, -0.44, 0.95), (0.07, 0.07, 1.80))),
        # A wide-brimmed hat: a thin brim at brow level and a crown.
        ("head", ("Spine", (0.0, 0.0, 1.635), (0.40, 0.40, 0.03))),
        ("head", ("Spine", (0.0, 0.0, 1.715), (0.26, 0.26, 0.13))),
    ),
    "lumeth": (
        # A cowl under the halo: a band and a drape behind. Kept to two boxes:
        # her file is the tightest against the 48 KiB budget.
        ("head", ("Spine", (0.0, 0.0, 1.68), (0.32, 0.32, 0.12))),
        ("head", ("Spine", (-0.12, 0.0, 1.58), (0.06, 0.26, 0.28))),
    ),
    "skerrow": (
        ("cue", ("Arm_R", (0.18, -0.34, 0.86), (0.28, 0.05, 0.10))),
        # A hood: a close crown and a back peak, the peak a box turned -25
        # degrees about Y and pushed behind x = 0. The shared Death clip, where
        # the body lies on its back, is the tightest pose: at frame 30 the
        # peak's lowest corner is 50.7 mm above the floor and the crown's is
        # 64.7 mm, both far clear of the 0.1 mm floor tolerance. The x offset is
        # the number the floor bounds: at this turn and height the corner
        # reaches the floor just past the centre x = -0.16 m.
        ("head", ("Spine", (0.0, 0.0, 1.72), (0.34, 0.34, 0.14))),
        ("head", ("Spine", (-0.11, 0.0, 1.745), (0.12, 0.24, 0.15), (0.0, -25.0, 0.0))),
    ),
    "ondrel": (
        ("cue", ("Spine", (-0.16, 0.0, 1.56), (0.08, 0.16, 0.52))),
        # A conical reed hat: two boxes, the lower wider. The lower box's bottom
        # is 1.62 m, above the accent visor (which ends at 1.61 m), so the wide
        # brim does not hide the front mark.
        ("head", ("Spine", (0.0, 0.0, 1.67), (0.40, 0.40, 0.10))),
        ("head", ("Spine", (0.0, 0.0, 1.765), (0.22, 0.22, 0.11))),
    ),
    "brimwick": (
        # The fuse cap is his cue and his head piece: one box, one tag.
        ("head", ("Spine", (-0.02, 0.0, 1.74), (0.22, 0.22, 0.16))),
    ),
    "durnhal": (
        ("cue", ("Arm_L", (0.0, 0.44, 1.04), (0.30, 0.04, 0.60))),
        ("cue", ("Arm_R", (0.0, -0.41, 0.60), (0.05, 0.05, 0.40))),
        ("cue", ("Arm_R", (0.0, -0.41, 0.33), (0.22, 0.14, 0.14))),
        # A visored helm: a crown and a nose ridge at the front. The ridge's
        # bottom is 1.62 m, above the accent visor (which ends at 1.61 m).
        ("head", ("Spine", (0.0, 0.0, 1.745), (0.36, 0.36, 0.15))),
        ("head", ("Spine", (0.19, 0.0, 1.70), (0.06, 0.10, 0.16))),
    ),
    "wrenna": (
        ("cue", ("Spine", (-0.10, 0.0, 1.30), (0.08, 0.10, 0.44), (0.0, -8.0, 0.0))),
        ("cue", ("Arm_L", (0.0, 0.45, 0.88), (0.05, 0.05, 0.34))),
        ("cue", ("Arm_L", (0.0, 0.45, 1.16), (0.05, 0.05, 0.30), (0.0, 30.0, 0.0))),
        ("cue", ("Arm_L", (0.0, 0.45, 0.68), (0.05, 0.05, 0.24), (0.0, -30.0, 0.0))),
        # The archer's cap with a feather: a low crown and one thin box swept
        # back, turned -55 degrees about Y (the lead's decision, not a hood).
        ("head", ("Spine", (0.0, 0.0, 1.72), (0.34, 0.34, 0.12))),
        ("head", ("Spine", (-0.05, 0.0, 1.72), (0.05, 0.10, 0.24), (0.0, -55.0, 0.0))),
    ),
    "ysmeer": (
        # Two star motes: 0.12 m cubes turned 45 degrees about Z, front-left and
        # back-right. The lower one stays at least 62 mm above the floor.
        ("cue", ("Spine", (0.08, 0.34, 1.74), (0.12, 0.12, 0.12), (0.0, 0.0, 45.0))),
        ("cue", ("Spine", (-0.08, -0.34, 1.62), (0.12, 0.12, 0.12), (0.0, 0.0, 45.0))),
        # A star crown: three flat bars turned 0, +60 and -60 degrees about Z, a
        # six-point star with one point over the visor. The bottom is 1.67 m, so
        # the visor rule holds. The bar length is the number the floor bounds: at
        # Death key 30 the back point is 16.7 mm up, and a 0.48 m bar would sink
        # 3.3 mm.
        ("head", ("Spine", (0.0, 0.0, 1.69), (0.44, 0.08, 0.04), (0.0, 0.0, 0.0))),
        ("head", ("Spine", (0.0, 0.0, 1.69), (0.44, 0.08, 0.04), (0.0, 0.0, 60.0))),
        ("head", ("Spine", (0.0, 0.0, 1.69), (0.44, 0.08, 0.04), (0.0, 0.0, -60.0))),
    ),
}
CUE_TOLERANCE = 1e-4

# Lumeth's cue: a halo ring (blender_common.add_ring) on Spine, 16 segments and
# four circles of 16 corners, so 64 positions. The exporter splits every corner
# into three by the flat-shading normals, the same split that makes a box 24
# vertices, so the ring is 12 * segments = 192 vertices in the glb.
RING_CUES = {
    "lumeth": {"bone": "Spine", "centre": (0.0, 0.0, 1.80), "segments": 16},
}


def ring_vertices(champion):
    """The glb vertices the champion's ring cue adds (0 when it has none)."""
    ring = RING_CUES.get(champion)
    return 12 * ring["segments"] if ring else 0


def boxes_of(champion, tag=None):
    """The (tag, box) entries of a champion, or only those of one tag."""
    return [entry for entry in BOXES.get(champion, ()) if tag is None or entry[0] == tag]


def rotation_matrix(degrees):
    """The Blender Euler XYZ matrix for `degrees`, the way the generator builds it.

    Blender's `Euler(..., "XYZ").to_matrix()` is `Rz @ Ry @ Rx`, which matches
    the standard closed form below (checked against Blender 5.2.1).
    """
    x, y, z = (math.radians(d) for d in degrees)
    sx, cx = math.sin(x), math.cos(x)
    sy, cy = math.sin(y), math.cos(y)
    sz, cz = math.sin(z), math.cos(z)
    return [
        [cy * cz, sx * sy * cz - cx * sz, sy * cx * cz + sx * sz],
        [cy * sz, sx * sy * sz + cx * cz, sy * cx * sz - sx * cz],
        [-sy, cy * sx, cy * cx],
    ]


def box_corners(box):
    """The 8 corners of a Blender-coordinate box, as glTF positions.

    `box` is (bone, centre, size) or (bone, centre, size, rotation), where
    `rotation` is an Euler XYZ in degrees about the centre. Blender (x, y, z)
    is glTF (x, z, -y).
    """
    centre, size = box[1], box[2]
    rotation = rotation_matrix(box[3]) if len(box) > 3 else None
    corners = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                local = (sx * size[0] / 2, sy * size[1] / 2, sz * size[2] / 2)
                if rotation is not None:
                    local = tuple(
                        sum(rotation[r][c] * local[c] for c in range(3)) for r in range(3)
                    )
                corners.append(
                    (
                        centre[0] + local[0],
                        centre[2] + local[2],
                        -(centre[1] + local[1]),
                    )
                )
    return corners


class CueTests(unittest.TestCase):
    """Every roster id's cue and head piece, as the boxes the generator adds.

    `add_box` takes its faces and vertices as a slice of the bmesh, so a box
    that landed in the wrong slot, on the wrong bone or at the wrong size shows
    here. A champion's extra geometry is what the model has beyond the
    placeholder's vertices."""

    def setUp(self):
        self.placeholder = load(CHAMPIONS_DIR / "placeholder.glb")

    def cue_vertices(self, champion):
        """The cue and head piece as [(position, joint name, weight)], and its
        position counts. Extra geometry is what the model has beyond the
        placeholder's vertices."""
        doc, bin_chunk = load(CHAMPIONS_DIR / ("%s.glb" % champion))
        own = skinned_vertices(doc, bin_chunk)
        base = Counter(rounded(p) for p, _, _ in skinned_vertices(*self.placeholder))
        now = Counter(rounded(p) for p, _, _ in own)
        self.assertEqual(sum((base - now).values()), 0)
        extra = now - base
        names = [doc["nodes"][joint]["name"] for joint in doc["skins"][0]["joints"]]
        cue = [
            (p, names[joints[weights.index(max(weights))]], max(weights))
            for p, joints, weights in own
            if extra[rounded(p)] > 0
        ]
        return cue, extra

    def test_every_roster_id_has_a_cue_and_a_head_piece(self):
        self.assertEqual(set(BOXES), set(ROSTER))
        for champion in ROSTER:
            with self.subTest(champion=champion):
                # Brimwick's fuse cap is his cue and his head piece at once: one
                # box, tagged `head` alone, so the count test does not double it.
                has_cue = bool(boxes_of(champion, "cue")) or champion in RING_CUES
                if champion == "brimwick":
                    has_cue = bool(boxes_of(champion, "head"))
                self.assertTrue(has_cue)
                self.assertTrue(boxes_of(champion, "head"))

    def test_the_boxes_are_24_vertices_per_box_on_top_of_the_placeholder_body(self):
        for champion in BOXES:
            with self.subTest(champion=champion):
                boxes = [box for _, box in boxes_of(champion)]
                wanted = 24 * len(boxes) + ring_vertices(champion)
                cue, extra = self.cue_vertices(champion)
                self.assertEqual(sum(extra.values()), wanted)
                self.assertEqual(len(cue), wanted)

    def test_every_box_corner_is_three_vertices_on_the_boxs_bone_at_weight_1(self):
        for champion in BOXES:
            with self.subTest(champion=champion):
                cue, _ = self.cue_vertices(champion)
                for _, box in boxes_of(champion):
                    bone = box[0]
                    for corner in box_corners(box):
                        with self.subTest(champion=champion, bone=bone, corner=corner):
                            here = [
                                v
                                for v in cue
                                if all(abs(v[0][axis] - corner[axis]) <= CUE_TOLERANCE for axis in range(3))
                            ]
                            self.assertEqual(len(here), 3)
                            for _, joint, weight in here:
                                self.assertEqual(joint, bone)
                                self.assertAlmostEqual(weight, 1.0, delta=WEIGHT_TOLERANCE)

    def test_every_head_piece_box_tops_out_at_1_85_m_at_rest(self):
        # The Run clip lifts Hips 0.035 m, so the head-piece rest bound is
        # 1.85 m: 1.85 + 0.035 = 1.885 m, under the 1.90 m clip limit.
        for champion in BOXES:
            for _, box in boxes_of(champion, "head"):
                with self.subTest(champion=champion, box=box):
                    top = max(corner[1] for corner in box_corners(box))
                    self.assertLessEqual(top, MAX_HEAD_TOP + CUE_TOLERANCE)

    def test_every_head_piece_box_stays_inside_the_ground_radius(self):
        for champion in BOXES:
            for _, box in boxes_of(champion, "head"):
                with self.subTest(champion=champion, box=box):
                    for x, _, z in box_corners(box):
                        self.assertLessEqual(
                            math.sqrt(x * x + z * z), MAX_GROUND_RADIUS + CUE_TOLERANCE
                        )

    def test_no_head_piece_hides_the_accent_visor(self):
        # The accent visor spans z 1.55 to 1.61 m and x from 0.11 m. The design
        # rule (issue #239) is conservative: a head piece must sit at or above
        # about 1.62 m, or lie behind x = 0, so it cannot occlude the front
        # mark from the 55 degree camera.
        for champion in BOXES:
            for _, box in boxes_of(champion, "head"):
                with self.subTest(champion=champion, box=box):
                    corners = box_corners(box)
                    if min(c[1] for c in corners) < 1.62 - CUE_TOLERANCE:
                        self.assertLessEqual(max(c[0] for c in corners), CUE_TOLERANCE)

    def test_the_accent_is_the_placeholders(self):
        placeholder_doc, placeholder_bin = self.placeholder
        wanted = Counter(
            rounded(p) for p in positions(placeholder_doc, placeholder_bin, accent_primitive(placeholder_doc))
        )
        for champion in BOXES:
            with self.subTest(champion=champion):
                doc, bin_chunk = load(CHAMPIONS_DIR / ("%s.glb" % champion))
                own = Counter(rounded(p) for p in positions(doc, bin_chunk, accent_primitive(doc)))
                self.assertEqual(own, wanted)


class KeyFrameTableTests(unittest.TestCase):
    def test_key_frames_match_the_clips_table_in_assets_md(self):
        text = (REPO / "docs" / "architecture" / "assets.md").read_text()
        rows = table_rows(text, "| Clip | Frames |")
        table = {row[0]: tuple(int(k) for k in row[3].split(",")) for row in rows}
        self.assertEqual(table, KEY_FRAMES)


class ContractCheckTests(unittest.TestCase):
    """Each check must be able to fail, so a broken model cannot pass in CI."""

    def setUp(self):
        doc, bin_chunk = load(CHAMPIONS_DIR / "placeholder.glb")
        self.doc = doc
        self.bin = bytearray(bin_chunk)

    def assertProblem(self, text):
        problems = contract_problems(self.doc, self.bin)
        self.assertTrue(any(text in p for p in problems), "%r not in %r" % (text, problems))

    def test_placeholder_has_no_problems(self):
        self.assertEqual(contract_problems(self.doc, self.bin), [])

    def test_rejects_a_dangling_material_index(self):
        primitives(self.doc)[0]["material"] = 7
        self.assertProblem("material index out of range")

    def test_names_a_material_without_a_name_as_unnamed_not_out_of_range(self):
        accent = next(m for m in self.doc["materials"] if m["name"] == "accent")
        del accent["name"]
        problems = contract_problems(self.doc, self.bin)
        self.assertTrue(any("material has no name" in q for q in problems), problems)
        self.assertFalse(any("index out of range" in q for q in problems), problems)

    def test_rejects_a_primitive_without_a_material(self):
        del primitives(self.doc)[0]["material"]
        self.assertProblem("primitive has no material")

    def test_rejects_a_translation_on_the_champion_node(self):
        node_named(self.doc, "Champion")["translation"] = [1, 0, 0]
        self.assertProblem("Champion node must not have translation")

    def test_rejects_a_rotation_on_the_rig_node(self):
        node_named(self.doc, "Rig")["rotation"] = [0, 0.7071, 0, 0.7071]
        self.assertProblem("Rig node must not have rotation")

    def test_rejects_a_child_of_the_champion_node(self):
        node_named(self.doc, "Champion")["children"] = [0]
        self.assertProblem("Champion node must not have children")

    def test_rejects_a_champion_node_without_a_skin(self):
        del node_named(self.doc, "Champion")["skin"]
        self.assertProblem("Champion must have a mesh and a skin")

    def test_rejects_a_rig_whose_children_are_not_hips_and_champion(self):
        node_named(self.doc, "Rig")["children"].pop()
        self.assertProblem("children must be Hips and Champion")

    def test_rejects_a_second_scene_root(self):
        self.doc["scenes"][0]["nodes"].append(0)
        self.assertProblem("scene must list only Rig")

    def test_rejects_an_extra_node(self):
        self.doc["nodes"].append({"name": "Extra"})
        self.assertProblem("expected 8 nodes")

    def test_rejects_a_bind_pose_that_differs_from_the_rest_pose(self):
        ibm = self.doc["skins"][0]["inverseBindMatrices"]
        # Element 13 is the y translation of the first inverse bind matrix.
        struct.pack_into("<f", self.bin, accessor_offset(self.doc, ibm) + 4 * 13, 0.5)
        self.assertProblem("bind pose")

    def test_rejects_a_vertex_that_is_not_rigid_on_one_joint(self):
        weights = body_primitive(self.doc)["attributes"]["WEIGHTS_0"]
        struct.pack_into("<4f", self.bin, accessor_offset(self.doc, weights), 0.5, 0.5, 0, 0)
        self.assertProblem("rigid")

    def test_rejects_a_vertex_on_a_joint_that_does_not_exist(self):
        joints = body_primitive(self.doc)["attributes"]["JOINTS_0"]
        struct.pack_into("<4B", self.bin, accessor_offset(self.doc, joints), 9, 0, 0, 0)
        self.assertProblem("rigid")

    def output_offset(self, clip, joint, path):
        """The byte offset of a channel's output accessor in the BIN chunk."""
        channel = channel_of(self.doc, clip, joint, path)
        sampler = clip_named(self.doc, clip)["samplers"][channel["sampler"]]
        return accessor_offset(self.doc, sampler["output"])

    def run_hips_key(self, key):
        """The offset of a Run Hips translation key in the BIN and its (x, y, z)."""
        offset = self.output_offset("Run", "Hips", "translation") + 12 * key
        return offset, struct.unpack_from("<3f", self.bin, offset)

    def move_run_hips(self, dy):
        """Move the second key of the Run clip's Hips translation by dy (glTF y)."""
        offset, (x, y, z) = self.run_hips_key(1)
        struct.pack_into("<3f", self.bin, offset, x, y + dy, z)

    def open_the_loop(self, clip):
        """Move the last Spine key of a clip by 0.001 in the quaternion's y."""
        last = 16 * (len(KEY_FRAMES[clip]) - 1)
        offset = self.output_offset(clip, "Spine", "rotation") + last
        x, y, z, w = struct.unpack_from("<4f", self.bin, offset)
        struct.pack_into("<4f", self.bin, offset, x, y + 0.001, z, w)

    def test_rejects_an_idle_loop_that_does_not_close(self):
        self.open_the_loop("Idle")
        self.assertProblem("loop of Idle does not close")

    def test_rejects_a_run_loop_that_does_not_close(self):
        self.open_the_loop("Run")
        self.assertProblem("loop of Run does not close")

    def test_rejects_a_pose_that_lifts_the_top_above_the_limit(self):
        self.move_run_hips(1.0)
        self.assertProblem("posed top")

    def test_rejects_a_pose_that_sinks_a_vertex_below_the_floor(self):
        self.move_run_hips(-1.0)
        self.assertProblem("posed floor")

    def test_rejects_a_pose_that_sinks_below_the_sampled_floor(self):
        self.move_run_hips(-1.0)
        self.assertProblem("sampled floor")

    def test_rejects_a_pose_that_lifts_above_the_sampled_top(self):
        self.move_run_hips(1.0)
        self.assertProblem("sampled top")

    def test_the_sampled_floor_catches_what_the_keys_miss(self):
        # Run key 1 (frame 3) lifts Hips by 0.022 m, which holds the foot corner
        # on the floor while the leg straightens into the passing key. At 0.010 m
        # every key is still at or above the floor, but between key 1 and key 2
        # the corner sinks by 1.3 mm.
        self.assertAlmostEqual(self.run_hips_key(1)[1][1], 0.80 + 0.022, places=4)
        self.move_run_hips(-0.012)
        problems = contract_problems(self.doc, self.bin)
        self.assertTrue(any("sampled floor" in p for p in problems), problems)
        self.assertFalse(any("posed floor" in p for p in problems), problems)

    def test_slerp_takes_the_short_arc_and_the_midpoint_of_a_quarter_turn(self):
        quarter = (0.0, math.sin(math.pi / 4), 0.0, math.cos(math.pi / 4))
        half = slerp((0.0, 0.0, 0.0, 1.0), quarter, 0.5)
        self.assertAlmostEqual(half[1], math.sin(math.pi / 8), places=6)
        self.assertAlmostEqual(half[3], math.cos(math.pi / 8), places=6)
        # A quarter of the way, slerp and a normalised lerp differ in the second decimal
        # (y 0.1951 against 0.1874).
        early = slerp((0.0, 0.0, 0.0, 1.0), quarter, 0.25)
        self.assertAlmostEqual(early[1], math.sin(math.pi / 16), places=6)
        flipped = tuple(-c for c in quarter)
        self.assertEqual(
            [round(c, 6) for c in slerp((0.0, 0.0, 0.0, 1.0), flipped, 0.5)],
            [round(c, 6) for c in half],
        )

    def test_rejects_a_joint_that_is_renamed(self):
        node_named(self.doc, "Spine")["name"] = "Torso"
        self.assertProblem("skin joints must be")

    def test_rejects_key_times_that_differ_from_the_table(self):
        cast = clip_named(self.doc, "Cast")
        offset = accessor_offset(self.doc, cast["samplers"][0]["input"])
        # Key 2 moves from frame 9 to frame 10, for every channel at once.
        struct.pack_into("<f", self.bin, offset + 8, 10 / 30)
        self.assertProblem("key times")

    def test_rejects_samplers_that_do_not_share_one_input(self):
        cast = clip_named(self.doc, "Cast")
        self.doc["accessors"].append(dict(self.doc["accessors"][cast["samplers"][0]["input"]]))
        cast["samplers"][1]["input"] = len(self.doc["accessors"]) - 1
        self.assertProblem("share one input")

    def test_rejects_a_vertex_outside_the_ground_radius(self):
        set_vertex(self.doc, self.bin, body_primitive(self.doc), 0, (0.6, 1.0, 0.0))
        self.assertProblem("ground radius")

    def test_rejects_a_vertex_below_the_feet(self):
        set_vertex(self.doc, self.bin, body_primitive(self.doc), 0, (0.0, -0.01, 0.0))
        self.assertProblem("feet must be at 0")

    def test_rejects_a_vertex_above_the_top_limit(self):
        set_vertex(self.doc, self.bin, body_primitive(self.doc), 0, (0.0, 1.95, 0.0))
        self.assertProblem("the limit is 1.90 m")

    def test_rejects_an_accent_vertex_behind_the_origin(self):
        set_vertex(self.doc, self.bin, accent_primitive(self.doc), 0, (-0.01, 1.2, 0.0))
        self.assertProblem("accent vertex")

    def test_rejects_a_body_colour_that_reads_as_the_overlay(self):
        self.assertIsNone(overlay_problem(self.doc))
        doc = copy.deepcopy(self.doc)
        for material in doc["materials"]:
            if material["name"] == "body":
                material["pbrMetallicRoughness"]["baseColorFactor"] = [0.3, 0.05, 0.6, 1]
        self.assertIn("b - g", overlay_problem(doc))


if __name__ == "__main__":
    unittest.main()
