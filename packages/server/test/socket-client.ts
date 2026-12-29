import { decodeServerMessage, encodeClientMessage } from '@claudeline/protocol';
import type { ClientMessage, ServerMessage } from '@claudeline/protocol';
import { WebSocket } from 'ws';

/** How long a wait for one message may take before the test fails with a clear error. */
const WAIT_MS = 30_000;

type Named<T extends ServerMessage['t']> = Extract<ServerMessage, { t: T }>;

/**
 * A real `ws` client of the router, for the socket test: it decodes what it receives through the
 * protocol codec, keeps every message in `inbox`, and waits on events, never on a poll.
 */
export class SocketClient {
  readonly inbox: ServerMessage[] = [];
  /** The close code once the socket has closed, else null. */
  closeCode: number | null = null;
  /** Called for every decoded message, before a waiter sees it. */
  onMessage: ((message: ServerMessage) => void) | null = null;
  private cursor = 0;
  private readonly waiters = new Set<() => void>();
  private readonly ws: WebSocket;

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.on('message', (data: Buffer, isBinary: boolean) => {
      if (isBinary) throw new Error('the router sent a binary frame');
      const decoded = decodeServerMessage(data.toString());
      if (!decoded.ok) throw new Error(`the router sent a message that does not decode: ${decoded.reason}`);
      this.inbox.push(decoded.message);
      this.onMessage?.(decoded.message);
      this.notify();
    });
    ws.on('close', (code: number) => {
      this.closeCode = code;
      this.notify();
    });
  }

  /**
   * Connects to the router on `port` and resolves when the socket is open. With `autoPong: false`
   * the client leaves the server's pings unanswered, as a lost one does. `headers` go out with the upgrade.
   */
  static open(
    port: number,
    options: { autoPong?: boolean; headers?: Record<string, string> } = {},
  ): Promise<SocketClient> {
    return new Promise((resolve, reject) => {
      const { autoPong = true, headers = {} } = options;
      const ws = new WebSocket(`ws://127.0.0.1:${port}`, { autoPong, headers });
      const client = new SocketClient(ws);
      ws.once('open', () => resolve(client));
      ws.once('error', reject);
    });
  }

  send(message: ClientMessage): void {
    this.ws.send(encodeClientMessage(message));
  }

  /** One frame as it is, text or binary. */
  sendRaw(data: string | Uint8Array, binary = false): void {
    this.ws.send(data, { binary });
  }

  /** The network of this client dies: it reads nothing more and answers nothing, not even a close. */
  freeze(): void {
    this.ws.pause();
  }

  /** Gives the seat up and closes, so the room does not hold it. A socket that is shut sends nothing. */
  leave(): void {
    if (this.closeCode === null) this.send({ t: 'leave' });
    this.close();
  }

  /** Closes from the client's side. A frozen client cannot shake hands, so it just drops the socket. */
  close(): void {
    if (this.ws.isPaused) this.ws.terminate();
    else this.ws.close();
  }

  private notify(): void {
    for (const wake of [...this.waiters]) wake();
  }

  /** Resolves with `read()` as soon as it returns something, re-checking on each message and on close. */
  private until<T>(what: string, read: () => T | undefined): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiters.delete(check);
        reject(new Error(`no ${what} within ${WAIT_MS} ms`));
      }, WAIT_MS);
      const check = (): void => {
        const value = read();
        if (value !== undefined) {
          clearTimeout(timer);
          this.waiters.delete(check);
          resolve(value);
        } else if (this.closeCode !== null) {
          clearTimeout(timer);
          this.waiters.delete(check);
          reject(new Error(`the socket closed (${this.closeCode}) while waiting for ${what}`));
        }
      };
      this.waiters.add(check);
      check();
    });
  }

  /** The next message of this type that no earlier `next` consumed. */
  next<T extends ServerMessage['t']>(type: T): Promise<Named<T>> {
    return this.until(`a ${type} message`, () => {
      for (let i = this.cursor; i < this.inbox.length; i++) {
        const m = this.inbox[i];
        if (m !== undefined && m.t === type) {
          this.cursor = i + 1;
          return m as Named<T>;
        }
      }
      return undefined;
    });
  }

  /** The close code of the socket, waiting for it to close. */
  closed(): Promise<number> {
    return this.until('the socket to close', () => this.closeCode ?? undefined);
  }
}
