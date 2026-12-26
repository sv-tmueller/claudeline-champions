// The menu over a match. Against bots it is the pause, with the player's champion and keys beside it. With friends
// the match goes on, so it covers only the left side. It is built once, hidden, before the match runs.
import type { KitDef } from '@claudeline/sim';
import { make } from '../hud-dom';
import type { PlayerSettings } from '../player-settings';
import { championName } from '../roster';
import { addAbilities } from './abilities';
import { CHAMPION_TEXTS } from './champion-texts';
import { addNumbers } from './numbers';
import { addButton, addDisc, addLayer, addMedal, addRing } from './parts';
import type { Screen, Screens } from './screens';

export interface PauseOptions {
  champion: string;
  kits: readonly KitDef[];
  settings: PlayerSettings;
  openSettings(): void;
  /** "Change champion or arena". Without it this is the menu with friends. */
  change?(): void;
  leave(): void;
}

/** Built hidden. `restart` is "Leave the room" in the menu with friends. */
export function addPause(screens: Screens, options: PauseOptions): { screen: Screen; buttons: { resume: HTMLElement; restart: HTMLElement } } {
  const { champion, kits, settings, change } = options;
  const screen: Screen = screens.add(change ? 'pause' : 'menu', { back: () => resume.click() });
  const numbers = addNumbers(screens, kits);
  const { stage } = screen;

  addDisc(stage, 330, 352, 262);
  addRing(addLayer(stage, 330, 352, 292), 262, 0, 360);
  const stop = make(stage, 'div', { class: 'abs stop' });
  make(stop, 'h1', {}, change ? 'Paused' : 'Menu');
  if (!change) make(stop, 'p', {}, 'The match goes on while this is open.');
  const nav = make(stop, 'nav', { 'data-group': '' });
  const resume = addButton(nav, 'resume', 'Resume', 'go');
  let restart: HTMLElement | undefined;
  if (change) {
    restart = addButton(nav, 'restart', 'Restart', 'line');
    addButton(nav, 'change', 'Change champion or arena', 'line').addEventListener('click', change);
  } else {
    addButton(nav, 'numbers', 'Abilities', 'line').addEventListener('click', () => numbers.screen.open());
  }
  addButton(nav, 'settings', 'Settings', 'line').addEventListener('click', () => options.openSettings());
  const leave = addButton(nav, 'leave', change ? 'Leave the match' : 'Leave the room', 'quiet');
  // With friends the menu's `restart` action is the leaving itself.
  if (change) leave.addEventListener('click', () => options.leave());

  let list: ReturnType<typeof addAbilities> | undefined;
  if (change) {
    const mine = make(stage, 'section', { class: 'abs mychamp' });
    addMedal(mine, champion, 96);
    const about = make(mine, 'div', {});
    make(about, 'h2', {}, championName(champion));
    make(about, 'p', { class: 'title' }, CHAMPION_TEXTS[champion]?.title ?? '');
    list = addAbilities(stage, {
      kits,
      top: 196,
      wide: true,
      numbers() {
        numbers.screen.open();
      },
    });
  }

  let bindings = settings.bindings;
  const write = () => {
    numbers.update(champion, bindings);
    list?.update(champion, bindings);
  };
  write();
  settings.onChange(() => {
    if (settings.bindings === bindings) return;
    bindings = settings.bindings;
    write();
  });

  return { screen, buttons: { resume, restart: restart ?? leave } };
}
