import { PROTOCOL_VERSION, decodeFirstMessage, encodeClientMessage } from '@claudeline/protocol';

// The seat this tab holds in a room, so that a reload or a lost connection leads back to it. A tab has one.

const KEY = 'claudeline-champions.seat';

/** A storage that is missing or throws behaves like an empty one. */
export interface SeatStore {
  /** The token for this server and this room, or null. An empty code matches any room. */
  load(server: string, roomCode: string): string | null;
  save(server: string, token: string): void;
  forget(): void;
}

export function createSeatStore(
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | undefined,
): SeatStore {
  return {
    load(server, roomCode) {
      try {
        const stored = JSON.parse(storage?.getItem(KEY) ?? 'null') as { server?: unknown; token?: unknown } | null;
        const token = stored?.token;
        if (stored?.server !== server || typeof token !== 'string') return null;
        // Asks the protocol's own rule: a token it cannot send is no seat.
        const sent = encodeClientMessage({ t: 'reconnect', v: PROTOCOL_VERSION, token });
        if (!decodeFirstMessage(sent).ok) return null;
        return roomCode === '' || token.startsWith(`${roomCode}.`) ? token : null;
      } catch {
        return null;
      }
    },
    save(server, token) {
      try {
        storage?.setItem(KEY, JSON.stringify({ server, token }));
      } catch {
        // A full or denied storage: the seat is not remembered.
      }
    },
    forget() {
      try {
        storage?.removeItem(KEY);
      } catch {
        // As above.
      }
    },
  };
}
