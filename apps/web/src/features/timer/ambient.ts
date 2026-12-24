import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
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

const KEY = 'onething-ambient';
const LOOP_SECONDS = 12;
const SEAM_SECONDS = 0.5;
/** Sounds come and go slowly, the way weather does. */
const FADE_IN_SECONDS = 1.6;
const FADE_OUT_SECONDS = 1;

export function readAmbient(raw: string | null): AmbientMix {
  try {
    const value = JSON.parse(raw ?? '') as Record<string, unknown>;
    // The first version stored one sound as { kind, volume }.
    const saved = typeof value.kind === 'string' ? { [value.kind]: value.volume } : value;
    return Object.fromEntries(AMBIENT_SOUNDS.flatMap(([kind]) => {
      const volume = saved[kind];
      return typeof volume === 'number' && Number.isFinite(volume)
        ? [[kind, Math.min(1, Math.max(MIN_VOLUME, volume))]] : [];
    }));
  } catch { return {}; }
}

/** Every sound goes through one gentle limiter: a full mix does not distort, and a wave does not push the rain aside. */
const outputs = new WeakMap<AudioContext, AudioNode>();
function outputOf(context: AudioContext): AudioNode {
  let output = outputs.get(context);
  if (!output) {
    output = new DynamicsCompressorNode(context, { threshold: -14, knee: 14, ratio: 3, attack: 0.02, release: 0.4 });
    // Sudden sparks and claps stop here instead of clipping.
    const ceiling = new DynamicsCompressorNode(context, { threshold: -4, knee: 0, ratio: 20, attack: 0.002, release: 0.15 });
    output.connect(ceiling).connect(context.destination);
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

/**
 * How each recording is played: its level, and the speeds of its layers. A short recording gets two
 * layers at different speeds, so that it does not repeat in the same way.
 */
const RECORDED: Record<Recorded, { level: number; speeds?: readonly number[] }> = {
  rain: { level: 1.9 },
  waves: { level: 1.6 },
  wind: { level: 0.9, speeds: [1, 0.79] },
  thunder: { level: 1.2 },
  fire: { level: 1.7 },
  crickets: { level: 1.6 },
};

/** Starts a sound and returns the function that fades it out. */
function play(context: AudioContext, kind: AmbientKind, volume: number, onFail: () => void) {
  const master = context.createGain();
  master.gain.value = 0;
  master.connect(outputOf(context));
  const nodes: AudioScheduledSourceNode[] = [];
  let wanted = volume;
  let stopped = false;
  const fadeIn = () => master.gain.setTargetAtTime(wanted, context.currentTime, FADE_IN_SECONDS / 3);
  const loop = (buffer: AudioBuffer, level: number, { speed = 1, offset = 0, lowpass }: { speed?: number; offset?: number; lowpass?: number } = {}) => {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = speed;
    const gain = context.createGain();
    gain.gain.value = level;
    if (lowpass) source.connect(new BiquadFilterNode(context, { type: 'lowpass', frequency: lowpass })).connect(gain);
    else source.connect(gain);
    gain.connect(master);
    source.start(0, offset);
    nodes.push(source);
  };
  const noise = (color: 'white' | 'brown', level: number, lowpass?: number) => {
    // Each ear hears its own noise, which sounds wide instead of inside the head.
    const channels = [noiseLoop(context.sampleRate, color), noiseLoop(context.sampleRate, color)];
    const buffer = context.createBuffer(2, channels[0]!.length, context.sampleRate);
    channels.forEach((samples, channel) => buffer.copyToChannel(samples, channel));
    loop(buffer, level, lowpass ? { lowpass } : {});
  };
  if (kind === 'white' || kind === 'brown') {
    if (kind === 'white') noise('white', 1.1, 5_000);
    else noise('brown', 0.8, 900);
    fadeIn();
  } else void loadRecording(kind).then(({ buffer, strength }) => {
    if (stopped) return;
    const { level, speeds = [1] } = RECORDED[kind];
    // Thunder starts from the top, a few seconds before its first clap; the rest starts anywhere.
    const offset = kind === 'thunder' ? 0 : Math.random() * buffer.duration;
    const started = context.currentTime;
    speeds.forEach((speed, layer) => loop(buffer, level, { speed, offset: (offset + layer * buffer.duration / 2) % buffer.duration }));
    // Between two claps there is still air.
    if (kind === 'thunder') noise('brown', 0.1, 400);
    fadeIn();
    setMotion(kind, { strength, seconds: buffer.duration, at: () => (offset + context.currentTime - started) % buffer.duration });
  }).catch(() => { if (!stopped) onFail(); });
  return {
    setVolume: (value: number) => {
      wanted = value;
      // Before the recording is there, nothing plays yet.
      if (nodes.length) master.gain.setTargetAtTime(value, context.currentTime, 0.05);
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
export function useAmbient(playing: boolean, onFail: (name: string) => void) {
  const [mix, setMix] = useState<AmbientMix>(() => {
    try { return readAmbient(globalThis.localStorage?.getItem(KEY) ?? null); } catch { return {}; }
  });
  const running = useRef(new Map<AmbientKind, ReturnType<typeof play>>());
  useEffect(() => {
    for (const [kind, name] of AMBIENT_SOUNDS) {
      const volume = playing ? mix[kind] : undefined;
      const sound = running.current.get(kind);
      if (volume === undefined) {
        sound?.stop();
        running.current.delete(kind);
      } else if (sound) sound.setVolume(volume);
      else {
        const context = soundContext();
        if (context) running.current.set(kind, play(context, kind, volume, () => {
          // Off again, so that the next change of the mix or the timer tries once more.
          running.current.delete(kind);
          onFail(name);
        }));
      }
    }
  }, [mix, onFail, playing]);
  useEffect(() => {
    const sounds = running.current;
    return () => {
      sounds.forEach((sound) => sound.stop());
      sounds.clear();
    };
  }, []);
  const change = useCallback((next: AmbientMix) => {
    setMix(next);
    try { globalThis.localStorage?.setItem(KEY, JSON.stringify(next)); } catch { /* Kept until reload. */ }
  }, []);
  return [mix, change] as const;
}
