import { fileURLToPath } from 'node:url';
import { startHosted } from './hosted';

// The command of the Docker image (docs/hosting.md): the built page and the game server, for invited players.

const router = await startHosted(process.env, {
  root: fileURLToPath(new URL('../../client/dist', import.meta.url)),
});

// The provider stops the old version this way once a new one runs.
const stop = (): void => {
  void router.close().then(() => process.exit(0));
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
