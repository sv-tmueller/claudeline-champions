import contextlib
import copy
import io
import json
import shutil
import struct
import tempfile
import unittest
from pathlib import Path

from validate_realistic import main, normalise, validate, validate_resources

REPO = Path(__file__).resolve().parents[2]


def load_kit(champion):
    return json.loads((REPO / 'data' / 'kits' / f'{champion}.json').read_text(encoding='utf-8'))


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
    doc['nodes'].extend([dict(name='grip.L'), dict(name='grip.R'), dict(name='root')])
    doc['nodes'][1]['children'].extend([3, 4, 5])
    doc['skins'][0]['joints'].extend([3, 4, 5])
    mask = ['hand.L', 'hand.R', 'grip.L', 'grip.R']
    grips = dict(left=['hand.L', 'grip.L'], right=['hand.R', 'grip.R'])
    return doc, data, dict(clips=clips, ticks_per_second=60, upper_body_mask=mask,
                           blending=dict(upper_body_mask=mask), joints=dict(grip_check=grips))


class MotionTests(unittest.TestCase):
    def test_motion(self):
        doc, data, manifest = animated_fixture()
        validate(pack(doc, data), manifest, load_kit('hargrim'))

    def test_invalid_motion(self):
        for case in ('missing', 'duplicate', 'empty', 'duration', 'times', 'mask', 'grips', 'release', 'landing',
                     'no_land', 'no_ready', 'blending_mask'):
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
                elif case == 'no_land':
                    del manifest['clips']['Dash']['events']['land']
                elif case == 'no_ready':
                    del manifest['clips']['BasicAttack']['events']['ready']
                elif case == 'blending_mask':
                    del manifest['blending']['upper_body_mask']
                else:
                    manifest['clips']['Ultimate']['events']['land'] += 1
                with self.assertRaises(ValueError):
                    validate(pack(doc, data), manifest, load_kit('hargrim'))


PACKAGES = REPO / 'assets' / 'realistic'
KITS = REPO / 'data' / 'kits'


def real(champion):
    folder = PACKAGES / champion
    return ((folder / f'{champion}.glb').read_bytes(),
            json.loads((folder / f'{champion}.json').read_text(encoding='utf-8')))


def rewrite(blob, edit):
    """Repack a GLB after `edit(doc, binary)` changed its JSON chunk or binary chunk."""
    size = struct.unpack_from('<I', blob, 12)[0]
    doc = json.loads(blob[20:20+size])
    binary = bytearray(blob[28+size:])
    edit(doc, binary)
    return pack(doc, binary)


class RealPackageTests(unittest.TestCase):
    def test_real_exports_pass(self):
        for champion in ('hargrim', 'quillon'):
            with self.subTest(champion=champion):
                blob, manifest = real(champion)
                original = copy.deepcopy(manifest)
                validate(blob, manifest, load_kit(champion))
                self.assertEqual(manifest, original)

    def test_only_hargrim_is_normalised(self):
        quillon = real('quillon')[1]
        self.assertEqual(normalise(quillon, 'quillon'), quillon)
        hargrim = normalise(real('hargrim')[1], 'hargrim')
        self.assertEqual(hargrim['actions'],
                         dict(M1='BasicAttack', M2='HeavyAttack', EX_M2='HeavyAttack', SPACE='Dash', EX_SPACE='Dash',
                              Q='Rally', E='Hook', R='Shield', F='Ultimate'))
        self.assertEqual(hargrim['clips']['BasicAttack']['events'], dict(fire=9, ready=36))
        self.assertEqual(hargrim['clips']['Ultimate']['events'], dict(fire=30, land=48))
        self.assertEqual(hargrim['attachment']['grip_check']['left'], ['palm_L', 'grip_L'])
        self.assertEqual(hargrim['attachment']['left_hand_target'], 'handL_target')

    def test_broken_manifest(self):
        blob, quillon = real('quillon')
        kit = load_kit('quillon')
        joints = quillon['upper_body_mask'] + quillon['blending']['lower_body']

        def edit_clip(clip, key, value):
            return lambda m: m['clips'][clip].__setitem__(key, value)

        cases = {
            'lance_fire': (lambda m: m['clips']['Lance']['events'].__setitem__('fire', 37), r'E \(Lance\).*fire'),
            'no_ex_e': (lambda m: m['actions'].pop('EX_E'), 'EX_E'),
            'extra_ex_q': (lambda m: m['actions'].__setitem__('EX_Q', 'SnareOrb'), 'EX_Q'),
            'ex_shares_base_clip': (lambda m: m['actions'].__setitem__('EX_E', 'RodBolt'), 'EX_E.*RodBolt'),
            'base_shares_clip': (lambda m: m['actions'].__setitem__('M2', 'RodBolt'), 'M2.*RodBolt'),
            'no_skip_clip': (lambda m: m['clips'].pop('Skip'), 'Skip'),
            'anchor': (lambda m: m['clips']['Lance']['launch'].__setitem__('anchor', 'nowhere'), 'Lance.*nowhere'),
            'launch_tick': (lambda m: m['clips']['Lance']['launch'].__setitem__('tick', 35), 'Lance.*launch'),
            'mask_all': (lambda m: m.__setitem__('upper_body_mask', joints), 'upper_body_mask'),
            'mask_repeat': (lambda m: m['upper_body_mask'].append('hat'), 'upper_body_mask.*hat'),
            'free_ticks': (edit_clip('SnareOrb', 'left_hand_free_ticks', [0, 60]), 'SnareOrb'),
            'release_ranges': (lambda m: m['hand_release_ranges'].pop('HushWard'), 'HushWard'),
            'id': (lambda m: m.__setitem__('id', 'lumeth'), 'lumeth'),
            'triangles': (lambda m: m.__setitem__('triangles', 1), 'triangles'),
            'glb_bytes': (lambda m: m.__setitem__('glb_bytes', 1), 'glb_bytes'),
            'attachment_parent': (lambda m: m['attachment']['rod_tip'].__setitem__('parent', 'handL'), 'rod_tip'),
            'grip_joint': (lambda m: m['attachment']['grip_check']['left'].__setitem__(0, 'nowhere'), 'nowhere'),
            'target_joint': (lambda m: m['attachment'].__setitem__('left_hand_target', 'nowhere'), 'nowhere'),
            'right_release_range': (lambda m: m['hand_release_ranges'].__setitem__(
                'BindShot', dict(hand='right', free_ticks=[18, 90])), 'BindShot: invalid free_ticks'),
            'right_release_clip': (lambda m: m['hand_release_ranges'].__setitem__(
                'Spear', dict(hand='right', free_ticks=[1, 2])), 'Spear is not a clip'),
            'no_grip_side': (lambda m: m['attachment'].__setitem__('grip_check', {}), 'grip_check'),
            'target_without_left_grip': (lambda m: m['attachment']['grip_check'].pop('left'), 'left_hand_target'),
            'land_without_dash': (lambda m: m['clips']['Skip']['events'].__setitem__('land', 3), 'Skip.*land'),
        }
        for case, (edit, message) in cases.items():
            with self.subTest(case=case):
                manifest = copy.deepcopy(quillon)
                edit(manifest)
                with self.assertRaisesRegex(ValueError, message):
                    validate(blob, manifest, kit)

    def test_launch_and_free_ticks(self):
        blob, quillon = real('quillon')
        kit = load_kit('quillon')
        length = quillon['clips']['Lance']['duration_ticks']

        def midpoint(value):
            return lambda clip: clip['launch'].__setitem__('midpoint_of', value)

        def field(key, value):
            return lambda clip: clip.__setitem__(key, value)

        cases = {
            'midpoint_text': (midpoint('palm_L'), 'Lance.*midpoint_of'),
            'midpoint_one': (midpoint(['palm_L']), 'Lance.*midpoint_of'),
            'midpoint_three': (midpoint(['palm_L', 'palm_R', 'rod_tip']), 'Lance.*midpoint_of'),
            'midpoint_same': (midpoint(['palm_L', 'palm_L']), 'Lance.*midpoint_of'),
            'midpoint_first': (midpoint(['nowhere', 'palm_R']), 'Lance.*nowhere'),
            'midpoint_second': (midpoint(['palm_L', 'nowhere']), 'Lance.*nowhere'),
            'string_late': (field('string_free_ticks', [6, length + 1]), 'Lance.*string_free_ticks'),
            'string_shape': (field('string_free_ticks', [[6, 9]]), 'Lance.*string_free_ticks'),
            'hand_late': (field('hand_free_ticks', {'right': [6, length + 1]}), 'Lance.*hand_free_ticks'),
            'hand_early': (field('hand_free_ticks', {'left': [-1, 6]}), 'Lance.*hand_free_ticks'),
            'hand_list': (field('hand_free_ticks', [6, 9]), 'Lance.*hand_free_ticks'),
        }
        for case, (edit, message) in cases.items():
            with self.subTest(case=case):
                manifest = copy.deepcopy(quillon)
                edit(manifest['clips']['Lance'])
                with self.assertRaisesRegex(ValueError, message):
                    validate(blob, manifest, kit)
        good = copy.deepcopy(quillon)
        lance = good['clips']['Lance']
        midpoint(['palm_L', 'palm_R'])(lance)
        lance['string_free_ticks'] = [5.5, length]
        lance['hand_free_ticks'] = {'right': [0, 6], 'left': [6, length]}
        validate(blob, good, kit)

    def test_death_may_end_the_free_string_one_tick_past_it(self):
        blob, quillon = real('quillon')
        kit = load_kit('quillon')
        death = quillon['clips']['Death']
        death['string_free_ticks'] = [1.5, death['duration_ticks'] + 1]
        validate(blob, quillon, kit)
        death['string_free_ticks'] = [1.5, death['duration_ticks'] + 2]
        with self.assertRaisesRegex(ValueError, 'Death.*string_free_ticks'):
            validate(blob, quillon, kit)

    def test_broken_glb(self):
        blob, quillon = real('quillon')
        kit = load_kit('quillon')
        quillon.pop('glb_bytes')

        def animation(doc, name):
            return next(a for a in doc['animations'] if a['name'] == name)

        def not_a_joint(doc, data):
            target = next(i for i in range(len(doc['nodes'])) if i not in doc['skins'][0]['joints'])
            animation(doc, 'Lance')['channels'][0]['target']['node'] = target

        def non_finite(doc, data):
            lance = animation(doc, 'Lance')
            channel = next(c for c in lance['channels'] if c['target']['path'] == 'rotation')
            accessor = doc['accessors'][lance['samplers'][channel['sampler']]['output']]
            offset = doc['bufferViews'][accessor['bufferView']].get('byteOffset', 0) + accessor.get('byteOffset', 0)
            struct.pack_into('<f', data, offset, float('nan'))

        def misaligned(doc, data):
            lance = animation(doc, 'Lance')
            accessor = doc['accessors'][lance['samplers'][0]['input']]
            accessor['byteOffset'] = accessor.get('byteOffset', 0) + 2
            accessor['count'] -= 1

        def guard_translation(edit):
            def change(doc, data):
                guard = animation(doc, 'Guard')
                channel = next(c for c in guard['channels'] if c['target']['path'] == 'translation')
                edit(doc, data, channel, guard['samplers'][channel['sampler']])
            return change

        def cubic(doc, data, channel, sampler):
            # A valid spline: every key's value between two zero tangents.
            values = doc['accessors'][sampler['output']]
            start = doc['bufferViews'][values['bufferView']].get('byteOffset', 0) + values.get('byteOffset', 0)
            data.extend(bytes(-len(data) % 4))
            rows = b''.join(bytes(12) + data[i:i+12] + bytes(12) for i in range(start, start + 12*values['count'], 12))
            sampler.update(interpolation='CUBICSPLINE', output=len(doc['accessors']))
            doc['accessors'].append(dict(type='VEC3', componentType=5126, count=3*values['count'],
                                         bufferView=len(doc['bufferViews'])))
            doc['bufferViews'].append(dict(buffer=0, byteOffset=len(data), byteLength=len(rows)))
            data.extend(rows)
            doc['buffers'][0]['byteLength'] = len(data)

        def node(key, value):
            return lambda doc, data: doc['nodes'][doc['skins'][0]['joints'][3]].__setitem__(key, value)

        cases = {
            'misaligned': (misaligned, 'not aligned'),
            'nan_translation': (node('translation', [float('nan'), 0, 0]), 'NaN'),
            'infinite_scale': (node('scale', [1, float('inf'), 1]), 'Infinity'),
            'huge_translation': (node('translation', [10 ** 400, 0, 0]), 'translation'),
            'text_translation': (node('translation', 'abc'), 'translation'),
            'short_rotation': (node('rotation', [0, 0, 1]), 'rotation'),
            'boolean_scale': (node('scale', [True, 1, 1]), 'scale'),
            'renamed': (lambda d, b: animation(d, 'Lance').__setitem__('name', 'Spear'), 'Lance'),
            'twice': (lambda d, b: animation(d, 'Hit').__setitem__('name', 'Lance'), 'Lance'),
            'image_uri': (lambda d, b: d['images'][0].__setitem__('uri', 'side.webp'), 'embedded WebP'),
            'draco': (lambda d, b: d['extensionsRequired'].append('KHR_draco_mesh_compression'),
                      'KHR_draco_mesh_compression'),
            'not_a_joint': (not_a_joint, 'Lance'),
            'non_finite': (non_finite, 'Lance'),
            'weights_track': (guard_translation(lambda d, b, channel, s: channel['target'].__setitem__('path', 'weights')),
                              'Guard: .*weights'),
            'step': (guard_translation(lambda d, b, c, sampler: sampler.__setitem__('interpolation', 'STEP')),
                     'Guard: .*STEP'),
            'cubic_spline': (guard_translation(cubic), 'Guard: .*CUBICSPLINE'),
        }
        for case, (edit, message) in cases.items():
            with self.subTest(case=case):
                with self.assertRaisesRegex(ValueError, message):
                    validate(rewrite(blob, edit), copy.deepcopy(quillon), kit)
        validate(rewrite(blob, lambda d, b: None), quillon, kit)

    def test_scale_track(self):
        # A clip may scale a prop away, such as an arrow in flight.
        blob, manifest = real('quillon')

        def edit(doc, data):
            guard = next(a for a in doc['animations'] if a['name'] == 'Guard')
            next(c for c in guard['channels'] if c['target']['path'] == 'translation')['target']['path'] = 'scale'
        del manifest['glb_bytes']
        validate(rewrite(blob, edit), manifest, load_kit('quillon'))

    def test_no_hand_constraint(self):
        blob, manifest = real('quillon')
        del manifest['attachment']['grip_check']
        del manifest['attachment']['left_hand_target']
        validate(blob, manifest, load_kit('quillon'))

    def test_ability_on_a_common_clip(self):
        # The reviewed case: the ability's own clip is gone everywhere, and the common clip has the right fire tick.
        blob, quillon = real('quillon')
        kit = load_kit('quillon')
        for ability, own, common in (('R', 'HushWard', 'Guard'), ('SPACE', 'Skip', 'Hit'), ('R', 'HushWard', 'Death')):
            with self.subTest(ability=ability, common=common):
                manifest = copy.deepcopy(quillon)
                del manifest['glb_bytes'], manifest['clips'][own]
                manifest['hand_release_ranges'].pop(own, None)
                manifest['actions'][ability] = common
                manifest['clips'][common]['events']['fire'] = 0

                def edit(doc, data):
                    doc['animations'] = [a for a in doc['animations'] if a['name'] != own]
                with self.assertRaisesRegex(ValueError, f'{ability}: {common} is not an action clip'):
                    validate(rewrite(blob, edit), manifest, kit)

    def test_one_handed(self):
        blob, manifest = real('quillon')
        del manifest['attachment']['grip_check']['left']
        del manifest['attachment']['left_hand_target']
        validate(blob, manifest, load_kit('quillon'))

    def test_right_hand_release(self):
        blob, manifest = real('quillon')
        manifest['hand_release_ranges']['BindShot'] = dict(hand='right', free_ticks=[18, 30], regrip=30)
        validate(blob, manifest, load_kit('quillon'))

    def test_kit_timing(self):
        blob, manifest = real('quillon')
        kit = load_kit('quillon')
        kit['slots']['M1']['windupTicks'] = 7
        with self.assertRaisesRegex(ValueError, r'M1 \(RodBolt\).*fire'):
            validate(blob, manifest, kit)


class CommandTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)

    def run_main(self, packages):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = main([str(packages), str(KITS)])
        return code, out.getvalue().splitlines(), err.getvalue().splitlines()

    def packages(self, *champions):
        folder = Path(tempfile.mkdtemp(dir=self.root))
        for champion in champions:
            shutil.copytree(PACKAGES / champion, folder / champion)
        return folder

    def test_real_packages(self):
        code, out, err = self.run_main(self.packages('hargrim', 'quillon'))
        self.assertEqual((code, err), (0, []))
        self.assertEqual(out, ['OK hargrim: 40519 triangles, 51 joints, 14 clips, 4358004 bytes',
                               'OK quillon: 37152 triangles, 56 joints, 16 clips, 4045456 bytes'])

    def assert_fails(self, packages, *messages):
        code, _, err = self.run_main(packages)
        self.assertEqual(code, 1)
        self.assertEqual(len(err), len(messages), err)
        for line, message in zip(err, messages):
            self.assertRegex(line, message)

    def test_empty_and_missing_directory(self):
        self.assert_fails(self.packages(), 'no packages')
        self.assert_fails(self.root / 'nowhere', 'nowhere')

    def test_broken_folders(self):
        folder = self.packages('quillon')
        (folder / 'quillon' / 'quillon.json').unlink()
        self.assert_fails(folder, 'quillon.json')
        folder = self.packages('quillon')
        (folder / 'quillon' / 'notes.py').write_text('')
        (folder / 'stray.txt').write_text('')
        self.assert_fails(folder, 'notes.py', 'stray.txt')
        folder = self.packages('quillon')
        (folder / 'quillon').rename(folder / 'nobody')
        for suffix in ('glb', 'json'):
            (folder / 'nobody' / f'quillon.{suffix}').rename(folder / 'nobody' / f'nobody.{suffix}')
        self.assert_fails(folder, 'nobody')

    def test_broken_files(self):
        manifest = real('quillon')[1]

        def text(**changes):
            return json.dumps({**manifest, **changes})

        cases = {
            'truncated': ('glb', real('quillon')[0][:1000], 'GLB'),
            'duplicate_key': ('json', text().replace('{', '{"version": "1", ', 1), 'duplicate key.*version'),
            'nan': ('json', text(extra=float('nan')), 'NaN'),
            'infinity': ('json', text(extra=float('-inf')), 'Infinity'),
            'overflow': ('json', text().replace('{', '{"extra": 1e999, ', 1), '1e999'),
            'not_an_object': ('json', '[]', 'object'),
            'deep': ('json', '[' * 100000, 'quillon'),
            'huge_duration': ('json', text(clips={**manifest['clips'],
                                                  'Hit': {**manifest['clips']['Hit'], 'duration_s': 10 ** 400}}), 'Hit|quillon'),
            'wrong_types': ('json', text(clips=[], actions=3), 'quillon'),
            'not_utf8': ('json', b'\xff\xfe\x00', 'quillon'),
        }
        for case, (suffix, content, message) in cases.items():
            with self.subTest(case=case):
                folder = self.packages('quillon')
                path = folder / 'quillon' / f'quillon.{suffix}'
                path.write_bytes(content if isinstance(content, bytes) else content.encode())
                self.assert_fails(folder, message)
