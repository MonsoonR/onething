import type { FocusSession } from '@kaoyan/contracts';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatDuration, getDateKey, getIsoDateKey, subjectLabel } from '../../model.js';
import { weekReview, weekStart } from './stats';

const NAMES = ['一', '二', '三', '四', '五', '六', '日'];
const time = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });

function dayTitle(key: string): string {
  const [year, month, day] = key.split('-').map(Number);
  return new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' })
    .format(new Date(year!, month! - 1, day!));
}

function Bars({ rows, format, tone }: {
  rows: { name: string; value: number }[];
  format: (value: number) => string;
  tone: 'focus' | 'rest';
}) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return <ul className="bars">{rows.map((row) => <li key={row.name}>
    <span>{row.name}</span>
    <i className={`bars__bar bars__bar--${tone}`} style={{ width: `${row.value / max * 100}%` }} />
    <strong>{format(row.value)}</strong>
  </li>)}</ul>;
}

export function ReviewPage({ sessions }: { sessions: readonly FocusSession[] }) {
  const today = getDateKey();
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState(today);
  const [week, previous] = useMemo(() => [
    weekReview(sessions, weekStart(new Date(), offset)),
    weekReview(sessions, weekStart(new Date(), offset - 1)),
    // `today` moves the week forward when the app stays open over midnight.
  ], [offset, sessions, today]);
  const move = (next: number) => {
    setOffset(next);
    setSelected(next === 0 ? today : getDateKey(weekStart(new Date(), next)));
  };
  const max = Math.max(1, ...week.days.map((day) => day.seconds));
  const inHours = max >= 3_600;
  const daySessions = week.sessions
    .filter((session) => getIsoDateKey(session.startedAt) === selected)
    .sort((left, right) => left.startedAt.localeCompare(right.startedAt));
  const change = week.totalSeconds - previous.totalSeconds;
  const name = offset === 0 ? '这周' : offset === -1 ? '上周' : '那一周';

  return <main className="page review">
    <header className="page-header">
      <h1>{week.totalSeconds ? `${name}专注了 ${formatDuration(week.totalSeconds)}` : `${name}还没有专注记录`}</h1>
      <p>{week.completed} 段完整专注{offset !== 0 && previous.totalSeconds && Math.abs(change) >= 60
        ? `，比前一周${change > 0 ? '多' : '少'} ${formatDuration(Math.abs(change))}` : ''}</p>
    </header>
    <div className="review__columns">
    <section className="card" aria-label="每天专注多久">
    <div className="week-nav">
      <button className="icon-button" type="button" aria-label="前一周" onClick={() => move(offset - 1)}><ChevronLeft size={20} /></button>
      <span>{dayTitle(week.days[0]!.key).replace(/星期.*/, '')} 至 {dayTitle(week.days[6]!.key).replace(/星期.*/, '')}</span>
      <button className="icon-button" type="button" aria-label="后一周" disabled={offset === 0} onClick={() => move(offset + 1)}><ChevronRight size={20} /></button>
    </div>
    <div className="week">{week.days.map((day, index) => <button
      key={day.key}
      type="button"
      className={day.key === selected ? 'week__day week__day--selected' : 'week__day'}
      aria-pressed={day.key === selected}
      aria-label={`${dayTitle(day.key)}，${formatDuration(day.seconds)}`}
      disabled={day.key > today}
      onClick={() => setSelected(day.key)}
    >
      <span className="week__value">{day.seconds < 60 ? '' : inHours ? (day.seconds / 3_600).toFixed(1) : Math.round(day.seconds / 60)}</span>
      <i style={{ height: `${day.seconds / max * 100}%` }} />
      <span>{NAMES[index]}</span>
    </button>)}</div>
    <p className="muted week__unit">单位：{inHours ? '小时' : '分钟'}。点某一天看当天记录。</p>
    </section>
    <section className="card">
      <h2>{dayTitle(selected)}</h2>
      {daySessions.length ? <ol className="timeline">{daySessions.map((session) => <li key={session.id}>
        <time>{time.format(new Date(session.startedAt))}–{time.format(new Date(session.endedAt))}</time>
        <div><strong>{session.taskTitle}</strong><small>{[
          subjectLabel(session.subject),
          session.result === 'completed' ? '' : `提前退出：${session.interruptionReason ?? '未填写原因'}`,
        ].filter(Boolean).join(' · ')}</small></div>
        <span>{formatDuration(session.effectiveSeconds)}</span>
      </li>)}</ol> : <p className="muted">这一天没有专注记录。</p>}
    </section>
    </div>
    {week.totalSeconds ? <div className="review__columns">
      <section className="card"><h2>时间花在哪</h2><Bars rows={week.subjects} format={formatDuration} tone="focus" /></section>
      <section className="card"><h2>什么打断了你</h2>{week.interruptions.length
        ? <Bars rows={week.interruptions} format={(value) => `${value} 次`} tone="rest" />
        : <p className="muted">这一周没有被打断。</p>}</section>
    </div> : null}
  </main>;
}
