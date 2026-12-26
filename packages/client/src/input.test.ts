import { Button } from '@claudeline/sim';
import { describe, expect, it } from 'vitest';
import { DEFAULT_BINDINGS, UNBOUND } from './bindings';
import { bindInput, bindWheel, bindZoomKeys, createInputCore, type InputCore } from './input';

const NO_MODS = { ctrlKey: false, metaKey: false, altKey: false };

function press(core: InputCore, ...codes: string[]): void {
  for (const code of codes) core.keyDown(code, NO_MODS);
}

function axes(core: InputCore): [number, number] {
  const input = core.toPlayerInput(0, 0);
  return [input.moveX, input.moveY];
}

describe('input core: movement axes', () => {
  it('is idle with nothing held', () => {
    expect(createInputCore().toPlayerInput(0, 0)).toEqual({ moveX: 0, moveY: 0, aimX: 0, aimY: 0, buttons: 0 });
  });

  it.each([
    ['KeyD', [1, 0]],
    ['KeyA', [-1, 0]],
    ['KeyW', [0, 1]],
    ['KeyS', [0, -1]],
  ] as const)('%s moves screen-relative, W and D toward positive sim axes', (code, expected) => {
    const core = createInputCore();
    press(core, code);
    expect(axes(core)).toEqual(expected);
  });

  it('combines two keys into a diagonal', () => {
    const core = createInputCore();
    press(core, 'KeyW', 'KeyD');
    expect(axes(core)).toEqual([1, 1]);
  });

  it('cancels opposite keys', () => {
    const core = createInputCore();
    press(core, 'KeyA', 'KeyD', 'KeyW', 'KeyS');
    expect(axes(core)).toEqual([0, 0]);
  });

  it('never yields -0', () => {
    const core = createInputCore();
    press(core, 'KeyA', 'KeyD');
    const input = core.toPlayerInput(0, 0);
    expect(Object.is(input.moveX, 0)).toBe(true);
    expect(Object.is(input.moveY, 0)).toBe(true);
  });

  it('stops on keyup, and one key released leaves the opposite one active', () => {
    const core = createInputCore();
    press(core, 'KeyA', 'KeyD');
    core.keyUp('KeyA', NO_MODS);
    expect(axes(core)).toEqual([1, 0]);
    core.keyUp('KeyD', NO_MODS);
    expect(axes(core)).toEqual([0, 0]);
  });

  it('matches physical key codes, not characters', () => {
    const core = createInputCore();
    press(core, 'KeyX', 'ArrowUp', 'Digit1');
    expect(axes(core)).toEqual([0, 0]);
  });
});

describe('input core: buttons', () => {
  it.each([
    ['Space', Button.SPACE],
    ['KeyQ', Button.Q],
    ['KeyE', Button.E],
    ['KeyR', Button.R],
    ['KeyF', Button.F],
    ['ShiftLeft', Button.SHIFT],
    ['ShiftRight', Button.SHIFT],
  ])('%s sets its button bit', (code, bit) => {
    const core = createInputCore();
    press(core, code);
    expect(core.toPlayerInput(0, 0).buttons).toBe(bit);
    core.keyUp(code, NO_MODS);
    expect(core.toPlayerInput(0, 0).buttons).toBe(0);
  });

  it('maps mouse 0 to M1 and mouse 2 to M2, and ignores the middle button', () => {
    const core = createInputCore();
    core.mouseDown(0);
    core.mouseDown(2);
    core.mouseDown(1);
    expect(core.toPlayerInput(0, 0).buttons).toBe(Button.M1 | Button.M2);
    core.mouseUp(0);
    expect(core.toPlayerInput(0, 0).buttons).toBe(Button.M2);
    core.mouseUp(2);
    expect(core.toPlayerInput(0, 0).buttons).toBe(0);
  });

  it('keeps SHIFT held while the other shift key is released', () => {
    const core = createInputCore();
    press(core, 'ShiftLeft', 'ShiftRight');
    core.keyUp('ShiftLeft', NO_MODS);
    expect(core.toPlayerInput(0, 0).buttons).toBe(Button.SHIFT);
    core.keyUp('ShiftRight', NO_MODS);
    expect(core.toPlayerInput(0, 0).buttons).toBe(0);
  });

  it('ORs several buttons together', () => {
    const core = createInputCore();
    press(core, 'KeyQ', 'KeyR', 'Space');
    core.mouseDown(0);
    expect(core.toPlayerInput(0, 0).buttons).toBe(Button.Q | Button.R | Button.SPACE | Button.M1);
  });
});

describe('input core: the shared input object', () => {
  it('returns one object per core and overwrites it on the next call', () => {
    const core = createInputCore();
    const first = core.toPlayerInput(1, 2);
    press(core, 'KeyD', 'KeyQ');
    const second = core.toPlayerInput(3, 4);
    expect(second).toBe(first);
    expect(first).toEqual({ moveX: 1, moveY: 0, aimX: 3, aimY: 4, buttons: Button.Q });
  });

  it('gives each core its own object', () => {
    expect(createInputCore().toPlayerInput(0, 0)).not.toBe(createInputCore().toPlayerInput(0, 0));
  });
});

describe('input core: aim', () => {
  it('passes the aim through unchanged', () => {
    const input = createInputCore().toPlayerInput(-1100, 250);
    expect([input.aimX, input.aimY]).toEqual([-1100, 250]);
  });
});

describe('input core: the held self-cast key', () => {
  const SELF = { x: -11.996, y: 2.004 };

  it('sets no button bit and aims at the champion in whole centimetres', () => {
    const core = createInputCore();
    press(core, 'KeyC');
    const input = core.toPlayerInput(1500, -300, SELF);
    expect(input.buttons).toBe(0);
    expect([input.aimX, input.aimY]).toEqual([-1200, 200]);
  });

  it('turns a rounded -0 into 0, as the sim does for aim', () => {
    const core = createInputCore();
    press(core, 'KeyC');
    const input = core.toPlayerInput(1500, -300, { x: -0.004, y: -0.004 });
    expect(Object.is(input.aimX, 0)).toBe(true);
    expect(Object.is(input.aimY, 0)).toBe(true);
  });

  it('returns the aim to the cursor when the key is released', () => {
    const core = createInputCore();
    press(core, 'KeyC');
    core.keyUp('KeyC', NO_MODS);
    const input = core.toPlayerInput(1500, -300, SELF);
    expect([input.aimX, input.aimY]).toEqual([1500, -300]);
  });

  it('keeps the cursor aim when no self position is given', () => {
    const core = createInputCore();
    press(core, 'KeyC');
    const input = core.toPlayerInput(1500, -300);
    expect([input.aimX, input.aimY]).toEqual([1500, -300]);
  });

  it('self-aims the EX with Shift and a slot button, and every bit stays', () => {
    const core = createInputCore();
    press(core, 'KeyC', 'ShiftLeft');
    core.mouseDown(2);
    const input = core.toPlayerInput(1500, -300, SELF);
    expect(input.buttons).toBe(Button.SHIFT | Button.M2);
    expect([input.aimX, input.aimY]).toEqual([-1200, 200]);
  });

  it('does not record Ctrl+C', () => {
    const core = createInputCore();
    expect(core.keyDown('KeyC', { ...NO_MODS, ctrlKey: true })).toBe(false);
    const input = core.toPlayerInput(1500, -300, SELF);
    expect([input.aimX, input.aimY]).toEqual([1500, -300]);
  });

  it('prevents keydown and keyup of C', () => {
    const core = createInputCore();
    expect(core.keyDown('KeyC', NO_MODS)).toBe(true);
    expect(core.keyUp('KeyC', NO_MODS)).toBe(true);
  });

  it('follows a rebinding: the new key self-aims and the old one does not', () => {
    const core = createInputCore();
    core.setBindings({ ...DEFAULT_BINDINGS, selfCast: 'KeyB' });
    press(core, 'KeyC');
    expect(core.toPlayerInput(1500, -300, SELF).aimX).toBe(1500);
    press(core, 'KeyB');
    expect(core.toPlayerInput(1500, -300, SELF).aimX).toBe(-1200);
  });

  it('is cleared by releaseAll', () => {
    const core = createInputCore();
    press(core, 'KeyC');
    core.releaseAll();
    expect(core.toPlayerInput(1500, -300, SELF).aimX).toBe(1500);
  });
});

describe('input core: the self-cast flag', () => {
  const SELF = { x: -11.996, y: 2.004 };

  it('is 0 before any input is mapped, and 1 only when the last mapping gave the aim as her own position', () => {
    const core = createInputCore();
    expect(core.selfCast).toBe(0);
    press(core, 'KeyC');
    // The key is held, but no mapping has read it yet.
    expect(core.selfCast).toBe(0);
    core.toPlayerInput(1500, -300, SELF);
    expect(core.selfCast).toBe(1);
    core.keyUp('KeyC', NO_MODS);
    core.toPlayerInput(1500, -300, SELF);
    expect(core.selfCast).toBe(0);
  });

  it('stays 0 for a pointer that lies on her without the key', () => {
    const core = createInputCore();
    core.toPlayerInput(-1200, 200, SELF);
    expect(core.selfCast).toBe(0);
  });

  it('is 0 when no self position is given, as the aim is then the cursor', () => {
    const core = createInputCore();
    press(core, 'KeyC');
    core.toPlayerInput(1500, -300);
    expect(core.selfCast).toBe(0);
  });

  it('follows a rebinding and is cleared by releaseAll', () => {
    const core = createInputCore();
    core.setBindings({ ...DEFAULT_BINDINGS, selfCast: 'KeyB' });
    press(core, 'KeyC');
    core.toPlayerInput(1500, -300, SELF);
    expect(core.selfCast).toBe(0);
    press(core, 'KeyB');
    core.toPlayerInput(1500, -300, SELF);
    expect(core.selfCast).toBe(1);
    core.releaseAll();
    core.toPlayerInput(1500, -300, SELF);
    expect(core.selfCast).toBe(0);
  });
});

describe('input core: the preview key', () => {
  // The slots are held as keys and mouse buttons; the index the preview reports is the order of `SLOTS`.
  function hold(core: InputCore, slot: string): void {
    if (slot === 'M1') core.mouseDown(0);
    else if (slot === 'M2') core.mouseDown(2);
    else press(core, slot === 'SPACE' ? 'Space' : `Key${slot}`);
  }

  const SLOTS_IN_ORDER = ['M1', 'M2', 'SPACE', 'Q', 'E', 'R', 'F'] as const;

  it.each(SLOTS_IN_ORDER)('sends no bit of %s while the preview key is held, and sends it again once it is released', (slot) => {
    const core = createInputCore();
    hold(core, slot);
    const bit = Button[slot];
    expect(core.toPlayerInput(0, 0).buttons).toBe(bit);
    press(core, 'KeyV');
    expect(core.toPlayerInput(0, 0).buttons).toBe(0);
    core.keyUp('KeyV', NO_MODS);
    expect(core.toPlayerInput(0, 0).buttons).toBe(bit);
  });

  it('keeps the movement, the aim and the Shift bit while it is held, and drops the slot bits of keys pressed before it', () => {
    const core = createInputCore();
    press(core, 'KeyW', 'KeyD', 'ShiftLeft', 'KeyQ', 'KeyV');
    core.mouseDown(0);
    expect(core.toPlayerInput(300, -400)).toEqual({ moveX: 1, moveY: 1, aimX: 300, aimY: -400, buttons: Button.SHIFT });
  });

  it('previews no slot while the key is not held, whatever slot buttons are', () => {
    const core = createInputCore();
    expect(core.previewSlot).toBe(-1);
    press(core, 'KeyQ', 'KeyF');
    core.mouseDown(0);
    core.toPlayerInput(0, 0);
    expect(core.previewSlot).toBe(-1);
    expect(core.previewEx).toBe(0);
  });

  it('previews no slot when it is held and no slot is', () => {
    const core = createInputCore();
    press(core, 'KeyV', 'KeyW');
    core.toPlayerInput(0, 0);
    expect(core.previewSlot).toBe(-1);
  });

  it.each(SLOTS_IN_ORDER.map((slot, index) => [slot, index] as const))('previews %s as slot %i when it is the only one held', (slot, index) => {
    const core = createInputCore();
    press(core, 'KeyV');
    hold(core, slot);
    core.toPlayerInput(0, 0);
    expect(core.previewSlot).toBe(index);
  });

  // The order of rules.md 2.3: F, R, E, Q, SPACE, M2, M1. The sim tries the first of them that is held.
  it('previews the slot the sim would try first among those held', () => {
    const core = createInputCore();
    press(core, 'KeyV');
    const order = [...SLOTS_IN_ORDER].reverse();
    for (let i = order.length - 1; i >= 0; i--) hold(core, order[i] as string);
    for (let i = 0; i < order.length; i++) {
      core.toPlayerInput(0, 0);
      expect(core.previewSlot, `with ${order.slice(i).join(', ')} held`).toBe(SLOTS_IN_ORDER.indexOf(order[i] as (typeof SLOTS_IN_ORDER)[number]));
      // Release the slot just previewed, as the next one down the order then is.
      if (order[i] === 'M1') core.mouseUp(0);
      else if (order[i] === 'M2') core.mouseUp(2);
      else core.keyUp(order[i] === 'SPACE' ? 'Space' : `Key${order[i]}`, NO_MODS);
    }
    core.toPlayerInput(0, 0);
    expect(core.previewSlot).toBe(-1);
  });

  it('reads Shift as the EX variant of the previewed slot, with either Shift key', () => {
    const core = createInputCore();
    press(core, 'KeyV', 'KeyE');
    core.toPlayerInput(0, 0);
    expect(core.previewEx).toBe(0);
    press(core, 'ShiftRight');
    core.toPlayerInput(0, 0);
    expect(core.previewEx).toBe(1);
    expect(core.previewSlot).toBe(4);
  });

  it('follows a rebinding: the new key previews, the old one does not, and no key held by the unbound action does', () => {
    const core = createInputCore();
    core.setBindings({ ...DEFAULT_BINDINGS, preview: 'KeyB' });
    press(core, 'KeyV', 'KeyQ');
    expect(core.toPlayerInput(0, 0).buttons).toBe(Button.Q);
    expect(core.previewSlot).toBe(-1);
    press(core, 'KeyB');
    expect(core.toPlayerInput(0, 0).buttons).toBe(0);
    expect(core.previewSlot).toBe(3);
  });

  it('is never held by the unbound preview key, even by a key the browser cannot identify', () => {
    const core = createInputCore();
    core.setBindings({ ...DEFAULT_BINDINGS, preview: UNBOUND });
    expect(core.keyDown(UNBOUND, NO_MODS)).toBe(false);
    press(core, 'KeyQ');
    expect(core.toPlayerInput(0, 0).buttons).toBe(Button.Q);
    expect(core.previewSlot).toBe(-1);
  });

  it('lets V take another action when the preview key is unbound', () => {
    const core = createInputCore();
    core.setBindings({ ...DEFAULT_BINDINGS, preview: UNBOUND, selfCast: 'KeyV' });
    press(core, 'KeyV');
    expect(core.toPlayerInput(1500, -300, { x: 1, y: 2 }).aimX).toBe(100);
  });

  it('is cleared by releaseAll', () => {
    const core = createInputCore();
    press(core, 'KeyV', 'KeyQ');
    core.releaseAll();
    press(core, 'KeyQ');
    expect(core.toPlayerInput(0, 0).buttons).toBe(Button.Q);
    expect(core.previewSlot).toBe(-1);
  });

  it('prevents keydown and keyup of the preview key, and takes no Ctrl+V', () => {
    const core = createInputCore();
    expect(core.keyDown('KeyV', { ...NO_MODS, ctrlKey: true })).toBe(false);
    expect(core.keyDown('KeyV', NO_MODS)).toBe(true);
    expect(core.keyUp('KeyV', NO_MODS)).toBe(true);
  });

  it('leaves the self-cast aim alone while it is held', () => {
    const core = createInputCore();
    press(core, 'KeyV', 'KeyC', 'KeyQ');
    const input = core.toPlayerInput(1500, -300, { x: 1, y: 2 });
    expect([input.aimX, input.aimY, input.buttons]).toEqual([100, 200, 0]);
    expect(core.selfCast).toBe(1);
    expect(core.previewSlot).toBe(3);
  });
});

describe('input core: preventing the browser default', () => {
  it.each(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyQ', 'KeyE', 'KeyR', 'KeyF', 'ShiftLeft', 'ShiftRight'])(
    'prevents keydown and keyup of %s',
    (code) => {
      const core = createInputCore();
      expect(core.keyDown(code, NO_MODS)).toBe(true);
      expect(core.keyUp(code, NO_MODS)).toBe(true);
    },
  );

  it.each(['F3', 'F5', 'F12', 'Tab', 'Escape', 'KeyX', 'toString', 'constructor'])('never prevents %s', (code) => {
    const core = createInputCore();
    expect(core.keyDown(code, NO_MODS)).toBe(false);
    expect(core.keyUp(code, NO_MODS)).toBe(false);
  });

  it('prevents a repeated keydown and changes nothing', () => {
    const core = createInputCore();
    core.keyDown('KeyD', NO_MODS);
    expect(core.keyDown('KeyD', NO_MODS)).toBe(true);
    expect(axes(core)).toEqual([1, 0]);
    core.keyUp('KeyD', NO_MODS);
    expect(axes(core)).toEqual([0, 0]);
  });

  it.each(['ctrlKey', 'metaKey', 'altKey'] as const)(
    'lets %s combos through and does not record them',
    (mod) => {
      const core = createInputCore();
      const mods = { ...NO_MODS, [mod]: true };
      expect(core.keyDown('KeyW', mods)).toBe(false);
      expect(axes(core)).toEqual([0, 0]);
      expect(core.keyUp('KeyW', mods)).toBe(false);
    },
  );

  it('clears a held key on keyup even when a modifier is down', () => {
    const core = createInputCore();
    press(core, 'KeyD');
    expect(core.keyUp('KeyD', { ...NO_MODS, ctrlKey: true })).toBe(false);
    expect(axes(core)).toEqual([0, 0]);
  });
});

describe('input core: rebinding', () => {
  it('reads the defaults until a set is given, and then that set', () => {
    const core = createInputCore();
    expect(core.bindings).toEqual(DEFAULT_BINDINGS);
    const custom = { ...DEFAULT_BINDINGS, right: 'KeyL' };
    core.setBindings(custom);
    expect(core.bindings).toEqual(custom);
  });

  it('moves with the new code of an action, and the old code does nothing and is not prevented', () => {
    const core = createInputCore();
    core.setBindings({ ...DEFAULT_BINDINGS, right: 'KeyL' });
    expect(core.keyDown('KeyL', NO_MODS)).toBe(true);
    expect(axes(core)).toEqual([1, 0]);
    expect(core.keyUp('KeyL', NO_MODS)).toBe(true);
    expect(axes(core)).toEqual([0, 0]);
    expect(core.keyDown('KeyD', NO_MODS)).toBe(false);
    expect(axes(core)).toEqual([0, 0]);
    expect(core.keyUp('KeyD', NO_MODS)).toBe(false);
  });

  it('sets the button of a slot from its new code', () => {
    const core = createInputCore();
    core.setBindings({ ...DEFAULT_BINDINGS, Q: 'KeyT' });
    press(core, 'KeyQ');
    expect(core.toPlayerInput(0, 0).buttons).toBe(0);
    press(core, 'KeyT');
    expect(core.toPlayerInput(0, 0).buttons).toBe(Button.Q);
    core.keyUp('KeyT', NO_MODS);
    expect(core.toPlayerInput(0, 0).buttons).toBe(0);
  });

  it('lets a freed code take another action', () => {
    const core = createInputCore();
    core.setBindings({ ...DEFAULT_BINDINGS, right: 'KeyL', up: 'KeyD' });
    press(core, 'KeyD');
    expect(axes(core)).toEqual([0, 1]);
  });

  it('keeps Shift on both shift keys whatever the bindings', () => {
    const core = createInputCore();
    core.setBindings({ ...DEFAULT_BINDINGS, Q: 'KeyT', right: 'KeyL' });
    press(core, 'ShiftLeft');
    expect(core.toPlayerInput(0, 0).buttons).toBe(Button.SHIFT);
    core.keyUp('ShiftLeft', NO_MODS);
    press(core, 'ShiftRight');
    expect(core.toPlayerInput(0, 0).buttons).toBe(Button.SHIFT);
  });

  it('does not record a rebound key pressed with a command modifier', () => {
    const core = createInputCore();
    core.setBindings({ ...DEFAULT_BINDINGS, right: 'KeyL' });
    expect(core.keyDown('KeyL', { ...NO_MODS, ctrlKey: true })).toBe(false);
    expect(axes(core)).toEqual([0, 0]);
  });

  it('clears a rebound key on releaseAll', () => {
    const core = createInputCore();
    core.setBindings({ ...DEFAULT_BINDINGS, right: 'KeyL' });
    press(core, 'KeyL');
    core.releaseAll();
    expect(axes(core)).toEqual([0, 0]);
  });
});

describe('input core: releaseAll', () => {
  it('clears keys and mouse buttons but keeps the pointer', () => {
    const core = createInputCore();
    press(core, 'KeyW', 'ShiftLeft');
    core.mouseDown(0);
    core.pointerMove(300, 200);
    core.releaseAll();
    expect(core.toPlayerInput(5, 6)).toEqual({ moveX: 0, moveY: 0, aimX: 5, aimY: 6, buttons: 0 });
    expect(core.pointer).toEqual({ clientX: 300, clientY: 200 });
  });
});

describe('input core: pointer', () => {
  it('starts without a pointer and keeps the last position', () => {
    const core = createInputCore();
    expect(core.pointer).toBeNull();
    core.pointerMove(10, 20);
    core.pointerMove(30, 40);
    expect(core.pointer).toEqual({ clientX: 30, clientY: 40 });
  });
});

// A DOM-free stand-in: EventTarget and Event exist in Node, and the binder
// only reads the fields set here.
function fakeEvent(type: string, fields: Record<string, unknown> = {}): Event & Record<string, unknown> {
  const event = new Event(type, { cancelable: true });
  return Object.assign(event, fields);
}

function fakeWindow(): EventTarget & { document: { hidden: boolean } } {
  return Object.assign(new EventTarget(), { document: { hidden: false } });
}

describe('bindInput', () => {
  it('prevents a rebound key through the window listener, and not the old one', () => {
    const win = fakeWindow();
    const core = createInputCore();
    bindInput(win, new EventTarget(), core);
    core.setBindings({ ...DEFAULT_BINDINGS, right: 'KeyL' });
    const rebound = fakeEvent('keydown', { code: 'KeyL', ...NO_MODS });
    const old = fakeEvent('keydown', { code: 'KeyD', ...NO_MODS });
    win.dispatchEvent(rebound);
    win.dispatchEvent(old);
    expect(rebound.defaultPrevented).toBe(true);
    expect(old.defaultPrevented).toBe(false);
  });

  it('takes no key and no mouse button while it is blocked, and leaves their default to whoever listens', () => {
    const win = fakeWindow();
    const core = createInputCore();
    let blocked = false;
    bindInput(win, new EventTarget(), core, () => blocked);
    win.dispatchEvent(fakeEvent('keydown', { code: 'KeyW', ...NO_MODS }));
    win.dispatchEvent(fakeEvent('mousedown', { button: 0 }));
    blocked = true;
    const down = fakeEvent('keydown', { code: 'KeyD', ...NO_MODS });
    win.dispatchEvent(down);
    win.dispatchEvent(fakeEvent('mousedown', { button: 2 }));
    expect(down.defaultPrevented).toBe(false);
    expect(core.toPlayerInput(0, 0)).toMatchObject({ moveX: 0, moveY: 1, buttons: Button.M1 });
    // A release still counts, so nothing sticks. Its default stays: a prevented keyup of the Space bar presses no button.
    const up = fakeEvent('keyup', { code: 'KeyW', ...NO_MODS });
    win.dispatchEvent(up);
    win.dispatchEvent(fakeEvent('mouseup', { button: 0 }));
    expect(up.defaultPrevented).toBe(false);
    expect(core.toPlayerInput(0, 0)).toMatchObject({ moveY: 0, buttons: 0 });
  });

  function setup() {
    const win = fakeWindow();
    const canvas = new EventTarget();
    const core = createInputCore();
    const unbind = bindInput(win, canvas, core);
    return { win, canvas, core, unbind };
  }

  it('translates keyboard and mouse events into the core and prevents mapped keys', () => {
    const { win, core } = setup();
    const down = fakeEvent('keydown', { code: 'KeyD', ...NO_MODS });
    win.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    win.dispatchEvent(fakeEvent('mousedown', { button: 0 }));
    win.dispatchEvent(fakeEvent('mousemove', { clientX: 12, clientY: 34 }));
    expect(core.toPlayerInput(0, 0).moveX).toBe(1);
    expect(core.toPlayerInput(0, 0).buttons).toBe(Button.M1);
    expect(core.pointer).toEqual({ clientX: 12, clientY: 34 });
    const up = fakeEvent('keyup', { code: 'KeyD', ...NO_MODS });
    win.dispatchEvent(up);
    expect(up.defaultPrevented).toBe(true);
    win.dispatchEvent(fakeEvent('mouseup', { button: 0 }));
    expect(core.toPlayerInput(0, 0)).toMatchObject({ moveX: 0, buttons: 0 });
  });

  it('does not prevent F3 or the mouse buttons', () => {
    const { win } = setup();
    const f3 = fakeEvent('keydown', { code: 'F3', ...NO_MODS });
    const mouse = fakeEvent('mousedown', { button: 2 });
    win.dispatchEvent(f3);
    win.dispatchEvent(mouse);
    expect(f3.defaultPrevented).toBe(false);
    expect(mouse.defaultPrevented).toBe(false);
  });

  it('prevents the context menu on the canvas', () => {
    const { canvas } = setup();
    const menu = fakeEvent('contextmenu');
    canvas.dispatchEvent(menu);
    expect(menu.defaultPrevented).toBe(true);
  });

  it('releases everything on window blur', () => {
    const { win, core } = setup();
    win.dispatchEvent(fakeEvent('keydown', { code: 'KeyW', ...NO_MODS }));
    win.dispatchEvent(fakeEvent('blur'));
    expect(core.toPlayerInput(0, 0).moveY).toBe(0);
  });

  it('releases everything when the page becomes hidden, not when it becomes visible', () => {
    const { win, core } = setup();
    win.dispatchEvent(fakeEvent('keydown', { code: 'KeyW', ...NO_MODS }));
    win.dispatchEvent(fakeEvent('visibilitychange'));
    expect(core.toPlayerInput(0, 0).moveY).toBe(1);
    win.document.hidden = true;
    win.dispatchEvent(fakeEvent('visibilitychange'));
    expect(core.toPlayerInput(0, 0).moveY).toBe(0);
  });

  it('stops listening after unbind', () => {
    const { win, core, unbind } = setup();
    unbind();
    win.dispatchEvent(fakeEvent('keydown', { code: 'KeyW', ...NO_MODS }));
    expect(core.toPlayerInput(0, 0).moveY).toBe(0);
  });
});

describe('bindWheel', () => {
  it('hands the delta to the handler and prevents the scroll when the handler took it', () => {
    const win = new EventTarget();
    const deltas: number[] = [];
    bindWheel(win, (deltaY) => {
      deltas.push(deltaY);
      return true;
    });
    const up = fakeEvent('wheel', { deltaY: -100, ctrlKey: false, metaKey: false });
    win.dispatchEvent(up);
    expect(deltas).toEqual([-100]);
    expect(up.defaultPrevented).toBe(true);
  });

  it('leaves the event alone when the handler did not take it, as while the menu is open', () => {
    const win = new EventTarget();
    bindWheel(win, () => false);
    const wheel = fakeEvent('wheel', { deltaY: 100, ctrlKey: false, metaKey: false });
    win.dispatchEvent(wheel);
    expect(wheel.defaultPrevented).toBe(false);
  });

  it('ignores a wheel with Ctrl or Cmd held, which is the browser zoom and the trackpad pinch', () => {
    const win = new EventTarget();
    const deltas: number[] = [];
    bindWheel(win, (deltaY) => {
      deltas.push(deltaY);
      return true;
    });
    const ctrl = fakeEvent('wheel', { deltaY: 100, ctrlKey: true, metaKey: false });
    const meta = fakeEvent('wheel', { deltaY: 100, ctrlKey: false, metaKey: true });
    win.dispatchEvent(ctrl);
    win.dispatchEvent(meta);
    expect(deltas).toEqual([]);
    expect(ctrl.defaultPrevented).toBe(false);
    expect(meta.defaultPrevented).toBe(false);
  });

  it('stops listening after unbind', () => {
    const win = new EventTarget();
    let calls = 0;
    const unbind = bindWheel(win, () => {
      calls += 1;
      return true;
    });
    unbind();
    win.dispatchEvent(fakeEvent('wheel', { deltaY: 100, ctrlKey: false, metaKey: false }));
    expect(calls).toBe(0);
  });
});

describe('input core: the zoom keys', () => {
  it('give a wheel delta: the zoom-in key as wheel up, the zoom-out key as wheel down, any other key none', () => {
    const core = createInputCore();
    expect(core.zoomDelta('Equal', NO_MODS)).toBe(-1);
    expect(core.zoomDelta('Minus', NO_MODS)).toBe(1);
    for (const code of ['KeyW', 'Space', 'KeyC', 'ShiftLeft', 'Escape', 'Digit0']) expect(core.zoomDelta(code, NO_MODS), code).toBe(0);
  });

  it('give none with Ctrl, Cmd or Alt held, which is the browser zoom', () => {
    const core = createInputCore();
    for (const mods of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
      expect(core.zoomDelta('Equal', { ...NO_MODS, ...mods })).toBe(0);
      expect(core.zoomDelta('Minus', { ...NO_MODS, ...mods })).toBe(0);
    }
  });

  it('follow the rebinding: the new code zooms, the old one does not', () => {
    const core = createInputCore();
    core.setBindings({ ...DEFAULT_BINDINGS, zoomIn: 'KeyZ', zoomOut: 'KeyX' });
    expect(core.zoomDelta('KeyZ', NO_MODS)).toBe(-1);
    expect(core.zoomDelta('KeyX', NO_MODS)).toBe(1);
    expect(core.zoomDelta('Equal', NO_MODS)).toBe(0);
    expect(core.zoomDelta('Minus', NO_MODS)).toBe(0);
  });

  it('are not held state: pressing one sets no button, no move and no prevent-default of the core', () => {
    const core = createInputCore();
    expect(core.keyDown('Equal', NO_MODS)).toBe(false);
    expect(core.keyDown('Minus', NO_MODS)).toBe(false);
    expect(core.keyUp('Equal', NO_MODS)).toBe(false);
    const input = core.toPlayerInput(0, 0);
    expect([input.moveX, input.moveY, input.buttons]).toEqual([0, 0, 0]);
  });

  it('leave the code of a rebound zoom key to the action that takes it', () => {
    const core = createInputCore();
    core.setBindings({ ...DEFAULT_BINDINGS, zoomIn: 'KeyZ', up: 'Equal' });
    press(core, 'Equal');
    expect(core.toPlayerInput(0, 0).moveY).toBe(1);
    expect(core.zoomDelta('Equal', NO_MODS)).toBe(0);
  });
});

describe('bindZoomKeys', () => {
  it('hands -1 for the zoom-in key and 1 for the zoom-out key, and prevents the default when the handler took it', () => {
    const win = new EventTarget();
    const deltas: number[] = [];
    bindZoomKeys(win, createInputCore(), (deltaY) => {
      deltas.push(deltaY);
      return true;
    });
    const zoomIn = fakeEvent('keydown', { code: 'Equal', ...NO_MODS });
    const zoomOut = fakeEvent('keydown', { code: 'Minus', ...NO_MODS });
    win.dispatchEvent(zoomIn);
    win.dispatchEvent(zoomOut);
    expect(deltas).toEqual([-1, 1]);
    expect(zoomIn.defaultPrevented).toBe(true);
    expect(zoomOut.defaultPrevented).toBe(true);
  });

  it('steps again on a key repeat, as the wheel does for each event', () => {
    const win = new EventTarget();
    let calls = 0;
    bindZoomKeys(win, createInputCore(), () => {
      calls += 1;
      return true;
    });
    win.dispatchEvent(fakeEvent('keydown', { code: 'Equal', repeat: false, ...NO_MODS }));
    win.dispatchEvent(fakeEvent('keydown', { code: 'Equal', repeat: true, ...NO_MODS }));
    expect(calls).toBe(2);
  });

  it('leaves the event alone when the handler did not take it, as while the menu is open', () => {
    const win = new EventTarget();
    bindZoomKeys(win, createInputCore(), () => false);
    const key = fakeEvent('keydown', { code: 'Equal', ...NO_MODS });
    win.dispatchEvent(key);
    expect(key.defaultPrevented).toBe(false);
  });

  it('ignores a key that is not a zoom key, a key release and a key with Ctrl, Cmd or Alt held', () => {
    const win = new EventTarget();
    let calls = 0;
    bindZoomKeys(win, createInputCore(), () => {
      calls += 1;
      return true;
    });
    win.dispatchEvent(fakeEvent('keydown', { code: 'KeyW', ...NO_MODS }));
    win.dispatchEvent(fakeEvent('keyup', { code: 'Equal', ...NO_MODS }));
    win.dispatchEvent(fakeEvent('keydown', { code: 'Equal', ...NO_MODS, ctrlKey: true }));
    win.dispatchEvent(fakeEvent('keydown', { code: 'Minus', ...NO_MODS, metaKey: true }));
    expect(calls).toBe(0);
  });

  it('reads the bindings at the time of the key, so a rebinding applies without binding again', () => {
    const win = new EventTarget();
    const core = createInputCore();
    const deltas: number[] = [];
    bindZoomKeys(win, core, (deltaY) => {
      deltas.push(deltaY);
      return true;
    });
    core.setBindings({ ...DEFAULT_BINDINGS, zoomIn: 'KeyZ' });
    win.dispatchEvent(fakeEvent('keydown', { code: 'KeyZ', ...NO_MODS }));
    win.dispatchEvent(fakeEvent('keydown', { code: 'Equal', ...NO_MODS }));
    expect(deltas).toEqual([-1]);
  });

  it('stops listening after unbind', () => {
    const win = new EventTarget();
    let calls = 0;
    const unbind = bindZoomKeys(win, createInputCore(), () => {
      calls += 1;
      return true;
    });
    unbind();
    win.dispatchEvent(fakeEvent('keydown', { code: 'Equal', ...NO_MODS }));
    expect(calls).toBe(0);
  });
});
