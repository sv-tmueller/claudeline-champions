// "Play with friends": the player's name, and the two ways into a room. It is built once and then only written over.
import { ROOM_CODE_LENGTH } from '@claudeline/protocol';
import { make } from '../hud-dom';
import { tidyCode } from '../online-address';
import type { OnlineView } from '../online-flow';
import { FROM_LINK } from '../online-words';
import { NUDGE, addButton, addDisc, addFigure, addLayer, addPlinth, addRing } from './parts';
import type { Screen, Screens } from './screens';

/** Only on a change: a text written again is a new node under the pointer. */
function write(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}

/** A closed screen. `champion` is the figure beside the form. */
export function addFriends(
  screens: Screens,
  champion: string,
  actions: { create(name: string): void; join(name: string, code: string): void; back(): void },
): { screen: Screen; update(view: OnlineView): void } {
  const screen = screens.add('friends', { back: () => actions.back() });
  const { stage } = screen;
  addDisc(stage, 230, 370, 260);
  addRing(addLayer(stage, 230, 370, 290), 260, 62, 390);
  addPlinth(stage, 226, 638);
  addFigure(stage, champion, 'stand', 226 + (NUDGE[champion] ?? 0) / 2, 640, 0.6);

  const head = make(stage, 'header', { class: 'abs head right' });
  addButton(head, 'back', 'Back', 'quiet').addEventListener('click', () => actions.back());
  make(head, 'h1', {}, 'Play with friends');

  const named = make(stage, 'label', { class: 'abs name' });
  make(named, 'span', {}, 'Your name');
  const name = make(named, 'input', {
    'data-field': 'name', maxlength: '16', autocomplete: 'nickname', spellcheck: 'false',
  }) as HTMLInputElement;

  const one = make(stage, 'section', { class: 'abs plate one' });
  make(one, 'h2', {}, 'Create a room');
  make(one, 'p', {}, 'You get a link and a code to send to your friends. You choose the arena, the teams and the bots.');
  const create = addButton(one, 'create', 'Create a room', 'go');

  const two = make(stage, 'section', { class: 'abs plate two' });
  make(two, 'h2', {}, 'Join a room');
  const lock = make(two, 'label', { class: 'lock' });
  make(lock, 'span', {}, 'Room code');
  const windows = make(lock, 'span', { class: 'windows', 'aria-hidden': 'true' });
  const letters = Array.from({ length: ROOM_CODE_LENGTH }, () => make(windows, 'i', {}));
  // No `maxlength`: the browser would cut a pasted code before its spaces are gone.
  const code = make(lock, 'input', {
    'data-field': 'code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false',
  }) as HTMLInputElement;
  const join = addButton(two, 'join', 'Join', 'line');

  const says = make(stage, 'p', { class: 'abs says', role: 'status', 'data-part': 'message' });

  /** The five windows, and the filled button: the one Enter presses. */
  function showCode(): void {
    letters.forEach((letter, i) => {
      write(letter, code.value[i] ?? '');
      letter.classList.toggle('next', i === Math.min(code.value.length, ROOM_CODE_LENGTH - 1));
    });
    create.className = code.value === '' ? 'go' : 'line';
    join.className = code.value === '' ? 'line' : 'go';
  }

  function say(sentence: string, error: boolean): void {
    write(says, sentence);
    says.classList.toggle('error', error);
  }

  create.addEventListener('click', () => actions.create(name.value));
  join.addEventListener('click', () => actions.join(name.value, code.value));
  for (const input of [name, code]) {
    input.addEventListener('keydown', (event) => {
      // A key held since the screen before belongs to it.
      if (event.key !== 'Enter' || event.repeat || event.isComposing) return;
      if (code.value === '') actions.create(name.value);
      else actions.join(name.value, code.value);
    });
  }
  code.addEventListener('input', () => {
    const tidy = tidyCode(code.value).slice(0, ROOM_CODE_LENGTH);
    if (code.value !== tidy) code.value = tidy;
    showCode();
    say('', false);
  });

  // The windows show no caret, so the next letter is always the last one, where the marked window is. Only the whole
  // code can be selected.
  for (const moved of ['click', 'keyup']) {
    code.addEventListener(moved, () => {
      const end = code.value.length;
      if (code.selectionStart !== 0 || code.selectionEnd !== end) code.setSelectionRange(end, end);
    });
  }

  // What the flow last wrote into the code field: what is typed there since stays.
  let written = '';
  /** True from the page of a link until the flow has something else to say. */
  let fromLink: boolean | undefined;
  showCode();

  return {
    screen,
    update(view) {
      if (view.code !== written) {
        code.value = written = view.code;
        showCode();
      }
      for (const button of [create, join]) {
        // Not `disabled`, which would take the focus away.
        if (view.step === 'busy') button.setAttribute('aria-disabled', 'true');
        else button.removeAttribute('aria-disabled');
      }
      fromLink ??= view.code !== '';
      if (view.step !== 'start' || view.message !== '') fromLink = false;
      say(view.message || (fromLink ? FROM_LINK : ''), view.step === 'start' && view.message !== '');
    },
  };
}
