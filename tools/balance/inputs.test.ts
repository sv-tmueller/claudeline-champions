import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { HARNESS_KITS, loadInputs } from './inputs.ts';

const ROOT = new URL('../../', import.meta.url);

describe('the harness roster', () => {
  it('plays the listed kits of data/kits, in file order, and leaves out the kits not yet joined', () => {
    expect(HARNESS_KITS).toEqual([
      'brimwick',
      'durnhal',
      'hargrim',
      'lumeth',
      'ondrel',
      'quillon',
      'skerrow',
      'wrenna',
      'ysmeer',
    ]);
    const files = readdirSync(fileURLToPath(new URL('data/kits/', ROOT))).filter((n) => n.endsWith('.json'));
    expect(files).toContain('durnhal.json');
    expect(files).toContain('wrenna.json');
    expect(files).toContain('ysmeer.json');
    for (const id of HARNESS_KITS) expect(files).toContain(`${id}.json`);
    // A kit joins the harness in its own step, so the files outside the list are exactly the kits
    // built ahead of it. Ysmeer's kit file (roster-v3 step 4.2) joined at step 4.3 (v3 spec 9.3), so
    // none is left outside the list; the next kit file will be the first, and this line then names it.
    const unlisted = files.map((n) => n.replace(/\.json$/, '')).filter((id) => !HARNESS_KITS.includes(id));
    expect(unlisted).toEqual([]);
    expect(loadInputs(ROOT).kits.map((kit) => kit.id)).toEqual([...HARNESS_KITS]);
  });

  it('plays the arenas of data/arena-order.json, in its order, and all by id without the file', () => {
    expect(loadInputs(ROOT).arenas.map((arena) => arena.id)).toEqual(['quarry', 'lockworks', 'meridian']);
    const dir = mkdtempSync(join(tmpdir(), 'inputs-'));
    try {
      cpSync(fileURLToPath(new URL('data/kits/', ROOT)), join(dir, 'data', 'kits'), { recursive: true });
      cpSync(fileURLToPath(new URL('data/arenas/', ROOT)), join(dir, 'data', 'arenas'), { recursive: true });
      const root = pathToFileURL(`${dir}/`);
      expect(loadInputs(root).arenas.map((arena) => arena.id)).toEqual(['lockworks', 'meridian', 'quarry']);
      writeFileSync(join(dir, 'data', 'arena-order.json'), JSON.stringify(['quarry', 'lockworks']));
      expect(loadInputs(root).arenas.map((arena) => arena.id)).toEqual(['quarry', 'lockworks']);
      writeFileSync(join(dir, 'data', 'arena-order.json'), JSON.stringify([]));
      expect(() => loadInputs(root)).toThrow('Invalid arena order: the list is empty');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('plays the small test arenas, sorted by id and without a list, for the pinned matches', () => {
    const { arenas, orbs } = loadInputs(ROOT, 'test');
    expect(arenas.map((arena) => arena.id)).toEqual(['arena01', 'arena02', 'arena03']);
    expect([...orbs.keys()].sort()).toEqual(['arena01', 'arena02', 'arena03']);
  });

  it('loads the orb point of every arena from data/orbs.json', () => {
    const { orbs } = loadInputs(ROOT);
    expect([...orbs.keys()].sort()).toEqual(['lockworks', 'meridian', 'quarry']);
    expect(orbs.get('quarry')).toEqual({ x: 0, y: 2.5 });
    expect(orbs.get('lockworks')).toEqual({ x: 0, y: 0 });
    expect(orbs.get('meridian')).toEqual({ x: 0, y: 2.5 });
  });

  it('throws on a listed kit with no file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'inputs-'));
    try {
      mkdirSync(join(dir, 'data', 'kits'), { recursive: true });
      mkdirSync(join(dir, 'data', 'arenas'), { recursive: true });
      for (const id of HARNESS_KITS.slice(0, 3)) {
        cpSync(fileURLToPath(new URL(`data/kits/${id}.json`, ROOT)), join(dir, 'data', 'kits', `${id}.json`));
      }
      const root = pathToFileURL(`${dir}/`);
      expect(() => loadInputs(root)).toThrow(new Error('the harness kit lumeth has no file in data/kits'));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
