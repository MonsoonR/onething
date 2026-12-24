import type { AmbientMix } from '../timer/ambient';

/**
 * The sun, or the moon during a break. `--level` on an ancestor sets its height.
 * Every ambient sound that is on shows as weather, which stops while the timer does.
 */
export function Scene({ sounds = {}, still = false }: { sounds?: AmbientMix; still?: boolean }) {
  return <div className={still ? 'scene scene--still' : 'scene'} aria-hidden="true">
    {sounds.brown ? <div className="scene__rings"><i /><i /><i /></div> : null}
    <div className="scene__disc" />
    {sounds.rain ? <div className="scene__rain" /> : null}
    {sounds.white ? <div className="scene__mist"><i /><i /><i /></div> : null}
    {sounds.waves ? <><div className="scene__wave scene__wave--far" /><div className="scene__wave" /></> : null}
  </div>;
}

/** Its reflection on the water. */
export function Glints() {
  return <div className="glints" aria-hidden="true"><i /><i /></div>;
}
