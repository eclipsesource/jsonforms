import { describe, expect, it } from 'vitest';
import { sliderState } from '../../../src/controls/sliderState';

describe('slider schema values', () => {
  it('uses zero-based multiples when the minimum and maximum are off-grid', () => {
    const slider = sliderState(
      { type: 'integer', minimum: 1, maximum: 9, multipleOf: 2, default: 2 },
      2,
    );

    expect(slider).toMatchObject({
      minimum: 2,
      maximum: 8,
      step: 2,
      position: 2,
    });
    expect(slider.accepts(3)).toBe(false);
    expect(slider.accepts(4)).toBe(true);
    expect(slider.accepts(9)).toBe(false);
  });

  it('honors exclusive decimal bounds and keeps existing invalid data distinct', () => {
    const slider = sliderState(
      {
        type: 'number',
        exclusiveMinimum: -0.4,
        exclusiveMaximum: 0.4,
        multipleOf: 0.2,
      },
      0.1,
    );

    expect(slider).toMatchObject({
      minimum: -0.2,
      maximum: 0.2,
      step: 0.2,
      invalid: true,
    });
    expect(slider.accepts(-0.4)).toBe(false);
    expect(slider.accepts(-0.2)).toBe(true);
    expect(slider.accepts(0.1)).toBe(false);
  });
});
