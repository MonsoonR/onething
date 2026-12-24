import { expect, it } from 'vitest';
import { landing } from './use-reorder';

it('lands past the rows whose middle it has crossed', () => {
  const rows = [0, 56, 112, 168].map((top) => ({ top, height: 56 }));
  expect(landing(rows, 0, 20)).toBe(0);
  expect(landing(rows, 0, 60)).toBe(1);
  expect(landing(rows, 0, 500)).toBe(3);
  expect(landing(rows, 3, -60)).toBe(2);
  expect(landing(rows, 3, -500)).toBe(0);
});
