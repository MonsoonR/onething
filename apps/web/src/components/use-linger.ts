import { useEffect, useState } from 'react';

/** Keeps the last value for a moment after it is gone, so that what shows it can leave with a transition. */
export function useLinger<T extends string | number | boolean>(value: T | undefined, milliseconds: number): [value: T | undefined, leaving: boolean] {
  const [held, setHeld] = useState(value);
  if (value !== undefined && value !== held) setHeld(value);
  const gone = value === undefined;
  useEffect(() => {
    if (!gone) return undefined;
    const timer = window.setTimeout(() => setHeld(undefined), milliseconds);
    return () => window.clearTimeout(timer);
  }, [gone, milliseconds]);
  return [value ?? held, gone && held !== undefined];
}
