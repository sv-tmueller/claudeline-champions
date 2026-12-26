// Skerrow on the shared player, against her real export.
import { readFile } from 'node:fs/promises';
import { Button, createMatch, debug, parseArenaDef, step, type PlayerInput } from '@claudeline/sim';
import { Quaternion } from 'three';
import { describe, expect, it } from 'vitest';
import arena01Json from '../../../../data/test-arenas/arena01.json';
import { SKERROW_KIT } from '../test-kits';
import { Animator, TPS } from './animator';
import { checkChampion } from './champion-checks';
import { SKERROW } from './profile-skerrow';
import { Rig, type Manifest, type Pose } from './rig';
import { parseWithoutImages } from './test-asset';

checkChampion(SKERROW);

describe("an interrupted Reaper's Dance", () => {
  it('teleports nowhere', () => {
    for (let at = 1; at < 18; at++) {
      const state = createMatch(
        { teamSize: 2, players: (['A', 'A', 'B', 'B'] as const).map((team) => ({ championId: 'skerrow', team })) },
        parseArenaDef(arena01Json),
        1,
        [SKERROW_KIT],
      );
      const caster = state.champions[0]!;
      caster.energy = 100;
      const press: PlayerInput = { moveX: 0, moveY: 0, aimX: -500, aimY: 300, buttons: Button.F };
      const { x, y } = caster;
      const types: string[] = [];
      for (let tick = 0; tick < 30; tick++) {
        // An enemy's shot from a metre off, which stuns in this very step.
        if (tick === at) {
          debug.spawnProjectile(state, {
            ownerId: 2,
            x: caster.x + 1,
            y: caster.y,
            dirX: -1,
            dirY: 0,
            speed: 60,
            radius: 0.3,
            lifetimeTicks: 2,
            pierce: false,
            effects: [{ type: 'applyStatus', status: { type: 'stun', ticks: 5 } }],
          });
        }
        step(state, tick === 0 ? [press] : []);
        types.push(...state.events.map((event) => event.type));
      }
      expect(types, `stunned at ${at}`).toContain('castInterrupted');
      expect(types, `stunned at ${at}`).not.toContain('teleport');
      expect([caster.x, caster.y], `stunned at ${at}`).toEqual([x, y]);
    }
  });

  it('never plays on to the snap or the turn', async () => {
    const base = new URL('../../../../assets/realistic/skerrow/', import.meta.url);
    const manifest = JSON.parse(await readFile(new URL('skerrow.json', base), 'utf8')) as Manifest;
    const rig = new Rig(await parseWithoutImages(await readFile(new URL('skerrow.glb', base))), manifest);
    const qa = new Quaternion(),
      qb = new Quaternion();
    const apart = (a: Pose, b: Pose, j: number) => qa.fromArray(a.q, 4 * j).angleTo(qb.fromArray(b.q, 4 * j));
    for (let at = 1; at < 18; at++) {
      const cut = new Animator(rig, SKERROW);
      const guard = new Animator(rig, SKERROW);
      for (const animator of [cut, guard]) animator.update(20 / TPS);
      cut.play('ReapersDance');
      for (let i = 0; i < at; i++) for (const animator of [cut, guard]) animator.update(1 / TPS);
      const frozen = rig.pose();
      frozen.q.set(cut.out.q);
      const guardThen = rig.pose();
      guardThen.q.set(guard.out.q);
      cut.stop();
      // From here every joint only goes back: it is never farther from the guard than where it was cut off.
      for (let i = 0; i < 20; i++) {
        for (const animator of [cut, guard]) animator.update(1 / TPS);
        expect(cut.action).toBeNull();
        for (let j = 0; j < rig.n; j++) {
          expect(apart(cut.out, guard.out, j), `cut at ${at}, frame ${i}, ${rig.bones[j]!.name}`).toBeLessThan(
            apart(frozen, guardThen, j) + 0.03,
          );
        }
      }
    }
  });
});
