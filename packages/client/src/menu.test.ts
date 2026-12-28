import { describe, expect, it } from 'vitest';
import { Menu, bindMenu } from './menu';

function setup(free = () => true) {
  const calls: string[] = [];
  let open = false;
  const screen = {
    get isOpen() {
      return open;
    },
    open() {
      open = true;
      calls.push('open');
    },
    close() {
      open = false;
      calls.push('close');
    },
  };
  const menu = new Menu(screen, {
    setPaused: (on) => calls.push(`paused:${on}`),
    restart: () => calls.push('restart'),
    releaseInput: () => calls.push('release'),
  });
  const win = new EventTarget();
  const buttons = { resume: new EventTarget(), restart: new EventTarget() };
  const unbind = bindMenu(win, menu, buttons, free);
  return { calls, menu, win, buttons, screen, unbind };
}

function keydown(code: string, repeat = false): Event & { code: string; repeat: boolean } {
  return Object.assign(new Event('keydown', { cancelable: true }), { code, repeat });
}

const click = (): Event => new Event('click');

describe('the menu', () => {
  it('opens paused, with the input released before the screen shows', () => {
    const { menu, calls } = setup();
    expect(menu.isOpen).toBe(false);
    menu.open();
    expect(menu.isOpen).toBe(true);
    expect(calls).toEqual(['paused:true', 'release', 'open']);
    menu.open();
    expect(calls).toHaveLength(3);
  });

  it('resume closes it, releases the input again and unpauses', () => {
    const { menu, calls } = setup();
    menu.resume();
    expect(calls).toEqual([]);
    menu.open();
    calls.length = 0;
    menu.resume();
    expect(menu.isOpen).toBe(false);
    expect(calls).toEqual(['close', 'release', 'paused:false']);
  });

  it('is open as long as its screen is, whoever closed it', () => {
    const { menu, screen } = setup();
    menu.open();
    screen.close();
    expect(menu.isOpen).toBe(false);
  });

  it('restart calls restart exactly once and nothing else', () => {
    const { menu, calls } = setup();
    menu.open();
    calls.length = 0;
    menu.restart();
    expect(calls).toEqual(['restart']);
    expect(menu.isOpen).toBe(true);
  });
});

describe('bindMenu', () => {
  it('opens on Escape and stops the browser default', () => {
    const { menu, win } = setup();
    const event = keydown('Escape');
    win.dispatchEvent(event);
    expect(menu.isOpen).toBe(true);
    expect(event.defaultPrevented).toBe(true);
  });

  it('leaves other keys and a repeated Escape alone', () => {
    const { menu, win } = setup();
    for (const event of [keydown('KeyW'), keydown('Escape', true)]) {
      win.dispatchEvent(event);
      expect(menu.isOpen).toBe(false);
      expect(event.defaultPrevented).toBe(false);
    }
  });

  it('does not open while something else is over the match', () => {
    const { menu, win } = setup(() => false);
    const event = keydown('Escape');
    win.dispatchEvent(event);
    expect(menu.isOpen).toBe(false);
    expect(event.defaultPrevented).toBe(false);
  });

  it('resumes on the Resume button and restarts on the other one', () => {
    const { menu, calls, buttons, win } = setup();
    win.dispatchEvent(keydown('Escape'));
    calls.length = 0;
    buttons.restart.dispatchEvent(click());
    expect(calls).toEqual(['restart']);
    buttons.resume.dispatchEvent(click());
    expect(menu.isOpen).toBe(false);
  });

  it('stops listening after unbind', () => {
    const { menu, win, buttons, unbind } = setup();
    unbind();
    win.dispatchEvent(keydown('Escape'));
    expect(menu.isOpen).toBe(false);
    menu.open();
    buttons.resume.dispatchEvent(click());
    expect(menu.isOpen).toBe(true);
  });
});
