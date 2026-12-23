// Hargrim's poses, recorded from the sampler this player replaced (a51a01d). 1e-6 and not exact, since some math
// functions differ in the last bit between processors.
import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import { Animator } from './animator';
import { HARGRIM } from './profile-hargrim';
import { Rig } from './rig';
import { parseWithoutImages } from './test-asset';
import { runScript } from './test-pose-script';

it("replays Hargrim's recorded poses", async () => {
  const base = new URL('../../../../assets/realistic/hargrim/', import.meta.url);
  const gltf = await parseWithoutImages(await readFile(new URL('hargrim.glb', base)));
  const manifest = JSON.parse(await readFile(new URL('hargrim.json', base), 'utf8'));
  const { marks, data } = JSON.parse(await readFile(new URL('pose-fixture.json', import.meta.url), 'utf8'));
  const expected = new Float32Array(Uint8Array.from(Buffer.from(data, 'base64')).buffer);
  const rig = new Rig(gltf, manifest);
  const seen: string[] = [];
  let at = 0;
  let worst = 0;
  let where = '';
  runScript(new Animator(rig, HARGRIM), (pose, step) => {
    if (step.mark === undefined) return;
    seen.push(step.mark);
    for (const values of [pose.p, pose.q]) {
      for (let i = 0; i < values.length; i++) {
        const off = Math.abs(values[i]! - expected[at++]!);
        if (!(off <= worst)) {
          worst = off;
          where = step.mark;
        }
      }
    }
  });
  expect(seen).toEqual(marks);
  expect(at).toBe(expected.length);
  expect(worst, `largest difference, at ${where}`).toBeLessThanOrEqual(1e-6);
});
