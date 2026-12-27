import { useEffect, useRef, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { useLinger } from '../../components/use-linger';
import { AMBIENT_SOUNDS, useMotions, type AmbientKind, type AmbientMix, type Motion } from '../timer/ambient';
import type { Find } from './finds';
import type { SceneryId } from './scenery';
import { Campfire, CloudShape, Hills, LiveFind, LiveSeal, Rain, Ripples, Swell, WindLines } from './SeaArt';
import { useSun, type Sky } from './use-sun';

const FADE_MS = 1_200;
const FLOATING = new Set(['boat', 'buoy', 'whale']);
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
function Weather({ volume, name, ride, children }: { volume: number | undefined; name: string; ride?: keyof typeof RIDES; children?: ReactNode }) {
  const [shown, leaving] = useLinger(volume, FADE_MS);
  return shown === undefined ? null
    : <div className={`weather scene__${name}${leaving ? ' weather--leaving' : ''}`} data-ride={ride} style={{ '--v': shown } as CSSProperties}>{children}</div>;
}

/** Louder is faster. Changing the speed this way does not make the picture jump. */
function useRates(mix: AmbientMix, hidden?: ReadonlySet<SceneryId>) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    root.current?.querySelectorAll<HTMLElement>('[data-rate]').forEach((element) => {
      const volume = mix[element.dataset.rate as keyof AmbientMix] ?? 0;
      const reach = Number(element.dataset.reach ?? 1);
      element.getAnimations?.().forEach((animation) => { animation.playbackRate = 0.65 + volume * reach; });
    });
    // Clouds that come back move as fast as the wind is.
  }, [hidden, mix]);
  return root;
}

/** What a part of the picture does at one moment of a recording, by how strong the sound is then. */
const RIDES: Record<'swell' | 'float' | 'gust', readonly [AmbientKind, (strength: number) => Keyframe]> = {
  swell: ['waves', (strength: number) => ({ scale: `1 ${0.75 + strength * 0.75}` })],
  float: ['waves', (strength: number) => ({ translate: `-50% calc(var(--swell) * ${(0.35 - strength) * 24}px)` })],
  gust: ['wind', (strength: number) => ({ opacity: 0.4 + strength * 0.6 })],
};
const SETTLE_MS = 1_200;

function poseOf(element: Element): Keyframe {
  const { scale, translate, opacity } = getComputedStyle(element);
  return { scale, translate, opacity };
}
/** From where a part was to where it belongs now, so that nothing jumps when a sound starts or stops. */
function settle(element: Element, before: Keyframe) {
  return element.animate([before, {}], { duration: SETTLE_MS, easing: 'ease-in-out' });
}

/** Moves the sea, what floats on it and the wind with the recordings that are playing. */
function useRides(root: RefObject<HTMLDivElement | null>, shown: string) {
  const motions = useMotions();
  const rides = useRef(new Map<Element, { motion: Motion; animation: Animation }>());
  useEffect(() => {
    const running = rides.current;
    return () => {
      running.forEach(({ animation }) => animation.cancel());
      running.clear();
    };
  }, []);
  useEffect(() => {
    const running = rides.current;
    const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const frames = new Map<keyof typeof RIDES, Keyframe[]>();
    // Keep existing rides in phase when another recording starts or stops.
    // Read all current poses before changing any animation.
    const changes: (() => void)[] = [];
    for (const [element, ride] of running) {
      if (!root.current?.contains(element) || reduced) {
        ride.animation.cancel();
        running.delete(element);
      }
    }
    if (reduced) return;
    for (const element of root.current?.querySelectorAll<HTMLElement | SVGElement>('[data-ride]') ?? []) {
      const name = element.dataset.ride as keyof typeof RIDES;
      const [kind, frame] = RIDES[name];
      const motion = motions.get(kind);
      const previous = running.get(element);
      if (!element.animate || previous?.motion === motion) continue;
      const before = poseOf(element);
      changes.push(() => {
        previous?.animation.cancel();
        running.delete(element);
        if (motion && motion.strength.length) {
          let loop = frames.get(name);
          if (!loop) {
            loop = motion.strength.map(frame);
            loop.push(loop[0]!);
            frames.set(name, loop);
          }
          const keyframes = loop;
          const start = () => {
            const animation = element.animate(keyframes, { duration: motion.seconds * 1_000, iterations: Infinity });
            animation.currentTime = motion.at() * 1_000;
            running.set(element, { motion, animation });
            return animation;
          };
          const first = start();
          // Two animations of one property run on the main thread, and the longer one would stay
          // there after the other is over. A new one can run on the graphics chip from then on.
          settle(element, before).onfinish = () => {
            if (running.get(element)?.animation !== first) return;
            first.cancel();
            start();
          };
        } else settle(element, before);
      });
    }
    changes.forEach((change) => change());
    const thunder = motions.get('thunder');
    if (thunder) root.current?.querySelector('.scene__flash i')?.getAnimations?.()
      .forEach((animation) => { animation.currentTime = thunder.at() * 1_000; });
  }, [motions, root, shown]);
}

const QUIET: AmbientMix = {};
const NOTHING: ReadonlySet<SceneryId> = new Set();

/**
 * The sun, or the moon during a break, over the sea. `level` is the share of the time that is left.
 * Every ambient sound shows as weather that is as strong as the sound is loud. It stops while the timer does.
 */
export function Scene({ sounds = QUIET, still = false, finds = [], hidden = NOTHING, arrived, asleep = false, level = 1, sky = 'idle', seconds = 0 }: {
  sounds?: AmbientMix;
  still?: boolean;
  finds?: readonly Find[];
  /** What the person has put away. */
  hidden?: ReadonlySet<SceneryId>;
  /** What the session that just ended brought; it sails in. */
  arrived?: Find | undefined;
  asleep?: boolean;
  level?: number;
  sky?: Sky;
  /** Planned length of the running timer. */
  seconds?: number;
}) {
  const onSea = finds.filter((find) => !hidden.has(find.id));
  const root = useRates(sounds, hidden);
  useSun(root, level, sky, seconds);
  // Parts that appear while a sound plays join in.
  useRides(root, [still, sounds.fire !== undefined, sounds.wind !== undefined, sounds.thunder !== undefined, onSea.length, hidden.size].join());
  return <div ref={root} className={still ? 'scene scene--still' : 'scene'} style={volumesOf(sounds)} aria-hidden="true">
    <div className="scene__stars" />
    <div className="scene__dusk" />
    <div className="scene__gloom" />
    {hidden.has('clouds') ? null : <div className="scene__clouds">{[1, 2, 3, 4].map((cloud) => <i key={cloud} data-rate="wind" data-reach="5"><CloudShape /></i>)}</div>}
    <Weather volume={still ? undefined : sounds.thunder} name="flash"><i /></Weather>
    <Weather volume={sounds.brown} name="rings"><i /><i /><i /></Weather>
    <div className="scene__disc"><i /><i /><i /></div>
    {hidden.has('hills') ? null : <Hills />}
    <Swell far />
    {onSea.map((find) => <div
      key={find.id}
      className={`find find--${find.id}${find === arrived ? ' find--new' : ''}`}
      data-ride={FLOATING.has(find.id) ? 'float' : undefined}
    ><LiveFind id={find.id} /></div>)}
    <Weather volume={sounds.fire} name="fire" ride="float"><Campfire /></Weather>
    {hidden.has('seal') ? null : <div className={sky === 'rest' ? 'find find--seal find--hop' : 'find find--seal'} data-ride="float"><LiveSeal asleep={asleep} /></div>}
    <Weather volume={sounds.wind} name="wind"><WindLines /></Weather>
    <Weather volume={sounds.white} name="mist"><i /><i /><i /></Weather>
    <Weather volume={sounds.crickets} name="fireflies">{FIREFLIES.map(([x, y, round], index) => <i
      key={x}
      style={{ left: `${x}%`, top: `${y}%`, '--round': `${round}s`, '--nth': index } as CSSProperties}
    />)}</Weather>
    <Weather volume={sounds.rain} name="rain"><Rain /></Weather>
    <Swell />
  </div>;
}

/** The water below the horizon: ripples, rain rings, and the light of the sun. */
export function Water({ sounds = QUIET, still = false }: { sounds?: AmbientMix; still?: boolean }) {
  const root = useRates(sounds);
  return <>
    <div ref={root} className={still ? 'water scene--still' : 'water'} style={volumesOf(sounds)} aria-hidden="true">
      <Ripples /><Ripples />
      <Weather volume={sounds.rain} name="drops">{Array.from({ length: 12 }, (_, index) => <i
        key={index}
        style={{ left: `${(index * 37 + 9) % 96}%`, top: `${(index * 53 + 14) % 88}%`, '--nth': index } as CSSProperties}
      />)}</Weather>
    </div>
    <div className={still ? 'glints scene--still' : 'glints'} aria-hidden="true"><i /><i /><i /></div>
  </>;
}
