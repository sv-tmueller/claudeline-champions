// Is the match still connected? The server sends 20 snapshots a second, so a few seconds of nothing is a
// dead connection, which a browser can take a minute to report. No timer of its own: the caller asks.

export const SNAPSHOT_LATE_MS = 4000;

export interface LinkWatch {
  /** A message came. */
  heard(nowMs: number): void;
  /** The socket closed. */
  closed(): void;
  lost(nowMs: number): boolean;
}

export function createLinkWatch(nowMs: number): LinkWatch {
  let heardMs = nowMs;
  let shut = false;
  return {
    heard(now) {
      heardMs = now;
    },
    closed() {
      shut = true;
    },
    lost(now) {
      return shut || now - heardMs >= SNAPSHOT_LATE_MS;
    },
  };
}
