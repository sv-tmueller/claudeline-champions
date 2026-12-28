"""Validate realistic champion packages against their kits. Standard library only.

Usage: validate_realistic.py <packages dir> <kits dir>

A package is `<packages dir>/<id>/` holding `<id>.glb` and `<id>.json`, checked
against `<kits dir>/<id>.json`. Prints one `OK <id>: ...` line per good package
and one line on stderr per problem. Exits 1 if anything fails, or if there is no
package at all.
"""
import argparse
import copy
import json
import math
import struct
import sys
from collections import Counter
from pathlib import Path


MAX_BYTES = 8 * 1024 * 1024
FORMATS = {5121: 'B', 5123: 'H', 5125: 'I', 5126: 'f'}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
TRANSFORMS = {'translation': 3, 'rotation': 4, 'scale': 3, 'matrix': 16}
FLOAT32_MAX = 3.4028234663852886e38


def require(condition, message):
    if not condition:
        raise ValueError(message)


def integer(value, minimum=0):
    return type(value) is int and value >= minimum


def ref(items, index, label):
    require(integer(index) and index < len(items), f'invalid {label} index {index}')
    return items[index]


def parse(blob):
    require(12 <= len(blob) <= MAX_BYTES, 'GLB size exceeds limits')
    require(struct.unpack_from('<4sII', blob) == (b'glTF', 2, len(blob)), 'invalid GLB header or length')
    offset = 12
    chunks = []
    for expected in [b'JSON', b'BIN\0']:
        require(offset + 8 <= len(blob), 'missing GLB chunk')
        size, kind = struct.unpack_from('<I4s', blob, offset)
        offset += 8
        require(kind == expected and size % 4 == 0 and offset + size <= len(blob), 'invalid GLB chunk')
        chunks.append(blob[offset:offset+size])
        offset += size
    require(offset == len(blob), 'unexpected trailing chunks')
    return strict_json(chunks[0]), memoryview(chunks[1])


class Asset:
    def __init__(self, blob):
        doc, binary = parse(blob)
        self.doc = doc
        require(doc['asset']['version'] == '2.0', 'expected glTF 2.0')
        buffer, = doc['buffers']
        size = buffer['byteLength']
        require('uri' not in buffer and integer(size, 1) and 0 <= len(binary)-size <= 3,
                'invalid embedded buffer')
        self.views = []
        for view in doc['bufferViews']:
            start, length = view.get('byteOffset', 0), view['byteLength']
            require(view['buffer'] == 0 and integer(start) and integer(length, 1) and start + length <= size,
                    'buffer view outside embedded buffer')
            self.views.append(binary[start:start+length])

    def rows(self, index, kind, components):
        a = ref(self.doc['accessors'], index, 'accessor')
        require(a['type'] == kind and a['componentType'] in components and 'sparse' not in a,
                f'accessor {index} has unsupported format')
        record = struct.Struct('<' + FORMATS[a['componentType']] * WIDTH[kind])
        view = ref(self.views, a['bufferView'], 'buffer view')
        stride = self.doc['bufferViews'][a['bufferView']].get('byteStride', record.size)
        count, start = a['count'], a.get('byteOffset', 0)
        # The loader makes a typed array at this offset, which throws unless it is a multiple of the component size.
        base = self.doc['bufferViews'][a['bufferView']].get('byteOffset', 0)
        require(all(integer(value) and value % (record.size // WIDTH[kind]) == 0 for value in (start, base, stride)),
                f'accessor {index} is not aligned to its component size')
        require(integer(count, 1) and integer(start) and integer(stride, record.size)
                and start + (count-1)*stride + record.size <= len(view), f'accessor {index} outside view')
        return (record.unpack_from(view, start+i*stride) for i in range(count))

    def resources(self):
        doc = self.doc
        for key in ('extensionsUsed', 'extensionsRequired'):
            for name in doc.get(key, []):
                require(name == 'EXT_texture_webp', f'{key}: unsupported extension {name}')
        for index, node in enumerate(doc['nodes']):
            for key, length in TRANSFORMS.items():
                if key in node:
                    value = node[key]
                    require(isinstance(value, list) and len(value) == length
                            and all(type(v) in (int, float) and -FLOAT32_MAX <= v <= FLOAT32_MAX for v in value),
                            f'node {index} ({node.get("name")}): invalid {key}')
        mesh, = doc['meshes']
        primitive, = mesh['primitives']
        attached = [node for node in doc['nodes'] if 'mesh' in node]
        require(len(attached) == 1 and attached[0]['mesh'] == 0 and attached[0]['skin'] == 0, 'expected skinned mesh')
        skin, = doc['skins']
        joints = skin['joints']
        require(0 < len(joints) <= 64 and len(set(joints)) == len(joints), 'invalid skin joint list')
        for joint in joints:
            ref(doc['nodes'], joint, 'joint')
        scene = ref(doc['scenes'], doc.get('scene', 0), 'scene')
        pending = [(node, None) for node in scene['nodes']]
        parents = {}
        while pending:
            index, parent = pending.pop()
            node = ref(doc['nodes'], index, 'scene node')
            require(index not in parents, 'cycle or shared child in scene')
            parents[index] = parent
            pending.extend((child, index) for child in node.get('children', []))
        require(doc['nodes'].index(attached[0]) in parents, 'mesh outside scene')
        if 'skeleton' in skin:
            ref(doc['nodes'], skin['skeleton'], 'skeleton')
        for joint in joints:
            require(joint in parents, 'joint outside scene')
            if 'skeleton' in skin:
                while joint is not None and joint != skin['skeleton']:
                    joint = parents[joint]
                require(joint is not None, 'joint outside skeleton')
        if 'inverseBindMatrices' in skin:
            matrices = self.rows(skin['inverseBindMatrices'], 'MAT4', [5126])
            require(sum(all(map(math.isfinite, row)) for row in matrices) == len(joints)
                    and doc['accessors'][skin['inverseBindMatrices']]['count'] == len(joints), 'invalid bind matrices')

        attrs = primitive['attributes']
        position = ref(doc['accessors'], attrs['POSITION'], 'position')
        count = position['count']
        for name, kind, types in [('POSITION', 'VEC3', [5126]), ('NORMAL', 'VEC3', [5126]),
                                  ('TEXCOORD_0', 'VEC2', [5126]), ('JOINTS_0', 'VEC4', [5121, 5123]),
                                  ('WEIGHTS_0', 'VEC4', [5126])]:
            rows = self.rows(attrs[name], kind, types)
            require(doc['accessors'][attrs[name]]['count'] == count, f'{name} vertex count mismatch')
            for row in rows:
                require(all(map(math.isfinite, row)), f'invalid {name}')
                if name == 'JOINTS_0':
                    require(max(row) < len(joints), 'invalid vertex joint')
                if name == 'WEIGHTS_0':
                    require(min(row) >= 0 and abs(sum(row)-1) < .001, 'invalid skin weights')
        indices = self.rows(primitive['indices'], 'SCALAR', [5121, 5123, 5125])
        n = doc['accessors'][primitive['indices']]['count']
        require(primitive.get('mode', 4) == 4 and n % 3 == 0 and n <= 180000, 'invalid triangle count')
        require(all(i < count for i, in indices), 'triangle index outside vertices')
        material, = doc['materials']
        require(primitive['material'] == 0, 'invalid material')
        pbr = material['pbrMetallicRoughness']
        bindings = [material['normalTexture'], material['occlusionTexture'], pbr['baseColorTexture']]
        require(material['occlusionTexture']['index'] == pbr['metallicRoughnessTexture']['index'], 'expected packed ORM')
        sources = []
        for binding in bindings:
            texture = ref(doc['textures'], binding['index'], 'texture')
            sources.append(texture.get('extensions', {}).get('EXT_texture_webp', texture)['source'])
        require(len(doc['images']) == 3 and set(sources) == {0, 1, 2}, 'expected three distinct images')
        for image in doc['images']:
            require('uri' not in image and image['mimeType'] == 'image/webp', 'expected embedded WebP')
            check_webp(ref(self.views, image['bufferView'], 'image view'))


def check_webp(data):
    require(len(data) >= 20 and data[:4] == b'RIFF' and data[8:12] == b'WEBP'
            and int.from_bytes(data[4:8], 'little')+8 == len(data), 'invalid WebP header')
    offset = 12
    found = False
    while offset < len(data):
        require(offset+8 <= len(data), 'truncated WebP chunk')
        kind, size = struct.unpack_from('<4sI', data, offset)
        payload = data[offset+8:offset+8+size]
        offset += 8+size+(size % 2)
        require(offset <= len(data), 'truncated WebP payload')
        if kind == b'VP8L':
            require(size >= 5 and payload[0] == 47, 'invalid lossless WebP header')
            bits = int.from_bytes(payload[1:5], 'little')
            width, height = (bits & 16383)+1, ((bits >> 14) & 16383)+1
        elif kind == b'VP8 ':
            require(size >= 10 and payload[3:6] == b'\x9d\x01\x2a', 'invalid lossy WebP header')
            width, height = (v & 16383 for v in struct.unpack_from('<HH', payload, 6))
        elif kind == b'VP8X':
            require(size >= 10, 'invalid extended WebP header')
            width, height = (int.from_bytes(payload[i:i+3], 'little')+1 for i in (4, 7))
        else:
            continue
        require(0 < width <= 2048 and 0 < height <= 2048, 'WebP dimensions exceed budget')
        found |= kind != b'VP8X'
    require(found, 'missing WebP image payload')


def validate_resources(blob):
    try:
        asset = Asset(blob)
        asset.resources()
        return asset
    except (KeyError, TypeError, IndexError, AttributeError) as error:
        raise ValueError(f'invalid GLB resource: {error}') from error


LOOPS = {'Guard', 'Run', 'Backpedal', 'StrafeLeft', 'StrafeRight'}
UNMAPPED = LOOPS | {'Hit', 'Death'}

# Hargrim's export predates the queue format: ability -> (clip, event that is the fire tick).
HARGRIM_ACTIONS = {
    'M1': ('BasicAttack', 'strike'), 'M2': ('HeavyAttack', 'strike'), 'EX_M2': ('HeavyAttack', 'strike'),
    'SPACE': ('Dash', 'launch'), 'EX_SPACE': ('Dash', 'launch'), 'Q': ('Rally', 'release'),
    'E': ('Hook', 'release'), 'R': ('Shield', 'active'), 'F': ('Ultimate', 'launch'),
}
# Ticks the client reads that no kit states.
HARGRIM_EVENTS = [('Dash', 'land', 15), ('Ultimate', 'land', 48), ('BasicAttack', 'ready', 36)]


def reject_constant(text):
    raise ValueError(f'manifest holds {text}')


def finite_float(text):
    value = float(text)
    require(math.isfinite(value), f'manifest holds a number out of range: {text}')
    return value


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, f'duplicate key {key}')
        result[key] = value
    return result


def strict_json(text):
    return json.loads(text, object_pairs_hook=unique_object, parse_constant=reject_constant,
                      parse_float=finite_float)


def load_manifest(text):
    manifest = strict_json(text)
    require(isinstance(manifest, dict), 'manifest is not a JSON object')
    return manifest


def normalise(manifest, champion):
    """Return a copy of `manifest` in the queue format."""
    result = copy.deepcopy(manifest)
    if champion != 'hargrim':
        return result
    try:
        clips = result['clips']
        for clip, event in set(HARGRIM_ACTIONS.values()):
            events = clips[clip]['events']
            require('fire' not in events and event in events, f'{clip}: expected the event {event}')
            events['fire'] = events.pop(event)
        result['actions'] = {ability: clip for ability, (clip, _) in HARGRIM_ACTIONS.items()}
        require(result['upper_body_mask'] == result['blending']['upper_body_mask'], 'inconsistent upper_body_mask')
        joints = result['joints']
        attachment = {'grip_check': {side: joints['grip_check'][side] for side in ('left', 'right')}}
        if 'left_hand_target' in joints:
            attachment['left_hand_target'] = joints['left_hand_target']
        result['attachment'] = attachment
    except (KeyError, TypeError, IndexError, AttributeError) as error:
        raise ValueError(f'invalid Hargrim manifest: {error!r}') from error
    return result


def validate_clip(asset, animation, clip, joints):
    name = animation['name']
    require(clip['loop'] is (name in LOOPS), f'{name}: incorrect loop flag')
    events = clip['events']
    require(isinstance(events, dict) and all(integer(t) for t in events.values()), f'{name}: invalid event ticks')
    channels, samplers = animation['channels'], animation['samplers']
    require(channels and samplers, f'{name}: empty animation')
    seen = set()
    keyed_ticks = set()
    duration = 0
    used_samplers = set()
    for channel in channels:
        target = channel['target']
        node, path = target['node'], target['path']
        require(node in joints and integer(node), f'{name}: invalid animation target')
        # The client's sampler (packages/client/src/realistic/rig.ts) plays translations, rotations and scales, linear
        # between keys. It would drop or misread anything else without an error.
        label = asset.doc['nodes'][node].get('name')
        require(path in ('translation', 'rotation', 'scale'),
                f'{name}: {path} track on {label}, only translation, rotation and scale are played')
        require((node, path) not in seen, f'{name}: duplicate channel')
        seen.add((node, path))
        sampler = ref(samplers, channel['sampler'], 'animation sampler')
        used_samplers.add(channel['sampler'])
        mode = sampler.get('interpolation', 'LINEAR')
        require(mode == 'LINEAR', f'{name}: {mode} interpolation on {label}, only LINEAR is played')
        previous = -1
        count = 0
        for time, in asset.rows(sampler['input'], 'SCALAR', [5126]):
            require(math.isfinite(time) and time >= 0 and time > previous, f'{name}: invalid key times')
            previous = time
            count += 1
            tick = round(time * 60)
            if abs(time*60-tick) < 0.0001:
                keyed_ticks.add(tick)
        duration = max(duration, previous)
        kind = 'VEC4' if path == 'rotation' else 'VEC3'
        values = asset.rows(sampler['output'], kind, [5126])
        require(asset.doc['accessors'][sampler['output']]['count'] == count, f'{name}: sampler output count mismatch')
        require(all(all(map(math.isfinite, row)) for row in values), f'{name}: invalid animation values')
    require(len(used_samplers) == len(samplers), f'{name}: unused sampler')
    require(0 in keyed_ticks and duration > 0 and type(clip['duration_s']) in (int, float)
            and abs(duration-clip['duration_s']) <= 0.00001, f'{name}: duration mismatch')
    ticks = clip['duration_ticks']
    require(integer(ticks, 1) and abs(duration*60-ticks) < 0.0001, f'{name}: tick duration mismatch')
    declared = clip['key_ticks']
    require(isinstance(declared, list) and all(integer(t) for t in declared)
            and set(events.values()) | {0, ticks} <= set(declared) <= keyed_ticks, f'{name}: invalid key ticks')
    if 'land' in events:
        require(clip.get('sections', {}).get('landing') == [events['land'], ticks], f'{name}: invalid landing section')


def check_actions(actions, clips, kit):
    """Check the ability map and return `(label, ability, clip)` per ability."""
    abilities = dict(kit['slots'])
    abilities.update({f'EX_{name}': kit['slots'][name]['ex'] for name in kit['ex']})
    missing, extra = sorted(abilities.keys() - actions.keys()), sorted(actions.keys() - abilities.keys())
    require(not missing and not extra, f'actions: missing {missing}, unknown {extra}')
    for name in abilities:
        require(actions[name] not in UNMAPPED, f'{name}: {actions[name]} is not an action clip')
    base = {}
    for name in kit['slots']:
        clip = actions[name]
        require(clip not in base, f'{name}: shares the clip {clip} with {base.get(clip)}')
        base[clip] = name
    for name in kit['ex']:
        clip = actions[f'EX_{name}']
        require(base.get(clip, name) == name, f'EX_{name}: uses the clip {clip} of {base.get(clip)}')
    result = [(f'{ability} ({actions[ability]})', abilities[ability], actions[ability]) for ability in abilities]
    for label, ability, clip in result:
        require(clip in clips, f'{label}: no clip of that name')
        fire = clips[clip]['events'].get('fire')
        require(fire == ability['windupTicks'], f'{label}: fire must be {ability["windupTicks"]}, found {fire}')
    return result


def check_clip_names(animations, clips, expected):
    names = Counter(animation['name'] for animation in animations)
    for label, found in (('GLB', names), ('manifest', Counter(list(clips)))):
        missing = sorted(expected - found.keys())
        unmapped = sorted(found.keys() - expected)
        repeated = sorted(name for name, count in found.items() if count > 1)
        require(not (missing or unmapped or repeated),
                f'{label} clips: missing {missing}, unmapped {unmapped}, repeated {repeated}')


def check_joints(asset, manifest):
    """Check the mask, sockets and hand constraint. Return the joint names."""
    joints = asset.doc['skins'][0]['joints']
    nodes = asset.doc['nodes']
    names = [nodes[i].get('name') for i in joints]
    require(all(isinstance(name, str) and name for name in names), 'a joint has no name')
    repeated = sorted(name for name, count in Counter(names).items() if count > 1)
    require(not repeated, f'joint names repeat: {repeated}')

    def joint(name, label):
        require(name in names, f'{label}: {name} is not a joint')

    mask = manifest['upper_body_mask']
    require(isinstance(mask, list) and mask, 'upper_body_mask must be a nonempty list')
    for name in mask:
        joint(name, 'upper_body_mask')
    repeated = sorted(name for name, count in Counter(mask).items() if count > 1)
    require(not repeated, f'upper_body_mask repeats {repeated}')
    require(len(mask) < len(names), 'upper_body_mask must leave at least one joint out')

    attachment = manifest.get('attachment', {})
    for name, entry in attachment.items():
        if isinstance(entry, dict) and 'parent' in entry:
            joint(name, 'attachment')
            joint(entry['parent'], f'attachment {name}')
            child = joints[names.index(name)]
            parent = joints[names.index(entry['parent'])]
            require(child in nodes[parent].get('children', []),
                    f'attachment {name}: {entry["parent"]} is not its parent')
    if 'grip_check' in attachment:
        # One pair per hand that holds something: a champion may use one hand, or none.
        sides = [side for side in ('left', 'right') if side in attachment['grip_check']]
        require(sides, 'grip_check names no hand')
        anchors = []
        for side in sides:
            pair = attachment['grip_check'][side]
            require(isinstance(pair, list) and len(pair) == 2, f'invalid {side} grip pair')
            for name in pair:
                joint(name, f'{side} grip pair')
                require(name in mask, f'{side} grip pair: {name} is outside upper_body_mask')
            anchors.extend(pair)
        require(len(set(anchors)) == len(anchors), f'grip pairs share a joint: {anchors}')
    if 'left_hand_target' in attachment:
        joint(attachment['left_hand_target'], 'left_hand_target')
        require('left' in attachment.get('grip_check', {}), 'left_hand_target needs a left grip pair')
    return names


def check_clip_extras(name, clip, manifest_joints):
    """Check a clip's launch point and the ranges in which a hand or the string is free."""
    if 'launch' in clip:
        anchor = clip['launch']['anchor']
        require(anchor in manifest_joints, f'{name}: launch anchor {anchor} is not a joint')
        require(clip['launch']['tick'] == clip['events'].get('fire'), f'{name}: launch tick must equal fire')
        if 'midpoint_of' in clip['launch']:
            pair = clip['launch']['midpoint_of']
            require(isinstance(pair, list) and len(pair) == 2 and pair[0] != pair[1],
                    f'{name}: midpoint_of must name two different joints, not {pair}')
            for joint in pair:
                require(joint in manifest_joints, f'{name}: midpoint_of {joint} is not a joint')
    if 'left_hand_free_ticks' in clip:
        check_range(clip['left_hand_free_ticks'], clip, f'{name}: invalid left_hand_free_ticks')
    if 'string_free_ticks' in clip:
        # Death holds its last pose and the hand never goes back, which a package says by ending one tick past the clip.
        held = 1 if name == 'Death' else 0
        check_range(clip['string_free_ticks'], clip, f'{name}: invalid string_free_ticks', held)
    if 'hand_free_ticks' in clip:
        hands = clip['hand_free_ticks']
        require(isinstance(hands, dict), f'{name}: hand_free_ticks must hold ranges by hand, not {hands}')
        for hand, pair in hands.items():
            check_range(pair, clip, f'{name}: invalid hand_free_ticks of {hand}')


def check_range(pair, clip, message, past=0):
    require(isinstance(pair, list) and len(pair) == 2 and all(type(t) in (int, float) for t in pair)
            and 0 <= pair[0] < pair[1] <= clip['duration_ticks'] + past, f'{message} {pair}')


def check_releases(releases, clips):
    """Check `hand_release_ranges`. The left hand's ranges must repeat the clips' own."""
    left = {}
    for name, entry in releases.items():
        require(name in clips, f'hand_release_ranges: {name} is not a clip')
        check_range(entry['free_ticks'], clips[name], f'hand_release_ranges: {name}: invalid free_ticks')
        if entry.get('hand', 'left') == 'left':
            left[name] = entry['free_ticks']
    free = {name: clip['left_hand_free_ticks'] for name, clip in clips.items() if 'left_hand_free_ticks' in clip}
    different = sorted(name for name in free.keys() | left.keys() if free.get(name) != left.get(name))
    require(not different, f'left_hand_free_ticks and hand_release_ranges disagree: {different}')


def check(blob, manifest, kit):
    asset = validate_resources(blob)
    champion = kit['id']
    manifest = normalise(manifest, champion)
    require(manifest.get('id', champion) == champion, f'manifest id {manifest.get("id")} is not {champion}')
    require(manifest['ticks_per_second'] == 60, 'expected 60 Hz')
    animations = asset.doc['animations']
    primitive = asset.doc['meshes'][0]['primitives'][0]
    triangles = asset.doc['accessors'][primitive['indices']]['count'] // 3
    for key, actual in (('triangles', triangles), ('glb_bytes', len(blob))):
        require(manifest.get(key, actual) == actual, f'{key}: manifest says {manifest.get(key)}, file has {actual}')

    clips = manifest['clips']
    actions = check_actions(manifest['actions'], clips, kit)
    expected = UNMAPPED | {clip for _, _, clip in actions}
    check_clip_names(animations, clips, expected)
    names = check_joints(asset, manifest)

    joints = asset.doc['skins'][0]['joints']
    for animation in animations:
        name = animation['name']
        events = clips[name]['events']
        if 'land' in events:
            users = [ability for _, ability, clip in actions if clip == name]
            require(users and all(any(effect['type'] == 'dash' for effect in ability['effects'])
                                  for ability in users), f'{name}: land without a dash ability')
            require(events['land'] > events.get('fire', events['land']), f'{name}: land must be after fire')
        validate_clip(asset, animation, clips[name], joints)
        check_clip_extras(name, clips[name], names)
    if champion == 'hargrim':
        for clip, event, tick in HARGRIM_EVENTS:
            require(clips[clip]['events'].get(event) == tick, f'{clip}: expected {event} at tick {tick}')

    if 'hand_release_ranges' in manifest:
        check_releases(manifest['hand_release_ranges'], clips)
    return triangles, len(names), len(animations)


def checked(blob, manifest, kit):
    """`validate`, returning the triangle, joint and clip counts."""
    try:
        return check(blob, manifest, kit)
    except (KeyError, TypeError, IndexError, AttributeError, OverflowError, RecursionError) as error:
        raise ValueError(f'invalid motion data: {error!r}') from error


def validate(blob, manifest, kit):
    checked(blob, manifest, kit)


def check_package(folder, kits):
    """Return the success line and the problems of one package folder."""
    champion = folder.name
    wanted = [f'{champion}.glb', f'{champion}.json']
    found = sorted(path.name for path in folder.iterdir())
    problems = [f'{champion}: unexpected file {name}' for name in found if name not in wanted]
    problems += [f'{champion}: missing {name}' for name in wanted if not (folder / name).is_file()]
    if problems:
        return None, problems
    with open(folder / wanted[0], 'rb') as model:
        blob = model.read(MAX_BYTES + 1)
    manifest = load_manifest((folder / wanted[1]).read_text(encoding='utf-8'))
    kit_path = kits / f'{champion}.json'
    require(kit_path.is_file(), f'no kit {kit_path}')
    kit = json.loads(kit_path.read_text(encoding='utf-8'))
    require(kit['id'] == champion, f'kit id {kit["id"]} does not match the folder')
    triangles, joints, clips = checked(blob, manifest, kit)
    return f'OK {champion}: {triangles} triangles, {joints} joints, {clips} clips, {len(blob)} bytes', []


def one_line(text):
    return ' '.join(str(text).split())


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('packages', type=Path)
    parser.add_argument('kits', type=Path)
    args = parser.parse_args(argv)
    try:
        folders = sorted(args.packages.iterdir())
    except OSError as error:
        print(one_line(f'FAIL {args.packages}: {error}'), file=sys.stderr)
        return 1
    if not folders:
        print(one_line(f'FAIL {args.packages}: no packages'), file=sys.stderr)
        return 1
    failed = False
    for folder in folders:
        try:
            if not folder.is_dir():
                line, problems = None, [f'{folder.name}: unexpected file {folder.name}']
            else:
                line, problems = check_package(folder, args.kits)
        except Exception as error:  # A broken package must be one line, never a traceback.
            line, problems = None, [f'{folder.name}: {error}']
        for problem in problems:
            failed = True
            print(one_line(f'FAIL {problem}'), file=sys.stderr)
        if line:
            print(line)
    return 1 if failed else 0


if __name__ == '__main__':
    raise SystemExit(main())
