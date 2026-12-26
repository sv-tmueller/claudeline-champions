// The player's settings: keys, sound and the zoom a round starts with. One per page, since the settings open
// before a match too, and everything that reads them reads them here, live.
import { ACTIONS, DEFAULT_BINDINGS, rebind, type Action, type Bindings } from './bindings';
import type { Platform, Settings } from './platform';

export interface Refusal {
  code: string;
  reason: 'duplicate' | 'reserved';
  /** Who has the key. */
  holder?: Action;
}

/** A number from 0 to 1. */
const isUnit = (value: number) => value >= 0 && value <= 1;

/** The player's settings while the page lives. A change applies at once and is saved, a slider when it is released. */
export class PlayerSettings {
  /** A copy of what was loaded. It is saved whole, so a field or a version this class does not know survives. */
  private readonly stored: Settings;
  private readonly listeners: (() => void)[] = [];
  private waiting: Action | undefined;
  private refused: Refusal | undefined;
  /** Whether a slider moved since the last save. */
  private unsaved = false;

  constructor(
    stored: Settings,
    private readonly platform: Pick<Platform, 'saveSettings' | 'sound'>,
  ) {
    this.stored = { ...stored };
  }

  get bindings(): Bindings {
    return this.stored.bindings;
  }

  get muted(): boolean {
    return this.stored.muted;
  }

  get volume(): number {
    return this.stored.volume;
  }

  get zoom(): number {
    return this.stored.zoom;
  }

  /** The action that waits for its new key. */
  get asking(): Action | undefined {
    return this.waiting;
  }

  get refusal(): Refusal | undefined {
    return this.refused;
  }

  /** Runs after every change of any of them, of `asking` or of `refusal`. */
  onChange(listener: () => void): void {
    this.listeners.push(listener);
  }

  ask(action: Action): void {
    this.waiting = action;
    this.refused = undefined;
    this.changed();
  }

  /** Gives the waiting action a key. Escape keeps the old one, a refused key keeps waiting. */
  press(code: string): void {
    const action = this.waiting;
    if (action === undefined) return;
    if (code === 'Escape') {
      this.answer();
      this.changed();
      return;
    }
    const result = rebind(this.bindings, action, code);
    if (!result.ok) {
      const holder = result.reason === 'duplicate' ? ACTIONS.find((other) => other !== action && this.bindings[other] === code) : undefined;
      this.refused = { code, reason: result.reason, ...(holder ? { holder } : {}) };
      this.changed();
      return;
    }
    this.stored.bindings = result.bindings;
    this.answer();
    this.save();
    this.changed();
  }

  resetKeys(): void {
    this.answer();
    this.stored.bindings = DEFAULT_BINDINGS;
    this.save();
    this.changed();
  }

  setMuted(muted: boolean): void {
    if (muted === this.muted) return;
    this.stored.muted = muted;
    this.platform.sound.setMuted(muted);
    this.save();
    this.changed();
  }

  /** A volume slider that moves. Ignores what is not a number from 0 to 1. */
  setVolume(volume: number): void {
    if (!isUnit(volume)) return;
    this.stored.volume = volume;
    this.unsaved = true;
    this.platform.sound.setVolume(volume);
    this.changed();
  }

  /** A zoom slider that moves, as the volume's. The running zoom stays: the next round starts on this one. */
  setZoom(zoom: number): void {
    if (!isUnit(zoom)) return;
    this.stored.zoom = zoom;
    this.unsaved = true;
    this.changed();
  }

  /** Saves a slider that moved. */
  commit(): void {
    if (this.unsaved) this.save();
  }

  /** The settings close: nobody waits for a key any more, and `commit`. */
  leave(): void {
    this.commit();
    if (this.waiting === undefined) return;
    this.answer();
    this.changed();
  }

  private answer(): void {
    this.waiting = undefined;
    this.refused = undefined;
  }

  private changed(): void {
    for (const listener of this.listeners) listener();
  }

  // One save carries every field, so it writes what a slider moved too.
  private save(): void {
    this.unsaved = false;
    void this.platform.saveSettings({ ...this.stored });
  }
}
