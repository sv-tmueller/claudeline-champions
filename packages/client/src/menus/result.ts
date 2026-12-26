// The result of a match: the ring, closed with the orb after a victory and broken after a defeat, "Victory" or
// "Defeat" with the score, and the ways on. It is built once, hidden, and the match writes its two texts.
import type { HudElement } from '../hud';
import { make } from '../hud-dom';
import { addButton, addDisc, addLayer, addOrb, addRing } from './parts';
import type { Screens } from './screens';

export interface ResultHandles {
  title: HudElement;
  score: HudElement;
  /** Takes the place of whatever is open. */
  show(won: boolean): void;
  hide(): void;
}

/** A click or a key still on its way from the match must press nothing. */
const REST_MS = 500;

/** Built hidden. Without `change` it is the result with friends, with one way on. */
export function addResult(screens: Screens, actions: { again(): void; change?(): void; leave(): void }): ResultHandles {
  const screen = screens.add('result');
  const { stage } = screen;

  addDisc(stage, 640, 300, 236);
  const victory = addLayer(stage, 640, 300, 278);
  addRing(victory, 236, 10, 350);
  addOrb(victory, 233);
  const defeat = addLayer(stage, 640, 300, 278);
  addRing(defeat, 236, 30, 330).classList.add('dim');

  const block = make(stage, 'section', { class: 'abs score' });
  const title = make(block, 'h1', { 'data-part': 'title' });
  const score = make(block, 'p', { 'data-part': 'score' });

  const after = make(stage, 'nav', { class: 'abs after', 'data-group': '' });
  const { change } = actions;
  const first = change ? addButton(after, 'again', 'Play again', 'go') : addButton(after, 'lobby', 'Back to the lobby', 'go');
  first.addEventListener('click', () => actions.again());
  if (change) {
    addButton(after, 'change', 'Change champion or arena', 'line').addEventListener('click', change);
    addButton(after, 'leave', 'Back to start', 'quiet').addEventListener('click', () => actions.leave());
  }
  make(stage, 'p', { class: 'abs hint' }, 'Hold Tab for the scoreboard');

  let rest: number | undefined;
  return {
    title,
    score,
    show(won) {
      screens.clear();
      // A key still held from the match belongs to nothing here.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      victory.style.display = won ? '' : 'none';
      defeat.style.display = won ? 'none' : '';
      block.classList.toggle('lost', !won);
      after.inert = true;
      screen.open();
      clearTimeout(rest);
      rest = window.setTimeout(() => {
        after.inert = false;
        if (screens.top === 'result') first.focus();
      }, REST_MS);
    },
    hide() {
      clearTimeout(rest);
      screen.close();
    },
  };
}
