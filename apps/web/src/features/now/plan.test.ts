import { expect, it } from 'vitest';
import { plannedSeconds } from './plan';

const durations = () => ({ focus: 1_500, shortBreak: 300, longBreak: 1_200 });
const task = (target: number, completed = 0, status: 'pending' | 'completed' = 'pending') => ({
  status, pomodoroTarget: target, pomodoroCompleted: completed, timerPreset: '25-5' as const,
});

it('adds the rounds that are left and the breaks between them', () => {
  expect(plannedSeconds([], durations, 4, 0)).toBe(0);
  expect(plannedSeconds([task(1)], durations, 4, 0)).toBe(1_500);
  expect(plannedSeconds([task(3, 1), task(1)], durations, 4, 0)).toBe(3 * 1_500 + 2 * 300);
});

it('skips finished work and uses a long break when one is due', () => {
  expect(plannedSeconds([task(2, 2), task(2, 0, 'completed')], durations, 4, 0)).toBe(0);
  expect(plannedSeconds([task(2)], durations, 4, 3)).toBe(2 * 1_500 + 1_200);
});
