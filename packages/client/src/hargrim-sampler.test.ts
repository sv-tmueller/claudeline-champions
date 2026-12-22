import { HargrimMotion } from './hargrim-motion';
import { readFile } from 'node:fs/promises';
import { Quaternion, Vector3 } from 'three';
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
  const authored = rig.pose();
  const weapon = rig.index.weapon!;
  const weaponRotation = (pose: typeof authored) => rig.modelQ(pose, weapon, new Quaternion()).normalize();
  expect(weaponRotation(anim.update(0)).angleTo(weaponRotation(rig.sample('Guard', 0, authored)))).toBeLessThan(0.001);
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
    const footStart = rig.modelP(anim.out, rig.index.footL!, new Vector3());
    for (let i = 0; i < 30; i++) {
      const pose = anim.update(1 / 60);
      for (const side of ['L', 'R']) {
        const palm = rig.modelP(pose, rig.index['palm_' + side]!, new Vector3());
        const grip = rig.modelP(pose, rig.index['grip_' + side]!, new Vector3());
        expect(palm.distanceTo(grip)).toBeLessThan(0.005);
      }
      if (i === 7) {
        expect(anim.phase).not.toBe(start);
        expect(rig.modelP(pose, rig.index.footL!, new Vector3()).distanceTo(footStart)).toBeGreaterThan(0.01);
      }
      if (i + 1 === (name === 'BasicAttack' ? 9 : 24)) {
        const contact = rig.sample(name, (i + 1) / 60, authored);
        expect(weaponRotation(pose).angleTo(weaponRotation(contact))).toBeLessThan(0.001);
      }
    }
  }
  anim.play('Death');
  const final = anim.update(2).q.slice();
  expect(anim.update(1).q).toEqual(final);
});

it('plays from event ticks, preserves event order, and lands each dash variant', async () => {
  const anim = new Animator(await fixture());
  const motion = new HargrimMotion(anim);
  for (const [slot, clip] of [
    ['Q', 'Rally'],
    ['E', 'Hook'],
    ['R', 'Shield'],
    ['M2', 'HeavyAttack'],
    ['M1', 'BasicAttack'],
  ] as const) {
    motion.cast(20, slot, false);
    expect(anim.action).toBe(clip);
  }
  motion.hit(22);
  motion.advance(29);
  expect(anim.action).toBe('BasicAttack');
  expect(anim.t * 60).toBeCloseTo(9);
  motion.interrupt(30);
  motion.hit(30);
  expect(anim.action).toBe('Hit');
  motion.cast(31, 'SPACE', false);
  motion.advance(45);
  expect(anim.t * 60).toBeCloseTo(11);
  motion.land(45);
  expect(anim.action).toBeNull();
  motion.cast(50, 'SPACE', true);
  motion.land(53);
  motion.advance(54);
  expect(anim.t * 60).toBeCloseTo(13);
  motion.advance(62);
  expect(anim.t * 60).toBeCloseTo(22);
  motion.cast(65, 'SPACE', true);
  motion.land(79);
  expect(anim.t * 60).toBeCloseTo(15);
  motion.cast(80, 'F', false);
  motion.land(127);
  expect(anim.t * 60).toBeCloseTo(48);
  motion.death(128);
  motion.hit(150);
  expect(anim.action).toBe('Death');
  motion.reset(180);
  expect(anim.action).toBeNull();
});
