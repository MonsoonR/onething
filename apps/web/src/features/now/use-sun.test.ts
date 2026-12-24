import { expect, it } from 'vitest';
import { sunMotion } from './use-sun';

it('glides through ordinary seconds and jumps after time away', () => {
  expect(sunMotion(0.5, 0.5 - 1 / 1_500, 1_500, false)).toBe('glide');
  expect(sunMotion(0.5, 0.5 - 90 / 1_500, 1_500, false)).toBe('jump');
  expect(sunMotion(0.5, 0.5 - 1 / 1_500, 1_500, true)).toBe('jump');
});
