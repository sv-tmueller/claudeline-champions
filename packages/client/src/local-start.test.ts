/// <reference types="vite/client" />
// local-start.ts reads `import.meta.env`, and tsconfig.tools.json, which typechecks the tests, has no Vite types.
import { parseArenaDef } from '@claudeline/sim';
import { Group } from 'three';
import { describe, expect, it } from 'vitest';
import arena01Json from '../../../data/test-arenas/arena01.json';
import { startLocal } from './local-start';
import { STEP_MS } from './loop';
import { fakePage } from './test-page';
import { TEST_KITS } from './test-kits';

// The local start driven through a fake page: the real sim and bots, one frame a tick, over the fake canvas
// whose attributes are the hooks. The human stands still, so the bots decide the round.

const ANIM_HOOKS = ['data-anim0', 'data-anim1', 'data-anim2', 'data-anim3'];

describe('the countdown of a local match', () => {
  it('has everyone up and the start zoom from its first step', { timeout: 60_000 }, async () => {
    const fake = fakePage();
    // Champions with no model, so the clip hooks are written.
    fake.page.loadViews = (_arena, ids) =>
      Promise.resolve({ champions: ids.map(() => new Group()), rigs: ids.map(() => null) });
    await startLocal(fake.page, {
      launch: { scene: 'match', champion: 'hargrim', difficulty: 'normal', arena: 'arena01', teamSize: 2 },
      arena: parseArenaDef(arena01Json),
      kits: TEST_KITS,
      orb: undefined,
      devLaunch: undefined,
    });
    const hooks = fake.canvas.attributes;
    let frames = 0;
    const frame = (): void => {
      fake.nowMs = frames++ * STEP_MS;
      fake.loop()!(fake.nowMs);
    };
    const fell = new Set<string>();
    while (!(hooks['data-phase'] === 'warmup' && hooks['data-round'] === '1')) {
      frame();
      for (const hook of ANIM_HOOKS) if (hooks[hook] === 'Death') fell.add(hook);
      // A zoom the player chose in the round, which the countdown takes back.
      if (hooks['data-phase'] === 'roundEnd') fake.page.cameraRig.zoom = 1;
      if (frames > 20_000) throw new Error('round 1 never ended');
    }
    expect(fell.size).toBeGreaterThan(0);
    expect(ANIM_HOOKS.map((hook) => hooks[hook])).toEqual(['Idle', 'Idle', 'Idle', 'Idle']);
    expect([fake.page.cameraRig.zoom, hooks['data-zoom']]).toEqual([0.4, '0.4']);
  });
});
