import { AudioLines, CloudRain, Volume2, VolumeX, Waves, Wind } from 'lucide-react';
import type { CSSProperties } from 'react';
import { prepareSound } from './alerts';
import { AMBIENT_SOUNDS, DEFAULT_VOLUME, MIN_VOLUME, type AmbientKind, type AmbientMix } from './ambient';

const ICONS = { white: Wind, rain: CloudRain, waves: Waves, brown: AudioLines };

function namesOf(mix: AmbientMix) {
  return AMBIENT_SOUNDS.filter(([kind]) => mix[kind] !== undefined);
}

/** What the sound button shows: nothing on, the one that is on, or how many. */
export function describeMix(mix: AmbientMix) {
  const on = namesOf(mix);
  const Icon = on.length === 0 ? VolumeX : on.length === 1 ? ICONS[on[0]![0]] : Volume2;
  return {
    icon: <Icon size={21} aria-hidden="true" />,
    label: on.length === 0 ? '声音' : on.length === 1 ? on[0]![1] : `${on.length} 种声音`,
    detail: on.map(([, name]) => name).join('、') || '静音',
  };
}

export function AmbientPicker({ mix, onChange }: { mix: AmbientMix; onChange: (mix: AmbientMix) => void }) {
  const set = (kind: AmbientKind, volume: number | undefined) => {
    const next = { ...mix };
    if (volume === undefined) delete next[kind];
    else next[kind] = volume;
    prepareSound();
    onChange(next);
  };
  return <>
    <h2>声音</h2>
    <p className="muted">可以同时开几种，各自调音量。</p>
    <div role="group" aria-label="环境音">{AMBIENT_SOUNDS.map(([kind, name]) => {
      const Icon = ICONS[kind];
      const volume = mix[kind];
      return <div className="ambient__sound" key={kind}>
        <button type="button" aria-pressed={volume !== undefined} onClick={() => set(kind, volume === undefined ? DEFAULT_VOLUME : undefined)}>
          <i><Icon size={20} aria-hidden="true" /></i>{name}
        </button>
        {volume !== undefined ? <input
          type="range" min={MIN_VOLUME} max="1" step="0.05" aria-label={`${name}音量`}
          value={volume}
          style={{ '--volume': (volume - MIN_VOLUME) / (1 - MIN_VOLUME) } as CSSProperties}
          onChange={(event) => set(kind, Number(event.target.value))}
        /> : null}
      </div>;
    })}</div>
  </>;
}
