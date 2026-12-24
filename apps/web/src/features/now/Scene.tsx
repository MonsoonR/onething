/** The sun, or the moon during a break. `--level` on an ancestor sets its height. */
export function Scene() {
  return <div className="scene" aria-hidden="true"><div className="scene__disc" /></div>;
}

/** Its reflection on the water. */
export function Glints() {
  return <div className="glints" aria-hidden="true"><i /><i /><i /><i /></div>;
}
