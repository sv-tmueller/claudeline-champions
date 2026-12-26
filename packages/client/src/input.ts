import { Button, type MoveAxis, type PlayerInput } from '@claudeline/sim';
import { ACTIONS, DEFAULT_BINDINGS, UNBOUND, type Action, type Bindings } from './bindings';

// Keys match on `event.code` (the physical key), so WASD works on any layout. The
// tables below are keyed by the default code of each action, whatever it is bound
// to: `held` holds default codes, and the core translates the physical code of an
// event into one (`translation`), so `toPlayerInput` never sees a rebinding.
const KEY_BUTTONS: Readonly<Record<string, number>> = {
  Space: Button.SPACE,
  KeyQ: Button.Q,
  KeyE: Button.E,
  KeyR: Button.R,
  KeyF: Button.F,
  ShiftLeft: Button.SHIFT,
  ShiftRight: Button.SHIFT,
};
// The codes of KEY_BUTTONS in a plain array, so a frame walks it by index.
const KEY_CODES: readonly string[] = Object.keys(KEY_BUTTONS);
// Shift is not rebindable (rules.md section 6): both keys stay on the one bit.
const FIXED_CODES: readonly string[] = ['ShiftLeft', 'ShiftRight'];
const MOUSE_BUTTONS: Readonly<Record<number, number>> = { 0: Button.M1, 2: Button.M2 };

export interface KeyMods {
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

/** The champion's own position in metres, read at the moment of the call. */
export interface SelfPosition {
  readonly x: number;
  readonly y: number;
}

// The default code of the held self-cast action. No button bit: while it is held and a position
// is given, the aim is that position (rules.md section 6).
const SELF_CAST = DEFAULT_BINDINGS.selfCast;
// The default code of the held preview action. While it is held the slot bits are not sent and the slot the sim would
// try first among those held is previewed instead (rules.md section 6, #436).
const PREVIEW = DEFAULT_BINDINGS.preview;
// The seven slot bits of `Button`, M1 to F. The bit order is the sim's order of trying a slot reversed (F first), so the
// highest set bit is the slot a cast would start (rules.md section 2.3).
const SLOT_BITS = Button.M1 | Button.M2 | Button.SPACE | Button.Q | Button.E | Button.R | Button.F;

export interface InputCore {
  /** The key bindings in use: the defaults until `setBindings`. */
  readonly bindings: Bindings;
  /**
   * Replaces the bindings. A key held at the time keeps its action, so the caller
   * releases first (`releaseAll`); the menu does on open and on close.
   */
  setBindings(bindings: Bindings): void;
  /**
   * What a wheel's `deltaY` would be for this key, so the zoom keys step as one wheel event does:
   * -1 for the zoom-in key (wheel up), 1 for the zoom-out key (wheel down), else 0. Also 0 with
   * Ctrl, Cmd or Alt held: with Ctrl or Cmd the key is the browser's own zoom, with Alt it is ignored.
   * The zoom keys are presses, not held state, so `keyDown` and `keyUp` do not see them. Allocation-free.
   */
  zoomDelta(code: string, mods: KeyMods): number;
  /** Returns whether the caller should call preventDefault. */
  keyDown(code: string, mods: KeyMods): boolean;
  /** Clears the action the code is bound to, with or without a modifier. Returns whether to call preventDefault. */
  keyUp(code: string, mods: KeyMods): boolean;
  mouseDown(button: number): void;
  mouseUp(button: number): void;
  /** Last pointer position in CSS pixels, or null before the first move. */
  readonly pointer: { clientX: number; clientY: number } | null;
  pointerMove(clientX: number, clientY: number): void;
  /** Focus loss: drops every held key and mouse button. The pointer stays. */
  releaseAll(): void;
  /**
   * The input for this frame. Every call overwrites and returns the same
   * object, so a frame allocates nothing. `step` copies it through
   * `resolveInput`, so sharing is safe there; a caller that keeps inputs
   * (a replay, a bot) must copy them. While the self-cast key is held and `self` is
   * given, the aim is `self` in whole centimetres, as `groundAimFromPointer` rounds.
   */
  toPlayerInput(aimX: number, aimY: number, self?: SelfPosition): PlayerInput;
  /**
   * 1 when the last `toPlayerInput` gave the aim as her own position (the self-cast key held and `self` given), else
   * 0, and 0 before the first call. An integer, so a caller passes it on without a double: the aim preview reads it
   * to tell that aim from a pointer that happens to lie on her (client.md, Scene).
   */
  readonly selfCast: number;
  /**
   * The slot the last `toPlayerInput` previewed, as an index into `SLOTS` (0 for M1 to 6 for F), or -1: the preview key
   * is held and the sim would try that slot first among the slot buttons held (F, R, E, Q, SPACE, M2, M1, rules.md 2.3).
   * -1 when the key is not held, when it is held with no slot, and before the first call. While it is held the mapping
   * sends no slot bit, so the slot is previewed and not cast. An integer, so a caller passes it on without a double.
   */
  readonly previewSlot: number;
  /** 1 when the last `toPlayerInput` had the preview key and Shift held (the EX variant of `previewSlot`), else 0. */
  readonly previewEx: number;
}

// The zoom keys are presses that `zoomDelta` reads, not held state, so the translation leaves them out.
function isZoomAction(action: Action): boolean {
  return action === 'zoomIn' || action === 'zoomOut';
}

/** Physical code to the default code of its action, and the fixed Shift keys to themselves. */
function translationOf(bindings: Bindings): Map<string, string> {
  const map = new Map<string, string>();
  // An unbound action has no key to translate: the empty code is what a key the browser cannot identify reads.
  for (const action of ACTIONS) if (!isZoomAction(action) && bindings[action] !== UNBOUND) map.set(bindings[action], DEFAULT_BINDINGS[action]);
  for (const code of FIXED_CODES) map.set(code, code);
  return map;
}

function hasCommandModifier(mods: KeyMods): boolean {
  return mods.ctrlKey || mods.metaKey || mods.altKey;
}

/**
 * Held-state only, read once per tick. There is no press latch, so a tap
 * shorter than one frame can be missed; the ability framework decides whether
 * that matters. macOS swallows keyup while Cmd is held, so Cmd combos are not
 * recorded at all.
 */
export function createInputCore(): InputCore {
  const held = new Set<string>();
  let bindings = DEFAULT_BINDINGS;
  let translation = translationOf(bindings);
  let mouseBits = 0;
  let pointer: { clientX: number; clientY: number } | null = null;
  const out: PlayerInput = { moveX: 0, moveY: 0, aimX: 0, aimY: 0, buttons: 0 };
  let selfCast = 0;
  let previewSlot = -1;
  let previewEx = 0;

  const axis = (positive: string, negative: string): MoveAxis =>
    ((held.has(positive) ? 1 : 0) - (held.has(negative) ? 1 : 0)) as MoveAxis;

  return {
    get bindings() {
      return bindings;
    },
    setBindings(next) {
      bindings = next;
      translation = translationOf(next);
    },
    zoomDelta(code, mods) {
      if (hasCommandModifier(mods)) return 0;
      if (code === bindings.zoomIn) return -1;
      return code === bindings.zoomOut ? 1 : 0;
    },
    keyDown(code, mods) {
      const action = translation.get(code);
      if (action === undefined || hasCommandModifier(mods)) return false;
      held.add(action);
      return true;
    },
    keyUp(code, mods) {
      const action = translation.get(code);
      if (action === undefined) return false;
      held.delete(action);
      return !hasCommandModifier(mods);
    },
    mouseDown(button) {
      mouseBits |= MOUSE_BUTTONS[button] ?? 0;
    },
    mouseUp(button) {
      mouseBits &= ~(MOUSE_BUTTONS[button] ?? 0);
    },
    get selfCast() {
      return selfCast;
    },
    get previewSlot() {
      return previewSlot;
    },
    get previewEx() {
      return previewEx;
    },
    get pointer() {
      return pointer;
    },
    pointerMove(clientX, clientY) {
      pointer = { clientX, clientY };
    },
    releaseAll() {
      held.clear();
      mouseBits = 0;
    },
    toPlayerInput(aimX, aimY, self) {
      let buttons = mouseBits;
      for (let i = 0; i < KEY_CODES.length; i++) {
        const code = KEY_CODES[i] as string;
        if (held.has(code)) buttons |= KEY_BUTTONS[code] ?? 0;
      }
      // The preview key: the slot bits are not sent, and the first the sim would try is previewed. The highest set bit is
      // that slot, and its position is its index in `SLOTS`; 31 - clz32(0) is -1, for no slot held.
      if (held.has(PREVIEW)) {
        previewSlot = 31 - Math.clz32(buttons & SLOT_BITS);
        previewEx = (buttons & Button.SHIFT) !== 0 ? 1 : 0;
        buttons &= ~SLOT_BITS;
      } else {
        previewSlot = -1;
        previewEx = 0;
      }
      // The subtraction of two 0/1 values is never -0.
      out.moveX = axis('KeyD', 'KeyA');
      out.moveY = axis('KeyW', 'KeyS');
      selfCast = self !== undefined && held.has(SELF_CAST) ? 1 : 0;
      if (selfCast === 1 && self !== undefined) {
        // `+ 0` turns -0 into 0, as the sim does for aim.
        out.aimX = Math.round(self.x * 100) + 0;
        out.aimY = Math.round(self.y * 100) + 0;
      } else {
        out.aimX = aimX;
        out.aimY = aimY;
      }
      out.buttons = buttons;
      return out;
    },
  };
}

export type InputTarget = EventTarget & { document: { hidden: boolean } };

/** Translates DOM events into the core. Returns a function that removes the listeners. */
export function bindInput(
  win: InputTarget,
  core: InputCore,
  /** True while a screen is over the match: no key and no button starts anything, and releases still count. */
  blocked: () => boolean = () => false,
): () => void {
  const listeners: [EventTarget, string, (event: Event) => void][] = [
    [win, 'keydown', (e) => {
      if (!blocked() && core.keyDown((e as KeyboardEvent).code, e as KeyboardEvent)) e.preventDefault();
    }],
    [win, 'keyup', (e) => {
      // A prevented keyup of the Space bar would press no button of a screen.
      if (core.keyUp((e as KeyboardEvent).code, e as KeyboardEvent) && !blocked()) e.preventDefault();
    }],
    [win, 'mousemove', (e) => core.pointerMove((e as MouseEvent).clientX, (e as MouseEvent).clientY)],
    [win, 'mousedown', (e) => {
      if (!blocked()) core.mouseDown((e as MouseEvent).button);
    }],
    [win, 'mouseup', (e) => core.mouseUp((e as MouseEvent).button)],
    [win, 'blur', () => core.releaseAll()],
    [win, 'visibilitychange', () => {
      if (win.document.hidden) core.releaseAll();
    }],
    // Right click is M2, so the browser menu must not open (rules, section 6): on the whole page, since a screen
    // that has just opened over the match gets the click that was meant for it.
    [win, 'contextmenu', (e) => e.preventDefault()],
  ];
  for (const [target, type, listener] of listeners) target.addEventListener(type, listener);
  return () => {
    for (const [target, type, listener] of listeners) target.removeEventListener(type, listener);
  };
}

/**
 * Listens for the mouse wheel, for the zoom (client.md, Camera). `onWheel` gets the event's
 * `deltaY` and returns whether it took the event: the page is then kept from scrolling.
 * A wheel with Ctrl or Cmd held is the browser's own zoom or the trackpad pinch, and goes
 * past. The listener is not passive, since a passive one on the window cannot prevent the
 * default. Bound apart from `bindInput` because `main.ts` binds it after the menu exists,
 * whose `isOpen` the handler reads. Returns a function that removes the listener.
 */
export function bindWheel(win: EventTarget, onWheel: (deltaY: number) => boolean): () => void {
  const listener = (event: Event): void => {
    const wheel = event as WheelEvent;
    if (wheel.ctrlKey || wheel.metaKey) return;
    if (onWheel(wheel.deltaY)) event.preventDefault();
  };
  win.addEventListener('wheel', listener, { passive: false });
  return () => win.removeEventListener('wheel', listener);
}

/**
 * Listens for the zoom keys (client.md, Camera), as `bindWheel` does for the wheel. `onZoom` gets
 * the `deltaY` a wheel would give (`InputCore.zoomDelta`) and returns whether it took the key:
 * the browser default is then prevented. A repeat of a held key steps again, as each wheel event
 * does. The bindings are read at the key, so a rebinding applies at once. Bound apart from
 * `bindInput` because `main.ts` binds it after the menu exists, whose `isOpen` the handler reads.
 * Returns a function that removes the listener.
 */
export function bindZoomKeys(win: EventTarget, core: InputCore, onZoom: (deltaY: number) => boolean): () => void {
  const listener = (event: Event): void => {
    const key = event as KeyboardEvent;
    const delta = core.zoomDelta(key.code, key);
    if (delta !== 0 && onZoom(delta)) event.preventDefault();
  };
  win.addEventListener('keydown', listener);
  return () => win.removeEventListener('keydown', listener);
}
