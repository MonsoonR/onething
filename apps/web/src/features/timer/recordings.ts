import crickets from '../../assets/sounds/crickets.mp3';
import fire from '../../assets/sounds/fire.mp3';
import rain from '../../assets/sounds/rain.mp3';
import thunder from '../../assets/sounds/thunder.mp3';
import waves from '../../assets/sounds/waves.mp3';
import wind from '../../assets/sounds/wind.mp3';

/** Who recorded these is listed in assets/sounds/CREDITS.md and on the settings page. */
const FILES = { rain, waves, wind, thunder, fire, crickets };
export type Recorded = keyof typeof FILES;
type Samples = Float32Array<ArrayBuffer>;

export interface Recording {
  buffer: AudioBuffer;
  /** How strong the sound is in each step of the loop, from 0 to 1. The picture moves with it. */
  strength: number[];
}

/** Enough for these sounds, and a third less memory than the usual 48,000. */
const RATE = 32_000;
/** An MP3 may start and end with a little silence. */
const TRIM_SECONDS = 0.1;
const SEAM_SECONDS = 2;
const STEP_SECONDS = 0.5;

/** Seconds into the loop at which thunder starts to roll. The lightning in app.css comes just before. */
const THUNDER_AT = [5, 28] as const;
export const THUNDER_SECONDS = 48;

/** Blends the start with what follows the end, so that the loop has no audible seam. */
export function seamless(samples: Samples, seam: number): Samples {
  const length = samples.length - seam;
  const loop = samples.slice(0, length);
  for (let index = 0; index < seam; index += 1) {
    const mix = index / seam;
    loop[index] = samples[index]! * Math.sqrt(mix) + samples[length + index]! * Math.sqrt(1 - mix);
  }
  return loop;
}

/** One clap, heard twice in a long loop. The second is farther away: lower, slower and softer. */
export function thunderLoop(clap: Samples, rate: number): Samples {
  const loop = new Float32Array(Math.floor(rate * THUNDER_SECONDS));
  THUNDER_AT.forEach((at, nth) => {
    const speed = nth ? 0.72 : 0.9;
    const start = Math.floor(at * rate);
    for (let index = 0; index * speed < clap.length - 1; index += 1) {
      const place = index * speed;
      const before = Math.floor(place);
      const value = clap[before]! + (clap[before + 1]! - clap[before]!) * (place - before);
      loop[start + index] = value * (nth ? 0.6 : 1);
    }
  });
  return loop;
}

/** The loudness of each step, spread between the quiet and the loud moments, without sudden changes. */
export function strengthOf(samples: Samples, rate: number): number[] {
  const step = Math.floor(rate * STEP_SECONDS);
  const levels = Array.from({ length: Math.floor(samples.length / step) }, (_, nth) => {
    let sum = 0;
    for (let index = nth * step; index < (nth + 1) * step; index += 1) sum += samples[index]! ** 2;
    return Math.sqrt(sum / step);
  });
  const sorted = [...levels].sort((left, right) => left - right);
  const low = sorted[Math.floor(sorted.length * 0.1)] ?? 0;
  const high = sorted[Math.floor(sorted.length * 0.95)] ?? 0;
  const spread = levels.map((level) => high > low ? Math.max(0, Math.min(1, (level - low) / (high - low))) : 0);
  return spread.map((level, nth) =>
    (spread.at(nth - 1)! + level * 2 + spread[(nth + 1) % spread.length]!) / 4);
}

const loaded = new Map<Recorded, Promise<Recording>>();

async function load(kind: Recorded): Promise<Recording> {
  const response = await fetch(FILES[kind]);
  if (!response.ok) throw new Error(`Sound ${kind}: ${response.status}`);
  const source = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(await response.arrayBuffer());
  const trim = Math.floor(TRIM_SECONDS * RATE);
  const channels = Array.from({ length: source.numberOfChannels }, (_, channel) => {
    const samples = source.getChannelData(channel).slice(trim, source.length - trim);
    return kind === 'thunder' ? thunderLoop(samples, RATE) : seamless(samples, SEAM_SECONDS * RATE);
  });
  const buffer = new AudioBuffer({ length: channels[0]!.length, numberOfChannels: channels.length, sampleRate: RATE });
  channels.forEach((samples, channel) => buffer.copyToChannel(samples, channel));
  return { buffer, strength: strengthOf(channels[0]!, RATE) };
}

/** Loads a sound once. A failed load can be tried again. */
export function loadRecording(kind: Recorded): Promise<Recording> {
  let recording = loaded.get(kind);
  if (!recording) {
    recording = load(kind);
    loaded.set(kind, recording);
    recording.catch(() => loaded.delete(kind));
  }
  return recording;
}
