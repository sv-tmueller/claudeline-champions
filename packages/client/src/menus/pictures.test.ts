import { describe, expect, it } from 'vitest';
import { arenaPicture, championPicture, figureShape, place } from './pictures';

describe('the pictures', () => {
  it('names the files under assets as relative addresses', () => {
    expect(championPicture('hargrim', 'stand')).toBe('menus/hargrim-stand.webp');
    expect(arenaPicture('arena01')).toBe('menus/arena01.webp');
  });

  it('places the two figures of the start screen by their feet', () => {
    const left = place(figureShape('hargrim', 'action'), 178, 1010, 0.78);
    const right = place(figureShape('quillon', 'action'), 1240, 838, 0.8, true);
    for (const [box, expected] of [
      [left, [-48.2, -25.8, 519.5, 1042.9]],
      [right, [791.6, 170, 705.6, 675.2]],
    ] as const) {
      expect([box.left, box.top, box.width, box.height].map((value) => Math.round(value * 10) / 10)).toEqual(expected);
    }
  });

  it('knows no shape for a champion without that picture', () => {
    expect(() => figureShape('lumeth', 'action')).toThrow('lumeth');
  });
});
