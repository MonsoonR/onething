import type { FocusSession } from '@kaoyan/contracts';
import { describe, expect, it } from 'vitest';
import { DAILY_ID, dailyTask, settings } from '../../test/fixtures';
import { breakTimerId, planBreak } from './auto-break';

const END = Date.parse('2026-07-13T04:25:00.000Z');

function focus(index: number, overrides: Partial<FocusSession> = {}): FocusSession {
  return {
    id: `0000000${index}-0000-4000-8000-000000000000`,
    dailyTaskId: DAILY_ID, taskTitle: 'Linear algebra', subject: 'math', phase: 'focus',
    plannedSeconds: 1500, effectiveSeconds: 1500,
    startedAt: new Date(END - index * 60_000 - 1_500_000).toISOString(),
    endedAt: new Date(END - index * 60_000).toISOString(),
    result: 'completed', interruptionReason: null, version: 1,
    ...overrides,
  } as FocusSession;
}

const plan = (sessions: FocusSession[], nowMs = END + 1_000) =>
  planBreak({ sessions, dailyTasks: [dailyTask()], settings: settings(), nowMs });

describe('automatic break', () => {
  it('derives one stable, valid id on every device', () => {
    const id = breakTimerId(focus(0).id);
    expect(id).toBe('80000000-0000-4000-8000-000000000000');
    expect(id).toBe(breakTimerId(focus(0).id));
  });

  it('starts a short break after a fresh focus session', () => {
    expect(plan([focus(0)])).toEqual({
      id: breakTimerId(focus(0).id), dailyTaskId: DAILY_ID, phase: 'short_break', seconds: 300,
    });
  });

  it('honours the long break interval', () => {
    expect(plan([0, 1, 2, 3].map((index) => focus(index))))
      .toMatchObject({ phase: 'long_break', seconds: 1200 });
  });

  it('does nothing after an old, interrupted, or already followed session', () => {
    expect(plan([focus(0)], END + 10 * 60_000)).toBeNull();
    expect(plan([focus(0, { result: 'interrupted' })])).toBeNull();
    const after = new Date(END + 500).toISOString();
    expect(plan([focus(0), focus(5, { phase: 'short_break', endedAt: after })])).toBeNull();
    expect(plan([focus(0), focus(5, { result: 'interrupted', endedAt: after })])).toBeNull();
  });
});
