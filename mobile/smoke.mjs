// Serve the bundled assets with the real API in an isolated, temporary test database.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import { createServer } from 'node:net';
import { join } from 'node:path';

const root = new URL('../apps/web/', import.meta.url);
const desktop = process.argv.includes('--desktop');
const bundle = desktop ? 'dist/' : 'dist-mobile/';
const { chromium, expect } = createRequire(new URL('package.json', root))('@playwright/test');
const probe = createServer();
probe.listen(0, '127.0.0.1');
await once(probe, 'listening');
const port = probe.address().port;
await new Promise((resolve) => probe.close(resolve));
const origin = 'http://127.0.0.1:' + port;
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH });
const server = spawn(process.execPath, [
  '--import', '../api/node_modules/tsx/dist/loader.mjs', 'tests/e2e/support/test-server.ts',
], {
  cwd: root, windowsHide: true, stdio: 'inherit',
  env: { ...process.env, KAOYAN_E2E_API_PORT: String(port), KAOYAN_APP_ORIGIN: origin },
});
try {
  for (let tries = 0; tries < 100; tries++) {
    if (server.exitCode !== null) throw new Error('Test server unavailable');
    if (await fetch(origin + '/api/health/live').then(r => r.ok, () => false)) break;
    await wait(100);
  }
  const context = await browser.newContext({
    hasTouch: !desktop, viewport: { width: 1280, height: 800 }, serviceWorkers: 'block',
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname.startsWith('/api/')) return route.continue();
    const path = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    return route.fulfill({ path: fileURLToPath(new URL(bundle + path, root)) });
  });
  await page.goto(origin);
  const setInset = async (px) => {
    if (!desktop) await page.evaluate(value =>
      document.documentElement.style.setProperty('--android-top', value + 'px'), px);
  };
  await setInset(32);
  const checkTop = async (selector, min) => {
    const top = await page.locator(selector).first().evaluate(el => el.getBoundingClientRect().top);
    expect(top).toBeGreaterThanOrEqual(desktop ? 0 : min);
  };
  const preview = async (name) => {
    if (!process.env.ONETHING_PREVIEW) return;
    await page.screenshot({ path: join(process.env.ONETHING_PREVIEW, name + '.png') });
  };
  await page.getByLabel('用户名').fill('learner');
  await page.getByLabel('密码').fill('correct horse battery staple');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  const input = page.getByLabel('添加今天要做的事');
  await expect(input).toBeVisible();
  // This local comparison intentionally blocks service workers.
  if (desktop && await page.locator('.pwa-notice--error').isVisible())
    await page.locator('.pwa-notice--error button').click();
  await checkTop('.top-nav', 32);
  await input.fill('晚间阅读');
  await input.press('Enter');
  await page.getByRole('button', { name: '开始专注：晚间阅读' }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  await checkTop('.field__top', 32);
  await checkTop('.exit', 32);
  expect(await page.locator('.scene').evaluate(el => el.getBoundingClientRect().top)).toBe(0);
  await page.getByRole('button', { name: /^氛围：/ }).click();
  await expect(page.locator('.panel')).toBeVisible();
  expect(await page.locator('html').evaluate(el => el.hasAttribute('data-touch'))).toBe(!desktop);
  const checkAnimations = async (selector, count) => {
    await expect.poll(() => page.locator(selector).evaluateAll(nodes => nodes.filter(
      el => el.getAnimations().some(a => a.playState === 'running' &&
        a.effect?.getTiming().iterations === Infinity)
    ).length)).toBe(count);
  };
  await checkAnimations('.scene__stars', 1);
  await checkAnimations('.water__ripples', 2);
  await page.getByRole('button', { name: '窗边雨', exact: true }).click();
  await expect(page.locator('.scene__rain')).toBeVisible();
  await page.getByRole('button', { name: '收起', exact: true }).click();
  const drops = page.locator('.scene__rain i');
  await checkAnimations('.scene__flash i', 1);
  await checkAnimations('.scene__drops i', 12);
  await checkAnimations('.scene__rain i', 3);
  await expect(drops.nth(1)).toBeVisible();
  const position = () => drops.first().evaluate(el => getComputedStyle(el).transform);
  const start = await position();
  await expect.poll(position).not.toBe(start);
  // Finish the desktop sidebar transition before measuring pixel coverage.
  await page.evaluate(async () => {
    const finite = document.getAnimations().filter(a => a.effect?.getTiming().iterations !== Infinity);
    await Promise.allSettled(finite.map(a => a.finished));
  });
  // Simulate a WebView that cannot use CSS masks. Compare painted pixels:
  // a missing pattern changes none, a solid overlay changes the entire sky.
  const style = await page.addStyleTag({ content: `
    .scene *, .water * { mask: none !important; -webkit-mask: none !important; }
    .now, .now * { transition: none !important; animation-play-state: paused !important; }
  ` });
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    const sky = page.locator('.field__sky');
    const rain = page.locator('.scene__rain');
    const withRain = await sky.screenshot();
    if (process.env.ONETHING_PREVIEW)
      await page.screenshot({ path: join(process.env.ONETHING_PREVIEW, colorScheme + '.png') });
    await rain.evaluate(el => { el.style.visibility = 'hidden'; });
    const withoutRain = await sky.screenshot();
    await rain.evaluate(el => { el.style.removeProperty('visibility'); });
    const coverage = await page.evaluate(async (images) => {
      const [a, b] = await Promise.all(images.map(async (source) => {
        const image = new Image();
        image.src = 'data:image/png;base64,' + source;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(image, 0, 0);
        return ctx.getImageData(0, 0, image.width, image.height).data;
      }));
      let changed = 0;
      for (let i = 0; i < a.length; i += 4)
        if (Math.abs(a[i] - b[i]) + Math.abs(a[i+1] - b[i+1]) + Math.abs(a[i+2] - b[i+2]) > 20) changed++;
      return changed * 4 / a.length;
    }, [withRain.toString('base64'), withoutRain.toString('base64')]);
    console.log(colorScheme, 'rain coverage', coverage);
    expect(coverage).toBeGreaterThan(0.003);
    expect(coverage).toBeLessThan(0.12);
  }
  await style.evaluate(el => el.remove());
  await page.getByRole('button', { name: /^氛围：/ }).click();
  await page.getByRole('button', { name: '海岸', exact: true }).click();
  await page.emulateMedia({ colorScheme: 'light' });
  await page.getByRole('button', { name: '收起', exact: true }).click();
  await expect(page.locator('.scene__rain')).toHaveCount(0);
  await expect(page.locator('.scene__swell .sea-tile').first()).toBeVisible();
  await expect(page.locator('.water__ripples .sea-tile').first()).toBeVisible();
  await checkAnimations('.scene__swell', 2);
  await checkAnimations('.find--seal', 1);
  await checkAnimations('.wind-lines', 1);
  await checkAnimations('.wind-lines b i', 4);
  await preview('coast');
  await page.getByRole('button', { name: /^氛围：/ }).click();
  await page.getByRole('button', { name: '营火夜', exact: true }).click();
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.getByRole('button', { name: '收起', exact: true }).click();
  await expect(page.locator('.scene__fire')).toBeVisible();
  await expect(page.locator('.scene__wind')).toHaveCount(0);
  await checkAnimations('.campfire__glow', 1);
  await checkAnimations('.campfire__sparks i', 8);
  await checkAnimations('.scene__fireflies i', 12);
  await checkAnimations('.flame', 4);
  await preview('fire');
  await page.getByRole('button', { name: /^氛围：/ }).click();
  await page.getByRole('button', { name: '自动', exact: true }).click();
  await expect(page.getByText(/随本地时段切换/)).toBeVisible();
  const hour = await page.evaluate(() => new Date().getHours());
  const expected = hour < 6 || hour >= 18 ? '营火夜' : hour < 12 ? '海岸' : '窗边雨';
  await expect(page.locator('.scene-note')).toContainText(expected);
  await page.getByText('微调', { exact: true }).click();
  for (const name of ['白噪音', '低鸣'])
    await page.getByRole('button', { name, exact: true }).click();
  await checkAnimations('.scene__mist i', 3);
  await checkAnimations('.scene__rings i', 3);
  await page.getByText('微调', { exact: true }).click();
  for (const viewport of [{ width: 1280, height: 800 }, { width: 800, height: 1280 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    await setInset(40);
    await checkTop('.field__top', 40);
    await checkTop('.exit', 40);
    await checkTop('.panel', 40);
    await expect(page.locator('.panel')).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.getByRole('button', { name: '收起', exact: true }).click();
  await page.evaluate(() => { window.location.hash = '#/settings'; });
  await expect(page.locator('.settings-page')).toBeVisible();
  await checkTop('.top-nav nav', 40);
  await checkTop('.section-nav', 40);
  await page.evaluate(() => window.scrollTo(0, 400));
  if (!desktop && await page.evaluate(() => window.scrollY > 0)) {
    await expect(page.locator('html')).toHaveAttribute('data-scrolled', '');
    await checkTop('.section-nav', 40);
    expect(await page.evaluate(() => getComputedStyle(document.body, '::before').height)).toBe('40px');
  }
  if (!desktop) expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);
  expect(errors).toEqual([]);
  console.log(bundle, 'passed: login, timer, all scene animations, rotation, header clearance, settings.');
} finally {
  await browser.close();
  server.kill();
}
