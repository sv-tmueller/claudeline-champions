import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { networkInterfaces } from 'node:os';
import type { Gate } from './gate';
import { loadPage, networkAddresses } from './page-files';
import type { PageFile } from './page-files';
import { DEFAULT_PORT, startRouter } from './router';
import type { Router, RouterOptions } from './router';

// The page and the WebSocket on one address, for friends in the same network. Whatever arrives here may
// be hostile: the page is a list in memory, and a WebSocket is accepted only from a page of this address.

/** Every network of the computer. */
export const ONLINE_HOST = '0.0.0.0';
export const NO_BUILD = 'Run npm run online, which builds the page first.';
/** How long a client may take to send its request. */
const REQUEST_MS = 10_000;
/** The connections at once of a server with a gate. A page that loads takes a few dozen. */
const GATED_CONNECTIONS = 512;

export interface HostOptions extends RouterOptions {
  /** The folder of the build. */
  root: string;
  requestMs?: number;
  /** For a server on the internet: who gets the page and a WebSocket. Without it everyone in the network does. */
  gate?: Gate;
}

/** The addresses to give out: each network of the computer, or the one host that was asked for. */
export function addressesFor(host: string, port: number): string[] {
  if (host === ONLINE_HOST || host === '::') return networkAddresses(networkInterfaces(), port);
  return [`http://${host.includes(':') ? `[${host}]` : host}:${port}`];
}

/** What the player reads once it runs. `own` is the `HOST` that was asked for. */
export function startedText(port: number, addresses: readonly string[], own: string | undefined): string {
  const lines = ['', 'Claudeline Champions is running.', ''];
  if (own !== undefined) {
    lines.push(...addresses.map((address) => `  ${address}`), '');
    lines.push('Open this address in your browser and send it to your friends.');
  } else {
    lines.push(`  On this computer:  http://127.0.0.1:${port}`);
    lines.push(...addresses.map((address) => `  For your friends:  ${address}`), '');
    lines.push(
      addresses.length > 0
        ? 'Open the first address in your browser and send your friends the one of the network you share.'
        : 'This computer is in no network, so only you can open it. To invite friends, connect it and start again.',
    );
  }
  lines.push('Press Ctrl+C to stop.');
  return lines.join('\n');
}

/** One sentence for why it did not start, in place of a stack trace. */
export function failedText(error: unknown, port: number, own: string | undefined): string {
  const code = (error as NodeJS.ErrnoException).code;
  const other = `start with PORT=${port < 65_535 ? port + 1 : port - 1} npm run online.`;
  if (code === 'EADDRINUSE') return `Port ${port} is in use: close the program that has it, or ${other}`;
  if (code === 'EACCES') return `This computer does not let the game use port ${port}: ${other}`;
  if (code === 'EADDRNOTAVAIL' || code === 'ENOTFOUND') return `This computer has no address ${own}: start without HOST.`;
  return error instanceof Error ? error.message : String(error);
}

/** A browser names the page's address as the `Origin`: it has to be the address it connects to. */
function samePage(request: IncomingMessage): boolean {
  const { origin, host } = request.headers;
  if (origin === undefined || host === undefined) return false;
  try {
    return new URL(origin).host === host.toLowerCase();
  } catch {
    return false;
  }
}

/** Whether it comes from this computer: only a page opened here asks for the addresses. */
function fromHere(request: IncomingMessage): boolean {
  const from = (request.socket.remoteAddress ?? '').replace(/^::ffff:/, '');
  return from === '::1' || from.startsWith('127.');
}

/** The path as the list names it, or null for one that does not decode. */
function pathOf(url: string): string | null {
  try {
    return decodeURIComponent(url.split('?', 1)[0]!);
  } catch {
    return null;
  }
}

function answer(response: ServerResponse, status: number, headers: Record<string, string> = {}, body?: Buffer): void {
  response.writeHead(status, {
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    ...(body === undefined ? {} : { 'Content-Length': String(body.length) }),
    ...headers,
  });
  // Node leaves the body of a HEAD out by itself.
  response.end(body);
}

function serve(
  page: ReadonlyMap<string, PageFile>,
  addresses: (() => string[]) | null,
  request: IncomingMessage,
  response: ServerResponse,
): void {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    // The body is not read, so the connection is not used again.
    answer(response, 405, { Allow: 'GET, HEAD', Connection: 'close' }, Buffer.alloc(0));
    return;
  }
  const path = pathOf(request.url ?? '');
  if (path === '/addresses.json' && addresses !== null && fromHere(request)) {
    answer(response, 200, { 'Content-Type': 'application/json' }, Buffer.from(JSON.stringify(addresses())));
    return;
  }
  const file = path === null ? undefined : page.get(path);
  if (file === undefined) {
    answer(response, 404, {}, Buffer.alloc(0));
    return;
  }
  const known = (request.headers['if-none-match'] ?? '').split(',').map((tag) => tag.trim().replace(/^W\//, ''));
  if (known.includes(file.etag)) answer(response, 304, { ETag: file.etag });
  else answer(response, 200, { 'Content-Type': file.type, ETag: file.etag }, file.body);
}

/** The build in `root`, or the sentence that says how to get one. */
function buildIn(root: string): ReadonlyMap<string, PageFile> {
  try {
    const page = loadPage(root);
    if (page.has('/')) return page;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  throw new Error(NO_BUILD);
}

/** Reads the build, starts the router behind it and resolves once it listens. */
export async function startHost(options: HostOptions): Promise<Router> {
  const { root, requestMs = REQUEST_MS, gate, ...router } = options;
  const host = router.host ?? ONLINE_HOST;
  const page = buildIn(root);
  const server = createServer(
    {
      headersTimeout: requestMs,
      requestTimeout: requestMs,
      // Node looks for late requests this often: 30 s unless told.
      connectionsCheckingInterval: Math.min(requestMs, 1000),
    },
    (request, response) => {
      if (gate?.handle(request, response)) return;
      // The port it listens on, which port 0 does not say. Behind a gate the address is the host's, and a proxy on
      // the same computer would pass for this one.
      const addresses = gate ? null : () => addressesFor(host, request.socket.localPort!);
      serve(page, addresses, request, response);
    },
  );
  // A client that stops reading its answer. `ws` takes this off the sockets it upgrades.
  server.setTimeout(3 * requestMs);
  if (gate) server.maxConnections = GATED_CONNECTIONS;
  const accept = gate ? (request: IncomingMessage) => gate.accept(request) : samePage;
  return startRouter({ ...router, host, port: router.port ?? DEFAULT_PORT, server, accept });
}
