import type { DailyTask, FocusSession, Settings } from '@kaoyan/contracts';
import { getDurations, getIsoDateKey, nextBreakPhase } from '../../model.js';

const FRESH_MS = 2 * 60_000;

/**
 * Every open device derives the same id for the break after a focus session,
 * so simultaneous starts converge on one timer instead of conflicting.
 */
export function breakTimerId(focusSessionId: string): string {
  const first = (Number.parseInt(focusSessionId[0]!, 16) ^ 8).toString(16);
  return first + focusSessionId.slice(1);
}

export interface PlannedBreak {
  id: string;
  dailyTaskId: string;
  phase: 'short_break' | 'long_break';
  seconds: number;
}

export function planBreak(input: {
  sessions: readonly FocusSession[];
  dailyTasks: readonly Pick<DailyTask, 'id' | 'timerPreset'>[];
  settings: Pick<Settings, 'customFocusMinutes' | 'customShortBreakMinutes' |
    'customLongBreakMinutes' | 'longBreakInterval'>;
  nowMs: number;
}): PlannedBreak | null {
  const completed = input.sessions.filter((session) =>
    session.phase === 'focus' && session.result === 'completed');
  const latest = completed.reduce<FocusSession | null>((best, session) =>
    !best || session.endedAt > best.endedAt ? session : best, null);
  if (!latest?.dailyTaskId || Math.abs(input.nowMs - Date.parse(latest.endedAt)) > FRESH_MS) return null;
  // Anything recorded after it means the person has already moved on.
  if (input.sessions.some((session) =>
    session.id !== latest.id && session.endedAt >= latest.endedAt)) return null;
  const task = input.dailyTasks.find((value) => value.id === latest.dailyTaskId);
  if (!task) return null;
  const day = getIsoDateKey(latest.endedAt);
  const count = completed.filter((session) => getIsoDateKey(session.endedAt) === day).length;
  const phase = nextBreakPhase(count, input.settings.longBreakInterval) as PlannedBreak['phase'];
  const durations = getDurations(input.settings, task.timerPreset);
  return {
    id: breakTimerId(latest.id),
    dailyTaskId: latest.dailyTaskId,
    phase,
    seconds: phase === 'long_break' ? durations.longBreak : durations.shortBreak,
  };
}
