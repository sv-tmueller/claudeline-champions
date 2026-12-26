// The start screen, the bare address's: the ring between two champions, the name of the game, the two ways on and
// the settings.
import { make } from '../hud-dom';
import { addButton, addDisc, addFigure, addLayer, addOrb, addRing } from './parts';
import type { Screen, Screens } from './screens';

/** Opens the start screen with the focus on its first button. It stays until whoever opened it takes it down. */
export function openStart(screens: Screens, actions: { bots(): void; online(): void; settings(): void }): Screen {
  const screen = screens.add('start');
  const { stage } = screen;
  addDisc(stage, 640, 360, 290);
  const layer = addLayer(stage, 640, 360, 330);
  addRing(layer, 290, 9, 351);
  addOrb(layer, 287);
  addFigure(stage, 'hargrim', 'action', 178, 1010, 0.78, 'left');
  addFigure(stage, 'quillon', 'action', 1240, 838, 0.8, 'right');
  const name = make(stage, 'h1', { class: 'abs game-name' });
  name.append('Claudeline', document.createElement('br'), 'Champions');
  const choices = make(stage, 'nav', { class: 'abs choices', 'data-group': '' });
  const bots = addButton(choices, 'bots', 'Play against bots', 'go');
  const online = addButton(choices, 'online', 'Play with friends', 'line');
  const settings = addButton(choices, 'settings', 'Settings', 'line');
  bots.addEventListener('click', () => actions.bots());
  settings.addEventListener('click', () => actions.settings());
  online.addEventListener('click', () => actions.online());
  screen.open(bots);
  return screen;
}
