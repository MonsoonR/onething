// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useLinger } from './use-linger';

afterEach(() => { cleanup(); vi.useRealTimers(); });

it('keeps the last value while it leaves, and drops the wait when a new one comes', () => {
  vi.useFakeTimers();
  const { result, rerender } = renderHook(({ value }) => useLinger<number>(value, 500), { initialProps: { value: 1 as number | undefined } });
  expect(result.current).toEqual([1, false]);
  rerender({ value: undefined });
  expect(result.current).toEqual([1, true]);
  rerender({ value: 2 });
  act(() => { vi.advanceTimersByTime(600); });
  expect(result.current).toEqual([2, false]);
  rerender({ value: undefined });
  act(() => { vi.advanceTimersByTime(600); });
  expect(result.current).toEqual([undefined, false]);
});
