// One of several, as one Tab stop: the champions, the arenas and the scales of a match.
import { make } from '../hud-dom';

export interface ChoiceEntry {
  value: string;
  label: string;
}

export interface Choices {
  readonly root: HTMLElement;
  /** Marks the chosen entry, and greys those that cannot be chosen. Builds nothing. */
  update(value: string, enabled?: (value: string) => boolean): void;
}

/** One of several, as one Tab stop (`role="radiogroup"`): arrow keys move, Enter or a click picks. */
export function addChoices(
  parent: HTMLElement,
  options: {
    label: string;
    /** The attribute that holds an entry's value, like `data-team-size`. */
    mark: string;
    look: 'gallery' | 'maps' | 'scale';
    columns?: number;
    entries: readonly ChoiceEntry[];
    /** Fills a button. Without it the button shows its label. */
    fill?(button: HTMLElement, entry: ChoiceEntry): void;
    pick(value: string): void;
  },
): Choices {
  const root = make(parent, 'div', { class: options.look, role: 'radiogroup', 'aria-label': options.label, 'data-group': '' });
  if (options.columns) root.setAttribute('data-columns', String(options.columns));
  const buttons = options.entries.map((entry) => {
    const button = make(root, 'button', { type: 'button', role: 'radio', [options.mark]: entry.value }) as HTMLButtonElement;
    if (options.fill) options.fill(button, entry);
    else button.textContent = entry.label;
    button.addEventListener('click', () => options.pick(entry.value));
    return button;
  });

  const tabStop = (stop: Element | undefined) => {
    for (const button of buttons) button.tabIndex = button === stop ? 0 : -1;
  };
  const chosen = () => buttons.find((button) => button.getAttribute('aria-checked') === 'true');
  // While the focus is in the group the focused entry is the stop, so Tab always leaves the group.
  root.addEventListener('focusin', (event) => tabStop(event.target as Element));
  root.addEventListener('focusout', (event) => {
    if (!root.contains(event.relatedTarget as Node | null)) tabStop(chosen());
  });

  return {
    root,
    update(value, enabled = () => true) {
      for (const [i, button] of buttons.entries()) {
        const can = enabled(options.entries[i]!.value);
        button.setAttribute('aria-checked', String(options.entries[i]!.value === value));
        button.setAttribute('data-available', String(can));
        button.disabled = !can;
      }
      if (!root.contains(document.activeElement)) tabStop(chosen());
    },
  };
}

/** A scale under its name, as in the row below a screen. */
export function addSetting(
  parent: HTMLElement,
  label: string,
  mark: string,
  entries: readonly ChoiceEntry[],
  pick: (value: string) => void,
): Choices {
  const setting = make(parent, 'div', { class: 'setting' });
  make(setting, 'span', {}, label);
  return addChoices(setting, { label, mark, look: 'scale', entries, pick });
}
