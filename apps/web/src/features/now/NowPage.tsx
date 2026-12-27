import type { DailyTask, FocusSession } from '@kaoyan/contracts';
import { Check, Library as LibraryIcon, MoreHorizontal, PencilLine, Play, RotateCw, SkipForward, X } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { Brand } from '../../components/Brand';
import { useLinger } from '../../components/use-linger';
import { PRESETS, formatDuration, subjectLabel } from '../../model.js';
import type { OfflineOperationQueue } from '../../sync/queue';
import { FINDS, finishedSessions, foundBy } from './finds';
import { Scene, Water } from './Scene';
import type { SceneryId } from './scenery';
import { SceneryPicker } from './SceneryPicker';
import { useReorder } from './use-reorder';
import { AmbientPicker, describeMix } from '../timer/AmbientPicker';
import { DockButton, SPACE } from '../timer/DockButton';
import { TimerControls } from '../timer/TimerControls';
import { TimerIssue } from '../timer/TimerIssue';
import { prepareSound } from '../timer/alerts';
import type { Ambience, AmbientMix } from '../timer/ambient';
import type { TimerStateSnapshot } from '../timer/use-timer-state';

type Preset = DailyTask['timerPreset'];

/** What only shows before a session leaves in this time, while the sun moves to the middle. */
const LEAVE_MS = 450;
const SILENT: AmbientMix = {};

function clockOf(seconds: number): string {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

export function NowPage({
  nav, notice, ambient, onAmbient, hidden, onHidden, todayTasks, current, sessions, timerState, queue, offline, focusSeconds, planned,
  leftovers, onSelect, onPreset, onStart, onBreakAgain, onBreakDone, onBreakSkip, onExit, onToggle,
  onQuickAdd, onPark, onMove, onEdit, onOpenLibrary, onCarry, onDismissLeftovers, onMessage,
}: {
  nav: ReactNode;
  notice: ReactNode;
  ambient: Ambience;
  onAmbient: (settings: Ambience) => void;
  hidden: ReadonlySet<SceneryId>;
  onHidden: (hidden: ReadonlySet<SceneryId>) => void;
  todayTasks: readonly DailyTask[];
  current: DailyTask | null;
  sessions: readonly FocusSession[];
  timerState: TimerStateSnapshot;
  queue: OfflineOperationQueue;
  offline: boolean;
  /** Seconds of focus and breaks until today's list is done. */
  planned: number;
  /** Focus length of each preset, in seconds. */
  focusSeconds: Record<Preset, number>;
  leftovers: { label: string; tasks: DailyTask[] } | null;
  onSelect: (task: DailyTask) => void;
  onPreset: (task: DailyTask, preset: Preset) => void;
  onStart: (task: DailyTask) => void;
  onBreakAgain: () => Promise<void>;
  onBreakDone: () => Promise<void>;
  onBreakSkip: () => Promise<void>;
  onExit: (reason: string) => Promise<unknown>;
  onToggle: (task: DailyTask) => void;
  onQuickAdd: (text: string) => Promise<boolean>;
  onPark: (text: string) => Promise<boolean>;
  /** Moves a task to a place among the open or the finished ones. */
  onMove: (task: DailyTask, to: number) => void;
  onEdit: (task: DailyTask) => void;
  onOpenLibrary: () => void;
  onCarry: () => void;
  onDismissLeftovers: () => void;
  onMessage: (message: string) => void;
}) {
  const [panel, setPanel] = useState<'sound' | 'scenery' | 'note' | null>(null);
  const mood = panel === 'sound' || panel === 'scenery';
  const { viewModel, remainingMs, clockText } = timerState;
  const timer = viewModel.timer;
  const resting = timer !== null && timer.phase !== 'focus';
  const paused = timer?.status === 'paused' || timer?.status === 'pausing';
  const ending = timer?.status === 'completing' || timer?.status === 'exiting';
  const spent = (id: string) => sessions.reduce((sum, session) =>
    session.phase === 'focus' && session.dailyTaskId === id ? sum + session.effectiveSeconds : sum, 0);
  const total = todayTasks.reduce((sum, task) => sum + spent(task.id), 0);
  const title = timer && 'taskTitle' in timer ? timer.taskTitle : current?.title;
  const open = todayTasks.filter((task) => task.status !== 'completed');
  const finished = todayTasks.filter((task) => task.status === 'completed');
  const allDone = todayTasks.length > 0 && open.length === 0;
  const sound = describeMix(ambient);
  const level = timer ? Math.max(0, Math.min(1, remainingMs / (timer.plannedSeconds * 1_000))) : 1;
  // Only what the picture and the buttons do not already say.
  const status = !timer ? ''
    : ending ? offline ? '已存在本机，联网后会记录' : '正在保存'
      : resting ? timer.phase === 'long_break' ? '长休息' : '休息一下'
        : paused ? '已暂停' : '';
  const about = current ? [
    current.subject === 'other' ? '' : subjectLabel(current.subject),
    current.pomodoroTarget > 1 ? `${current.pomodoroCompleted}/${current.pomodoroTarget} 个番茄` : '',
  ].filter(Boolean).join(' · ') : '';
  const count = finishedSessions(sessions);
  const arrived = resting && !ending ? FINDS.find((find) => find.need === count) : undefined;

  const [today, todayLeaving] = useLinger(timer ? undefined : true, LEAVE_MS);
  const [lengths, lengthsLeaving] = useLinger(timer || !current ? undefined : true, LEAVE_MS);
  const weather = timer && !resting ? ambient.mix : SILENT;

  const completing = timer?.status === 'completing' && !viewModel.reconciliation;
  const shownPanel = timer?.phase === 'focus' && !ending ? panel : null;
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.defaultPrevented || document.querySelector('[role="dialog"]')) return;
      if (event.key === 'Escape') setPanel(null);
      if (event.code !== 'Space' || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if ((event.target as Element).closest('button, input, a, summary, [role="option"]')) return;
      const button = root.current?.querySelector<HTMLButtonElement>('[aria-keyshortcuts="Space"]:enabled');
      if (!button) return;
      event.preventDefault();
      button.click();
    };
    document.addEventListener('keydown', press);
    return () => document.removeEventListener('keydown', press);
  }, []);
  const startable = !timer && !viewModel.reconciliation && current?.status !== 'active' ? current : null;
  const [startRef, startAway] = useAway<HTMLDivElement>(startable !== null);
  const start = (task: DailyTask) => { prepareSound(); setPanel(null); onStart(task); };

  return <div ref={root} className={['now', timer ? 'now--running' : '', shownPanel ? `now--${shownPanel} ${mood ? 'now--mood' : ''}` : ''].join(' ')}>
    <main className={resting ? 'field field--rest' : 'field'} style={{ '--level': level } as CSSProperties}>
      <div className="field__sky" onClick={() => setPanel(null)}>
      <Scene
        sounds={weather}
        still={paused}
        finds={foundBy(count)}
        hidden={hidden}
        arrived={arrived}
        asleep={Boolean(timer) && !resting && !paused}
        level={level}
        sky={!timer ? 'idle' : resting ? 'rest' : 'focus'}
        seconds={timer?.plannedSeconds ?? 0}
      />
      {timer ? <header className="field__top"><Brand /></header> : nav}
      <section className="field__body" aria-label={timer ? '当前计时器' : '准备专注'}>
        <p className="field__status" role="status">{status}</p>
        {title ? null : <h1>{allDone ? '今天的事都做完了' : '今天先做哪一件？'}</h1>}
        {completing ? <p className="field__complete">{resting ? '休息结束' : '本次专注已到点'}</p> : timer
          ? <div className="clock" role="timer" aria-label={`剩余时间 ${clockText}`}>{clockText}</div>
          : current ? <div className="clock">{clockOf(focusSeconds[current.timerPreset])}</div> : null}
        {lengths && current ? <div className={lengthsLeaving ? 'lengths lengths--leaving' : 'lengths'} role="group" aria-label="专注时长" inert={lengthsLeaving}>{(Object.keys(PRESETS) as Preset[]).map((preset) => <button
          key={preset}
          type="button"
          aria-pressed={current.timerPreset === preset}
          aria-label={`${focusSeconds[preset] / 60} 分钟${preset === 'custom' ? '（自定义）' : ''}`}
          onClick={() => { if (current.timerPreset !== preset) onPreset(current, preset); }}
        >{focusSeconds[preset] / 60}</button>)}<span>分钟</span></div> : null}
        {arrived ? <p className="field__arrived">海上多了{arrived.one}</p> : null}
      </section>
      </div>
      <section className="field__actions" aria-label="操作">
        <Water sounds={weather} still={paused} />
        {notice}
        {title ? <div className="field__task">{about ? <p>{about}</p> : null}<h1>{title}</h1></div> : null}
        {viewModel.reconciliation ? <TimerIssue model={viewModel.reconciliation} queue={queue} onMessage={onMessage} />
          : !timer ? current ? <div className="dock" ref={startRef}>
            <DockButton
              main
              icon={<Play size={22} fill="currentColor" />}
              label="开始专注"
              aria-label={`开始专注：${current.title}`}
              {...SPACE}
              disabled={current.status === 'active' || viewModel.pending}
              onClick={() => start(current)}
            />
          </div> : null
            : resting ? ending ? null : <BreakActions onAgain={onBreakAgain} onDone={onBreakDone} onSkip={onBreakSkip} completed={current?.status === 'completed'} />
              : <>
                <TimerControls
                  state={timer.status}
                  onPause={(reason) => queue.pauseTimer(timer.id, reason)}
                  onResume={() => { prepareSound(); return queue.resumeTimer(timer.id); }}
                  onExit={onExit}
                  before={<DockButton
                    icon={<PencilLine size={20} />}
                    label="记一笔"
                    aria-expanded={panel === 'note'}
                    onClick={() => setPanel(panel === 'note' ? null : 'note')}
                  />}
                  after={<DockButton
                    icon={sound.icon}
                    label={sound.label}
                    aria-label={`氛围：${sound.detail}`}
                    aria-expanded={mood}
                    onClick={() => setPanel(mood ? null : 'sound')}
                  />}
                />
                {shownPanel ? <div className={`panel panel--${mood ? 'mood' : panel}`}>
                  <header>{mood ? <div className="tabs" role="group" aria-label="氛围">{([['sound', '声音'], ['scenery', '海面']] as const).map(([key, name]) => <button
                    key={key}
                    type="button"
                    aria-pressed={panel === key}
                    onClick={() => setPanel(key)}
                  >{name}</button>)}</div> : <h2>记一笔</h2>}<button className="icon-button" type="button" aria-label="收起" onClick={() => setPanel(null)}><X size={18} /></button></header>
                  {panel === 'sound' ? <AmbientPicker settings={ambient} onChange={onAmbient} />
                    : panel === 'scenery' ? <SceneryPicker hidden={hidden} count={count} onChange={onHidden} /> : <LineForm autoFocus label="记下别的事" placeholder="先记下来，结束后再做" action="记下" onSubmit={async (text) => {
                    const saved = await onPark(text);
                    if (saved) setPanel(null);
                    return saved;
                  }} />}
                </div> : null}
              </>}
      </section>
    </main>
    {today ? <aside className={todayLeaving ? 'today today--leaving' : 'today'} inert={todayLeaving}>
      <header><h2>今天</h2><p>{total ? <span>已专注 {formatDuration(total)}</span> : null}{planned ? <FinishTime seconds={planned} /> : null}</p></header>
      <LineForm label="添加今天要做的事" placeholder="添加任务，可加 #科目" action="添加" onSubmit={onQuickAdd} />
      {([['', open], ['做完了', finished]] as const).map(([name, tasks]) => tasks.length ? <section className="tasks" key={name}>
        {name ? <h3>{name}</h3> : null}
        <TaskList onDrop={(from, to) => onMove(tasks[from]!, to)}>{tasks.map((task) => {
          const done = task.status === 'completed';
          const seconds = spent(task.id);
          const meta = [
            seconds ? formatDuration(seconds) : '',
            task.pomodoroTarget > 1 ? `${task.pomodoroCompleted}/${task.pomodoroTarget}` : '',
          ].filter(Boolean).join(' · ');
          return <li key={task.id} className={['task', done ? 'task--done' : '', current?.id === task.id ? 'task--current' : ''].join(' ')}>
            <button className="task__check" type="button" role="checkbox" aria-checked={done} aria-label={`完成：${task.title}`} onClick={() => onToggle(task)}><i>{done ? <Check size={15} strokeWidth={3} /> : null}</i></button>
            <button className="task__pick" type="button" disabled={done} aria-pressed={current?.id === task.id} onClick={() => onSelect(task)}><span>{task.title}</span>{meta ? <small>{meta}</small> : null}</button>
            {startable && !done ? <button className="icon-button task__start" type="button" aria-label={`直接开始：${task.title}`} title="直接开始" disabled={viewModel.pending} onClick={() => start(task)}><Play size={17} fill="currentColor" /></button> : null}
            <button className="icon-button" type="button" aria-label={`编辑：${task.title}`} onClick={() => onEdit(task)}><MoreHorizontal size={18} /></button>
          </li>;
        })}</TaskList>
      </section> : null)}
      <button className="button button--ghost today__library" type="button" onClick={onOpenLibrary}><LibraryIcon size={17} />从任务库添加</button>
      {leftovers ? <section className="leftovers" aria-label="没做完的任务">
        <p>{leftovers.label}剩下 {leftovers.tasks.length} 件没做完</p>
        <small>{leftovers.tasks.slice(0, 3).map((task) => task.title).join('、')}{leftovers.tasks.length > 3 ? '等' : ''}</small>
        <div><button className="button button--small button--dark" type="button" onClick={onCarry}>带到今天</button><button className="button button--small button--ghost" type="button" onClick={onDismissLeftovers}>不用了</button></div>
      </section> : null}
    </aside> : null}
    {startable && startAway ? <div className="start-bar">
      <span>{startable.title}</span>
      <button className="button button--primary" type="button" aria-label={`开始：${startable.title}`} disabled={viewModel.pending} onClick={() => start(startable)}><Play size={18} fill="currentColor" />开始 {focusSeconds[startable.timerPreset] / 60} 分钟</button>
    </div> : null}
  </div>;
}

function TaskList({ onDrop, children }: { onDrop: (from: number, to: number) => void; children: ReactNode }) {
  return <ul onPointerDown={useReorder(onDrop)}>{children}</ul>;
}

/** Whether an element has been scrolled off the screen. */
function useAway<T extends Element>(present: boolean) {
  const element = useRef<T>(null);
  const [away, setAway] = useState(false);
  useEffect(() => {
    if (!present || !element.current || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(([entry]) => setAway(!entry!.isIntersecting));
    observer.observe(element.current);
    return () => { observer.disconnect(); setAway(false); };
  }, [present]);
  return [element, away] as const;
}

/** When the list would be done if the person started now. Past midnight, how long it takes. */
function FinishTime({ seconds }: { seconds: number }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const end = new Date(now.getTime() + seconds * 1_000);
  return <span>{end.toDateString() === now.toDateString()
    ? `约 ${end.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })} 做完`
    : `还要约 ${formatDuration(seconds)}`}</span>;
}

function BreakActions({ onAgain, onDone, onSkip, completed }: {
  onAgain: () => Promise<void>;
  onDone: () => Promise<void>;
  onSkip: () => Promise<void>;
  completed: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try { await action(); } finally { setBusy(false); }
  };
  return <div className="dock dock--even">
    {completed ? <DockButton main icon={<SkipForward size={22} />} label="结束休息" disabled={busy} onClick={() => void run(onSkip)} /> : <>
      <DockButton icon={<Check size={20} />} label="做完了" aria-label="做完了，换下一件" disabled={busy} onClick={() => void run(onDone)} />
      <DockButton main icon={<RotateCw size={22} />} label="再来一段" aria-label="没做完，再来一段" disabled={busy} onClick={() => { prepareSound(); void run(onAgain); }} />
      <DockButton icon={<SkipForward size={20} />} label="结束休息" disabled={busy} onClick={() => void run(onSkip)} />
    </>}
  </div>;
}

function LineForm({ label, placeholder, action, autoFocus = false, onSubmit }: {
  label: string;
  placeholder: string;
  action: string;
  autoFocus?: boolean;
  onSubmit: (text: string) => Promise<boolean>;
}) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !text.trim()) return;
    setBusy(true);
    try { if (await onSubmit(text)) setText(''); } finally { setBusy(false); }
  };
  return <form className="line-form" onSubmit={submit}>
    <input autoFocus={autoFocus} aria-label={label} placeholder={placeholder} maxLength={110} value={text} onChange={(event) => setText(event.target.value)} />
    <button className="button button--dark" type="submit">{action}</button>
  </form>;
}
