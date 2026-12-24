let context: AudioContext | null = null;

/** Browsers only allow sound after a user gesture, so prepare it on one. */
export function prepareSound(): void {
  try {
    const current = soundContext();
    if (current?.state === 'suspended') void current.resume();
  } catch { /* Sound is optional. */ }
}

/** The shared context, made on demand; it stays silent until a user gesture. */
export function soundContext(): AudioContext | null {
  if (!context) try { context = new AudioContext(); } catch { /* Sound is optional. */ }
  return context;
}

export function playChime(): void {
  if (!context) return;
  try {
    [660, 880, 990].forEach((frequency, index) => {
      const at = context!.currentTime + index * 0.22;
      const oscillator = context!.createOscillator();
      const gain = context!.createGain();
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.25, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.6);
      oscillator.connect(gain).connect(context!.destination);
      oscillator.start(at);
      oscillator.stop(at + 0.65);
    });
  } catch { /* Sound is optional. */ }
}

export async function requestNotifications(): Promise<boolean> {
  if (!('Notification' in globalThis)) return false;
  if (Notification.permission === 'granted') return true;
  return (await Notification.requestPermission()) === 'granted';
}

export async function notify(title: string, body: string, tag: string): Promise<void> {
  if (!('Notification' in globalThis) || Notification.permission !== 'granted') return;
  const options = { body, tag, icon: '/icons/icon-192.svg' };
  try {
    // Android only accepts notifications shown by the service worker.
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration) await registration.showNotification(title, options);
    else new Notification(title, options);
  } catch { /* The in-app state still changes. */ }
}
