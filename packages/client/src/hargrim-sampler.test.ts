import { readFile } from 'node:fs/promises';
import { Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { Animator, Rig } from './hargrim-sampler';

async function fixture() {
  const base = new URL('../../../assets/realistic/hargrim/', import.meta.url);
  const bytes = await readFile(new URL('hargrim.glb', base));
  const size = bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.toString('utf8', 20, 20 + size));
  // Keep the skin, hierarchy and exact binary animation tracks. Node has no image decoder.
  for (const primitive of json.meshes[0].primitives) delete primitive.material;
  const header = Buffer.from(JSON.stringify(json));
  const padded = Math.ceil(header.length / 4) * 4;
  const glb = Buffer.concat([
    bytes.subarray(0, 20),
    header,
    Buffer.alloc(padded - header.length, 32),
    bytes.subarray(20 + size),
  ]);
  glb.writeUInt32LE(glb.length, 8);
  glb.writeUInt32LE(padded, 12);
  const asset = await new GLTFLoader().parseAsync(Uint8Array.from(glb).buffer, '');
  const manifest = JSON.parse(await readFile(new URL('hargrim.json', base), 'utf8'));
  return new Rig(asset, manifest);
}

it('keeps both palms on the hammer through moving strikes and holds the last death frame', async () => {
  const rig = await fixture();
  const anim = new Animator(rig);
  anim.update(0);
  for (const [direction, name] of [
    [0, 'BasicAttack'],
    [1, 'HeavyAttack'],
    [2, 'BasicAttack'],
  ] as const) {
    anim.velocity(direction === 0 ? 5.5 : direction === 2 ? -5.5 : 0, direction === 1 ? 5.5 : 0);
    for (let i = 0; i < 35; i++) anim.update(1 / 60);
    expect(anim.gait).toBe(direction);
    anim.play(name);
    const start = anim.phase;
    for (let i = 0; i < 30; i++) {
      const pose = anim.update(1 / 60);
      for (const side of ['L', 'R']) {
        const palm = rig.modelP(pose, rig.index['palm_' + side]!, new Vector3());
        const grip = rig.modelP(pose, rig.index['grip_' + side]!, new Vector3());
        expect(palm.distanceTo(grip)).toBeLessThan(0.005);
      }
      if (i === 2) expect(anim.phase).not.toBe(start);
    }
  }
  anim.play('Death');
  const final = anim.update(2).q.slice();
  expect(anim.update(1).q).toEqual(final);
});
