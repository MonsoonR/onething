import type { Conflict, Settings } from '@kaoyan/contracts';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { DEFAULT_SETTINGS } from '../../model.js';
import { ConflictCenter } from '../conflicts/ConflictCenter';
import { AccountPanel } from '../devices/AccountPanel';
import { PresetPicker } from '../tasks/TaskForm';
import { FontPicker } from './FontPicker';
import { playChime, prepareSound, requestNotifications } from '../timer/alerts';

type Editable = Pick<Settings, 'defaultPreset' | 'customFocusMinutes' |
  'customShortBreakMinutes' | 'customLongBreakMinutes' | 'longBreakInterval' |
  'soundEnabled' | 'notificationsEnabled'>;

const NUMBERS = [
  ['customFocusMinutes', '专注分钟', 180],
  ['customShortBreakMinutes', '短休息分钟', 60],
  ['customLongBreakMinutes', '长休息分钟', 120],
  ['longBreakInterval', '几段专注后长休息', 12],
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

export function SettingsPage({ settings, conflicts, sync, isAdmin, onInvites, onSave, onError }: {
  settings: Settings | null;
  conflicts: Conflict[];
  sync: ReactNode;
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
    for (const [key, , max] of NUMBERS)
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
  return <main className="page">
    <header className="page-header"><h1>设置</h1></header>
    <form className="settings-section stack" onSubmit={submit}>
      <h2>计时</h2>
      <PresetPicker label="默认计时模式" value={draft.defaultPreset} onChange={(defaultPreset) => setDraft({ ...draft, defaultPreset })} />
      <div className="form-grid form-grid--four">{NUMBERS.map(([key, label, max]) => <label className="app-field" key={key}>
        <span>{label}</span>
        <input type="number" min="1" max={max} value={draft[key] || ''} onChange={(event) => setDraft({ ...draft, [key]: Number(event.target.value) })} />
      </label>)}</div>
      <p className="muted">前三项用于“自定义”模式，长休息的间隔对所有模式生效。</p>
      <h2>提醒</h2>
      <label className="toggle"><span><strong>完成提示音</strong><small>专注或休息结束时响一声</small></span><input type="checkbox" aria-label="完成提示音" checked={draft.soundEnabled} onChange={(event) => {
        setDraft({ ...draft, soundEnabled: event.target.checked });
        if (event.target.checked) { prepareSound(); playChime(); }
      }} /></label>
      <label className="toggle"><span><strong>桌面通知</strong><small>一事在后台打开时也能提醒你</small></span><input type="checkbox" aria-label="桌面通知" checked={draft.notificationsEnabled} onChange={(event) => void toggleNotifications(event.target.checked)} /></label>
      <div><button className="button button--primary" type="submit" disabled={!settings}>保存设置</button></div>
    </form>
    <FontPicker onError={onError} />
    <section className="settings-section stack">
      <h2>数据</h2>
      {sync}
      <p className="muted">把任务、专注记录和设置下载成一个 JSON 文件。需要联网。</p>
      <div><a className="button button--outline" href="/api/export" download>导出我的数据</a></div>
    </section>
    <ConflictCenter conflicts={conflicts} />
    <AccountPanel />
    {isAdmin ? <section className="settings-section stack"><h2>管理</h2><div><button className="button button--outline" type="button" onClick={onInvites}>邀请管理</button></div></section> : null}
  </main>;
}
