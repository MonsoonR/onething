// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { keepScreenAwake } from './awake';

const lock = () => Object.assign(new EventTarget(), { release: vi.fn(async () => {}) });
let stop = () => {};
afterEach(() => {
  stop();
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, 'wakeLock');
});
it('requests one screen lock, releases when hidden and reacquires on unlock', async () => {
  const first = lock();
  const second = lock();
  const request = vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(second);
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });
  const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  stop = keepScreenAwake();
  await Promise.resolve();
  window.dispatchEvent(new Event('pointerdown'));
  expect(request).toHaveBeenCalledExactlyOnceWith('screen');
  visibility.mockReturnValue('hidden');
  document.dispatchEvent(new Event('visibilitychange'));
  expect(first.release).toHaveBeenCalledOnce();
  visibility.mockReturnValue('visible');
  document.dispatchEvent(new Event('visibilitychange'));
  window.dispatchEvent(new Event('pageshow'));
  await Promise.resolve();
  first.dispatchEvent(new Event('release'));
  expect(request).toHaveBeenCalledTimes(2);
  stop();
  expect(second.release).toHaveBeenCalledOnce();
});
it('retry after denial and release a late grant after pagehide', async () => {
  const second = lock();
  const request = vi.fn().mockRejectedValueOnce(new Error()).mockResolvedValueOnce(second);
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  stop = keepScreenAwake();
  await Promise.resolve();
  window.dispatchEvent(new Event('pointerdown'));
  window.dispatchEvent(new Event('pagehide'));
  await Promise.resolve();
  expect(request).toHaveBeenCalledTimes(2);
  expect(second.release).toHaveBeenCalledOnce();
});
