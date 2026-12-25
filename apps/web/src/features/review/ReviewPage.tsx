import type { FocusSession } from '@kaoyan/contracts';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatDuration, getDateKey, getIsoDateKey, subjectLabel } from '../../model.js';
import { SectionNav, validSection } from '../../components/SectionNav';
import { FINDS, finishedSessions, foundBy } from '../now/finds';
import { FindArt } from '../now/SeaArt';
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
    <i className="bars__track"><i className={`bars__bar bars__bar--${tone}`} style={{ width: `${row.value / max * 100}%` }} /></i>
    <strong>{format(row.value)}</strong>
  </li>)}</ul>;
}

/** A phone shows this many sessions of a day until asked for all; a wide screen scrolls them in place. */
const SHORT = 4;

export function ReviewPage({ sessions, onArrange, section }: { sessions: readonly FocusSession[]; onArrange: () => void; section?: string }) {
  const active = validSection('review', section);
  const today = getDateKey();
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState(today);
  const [week, previous] = useMemo(() => [
    weekReview(sessions, weekStart(new Date(), offset)),
    weekReview(sessions, weekStart(new Date(), offset - 1)),
    // `today` moves the week forward when the app stays open over midnight.
  ], [offset, sessions, today]);
  const [allShown, setAllShown] = useState(false);
  const select = (day: string) => { setSelected(day); setAllShown(false); };
  const move = (next: number) => {
    setOffset(next);
    select(next === 0 ? today : getDateKey(weekStart(new Date(), next)));
  };
  const max = Math.max(1, ...week.days.map((day) => day.seconds));
  const inHours = max >= 3_600;
  const daySessions = week.sessions
    .filter((session) => getIsoDateKey(session.startedAt) === selected)
    // The latest first: that is what a person comes to look at.
    .sort((left, right) => right.startedAt.localeCompare(left.startedAt));
  const change = week.totalSeconds - previous.totalSeconds;
  const name = offset === 0 ? '这周' : offset === -1 ? '上周' : '那一周';

  const count = finishedSessions(sessions);
  const found = foundBy(count);

  return <main className="page review">
    <header className="page-header">
      <h1>{week.totalSeconds ? `${name}专注了 ${formatDuration(week.totalSeconds)}` : `${name}还没有专注记录`}</h1>
      {week.totalSeconds ? <p>{week.completed} 段完整专注{offset !== 0 && previous.totalSeconds && Math.abs(change) >= 60
        ? `，比前一周${change > 0 ? '多' : '少'} ${formatDuration(Math.abs(change))}` : ''}</p> : null}
    </header>
    <SectionNav page="review" active={active} />
    <div className="review__columns" data-mobile-hidden={active !== ''}>
    <section className="card">
    <h2>每天专注<small>{inHours ? '小时' : '分钟'}</small></h2>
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
      onClick={() => select(day.key)}
    >
      <span className="week__value">{day.seconds < 60 ? '' : inHours ? (day.seconds / 3_600).toFixed(1) : Math.round(day.seconds / 60)}</span>
      <i style={{ height: `${day.seconds / max * 100}%` }} />
      <span>{NAMES[index]}</span>
    </button>)}</div>
    </section>
    <section className="card">
      <h2>{dayTitle(selected)}{daySessions.length ? <small>{daySessions.length} 段</small> : null}</h2>
      {daySessions.length ? <><ol className={allShown ? 'timeline' : 'timeline timeline--short'} tabIndex={daySessions.length > SHORT ? 0 : undefined} aria-label="这一天的专注">{daySessions.map((session) => <li key={session.id}>
        <time>{time.format(new Date(session.startedAt))}–{time.format(new Date(session.endedAt))}</time>
        <div><strong>{session.taskTitle}</strong><small>{[
          subjectLabel(session.subject),
          session.result === 'completed' ? '' : `提前退出：${session.interruptionReason ?? '未填写原因'}`,
        ].filter(Boolean).join(' · ')}</small></div>
        <span>{formatDuration(session.effectiveSeconds)}</span>
      </li>)}</ol>
        {daySessions.length > SHORT ? <button className="button button--ghost timeline-more" type="button" aria-expanded={allShown} onClick={() => setAllShown(!allShown)}>{allShown ? '收起' : `全部 ${daySessions.length} 段`}</button> : null}
      </> : <p className="muted">这一天没有专注记录。</p>}
    </section>
    </div>
    {week.totalSeconds ? <div className="review__columns" data-mobile-hidden={active !== 'stats'}>
      <section className="card"><h2>时间花在哪</h2><Bars rows={week.subjects} format={formatDuration} tone="focus" /></section>
      <section className="card"><h2>什么打断了你</h2>{week.interruptions.length
        ? <Bars rows={week.interruptions} format={(value) => `${value} 次`} tone="rest" />
        : <p className="muted">这一周没有被打断。</p>}</section>
    </div> : active === 'stats' ? <p className="mobile-empty muted">{name}还没有可分析的专注记录。</p> : null}
    <section className="card" data-mobile-hidden={active !== 'scenery'}>
      <div className="card__title">
        <h2>海上风景<small>{found.length} / {FINDS.length}</small></h2>
        <button className="button button--outline button--small" type="button" onClick={onArrange}>布置海面</button>
      </div>
      <ul className="finds">{FINDS.map((find) => {
        const missing = find.need - count;
        return <li key={find.id} className={missing > 0 ? 'finds__item finds__item--missing' : 'finds__item'}>
          <div><FindArt id={find.id} /></div>
          {missing > 0 ? <span>还差 {missing} 段</span> : <strong>{find.name}</strong>}
        </li>;
      })}</ul>
    </section>
  </main>;
}
