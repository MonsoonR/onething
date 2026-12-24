import { expect, type Page, type TestInfo } from '@playwright/test';

export const password = 'correct horse battery staple';

export async function login(page: Page): Promise<Page> {
  await page.goto('/');
  await page.getByLabel('用户名').fill('learner');
  await page.getByLabel('密码').fill(password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page.locator('.now')).toBeVisible();
  return page;
}

/** Navigation is hidden during a timer, so tests move by address. */
export async function open(page: Page, route: 'now' | 'review' | 'settings' | 'invites') {
  await page.evaluate((value) => { window.location.hash = `#/${value}`; }, route);
  await expect(page.locator(route === 'now' ? '.now' : '.page')).toBeVisible();
}

export async function sync(page: Page) {
  await open(page, 'settings');
  const status = page.locator('details.sync-status');
  const summary = status.locator('> summary');
  if (!(await status.evaluate((element) => element.hasAttribute('open'))))
    await summary.click();
  await status.getByRole('button', { name: '立即更新' }).click();
  await expect(summary).toContainText('已同步');
  await expect(status.getByRole('button', { name: '立即更新' })).toBeEnabled();
  await open(page, 'now');
}

export async function addTask(page: Page, text: string) {
  await page.getByLabel('添加今天要做的事').fill(text);
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('添加今天要做的事')).toHaveValue('');
}

export async function start(page: Page, title: string) {
  await page.locator('.task').filter({ hasText: title }).locator('.task__pick').click();
  await page.getByRole('button', { name: `开始专注：${title}` }).click();
  await expect(page.getByRole('timer')).toBeVisible();
}

export async function exit(page: Page, reason = '计划调整') {
  await page.getByRole('button', { name: '提前退出计时器' }).click();
  await page.getByRole('radio', { name: reason }).check();
  await page.getByRole('button', { name: '确认退出' }).click();
  await expect(page.getByRole('timer')).toHaveCount(0);
}

export async function capture(page: Page, testInfo: TestInfo, name: string) {
  await page.evaluate(() => document.fonts.ready);
  const overflow = (size: string) => page.evaluate((fontSize) => {
    const root = document.documentElement;
    root.style.fontSize = fontSize;
    const wider = root.scrollWidth - root.clientWidth;
    root.style.fontSize = '';
    return wider;
  }, size);
  expect(await overflow('')).toBeLessThanOrEqual(0);
  // Readers who double their text size must still get the whole page.
  expect(await overflow('200%')).toBeLessThanOrEqual(0);
  const path = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path, fullPage: true, animations: 'disabled' });
  await testInfo.attach(name, { path, contentType: 'image/png' });
}
