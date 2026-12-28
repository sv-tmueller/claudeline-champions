import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { startHost } from '../packages/server/src/host.ts';
import { readPort, serverPort } from './port.ts';

// A second game server beside the real one, for the test that plays a match to its end as friends do: it
// hands out the built page and takes its WebSocket on one port, as `npm run online` does, on this computer
// alone. Two rounds win, so a match has a countdown between rounds, and the room's clock runs one and a half
// times as fast: a page draws at most twice as fast as real time (render-clock.ts), and behind a faster
// room it would fall further back for the whole match. Playwright starts it
// (playwright.config.ts).

const port = serverPort(readPort()) + 1;
const path = (relative: string): string => fileURLToPath(new URL(relative, import.meta.url));

// The browser job does not build first, so the page is built here, into a folder of its own: a
// `npm run build` that runs at the same time empties its folder.
const root = path(`../node_modules/.cache/claudeline-e2e-page-${port}`);
await build({
  root: path('../packages/client'),
  configFile: path('../packages/client/vite.config.ts'),
  logLevel: 'warn',
  build: { outDir: root, emptyOutDir: true },
});

const router = await startHost({
  root,
  port,
  host: '127.0.0.1',
  child: {
    entry: new URL('../packages/server/test/room-child-fast.ts', import.meta.url),
    // The hold runs on the room's fast clock: kept long, so a page that loads again still finds its seat.
    args: [JSON.stringify({ roundsToWin: 2, scale: 1.5, holdMs: 240_000 })],
  },
});

const stop = (): void => {
  void router.close().then(() => process.exit(0));
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
