// The start screen, the bare address's: the ring between two champions, the name of the game and the two ways on.
import { make } from '../hud-dom';
import { addButton, addDisc, addLayer, addOrb, addRing } from './parts';
import { championPicture, figureShape, place } from './pictures';
import { addScreen } from './stage';

/** A champion in action, its feet at (x, y). `side` is the edge of the window it keeps to. Nothing waits for it. */
function addFigure(stage: HTMLElement, id: string, x: number, y: number, scale: number, side: 'left' | 'right'): void {
  const flipped = side === 'right';
  const figure = make(stage, 'div', { class: `abs figure ${side}${flipped ? ' flip' : ''}` });
  const box = place(figureShape(id, 'action'), x, y, scale, flipped);
  for (const [name, value] of Object.entries(box)) figure.style.setProperty(name, `${value}px`);
  make(figure, 'img', { src: championPicture(id, 'action'), alt: '', draggable: 'false' });
}

/** Shows the start screen with the focus on its first button, and takes it down again with the choice. */
export function runStart(menus: HTMLElement): Promise<'bots' | 'online'> {
  const { root, stage } = addScreen(menus, 'start');
  addDisc(stage, 640, 360, 290);
  const layer = addLayer(stage, 640, 360, 330);
  addRing(layer, 290, 9, 351);
  addOrb(layer, 287);
  addFigure(stage, 'hargrim', 178, 1010, 0.78, 'left');
  addFigure(stage, 'quillon', 1240, 838, 0.8, 'right');
  const name = make(stage, 'h1', { class: 'abs game-name' });
  name.append('Claudeline', document.createElement('br'), 'Champions');
  const choices = make(stage, 'nav', { class: 'abs choices', 'data-group': '' });
  const bots = addButton(choices, 'bots', 'Play against bots', 'go');
  const online = addButton(choices, 'online', 'Play with friends', 'line');
  bots.focus();
  return new Promise((resolve) => {
    const choose = (choice: 'bots' | 'online') => () => {
      root.remove();
      resolve(choice);
    };
    bots.addEventListener('click', choose('bots'));
    online.addEventListener('click', choose('online'));
  });
}
