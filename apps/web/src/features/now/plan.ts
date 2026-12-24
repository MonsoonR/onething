import type { DailyTask } from '@kaoyan/contracts';
import { nextBreakPhase } from '../../model.js';

type Planned = Pick<DailyTask, 'status' | 'pomodoroTarget' | 'pomodoroCompleted' | 'timerPreset'>;
type Durations = { focus: number; shortBreak: number; longBreak: number };

/** Seconds until every open task reaches its estimate, breaks in between included. */
export function plannedSeconds(
  tasks: readonly Planned[],
  durationsOf: (preset: DailyTask['timerPreset']) => Durations,
  interval: number,
  completedToday: number,
): number {
  const rounds = tasks.filter((task) => task.status !== 'completed').flatMap((task) =>
    Array.from({ length: Math.max(0, task.pomodoroTarget - task.pomodoroCompleted) }, () => durationsOf(task.timerPreset)));
  return rounds.reduce((sum, durations, index) => {
    if (index === rounds.length - 1) return sum + durations.focus;
    const long = nextBreakPhase(completedToday + index + 1, interval) === 'long_break';
    return sum + durations.focus + (long ? durations.longBreak : durations.shortBreak);
  }, 0);
}
