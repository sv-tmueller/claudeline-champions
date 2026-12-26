// Every ability of a champion with its EX form, their texts and all their numbers, on a screen of its own.
import type { KitDef } from '@claudeline/sim';
import type { Bindings } from '../bindings';
import { buildGlyphSvg } from '../glyph-svg';
import { make } from '../hud-dom';
import { kitPanelLines } from '../kit-panel';
import { championName } from '../roster';
import { slotKey } from './abilities';
import { addButton } from './parts';
import type { Screen, Screens } from './screens';

export interface NumbersScreen {
  readonly screen: Screen;
  update(champion: string, bindings: Bindings): void;
}

/** A closed screen with every ability, its EX form, their texts and all their numbers. Back and Escape close it. */
export function addNumbers(screens: Screens, kits: readonly KitDef[]): NumbersScreen {
  const screen: Screen = screens.add('numbers', { back: () => screen.close() });
  const head = make(screen.stage, 'header', { class: 'abs head' });
  addButton(head, 'back', 'Back', 'quiet').addEventListener('click', () => screen.close());
  const title = make(head, 'h1', {});
  const table = make(screen.stage, 'div', { class: 'abs table', 'data-part': 'kit-panel' });

  return {
    screen,
    update(champion, bindings) {
      title.textContent = `${championName(champion)}, all numbers`;
      table.setAttribute('data-kit', champion);
      table.replaceChildren();
      for (const line of kitPanelLines(champion, kits)) {
        const section = make(table, 'section', { 'data-part': 'ability', 'data-kit-slot': line.slot, 'data-ex': String(line.ex) });
        const heading = make(section, 'h3', {});
        if (line.glyph) buildGlyphSvg(heading, line.glyph);
        // The key says which is the EX form.
        make(heading, 'span', { 'data-part': 'name' }, line.ex ? line.name.replace(/ EX$/, '') : line.name);
        make(heading, 'b', { 'data-part': 'key' }, `${line.ex ? 'Shift + ' : ''}${slotKey(line.slot, bindings)}`);
        make(section, 'p', { 'data-part': 'text' }, line.text);
        const numbers = make(section, 'p', { class: 'nums' });
        for (const row of line.rows) {
          const stat = make(numbers, 'span', { 'data-part': 'stat' });
          make(stat, 'span', { 'data-part': 'label' }, row.label);
          stat.append(' ');
          make(stat, 'b', { 'data-part': 'value' }, row.value);
          numbers.append(' ');
        }
      }
    },
  };
}
