import { expect, it } from 'vitest';
import { between, noiseLoop, readAmbient, wordFor } from './ambient';

it('reads a saved mix, including one sound from the first version', () => {
  expect(readAmbient('{"rain":0.3,"waves":0.8}')).toEqual({ rain: 0.3, waves: 0.8 });
  expect(readAmbient('{"kind":"rain","volume":0.3}')).toEqual({ rain: 0.3 });
  expect(readAmbient('{"kind":"off","volume":0.3}')).toEqual({});
  expect(readAmbient('{"other":1,"white":9,"brown":"loud"}')).toEqual({ white: 1 });
  expect(readAmbient(null)).toEqual({});
  expect(readAmbient('broken')).toEqual({});
});

it('makes noise that neither clips nor jumps where it loops', () => {
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (const color of ['white', 'brown'] as const) {
    const loop = noiseLoop(8_000, color, random);
    expect(loop.reduce((max, value) => Math.max(max, Math.abs(value)), 0)).toBeLessThan(1);
    if (color === 'brown') {
      const step = loop.reduce((max, value, index) =>
        index ? Math.max(max, Math.abs(value - loop[index - 1]!)) : 0, 0);
      expect(Math.abs(loop[0]! - loop[loop.length - 1]!)).toBeLessThanOrEqual(step);
    }
  }
});

it('names how strong the weather is, and lets layers in gradually', () => {
  expect([0.05, 0.4, 0.6, 1].map((volume) => wordFor('fire', volume))).toEqual(['余烬', '小火', '旺火', '大火']);
  const grows = between(0.4, 0.8);
  expect([0, 0.4, 0.6, 0.8, 1].map(grows).map((value) => Number(value.toFixed(2)))).toEqual([0, 0, 0.5, 1, 1]);
});
