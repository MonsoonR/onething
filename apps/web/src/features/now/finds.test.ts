import { expect, it } from 'vitest';
import { FINDS, finishedSessions, foundBy } from './finds';

it('counts only focus sessions that were finished', () => {
  expect(finishedSessions([
    { phase: 'focus', result: 'completed' },
    { phase: 'focus', result: 'exited' },
    { phase: 'short_break', result: 'completed' },
  ] as Parameters<typeof finishedSessions>[0])).toBe(1);
});

it('adds one thing at a time and never takes one away', () => {
  expect(foundBy(0)).toEqual([]);
  expect(foundBy(1).map((find) => find.id)).toEqual(['boat']);
  expect(foundBy(9)).toHaveLength(3);
  expect(foundBy(500)).toHaveLength(FINDS.length);
});
