// @vitest-environment jsdom
import type { FocusSession } from '@kaoyan/contracts';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { ReviewPage } from './ReviewPage';

it('lists the latest sessions first and the rest on demand', async () => {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const sessions = Array.from({ length: 6 }, (_, index) => {
    const at = new Date(start.getTime() + index * 600_000);
    return {
      id: `${index}`, phase: 'focus', subject: '写作', result: 'completed', effectiveSeconds: 300,
      taskTitle: `第 ${index} 段`, startedAt: at.toISOString(), endedAt: new Date(at.getTime() + 300_000).toISOString(),
      interruptionReason: null,
    } as unknown as FocusSession;
  });
  const onArrange = vi.fn();
  const { container } = render(<ReviewPage sessions={sessions} onArrange={onArrange} />);
  const list = container.querySelector('.timeline')!;
  expect(list.querySelectorAll('li')).toHaveLength(6);
  expect(list.querySelector('li')!.textContent).toContain('第 5 段');
  expect(list.className).toContain('timeline--short');
  await userEvent.click(screen.getByRole('button', { name: '全部 6 段' }));
  expect(list.className).not.toContain('timeline--short');
  await userEvent.click(screen.getByRole('button', { name: '收起' }));
  expect(list.className).toContain('timeline--short');
  await userEvent.click(screen.getByRole('button', { name: '布置海面' }));
  expect(onArrange).toHaveBeenCalledOnce();
});
