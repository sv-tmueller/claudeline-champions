// A teleport on screen (R3): from its own tick on the champion, her health bar and the camera are at the destination,
// classic and realistic. The frames here are the game's own, 16 ms apart, so that a frame falls inside a tick and not on
// its end: with a whole tick per frame the place on the way there is never drawn.
import { expect, test, type Page } from '@playwright/test';
import type { PerspectiveCamera, Scene, Sprite } from 'three';
import { STEPPED_TIMEOUT_MS, aimAt, drawn, frames, framesUntil, hooks, open, tickOf, toRound, walkTo } from './realistic-support';
import { FOG_OFF, watchProblems } from './support';

/** Where champion 0's health bar and the camera stand, in three's frame (sim y is -z). */
const barAndCamera = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { observedScenes: Scene[]; observedCamera: PerspectiveCamera };
    for (const scene of w.observedScenes) {
      // The bar group holds the backs and fills first, in champion id order; a back draws at order 3.
      const group = scene.children.find((child) => (child.children[0] as Sprite | undefined)?.isSprite && child.children[0]!.renderOrder === 3);
      if (group) return { barZ: group.children[0]!.position.z, cameraZ: w.observedCamera.position.z };
    }
    throw new Error('no bars');
  });

for (const look of ['classic', 'realistic'] as const) {
  test(`a ${look} Quillon, her bar and the camera are never between the start and the landing of a Skip`, async ({ page }) => {
    test.setTimeout(STEPPED_TIMEOUT_MS);
    const { problems } = watchProblems(page);
    await open(page, `/?scene=sandbox&champion=quillon${FOG_OFF}${look === 'realistic' ? '&graphics=realistic' : ''}`);
    await toRound(page);
    // South of the low wall at y = 5, which a skip crosses.
    await walkTo(page, 'KeyW', 'p0y', (cm) => cm >= 320);
    await walkTo(page, 'KeyD', 'p0x', (cm) => cm >= -600);
    const place = async () => Number((await hooks(page))['p0y']) / 100;
    const from = await place();
    await aimAt(page, Number((await hooks(page))['p0x']) / 100, from + 8);
    await frames(page);
    for (let k = 0; k < 11; k++) await page.clock.runFor(16);
    await page.keyboard.down('Space');
    const seen: { tick: number; sim: number; view: number; barZ: number; cameraZ: number }[] = [];
    for (let k = 0; k < 8; k++) {
      await page.clock.runFor(16);
      seen.push({ tick: await tickOf(page), sim: await place(), view: (await drawn(page, 0)).y, ...(await barAndCamera(page)) });
    }
    await page.keyboard.up('Space');
    const last = seen.at(-1)!;
    expect(last.sim - from, 'she skipped').toBeGreaterThan(3);
    const skipped = seen.findIndex((frame) => frame.sim !== from);
    expect(skipped, 'a frame before the skip').toBeGreaterThan(0);
    let worst = 0;
    for (const [i, frame] of seen.entries()) {
      // Before the tick of the skip everything stands at the start, from it on at the landing.
      const at = i < skipped ? seen[0]! : last;
      for (const key of ['view', 'barZ', 'cameraZ'] as const) {
        worst = Math.max(worst, Math.abs(frame[key] - at[key]));
        expect(Math.abs(frame[key] - at[key]), `${key} at tick ${frame.tick}`).toBeLessThan(0.02);
      }
    }
    console.log(`${look} skip from y ${from} to ${last.sim}: farthest from start or landing ${(worst * 100).toFixed(2)} cm`);
    expect(problems).toEqual([]);
  });
}
