import { AudioLines, CloudRain, VolumeX, Waves, Wind } from 'lucide-react';
import type { CSSProperties } from 'react';
import { prepareSound } from './alerts';
import { AMBIENT_SOUNDS, type AmbientChoice, type AmbientKind } from './ambient';

const ICONS = { off: VolumeX, white: Wind, rain: CloudRain, waves: Waves, brown: AudioLines };

export function AmbientIcon({ kind, size }: { kind: AmbientKind; size: number }) {
  const Icon = ICONS[kind];
  return <Icon size={size} aria-hidden="true" />;
}

export function AmbientPicker({ choice, onChange }: {
  choice: AmbientChoice;
  onChange: (choice: AmbientChoice) => void;
}) {
  return <div className="ambient">
    <div className="ambient__sounds" role="group" aria-label="环境音">{AMBIENT_SOUNDS.map(([kind, label]) => <button
      key={kind}
      type="button"
      aria-pressed={choice.kind === kind}
      onClick={() => { prepareSound(); onChange({ ...choice, kind }); }}
    ><i><AmbientIcon kind={kind} size={20} /></i>{label}</button>)}</div>
    <input
      type="range" min="0" max="1" step="0.05" aria-label="环境音音量"
      disabled={choice.kind === 'off'}
      value={choice.volume}
      style={{ '--volume': choice.volume } as CSSProperties}
      onChange={(event) => onChange({ ...choice, volume: Number(event.target.value) })}
    />
  </div>;
}
