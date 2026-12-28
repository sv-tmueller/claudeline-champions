import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import type { networkInterfaces } from 'node:os';
import { extname, join } from 'node:path';

// The page `npm run online` hands out: the production build, read into memory once, so a request is a
// lookup in this list and never a path on the disk.

export interface PageFile {
  type: string;
  etag: string;
  body: Buffer;
}

const TYPES: Readonly<Record<string, string>> = {
  '.css': 'text/css; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

/** Every regular file under `root`, by its URL path ("/" is index.html). Links are left out. */
export function loadPage(root: string): ReadonlyMap<string, PageFile> {
  const files = new Map<string, PageFile>();
  const read = (folder: string, path: string): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const from = join(folder, entry.name);
      const to = `${path}/${entry.name}`;
      if (entry.isDirectory()) read(from, to);
      else if (entry.isFile()) {
        const body = readFileSync(from);
        const type = TYPES[extname(entry.name)] ?? 'application/octet-stream';
        files.set(to, { type, etag: `"${createHash('sha256').update(body).digest('base64url')}"`, body });
      }
    }
  };
  read(root, '');
  const index = files.get('/index.html');
  if (index !== undefined) files.set('/', index);
  return files;
}

/**
 * Where the others reach this computer: one address for each IPv4 network. 169.254.* is left out, an
 * adapter without a network gives itself one.
 */
export function networkAddresses(interfaces: ReturnType<typeof networkInterfaces>, port: number): string[] {
  return Object.values(interfaces)
    .flatMap((list) => list ?? [])
    .filter((one) => one.family === 'IPv4' && !one.internal && !one.address.startsWith('169.254.'))
    .map((one) => `http://${one.address}:${port}`);
}
