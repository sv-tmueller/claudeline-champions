// The settings screen: sound, volume and the zoom a round starts with at the left, all 13 keys at the right. It is
// built once, before any match, and then only written into.
import { UNBOUND, keyLabel, type Action } from '../bindings';
import { make } from '../hud-dom';
import type { PlayerSettings } from '../player-settings';
import { addChoices } from './choices';
import { addButton } from './parts';
import type { Screen, Screens } from './screens';

/** Each action's row, and how a sentence names it. In two columns, in this order. */
const KEYS: readonly (readonly [Action, string, string])[] = [
  ['up', 'Move up', 'moving up'],
  ['left', 'Move left', 'moving left'],
  ['down', 'Move down', 'moving down'],
  ['right', 'Move right', 'moving right'],
  ['zoomIn', 'Zoom in', 'zooming in'],
  ['zoomOut', 'Zoom out', 'zooming out'],
  ['preview', 'Preview (hold)', 'the preview'],
  ['SPACE', 'Mobility', 'mobility'],
  ['Q', 'First ability', 'the first ability'],
  ['E', 'Second ability', 'the second ability'],
  ['R', 'Third ability', 'the third ability'],
  ['F', 'Ultimate', 'the ultimate'],
  ['selfCast', 'Cast on yourself (hold)', 'casting on yourself'],
];
const phrase = (action: Action) => KEYS.find(([candidate]) => candidate === action)![2];

/** What is said about the key that is asked for, or nothing. */
function sentence(settings: PlayerSettings): string {
  const action = settings.asking;
  if (action === undefined) return '';
  const old = settings.bindings[action];
  const end = `or Escape to ${old === UNBOUND ? 'leave it without one' : `keep ${keyLabel(old)}`}.`;
  const { refusal } = settings;
  if (!refusal) return `Press the new key for ${phrase(action)}, ${end}`;
  const why = refusal.holder ? `${keyLabel(refusal.code)} belongs to ${phrase(refusal.holder)}.` : 'This key is reserved.';
  return `${why} Press a different key, ${end}`;
}

function addDial(parent: HTMLElement, action: string, label: string, low: string, high: string): HTMLInputElement {
  const dial = make(parent, 'label', { class: 'dial' });
  make(dial, 'span', {}, label);
  const input = make(dial, 'input', { type: 'range', min: '0', max: '1', step: '0.01', 'data-action': action }) as HTMLInputElement;
  const ends = make(dial, 'span', { class: 'ends', 'aria-hidden': 'true' });
  make(ends, 'i', {}, low);
  make(ends, 'i', {}, high);
  return input;
}

/** A closed screen with the player's settings. Back and Escape close it, and however it closes, nothing is lost. */
export function addSettings(screens: Screens, settings: PlayerSettings): Screen {
  const screen: Screen = screens.add('settings', { back: () => screen.close(), closed: () => settings.leave() });
  const { stage } = screen;
  const head = make(stage, 'header', { class: 'abs head' });
  addButton(head, 'back', 'Back', 'quiet').addEventListener('click', () => screen.close());
  make(head, 'h1', {}, 'Settings');

  const sound = make(stage, 'section', { class: 'abs sound' });
  const setting = make(sound, 'div', { class: 'setting' });
  make(setting, 'span', {}, 'Sound');
  const muted = addChoices(setting, {
    label: 'Sound',
    mark: 'data-sound',
    look: 'scale',
    entries: [{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }],
    pick: (value) => settings.setMuted(value === 'off'),
  });
  const volume = addDial(sound, 'volume', 'Volume', 'Silent', 'Loud');
  volume.addEventListener('input', () => settings.setVolume(Number(volume.value)));
  volume.addEventListener('change', () => settings.commit());
  const zoom = addDial(sound, 'zoom', 'Zoom at the start of a round', 'Close', 'Whole arena');
  zoom.addEventListener('input', () => settings.setZoom(Number(zoom.value)));
  zoom.addEventListener('change', () => settings.commit());

  const keys = make(stage, 'section', { class: 'abs keys' });
  const caption = make(keys, 'div', { class: 'cap' });
  make(caption, 'h2', {}, 'Keys');
  addButton(caption, 'reset', 'Reset all keys', 'link').addEventListener('click', () => settings.resetKeys());
  const bindings = make(keys, 'div', { class: 'bindings', 'data-group': '' });
  const rows = KEYS.map(([action, label]) => {
    const button = make(bindings, 'button', { type: 'button', 'data-binding': action, 'data-rebind': action });
    make(button, 'span', { 'data-part': 'action' }, label);
    button.addEventListener('click', () => settings.ask(action));
    return { action, button, key: make(button, 'b', { 'data-part': 'key' }) };
  });
  const says = make(keys, 'p', { class: 'says', role: 'status' });

  function write(): void {
    muted.update(settings.muted ? 'off' : 'on');
    // A slider the player holds already has this value.
    if (Number(volume.value) !== settings.volume) volume.value = String(settings.volume);
    if (Number(zoom.value) !== settings.zoom) zoom.value = String(settings.zoom);
    for (const row of rows) {
      const asks = row.action === settings.asking;
      row.button.classList.toggle('asks', asks);
      row.key.textContent = asks ? 'Press a key' : keyLabel(settings.bindings[row.action]);
    }
    says.textContent = sentence(settings);
    says.classList.toggle('error', settings.refusal !== undefined);
  }
  // A range starts in the middle, so both are written once whatever they hold.
  volume.value = String(settings.volume);
  zoom.value = String(settings.zoom);
  write();
  settings.onChange(write);

  // While a key is asked for, every key answers it and nothing else hears it.
  window.addEventListener(
    'keydown',
    (event) => {
      if (!screen.isOpen || settings.asking === undefined) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) settings.press(event.code);
    },
    true,
  );
  return screen;
}
