import { describe, expect, it } from 'vitest';
import { ACTIONS, DEFAULT_BINDINGS, UNBOUND, type Action, type Bindings } from './bindings';
import { createInputCore } from './input';
import { Menu, type MenuHandles } from './menu';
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
  /** Each `bindingsChanged` call: what it was given, and what the input core held when it was called. */
  changed: { given: Bindings; held: Bindings }[];
  input: ReturnType<typeof createInputCore>;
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
  const changed: Rig['changed'] = [];
  const input = createInputCore();
  input.setBindings(stored);
  const handles: MenuHandles = { panel, keys, rows, mute, volume, zoom };
  const menu = new Menu(
    handles,
    input,
    {
      saveSettings(settings) {
        calls.push('save');
        saved.push(settings);
        return Promise.resolve();
      },
      sound: { unlock: () => true, setMuted: (on) => calls.push(`setMuted:${on}`), setVolume: (v) => calls.push(`setVolume:${v}`), play: () => undefined },
    },
    {
      setPaused: (on) => calls.push(`paused:${on}`),
      restart: () => calls.push('restart'),
      releaseInput: () => calls.push('release'),
      bindingsChanged: (bindings) => changed.push({ given: bindings, held: input.bindings }),
    },
    muted,
    storedVolume,
    storedZoom,
  );
  return { menu, panel, keys, rows, mute, volume, zoom, calls, saved, changed, input };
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

describe('the keys view', () => {
  it('shows the bindings of the input core, not the stored ones', () => {
    const { menu, rows, input } = rig();
    input.setBindings({ ...DEFAULT_BINDINGS, right: 'KeyL' });
    menu.toggle();
    menu.showKeys();
    expect(rows.right.key.textContent).toBe('L');
    expect(rows.up.key.textContent).toBe('W');
    expect(rows.SPACE.key.textContent).toBe('Space');
    expect(ACTIONS.map((action) => rows[action].key.textContent)).toEqual(['W', 'A', 'S', 'L', 'Space', 'Q', 'E', 'R', 'F', 'C', '=', '-', 'V']);
  });

  it('writes a row only when its text changes', () => {
    const { menu, rows, input } = rig();
    menu.toggle();
    menu.showKeys();
    for (const action of ACTIONS) expect(rows[action].key.log, action).toHaveLength(1);
    menu.showMain();
    menu.showKeys();
    for (const action of ACTIONS) expect(rows[action].key.log, action).toHaveLength(1);
    input.setBindings({ ...DEFAULT_BINDINGS, right: 'KeyL' });
    menu.showMain();
    menu.showKeys();
    expect(rows.right.key.log).toHaveLength(2);
    expect(rows.up.key.log).toHaveLength(1);
  });

  it('applies a captured key, saves once and writes the row', () => {
    const { menu, rows, keys, input, saved } = rig();
    menu.toggle();
    menu.showKeys();
    menu.startCapture('right');
    expect(menu.capturing).toBe('right');
    expect(attribute(keys, 'data-capturing')).toBe('right');
    expect(attribute(rows.right.row, 'data-capturing')).toBe('true');
    menu.capture('KeyL');
    expect(input.bindings).toEqual({ ...DEFAULT_BINDINGS, right: 'KeyL' });
    expect(saved).toEqual([{ version: 5, bindings: { ...DEFAULT_BINDINGS, right: 'KeyL' }, muted: false, volume: 1, zoom: 0.4 }]);
    expect(rows.right.key.textContent).toBe('L');
    expect(menu.capturing).toBeUndefined();
    expect(attribute(keys, 'data-capturing')).toBe('none');
    expect(attribute(rows.right.row, 'data-capturing')).toBe('false');
    expect(attribute(keys, 'data-error')).toBe('none');
  });

  it('refuses a duplicate key: the error shows, nothing is saved or changed', () => {
    const { menu, rows, keys, input, saved } = rig();
    menu.toggle();
    menu.showKeys();
    menu.startCapture('up');
    menu.capture('KeyD');
    expect(attribute(keys, 'data-error')).toBe('duplicate');
    expect(input.bindings).toEqual(DEFAULT_BINDINGS);
    expect(saved).toEqual([]);
    expect(rows.up.key.textContent).toBe('W');
    expect(menu.capturing).toBe('up');
  });

  it('refuses a reserved key the same way', () => {
    const { menu, keys, input, saved } = rig();
    menu.toggle();
    menu.showKeys();
    menu.startCapture('Q');
    menu.capture('Tab');
    expect(attribute(keys, 'data-error')).toBe('reserved');
    expect(input.bindings).toEqual(DEFAULT_BINDINGS);
    expect(saved).toEqual([]);
  });

  it('takes a valid key after an error and clears the error', () => {
    const { menu, keys, saved } = rig();
    menu.toggle();
    menu.showKeys();
    menu.startCapture('up');
    menu.capture('KeyD');
    menu.capture('KeyI');
    expect(attribute(keys, 'data-error')).toBe('none');
    expect(saved).toHaveLength(1);
  });

  it('cancels the capture on Escape and keeps the menu open', () => {
    const { menu, keys, input, saved, calls } = rig();
    menu.toggle();
    menu.showKeys();
    menu.startCapture('right');
    calls.length = 0;
    menu.capture('Escape');
    expect(menu.capturing).toBeUndefined();
    expect(attribute(keys, 'data-capturing')).toBe('none');
    expect(menu.isOpen).toBe(true);
    expect(calls).toEqual([]);
    expect(saved).toEqual([]);
    expect(input.bindings).toEqual(DEFAULT_BINDINGS);
  });

  it('reset restores the defaults and saves them', () => {
    const { menu, rows, input, saved } = rig({ ...DEFAULT_BINDINGS, right: 'KeyL' });
    menu.toggle();
    menu.showKeys();
    expect(rows.right.key.textContent).toBe('L');
    menu.resetBindings();
    expect(input.bindings).toEqual(DEFAULT_BINDINGS);
    expect(saved).toEqual([{ version: 5, bindings: DEFAULT_BINDINGS, muted: false, volume: 1, zoom: 0.4 }]);
    expect(rows.right.key.textContent).toBe('D');
  });

  it('tells the page the new bindings once, after the input core holds them', () => {
    const { menu, changed } = rig();
    menu.toggle();
    menu.showKeys();
    menu.startCapture('Q');
    menu.capture('KeyZ');
    const expected = { ...DEFAULT_BINDINGS, Q: 'KeyZ' };
    expect(changed).toEqual([{ given: expected, held: expected }]);
  });

  it('does not tell the page of a refused key, an Escape or a capture that never started', () => {
    const { menu, changed } = rig();
    menu.toggle();
    menu.showKeys();
    menu.startCapture('Q');
    menu.capture('KeyW');
    menu.capture('Tab');
    menu.capture('Escape');
    menu.capture('KeyZ');
    expect(changed).toEqual([]);
  });

  it('tells the page the defaults when the keys are reset, after the input core holds them', () => {
    const { menu, changed } = rig({ ...DEFAULT_BINDINGS, Q: 'KeyZ' });
    menu.toggle();
    menu.showKeys();
    menu.resetBindings();
    expect(changed).toEqual([{ given: DEFAULT_BINDINGS, held: DEFAULT_BINDINGS }]);
  });

  it('keeps the stored mute in the settings a rebind and a reset save', () => {
    const { menu, saved } = rig(DEFAULT_BINDINGS, true);
    menu.toggle();
    menu.showKeys();
    menu.startCapture('right');
    menu.capture('KeyL');
    menu.resetBindings();
    expect(saved).toEqual([
      { version: 5, bindings: { ...DEFAULT_BINDINGS, right: 'KeyL' }, muted: true, volume: 1, zoom: 0.4 },
      { version: 5, bindings: DEFAULT_BINDINGS, muted: true, volume: 1, zoom: 0.4 },
    ]);
  });

  it('ends a capture when the menu closes', () => {
    const { menu } = rig();
    menu.toggle();
    menu.showKeys();
    menu.startCapture('F');
    menu.toggle();
    expect(menu.capturing).toBeUndefined();
  });

  it('does not start a capture while the menu is closed', () => {
    const { menu } = rig();
    menu.startCapture('F');
    expect(menu.capturing).toBeUndefined();
  });
});

describe('the mute toggle', () => {
  it('writes the button from the stored mute when the menu is built, and calls nothing', () => {
    const on = rig();
    expect(attribute(on.mute, 'data-muted')).toBe('false');
    expect(on.mute.textContent).toBe('Sound: on');
    expect(on.calls).toEqual([]);
    const off = rig(DEFAULT_BINDINGS, true);
    expect(attribute(off.mute, 'data-muted')).toBe('true');
    expect(off.mute.textContent).toBe('Sound: off');
    expect(off.calls).toEqual([]);
  });

  it('flips the mute, tells the sound, writes the button and saves once with the current bindings', () => {
    const { menu, mute, calls, saved, input } = rig({ ...DEFAULT_BINDINGS, right: 'KeyL' });
    menu.toggle();
    calls.length = 0;
    menu.toggleMute();
    expect(calls).toEqual(['setMuted:true', 'save']);
    expect(saved).toEqual([{ version: 5, bindings: { ...DEFAULT_BINDINGS, right: 'KeyL' }, muted: true, volume: 1, zoom: 0.4 }]);
    expect(input.bindings.right).toBe('KeyL');
    expect(attribute(mute, 'data-muted')).toBe('true');
    expect(mute.textContent).toBe('Sound: off');
  });

  it('flips back on the second toggle', () => {
    const { menu, mute, calls, saved } = rig();
    menu.toggle();
    menu.toggleMute();
    calls.length = 0;
    menu.toggleMute();
    expect(calls).toEqual(['setMuted:false', 'save']);
    expect(saved.at(-1)).toEqual({ version: 5, bindings: DEFAULT_BINDINGS, muted: false, volume: 1, zoom: 0.4 });
    expect(attribute(mute, 'data-muted')).toBe('false');
    expect(mute.textContent).toBe('Sound: on');
  });

  it('keeps the new mute in the settings a rebind and a reset save afterwards', () => {
    const { menu, saved } = rig();
    menu.toggle();
    menu.toggleMute();
    menu.showKeys();
    menu.startCapture('right');
    menu.capture('KeyL');
    menu.resetBindings();
    expect(saved.map((settings) => settings.muted)).toEqual([true, true, true]);
  });

  it('does nothing while the menu is closed', () => {
    const { menu, mute, calls, saved } = rig();
    const writes = mute.log.length;
    menu.toggleMute();
    expect(calls).toEqual([]);
    expect(saved).toEqual([]);
    expect(mute.log).toHaveLength(writes);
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
    const { menu, input } = rig();
    menu.toggle();
    menu.showKeys();
    menu.startCapture('right');
    expect(menu.onKeyDown('KeyL', false)).toBe(true);
    expect(input.bindings.right).toBe('KeyL');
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

describe('the volume slider', () => {
  it('writes the slider from the stored volume when the menu is built, and calls nothing', () => {
    const half = rig(DEFAULT_BINDINGS, false, 0.5);
    expect(half.volume.value).toBe('0.5');
    expect(half.calls).toEqual([]);
    expect(half.saved).toEqual([]);
    expect(rig().volume.value).toBe('1');
  });

  it('tells the sound at once while the slider moves, and saves nothing until it is released', () => {
    const { menu, calls, saved } = rig();
    menu.toggle();
    calls.length = 0;
    menu.setVolume(0.8);
    menu.setVolume(0.6);
    menu.setVolume(0.4);
    expect(calls).toEqual(['setVolume:0.8', 'setVolume:0.6', 'setVolume:0.4']);
    expect(saved).toEqual([]);
  });

  it('saves once on release, with the bindings, the mute and the volume', () => {
    const { menu, saved, calls } = rig({ ...DEFAULT_BINDINGS, right: 'KeyL' }, true);
    menu.toggle();
    menu.setVolume(0.8);
    menu.setVolume(0.3);
    calls.length = 0;
    menu.commitVolume();
    expect(calls).toEqual(['save']);
    expect(saved).toEqual([{ version: 5, bindings: { ...DEFAULT_BINDINGS, right: 'KeyL' }, muted: true, volume: 0.3, zoom: 0.4 }]);
  });

  it('saves nothing on a release that changed nothing', () => {
    const { menu, saved } = rig();
    menu.toggle();
    menu.commitVolume();
    menu.setVolume(0.5);
    menu.commitVolume();
    menu.commitVolume();
    expect(saved).toHaveLength(1);
  });

  it('saves a volume still unsaved when the menu closes', () => {
    const { menu, saved } = rig();
    menu.toggle();
    menu.setVolume(0.2);
    menu.toggle();
    expect(saved).toEqual([{ version: 5, bindings: DEFAULT_BINDINGS, muted: false, volume: 0.2, zoom: 0.4 }]);
  });

  it('keeps the stored volume in the settings a rebind, a reset and a mute save', () => {
    const { menu, saved } = rig(DEFAULT_BINDINGS, false, 0.35);
    menu.toggle();
    menu.showKeys();
    menu.startCapture('right');
    menu.capture('KeyL');
    menu.resetBindings();
    menu.toggleMute();
    expect(saved.map((settings) => settings.volume)).toEqual([0.35, 0.35, 0.35]);
  });

  it('keeps a moved volume in the settings the later saves carry', () => {
    const { menu, saved } = rig();
    menu.toggle();
    menu.setVolume(0.45);
    menu.commitVolume();
    menu.showKeys();
    menu.startCapture('right');
    menu.capture('KeyL');
    menu.toggleMute();
    expect(saved.map((settings) => settings.volume)).toEqual([0.45, 0.45, 0.45]);
  });

  it('leaves the volume alone when the mute flips, and the mute alone when the volume moves', () => {
    const { menu, calls } = rig(DEFAULT_BINDINGS, false, 0.5);
    menu.toggle();
    calls.length = 0;
    menu.toggleMute();
    menu.setVolume(0.9);
    menu.toggleMute();
    expect(calls).toEqual(['setMuted:true', 'save', 'setVolume:0.9', 'setMuted:false', 'save']);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, -0.1, 1.1])('ignores the volume %s', (bad) => {
    const { menu, calls, saved } = rig();
    menu.toggle();
    calls.length = 0;
    menu.setVolume(bad);
    menu.commitVolume();
    expect(calls).toEqual([]);
    expect(saved).toEqual([]);
  });

  it('does nothing while the menu is closed', () => {
    const { menu, calls, saved } = rig();
    menu.setVolume(0.5);
    menu.commitVolume();
    expect(calls).toEqual([]);
    expect(saved).toEqual([]);
  });
});

describe('the default zoom slider', () => {
  it('writes the slider from the stored zoom when the menu is built, and calls nothing', () => {
    const wide = rig(DEFAULT_BINDINGS, false, 1, 0.75);
    expect(wide.zoom.value).toBe('0.75');
    expect(wide.calls).toEqual([]);
    expect(wide.saved).toEqual([]);
    expect(rig().zoom.value).toBe('0.4');
  });

  it('saves nothing while the slider moves, and does not touch the sound', () => {
    const { menu, calls, saved } = rig();
    menu.toggle();
    calls.length = 0;
    menu.setZoom(0.8);
    menu.setZoom(0.6);
    expect(calls).toEqual([]);
    expect(saved).toEqual([]);
  });

  it('saves once on release, with the bindings, the mute, the volume and the zoom', () => {
    const { menu, saved, calls } = rig({ ...DEFAULT_BINDINGS, right: 'KeyL' }, true, 0.5);
    menu.toggle();
    menu.setZoom(0.8);
    menu.setZoom(0.3);
    calls.length = 0;
    menu.commitZoom();
    expect(calls).toEqual(['save']);
    expect(saved).toEqual([{ version: 5, bindings: { ...DEFAULT_BINDINGS, right: 'KeyL' }, muted: true, volume: 0.5, zoom: 0.3 }]);
  });

  it('saves nothing on a release that changed nothing', () => {
    const { menu, saved } = rig();
    menu.toggle();
    menu.commitZoom();
    menu.setZoom(0.5);
    menu.commitZoom();
    menu.commitZoom();
    expect(saved).toHaveLength(1);
  });

  it('saves a zoom still unsaved when the menu closes', () => {
    const { menu, saved } = rig();
    menu.toggle();
    menu.setZoom(0.2);
    menu.toggle();
    expect(saved).toEqual([{ version: 5, bindings: DEFAULT_BINDINGS, muted: false, volume: 1, zoom: 0.2 }]);
  });

  it('reads the default zoom the next round starts on: the stored one, then where the slider was left', () => {
    const { menu } = rig(DEFAULT_BINDINGS, false, 1, 0.35);
    expect(menu.defaultZoom).toBe(0.35);
    menu.toggle();
    menu.setZoom(0.8);
    menu.commitZoom();
    menu.toggle();
    expect(menu.defaultZoom).toBe(0.8);
    menu.toggle();
    menu.setZoom(Number.NaN);
    menu.setZoom(1.5);
    menu.toggle();
    expect(menu.defaultZoom, 'a value that is not a zoom does not change it').toBe(0.8);
  });

  it('saves once for a volume and a zoom that both moved, with both', () => {
    const { menu, saved } = rig();
    menu.toggle();
    menu.setVolume(0.5);
    menu.setZoom(0.9);
    menu.commitZoom();
    menu.commitVolume();
    menu.toggle();
    expect(saved).toEqual([{ version: 5, bindings: DEFAULT_BINDINGS, muted: false, volume: 0.5, zoom: 0.9 }]);
  });

  it('keeps a stored and a moved zoom in the settings a rebind, a reset, a mute and a volume release save', () => {
    const { menu, saved } = rig(DEFAULT_BINDINGS, false, 1, 0.35);
    menu.toggle();
    menu.showKeys();
    menu.startCapture('right');
    menu.capture('KeyL');
    menu.resetBindings();
    menu.toggleMute();
    menu.setVolume(0.5);
    menu.commitVolume();
    menu.setZoom(0.45);
    menu.commitZoom();
    menu.toggleMute();
    expect(saved.map((settings) => settings.zoom)).toEqual([0.35, 0.35, 0.35, 0.35, 0.45, 0.45]);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, -0.1, 1.1])('ignores the zoom %s', (bad) => {
    const { menu, calls, saved } = rig();
    menu.toggle();
    calls.length = 0;
    menu.setZoom(bad);
    menu.commitZoom();
    expect(calls).toEqual([]);
    expect(saved).toEqual([]);
  });

  it('does nothing while the menu is closed', () => {
    const { menu, calls, saved } = rig();
    menu.setZoom(0.5);
    menu.commitZoom();
    expect(calls).toEqual([]);
    expect(saved).toEqual([]);
  });
});

describe('the zoom keys in the keys view', () => {
  it('shows the two default zoom keys as = and -', () => {
    const { menu, rows } = rig();
    menu.toggle();
    menu.showKeys();
    expect(rows.zoomIn.key.textContent).toBe('=');
    expect(rows.zoomOut.key.textContent).toBe('-');
  });

  it('rebinds a zoom key and saves it with the zoom', () => {
    const { menu, saved, input } = rig();
    menu.toggle();
    menu.showKeys();
    menu.startCapture('zoomIn');
    menu.capture('KeyZ');
    expect(input.bindings.zoomIn).toBe('KeyZ');
    expect(saved).toEqual([{ version: 5, bindings: { ...DEFAULT_BINDINGS, zoomIn: 'KeyZ' }, muted: false, volume: 1, zoom: 0.4 }]);
  });

  it('refuses the key another action holds for a zoom key, as a duplicate', () => {
    const { menu, saved, keys } = rig();
    menu.toggle();
    menu.showKeys();
    menu.startCapture('zoomOut');
    menu.capture('KeyW');
    expect(attribute(keys, 'data-error')).toBe('duplicate');
    expect(saved).toEqual([]);
  });
});

describe('the preview key in the keys view', () => {
  it('shows the default preview key as V', () => {
    const { menu, rows } = rig();
    menu.toggle();
    menu.showKeys();
    expect(rows.preview.key.textContent).toBe('V');
  });

  it('rebinds the preview key and saves it', () => {
    const { menu, saved, input } = rig();
    menu.toggle();
    menu.showKeys();
    menu.startCapture('preview');
    menu.capture('KeyB');
    expect(input.bindings.preview).toBe('KeyB');
    expect(saved).toEqual([{ version: 5, bindings: { ...DEFAULT_BINDINGS, preview: 'KeyB' }, muted: false, volume: 1, zoom: 0.4 }]);
  });

  it('refuses the key another action holds for the preview key, and V for another action, as a duplicate', () => {
    const { menu, saved, keys } = rig();
    menu.toggle();
    menu.showKeys();
    menu.startCapture('preview');
    menu.capture('KeyW');
    expect(attribute(keys, 'data-error')).toBe('duplicate');
    menu.capture('Escape');
    menu.startCapture('up');
    menu.capture('KeyV');
    expect(attribute(keys, 'data-error')).toBe('duplicate');
    expect(saved).toEqual([]);
  });

  it('shows an unbound preview key as unbound, and binds it to a key from there', () => {
    const { menu, rows, input, saved } = rig();
    input.setBindings({ ...DEFAULT_BINDINGS, selfCast: 'KeyV', preview: UNBOUND });
    menu.toggle();
    menu.showKeys();
    expect(rows.preview.key.textContent).toBe('unbound');
    menu.startCapture('preview');
    menu.capture('KeyB');
    expect(rows.preview.key.textContent).toBe('B');
    expect(saved).toEqual([{ version: 5, bindings: { ...DEFAULT_BINDINGS, selfCast: 'KeyV', preview: 'KeyB' }, muted: false, volume: 1, zoom: 0.4 }]);
  });

  it('puts V back for the preview key on reset', () => {
    const { menu, rows, input } = rig();
    input.setBindings({ ...DEFAULT_BINDINGS, selfCast: 'KeyV', preview: UNBOUND });
    menu.toggle();
    menu.showKeys();
    menu.resetBindings();
    expect(input.bindings.preview).toBe('KeyV');
    expect(rows.preview.key.textContent).toBe('V');
  });
});
