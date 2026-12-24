import { Check, LoaderCircle, LogOut, Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Modal } from '../../components.jsx';
import { DockButton, SPACE } from './DockButton';
import type { TimerViewState } from './timer-view-model';

const DONE = '任务已完成';
const OTHER = '其他';
const EXIT_REASONS = [DONE, '临时有事', '注意力分散', '计划调整', OTHER] as const;

const PENDING_LABELS: Partial<Record<TimerViewState, string>> = {
  starting: '正在开始…',
  pausing: '正在暂停…',
  resuming: '正在继续…',
  completing: '正在确认完成…',
  exiting: '正在退出…',
};

type LocalBusyState = 'pausing' | 'resuming' | 'exiting';

const LOCAL_BUSY_LABELS: Record<LocalBusyState, string> = {
  pausing: '正在暂停…',
  resuming: '正在继续…',
  exiting: '正在退出…',
};

function errorMessage(): string {
  return '计时操作暂时无法完成，请重试。';
}

export function TimerControls({
  state,
  onPause,
  onResume,
  onExit,
  before,
  after,
}: {
  state: TimerViewState;
  onPause: (reason: string) => void | Promise<unknown>;
  onResume: () => void | Promise<unknown>;
  onExit: (reason: string) => void | Promise<unknown>;
  /** Dock buttons on either side of the main one, which stays in the middle. */
  before?: ReactNode;
  after?: ReactNode;
}) {
  const [exitOpen, setExitOpen] = useState(false);
  const [other, setOther] = useState(false);
  const [customReason, setCustomReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<LocalBusyState | null>(null);
  const busyRef = useRef<LocalBusyState | null>(null);
  const busyOriginRef = useRef<TimerViewState | null>(null);
  const busySettledRef = useRef(false);
  const stateRef = useRef(state);

  const clearBusy = () => {
    busyRef.current = null;
    busyOriginRef.current = null;
    busySettledRef.current = false;
    setBusy(null);
  };

  useEffect(() => {
    stateRef.current = state;
    if (busyRef.current && busySettledRef.current &&
        state !== busyOriginRef.current) clearBusy();
  }, [state]);

  const runControl = async (
    nextBusy: LocalBusyState,
    action: () => void | Promise<unknown>,
  ) => {
    if (busyRef.current) return;
    busyRef.current = nextBusy;
    busyOriginRef.current = stateRef.current;
    busySettledRef.current = false;
    setBusy(nextBusy);
    setError('');
    try {
      await action();
      busySettledRef.current = true;
      if (stateRef.current !== busyOriginRef.current) clearBusy();
    } catch {
      setError(errorMessage());
      clearBusy();
    }
  };

  const pendingLabel = PENDING_LABELS[state] ??
    (busy ? LOCAL_BUSY_LABELS[busy] : undefined);
  const exitWith = (reason: string) => runControl('exiting', async () => {
    await onExit(reason);
    setExitOpen(false);
  });
  const submitOther = (event: React.FormEvent) => {
    event.preventDefault();
    const reason = customReason.trim();
    if (!reason) {
      setError('请填写退出原因');
      return;
    }
    void exitWith(reason);
  };

  return <>
    <div className="dock">
      {before}
      {pendingLabel ? <DockButton main disabled icon={<LoaderCircle className="spin" size={22} />} label={pendingLabel} />
        : state === 'paused' ? <DockButton
          main
          icon={<Play size={22} fill="currentColor" />}
          label="继续"
          aria-label="继续计时器"
          {...SPACE}
          onClick={() => void runControl('resuming', onResume)}
        />
          : <DockButton
            main
            icon={<Pause size={22} fill="currentColor" />}
            label="暂停"
            aria-label="暂停计时器"
            {...SPACE}
            onClick={() => void runControl('pausing', () => onPause('手动暂停'))}
          />}
      {after}
      {pendingLabel && !exitOpen ? <span role="status" className="sr-only">{pendingLabel}</span> : null}
    </div>
    <button
      className="button exit"
      type="button"
      aria-label="提前退出计时器"
      disabled={pendingLabel !== undefined}
      onClick={() => { setOther(false); setError(''); setExitOpen(true); }}
    ><LogOut size={17} />提前退出</button>
    {!exitOpen && error ? <p className="form-error" role="alert">{error}</p> : null}
    <Modal
      open={exitOpen}
      title="提前退出，因为…"
      dismissible={busy === null}
      onClose={() => { if (!busyRef.current) setExitOpen(false); }}
    >
      <div className="stack stack--tight">
        <div className="reason-list" role="group" aria-label="退出原因">
          {EXIT_REASONS.map((reason) => <button
            className={reason === DONE ? 'reason reason--done' : 'reason'}
            type="button"
            key={reason}
            disabled={busy !== null}
            aria-expanded={reason === OTHER ? other : undefined}
            onClick={() => { if (reason === OTHER) { setOther(true); setError(''); } else void exitWith(reason); }}
          >{reason === DONE ? <Check size={20} aria-hidden="true" /> : null}{reason}</button>)}
        </div>
        {other ? <form onSubmit={submitOther}>
          <label className="app-field">
            <span>自定义退出原因</span>
            <input
              autoFocus
              value={customReason}
              maxLength={500}
              disabled={busy !== null}
              onChange={(event) => { setCustomReason(event.target.value); setError(''); }}
            />
          </label>
          <button className="button button--danger" type="submit" disabled={busy !== null}>确认退出</button>
        </form> : null}
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <button className="button button--primary button--wide" type="button" disabled={busy !== null} onClick={() => setExitOpen(false)}>继续这一段</button>
        {busy === 'exiting' ? <span role="status" className="sr-only">正在退出…</span> : null}
      </div>
    </Modal>
  </>;
}
