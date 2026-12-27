import { expect, test } from '@playwright/test';
import { addTask, exit, login, open, sync } from './support/app';

test('a focus session ends on any page, rings, and rolls into one shared break', async ({ browser }) => {
  test.setTimeout(150_000);
  const contextA = await browser.newContext();
  await contextA.addInitScript(() => {
    const counters = window as unknown as { rings: number[] };
    counters.rings = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (!this.loop && this.buffer) counters.rings.push(this.buffer.duration);
      return start.apply(this, args);
    };
  });
  const contextB = await browser.newContext({ hasTouch: true, viewport: { width: 1280, height: 800 } });
  const a = await login(await contextA.newPage());
  const cues = () => a.evaluate(() => (window as unknown as { rings: number[] }).rings);
  const b = await login(await contextB.newPage());

  await open(a, 'settings');
  const presets = a.getByRole('group', { name: '默认计时模式' });
  const previous = await presets.locator('input:checked').inputValue();
  await a.getByRole('radio', { name: '自定义' }).check({ force: true });
  const priorFocus = await a.getByLabel('自定义专注分钟').inputValue();
  const priorBreak = await a.getByLabel('自定义短休息分钟').inputValue();
  await a.getByLabel('自定义专注分钟').fill('1');
  await a.getByLabel('自定义短休息分钟').fill('3');
  await a.getByRole('button', { name: '保存设置' }).click();
  await expect(a.getByText('设置已保存')).toBeVisible();
  await open(a, 'now');
  await addTask(a, '一分钟专注 #写作');
  await addTask(a, '下一件事');
  await a.getByRole('button', { name: '开始专注：一分钟专注' }).click();
  await expect(a.getByRole('timer')).toBeVisible();
  await expect.poll(cues).toHaveLength(1);
  expect((await cues())[0]).toBeCloseTo(0.46, 1);
  await a.getByRole('button', { name: '记一笔' }).click();
  await a.getByLabel('记下别的事').fill('回电话');
  await a.keyboard.press('Enter');
  await sync(b);
  await expect(b.getByRole('timer')).toBeVisible();
  await expect(b.locator('html')).toHaveAttribute('data-touch', '');
  await b.getByRole('button', { name: /^氛围：/ }).click();
  await expect(b.locator('.panel')).toBeVisible();
  expect(await b.locator('.now').evaluate((el) => getComputedStyle(el).transitionDuration)).toBe('0s');
  await b.keyboard.press('Escape');
  await b.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await contextB.setOffline(true);

  // The original app only recorded a session while the timer page was open.
  await open(a, 'review');
  await expect(a.locator('.timeline')).toContainText('一分钟专注', { timeout: 90_000 });
  await expect.poll(cues).toHaveLength(2);
  expect((await cues())[1]).toBeGreaterThan(3);
  await expect(a.locator('.finds__item--missing')).toHaveCount(7);
  await open(a, 'now');
  await expect(a.getByText('休息一下')).toBeVisible();
  await expect(a.getByText('海上多了一条小船')).toBeVisible();
  // Tablet sounded while locked, but could not upload its completion. Unlock
  // without visiting settings, refreshing or manually syncing.
  await expect(b.getByText('本次专注已到点')).toBeVisible();
  await expect(b.getByRole('timer')).toHaveCount(0);
  await contextB.setOffline(false);
  await b.evaluate(() => {
    Reflect.deleteProperty(document, 'visibilityState');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(b.getByText('休息一下')).toBeVisible();
  await open(b, 'review');
  await expect(b.locator('.timeline li').filter({ hasText: '一分钟专注' })).toHaveCount(1);
  await open(b, 'now');
  for (const page of [a, b])
    await expect(page.getByText('需要确认计时器状态')).toHaveCount(0);

  await a.getByRole('button', { name: '做完了，换下一件' }).click();
  await expect.poll(cues).toHaveLength(3);
  expect((await cues())[2]).toBeCloseTo(0.53, 1);
  await expect(a.getByRole('checkbox', { name: '完成：一分钟专注' })).toBeChecked();
  await expect(a.getByRole('heading', { level: 1 })).toHaveText('下一件事');
  await expect(a.locator('.today')).toContainText('回电话');
  await sync(b);
  await expect(b.getByRole('timer')).toHaveCount(0);
  // Other viewport projects share this test account and expect the original preset.
  await open(a, 'settings');
  await a.getByLabel('自定义专注分钟').fill(priorFocus);
  await a.getByLabel('自定义短休息分钟').fill(priorBreak);
  await presets.locator(`input[value="${previous}"]`).check({ force: true });
  await a.getByRole('button', { name: '保存设置' }).click();
  await expect(a.getByText('设置已保存')).toBeVisible();
  await sync(a);
  await contextA.close();
  await contextB.close();
});

test('rapid starts ring once and the timer sound switch silences both actions', async ({ page }) => {
  await page.addInitScript(() => {
    const stats = window as unknown as { cues: number };
    stats.cues = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (!this.loop) stats.cues += 1;
      return start.apply(this, args);
    };
  });
  const count = () => page.evaluate(() => (window as unknown as { cues: number }).cues);
  await login(page);
  await addTask(page, '提示音检查');
  await page.locator('.task__pick').filter({ hasText: '提示音检查' }).click();
  const begin = page.getByRole('button', { name: '开始专注：提示音检查' });
  await begin.evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
  await expect(page.getByRole('timer')).toBeVisible();
  await expect.poll(count).toBe(1);
  await exit(page, '注意力分散');
  await expect.poll(count).toBe(2);
  await open(page, 'settings');
  const enabled = page.getByRole('checkbox', { name: '计时提示音' });
  await enabled.uncheck();
  await page.getByRole('button', { name: '保存设置' }).click();
  await expect(page.getByText('设置已保存')).toBeVisible();
  await open(page, 'now');
  await begin.click();
  await expect(page.getByRole('timer')).toBeVisible();
  await exit(page, '注意力分散');
  await sync(page);
  expect(await count()).toBe(2);
  await open(page, 'settings');
  await enabled.check();
  await page.getByRole('button', { name: '保存设置' }).click();
  await expect(page.getByText('设置已保存')).toBeVisible();
});
