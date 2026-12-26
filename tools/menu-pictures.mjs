// `npm run pictures`: the pictures of the menus, drawn from the game's own models with the Chromium of the browser
// tests, into assets/menus. pictures.json names the model each was drawn from, so a changed model is not forgotten.
//
//   npm run pictures            the pictures that are missing or older than their model
//   npm run pictures -- --all   all of them
//
// It opens no port: the page is one bundle, and every request of the browser is answered from here.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

/** Which clip, tick and turn in degrees each picture shows, by champion id. `action` only where a screen uses it. */
export const FIGURES = {
  hargrim: { stand: ['Guard', 0, -55], action: ['Ultimate', 44, -55], bust: ['Guard', 0, -68, { dx: -0.05 }] },
  quillon: { stand: ['Guard', 0, -55], action: ['Sunspear', 46, -35], bust: ['Guard', 0, -70] },
  lumeth: { stand: ['Guard', 0, -55], bust: ['Guard', 0, -70] },
  skerrow: { stand: ['Guard', 0, -55], bust: ['Guard', 0, -70] },
  ondrel: { stand: ['Guard', 0, -55], bust: ['Guard', 0, -70] },
  brimwick: { stand: ['Guard', 0, -55], bust: ['Guard', 0, -70] },
  durnhal: { stand: ['Guard', 0, -55], bust: ['Guard', 0, -68] },
  wrenna: { stand: ['Guard', 0, -65], bust: ['Guard', 0, -75] },
  ysmeer: { stand: ['Guard', 0, -68], bust: ['Guard', 0, -70] },
};

const championModels = (id) => [`assets/realistic/${id}/${id}.glb`, `assets/realistic/${id}/${id}.json`];
const arenaModels = (id) => [`assets/models/arenas/${id}.glb`];

const dataIds = (root, folder) =>
  readdirSync(path.join(root, 'data', folder))
    .filter((name) => name.endsWith('.json'))
    .map((name) => name.slice(0, -'.json'.length))
    .sort();

/** The first 16 hex digits of the SHA-256 over the files' bytes, or null when one is missing. */
function modelHash(root, files) {
  const hash = createHash('sha256');
  for (const file of files) {
    const at = path.join(root, file);
    if (!existsSync(at)) return null;
    hash.update(readFileSync(at));
  }
  return hash.digest('hex').slice(0, 16);
}

function readList(root) {
  const at = path.join(root, 'assets/menus/pictures.json');
  return existsSync(at) ? JSON.parse(readFileSync(at, 'utf8')) : { champions: {}, arenas: {} };
}

const drawn = (root, name) => existsSync(path.join(root, 'assets/menus', `${name}.webp`));

/** The champions (data/kits) and arenas (data/arenas) that lack a picture or an entry, or whose model changed since. */
export function outdated(root) {
  const list = readList(root);
  const current = (entry, models) => entry !== undefined && entry.model === modelHash(root, models);
  const champions = dataIds(root, 'kits').filter((id) => {
    const entry = list.champions[id];
    if (!current(entry, championModels(id)) || !entry.stand) return true;
    const action = FIGURES[id]?.action ? ['action'] : [];
    if (action.length && !entry.action) return true;
    return !['stand', 'bust', ...action].every((kind) => drawn(root, `${id}-${kind}`));
  });
  const arenas = dataIds(root, 'arenas').filter((id) => !current(list.arenas[id], arenaModels(id)) || !drawn(root, id));
  return [...champions, ...arenas].sort();
}

/** The drawing page, as one script. */
async function bundle() {
  const { build } = await import('vite');
  const result = await build({
    configFile: false,
    root: ROOT,
    publicDir: false,
    logLevel: 'warn',
    build: {
      write: false,
      minify: false,
      modulePreload: false,
      chunkSizeWarningLimit: 4000,
      rolldownOptions: { input: path.join(ROOT, 'tools/menu-pictures-page.mjs') },
    },
  });
  return [result].flat()[0].output.find((file) => file.type === 'chunk' && file.isEntry).code;
}

/** The page with `window.pictures`, in a browser that gets everything from this process. */
async function open(code) {
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage();
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') console.log(`page: ${message.text()}`);
  });
  page.on('pageerror', (error) => console.log(`page error: ${error.message}`));
  await page.route('**/*', (route) => {
    const at = new URL(route.request().url()).pathname;
    if (at === '/') {
      return route.fulfill({ contentType: 'text/html', body: '<!doctype html><link rel="icon" href="data:,"><script type="module" src="/bundle.js"></script>' });
    }
    if (at === '/bundle.js') return route.fulfill({ contentType: 'text/javascript', body: code });
    const champion = /^\/champ\/(\w+)\/\1\.(glb|json)$/.exec(at);
    const arena = /^\/arena\/(\w+)\.glb$/.exec(at);
    const file = champion ? championModels(champion[1])[champion[2] === 'glb' ? 0 : 1] : arena ? arenaModels(arena[1])[0] : null;
    if (!file) return route.fulfill({ status: 404 });
    return route.fulfill({ path: path.join(ROOT, file) });
  });
  await page.goto('http://pictures.invalid/');
  await page.waitForFunction(() => window.pictures, null, { timeout: 60_000 });
  return { page, close: () => browser.close() };
}

function write(name, url) {
  const bytes = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
  writeFileSync(path.join(ROOT, 'assets/menus', `${name}.webp`), bytes);
  return bytes.length;
}

const said = (name, { w, h }, bytes) => console.log(`${name}.webp  ${w} x ${h}, ${Math.round(bytes / 1000)} KB`);

async function main(all) {
  const champions = dataIds(ROOT, 'kits');
  const arenas = dataIds(ROOT, 'arenas');
  const wanted = all ? [...champions, ...arenas] : outdated(ROOT);
  if (wanted.length === 0) {
    console.log('Every picture is up to date.');
    return;
  }
  const lacking = [];
  const can = (id, models) => {
    const missing = models.filter((file) => !existsSync(path.join(ROOT, file)));
    if (missing.length) lacking.push(`${id}: no model (${missing.join(', ')})`);
    return missing.length === 0;
  };
  const figures = champions.filter((id) => {
    if (!wanted.includes(id)) return false;
    const listed = FIGURES[id] !== undefined;
    if (!listed) lacking.push(`${id}: no entry in FIGURES (tools/menu-pictures.mjs)`);
    return can(id, championModels(id)) && listed;
  });
  const maps = arenas.filter((id) => wanted.includes(id) && can(id, arenaModels(id)));

  const list = readList(ROOT);
  // Only what the game still has, in the order of its ids.
  const next = {
    champions: Object.fromEntries(champions.flatMap((id) => (list.champions[id] ? [[id, list.champions[id]]] : []))),
    arenas: Object.fromEntries(arenas.flatMap((id) => (list.arenas[id] ? [[id, list.arenas[id]]] : []))),
  };
  mkdirSync(path.join(ROOT, 'assets/menus'), { recursive: true });
  const { page, close } = await open(await bundle());
  try {
    for (const id of figures) {
      const entry = { model: modelHash(ROOT, championModels(id)) };
      for (const kind of ['stand', 'action']) {
        if (!FIGURES[id][kind]) continue;
        const { url, ...shape } = await page.evaluate(([i, p]) => window.pictures.full(i, p), [id, FIGURES[id][kind]]);
        said(`${id}-${kind}`, shape, write(`${id}-${kind}`, url));
        entry[kind] = shape;
      }
      const bust = await page.evaluate(([i, p]) => window.pictures.bust(i, p), [id, FIGURES[id].bust]);
      said(`${id}-bust`, bust, write(`${id}-bust`, bust.url));
      next.champions[id] = entry;
    }
    for (const id of maps) {
      const { size } = JSON.parse(readFileSync(path.join(ROOT, 'data/arenas', `${id}.json`), 'utf8'));
      const map = await page.evaluate(([i, w]) => window.pictures.arena(i, w), [id, size.width]);
      said(id, map, write(id, map.url));
      next.arenas[id] = { model: modelHash(ROOT, arenaModels(id)) };
    }
  } finally {
    await close();
    const sorted = (entries) => Object.fromEntries(Object.entries(entries).sort(([a], [b]) => (a < b ? -1 : 1)));
    const text = JSON.stringify({ champions: sorted(next.champions), arenas: sorted(next.arenas) }, null, 2);
    writeFileSync(path.join(ROOT, 'assets/menus/pictures.json'), `${text}\n`);
  }
  if (lacking.length) throw new Error(lacking.join('\n'));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.includes('--all')).catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
