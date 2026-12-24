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
  await userEvent.click(screen.getByRole('radio', { name: '系统字体' }));
  expect(document.documentElement.dataset.font).toBe('system');
  expect(readFont()).toBe('system');
});

it('ignores an unknown saved font', () => {
  localStorage.setItem('onething-font', 'comic');
  expect(readFont()).toBe('wenkai');
});
