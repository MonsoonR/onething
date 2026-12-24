import type { FocusSession } from '@kaoyan/contracts';

/** What turns up on the sea, and how many finished focus sessions bring it. */
export const FINDS = [
  { id: 'boat', name: '小船', one: '一条小船', need: 1 },
  { id: 'gulls', name: '海鸥', one: '两只海鸥', need: 3 },
  { id: 'buoy', name: '浮标', one: '一个浮标', need: 6 },
  { id: 'lighthouse', name: '灯塔', one: '一座灯塔', need: 10 },
  { id: 'whale', name: '鲸鱼', one: '一头鲸鱼', need: 15 },
  { id: 'island', name: '小岛', one: '一座小岛', need: 21 },
  { id: 'balloon', name: '热气球', one: '一只热气球', need: 28 },
  { id: 'meteor', name: '流星', one: '两颗流星', need: 36 },
] as const;
export type Find = typeof FINDS[number];

/** The sea is worked out from the focus records, so it is the same on every device. */
export function finishedSessions(sessions: readonly Pick<FocusSession, 'phase' | 'result'>[]): number {
  return sessions.filter((session) => session.phase === 'focus' && session.result === 'completed').length;
}

export function foundBy(count: number): Find[] {
  return FINDS.filter((find) => find.need <= count);
}
