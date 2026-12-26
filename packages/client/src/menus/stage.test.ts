import { describe, expect, it } from 'vitest';
import { fitStage } from './stage';

describe('fitStage', () => {
  it('leaves nothing over in a window of the drawing or of its shape', () => {
    expect(fitStage(1280, 720)).toEqual({ scale: 1, side: 0, below: 0 });
    expect(fitStage(1920, 1080)).toEqual({ scale: 1.5, side: 0, below: 0 });
  });

  it('says how far a wide or a tall window reaches past the drawing', () => {
    const wide = fitStage(2560, 1080);
    expect([wide.scale, wide.below]).toEqual([1.5, 0]);
    expect(wide.side).toBeCloseTo(213.3, 1);
    expect(fitStage(1000, 1000)).toEqual({ scale: 0.78125, side: 0, below: 280 });
  });

  it('gives finite numbers for a window without a size', () => {
    expect(Object.values(fitStage(0, 0)).every(Number.isFinite)).toBe(true);
  });
});
