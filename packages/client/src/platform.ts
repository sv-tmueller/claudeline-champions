import { browserAudioContext, createWebSound, type SoundOutput } from './audio';
import { DEFAULT_BINDINGS, parseBindings, type Bindings } from './bindings';
import { LARGE_ZOOM_SCALE, START_ZOOM } from './camera';

/** What the platform stores: the key bindings, the sound mute, the volume and the default zoom. `version` is the schema. */
export interface Settings {
  version: 6;
  bindings: Bindings;
  /** Whether the sound is off. */
  muted: boolean;
  /** The master volume, from 0 to 1. The mute is a separate switch. */
  volume: number;
  /** The zoom a match and each of its rounds start on, from 0 (close) to 1 (the whole arena), on a large arena (`startZoom`, camera.ts). The wheel and the zoom keys do not change it. */
  zoom: number;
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

/** The default zoom of version 4 and of version 5. A text of that version with exactly this one reads the default of today. */
const VERSION_4_START_ZOOM = 0.4;
const VERSION_5_START_ZOOM = 0.24;

function defaults(): Settings {
  return { version: 6, bindings: DEFAULT_BINDINGS, muted: false, volume: 1, zoom: START_ZOOM };
}

/**
 * Reads the stored text. Anything unusable reads as the defaults, whole: no text,
 * bad JSON, a version other than exactly the number 1, 2, 3, 4, 5 or 6, bindings that
 * `parseBindings` refuses, a version 2 or newer text whose `muted` is not a boolean,
 * a version 3 or newer text whose `volume` is not a number from 0 to 1, or a version 4
 * or newer text whose `zoom` is not (NaN and the infinities are not). A version 1 text
 * (bindings only) migrates: its bindings stay, `muted` is false and the volume is 1.
 * A version 2 text migrates with its bindings and its mute, and the volume 1. A
 * version 3 text migrates with its bindings, its mute and its volume. Every text
 * older than 4 reads the default zoom, and the bindings it lacks the zoom keys of
 * gain them (`parseBindings`). A version 4 zoom was saved for the 30 x 20 m arenas:
 * it reads multiplied by 0.6, the same view on a large one, except 1, which stays
 * the whole arena, and exactly 0.4, the default of version 4, which reads the default
 * zoom. A version 5 zoom reads as it is, except exactly 0.24, the default of version 5,
 * which reads the default zoom too. A version 6 zoom reads as it is. Reading never
 * writes, so the store becomes version 6 on its first change, and until then these
 * rules apply on every read. JSON.parse makes `__proto__` an own property, so no
 * inherited key can stand in for a field.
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
  const { version, muted, volume, zoom } = value as { version: unknown; muted: unknown; volume: unknown; zoom: unknown };
  if (version !== 1 && version !== 2 && version !== 3 && version !== 4 && version !== 5 && version !== 6) return defaults();
  if (version !== 1 && typeof muted !== 'boolean') return defaults();
  if (version >= 3 && !isUnit(volume)) return defaults();
  if (version >= 4 && !isUnit(zoom)) return defaults();
  const bindings = parseBindings((value as { bindings: unknown }).bindings);
  if (bindings === undefined) return defaults();
  return {
    version: 6,
    bindings,
    muted: version !== 1 && muted === true,
    volume: version >= 3 ? (volume as number) : 1,
    zoom: version >= 4 ? readZoom(version, zoom as number) : START_ZOOM,
  };
}

/** The zoom of a version 4, 5 or 6 text as the version 6 one. */
function readZoom(version: number, zoom: number): number {
  if (version === 4) return zoom === VERSION_4_START_ZOOM ? START_ZOOM : largeZoom(zoom);
  if (version === 5) return zoom === VERSION_5_START_ZOOM ? START_ZOOM : zoom;
  return zoom;
}

/** A version 4 zoom as the one of a large arena with the same view, to two decimals. 1 stays the whole arena. */
function largeZoom(zoom: number): number {
  return zoom === 1 ? 1 : Math.round(zoom * LARGE_ZOOM_SCALE * 100) / 100;
}

/** Whether a stored value is a number from 0 to 1. NaN and the infinities are not. */
function isUnit(value: unknown): boolean {
  return typeof value === 'number' && value >= 0 && value <= 1;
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
