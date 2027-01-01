import { describe, expect, it } from 'vitest';
import { ACTIONS, DEFAULT_BINDINGS, UNBOUND, type Bindings } from './bindings';
import { START_ZOOM } from './camera';
import { SETTINGS_KEY, createBrowserPlatform, readSettings, type Settings } from './platform';

const CUSTOM: Bindings = { ...DEFAULT_BINDINGS, right: 'KeyL', Q: 'KeyT' };
// What a version 1, 2 or 3 text stored: the ten actions before the zoom keys and the preview key.
const FILLED = ['zoomIn', 'zoomOut', 'preview'];
const CUSTOM_TEN: Record<string, string> = Object.fromEntries(Object.entries(CUSTOM).filter(([action]) => !FILLED.includes(action)));
// What such a text reads as: the zoom keys and the preview key gained, nothing else changed.
const WITH_ZOOM_KEYS = { ...CUSTOM_TEN, zoomIn: 'Equal', zoomOut: 'Minus', preview: 'KeyV' } as Bindings;
// What a version 4 text stored before the preview key existed: the twelve actions.
const CUSTOM_TWELVE: Record<string, string> = Object.fromEntries(Object.entries(CUSTOM).filter(([action]) => action !== 'preview'));
const DEFAULTS: Settings = { version: 6, bindings: DEFAULT_BINDINGS, muted: false, volume: 1, zoom: START_ZOOM };
const MUTED: Settings = { version: 6, bindings: CUSTOM, muted: true, volume: 0.4, zoom: 0.7 };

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
 * A stored text. `muted`, `volume` and `zoom` are left out of the text when they are undefined, as
 * a version 1 text has no `muted`, a version 1 or 2 text has no `volume` and a version 1, 2 or 3
 * text has no `zoom`.
 */
function text(version: unknown, bindings: unknown, muted?: unknown, volume?: unknown, zoom?: unknown): string {
  return JSON.stringify({ version, bindings, muted, volume, zoom });
}

describe('readSettings', () => {
  it('reads what the platform writes, whole', () => {
    expect(readSettings(text(6, CUSTOM, false, 1, START_ZOOM))).toEqual({ ...DEFAULTS, bindings: CUSTOM });
    expect(readSettings(text(6, CUSTOM, true, 0.4, 0.7))).toEqual(MUTED);
  });

  // A zoom saved in a version 4 text was meant for the smaller arenas, so it is multiplied by 0.6, once, except 1,
  // which stays "the whole arena", and exactly 0.4, the default then, which reads as the default now. 0.401 rounds
  // to the default of version 5 and is not one a browser stored as a default, so it stays there.
  it.each([
    [0.4, 0.12],
    [0.401, 0.24],
    [0.39, 0.23],
    [0.24, 0.14],
    [0.7, 0.42],
    [0, 0],
    [1, 1],
    [0.25, 0.15],
  ])('reads the zoom %j of a version 4 text as %j, keeping its keys, its mute and its volume', (stored, read) => {
    expect(readSettings(text(4, CUSTOM, true, 0.4, stored))).toEqual({ ...MUTED, zoom: read });
  });

  it('reads a version 4 text the same way every time until something is saved, and writes nothing', async () => {
    const { store, storage } = memory();
    const old = text(4, CUSTOM, true, 0.4, 0.7);
    store.set(SETTINGS_KEY, old);
    const platform = createBrowserPlatform(storage);
    const first = await platform.loadSettings();
    expect(first.zoom).toBe(0.42);
    expect(await platform.loadSettings()).toEqual(first);
    expect(store.get(SETTINGS_KEY)).toBe(old);
    // Saved, it is a version 6 text, which reads as it is.
    await platform.saveSettings(first);
    expect(await platform.loadSettings()).toEqual(first);
  });

  // The hard constraint of #339 and #344: what a player stored before the volume and the zoom existed survives the migration.
  it('migrates a version 1 text, keeping its bindings, reading sound as on, the volume as 1 and the zoom as the default', () => {
    expect(readSettings(text(1, CUSTOM_TEN))).toEqual({ version: 6, bindings: WITH_ZOOM_KEYS, muted: false, volume: 1, zoom: START_ZOOM });
  });

  it.each([true, false])('migrates a version 2 text, keeping its bindings and its mute %j, with the volume 1 and the default zoom', (muted) => {
    expect(readSettings(text(2, CUSTOM_TEN, muted))).toEqual({ version: 6, bindings: WITH_ZOOM_KEYS, muted, volume: 1, zoom: START_ZOOM });
  });

  it.each([
    [true, 0.4],
    [false, 0],
    [true, 1],
  ])('migrates a version 3 text, keeping its bindings, its mute %j and its volume %j, with the default zoom', (muted, volume) => {
    expect(readSettings(text(3, CUSTOM_TEN, muted, volume))).toEqual({ version: 6, bindings: WITH_ZOOM_KEYS, muted, volume, zoom: START_ZOOM });
  });

  it('gives a version 1, 2 and 3 text the same bindings, mute and volume they stored', () => {
    const one = readSettings(text(1, CUSTOM_TEN));
    const two = readSettings(text(2, CUSTOM_TEN, true));
    const three = readSettings(text(3, CUSTOM_TEN, true, 0.3));
    for (const read of [one, two, three]) {
      expect(read.bindings).toEqual(WITH_ZOOM_KEYS);
      expect(read.zoom).toBe(START_ZOOM);
    }
    expect([one.muted, two.muted, three.muted]).toEqual([false, true, true]);
    expect([one.volume, two.volume, three.volume]).toEqual([1, 1, 0.3]);
  });

  it('reads the defaults, whole, for a version 1, 2 or 3 text whose stored bindings bind = or - to another action', () => {
    expect(readSettings(text(1, { ...CUSTOM_TEN, up: 'Equal' }))).toEqual(DEFAULTS);
    expect(readSettings(text(2, { ...CUSTOM_TEN, Q: 'Minus' }, true))).toEqual(DEFAULTS);
    expect(readSettings(text(3, { ...CUSTOM_TEN, F: 'Equal' }, true, 0.5))).toEqual(DEFAULTS);
  });

  // The hard constraint of #436, the fill rule of the owner's sign-off: one test per branch.
  describe('a version 4 text saved before the preview key existed', () => {
    it('keeps every binding, the mute, the volume and the zoom, and gains V for the preview key when V is free', () => {
      expect(readSettings(text(4, CUSTOM_TWELVE, true, 0.4, 0.7))).toEqual({ ...MUTED, zoom: 0.42, bindings: { ...CUSTOM, preview: 'KeyV' } });
    });

    it('keeps every binding and the rest, and starts the preview key unbound, when V is bound to another action', () => {
      const bound = { ...CUSTOM_TWELVE, selfCast: 'KeyV' };
      expect(readSettings(text(4, bound, true, 0.4, 0.7))).toEqual({ ...MUTED, zoom: 0.42, bindings: { ...CUSTOM, selfCast: 'KeyV', preview: UNBOUND } });
    });

    it('reads the preview key it stored as it is, even where V is free or taken', () => {
      expect(readSettings(text(4, { ...CUSTOM, preview: 'KeyB' }, true, 0.4, 0.7))).toEqual({ ...MUTED, zoom: 0.42, bindings: { ...CUSTOM, preview: 'KeyB' } });
      expect(readSettings(text(4, { ...CUSTOM, up: 'KeyV', preview: UNBOUND }, true, 0.4, 0.7))).toEqual({
        ...MUTED,
        zoom: 0.42,
        bindings: { ...CUSTOM, up: 'KeyV', preview: UNBOUND },
      });
    });

    it('reads the defaults, whole, when the stored preview key is a code another action holds', () => {
      expect(readSettings(text(4, { ...CUSTOM, preview: 'KeyW' }, true, 0.4, 0.7))).toEqual(DEFAULTS);
    });
  });

  it('reads the volume of a version 2 text as 1, even when the text carries one', () => {
    expect(readSettings(text(2, CUSTOM_TEN, true, 0.3)).volume).toBe(1);
  });

  it('reads the zoom of a version 1, 2 or 3 text as the default, even when the text carries one', () => {
    expect(readSettings(text(1, CUSTOM_TEN, undefined, undefined, 0.9)).zoom).toBe(START_ZOOM);
    expect(readSettings(text(2, CUSTOM_TEN, true, 0.3, 0.9)).zoom).toBe(START_ZOOM);
    expect(readSettings(text(3, CUSTOM_TEN, true, 0.3, 0.9)).zoom).toBe(START_ZOOM);
    expect(readSettings(text(3, CUSTOM_TEN, true, 0.3, 'wide')).zoom).toBe(START_ZOOM);
  });

  it.each([0, 0.25, 1])('reads the volume %j of a version 5 or 6 text', (volume) => {
    expect(readSettings(text(5, CUSTOM, false, volume, 0.5)).volume).toBe(volume);
    expect(readSettings(text(6, CUSTOM, false, volume, 0.5)).volume).toBe(volume);
  });

  // 0.24 was the default of version 5, so a browser that stored it gets the new one (#552).
  it.each([
    [0.24, 0.12],
    [0, 0],
    [0.12, 0.12],
    [0.23, 0.23],
    [0.241, 0.241],
    [0.25, 0.25],
    [0.4, 0.4],
    [1, 1],
  ])('reads the zoom %j of a version 5 text as %j, keeping its keys, its mute and its volume', (stored, read) => {
    expect(readSettings(text(5, CUSTOM, true, 0.4, stored))).toEqual({ ...MUTED, zoom: read });
  });

  it.each([0, 0.12, 0.24, 0.4, 1])('reads the zoom %j of a version 6 text as it is', (zoom) => {
    expect(readSettings(text(6, CUSTOM, true, 0.4, zoom))).toEqual({ ...MUTED, zoom });
  });

  it('reads the old default of a version 5 text without writing, and keeps 0.24 when the player sets it after that', async () => {
    const { store, storage } = memory();
    const old = text(5, CUSTOM, true, 0.4, 0.24);
    store.set(SETTINGS_KEY, old);
    const platform = createBrowserPlatform(storage);
    const read = await platform.loadSettings();
    expect(read.zoom).toBe(0.12);
    expect(store.get(SETTINGS_KEY)).toBe(old);
    await platform.saveSettings({ ...read, zoom: 0.24 });
    expect((await platform.loadSettings()).zoom).toBe(0.24);
  });

  it.each([undefined, '0.5', '1', true, null, [], [0.5], {}, -0.01, 1.01, 2, -1])(
    'reads the defaults, whole, for a version 4, 5 or 6 text with the volume %j',
    (volume) => {
      expect(readSettings(text(4, CUSTOM, true, volume, 0.5))).toEqual(DEFAULTS);
      expect(readSettings(text(5, CUSTOM, true, volume, 0.5))).toEqual(DEFAULTS);
      expect(readSettings(text(6, CUSTOM, true, volume, 0.5))).toEqual(DEFAULTS);
    },
  );

  it.each([undefined, '0.5', '1', true, null, [], [0.5], {}, -0.01, 1.01, 2, -1])(
    'reads the defaults, whole, for a version 4, 5 or 6 text with the zoom %j',
    (zoom) => {
      expect(readSettings(text(4, CUSTOM, true, 0.5, zoom))).toEqual(DEFAULTS);
      expect(readSettings(text(5, CUSTOM, true, 0.5, zoom))).toEqual(DEFAULTS);
      expect(readSettings(text(6, CUSTOM, true, 0.5, zoom))).toEqual(DEFAULTS);
    },
  );

  // JSON has no NaN or Infinity, but a number literal that overflows parses to Infinity.
  it.each(['1e999', '-1e999'])('reads the defaults, whole, for a version 4 text with the volume or the zoom literal %s', (literal) => {
    const bindings = JSON.stringify(CUSTOM);
    expect(readSettings(`{"version":4,"muted":true,"volume":${literal},"zoom":0.5,"bindings":${bindings}}`)).toEqual(DEFAULTS);
    expect(readSettings(`{"version":4,"muted":true,"volume":0.5,"zoom":${literal},"bindings":${bindings}}`)).toEqual(DEFAULTS);
    expect(readSettings(`{"version":6,"muted":true,"volume":0.5,"zoom":${literal},"bindings":${bindings}}`)).toEqual(DEFAULTS);
    expect(readSettings(`{"version":5,"muted":true,"volume":0.5,"zoom":${literal},"bindings":${bindings}}`)).toEqual(DEFAULTS);
  });

  it('reads the defaults, whole, for a version 3 text with a volume that is not a number from 0 to 1', () => {
    for (const volume of [undefined, '0.5', null, -0.01, 1.01]) {
      expect(readSettings(text(3, CUSTOM_TEN, true, volume)), String(volume)).toEqual(DEFAULTS);
    }
    expect(readSettings(`{"version":3,"muted":true,"volume":1e999,"bindings":${JSON.stringify(CUSTOM_TEN)}}`)).toEqual(DEFAULTS);
  });

  it.each([undefined, 'true', 1, null])('reads the defaults for a version 3 or 4 text with muted %j', (muted) => {
    expect(readSettings(text(3, CUSTOM_TEN, muted, 0.5))).toEqual(DEFAULTS);
    expect(readSettings(text(4, CUSTOM, muted, 0.5, 0.5))).toEqual(DEFAULTS);
  });

  it('reads the defaults for a version 1 text with unusable bindings', () => {
    expect(readSettings(text(1, { ...CUSTOM_TEN, up: 'KeyL' }))).toEqual(DEFAULTS);
  });

  it.each([undefined, 'true', 'false', 1, 0, null, [], {}])('reads the defaults, not the bindings, for a version 2 text with muted %j', (muted) => {
    expect(readSettings(text(2, CUSTOM_TEN, muted))).toEqual(DEFAULTS);
  });

  it('reads the defaults when nothing is stored', () => {
    expect(readSettings(null)).toEqual(DEFAULTS);
  });

  it.each(['', '{', 'not json', 'null', '7', '"text"', '[]', '[1]'])('reads the defaults for the text %j', (bad) => {
    expect(readSettings(bad)).toEqual(DEFAULTS);
  });

  it.each([0, 7, '1', '2', '3', '4', '5', '6', null, true, 1.5])('reads the defaults for the version %j', (version) => {
    expect(readSettings(text(version, CUSTOM, true, 0.5, 0.5))).toEqual(DEFAULTS);
  });

  it('reads the defaults when the version is missing', () => {
    expect(readSettings(JSON.stringify({ bindings: CUSTOM, muted: true, volume: 0.5, zoom: 0.5 }))).toEqual(DEFAULTS);
  });

  // The ten actions before the zoom keys are required; the two zoom keys and the preview key are filled when a text lacks them.
  it.each(ACTIONS.filter((action) => !FILLED.includes(action)))('reads the defaults, not a merge, when %s is missing', (action) => {
    const rest: Record<string, string> = { ...CUSTOM };
    delete rest[action];
    expect(readSettings(text(4, rest, true, 0.5, 0.5))).toEqual(DEFAULTS);
    expect(readSettings(text(3, rest, true, 0.5))).toEqual(DEFAULTS);
    expect(readSettings(text(2, rest, true))).toEqual(DEFAULTS);
    expect(readSettings(text(1, rest))).toEqual(DEFAULTS);
  });

  // Settings saved before #162 hold nine actions. They load as the defaults whole, the mute
  // resets to false too, and there is no version bump for that (client.md, Platform).
  it('reads the defaults, with the mute reset, for a set saved before the self-cast key existed', () => {
    const nine = { up: 'KeyI', left: 'KeyJ', down: 'KeyK', right: 'KeyL', SPACE: 'Space', Q: 'KeyT', E: 'KeyE', R: 'KeyR', F: 'KeyF' };
    expect(readSettings(text(3, nine, true, 0.5))).toEqual(DEFAULTS);
    expect(readSettings(text(2, nine, true))).toEqual(DEFAULTS);
    expect(readSettings(text(1, nine))).toEqual(DEFAULTS);
    expect(DEFAULTS.version).toBe(6);
  });

  it('reads the defaults when the bindings are not an object', () => {
    for (const bad of [null, 'KeyW', 7, [], ['KeyW']]) expect(readSettings(text(4, bad, true, 0.5, 0.5)), JSON.stringify(bad)).toEqual(DEFAULTS);
    expect(readSettings(JSON.stringify({ version: 4, muted: true, volume: 0.5, zoom: 0.5 }))).toEqual(DEFAULTS);
    expect(readSettings(JSON.stringify({ version: 3, muted: true, volume: 0.5 }))).toEqual(DEFAULTS);
    expect(readSettings(JSON.stringify({ version: 2, muted: true }))).toEqual(DEFAULTS);
    expect(readSettings(JSON.stringify({ version: 1 }))).toEqual(DEFAULTS);
  });

  it('reads the defaults when two actions share a code', () => {
    expect(readSettings(text(4, { ...CUSTOM, up: 'KeyL' }, true, 0.5, 0.5))).toEqual(DEFAULTS);
    expect(readSettings(text(4, { ...CUSTOM, zoomOut: 'KeyW' }, true, 0.5, 0.5))).toEqual(DEFAULTS);
  });

  it.each(['', 'Escape', 'Tab', 'F3', 'F4', 'ShiftLeft', 'ControlLeft', 'AltRight', 'MetaLeft'])(
    'reads the defaults when an action holds the reserved %j',
    (code) => {
      expect(readSettings(text(4, { ...CUSTOM, F: code }, true, 0.5, 0.5))).toEqual(DEFAULTS);
      expect(readSettings(text(4, { ...CUSTOM, zoomIn: code }, true, 0.5, 0.5))).toEqual(DEFAULTS);
    },
  );

  it('reads the defaults when a code is not a string', () => {
    for (const bad of [7, null, true, ['KeyW'], { code: 'KeyW' }]) {
      expect(readSettings(text(4, { ...CUSTOM, E: bad }, true, 0.5, 0.5)), JSON.stringify(bad)).toEqual(DEFAULTS);
    }
  });

  it('reads no inherited key as an action, as muted, as the volume or as the zoom', () => {
    // JSON.parse makes "__proto__" an own property, so the fields are inherited, not stored.
    const inherited = `{"version":4,"muted":true,"volume":0.5,"zoom":0.5,"bindings":{"__proto__":${JSON.stringify(CUSTOM)}}}`;
    expect(readSettings(inherited)).toEqual(DEFAULTS);
    const outer = `{"__proto__":{"version":4,"muted":true,"volume":0.5,"zoom":0.5,"bindings":${JSON.stringify(CUSTOM)}}}`;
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

  it('saves under the settings key, as JSON carrying schema version 6, the bindings, muted, the volume and the zoom', async () => {
    const { store, storage } = memory();
    await createBrowserPlatform(storage).saveSettings(MUTED);
    expect([...store.keys()]).toEqual([SETTINGS_KEY]);
    expect(SETTINGS_KEY).toBe('claudeline-champions.settings');
    expect(JSON.parse(store.get(SETTINGS_KEY) ?? 'null')).toEqual({ version: 6, bindings: CUSTOM, muted: true, volume: 0.4, zoom: 0.7 });
  });

  it.each([
    ['version 1', text(1, CUSTOM_TEN), false, 1],
    ['version 2', text(2, CUSTOM_TEN, true), true, 1],
    ['version 3', text(3, CUSTOM_TEN, true, 0.6), true, 0.6],
  ])('loads a %s text as version 6 and writes nothing until the next change', async (_name, old, muted, volume) => {
    const { store, storage } = memory();
    store.set(SETTINGS_KEY, old);
    expect(await createBrowserPlatform(storage).loadSettings()).toEqual({ version: 6, bindings: WITH_ZOOM_KEYS, muted, volume, zoom: START_ZOOM });
    expect(store.get(SETTINGS_KEY)).toBe(old);
  });

  it('loads the defaults from an empty store, and writes nothing', async () => {
    const { store, storage } = memory();
    expect(await createBrowserPlatform(storage).loadSettings()).toEqual(DEFAULTS);
    expect(store.size).toBe(0);
  });

  it('loads the defaults when the stored text is unusable', async () => {
    const { store, storage } = memory();
    store.set(SETTINGS_KEY, text(7, CUSTOM, true, 0.5, 0.5));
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
