import { roomSearch } from './online-address';

// The link a host gives to friends, and copying it.

export function roomLink(location: { origin: string; pathname: string; search: string }, roomCode: string): string {
  return `${location.origin}${location.pathname}${roomSearch(location.search, roomCode)}`;
}

/** A page opened as this computer: its own address leads a friend nowhere. */
export function isLocal(hostname: string): boolean {
  return ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
}

export const NO_NETWORK = 'Friends cannot open this link. Connect this computer to a network.';

/**
 * The links the room shows: one for each address of the computer. `addresses` is null where none was asked
 * for or none has come yet, and empty without an answer or without a network.
 */
export function friendLinks(
  location: { origin: string; pathname: string; search: string },
  roomCode: string,
  addresses: readonly string[] | null,
): { links: string[]; note: string } {
  if (addresses === null || addresses.length === 0) {
    return { links: [roomLink(location, roomCode)], note: addresses === null ? '' : NO_NETWORK };
  }
  const { pathname, search } = location;
  return { links: addresses.map((origin) => roomLink({ origin, pathname, search }, roomCode)), note: '' };
}

/** The addresses the server of `npm run online` says the computer has, none when it does not say. */
export async function readAddresses(
  ask: (path: string) => Promise<{ ok: boolean; json(): Promise<unknown> }>,
): Promise<string[]> {
  try {
    const answer = await ask('addresses.json');
    const list = answer.ok ? await answer.json() : null;
    if (!Array.isArray(list)) return [];
    return list.filter((entry): entry is string => typeof entry === 'string' && entry.startsWith('http://'));
  } catch {
    return [];
  }
}

/** Copies through the clipboard, or from the selected field where the browser has none (a plain http address). True when it worked. */
export async function copyText(text: string, field: HTMLInputElement): Promise<boolean> {
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Refused: the field below still works.
  }
  field.focus();
  field.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  }
}
