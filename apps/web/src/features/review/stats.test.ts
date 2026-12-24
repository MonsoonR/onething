import type { FocusSession } from '@kaoyan/contracts';
import { expect, it } from 'vitest';
import { weekDays, weekReview, weekStart } from './stats';

function session(day: number, seconds: number, overrides: Partial<FocusSession> = {}): FocusSession {
  return {
    id: crypto.randomUUID(), phase: 'focus', subject: 'math', result: 'completed',
    effectiveSeconds: seconds, startedAt: new Date(2026, 6, day, 23, 30).toISOString(),
    interruptionReason: null, ...overrides,
  } as FocusSession;
}

it('starts weeks on Monday, including on a Sunday', () => {
  expect(weekDays(weekStart(new Date(2026, 6, 19, 12)))[0]).toBe('2026-07-13');
  expect(weekDays(weekStart(new Date(2026, 6, 13, 0)), )[6]).toBe('2026-07-19');
  expect(weekDays(weekStart(new Date(2026, 6, 13), -1))[0]).toBe('2026-07-06');
});

it('totals focus by local day, subject and interruption', () => {
  const review = weekReview([
    session(13, 1500),
    session(14, 600, { subject: '写作', result: 'interrupted', interruptionReason: '临时有事' }),
    session(14, 300, { result: 'interrupted', interruptionReason: '任务已完成' }),
    session(14, 300, { phase: 'short_break' }),
    session(20, 1500),
  ], weekStart(new Date(2026, 6, 15)));
  expect(review.totalSeconds).toBe(2400);
  expect(review.completed).toBe(1);
  expect(review.days.map((day) => day.seconds)).toEqual([1500, 900, 0, 0, 0, 0, 0]);
  expect(review.subjects).toEqual([{ name: '数学', value: 1800 }, { name: '写作', value: 600 }]);
  expect(review.interruptions).toEqual([{ name: '临时有事', value: 1 }]);
});
