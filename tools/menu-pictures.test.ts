import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { outdated } from './menu-pictures.mjs';

const REPO = fileURLToPath(new URL('..', import.meta.url));
const hash = (...parts: string[]) => createHash('sha256').update(parts.join('')).digest('hex').slice(0, 16);

let root = '';
afterEach(() => rmSync(root, { recursive: true, force: true }));

function put(path: string, text: string) {
  mkdirSync(join(root, path, '..'), { recursive: true });
  writeFileSync(join(root, path), text);
}

/** Two champions and one arena, each with its model and its pictures. */
function folder() {
  root = mkdtempSync(join(tmpdir(), 'claudeline-pictures-'));
  const champions: Record<string, unknown> = {};
  for (const id of ['alpha', 'beta']) {
    put(`data/kits/${id}.json`, '{}');
    put(`assets/realistic/${id}/${id}.glb`, `${id} model`);
    put(`assets/realistic/${id}/${id}.json`, `${id} clips`);
    for (const kind of ['stand', 'bust']) put(`assets/menus/${id}-${kind}.webp`, 'picture');
    champions[id] = { model: hash(`${id} model`, `${id} clips`), stand: { w: 1, h: 1, feet: [0, 1], base: 1 } };
  }
  put('data/arenas/court.json', '{}');
  put('assets/models/arenas/court.glb', 'court model');
  put('assets/menus/court.webp', 'picture');
  put('assets/menus/pictures.json', JSON.stringify({ champions, arenas: { court: { model: hash('court model') } } }));
}

describe('the pictures of the menus', () => {
  it('every champion and arena has its pictures, drawn from the model as it is now', () => {
    expect(outdated(REPO)).toEqual([]);
  });

  it('names a changed model, a missing picture and a kit that is not listed, and nothing else', () => {
    folder();
    expect(outdated(root)).toEqual([]);
    put('assets/realistic/alpha/alpha.json', 'other clips');
    rmSync(join(root, 'assets/menus/beta-bust.webp'));
    put('data/kits/gamma.json', '{}');
    expect(outdated(root)).toEqual(['alpha', 'beta', 'gamma']);
  });

  it('names an arena whose model changed', () => {
    folder();
    put('assets/models/arenas/court.glb', 'another court');
    expect(outdated(root)).toEqual(['court']);
  });
});
