// The plate over a match whose connection is gone, whose seat went to another tab, or that did not load.
import { make } from '../hud-dom';

/** One plate over everything. It takes no click, so what is open keeps working. The returned function writes the sentence. */
export function showLost(menus: HTMLElement): (sentence: string) => void {
  const root = make(menus, 'div', { 'data-lost': '' });
  const plate = make(root, 'div', { class: 'notice' });
  const says = make(plate, 'p', { role: 'status' });
  return (sentence) => {
    if (says.textContent !== sentence) says.textContent = sentence;
  };
}
