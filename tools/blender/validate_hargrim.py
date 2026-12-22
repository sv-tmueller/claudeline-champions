"""Validate the self-contained Hargrim browser export with the standard library."""
import json
import math
import struct


MAX_BYTES = 8 * 1024 * 1024
FORMATS = {5121: 'B', 5123: 'H', 5125: 'I', 5126: 'f'}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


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
    return json.loads(chunks[0]), memoryview(chunks[1])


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
        require(integer(count, 1) and integer(start) and integer(stride, record.size)
                and start + (count-1)*stride + record.size <= len(view), f'accessor {index} outside view')
        return (record.unpack_from(view, start+i*stride) for i in range(count))

    def resources(self):
        doc = self.doc
        mesh, = doc['meshes']
        primitive, = mesh['primitives']
        attached = [node for node in doc['nodes'] if 'mesh' in node]
        require(len(attached) == 1 and attached[0]['mesh'] == 0 and attached[0]['skin'] == 0, 'expected skinned mesh')
        skin, = doc['skins']
        joints = skin['joints']
        require(0 < len(joints) <= 64 and len(set(joints)) == len(joints), 'invalid skin joint list')
        for joint in joints:
            ref(doc['nodes'], joint, 'joint')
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
