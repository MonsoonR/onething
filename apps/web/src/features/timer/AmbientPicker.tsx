import { AudioLines, ChevronDown, CloudFog, CloudLightning, CloudRain, Flame, Sprout, SunMoon, Volume2, VolumeX, Waves, Wind } from 'lucide-react';
import type { CSSProperties } from 'react';
import { prepareSound } from './alerts';
import { AMBIENT_SOUNDS, DEFAULT_VOLUME, MIN_VOLUME, SCENES, sceneName, wordFor, type Ambience, type AmbientKind, type AmbientMix } from './ambient';

const ICONS = {
  rain: CloudRain, waves: Waves, wind: Wind, thunder: CloudLightning,
  fire: Flame, crickets: Sprout, white: CloudFog, brown: AudioLines,
};
const PRESETS = [['自动', SunMoon], ['海岸', Waves], ['窗边雨', CloudRain], ['营火夜', Flame]] as const;

function namesOf(mix: AmbientMix) {
  return AMBIENT_SOUNDS.filter(([kind]) => mix[kind] !== undefined);
}

export function describeMix({ mix, muted, automatic }: Ambience) {
  const on = namesOf(mix);
  const quiet = !on.length || muted;
  const Icon = quiet ? VolumeX : on.length === 1 ? ICONS[on[0]![0]] : Volume2;
  const name = sceneName(mix);
  return {
    icon: <Icon size={20} aria-hidden="true" />,
    label: quiet ? '氛围' : name ?? (on.length === 1 ? on[0]![1] : `${on.length} 种声音`),
    detail: quiet ? '静音' : (automatic ? '自动，' : '') + (name ?? on.map(([, label]) => label).join('、')),
  };
}

export function AmbientPicker({ settings, onChange }: { settings: Ambience; onChange: (next: Ambience) => void }) {
  const { mix, volume, muted, automatic } = settings;
  const active = namesOf(mix);
  const name = sceneName(mix);
  const level = muted ? 0 : Math.round(volume * 100);
  const apply = (patch: Partial<Ambience>) => {
    prepareSound();
    onChange({ ...settings, ...patch });
  };
  const set = (kind: AmbientKind, value: number | undefined) => {
    const next = { ...mix };
    if (value === undefined) delete next[kind];
    else next[kind] = value;
    apply({ mix: next, automatic: false, muted: false });
  };
  return <>
    <div className="sounds scenes" role="group" aria-label="声音场景">
      {PRESETS.map(([label, Icon]) => <button key={label} type="button"
        aria-pressed={label === '自动' ? automatic : !automatic && name === label}
        onClick={() => apply(label === '自动' ? { automatic: true, muted: false }
          : { mix: SCENES[label], automatic: false, muted: false })}>
        <Icon size={23} aria-hidden="true" />{label}
      </button>)}
    </div>
    {automatic ? <p className="scene-note">随本地时段切换 · 现在是{name}</p> : null}
    {active.length ? <div className="volumes mix-level">
      <button type="button" className="icon-button" aria-label={muted ? '恢复环境音' : '静音环境音'}
        onClick={() => apply({ muted: !muted })}>{muted ? <VolumeX size={21} /> : <Volume2 size={21} />}</button>
      <label><input type="range" min="0" max="100" aria-label="环境音总音量" aria-valuetext={level + '%'}
        value={level} style={{ '--volume': level / 100 } as CSSProperties}
        onChange={(event) => {
          const value = Number(event.target.value);
          apply(value === 0 ? { muted: true } : { muted: false, volume: value / 100 });
        }} /><output>{level}%</output></label>
    </div> : null}
    <details className="mix-details fold">
      <summary><strong>微调</strong><span>{active.map(([, title]) => title).join('、') || '自由搭配'}</span><ChevronDown size={18} aria-hidden="true" /></summary>
      <div className="sounds" role="group" aria-label="环境音">{AMBIENT_SOUNDS.map(([kind, title]) => {
        const Icon = ICONS[kind];
        const on = mix[kind] !== undefined;
        return <button key={kind} type="button" aria-pressed={on} onClick={() => set(kind, on ? undefined : DEFAULT_VOLUME)}>
          <Icon size={22} aria-hidden="true" />{title}
        </button>;
      })}</div>
      {active.length ? <div className="volumes">{active.map(([kind, title]) => {
        const intensity = mix[kind]!;
        return <label key={kind}><span>{title}</span><input
          type="range" min={MIN_VOLUME} max="1" step="0.05" aria-label={`${title}大小`} aria-valuetext={wordFor(kind, intensity)}
          value={intensity}
          style={{ '--volume': (intensity - MIN_VOLUME) / (1 - MIN_VOLUME) } as CSSProperties}
          onChange={(event) => set(kind, Number(event.target.value))}
        /><output>{wordFor(kind, intensity)}</output></label>;
      })}</div> : null}
    </details>
  </>;
}
