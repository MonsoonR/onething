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
  /** Single pops or drops cut from the recording and scattered, for when there are only a few of them. */
  grains?: AudioBuffer;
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

/** What to cut out of a recording: how long one pop or drop is, and how many there are in a second. */
const GRAINS: Partial<Record<Recorded, { seconds: number; every: number }>> = {
  fire: { seconds: 0.16, every: 2.6 },
  rain: { seconds: 0.07, every: 13 },
};
const GRAIN_LOOP_SECONDS = 23;

/** Where the clearest pops or drops of a recording are: short moments far louder than what is around them. */
export function findGrains(samples: Samples, rate: number, seconds: number, most = 80): number[] {
  const frame = Math.max(1, Math.floor(rate * 0.004));
  const around = 60;
  const levels = Array.from({ length: Math.floor(samples.length / frame) }, (_, nth) => {
    let sum = 0;
    // Steps between samples leave out the low rumble.
    for (let index = nth * frame + 1; index < (nth + 1) * frame; index += 1) sum += (samples[index]! - samples[index - 1]!) ** 2;
    return sum;
  });
  const total = [0];
  levels.forEach((level, nth) => total.push(total[nth]! + level));
  const spacing = Math.ceil(seconds * rate / frame);
  const found: { nth: number; clear: number }[] = [];
  for (let nth = around; nth < levels.length - around - spacing; nth += 1) {
    const mean = (total[nth + around]! - total[nth - around]!) / (2 * around);
    const clear = levels[nth]! / (mean || 1);
    if (clear < 3) continue;
    const last = found.at(-1);
    if (last && nth - last.nth < spacing) {
      if (clear > last.clear) found[found.length - 1] = { nth, clear };
    } else found.push({ nth, clear });
  }
  return found.sort((left, right) => right.clear - left.clear).slice(0, most).map(({ nth }) => nth * frame);
}

/** Scatters cut-out pops or drops over a loop, each with its own place, strength and side. */
export function scatter(samples: Samples, starts: readonly number[], rate: number, { seconds, every, loop = GRAIN_LOOP_SECONDS, random = Math.random }: {
  seconds: number; every: number; loop?: number; random?: () => number;
}): [Samples, Samples] {
  const sides: [Samples, Samples] = [new Float32Array(rate * loop), new Float32Array(rate * loop)];
  if (!starts.length) return sides;
  const length = Math.floor(seconds * rate);
  const attack = Math.floor(rate * 0.002);
  for (let count = 0; count < loop * every; count += 1) {
    const from = starts[Math.floor(random() * starts.length)]! - attack;
    const at = Math.floor(random() * (rate * loop - length));
    const level = 0.35 + random() ** 2 * 1.3;
    const right = 0.2 + random() * 0.6;
    let low = samples[Math.max(0, from)] ?? 0;
    for (let index = 0; index < length; index += 1) {
      const value = samples[from + index] ?? 0;
      low += (value - low) * 0.03;
      const shape = Math.min(1, index / attack) * Math.exp(-4.5 * index / length) * (1 - index / length);
      const sound = (value - low) * shape * level;
      sides[0][at + index]! += sound * (1 - right);
      sides[1][at + index]! += sound * right;
    }
  }
  return sides;
}

function bufferOf(channels: readonly Samples[]): AudioBuffer {
  const buffer = new AudioBuffer({ length: channels[0]!.length, numberOfChannels: channels.length, sampleRate: RATE });
  channels.forEach((samples, channel) => buffer.copyToChannel(samples, channel));
  return buffer;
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
  const recording = { buffer: bufferOf(channels), strength: strengthOf(channels[0]!, RATE) };
  const cut = GRAINS[kind];
  return cut
    ? { ...recording, grains: bufferOf(scatter(channels[0]!, findGrains(channels[0]!, RATE, cut.seconds), RATE, cut)) }
    : recording;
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
