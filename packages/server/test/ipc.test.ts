import { describe, expect, it } from 'vitest';
import { parseToChild, parseToRouter } from '../src/ipc';

// The IPC between router and child is internal, but each side reads it as `unknown`: a message of
// the wrong shape is dropped, never thrown on.

describe('parseToChild', () => {
  it('reads each message the router sends', () => {
    expect(parseToChild({ t: 'open', conn: 4 })).toEqual({ t: 'open', conn: 4 });
    expect(parseToChild({ t: 'text', conn: 4, text: '{}' })).toEqual({ t: 'text', conn: 4, text: '{}' });
    expect(parseToChild({ t: 'close', conn: 4 })).toEqual({ t: 'close', conn: 4 });
    expect(parseToChild({ t: 'congested', conn: 4, on: true })).toEqual({ t: 'congested', conn: 4, on: true });
  });

  it('drops what is not one, and keeps no field it does not know', () => {
    expect(parseToChild(null)).toBeNull();
    expect(parseToChild('open')).toBeNull();
    expect(parseToChild({ t: 'open' })).toBeNull();
    expect(parseToChild({ t: 'open', conn: 1.5 })).toBeNull();
    expect(parseToChild({ t: 'text', conn: 1 })).toBeNull();
    expect(parseToChild({ t: 'congested', conn: 1, on: 'yes' })).toBeNull();
    expect(parseToChild({ t: 'empty' })).toBeNull();
    expect(parseToChild({ t: 'open', conn: 1, extra: 1 })).toEqual({ t: 'open', conn: 1 });
  });
});

describe('parseToRouter', () => {
  it('reads each message a child sends', () => {
    expect(parseToRouter({ t: 'text', conn: 2, text: 'x' })).toEqual({ t: 'text', conn: 2, text: 'x' });
    expect(parseToRouter({ t: 'close', conn: 2 })).toEqual({ t: 'close', conn: 2 });
    expect(parseToRouter({ t: 'empty' })).toEqual({ t: 'empty' });
  });

  it('drops what is not one', () => {
    expect(parseToRouter(undefined)).toBeNull();
    expect(parseToRouter({ t: 'text', conn: 2 })).toBeNull();
    expect(parseToRouter({ t: 'close' })).toBeNull();
    expect(parseToRouter({ t: 'open', conn: 2 })).toBeNull();
    expect(parseToRouter({ t: 'congested', conn: 2, on: true })).toBeNull();
  });
});
