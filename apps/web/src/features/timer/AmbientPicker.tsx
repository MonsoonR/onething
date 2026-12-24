import { prepareSound } from './alerts';
import { AMBIENT_SOUNDS, type AmbientChoice } from './ambient';

export function AmbientPicker({ choice, onChange }: {
  choice: AmbientChoice;
  onChange: (choice: AmbientChoice) => void;
}) {
  return <div className="ambient">
    <div className="lengths" role="group" aria-label="环境音">{AMBIENT_SOUNDS.map(([kind, label]) => <button
      key={kind}
      type="button"
      aria-pressed={choice.kind === kind}
      aria-label={kind === 'off' ? '关闭环境音' : label}
      onClick={() => { prepareSound(); onChange({ ...choice, kind }); }}
    >{label}</button>)}</div>
    {choice.kind === 'off' ? null : <input
      type="range" min="0" max="1" step="0.05" aria-label="环境音音量"
      value={choice.volume}
      onChange={(event) => onChange({ ...choice, volume: Number(event.target.value) })}
    />}
  </div>;
}
