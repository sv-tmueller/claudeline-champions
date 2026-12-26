import { describe, expect, it } from 'vitest';
import { step } from './keys';

describe('step', () => {
  it('goes on with right and down, back with left and up, round both ends', () => {
    expect([step('ArrowRight', 0, 3), step('ArrowDown', 1, 3)]).toEqual([1, 2]);
    expect([step('ArrowLeft', 2, 3), step('ArrowUp', 1, 3)]).toEqual([1, 0]);
    expect([step('ArrowDown', 2, 3), step('ArrowUp', 0, 3)]).toEqual([0, 2]);
  });

  it('goes a row up and down in a grid of three columns', () => {
    expect([step('ArrowDown', 1, 9, 3), step('ArrowUp', 4, 9, 3), step('ArrowRight', 1, 9, 3)]).toEqual([4, 1, 2]);
    expect([step('ArrowDown', 7, 9, 3), step('ArrowUp', 1, 9, 3)]).toEqual([1, 7]);
  });

  it('jumps to the first and the last', () => {
    expect([step('Home', 2, 4), step('End', 1, 4)]).toEqual([0, 3]);
  });

  it('leaves other keys alone, and keeps one entry alone', () => {
    expect(step('Tab', 0, 3)).toBe(-1);
    expect([step('ArrowRight', 0, 1), step('ArrowUp', 0, 1)]).toEqual([0, 0]);
  });
});
