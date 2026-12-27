import type {
  ActiveTimer,
  CompleteTimerRequest,
  ExitTimerRequest,
  FocusSession,
  PauseTimerRequest,
  ResumeTimerRequest,
  StartTimerRequest,
} from '@kaoyan/contracts';
import {
  defaultChangeLogWriter,
  type ChangeLogWriter,
  type ServiceDependencies,
} from './common';
import {
  getFocusSession,
  insertFocusSession,
  type NewFocusSession,
} from './focus-sessions';
import {
  StaleTimerVersionError,
  TimerError,
} from './timer-errors';
import { StaleVersionError } from './errors';
import {
  activeTimerSelect,
  serializeActiveTimer,
  type ActiveTimerRow,
} from './timer-serialization';

interface DailyTaskRow {
  id: string;
  title: string;
  subject: string;
  pomodoro_target: number;
  pomodoro_completed: number;
  status: 'pending' | 'active' | 'awaiting_confirmation' | 'completed';
  version: number;
  deleted_at: number | null;
}

export interface TimerDependencies extends ServiceDependencies {
  insertSession?: typeof insertFocusSession;
}

/** How far two devices' clocks may disagree before two sessions count as being at the same time. */
const OVERLAP_TOLERANCE_MS = 10_000;

/** One thing a device did to a timer, and when that was in server time. */
export interface TimerStep {
  type: 'timerPause' | 'timerResume' | 'timerComplete' | 'timerExit';
  at: number;
  reason: string | null;
}

export interface StartTimerResult {
  outcome: 'started' | 'existing';
  timer: ActiveTimer;
  serverTime: string;
}

export interface FinalizationResult {
  outcome: 'finalized' | 'alreadyFinalized';
  focusSession: FocusSession;
  serverTime: string;
}

export function createTimerService(deps: TimerDependencies) {
  const write: ChangeLogWriter = deps.writeChange ?? defaultChangeLogWriter;
  const insertSession = deps.insertSession ?? insertFocusSession;
  const getTimerRow = (userId: string, id: string) =>
    deps.sqlite
      .prepare(`${activeTimerSelect} WHERE id=? AND user_id=?`)
      .get(id, userId) as ActiveTimerRow | undefined;
  const getLiveTimerRow = (userId: string) =>
    deps.sqlite
      .prepare(`${activeTimerSelect} WHERE user_id=? AND deleted_at IS NULL`)
      .get(userId) as ActiveTimerRow | undefined;
  const getDaily = (userId: string, id: string) =>
    deps.sqlite
      .prepare(`SELECT id,title,subject,pomodoro_target,pomodoro_completed,
        status,version,deleted_at FROM daily_tasks WHERE id=? AND user_id=?`)
      .get(id, userId) as DailyTaskRow | undefined;
  const serverNow = () => {
    const date = deps.now();
    return { milliseconds: date.getTime(), iso: date.toISOString() };
  };
  const writeTimer = (
    userId: string,
    timer: ActiveTimer,
    changeType: 'upsert' | 'delete',
    changedAt: number,
  ) =>
    write(deps.sqlite, {
      userId,
      entityType: 'activeTimer',
      entityId: timer.id,
      version: timer.version,
      changeType,
      payload: changeType === 'delete' ? null : timer,
      changedAt,
    });
  const writeDaily = (userId: string, dailyTaskId: string, changedAt: number) => {
    const row = deps.sqlite
      .prepare(`SELECT id,source_task_id,date,title,subject,pomodoro_target,
        pomodoro_completed,timer_preset,status,sort_order,completed_at,version,
        created_at,updated_at,deleted_at FROM daily_tasks WHERE id=? AND user_id=?`)
      .get(dailyTaskId, userId) as Record<string, unknown> | undefined;
    if (!row) throw new TimerError('DAILY_TASK_NOT_AVAILABLE');
    const payload = {
      id: row.id,
      sourceTaskId: row.source_task_id,
      date: row.date,
      title: row.title,
      subject: row.subject,
      pomodoroTarget: row.pomodoro_target,
      pomodoroCompleted: row.pomodoro_completed,
      timerPreset: row.timer_preset,
      status: row.status,
      sortOrder: row.sort_order,
      completedAt:
        row.completed_at === null
          ? null
          : new Date(row.completed_at as number).toISOString(),
      version: row.version as number,
      createdAt: new Date(row.created_at as number).toISOString(),
      updatedAt: new Date(row.updated_at as number).toISOString(),
      deletedAt:
        row.deleted_at === null
          ? null
          : new Date(row.deleted_at as number).toISOString(),
    };
    write(deps.sqlite, {
      userId,
      entityType: 'dailyTask',
      entityId: dailyTaskId,
      version: row.version as number,
      changeType: 'upsert',
      payload,
      changedAt,
    });
  };
  const requireLive = (userId: string, timerId: string) => {
    const row = getTimerRow(userId, timerId);
    if (!row || row.deleted_at !== null) throw new TimerError('TIMER_NOT_ACTIVE');
    return row;
  };
  const requireVersion = (
    row: ActiveTimerRow,
    expectedVersion: number,
    nowIso: string,
  ) => {
    if (row.version !== expectedVersion) {
      const current = serializeActiveTimer(row);
      throw new StaleTimerVersionError(row.version, current, nowIso);
    }
  };
  const assertServerTimeNotMovedBackwards = (
    row: ActiveTimerRow,
    nowMilliseconds: number,
  ) => {
    if (nowMilliseconds < row.updated_at)
      throw new TimerError('SERVER_TIME_MOVED_BACKWARDS');
  };
  const assertTimerUpdateApplied = (
    userId: string,
    timerId: string,
    expectedVersion: number,
    changes: number,
    serverTime: string,
  ) => {
    if (changes === 1) return;
    const current = getTimerRow(userId, timerId);
    if (!current || current.deleted_at !== null)
      throw new TimerError('TIMER_NOT_ACTIVE');
    if (current.version !== expectedVersion)
      throw new StaleTimerVersionError(
        current.version,
        serializeActiveTimer(current),
        serverTime,
      );
    throw new TimerError('INVALID_TIMER_STATE');
  };
  const assertDailyUpdateApplied = (
    userId: string,
    dailyTaskId: string,
    expectedVersion: number,
    changes: number,
    staleVersionError: boolean,
  ) => {
    if (changes === 1) return;
    const current = getDaily(userId, dailyTaskId);
    if (!current || current.deleted_at !== null)
      throw new TimerError('DAILY_TASK_NOT_AVAILABLE');
    if (staleVersionError && current.version !== expectedVersion)
      throw new StaleVersionError(current.version);
    throw new TimerError('INVALID_DAILY_TASK_STATE');
  };
  const finalized = (
    userId: string,
    timerId: string,
    requested: 'completed' | 'interrupted',
    serverTime: string,
  ): FinalizationResult | null => {
    const session = getFocusSession(deps.sqlite, userId, timerId);
    if (!session) return null;
    if (session.result !== requested)
      throw new TimerError('TIMER_ALREADY_FINALIZED');
    return { outcome: 'alreadyFinalized', focusSession: session, serverTime };
  };

  /** When something happened: never in the future, and never before what came first. */
  const occurred = (at: number | undefined, now: number, earliest = 0) =>
    Math.max(earliest, Math.min(at ?? now, now));
  /** Whether another device was already focusing for some of this time. */
  const overlapsFocus = (userId: string, id: string, from: number, until: number) =>
    deps.sqlite.prepare(`SELECT 1 FROM focus_sessions WHERE user_id=? AND id<>? AND phase='focus'
      AND deleted_at IS NULL AND ended_at>? AND started_at<? LIMIT 1`)
      .get(userId, id, from + OVERLAP_TOLERANCE_MS, until - OVERLAP_TOLERANCE_MS) !== undefined;

  const finalize = (
    userId: string,
    timerId: string,
    input: CompleteTimerRequest | ExitTimerRequest,
    result: 'completed' | 'interrupted',
    at?: number,
  ): FinalizationResult =>
    deps.sqlite.transaction(() => {
      const now = serverNow();
      const prior = finalized(userId, timerId, result, now.iso);
      if (prior) return prior;
      const row = requireLive(userId, timerId);
      requireVersion(row, input.expectedVersion, now.iso);
      assertServerTimeNotMovedBackwards(row, now.milliseconds);
      if (result === 'completed') {
        if (row.status !== 'running') throw new TimerError('INVALID_TIMER_STATE');
        if (now.milliseconds < row.target_end_at)
          throw new TimerError('TIMER_NOT_ELAPSED');
      }
      const interruptionReason =
        result === 'interrupted'
          ? (input as ExitTimerRequest).reason
          : row.interruption_reason;
      const leftAt = occurred(at, now.milliseconds, row.paused_at ?? row.started_at);
      const reference =
        row.status === 'paused' ? (row.paused_at as number) : leftAt;
      const secondsRemaining = Math.ceil(
        Math.max(0, row.target_end_at - reference) / 1000,
      );
      const effectiveSeconds =
        result === 'completed'
          ? row.planned_seconds
          : Math.max(
              0,
              Math.min(row.planned_seconds, row.planned_seconds - secondsRemaining),
            );

      if (row.phase === 'focus') {
        const daily = getDaily(userId, row.daily_task_id);
        if (!daily || daily.deleted_at !== null)
          throw new TimerError('DAILY_TASK_NOT_AVAILABLE');
        if (daily.status !== 'active')
          throw new TimerError('INVALID_DAILY_TASK_STATE');
        if (result === 'completed') {
          const completed = daily.pomodoro_completed + 1;
          const status =
            completed >= daily.pomodoro_target
              ? 'awaiting_confirmation'
              : 'pending';
          const updated = deps.sqlite.prepare(`UPDATE daily_tasks SET pomodoro_completed=?,
            status=?,completed_at=NULL,version=version+1,updated_at=?
            WHERE id=? AND user_id=? AND version=? AND status='active'
              AND deleted_at IS NULL`).run(
            completed,status,now.milliseconds,row.daily_task_id,userId,daily.version,
          );
          assertDailyUpdateApplied(
            userId,
            row.daily_task_id,
            daily.version,
            updated.changes,
            false,
          );
        } else {
          const updated = deps.sqlite.prepare(`UPDATE daily_tasks SET status='pending',
            completed_at=NULL,version=version+1,updated_at=?
            WHERE id=? AND user_id=? AND version=? AND status='active'
              AND deleted_at IS NULL`).run(
            now.milliseconds,row.daily_task_id,userId,daily.version,
          );
          assertDailyUpdateApplied(
            userId,
            row.daily_task_id,
            daily.version,
            updated.changes,
            false,
          );
        }
        writeDaily(userId, row.daily_task_id, now.milliseconds);
      }

      const sessionInput: NewFocusSession = {
        id: row.id,
        userId,
        dailyTaskId: row.daily_task_id,
        taskTitle: row.task_title,
        subject: row.subject,
        phase: row.phase,
        plannedSeconds: row.planned_seconds,
        effectiveSeconds,
        startedAt: row.started_at,
        // A device may report the end long after it, such as once a tablet is unlocked.
        endedAt: result === 'completed' ? row.target_end_at : leftAt,
        recordedAt: now.milliseconds,
        result,
        interruptionReason,
      };
      const session = insertSession(deps.sqlite, sessionInput);
      write(deps.sqlite, {
        userId,
        entityType: 'focusSession',
        entityId: session.id,
        version: 1,
        changeType: 'upsert',
        payload: session,
        changedAt: now.milliseconds,
      });
      const deleted = deps.sqlite.prepare(`UPDATE active_timer SET interruption_reason=?,
        version=version+1,updated_at=?,deleted_at=? WHERE id=? AND user_id=?
        AND version=? AND status=? AND deleted_at IS NULL`).run(
        interruptionReason,now.milliseconds,now.milliseconds,timerId,userId,
        row.version,row.status,
      );
      assertTimerUpdateApplied(
        userId,
        timerId,
        row.version,
        deleted.changes,
        now.iso,
      );
      const deletedRow = getTimerRow(userId, timerId);
      if (!deletedRow) throw new TimerError('TIMER_NOT_ACTIVE');
      writeTimer(
        userId,
        serializeActiveTimer(deletedRow),
        'delete',
        now.milliseconds,
      );
      return {
        outcome: 'finalized' as const,
        focusSession: session,
        serverTime: now.iso,
      };
    })();

  return {
    getTimerVersion(userId: string, timerId: string) {
      return getTimerRow(userId, timerId)?.version ?? null;
    },
    getActiveTimer(userId: string) {
      const now = serverNow();
      const row = getLiveTimerRow(userId);
      return {
        timer: row ? serializeActiveTimer(row) : null,
        serverTime: now.iso,
      };
    },
    /** `at` is when the person pressed start, `until` when the session was over if that is known. */
    startTimer(userId: string, input: StartTimerRequest, at?: number, until?: number): StartTimerResult {
      return deps.sqlite.transaction(() => {
        const now = serverNow();
        const startedAt = occurred(at, now.milliseconds);
        const targetEndAt = startedAt + input.plannedSeconds * 1000;
        const current = getLiveTimerRow(userId);
        if (current)
          return {
            outcome: 'existing' as const,
            timer: serializeActiveTimer(current),
            serverTime: now.iso,
          };
        if (
          getTimerRow(userId, input.id) ||
          getFocusSession(deps.sqlite, userId, input.id)
        )
          throw new TimerError('TIMER_ID_ALREADY_USED');
        const daily = getDaily(userId, input.dailyTaskId);
        if (!daily || daily.deleted_at !== null)
          throw new TimerError('DAILY_TASK_NOT_AVAILABLE');
        if (daily.version !== input.dailyTaskVersion)
          throw new StaleVersionError(daily.version);
        // A break never changes the task, so it may follow a task that has
        // reached its target or was already completed.
        if (input.phase === 'focus' && daily.status !== 'pending')
          throw new TimerError('INVALID_DAILY_TASK_STATE');
        if (input.phase === 'focus' && overlapsFocus(
          userId, input.id, startedAt, Math.min(until ?? targetEndAt, now.milliseconds),
        )) throw new TimerError('TIMER_OVERLAPS_SESSION');
        if (input.phase === 'focus') {
          const updated = deps.sqlite.prepare(`UPDATE daily_tasks SET status='active',
            version=version+1,updated_at=? WHERE id=? AND user_id=?
            AND version=? AND status='pending' AND deleted_at IS NULL`).run(
            now.milliseconds,input.dailyTaskId,userId,input.dailyTaskVersion,
          );
          assertDailyUpdateApplied(
            userId,
            input.dailyTaskId,
            input.dailyTaskVersion,
            updated.changes,
            true,
          );
          writeDaily(userId, input.dailyTaskId, now.milliseconds);
        }
        deps.sqlite.prepare(`INSERT INTO active_timer(
          id,singleton_key,user_id,daily_task_id,task_title,subject,phase,status,
          planned_seconds,started_at,target_end_at,paused_at,
          accumulated_paused_seconds,interruption_reason,version,created_at,
          updated_at,deleted_at
        ) VALUES (?,1,?,?,?,?,?,'running',?,?,?,NULL,0,NULL,1,?,?,NULL)`).run(
          input.id,userId,input.dailyTaskId,daily.title,daily.subject,input.phase,
          input.plannedSeconds,startedAt,targetEndAt,
          now.milliseconds,now.milliseconds,
        );
        const timer = serializeActiveTimer(requireLive(userId, input.id));
        writeTimer(userId, timer, 'upsert', now.milliseconds);
        return { outcome: 'started' as const, timer, serverTime: now.iso };
      }).immediate();
    },
    /**
     * Records a session that began and ended while its device was offline, although the
     * tasks or the running timer have changed since. Returns the version of the timer
     * after its last step, or null when it is not over or was at the same time as another one.
     */
    recordPastSession(
      userId: string,
      input: Omit<StartTimerRequest, 'dailyTaskVersion'>,
      at: number,
      steps: readonly TimerStep[],
    ): number | null {
      return deps.sqlite.transaction(() => {
        const now = serverNow();
        if (getTimerRow(userId, input.id) || getFocusSession(deps.sqlite, userId, input.id)) return null;
        const startedAt = occurred(at, now.milliseconds);
        let targetEndAt = startedAt + input.plannedSeconds * 1000;
        let pausedAt: number | null = null;
        let last = startedAt;
        let endedAt: number | null = null;
        let result: 'completed' | 'interrupted' = 'completed';
        let reason: string | null = null;
        for (const step of steps) {
          if (endedAt !== null) return null;
          last = occurred(step.at, now.milliseconds, last);
          if (step.type === 'timerPause') {
            if (pausedAt !== null || last >= targetEndAt) return null;
            pausedAt = last;
            reason = step.reason;
          } else if (step.type === 'timerResume') {
            if (pausedAt === null) return null;
            targetEndAt += last - pausedAt;
            pausedAt = null;
          } else if (step.type === 'timerComplete') {
            if (pausedAt !== null || now.milliseconds < targetEndAt) return null;
            endedAt = targetEndAt;
          } else {
            endedAt = last;
            result = 'interrupted';
            reason = step.reason;
          }
        }
        let version = steps.length + 1;
        if (endedAt === null) {
          // Nobody was there to end it, but its time is up.
          if (pausedAt !== null || now.milliseconds < targetEndAt) return null;
          endedAt = targetEndAt;
          version += 1;
        }
        const live = getLiveTimerRow(userId);
        if (input.phase === 'focus' && (overlapsFocus(userId, input.id, startedAt, endedAt) ||
            (live?.phase === 'focus' && live.started_at < endedAt - OVERLAP_TOLERANCE_MS)))
          return null;
        const daily = getDaily(userId, input.dailyTaskId);
        if (!daily || daily.deleted_at !== null) return null;
        const left = Math.ceil(Math.max(0, targetEndAt - (pausedAt ?? endedAt)) / 1000);
        const session = insertSession(deps.sqlite, {
          id: input.id,
          userId,
          dailyTaskId: input.dailyTaskId,
          taskTitle: daily.title,
          subject: daily.subject,
          phase: input.phase,
          plannedSeconds: input.plannedSeconds,
          effectiveSeconds: result === 'completed'
            ? input.plannedSeconds : Math.max(0, input.plannedSeconds - left),
          startedAt,
          endedAt,
          recordedAt: now.milliseconds,
          result,
          interruptionReason: reason,
        });
        write(deps.sqlite, {
          userId,
          entityType: 'focusSession',
          entityId: session.id,
          version: 1,
          changeType: 'upsert',
          payload: session,
          changedAt: now.milliseconds,
        });
        if (input.phase === 'focus' && result === 'completed') {
          const completed = daily.pomodoro_completed + 1;
          // A task that is running elsewhere or was ticked off stays as it is.
          const status = daily.status === 'pending' && completed >= daily.pomodoro_target
            ? 'awaiting_confirmation' : daily.status;
          deps.sqlite.prepare(`UPDATE daily_tasks SET pomodoro_completed=?,status=?,
            version=version+1,updated_at=? WHERE id=? AND user_id=?`)
            .run(completed, status, now.milliseconds, daily.id, userId);
          writeDaily(userId, daily.id, now.milliseconds);
        }
        write(deps.sqlite, {
          userId,
          entityType: 'activeTimer',
          entityId: input.id,
          version,
          changeType: 'delete',
          payload: null,
          changedAt: now.milliseconds,
        });
        return version;
      }).immediate();
    },
    pauseTimer(userId: string, timerId: string, input: PauseTimerRequest, at?: number) {
      return deps.sqlite.transaction(() => {
        const now = serverNow();
        const row = requireLive(userId, timerId);
        requireVersion(row, input.expectedVersion, now.iso);
        assertServerTimeNotMovedBackwards(row, now.milliseconds);
        if (row.status !== 'running') throw new TimerError('INVALID_TIMER_STATE');
        const pausedAt = occurred(at, now.milliseconds, row.started_at);
        if (pausedAt >= row.target_end_at)
          throw new TimerError('TIMER_ALREADY_ELAPSED');
        const updated = deps.sqlite.prepare(`UPDATE active_timer SET status='paused',paused_at=?,
          interruption_reason=?,version=version+1,updated_at=?
          WHERE id=? AND user_id=? AND version=? AND status='running'
            AND deleted_at IS NULL`).run(
          pausedAt,input.reason,now.milliseconds,timerId,userId,row.version,
        );
        assertTimerUpdateApplied(
          userId,
          timerId,
          row.version,
          updated.changes,
          now.iso,
        );
        const timer = serializeActiveTimer(requireLive(userId, timerId));
        writeTimer(userId, timer, 'upsert', now.milliseconds);
        return { timer, serverTime: now.iso };
      })();
    },
    resumeTimer(userId: string, timerId: string, input: ResumeTimerRequest, at?: number) {
      return deps.sqlite.transaction(() => {
        const now = serverNow();
        const row = requireLive(userId, timerId);
        requireVersion(row, input.expectedVersion, now.iso);
        assertServerTimeNotMovedBackwards(row, now.milliseconds);
        if (row.status !== 'paused' || row.paused_at === null)
          throw new TimerError('INVALID_TIMER_STATE');
        const pauseDuration = occurred(at, now.milliseconds, row.paused_at) - row.paused_at;
        const updated = deps.sqlite.prepare(`UPDATE active_timer SET status='running',
          paused_at=NULL,target_end_at=target_end_at+?,
          accumulated_paused_seconds=accumulated_paused_seconds+?,
          version=version+1,updated_at=? WHERE id=? AND user_id=?
          AND version=? AND status='paused' AND deleted_at IS NULL`).run(
          pauseDuration,Math.floor(pauseDuration / 1000),now.milliseconds,
          timerId,userId,row.version,
        );
        assertTimerUpdateApplied(
          userId,
          timerId,
          row.version,
          updated.changes,
          now.iso,
        );
        const timer = serializeActiveTimer(requireLive(userId, timerId));
        writeTimer(userId, timer, 'upsert', now.milliseconds);
        return { timer, serverTime: now.iso };
      })();
    },
    completeTimer(userId: string, timerId: string, input: CompleteTimerRequest) {
      return finalize(userId, timerId, input, 'completed');
    },
    exitTimer(userId: string, timerId: string, input: ExitTimerRequest, at?: number) {
      return finalize(userId, timerId, input, 'interrupted', at);
    },
  };
}
