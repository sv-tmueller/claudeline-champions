import { startHosted } from '../src/hosted';

// The hosted game as a process of its own, for the test that reads all it prints: `hosted-main.ts` with a page and a
// port of the test. argv: the folder of the page.

const router = await startHosted(process.env, { root: process.argv[2]!, host: '127.0.0.1' });
process.on('SIGTERM', () => void router.close().then(() => process.exit(0)));
