import { browserAudioContext, createWebSound, type SoundOutput } from './audio';
import { DEFAULT_BINDINGS, parseBindings, type Bindings } from './bindings';

/** What the platform stores: the key bindings and the sound mute. `version` is the schema. */
export interface Settings {
  version: 3;
  bindings: Bindings;
  /** Whether the sound is off. */
  muted: boolean;
  /** The master volume, from 0 to 1. The mute is a separate switch. */
  volume: number;
}

/**
 * The part of the platform interface that is built (spec section 5, client.md).
 * `identity`, `unlockAchievement` and `openUrl` join with their first user. The
 * settings methods are asynchronous so an Electron renderer can reach files
 * over IPC with no change of signature (milestone 8). `sound` is a sub-object
 * (an amendment under spec section 5) so a desktop build can swap it.
 */
export interface Platform {
  loadSettings(): Promise<Settings>;
  saveSettings(settings: Settings): Promise<void>;
  /** The sound output. Reaches no audio until its first `unlock`. See audio.ts. */
  readonly sound: SoundOutput;
}

/** The part of `localStorage` the browser platform uses, so a test passes its own. */
export interface SettingsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const SETTINGS_KEY = 'claudeline-champions.settings';

function defaults(): Settings {
  return { version: 3, bindings: DEFAULT_BINDINGS, muted: false, volume: 1 };
}

/**
 * Reads the stored text. Anything unusable reads as the defaults, whole: no text,
 * bad JSON, a version other than exactly the number 1, 2 or 3, bindings that
 * `parseBindings` refuses, a version 2 or 3 text whose `muted` is not a boolean,
 * or a version 3 text whose `volume` is not a number from 0 to 1 (NaN and the
 * infinities are not). A version 1 text (bindings only) migrates: its bindings
 * stay, `muted` is false and the volume is 1. A version 2 text migrates with
 * its bindings and its mute, and the volume 1. Reading never writes, so the
 * store becomes version 3 on its first change. JSON.parse makes `__proto__` an
 * own property, so no inherited key can stand in for a field.
 */
export function readSettings(text: string | null): Settings {
  if (text === null) return defaults();
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return defaults();
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return defaults();
  const { version, muted, volume } = value as { version: unknown; muted: unknown; volume: unknown };
  if (version !== 1 && version !== 2 && version !== 3) return defaults();
  if (version !== 1 && typeof muted !== 'boolean') return defaults();
  if (version === 3 && !(typeof volume === 'number' && volume >= 0 && volume <= 1)) return defaults();
  const bindings = parseBindings((value as { bindings: unknown }).bindings);
  if (bindings === undefined) return defaults();
  return { version: 3, bindings, muted: version !== 1 && muted === true, volume: version === 3 ? (volume as number) : 1 };
}

/**
 * The browser's platform: the settings are one JSON text in the storage.
 * Without a storage (a browser that denies it) the defaults load and a save does
 * nothing. A storage that throws never fails the game: a read gives the defaults,
 * and a write warns on the console (a console error would fail every e2e spec).
 */
export function createBrowserPlatform(
  storage: SettingsStorage | undefined,
  makeContext: () => AudioContext = browserAudioContext,
): Platform {
  return {
    sound: createWebSound(makeContext),
    loadSettings(): Promise<Settings> {
      let text: string | null;
      try {
        text = storage?.getItem(SETTINGS_KEY) ?? null;
      } catch {
        text = null;
      }
      return Promise.resolve(readSettings(text));
    },
    saveSettings(settings: Settings): Promise<void> {
      try {
        storage?.setItem(SETTINGS_KEY, JSON.stringify(settings));
      } catch (error) {
        console.warn('the settings were not saved', error);
      }
      return Promise.resolve();
    },
  };
}
