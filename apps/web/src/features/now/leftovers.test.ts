import { expect, it } from 'vitest';
import { dailyTask } from '../../test/fixtures';
import { findLeftovers, remainingTarget } from './leftovers';

const now = new Date(2026, 6, 14, 9);

it('offers unfinished tasks from the latest planned day', () => {
  const found = findLeftovers([
    dailyTask({ id: 'a', title: '未完成' }),
    dailyTask({ id: 'b', title: '已完成', status: 'completed' }),
    dailyTask({ id: 'c', title: '更早', date: '2026-07-12' }),
  ], now);
  expect(found?.label).toBe('昨天');
  expect(found?.tasks.map((task) => task.title)).toEqual(['未完成']);
});

it('leaves out tasks that are already on today\'s list and old days', () => {
  expect(findLeftovers([
    dailyTask({ id: 'a' }), dailyTask({ id: 'b', date: '2026-07-14' }),
  ], now)).toBeNull();
  expect(findLeftovers([dailyTask({ date: '2026-07-01' })], now)).toBeNull();
});

it('carries only the remaining estimate', () => {
  expect(remainingTarget({ pomodoroTarget: 4, pomodoroCompleted: 1 })).toBe(3);
  expect(remainingTarget({ pomodoroTarget: 2, pomodoroCompleted: 2 })).toBe(1);
});
