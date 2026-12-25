import { roomSearch } from './online-address';

// The link a host gives to friends, and copying it.

export function roomLink(location: { origin: string; pathname: string; search: string }, roomCode: string): string {
  return `${location.origin}${location.pathname}${roomSearch(location.search, roomCode)}`;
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
