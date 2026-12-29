import { PROTOCOL_VERSION, ROOM_CODE_LENGTH, decodeFirstMessage, encodeClientMessage } from '@claudeline/protocol';
import type { FirstMessage, RoomMessage, SeatInfo } from '@claudeline/protocol';
import type { Entry, SessionEnd } from './net/session';

// The sentences of the online screen: each says what to do.

export const BAD_SERVER = 'The server address in this link is not valid. It has to start with ws:// or wss://.';

export const REFUSED = 'The game server refused that. Reload the page and try again.';

/** While the page tries to get back to its seat. */
export const LOST_TRYING = 'The connection is lost. Trying again.';
/** While a page that was loaded again goes to its seat. */
export const backToRoom = (code: string): string => `Back to room ${code}`;
/** The server gave the seat to a second tab. */
export const ELSEWHERE = 'You opened this room in another tab. Go on there.';

export const MATCH_NOT_LOADED = 'The match did not load. Reload the page to try again.';

/** The tries to get back to a match ended without an answer. */
export const SERVER_GONE = 'The game server does not answer. Reload the page to try again.';

export const TEAM_FULL = 'That team is full.';
/** The server's `teamFull` for a lower team size: too many in a team, or someone in a seat that would go. */
export const NOT_ALL_FIT = 'Not everyone fits into 2v2. Someone has to switch team, or leave and join again.';

/** The page of a link, before anything was asked for. */
export const FROM_LINK = 'You opened the link to this room. Enter your name and join.';

/** What the room waits for, as the player in `seat` sees it. */
export function roomSentence(room: RoomMessage, seat: number): string {
  const humans = room.seats.filter((other) => other.kind === 'human');
  if (!humans.some((other) => other.seat === seat && other.ready)) return 'Choose your champion, then press Ready.';
  const names = humans.filter((other) => !other.ready).map((other) => other.name);
  if (names.length === 0) return 'Everyone is ready.';
  return names.length > 2 ? `Waiting for ${names.length} players.` : `Waiting for ${names.join(' and ')}.`;
}

/** What a place of the room says about its player. */
export function seatState(seat: SeatInfo): string {
  if (!seat.connected) return 'Away';
  return seat.ready ? 'Ready' : 'Choosing';
}

/** The marks behind that, '' for a player who is neither this one nor the host. */
export function seatTags(you: boolean, host: boolean): string {
  const tags = [...(you ? ['you'] : []), ...(host ? ['host'] : [])];
  return tags.length === 0 ? '' : `(${tags.join(', ')})`;
}

/** The room a token leads back to: it starts with the code. */
export function tokenRoom(token: string): string {
  return token.slice(0, ROOM_CODE_LENGTH);
}

/** A server on the internet (docs/hosting.md), not one a player runs: a browser reaches those over HTTPS only. */
export const isHosted = (server: string): boolean => server.startsWith('wss:');

/** `welcomed`: the server had given this session its seat when it ended. `hosted`: `isHosted` of the server. */
export function endSentence(end: SessionEnd, entry: Entry, welcomed = false, hosted = false): string {
  if (end.why === 'unreachable') {
    // It sleeps while nobody plays, and it does not say so when an invitation has ended: the page does, loaded again.
    if (hosted) {
      return 'The game server does not answer. It may be starting: try again in a few seconds, or reload the page.';
    }
    return 'The game server does not answer. Check that it is running and that you are in the same network, then try again.';
  }
  const code = entry.kind === 'join' ? entry.roomCode : entry.kind === 'return' ? tokenRoom(entry.token) : null;
  if (end.why === 'lost') {
    const lost = 'The connection to the room is lost.';
    return code === null ? lost : `${lost} Join again with the code ${code}.`;
  }
  if (end.code === 'version') return 'This page is older than the game server. Reload the page.';
  if (end.code === 'badToken') {
    if (welcomed) return ELSEWHERE;
    if (code !== null) return `Your place in room ${code} is gone. Join again.`;
  }
  if (entry.kind === 'return' && end.code === 'roomNotFound') return `Room ${code} is closed. Create a new one.`;
  if (code !== null) {
    if (end.code === 'roomNotFound') return `There is no room ${code}. Check the code, or ask for a new link.`;
    if (end.code === 'roomFull') {
      // A hosted server has this one room.
      if (hosted) return `Room ${code} is full. Ask the host to make a place free, or try again later.`;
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
