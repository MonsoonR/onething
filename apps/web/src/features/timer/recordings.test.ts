import { expect, it } from 'vitest';
import { findGrains, scatter, seamless, strengthOf, thunderLoop, THUNDER_SECONDS } from './recordings';

const RATE = 1_000;

it('joins the end of a recording to its start', () => {
  const samples = Float32Array.from({ length: 5_000 }, (_, index) => index / 5_000);
  const loop = seamless(samples, 500);
  expect(loop.length).toBe(4_500);
  // The first sample continues from the last one, and after the blend nothing has changed.
  expect(loop[0]).toBeCloseTo(loop[4_499]!, 2);
  expect(loop[500]).toBe(samples[500]);
  expect(loop[4_499]).toBe(samples[4_499]);
});

it('spreads one clap over a long loop, the second softer than the first', () => {
  const clap = new Float32Array(8_000).fill(0.5);
  const loop = thunderLoop(clap, RATE);
  const at = (seconds: number) => loop[seconds * RATE]!;
  expect(loop.length).toBe(THUNDER_SECONDS * RATE);
  expect([at(0), at(4.9), at(20), at(47.9)]).toEqual([0, 0, 0, 0]);
  expect(at(6)).toBeCloseTo(0.5);
  expect(at(30)).toBeCloseTo(0.3);
});

it('knows when a recording is strong, for the picture', () => {
  // Quiet, then a wave from second 4 to 6.
  const samples = Float32Array.from({ length: 10_000 }, (_, index) =>
    (index % 2 ? 1 : -1) * (index >= 4_000 && index < 6_000 ? 0.8 : 0.1));
  const strength = strengthOf(samples, RATE);
  expect(strength).toHaveLength(20);
  expect(Math.max(...strength)).toBe(strength[9]);
  expect(strength[9]).toBeCloseTo(1);
  expect(strength[0]).toBeCloseTo(0);
  expect(strengthOf(new Float32Array(2_000), RATE)).toEqual([0, 0, 0, 0]);
});

it('cuts single pops out of a recording and scatters them', () => {
  let seed = 5;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const rate = 8_000;
  const samples = Float32Array.from({ length: rate * 4 }, () => (random() - 0.5) * 0.02);
  // Two pops in the hiss.
  for (const at of [9_600, 20_000]) for (let index = 0; index < 40; index += 1) samples[at + index] = (index % 2 ? 1 : -1) * 0.5;
  const starts = findGrains(samples, rate, 0.1);
  expect(starts).toHaveLength(2);
  for (const at of [9_600, 20_000]) expect(starts.some((start) => Math.abs(start - at) <= 64)).toBe(true);
  const [left, right] = scatter(samples, starts, rate, { seconds: 0.1, every: 2, loop: 5, random });
  expect(left).toHaveLength(rate * 5);
  const loud = (side: Float32Array) => side.filter((value) => Math.abs(value) > 0.02).length / side.length;
  // Mostly silence, on both sides.
  for (const side of [left, right]) {
    expect(loud(side)).toBeGreaterThan(0);
    expect(loud(side)).toBeLessThan(0.1);
    expect(Math.max(...side.map(Math.abs))).toBeLessThanOrEqual(1);
  }
  expect(scatter(samples, [], rate, { seconds: 0.1, every: 2, loop: 1 })[0].every((value) => value === 0)).toBe(true);
});
