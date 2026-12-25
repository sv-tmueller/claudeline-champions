import { startRouter } from '../packages/server/src/router.ts';
import { readPort, serverPort } from './port.ts';

// A second game server beside the real one, for the test that plays a match to its end: one round
// wins, and the room's clock runs four times as fast. Playwright starts it (playwright.config.ts).

const router = await startRouter({
  port: serverPort(readPort()) + 1,
  host: '127.0.0.1',
  child: {
    entry: new URL('../packages/server/test/room-child-fast.ts', import.meta.url),
    // The hold runs on the room's fast clock: kept long, so a page that loads again still finds its seat.
    args: [JSON.stringify({ roundsToWin: 1, scale: 4, holdMs: 240_000 })],
  },
});

const stop = (): void => {
  void router.close().then(() => process.exit(0));
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
