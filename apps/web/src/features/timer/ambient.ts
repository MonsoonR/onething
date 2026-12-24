import { useCallback, useEffect, useState } from 'react';
import { soundContext } from './alerts';

export const AMBIENT_SOUNDS = [
  ['off', '静音'], ['white', '白噪音'], ['rain', '雨声'], ['waves', '海浪'], ['brown', '低沉噪音'],
] as const;
export type AmbientKind = typeof AMBIENT_SOUNDS[number][0];
export type AmbientChoice = { kind: AmbientKind; volume: number };

const KEY = 'onething-ambient';
const LOOP_SECONDS = 12;
const SEAM_SECONDS = 0.5;
const FADE_SECONDS = 0.4;

export function readAmbient(raw: string | null): AmbientChoice {
  try {
    const value = JSON.parse(raw ?? '') as Partial<AmbientChoice>;
    const kind = AMBIENT_SOUNDS.find(([key]) => key === value.kind)?.[0] ?? 'off';
    const volume = Number.isFinite(value.volume) ? Math.min(1, Math.max(0, value.volume!)) : 0.5;
    return { kind, volume };
  } catch { return { kind: 'off', volume: 0.5 }; }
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
function play(context: AudioContext, kind: Exclude<AmbientKind, 'off'>, volume: number) {
  const master = context.createGain();
  master.gain.setValueAtTime(0, context.currentTime);
  master.gain.setTargetAtTime(volume, context.currentTime, FADE_SECONDS / 3);
  master.connect(context.destination);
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

/** Plays the chosen sound while `playing`. The choice stays on this device. */
export function useAmbient(playing: boolean) {
  const [choice, setChoice] = useState<AmbientChoice>(() => {
    try { return readAmbient(globalThis.localStorage?.getItem(KEY) ?? null); } catch { return readAmbient(null); }
  });
  const [sound, setSound] = useState<ReturnType<typeof play> | null>(null);
  const { kind, volume } = choice;
  useEffect(() => {
    if (!playing || kind === 'off') return;
    const context = soundContext();
    if (!context) return;
    const started = play(context, kind, 0);
    setSound(started);
    return () => { started.stop(); setSound(null); };
  }, [kind, playing]);
  useEffect(() => { sound?.setVolume(volume); }, [sound, volume]);
  const change = useCallback((next: AmbientChoice) => {
    setChoice(next);
    try { globalThis.localStorage?.setItem(KEY, JSON.stringify(next)); } catch { /* Kept until reload. */ }
  }, []);
  return [choice, change] as const;
}
