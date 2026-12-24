import type { DailyTask, Task } from '@kaoyan/contracts';
import { ArrowDown, ArrowUp, Minus, Plus, Trash2 } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { SubjectField } from './SubjectField';
import { PRESETS, SUBJECTS, subjectLabel, validateTaskInput } from '../../model.js';

type Preset = DailyTask['timerPreset'];
export interface TaskInput { title: string; subject: string; target: number; preset: Preset }

export function TaskForm({ initial, defaultPreset, subjects, onSave, onCancel, onDelete, onMove }: {
  initial: Task | DailyTask | null;
  defaultPreset: Preset;
  subjects: readonly string[];
  onSave: (input: TaskInput) => Promise<void>;
  onCancel: () => void;
  onDelete?: (() => void) | undefined;
  onMove?: ((direction: -1 | 1) => void) | undefined;
}) {
  const daily = initial && 'pomodoroTarget' in initial ? initial : null;
  const task = initial && 'defaultPomodoroTarget' in initial ? initial : null;
  const [title, setTitle] = useState(initial?.title ?? '');
  const [subject, setSubject] = useState(initial ? subjectLabel(initial.subject) : '');
  const [target, setTarget] = useState(String(daily?.pomodoroTarget ?? task?.defaultPomodoroTarget ?? 1));
  const [preset, setPreset] = useState<Preset>(daily?.timerPreset ?? task?.defaultTimerPreset ?? defaultPreset);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const step = (by: number) => setTarget(String(Math.max(1, Math.min(12, (Number(target) || 0) + by))));
  const targetId = useId();
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    let value: TaskInput;
    try { value = validateTaskInput({ title, subject, target: Number(target), preset }) as TaskInput; }
    catch (reason) { setError(reason instanceof Error ? reason.message : '请检查填写的内容'); return; }
    setBusy(true);
    try { await onSave(value); }
    catch { setError('暂时无法保存，请稍后重试。'); setBusy(false); }
  };
  const options = [...new Set([...Object.values(SUBJECTS), ...subjects.map(subjectLabel)])];
  return <form className="stack" onSubmit={submit}>
    <label className="app-field"><span>任务名称</span><input autoFocus maxLength={60} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
    <div className="form-grid">
      <SubjectField value={subject} options={options} onChange={setSubject} />
      <div className="app-field">
        <label htmlFor={targetId}><span>预计番茄数</span></label>
        <div className="stepper">
          <button className="icon-button" type="button" aria-label="少一个" disabled={Number(target) <= 1} onClick={() => step(-1)}><Minus size={18} /></button>
          <input id={targetId} type="number" min="1" max="12" value={target} onChange={(event) => setTarget(event.target.value)} />
          <button className="icon-button" type="button" aria-label="多一个" disabled={Number(target) >= 12} onClick={() => step(1)}><Plus size={18} /></button>
        </div>
      </div>
    </div>
    <PresetPicker label="计时模式" value={preset} onChange={setPreset} />
    {error ? <p className="form-error" role="alert">{error}</p> : null}
    {onMove ? <div className="setting-row">
      <strong>顺序</strong>
      <div className="form-tools">
        <button className="button button--ghost button--small" type="button" onClick={() => onMove(-1)}><ArrowUp size={16} />上移</button>
        <button className="button button--ghost button--small" type="button" onClick={() => onMove(1)}><ArrowDown size={16} />下移</button>
      </div>
    </div> : null}
    <div className="form-actions">
      {onDelete ? <button className="button button--danger-ghost form-actions__away" type="button" onClick={onDelete}><Trash2 size={16} />删除</button> : null}
      <button className="button button--ghost" type="button" onClick={onCancel}>取消</button>
      <button className="button button--primary" type="submit" disabled={busy}>保存任务</button>
    </div>
  </form>;
}

export function PresetPicker({ label, value, onChange }: {
  label: string;
  value: string;
  onChange: (value: Preset) => void;
}) {
  const name = useId();
  return <fieldset className="segments"><legend>{label}</legend><div>
    {Object.entries(PRESETS).map(([key, text]) => <label key={key} className={value === key ? 'segment segment--on' : 'segment'}>
      <input type="radio" name={name} value={key} checked={value === key} onChange={() => onChange(key as Preset)} />{text}
    </label>)}
  </div></fieldset>;
}
