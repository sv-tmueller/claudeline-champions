import { PROTOCOL_VERSION } from '@claudeline/protocol';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createConnection, createServer } from 'node:net';
import type { Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { startHost } from '../src/host';
import type { HostOptions } from '../src/host';
import type { RoomEvent, Router } from '../src/router';

// The page and the WebSocket on one address, over real HTTP and `ws`, on 127.0.0.1 alone. Requests
// go out as raw lines through `node:net`, since a client would tidy a path before it sends it.

const INDEX = '<!doctype html><title>page</title>';
const MODEL = 'model bytes';
const SECRET = 'not for the network';
/** Large enough that a reader that stops cannot have all of it in the system's buffers. */
const BIG = 32 * 1024 * 1024;

let dir = '';
let root = '';
let router: Router | undefined;
const sockets: Socket[] = [];

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'claudeline-host-'));
  root = join(dir, 'dist');
  mkdirSync(join(root, 'models'), { recursive: true });
  writeFileSync(join(root, 'index.html'), INDEX);
  writeFileSync(join(root, 'models', 'a.glb'), MODEL);
  writeFileSync(join(root, 'big.bin'), Buffer.alloc(BIG));
  writeFileSync(join(dir, 'package.json'), SECRET);
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));
afterEach(async () => {
  for (const socket of sockets.splice(0)) socket.destroy();
  await router?.close();
  router = undefined;
});

async function start(options: Partial<HostOptions> = {}): Promise<number> {
  router = await startHost({ root, host: '127.0.0.1', port: 0, ...options });
  return router.port;
}

function open(port: number): Socket {
  const socket = createConnection({ port, host: '127.0.0.1' });
  socket.on('error', () => undefined);
  sockets.push(socket);
  return socket;
}

/** Sends the text as it is and reads until the server closes. */
function raw(port: number, text: string): Promise<string> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    const socket = open(port);
    socket.on('data', (chunk) => chunks.push(chunk));
    socket.on('close', () => resolve(Buffer.concat(chunks).toString()));
    socket.write(text);
  });
}

const request = (port: number, path: string, method = 'GET', headers: string[] = []) =>
  raw(port, [`${method} ${path} HTTP/1.1`, `Host: 127.0.0.1:${port}`, 'Connection: close', ...headers, '', ''].join('\r\n'));

const status = (response: string) => Number(response.split(' ')[1]);
const body = (response: string) => response.slice(response.indexOf('\r\n\r\n') + 4);
const header = (response: string, name: string) =>
  new RegExp(`^${name}: (.*)\r$`, 'im').exec(response.slice(0, response.indexOf('\r\n\r\n') + 2))?.[1];

describe('the page', () => {
  it('hands out a file of the build with its type, its tag and no guessing', async () => {
    const port = await start();
    for (const [path, type, content] of [
      ['/', 'text/html; charset=utf-8', INDEX],
      ['/index.html', 'text/html; charset=utf-8', INDEX],
      ['/?room=KQ7RM', 'text/html; charset=utf-8', INDEX],
      ['/models/a.glb', 'model/gltf-binary', MODEL],
      ['/models/%61.glb', 'model/gltf-binary', MODEL],
    ] as const) {
      const response = await request(port, path);
      expect(status(response), path).toBe(200);
      expect(header(response, 'content-type'), path).toBe(type);
      expect(header(response, 'cache-control'), path).toBe('no-cache');
      expect(header(response, 'x-content-type-options'), path).toBe('nosniff');
      expect(header(response, 'etag'), path).toMatch(/^"[^"]+"$/);
      expect(body(response), path).toBe(content);
    }
  });

  it('answers HEAD with the headers alone', async () => {
    const port = await start();
    const response = await request(port, '/', 'HEAD');
    expect(status(response)).toBe(200);
    expect(header(response, 'content-length')).toBe(String(INDEX.length));
    expect(body(response)).toBe('');
  });

  it('answers 304 to the tag it gave', async () => {
    const port = await start();
    const tag = header(await request(port, '/'), 'etag')!;
    for (const sent of [tag, `W/${tag}`, `"other", ${tag}`]) {
      const response = await request(port, '/', 'GET', [`If-None-Match: ${sent}`]);
      expect(status(response), sent).toBe(304);
      expect(body(response), sent).toBe('');
    }
    expect(status(await request(port, '/', 'GET', ['If-None-Match: "other"']))).toBe(200);
  });

  it.each([
    '/nothing',
    '/models',
    '/models/',
    '//index.html',
    '/../package.json',
    '/%2e%2e/package.json',
    '/%2e%2e%2fpackage.json',
    '/..%2fpackage.json',
    '/models/../../package.json',
    '/%zz',
    '/%',
    '/%c3',
    '/index.html%00',
    '/__proto__',
    'http://127.0.0.1/index.html',
    '*',
  ])('has nothing at %s, and goes on', async (path) => {
    const port = await start();
    const response = await request(port, path);
    expect(status(response)).toBe(404);
    expect(response).not.toContain(SECRET);
    expect(status(await request(port, '/'))).toBe(200);
  });

  it.each(['POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH', 'TRACE'])('refuses %s', async (method) => {
    const port = await start();
    const response = await request(port, '/', method, ['Content-Length: 0']);
    expect(status(response)).toBe(405);
    expect(header(response, 'allow')).toBe('GET, HEAD');
    expect(status(await request(port, '/'))).toBe(200);
  });

  it('outlives requests that are no requests', async () => {
    const port = await start();
    await raw(port, 'not a request\r\n\r\n');
    await raw(port, `GET / HTTP/1.1\r\nHost: a\r\nX: ${'a'.repeat(100_000)}\r\n\r\n`);
    await raw(port, `CONNECT example.org:443 HTTP/1.1\r\nHost: a\r\n\r\n`);
    await request(port, '/', 'GET', ['Upgrade: h2c', 'Connection: Upgrade']);
    expect(status(await request(port, '/'))).toBe(200);
  });

  it('gives the page the address it listens on', async () => {
    const port = await start();
    const response = await request(port, '/addresses.json');
    expect(status(response)).toBe(200);
    expect(header(response, 'content-type')).toBe('application/json');
    expect(header(response, 'x-content-type-options')).toBe('nosniff');
    expect(JSON.parse(body(response))).toEqual([`http://127.0.0.1:${port}`]);
  });

  it('cuts off a client that sends nothing, or half a request', async () => {
    const port = await start({ requestMs: 300 });
    await raw(port, '');
    await raw(port, 'GET / HT');
    await raw(port, `POST / HTTP/1.1\r\nHost: a\r\nContent-Length: 10\r\n\r\nhalf`);
  });

  it('cuts off a client that stops reading', async () => {
    const port = await start({ requestMs: 300 });
    const socket = open(port);
    let read = 0;
    socket.write('GET /big.bin HTTP/1.1\r\nHost: a\r\n\r\n');
    await new Promise<void>((resolve) => socket.once('data', (chunk) => ((read += chunk.length), resolve())));
    socket.pause();
    await new Promise((resolve) => setTimeout(resolve, 2500));
    socket.on('data', (chunk) => (read += chunk.length));
    socket.resume();
    await new Promise((resolve) => socket.on('close', resolve));
    expect(read).toBeLessThan(BIG);
  });
});

/** Tries the upgrade and resolves with the refusal's status, or with the open socket. */
function upgrade(port: number, origin: string | undefined): Promise<WebSocket | number> {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}`, origin === undefined ? {} : { origin });
    ws.once('open', () => resolve(ws));
    ws.once('unexpected-response', (req, response) => {
      resolve(response.statusCode ?? 0);
      req.destroy();
    });
    ws.on('error', () => undefined);
  });
}

describe('the WebSocket of the page', () => {
  it('accepts a page of its own address', async () => {
    const port = await start();
    const ws = await upgrade(port, `http://127.0.0.1:${port}`);
    expect(ws).toBeInstanceOf(WebSocket);
    (ws as WebSocket).terminate();
  });

  it.each([
    ['another host', () => 'http://example.org'],
    ['another port', (port: number) => `http://127.0.0.1:${port + 1}`],
    ['another name of this computer', (port: number) => `http://localhost:${port}`],
    ['the origin "null"', () => 'null'],
    ['no address', () => 'nonsense'],
    ['no origin', () => undefined],
  ])('refuses %s with 403', async (_what, origin) => {
    const port = await start();
    expect(await upgrade(port, origin(port))).toBe(403);
    expect(status(await request(port, '/'))).toBe(200);
  });

  it('creates a room, whose socket outlives the time a request has', async () => {
    const events: RoomEvent[] = [];
    const port = await start({ requestMs: 300, onRoom: (event) => events.push(event) });
    const ws = (await upgrade(port, `http://127.0.0.1:${port}`)) as WebSocket;
    const welcome = new Promise<string>((resolve) => ws.once('message', (data) => resolve(String(data))));
    ws.send(JSON.stringify({ t: 'createRoom', v: PROTOCOL_VERSION, name: 'Ada' }));
    expect(JSON.parse(await welcome)).toMatchObject({ t: 'welcome' });
    await new Promise((resolve) => setTimeout(resolve, 2000));
    expect(ws.readyState).toBe(WebSocket.OPEN);
    await router!.close();
    expect(events.map((event) => event.type)).toEqual(['opened', 'closed']);
    ws.terminate();
  });
});

describe('closing', () => {
  it('ends open and half-sent connections and frees the port', async () => {
    const port = await start();
    const silent = open(port);
    const half = open(port);
    half.write('GET / HT');
    const idle = open(port);
    idle.write('GET / HTTP/1.1\r\nHost: a\r\n\r\n');
    await new Promise((resolve) => idle.once('data', resolve));
    const ws = (await upgrade(port, `http://127.0.0.1:${port}`)) as WebSocket;
    const gone = [silent, half, idle].map((socket) => new Promise((resolve) => socket.on('close', resolve).resume()));
    const wsGone = new Promise((resolve) => ws.on('close', resolve));

    await router!.close();
    await Promise.all([...gone, wsGone]);
    const next = createServer();
    await new Promise<void>((resolve, reject) => {
      next.once('error', reject);
      next.listen(port, '127.0.0.1', resolve);
    });
    await new Promise((resolve) => next.close(resolve));
  });

  it('rejects a port that is taken', async () => {
    const taken = createServer();
    await new Promise<void>((resolve) => taken.listen(0, '127.0.0.1', resolve));
    const { port } = taken.address() as { port: number };
    await expect(start({ port })).rejects.toMatchObject({ code: 'EADDRINUSE' });
    await new Promise((resolve) => taken.close(resolve));
  });
});
