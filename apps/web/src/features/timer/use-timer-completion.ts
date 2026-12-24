import { useEffect, useRef } from 'react';
import type { OfflineOperationQueue } from '../../sync/queue';
import { shouldAutoCompleteTimer } from './timer-clock';
import type { TimerStateSnapshot } from './use-timer-state';

const FRESH_MS = 2 * 60_000;

/** Finishes an elapsed timer whichever page is open. */
export function useTimerCompletion(
  timerState: TimerStateSnapshot,
  queue: OfflineOperationQueue | null,
  onError: () => void,
  onFinished?: (phase: 'focus' | 'short_break' | 'long_break', timerId: string) => void,
): void {
  const { viewModel, clock } = timerState;
  const timer = viewModel.timer;
  const announced = useRef<string | null>(null);
  const callbacks = useRef({ onError, onFinished });
  callbacks.current = { onError, onFinished };

  useEffect(() => {
    if (!queue || !timer || viewModel.state === 'reconciling' ||
        !shouldAutoCompleteTimer(timer, clock, {
          provisional: viewModel.provisional,
        })) return;
    // Stay quiet about a timer that ended long before the app was reopened.
    if (announced.current !== timer.id &&
        clock.nowMs - Date.parse(timer.targetEndAt) < FRESH_MS)
      callbacks.current.onFinished?.(timer.phase, timer.id);
    announced.current = timer.id;
    void queue.completeTimerOnce(timer.id).catch(() => callbacks.current.onError());
  }, [clock, queue, timer, viewModel.provisional, viewModel.state]);
}
