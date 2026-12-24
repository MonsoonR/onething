import type { DailyTask } from '@kaoyan/contracts';
import { getDateKey } from '../../model.js';

const LOOKBACK_DAYS = 7;

/** Unfinished tasks from the most recent planned day that are not on today's list. */
export function findLeftovers(
  dailyTasks: readonly DailyTask[],
  now: Date,
): { date: string; label: string; tasks: DailyTask[] } | null {
  const today = getDateKey(now);
  const earliest = getDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - LOOKBACK_DAYS));
  const date = dailyTasks
    .map((task) => task.date)
    .filter((value) => value < today && value >= earliest)
    .sort().at(-1);
  if (!date) return null;
  const same = (left: DailyTask, right: DailyTask) =>
    left.title === right.title && left.subject === right.subject;
  const current = dailyTasks.filter((task) => task.date === today);
  const tasks = dailyTasks.filter((task) =>
    task.date === date && task.status !== 'completed' && task.status !== 'active' &&
    !current.some((other) => same(task, other)));
  if (!tasks.length) return null;
  const yesterday = getDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const [, month, day] = date.split('-').map(Number);
  return { date, label: date === yesterday ? '昨天' : `${month} 月 ${day} 日`, tasks };
}

export function remainingTarget(task: Pick<DailyTask, 'pomodoroTarget' | 'pomodoroCompleted'>): number {
  return Math.max(1, task.pomodoroTarget - task.pomodoroCompleted);
}
