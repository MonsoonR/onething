import type { DailyTask, FocusSession, Settings, Task } from '@kaoyan/contracts';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Brand } from './components/Brand';
import { Modal } from './components.jsx';
import { InvitationManagement } from './features/admin/InvitationManagement';
import { AuthExperience } from './features/auth/AuthExperience';
import { finishedSessions } from './features/now/finds';
import { NowPage } from './features/now/NowPage';
import { useScenery } from './features/now/scenery';
import { plannedSeconds } from './features/now/plan';
import { findLeftovers, remainingTarget } from './features/now/leftovers';
import { SceneryPicker } from './features/now/SceneryPicker';
import { useReplicaData } from './features/replicas/use-replica-data';
import { ReviewPage } from './features/review/ReviewPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { SyncNotice, SyncStatusPanel } from './features/sync/SyncStatusPanel';
import { Library } from './features/tasks/Library';
import { TaskForm, type TaskInput } from './features/tasks/TaskForm';
import { notify, playChime, prepareSound, resumeSound, warmChimes } from './features/timer/alerts';
import { useAmbient } from './features/timer/ambient';
import { planBreak } from './features/timer/auto-break';
import { useTimerCompletion } from './features/timer/use-timer-completion';
import { useTimerState } from './features/timer/use-timer-state';
import { DEFAULT_SETTINGS, getDateKey, getIsoDateKey, getDurations, parseQuickTask } from './model.js';
import { RuntimeProvider, useRuntime, useRuntimeSnapshot } from './runtime/runtime-context';

type Route = 'now' | 'review' | 'settings' | 'invites';
type Editor = { kind: 'task'; item: Task | null } | { kind: 'daily'; item: DailyTask } | null;
type AfterTimer = { timerId: string; taskId: string; action: 'again' | 'complete' };

const NAV = [['now', '此刻'], ['review', '回顾'], ['settings', '设置']] as const;
/** How long a deleted task can still be brought back. */
const UNDO_MS = 6_000;
const LEFTOVERS_KEY = 'onething-leftovers-dismissed';

function currentRoute(): { route: Route; section: string } {
  const [value, section = ''] = (globalThis.location?.hash?.replace(/^#\/?/, '') ?? '').split('/');
  // "records" is the address the review page had before the redesign.
  if (value === 'records') return { route: 'review', section: '' };
  return { route: value === 'review' || value === 'settings' || value === 'invites' ? value : 'now', section };
}

function readDismissed(): string {
  try { return globalThis.localStorage?.getItem(LEFTOVERS_KEY) ?? ''; } catch { return ''; }
}

function AppContent() {
  const runtime = useRuntime();
  const { activeUserId, authMode, session } = useRuntimeSnapshot();
  const data = useReplicaData(runtime.database, activeUserId);
  const timerState = useTimerState(runtime.database, activeUserId);
  const queue = activeUserId ? runtime.queueFor(activeUserId) : null;
  const [{ route, section }, setRoute] = useState(currentRoute);
  const [editor, setEditor] = useState<Editor>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [afterTimer, setAfterTimer] = useState<AfterTimer | null>(null);
  const [hidden, setHidden] = useScenery();
  const [dismissed, setDismissed] = useState(readDismissed);
  const [toastState, setToastState] = useState<{ message: string; error: boolean; undo?: () => void } | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const toast = useCallback((message: string, error = false) => {
    window.clearTimeout(toastTimer.current);
    setToastState({ message, error });
    toastTimer.current = window.setTimeout(() => setToastState(null), error ? 7000 : 2800);
  }, []);
  /** A task that was deleted a moment ago. It leaves the lists now and the data when it can no longer be undone. */
  const [removed, setRemoved] = useState<string | null>(null);
  const removal = useRef<{ commit: () => void } | null>(null);
  useEffect(() => {
    const commit = () => { if (document.visibilityState === 'hidden') removal.current?.commit(); };
    document.addEventListener('visibilitychange', commit);
    return () => document.removeEventListener('visibilitychange', commit);
  }, []);
  /** The order a drag has just set, until the data has it too. */
  const [dragged, setDragged] = useState<readonly string[] | null>(null);
  const run = useCallback(async (work: () => Promise<unknown>, success?: string) => {
    try {
      await work();
      if (success) toast(success);
      return true;
    } catch {
      toast('操作暂时无法完成，请稍后重试。', true);
      return false;
    }
  }, [toast]);
  /** Wide screens show every group, so jump to the requested card there. */
  useEffect(() => {
    if (route !== 'settings' || !window.matchMedia?.('(min-width: 900px)').matches) return;
    if (section === 'appearance') document.getElementById('scenery')?.scrollIntoView({ block: 'center' });
    if (section === 'data') document.querySelector('.settings-data .block')?.scrollIntoView({ block: 'start' });
  }, [route, section]);
  const go = useCallback((next: Route, section = '') => {
    window.location.hash = `#/${next}${section ? '/' + section : ''}`;
    setRoute({ route: next, section });
    window.scrollTo({ top: 0 });
  }, []);
  useEffect(() => {
    const update = () => setRoute(currentRoute());
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  const settings = data.settings as Settings | null;
  const effective = useMemo(() => ({ ...DEFAULT_SETTINGS, ...(settings ?? {}) }) as Settings, [settings]);
  useEffect(() => {
    // A reload or another page can hold the timer, so any gesture enables sound.
    let warmed = false;
    const unlock = () => {
      prepareSound();
      if (effective.soundEnabled && !warmed) {
        warmChimes();
        warmed = true;
      }
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    document.addEventListener('visibilitychange', resumeSound);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      document.removeEventListener('visibilitychange', resumeSound);
    };
  }, [effective.soundEnabled]);

  const dailyTasks = useMemo(() => (data.dailyTasks as DailyTask[]).filter((task) => task.id !== removed), [data.dailyTasks, removed]);
  const tasks = useMemo(() => (data.tasks as Task[]).filter((task) => task.id !== removed), [data.tasks, removed]);
  const sessions: FocusSession[] = data.focusSessions;
  const today = getDateKey();
  const todayTasks = useMemo(() => dailyTasks.filter((task) => task.date === today)
    .sort((left, right) => (dragged ? dragged.indexOf(left.id) - dragged.indexOf(right.id) : 0) ||
      left.sortOrder - right.sortOrder || left.createdAt.localeCompare(right.createdAt)), [dailyTasks, dragged, today]);
  const { timer, pending } = timerState.viewModel;
  const reconciling = timerState.viewModel.reconciliation !== null;
  const soundFailed = useCallback((name: string) => toast(`${name}没能加载，联网后再试`, true), [toast]);
  const [ambient, setAmbient] = useAmbient(timer?.phase === 'focus' && !reconciling &&
    ['starting', 'running', 'resuming'].includes(timer.status), soundFailed, new Date(timerState.clock.nowMs).getHours());
  const nextOrder = todayTasks.reduce((max, task) => Math.max(max, task.sortOrder + 1), 0);
  const current = (timer ? dailyTasks.find((task) => task.id === timer.dailyTaskId) : null) ??
    todayTasks.find((task) => task.id === selectedId && task.status !== 'completed') ??
    todayTasks.find((task) => task.status !== 'completed') ?? null;
  const leftovers = useMemo(() => {
    const found = findLeftovers(dailyTasks, new Date());
    return found && dismissed !== `${today}:${found.date}` ? found : null;
  }, [dailyTasks, dismissed, today]);

  const finished = useCallback((phase: string, timerId: string) => {
    const focus = phase === 'focus';
    if (effective.soundEnabled) playChime(focus ? 'focus' : 'break');
    if (effective.notificationsEnabled && document.visibilityState !== 'visible')
      void notify(focus ? '这一段专注完成了' : '休息结束', focus ? '已经记下，先休息一下。' : '准备好了就开始下一段。', timerId);
  }, [effective.notificationsEnabled, effective.soundEnabled]);
  const completionError = useCallback(() => toast('暂时无法完成计时，请稍后重试。', true), [toast]);
  useTimerCompletion(timerState, queue, completionError, finished);

  const startFocus = useCallback(async (task: DailyTask) => {
    if (!queue) return;
    setSelectedId(task.id);
    await run(async () => {
      // Another round on a task that already reached its estimate reopens it.
      if (task.status === 'awaiting_confirmation' || task.status === 'completed')
        await queue.restoreDailyTask(task.id);
      const id = crypto.randomUUID();
      const operation = await queue.startTimerForDailyTask(
        id, task.id, 'focus', getDurations(effective, task.timerPreset).focus,
      );
      // Double taps can share the same pending operation. Only its creator rings.
      if (effective.soundEnabled && operation.entityId === id) playChime('start');
    });
  }, [effective, queue, run]);

  // A task is locked until its timer has ended on the server.
  useEffect(() => {
    if (!afterTimer || !queue || !timerState.loaded) return;
    if (reconciling) { setAfterTimer(null); return; }
    if (timer?.id === afterTimer.timerId || pending) return;
    setAfterTimer(null);
    const task = dailyTasks.find((value) => value.id === afterTimer.taskId);
    if (!task || timer) return;
    if (afterTimer.action === 'again') void startFocus(task);
    else if (task.status !== 'completed') void run(() => queue.completeDailyTask(task.id));
  }, [afterTimer, dailyTasks, pending, queue, reconciling, run, startFocus, timer, timerState.loaded]);

  const startedBreaks = useRef(new Set<string>());
  const planned = !timer && !pending && !afterTimer && timerState.loaded && data.loaded && !reconciling
    ? planBreak({ sessions, dailyTasks, settings: effective, nowMs: timerState.clock.nowMs })
    : null;
  const plannedId = planned?.id;
  useEffect(() => {
    if (!planned || !queue || startedBreaks.current.has(planned.id)) return;
    startedBreaks.current.add(planned.id);
    setSelectedId(planned.dailyTaskId);
    void queue.startTimerForDailyTask(planned.id, planned.dailyTaskId, planned.phase, planned.seconds)
      .catch(() => toast('休息没有自动开始，可以直接开始下一段。', true));
    // The derived id identifies the plan; the object is rebuilt on every tick.
  }, [plannedId, queue, toast]);

  const clockTitle = timer ? `${timerState.clockText} ${timer.phase === 'focus' ? '专注' : '休息'} · 一事` : '一事';
  useEffect(() => {
    document.title = clockTitle;
    return () => { document.title = '一事'; };
  }, [clockTitle]);

  if (!data.loaded || !timerState.loaded || !queue)
    return <main className="loading"><p role="status">正在打开…</p></main>;

  const addTask = async (text: string): Promise<boolean> => {
    const { title, subject } = parseQuickTask(text);
    if (title.length > 60) { toast('任务名称最多 60 个字符', true); return false; }
    return run(() => queue.createDailyTask(crypto.randomUUID(), {
      sourceTaskId: null, date: today, title, subject, pomodoroTarget: 1,
      timerPreset: effective.defaultPreset, sortOrder: nextOrder,
    }));
  };
  const saveEditor = async (input: TaskInput) => {
    if (editor?.kind === 'daily') {
      await queue.updateDailyTask(editor.item.id, { title: input.title, subject: input.subject, pomodoroTarget: input.target, timerPreset: input.preset });
    } else {
      const fields = { title: input.title, subject: input.subject, defaultPomodoroTarget: input.target, defaultTimerPreset: input.preset };
      if (editor?.item) await queue.updateTask(editor.item.id, fields);
      else await queue.createTask(crypto.randomUUID(), { ...fields, notes: null });
    }
    setEditor(null);
  };
  const removeEdited = () => {
    if (!editor?.item) return;
    const { kind, item: { id } } = editor;
    setEditor(null);
    removal.current?.commit();
    const settle = (work: () => void) => () => {
      if (removal.current !== entry) return;
      removal.current = null;
      window.clearTimeout(timeout);
      work();
    };
    const entry = { commit: settle(() => {
      void run(() => kind === 'daily' ? queue.deleteDailyTask(id) : queue.deleteTask(id))
        .then((deleted) => { if (!deleted) setRemoved((value) => value === id ? null : value); });
    }) };
    const timeout = window.setTimeout(entry.commit, UNDO_MS);
    removal.current = entry;
    setRemoved(id);
    window.clearTimeout(toastTimer.current);
    setToastState({ message: '已删除', error: false, undo: settle(() => { setRemoved(null); setToastState(null); }) });
    toastTimer.current = window.setTimeout(() => setToastState(null), UNDO_MS);
  };
  /** Open and finished tasks are listed apart, so a place counts within the list the person sees. */
  const groupOf = (item: DailyTask) => todayTasks.filter((task) =>
    (task.status === 'completed') === (item.status === 'completed'));
  const moveTo = async (item: DailyTask, to: number) => {
    const listed = groupOf(item);
    const from = listed.findIndex((task) => task.id === item.id);
    if (from < 0 || to < 0 || to >= listed.length || from === to) return false;
    listed.splice(to, 0, ...listed.splice(from, 1));
    const ordered = todayTasks.map((task) => (task.status === 'completed') === (item.status === 'completed') ? listed.shift()! : task);
    setDragged(ordered.map((task) => task.id));
    const moved = await run(async () => {
      for (const [index, task] of ordered.entries())
        if (task.sortOrder !== index) await queue.updateDailyTask(task.id, { sortOrder: index });
    });
    // The lists read the data a moment after it is written.
    window.setTimeout(() => setDragged(null), 300);
    return moved;
  };
  const moveEdited = async (direction: -1 | 1) => {
    if (editor?.kind !== 'daily') return;
    const { item } = editor;
    if (await moveTo(item, groupOf(item).findIndex((task) => task.id === item.id) + direction))
      toast(direction < 0 ? '已上移' : '已下移');
  };
  const endBreak = async (action?: AfterTimer['action']) => {
    if (!timer) return;
    await run(async () => {
      await queue.exitTimer(timer.id, '结束休息');
      if (effective.soundEnabled && action !== 'again') playChime('stop');
      if (action) setAfterTimer({ timerId: timer.id, taskId: timer.dailyTaskId, action });
    });
  };
  const carry = () => {
    if (!leftovers) return;
    void run(async () => {
      for (const [index, task] of leftovers.tasks.entries())
        await queue.createDailyTask(crypto.randomUUID(), {
          sourceTaskId: null, date: today, title: task.title, subject: task.subject,
          pomodoroTarget: remainingTarget(task), timerPreset: task.timerPreset, sortOrder: nextOrder + index,
        });
    }, '已带到今天');
  };
  const dismissLeftovers = () => {
    if (!leftovers) return;
    const value = `${today}:${leftovers.date}`;
    try { globalThis.localStorage?.setItem(LEFTOVERS_KEY, value); } catch { /* It returns next time. */ }
    setDismissed(value);
  };

  const isAdmin = session?.user.role === 'admin';
  const nav = <header className="top-nav">
    <Brand />
    <nav aria-label="主要导航">{NAV.map(([key, label]) => <a
      key={key}
      href={`#/${key}`}
      aria-current={route === key || (route === 'invites' && key === 'settings') ? 'page' : undefined}
      onClick={(event) => { event.preventDefault(); go(key); }}
    >{label}{key === 'now' && timer && route !== 'now' ? ` ${timerState.clockText}` : ''}</a>)}</nav>
  </header>;
  const notice = <SyncNotice
    // A refused timer change has its own question on the first page.
    rejectedCount={data.syncIssues.filter((issue) => issue.operation.entityType !== 'activeTimer').length}
    conflictCount={data.openConflictCount}
    onViewIssues={() => go('settings', 'data')}
    onDismiss={() => void run(() => queue.dismissRefusedChanges())}
  />;

  let page: React.ReactNode;
  if (route === 'now') page = <NowPage
    nav={nav}
    notice={notice}
    ambient={ambient}
    onAmbient={setAmbient}
    hidden={hidden}
    onHidden={setHidden}
    todayTasks={todayTasks}
    current={current}
    sessions={sessions}
    timerState={timerState}
    queue={queue}
    offline={authMode === 'offline' || !navigator.onLine}
    focusSeconds={{
      '25-5': getDurations(effective, '25-5').focus,
      '50-10': getDurations(effective, '50-10').focus,
      custom: getDurations(effective, 'custom').focus,
    }}
    planned={plannedSeconds(
      todayTasks,
      (preset) => getDurations(effective, preset),
      effective.longBreakInterval,
      sessions.filter((session) => session.phase === 'focus' && session.result === 'completed' &&
        getIsoDateKey(session.startedAt) === today).length,
    )}
    leftovers={leftovers}
    onSelect={(task) => setSelectedId(task.id)}
    onPreset={(task, preset) => { setSelectedId(task.id); void run(() => queue.updateDailyTask(task.id, { timerPreset: preset })); }}
    onStart={(task) => void startFocus(task)}
    onBreakAgain={() => endBreak('again')}
    onBreakDone={() => endBreak('complete')}
    onBreakSkip={() => endBreak()}
    onExit={async (reason) => {
      if (!timer) return;
      await queue.exitTimer(timer.id, reason);
      if (effective.soundEnabled) playChime('stop');
      if (reason === '任务已完成') setAfterTimer({ timerId: timer.id, taskId: timer.dailyTaskId, action: 'complete' });
    }}
    onToggle={(task) => void run(() => task.status === 'completed' ? queue.restoreDailyTask(task.id) : queue.completeDailyTask(task.id))}
    onQuickAdd={addTask}
    onPark={async (text) => {
      const saved = await addTask(text);
      if (saved) toast('记下了，结束后在今天的清单里');
      return saved;
    }}
    onMove={(task, to) => void moveTo(task, to)}
    onEdit={(item) => setEditor({ kind: 'daily', item })}
    onOpenLibrary={() => setLibraryOpen(true)}
    onCarry={carry}
    onDismissLeftovers={dismissLeftovers}
    onMessage={toast}
  />;
  else page = <div className="sheet">{nav}<div className="sheet__notice">{notice}</div>{
    route === 'review' ? <ReviewPage section={section} sessions={sessions} onArrange={() => go('settings', 'appearance')} />
      : route === 'invites' && isAdmin ? <InvitationManagement />
        : <SettingsPage
          section={section}
          settings={settings}
          scenery={<SceneryPicker hidden={hidden} count={finishedSessions(sessions)} onChange={setHidden} />}
          conflicts={data.conflicts}
          sync={<SyncStatusPanel pendingCount={data.pendingCount} rejectedCount={data.rejectedCount} conflictCount={data.openConflictCount} syncIssues={data.syncIssues} />}
          isAdmin={isAdmin}
          onInvites={() => go('invites')}
          onSave={async (id, patch) => { await run(() => queue.updateSettings(id, patch), '设置已保存'); }}
          onError={(message) => toast(message, true)}
        />
  }</div>;

  return <>
    {page}
    <Modal open={libraryOpen && !editor} title="任务库" onClose={() => setLibraryOpen(false)}>
      <Library
        tasks={tasks}
        addedIds={new Set(todayTasks.flatMap((task) => task.sourceTaskId ? [task.sourceTaskId] : []))}
        onAdd={(task) => void run(() => queue.addToToday(crypto.randomUUID(), { sourceTaskId: task.id, date: today, sortOrder: nextOrder }))}
        onCreate={() => setEditor({ kind: 'task', item: null })}
    onEdit={(item) => setEditor({ kind: 'task', item })}
        onArchive={(task) => void run(() => task.archived ? queue.unarchiveTask(task.id) : queue.archiveTask(task.id), task.archived ? '已恢复' : '已归档')}
      />
    </Modal>
    <Modal open={editor !== null} title={editor?.item ? '编辑任务' : '新建长期任务'} onClose={() => setEditor(null)}>
      {editor ? <TaskForm
        key={editor.item?.id ?? 'new'}
        initial={editor.item}
        defaultPreset={effective.defaultPreset}
        subjects={[...tasks, ...dailyTasks].map((task) => task.subject)}
        onSave={saveEditor}
        onCancel={() => setEditor(null)}
        onDelete={editor.item ? removeEdited : undefined}
        onMove={editor.kind === 'daily' && groupOf(editor.item).length > 1 ? (direction) => void moveEdited(direction) : undefined}
      /> : null}
    </Modal>
    {toastState ? <div className={toastState.error ? 'toast toast--error' : 'toast'} role={toastState.error ? 'alert' : 'status'}>{toastState.message}{toastState.undo ? <button type="button" onClick={toastState.undo}>撤销</button> : null}</div> : null}
  </>;
}

export default function SynchronizedApp() {
  return <RuntimeProvider><AuthExperience><AppContent /></AuthExperience></RuntimeProvider>;
}
