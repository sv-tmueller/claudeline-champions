import { describe, expect, it } from 'vitest';
import { ACTIONS, DEFAULT_BINDINGS, UNBOUND, keyLabel, parseBindings, rebind, type Action } from './bindings';

/** The set without some actions, as a text stored before they existed has it. */
function without(bindings: Record<string, string>, ...dropped: string[]): Record<string, string> {
  return Object.fromEntries(Object.entries(bindings).filter(([action]) => !dropped.includes(action)));
}

describe('the default bindings', () => {
  // The table of docs/design/rules.md section 6.
  it('are the keys of the rules: WASD, Space, Q, E, R, F, the held C, the zoom keys = and - and the held preview key V', () => {
    expect(DEFAULT_BINDINGS).toEqual({
      up: 'KeyW',
      left: 'KeyA',
      down: 'KeyS',
      right: 'KeyD',
      SPACE: 'Space',
      Q: 'KeyQ',
      E: 'KeyE',
      R: 'KeyR',
      F: 'KeyF',
      selfCast: 'KeyC',
      zoomIn: 'Equal',
      zoomOut: 'Minus',
      preview: 'KeyV',
    });
  });

  it('list thirteen actions, each with its own code', () => {
    expect(ACTIONS).toEqual(['up', 'left', 'down', 'right', 'SPACE', 'Q', 'E', 'R', 'F', 'selfCast', 'zoomIn', 'zoomOut', 'preview']);
    expect(new Set(Object.values(DEFAULT_BINDINGS)).size).toBe(13);
  });
});

describe('rebind', () => {
  it('applies a free code and leaves the other actions alone', () => {
    const result = rebind(DEFAULT_BINDINGS, 'right', 'KeyL');
    expect(result).toEqual({ ok: true, bindings: { ...DEFAULT_BINDINGS, right: 'KeyL' } });
  });

  it('does not change the set it was given', () => {
    rebind(DEFAULT_BINDINGS, 'right', 'KeyL');
    expect(DEFAULT_BINDINGS.right).toBe('KeyD');
  });

  it('rejects a code that another action holds as a duplicate', () => {
    expect(rebind(DEFAULT_BINDINGS, 'up', 'KeyD')).toEqual({ ok: false, reason: 'duplicate' });
    expect(rebind(DEFAULT_BINDINGS, 'SPACE', 'KeyQ')).toEqual({ ok: false, reason: 'duplicate' });
    expect(rebind(DEFAULT_BINDINGS, 'down', 'KeyC')).toEqual({ ok: false, reason: 'duplicate' });
  });

  it('rejects the code of a zoom key as a duplicate, and lets a zoom key take a free code', () => {
    expect(rebind(DEFAULT_BINDINGS, 'up', 'Equal')).toEqual({ ok: false, reason: 'duplicate' });
    expect(rebind(DEFAULT_BINDINGS, 'zoomIn', 'Minus')).toEqual({ ok: false, reason: 'duplicate' });
    expect(rebind(DEFAULT_BINDINGS, 'zoomOut', 'KeyW')).toEqual({ ok: false, reason: 'duplicate' });
    expect(rebind(DEFAULT_BINDINGS, 'zoomOut', 'BracketLeft')).toEqual({ ok: true, bindings: { ...DEFAULT_BINDINGS, zoomOut: 'BracketLeft' } });
  });

  it('rejects the code of the preview key as a duplicate, and lets the preview key take a free code', () => {
    expect(rebind(DEFAULT_BINDINGS, 'up', 'KeyV')).toEqual({ ok: false, reason: 'duplicate' });
    expect(rebind(DEFAULT_BINDINGS, 'preview', 'KeyC')).toEqual({ ok: false, reason: 'duplicate' });
    expect(rebind(DEFAULT_BINDINGS, 'preview', 'KeyB')).toEqual({ ok: true, bindings: { ...DEFAULT_BINDINGS, preview: 'KeyB' } });
  });

  it('lets an action take V while the preview key is unbound, and takes no key as a rebinding to unbound', () => {
    const unbound = { ...DEFAULT_BINDINGS, preview: UNBOUND, up: 'KeyV' };
    expect(rebind(unbound, 'preview', 'KeyB')).toEqual({ ok: true, bindings: { ...unbound, preview: 'KeyB' } });
    expect(rebind({ ...DEFAULT_BINDINGS, preview: UNBOUND }, 'up', 'KeyV')).toEqual({ ok: true, bindings: { ...DEFAULT_BINDINGS, preview: UNBOUND, up: 'KeyV' } });
    expect(rebind(DEFAULT_BINDINGS, 'preview', UNBOUND)).toEqual({ ok: false, reason: 'reserved' });
  });

  it('accepts the code an action already holds', () => {
    expect(rebind(DEFAULT_BINDINGS, 'up', 'KeyW')).toEqual({ ok: true, bindings: DEFAULT_BINDINGS });
  });

  it('frees the old code of a rebound action', () => {
    const moved = rebind(DEFAULT_BINDINGS, 'right', 'KeyL');
    if (!moved.ok) throw new Error('right to KeyL should apply');
    expect(rebind(moved.bindings, 'up', 'KeyD')).toEqual({ ok: true, bindings: { ...moved.bindings, up: 'KeyD' } });
  });

  it.each([
    '',
    'Escape',
    'Tab',
    'F3',
    'F4',
    'ShiftLeft',
    'ShiftRight',
    'ControlLeft',
    'ControlRight',
    'AltLeft',
    'AltRight',
    'MetaLeft',
    'MetaRight',
  ])('rejects %j as reserved', (code) => {
    expect(rebind(DEFAULT_BINDINGS, 'Q', code)).toEqual({ ok: false, reason: 'reserved' });
  });

  it('names a reserved code that is also bound as reserved, not as a duplicate', () => {
    const odd = { ...DEFAULT_BINDINGS, up: 'Escape' };
    expect(rebind(odd, 'left', 'Escape')).toEqual({ ok: false, reason: 'reserved' });
  });

  it('lets every action take any ordinary key', () => {
    for (const action of ACTIONS) {
      const result = rebind(DEFAULT_BINDINGS, action as Action, 'KeyZ');
      expect(result.ok, action).toBe(true);
    }
  });
});

describe('parseBindings', () => {
  it('reads a whole set', () => {
    expect(parseBindings({ ...DEFAULT_BINDINGS, right: 'KeyL' })).toEqual({ ...DEFAULT_BINDINGS, right: 'KeyL' });
  });

  it('reads no action from the prototype', () => {
    expect(parseBindings(Object.create(DEFAULT_BINDINGS))).toBeUndefined();
  });

  // The hard constraint of #344: what a player stored before the zoom keys existed survives.
  describe('a set stored without the zoom actions', () => {
    const TEN = without(DEFAULT_BINDINGS, 'zoomIn', 'zoomOut');
    const moved = { ...TEN, right: 'KeyL', Q: 'KeyT' };

    it('keeps its ten bindings and gains the two zoom defaults', () => {
      expect(parseBindings(moved)).toEqual({ ...moved, zoomIn: 'Equal', zoomOut: 'Minus' });
      expect(parseBindings(TEN)).toEqual(DEFAULT_BINDINGS);
    });

    it.each([
      ['Equal', 'up'],
      ['Minus', 'Q'],
      ['Equal', 'selfCast'],
    ] as const)('reads as the defaults, whole, when %s is bound to %s', (code, action) => {
      expect(parseBindings({ ...moved, [action]: code })).toBeUndefined();
    });

    it('fills only the action that is missing, and reads the defaults when its default code is taken', () => {
      expect(parseBindings({ ...moved, zoomIn: 'KeyZ' })).toEqual({ ...moved, zoomIn: 'KeyZ', zoomOut: 'Minus' });
      expect(parseBindings({ ...moved, zoomOut: 'KeyZ' })).toEqual({ ...moved, zoomIn: 'Equal', zoomOut: 'KeyZ' });
      // zoomOut is stored on the default code of the missing zoomIn.
      expect(parseBindings({ ...moved, zoomOut: 'Equal' })).toBeUndefined();
      expect(parseBindings({ ...moved, zoomIn: 'Minus' })).toBeUndefined();
    });
  });

  it('reads a stored zoom key as it is, and refuses a bad or shared one', () => {
    expect(parseBindings({ ...DEFAULT_BINDINGS, zoomIn: 'KeyZ', zoomOut: 'KeyX' })).toEqual({ ...DEFAULT_BINDINGS, zoomIn: 'KeyZ', zoomOut: 'KeyX' });
    expect(parseBindings({ ...DEFAULT_BINDINGS, zoomIn: 'KeyW' })).toBeUndefined();
    expect(parseBindings({ ...DEFAULT_BINDINGS, zoomOut: 'Escape' })).toBeUndefined();
    expect(parseBindings({ ...DEFAULT_BINDINGS, zoomIn: 7 })).toBeUndefined();
    expect(parseBindings({ ...DEFAULT_BINDINGS, zoomOut: null })).toBeUndefined();
  });

  // The hard constraint of #436: what a player stored before the preview key existed survives, and the fill
  // rule of the owner's sign-off holds one test per branch (a missing action with V free, with V taken, and a present one).
  describe('a set stored without the preview action', () => {
    const TWELVE = without(DEFAULT_BINDINGS, 'preview');
    const moved = { ...TWELVE, right: 'KeyL', Q: 'KeyT' };

    it('keeps every binding and gains V for the preview key when V is free', () => {
      expect(parseBindings(moved)).toEqual({ ...moved, preview: 'KeyV' });
      expect(parseBindings(TWELVE)).toEqual(DEFAULT_BINDINGS);
    });

    it.each(['up', 'Q', 'selfCast', 'zoomOut'] as const)('keeps every binding and leaves the preview key unbound when V is bound to %s', (action) => {
      expect(parseBindings({ ...moved, [action]: 'KeyV' })).toEqual({ ...moved, [action]: 'KeyV', preview: UNBOUND });
    });

    it('fills the zoom keys and the preview key of a set stored before both', () => {
      const ten = without(moved, 'zoomIn', 'zoomOut');
      expect(parseBindings(ten)).toEqual({ ...moved, zoomIn: 'Equal', zoomOut: 'Minus', preview: 'KeyV' });
      expect(parseBindings({ ...ten, up: 'KeyV' })).toEqual({ ...moved, up: 'KeyV', zoomIn: 'Equal', zoomOut: 'Minus', preview: UNBOUND });
    });

    it('reads no preview action from the prototype', () => {
      expect(parseBindings(Object.assign(Object.create({ preview: 'KeyZ' }), TWELVE))).toEqual(DEFAULT_BINDINGS);
    });
  });

  describe('a set stored with the preview action', () => {
    it('reads its code as it is, and does not fill V over it', () => {
      expect(parseBindings({ ...DEFAULT_BINDINGS, preview: 'KeyB' })).toEqual({ ...DEFAULT_BINDINGS, preview: 'KeyB' });
      // V is free again: the player moved the preview key away and bound another action to V.
      expect(parseBindings({ ...DEFAULT_BINDINGS, preview: 'KeyB', up: 'KeyV' })).toEqual({ ...DEFAULT_BINDINGS, preview: 'KeyB', up: 'KeyV' });
    });

    it('reads the unbound preview key of an earlier fill, and takes V for another action beside it', () => {
      expect(parseBindings({ ...DEFAULT_BINDINGS, up: 'KeyV', preview: UNBOUND })).toEqual({ ...DEFAULT_BINDINGS, up: 'KeyV', preview: UNBOUND });
      expect(parseBindings({ ...DEFAULT_BINDINGS, preview: UNBOUND })).toEqual({ ...DEFAULT_BINDINGS, preview: UNBOUND });
    });

    it('refuses a code another action holds, a reserved code and what is no string', () => {
      expect(parseBindings({ ...DEFAULT_BINDINGS, preview: 'KeyW' })).toBeUndefined();
      expect(parseBindings({ ...DEFAULT_BINDINGS, preview: 'Escape' })).toBeUndefined();
      expect(parseBindings({ ...DEFAULT_BINDINGS, preview: 7 })).toBeUndefined();
      expect(parseBindings({ ...DEFAULT_BINDINGS, preview: null })).toBeUndefined();
    });

    it('refuses an empty code for any action but the preview key', () => {
      expect(parseBindings({ ...DEFAULT_BINDINGS, zoomIn: UNBOUND })).toBeUndefined();
      expect(parseBindings({ ...DEFAULT_BINDINGS, up: UNBOUND })).toBeUndefined();
    });
  });

  it('refuses a stored set that lacks one of the ten older actions, whatever it holds for zoom', () => {
    expect(parseBindings(without(DEFAULT_BINDINGS, 'Q'))).toBeUndefined();
  });

  it('reads no zoom action from the prototype', () => {
    const ten = without(DEFAULT_BINDINGS, 'zoomIn', 'zoomOut');
    expect(parseBindings(Object.assign(Object.create({ zoomIn: 'KeyZ' }), ten))).toEqual(DEFAULT_BINDINGS);
  });
});

describe('keyLabel', () => {
  it.each([
    ['KeyW', 'W'],
    ['Space', 'Space'],
    ['Digit5', '5'],
    ['Numpad3', 'Num 3'],
    ['ArrowLeft', 'Left'],
    ['Semicolon', 'Semicolon'],
    ['Equal', '='],
    ['Minus', '-'],
    [UNBOUND, 'unbound'],
  ])('shows %j as %s', (code, label) => {
    expect(keyLabel(code)).toBe(label);
  });
});
