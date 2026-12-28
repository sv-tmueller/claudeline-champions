// Brimwick on the shared player, against her real export.
import { readFile } from 'node:fs/promises';
import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Animator, TPS } from './animator';
import { checkChampion } from './champion-checks';
import { BRIMWICK } from './profile-brimwick';
import { Rig, type Manifest } from './rig';
import { parseWithoutImages } from './test-asset';

// The step moves her at once and cuts to its clip without a fade, so the frame that enters it is no joint jump.
checkChampion(BRIMWICK, { teleports: ['FlareStep'] });

describe('Brimwick', () => {
  const load = async () => {
    const base = new URL('../../../../assets/realistic/brimwick/', import.meta.url);
    const manifest = JSON.parse(await readFile(new URL('brimwick.json', base), 'utf8')) as Manifest;
    return new Rig(await parseWithoutImages(await readFile(new URL('brimwick.glb', base))), manifest);
  };

  it('is in the first frame of the Flare Step on the frame she casts it, standing or running', async () => {
    const rig = await load();
    for (const speed of [0, 5.5]) {
      const animator = new Animator(rig, BRIMWICK);
      animator.velocity(speed, 0);
      animator.update(20 / TPS);
      animator.play('FlareStep');
      animator.update(0);
      const first = rig.sample('FlareStep', 0, rig.pose());
      for (let j = 0; j < rig.n; j++) {
        // As rotations: a quaternion and its negative are one rotation.
        const turn = new Quaternion().fromArray(animator.out.q, 4 * j).angleTo(new Quaternion().fromArray(first.q, 4 * j));
        expect(turn, `${rig.bones[j]!.name} at ${speed} m/s`).toBeLessThan(1e-6);
      }
      for (let i = 0; i < first.p.length; i++) expect(animator.out.p[i], `at ${speed} m/s`).toBeCloseTo(first.p[i]!, 12);
    }
  });

  it('throws the Grand Finale from between her palms, not from the right one', async () => {
    const rig = await load();
    const pose = rig.sample('GrandFinale', 60 / TPS, rig.pose());
    const at = (name: string) => rig.modelP(pose, rig.index[name]!, new Vector3());
    const right = at('palm_R');
    const between = at('palm_L').add(right).multiplyScalar(0.5);
    expect(rig.manifest.clips['GrandFinale']!.launch?.midpoint_of).toEqual(['palm_L', 'palm_R']);
    expect(between.distanceTo(right)).toBeCloseTo(0.106, 3);
  });
});
