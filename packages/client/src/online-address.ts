// What the page address says about the online mode (online design section 9): which server, which room.

/** The server `npm run server` starts on this computer. */
export const DEV_SERVER = 'ws://127.0.0.1:8787';

/** `?server=` if it is a WebSocket address, else null. Without it the server the page came from. */
export function serverAddress(
  location: { search: string; protocol: string; host: string },
  dev: boolean,
): string | null {
  const asked = new URLSearchParams(location.search).get('server') ?? '';
  if (asked !== '') {
    try {
      const { protocol } = new URL(asked);
      return protocol === 'ws:' || protocol === 'wss:' ? asked : null;
    } catch {
      return null;
    }
  }
  if (dev) return DEV_SERVER;
  return `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}`;
}

export function opensOnline(search: string): boolean {
  const params = new URLSearchParams(search);
  // `online` is what Leave in a match writes when there is no server or room to name.
  return ['server', 'room', 'online'].some((key) => (params.get(key) ?? '') !== '');
}

export function roomOf(search: string): string {
  return tidyCode(new URLSearchParams(search).get('room') ?? '');
}

/** A code as the server writes it, from one as people type or read it out. */
export function tidyCode(text: string): string {
  return text.toUpperCase().replace(/[\s-]/g, '');
}

/** The query that names this room on the same server, '' when there is nothing to name. */
export function roomSearch(search: string, roomCode: string): string {
  const server = new URLSearchParams(search).get('server');
  const next = new URLSearchParams();
  if (server !== null) next.set('server', server);
  if (roomCode !== '') next.set('room', roomCode);
  const query = next.toString();
  return query === '' ? '' : `?${query}`;
}
