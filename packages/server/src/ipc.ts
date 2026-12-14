// The IPC between the router and a room child (online design section 4). These messages are
// internal to the server and not part of `protocol`: the router relays the text of a client message
// without parsing it, one per connection id, and the child's `Room` answers in the same terms.

/** Router to child. */
export type ToChild =
  | { t: 'open'; conn: number }
  | { t: 'text'; conn: number; text: string }
  | { t: 'close'; conn: number }
  /** The socket's send buffer crossed the congestion limit (`on`) or fell back under it (online design section 8). */
  | { t: 'congested'; conn: number; on: boolean };

/** Child to router. */
export type ToRouter =
  | { t: 'text'; conn: number; text: string }
  | { t: 'close'; conn: number }
  /** The room has no human left: the router drops its code, and the child exits. */
  | { t: 'empty' };

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function connOf(r: Record<string, unknown>): number | null {
  return typeof r['conn'] === 'number' && Number.isInteger(r['conn']) ? r['conn'] : null;
}

/** The message of an IPC channel read as a `ToChild`, or null when it is not one. */
export function parseToChild(value: unknown): ToChild | null {
  const r = record(value);
  if (r === null) return null;
  const conn = connOf(r);
  if (conn === null) return null;
  switch (r['t']) {
    case 'open':
    case 'close':
      return { t: r['t'], conn };
    case 'text':
      return typeof r['text'] === 'string' ? { t: 'text', conn, text: r['text'] } : null;
    case 'congested':
      return typeof r['on'] === 'boolean' ? { t: 'congested', conn, on: r['on'] } : null;
    default:
      return null;
  }
}

/** The message of an IPC channel read as a `ToRouter`, or null when it is not one. */
export function parseToRouter(value: unknown): ToRouter | null {
  const r = record(value);
  if (r === null) return null;
  if (r['t'] === 'empty') return { t: 'empty' };
  const conn = connOf(r);
  if (conn === null) return null;
  switch (r['t']) {
    case 'close':
      return { t: 'close', conn };
    case 'text':
      return typeof r['text'] === 'string' ? { t: 'text', conn, text: r['text'] } : null;
    default:
      return null;
  }
}
