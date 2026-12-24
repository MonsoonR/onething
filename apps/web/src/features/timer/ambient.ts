import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { soundContext } from './alerts';
import { loadRecording, type Recorded } from './recordings';

export const AMBIENT_SOUNDS = [
  ['rain', '雨声'], ['waves', '海浪'], ['wind', '风声'], ['thunder', '远雷'],
  ['fire', '篝火'], ['crickets', '虫鸣'], ['white', '白噪音'], ['brown', '低鸣'],
] as const;
export type AmbientKind = typeof AMBIENT_SOUNDS[number][0];
/** The volume of every sound that is on. Several can play together. */
export type AmbientMix = Partial<Record<AmbientKind, number>>;

export const DEFAULT_VOLUME = 0.5;
export const MIN_VOLUME = 0.05;

export interface Ambience {
  mix: AmbientMix;
  volume: number;
  muted: boolean;
  automatic: boolean;
}

export const SCENES = {
  海岸: { waves: 0.6, wind: 0.25 },
  窗边雨: { rain: 0.55, thunder: 0.15 },
  营火夜: { fire: 0.55, crickets: 0.25 },
} satisfies Record<string, AmbientMix>;

export function sceneAt(hour: number): keyof typeof SCENES {
  return hour < 6 || hour >= 18 ? '营火夜' : hour < 12 ? '海岸' : '窗边雨';
}

export function sceneName(mix: AmbientMix): string | undefined {
  return Object.entries<AmbientMix>(SCENES).find(([, preset]) =>
    AMBIENT_SOUNDS.every(([kind]) => mix[kind] === preset[kind]))?.[0];
}

const KEY = 'onething-ambient';
const LOOP_SECONDS = 12;
const SEAM_SECONDS = 0.5;
/** Sounds come and go slowly, the way weather does. */
const FADE_IN_SECONDS = 1.6;
const FADE_OUT_SECONDS = 1;

function validMix(value: Record<string, unknown>): AmbientMix {
  // The first version stored one sound as { kind, volume }.
  const saved = typeof value.kind === 'string' ? { [value.kind]: value.volume } : value;
  return Object.fromEntries(AMBIENT_SOUNDS.flatMap(([kind]) => {
    const volume = saved[kind];
    return typeof volume === 'number' && Number.isFinite(volume)
      ? [[kind, Math.min(1, Math.max(MIN_VOLUME, volume))]] : [];
  }));
}

export function readAmbience(raw: string | null): Ambience {
  const fallback = { mix: {}, volume: 0.75, muted: false, automatic: false };
  try {
    const saved = JSON.parse(raw ?? 'null');
    if (!saved || typeof saved !== 'object') return fallback;
    if (!saved.mix || typeof saved.mix !== 'object') return { ...fallback, mix: validMix(saved) };
    return {
      mix: validMix(saved.mix),
      volume: typeof saved.volume === 'number' && Number.isFinite(saved.volume) && saved.volume > 0
        ? Math.min(saved.volume, 1) : fallback.volume,
      muted: saved.muted === true,
      automatic: saved.automatic === true,
    };
  } catch { return fallback; }
}

/** Allow headroom for overlapping layers without quieting a single sound. */
export function mixGain({ volume, muted, mix }: Ambience): number {
  const power = Object.values(mix).reduce((sum, level) => sum + level ** 2, 0);
  return muted ? 0 : volume / Math.sqrt(Math.max(1, power));
}

// The master fader is independent of weather intensity and of completion alerts.
const outputs = new WeakMap<BaseAudioContext, GainNode>();
export function outputOf(context: BaseAudioContext): GainNode {
  let output = outputs.get(context);
  if (!output) {
    output = new GainNode(context, { gain: 0 });
    // Sudden sparks and claps stop here instead of clipping.
    const ceiling = new DynamicsCompressorNode(context, { threshold: -4, knee: 0, ratio: 20, attack: 0.002, release: 0.15 });
    // The mix has headroom to spare, and phone speakers need the level.
    output.connect(new GainNode(context, { gain: 2 })).connect(ceiling).connect(new GainNode(context, { gain: 0.85 })).connect(context.destination);
    outputs.set(context, output);
  }
  return output;
}

/**
 * Fills one loop of noise. The start is blended with what follows the end, so
 * the loop has no audible seam.
 */
export function noiseLoop(rate: number, color: 'white' | 'brown', random = Math.random): Float32Array<ArrayBuffer> {
  const length = Math.floor(rate * LOOP_SECONDS);
  const seam = Math.floor(rate * SEAM_SECONDS);
  const raw = new Float32Array(length + seam);
  let last = 0;
  for (let index = 0; index < raw.length; index += 1) {
    const white = random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    raw[index] = color === 'white' ? white * 0.35 : last * 3;
  }
  const loop = raw.slice(0, length);
  for (let index = 0; index < seam; index += 1) {
    const mix = index / seam;
    loop[index] = raw[index]! * Math.sqrt(mix) + raw[length + index]! * Math.sqrt(1 - mix);
  }
  return loop;
}

/** Where a playing recording is, so that the picture can move with it. */
export interface Motion {
  strength: readonly number[];
  seconds: number;
  /** Seconds into the loop. */
  at: () => number;
}
let motions: ReadonlyMap<AmbientKind, Motion> = new Map();
const watchers = new Set<() => void>();
function setMotion(kind: AmbientKind, motion: Motion | undefined): void {
  const next = new Map(motions);
  if (motion) next.set(kind, motion);
  else next.delete(kind);
  motions = next;
  watchers.forEach((watcher) => watcher());
}
function watchMotions(watcher: () => void) {
  watchers.add(watcher);
  return () => { watchers.delete(watcher); };
}
const currentMotions = () => motions;
export function useMotions(): ReadonlyMap<AmbientKind, Motion> {
  return useSyncExternalStore(watchMotions, currentMotions);
}

/** From 0 to 1 while the volume goes from one value to another. */
export function between(from: number, to: number) {
  return (volume: number) => {
    const part = Math.max(0, Math.min(1, (volume - from) / (to - from)));
    return part * part * (3 - 2 * part);
  };
}
/** A frequency that rises evenly, as an ear hears it, from the lowest volume to the highest. */
const rising = (low: number, high: number) => (volume: number) => low * (high / low) ** volume;
const always = () => 1;

/** One part of a sound: what it plays, how strong it is at each volume, and how bright. */
interface Layer {
  plays?: 'recording' | 'grains' | 'rumble';
  level: number;
  grows?: (volume: number) => number;
  speed?: number;
  lowpass?: (volume: number) => number;
  highpass?: number;
}

/** Volume also changes the scene, from embers to a roaring fire or drizzle to a downpour. */
const LAYERS: Record<Recorded, readonly Layer[]> = {
  fire: [
    // Both layers play continuously. The natural crackles are already in the recording.
    { level: 1.32, lowpass: rising(1_800, 10_000) },
    { level: 0.85, speed: 0.86, lowpass: rising(620, 2_800) },
  ],
  rain: [
    { plays: 'grains', level: 1.2, grows: (volume) => 1 - 0.5 * between(0.45, 0.9)(volume) },
    { level: 1.35, lowpass: rising(3_800, 13_000) },
    { level: 0.9, grows: between(0.35, 1), speed: 0.83 },
    { plays: 'rumble', level: 0.16, grows: between(0.6, 1), lowpass: () => 420 },
  ],
  waves: [
    { level: 1.35, lowpass: rising(1_100, 13_000) },
    { level: 0.7, grows: between(0.45, 1), speed: 0.79, lowpass: () => 5_000 },
  ],
  wind: [
    { level: 1, lowpass: rising(420, 9_000) },
    { level: 0.9, grows: between(0, 0.5), speed: 0.79 },
    { level: 0.8, grows: between(0.55, 1), speed: 1.27, highpass: 420 },
  ],
  thunder: [
    // Far thunder is only a rumble; the closer it is, the more of the clap is left.
    { level: 0.58, lowpass: rising(170, 5_000) },
    { plays: 'rumble', level: 0.1, lowpass: () => 400 },
  ],
  crickets: [
    { level: 0.92 },
    { level: 0.55, grows: between(0.35, 0.8), speed: 0.94 },
    { level: 0.45, grows: between(0.6, 1), speed: 1.05 },
  ],
};

/** What a volume sounds like, in a word. */
const WORDS: Record<AmbientKind, readonly [string, string, string, string]> = {
  rain: ['细雨', '小雨', '大雨', '暴雨'],
  waves: ['微波', '轻浪', '海浪', '大浪'],
  wind: ['微风', '清风', '大风', '狂风'],
  thunder: ['天边', '远处', '渐近', '近处'],
  fire: ['余烬', '小火', '旺火', '大火'],
  crickets: ['几只', '一片', '成片', '满夜'],
  white: ['很轻', '轻', '适中', '响'],
  brown: ['很轻', '轻', '适中', '响'],
};
export function wordFor(kind: AmbientKind, volume: number): string {
  return WORDS[kind][Math.min(3, Math.floor(volume * 4))]!;
}

/** Starts a sound and returns the function that fades it out. */
export function play(context: BaseAudioContext, output: AudioNode, kind: AmbientKind, volume: number, onFail: () => void) {
  const master = context.createGain();
  master.gain.value = 0;
  master.connect(output);
  const nodes: AudioScheduledSourceNode[] = [];
  /** Sets every layer for a volume, within a number of seconds. */
  const shapes: ((volume: number, seconds: number) => void)[] = [];
  let wanted = volume;
  let stopped = false;
  // Layers come in as the volume rises, so the whole needs to rise less.
  const loudness = (value: number) => value ** 0.8;
  const fadeIn = () => {
    shapes.forEach((shape) => shape(wanted, 0));
    master.gain.setTargetAtTime(loudness(wanted), context.currentTime, FADE_IN_SECONDS / 3);
  };
  const loop = (buffer: AudioBuffer, layer: Layer, offset = 0) => {
    const { level, grows = always, speed = 1, lowpass, highpass } = layer;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = speed;
    const gain = context.createGain();
    let last: AudioNode = source;
    if (highpass) last = last.connect(new BiquadFilterNode(context, { type: 'highpass', frequency: highpass }));
    const low = lowpass ? new BiquadFilterNode(context, { type: 'lowpass', frequency: lowpass(wanted) }) : null;
    if (low) last = last.connect(low);
    last.connect(gain).connect(master);
    shapes.push((value, seconds) => {
      const at = context.currentTime;
      if (seconds) {
        gain.gain.setTargetAtTime(level * grows(value), at, seconds / 3);
        low?.frequency.setTargetAtTime(lowpass!(value), at, seconds / 3);
      } else {
        gain.gain.value = level * grows(value);
        if (low) low.frequency.value = lowpass!(value);
      }
    });
    source.start(0, offset);
    nodes.push(source);
  };
  const noise = (color: 'white' | 'brown', layer: Layer) => {
    // Each ear hears its own noise, which sounds wide instead of inside the head.
    const channels = [noiseLoop(context.sampleRate, color), noiseLoop(context.sampleRate, color)];
    const buffer = context.createBuffer(2, channels[0]!.length, context.sampleRate);
    channels.forEach((samples, channel) => buffer.copyToChannel(samples, channel));
    loop(buffer, layer);
  };
  if (kind === 'white' || kind === 'brown') {
    if (kind === 'white') noise('white', { level: 0.34, lowpass: rising(2_600, 9_000) });
    else noise('brown', { level: 0.36, lowpass: rising(420, 1_200) });
    fadeIn();
  } else void loadRecording(kind).then(({ buffer, grains, strength }) => {
    if (stopped) return;
    // Thunder starts from the top, a few seconds before its first clap; the rest starts anywhere.
    const offset = kind === 'thunder' ? 0 : Math.random() * buffer.duration;
    const started = context.currentTime;
    LAYERS[kind].forEach((layer, nth) => {
      if (layer.plays === 'rumble') noise('brown', layer);
      else if (layer.plays === 'grains') { if (grains) loop(grains, layer, nth * grains.duration / 3); }
      // The first one is what the picture follows; the others start elsewhere in the same recording.
      else loop(buffer, layer, layer.speed ? (offset + nth * buffer.duration / 3) % buffer.duration : offset);
    });
    fadeIn();
    setMotion(kind, { strength, seconds: buffer.duration, at: () => (offset + context.currentTime - started) % buffer.duration });
  }).catch(() => { if (!stopped) onFail(); });
  return {
    setVolume: (value: number) => {
      if (value === wanted) return;
      wanted = value;
      // Before the recording is there, nothing plays yet.
      if (!nodes.length) return;
      shapes.forEach((shape) => shape(value, 0.6));
      master.gain.setTargetAtTime(loudness(value), context.currentTime, 0.15);
    },
    stop: () => {
      stopped = true;
      setMotion(kind, undefined);
      master.gain.cancelScheduledValues(context.currentTime);
      master.gain.setTargetAtTime(0, context.currentTime, FADE_OUT_SECONDS / 3);
      nodes.forEach((node) => node.stop(context.currentTime + FADE_OUT_SECONDS * 2));
      globalThis.setTimeout(() => master.disconnect(), FADE_OUT_SECONDS * 3_000);
    },
  };
}

/** Plays the chosen sounds while `playing`. The mix stays on this device. */
export function useAmbient(playing: boolean, onFail: (name: string) => void, hour: number) {
  const [saved, setSettings] = useState<Ambience>(() => {
    try { return readAmbience(globalThis.localStorage?.getItem(KEY) ?? null); } catch { return readAmbience(null); }
  });
  const scene = sceneAt(hour);
  const settings = useMemo<Ambience>(() => saved.automatic ? { ...saved, mix: SCENES[scene] } : saved, [scene, saved]);
  const { mix, muted } = settings;
  const running = useRef(new Map<AmbientKind, ReturnType<typeof play>>());
  useEffect(() => {
    if (!playing || !Object.keys(settings.mix).length) return;
    const context = soundContext();
    if (context) outputOf(context).gain.setTargetAtTime(mixGain(settings), context.currentTime, 0.04);
  }, [playing, settings]);
  useEffect(() => {
    for (const [kind, name] of AMBIENT_SOUNDS) {
      const volume = playing && !muted ? mix[kind] : undefined;
      const sound = running.current.get(kind);
      if (volume === undefined) {
        sound?.stop();
        running.current.delete(kind);
      } else if (sound) sound.setVolume(volume);
      else {
        const context = soundContext();
        if (context) running.current.set(kind, play(context, outputOf(context), kind, volume, () => {
          // Off again, so that the next change of the mix or the timer tries once more.
          running.current.delete(kind);
          onFail(name);
        }));
      }
    }
  }, [mix, muted, onFail, playing]);
  useEffect(() => {
    const sounds = running.current;
    return () => {
      sounds.forEach((sound) => sound.stop());
      sounds.clear();
    };
  }, []);
  const change = useCallback((next: Ambience) => {
    setSettings(next);
    try { globalThis.localStorage?.setItem(KEY, JSON.stringify(next)); } catch { /* Kept until reload. */ }
  }, []);
  return [settings, change] as const;
}
