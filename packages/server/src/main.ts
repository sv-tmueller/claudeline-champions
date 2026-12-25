import { portFrom } from './port-env';
import { DEFAULT_HOST, startRouter } from './router';

// `npm run server`: the router on one port. `PORT` and `HOST` override 8787 and 127.0.0.1 (online
// design section 3). 8787 is a port no other command of this repo uses: Vite holds 5173.

const host = process.env['HOST'] ?? DEFAULT_HOST;
const router = await startRouter({ port: portFrom(process.env['PORT']), host });
console.log(`claudeline router listening on ws://${host}:${router.port}`);

const stop = (): void => {
  void router.close().then(() => process.exit(0));
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
