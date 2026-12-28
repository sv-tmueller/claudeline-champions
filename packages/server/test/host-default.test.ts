import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { failedText, startedText, startHost } from '../src/host';
import { portFrom } from '../src/port-env';
import { startRouter } from '../src/router';

// What `startHost` would listen on. The router is a fake, so nothing is opened: a test must not listen
// on every network of the computer it runs on.

vi.mock('../src/router', () => ({
  DEFAULT_PORT: 8787,
  startRouter: vi.fn(async () => ({ port: 8787, rooms: new Map(), close: async () => undefined })),
}));

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  vi.mocked(startRouter).mockClear();
});

function build(): string {
  const root = mkdtempSync(join(tmpdir(), 'claudeline-host-'));
  dirs.push(root);
  writeFileSync(join(root, 'index.html'), '<!doctype html>');
  return root;
}

const asked = () => vi.mocked(startRouter).mock.calls[0]![0]!;

describe('where the host listens', () => {
  it('listens on every network, on port 8787, unless told otherwise', async () => {
    await startHost({ root: build() });
    expect([asked().host, asked().port]).toEqual(['0.0.0.0', 8787]);
    expect(asked().server?.listening).toBe(false);
  });

  it('takes a host and a port of its own', async () => {
    await startHost({ root: build(), host: '127.0.0.2', port: 9000 });
    expect([asked().host, asked().port]).toEqual(['127.0.0.2', 9000]);
  });

  // A friend's page never asks for them, and a friend need not learn the address in another network, such as a VPN.
  it.each([
    ['127.0.0.1', 200],
    ['::1', 200],
    ['::ffff:127.0.0.1', 200],
    ['192.168.1.21', 404],
    ['::ffff:192.168.1.21', 404],
    ['1.127.0.0', 404],
    [undefined, 404],
  ])('tells its addresses only to the computer it runs on: %s gets %i', async (remoteAddress, status) => {
    await startHost({ root: build(), host: '127.0.0.2' });
    const response = { writeHead: vi.fn(), end: vi.fn() };
    const request = { method: 'GET', url: '/addresses.json', headers: {}, socket: { remoteAddress, localPort: 8787 } };
    asked().server!.emit('request', request, response);
    expect(response.writeHead.mock.calls[0]![0]).toBe(status);
    expect(String(response.end.mock.calls[0]![0])).toBe(status === 200 ? '["http://127.0.0.2:8787"]' : '');
  });

  it('says how to get a page when there is no build', async () => {
    const empty = join(build(), 'none');
    await expect(startHost({ root: empty, host: '127.0.0.1' })).rejects.toThrow(
      'Run npm run online, which builds the page first.',
    );
    expect(startRouter).not.toHaveBeenCalled();
  });
});

describe('what npm run online prints', () => {
  it('ends with the addresses, what to do with them and how to stop', () => {
    expect(startedText(8787, ['http://192.168.1.20:8787', 'http://10.8.0.2:8787'], undefined)).toBe(
      [
        '',
        'Claudeline Champions is running.',
        '',
        '  On this computer:  http://127.0.0.1:8787',
        '  For your friends:  http://192.168.1.20:8787',
        '  For your friends:  http://10.8.0.2:8787',
        '',
        'Open the first address in your browser and send your friends the one of the network you share.',
        'Press Ctrl+C to stop.',
      ].join('\n'),
    );
  });

  it('says so without a network', () => {
    const text = startedText(8787, [], undefined);
    expect(text).toContain('  On this computer:  http://127.0.0.1:8787\n\n');
    expect(text).toContain('This computer is in no network, so only you can open it.');
    expect(text).not.toContain('For your friends');
  });

  it('names the one address of a host of its own', () => {
    expect(startedText(9000, ['http://127.0.0.2:9000'], '127.0.0.2').split('\n').slice(3)).toEqual([
      '  http://127.0.0.2:9000',
      '',
      'Open this address in your browser and send it to your friends.',
      'Press Ctrl+C to stop.',
    ]);
  });

  it.each([
    ['EADDRINUSE', 'Port 8787 is in use: close the program that has it, or start with PORT=8788 npm run online.'],
    ['EACCES', 'This computer does not let the game use port 8787: start with PORT=8788 npm run online.'],
    ['EADDRNOTAVAIL', 'This computer has no address 10.0.0.9: start without HOST.'],
    ['ENOTFOUND', 'This computer has no address 10.0.0.9: start without HOST.'],
  ])('answers %s with one sentence that says what to do', (code, sentence) => {
    const error = Object.assign(new Error('listen failed'), { code });
    expect(failedText(error, 8787, '10.0.0.9')).toBe(sentence);
  });

  it('passes on any other sentence', () => {
    expect(failedText(new Error('Run npm run online, which builds the page first.'), 8787, undefined)).toBe(
      'Run npm run online, which builds the page first.',
    );
  });

  it('reads PORT as npm run server does', () => {
    expect([portFrom(undefined), portFrom(''), portFrom('9000')]).toEqual([8787, 8787, 9000]);
    expect(() => portFrom('x')).toThrow('PORT must be an integer from 0 to 65535, not "x"');
  });
});
