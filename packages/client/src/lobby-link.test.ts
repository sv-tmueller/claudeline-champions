import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyText, roomLink } from './lobby-link';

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
