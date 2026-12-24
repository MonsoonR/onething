import { useCallback, useEffect, useRef, useState } from 'react';
import { soundContext } from './alerts';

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

/** A sound that is drawn once into a loop. Nothing in it sounds across the seam. */
interface Drawn { rate: number; draw: (rate: number, random?: () => number) => Float32Array<ArrayBuffer> }

/** A campfire: sparks of every size, each a very short burst that dies away. */
export function crackleLoop(rate: number, random = Math.random): Float32Array<ArrayBuffer> {
  const loop = new Float32Array(Math.floor(rate * LOOP_SECONDS));
  for (let spark = 0; spark < LOOP_SECONDS * 9; spark += 1) {
    const size = random() ** 3;
    const length = Math.floor(rate * (0.004 + size * 0.03));
    const start = Math.floor(random() * (loop.length - length));
    for (let index = 0; index < length; index += 1) {
      loop[start + index]! += (random() * 2 - 1) * (0.12 + size * 0.5) * (1 - index / length) ** 3;
    }
  }
  return loop.map((value) => Math.max(-0.95, Math.min(0.95, value)));
}

/** Three crickets, each with its own pitch, distance and pace. */
export function cricketLoop(rate: number): Float32Array<ArrayBuffer> {
  const loop = new Float32Array(Math.floor(rate * LOOP_SECONDS));
  for (const [pitch, level, every, offset] of [[4_350, 0.3, 1.5, 0.2], [3_900, 0.16, 2, 0.9], [4_800, 0.08, 1, 0.55]] as const) {
    for (let at = offset; at + 0.3 < LOOP_SECONDS; at += every) {
      for (let pulse = 0; pulse < 4; pulse += 1) {
        const start = Math.floor((at + pulse * 0.055) * rate);
        const length = Math.floor(rate * 0.038);
        for (let index = 0; index < length; index += 1) {
          loop[start + index]! += Math.sin(2 * Math.PI * pitch * index / rate) *
            Math.sin(Math.PI * index / length) ** 2 * level * (0.55 + pulse * 0.15);
        }
      }
    }
  }
  return loop;
}

/** Seconds into the loop at which thunder starts to roll. The lightning in app.css comes just before. */
const THUNDER_AT = [5, 28] as const;
export const THUNDER_SECONDS = 48;

/** Far thunder: a slow swell of deep noise that rolls a few times before it is gone. */
export function thunderLoop(rate: number, random = Math.random): Float32Array<ArrayBuffer> {
  const loop = new Float32Array(Math.floor(rate * THUNDER_SECONDS));
  let last = 0;
  for (const at of THUNDER_AT) {
    const rolls = Array.from({ length: 6 }, (_, index) => ({ at: index * 1.3 + random(), size: (1 - index / 7) * (0.5 + random() * 0.5) }));
    const length = Math.floor(rate * 13);
    for (let index = 0; index < length; index += 1) {
      const seconds = index / rate;
      let level = 0;
      for (const roll of rolls) {
        const age = seconds - roll.at;
        if (age > 0) level += roll.size * Math.min(1, age / 0.35) * Math.exp(-age / 1.1);
      }
      last = (last + 0.02 * (random() * 2 - 1)) / 1.02;
      loop[Math.floor(at * rate) + index] = Math.max(-0.95, Math.min(0.95, last * 5 * level * Math.min(1, (13 - seconds) / 2)));
    }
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
  const swell = (target: AudioParam, seconds: number, depth: number) => {
    const wave = context.createOscillator();
    wave.frequency.value = 1 / seconds;
    const amount = context.createGain();
    amount.gain.value = depth;
    wave.connect(amount).connect(target);
    wave.start();
    nodes.push(wave);
  };
  const noise = (color: 'white' | 'brown' | Drawn, level: number, filter?: [type: BiquadFilterType, frequency: number, sway?: number]) => {
    const rate = typeof color === 'string' ? context.sampleRate : color.rate;
    const data = typeof color === 'string' ? noiseLoop(rate, color) : color.draw(rate);
    const buffer = context.createBuffer(1, data.length, rate);
    buffer.copyToChannel(data, 0);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = context.createGain();
    gain.gain.value = level;
    if (filter) {
      const biquad = context.createBiquadFilter();
      [biquad.type, biquad.frequency.value] = filter;
      if (filter[2]) swell(biquad.frequency, 19, filter[2]);
      source.connect(biquad).connect(gain);
    } else source.connect(gain);
    gain.connect(master);
    source.start();
    nodes.push(source);
    return gain;
  };
  if (kind === 'white') noise('white', 0.6, ['lowpass', 9000]);
  if (kind === 'brown') noise('brown', 1);
  if (kind === 'rain') {
    swell(noise('white', 0.4, ['highpass', 1400]).gain, 17, 0.07);
    noise('brown', 0.35);
  }
  if (kind === 'waves') {
    swell(noise('white', 0.3, ['lowpass', 900]).gain, 9, 0.24);
    swell(noise('brown', 0.5).gain, 13, 0.3);
  }
  if (kind === 'wind') {
    swell(noise('white', 1.8, ['bandpass', 420, 190]).gain, 11, 0.95);
    swell(noise('white', 0.36, ['bandpass', 1300, 500]).gain, 7, 0.26);
  }
  if (kind === 'thunder') {
    noise({ rate: 11_025, draw: thunderLoop }, 1.5, ['lowpass', 420]);
    noise('brown', 0.16);
  }
  if (kind === 'fire') {
    noise({ rate: 22_050, draw: crackleLoop }, 0.9, ['highpass', 700]);
    swell(noise('brown', 0.45, ['lowpass', 500]).gain, 5, 0.12);
  }
  if (kind === 'crickets') {
    noise({ rate: 22_050, draw: cricketLoop }, 0.75);
    noise('brown', 0.12);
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
