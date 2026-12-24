// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { SubjectField } from './SubjectField';

afterEach(cleanup);

function Field({ initial = '' }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return <SubjectField value={value} options={['数学', '英语', '写作']} onChange={setValue} />;
}
const options = () => screen.queryAllByRole('option').map((option) => option.textContent);

it('offers every subject on a click, whatever is filled in', async () => {
  render(<Field initial="英语" />);
  const input = screen.getByRole<HTMLInputElement>('combobox', { name: '科目' });
  await userEvent.click(input);
  expect(options()).toEqual(['数学', '英语', '写作']);
  await userEvent.click(screen.getByRole('option', { name: '写作' }));
  expect(input.value).toBe('写作');
  expect(options()).toEqual([]);
});

it('works from the keyboard and keeps a subject of its own', async () => {
  const outside = vi.fn();
  document.addEventListener('keydown', outside);
  render(<Field />);
  const input = screen.getByRole<HTMLInputElement>('combobox', { name: '科目' });
  await userEvent.type(input, '数');
  expect(options()).toEqual(['数学']);
  await userEvent.keyboard('{ArrowDown}{Enter}');
  expect(input.value).toBe('数学');
  await userEvent.keyboard('{ArrowDown}');
  expect(options()).toHaveLength(3);
  outside.mockClear();
  await userEvent.keyboard('{Escape}');
  expect(options()).toEqual([]);
  // A dialog around the field must not close as well.
  expect(outside).not.toHaveBeenCalled();
  await userEvent.clear(input);
  await userEvent.type(input, '天文');
  expect(input.value).toBe('天文');
  expect(options()).toEqual([]);
  document.removeEventListener('keydown', outside);
});
