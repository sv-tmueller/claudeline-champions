import { describe, expect, it } from 'vitest';
import type { Entry, SessionEnd } from './net/session';
import { BAD_SERVER, codeProblem, endSentence, nameProblem } from './online-words';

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

  it('has one for a server address that is not valid', () => {
    expect(BAD_SERVER).toBe('The server address in this link is not valid. It has to start with ws:// or wss://.');
  });
});
