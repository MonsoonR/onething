/** Screen only. A hidden tab must not keep the device awake. */
export function keepScreenAwake(): () => void {
  if (!navigator.wakeLock?.request) return () => {};
  let sentinel: WakeLockSentinel | null = null;
  let pending = false;
  let showing = true;
  let disposed = false;
  const visible = () => !disposed && showing && document.visibilityState === 'visible';
  const release = () => {
    const current = sentinel;
    sentinel = null;
    void current?.release().catch(() => {});
  };
  const update = async () => {
    if (!visible()) { release(); return; }
    if (pending || (sentinel && !sentinel.released)) return;
    pending = true;
    try {
      const lock = await navigator.wakeLock.request('screen');
      sentinel = lock;
      lock.addEventListener('release', () => {
        if (sentinel === lock) sentinel = null;
      }, { once: true });
      if (!visible()) release();
    } catch {
      // Battery saver or browser policy may deny it. Retry on a later gesture.
    } finally { pending = false; }
  };
  const hide = () => { showing = false; release(); };
  const show = () => { showing = true; void update(); };
  document.addEventListener('visibilitychange', update);
  window.addEventListener('pageshow', show);
  window.addEventListener('pagehide', hide);
  window.addEventListener('pointerdown', update);
  window.addEventListener('focus', update);
  void update();
  return () => {
    disposed = true;
    release();
    document.removeEventListener('visibilitychange', update);
    window.removeEventListener('pageshow', show);
    window.removeEventListener('pagehide', hide);
    window.removeEventListener('pointerdown', update);
    window.removeEventListener('focus', update);
  };
}
