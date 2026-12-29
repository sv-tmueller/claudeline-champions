import { describe, expect, it } from 'vitest';
import type { RoomMessage, SeatInfo } from '@claudeline/protocol';
import type { Entry, SessionEnd } from './net/session';
import {
  BAD_SERVER,
  FROM_LINK,
  NOT_ALL_FIT,
  TEAM_FULL,
  codeProblem,
  endSentence,
  isHosted,
  nameProblem,
  roomSentence,
  seatState,
  seatTags,
} from './online-words';

const CREATE: Entry = { kind: 'create', name: 'Ada' };
const JOIN: Entry = { kind: 'join', name: 'Ada', roomCode: 'KQ7RM' };
const refused = (code: Extract<SessionEnd, { why: 'refused' }>['code']): SessionEnd => ({ why: 'refused', code });
const OTHER = 'The game server refused that. Reload the page and try again.';

describe('the sentences of the online screen', () => {
  it.each<[string, SessionEnd, Entry, string]>([
    [
      'unreachable',
      { why: 'unreachable' },
      CREATE,
      'The game server does not answer. Check that it is running and that you are in the same network, then try again.',
    ],
    ['lost', { why: 'lost' }, JOIN, 'The connection to the room is lost. Join again with the code KQ7RM.'],
    ['lost before the code is known', { why: 'lost' }, CREATE, 'The connection to the room is lost.'],
    ['version', refused('version'), JOIN, 'This page is older than the game server. Reload the page.'],
    ['roomNotFound', refused('roomNotFound'), JOIN, 'There is no room KQ7RM. Check the code, or ask for a new link.'],
    [
      'roomFull joining',
      refused('roomFull'),
      JOIN,
      'Room KQ7RM is full. Ask the host to make a place free, or create your own room.',
    ],
    ['roomFull creating', refused('roomFull'), CREATE, 'The game server has no space for another room. Try again later.'],
    ['matchRunning', refused('matchRunning'), JOIN, 'Room KQ7RM is in the middle of a match. Join when it is over.'],
    ['another code', refused('badMessage'), JOIN, OTHER],
    ['a code a create cannot get', refused('matchRunning'), CREATE, OTHER],
  ])('%s', (_name, end, entry, sentence) => {
    expect(endSentence(end, entry)).toBe(sentence);
  });

  it.each<[string, SessionEnd, Entry, string]>([
    [
      'unreachable',
      { why: 'unreachable' },
      CREATE,
      'The game server does not answer. It may be starting: try again in a few seconds, or reload the page.',
    ],
    [
      'roomFull joining',
      refused('roomFull'),
      JOIN,
      'Room KQ7RM is full. Ask the host to make a place free, or try again later.',
    ],
    ['roomFull creating', refused('roomFull'), CREATE, 'The game server has no space for another room. Try again later.'],
  ])('of a hosted server: %s', (_name, end, entry, sentence) => {
    expect(['wss://a.example', 'ws://192.168.1.20:8787'].map(isHosted)).toEqual([true, false]);
    expect(endSentence(end, entry, false, true)).toBe(sentence);
  });

  it.each([
    ['', 'Enter a name first.'],
    ['   ', 'Enter a name first.'],
    ['Ada', null],
    ['a'.repeat(16), null],
    ['a'.repeat(17), 'A name has at most 16 characters.'],
  ])('the name %j', (name, sentence) => {
    expect(nameProblem(name)).toBe(sentence);
  });

  it.each([
    ['KQ7RM', null],
    ['', 'A room code has 5 letters and digits, like KQ7RM.'],
    ['KQ7', 'A room code has 5 letters and digits, like KQ7RM.'],
    ['KQ7R!', 'A room code has 5 letters and digits, like KQ7RM.'],
  ])('the code %j', (code, sentence) => {
    expect(codeProblem(code)).toBe(sentence);
  });

  const human = (seat: number, name: string, ready: boolean): SeatInfo =>
    ({ seat, team: 'A', kind: 'human', name, championId: 'hargrim', ready, connected: true });
  const open = (seat: number): SeatInfo =>
    ({ seat, team: null, kind: 'open', name: '', championId: null, ready: false, connected: false });
  const room = (...seats: SeatInfo[]): RoomMessage => ({
    t: 'room',
    roomCode: 'KQ7RM',
    phase: 'lobby',
    hostSeat: 0,
    settings: { teamSize: 3, arenaId: 'arena01', difficulty: 'normal' },
    seats,
  });
  const CHOOSE = 'Choose your champion, then press Ready.';

  it('tells a player who is not ready to choose, whatever the others are', () => {
    expect(roomSentence(room(human(0, 'Ada', false), human(1, 'Bo', true)), 0)).toBe(CHOOSE);
    expect(roomSentence(room(human(0, 'Ada', true), human(1, 'Bo', false)), 1)).toBe(CHOOSE);
  });

  it('names one or two a ready player waits for, in seat order, and no bot or open seat', () => {
    expect(roomSentence(room(human(0, 'Ada', true), human(1, 'Bo', false), open(2)), 0)).toBe('Waiting for Bo.');
    expect(roomSentence(room(human(0, 'Ada', true), human(1, 'Bo', false), human(2, 'Cem', false)), 0)).toBe(
      'Waiting for Bo and Cem.',
    );
  });

  it('counts them from three on', () => {
    const others = [human(0, 'Bo', false), human(2, 'Cem', false), human(3, 'Dee', false)];
    expect(roomSentence(room(human(1, 'Ada', true), ...others), 1)).toBe('Waiting for 3 players.');
    expect(roomSentence(room(human(1, 'Ada', true), ...others, human(4, 'Eli', false)), 1)).toBe('Waiting for 4 players.');
  });

  it('says so once everyone is ready', () => {
    expect(roomSentence(room(human(0, 'Ada', true), open(1)), 0)).toBe('Everyone is ready.');
  });

  it('names a player who is away like any other who is not ready', () => {
    const away = { ...human(1, 'Bo', false), connected: false };
    expect(roomSentence(room(human(0, 'Ada', true), away), 0)).toBe('Waiting for Bo.');
  });

  it('says for each place whether its player is ready, choosing or away', () => {
    expect(seatState(human(0, 'Ada', true))).toBe('Ready');
    expect(seatState(human(0, 'Ada', false))).toBe('Choosing');
    expect(seatState({ ...human(0, 'Ada', false), connected: false })).toBe('Away');
  });

  it('marks who is this player and who the host', () => {
    expect(seatTags(true, true)).toBe('(you, host)');
    expect(seatTags(true, false)).toBe('(you)');
    expect(seatTags(false, true)).toBe('(host)');
    expect(seatTags(false, false)).toBe('');
  });

  it('has one for the page of a link', () => {
    expect(FROM_LINK).toBe('You opened the link to this room. Enter your name and join.');
  });

  it.each<[string, SessionEnd, boolean, string]>([
    ['badToken after a return', refused('badToken'), false, 'Your place in room KQ7RM is gone. Join again.'],
    ['badToken in the room', refused('badToken'), true, 'You opened this room in another tab. Go on there.'],
    ['roomNotFound after a return', refused('roomNotFound'), false, 'Room KQ7RM is closed. Create a new one.'],
    ['a lost try to return', { why: 'lost' }, true, 'The connection to the room is lost. Join again with the code KQ7RM.'],
  ])('%s', (_name, end, welcomed, sentence) => {
    expect(endSentence(end, { kind: 'return', token: 'KQ7RM.AAAAAAAAAAAAAAAAAAAAAA' }, welcomed)).toBe(sentence);
  });

  it('has one for a full team', () => {
    expect(TEAM_FULL).toBe('That team is full.');
  });

  it('has one for a team size the people in the room do not fit', () => {
    expect(NOT_ALL_FIT).toBe('Not everyone fits into 2v2. Someone has to switch team, or leave and join again.');
  });

  it('has one for a server address that is not valid', () => {
    expect(BAD_SERVER).toBe('The server address in this link is not valid. It has to start with ws:// or wss://.');
  });
});
