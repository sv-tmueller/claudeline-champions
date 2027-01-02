import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import type { IncomingHttpHeaders } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROTOCOL_VERSION } from '@claudeline/protocol';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { COOKIE, FAILED_IN_ALL, FAILED_PER_ADDRESS, createGate } from '../src/gate';
import type { GateOptions } from '../src/gate';
import { HOSTED_MESSAGES, publicOrigin, startHosted } from '../src/hosted';
import { createInvite, readInvites } from '../src/invites';
import type { Router, RouterOptions } from '../src/router';
import { SocketClient } from './socket-client';

// The hosted game as a visitor of the internet meets it: real HTTP and `ws`, on 127.0.0.1 alone, with the headers the
// provider's proxy passes on. Codes are drawn anew in every run, so none is in the repository.

const HOST = 'game.example';
const ORIGIN = `https://${HOST}`;
const PAGE = '<!doctype html><title>the game</title>';
const v = PROTOCOL_VERSION;

const anna = createInvite();
const ben = createInvite();
const ENV = { PUBLIC_ORIGIN: ORIGIN, PORT: '0', INVITE_ANNA: anna.value, INVITE_BEN: ben.value };

let root = '';
let router: Router | undefined;
const clients: SocketClient[] = [];

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'claudeline-hosted-'));
  writeFileSync(join(root, 'index.html'), PAGE);
  writeFileSync(join(root, 'game.js'), 'the script');
});
afterAll(() => rmSync(root, { recursive: true, force: true }));
afterEach(async () => {
  for (const client of clients.splice(0)) client.close();
  await router?.close();
  router = undefined;
});

const FAST: RouterOptions['child'] = {
  entry: new URL('./room-child-fast.ts', import.meta.url),
  args: [JSON.stringify({ holdMs: 60_000 })],
};

async function start(env: Record<string, string> = ENV, gate: Partial<GateOptions> = {}): Promise<number> {
  await router?.close();
  const own = Object.keys(gate).length === 0 ? {} : { gate: createGate({ origin: ORIGIN, ...readInvites(env), ...gate }) };
  router = await startHosted(env, { root, host: '127.0.0.1', child: FAST, ...own }, () => undefined);
  return router.port;
}

interface Answer {
  status: number;
  headers: IncomingHttpHeaders;
  body: string;
}

function ask(port: number, path: string, headers: Record<string, string> = {}, form?: string): Promise<Answer> {
  return new Promise((resolve, reject) => {
    const method = form === undefined ? 'GET' : 'POST';
    const all = { host: HOST, ...(form === undefined ? {} : { origin: ORIGIN }), ...headers };
    const request = httpRequest({ port, host: '127.0.0.1', path, method, headers: all }, (response) => {
      let body = '';
      response.on('data', (chunk) => (body += String(chunk)));
      response.on('end', () => resolve({ status: response.statusCode!, headers: response.headers, body }));
    });
    request.on('error', reject);
    request.end(form);
  });
}

const enter = (port: number, code: string, headers: Record<string, string> = {}, path = '/') =>
  ask(port, path, headers, new URLSearchParams({ code }).toString());

/** The cookie a browser keeps after the code. */
async function cookieFor(port: number, code: string): Promise<string> {
  const { status, headers } = await enter(port, code);
  expect(status).toBe(303);
  return headers['set-cookie']![0]!.split(';')[0]!;
}

async function connect(port: number, cookie: string, headers: Record<string, string> = {}): Promise<SocketClient> {
  const client = await SocketClient.open(port, { headers: { host: HOST, origin: ORIGIN, cookie, ...headers } });
  clients.push(client);
  return client;
}

const REFUSED = 'Unexpected server response: 403';

describe('who gets in', () => {
  it('shows a visitor without a code the form and nothing of the game, also with the link of a room', async () => {
    const port = await start();
    for (const path of ['/', '/?room=KQ7RM']) {
      const { status, body, headers } = await ask(port, path);
      expect(status).toBe(401);
      expect(body).toContain('Enter the invitation code');
      expect(body).not.toContain('the game');
      expect(headers['strict-transport-security']).toMatch(/^max-age=\d+$/);
    }
    for (const path of ['/index.html', '/game.js', '/addresses.json', '/nothing', '/%', '//']) {
      expect(await ask(port, path), path).toMatchObject({ status: 401, body: '' });
    }
    await expect(connect(port, '')).rejects.toThrow(REFUSED);
  });

  it('refuses a wrong code and a wrong cookie', async () => {
    const port = await start();
    for (const code of ['', 'KQ7RM', createInvite().code]) {
      const { status, body, headers } = await enter(port, code);
      expect(status).toBe(403);
      expect(body).toContain('This code is not valid.');
      expect(headers['set-cookie']).toBeUndefined();
    }
    for (const cookie of [`${COOKIE}=`, `${COOKIE}=${anna.code}`, `${COOKIE}=${anna.value}`, 'a=b']) {
      expect((await ask(port, '/', { cookie })).status, cookie).toBe(401);
      await expect(connect(port, cookie)).rejects.toThrow(REFUSED);
    }
  });

  it('lets a code in as often as it is used, and leads back to the link of the room', async () => {
    const port = await start();
    for (const code of [anna.code, anna.code.toLowerCase(), ben.code]) {
      const { status, headers, body } = await enter(port, code, {}, '/?room=KQ7RM&x=%0d%0aa');
      expect(status).toBe(303);
      expect(headers.location).toBe('/?room=KQ7RM&x=%0D%0Aa');
      const cookie = headers['set-cookie']![0]!;
      expect(cookie).toMatch(/^__Host-invite=[\w-]{43}; Path=\/; Max-Age=31536000; Secure; HttpOnly; SameSite=Lax$/);
      expect(`${cookie}${headers.location}${body}`.toUpperCase()).not.toContain(code.toUpperCase());
      const sent = { cookie: `theme=dark; ${cookie.split(';')[0]!}` };
      expect(await ask(port, '/?room=KQ7RM', sent)).toMatchObject({ status: 200, body: PAGE });
      expect(await ask(port, '/game.js', sent)).toMatchObject({ status: 200, body: 'the script' });
      expect((await ask(port, '/addresses.json', sent)).status).toBe(404);
    }
  });

  it('ends an invitation with its variable: the code, the cookie and the seat', async () => {
    let port = await start();
    const cookies = [await cookieFor(port, anna.code), await cookieFor(port, ben.code)] as const;
    const client = await connect(port, cookies[0]);
    client.send({ t: 'createRoom', v, name: 'Anna' });
    await client.next('welcome');

    // The provider starts the server again with the variables as they are now.
    port = await start({ PUBLIC_ORIGIN: ORIGIN, PORT: '0', INVITE_BEN: ben.value });
    await client.closed();
    expect((await enter(port, anna.code)).status).toBe(403);
    expect((await ask(port, '/', { cookie: cookies[0] })).status).toBe(401);
    await expect(connect(port, cookies[0])).rejects.toThrow(REFUSED);
    // The other one stays in, without a code.
    expect((await ask(port, '/', { cookie: cookies[1] })).status).toBe(200);
    await connect(port, cookies[1]);
  });

  it('starts without a valid invitation and lets nobody in', async () => {
    const port = await start({ PUBLIC_ORIGIN: ORIGIN, PORT: '0', INVITE_ANNA: anna.code });
    expect((await enter(port, anna.code)).status).toBe(403);
    expect((await ask(port, '/')).status).toBe(401);
  });
});

describe('the address', () => {
  it('answers its own host only, but tells anyone that it runs', async () => {
    const port = await start();
    const cookie = await cookieFor(port, anna.code);
    for (const host of ['example.org', `${HOST}:81`, `127.0.0.1:${port}`]) {
      expect((await ask(port, '/', { host, cookie })).status, host).toBe(421);
      await expect(connect(port, cookie, { host })).rejects.toThrow(REFUSED);
    }
    expect(await ask(port, '/health', { host: 'healthcheck.railway.app' })).toMatchObject({ status: 200, body: 'ok' });
  });

  it('takes a code and a WebSocket from its own page only, over HTTPS', async () => {
    const port = await start();
    const cookie = await cookieFor(port, anna.code);
    for (const origin of ['https://example.org', `http://${HOST}`, 'null', '']) {
      expect((await enter(port, anna.code, { origin })).status, origin).toBe(403);
      await expect(connect(port, cookie, { origin })).rejects.toThrow(REFUSED);
    }
  });

  it('comes from the environment, with HTTPS unless it is this computer', () => {
    expect(publicOrigin({ RAILWAY_PUBLIC_DOMAIN: 'a.up.railway.app' })).toBe('https://a.up.railway.app');
    expect(publicOrigin({ PUBLIC_ORIGIN: 'https://b.example/', RAILWAY_PUBLIC_DOMAIN: 'a' })).toBe('https://b.example');
    expect(publicOrigin({ PUBLIC_ORIGIN: 'http://localhost:8787' })).toBe('http://localhost:8787');
    for (const PUBLIC_ORIGIN of ['', 'b.example', 'http://b.example', 'ws://b.example']) {
      expect(() => publicOrigin({ PUBLIC_ORIGIN }), PUBLIC_ORIGIN).toThrow('Set PUBLIC_ORIGIN');
    }
  });
});

describe('the limits', () => {
  it('stops the failed codes of one address, then of everyone, and never a player who is in', async () => {
    let nowMs = 0;
    const port = await start(ENV, { now: () => nowMs });
    const cookie = await cookieFor(port, anna.code);
    const from = (address: string) => ({ 'x-real-ip': address });
    for (let i = 0; i < FAILED_PER_ADDRESS.burst; i++) expect((await enter(port, 'x', from('a'))).status).toBe(403);
    // Not even the right code: it would tell that it is one.
    expect(await enter(port, anna.code, from('a'))).toMatchObject({ status: 429, headers: { 'retry-after': '60' } });
    expect((await enter(port, anna.code, from('b'))).status).toBe(303);
    nowMs += 1000 / FAILED_PER_ADDRESS.perSecond;
    expect((await enter(port, anna.code, from('a'))).status).toBe(303);

    for (let i = 0; i < FAILED_IN_ALL.burst; i++) await enter(port, 'x', from(`c${i}`));
    expect((await enter(port, anna.code, from('d'))).status).toBe(429);
    expect((await ask(port, '/', { cookie, ...from('a') })).status).toBe(200);
    await connect(port, cookie, from('a'));
    nowMs += 60_000;
    expect((await enter(port, anna.code, from('d'))).status).toBe(303);
  });

  it('reads no form that is longer than a code', async () => {
    const port = await start();
    expect((await enter(port, 'x'.repeat(5000))).status).toBe(413);
  });

  it('holds eight sockets for an invitation, and takes a new one when one closes', async () => {
    const port = await start();
    const cookies = [await cookieFor(port, anna.code), await cookieFor(port, ben.code)] as const;
    const open: SocketClient[] = [];
    for (let i = 0; i < 8; i++) open.push(await connect(port, cookies[0]));
    await expect(connect(port, cookies[0])).rejects.toThrow(REFUSED);
    await connect(port, cookies[1]);
    open[0]!.close();
    await open[0]!.closed();
    await expect.poll(() => connect(port, cookies[0]).then(() => true, () => false)).toBe(true);
  });

  it('cuts off a flood, but not a page whose inputs were held up', async () => {
    const port = await start();
    const client = await connect(port, await cookieFor(port, anna.code));
    client.send({ t: 'createRoom', v, name: 'Anna' });
    await client.next('welcome');
    // Six seconds of inputs at once.
    const input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0, buttons: 0 } as const;
    for (let tick = 0; tick < 360; tick++) client.send({ t: 'input', tick, input });
    client.send({ t: 'ping', id: 1 });
    expect(await client.next('pong')).toMatchObject({ id: 1 });
    for (let id = 2; id < 2 + 2 * HOSTED_MESSAGES.burst; id++) client.send({ t: 'ping', id });
    expect(await client.closed()).toBe(1006);
  });

  it('has one room for six players, and says so to the next', async () => {
    const port = await start();
    const cookies = [await cookieFor(port, anna.code), await cookieFor(port, ben.code)] as const;
    const host = await connect(port, cookies[0]);
    host.send({ t: 'createRoom', v, name: 'Anna' });
    const { roomCode, arenas } = await host.next('welcome');
    const arenaId = arenas.find((arena) => arena.maxTeamSize === 3)!.id;
    host.send({ t: 'settings', settings: { teamSize: 3, arenaId, difficulty: 'normal' } });
    await expect.poll(() => host.inbox.some((m) => m.t === 'room' && m.settings.teamSize === 3)).toBe(true);

    const second = await connect(port, cookies[1]);
    second.send({ t: 'createRoom', v, name: 'Ben' });
    expect(await second.next('error')).toEqual({ t: 'error', code: 'roomFull', fatal: true });
    for (let i = 0; i < 5; i++) {
      const guest = await connect(port, cookies[1]);
      guest.send({ t: 'joinRoom', v, roomCode, name: `Guest ${i}` });
      await guest.next('welcome');
    }
    const seventh = await connect(port, cookies[1]);
    seventh.send({ t: 'joinRoom', v, roomCode, name: 'Ben' });
    expect(await seventh.next('error')).toEqual({ t: 'error', code: 'roomFull', fatal: true });
  });
});

describe('a player', () => {
  it('starts alone with bots, and comes back to the match with the cookie and the seat', async () => {
    const port = await start();
    const cookie = await cookieFor(port, anna.code);
    const client = await connect(port, cookie);
    client.send({ t: 'createRoom', v, name: 'Anna' });
    const { token } = await client.next('welcome');
    client.send({ t: 'ready', ready: true });
    expect((await client.next('matchStart')).config.players).toHaveLength(4);
    await client.next('snapshot');
    client.close();
    await client.closed();

    // The seat alone does not lead back.
    await expect(connect(port, '')).rejects.toThrow(REFUSED);
    const back = await connect(port, cookie);
    back.send({ t: 'reconnect', v, token });
    expect((await back.next('welcome')).token).toBe(token);
    await back.next('matchStart');
    await back.next('snapshot');
  });
});

describe('what it prints', () => {
  it('is no address, no code, no cookie, no token and no message', async () => {
    const entry = fileURLToPath(new URL('./hosted-process.ts', import.meta.url));
    const hook = fileURLToPath(new URL('../../../tools/balance/register.ts', import.meta.url));
    const args = ['--disable-warning=ExperimentalWarning', '--experimental-strip-types', '--import', hook, entry, root];
    const server = spawn(process.execPath, args, { env: { ...ENV, INVITE_CARL: ben.code } });
    let printed = '';
    for (const stream of [server.stdout, server.stderr]) stream.on('data', (chunk) => (printed += String(chunk)));
    try {
      await expect.poll(() => printed, { timeout: 20_000 }).toMatch(/on port \d+/);
      const port = Number(/on port (\d+)/.exec(printed)![1]);
      const address = { 'x-real-ip': '203.0.113.7' };
      await enter(port, 'wrong-code', address);
      await ask(port, '/?room=KQ7RM', address);
      const client = await connect(port, await cookieFor(port, anna.code), address);
      client.send({ t: 'createRoom', v, name: 'Anna' });
      await client.next('welcome');
      client.sendRaw('not a message');
      await client.next('error');
      client.leave();
      await client.closed();
    } finally {
      const gone = new Promise((resolve) => server.once('exit', resolve));
      server.kill('SIGTERM');
      await gone;
    }
    expect(printed.trim().split('\n').map((line) => line.replace(/on port \d+/, 'on port 0'))).toEqual([
      `Claudeline Champions is running at ${ORIGIN} on port 0. Valid invitations: 2.`,
      'INVITE_CARL lets nobody in: its value is not one of npm run invite.',
    ]);
  });
});
