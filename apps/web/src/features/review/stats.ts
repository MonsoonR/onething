import type { FocusSession } from '@kaoyan/contracts';
import { getDateKey, getIsoDateKey, subjectLabel } from '../../model.js';

export function weekStart(now: Date, offset = 0): Date {
  const mondayDistance = (now.getDay() + 6) % 7;
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - mondayDistance + offset * 7);
}

export function weekDays(start: Date): string[] {
  return Array.from({ length: 7 }, (_, index) =>
    getDateKey(new Date(start.getFullYear(), start.getMonth(), start.getDate() + index)));
}

function ranked(entries: Iterable<[string, number]>, add = new Map<string, number>()) {
  for (const [name, value] of entries) add.set(name, (add.get(name) ?? 0) + value);
  return [...add].map(([name, value]) => ({ name, value }))
    .sort((left, right) => right.value - left.value || left.name.localeCompare(right.name));
}

export function weekReview(sessions: readonly FocusSession[], start: Date) {
  const keys = weekDays(start);
  const focus = sessions.filter((session) =>
    session.phase === 'focus' && keys.includes(getIsoDateKey(session.startedAt)));
  const days = keys.map((key) => ({
    key,
    seconds: focus.filter((session) => getIsoDateKey(session.startedAt) === key)
      .reduce((sum, session) => sum + session.effectiveSeconds, 0),
  }));
  return {
    days,
    sessions: focus,
    totalSeconds: days.reduce((sum, day) => sum + day.seconds, 0),
    completed: focus.filter((session) => session.result === 'completed').length,
    subjects: ranked(focus.filter((session) => session.effectiveSeconds > 0)
      .map((session) => [subjectLabel(session.subject), session.effectiveSeconds])),
    interruptions: ranked(focus
      .filter((session) => session.result !== 'completed' && session.interruptionReason &&
        session.interruptionReason !== '任务已完成')
      .map((session) => [session.interruptionReason!, 1])),
  };
}
