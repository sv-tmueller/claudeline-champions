import { encodeServerMessage } from '@claudeline/protocol';
import { parseToChild } from '../src/ipc';
import type { ToRouter } from '../src/ipc';

// A room child that says `empty` as soon as a connection opens and then stays alive, for the router's
// room-cap row (`RouterOptions.child`): the router drops the code of such a room, but its child has
// not exited, so the room still counts toward `maxRooms`. It answers every text with a pong that
// counts them, so a test knows the router has read the `empty`, and it exits when a connection closes.

const texts = new Map<number, number>();

const say = (message: ToRouter): void => {
  process.send?.(message);
};

process.on('message', (raw: unknown) => {
  const message = parseToChild(raw);
  if (message === null) return;
  switch (message.t) {
    case 'open':
      say({ t: 'empty' });
      break;
    case 'text': {
      const n = (texts.get(message.conn) ?? 0) + 1;
      texts.set(message.conn, n);
      say({ t: 'text', conn: message.conn, text: encodeServerMessage({ t: 'pong', id: n, tick: 0 }) });
      break;
    }
    case 'close':
      process.exit(0);
      break;
    case 'congested':
      break;
    default:
      message satisfies never;
  }
});
