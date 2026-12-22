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
    doc.update(nodes=[dict(mesh=0, skin=0), dict(name="hand.L"), dict(name="hand.R")],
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
