import { readdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { HOST, readPort } from '../../e2e/port';

/**
 * Keeps the arenas of data/test-arenas out of a build: their models, which Vite copies with the rest of `assets/`,
 * and their rows of data/orbs.json. Their definitions stay out by the dev flag of main.ts.
 */
function withoutTestArenas(): Plugin {
  const folder = fileURLToPath(new URL('../../data/test-arenas', import.meta.url));
  const ids = readdirSync(folder).map((file) => file.replace(/\.json$/, ''));
  let models = '';
  return {
    name: 'without-test-arenas',
    apply: 'build',
    enforce: 'pre',
    configResolved(config) {
      models = resolve(config.root, config.build.outDir, 'models/arenas');
    },
    transform(code, id) {
      if (!id.endsWith('/data/orbs.json')) return null;
      const rows = Object.entries(JSON.parse(code) as Record<string, unknown>);
      return JSON.stringify(Object.fromEntries(rows.filter(([arena]) => !ids.includes(arena))));
    },
    writeBundle() {
      for (const id of ids) rmSync(resolve(models, `${id}.glb`), { force: true });
    },
  };
}

export default defineConfig({
  plugins: [withoutTestArenas()],
  // Relative asset paths, so the build works under any base path (spec section 5).
  base: './',
  // The generated models live in the repo-root assets/ folder. Resolved from
  // this file because Vite resolves a relative publicDir against the cwd.
  publicDir: fileURLToPath(new URL('../../assets', import.meta.url)),
  // The port comes from CLAUDELINE_PORT through e2e/port.ts, which Playwright
  // reads too, so `npm run dev` needs no forwarded CLI args and Playwright knows
  // the URL. A port already in use is an error, never a silent move.
  server: { host: HOST, port: readPort(), strictPort: true },
});
