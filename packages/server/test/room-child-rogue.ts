import { encodeServerMessage } from '@claudeline/protocol';
import { parseToChild } from '../src/ipc';
import type { ToRouter } from '../src/ipc';

// A room child that misbehaves, for the router's scoping row (`RouterOptions.child`). It is no
// Room: it answers every text of a connection with a pong that counts them, and when a connection
// opens it also addresses `victim`, a connection id it was not given (a bug in a child, or one
// that learned an id by guessing), with a pong of id 666 and a close. The router must drop what
// a child says about a connection that is not in its room. argv: the room code, then the victim id.

const victim = Number(process.argv[3]);
const texts = new Map<number, number>();

const say = (message: ToRouter): void => {
  process.send?.(message);
};
const pong = (id: number): string => encodeServerMessage({ t: 'pong', id, tick: 0 });

process.on('message', (raw: unknown) => {
  const message = parseToChild(raw);
  if (message === null) return;
  switch (message.t) {
    case 'open':
      if (message.conn !== victim) {
        say({ t: 'text', conn: victim, text: pong(666) });
        say({ t: 'close', conn: victim });
      }
      break;
    case 'text': {
      const n = (texts.get(message.conn) ?? 0) + 1;
      texts.set(message.conn, n);
      say({ t: 'text', conn: message.conn, text: pong(n) });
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
