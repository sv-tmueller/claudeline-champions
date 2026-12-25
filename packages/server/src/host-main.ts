import { fileURLToPath } from 'node:url';
import { addressesFor, failedText, ONLINE_HOST, startedText, startHost } from './host';
import { portFrom } from './port-env';
import { DEFAULT_PORT } from './router';

// `npm run online`, after the build of the page: page and game server on one address for friends in the
// same network. `PORT` and `HOST` work as for `npm run server`, but without `HOST` it listens on every
// network.

/** An empty `HOST` is none: the server would take it for every network. */
const own = process.env['HOST'] || undefined;
let port = DEFAULT_PORT;

try {
  port = portFrom(process.env['PORT']);
  const root = fileURLToPath(new URL('../../client/dist', import.meta.url));
  const router = await startHost({ root, port, ...(own === undefined ? {} : { host: own }) });
  const every = own === undefined || own === ONLINE_HOST || own === '::';
  console.log(startedText(router.port, addressesFor(own ?? ONLINE_HOST, router.port), every ? undefined : own));

  const stop = (): void => {
    void router.close().then(() => process.exit(0));
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
} catch (error) {
  console.error(failedText(error, port, own));
  process.exitCode = 1;
}
