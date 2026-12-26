// The screens of the menus, one over the other: a new one opens over the open ones, which rest until it closes.
// Here are also the keys they all hear and the two things a press must not do.
import { moveInGroup } from './keys';
import { addScreen, bindStage } from './stage';

export interface Screen {
  /** Covers the window: `data-screen`, `data-visible`. */
  readonly root: HTMLElement;
  /** The 1280 x 720 board in it. */
  readonly stage: HTMLElement;
  /** Opens it over the open ones, which rest (`inert`) until it closes. The focus goes to `focus`. */
  open(focus?: HTMLElement): void;
  /** Closes it, and gives the focus back to what had it before. */
  close(): void;
  readonly isOpen: boolean;
  /** Closes it and takes it out of the page. */
  remove(): void;
}

export interface Screens {
  /**
   * Adds a closed screen. Once open it lies above those opened before it. `back` answers Escape while it is the
   * topmost, `closed` runs after every closing.
   */
  add(name: string, options?: { back?(): void; closed?(): void }): Screen;
  /** The topmost open screen. */
  readonly top: string | undefined;
  /** Closes all, the topmost first. */
  clear(): void;
}

interface Layer {
  name: string;
  root: HTMLElement;
  back: (() => void) | undefined;
  /** What had the focus when it opened. */
  returnTo: Element | null;
}

const firstButton = (root: HTMLElement) => root.querySelector<HTMLButtonElement>('button:enabled');

/**
 * Fits the menus to the window and hears their keys, as long as the page lives. Called once. `changed` runs with the
 * topmost screen after every opening and closing.
 */
export function createScreens(menus: HTMLElement, window: Window, changed?: (top: string | undefined) => void): Screens {
  bindStage(menus, window);
  // A menu over a match opens at once, so its fonts load with the page and not when it first shows.
  for (const font of ['1em Federo', '1em "Alegreya Sans"', '500 1em "Alegreya Sans"', '700 1em "Alegreya Sans"']) {
    window.document.fonts.load(font).catch(() => undefined);
  }
  /** The open screens, the topmost last. */
  const open: Layer[] = [];
  const top = () => open[open.length - 1];
  /** The key that pressed a control last, if no other key went down since. */
  let pressed: string | undefined;

  window.addEventListener('keydown', (event) => {
    const control = menus.contains(event.target as Node) ? (event.target as Element).closest('button, a') : null;
    const presses = control !== null && (event.key === 'Enter' || event.key === ' ');
    if (!event.repeat) pressed = presses ? event.code : undefined;
    if (event.key === 'Escape') {
      const back = top()?.back;
      if (!back) return;
      event.preventDefault();
      // One press goes one step: whoever else opens or closes something with Escape does not hear it.
      event.stopImmediatePropagation();
      // A held key goes back one screen, not through all of them.
      if (!event.repeat) back();
    } else if (event.repeat && (presses || event.code === pressed)) {
      // A held key presses once: its repeats would press whatever has the focus next, or start an ability in the
      // match under a screen that closed.
      event.preventDefault();
      event.stopImmediatePropagation();
    } else if (menus.contains(event.target as Node)) moveInGroup(event);
  });

  // A press beside the controls would take the focus away, and the keys with it.
  menus.addEventListener('mousedown', (event) => {
    if (!(event.target as Element).closest('button:enabled, a[href], input, select, textarea')) event.preventDefault();
  });

  // The later clicks of a double click were meant for what was there at the first one. The screens that are not
  // built here are the children of the body.
  let began: Element | null = null;
  window.addEventListener(
    'click',
    (event) => {
      const target = event.target as Element;
      const screen = target.closest('[data-screen]') ?? target.closest('body > *');
      if (event.detail <= 1) began = screen;
      else if (screen !== began) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    true,
  );

  const closing = new Map<Layer, () => void>();

  return {
    add(name, options) {
      const { root, stage } = addScreen(menus, name);
      const layer: Layer = { name, root, back: options?.back, returnTo: null };

      /** Gives the focus to what is below the screen that was on top, or takes it out of the closed screen. */
      function passFocus(at: number): void {
        const above = open[at];
        if (above) {
          above.returnTo = layer.returnTo;
          return;
        }
        const below = open[at - 1];
        if (!below) {
          const focused = document.activeElement;
          if (focused instanceof HTMLElement && root.contains(focused)) focused.blur();
          return;
        }
        below.root.inert = false;
        const had = layer.returnTo;
        if (had instanceof HTMLElement && below.root.contains(had) && !had.matches(':disabled')) had.focus();
        else firstButton(below.root)?.focus();
      }

      function close(): void {
        const at = open.indexOf(layer);
        if (at < 0) return;
        open.splice(at, 1);
        root.setAttribute('data-visible', 'false');
        passFocus(at);
        options?.closed?.();
        changed?.(top()?.name);
      }
      closing.set(layer, close);

      return {
        root,
        stage,
        get isOpen() {
          return open.includes(layer);
        },
        open(focus) {
          if (open.includes(layer)) return;
          layer.returnTo = document.activeElement;
          const below = top();
          if (below) below.root.inert = true;
          open.push(layer);
          // The last child lies on top.
          menus.appendChild(root);
          root.inert = false;
          root.setAttribute('data-visible', 'true');
          (focus ?? firstButton(root))?.focus();
          changed?.(name);
        },
        close,
        remove() {
          close();
          closing.delete(layer);
          root.remove();
        },
      };
    },
    get top() {
      return top()?.name;
    },
    clear() {
      for (let layer = top(); layer; layer = top()) closing.get(layer)!();
    },
  };
}
