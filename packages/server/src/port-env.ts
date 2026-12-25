import { DEFAULT_PORT } from './router';

/** `PORT` of `npm run server` and `npm run online`: 8787 unless set. */
export function portFrom(text: string | undefined): number {
  if (text === undefined || text === '') return DEFAULT_PORT;
  const port = Number(text);
  if (!Number.isInteger(port) || port < 0 || port > 65_535) {
    throw new Error(`PORT must be an integer from 0 to 65535, not ${JSON.stringify(text)}`);
  }
  return port;
}
