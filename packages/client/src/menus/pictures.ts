// The pictures of the menus, drawn beforehand by `npm run pictures` (tools/menu-pictures.mjs) into assets/menus.
// Relative addresses, as in models.ts.
import list from '../../../../assets/menus/pictures.json';

export interface FigureShape {
  w: number;
  h: number;
  feet: [number, number];
  base: number;
}

const CHAMPIONS = list.champions as unknown as Readonly<Record<string, Partial<Record<'stand' | 'action', FigureShape>>>>;

export function figureShape(id: string, kind: 'stand' | 'action'): FigureShape {
  const shape = CHAMPIONS[id]?.[kind];
  if (!shape) throw new Error(`no ${kind} picture of ${id}`);
  return shape;
}

export function championPicture(id: string, kind: 'stand' | 'action' | 'bust'): string {
  return `menus/${id}-${kind}.webp`;
}

export function arenaPicture(id: string): string {
  return `menus/${id}.webp`;
}

/** The box of a figure whose feet are centred on x and whose lowest point is at y, in drawing pixels. */
export function place(shape: FigureShape, x: number, y: number, scale: number, flipped = false): { left: number; top: number; width: number; height: number } {
  const middle = (shape.feet[0] + shape.feet[1]) / 2;
  return {
    left: x - (flipped ? shape.w - middle : middle) * scale,
    top: y - shape.base * scale,
    width: shape.w * scale,
    height: shape.h * scale,
  };
}
