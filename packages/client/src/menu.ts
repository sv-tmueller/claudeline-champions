import { ACTIONS, DEFAULT_BINDINGS, keyLabel, rebind, type Action, type Bindings } from './bindings';
import type { HudElement } from './hud';
import type { InputCore } from './input';
import type { Platform } from './platform';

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
  /** The keys changed, by a rebinding or a reset: called with the new set once the input core holds it. */
  bindingsChanged(bindings: Bindings): void;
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
  private activeCapture: Action | undefined;
  // Whether a slider moved since the last save: the store is written on release, not on every step.
  private slidersUnsaved = false;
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
    private readonly input: Pick<InputCore, 'bindings' | 'setBindings'>,
    private readonly platform: Pick<Platform, 'saveSettings' | 'sound'>,
    private readonly actions: MenuActions,
    /** Whether the sound is off: the stored value at startup, then what the toggle flips. Every save carries it. */
    private muted: boolean,
    /** The master volume, 0 to 1: the stored value at startup, then where the slider is. Every save carries it. */
    private volume: number,
    /** The zoom a round starts on, 0 to 1: the stored value at startup, then where the slider is. Every save carries it. */
    private zoom: number,
  ) {
    this.writeMute();
    this.handles.volume.value = String(volume);
    this.handles.zoom.value = String(zoom);
  }

  get isOpen(): boolean {
    return this.open;
  }

  /**
   * The default zoom, 0 to 1: the stored one at startup, then where the slider was last moved to. A round
   * starts on it, unless the address says otherwise. The slider's save is made when the menu closes, so a
   * round (which only runs while the menu is closed) reads what is stored.
   */
  get defaultZoom(): number {
    return this.zoom;
  }

  /** The view the panel shows. */
  get view(): MenuView {
    return this.current;
  }

  /** The action whose key is being captured, if any. */
  get capturing(): Action | undefined {
    return this.activeCapture;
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
    this.endCapture();
    this.open = false;
    this.commitSliders();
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
    if (!this.open) return;
    this.endCapture();
    this.activeCapture = action;
    this.handles.keys.setAttribute('data-error', NONE);
    this.handles.keys.setAttribute('data-capturing', action);
    this.handles.rows[action].row.setAttribute('data-capturing', TRUE);
  }

  /**
   * Gives the capture a key. Escape cancels it. A key that is refused (a duplicate
   * or a reserved key) shows the error and keeps waiting; nothing is changed or
   * saved. A key that applies is saved once.
   */
  capture(code: string): void {
    const action = this.activeCapture;
    if (action === undefined) return;
    if (code === 'Escape') {
      this.endCapture();
      return;
    }
    const result = rebind(this.input.bindings, action, code);
    if (!result.ok) {
      this.handles.keys.setAttribute('data-error', result.reason);
      return;
    }
    this.input.setBindings(result.bindings);
    this.actions.bindingsChanged(result.bindings);
    this.endCapture();
    this.refreshRows();
    this.save();
  }

  /**
   * Flips the sound mute from the main view: tells the sound, writes the button and
   * saves with the current bindings. Does nothing while the menu is closed.
   */
  toggleMute(): void {
    if (!this.open) return;
    this.muted = !this.muted;
    this.platform.sound.setMuted(this.muted);
    this.writeMute();
    this.save();
  }

  /**
   * The slider moving (its `input` event): tells the sound at once and keeps the volume for the
   * next save, which `commitVolume` makes on release. The mute is untouched. Ignores a value that is
   * not a number from 0 to 1, and does nothing while the menu is closed.
   */
  setVolume(volume: number): void {
    if (!this.open || !(volume >= 0 && volume <= 1)) return;
    this.volume = volume;
    this.slidersUnsaved = true;
    this.platform.sound.setVolume(volume);
  }

  /** The volume slider released (its `change` event), or the menu closing: saves a slider that moved and is not saved yet. */
  commitVolume(): void {
    this.commitSliders();
  }

  /**
   * The default-zoom slider moving (its `input` event): keeps the zoom for the next save, which `commitZoom`
   * makes on release. The session's zoom is not touched: the stored one is what the next round starts on.
   * Ignores a value that is not a number from 0 to 1, and does nothing while the menu is closed.
   */
  setZoom(zoom: number): void {
    if (!this.open || !(zoom >= 0 && zoom <= 1)) return;
    this.zoom = zoom;
    this.slidersUnsaved = true;
  }

  /** The zoom slider released (its `change` event): saves a slider that moved and is not saved yet. */
  commitZoom(): void {
    this.commitSliders();
  }

  // One save carries every field, so a release of either slider writes what both moved.
  private commitSliders(): void {
    if (this.slidersUnsaved) this.save();
  }

  /** Puts the default keys back and saves them. */
  resetBindings(): void {
    this.endCapture();
    this.input.setBindings(DEFAULT_BINDINGS);
    this.actions.bindingsChanged(DEFAULT_BINDINGS);
    this.refreshRows();
    this.save();
  }

  /**
   * The window keydown. Returns whether the menu used the key, so the caller
   * stops the browser's default. During a capture every key goes to it (a repeat
   * is swallowed), otherwise Escape opens or closes the menu and a repeat is ignored.
   */
  onKeyDown(code: string, repeat: boolean): boolean {
    if (this.activeCapture !== undefined) {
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
    this.endCapture();
    this.current = view;
    this.handles.panel.setAttribute('data-view', view);
  }

  private endCapture(): void {
    const action = this.activeCapture;
    if (action === undefined) return;
    this.activeCapture = undefined;
    this.handles.keys.setAttribute('data-capturing', NONE);
    this.handles.keys.setAttribute('data-error', NONE);
    this.handles.rows[action].row.setAttribute('data-capturing', FALSE);
  }

  private refreshRows(): void {
    const bindings = this.input.bindings;
    for (const action of ACTIONS) {
      const text = keyLabel(bindings[action]);
      if (text === this.shown[action]) continue;
      this.shown[action] = text;
      this.handles.rows[action].key.textContent = text;
    }
  }

  private writeMute(): void {
    this.handles.mute.setAttribute('data-muted', this.muted ? TRUE : FALSE);
    this.handles.mute.textContent = this.muted ? 'Sound: off' : 'Sound: on';
  }

  private save(): void {
    this.slidersUnsaved = false;
    void this.platform.saveSettings({
      version: 4,
      bindings: this.input.bindings,
      muted: this.muted,
      volume: this.volume,
      zoom: this.zoom,
    });
  }
}
