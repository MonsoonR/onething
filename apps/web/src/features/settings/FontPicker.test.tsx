// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { FontPicker } from './FontPicker';
import { readFont } from './fonts';

afterEach(() => { cleanup(); localStorage.clear(); delete document.documentElement.dataset.font; });

it('applies a font at once and remembers it on this device', async () => {
  expect(readFont()).toBe('wenkai');
  render(<FontPicker onError={vi.fn()} />);
  expect(screen.getAllByRole('radio')).toHaveLength(3);
  await userEvent.click(screen.getByRole('radio', { name: '系统默认' }));
  expect(document.documentElement.dataset.font).toBe('system');
  expect(readFont()).toBe('system');
});

it('uses system defaults for the retired sans choice and preserves the other choices', () => {
  localStorage.setItem('onething-font', 'sans');
  expect(readFont()).toBe('system');
  for (const key of ['serif', 'wenkai', 'system']) {
    localStorage.setItem('onething-font', key);
    expect(readFont()).toBe(key);
  }
});

it('ignores an unknown saved font', () => {
  localStorage.setItem('onething-font', 'comic');
  expect(readFont()).toBe('wenkai');
});
