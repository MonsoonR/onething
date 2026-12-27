import { useLayoutEffect, useRef, type RefObject } from 'react';

export type Sky = 'idle' | 'focus' | 'rest';
export type SunMotion = 'glide' | 'jump';

/** A normal tick is one second. A larger step means the page was away, not that time ran faster. */
const TICK_SECONDS = 3;

/**
 * The sun glides from one second to the next. After time away it is simply where it
 * should be, because watching it race there would look like time being lost.
 */
export function sunMotion(from: number, to: number, plannedSeconds: number, hidden: boolean): SunMotion {
  return hidden || Math.abs(to - from) * plannedSeconds > TICK_SECONDS ? 'jump' : 'glide';
}

/** Moves the sun: it sets and the moon rises when a break begins, and the other way round. */
export function useSun(scene: RefObject<HTMLElement | null>, level: number, sky: Sky, plannedSeconds: number) {
  const last = useRef({ level, sky });
  useLayoutEffect(() => {
    const root = scene.current;
    const from = last.current;
    last.current = { level, sky };
    if (!root) return;
    const changed = from.sky !== sky;
    root.dataset.motion = changed ? 'jump' : sunMotion(from.level, level, plannedSeconds, document.hidden);
    const disc = root.querySelector<HTMLElement>('.scene__disc');
    if (!changed || !disc?.animate || document.hidden ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const travel = root.clientHeight - disc.offsetTop;
    const start = `0 ${(level - from.level) * travel}px`;
    const below = `0 ${level * travel}px`;
    if ((from.sky === 'rest') !== (sky === 'rest')) disc.animate([
      { translate: start, easing: 'ease-in' },
      { translate: below, offset: 0.35, easing: 'cubic-bezier(.2, .7, .2, 1)' },
      { translate: '0 0' },
    ], { duration: 3_200, composite: 'add' });
    else disc.animate([{ translate: start }, { translate: '0 0' }], {
      duration: 1_600, composite: 'add', easing: 'cubic-bezier(.45, 0, .2, 1)',
    });
  }, [level, plannedSeconds, scene, sky]);
}
