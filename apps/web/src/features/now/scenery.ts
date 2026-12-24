import { useCallback, useState } from 'react';
import { FINDS, type Find } from './finds';

/** What the sea always has. The rest of it comes with focus sessions. */
const ALWAYS = [['seal', '海豹'], ['clouds', '云'], ['hills', '远山']] as const;
export type SceneryId = typeof ALWAYS[number][0] | Find['id'];

export const SCENERY: readonly { id: SceneryId; name: string; need: number }[] = [
  ...ALWAYS.map(([id, name]) => ({ id, name, need: 0 })),
  ...FINDS.map(({ id, name, need }) => ({ id, name, need })),
];

const KEY = 'onething-scenery-hidden';

/** Everything is on the sea until someone puts it away. */
export function readHidden(raw: string | null): ReadonlySet<SceneryId> {
  try {
    const value: unknown = JSON.parse(raw ?? '');
    return new Set(Array.isArray(value) ? SCENERY.filter(({ id }) => value.includes(id)).map(({ id }) => id) : []);
  } catch { return new Set(); }
}

/** The choice stays on this device, like the sounds and the font. */
export function useScenery() {
  const [hidden, setHidden] = useState(() => {
    try { return readHidden(globalThis.localStorage?.getItem(KEY) ?? null); } catch { return readHidden(null); }
  });
  const change = useCallback((next: ReadonlySet<SceneryId>) => {
    setHidden(next);
    try { globalThis.localStorage?.setItem(KEY, JSON.stringify([...next])); } catch { /* Kept until reload. */ }
  }, []);
  return [hidden, change] as const;
}
