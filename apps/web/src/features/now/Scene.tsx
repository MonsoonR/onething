import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { useLinger } from '../../components/use-linger';
import { AMBIENT_SOUNDS, type AmbientMix } from '../timer/ambient';
import type { Find } from './finds';
import { Campfire, CloudShape, FindArt, Hills, Seal, WindLines } from './SeaArt';
import { useSun, type Sky } from './use-sun';

/** A narrow sea shows only the latest finds. */
const RECENT = 3;
const FADE_MS = 1_200;
/** Where each firefly hovers: left, top, seconds of one round. */
const FIREFLIES = [
  [12, 82, 9], [88, 74, 11], [27, 91, 8], [71, 88, 10], [6, 64, 12], [94, 90, 9],
  [38, 95, 11], [62, 80, 13], [20, 70, 10], [79, 62, 12], [47, 90, 9], [33, 78, 14],
] as const;

/** How loud each sound is, as the numbers the picture is drawn from. */
function volumesOf(mix: AmbientMix): CSSProperties {
  return Object.fromEntries(AMBIENT_SOUNDS.map(([kind]) => [`--${kind}`, mix[kind] ?? 0]));
}

/** Weather comes and goes gently. */
function Weather({ volume, name, children }: { volume: number | undefined; name: string; children?: ReactNode }) {
  const [shown, leaving] = useLinger(volume, FADE_MS);
  return shown === undefined ? null
    : <div className={`weather scene__${name}${leaving ? ' weather--leaving' : ''}`} style={{ '--v': shown } as CSSProperties}>{children}</div>;
}

/** Louder is faster. Changing the speed this way does not make the picture jump. */
function useRates(mix: AmbientMix) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    root.current?.querySelectorAll<HTMLElement>('[data-rate]').forEach((element) => {
      const volume = mix[element.dataset.rate as keyof AmbientMix] ?? 0;
      const reach = Number(element.dataset.reach ?? 1);
      element.getAnimations?.().forEach((animation) => { animation.playbackRate = 0.65 + volume * reach; });
    });
  }, [mix]);
  return root;
}

const QUIET: AmbientMix = {};

/**
 * The sun, or the moon during a break, over the sea. `level` is the share of the time that is left.
 * Every ambient sound shows as weather that is as strong as the sound is loud. It stops while the timer does.
 */
export function Scene({ sounds = QUIET, still = false, finds = [], arrived, asleep = false, level = 1, sky = 'idle', seconds = 0 }: {
  sounds?: AmbientMix;
  still?: boolean;
  finds?: readonly Find[];
  /** What the session that just ended brought; it sails in. */
  arrived?: Find | undefined;
  asleep?: boolean;
  level?: number;
  sky?: Sky;
  /** Planned length of the running timer. */
  seconds?: number;
}) {
  const root = useRates(sounds);
  useSun(root, level, sky, seconds);
  return <div ref={root} className={still ? 'scene scene--still' : 'scene'} style={volumesOf(sounds)} aria-hidden="true">
    <div className="scene__stars" />
    <div className="scene__dusk" />
    <div className="scene__gloom" />
    <div className="scene__clouds">{[1, 2, 3, 4].map((cloud) => <i key={cloud} data-rate="wind" data-reach="5"><CloudShape /></i>)}</div>
    <Weather volume={still ? undefined : sounds.thunder} name="flash" />
    <Weather volume={sounds.brown} name="rings"><i /><i /><i /></Weather>
    <div className="scene__disc"><i /><i /><i /></div>
    <Hills />
    <div className="scene__swell scene__swell--far"><i data-rate="waves" /></div>
    {finds.map((find, index) => <div
      key={find.id}
      className={`find find--${find.id}${index < finds.length - RECENT ? ' find--old' : ''}${find === arrived ? ' find--new' : ''}`}
    ><FindArt id={find.id} /></div>)}
    <Weather volume={sounds.fire} name="fire"><Campfire /></Weather>
    <div className={sky === 'rest' ? 'find find--seal find--hop' : 'find find--seal'}><Seal asleep={asleep} /></div>
    <Weather volume={sounds.wind} name="wind"><WindLines /></Weather>
    <Weather volume={sounds.white} name="mist"><i /><i /><i /></Weather>
    <Weather volume={sounds.crickets} name="fireflies">{FIREFLIES.map(([x, y, round], index) => <i
      key={x}
      style={{ left: `${x}%`, top: `${y}%`, '--round': `${round}s`, '--nth': index } as CSSProperties}
    />)}</Weather>
    <Weather volume={sounds.rain} name="rain"><i data-rate="rain" /><i data-rate="rain" /><i data-rate="rain" /></Weather>
    <div className="scene__swell"><i data-rate="waves" /></div>
  </div>;
}

/** The water below the horizon: ripples, rain rings, and the light of the sun. */
export function Water({ sounds = QUIET, still = false }: { sounds?: AmbientMix; still?: boolean }) {
  const root = useRates(sounds);
  return <>
    <div ref={root} className={still ? 'water scene--still' : 'water'} style={volumesOf(sounds)} aria-hidden="true">
      <i className="water__ripples" data-rate="waves" /><i className="water__ripples" data-rate="waves" />
      <Weather volume={sounds.rain} name="drops">{Array.from({ length: 12 }, (_, index) => <i
        key={index}
        style={{ left: `${(index * 37 + 9) % 96}%`, top: `${(index * 53 + 14) % 88}%`, '--nth': index } as CSSProperties}
      />)}</Weather>
    </div>
    <div className={still ? 'glints scene--still' : 'glints'} aria-hidden="true"><i /><i /><i /></div>
  </>;
}
