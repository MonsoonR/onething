import type { AmbientKind } from '../timer/ambient';

/**
 * The sun, or the moon during a break. `--level` on an ancestor sets its height.
 * The chosen ambient sound shows as weather, which stops while the timer does.
 */
export function Scene({ sound = 'off', still = false }: { sound?: AmbientKind; still?: boolean }) {
  return <div className={still ? 'scene scene--still' : 'scene'} data-sound={sound} aria-hidden="true">
    {sound === 'brown' ? <div className="scene__rings"><i /><i /><i /></div> : null}
    <div className="scene__disc" />
    {sound === 'rain' ? <div className="scene__rain" /> : null}
    {sound === 'white' ? <div className="scene__mist"><i /><i /><i /></div> : null}
    {sound === 'waves' ? <><div className="scene__wave scene__wave--far" /><div className="scene__wave" /></> : null}
  </div>;
}

/** Its reflection on the water. */
export function Glints() {
  return <div className="glints" aria-hidden="true"><i /><i /><i /><i /></div>;
}
