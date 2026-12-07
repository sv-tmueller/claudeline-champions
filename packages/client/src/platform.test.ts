import { describe, expect, it } from 'vitest';
import { ACTIONS, DEFAULT_BINDINGS, type Bindings } from './bindings';
import { SETTINGS_KEY, createBrowserPlatform, readSettings, type Settings } from './platform';

const CUSTOM: Bindings = { ...DEFAULT_BINDINGS, right: 'KeyL', Q: 'KeyT' };
const DEFAULTS: Settings = { version: 3, bindings: DEFAULT_BINDINGS, muted: false, volume: 1 };
const MUTED: Settings = { version: 3, bindings: CUSTOM, muted: true, volume: 0.4 };

function memory(): { store: Map<string, string>; storage: { getItem(key: string): string | null; setItem(key: string, value: string): void } } {
  const store = new Map<string, string>();
  return {
    store,
    storage: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => void store.set(key, value),
    },
  };
}

/**
 * A stored text. `muted` and `volume` are left out of the text when they are undefined, as a
 * version 1 text has no `muted` and a version 1 or 2 text has no `volume`.
 */
function text(version: unknown, bindings: unknown, muted?: unknown, volume?: unknown): string {
  return JSON.stringify({ version, bindings, muted, volume });
}

describe('readSettings', () => {
  it('reads what the platform writes, whole', () => {
    expect(readSettings(text(3, CUSTOM, false, 1))).toEqual({ version: 3, bindings: CUSTOM, muted: false, volume: 1 });
    expect(readSettings(text(3, CUSTOM, true, 0.4))).toEqual(MUTED);
  });

  // The hard constraint of #339: what a player stored before the volume existed survives the migration.
  it('migrates a version 1 text, keeping its bindings, reading sound as on and the volume as 1', () => {
    expect(readSettings(text(1, CUSTOM))).toEqual({ version: 3, bindings: CUSTOM, muted: false, volume: 1 });
  });

  it.each([true, false])('migrates a version 2 text, keeping its bindings and its mute %j, with the volume 1', (muted) => {
    expect(readSettings(text(2, CUSTOM, muted))).toEqual({ version: 3, bindings: CUSTOM, muted, volume: 1 });
  });

  it('gives a version 1 and a version 2 text the same bindings and mute they stored', () => {
    const one = readSettings(text(1, CUSTOM));
    const two = readSettings(text(2, CUSTOM, true));
    expect(one.bindings).toEqual(CUSTOM);
    expect(one.muted).toBe(false);
    expect(two.bindings).toEqual(CUSTOM);
    expect(two.muted).toBe(true);
  });

  it('reads the volume of a version 2 text as 1, even when the text carries one', () => {
    expect(readSettings(text(2, CUSTOM, true, 0.3)).volume).toBe(1);
  });

  it.each([0, 0.25, 1])('reads the volume %j of a version 3 text', (volume) => {
    expect(readSettings(text(3, CUSTOM, false, volume)).volume).toBe(volume);
  });

  it.each([undefined, '0.5', '1', true, null, [], [0.5], {}, -0.01, 1.01, 2, -1])(
    'reads the defaults, whole, for a version 3 text with the volume %j',
    (volume) => {
      expect(readSettings(text(3, CUSTOM, true, volume))).toEqual(DEFAULTS);
    },
  );

  // JSON has no NaN or Infinity, but a number literal that overflows parses to Infinity.
  it.each(['1e999', '-1e999'])('reads the defaults, whole, for a version 3 text with the volume literal %s', (literal) => {
    const raw = `{"version":3,"muted":true,"volume":${literal},"bindings":${JSON.stringify(CUSTOM)}}`;
    expect(readSettings(raw)).toEqual(DEFAULTS);
  });

  it.each([undefined, 'true', 1, null])('reads the defaults for a version 3 text with muted %j', (muted) => {
    expect(readSettings(text(3, CUSTOM, muted, 0.5))).toEqual(DEFAULTS);
  });

  it('reads the defaults for a version 1 text with unusable bindings', () => {
    expect(readSettings(text(1, { ...CUSTOM, up: 'KeyL' }))).toEqual(DEFAULTS);
  });

  it.each([undefined, 'true', 'false', 1, 0, null, [], {}])('reads the defaults, not the bindings, for a version 2 text with muted %j', (muted) => {
    expect(readSettings(text(2, CUSTOM, muted))).toEqual(DEFAULTS);
  });

  it('reads the defaults when nothing is stored', () => {
    expect(readSettings(null)).toEqual(DEFAULTS);
  });

  it.each(['', '{', 'not json', 'null', '7', '"text"', '[]', '[1]'])('reads the defaults for the text %j', (bad) => {
    expect(readSettings(bad)).toEqual(DEFAULTS);
  });

  it.each([0, 4, '1', '2', '3', null, true, 1.5])('reads the defaults for the version %j', (version) => {
    expect(readSettings(text(version, CUSTOM, true))).toEqual(DEFAULTS);
  });

  it('reads the defaults when the version is missing', () => {
    expect(readSettings(JSON.stringify({ bindings: CUSTOM, muted: true, volume: 0.5 }))).toEqual(DEFAULTS);
  });

  it.each(ACTIONS)('reads the defaults, not a merge, when %s is missing', (action) => {
    const rest: Record<string, string> = { ...CUSTOM };
    delete rest[action];
    expect(readSettings(text(3, rest, true, 0.5))).toEqual(DEFAULTS);
    expect(readSettings(text(2, rest, true))).toEqual(DEFAULTS);
    expect(readSettings(text(1, rest))).toEqual(DEFAULTS);
  });

  // Settings saved before #162 hold nine actions. They load as the defaults whole, the mute
  // resets to false too, and there is no version bump (client.md, Platform).
  it('reads the defaults, with the mute reset, for a set saved before the self-cast key existed', () => {
    const nine = { up: 'KeyI', left: 'KeyJ', down: 'KeyK', right: 'KeyL', SPACE: 'Space', Q: 'KeyT', E: 'KeyE', R: 'KeyR', F: 'KeyF' };
    expect(readSettings(text(3, nine, true, 0.5))).toEqual(DEFAULTS);
    expect(readSettings(text(2, nine, true))).toEqual(DEFAULTS);
    expect(readSettings(text(1, nine))).toEqual(DEFAULTS);
    expect(DEFAULTS.version).toBe(3);
  });

  it('reads the defaults when the bindings are not an object', () => {
    for (const bad of [null, 'KeyW', 7, [], ['KeyW']]) expect(readSettings(text(3, bad, true, 0.5)), JSON.stringify(bad)).toEqual(DEFAULTS);
    expect(readSettings(JSON.stringify({ version: 3, muted: true, volume: 0.5 }))).toEqual(DEFAULTS);
    expect(readSettings(JSON.stringify({ version: 2, muted: true }))).toEqual(DEFAULTS);
    expect(readSettings(JSON.stringify({ version: 1 }))).toEqual(DEFAULTS);
  });

  it('reads the defaults when two actions share a code', () => {
    expect(readSettings(text(3, { ...CUSTOM, up: 'KeyL' }, true, 0.5))).toEqual(DEFAULTS);
  });

  it.each(['', 'Escape', 'Tab', 'F3', 'F4', 'ShiftLeft', 'ControlLeft', 'AltRight', 'MetaLeft'])(
    'reads the defaults when an action holds the reserved %j',
    (code) => {
      expect(readSettings(text(3, { ...CUSTOM, F: code }, true, 0.5))).toEqual(DEFAULTS);
    },
  );

  it('reads the defaults when a code is not a string', () => {
    for (const bad of [7, null, true, ['KeyW'], { code: 'KeyW' }]) {
      expect(readSettings(text(3, { ...CUSTOM, E: bad }, true, 0.5)), JSON.stringify(bad)).toEqual(DEFAULTS);
    }
  });

  it('reads no inherited key as an action, as muted or as the volume', () => {
    // JSON.parse makes "__proto__" an own property, so the fields are inherited, not stored.
    const inherited = `{"version":3,"muted":true,"volume":0.5,"bindings":{"__proto__":${JSON.stringify(CUSTOM)}}}`;
    expect(readSettings(inherited)).toEqual(DEFAULTS);
    const outer = `{"__proto__":{"version":3,"muted":true,"volume":0.5,"bindings":${JSON.stringify(CUSTOM)}}}`;
    expect(readSettings(outer)).toEqual(DEFAULTS);
  });

  it('reads the defaults as the shared DEFAULT_BINDINGS set', () => {
    expect(readSettings(null).bindings).toBe(DEFAULT_BINDINGS);
  });
});

describe('the browser platform', () => {
  it('loads what it saved', async () => {
    const { storage } = memory();
    const platform = createBrowserPlatform(storage);
    await platform.saveSettings(MUTED);
    expect(await platform.loadSettings()).toEqual(MUTED);
    // A second platform on the same storage, as after a page reload.
    expect(await createBrowserPlatform(storage).loadSettings()).toEqual(MUTED);
  });

  it('saves under the settings key, as JSON carrying schema version 3, muted and the volume', async () => {
    const { store, storage } = memory();
    await createBrowserPlatform(storage).saveSettings(MUTED);
    expect([...store.keys()]).toEqual([SETTINGS_KEY]);
    expect(SETTINGS_KEY).toBe('claudeline-champions.settings');
    expect(JSON.parse(store.get(SETTINGS_KEY) ?? 'null')).toEqual({ version: 3, bindings: CUSTOM, muted: true, volume: 0.4 });
  });

  it.each([
    ['version 1', text(1, CUSTOM), false],
    ['version 2', text(2, CUSTOM, true), true],
  ])('loads a %s text as version 3 and writes nothing until the next change', async (_name, old, muted) => {
    const { store, storage } = memory();
    store.set(SETTINGS_KEY, old);
    expect(await createBrowserPlatform(storage).loadSettings()).toEqual({ version: 3, bindings: CUSTOM, muted, volume: 1 });
    expect(store.get(SETTINGS_KEY)).toBe(old);
  });

  it('loads the defaults from an empty store, and writes nothing', async () => {
    const { store, storage } = memory();
    expect(await createBrowserPlatform(storage).loadSettings()).toEqual(DEFAULTS);
    expect(store.size).toBe(0);
  });

  it('loads the defaults when the stored text is unusable', async () => {
    const { store, storage } = memory();
    store.set(SETTINGS_KEY, text(4, CUSTOM, true, 0.5));
    expect(await createBrowserPlatform(storage).loadSettings()).toEqual(DEFAULTS);
  });

  it('loads the defaults when reading throws', async () => {
    const platform = createBrowserPlatform({
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => undefined,
    });
    expect(await platform.loadSettings()).toEqual(DEFAULTS);
  });

  it('resolves when writing throws, and says so on the console', async () => {
    const warnings: unknown[][] = [];
    const warn = console.warn;
    console.warn = (...args: unknown[]) => void warnings.push(args);
    try {
      const platform = createBrowserPlatform({
        getItem: () => null,
        setItem: () => {
          throw new Error('quota');
        },
      });
      await expect(platform.saveSettings(MUTED)).resolves.toBeUndefined();
    } finally {
      console.warn = warn;
    }
    expect(warnings).toHaveLength(1);
  });

  it('loads the defaults and saves nothing without a storage', async () => {
    const platform = createBrowserPlatform(undefined);
    expect(await platform.loadSettings()).toEqual(DEFAULTS);
    await expect(platform.saveSettings(MUTED)).resolves.toBeUndefined();
  });
});

describe('the platform sound', () => {
  it('does not call the audio factory when the platform is created or the settings load', async () => {
    let made = 0;
    const platform = createBrowserPlatform(memory().storage, () => {
      made += 1;
      throw new Error('no audio here');
    });
    await platform.loadSettings();
    await platform.saveSettings(DEFAULTS);
    platform.sound.setMuted(true);
    platform.sound.setVolume(0.5);
    platform.sound.play(0);
    expect(made).toBe(0);
  });

  it('calls the factory on the first unlock', () => {
    let made = 0;
    const platform = createBrowserPlatform(undefined, () => {
      made += 1;
      throw new Error('no audio here');
    });
    const warn = console.warn;
    console.warn = () => undefined;
    try {
      platform.sound.unlock();
    } finally {
      console.warn = warn;
    }
    expect(made).toBe(1);
  });

  it('is one sound for the life of the platform', () => {
    const platform = createBrowserPlatform(undefined);
    expect(platform.sound).toBe(platform.sound);
  });
});
