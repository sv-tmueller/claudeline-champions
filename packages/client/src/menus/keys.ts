// The arrow keys of the menus: they move inside a group, Tab goes on to the next one.

/** Where a key leads from entry `at` of `count`: arrows, Home and End, round the ends. -1 for any other key. */
export function step(key: string, at: number, count: number, columns = 1): number {
  const by: Readonly<Record<string, number>> = {
    ArrowRight: 1,
    ArrowLeft: -1,
    ArrowDown: columns,
    ArrowUp: -columns,
    Home: -at,
    End: count - 1 - at,
  };
  const move = Object.hasOwn(by, key) ? by[key]! : undefined;
  return move === undefined ? -1 : (((at + move) % count) + count) % count;
}

/** Arrow keys move the focus between the enabled buttons of the `[data-group]` around it (`data-columns` for a grid). */
export function bindGroups(menus: HTMLElement): void {
  menus.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || !(event.target instanceof HTMLButtonElement)) return;
    const group = event.target.closest<HTMLElement>('[data-group]');
    if (!group) return;
    const buttons = [...group.querySelectorAll<HTMLButtonElement>('button:enabled')];
    const from = buttons.indexOf(event.target);
    if (from < 0) return;
    const to = step(event.key, from, buttons.length, Number(group.dataset['columns']) || 1);
    if (to < 0) return;
    event.preventDefault();
    buttons[to]!.focus();
  });
}
