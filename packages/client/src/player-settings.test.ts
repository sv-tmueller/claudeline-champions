import { describe, expect, it } from 'vitest';
import { ACTIONS, DEFAULT_BINDINGS, UNBOUND, type Bindings } from './bindings';
import { PlayerSettings } from './player-settings';
import type { Settings } from './platform';

function rig(bindings: Bindings = DEFAULT_BINDINGS, muted = false, volume = 1, zoom = 0.4) {
  const calls: string[] = [];
  const saved: Settings[] = [];
  const settings = new PlayerSettings(
    { version: 4, bindings, muted, volume, zoom },
    {
      saveSettings(written) {
        calls.push('save');
        saved.push(written);
        return Promise.resolve();
      },
      sound: { unlock: () => true, setMuted: (on) => calls.push(`setMuted:${on}`), setVolume: (v) => calls.push(`setVolume:${v}`), play: () => undefined },
    },
  );
  /** What each `onChange` call saw. */
  const seen: { bindings: Bindings; asking: string | undefined; refused: string | undefined }[] = [];
  settings.onChange(() => seen.push({ bindings: settings.bindings, asking: settings.asking, refused: settings.refusal?.reason }));
  return { settings, calls, saved, seen };
}

const saved4 = (bindings: Bindings, muted: boolean, volume: number, zoom: number): Settings => ({ version: 4, bindings, muted, volume, zoom });

describe('what it holds', () => {
  it('reads what was stored, and calls nothing', () => {
    const { settings, calls } = rig({ ...DEFAULT_BINDINGS, right: 'KeyL' }, true, 0.5, 0.75);
    expect([settings.bindings.right, settings.muted, settings.volume, settings.zoom]).toEqual(['KeyL', true, 0.5, 0.75]);
    expect(settings.asking).toBeUndefined();
    expect(settings.refusal).toBeUndefined();
    expect(calls).toEqual([]);
  });

  it('saves the object it got, with its version and any field it does not know, and leaves that object alone', () => {
    const stored = { ...saved4(DEFAULT_BINDINGS, false, 1, 0.4), version: 9, later: 'kept' } as unknown as Settings;
    const written: Settings[] = [];
    const settings = new PlayerSettings(stored, {
      saveSettings: (value) => (written.push(value), Promise.resolve()),
      sound: { unlock: () => true, setMuted() {}, setVolume() {}, play() {} },
    });
    settings.setMuted(true);
    expect(written).toEqual([{ ...stored, muted: true }]);
    expect(stored.muted).toBe(false);
  });
});

describe('the keys', () => {
  it('applies a key that is asked for, and saves once', () => {
    const { settings, saved } = rig();
    settings.ask('right');
    expect(settings.asking).toBe('right');
    settings.press('KeyL');
    expect(settings.bindings).toEqual({ ...DEFAULT_BINDINGS, right: 'KeyL' });
    expect(saved).toEqual([saved4({ ...DEFAULT_BINDINGS, right: 'KeyL' }, false, 1, 0.4)]);
    expect(settings.asking).toBeUndefined();
    expect(settings.refusal).toBeUndefined();
  });

  it('refuses a duplicate key and names the holder: nothing is saved or changed, and it keeps waiting', () => {
    const { settings, saved } = rig();
    settings.ask('up');
    settings.press('KeyD');
    expect(settings.refusal).toEqual({ code: 'KeyD', reason: 'duplicate', holder: 'right' });
    expect(settings.bindings).toEqual(DEFAULT_BINDINGS);
    expect(saved).toEqual([]);
    expect(settings.asking).toBe('up');
  });

  it('refuses a reserved key the same way, with no holder', () => {
    const { settings, saved } = rig();
    settings.ask('Q');
    settings.press('Tab');
    expect(settings.refusal).toEqual({ code: 'Tab', reason: 'reserved' });
    expect(settings.bindings).toEqual(DEFAULT_BINDINGS);
    expect(saved).toEqual([]);
  });

  it('takes a valid key after an error and clears the error', () => {
    const { settings, saved } = rig();
    settings.ask('up');
    settings.press('KeyD');
    settings.press('KeyI');
    expect(settings.refusal).toBeUndefined();
    expect(saved).toHaveLength(1);
  });

  it('forgets the refusal when another key is asked for', () => {
    const { settings } = rig();
    settings.ask('up');
    settings.press('KeyD');
    settings.ask('Q');
    expect(settings.refusal).toBeUndefined();
    expect(settings.asking).toBe('Q');
  });

  it('keeps the old key on Escape', () => {
    const { settings, saved } = rig();
    settings.ask('right');
    settings.press('Escape');
    expect(settings.asking).toBeUndefined();
    expect(saved).toEqual([]);
    expect(settings.bindings).toEqual(DEFAULT_BINDINGS);
  });

  it('takes no key while none is asked for', () => {
    const { settings, saved, seen } = rig();
    settings.press('KeyZ');
    expect(settings.bindings).toEqual(DEFAULT_BINDINGS);
    expect(saved).toEqual([]);
    expect(seen).toEqual([]);
  });

  it('reset restores the defaults, ends the question and saves them', () => {
    const { settings, saved } = rig({ ...DEFAULT_BINDINGS, right: 'KeyL' });
    settings.ask('Q');
    settings.resetKeys();
    expect(settings.bindings).toEqual(DEFAULT_BINDINGS);
    expect(settings.asking).toBeUndefined();
    expect(saved).toEqual([saved4(DEFAULT_BINDINGS, false, 1, 0.4)]);
  });

  it('tells the listeners once of a new key, after it holds it, and of the defaults', () => {
    const { settings, seen } = rig();
    settings.ask('Q');
    settings.press('KeyZ');
    const rebound = { ...DEFAULT_BINDINGS, Q: 'KeyZ' };
    expect(seen).toEqual([
      { bindings: DEFAULT_BINDINGS, asking: 'Q', refused: undefined },
      { bindings: rebound, asking: undefined, refused: undefined },
    ]);
    seen.length = 0;
    settings.resetKeys();
    expect(seen).toEqual([{ bindings: DEFAULT_BINDINGS, asking: undefined, refused: undefined }]);
  });

  it('tells the listeners of a refusal and of an Escape, with the old keys', () => {
    const { settings, seen } = rig();
    settings.ask('Q');
    settings.press('KeyW');
    settings.press('Escape');
    expect(seen.map((entry) => [entry.asking, entry.refused])).toEqual([['Q', undefined], ['Q', 'duplicate'], [undefined, undefined]]);
    expect(seen.every((entry) => entry.bindings === DEFAULT_BINDINGS)).toBe(true);
  });

  it('keeps the stored mute in the settings a rebind and a reset save', () => {
    const { settings, saved } = rig(DEFAULT_BINDINGS, true);
    settings.ask('right');
    settings.press('KeyL');
    settings.resetKeys();
    expect(saved).toEqual([saved4({ ...DEFAULT_BINDINGS, right: 'KeyL' }, true, 1, 0.4), saved4(DEFAULT_BINDINGS, true, 1, 0.4)]);
  });
});

describe('the mute', () => {
  it('tells the sound and saves once with the current bindings', () => {
    const { settings, calls, saved } = rig({ ...DEFAULT_BINDINGS, right: 'KeyL' });
    settings.setMuted(true);
    expect(calls).toEqual(['setMuted:true', 'save']);
    expect(saved).toEqual([saved4({ ...DEFAULT_BINDINGS, right: 'KeyL' }, true, 1, 0.4)]);
    expect(settings.muted).toBe(true);
  });

  it('flips back', () => {
    const { settings, calls, saved } = rig();
    settings.setMuted(true);
    calls.length = 0;
    settings.setMuted(false);
    expect(calls).toEqual(['setMuted:false', 'save']);
    expect(saved.at(-1)).toEqual(saved4(DEFAULT_BINDINGS, false, 1, 0.4));
  });

  it('does nothing for the value it already has', () => {
    const { settings, calls } = rig();
    settings.setMuted(false);
    expect(calls).toEqual([]);
  });

  it('keeps the new mute in the settings a rebind and a reset save afterwards', () => {
    const { settings, saved } = rig();
    settings.setMuted(true);
    settings.ask('right');
    settings.press('KeyL');
    settings.resetKeys();
    expect(saved.map((written) => written.muted)).toEqual([true, true, true]);
  });
});

describe('the volume slider', () => {
  it('tells the sound at once while the slider moves, and saves nothing until it is released', () => {
    const { settings, calls, saved } = rig();
    settings.setVolume(0.8);
    settings.setVolume(0.6);
    settings.setVolume(0.4);
    expect(calls).toEqual(['setVolume:0.8', 'setVolume:0.6', 'setVolume:0.4']);
    expect(saved).toEqual([]);
    expect(settings.volume).toBe(0.4);
  });

  it('saves once on release, with the bindings, the mute and the volume', () => {
    const { settings, saved, calls } = rig({ ...DEFAULT_BINDINGS, right: 'KeyL' }, true);
    settings.setVolume(0.8);
    settings.setVolume(0.3);
    calls.length = 0;
    settings.commit();
    expect(calls).toEqual(['save']);
    expect(saved).toEqual([saved4({ ...DEFAULT_BINDINGS, right: 'KeyL' }, true, 0.3, 0.4)]);
  });

  it('saves nothing on a release that changed nothing', () => {
    const { settings, saved } = rig();
    settings.commit();
    settings.setVolume(0.5);
    settings.commit();
    settings.commit();
    expect(saved).toHaveLength(1);
  });

  it('saves a volume still unsaved when the settings close', () => {
    const { settings, saved } = rig();
    settings.setVolume(0.2);
    settings.leave();
    expect(saved).toEqual([saved4(DEFAULT_BINDINGS, false, 0.2, 0.4)]);
  });

  it('keeps the stored volume in the settings a rebind, a reset and a mute save', () => {
    const { settings, saved } = rig(DEFAULT_BINDINGS, false, 0.35);
    settings.ask('right');
    settings.press('KeyL');
    settings.resetKeys();
    settings.setMuted(true);
    expect(saved.map((written) => written.volume)).toEqual([0.35, 0.35, 0.35]);
  });

  it('keeps a moved volume in the settings the later saves carry', () => {
    const { settings, saved } = rig();
    settings.setVolume(0.45);
    settings.commit();
    settings.ask('right');
    settings.press('KeyL');
    settings.setMuted(true);
    expect(saved.map((written) => written.volume)).toEqual([0.45, 0.45, 0.45]);
  });

  it('leaves the volume alone when the mute flips, and the mute alone when the volume moves', () => {
    const { settings, calls } = rig(DEFAULT_BINDINGS, false, 0.5);
    settings.setMuted(true);
    settings.setVolume(0.9);
    settings.setMuted(false);
    expect(calls).toEqual(['setMuted:true', 'save', 'setVolume:0.9', 'setMuted:false', 'save']);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, -0.1, 1.1])('ignores the volume %s', (bad) => {
    const { settings, calls, saved } = rig();
    settings.setVolume(bad);
    settings.commit();
    expect(calls).toEqual([]);
    expect(saved).toEqual([]);
  });
});

describe('the default zoom slider', () => {
  it('saves nothing while the slider moves, and does not touch the sound', () => {
    const { settings, calls, saved } = rig();
    settings.setZoom(0.8);
    settings.setZoom(0.6);
    expect(calls).toEqual([]);
    expect(saved).toEqual([]);
  });

  it('saves once on release, with the bindings, the mute, the volume and the zoom', () => {
    const { settings, saved, calls } = rig({ ...DEFAULT_BINDINGS, right: 'KeyL' }, true, 0.5);
    settings.setZoom(0.8);
    settings.setZoom(0.3);
    calls.length = 0;
    settings.commit();
    expect(calls).toEqual(['save']);
    expect(saved).toEqual([saved4({ ...DEFAULT_BINDINGS, right: 'KeyL' }, true, 0.5, 0.3)]);
  });

  it('saves nothing on a release that changed nothing', () => {
    const { settings, saved } = rig();
    settings.commit();
    settings.setZoom(0.5);
    settings.commit();
    settings.commit();
    expect(saved).toHaveLength(1);
  });

  it('saves a zoom still unsaved when the settings close', () => {
    const { settings, saved } = rig();
    settings.setZoom(0.2);
    settings.leave();
    expect(saved).toEqual([saved4(DEFAULT_BINDINGS, false, 1, 0.2)]);
  });

  it('reads the zoom the next round starts on: the stored one, then where the slider was left', () => {
    const { settings } = rig(DEFAULT_BINDINGS, false, 1, 0.35);
    expect(settings.zoom).toBe(0.35);
    settings.setZoom(0.8);
    settings.commit();
    expect(settings.zoom).toBe(0.8);
    settings.setZoom(Number.NaN);
    settings.setZoom(1.5);
    expect(settings.zoom, 'a value that is not a zoom does not change it').toBe(0.8);
  });

  it('saves once for a volume and a zoom that both moved, with both', () => {
    const { settings, saved } = rig();
    settings.setVolume(0.5);
    settings.setZoom(0.9);
    settings.commit();
    settings.commit();
    expect(saved).toEqual([saved4(DEFAULT_BINDINGS, false, 0.5, 0.9)]);
  });

  it('keeps a stored and a moved zoom in the settings a rebind, a reset, a mute and a volume release save', () => {
    const { settings, saved } = rig(DEFAULT_BINDINGS, false, 1, 0.35);
    settings.ask('right');
    settings.press('KeyL');
    settings.resetKeys();
    settings.setMuted(true);
    settings.setVolume(0.5);
    settings.commit();
    settings.setZoom(0.45);
    settings.commit();
    settings.setMuted(false);
    expect(saved.map((written) => written.zoom)).toEqual([0.35, 0.35, 0.35, 0.35, 0.45, 0.45]);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, -0.1, 1.1])('ignores the zoom %s', (bad) => {
    const { settings, calls, saved } = rig();
    settings.setZoom(bad);
    settings.commit();
    expect(calls).toEqual([]);
    expect(saved).toEqual([]);
  });
});

describe('the settings closing', () => {
  it('saves a slider that moved once and ends the question of a key', () => {
    const { settings, saved, seen } = rig();
    settings.setVolume(0.5);
    settings.ask('Q');
    seen.length = 0;
    settings.leave();
    expect(saved).toEqual([saved4(DEFAULT_BINDINGS, false, 0.5, 0.4)]);
    expect(settings.asking).toBeUndefined();
    expect(settings.refusal).toBeUndefined();
    expect(seen).toHaveLength(1);
    settings.press('KeyZ');
    expect(settings.bindings).toEqual(DEFAULT_BINDINGS);
    settings.leave();
    expect(saved).toHaveLength(1);
  });

  it('does nothing when nothing moved and nobody waits', () => {
    const { settings, saved, seen } = rig();
    settings.leave();
    expect(saved).toEqual([]);
    expect(seen).toEqual([]);
  });
});

describe('the zoom keys and the preview key', () => {
  it('rebinds a zoom key and saves it with the zoom', () => {
    const { settings, saved } = rig();
    settings.ask('zoomIn');
    settings.press('KeyZ');
    expect(settings.bindings.zoomIn).toBe('KeyZ');
    expect(saved).toEqual([saved4({ ...DEFAULT_BINDINGS, zoomIn: 'KeyZ' }, false, 1, 0.4)]);
  });

  it('refuses the key another action holds for a zoom key, as a duplicate', () => {
    const { settings, saved } = rig();
    settings.ask('zoomOut');
    settings.press('KeyW');
    expect(settings.refusal?.reason).toBe('duplicate');
    expect(saved).toEqual([]);
  });

  it('rebinds the preview key and saves it', () => {
    const { settings, saved } = rig();
    settings.ask('preview');
    settings.press('KeyB');
    expect(settings.bindings.preview).toBe('KeyB');
    expect(saved).toEqual([saved4({ ...DEFAULT_BINDINGS, preview: 'KeyB' }, false, 1, 0.4)]);
  });

  it('refuses the key another action holds for the preview key, and V for another action, as a duplicate', () => {
    const { settings, saved } = rig();
    settings.ask('preview');
    settings.press('KeyW');
    expect(settings.refusal?.holder).toBe('up');
    settings.press('Escape');
    settings.ask('up');
    settings.press('KeyV');
    expect(settings.refusal?.holder).toBe('preview');
    expect(saved).toEqual([]);
  });

  it('binds an unbound preview key from there', () => {
    const { settings, saved } = rig({ ...DEFAULT_BINDINGS, selfCast: 'KeyV', preview: UNBOUND });
    settings.ask('preview');
    settings.press('KeyB');
    expect(settings.bindings.preview).toBe('KeyB');
    expect(saved).toEqual([saved4({ ...DEFAULT_BINDINGS, selfCast: 'KeyV', preview: 'KeyB' }, false, 1, 0.4)]);
  });

  it('puts V back for the preview key on reset', () => {
    const { settings } = rig({ ...DEFAULT_BINDINGS, selfCast: 'KeyV', preview: UNBOUND });
    settings.resetKeys();
    expect(settings.bindings.preview).toBe('KeyV');
    expect(ACTIONS.every((action) => settings.bindings[action] !== UNBOUND)).toBe(true);
  });
});
