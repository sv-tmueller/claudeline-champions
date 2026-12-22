import { readFile } from 'node:fs/promises';
import { Group, SkinnedMesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it, vi } from 'vitest';
import { loadViews } from './load-views';
import { opensSelect } from './launch';

it('starts the match from the opt-in address', () => {
  expect(opensSelect('?hargrim=realistic', [])).toBe(false);
});

it.each(['classic', 'failed', 'realistic'])('binds duplicate %s slots with one asset request', async (mode) => {
  const load = vi.fn(async (url: string) => {
    const bytes = await readFile(new URL('../../../assets/' + url, import.meta.url));
    return new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  });
  const optional = vi.fn(async () => mode === 'failed' ? undefined : {
    clone: () => ({ root: new Group(), mesh: new SkinnedMesh(), motion: {} as import('./hargrim-motion').HargrimMotion }),
    dispose: vi.fn(),
  });
  const views = await loadViews('arena01', ['hargrim', 'hargrim'], mode !== 'classic', load, optional);
  expect(optional.mock.calls.length).toBe(mode === 'classic' ? 0 : 1);
  expect(load.mock.calls.length).toBe(mode === 'realistic' ? 1 : 2);
  expect(views.champions[0]).not.toBe(views.champions[1]);
  expect(views.rigs[0] === null).toBe(mode === 'realistic');
  expect(views.hargrimRigs?.size ?? 0).toBe(mode === 'realistic' ? 2 : 0);
});
