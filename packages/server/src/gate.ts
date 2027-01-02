import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Socket } from 'node:net';
import { gatePage } from './gate-page';
import { inviteOfCode, inviteOfSession } from './invites';
import type { Invite } from './invites';
import { TokenBucket } from './token-bucket';
import type { Rate } from './token-bucket';

// What stands before a game on the internet (docs/hosting.md): nothing of the page and no WebSocket without an
// invitation. The code comes once, in the body of a form. From then on the browser sends a cookie, which the server
// checks against the invitations it has, so it outlives a restart and ends with its invitation.
// Nothing here writes a log: an address, a code or a cookie must not get into one.

/** Answers whatever the `Host` header says, so the hosting provider can ask whether the server runs. */
export const HEALTH_PATH = '/health';
/** `__Host-`: a browser takes it over HTTPS only, for this one host, and no other host can set it. */
export const COOKIE = '__Host-invite';
const COOKIE_SECONDS = 365 * 24 * 60 * 60;
const FORM_BYTES = 1024;

/** The failed codes of one address: five at once, then one every 12 s. */
export const FAILED_PER_ADDRESS: Rate = { burst: 5, perSecond: 1 / 12 };
/** The failed codes of everyone, against a visitor with many addresses. */
export const FAILED_IN_ALL: Rate = { burst: 60, perSecond: 1 };
/** WebSockets at once. A room has six players, and each may have an old socket that is not cut off yet. */
export const MAX_SOCKETS = 32;
export const MAX_SOCKETS_PER_INVITE = 8;

const WRONG = 'This code is not valid. Check it, or ask for a new one.';
const TOO_MANY = 'Too many tries. Wait a minute, then try again.';

export interface GateOptions {
  /** The one address of the page, such as `https://example.up.railway.app`. */
  origin: string;
  invites: readonly Invite[];
  /** Milliseconds, `performance.now()` unless a test turns it. */
  now?: () => number;
}

export interface Gate {
  /** Answers what is not for the page's files, and says whether it did. */
  handle(request: IncomingMessage, response: ServerResponse): boolean;
  /** Whether a request may become a WebSocket. It counts the ones it lets in until they close. */
  accept(request: IncomingMessage): boolean;
}

function end(response: ServerResponse, status: number, body = '', headers: Record<string, string> = {}): void {
  response.writeHead(status, {
    'Cache-Control': 'no-store',
    'Content-Length': String(Buffer.byteLength(body)),
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  response.end(body);
}

function endWithForm(response: ServerResponse, status: number, message = '', headers: Record<string, string> = {}): void {
  end(response, status, gatePage(message), {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy':
      "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
    ...headers,
  });
}

/** The body of a form, or null for one that is too long. It does not resolve for a request that breaks off. */
function readForm(request: IncomingMessage): Promise<URLSearchParams | null> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let bytes = 0;
    request.on('data', (chunk: Buffer) => {
      bytes += chunk.length;
      if (bytes > FORM_BYTES) resolve(null);
      else chunks.push(chunk);
    });
    request.on('end', () => resolve(new URLSearchParams(Buffer.concat(chunks).toString('utf8'))));
    // A request that breaks off has nobody to answer.
    request.on('error', () => undefined);
  });
}

/** Who asks. The provider's proxy names the visitor in `X-Real-IP`; without a proxy it is the socket. */
function addressOf(request: IncomingMessage): string {
  const named = request.headers['x-real-ip'];
  return typeof named === 'string' ? named : (request.socket.remoteAddress ?? '');
}

export function createGate(options: GateOptions): Gate {
  const { origin, invites } = options;
  const now = options.now ?? (() => performance.now());
  const host = new URL(origin).host;
  const failedInAll = new TokenBucket(FAILED_IN_ALL, now());
  const failed = new Map<string, TokenBucket>();
  const sockets = new Map<Socket, Invite>();

  const invited = (request: IncomingMessage): Invite | undefined => {
    const cookies = (request.headers.cookie ?? '').split(';').map((cookie) => cookie.trim());
    const session = cookies.find((cookie) => cookie.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
    return session === undefined ? undefined : inviteOfSession(invites, session);
  };

  /** Whether this address has used up its failed tries, or everyone together has. */
  const blocked = (address: string): boolean =>
    failedInAll.at(now()) < 1 || (failed.get(address)?.at(now()) ?? FAILED_PER_ADDRESS.burst) < 1;

  const noteFailure = (address: string): void => {
    // The addresses whose tries are all back: the limit for everyone keeps the rest few.
    for (const [other, bucket] of failed) if (bucket.at(now()) >= FAILED_PER_ADDRESS.burst) failed.delete(other);
    const bucket = failed.get(address) ?? new TokenBucket(FAILED_PER_ADDRESS, now());
    failed.set(address, bucket);
    bucket.take(now());
    failedInAll.take(now());
  };

  const enter = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    const address = addressOf(request);
    const form = await readForm(request);
    if (form === null) return end(response, 413, '', { Connection: 'close' });
    if (blocked(address)) return endWithForm(response, 429, TOO_MANY, { 'Retry-After': '60' });
    const invite = inviteOfCode(invites, form.get('code') ?? '');
    if (invite === undefined) {
      noteFailure(address);
      return endWithForm(response, 403, WRONG);
    }
    // Back to where the form was, a room's link included. Written anew, so it leads nowhere else.
    const query = new URLSearchParams((request.url ?? '').split('?')[1] ?? '').toString();
    end(response, 303, '', {
      Location: query === '' ? '/' : `/?${query}`,
      // Lax, not Strict: a link that a friend opens from a chat has to bring it along.
      'Set-Cookie': `${COOKIE}=${invite.session}; Path=/; Max-Age=${COOKIE_SECONDS}; Secure; HttpOnly; SameSite=Lax`,
    });
  };

  return {
    handle(request, response) {
      const path = (request.url ?? '').split('?', 1)[0]!;
      if (path === HEALTH_PATH) {
        end(response, 200, 'ok');
        return true;
      }
      response.setHeader('Strict-Transport-Security', `max-age=${COOKIE_SECONDS}`);
      if (request.headers.host?.toLowerCase() !== host) {
        end(response, 421, '', { Connection: 'close' });
        return true;
      }
      if (request.method === 'POST' && path === '/') {
        if (request.headers.origin === origin) void enter(request, response);
        else end(response, 403, '', { Connection: 'close' });
        return true;
      }
      if (invited(request) !== undefined) return false;
      const reads = request.method === 'GET' || request.method === 'HEAD';
      if (reads && path === '/') endWithForm(response, 401);
      else end(response, 401, '', reads ? {} : { Connection: 'close' });
      return true;
    },
    accept(request) {
      if (request.headers.host?.toLowerCase() !== host || request.headers.origin !== origin) return false;
      const invite = invited(request);
      if (invite === undefined || sockets.size >= MAX_SOCKETS) return false;
      if ([...sockets.values()].filter((other) => other === invite).length >= MAX_SOCKETS_PER_INVITE) return false;
      const { socket } = request;
      sockets.set(socket, invite);
      socket.once('close', () => sockets.delete(socket));
      return true;
    },
  };
}
