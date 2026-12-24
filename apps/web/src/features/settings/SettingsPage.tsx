import type { Conflict, Settings } from '@kaoyan/contracts';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Block } from '../../components/Block';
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
  const numberField = ([key, label, max]: typeof NUMBERS[number]) => <label className="app-field" key={key}>
    <span>{label}</span>
    <input type="number" min="1" max={max} value={draft[key] || ''} onChange={(event) => setDraft({ ...draft, [key]: Number(event.target.value) })} />
  </label>;
  return <main className="page">
    <header className="page-header"><h1>设置</h1></header>
    <form className="settings-form" onSubmit={submit}>
      <Block title="计时">
        <div className="card">
          <PresetPicker label="默认计时模式" value={draft.defaultPreset} onChange={(defaultPreset) => setDraft({ ...draft, defaultPreset })} />
          <fieldset className="group"><legend>自定义时长</legend>
            <div className="form-grid form-grid--three">{NUMBERS.slice(0, 3).map(numberField)}</div>
          </fieldset>
          <div className="group">{NUMBERS.slice(3).map(numberField)}</div>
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
        <div><button className="button button--primary" type="submit" disabled={!settings}>保存设置</button></div>
      </Block>
    </form>
    <FontPicker onError={onError} />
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
  </main>;
}
