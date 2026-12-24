import { useCallback, useEffect, useRef, useState } from 'react';
import { soundContext } from './alerts';

export const AMBIENT_SOUNDS = [
  ['rain', '雨声'], ['waves', '海浪'], ['white', '白噪音'], ['brown', '低鸣'],
] as const;
export type AmbientKind = typeof AMBIENT_SOUNDS[number][0];
/** The volume of every sound that is on. Several can play together. */
export type AmbientMix = Partial<Record<AmbientKind, number>>;

export const DEFAULT_VOLUME = 0.5;
export const MIN_VOLUME = 0.05;

const KEY = 'onething-ambient';
const LOOP_SECONDS = 12;
const SEAM_SECONDS = 0.5;
const FADE_SECONDS = 0.4;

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

/** Every sound goes through one limiter, so a full mix does not distort. */
const outputs = new WeakMap<AudioContext, AudioNode>();
function outputOf(context: AudioContext): AudioNode {
  let output = outputs.get(context);
  if (!output) {
    output = context.createDynamicsCompressor();
    output.connect(context.destination);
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

/** Starts a sound and returns the function that fades it out. */
function play(context: AudioContext, kind: AmbientKind, volume: number) {
  const master = context.createGain();
  master.gain.setValueAtTime(0, context.currentTime);
  master.gain.setTargetAtTime(volume, context.currentTime, FADE_SECONDS / 3);
  master.connect(outputOf(context));
  const nodes: AudioScheduledSourceNode[] = [];
  const noise = (color: 'white' | 'brown', level: number, filter?: [BiquadFilterType, number]) => {
    const data = noiseLoop(context.sampleRate, color);
    const buffer = context.createBuffer(1, data.length, context.sampleRate);
    buffer.copyToChannel(data, 0);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = context.createGain();
    gain.gain.value = level;
    if (filter) {
      const biquad = context.createBiquadFilter();
      [biquad.type, biquad.frequency.value] = filter;
      source.connect(biquad).connect(gain);
    } else source.connect(gain);
    gain.connect(master);
    source.start();
    nodes.push(source);
    return gain;
  };
  const swell = (gain: GainNode, seconds: number, depth: number) => {
    const wave = context.createOscillator();
    wave.frequency.value = 1 / seconds;
    const amount = context.createGain();
    amount.gain.value = depth;
    wave.connect(amount).connect(gain.gain);
    wave.start();
    nodes.push(wave);
  };
  if (kind === 'white') noise('white', 0.6, ['lowpass', 9000]);
  if (kind === 'brown') noise('brown', 1);
  if (kind === 'rain') {
    swell(noise('white', 0.4, ['highpass', 1400]), 17, 0.07);
    noise('brown', 0.35);
  }
  if (kind === 'waves') {
    swell(noise('white', 0.3, ['lowpass', 900]), 9, 0.24);
    swell(noise('brown', 0.5), 13, 0.3);
  }
  return {
    setVolume: (value: number) => master.gain.setTargetAtTime(value, context.currentTime, 0.05),
    stop: () => {
      master.gain.cancelScheduledValues(context.currentTime);
      master.gain.setTargetAtTime(0, context.currentTime, FADE_SECONDS / 3);
      nodes.forEach((node) => node.stop(context.currentTime + FADE_SECONDS * 2));
      globalThis.setTimeout(() => master.disconnect(), FADE_SECONDS * 3_000);
    },
  };
}

/** Plays the chosen sounds while `playing`. The mix stays on this device. */
export function useAmbient(playing: boolean) {
  const [mix, setMix] = useState<AmbientMix>(() => {
    try { return readAmbient(globalThis.localStorage?.getItem(KEY) ?? null); } catch { return {}; }
  });
  const running = useRef(new Map<AmbientKind, ReturnType<typeof play>>());
  useEffect(() => {
    for (const [kind] of AMBIENT_SOUNDS) {
      const volume = playing ? mix[kind] : undefined;
      const sound = running.current.get(kind);
      if (volume === undefined) {
        sound?.stop();
        running.current.delete(kind);
      } else if (sound) sound.setVolume(volume);
      else {
        const context = soundContext();
        if (context) running.current.set(kind, play(context, kind, volume));
      }
    }
  }, [mix, playing]);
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
