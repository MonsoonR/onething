import { expect, test } from '@playwright/test';
import { addTask, login, open, start, sync } from './support/app';

test('a focus session that starts and ends offline is recorded, also while another device went on', async ({ browser }) => {
  const phone = await browser.newContext();
  const tablet = await browser.newContext();
  const page = await phone.newPage();
  await page.clock.install();
  const a = await login(page);
  const b = await login(await tablet.newPage());
  await addTask(a, '离线专注');
  await addTask(a, '在线专注');
  await sync(a);
  await sync(b);

  await phone.setOffline(true);
  await start(a, '离线专注');
  await page.clock.runFor(2_000);
  // The clock of this device runs ahead, so its session is over before the tablet starts.
  await page.clock.fastForward('51:00');
  await expect(a.getByText('已到点')).toBeVisible();
  await start(b, '在线专注');
  await sync(b);

  await phone.setOffline(false);
  await sync(a);
  await sync(b);
  await expect(b.getByRole('timer')).toBeVisible();
  await expect(b.getByRole('heading', { level: 1 })).toHaveText('在线专注');
  for (const device of [a, b]) {
    await expect(device.getByText('需要确认计时器状态')).toHaveCount(0);
    await open(device, 'review');
    await expect(device.locator('.timeline li').filter({ hasText: '离线专注' })).toHaveCount(1);
  }
  await phone.close();
  await tablet.close();
});
