import type { Conflict, Settings } from '@kaoyan/contracts';
import { ChevronDown } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Block } from '../../components/Block';
import { DEFAULT_SETTINGS } from '../../model.js';
import { ConflictCenter } from '../conflicts/ConflictCenter';
import { AccountPanel } from '../devices/AccountPanel';
import { PresetPicker } from '../tasks/TaskForm';
import { CC_BY_URL, CREDITS } from './credits';
import { FontPicker } from './FontPicker';
import { playChime, prepareSound, requestNotifications } from '../timer/alerts';

type Editable = Pick<Settings, 'defaultPreset' | 'customFocusMinutes' |
  'customShortBreakMinutes' | 'customLongBreakMinutes' | 'longBreakInterval' |
  'soundEnabled' | 'notificationsEnabled'>;

const NUMBERS = [
  ['customFocusMinutes', '自定义专注', '分钟', 180],
  ['customShortBreakMinutes', '自定义短休息', '分钟', 60],
  ['customLongBreakMinutes', '自定义长休息', '分钟', 120],
  ['longBreakInterval', '长休息间隔', '段专注', 12],
] as const;

function editable(settings: Settings | null): Editable {
  const value = settings ?? (DEFAULT_SETTINGS as Editable);
  return {
    defaultPreset: value.defaultPreset,
    customFocusMinutes: value.customFocusMinutes,
    customShortBreakMinutes: value.customShortBreakMinutes,
    customLongBreakMinutes: value.customLongBreakMinutes,
    longBreakInterval: value.longBreakInterval,
    soundEnabled: value.soundEnabled,
    notificationsEnabled: value.notificationsEnabled,
  };
}

export function SettingsPage({ settings, conflicts, sync, scenery, isAdmin, onInvites, onSave, onError }: {
  settings: Settings | null;
  conflicts: Conflict[];
  sync: ReactNode;
  scenery: ReactNode;
  isAdmin: boolean;
  onInvites: () => void;
  onSave: (id: string, patch: Editable) => Promise<void>;
  onError: (message: string) => void;
}) {
  const [draft, setDraft] = useState(() => editable(settings));
  // Only a new version may replace what the person is typing.
  useEffect(() => setDraft(editable(settings)), [settings?.id, settings?.version]);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!settings) return onError('设置暂时无法保存，请稍后再试。');
    const patch = { ...draft };
    for (const [key, , , max] of NUMBERS)
      patch[key] = Math.min(max, Math.max(1, Math.round(Number(draft[key])) || 1));
    await onSave(settings.id, patch);
  };
  const toggleNotifications = async (enabled: boolean) => {
    if (enabled && !(await requestNotifications())) {
      onError('浏览器没有允许通知，请在浏览器的网站设置里打开。');
      return;
    }
    setDraft((current) => ({ ...current, notificationsEnabled: enabled }));
  };
  const saved = editable(settings);
  const changed = (Object.keys(saved) as (keyof Editable)[]).some((key) => draft[key] !== saved[key]);
  return <main className="page">
    <header className="page-header"><h1>设置</h1></header>
    <form className="settings-form" onSubmit={submit}>
      <Block title="计时">
        <div className="card">
          <PresetPicker label="默认计时模式" value={draft.defaultPreset} onChange={(defaultPreset) => setDraft({ ...draft, defaultPreset })} />
          <div className="numbers">{NUMBERS.map(([key, label, unit, max]) => <label className="setting-row" key={key}>
            <strong>{label}</strong>
            <span className="number"><input type="number" min="1" max={max} aria-label={`${label}${unit}`} value={draft[key] || ''} onChange={(event) => setDraft({ ...draft, [key]: Number(event.target.value) })} />{unit}</span>
          </label>)}</div>
        </div>
      </Block>
      <Block title="提醒">
        <div className="card card--rows">
          <label className="toggle"><span><strong>完成提示音</strong></span><input type="checkbox" aria-label="完成提示音" checked={draft.soundEnabled} onChange={(event) => {
            setDraft({ ...draft, soundEnabled: event.target.checked });
            if (event.target.checked) { prepareSound(); playChime(); }
          }} /></label>
          <label className="toggle"><span><strong>桌面通知</strong></span><input type="checkbox" aria-label="桌面通知" checked={draft.notificationsEnabled} onChange={(event) => void toggleNotifications(event.target.checked)} /></label>
        </div>
      </Block>
      {changed ? <div className="save-bar">
        <span>设置有改动</span>
        <button className="button button--ghost button--small" type="button" onClick={() => setDraft(saved)}>撤销</button>
        <button className="button button--primary button--small" type="submit" disabled={!settings}>保存设置</button>
      </div> : null}
    </form>
    <FontPicker onError={onError} />
    <Block title="海面" note="只影响这台设备"><div className="card" id="scenery">{scenery}</div></Block>
    <ConflictCenter conflicts={conflicts} />
    <Block title="数据">
      <div className="card card--rows">
        {sync}
        <div className="setting-row"><span><strong>导出我的数据</strong></span><a className="button button--outline button--small" href="/api/export" download>导出</a></div>
      </div>
    </Block>
    <AccountPanel />
    {isAdmin ? <Block title="管理">
      <div className="card card--rows"><div className="setting-row"><span><strong>邀请新用户</strong></span><button className="button button--outline button--small" type="button" onClick={onInvites}>邀请管理</button></div></div>
    </Block> : null}
    <Block title="关于">
      <details className="card card--rows fold">
        <summary><strong>环境音录音来源</strong><ChevronDown size={18} aria-hidden="true" /></summary>
        <div className="credits">
          <ul>{CREDITS.map((credit) => <li key={credit.sound}>
            <strong>{credit.sound}</strong>
            <span><a href={credit.url} target="_blank" rel="noreferrer">{credit.title}</a><small>{credit.by} · {credit.licence}</small></span>
          </li>)}</ul>
          <p className="muted">录音经过剪辑和响度调整。<a href={CC_BY_URL} target="_blank" rel="noreferrer">CC BY 4.0 授权说明</a></p>
        </div>
      </details>
    </Block>
  </main>;
}
