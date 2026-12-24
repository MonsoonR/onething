import { expect, test } from '@playwright/test';
import { addTask, login, open, sync } from './support/app';

test('a focus session ends on any page, rings, and rolls into one shared break', async ({ browser }) => {
  test.setTimeout(150_000);
  const contextA = await browser.newContext();
  await contextA.addInitScript(() => {
    const counters = window as unknown as { rings: number };
    counters.rings = 0;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      counters.rings += 1;
      return start.apply(this, args);
    };
  });
  const contextB = await browser.newContext();
  const a = await login(await contextA.newPage());
  const b = await login(await contextB.newPage());

  await open(a, 'settings');
  await a.getByRole('radio', { name: '自定义' }).check({ force: true });
  await a.getByLabel('自定义专注分钟').fill('1');
  await a.getByLabel('自定义短休息分钟').fill('3');
  await a.getByRole('button', { name: '保存设置' }).click();
  await expect(a.getByText('设置已保存')).toBeVisible();
  await open(a, 'now');
  await addTask(a, '一分钟专注 #写作');
  await addTask(a, '下一件事');
  await a.getByRole('button', { name: '开始专注：一分钟专注' }).click();
  await expect(a.getByRole('timer')).toBeVisible();
  await a.getByRole('button', { name: '记一笔' }).click();
  await a.getByLabel('记下别的事').fill('回电话');
  await a.keyboard.press('Enter');
  await sync(b);
  await expect(b.getByRole('timer')).toBeVisible();

  // The original app only recorded a session while the timer page was open.
  await open(a, 'review');
  await expect(a.locator('.timeline')).toContainText('一分钟专注', { timeout: 90_000 });
  expect(await a.evaluate(() => (window as unknown as { rings: number }).rings)).toBe(3);
  await expect(a.locator('.finds__item--missing')).toHaveCount(7);
  await open(a, 'now');
  await expect(a.getByText('休息一下')).toBeVisible();
  await expect(a.getByText('海上多了一条小船')).toBeVisible();
  await sync(b);
  await expect(b.getByText('休息一下')).toBeVisible();
  for (const page of [a, b])
    await expect(page.getByText('需要确认计时器状态')).toHaveCount(0);

  await a.getByRole('button', { name: '做完了，换下一件' }).click();
  await expect(a.getByRole('checkbox', { name: '完成：一分钟专注' })).toBeChecked();
  await expect(a.getByRole('heading', { level: 1 })).toHaveText('下一件事');
  await expect(a.locator('.today')).toContainText('回电话');
  await sync(b);
  await expect(b.getByRole('timer')).toHaveCount(0);
  await contextA.close();
  await contextB.close();
});
