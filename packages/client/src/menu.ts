// The menu over a match (rules.md section 6): the pause against bots, and the menu with friends, under which the
// match goes on. Its screen is built by `menus/pause.ts`. The class knows no element, so tests run on a fake screen.
import type { Screen } from './menus/screens';

/** What the menu does to the game. */
export interface MenuActions {
  /** Stops the game, or runs it again. */
  setPaused(on: boolean): void;
  /** Starts the match again. Online it leaves the room. */
  restart(): void;
  /** Releases the held keys and buttons, and hides the scoreboard. */
  releaseInput(): void;
}

export class Menu {
  constructor(
    private readonly screen: Pick<Screen, 'isOpen' | 'open' | 'close'>,
    private readonly actions: MenuActions,
  ) {}

  get isOpen(): boolean {
    return this.screen.isOpen;
  }

  open(): void {
    if (this.screen.isOpen) return;
    this.actions.setPaused(true);
    this.actions.releaseInput();
    this.screen.open();
  }

  /** Closes the menu and runs the game on. Does nothing while it is closed. */
  resume(): void {
    if (!this.screen.isOpen) return;
    this.screen.close();
    this.actions.releaseInput();
    this.actions.setPaused(false);
  }

  /** Starts the match again. Only a page load follows, so the menu changes nothing else. */
  restart(): void {
    this.actions.restart();
  }
}

/**
 * Escape opens the menu while `free()`, and the two buttons: `resume`, and `restart`, which is "Leave the room"
 * with friends. Escape on the open menu is the screen's own way back, which clicks `resume`. Returns a function
 * that removes the listeners.
 */
export function bindMenu(
  win: EventTarget,
  menu: Menu,
  buttons: { resume: EventTarget; restart: EventTarget },
  free: () => boolean,
): () => void {
  const listeners: [EventTarget, string, (event: Event) => void][] = [
    [win, 'keydown', (event) => {
      const key = event as KeyboardEvent;
      if (key.code !== 'Escape' || key.repeat || !free()) return;
      event.preventDefault();
      menu.open();
    }],
    [buttons.resume, 'click', () => menu.resume()],
    [buttons.restart, 'click', () => menu.restart()],
  ];
  for (const [target, type, listener] of listeners) target.addEventListener(type, listener);
  return () => {
    for (const [target, type, listener] of listeners) target.removeEventListener(type, listener);
  };
}
