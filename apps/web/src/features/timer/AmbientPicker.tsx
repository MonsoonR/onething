import { AudioLines, CloudFog, CloudLightning, CloudRain, Flame, Sprout, Volume2, VolumeX, Waves, Wind } from 'lucide-react';
import type { CSSProperties } from 'react';
import { prepareSound } from './alerts';
import { AMBIENT_SOUNDS, DEFAULT_VOLUME, MIN_VOLUME, wordFor, type AmbientKind, type AmbientMix } from './ambient';

const ICONS = {
  rain: CloudRain, waves: Waves, wind: Wind, thunder: CloudLightning,
  fire: Flame, crickets: Sprout, white: CloudFog, brown: AudioLines,
};

function namesOf(mix: AmbientMix) {
  return AMBIENT_SOUNDS.filter(([kind]) => mix[kind] !== undefined);
}

/** What the sound button shows: nothing on, the one that is on, or how many are. */
export function describeMix(mix: AmbientMix) {
  const on = namesOf(mix);
  const Icon = on.length === 0 ? VolumeX : on.length === 1 ? ICONS[on[0]![0]] : Volume2;
  return {
    icon: <Icon size={20} aria-hidden="true" />,
    label: on.length === 0 ? '氛围' : on.length === 1 ? on[0]![1] : `${on.length} 种声音`,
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
    <div className="sounds" role="group" aria-label="环境音">{AMBIENT_SOUNDS.map(([kind, name]) => {
      const Icon = ICONS[kind];
      const on = mix[kind] !== undefined;
      return <button key={kind} type="button" aria-pressed={on} onClick={() => set(kind, on ? undefined : DEFAULT_VOLUME)}>
        <Icon size={22} aria-hidden="true" />{name}
      </button>;
    })}</div>
    {namesOf(mix).length ? <div className="volumes">{namesOf(mix).map(([kind, name]) => {
      const volume = mix[kind]!;
      return <label key={kind}><span>{name}</span><input
        type="range" min={MIN_VOLUME} max="1" step="0.05" aria-label={`${name}大小`} aria-valuetext={wordFor(kind, volume)}
        value={volume}
        style={{ '--volume': (volume - MIN_VOLUME) / (1 - MIN_VOLUME) } as CSSProperties}
        onChange={(event) => set(kind, Number(event.target.value))}
      /><output>{wordFor(kind, volume)}</output></label>;
    })}</div> : null}
  </>;
}
