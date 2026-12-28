import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyText, friendLinks, isLocal, readAddresses, roomLink } from './lobby-link';

const at = (search: string) => ({ origin: 'http://192.168.1.20:5173', pathname: '/', search });

describe('the link to a room', () => {
  it('names the room on the server the page came from', () => {
    expect(roomLink(at(''), 'KQ7RM')).toBe('http://192.168.1.20:5173/?room=KQ7RM');
    expect(roomLink(at('?online=1'), 'KQ7RM')).toBe('http://192.168.1.20:5173/?room=KQ7RM');
  });

  it('keeps the server the address names, and the path', () => {
    expect(roomLink({ ...at('?server=ws%3A%2F%2Fa%3A1&room=AAAAA'), pathname: '/game/' }, 'KQ7RM')).toBe(
      'http://192.168.1.20:5173/game/?server=ws%3A%2F%2Fa%3A1&room=KQ7RM',
    );
  });
});

describe('a page opened on the computer of the server', () => {
  it.each(['localhost', '127.0.0.1', '[::1]'])('is one at %s', (hostname) => expect(isLocal(hostname)).toBe(true));
  it.each(['127.0.0.2', '192.168.1.20', 'mac.local', ''])('is not one at %s', (hostname) =>
    expect(isLocal(hostname)).toBe(false),
  );
});

describe('the links for friends', () => {
  const local = { origin: 'http://127.0.0.1:8787', pathname: '/', search: '' };
  const none = 'Friends cannot open this link. Connect this computer to a network.';

  it('is the own link where no address was asked for, or none has come yet', () => {
    expect(friendLinks(at(''), 'KQ7RM', null)).toEqual({ links: ['http://192.168.1.20:5173/?room=KQ7RM'], note: '' });
  });

  it('is one link for each address of the computer', () => {
    expect(friendLinks(local, 'KQ7RM', ['http://192.168.1.20:8787', 'http://10.8.0.2:8787'])).toEqual({
      links: ['http://192.168.1.20:8787/?room=KQ7RM', 'http://10.8.0.2:8787/?room=KQ7RM'],
      note: '',
    });
  });

  it('is the own link with a warning when there is no address or no answer', () => {
    expect(friendLinks(local, 'KQ7RM', [])).toEqual({ links: ['http://127.0.0.1:8787/?room=KQ7RM'], note: none });
  });
});

describe('reading the addresses of the computer', () => {
  const answering = (body: unknown, ok = true) => async (path: string) => {
    expect(path).toBe('addresses.json');
    return { ok, json: async () => body };
  };

  it('takes the list the server gives', async () => {
    const list = ['http://192.168.1.20:8787', 'http://10.8.0.2:8787'];
    expect(await readAddresses(answering(list))).toEqual(list);
  });

  it.each([
    ['is refused', answering(['http://a:1'], false)],
    ['is no list', answering({ a: 1 })],
    ['names something else', answering([1, 'javascript:alert(1)'])],
    ['is no JSON', async () => ({ ok: true, json: async () => JSON.parse('<!doctype html>') })],
    ['does not come', async () => Promise.reject(new Error('offline'))],
  ])('has none when the answer %s', async (_what, ask) => {
    expect(await readAddresses(ask)).toEqual([]);
  });
});

describe('copying the link', () => {
  afterEach(() => vi.unstubAllGlobals());

  function setup(clipboard: 'writes' | 'refuses' | 'none', command: boolean | 'throws') {
    const written: string[] = [];
    const commands: string[] = [];
    const writeText = async (text: string) => {
      if (clipboard === 'refuses') throw new Error('denied');
      written.push(text);
    };
    vi.stubGlobal('navigator', clipboard === 'none' ? {} : { clipboard: { writeText } });
    vi.stubGlobal('document', {
      execCommand(name: string) {
        commands.push(name);
        if (command === 'throws') throw new Error('not supported');
        return command;
      },
    });
    const field = { focus: vi.fn(), select: vi.fn() };
    const copy = () => copyText('http://a/?room=KQ7RM', field as unknown as HTMLInputElement);
    return { written, commands, field, copy };
  }

  it('writes to the clipboard and leaves the field alone', async () => {
    const s = setup('writes', false);
    expect(await s.copy()).toBe(true);
    expect(s.written).toEqual(['http://a/?room=KQ7RM']);
    expect(s.field.select).not.toHaveBeenCalled();
    expect(s.commands).toEqual([]);
  });

  it.each(['refuses', 'none'] as const)('copies from the selected field when the clipboard %s', async (clipboard) => {
    const s = setup(clipboard, true);
    expect(await s.copy()).toBe(true);
    expect(s.field.focus).toHaveBeenCalled();
    expect(s.field.select).toHaveBeenCalled();
    expect(s.commands).toEqual(['copy']);
  });

  it.each([false, 'throws'] as const)('says no and leaves the field selected when both fail (%s)', async (command) => {
    const s = setup('refuses', command);
    expect(await s.copy()).toBe(false);
    expect(s.field.select).toHaveBeenCalled();
  });
});
