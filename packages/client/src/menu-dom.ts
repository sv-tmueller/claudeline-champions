import type { ArenaDef, KitDef } from '@claudeline/sim';
import { ACTIONS, type Action } from './bindings';
import type { HudElement } from './hud';
import { make } from './hud-dom';
import { buildKitPanel } from './kit-panel';
import type { Launch } from './launch';
import type { Menu, MenuHandles } from './menu';
import { championName } from './roster';
import { buildVersionSwitch } from './trial';

/** The text of each action in the keys view. */
const ACTION_LABELS: Readonly<Record<Action, string>> = {
  up: 'Move up',
  left: 'Move left',
  down: 'Move down',
  right: 'Move right',
  SPACE: 'Mobility',
  Q: 'Q',
  E: 'E',
  R: 'R',
  F: 'Ultimate',
  selfCast: 'Self-cast (hold)',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  preview: 'Preview (hold)',
};

/** The things the menu listens to for a click. Elements in the page, event targets in a test. */
export interface MenuButtons {
  resume: EventTarget;
  restart: EventTarget;
  select: EventTarget;
  keys: EventTarget;
  kit: EventTarget;
  mute: EventTarget;
  /** The slider: an input element, whose `value` is read on `input`. */
  volume: EventTarget & { value: string };
  /** The default-zoom slider, as the volume's. */
  zoom: EventTarget & { value: string };
  backFromSelect: EventTarget;
  backFromKeys: EventTarget;
  backFromKit: EventTarget;
  reset: EventTarget;
  rebind: Readonly<Record<Action, EventTarget>>;
}

/**
 * Builds the menu under `root`, once at startup, hidden. The panel is
 * `data-menu="panel"` with `data-visible` and `data-view` (`main`, `select`,
 * `keys` or `kit`), and each view is a `data-section`. The buttons carry `data-action`
 * (`resume`, `restart`, `select`, `keys`, `kit`, `mute`, `back`, `reset`), the volume and default-zoom sliders are range inputs with `data-action="volume"` and `data-action="zoom"`, a binding row is
 * `data-binding=<action>` with a `data-rebind` button, and the select view is
 * the select of the result panel, built by `buildSelect`. Nothing here is
 * written again except through `Menu`, on events.
 *
 * `online` is the menu of an online match, which never pauses (online design section 9): the title reads
 * "Menu", the Restart button is a Leave button (`data-action="leave"`, still the `restart` handle, so
 * `Menu.restart` is what it calls) and the select button is hidden, since a select link would start a
 * local match.
 */
export function buildMenu(
  root: HTMLElement,
  kitIds: readonly string[],
  arenas: readonly Pick<ArenaDef, 'id' | 'name' | 'spawns'>[],
  launch: Launch,
  kits: readonly KitDef[],
  online = false,
): { handles: MenuHandles; buttons: MenuButtons } {
  const panel = make(root, 'div', { 'data-menu': 'panel', 'data-visible': 'false', 'data-view': 'main' });
  make(panel, 'div', { 'data-part': 'title' }, online ? 'Menu' : 'Paused');

  const main = make(panel, 'div', { 'data-section': 'main' });
  const resume = make(main, 'button', { 'data-action': 'resume' }, 'Resume');
  const restart = online
    ? make(main, 'button', { 'data-action': 'leave' }, 'Leave')
    : make(main, 'button', { 'data-action': 'restart' }, 'Restart');
  const select = make(
    main,
    'button',
    online ? { 'data-action': 'select', hidden: '' } : { 'data-action': 'select' },
    'Version and champions',
  );
  const keys = make(main, 'button', { 'data-action': 'keys' }, 'Keys');
  const kit = make(main, 'button', { 'data-action': 'kit' }, 'Kit');
  // `Menu` writes its `data-muted` and its text, since the settings load after the build.
  const mute = make(main, 'button', { 'data-action': 'mute', 'data-muted': 'false' });
  // The slider row: a label and a range input. `Menu` writes the slider's value from the stored volume.
  const volumeRow = make(main, 'div', { 'data-part': 'volume' });
  make(volumeRow, 'label', { for: 'menu-volume' }, 'Volume');
  const volume = make(volumeRow, 'input', {
    id: 'menu-volume',
    type: 'range',
    min: '0',
    max: '1',
    step: '0.01',
    'data-action': 'volume',
  }) as HTMLInputElement;
  // The default-zoom row, under the volume's, built the same way. `Menu` writes its value from the stored zoom.
  const zoomRow = make(main, 'div', { 'data-part': 'zoom' });
  make(zoomRow, 'label', { for: 'menu-zoom' }, 'Default zoom');
  const zoom = make(zoomRow, 'input', {
    id: 'menu-zoom',
    type: 'range',
    min: '0',
    max: '1',
    step: '0.01',
    'data-action': 'zoom',
  }) as HTMLInputElement;

  const selectSection = make(panel, 'div', { 'data-section': 'select' });
  // Throwaway (spike/balance-test): the versions instead of the select.
  buildVersionSwitch(selectSection);
  const backFromSelect = make(selectSection, 'button', { 'data-action': 'back' }, 'Back');

  // The kit view: the kit panel of the local champion, built here once, since the champion is the launch's
  // and does not change within a page. A pick in the select view reloads the page.
  const kitSection = make(panel, 'div', { 'data-section': 'kit' });
  make(kitSection, 'div', { 'data-part': 'kit-title' }, `${championName(launch.champion)}: kit`);
  buildKitPanel(make(kitSection, 'div', { 'data-part': 'kit' }), launch.champion, kits);
  const backFromKit = make(kitSection, 'button', { 'data-action': 'back' }, 'Back');

  const keysSection = make(panel, 'div', { 'data-section': 'keys', 'data-capturing': 'none', 'data-error': 'none' });
  const bindings = make(keysSection, 'div', { 'data-part': 'bindings' });
  const rows = {} as Record<Action, { row: HudElement; key: HudElement }>;
  const rebind = {} as Record<Action, HTMLElement>;
  for (const action of ACTIONS) {
    const row = make(bindings, 'div', { 'data-binding': action, 'data-capturing': 'false' });
    make(row, 'span', { 'data-part': 'action' }, ACTION_LABELS[action]);
    const key = make(row, 'span', { 'data-part': 'key' });
    rebind[action] = make(row, 'button', { 'data-rebind': action }, 'Change');
    rows[action] = { row: row as HudElement, key: key as HudElement };
  }
  make(keysSection, 'div', { 'data-part': 'error', 'data-for': 'duplicate' }, 'That key is already in use.');
  make(keysSection, 'div', { 'data-part': 'error', 'data-for': 'reserved' }, 'That key is reserved.');
  const reset = make(keysSection, 'button', { 'data-action': 'reset' }, 'Reset to defaults');
  const backFromKeys = make(keysSection, 'button', { 'data-action': 'back' }, 'Back');

  return {
    handles: { panel: panel as HudElement, keys: keysSection as HudElement, rows, mute: mute as HudElement, volume, zoom },
    buttons: { resume, restart, select, keys, kit, mute, volume, zoom, backFromSelect, backFromKeys, backFromKit, reset, rebind },
  };
}

/**
 * Connects the menu: the window keydown (Escape, and the key of a capture, with
 * the browser default stopped when the menu used it) and a click on each button.
 * Plain DOM click events, so the menu adds no pointer read of its own. Returns
 * a function that removes the listeners.
 */
export function bindMenu(win: EventTarget, menu: Menu, buttons: MenuButtons): () => void {
  const listeners: [EventTarget, string, (event: Event) => void][] = [
    [win, 'keydown', (event) => {
      const key = event as KeyboardEvent;
      if (menu.onKeyDown(key.code, key.repeat)) event.preventDefault();
    }],
    [buttons.resume, 'click', () => menu.resume()],
    [buttons.restart, 'click', () => menu.restart()],
    [buttons.select, 'click', () => menu.showSelect()],
    [buttons.keys, 'click', () => menu.showKeys()],
    [buttons.kit, 'click', () => menu.showKit()],
    [buttons.mute, 'click', () => menu.toggleMute()],
    [buttons.volume, 'input', () => menu.setVolume(Number(buttons.volume.value))],
    [buttons.volume, 'change', () => menu.commitVolume()],
    [buttons.zoom, 'input', () => menu.setZoom(Number(buttons.zoom.value))],
    [buttons.zoom, 'change', () => menu.commitZoom()],
    [buttons.backFromSelect, 'click', () => menu.showMain()],
    [buttons.backFromKeys, 'click', () => menu.showMain()],
    [buttons.backFromKit, 'click', () => menu.showMain()],
    [buttons.reset, 'click', () => menu.resetBindings()],
  ];
  for (const action of ACTIONS) listeners.push([buttons.rebind[action], 'click', () => menu.startCapture(action)]);
  for (const [target, type, listener] of listeners) target.addEventListener(type, listener);
  return () => {
    for (const [target, type, listener] of listeners) target.removeEventListener(type, listener);
  };
}
