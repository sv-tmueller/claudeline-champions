import { describe, expect, it } from 'vitest';
import { DEV_SERVER, opensOnline, roomOf, roomSearch, serverAddress, tidyCode } from './online-address';

const at = (search: string, protocol = 'http:', host = '192.168.1.5:5173') => ({ search, protocol, host });

describe('the server of the online mode', () => {
  it.each([
    ['the page its own host over http', at(''), false, 'ws://192.168.1.5:5173'],
    ['the page its own host over https', at('', 'https:', 'play.example'), false, 'wss://play.example'],
    ['this computer in dev', at(''), true, DEV_SERVER],
    ['a ws address in the link', at('?server=ws://10.0.0.2:9000'), true, 'ws://10.0.0.2:9000'],
    ['a wss address in the link', at('?server=wss://play.example'), false, 'wss://play.example'],
    ['an empty one in the link', at('?server='), true, DEV_SERVER],
    ['an http address', at('?server=http://127.0.0.1'), true, null],
    ['no address at all', at('?server=kitchen'), false, null],
  ])('is %s', (_name, location, dev, expected) => {
    expect(serverAddress(location, dev)).toBe(expected);
  });
});

describe('the address of the online screen', () => {
  it.each([
    ['', false],
    ['?zoom=1', false],
    ['?room=', false],
    ['?server=', false],
    ['?room=KQ7RM', true],
    ['?server=ws://127.0.0.1:8787', true],
    ['?online=1', true],
  ])('%j opens it: %s', (search, expected) => {
    expect(opensOnline(search)).toBe(expected);
  });

  it('tidies a code as typed', () => {
    expect(tidyCode(' kq7-rm ')).toBe('KQ7RM');
    expect(tidyCode('')).toBe('');
  });

  it.each([
    ['?room=kq7-rm', 'KQ7RM'],
    ['?server=ws://a', ''],
    ['', ''],
  ])('reads the room of %j as %j', (search, expected) => {
    expect(roomOf(search)).toBe(expected);
  });

  it.each([
    ['', 'KQ7RM', '?room=KQ7RM'],
    ['?room=AAAAA&zoom=1', 'KQ7RM', '?room=KQ7RM'],
    ['?server=ws://a:1&x=2', 'KQ7RM', '?server=ws%3A%2F%2Fa%3A1&room=KQ7RM'],
    ['?server=ws://a:1&room=KQ7RM', '', '?server=ws%3A%2F%2Fa%3A1'],
    ['?room=KQ7RM', '', ''],
  ])('%j with the room %j is %j', (search, code, expected) => {
    expect(roomSearch(search, code)).toBe(expected);
  });
});
