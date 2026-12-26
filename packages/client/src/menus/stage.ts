// The board of the menus: every screen is drawn on 1280 x 720 pixels, which a transform scales with the window.
import { make } from '../hud-dom';

export const STAGE_WIDTH = 1280;
export const STAGE_HEIGHT = 720;

/** `scale`: window pixels for one drawing pixel. `side` and `below`: how far the window reaches past the drawing, left and right, and at the bottom, in drawing pixels. */
export function fitStage(width: number, height: number): { scale: number; side: number; below: number } {
  // A hidden window has no size.
  if (!(width > 0) || !(height > 0)) return { scale: 1, side: 0, below: 0 };
  const scale = Math.min(width / STAGE_WIDTH, height / STAGE_HEIGHT);
  return { scale, side: (width / scale - STAGE_WIDTH) / 2, below: (height / scale - STAGE_HEIGHT) / 2 };
}

/** Writes `--s`, `--side` and `--below` on the root, now and with every `resize`. Called once, it lasts as long as the page. */
export function bindStage(menus: HTMLElement, window: Window): void {
  const fit = () => {
    const { scale, side, below } = fitStage(window.innerWidth, window.innerHeight);
    menus.style.setProperty('--s', String(scale));
    menus.style.setProperty('--side', `${side}px`);
    menus.style.setProperty('--below', `${below}px`);
  };
  fit();
  window.addEventListener('resize', fit);
}

/** Adds a closed screen that covers the window (`data-screen`, `data-visible`), with the board in it. */
export function addScreen(menus: HTMLElement, name: string): { root: HTMLElement; stage: HTMLElement } {
  const root = make(menus, 'div', { 'data-screen': name, 'data-visible': 'false' });
  return { root, stage: make(root, 'div', { 'data-stage': '' }) };
}
