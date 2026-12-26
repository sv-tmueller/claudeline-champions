import { describe, expect, it } from 'vitest';
import { ACTIONS, DEFAULT_BINDINGS, type Action, type Bindings } from './bindings';
import { Menu, type MenuHandles } from './menu';
import { PlayerSettings } from './player-settings';
import type { Settings } from './platform';
import { fake, type Fake } from './test-fake';

interface Rig {
  menu: Menu;
  panel: Fake;
  keys: Fake;
  rows: Record<Action, { row: Fake; key: Fake }>;
  mute: Fake;
  /** The slider: `value` is the text of its position, as an input element's is. */
  volume: Fake & { value: string };
  /** The default-zoom slider, as the volume's. */
  zoom: Fake & { value: string };
  calls: string[];
  saved: Settings[];
  settings: PlayerSettings;
}

function rig(stored: Bindings = DEFAULT_BINDINGS, muted = false, storedVolume = 1, storedZoom = 0.4): Rig {
  const panel = fake();
  const keys = fake();
  const rows = Object.fromEntries(ACTIONS.map((action) => [action, { row: fake(), key: fake() }])) as Record<
    Action,
    { row: Fake; key: Fake }
  >;
  const mute = fake();
  const volume = Object.assign(fake(), { value: '' });
  const zoom = Object.assign(fake(), { value: '' });
  const calls: string[] = [];
  const saved: Settings[] = [];
  const settings = new PlayerSettings(
    { version: 4, bindings: stored, muted, volume: storedVolume, zoom: storedZoom },
    {
      saveSettings(written) {
        calls.push('save');
        saved.push(written);
        return Promise.resolve();
      },
      sound: { unlock: () => true, setMuted: (on) => calls.push(`setMuted:${on}`), setVolume: (v) => calls.push(`setVolume:${v}`), play: () => undefined },
    },
  );
  const handles: MenuHandles = { panel, keys, rows, mute, volume, zoom };
  const menu = new Menu(handles, settings, {
    setPaused: (on) => calls.push(`paused:${on}`),
    restart: () => calls.push('restart'),
    releaseInput: () => calls.push('release'),
  });
  return { menu, panel, keys, rows, mute, volume, zoom, calls, saved, settings };
}

/** The last value written to an attribute, or undefined. */
function attribute(element: Fake, name: string): string | undefined {
  const writes = element.log.filter((entry) => entry.startsWith(`${name}=`));
  return writes.at(-1)?.slice(name.length + 1);
}

describe('opening the menu', () => {
  it('toggle opens it paused, with the input released and the main view showing', () => {
    const { menu, panel, calls } = rig();
    expect(menu.isOpen).toBe(false);
    menu.toggle();
    expect(menu.isOpen).toBe(true);
    expect(calls).toEqual(['paused:true', 'release']);
    expect(attribute(panel, 'data-visible')).toBe('true');
    expect(attribute(panel, 'data-view')).toBe('main');
  });

  it('closes on the second toggle, unpauses and releases the input again', () => {
    const { menu, panel, calls } = rig();
    menu.toggle();
    calls.length = 0;
    menu.toggle();
    expect(menu.isOpen).toBe(false);
    expect(calls).toEqual(['release', 'paused:false']);
    expect(attribute(panel, 'data-visible')).toBe('false');
  });

  it('resume closes it the same way, and does nothing while it is closed', () => {
    const { menu, calls } = rig();
    menu.resume();
    expect(calls).toEqual([]);
    menu.toggle();
    calls.length = 0;
    menu.resume();
    expect(menu.isOpen).toBe(false);
    expect(calls).toEqual(['release', 'paused:false']);
  });

  it('reopens on the main view, whatever view it was closed on', () => {
    const { menu, panel } = rig();
    menu.toggle();
    menu.showSelect();
    menu.toggle();
    menu.toggle();
    expect(attribute(panel, 'data-view')).toBe('main');
  });
});

describe('the menu actions', () => {
  it('restart calls restart exactly once and nothing else', () => {
    const { menu, calls } = rig();
    menu.toggle();
    calls.length = 0;
    menu.restart();
    expect(calls).toEqual(['restart']);
    expect(menu.isOpen).toBe(true);
  });

  it('back to select shows the select view and keeps the match paused', () => {
    const { menu, panel, calls } = rig();
    menu.toggle();
    calls.length = 0;
    menu.showSelect();
    expect(attribute(panel, 'data-view')).toBe('select');
    expect(menu.isOpen).toBe(true);
    expect(calls).toEqual([]);
  });

  it('back from a view returns to the main view and stays open and paused', () => {
    const { menu, panel, calls } = rig();
    menu.toggle();
    menu.showKeys();
    calls.length = 0;
    menu.showMain();
    expect(attribute(panel, 'data-view')).toBe('main');
    expect(menu.isOpen).toBe(true);
    expect(calls).toEqual([]);
  });

  it('shows a view only while the menu is open', () => {
    const { menu, panel } = rig();
    menu.showSelect();
    menu.showKeys();
    expect(panel.log).toEqual([]);
  });
});

describe('the kit view', () => {
  it('shows the kit view and keeps the match paused', () => {
    const { menu, panel, calls } = rig();
    menu.toggle();
    calls.length = 0;
    menu.showKit();
    expect(menu.view).toBe('kit');
    expect(attribute(panel, 'data-view')).toBe('kit');
    expect(menu.isOpen).toBe(true);
    expect(calls).toEqual([]);
  });

  it('shows it only while the menu is open', () => {
    const { menu, panel } = rig();
    menu.showKit();
    expect(menu.view).toBe('main');
    expect(panel.log).toEqual([]);
  });

  it('goes back to the main view on Escape and stays open and paused, and the next Escape closes', () => {
    const { menu, panel, calls } = rig();
    menu.toggle();
    menu.showKit();
    calls.length = 0;
    expect(menu.onKeyDown('Escape', false)).toBe(true);
    expect(menu.view).toBe('main');
    expect(attribute(panel, 'data-view')).toBe('main');
    expect(menu.isOpen).toBe(true);
    expect(calls).toEqual([]);
    expect(menu.onKeyDown('Escape', false)).toBe(true);
    expect(menu.isOpen).toBe(false);
  });

  it('ignores a repeated Escape in the kit view', () => {
    const { menu } = rig();
    menu.toggle();
    menu.showKit();
    expect(menu.onKeyDown('Escape', true)).toBe(false);
    expect(menu.view).toBe('kit');
  });

  it('reopens on the main view when the menu was closed from the kit view', () => {
    const { menu, panel } = rig();
    menu.toggle();
    menu.showKit();
    menu.resume();
    menu.toggle();
    expect(attribute(panel, 'data-view')).toBe('main');
  });
});

describe('the keyboard', () => {
  it('opens and closes on Escape and ignores a repeat', () => {
    const { menu } = rig();
    expect(menu.onKeyDown('Escape', false)).toBe(true);
    expect(menu.isOpen).toBe(true);
    expect(menu.onKeyDown('Escape', true)).toBe(false);
    expect(menu.isOpen).toBe(true);
    expect(menu.onKeyDown('Escape', false)).toBe(true);
    expect(menu.isOpen).toBe(false);
  });

  it('leaves every other key alone while no capture runs', () => {
    const { menu, saved } = rig();
    expect(menu.onKeyDown('KeyW', false)).toBe(false);
    menu.toggle();
    expect(menu.onKeyDown('KeyW', false)).toBe(false);
    expect(saved).toEqual([]);
  });

  it('gives a key to the capture, and Escape cancels it without closing the menu', () => {
    const { menu, settings } = rig();
    menu.toggle();
    menu.showKeys();
    menu.startCapture('right');
    expect(menu.onKeyDown('KeyL', false)).toBe(true);
    expect(settings.bindings.right).toBe('KeyL');
    menu.startCapture('up');
    expect(menu.onKeyDown('Escape', false)).toBe(true);
    expect(menu.capturing).toBeUndefined();
    expect(menu.isOpen).toBe(true);
  });

  it('ignores a repeated keydown during a capture', () => {
    const { menu, saved } = rig();
    menu.toggle();
    menu.showKeys();
    menu.startCapture('right');
    expect(menu.onKeyDown('KeyL', true)).toBe(true);
    expect(menu.capturing).toBe('right');
    expect(saved).toEqual([]);
  });
});


describe('the settings in the menu', () => {
  it('writes the mute and the sliders from the stored values when it is built, and calls nothing', () => {
    const { mute, volume, zoom, calls } = rig(DEFAULT_BINDINGS, true, 0.5, 0.75);
    expect([attribute(mute, 'data-muted'), mute.textContent, volume.value, zoom.value]).toEqual(['true', 'Sound: off', '0.5', '0.75']);
    expect(calls).toEqual([]);
  });

  it('shows the keys of the settings, and writes a row only when its text changes', () => {
    const { menu, rows } = rig({ ...DEFAULT_BINDINGS, right: 'KeyL' });
    menu.toggle();
    menu.showKeys();
    expect(ACTIONS.map((action) => rows[action].key.textContent)).toEqual(['W', 'A', 'S', 'L', 'Space', 'Q', 'E', 'R', 'F', 'C', '=', '-', 'V']);
    menu.showMain();
    menu.showKeys();
    for (const action of ACTIONS) expect(rows[action].key.log, action).toHaveLength(1);
    menu.startCapture('right');
    menu.capture('KeyD');
    expect(rows.right.key.log).toHaveLength(2);
    expect(rows.up.key.log).toHaveLength(1);
  });

  it('marks the row that waits for a key, shows why a key is refused and clears both', () => {
    const { menu, keys, rows } = rig();
    menu.toggle();
    menu.showKeys();
    menu.startCapture('up');
    expect([attribute(keys, 'data-capturing'), attribute(rows.up.row, 'data-capturing')]).toEqual(['up', 'true']);
    menu.capture('KeyD');
    expect(attribute(keys, 'data-error')).toBe('duplicate');
    menu.capture('KeyI');
    expect([attribute(keys, 'data-capturing'), attribute(rows.up.row, 'data-capturing'), attribute(keys, 'data-error')]).toEqual(['none', 'false', 'none']);
  });

  it('ends a capture and saves a slider that moved when the menu closes', () => {
    const { menu, saved } = rig();
    menu.toggle();
    menu.setVolume(0.2);
    menu.showKeys();
    menu.startCapture('F');
    menu.toggle();
    expect(menu.capturing).toBeUndefined();
    expect(saved.map((written) => written.volume)).toEqual([0.2]);
  });

  it('changes nothing while it is closed', () => {
    const { menu, calls, saved } = rig();
    menu.startCapture('F');
    menu.toggleMute();
    menu.setVolume(0.5);
    menu.setZoom(0.5);
    expect(menu.capturing).toBeUndefined();
    expect(calls).toEqual([]);
    expect(saved).toEqual([]);
  });
});
