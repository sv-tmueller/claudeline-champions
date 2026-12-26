import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import type { networkInterfaces } from 'node:os';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadPage, networkAddresses } from '../src/page-files';

let dir = '';
let root = '';

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'claudeline-page-'));
  root = join(dir, 'dist');
  mkdirSync(join(root, 'models', 'arenas'), { recursive: true });
  writeFileSync(join(root, 'index.html'), '<!doctype html>');
  writeFileSync(join(root, 'models', 'arenas', 'a b.glb'), 'glb');
  writeFileSync(join(dir, 'secret.txt'), 'secret');
  // Links that lead out of the build: a file and a folder.
  symlinkSync(join(dir, 'secret.txt'), join(root, 'link.txt'));
  symlinkSync(dir, join(root, 'up'));
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('the files of the page', () => {
  it('lists every regular file by its URL path, with "/" as index.html, and leaves links out', () => {
    const page = loadPage(root);
    expect([...page.keys()].sort()).toEqual(['/', '/index.html', '/models/arenas/a b.glb']);
    expect(page.get('/')).toBe(page.get('/index.html'));
  });

  it('gives each file its type, its bytes and a tag of its content', () => {
    const page = loadPage(root);
    const index = page.get('/')!;
    const model = page.get('/models/arenas/a b.glb')!;
    expect(index.type).toBe('text/html; charset=utf-8');
    expect(model.type).toBe('model/gltf-binary');
    expect(model.body.toString()).toBe('glb');
    expect(index.etag).toMatch(/^"[^"]+"$/);
    expect(index.etag).not.toBe(model.etag);
  });

  it("knows the menus' pictures and fonts", () => {
    const folder = join(dir, 'menus');
    mkdirSync(folder);
    for (const name of ['a.webp', 'a.woff2', 'a.ttf']) writeFileSync(join(folder, name), name);
    const page = loadPage(folder);
    expect(page.get('/a.webp')!.type).toBe('image/webp');
    expect(page.get('/a.woff2')!.type).toBe('font/woff2');
    expect(page.get('/a.ttf')!.type).toBe('font/ttf');
  });
});

type Interfaces = ReturnType<typeof networkInterfaces>;

function one(address: string, family: 'IPv4' | 'IPv6' = 'IPv4', internal = false) {
  return { address, family, internal, netmask: '', mac: '', cidr: null, scopeid: 0 };
}

describe('the addresses of the computer', () => {
  it('names each IPv4 address of a network, and no other', () => {
    const interfaces = {
      lo0: [one('127.0.0.1', 'IPv4', true), one('::1', 'IPv6', true)],
      en0: [one('fe80::1', 'IPv6'), one('192.168.1.20')],
      en5: [one('169.254.10.2')],
      utun3: [one('10.8.0.2')],
      down: undefined,
    } as unknown as Interfaces;
    expect(networkAddresses(interfaces, 8787)).toEqual(['http://192.168.1.20:8787', 'http://10.8.0.2:8787']);
  });

  it('is empty without a network', () => {
    expect(networkAddresses({}, 8787)).toEqual([]);
  });
});
