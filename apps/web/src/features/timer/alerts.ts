import start from '../../assets/sounds/start.mp3';
import stop from '../../assets/sounds/stop.mp3';
import bell from '../../assets/sounds/focus-bell.mp3';
import wood from '../../assets/sounds/break-wood.mp3';

const CUES = { start, stop, focus: bell, break: wood };
type Cue = keyof typeof CUES;
const clips = new Map<Cue, Promise<AudioBuffer>>();
let context: AudioContext | null = null;

/** Browsers only allow sound after a user gesture, so prepare it on one. */
export function prepareSound(): void {
  try {
    const current = soundContext();
    if (current && current.state !== 'running') void current.resume().catch(() => {});
  } catch { /* Sound is optional. */ }
}

/** The system can suspend sound while the screen is locked. Once allowed, it may go on without a new gesture. */
export function resumeSound(): void {
  if (context && document.visibilityState === 'visible') prepareSound();
}

/** The shared context, made on demand; it stays silent until a user gesture. */
export function soundContext(): AudioContext | null {
  if (!context || context.state === 'closed') try { context = new AudioContext(); } catch { return null; }
  return context;
}

function clip(cue: Cue, audio: AudioContext) {
  let buffer = clips.get(cue);
  if (!buffer) {
    buffer = fetch(CUES[cue]).then(async (response) => {
      if (!response.ok) throw new Error('Missing timer sound');
      return audio.decodeAudioData(await response.arrayBuffer());
    });
    clips.set(cue, buffer);
    void buffer.catch(() => clips.delete(cue));
  }
  return buffer;
}

/** Prepare on a gesture so even the first click can sound immediately. */
export function warmChimes(): void {
  const audio = soundContext();
  if (audio) for (const cue of Object.keys(CUES) as Cue[]) void clip(cue, audio);
}

let latest = 0;
export function playChime(cue: Cue): void {
  const audio = context;
  if (!audio) return;
  const request = ++latest;
  const requestedAt = performance.now();
  void clip(cue, audio).then((buffer) => {
    // An old click must not ring after a slow download or when a tab wakes.
    if (request !== latest || audio.state !== 'running' || performance.now() - requestedAt > 1500) return;
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(audio.destination);
    source.start();
  }).catch(() => { /* A missing cue must never block the timer. */ });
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
