import { expect, test } from '@playwright/test';
import type { Scene, SkinnedMesh, MeshStandardMaterial } from 'three';
import { watchProblems } from './support';

for (const malformed of [false, true]) {
  test(malformed ? 'malformed Hargrim uses the classic match view' : 'realistic Hargrims share a download and play in 3v3', async ({ page }) => {
    test.setTimeout(120_000);
    const { problems } = watchProblems(page);
    const files: string[] = [];
    page.on('request', request => {
      const file = new URL(request.url()).pathname;
      if (file.endsWith('/hargrim.glb') || file === '/realistic/hargrim/hargrim.json') files.push(file);
    });
    await page.addInitScript(() => {
      const events = new EventTarget();
      const scenes: Scene[] = [];
      Object.assign(window, { __THREE_DEVTOOLS__: events, observedScenes: scenes });
      events.addEventListener('observe', event => {
        const object = (event as CustomEvent<Scene>).detail;
        if (object.isScene) scenes.push(object);
      });
    });
    if (malformed) await page.route('**/realistic/hargrim/hargrim.glb', route => route.fulfill({ body: 'invalid' }));
    await page.setViewportSize({ width: 640, height: 360 });
    await page.goto('/?hargrim=realistic&teamsize=3');
    const canvas = page.locator('canvas[data-phase="round"]');
    await canvas.waitFor();
    expect(await canvas.getAttribute('data-hargrim-views')).toBe(malformed ? null : '2');
    const meshes = await page.evaluate(() => {
      const skeletons = new Set();
      for (const scene of (window as unknown as { observedScenes: Scene[] }).observedScenes) {
        if (!scene.children.some(child => child.name === 'Champions')) continue;
        scene.traverse(object => {
          const mesh = object as SkinnedMesh;
          if (mesh.isSkinnedMesh && (mesh.material as MeshStandardMaterial).normalMap) skeletons.add(mesh.skeleton);
        });
      }
      return skeletons.size;
    });
    expect(meshes).toBe(malformed ? 0 : 2);
    const expected = ['/realistic/hargrim/hargrim.glb', '/realistic/hargrim/hargrim.json'];
    if (malformed) expected.push('/models/champions/hargrim.glb');
    expect(files.sort()).toEqual(expected.sort());
    const start = await canvas.getAttribute('data-p0x');
    await page.keyboard.down('KeyD');
    await expect(canvas).not.toHaveAttribute('data-p0x', start!);
    await page.keyboard.up('KeyD');
    await page.mouse.move(450, 180);
    await page.mouse.down();
    await expect(page.locator('[data-slot="M1"]')).toHaveAttribute('data-ready', 'false');
    await page.mouse.up();
    expect(problems).toEqual([]);
  });
}
