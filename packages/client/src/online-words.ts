import { PROTOCOL_VERSION, decodeFirstMessage, encodeClientMessage } from '@claudeline/protocol';
import type { FirstMessage, RoomMessage } from '@claudeline/protocol';
import type { Entry, SessionEnd } from './net/session';

// The sentences of the online screen: each says what to do.

export const BAD_SERVER = 'The server address in this link is not valid. It has to start with ws:// or wss://.';

export const REFUSED = 'The game server refused that. Reload the page and try again.';

export const TEAM_FULL = 'That team is full.';
/** The server's `teamFull` for a lower team size: too many in a team, or someone in a seat that would go. */
export const NOT_ALL_FIT = 'Not everyone fits into 2v2. Someone has to switch team, or leave and join again.';

/** What the room waits for, as the player in `seat` sees it. '' once everyone is ready. */
export function roomSentence(room: RoomMessage, seat: number): string {
  const humans = room.seats.filter((other) => other.kind === 'human');
  if (!humans.some((other) => other.seat === seat && other.ready)) {
    return 'Pick a team and a champion. The match starts when everyone is ready.';
  }
  const names = humans.filter((other) => !other.ready).map((other) => other.name);
  const last = names.pop();
  if (last === undefined) return '';
  return `Waiting for ${names.length === 0 ? last : `${names.join(', ')} and ${last}`}.`;
}

export function endSentence(end: SessionEnd, entry: Entry): string {
  if (end.why === 'unreachable') {
    return 'The game server does not answer. Check that it is running and that you are in the same network, then try again.';
  }
  const code = entry.kind === 'join' ? entry.roomCode : null;
  if (end.why === 'lost') {
    const lost = 'The connection to the room is lost.';
    return code === null ? lost : `${lost} Join again with the code ${code}.`;
  }
  if (end.code === 'version') return 'This page is older than the game server. Reload the page.';
  if (code !== null) {
    if (end.code === 'roomNotFound') return `There is no room ${code}. Check the code, or ask for a new link.`;
    if (end.code === 'roomFull') {
      return `Room ${code} is full. Ask the host to make a place free, or create your own room.`;
    }
    if (end.code === 'matchRunning') return `Room ${code} is in the middle of a match. Join when it is over.`;
  } else if (end.code === 'roomFull') {
    return 'The game server has no space for another room. Try again later.';
  }
  return REFUSED;
}

/** Asks the protocol's own rule, so there is no second copy of it. */
function accepted(message: FirstMessage): boolean {
  return decodeFirstMessage(encodeClientMessage(message)).ok;
}

export function nameProblem(name: string): string | null {
  if (name.trim() === '') return 'Enter a name first.';
  return accepted({ t: 'createRoom', v: PROTOCOL_VERSION, name }) ? null : 'A name has at most 16 characters.';
}

export function codeProblem(code: string): string | null {
  return accepted({ t: 'joinRoom', v: PROTOCOL_VERSION, roomCode: code, name: 'x' })
    ? null
    : 'A room code has 5 letters and digits, like KQ7RM.';
}
