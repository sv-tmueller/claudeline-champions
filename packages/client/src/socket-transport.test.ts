import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSocketTransport } from './socket-transport';

class StubSocket {
  static readonly OPEN = 1;
  static made: StubSocket[] = [];
  readyState = 0;
  readonly sent: string[] = [];
  closes = 0;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  constructor(readonly url: string) {
    StubSocket.made.push(this);
  }
  send(text: string): void {
    this.sent.push(text);
  }
  close(): void {
    this.closes += 1;
  }
}

function setup() {
  StubSocket.made = [];
  vi.stubGlobal('WebSocket', StubSocket);
  const transport = createSocketTransport('ws://a:1');
  const log: string[] = [];
  transport.setHandlers({
    open: () => log.push('open'),
    message: (text) => log.push(`message ${text}`),
    closed: () => log.push('closed'),
  });
  const socket = StubSocket.made[0] as StubSocket;
  return { transport, socket, log };
}

describe('the socket transport', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('hands on open, text and close', () => {
    const { socket, log } = setup();
    expect(socket.url).toBe('ws://a:1');
    socket.onopen?.();
    socket.onmessage?.({ data: 'x' });
    socket.onclose?.();
    expect(log).toEqual(['open', 'message x', 'closed']);
  });

  it('ignores a frame that is not text', () => {
    const { socket, log } = setup();
    socket.onmessage?.({ data: new ArrayBuffer(2) });
    expect(log).toEqual([]);
  });

  it('sends only while the socket is open, and closes it', () => {
    const { transport, socket } = setup();
    transport.send('early');
    socket.readyState = StubSocket.OPEN;
    transport.send('now');
    socket.readyState = 3;
    transport.send('late');
    expect(socket.sent).toEqual(['now']);
    transport.close();
    expect(socket.closes).toBe(1);
  });

  it('reports closed in a microtask when the browser refuses the address', async () => {
    vi.stubGlobal(
      'WebSocket',
      class {
        constructor() {
          throw new Error('refused');
        }
      },
    );
    const transport = createSocketTransport('ws://a:1#x');
    let closed = 0;
    transport.setHandlers({ open: () => {}, message: () => {}, closed: () => closed++ });
    expect(closed).toBe(0);
    await Promise.resolve();
    expect(closed).toBe(1);
    expect(() => {
      transport.send('x');
      transport.close();
    }).not.toThrow();
  });
});
