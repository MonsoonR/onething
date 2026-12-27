import { expect, test } from '@playwright/test';
import { addTask, exit, login, open, start, sync } from './support/app';

test('two isolated devices share, race, and reconcile one global timer', async ({ browser }) => {
  const contextA = await browser.newContext();
  const contextB = await browser.newContext();
  const a = await login(await contextA.newPage());
  const b = await login(await contextB.newPage());

  await test.step('shared controls and one interrupted session', async () => {
    await addTask(a, '共享计时');
    await start(a, '共享计时');
    await sync(a);
    await sync(b);
    await expect(b.getByRole('heading', { level: 1 })).toHaveText('共享计时');
    await b.getByRole('button', { name: '暂停计时器' }).click();
    await expect(b.getByRole('button', { name: '继续计时器' })).toBeVisible();
    await sync(b);
    await sync(a);
    await expect(a.getByRole('button', { name: '继续计时器' })).toBeVisible();
    const frozen = await a.getByRole('timer').textContent();
    await a.waitForTimeout(1_100);
    await expect(a.getByRole('timer')).toHaveText(frozen ?? '');
    await a.getByRole('button', { name: '继续计时器' }).click();
    await expect(a.getByRole('button', { name: '暂停计时器' })).toBeVisible();
    await sync(a);
    await sync(b);
    await exit(b);
    await sync(a);
    await expect(a.getByRole('timer')).toHaveCount(0);
    for (const page of [a, b]) {
      await open(page, 'review');
      await expect(page.getByText('提前退出：计划调整')).toHaveCount(1);
      await open(page, 'now');
    }
  });

  await test.step('simultaneous starts converge to one timer', async () => {
    await addTask(a, '并发甲');
    await addTask(a, '并发乙');
    await sync(a);
    await sync(b);
    await a.locator('.task__pick').filter({ hasText: '并发甲' }).click();
    await b.locator('.task__pick').filter({ hasText: '并发乙' }).click();
    await Promise.all([
      a.getByRole('button', { name: '开始专注：并发甲' }).click(),
      b.getByRole('button', { name: '开始专注：并发乙' }).click(),
    ]);
    const issue = '需要确认计时器状态';
    await expect.poll(async () =>
      await a.getByText(issue).count() + await b.getByText(issue).count()).toBe(1);
    const loser = await a.getByText(issue).count() ? a : b;
    const winner = loser === a ? b : a;
    await loser.getByRole('button', { name: '保留当前状态' }).click();
    await expect(loser.getByText(issue)).toHaveCount(0);
    await exit(winner, '任务已完成');
    await expect(winner.getByRole('checkbox', { name: /完成：并发/, checked: true })).toHaveCount(1);
    await sync(loser);
    await expect(loser.getByRole('timer')).toHaveCount(0);
  });

  await test.step('an offline pause reconciles after a remote exit', async () => {
    await addTask(b, '离线分歧');
    await start(b, '离线分歧');
    await sync(b);
    await sync(a);
    await contextA.setOffline(true);
    await a.getByRole('button', { name: '暂停计时器' }).click();
    await expect(a.locator('.dock').getByRole('status')).toContainText('正在暂停');
    await exit(b, '临时有事');
    await contextA.setOffline(false);
    await sync(a);
    await expect(a.getByRole('alert')).toContainText('这个计时已经结束。');
    await a.getByRole('button', { name: '保留当前状态' }).click();
    await expect(a.getByText('需要确认计时器状态')).toHaveCount(0);
    await open(a, 'review');
    await expect(a.locator('.timeline li').filter({ hasText: '离线分歧' })).toHaveCount(1);
  });
  await contextA.close();
  await contextB.close();
});
