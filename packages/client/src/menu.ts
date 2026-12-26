import { ACTIONS, keyLabel, type Action } from './bindings';
import type { HudElement } from './hud';
import type { PlayerSettings } from './player-settings';

/** The four views of the menu panel, shown one at a time by `data-view` on the panel. */
export type MenuView = 'main' | 'select' | 'keys' | 'kit';

/** The elements the menu writes. Built once by `menu-dom.ts`. */
export interface MenuHandles {
  /** Carries `data-visible` and `data-view`. */
  panel: HudElement;
  /** The keys view: `data-capturing` (the action being bound, or `none`) and `data-error` (`duplicate`, `reserved` or `none`). */
  keys: HudElement;
  /** One row per action: the row carries `data-capturing`, the key element shows the key text. */
  rows: Readonly<Record<Action, { row: HudElement; key: HudElement }>>;
  /** The mute button of the main view: `data-muted` and the text "Sound: on" or "Sound: off". */
  mute: HudElement;
  /** The volume slider of the main view: its `value` is the volume, written from the stored one when the menu is built. */
  volume: HudElement & { value: string };
  /** The default-zoom slider of the main view: its `value` is the stored zoom, written when the menu is built. */
  zoom: HudElement & { value: string };
}

/** What the page does for the menu. The menu holds no renderer, clock or location itself. */
export interface MenuActions {
  /** Stops or restarts the frame loop. The sim, the bots and the views stop with it. */
  setPaused(on: boolean): void;
  /** Reloads the page: the address is the setup, so the match starts again. */
  restart(): void;
  /** Drops every held key and mouse button of the input core. */
  releaseInput(): void;
}

const TRUE = 'true';
const FALSE = 'false';
const NONE = 'none';

/**
 * The Escape menu (rules.md section 6). It pauses by stopping the animation
 * loop, through `actions.setPaused`, so no frame runs while it is open. It is
 * pure state and writes: events call it, and nothing in it runs per frame. It
 * opens in every phase, and the input is released on open and on close so a key
 * held across the menu, or across a rebinding, never sticks.
 */
export class Menu {
  private open = false;
  private current: MenuView = 'main';
  /** The action whose row shows as waiting for a key. */
  private marked: Action | undefined;
  private error = NONE;
  // The text last written to each key element, so a row is written only when it changes.
  private readonly shown: Record<Action, string> = {
    up: '',
    left: '',
    down: '',
    right: '',
    SPACE: '',
    Q: '',
    E: '',
    R: '',
    F: '',
    selfCast: '',
    zoomIn: '',
    zoomOut: '',
    preview: '',
  };

  constructor(
    private readonly handles: MenuHandles,
    private readonly settings: PlayerSettings,
    private readonly actions: MenuActions,
  ) {
    this.writeMute();
    this.handles.volume.value = String(settings.volume);
    this.handles.zoom.value = String(settings.zoom);
    settings.onChange(() => this.write());
  }

  get isOpen(): boolean {
    return this.open;
  }

  /** The view the panel shows. */
  get view(): MenuView {
    return this.current;
  }

  /** The action whose key is being captured, if any. */
  get capturing(): Action | undefined {
    return this.settings.asking;
  }

  toggle(): void {
    if (this.open) this.resume();
    else this.show();
  }

  private show(): void {
    this.open = true;
    this.actions.setPaused(true);
    this.actions.releaseInput();
    this.setView('main');
    this.handles.panel.setAttribute('data-visible', TRUE);
  }

  /** Closes the menu and runs the game on. Does nothing while it is closed. */
  resume(): void {
    if (!this.open) return;
    this.open = false;
    this.settings.leave();
    this.handles.panel.setAttribute('data-visible', FALSE);
    this.actions.releaseInput();
    this.actions.setPaused(false);
  }

  /** Starts the match again. Only the page reload follows, so the menu changes nothing else. */
  restart(): void {
    this.actions.restart();
  }

  showMain(): void {
    if (this.open) this.setView('main');
  }

  /** The champion and arena links of the result panel, with the match still paused. */
  showSelect(): void {
    if (this.open) this.setView('select');
  }

  showKeys(): void {
    if (!this.open) return;
    this.refreshRows();
    this.setView('keys');
  }

  /** The kit panel of the local champion, built once at startup (`menu-dom.ts`), with the match still paused. */
  showKit(): void {
    if (this.open) this.setView('kit');
  }

  /** Waits for the next key to bind to `action`. */
  startCapture(action: Action): void {
    if (this.open) this.settings.ask(action);
  }

  /** Gives the capture a key (`PlayerSettings.press`). */
  capture(code: string): void {
    this.settings.press(code);
  }

  toggleMute(): void {
    if (this.open) this.settings.setMuted(!this.settings.muted);
  }

  /** The slider moving (its `input` event). */
  setVolume(volume: number): void {
    if (this.open) this.settings.setVolume(volume);
  }

  /** The volume slider released (its `change` event). */
  commitVolume(): void {
    this.settings.commit();
  }

  setZoom(zoom: number): void {
    if (this.open) this.settings.setZoom(zoom);
  }

  commitZoom(): void {
    this.settings.commit();
  }

  resetBindings(): void {
    this.settings.resetKeys();
  }

  /**
   * The window keydown. Returns whether the menu used the key, so the caller
   * stops the browser's default. During a capture every key goes to it (a repeat
   * is swallowed), otherwise Escape opens or closes the menu and a repeat is ignored.
   */
  onKeyDown(code: string, repeat: boolean): boolean {
    if (this.settings.asking !== undefined) {
      if (!repeat) this.capture(code);
      return true;
    }
    if (code !== 'Escape' || repeat) return false;
    // The kit view is a page to read, so Escape leaves it for the main view; every other view closes the menu.
    if (this.open && this.current === 'kit') this.setView('main');
    else this.toggle();
    return true;
  }

  private setView(view: MenuView): void {
    this.settings.leave();
    this.current = view;
    this.handles.panel.setAttribute('data-view', view);
  }

  private write(): void {
    this.writeMute();
    const asking = this.settings.asking;
    if (asking !== this.marked) {
      if (this.marked !== undefined) this.handles.rows[this.marked].row.setAttribute('data-capturing', FALSE);
      if (asking !== undefined) this.handles.rows[asking].row.setAttribute('data-capturing', TRUE);
      this.marked = asking;
      this.handles.keys.setAttribute('data-capturing', asking ?? NONE);
    }
    const error = this.settings.refusal?.reason ?? NONE;
    if (error !== this.error) {
      this.error = error;
      this.handles.keys.setAttribute('data-error', error);
    }
    if (this.current === 'keys') this.refreshRows();
  }

  private refreshRows(): void {
    const bindings = this.settings.bindings;
    for (const action of ACTIONS) {
      const text = keyLabel(bindings[action]);
      if (text === this.shown[action]) continue;
      this.shown[action] = text;
      this.handles.rows[action].key.textContent = text;
    }
  }

  private muteWritten: boolean | undefined;

  private writeMute(): void {
    const muted = this.settings.muted;
    if (muted === this.muteWritten) return;
    this.muteWritten = muted;
    this.handles.mute.setAttribute('data-muted', muted ? TRUE : FALSE);
    this.handles.mute.textContent = muted ? 'Sound: off' : 'Sound: on';
  }
}
