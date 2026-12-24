import { expect, it } from 'vitest';
import { noiseLoop, readAmbient } from './ambient';

it('reads a saved choice and falls back to silence', () => {
  expect(readAmbient('{"kind":"rain","volume":0.3}')).toEqual({ kind: 'rain', volume: 0.3 });
  expect(readAmbient('{"kind":"other","volume":9}')).toEqual({ kind: 'off', volume: 1 });
  expect(readAmbient(null)).toEqual({ kind: 'off', volume: 0.5 });
  expect(readAmbient('broken')).toEqual({ kind: 'off', volume: 0.5 });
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
