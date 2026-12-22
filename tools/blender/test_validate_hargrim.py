import json
import struct
import unittest

from validate_hargrim import validate_resources


def fixture():
    data = bytearray()
    doc = dict(asset={"version": "2.0"}, bufferViews=[], accessors=[])

    def view(blob):
        data.extend(bytes(-len(data) % 4))
        index = len(doc["bufferViews"])
        doc["bufferViews"].append(dict(buffer=0, byteOffset=len(data), byteLength=len(blob)))
        data.extend(blob)
        return index

    def accessor(kind, component, count, blob):
        index = len(doc["accessors"])
        doc["accessors"].append(dict(type=kind, componentType=component, count=count, bufferView=view(blob)))
        return index

    attrs = dict(POSITION=accessor("VEC3", 5126, 3, bytes(36)),
                 NORMAL=accessor("VEC3", 5126, 3, bytes(36)),
                 TEXCOORD_0=accessor("VEC2", 5126, 3, bytes(24)),
                 JOINTS_0=accessor("VEC4", 5121, 3, bytes(12)),
                 WEIGHTS_0=accessor("VEC4", 5126, 3, struct.pack("<4f", 1, 0, 0, 0)*3))
    indices = accessor("SCALAR", 5121, 3, bytes(range(3)))
    doc.update(scene=0, scenes=[dict(nodes=[0, 1])], nodes=[dict(mesh=0, skin=0), dict(name="hand.L", children=[2]), dict(name="hand.R")],
               skins=[dict(joints=[1, 2])], meshes=[dict(primitives=[dict(attributes=attrs, indices=indices, material=0)])])
    payload = b'\x2f'+bytes(4)
    webp = b'WEBPVP8L'+struct.pack('<I', len(payload))+payload+b'\0'
    doc["images"] = [dict(mimeType="image/webp", bufferView=view(b'RIFF'+struct.pack('<I', len(webp))+webp)) for _ in range(3)]
    doc["textures"] = [dict(extensions={"EXT_texture_webp": dict(source=i)}) for i in range(3)]
    doc["materials"] = [dict(normalTexture=dict(index=0), occlusionTexture=dict(index=1),
                             pbrMetallicRoughness=dict(baseColorTexture=dict(index=2), metallicRoughnessTexture=dict(index=1)))]
    doc["buffers"] = [dict(byteLength=len(data))]
    return doc, data


def pack(doc, data):
    raw = json.dumps(doc).encode()
    chunks = b''
    for kind, body, pad in [(b'JSON', raw, b' '), (b'BIN\0', data, b'\0')]:
        body = body + pad*(-len(body) % 4)
        chunks += struct.pack('<I4s', len(body), kind)+body
    return struct.pack('<4sII', b'glTF', 2, 12+len(chunks))+chunks


class ResourceTests(unittest.TestCase):
    def test_valid(self):
        validate_resources(pack(*fixture()))

    def test_skin_tree(self):
        for case in ('detached', 'unknown', 'wrong_root', 'cycle'):
            with self.subTest(case=case):
                doc, data = fixture()
                if case == 'detached':
                    doc['scenes'][0]['nodes'] = [0]
                elif case == 'cycle':
                    doc['nodes'][2]['children'] = [1]
                else:
                    doc['skins'][0]['skeleton'] = 9000 if case == 'unknown' else 2
                with self.assertRaises(ValueError):
                    validate_resources(pack(doc, data))

    def test_bad_resources(self):
        for case in ('length', 'uri', 'joint', 'normal', 'dimensions'):
            with self.subTest(case=case):
                doc, data = fixture()
                if case == 'uri':
                    doc['buffers'][0]['uri'] = 'side.bin'
                if case == 'joint':
                    doc['skins'][0]['joints'][0] = 50
                if case == 'normal':
                    del doc['materials'][0]['normalTexture']
                if case == 'dimensions':
                    offset = doc['bufferViews'][doc['images'][0]['bufferView']]['byteOffset']
                    struct.pack_into('<I', data, offset+21, 4095)
                blob = pack(doc, data)
                with self.assertRaises(ValueError):
                    validate_resources(blob[:-1] if case == 'length' else blob)


def animated_fixture():
    doc, data = fixture()
    ticks = [0, 9, 12, 15, 18, 24, 30, 36, 48, 60]
    for kind, blob in [('SCALAR', struct.pack('<10f', *(t/60 for t in ticks))), ('VEC3', bytes(120))]:
        data.extend(bytes(-len(data) % 4))
        doc['accessors'].append(dict(type=kind, componentType=5126, count=10, bufferView=len(doc['bufferViews'])))
        doc['bufferViews'].append(dict(buffer=0, byteOffset=len(data), byteLength=len(blob)))
        data.extend(blob)
    doc['buffers'][0]['byteLength'] = len(data)
    clips = {}
    events = dict(BasicAttack=dict(strike=9, ready=36), HeavyAttack=dict(strike=24), Rally=dict(release=12),
                  Hook=dict(release=18), Shield=dict(active=0), Dash=dict(launch=0, land=15),
                  Ultimate=dict(launch=30, land=48))
    names = 'Guard Run Backpedal StrafeLeft StrafeRight BasicAttack HeavyAttack Rally Hook Shield Dash Ultimate Hit Death'.split()
    doc['animations'] = []
    for i, name in enumerate(names):
        doc['animations'].append(dict(name=name, samplers=[dict(input=6, output=7)],
                                      channels=[dict(sampler=0, target=dict(node=1, path='translation'))]))
        clips[name] = dict(duration_s=1, duration_ticks=60, loop=i < 5, events=events.get(name, {}),
                           key_ticks=ticks, sections={"landing": [events[name]["land"], 60]} if name in ("Dash", "Ultimate") else {})
    doc['nodes'].extend([dict(name='grip.L'), dict(name='grip.R')])
    doc['nodes'][1]['children'].extend([3, 4])
    doc['skins'][0]['joints'].extend([3, 4])
    mask = ['hand.L', 'hand.R', 'grip.L', 'grip.R']
    grips = dict(left=['hand.L', 'grip.L'], right=['hand.R', 'grip.R'])
    return doc, data, dict(clips=clips, ticks_per_second=60, upper_body_mask=mask,
                           blending=dict(upper_body_mask=mask), joints=dict(grip_check=grips))


class MotionTests(unittest.TestCase):
    def test_motion(self):
        from validate_hargrim import validate
        doc, data, manifest = animated_fixture()
        validate(pack(doc, data), manifest)

    def test_invalid_motion(self):
        from validate_hargrim import validate
        for case in ('missing', 'duplicate', 'empty', 'duration', 'times', 'mask', 'grips', 'release', 'landing'):
            with self.subTest(case=case):
                doc, data, manifest = animated_fixture()
                if case == 'missing':
                    doc['animations'].pop()
                elif case == 'duplicate':
                    doc['animations'][0]['name'] = 'Death'
                elif case == 'empty':
                    doc['animations'][0]['channels'].clear()
                elif case == 'duration':
                    manifest['clips']['Run']['duration_s'] = 1.1
                elif case == 'times':
                    struct.pack_into('<f', data, doc['bufferViews'][-2]['byteOffset']+4, 0)
                elif case == 'mask':
                    manifest['upper_body_mask'] = ['unknown']
                elif case == 'grips':
                    del manifest['joints']['grip_check']['left']
                elif case == 'release':
                    manifest['clips']['Rally']['events']['release'] += 1
                else:
                    manifest['clips']['Ultimate']['events']['land'] += 1
                with self.assertRaises(ValueError):
                    validate(pack(doc, data), manifest)
