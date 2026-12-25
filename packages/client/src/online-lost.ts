import { ANSWER_LATE_MS } from './net/session';
import type { Transport } from './net/transport';
import { FIRST_WAIT_MS, GIVE_UP_MS, LONGEST_WAIT_MS } from './online-flow';
import { LOST_TRYING, SERVER_GONE } from './online-words';

// A running match is never taken apart in the page. When its connection is lost, the page waits until the
// server answers again and then loads itself: the new page finds its seat (online-seat.ts). No DOM.

export interface ServerWait {
  /** A new socket to the server, only to see that it is there. */
  connect(): Transport;
  now(): number;
  /** Loads the page again. */
  reload(): void;
  say(sentence: string): void;
}

export function waitForServer(options: ServerWait): void {
  const lostMs = options.now();
  let waitMs = FIRST_WAIT_MS;
  let dueMs = lostMs + waitMs;
  // The try in flight, and when it started.
  let trying: { transport: Transport; sinceMs: number } | null = null;
  let over = false;
  options.say(LOST_TRYING);

  function end(): void {
    over = true;
    clearInterval(ticking);
    trying?.transport.close();
    trying = null;
  }

  function attempt(): void {
    const transport = options.connect();
    trying = { transport, sinceMs: options.now() };
    transport.setHandlers({
      open() {
        if (over) return;
        end();
        options.reload();
      },
      message() {},
      closed() {
        // Not one that was given up on: only the try in flight counts.
        if (over || trying?.transport !== transport) return;
        trying = null;
        waitMs = Math.min(waitMs * 2, LONGEST_WAIT_MS);
        dueMs = options.now() + waitMs;
      },
    });
  }

  const ticking = setInterval(() => {
    const now = options.now();
    if (now - lostMs >= GIVE_UP_MS) {
      end();
      options.say(SERVER_GONE);
    } else if (trying === null) {
      if (now >= dueMs) attempt();
    } else if (now - trying.sinceMs >= ANSWER_LATE_MS) {
      // A socket that never opens does not close either for a long time.
      trying.transport.close();
    }
  }, 250);
}
